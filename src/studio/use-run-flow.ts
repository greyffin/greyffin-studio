"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";

import { getModel } from "@/engine/catalog";
import { fetchQuote, submitGeneration, type QuoteResult } from "@/engine/client";
import { activeProvider, assemblePlane } from "@/engine/plane";
import { POLL_DEADLINE_MS, stopWatching, watchRequest } from "@/engine/poll";
import { providersFor } from "@/engine/routing";
import { useActive } from "@/engine/stores";

import { countSetting, durationBadge, metaOf, ratioToCss } from "./data";
import { replaceRequest, type RunRecord } from "./history";
import {
  errorMessage,
  failedRows,
  needsProvider,
  placeholderRows,
  settledRows,
  templateOf,
  type ActiveRun,
  type RunTemplate,
} from "./run-records";
import { refreshBalance } from "./money";

/** How long a freshly delivered card keeps its arrival animation flag. */
const FRESH_MS = 900;

interface FlowDeps {
  commit: (change: (rows: RunRecord[]) => RunRecord[]) => void;
  setError: Dispatch<SetStateAction<string | null>>;
  /** Opens the providers dialog; a defined `focus` also picks the provider shown first. */
  openProviders: (focus?: string | null) => void;
  feedRef: RefObject<HTMLDivElement | null>;
}

/** Keeps the first error until it is cleared, so a burst of failures shows the one that started it. */
const keepFirst = (message: string) => (shown: string | null) => shown ?? message;

function missingProviderText(modelId: string): { focus: string | null; text: string } {
  const offers = providersFor(modelId);
  if (offers.length === 0) return { focus: null, text: "No provider offers this model yet." };
  const named = offers
    .slice(0, 3)
    .map(({ name }) => name)
    .join(", ");
  const others = offers.length > 3 ? " or another provider" : "";
  return { focus: offers[0]!.id, text: `Connect ${named}${others} to use this model.` };
}

/**
 * Generation: submits the composer as one or more requests, shows cards while they are queued,
 * swaps in placeholder rows once a request id exists and follows each request until it settles.
 */
