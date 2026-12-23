import type { Surface } from "@/engine/catalog";

import { savedList } from "./saved-list";


/**
 * One gallery tile: a single output of a run (a run with several takes becomes several records sharing a requestId).
 * Stored as-is in IndexedDB and in localStorage, so fields may be added but never renamed.
 */
export type RunRecord = {
  id: string;
  createdAt: number;
  surface: Surface;
  kind: "image" | "video";
  /** "running" rows are placeholders; they always carry the requestId to poll. */
  status: "running" | "completed" | "failed";
  modelId: string;
  modelLabel: string;
  prompt: string;
  ratio: string;
  meta: string;
  urls: string[];
  art: string;
  badge?: string;
  requestId?: string;
  error?: string;
  favorite?: boolean;
  settings?: { [dial: string]: unknown };
  /** What this one output cost, from the provider's own price quote taken when the run was sent. */
  cost?: RunCost;
};

/** Price of one output: its share of the request's quoted price, in US dollars. */
export type RunCost = { usd: number; provider: string };

/** The stored cost of a record, or null when it has none (older runs, or the provider gave no price). */
export function costOf(record: RunRecord): RunCost | null {
  const cost = record.cost;
  return cost && typeof cost.usd === "number" && Number.isFinite(cost.usd) && typeof cost.provider === "string" ? cost : null;
}

export type RunStatus = RunRecord["status"];

/** Ordinary runs kept; favourites and runs still in progress are kept on top of this. */
const HISTORY_LIMIT = 60;

const optional = (value: unknown, type: "string" | "boolean" | "object") =>
  value === undefined || (typeof value === type && value !== null);

function validStatus(status: unknown, requestId: unknown): boolean {
  if (status === "completed" || status === "failed") return true;
  return status === "running" && typeof requestId === "string";
}

function asRunRecord(value: unknown): RunRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const r = value as Record<keyof RunRecord, unknown>;
  const ok =
    typeof r.id === "string" &&
    (r.surface === "image" || r.surface === "video") &&
    typeof r.prompt === "string" &&
    typeof r.ratio === "string" &&
    Array.isArray(r.urls) &&
    validStatus(r.status, r.requestId) &&
    typeof r.createdAt === "number" &&
    optional(r.requestId, "string") &&
    optional(r.favorite, "boolean") &&
    optional(r.settings, "object") &&
    optional(r.cost, "object");
  return ok ? (value as RunRecord) : null;
}

/** Trims to the limit, never dropping favourites or runs still in progress. Returns the same array when short enough. */
function trimHistory(records: RunRecord[]): RunRecord[] {
  if (records.length <= HISTORY_LIMIT) return records;
  let ordinary = 0;
  return records.filter((record) => {
    if (record.favorite === true || record.status === "running") return true;
    ordinary += 1;
    return ordinary <= HISTORY_LIMIT;
  });
}

/** A finished copy beats a running one; otherwise the later-created (or, on a tie, later-listed) copy wins. */
function preferred(candidate: RunRecord, kept: RunRecord): boolean {
  const candidateFinished = candidate.status !== "running";
  const keptFinished = kept.status !== "running";
  if (candidateFinished === keptFinished) return candidate.createdAt >= kept.createdAt;
  return candidateFinished;
}

const historyList = savedList<RunRecord>({
  dbKey: "history.v1",
  mirrorKey: "greyffin.history.v1",
  accept: asRunRecord,
  limit: trimHistory,
  replaces: preferred,
});

export const loadHistory = historyList.load;
export const saveHistory = historyList.save;
/** Combines stored history with what is on screen, preferring finished and newer copies. */
export const mergeHistory = historyList.reconcile;

const requestOf = (record: RunRecord) => record.requestId ?? record.id.split("#")[0]!;

/**
 * Swaps the placeholder rows of a request for its final rows. Leaves `records` untouched (same array)
 * when no row of that request is still running, so a late answer cannot overwrite a settled result.
 */
export function replaceRequest(records: RunRecord[], requestId: string, next: RunRecord[]): RunRecord[] {
  const pending = records.some((record) => record.status === "running" && requestOf(record) === requestId);
  if (!pending) return records;
  const others = records.filter((record) => requestOf(record) !== requestId);
  return trimHistory(next.concat(others).sort((a, b) => b.createdAt - a.createdAt));
}

/** The record `delta` places away from `id` in `records`, if there is one. */
export function stepRun(list: RunRecord[], fromId: string, offset: number): RunRecord | null {
  const at = list.findIndex(({ id }) => id === fromId);
  return at === -1 ? null : (list[at + offset] ?? null);
}

const AGE_STEPS: [limit: number, size: number, unit: string][] = [
  [60, 60, "min"],
  [24, 60, "hr"],
];

/** Short relative time for tiles and the viewer: "just now", "5 min ago", "3 hr ago", "2 d ago". */
export function timeAgo(at: number, now: number = Date.now()): string {
  let amount = Math.floor(Math.max(0, now - at) / 1000);
  if (amount < 60) return "just now";
  for (const [limit, size, unit] of AGE_STEPS) {
    amount = Math.floor(amount / size);
    if (amount < limit) return `${amount} ${unit} ago`;
  }
  return `${Math.floor(amount / 24)} d ago`;
}
