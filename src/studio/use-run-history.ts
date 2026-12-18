"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

import { loadHistory, mergeHistory, saveHistory, type RunRecord } from "./history";

type Change = (rows: RunRecord[]) => RunRecord[];

export interface RunHistory {
  rows: RunRecord[];
  /** False until the stored history has been read (or failed to read). */
  ready: boolean;
  /** The rows as of the last render, for effects that must not re-run on every change. */
  latest: { readonly current: RunRecord[] };
  /** Plain state update; the rows are saved by the effect below once history is ready. */
  update: Dispatch<SetStateAction<RunRecord[]>>;
  /** Update that writes the result to storage immediately (run results must survive a quick reload). */
  commit: (change: Change) => void;
}

/** The gallery's run history: read once from IndexedDB/localStorage, merged with anything added meanwhile, saved on change. */
export function useRunHistory(): RunHistory {
  const [rows, update] = useState<RunRecord[]>([]);
  const [ready, setReady] = useState(false);
  const latest = useRef(rows);

  useEffect(() => {
    latest.current = rows;
  });

  useEffect(() => {
    let cancelled = false;
    const finish = () => {
      if (!cancelled) setReady(true);
    };
    loadHistory().then((stored) => {
      if (cancelled) return;
      update((onScreen) => mergeHistory(stored, onScreen));
      finish();
    }, finish);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (ready) void saveHistory(rows);
  }, [ready, rows]);

  const commit = useCallback((change: Change) => {
    update((current) => {
      const next = change(current);
      void saveHistory(next);
      return next;
    });
  }, []);

  return { rows, ready, latest, update, commit };
}
