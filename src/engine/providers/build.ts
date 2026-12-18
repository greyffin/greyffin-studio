import type { InputFile, JobInput, RouteSpec } from "./types";

/*
  Field specs map one canonical key (prompt, start, end, reference, video, audio, or a setting
  such as aspectRatio) to a place in the provider's request body.

    "image_url"                 set the value
    "input.image_urls[]"        append to an array (media lists are spread)
    "frames.0" / "frames.1"     a fixed array position
    "duration|int"              transform the value (see TRANSFORMS)
    "frame_images[]|frame:first_frame"   wrap the value in an object (see WRAPS)
*/

const MAGNIFIC_RATIO: Record<string, string> = {
  "1:1": "square_1_1",
  "16:9": "widescreen_16_9",
  "9:16": "social_story_9_16",
  "4:3": "classic_4_3",
  "3:4": "traditional_3_4",
  "21:9": "film_horizontal_21_9",
  "9:21": "film_vertical_9_21",
  "3:2": "standard_3_2",
  "2:3": "portrait_2_3",
  "2:1": "horizontal_2_1",
  "1:2": "vertical_1_2",
  "5:4": "social_5_4",
  "4:5": "social_post_4_5",
};

const PIXEL_RATIO: Record<string, string> = {
  "16:9": "1280:720",
  "9:16": "720:1280",
  "4:3": "1104:832",
  "3:4": "832:1104",
  "1:1": "960:960",
  "21:9": "1584:672",
};

const TRANSFORMS: Record<string, (value: unknown, arg?: string) => unknown> = {
  int: (value) => Math.round(Number(value)),
  str: (value) => String(value),
  upper: (value) => String(value).toUpperCase(),
  lower: (value) => String(value).toLowerCase(),
  sec: (value) => `${value}s`,
  onoff: (value) => (value ? "on" : "off"),
  native: (value) => (value ? "native" : "off"),
  yesno: (value) => (value ? "yes" : "no"),
  magnific: (value) => MAGNIFIC_RATIO[String(value)] ?? value,
  pixels: (value) => PIXEL_RATIO[String(value)] ?? value,
  map: (value, arg) => {
    for (const pair of (arg ?? "").split(",")) {
      const [from, to] = pair.split("=");
      if (from === String(value)) return to;
    }
    return value;
  },
};

const WRAPS: Record<string, (url: string, arg?: string) => unknown> = {
  url: (url) => ({ url }),
  uri: (url, arg) => ({ uri: url, ...(arg ? { position: arg } : {}) }),
  imageurl: (url) => ({ type: "image_url", image_url: { url } }),
  frame: (url, arg) => ({ type: "image_url", image_url: { url }, frame_type: arg }),
  role: (url, arg) => ({ type: arg === "reference_video" ? "video_url" : arg === "reference_audio" ? "audio_url" : "image_url", [arg === "reference_video" ? "video_url" : arg === "reference_audio" ? "audio_url" : "image_url"]: { url }, role: arg }),
  content: (url, arg) => ({ type: arg, url }),
  image: (url) => ({ image: url }),
  text: (value) => ({ type: "text", text: value }),
  inline: (url) => {
    const match = /^data:([^;,]+);base64,(.*)$/s.exec(url);
    return match ? { data: match[2], media_type: match[1] } : { url };
  },
  input_image: (url, arg) => ({ input_image: url, ...(arg ? { frame: arg } : {}) }),
};

function setPath(body: Record<string, unknown>, path: string, value: unknown, spread: boolean) {
  const parts = path.split(".");
  let node: Record<string, unknown> | unknown[] = body;
  for (let i = 0; i < parts.length; i++) {
    const raw = parts[i]!;
    const last = i === parts.length - 1;
    const append = raw.endsWith("[]");
    const key = append ? raw.slice(0, -2) : raw;
    const index = /^\d+$/.test(key) ? Number(key) : null;
    const container = node as Record<string, unknown>;
    const slot = index !== null ? index : key;
    if (last) {
      if (append) {
        const list = (Array.isArray(container[slot as string]) ? container[slot as string] : []) as unknown[];
        if (spread && Array.isArray(value)) list.push(...value);
        else list.push(value);
        container[slot as string] = list;
      } else {
        container[slot as string] = value;
      }
      return;
    }
    const nextIsIndex = /^\d+$/.test(parts[i + 1]!.replace(/\[\]$/, ""));
    if (container[slot as string] === undefined) container[slot as string] = append || nextIsIndex ? [] : {};
    node = container[slot as string] as Record<string, unknown>;
  }
}

