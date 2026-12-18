import { getModel, hasModel, type Surface } from "../catalog";
import { savedStore } from "./browser-storage";

const BATCH_RANGE = { min: 1, max: 4 } as const;
/** Most takes one press of Generate can start. */
export const MAX_BATCH = BATCH_RANGE.max;
const FALLBACK_MODEL = "seedance-2.5";

interface Selection {
  surface: Surface;
  model: string;
  batch: number;
  /** Provider the user chose per model, when a model is offered by more than one connected provider. */
  via: { [modelId: string]: string };
}

interface SelectionStore extends Selection {
  setModel(id: string): void;
  setVia(modelId: string, providerId: string): void;
  setBatch(count: number): void;
}

const toBatch = (count: number) => Math.max(BATCH_RANGE.min, Math.min(BATCH_RANGE.max, Math.round(count)));

export const useActive = savedStore<SelectionStore, Selection>(
  "greyffin.active.v2",
  (setState, getState) => ({
    surface: "video",
    model: FALLBACK_MODEL,
    batch: 1,
    via: {},
    setModel(id) {
      const entry = getModel(id);
      const now = getState();
      if (now.model === entry.id && now.surface === entry.surface) return;
      setState({ model: entry.id, surface: entry.surface });
    },
    setVia(modelId, providerId) {
      setState({ via: Object.assign({}, getState().via, { [modelId]: providerId }) });
    },
    setBatch(count) {
      const batch = toBatch(count);
      if (getState().batch !== batch) setState({ batch });
    },
  }),
  ({ surface, model, batch, via }) => ({ surface, model, batch, via }),
  {
    // A model removed from the catalog since the last visit falls back to the default.
    onRehydrateStorage: () => (restored) => {
      if (restored && !hasModel(restored.model)) restored.setModel(FALLBACK_MODEL);
    },
  },
);
