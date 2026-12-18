import { ASSET_KINDS, type AssetKind } from "./data";
import { savedList } from "./saved-list";

/** A file the user uploaded, offered again in the asset picker. */
export type UploadRecord = {
  id: string;
  url: string;
  kind: AssetKind;
  name: string;
  createdAt: number;
};

const UPLOADS_LIMIT = 40;

/** Rebuilds a stored upload with only the known fields; records from builds without `kind` count as images. */
function asUpload(value: unknown): UploadRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, url, name, createdAt, kind } = value as Partial<Record<keyof UploadRecord, unknown>>;
  if (typeof id !== "string" || typeof url !== "string") return null;
  if (typeof name !== "string" || typeof createdAt !== "number") return null;
  const knownKind = ASSET_KINDS.find((candidate) => candidate === kind) ?? "image";
  return { id, url, kind: knownKind, name, createdAt };
}

const uploadsList = savedList<UploadRecord>({
  dbKey: "uploads.v1",
  mirrorKey: "greyffin.uploads.v1",
  accept: asUpload,
  limit: (records) => records.slice(0, UPLOADS_LIMIT),
  replaces: (candidate, kept) => candidate.createdAt >= kept.createdAt,
});

export const loadUploads = uploadsList.load;
export const saveUploads = uploadsList.save;
export const mergeUploads = uploadsList.reconcile;

/** Puts a new upload first, dropping an older entry for the same URL. */
export function rememberUpload(records: UploadRecord[], next: UploadRecord, max = UPLOADS_LIMIT): UploadRecord[] {
  const rest = records.filter(({ url }) => url !== next.url);
  return [next, ...rest].slice(0, max);
}

/** Asset kind from a file's MIME type; anything not video or audio is treated as an image. */
export const kindOfFile = ({ type }: File): AssetKind =>
  (["video", "audio"] as const).find((family) => type.startsWith(`${family}/`)) ?? "image";
