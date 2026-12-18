import { getGenerationStatuses } from "./client";
import { isFinished, type GenerationStatus, type StatusResult } from "./status";

const ROUND_GAP_MS = 4_000;
/** A run that has not finished this long after it started is given up on. */
export const POLL_DEADLINE_MS = 40 * 60_000;
/** Consecutive failed status calls tolerated before every pending run is failed. */
const FAILED_ROUNDS_ALLOWED = 3;

interface Pending {
  giveUpAt: number;
  done: (status: GenerationStatus) => void;
  fail: (reason: Error) => void;
}

/**
 * Batches status checks for every unfinished run into one /api/status call every few seconds.
 * Only one round is ever in flight; the next one is scheduled after it settles.
 */
class StatusWatcher {
  private pending = new Map<string, Pending>();
  private promises = new Map<string, Promise<GenerationStatus>>();
  private nextRound: ReturnType<typeof setTimeout> | null = null;
  private busy = false;
  private failedRounds = 0;

  watch(requestId: string, giveUpAt: number): Promise<GenerationStatus> {
    const already = this.promises.get(requestId);
    if (already) return already;
    const settled = new Promise<GenerationStatus>((resolve, reject) => {
      const forget = () => this.promises.delete(requestId);
      this.pending.set(requestId, {
        giveUpAt,
        done: (status) => {
          forget();
          resolve(status);
        },
        fail: (reason) => {
          forget();
          reject(reason);
        },
      });
      this.arm();
    });
    this.promises.set(requestId, settled);
    return settled;
  }

  reset(): void {
    if (this.nextRound !== null) clearTimeout(this.nextRound);
    this.nextRound = null;
    this.failedRounds = 0;
    this.pending.clear();
    this.promises.clear();
  }

  private arm(): void {
    if (this.busy || this.nextRound !== null || this.pending.size === 0) return;
    this.nextRound = setTimeout(() => void this.runRound(), ROUND_GAP_MS);
  }

  private async runRound(): Promise<void> {
    this.nextRound = null;
    this.busy = true;
    try {
      const answers = await getGenerationStatuses(Array.from(this.pending.keys()));
      this.failedRounds = 0;
      answers.forEach((answer) => this.apply(answer));
      this.expire(Date.now());
    } catch (caught) {
      this.failedRounds += 1;
      if (this.failedRounds >= FAILED_ROUNDS_ALLOWED) {
        this.failEverything(caught instanceof Error ? caught : new Error(String(caught)));
      }
    } finally {
      this.busy = false;
      this.arm();
    }
  }

  private take(requestId: string): Pending | undefined {
    const entry = this.pending.get(requestId);
    if (entry) this.pending.delete(requestId);
    return entry;
  }

  private apply(answer: StatusResult): void {
    if (!this.pending.has(answer.requestId)) return;
    if ("error" in answer) {
      this.take(answer.requestId)?.fail(new Error(answer.error));
    } else if (isFinished(answer.status.status)) {
      this.take(answer.requestId)?.done(answer.status);
    }
  }

  private expire(now: number): void {
    const overdue = [...this.pending].filter(([, entry]) => entry.giveUpAt < now).map(([id]) => id);
    for (const requestId of overdue) {
      this.take(requestId)?.fail(new Error("the provider did not finish within 40 minutes"));
    }
  }

  private failEverything(reason: Error): void {
    const everyone = [...this.pending.values()];
    this.pending.clear();
    this.failedRounds = 0;
    everyone.forEach((entry) => entry.fail(reason));
  }
}

const watcher = new StatusWatcher();

/** Resolves with the final status of a run, or rejects when it errors, times out or the API keeps failing. */
export function watchRequest(requestId: string, opts?: { deadline?: number }): Promise<GenerationStatus> {
  return watcher.watch(requestId, opts?.deadline ?? Date.now() + POLL_DEADLINE_MS);
}

/** Drops every pending watch without settling it (used when the studio unmounts). */
export const stopWatching = (): void => watcher.reset();
