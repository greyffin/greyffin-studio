"use client";

import { type CSSProperties, useState } from "react";

import type { RunRecord } from "./history";
import { DownloadIcon, HeartIcon, TrashIcon, CloseIcon, PlayBadgeIcon } from "./icons";

const CLEAR_LABEL = "Clear selection";

/** Thumbnails shown in the little stack next to the count. */
const STACK_SIZE = 3;

/** How far a bulk download has got. */
export type SaveProgress = { done: number; total: number };

function downloadText(progress: SaveProgress | null, withFile: number, count: number): string {
  if (progress) return `Saving ${progress.done} of ${progress.total}`;
  if (withFile === 0) return "Nothing here to download";
  return withFile < count ? `Download ${withFile} of ${count}` : "Download";
}

function Thumb({ record, depth }: { record: RunRecord; depth: number }) {
  const [url] = record.urls;
  let face = null;
  if (record.kind === "image" && url) {
    // eslint-disable-next-line @next/next/no-img-element -- remote run media
    face = <img src={url} alt="" />;
  } else if (record.kind === "video") {
    face = <span className="gs-bulk-chip-play"><PlayBadgeIcon size={7} /></span>;
  }
  return (
    <span className="gs-bulk-chip" style={{ "--depth": depth, background: record.art } as CSSProperties}>
      {face}
    </span>
  );
}

/**
 * Bulk actions for the picked cards. It stays mounted (inert) when nothing is picked so it can
 * animate out, still showing the last picks while it does.
 */
interface SelectionBarProps {
  /** picked runs, in pick order */
  records: RunRecord[];
  /** progress of a running bulk download, if any */
  saving: null | SaveProgress;
  onDownload(): void;
  onFavorite(): void;
  onDelete(): void;
  onClose(): void;
}

export function SelectionBar(props: SelectionBarProps) {
  const { records, saving, onDownload, onFavorite, onDelete, onClose } = props;
  const active = records.length > 0;
  const [lastPicked, setLastPicked] = useState(records);
  if (active && lastPicked !== records) setLastPicked(records);
  const shown = active ? records : lastPicked;

  const { length: count } = shown;
  const withFile = shown.filter(({ urls }) => urls[0]).length;
  const allFavorite = shown.every(({ favorite }) => favorite === true);
  const runs = count === 1 ? "run" : "runs";
  const saveLabel = downloadText(saving, withFile, count);
  const stack = shown.slice(-STACK_SIZE);

  return (
    <div className="gs-bulk" role="group" aria-label="Bulk actions" data-on={active} inert={!active}>
      <p className="gs-bulk-count" role="status">
        <span className="gs-bulk-stack" aria-hidden>
          {stack.map((record, position) => (
            <Thumb key={record.id} record={record} depth={stack.length - 1 - position} />
          ))}
        </span>
        <span className="gs-bulk-text">
          <span key={count} className="gs-bulk-n">
            {count}
          </span>{" "}
          selected
        </span>
      </p>

      <span className="gs-bulk-sep" aria-hidden />

      <span className="gs-bulk-slot gs-tip" data-tip={saveLabel}>
        <button
          type="button"
          className="gs-bulk-btn gs-bulk-btn--wide"
          disabled={withFile === 0 || saving !== null}
          onClick={onDownload}
          aria-label={saveLabel}
        >
          {saving ? <span className="gs-spinner" aria-hidden /> : <DownloadIcon size={15} />}
          <span className="gs-bulk-btn-label">{saving ? `${saving.done}/${saving.total}` : "Download"}</span>
        </button>
      </span>

      <button
        type="button"
        className="gs-bulk-btn gs-tip"
        data-tip={allFavorite ? `Remove ${count} ${runs} from favorites` : `Save ${count} ${runs} to favorites`}
        data-on={allFavorite}
        aria-pressed={allFavorite}
        aria-label={allFavorite ? "Remove from favorites" : "Save to favorites"}
        onClick={onFavorite}
      >
        <HeartIcon size={16} filled={allFavorite} />
      </button>

      <button
        type="button"
        className="gs-bulk-btn gs-bulk-btn--danger gs-tip"
        data-tip={`Delete ${count} ${runs}`}
        aria-label={`Delete ${count} ${runs}`}
        onClick={onDelete}
      >
        <TrashIcon size={15} />
      </button>

      <span className="gs-bulk-sep" aria-hidden />

      <button
        type="button"
        className="gs-bulk-btn gs-bulk-btn--quiet gs-tip gs-tip--end"
        onClick={onClose}
        aria-label={CLEAR_LABEL}
        data-tip={`${CLEAR_LABEL} · Esc`}
      >
        <CloseIcon size={14} />
      </button>
    </div>
  );
}
