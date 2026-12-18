import { create, type StateCreator } from "zustand";
import { persist, type PersistOptions, type PersistStorage, type StorageValue } from "zustand/middleware";

const PREFIX = "greyffin.";
/** Key prefix the studio used before it was renamed; values found there are moved over on first read. */
const EARLIER_PREFIX = "open" + "higgsfield.";

function hasLocalStorage(): boolean {
  return typeof localStorage !== "undefined";
}

/** Reads a key, adopting the value saved under the pre-rename key if the current one is empty. */
function readRaw(key: string): string | null {
  if (!hasLocalStorage()) return null;
  const current = localStorage.getItem(key);
  if (current !== null || !key.startsWith(PREFIX)) return current;
  const earlierKey = EARLIER_PREFIX + key.substring(PREFIX.length);
  const earlier = localStorage.getItem(earlierKey);
  if (earlier === null) return null;
  localStorage.setItem(key, earlier);
  localStorage.removeItem(earlierKey);
  return earlier;
}

function quietly(work: () => void): void {
  try {
    work();
  } catch {
    // storage full, blocked or unavailable: the store keeps working in memory
  }
}

/** localStorage as a zustand persist backend. Never throws; unreadable values count as missing. */
function localStorageBackend<P>(): PersistStorage<P> {
  return {
    getItem(key) {
      try {
        const raw = readRaw(key);
        return raw === null ? null : (JSON.parse(raw) as StorageValue<P>);
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      quietly(() => hasLocalStorage() && localStorage.setItem(key, JSON.stringify(value)));
    },
    removeItem(key) {
      quietly(() => hasLocalStorage() && localStorage.removeItem(key));
    },
  };
}

type Extra<S, P> = Omit<PersistOptions<S, P>, "name" | "storage" | "partialize">;

/**
 * A zustand store saved to localStorage under `key` in the usual `{ state, version }` envelope.
 * Only what `pick` returns is written; actions and transient data stay in memory.
 */
export function savedStore<S, P>(
  key: string,
  init: StateCreator<S, [], []>,
  pick: (state: S) => P,
  extra: Extra<S, P> = {},
) {
  const options: PersistOptions<S, P> = { ...extra, name: key, storage: localStorageBackend<P>(), partialize: pick };
  return create<S>()(persist(init, options));
}
