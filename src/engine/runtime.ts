import { getModel, parseSettings } from "./catalog";
import type { GenerationPlane, MediaItem, MediaRole } from "./catalog/types";
import { keepResult, readAny } from "./files";
import { backgroundState, decodeJob, encodeJob, keptResults } from "./jobs";
import { credentialsFor, readKeyRing } from "./keys";
import { ADAPTERS } from "./providers/adapters";
import { checkInputs } from "./providers/build";
import { providerMeta } from "./providers/meta";
import type { Blob, Ctx, InputFile, JobInput, JobUpdate } from "./providers/types";
import { effectiveModel, routeFor } from "./routing";
import type { GenerationStatus } from "./status";

function adapterFor(providerId: string) {
  const adapter = ADAPTERS[providerId];
  const meta = providerMeta(providerId);
  if (!adapter || !meta) throw new Error(`Unknown provider: ${providerId}`);
  return { adapter, meta };
}

async function hostPublicly(file: Blob, preferred: string): Promise<string> {
  const ring = await readKeyRing();
  const order = [preferred, ...Object.keys(ring).filter((id) => id !== preferred)];
  for (const id of order) {
    const adapter = ADAPTERS[id];
    const creds = ring[id];
    if (!adapter?.upload || !creds) continue;
    try {
      return await adapter.upload({ creds }, file);
    } catch {
      continue;
    }
  }
  throw new Error(
    "this provider only reads files from a public link. Connect fal or Replicate too (the studio uses them to host uploads), or use a model on another provider",
  );
}

/** Public links already made for local files, so a price check and the run that follows upload once. */
const hosted = new Map<string, { at: number; link: Promise<string> }>();
const HOSTED_FOR_MS = 6 * 60 * 60 * 1000;

function hostOnce(url: string, providerId: string, read: () => Promise<Blob>): Promise<string> {
  const key = `${providerId}\n${url}`;
  const kept = hosted.get(key);
  if (kept && Date.now() - kept.at < HOSTED_FOR_MS) return kept.link;
  const link = read().then((blob) => hostPublicly(blob, providerId));
  link.catch(() => hosted.delete(key));
  hosted.set(key, { at: Date.now(), link });
  return link;
}

function inputFile(url: string, providerId: string): InputFile {
  let cached: Promise<Blob> | null = null;
  const read = () => (cached ??= readAny(url));
  return {
    url,
    read,
    async base64() {
      return (await read()).bytes.toString("base64");
    },
    async dataUri() {
      const blob = await read();
      return `data:${blob.mime};base64,${blob.bytes.toString("base64")}`;
    },
    async publicUrl() {
      if (/^https?:\/\//.test(url)) return url;
      return hostOnce(url, providerId, read);
    },
  };
}

function pick(plane: GenerationPlane, role: MediaRole, max: number | undefined, providerId: string): InputFile[] {
  const items: MediaItem[] = plane.media?.[role] ?? [];
  return items.slice(0, max ?? 0).map((item) => inputFile(item.url, providerId));
}

/** Turns a composer snapshot into the job an adapter receives, checked against the provider's input rules. */
async function prepare(plane: GenerationPlane) {
  const providerId = plane.provider;
  if (!providerId) throw new Error("Choose a provider for this model");
  const { adapter, meta } = adapterFor(providerId);
  const route = routeFor(providerId, plane.model);
  if (!route) throw new Error(`${meta.name} does not offer this model`);
  const model = effectiveModel(getModel(plane.model), providerId);
  const creds = await credentialsFor(providerId);
  const job: JobInput = {
    model,
    route,
    prompt: String(plane.prompt?.text ?? "").trim(),
    start: pick(plane, "start", model.roles.start, providerId)[0],
    end: pick(plane, "end", model.roles.end, providerId)[0],
    references: pick(plane, "reference", model.roles.reference, providerId),
    videos: pick(plane, "video", model.roles.video, providerId),
    audios: pick(plane, "audio", model.roles.audio, providerId),
    settings: parseSettings(model, plane.settings ?? {}),
  };
  checkInputs(route, job, `${model.label} on ${meta.name}`);
  return { providerId, adapter, meta, creds, job };
}

export async function submit(plane: GenerationPlane): Promise<string> {
  const { providerId, adapter, creds, job } = await prepare(plane);
  const ref = await adapter.submit({ creds }, job);
  return encodeJob({ p: providerId, r: ref });
}

export type Quote = { amount: number; currency: "USD"; provider: string } | { unavailable: string; provider?: string };

/** The provider's own price for one request of this plane. Nothing is generated or charged. */
export async function quote(plane: GenerationPlane): Promise<Quote> {
  const { adapter, meta, creds, job } = await prepare(plane);
  if (!adapter.price) return { unavailable: `${meta.name} has no price API`, provider: meta.name };
  // Prices never depend on the wording, and some providers refuse an empty prompt.
  const priced = await adapter.price({ creds }, { ...job, prompt: job.prompt || "price check" });
  return { ...priced, provider: meta.name };
}

export type BalanceRow = { id: string; name: string; amount: number; unit: "USD" | "credits" } | { id: string; name: string; error: string };

/** What is left on every connected account whose provider can report it. */
export async function balances(): Promise<BalanceRow[]> {
  const ring = await readKeyRing();
  const rows = Object.keys(ring).flatMap((id) => {
    const adapter = ADAPTERS[id];
    const meta = providerMeta(id);
    if (!adapter?.balance || !meta) return [];
    return [
      adapter.balance({ creds: ring[id]! }).then(
        (left): BalanceRow => ({ id, name: meta.name, ...left }),
        (caught: unknown): BalanceRow => ({ id, name: meta.name, error: caught instanceof Error ? caught.message : String(caught) }),
      ),
    ];
  });
  return Promise.all(rows);
}

function failureFrom(update: JobUpdate): string | undefined {
  if (update.state === "completed") return undefined;
  return update.error;
}

export async function status(requestId: string): Promise<GenerationStatus> {
  const token = decodeJob(requestId);
  if (!token) {
    return { status: "failed", requestId, error: "this run was made by an older version of the studio" };
  }
  const kept = keptResults.get(requestId);
  if (kept) return toStatus(requestId, kept, token.p);

  const { adapter } = adapterFor(token.p);
  const ctx: Ctx = { creds: await credentialsFor(token.p) };
  const update = backgroundState(token.r) ?? (await adapter.poll(ctx, token.r));
  if (update.state !== "completed") {
    return { status: update.state, requestId, error: failureFrom(update) };
  }
  const outputs = update.outputs ?? [];
  if (outputs.length === 0) {
    return { status: "failed", requestId, error: "the provider finished but sent no file back" };
  }
  const auth = adapter.outputHeaders?.(ctx);
  const local = await Promise.all(
    outputs.map((output) =>
      keepResult(output.url, { headers: output.headers ?? auth, kind: output.kind }).catch(() => output.url),
    ),
  );
  keptResults.set(requestId, local);
  return toStatus(requestId, local, token.p, outputs[0]?.kind);
}

function toStatus(requestId: string, urls: string[], _provider: string, kind?: string): GenerationStatus {
  const isVideo = kind ? kind === "video" : urls.some((url) => /\.(mp4|mov|webm)(\?|$)/i.test(url));
  return isVideo
    ? { status: "completed", requestId, video: { url: urls[0]! } }
    : { status: "completed", requestId, images: urls.map((url) => ({ url })) };
}
