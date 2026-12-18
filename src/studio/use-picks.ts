"use client";

import { useState, useRef, useMemo, useEffect, useCallback } from "react";

import type { RunRecord } from "./history";

/**
 * Which gallery cards are picked for bulk actions, in the order they were picked.
 * Shift-click extends from the last clicked card; picks outside the visible list are dropped;
 * Escape clears them unless the viewer is open (it owns Escape then).
 */
export function usePicks(visible: RunRecord[], scope: string, viewerOpen: boolean) {
  const [ids, setIds] = useState<string[]>([]);
  const anchor = useRef<number | null>(null);
  const shown = useRef(visible);

  useEffect(() => {
    shown.current = visible;
  }, [visible]);

  const visibleIds = useMemo(() => new Set(visible.map(({ id }) => id)), [visible]);
  useEffect(() => {
    setIds((current) => {
      const still = current.filter((id) => visibleIds.has(id));
      return still.length === current.length ? current : still;
    });
  }, [visibleIds]);

  const clear = useCallback(() => {
    anchor.current = null;
    setIds([]);
  }, []);

  useEffect(clear, [scope, clear]);

  const toggle = useCallback((id: string, index: number, extend: boolean) => {
    const from = anchor.current;
    anchor.current = index;
    if (extend && from !== null) {
      const [low, high] = from < index ? [from, index] : [index, from];
      const span = shown.current
        .slice(low, high + 1)
        .flatMap(({ id, status }) => (status === "running" ? [] : [id]));
      setIds((current) => {
        const have = new Set(current);
        return current.concat(span.filter((spanId) => !have.has(spanId)));
      });
      return;
    }
    setIds((current) => (current.includes(id) ? current.filter((other) => other !== id) : [...current, id]));
  }, []);

  const active = ids.length > 0;
  useEffect(() => {
    if (!active || viewerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") clear();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [active, viewerOpen, clear]);

  const idSet = useMemo(() => new Set(ids), [ids]);
  return { ids, idSet, toggle, clear };
}
