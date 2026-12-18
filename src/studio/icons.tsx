/*
 * Studio glyphs. Every glyph sits on a 16-unit canvas and is traced with a round 1.5 stroke
 * unless it says otherwise; "ink" parts are filled instead of stroked (media cues, sparkles, dots).
 */

import type { ReactElement } from "react";

type Ink = { ink?: boolean };
type Part =
  | ({ kind: "path"; d: string } & Ink)
  | ({ kind: "rect"; x: number; y: number; w: number; h: number; r: number } & Ink)
  | ({ kind: "dot"; cx: number; cy: number; r: number } & Ink);

const line = (d: string): Part => ({ kind: "path", d });
const blot = (d: string): Part => ({ kind: "path", d, ink: true });
const frame = (x: number, y: number, w: number, h: number, r: number, ink = false): Part => ({
  kind: "rect",
  x,
  y,
  w,
  h,
  r,
  ink,
});
const ring = (cx: number, cy: number, r: number, ink = false): Part => ({ kind: "dot", cx, cy, r, ink });

const INK = { fill: "currentColor", stroke: "none" } as const;

function renderPart(part: Part, index: number): ReactElement {
  const paint = part.ink ? INK : {};
  if (part.kind === "rect") {
    return <rect key={index} x={part.x} y={part.y} width={part.w} height={part.h} rx={part.r} {...paint} />;
  }
  if (part.kind === "dot") return <circle key={index} cx={part.cx} cy={part.cy} r={part.r} {...paint} />;
  return <path key={index} d={part.d} {...paint} />;
}

function Canvas({ size, weight, children }: { size: number; weight: number; children: ReactElement[] }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={weight}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable={false}
    >
      {children}
    </svg>
  );
}

type IconProps = { size?: number };

/** Builds a fixed glyph component; `fallback` is the size used when the caller gives none. */
function glyph(fallback: number, parts: Part[], weight = 1.5) {
  return function Glyph({ size = fallback }: IconProps) {
    return (
      <Canvas size={size} weight={weight}>
        {parts.map(renderPart)}
      </Canvas>
    );
  };
}

// shared outlines
const PLAY_SHAPE = "M5 3.45v9.1a1 1 0 0 0 1.52.86l7.4-4.55a1 1 0 0 0 0-1.72l-7.4-4.55A1 1 0 0 0 5 3.45Z";
const TRAY_SHAPE = "M2.25 10.25v1.5a2.25 2.25 0 0 0 2.25 2.25h7a2.25 2.25 0 0 0 2.25-2.25v-1.5";
const HEART_SHAPE =
  "M8 13.35C5.55 11.8 2 9.35 2 6.15 2 4.35 3.35 3 5 3c1.2 0 2.3.6 3 1.65C8.7 3.6 9.8 3 11 3c1.65 0 3 1.35 3 3.15 0 3.2-3.55 5.65-6 7.2Z";
const sparkle = (x: number, y: number) =>
  `M${x} ${y}l.5 1.15 1.15.5-1.15.5-.5 1.15-.5-1.15-1.15-.5 1.15-.5Z`;

// ── media ────────────────────────────────────────────────
export const ImageIcon = glyph(16, [
  frame(1.75, 2.25, 12.5, 11.5, 3.25),
  line("M2 11.4 5.3 8.2a1.2 1.2 0 0 1 1.65 0l4.8 4.75"),
  blot(sparkle(10.9, 3.95)),
]);

export const VideoIcon = glyph(16, [
  frame(1.75, 3.75, 9, 8.5, 2.5),
  line("M10.75 6.9l2.55-1.5a.6.6 0 0 1 .95.5v4.2a.6.6 0 0 1-.95.5l-2.55-1.5"),
  ring(4.75, 6.75, 0.95, true),
]);

export const AudioIcon = glyph(16, [line("M2.5 6.5v3M5.25 4.5v7M8 2.75v10.5M10.75 5v6M13.5 6.5v3")]);

export const AssetsIcon = glyph(
  16,
  [1.75, 9].flatMap((y) => [1.75, 9].map((x) => frame(x, y, 5.25, 5.25, 1.6))),
);

export const PlayIcon = glyph(18, [blot(PLAY_SHAPE)]);
export const PlayBadgeIcon = glyph(9, [blot(PLAY_SHAPE)]);

export const WaveBadgeIcon = glyph(12, [
  frame(2, 6, 2, 4, 1, true),
  frame(5.5, 3.25, 2, 9.5, 1, true),
  frame(9, 4.75, 2, 6.5, 1, true),
  frame(12.5, 6.5, 2, 3, 1, true),
]);

