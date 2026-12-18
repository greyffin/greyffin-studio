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

/** A model as one provider serves it. Settings and roles override the catalog where the provider differs. */
export type RouteSpec = {
  id: string;
  /** Model id to use when a start frame is attached. */
  image?: string;
  /** Model id to use when reference media is attached. */
  ref?: string;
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

export type Adapter = {
  submit(ctx: Ctx, job: JobInput): Promise<unknown>;
  poll(ctx: Ctx, ref: unknown): Promise<JobUpdate>;
  upload?(ctx: Ctx, file: Blob): Promise<string>;
  outputHeaders?(ctx: Ctx): Record<string, string>;
};
