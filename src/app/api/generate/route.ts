import { NextResponse } from "next/server";

import type { GenerationPlane } from "@/engine/catalog/types";
import { MissingKeyError } from "@/engine/keys";
import { submit } from "@/engine/runtime";

export async function POST(request: Request) {
  try {
    const plane = (await request.json()) as GenerationPlane;
    if (!plane || typeof plane.model !== "string") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    return NextResponse.json({ requestId: await submit(plane) });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : String(caught);
    console.error("[generate]", message);
    return NextResponse.json({ error: message }, { status: caught instanceof MissingKeyError ? 401 : 502 });
  }
}