// ── small controls ───────────────────────────────────────
export const CaretDownIcon = glyph(10, [line("M4.25 6.25 8 10l3.75-3.75")], 1.7);
export const CloseIcon = glyph(14, [line("M4.25 4.25l7.5 7.5M11.75 4.25l-7.5 7.5")]);
export const CheckIcon = glyph(13, [line("M3.25 8.5l3 3 6.5-7")], 1.8);
export const PlusIcon = glyph(14, [line("M8 3v10M3 8h10")]);
export const MinusIcon = glyph(14, [line("M3 8h10")]);
export const ArrowRightIcon = glyph(13, [line("M2.75 8h10.5M9 3.75 13.25 8 9 12.25")], 1.6);
export const ArrowUpIcon = glyph(15, [line("M8 13V3.25M3.75 7.5 8 3.25l4.25 4.25")], 1.8);

export const SearchIcon = glyph(14, [ring(7.1, 7.1, 4.6), line("M10.5 10.5l3.25 3.25")]);

export const KeyIcon = glyph(15, [ring(5, 8, 2.9), line("M7.9 8h6.1M12.25 8v2.1M10.25 8v1.5")]);

export const WarningIcon = glyph(14, [ring(8, 8, 6.25), line("M8 4.75v3.75"), ring(8, 11.1, 0.9, true)]);

/** "Show other ideas": one big outlined sparkle plus a small filled one. */
export const ShuffleIcon = glyph(
  14,
  [
    line(
      "M6.5 3.75c.45 2.6 1.65 3.8 4.25 4.25-2.6.45-3.8 1.65-4.25 4.25C6.05 9.65 4.85 8.45 2.25 8c2.6-.45 3.8-1.65 4.25-4.25Z",
    ),
    blot("M12.5 1.75l.5 1.25 1.25.5-1.25.5-.5 1.25-.5-1.25-1.25-.5 1.25-.5Z"),
  ],
  1.4,
);

export const RetryIcon = glyph(13, [line("M3.1 5.6A5.25 5.25 0 1 1 2.75 8"), line("M2.75 2.75v3h3")]);
export const UndoIcon = glyph(13, [line("M5.5 3.25 2.5 6.25l3 3"), line("M2.75 6.25h6.75a3.75 3.75 0 0 1 0 7.5H7.25")]);

// ── setting chips ────────────────────────────────────────
/** Resolution: viewfinder corners around a filled square. */
export const GemIcon = glyph(14, [
  line(
    "M2 5.5V4.25A2.25 2.25 0 0 1 4.25 2H5.5M10.5 2h1.25A2.25 2.25 0 0 1 14 4.25V5.5M14 10.5v1.25A2.25 2.25 0 0 1 11.75 14H10.5M5.5 14H4.25A2.25 2.25 0 0 1 2 11.75V10.5",
  ),
  frame(5.6, 5.6, 4.8, 4.8, 1.3, true),
]);

/** Duration: stopwatch. */
export const ClockIcon = glyph(14, [ring(8, 9, 5.25), line("M8 9V6.25M6.4 1.75h3.2M12.3 4.7l.85-.85")]);

/** Output format: a frame with two corner ticks. */
export const FormatIcon = glyph(14, [frame(1.75, 3.25, 12.5, 9.5, 2.5), line("M4.6 8.6v1.6h1.6M11.4 7.4V5.8H9.8")]);

export const SlidersIcon = glyph(14, [
  line("M4 2.5v11M8 2.5v11M12 2.5v11"),
  ring(4, 10, 1.7, true),
  ring(8, 5.5, 1.7, true),
  ring(12, 9, 1.7, true),
]);

// ── file actions ─────────────────────────────────────────
export const DownloadIcon = glyph(13, [line("M8 2.25v7.5M4.9 6.75 8 9.85l3.1-3.1"), line(TRAY_SHAPE)]);
export const UploadIcon = glyph(13, [line("M8 9.75v-7.5M4.9 5.35 8 2.25l3.1 3.1"), line(TRAY_SHAPE)]);

export const OpenOutIcon = glyph(13, [
  line("M7 2.75H4.75a2 2 0 0 0-2 2v6.5a2 2 0 0 0 2 2h6.5a2 2 0 0 0 2-2V9"),
  line("M9.75 2.75h3.5v3.5M13 3 7.75 8.25"),
]);

export const CopyIcon = glyph(13, [
  frame(5.5, 5.5, 8.25, 8.25, 2.25),
  line("M10.5 5.5V4.5a2.25 2.25 0 0 0-2.25-2.25H4.5A2.25 2.25 0 0 0 2.25 4.5v3.75a2.25 2.25 0 0 0 2.25 2.25h1"),
]);

export const TrashIcon = glyph(13, [
  line("M2.5 4.5h11M6 4.5V3.25a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1V4.5"),
  line("M3.9 4.5l.7 8.1A1.5 1.5 0 0 0 6.1 14h3.8a1.5 1.5 0 0 0 1.5-1.4l.7-8.1"),
]);

/** Favourite toggle: outlined, or filled once the item is a favourite. */
export function HeartIcon(props: IconProps & { filled?: boolean }) {
  const { size = 14, filled = false } = props;
  return (
    <Canvas size={size} weight={1.5}>
      {[<path key={0} d={HEART_SHAPE} fill={filled ? "currentColor" : "none"} />]}
    </Canvas>
  );
}
