import type { SettingField } from "./types";

type Dial<K extends SettingField["type"]> = Extract<SettingField, { type: K }>;

function pickChoice(dial: Dial<"enum">, stored: unknown): string {
  const asText = typeof stored === "number" ? `${stored}` : stored;
  if (typeof asText !== "string") return dial.default;
  return dial.values.includes(asText) ? asText : dial.default;
}

function pickNumber(dial: Dial<"range">, stored: unknown): number {
  let n = Number.NaN;
  if (typeof stored === "number") n = stored;
  else if (typeof stored === "string") n = Number(stored);
  if (!Number.isFinite(n)) return dial.default;
  return n < dial.min ? dial.min : n > dial.max ? dial.max : n;
}

function pickToggle(dial: Dial<"boolean">, stored: unknown): boolean {
  return typeof stored === "boolean" ? stored : dial.default;
}

function resolveDial(dial: SettingField, stored: unknown): unknown {
  switch (dial.type) {
    case "enum":
      return pickChoice(dial, stored);
    case "range":
      return pickNumber(dial, stored);
    default:
      return pickToggle(dial, stored);
  }
}

/**
 * Turns whatever was saved for a model into a complete, valid set of values:
 * every dial the model has gets a value, and anything that does not fit falls back to the dial's default.
 */
export const parseSettings = (
  model: { settings: { [dial: string]: SettingField } },
  stored: { [dial: string]: unknown },
) =>
  Object.fromEntries(
    Object.entries(model.settings).map(([key, dial]) => [key, resolveDial(dial, stored[key])] as const),
  ) as { [dial: string]: unknown };
