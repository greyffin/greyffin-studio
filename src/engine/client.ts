import type { GenerationPlane } from "./catalog";
import type { StatusResult } from "./status";

/** A provider key the server holds, as the studio is allowed to see it. */
export type Connection = { id: string; masked: string; baseUrl?: string };

type ConnectionList = { connections: Connection[] };

/** JSON round trip to the studio's own API. Non-2xx answers become an Error carrying the server's message. */
async function studioApi<T>(path: string, method: "GET" | "POST" | "DELETE" = "GET", payload?: unknown): Promise<T> {
  const init: RequestInit = { method, headers: { "content-type": "application/json" } };
  if (payload !== undefined) init.body = JSON.stringify(payload);
  const response = await fetch(path, init);
  let parsed: unknown = {};
  try {
    parsed = await response.json();
  } catch {
    parsed = {};
  }
  if (response.ok) return parsed as T;
  const message = (parsed as { error?: string } | null)?.error;
  throw new Error(message ?? `Request failed (${response.status})`);
}

export const fetchConnections = async (): Promise<Connection[]> =>
  (await studioApi<ConnectionList>("/api/providers")).connections;

export async function saveConnection(id: string, key: string, baseUrl?: string): Promise<Connection[]> {
  const answer = await studioApi<ConnectionList>("/api/providers", "POST", { id, key, baseUrl });
  return answer.connections;
}

export async function removeConnection(id: string): Promise<Connection[]> {
  const answer = await studioApi<ConnectionList>("/api/providers", "DELETE", { id });
  return answer.connections;
}

export const submitGeneration = (plane: GenerationPlane) =>
  studioApi<{ requestId: string }>("/api/generate", "POST", plane);

export async function getGenerationStatuses(requestIds: string[]): Promise<StatusResult[]> {
  const answer = await studioApi<{ results: StatusResult[] }>("/api/status", "POST", { requestIds });
  return answer.results;
}

/** The provider's price for one request of a plane, or why there is none. */
export type QuoteResult = { amount: number; currency: "USD"; provider: string } | { unavailable: string; provider?: string };

export const fetchQuote = (plane: GenerationPlane) => studioApi<QuoteResult>("/api/quote", "POST", plane);

export type BalanceRow = { id: string; name: string; amount: number; unit: "USD" | "credits" } | { id: string; name: string; error: string };

export async function fetchBalances(): Promise<BalanceRow[]> {
  return (await studioApi<{ balances: BalanceRow[] }>("/api/balance")).balances;
}