function apply(spec: string, value: unknown): { path: string; value: unknown; spread: boolean } {
  const [path, ...mods] = spec.split("|");
  let out = value;
  for (const mod of mods) {
    const [name, arg] = mod.split(":");
    if (TRANSFORMS[name!]) out = TRANSFORMS[name!]!(out, arg);
    else if (WRAPS[name!]) {
      out = Array.isArray(out) ? out.map((item) => WRAPS[name!]!(String(item), arg)) : WRAPS[name!]!(String(out), arg);
    }
  }
  return { path: path!, value: out, spread: true };
}

export type Encoder = (file: InputFile) => Promise<string>;

export function encoderFor(kind: RouteSpec["media"] = "url"): Encoder {
  if (kind === "data") return (file) => file.dataUri();
  if (kind === "base64") return (file) => file.base64();
  return (file) => file.publicUrl();
}

export function pickId(route: RouteSpec, job: JobInput): string {
  let id = route.id;
  if (route.ref && (job.references.length || job.videos.length || job.audios.length) && !job.start) id = route.ref;
  else if (route.image && job.start) id = route.image;
  return id.replace(/\{(\w+)\}/g, (_, key: string) => String(job.settings[key] ?? ""));
}

/** Builds a provider request body from a route's field map. */
export async function buildBody(
  job: JobInput,
  route: RouteSpec,
  defaults: Record<string, string>,
  encode: Encoder = encoderFor(route.media),
): Promise<Record<string, unknown>> {
  const fields = { ...defaults, ...(route.fields ?? {}) };
  const body: Record<string, unknown> = structuredClone(route.fixed ?? {});
  const media: Record<string, InputFile[]> = {
    start: job.start ? [job.start] : [],
    end: job.end ? [job.end] : [],
    reference: job.references,
    video: job.videos,
    audio: job.audios,
  };
  for (const [key, spec] of Object.entries(fields)) {
    if (!spec) continue;
    let value: unknown;
    if (key === "prompt") value = job.prompt;
    else if (key in media) {
      const files = media[key]!;
      if (files.length === 0) continue;
      const encoded = await Promise.all(files.map(encode));
      value = key === "start" || key === "end" ? encoded[0] : encoded;
    } else {
      value = job.settings[key];
      if (value === undefined) continue;
    }
    for (const one of spec.split(" & ")) {
      const target = apply(one, value);
      setPath(body, target.path, target.value, target.spread);
    }
  }
  return body;
}

export async function readJson(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (!text) return {};
  try {
    const parsed = JSON.parse(text) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : { value: parsed };
  } catch {
    return { message: text.slice(0, 300) };
  }
}

export function errorText(data: Record<string, unknown>, status: number, name: string): string {
  const pick = (value: unknown): string | undefined => {
    if (typeof value === "string" && value) return value;
    if (value && typeof value === "object") {
      const record = value as Record<string, unknown>;
      return pick(record.message) ?? pick(record.msg) ?? pick(record.detail) ?? pick(record.error);
    }
    if (Array.isArray(value)) return pick(value[0]);
    return undefined;
  };
  const detail = pick(data.error) ?? pick(data.message) ?? pick(data.msg) ?? pick(data.detail) ?? pick(data.errors);
  return detail ? `${name}: ${detail}` : `${name} request failed (${status})`;
}

export async function http(
  name: string,
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: unknown },
): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers: { ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(init.headers ?? {}) },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
  const data = await readJson(response);
  if (!response.ok) throw new Error(errorText(data, response.status, name));
  return data;
}

export function get(value: unknown, path: string): unknown {
  let node = value;
  for (const part of path.split(".")) {
    if (node === null || node === undefined) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

export function urlsIn(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(urlsIn);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["url", "uri", "video_url", "image_url", "videoURL", "imageURL", "download_url"]) {
      if (typeof record[key] === "string") return [record[key] as string];
    }
  }
  return [];
}
