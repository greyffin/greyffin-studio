"use client";

import { memo, useEffect, useMemo, useState, type CSSProperties, type RefObject } from "react";
import { useVirtualizer as useRowWindow } from "@tanstack/react-virtual";

import type { Surface } from "@/engine/catalog";

import { CROSS_VIEWS, STARTERS, SURFACE_LABELS, pickStarters, type GalleryView, type Starter } from "./data";
import { PendingCard, ResultCard, type CardActions } from "./gallery-card";
import type { RunRecord } from "./history";
import { ArrowRightIcon, ShuffleIcon } from "./icons";
import type { ActiveRun } from "./run-records";

/** Gap between cards, both ways (kept in step with column-gap in gallery.css). */
const GAP = 16;

const EMPTY_COPY: Record<GalleryView, readonly [title: string, hint: string]> = {
  image: ["Start with a shot", "Pick a starter or write your own below. Every result is saved on this computer."],
  video: ["Start with a scene", "Pick a starter or write your own below. Every clip is saved on this computer."],
  assets: ["Nothing here yet", "Images and clips you generate collect here, newest first."],
  favorites: [
    "No favorites yet",
    "Tap the heart on any result to keep it here. Favorites are never trimmed from history.",
  ],
};

/** Column count and card shape (width / height) for the feed's inner width; 0 means not measured yet. */
function layoutFor(width: number): { columns: number; shape: number } {
  if (width > 0 && width < 560) return { columns: 2, shape: 4 / 5 };
  if (width > 0 && width < 980) return { columns: 3, shape: 4 / 3 };
  return { columns: 4, shape: 4 / 3 };
}

type Cell = { key: string; run: ActiveRun } | { key: string; item: RunRecord; index: number };

/** Queued cards first, then history; history rows still rendering show as pending cards too. */
function cellsOf(queued: ActiveRun[], items: RunRecord[]): Cell[] {
  const fromHistory = items.map((item, index): Cell => {
    if (item.status !== "running") return { key: item.id, item, index };
    const { id, surface, modelLabel, ratio, createdAt: startedAt } = item;
    return { key: id, run: { id, surface, modelLabel, ratio, startedAt } };
  });
  return [...queued.map((run): Cell => ({ key: run.id, run })), ...fromHistory];
}

/** Content-box width of an element, kept up to date as it resizes. */
function useContentWidth(ref: RefObject<HTMLElement | null>): number {
  const [contentWidth, setContentWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const read = () => {
      const { paddingLeft, paddingRight } = getComputedStyle(element);
      const inner = element.clientWidth - (parseFloat(paddingLeft) + parseFloat(paddingRight));
      setContentWidth(Math.max(0, inner));
    };
    read();
    const watcher = new ResizeObserver(read);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [ref]);
  return contentWidth;
}

interface GalleryProps extends CardActions {
  view: GalleryView;
  surface: Surface;
  items: RunRecord[];
  runs: ActiveRun[];
  freshIds: string[];
  /** ids of the picked runs */
  picked: ReadonlySet<RunRecord["id"]>;
  onStarter(prompt: string): void;
  /** the scrolling element, shared with the studio so it can jump back to the top */
  galleryRef: RefObject<null | HTMLDivElement>;
}

/** The scrolling gallery panel (the tab panel of the header's scope tabs). */
export const Gallery = memo(function Gallery({ view, surface, onStarter, galleryRef, ...feed }: GalleryProps) {
  const empty = feed.items.length === 0 && feed.runs.length === 0;
  return (
    <div
      id="gs-panel"
      role="tabpanel"
      aria-labelledby={`gs-tab-${view}`}
      className="gs-feed gs-scroll"
      ref={galleryRef}
    >
      {empty ? (
        <EmptyState key={view} view={view} surface={surface} onStarter={onStarter} />
      ) : (
        <FeedRows key={view} scroller={galleryRef} {...feed} />
      )}
    </div>
  );
});

/** Only the rows near the viewport are mounted; each row is a grid placed at its offset. */
function FeedRows({
  scroller,
  runs,
  items,
  freshIds,
  picked,
  ...actions
}: Omit<GalleryProps, "view" | "surface" | "onStarter" | "galleryRef"> & {
  scroller: RefObject<HTMLDivElement | null>;
}) {
  const width = useContentWidth(scroller);
  const cells = useMemo(() => cellsOf(runs, items), [runs, items]);
  const { columns, shape } = layoutFor(width);
  const rowCount = Math.max(1, Math.ceil(cells.length / columns));
  const selecting = picked.size !== 0;
  // card height from the measured width; a fixed guess until the first measurement
  const cardHeight = width > 0 ? (width - GAP * (columns - 1)) / columns / shape : null;

  const rowWindow = useRowWindow({
    count: rowCount,
    overscan: 4,
    getScrollElement: () => scroller.current,
    // every row but the last carries the gap below it
    estimateSize: (row) => (cardHeight === null ? 240 : cardHeight + (row < rowCount - 1 ? GAP : 0)),
  });

  useEffect(() => {
    rowWindow.measure();
  }, [width, cells, rowWindow]);

  return (
    <div className="gs-feed-track" style={{ height: rowWindow.getTotalSize() }}>
      {rowWindow.getVirtualItems().map((row) => {
        const start = row.index * columns;
        const rowStyle = { "--row-cols": columns, "--card-shape": shape, transform: `translateY(${row.start}px)` };
        return (
          <div key={row.key} className="gs-feed-row" data-selecting={selecting} style={rowStyle as CSSProperties}>
            {cells.slice(start, start + columns).map((cell) =>
              "run" in cell ? (
                <PendingCard key={cell.key} run={cell.run} />
              ) : (
                <ResultCard
                  key={cell.key}
                  item={cell.item}
                  index={cell.index}
                  shape={shape}
                  fresh={freshIds.includes(cell.item.id)}
                  picked={picked.has(cell.item.id)}
                  selecting={selecting}
                  {...actions}
                />
              ),
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Empty gallery: a title and, on the image/video scopes, three random starter prompts. */
function EmptyState(props: Pick<GalleryProps, "view" | "surface" | "onStarter">) {
  const { view, surface, onStarter } = props;
  // Random picks only after mount, so server and client render the same (hidden) first three.
  const [ideas, setIdeas] = useState<Starter[] | null>(null);
  useEffect(() => setIdeas(pickStarters(surface)), [surface]);
  const [title, hint] = EMPTY_COPY[view];
  const offersIdeas = !CROSS_VIEWS.has(view);

  return (
    <div className="gs-blank">
      <div className="gs-blank-inner">
        <span className="gs-blank-kicker">{SURFACE_LABELS[surface]} studio</span>
        <h2 className="gs-blank-title">{title}</h2>
        <p className="gs-blank-hint">{hint}</p>

        {offersIdeas && (
          <>
            <ul className="gs-ideas" style={ideas ? undefined : { visibility: "hidden" }}>
              {(ideas ?? STARTERS[surface].slice(0, 3)).map((idea, position) => (
                <li key={idea.title} style={{ "--i": position } as CSSProperties}>
                  <button type="button" className="gs-idea" onClick={() => onStarter(idea.prompt)}>
                    <span className="gs-idea-tag">{idea.tag}</span>
                    <span className="gs-idea-title">{idea.title}</span>
                    <span className="gs-idea-text">{idea.prompt}</span>
                    <span className="gs-idea-cta">
                      Use this prompt <ArrowRightIcon />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="gs-ideas-shuffle" onClick={() => setIdeas(pickStarters(surface))}>
              <ShuffleIcon size={14} /> Show other ideas
            </button>
          </>
        )}
      </div>
    </div>
  );
}
