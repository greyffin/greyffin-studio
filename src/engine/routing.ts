import { getModel } from "./catalog";
import type { ModelEntry } from "./catalog/types";
import { PROVIDERS, providerMeta } from "./providers/meta";
import { byPrice } from "./providers/prices";
import type { ProviderMeta, RouteSpec } from "./providers/types";

export function routeFor(providerId: string, modelId: string): RouteSpec | null {
  const route = providerMeta(providerId)?.models[modelId];
  if (!route) return null;
  return typeof route === "string" ? { id: route } : route;
}

export function providersFor(modelId: string): ProviderMeta[] {
  return PROVIDERS.filter((provider) => provider.models[modelId] !== undefined);
}

/** The model as the chosen provider serves it: its roles and settings, with the provider's differences applied. */
export function effectiveModel(model: ModelEntry, providerId: string | null): ModelEntry {
  const route = providerId ? routeFor(providerId, model.id) : null;
  if (!route || (!route.roles && !route.settings)) return model;
  const settings = { ...model.settings };
  for (const [key, field] of Object.entries(route.settings ?? {})) {
    if (field === null) delete settings[key];
    else settings[key] = field;
  }
  return { ...model, roles: route.roles ?? model.roles, settings };
}

export function pickProvider(
  modelId: string,
  connected: readonly string[],
  preferred?: string | null,
): string | null {
  const options = providersFor(modelId).map((provider) => provider.id).filter((id) => connected.includes(id));
  if (preferred && options.includes(preferred)) return preferred;
  // No choice made for this model yet: default to the cheapest connected provider.
  return byPrice(modelId, options)[0] ?? null;
}

export function modelFor(modelId: string, providerId: string | null): ModelEntry {
  return effectiveModel(getModel(modelId), providerId);
}