export function useRunFlow({ commit, setError, openProviders, feedRef }: FlowDeps) {
  const [queued, setQueued] = useState<ActiveRun[]>([]);
  // completed run ids that get the brief "just arrived" highlight
  const [highlighted, setHighlighted] = useState<string[]>([]);
  const mounted = useRef(true);
  const flashTimers = useRef<number[]>([]);
  const presses = useRef(0);

  useEffect(() => {
    mounted.current = true;
    const timers = flashTimers.current;
    return () => {
      mounted.current = false;
      stopWatching();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  const flash = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setHighlighted((current) => current.concat(ids));
    const timer = window.setTimeout(() => {
      setHighlighted((current) => current.filter((id) => !ids.includes(id)));
    }, FRESH_MS);
    flashTimers.current.push(timer);
  }, []);

  /** Waits for a request to finish and writes its final rows (or failed rows) into history. */
  const follow = useCallback(
    async (requestId: string, template: RunTemplate, takes: number) => {
      try {
        const status = await watchRequest(requestId, { deadline: template.createdAt + POLL_DEADLINE_MS });
        if (!mounted.current) return;
        const rows = settledRows(requestId, template, status);
        commit((list) => replaceRequest(list, requestId, rows));
        refreshBalance();
        flash(rows.filter(({ status: state }) => state === "completed").map(({ id }) => id));
        if (rows.some(({ status: state }) => state === "failed")) {
          const why = rows[0]?.error ?? "the platform reported a failure";
          setError(keepFirst(`Run not delivered — ${why}. Adjust the prompt or settings and retry.`));
        }
      } catch (caught) {
        if (!mounted.current) return;
        const message = errorMessage(caught);
        if (needsProvider(message)) openProviders();
        commit((list) => replaceRequest(list, requestId, failedRows(requestId, takes, template, message)));
        setError(keepFirst(message));
      }
    },
    [commit, flash, openProviders, setError],
  );

  /** Picks up every request still marked running in `rows` (after a reload). */
  const followRunning = useCallback(
    (rows: RunRecord[]) => {
      const byRequest = new Map<string, RunRecord[]>();
      for (const row of rows) {
        if (row.status !== "running" || !row.requestId) continue;
        const group = byRequest.get(row.requestId);
        if (group) group.push(row);
        else byRequest.set(row.requestId, [row]);
      }
      byRequest.forEach((group, requestId) => void follow(requestId, templateOf(group[0]!), group.length));
    },
    [follow],
  );

  const generate = useCallback(async (): Promise<void> => {
    const selected = useActive.getState().model;
    if (!activeProvider(selected)) {
      const missing = missingProviderText(selected);
      openProviders(missing.focus);
      setError(missing.text);
      return;
    }

    const request = assemblePlane();
    const { settings } = request;
    const prompt = request.prompt.text.trim();
    if (!prompt) return;

    const entry = getModel(request.model);
    const isVideo = entry.surface === "video";
    const ratio = ratioToCss(settings.aspectRatio, isVideo ? "16 / 9" : "4 / 3");
    const meta = metaOf(entry, settings);
    const badge = isVideo ? durationBadge(settings) : undefined;

    // A model with its own count setting renders every take in one request; otherwise one request per take.
    const countDial = countSetting(entry);
    let takes = useActive.getState().batch;
    if (countDial) takes = Math.max(1, Number(settings[countDial.key]) || 1);
    const createdAt = Date.now();
    const press = ++presses.current;
    const template: RunTemplate = {
      surface: entry.surface,
      modelId: entry.id,
      modelLabel: entry.label,
      prompt,
      ratio,
      meta,
      badge,
      settings,
      createdAt,
    };
    const cards = Array.from(
      { length: takes },
      (_, take): ActiveRun => ({
        id: `pending-${press}-${take}`,
        surface: entry.surface,
        modelLabel: entry.label,
        ratio,
        startedAt: createdAt,
      }),
    );
    const cardIds = cards.map(({ id }) => id);
    const requests = countDial ? [cardIds] : cardIds.map((id) => [id]);

    setError(null);
    setQueued((current) => [...cards, ...current]);
    feedRef.current?.scrollTo({ top: 0, behavior: "smooth" });

    const unqueue = (ids: string[]) => setQueued((current) => current.filter(({ id }) => !ids.includes(id)));

    // The provider's price for one request, asked alongside the run (the prompt never changes a price).
    // It never holds up the run: a slow or failed quote just leaves the cards without a cost.
    const quoting = fetchQuote({ ...request, prompt: { ...request.prompt, text: "" } }).catch(
      (): QuoteResult => ({ unavailable: "no quote" }),
    );
    const costFor = async (takesInRequest: number): Promise<RunTemplate["cost"]> => {
      const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 4000));
      const quote = await Promise.race([quoting, timeout]);
      if (!quote || !("amount" in quote) || !Number.isFinite(quote.amount)) return undefined;
      return { usd: quote.amount / Math.max(1, takesInRequest), provider: quote.provider };
    };

    const send = async (ids: string[]) => {
      try {
        const { requestId } = await submitGeneration(request);
        refreshBalance();
        const priced: RunTemplate = { ...template, cost: await costFor(ids.length) };
        commit((list) => [...placeholderRows(requestId, ids.length, priced), ...list]);
        unqueue(ids);
        await follow(requestId, priced, ids.length);
      } catch (caught) {
        if (!mounted.current) return;
        const message = errorMessage(caught);
        if (needsProvider(message)) openProviders();
        setError(keepFirst(message));
      } finally {
        if (mounted.current) unqueue(ids);
      }
    };

    await Promise.all(requests.map(send));
  }, [commit, feedRef, follow, openProviders, setError]);

  return { queued, freshIds: highlighted, generate, followRunning };
}
