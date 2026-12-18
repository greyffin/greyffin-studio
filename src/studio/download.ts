/** How long the temporary object URL stays valid after the download starts. */
const RELEASE_AFTER_MS = 60_000;

/**
 * Downloads `url` under `name`. The file is fetched first so cross-origin results still get a proper file name.
 * Resolves false (never throws) when the file could not be fetched.
 */
export async function saveFile(source: string, fileName: string): Promise<boolean> {
  let file: Blob;
  try {
    const reply = await fetch(source, { mode: "cors" });
    if (!reply.ok) return false;
    file = await reply.blob();
  } catch {
    return false;
  }
  try {
    const objectUrl = URL.createObjectURL(file);
    const anchor = Object.assign(document.createElement("a"), { href: objectUrl, download: fileName });
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), RELEASE_AFTER_MS);
    return true;
  } catch {
    return false;
  }
}

/** File extension from a URL path ("png" from ".../a.PNG?x=1"), if it has a short one. */
const extensionOf = (url: string) => url.match(/\.([a-z0-9]{2,4})(?:[?#]|$)/i)?.[1]?.toLowerCase();

/** Prompt words joined with dashes, at most 44 characters, or "run" when nothing is left. */
function promptSlug(prompt: string): string {
  const words = prompt.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 0);
  return words.join("-").slice(0, 44).replace(/-+$/, "") || "run";
}

/** e.g. greyffin-amber-serum-bottle-on-wet-black-basalt-2.png */
export function fileNameFor(run: { prompt: string; urls: string[]; kind: "image" | "video" }, position: number): string {
  const extension = extensionOf(run.urls[0] ?? "") ?? (run.kind === "video" ? "mp4" : "png");
  return `greyffin-${promptSlug(run.prompt)}-${position + 1}.${extension}`;
}
