import { cookies } from "next/headers";

import type { Credentials } from "./providers/types";

const COOKIE = "gs_keys";
const OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production" && process.env.STUDIO_INSECURE_COOKIES !== "1",
  sameSite: "strict" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
};

type KeyRing = Record<string, Credentials>;

export class MissingKeyError extends Error {
  constructor(provider: string) {
    super(`No key saved for ${provider}`);
    this.name = "MissingKeyError";
  }
}

export async function readKeyRing(): Promise<KeyRing> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const ring: KeyRing = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      const entry = value as Partial<Credentials> | null;
      if (entry && typeof entry.key === "string" && entry.key) {
        ring[id] = { key: entry.key, ...(typeof entry.baseUrl === "string" && entry.baseUrl ? { baseUrl: entry.baseUrl } : {}) };
      }
    }
    return ring;
  } catch {
    return {};
  }
}

async function writeKeyRing(ring: KeyRing) {
  const jar = await cookies();
  if (Object.keys(ring).length === 0) jar.set(COOKIE, "", { ...OPTIONS, maxAge: 0 });
  else jar.set(COOKIE, JSON.stringify(ring), OPTIONS);
}

export async function setKey(provider: string, creds: Credentials) {
  const ring = await readKeyRing();
  ring[provider] = creds;
  await writeKeyRing(ring);
}

export async function removeKey(provider: string) {
  const ring = await readKeyRing();
  delete ring[provider];
  await writeKeyRing(ring);
}

export async function credentialsFor(provider: string): Promise<Credentials> {
  const creds = (await readKeyRing())[provider];
  if (!creds) throw new MissingKeyError(provider);
  return creds;
}

export function maskKey(key: string): string {
  return key.length <= 8 ? "••••" : `••••${key.slice(-4)}`;
}
