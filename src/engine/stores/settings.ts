import { savedStore } from "./browser-storage";

type Values = { [dial: string]: unknown };

interface ModelSettings {
  /** Raw dial values per model id; parseSettings turns them into valid values for the model. */
  byModel: { [modelId: string]: Values };
  set(modelId: string, patch: Values): void;
}

function changesSomething(current: Values | undefined, patch: Values): boolean {
  if (!current) return true;
  return Object.keys(patch).some((key) => !Object.is(current[key], patch[key]));
}

export const useSettings = savedStore<ModelSettings, Pick<ModelSettings, "byModel">>(
  "greyffin.settings.v1",
  (setState, getState) => ({
    byModel: {},
    set(modelId, patch) {
      const { byModel } = getState();
      const current = byModel[modelId];
      if (!changesSomething(current, patch)) return;
      setState({ byModel: { ...byModel, [modelId]: { ...current, ...patch } } });
    },
  }),
  (all) => ({ byModel: all.byModel }),
);
