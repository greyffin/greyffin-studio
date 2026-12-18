import { MODELS } from "./models";
import type { ModelEntry as Entry } from "./types";

export { MODELS };
export { parseSettings } from "./parse-settings";
export type { GenerationPlane, MediaItem, MediaRole, ModelEntry, Surface } from "./types";

const lookup = new Map<string, Entry>();
for (const entry of MODELS) {
  if (!lookup.has(entry.id)) lookup.set(entry.id, entry);
}

export const hasModel = (id: string): boolean => lookup.has(id);

/** Catalog entry for an id. Throws for ids the studio does not know. */
export const getModel = (id: string): Entry => {
  const entry = lookup.get(id);
  if (entry === undefined) throw new Error(`Unknown model: ${id}`);
  return entry;
};
