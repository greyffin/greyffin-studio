import { NextResponse } from "next/server";

import { isAllowedMime, saveBytes } from "@/engine/files";

const MAX_BYTES = 200 * 1024 * 1024;

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file in the upload" }, { status: 400 });
  }
  if (!isAllowedMime(file.type)) {
    return NextResponse.json({ error: `Unsupported file type: ${file.type || "unknown"}` }, { status: 415 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "File is larger than 200 MB" }, { status: 413 });
  }
  const url = await saveBytes(Buffer.from(await file.arrayBuffer()), file.type);
  return NextResponse.json({ url });
}
