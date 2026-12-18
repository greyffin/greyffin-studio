import type { MediaRole, ModelEntry, Surface } from "@/engine/catalog";

// ---- views ----------------------------------------------------------------------------------

export const SURFACE_LABELS: Record<Surface, string> = { image: "Image", video: "Video" };

const SPANNING_VIEWS = { assets: "Assets", favorites: "Favorites" } as const;

/** A gallery tab: one surface, or a view that spans both. */
export type GalleryView = Surface | keyof typeof SPANNING_VIEWS;
/** Tabs that show image and video runs together. */
export const CROSS_VIEWS = new Set<GalleryView>(Object.keys(SPANNING_VIEWS) as GalleryView[]);
export const VIEW_LABELS: Record<GalleryView, string> = Object.assign({}, SURFACE_LABELS, SPANNING_VIEWS);
/** Tab order in the top bar. */
export const VIEWS = Object.keys(VIEW_LABELS) as readonly GalleryView[];

// ---- composer copy and starter ideas --------------------------------------------------------

export const PROMPT_PLACEHOLDERS: { readonly [S in Surface]: string } = {
  image:
    "What should we shoot? Try: amber serum bottle on wet black stone, hard side light…",
  video:
    "What happens on screen? Try: golden serum pours onto glass, camera slowly orbits…",
};

export type Starter = { tag: string; title: string; prompt: string };

/** [tag, title, prompt] */
type StarterRow = [string, string, string];

const STARTER_ROWS: Record<Surface, StarterRow[]> = {
  image: [
    [
      "Product",
      "Amber serum, wet stone",
      "Amber glass serum bottle on wet black basalt, single hard side light, water droplets catching highlights, macro product photography, 100mm lens",
    ],
    [
      "Fashion",
      "Monsoon rooftop editorial",
      "Model in an indigo cotton saree on a rain-soaked Mumbai rooftop, overcast soft light, wind lifting the fabric, editorial fashion photograph, 85mm",
    ],
    [
      "Food",
      "Chai, steam and brass",
      "Cutting chai in a fluted glass on a hammered brass tray, early morning window light, steam rising, shallow depth of field, warm documentary look",
    ],
    [
      "Interior",
      "Terracotta living room",
      "Sunlit living room with terracotta plaster walls, cane furniture and a single monstera, late afternoon light raking across a stone floor, architectural photograph",
    ],
    [
      "Portrait",
      "Block-print artisan",
      "Close portrait of a block-print artisan pressing a carved teak block onto cotton, indigo-stained hands, soft side window light, 50mm, quiet and honest",
    ],
    [
      "3D",
      "Exploded sneaker",
      "White running sneaker separating into floating layers of foam, mesh and laces in mid-air, clean studio gradient, hyperreal 3D product render",
    ],
    [
      "Landscape",
      "Thar at first light",
      "Dunes of the Thar desert at first light, a camel caravan in silhouette on the ridge, long telephoto compression, soft pastel haze",
    ],
    [
      "Beauty",
      "Gloss and gold",
      "Extreme close-up of glossy lips with fine gold flecks, beauty campaign lighting, crisp skin texture, saturated magenta backdrop",
    ],
    [
      "Packaging",
      "Kraft box flat lay",
      "Top-down flat lay of minimalist kraft-paper packaging with a sage green label, dried eucalyptus sprigs, washed linen backdrop, soft overhead light",
    ],
  ],
  video: [
    [
      "Product",
      "Serum pour, slow orbit",
      "Slow-motion golden serum pouring onto a glass sphere, macro, backlit, the camera slowly orbits the product, dark studio, glossy reflections",
    ],
    [
      "Fashion",
      "Runway turn",
      "Model walks toward camera on a polished concrete runway and turns, fabric trailing behind, tracking shot at hip height, cool fashion-show lighting",
    ],
    [
      "Food",
      "Tadka sizzle",
      "Close-up of mustard seeds and curry leaves crackling in hot ghee, steam curling up, handheld macro, warm kitchen light, high frame rate feel",
    ],
    [
      "Travel",
      "Ghats at dawn",
      "Drone glides low over the Varanasi ghats at dawn, wooden boats on the river, marigold offerings drifting, soft mist, gentle forward motion",
    ],
    [
      "Lifestyle",
      "Sunrise run",
      "Runner crosses a sea-facing promenade at sunrise, side tracking shot, warm lens flare, breath visible in the cool air, cinematic grade",
    ],
    [
      "Tech",
      "Phone from liquid",
      "A smartphone rises out of a pool of black liquid, ripples settle, a rim light sweeps across its edges, slow push-in, premium launch-film look",
    ],
    [
      "Brand",
      "Ink becomes emblem",
      "A drop of ink blooms in clear water and folds into an abstract emblem, top-down macro on white, gentle camera drift, calm pacing",
    ],
    [
      "Mood",
      "Monsoon window",
      "Rain streaks down a window, blurred green hills beyond, a cup of tea in the foreground, slow rack focus from glass to hills",
    ],
    [
      "Action",
      "Skate bowl line",
      "Skateboarder carves through an empty drained pool, low fisheye follow cam, golden hour, dust hanging in the air, energetic but smooth",
    ],
  ],
};

