import type { MediaRole, ModelEntry, SettingField } from "../catalog/types";

export type JobState = "queued" | "running" | "completed" | "failed" | "nsfw" | "canceled";

export type OutputKind = "image" | "video" | "audio";

export type Output = { url: string; kind: OutputKind; headers?: Record<string, string> };

export type JobUpdate = { state: JobState; outputs?: Output[]; error?: string };

export type Credentials = { key: string; baseUrl?: string };

export type Blob = { bytes: Buffer; mime: string; name: string };

export type InputFile = {
  url: string;
  read(): Promise<Blob>;
  dataUri(): Promise<string>;
  base64(): Promise<string>;
  publicUrl(): Promise<string>;
};

export type JobInput = {
  model: ModelEntry;
  route: RouteSpec;
  prompt: string;
  start?: InputFile;
  end?: InputFile;
  references: InputFile[];
  videos: InputFile[];
  audios: InputFile[];
  settings: Record<string, unknown>;
};

export type Ctx = { creds: Credentials };

/** Limits on attached media that apply across roles. */
export type InputLimits = {
  /** Most reference images + videos + audio clips together. */
  maxTotal?: number;
  /** Most reference images when a reference video is attached too. */
  maxImagesWithVideo?: number;
  /** Reference audio is only accepted together with a reference image or video. */
  audioNeedsVisual?: boolean;
  /** Frames and references can't go in one request (the provider refuses the mix). */
  framesOrRefs?: boolean;
  /** Inputs the endpoint cannot run without (e.g. the video to edit). */
  required?: MediaRole[];
};

/** A model as one provider serves it. Settings and roles override the catalog where the provider differs. */
export type RouteSpec = {
  id: string;
  /** Model id to use when a start frame is attached. */
  image?: string;
  /** Model id to use when reference media is attached. */
  ref?: string;
  /** The `ref` endpoint also takes start/end frames, so frames and references can be sent together. */
  refFrames?: boolean;
  /** Field names that differ on the `ref` endpoint (merged over `fields` when it is used). */
  refFields?: Record<string, string>;
  /** Provider limits the per-role counts cannot express; checked before anything is sent. */
  limits?: InputLimits;
  roles?: Partial<Record<MediaRole, number>>;
  settings?: Record<string, SettingField | null>;
  /** Canonical key to provider field, see build.ts. */
  fields?: Record<string, string>;
  fixed?: Record<string, unknown>;
  media?: "url" | "data" | "base64";
  poll?: string;
};

export type Route = string | RouteSpec;

export type ProviderMeta = {
  id: string;
  name: string;
  blurb: string;
  keyUrl: string;
  docsUrl: string;
  keyPlaceholder: string;
  keyFormat?: { pattern: string; message: string };
  baseUrl?: { label: string; placeholder: string; default?: string; required?: boolean };
  models: Record<string, Route>;
};

/** What a run will cost, as the provider itself quotes it. */
export type PriceQuote = { amount: number; currency: "USD" };
/** Money or credits left on the account behind a key. */
export type AccountBalance = { amount: number; unit: "USD" | "credits" };

export type Adapter = {
  submit(ctx: Ctx, job: JobInput): Promise<unknown>;
  /** Asks the provider what this exact job would cost, without running it (free). */
  price?(ctx: Ctx, job: JobInput): Promise<PriceQuote>;
  /** Reads what is left on the account (free). */
  balance?(ctx: Ctx): Promise<AccountBalance>;
  poll(ctx: Ctx, ref: unknown): Promise<JobUpdate>;
  upload?(ctx: Ctx, file: Blob): Promise<string>;
  outputHeaders?(ctx: Ctx): Record<string, string>;
};
