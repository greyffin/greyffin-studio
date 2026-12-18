import { NextResponse } from "next/server";

import { maskKey, readKeyRing, removeKey, setKey } from "@/engine/keys";
import { providerMeta } from "@/engine/providers/meta";

async function list() {
  const ring = await readKeyRing();
  return Object.entries(ring)
    .filter(([id]) => providerMeta(id))
    .map(([id, creds]) => ({ id, masked: maskKey(creds.key), ...(creds.baseUrl ? { baseUrl: creds.baseUrl } : {}) }));
}

export async function GET() {
  return NextResponse.json({ connections: await list() });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { id?: unknown; key?: unknown; baseUrl?: unknown } | null;
  const meta = typeof body?.id === "string" ? providerMeta(body.id) : undefined;
  if (!meta) return NextResponse.json({ error: "Unknown provider" }, { status: 400 });
  const key = typeof body?.key === "string" ? body.key.trim() : "";
  if (!key) return NextResponse.json({ error: "Paste your API key" }, { status: 400 });
  if (meta.keyFormat && !new RegExp(meta.keyFormat.pattern).test(key)) {
    return NextResponse.json({ error: meta.keyFormat.message }, { status: 400 });
  }
  let baseUrl = typeof body?.baseUrl === "string" ? body.baseUrl.trim().replace(/\/+$/, "") : "";
  if (!baseUrl && meta.baseUrl?.default) baseUrl = meta.baseUrl.default;
  if (meta.baseUrl?.required && !/^https?:\/\//.test(baseUrl)) {
    return NextResponse.json({ error: `Enter the ${meta.baseUrl.label.toLowerCase()} (starting with https://)` }, { status: 400 });
  }
  await setKey(meta.id, { key, ...(baseUrl ? { baseUrl } : {}) });
  return NextResponse.json({ connections: await list() });
}

export async function DELETE(request: Request) {
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  if (typeof body?.id !== "string") return NextResponse.json({ error: "Unknown provider" }, { status: 400 });
  await removeKey(body.id);
  return NextResponse.json({ connections: await list() });
}