const toStarter = ([tag, title, prompt]: StarterRow): Starter => ({ tag, title, prompt });

export const STARTERS: Record<Surface, Starter[]> = {
  image: STARTER_ROWS.image.map(toStarter),
  video: STARTER_ROWS.video.map(toStarter),
};

/** A random handful of starter cards for the empty gallery. */
export function pickStarters(surface: Surface, count = 3): Starter[] {
  const deck = STARTERS[surface].slice();
  // Fisher-Yates from the front: each position takes a random card from the part not yet dealt.
  for (let dealt = 0; dealt < deck.length - 1; dealt++) {
    const from = dealt + Math.floor(Math.random() * (deck.length - dealt));
    const card = deck[from]!;
    deck[from] = deck[dealt]!;
    deck[dealt] = card;
  }
  return deck.slice(0, count);
}

// ---- settings: labels and value formatting --------------------------------------------------

/** Display names for dials; `pill` is the shorter name used on composer pills. */
const DIAL_NAMES: Record<string, { label: string; pill?: string }> = {
  aspectRatio: { label: "Aspect ratio" },
  resolution: { label: "Resolution" },
  outputFormat: { label: "Format" },
  duration: { label: "Duration" },
  generateAudio: { label: "Generate audio", pill: "Audio" },
  batchSize: { label: "Takes" },
  enhancePrompt: { label: "Enhance prompt" },
  thinking: { label: "Thinking" },
  numImages: { label: "Images" },
  sound: { label: "Sound" },
  cfgScale: { label: "CFG" },
  multiShots: { label: "Multi-shot" },
  keepOriginalSound: { label: "Keep original sound" },
  characterOrientation: { label: "Orientation" },
};

