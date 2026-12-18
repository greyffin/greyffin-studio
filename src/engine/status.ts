/** Where a run stands, as /api/status reports it. */
export interface GenerationStatus {
  requestId: string;
  status: "queued" | "running" | "completed" | "failed" | "nsfw" | "canceled";
  images?: { url: string }[];
  video?: { url: string };
  error?: string;
}

/** One entry of the /api/status answer: either a status or the reason it could not be read. */
export type StatusResult = { requestId: string } & ({ status: GenerationStatus } | { error: string });

/** True once a run will not change any more. */
export function isFinished(state: GenerationStatus["status"]): boolean {
  switch (state) {
    case "completed":
    case "failed":
    case "nsfw":
    case "canceled":
      return true;
    default:
      return false;
  }
}
