"use client";

import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";

import { MODELS } from "@/engine/catalog";
import { activeProvider } from "@/engine/plane";
import { modelFor } from "@/engine/routing";
import { useActive, useConnections, useImagePrompt, useSettings, useVideoPrompt } from "@/engine/stores";

import { GRAIN_URI } from "./artwork";
import { Composer } from "./composer";
import { CROSS_VIEWS, type GalleryView } from "./data";
import { Gallery } from "./gallery";
import { stepRun, type RunRecord } from "./history";
import { ProvidersDialog } from "./providers-dialog";
import { SelectionBar } from "./selection-bar";
import { Topbar } from "./topbar";
import { UndoToast } from "./undo-toast";
import { useDownloads } from "./use-downloads";
import { usePicks } from "./use-picks";
import { useRunFlow } from "./use-run-flow";
import { useRunHistory } from "./use-run-history";
import { useUndoDelete } from "./use-undo-delete";
import { Viewer } from "./viewer";

export type { ActiveRun } from "./run-records";

const promptStore = (surface: RunRecord["surface"]) => (surface === "image" ? useImagePrompt : useVideoPrompt);

/** Which history rows a gallery scope shows. */
function rowsFor(view: GalleryView, rows: RunRecord[]): RunRecord[] {
  switch (view) {
    case "assets":
      return rows;
    case "favorites":
      return rows.filter(({ favorite }) => favorite === true);
    default:
      return rows.filter(({ surface }) => surface === view);
  }
}

