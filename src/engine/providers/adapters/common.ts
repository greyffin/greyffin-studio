import { get, urlsIn } from "../build";
import type { JobState, JobUpdate, OutputKind } from "../types";

const STATE: Record<string, JobState> = {
  queued: "queued",
  queue: "queued",
  queuing: "queued",
  waiting: "queued",
  pending: "queued",
  created: "queued",
  submitted: "queued",
  preparing: "queued",
  starting: "queued",
  in_queue: "queued",
  running: "running",
  processing: "running",
  in_progress: "running",
  generating: "running",
  dreaming: "running",
  throttled: "queued",
  completed: "completed",
  succeeded: "completed",
  success: "completed",
  done: "completed",
  failed: "failed",
  fail: "failed",
  error: "failed",
  expired: "failed",
  cancelled: "canceled",
  canceled: "canceled",
};

export function stateOf(raw: unknown): JobState {
  return STATE[String(raw ?? "").toLowerCase()] ?? "running";
}

export function looksBlocked(message: string | undefined): boolean {
  return Boolean(message && /nsfw|content[ _-]?(policy|reject|moderation|filter)|safety|sensitive/i.test(message));
}

export function failure(raw: unknown): JobUpdate {
  const message =
    typeof raw === "string"
      ? raw
      : (get(raw, "message") ?? get(raw, "msg") ?? get(raw, "reason") ?? get(raw, "code") ?? get(raw, "detail")) as string | undefined;
  const text = typeof message === "string" ? message : undefined;
  return looksBlocked(text) ? { state: "nsfw", error: text } : { state: "failed", error: text };
}

export function done(value: unknown, kind: OutputKind, headers?: Record<string, string>): JobUpdate {
  const urls = urlsIn(value);
  return { state: "completed", outputs: urls.map((url) => ({ url, kind, ...(headers ? { headers } : {}) })) };
}

export function bearer(key: string): Record<string, string> {
  return { Authorization: `Bearer ${key}` };
}

export function dataUriOf(b64: string, mime = "image/png"): string {
  return b64.startsWith("data:") ? b64 : `data:${mime};base64,${b64}`;
}

export function kindOf(surface: string): "image" | "video" {
  return surface === "video" ? "video" : "image";
}
