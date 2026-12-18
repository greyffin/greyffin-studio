import { randomUUID } from "node:crypto";

import type { JobUpdate } from "./providers/types";

export type JobToken = { p: string; r: unknown };

export function encodeJob(token: JobToken): string {
  return `gs1.${Buffer.from(JSON.stringify(token)).toString("base64url")}`;
}

export function decodeJob(id: string): JobToken | null {
  if (!id.startsWith("gs1.")) return null;
  try {
    const parsed = JSON.parse(Buffer.from(id.slice(4), "base64url").toString("utf8")) as JobToken;
    return typeof parsed?.p === "string" ? parsed : null;
  } catch {
    return null;
  }
}

type Local = { update: JobUpdate; at: number };

const store = globalThis as typeof globalThis & {
  __gsLocalJobs?: Map<string, Local>;
  __gsKept?: Map<string, string[]>;
};
const local = (store.__gsLocalJobs ??= new Map());
export const keptResults = (store.__gsKept ??= new Map<string, string[]>());

/** Runs a request that answers in one long call in the background, so the studio can poll it like any queued job. */
export function runInBackground(work: () => Promise<JobUpdate>): { local: string } {
  const id = randomUUID();
  local.set(id, { update: { state: "running" }, at: Date.now() });
  void work()
    .then((update) => local.set(id, { update, at: Date.now() }))
    .catch((caught: unknown) =>
      local.set(id, {
        update: { state: "failed", error: caught instanceof Error ? caught.message : String(caught) },
        at: Date.now(),
      }),
    );
  return { local: id };
}

export function backgroundState(ref: unknown): JobUpdate | null {
  if (!ref || typeof ref !== "object" || !("local" in ref)) return null;
  const entry = local.get(String((ref as { local: unknown }).local));
  if (!entry) return { state: "failed", error: "the studio restarted before this run finished" };
  return entry.update;
}
