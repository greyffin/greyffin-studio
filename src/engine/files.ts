import { randomUUID } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const ROOT = path.join(process.cwd(), ".studio-data", "files");
export const LOCAL_PREFIX = "/api/files/";

const MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
};

const EXT_BY_MIME: Record<string, string> = Object.fromEntries(
  Object.entries(MIME_BY_EXT).map(([ext, mime]) => [mime, ext]),
);
EXT_BY_MIME["image/jpeg"] = "jpg";
EXT_BY_MIME["audio/x-wav"] = "wav";
EXT_BY_MIME["audio/wave"] = "wav";

const SAFE_NAME = /^[a-z0-9-]+\.[a-z0-9]{2,5}$/;

export type StoredFile = { bytes: Buffer; mime: string; name: string };

export function mimeOf(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return MIME_BY_EXT[ext] ?? "application/octet-stream";
}

export function extOf(mime: string, fallback = "bin"): string {
  return EXT_BY_MIME[mime.split(";")[0]!.trim().toLowerCase()] ?? fallback;
}

export function isAllowedMime(mime: string): boolean {
  return Boolean(EXT_BY_MIME[mime.split(";")[0]!.trim().toLowerCase()]);
}

export function filePath(name: string): string | null {
  if (!SAFE_NAME.test(name)) return null;
  return path.join(ROOT, name);
}

export async function saveBytes(bytes: Buffer, mime: string): Promise<string> {
  await mkdir(ROOT, { recursive: true });
  const name = `${randomUUID()}.${extOf(mime)}`;
  await writeFile(path.join(ROOT, name), bytes);
  return `${LOCAL_PREFIX}${name}`;
}

export function isLocalUrl(url: string): boolean {
  return url.startsWith(LOCAL_PREFIX);
}

export async function readLocal(url: string): Promise<StoredFile> {
  const name = url.slice(LOCAL_PREFIX.length).split(/[?#]/)[0]!;
  const full = filePath(name);
  if (!full) throw new Error("Unknown file");
  const bytes = await readFile(full);
  return { bytes, mime: mimeOf(name), name };
}

export async function localSize(name: string): Promise<number | null> {
  const full = filePath(name);
  if (!full) return null;
  try {
    return (await stat(full)).size;
  } catch {
    return null;
  }
}

export function parseDataUri(uri: string): StoredFile | null {
  const match = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(uri);
  if (!match) return null;
  const mime = match[1]!;
  const bytes = match[2] ? Buffer.from(match[3]!, "base64") : Buffer.from(decodeURIComponent(match[3]!));
  return { bytes, mime, name: `inline.${extOf(mime)}` };
}

/** Reads any input the studio holds: a local upload, a data URI, or a public URL. */
export async function readAny(url: string): Promise<StoredFile> {
  if (isLocalUrl(url)) return readLocal(url);
  const inline = parseDataUri(url);
  if (inline) return inline;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not read ${url} (${response.status})`);
  const mime = response.headers.get("content-type")?.split(";")[0] ?? "application/octet-stream";
  const bytes = Buffer.from(await response.arrayBuffer());
  return { bytes, mime, name: `remote.${extOf(mime)}` };
}

/** Copies a finished result into the studio's own storage, so expiring provider links never blank the gallery. */
export async function keepResult(
  source: string,
  init?: { headers?: Record<string, string>; kind?: "image" | "video" | "audio" },
): Promise<string> {
  if (isLocalUrl(source)) return source;
  const inline = parseDataUri(source);
  if (inline) return saveBytes(inline.bytes, inline.mime);
  const response = await fetch(source, { headers: init?.headers, redirect: "follow" });
  if (!response.ok) throw new Error(`Could not download the result (${response.status})`);
  let mime = response.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
  if (!isAllowedMime(mime)) {
    const fromUrl = mimeOf(new URL(response.url || source).pathname);
    mime = fromUrl !== "application/octet-stream"
      ? fromUrl
      : init?.kind === "video" ? "video/mp4" : init?.kind === "audio" ? "audio/mpeg" : "image/png";
  }
  return saveBytes(Buffer.from(await response.arrayBuffer()), mime);
}
