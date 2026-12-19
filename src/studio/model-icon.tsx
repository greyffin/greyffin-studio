import { type CSSProperties, useState } from "react";

/** How a logo sits on its tile: edge to edge, or inset on a light or dark plate. */
type Plate = "fill" | "light" | "dark";

/** Logo file → [plate, model-id prefixes that use it]. No prefix here is a prefix of another. */
const LOGO_TABLE: Record<string, [Plate, string[]]> = {
  "seed.png": ["light", ["seedance", "seedream"]],
  "google.svg": ["light", ["veo"]],
  "gemini.svg": ["light", ["nano-banana"]],
  "openai.svg": ["light", ["gpt-image"]],
  "meta.svg": ["light", ["muse"]],
  "kling.png": ["fill", ["kling"]],
  "wan.png": ["light", ["wan"]],
  "minimax.svg": ["light", ["minimax"]],
  "grok.png": ["fill", ["grok"]],
  "runway.png": ["fill", ["runway"]],
  "luma.png": ["dark", ["ray"]],
  "sand.svg": ["light", ["magi"]],
  "happywan.svg": ["light", ["happywan"]],
  "happyhorse.svg": ["light", ["happy-horse"]],
  "ltx.png": ["fill", ["ltx"]],
  "pixverse.svg": ["fill", ["pixverse"]],
  "bfl.png": ["fill", ["flux"]],
  "ideogram.svg": ["fill", ["ideogram"]],
  "recraft.png": ["fill", ["recraft"]],
  "qwen.svg": ["light", ["qwen"]],
  "alibaba.svg": ["light", ["z-image"]],
  "higgsfield.png": ["fill", ["soul", "dop"]],
};

function logoFor(modelId: string): { file: string; plate: Plate } | null {
  for (const [file, [plate, prefixes]] of Object.entries(LOGO_TABLE)) {
    if (prefixes.some((prefix) => modelId.startsWith(prefix))) return { file, plate };
  }
  return null;
}

/** Stable 0–359 hue from a string (unsigned 32-bit rolling hash). */
function hashHue(source: string): number {
  let acc = 0;
  for (let i = 0; i < source.length; i += 1) acc = (Math.imul(acc, 31) + source.charCodeAt(i)) >>> 0;
  return acc % 360;
}

/**
 * Maker mark for a model: the maker's logo on a rounded tile, or the model's
 * initial on a colour derived from its id when there is no logo (or it fails to load).
 */
interface ModelIconProps {
  modelId: string;
  label?: string;
  /** edge length in px (default 18) */
  size?: number;
  /** Adds the deeper drop shadow used in the model list. */
  large?: boolean;
}

export function ModelIcon(props: ModelIconProps) {
  const { modelId, label, size = 18, large = false } = props;
  const [failed, setFailed] = useState(false);
  const logo = failed ? null : logoFor(modelId);
  const className = large ? "gs-maker gs-maker--lg" : "gs-maker";
  const tile: CSSProperties = { width: size, height: size, borderRadius: Math.max(4, Math.round(size * 0.28)) };

  if (logo) {
    return (
      <span className={className} data-tile={logo.plate} aria-hidden style={tile}>
        <img src={`/maker-logos/${logo.file}`} alt="" draggable={false} onError={() => setFailed(true)} />
      </span>
    );
  }

  const hue = hashHue(modelId);
  const initial = (label ?? modelId).trim().charAt(0).toUpperCase();
  return (
    <span
      className={className}
      aria-hidden
      style={{
        ...tile,
        fontSize: Math.round(size * 0.5),
        background: `linear-gradient(145deg, hsl(${hue} 50% 38%), hsl(${(hue + 40) % 360} 55% 20%))`,
      }}
    >
      {initial}
    </span>
  );
}
