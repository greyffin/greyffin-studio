import type { Surface } from "@/engine/catalog";

/** 32-bit FNV-1a over UTF-16 code units: a stable number for any seed string. */
function fnv1a(text: string): number {
  let acc = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    acc = Math.imul(acc ^ text.charCodeAt(i), 0x01000193);
  }
  return acc >>> 0;
}

/** Small deterministic generator of floats in [0, 1), so the same seed always paints the same card. */
function seededRandom(seed: number): () => number {
  const scramble = (x: number) => {
    const a = Math.imul(x ^ (x >>> 15), x | 1);
    return a ^ (a + Math.imul(a ^ (a >>> 7), a | 61));
  };
  let state = seed || 1;
  return () => {
    state = scramble(state);
    return ((state ^ (state >>> 14)) >>> 0) / 2 ** 32;
  };
}

const oklch = (l: number, c: number, h: number, alpha?: number) =>
  alpha === undefined ? `oklch(${l} ${c} ${h})` : `oklch(${l} ${c} ${h} / ${alpha})`;

const glow = (size: string, x: number, y: number, color: string, fadeAt: number) =>
  `radial-gradient(${size} at ${x}% ${y}%, ${color}, transparent ${fadeAt}%)`;

/**
 * Placeholder artwork for a run while it renders (and for starter cards): layered gradients around `hue`,
 * jittered by the seed. Video cards get a faint horizontal scan band on top.
 */
export function artFor(surface: Surface, hue: number, seed: string): string {
  const next = seededRandom(fnv1a(seed));
  const around = (offset: number, spread: number) => (hue + offset + Math.round(next() * spread)) % 360;
  const between = (low: number, spread: number) => low + Math.round(next() * spread);

  // Draw order matters: it fixes which random number feeds which value.
  const accentHue = around(36, 44);
  const shadowHue = around(14, 22);
  const contrastHue = around(165, 40);
  const key = { x: between(10, 28), y: between(4, 22) };
  const fill = { x: between(66, 28), y: between(70, 26) };
  const spark = { x: between(15, 70), y: between(30, 55) };
  const angle = between(138, 44);

  const layers = [
    glow("115% 88%", key.x, key.y, oklch(0.76, 0.16, hue, 0.68), 55),
    glow("88% 78%", fill.x, fill.y, oklch(0.52, 0.14, accentHue, 0.62), 60),
    glow("26% 24%", spark.x, spark.y, oklch(0.5, 0.15, contrastHue, 0.3), 70),
    glow("150% 120%", 50, 125, oklch(0.1, 0.02, shadowHue, 0.9), 68),
    `linear-gradient(${angle}deg, ${oklch(0.38, 0.09, hue)}, ${oklch(0.17, 0.04, shadowHue)})`,
  ];
  const scanBand = `linear-gradient(180deg, transparent 46%, ${oklch(0.8, 0.1, hue, 0.07)} 50%, transparent 54%)`;
  return (surface === "video" ? [scanBand, ...layers] : layers).join(", ");
}

/** Artwork whose hue also comes from the seed. */
export const swatchFor = (surface: Surface, seed: string): string => artFor(surface, fnv1a(seed) % 360, seed);

const GRAIN_SVG = [
  "<svg xmlns='http://www.w3.org/2000/svg' width='128' height='128'>",
  "<filter id='n'>",
  "<feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/>",
  "<feColorMatrix type='saturate' values='0'/>",
  "</filter>",
  "<rect width='100%' height='100%' filter='url(#n)' opacity='0.5'/>",
  "</svg>",
].join("");

/** Film-grain noise tile as a CSS url(); only the characters that break a data URI are escaped. */
export const GRAIN_URI = `url("data:image/svg+xml,${GRAIN_SVG.replace(
  /[<>%#]/g,
  (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase(),
)}")`;
