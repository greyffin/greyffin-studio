import { create as createStore } from "zustand";

import { fetchConnections, type Connection } from "../client";

interface ConnectionsStore {
  /** False until the first answer (or failure) from /api/providers. */
  loaded: boolean;
  list: Connection[];
  set: (list: Connection[]) => void;
  refresh: () => Promise<void>;
}

/** Provider keys the server holds. Not persisted: the server is the source of truth. */
export const useConnections = createStore<ConnectionsStore>()((setState) => {
  const replace = (list: Connection[]) => setState({ loaded: true, list });
  return {
    loaded: false,
    list: [],
    set: replace,
    async refresh() {
      let fresh: Connection[] | null = null;
      try {
        fresh = await fetchConnections();
      } catch {
        setState({ loaded: true });
        return;
      }
      replace(fresh);
    },
  };
});
