/**
 * Price of one 5-second clip in USD, per model and provider, used only to pick a default
 * provider when the user has not chosen one for a model. A choice made in the "via" menu
 * always wins. Read from each provider's own pricing pages on 2026-12-19 (720p where the
 * model offers it, otherwise its only resolution). Prices change: update this table, do not
 * treat it as a quote. Models missing here fall back to the provider order in meta.ts.
 */
export const CLIP_PRICE: Record<string, Record<string, number>> = {
  "seedance-2.5": { loopling: 0.89, wavespeed: 1.62, fal: 2.31 },
  "seedance-2.5-flash": { loopling: 0.59, wavespeed: 1.08 },
  "seedance-2": { loopling: 0.59, wavespeed: 1.08 },
  "seedance-2-fast": { loopling: 0.47, wavespeed: 0.8, fal: 1.21 },
  "seedance-2-mini": { loopling: 0.3, wavespeed: 0.48 },
  "magi-2": { loopling: 0.31, wavespeed: 0.4 },
  "wan-3": { kie: 0.4, wavespeed: 0.45, fal: 0.5 },
  "wan-3-prime": { wavespeed: 0.63 },
  "kling-3-std": { kie: 0.57, fal: 0.63 },
  "kling-3-pro": { kie: 0.76, fal: 0.84 },
  "muse-video-2": { fal: 0.4, openrouter: 0.4 },
};

/** Sorts provider ids cheapest first for a model; ids without a known price keep their order, after the priced ones. */
export function byPrice(modelId: string, providerIds: readonly string[]): string[] {
  const prices = CLIP_PRICE[modelId];
  if (!prices) return [...providerIds];
  const rank = (id: string) => prices[id] ?? Number.POSITIVE_INFINITY;
  return providerIds
    .map((id, index) => ({ id, index }))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.index - b.index)
    .map(({ id }) => id);
}