/** The whole studio: header, gallery, composer dock, viewer and providers dialog, and the state between them. */
export function StudioApp({ fontClassName = "" }: { fontClassName?: string }) {
  const { surface, modelId, setModel, via } = useActive(
    useShallow((s) => ({ surface: s.surface, modelId: s.model, setModel: s.setModel, via: s.via[s.model] })),
  );
  const {
    list: connections,
    loaded: connectionsLoaded,
    refresh: refreshConnections,
  } = useConnections(useShallow(({ list, loaded, refresh }) => ({ list, loaded, refresh })));
  const applySettings = useSettings(({ set }) => set);

  // activeProvider reads the stores directly; `via` and `connections` are listed so it is recomputed when they change.
  const providerId = useMemo(() => activeProvider(modelId), [modelId, via, connections]); // eslint-disable-line react-hooks/exhaustive-deps
  const model = modelFor(modelId, providerId);

  const [view, setView] = useState<GalleryView>(() => surface);
  const [error, setError] = useState<null | string>(null);
  // id of the run open in the viewer, if any
  const [openRunId, setOpenRunId] = useState<null | string>(null);
  // bumped to ask the composer to focus its prompt
  const [focusTick, setFocusTick] = useState(0);
  const [providers, setProviders] = useState<{ open: boolean; focus: string | null }>({ open: false, focus: null });
  const feedRef = useRef<HTMLDivElement>(null);

  const openProviders = useCallback((focus?: string | null) => {
    setProviders((current) => ({ open: true, focus: focus === undefined ? current.focus : focus }));
  }, []);

  const history = useRunHistory();
  const flow = useRunFlow({ commit: history.commit, setError, openProviders, feedRef });
  const trash = useUndoDelete(history.update);
  const { progress, downloadOne, downloadAll } = useDownloads(setError);

  // Switching surface in the composer moves the gallery along, except from the cross-surface scopes.
  useEffect(() => {
    setView((was) => (CROSS_VIEWS.has(was) ? was : surface));
  }, [surface]);

  useEffect(() => {
    void refreshConnections().then(() => {
      if (useConnections.getState().list.length === 0) openProviders(undefined);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const { queued, freshIds, generate, followRunning } = flow;
  useEffect(() => {
    if (history.ready) followRunning(history.latest.current);
  }, [history.ready, history.latest, followRunning]);

  const rows = history.rows;
  const visible = useMemo(() => rowsFor(view, rows), [view, rows]);
  const picks = usePicks(visible, view, openRunId !== null);

  const changeView = useCallback(
    (next: GalleryView) => {
      setView(next);
      feedRef.current?.scrollTo({ top: 0 });
      const crossesSurface = !CROSS_VIEWS.has(next) && next !== surface;
      const firstModel = crossesSurface ? MODELS.find((entry) => entry.surface === next) : undefined;
      if (firstModel !== undefined) setModel(firstModel.id);
    },
    [setModel, surface],
  );

  /** Loads a run's model, settings and prompt back into the composer. */
  const reuse = useCallback(
    (record: RunRecord) => {
      if (MODELS.some(({ id }) => id === record.modelId)) {
        setModel(record.modelId);
        const { settings } = record;
        if (settings) applySettings(record.modelId, settings);
      }
      promptStore(record.surface).getState().setText(record.prompt);
      setOpenRunId(null);
      setError(null);
      setFocusTick((tick) => tick + 1);
    },
    [setModel, applySettings],
  );

  const startFromIdea = useCallback(
    (text: string) => {
      promptStore(surface).getState().setText(text);
      setError(null);
      setFocusTick((tick) => tick + 1);
    },
    [surface],
  );

  const { update } = history;
  const setFavorite = useCallback(
    (ids: ReadonlySet<string>, favorite: (row: RunRecord) => boolean) => {
      update((list) => list.map((row) => (ids.has(row.id) ? { ...row, favorite: favorite(row) } : row)));
    },
    [update],
  );
  const flipFavorite = useCallback(
    ({ id }: RunRecord) => setFavorite(new Set([id]), (row) => !row.favorite),
    [setFavorite],
  );

  const { remove } = trash;
  const removeOne = useCallback((record: RunRecord) => remove([record]), [remove]);

  // Picked rows in pick order, skipping any that have gone from history.
  const pickedRows = useMemo(() => {
    const byId = new Map(rows.map((row) => [row.id, row]));
    return picks.ids.flatMap((id) => byId.get(id) ?? []);
  }, [picks.ids, rows]);

  // Stars every picked run, or un-stars them all when every one is already starred.
  const starPicked = useCallback(() => {
    const allStarred = pickedRows.every(({ favorite }) => favorite === true);
    setFavorite(new Set(picks.ids), () => !allStarred);
  }, [pickedRows, picks.ids, setFavorite]);

  const { clear: clearPicks } = picks;
  const trashPicked = useCallback(() => {
    remove(pickedRows);
    clearPicks();
  }, [remove, pickedRows, clearPicks]);

  const downloadPicked = useCallback(() => void downloadAll(pickedRows), [downloadAll, pickedRows]);
  const startGenerate = useCallback(() => void generate(), [generate]);
  const openRun = useCallback((id: string) => setOpenRunId(id), []);
  const closeRun = useCallback(() => setOpenRunId(null), []);
  const showProviders = useCallback(() => openProviders(null), [openProviders]);

  const browsable = useMemo(() => visible.filter(({ status }) => status !== "running"), [visible]);
  let viewing: RunRecord | null = null;
  let previous: RunRecord | null = null;
  let following: RunRecord | null = null;
  if (openRunId !== null) {
    viewing = rows.find((row) => row.id === openRunId && row.status !== "running") ?? null;
    previous = stepRun(browsable, openRunId, -1);
    following = stepRun(browsable, openRunId, 1);
  }

  const queuedHere = useMemo(
    () => queued.filter((run) => view === "assets" || run.surface === view),
    [queued, view],
  );
  const busy = queued.length > 0 || rows.some(({ status }) => status === "running");

  return (
    <div className={`gs ${fontClassName}`} style={{ "--gs-grain": GRAIN_URI } as CSSProperties}>
      <div className="gs-app">
        <main className="gs-workspace">
          <Topbar
            view={view}
            onView={changeView}
            busy={busy}
            connectedCount={connectionsLoaded ? connections.length : -1}
            onKeys={showProviders}
          />

          <Gallery
            view={view}
            surface={surface}
            items={visible}
            runs={queuedHere}
            freshIds={freshIds}
            picked={picks.idSet}
            onOpen={openRun}
            onPick={picks.toggle}
            onReuse={reuse}
            onFavorite={flipFavorite}
            onDownload={downloadOne}
            onDelete={removeOne}
            onStarter={startFromIdea}
            galleryRef={feedRef}
          />

          <Composer
            surface={surface}
            model={model}
            providerId={providerId}
            onConnect={openProviders}
            generating={busy}
            error={error}
            focusNonce={focusTick}
            history={rows}
            selecting={picks.ids.length > 0}
            selection={
              <SelectionBar
                records={pickedRows}
                saving={progress}
                onDownload={downloadPicked}
                onFavorite={starPicked}
                onDelete={trashPicked}
                onClose={clearPicks}
              />
            }
            onError={setError}
            onGenerate={startGenerate}
            notice={
              trash.removed && <UndoToast records={trash.removed} onUndo={trash.undo} onDismiss={trash.dismiss} />
            }
          />
        </main>

        {viewing && (
          <Viewer
            item={viewing}
            onPrev={previous === null ? undefined : () => setOpenRunId(previous.id)}
            onNext={following === null ? undefined : () => setOpenRunId(following.id)}
            onClose={closeRun}
            onReuse={() => reuse(viewing)}
            onFavorite={() => flipFavorite(viewing)}
            onDelete={() => {
              closeRun();
              removeOne(viewing);
            }}
          />
        )}
        {providers.open && (
          <ProvidersDialog
            focus={providers.focus}
            onClose={() => {
              setProviders((current) => ({ ...current, open: false }));
              if (activeProvider(useActive.getState().model)) setError(null);
            }}
          />
        )}
      </div>
    </div>
  );
}
