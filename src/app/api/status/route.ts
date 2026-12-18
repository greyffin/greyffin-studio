import { NextResponse } from "next/server";

import { status } from "@/engine/runtime";
import type { StatusResult } from "@/engine/status";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { requestIds?: unknown } | null;
  const ids = Array.isArray(body?.requestIds) ? body.requestIds.filter((id): id is string => typeof id === "string" && id.length > 0) : [];
  if (ids.length === 0) return NextResponse.json({ error: "No request ids" }, { status: 400 });
  const results = await Promise.all(
    ids.map(async (requestId): Promise<StatusResult> => {
      try {
        return { requestId, status: await status(requestId) };
      } catch (caught) {
        return { requestId, error: caught instanceof Error ? caught.message : String(caught) };
      }
    }),
  );
  return NextResponse.json({ results });
}
