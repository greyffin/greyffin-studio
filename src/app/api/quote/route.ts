import { NextResponse } from "next/server";

import type { GenerationPlane } from "@/engine/catalog/types";
import { quote } from "@/engine/runtime";

/** Price of one request of this plane, quoted by the provider. Nothing is generated or charged. */
export async function POST(request: Request) {
  try {
    const plane = (await request.json()) as GenerationPlane;
    if (!plane || typeof plane.model !== "string") return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    return NextResponse.json(await quote(plane));
  } catch (caught) {
    // A price that can't be worked out is not an error for the studio: the button just shows no amount.
    return NextResponse.json({ unavailable: caught instanceof Error ? caught.message : String(caught) });
  }
}
