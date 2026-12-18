"use client";

import { type Dispatch, type SetStateAction, useCallback, useEffect, useState } from "react";

import type { RunRecord } from "./history";

/** How long the undo toast stays up after a delete. */
export const UNDO_WINDOW_MS = 6000;

/**
 * Deleting runs with a short undo window. Only the latest delete can be undone; the toast closes
 * on its own after UNDO_WINDOW_MS or on Escape.
 */
export function useUndoDelete(update: Dispatch<SetStateAction<RunRecord[]>>) {
  const [removed, setRemoved] = useState<RunRecord[] | null>(null);

  const remove = useCallback(
    (records: RunRecord[]) => {
      if (!records.length) return;
      const gone = new Set(records.map(({ id }) => id));
      update((rows) => rows.filter(({ id }) => !gone.has(id)));
      setRemoved(records);
    },
    [update],
  );

  const dismiss = useCallback(() => setRemoved(null), []);

  const undo = useCallback(() => {
    if (!removed) return;
    update((rows) => {
      const present = new Set(rows.map(({ id }) => id));
      const missing = removed.filter(({ id }) => !present.has(id));
      return missing.length === 0 ? rows : rows.concat(missing).sort((a, b) => b.createdAt - a.createdAt);
    });
    setRemoved(null);
  }, [removed, update]);

  useEffect(() => {
    if (!removed) return;
    const expiry = window.setTimeout(dismiss, UNDO_WINDOW_MS);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(expiry);
      document.removeEventListener("keydown", onKey);
    };
  }, [removed, dismiss]);

  return { removed, remove, undo, dismiss };
}
