import type { Surface } from "@/engine/catalog";
import type { GenerationStatus } from "@/engine/status";

import { artFor } from "./artwork";
import type { RunRecord } from "./history";

/** A card for a run that has been asked for but has no request id yet. */
export type ActiveRun = {
  id: string;
  surface: Surface;
  modelLabel: string;
  /** "w / h" css ratio for the card */
  ratio: string;
  startedAt: number;
};

/** Everything a history row copies from the run that produced it. */
export type RunTemplate = Pick<
  RunRecord,
  "surface" | "modelId" | "modelLabel" | "prompt" | "ratio" | "meta" | "badge" | "settings" | "createdAt" | "cost"
>;

export function templateOf(record: RunRecord): RunTemplate {
  const { surface, modelId, modelLabel, prompt, ratio, meta, badge, settings, createdAt, cost } = record;
  return { surface, modelId, modelLabel, prompt, ratio, meta, badge, settings, createdAt, cost };
}

/** Stable 0–359 hue from an id, used for the placeholder artwork (stored with the row, so must never change). */
function hueFrom(id: string): number {
  let hue = 0;
  for (let at = 0; at < id.length; at++) hue = (hue * 31 + id.charCodeAt(at)) % 360;
  return hue;
}

/** Row id of take `take` out of `takes`: the request id itself for a single take, "<request>#<n>" otherwise. */
const takeId = (requestId: string, take: number, takes: number) =>
  takes > 1 ? `${requestId}#${take}` : requestId;

function row(
  template: RunTemplate,
  requestId: string,
  id: string,
  outcome: Pick<RunRecord, "status" | "urls" | "error">,
): RunRecord {
  return {
    id,
    requestId,
    surface: template.surface,
    kind: template.surface,
    modelId: template.modelId,
    modelLabel: template.modelLabel,
    prompt: template.prompt,
    ratio: template.ratio,
    meta: template.meta,
    badge: template.badge,
    settings: template.settings,
    createdAt: template.createdAt,
    cost: template.cost,
    art: artFor(template.surface, hueFrom(id), id),
    ...outcome,
  };
}

/** Placeholder rows for a submitted request while it renders. */
export function placeholderRows(requestId: string, takes: number, template: RunTemplate): RunRecord[] {
  const rows: RunRecord[] = [];
  for (let take = 0; take < takes; take++) {
    rows.push(row(template, requestId, takeId(requestId, take, takes), { status: "running", urls: [] }));
  }
  return rows;
}

/** Rows that replace the placeholders when the provider gives up or the request errors. */
export function failedRows(requestId: string, takes: number, template: RunTemplate, error: string): RunRecord[] {
  return placeholderRows(requestId, takes, template).map(
    (placeholder): RunRecord => ({ ...placeholder, status: "failed", error }),
  );
}

/** Why a finished run produced nothing, in words for the failed card. */
function undeliveredReason(status: GenerationStatus): string {
  switch (status.status) {
    case "nsfw":
      return "the provider's safety filter blocked this result";
    case "canceled":
      return "the run was canceled";
    default:
      return typeof status.error === "string" && status.error.length > 0
        ? status.error
        : "the provider reported a failure";
  }
}

/** One row per delivered file, or a single failed row when nothing usable came back. */
export function settledRows(requestId: string, template: RunTemplate, status: GenerationStatus): RunRecord[] {
  const files = status.images ? status.images.map(({ url }) => url) : status.video ? [status.video.url] : [];
  const request = status.requestId || requestId;
  if (status.status !== "completed" || files.length === 0) {
    const reason = undeliveredReason(status);
    return [row(template, request, takeId(request, 0, 1), { status: "failed", urls: [], error: reason })];
  }
  return files.map((url, take) =>
    row(template, request, takeId(request, take, files.length), { status: "completed", urls: [url], error: undefined }),
  );
}

/** Message for an exception thrown while submitting or polling. */
export function errorMessage(caught: unknown): string {
  const text = caught instanceof Error ? caught.message : String(caught);
  return text.startsWith("No key saved for")
    ? "Connect a provider for this model to generate."
    : `Generation failed: ${text}`;
}

/** True for the message that means the user has to connect a provider first. */
export const needsProvider = (message: string) => message.startsWith("Connect a provider");