/** "someDialKey" → "Some dial key" for dials without a curated name. */
function humanize(key: string): string {
  const spaced = key.replace(/[A-Z]/g, (capital) => ` ${capital}`);
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export const settingLabel = (dial: string): string => DIAL_NAMES[dial]?.label ?? humanize(dial);

export const settingPillLabel = (dial: string): string => DIAL_NAMES[dial]?.pill ?? settingLabel(dial);

/** How a dial value reads in the UI: On/Off, "5s", "2K", "PNG", "Auto". */
export function settingValueLabel(dial: string, value: unknown): string {
  if (value === true || value === false) return value ? "On" : "Off";
  if (dial === "duration") return `${value}s`;
  if (typeof value === "number") return `${value}`;
  const text = `${value}`;
  const shout = dial === "outputFormat" || /^\d+k$/.test(text);
  return text === "auto" ? "Auto" : shout ? text.toUpperCase() : text;
}

// ---- media roles ----------------------------------------------------------------------------

export const ASSET_KINDS = ["image", "video", "audio"] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

const STILLS = "image/jpeg,image/png,image/webp,image/gif";

interface RoleInfo {
  label: string;
  /** Badge on a thumbnail in the composer tray. */
  tag: string;
  kind: AssetKind;
  /** Lower-case plural for counts ("3 references"). */
  plural: string;
  /** Word used in a model's one-line description. */
  phrase: string;
  /** File picker filter. */
  accept: string;
}

const ROLE_INFO: Record<MediaRole, RoleInfo> = {
  start: { label: "Start frame", tag: "START", kind: "image", plural: "start frames", phrase: "frames", accept: STILLS },
  end: { label: "End frame", tag: "END", kind: "image", plural: "end frames", phrase: "frames", accept: STILLS },
  reference: { label: "Reference", tag: "REF", kind: "image", plural: "references", phrase: "references", accept: STILLS },
  video: { label: "Video", tag: "VIDEO", kind: "video", plural: "clips", phrase: "clips", accept: "video/mp4" },
  audio: { label: "Audio", tag: "AUDIO", kind: "audio", plural: "audio tracks", phrase: "audio", accept: "audio/wav,audio/x-wav" },
};

function perRole<V>(field: (info: RoleInfo) => V): Record<MediaRole, V> {
  const table = {} as Record<MediaRole, V>;
  for (const role of Object.keys(ROLE_INFO) as MediaRole[]) table[role] = field(ROLE_INFO[role]);
  return table;
}

export const ROLE_LABELS = perRole((info) => info.label);
export const ROLE_TAGS = perRole((info) => info.tag);
export const ROLE_KINDS = perRole((info) => info.kind);
export const ROLE_ACCEPT = perRole((info) => info.accept);

export const roleNoun = (role: MediaRole, howMany: number): string =>
  howMany === 1 ? ROLE_INFO[role].label.toLowerCase() : ROLE_INFO[role].plural;

export const rolesOf = (model: ModelEntry): MediaRole[] => Object.keys(model.roles) as MediaRole[];

/** Role a new attachment gets when the user has not picked one. */
export function defaultRole(entry: ModelEntry): MediaRole {
  const { roles, surface } = entry;
  if (roles.reference && surface === "image") return "reference";
  if (roles.start) return "start";
  const [first] = rolesOf(entry);
  return first ?? "reference";
}

// ---- aspect ratios --------------------------------------------------------------------------

function parseRatio(value: string): [string, string] | null {
  const parts = /^(\d+):(\d+)$/.exec(value);
  return parts ? [parts[1]!, parts[2]!] : null;
}

/** Size of the little ratio glyph: longest side 14 px, shortest side at least 5 px. */
export function ratioBox(ratioText: string) {
  const ratio = parseRatio(ratioText);
  if (!ratio) return null;
  const [w, h] = ratio.map(Number) as [number, number];
  const unit = 14 / Math.max(w, h);
  const side = (n: number) => Math.max(5, Math.round(n * unit));
  return { width: side(w), height: side(h) };
}

/** "16:9" → "16 / 9" for CSS aspect-ratio; anything else gives the fallback. */
export const ratioToCss = (stored: unknown, fallback: string): string =>
  parseRatio(String(stored ?? ""))?.join(" / ") ?? fallback;

// ---- model summaries ------------------------------------------------------------------------

/** "a", "a or b", "a, b or c" */
function listWithOr(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  const last = items[items.length - 1];
  return items.slice(0, -1).join(", ") + " or " + last;
}

/** One line under a model's name in the picker, e.g. "Video from a prompt, frames or references · to 1080p, 4–10s". */
export function describeModel(entry: ModelEntry): string {
  const phrases = Array.from(new Set(rolesOf(entry).map((role) => ROLE_INFO[role].phrase)));
  const what = entry.surface === "image" ? "Images from a prompt" : "Video from a prompt";
  const source = phrases.length > 0 ? `${what}, ${listWithOr(phrases)}` : what;

  const reach: string[] = [];
  const { resolution, duration } = entry.settings;
  const topResolution = resolution?.type === "enum" ? resolution.values.at(-1) : undefined;
  if (topResolution !== undefined) reach.push("to " + settingValueLabel("resolution", topResolution));
  if (duration?.type === "range") {
    reach.push(`${duration.min}–${duration.max}s`);
  } else if (duration?.type === "enum") {
    const seconds = duration.values.map(Number).sort((a, b) => a - b);
    reach.push(seconds.join("/") + "s");
  }
  return reach.length > 0 ? `${source} · ${reach.join(", ")}` : source;
}

/** The dial that sets how many outputs one run makes, with the counts it allows. */
export interface CountSetting {
  key: string;
  kind: "enum" | "range";
  counts: number[];
}

const COUNT_DIALS = ["numImages", "batchSize"] as const;

export function countSetting(entry: ModelEntry): CountSetting | null {
  for (const key of COUNT_DIALS) {
    const dial = entry.settings[key];
    if (dial?.type === "range") {
      const steps = Math.max(0, Math.floor(dial.max - dial.min) + 1);
      return { key, kind: dial.type, counts: Array.from({ length: steps }, (_, i) => dial.min + i) };
    }
    if (dial?.type === "enum") {
      const counts = dial.values
        .map(Number)
        .filter((n) => Number.isInteger(n))
        .sort((a, b) => a - b);
      if (counts.length) return { key, kind: "enum", counts };
    }
  }
  return null;
}

/** Small caption under a run, e.g. "2K · PNG" or "1080p · 5s · Audio". */
export function metaOf(entry: ModelEntry, chosen: { [dial: string]: unknown }): string {
  const shown = (dial: string) => (chosen[dial] === undefined ? "" : settingValueLabel(dial, chosen[dial]));
  const parts =
    entry.surface === "image"
      ? [shown("resolution"), shown("outputFormat")]
      : [shown("resolution"), shown("duration"), chosen.generateAudio === true ? "Audio" : ""];
  return parts.filter((part) => part !== "").join(" · ");
}

/** "m:ss" length badge for video tiles. */
export function durationBadge(chosen: { [dial: string]: unknown }): string | undefined {
  if (chosen.duration === undefined) return undefined;
  const total = Number(chosen.duration);
  if (!Number.isFinite(total)) return undefined;
  const minutes = Math.floor(total / 60);
  const seconds = Math.max(0, Math.round(total - minutes * 60));
  return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
}
