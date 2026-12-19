import { NextResponse } from "next/server";

import { balances } from "@/engine/runtime";

export const dynamic = "force-dynamic";

/** What is left on each connected account that can report it. */
export async function GET() {
  try {
    return NextResponse.json({ balances: await balances() }, { headers: { "Cache-Control": "no-store" } });
  } catch (caught) {
    return NextResponse.json({ error: caught instanceof Error ? caught.message : String(caught) }, { status: 502 });
  }
}
