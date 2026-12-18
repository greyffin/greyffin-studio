import { parseSettings, type GenerationPlane, type MediaItem, type ModelEntry } from "./catalog";
import type { MediaByRole } from "./catalog/types";
import { modelFor, pickProvider } from "./routing";
import * as stores from "./stores";

/** The connected provider a model would run on right now, or null when none of its providers is connected. */
export function activeProvider(modelId: string): string | null {
  const connectedIds = stores.useConnections.getState().list.map(({ id }) => id);
  const preferred = stores.useActive.getState().via[modelId];
  return pickProvider(modelId, connectedIds, preferred);
}

/** Keeps attachments in order, dropping roles the model lacks and anything past a role's limit. */
function groupByRole(model: ModelEntry, attached: readonly MediaItem[]): MediaByRole {
  const grouped: MediaByRole = {};
  for (const item of attached) {
    const limit = model.roles[item.role] ?? 0;
    const bucket = (grouped[item.role] ??= []);
    if (bucket.length < limit) bucket.push(item);
  }
  for (const role of Object.keys(grouped) as (keyof typeof grouped)[]) {
    if (grouped[role]!.length === 0) delete grouped[role];
  }
  return grouped;
}

/** Snapshot of the composer as a request body for /api/generate. */
export const assemblePlane = (): GenerationPlane => {
  const { model: selectedId, surface } = stores.useActive.getState();
  const provider = activeProvider(selectedId);
  const model = modelFor(selectedId, provider);
  const isImage = surface === "image";
  const promptText = (isImage ? stores.useImagePrompt : stores.useVideoPrompt).getState().text;
  const attached = (isImage ? stores.useImageMedia : stores.useVideoMedia).getState().items;
  const stored = stores.useSettings.getState().byModel[model.id] ?? {};
  return {
    model: model.id,
    provider,
    prompt: { text: promptText },
    media: groupByRole(model, attached),
    settings: parseSettings(model, stored),
  };
};
