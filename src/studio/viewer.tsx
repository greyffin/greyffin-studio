"use client";
/* eslint-disable @next/next/no-img-element -- run media is a remote or blob URL */

import { type AnimationEvent, type CSSProperties, type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";

import { settingValueLabel, settingLabel } from "./data";
import { saveFile, fileNameFor } from "./download";
import { costOf, type RunRecord, timeAgo } from "./history";
import { exactDollars, rupees } from "./money";
import { CheckIcon, CloseIcon, CopyIcon, DownloadIcon, HeartIcon, OpenOutIcon, RetryIcon, TrashIcon } from "./icons";
import { ModelIcon as ModelGlyph } from "./model-icon";

/** Fallback for the exit animation's animationend, in case it never fires. */
const EXIT_FALLBACK_MS = 420;
/** How long "Copied" shows after copying the prompt. */
const COPIED_FOR_MS = 1600;

const createdFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const CDN_REFUSED_TITLE = "The platform’s CDN refused the read — opens the file in a new tab";
const CDN_REFUSED_NOTE = "The platform’s CDN refused the read. Open the file to save it from the browser.";

type Media = HTMLImageElement | HTMLVideoElement;

/** Width / height of loaded media, or null while its size is unknown. */
function loadedAspect(media: Media): number | null {
  const isVideo = media instanceof HTMLVideoElement;
  const width = isVideo ? media.videoWidth : media.naturalWidth;
  const height = isVideo ? media.videoHeight : media.naturalHeight;
  if (width <= 0 || height <= 0) return null;
  return width / height;
}

/** The stored "w / h" ratio of a run, 3 / 2 when parts are missing. */
function storedAspect(ratio: string): number {
  const [width = 3, height = 2] = ratio.split("/").map((part) => Number.parseFloat(part));
  return width / height;
}

/** Label/value rows for the details list: every saved setting, or the summary line for older runs. */
function detailRows(item: RunRecord): Array<[label: string, value: string]> {
  if (item.settings) {
    return Object.entries(item.settings).map(([dial, value]) => [settingLabel(dial), settingValueLabel(dial, value)]);
  }
  return item.meta ? [["Output", item.meta]] : [];
}

/**
 * Plays the exit animation, then runs the chosen action once. The action runs on the panel's
 * animationend or after EXIT_FALLBACK_MS, whichever comes first.
 */
function useExit() {
  const [leaving, setLeaving] = useState(false);
  const pending = useRef<(() => void) | null>(null);

  const finish = useCallback(() => {
    const action = pending.current;
    pending.current = null;
    action?.();
  }, []);

  // Only the first exit request counts; later ones (a second click mid-animation) are ignored.
  const leave = useCallback((action: () => void) => {
    if (leaving) return;
    pending.current = action;
    setLeaving(true);
  }, [leaving]);

  useEffect(() => {
    if (!leaving) return;
    const fallback = window.setTimeout(finish, EXIT_FALLBACK_MS);
    return () => window.clearTimeout(fallback);
  }, [leaving, finish]);

  return { leaving, leave, finish };
}

type SavePhase = "saving" | "failed" | null;

/** Saving the file from the viewer; remembers a failure per run so the button can offer "Open file". */
function useViewerSave(item: RunRecord) {
  const [save, setSave] = useState<{ runId: string; phase: Exclude<SavePhase, null> } | null>(null);
  const phase: SavePhase = save && save.runId === item.id ? save.phase : null;

  const start = (url: string) => {
    setSave({ runId: item.id, phase: "saving" });
    void saveFile(url, fileNameFor(item, 0)).then((saved) => setSave(saved ? null : { runId: item.id, phase: "failed" }));
  };

  return { phase, start };
}

function DownloadLink({ url, phase, onSave }: { url: string; phase: SavePhase; onSave: () => void }) {
  const failed = phase === "failed";
  let icon = <DownloadIcon />;
  let text = "Download";
  if (phase === "saving") {
    icon = <span className="gs-spinner" aria-hidden />;
    text = "Saving";
  } else if (failed) {
    icon = <OpenOutIcon />;
    text = "Open file";
  }

  return (
    <a
      className="gs-btn-solid gs-lightbox-download"
      data-state={phase ?? undefined}
      href={url}
      download
      target={failed ? "_blank" : undefined}
      rel="noreferrer"
      title={failed ? CDN_REFUSED_TITLE : "Save the file to this device"}
      onClick={(event) => {
        // After a refused fetch the link simply opens the file in a new tab.
        if (failed) return;
        event.preventDefault();
        if (phase !== "saving") onSave();
      }}
    >
      {icon}
      {text}
    </a>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="gs-lightbox-fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** Full-screen view of one run with its prompt, settings and actions. Arrow keys step through the gallery. */
export function Viewer({
  item,
  onClose,
  onReuse,
  onFavorite,
  onDelete,
  onPrev,
  onNext,
}: {
  item: RunRecord;
  onClose: () => void;
  onReuse: () => void;
  onFavorite: () => void;
  onDelete: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const { leaving, leave, finish } = useExit();
  // Per-run view state, started afresh whenever the viewer moves to another run.
  const [frame, setFrame] = useState<{ runId: string; aspect: number | null; copied: boolean }>(() => ({
    runId: item.id,
    aspect: null,
    copied: false,
  }));
  if (frame.runId !== item.id) setFrame({ runId: item.id, aspect: null, copied: false });
  const save = useViewerSave(item);

  useEffect(() => {
    dialog.current?.showModal();
    panel.current?.focus();
  }, []);

  const copied = frame.copied;
  useEffect(() => {
    if (!copied) return;
    const reset = window.setTimeout(() => setFrame((current) => ({ ...current, copied: false })), COPIED_FOR_MS);
    return () => window.clearTimeout(reset);
  }, [copied]);

  /** Replaces the stored ratio with the real one once the media knows its size. */
  const measure = useCallback((media: Media | null) => {
    const aspect = media ? loadedAspect(media) : null;
    if (aspect !== null) setFrame((current) => ({ ...current, aspect }));
  }, []);

  const copyPrompt = () => {
    navigator.clipboard.writeText(item.prompt).then(
      () => setFrame((current) => ({ ...current, copied: true })),
      () => setFrame((current) => ({ ...current, copied: false })),
    );
  };

  const known = frame.runId === item.id ? frame.aspect : null;
  const aspect = known ?? storedAspect(item.ratio);
  const url = item.urls[0];
  const favorite = item.favorite === true;
  const close = () => leave(onClose);

  const onArrow = (event: KeyboardEvent<HTMLDialogElement>) => {
    // the video element keeps its own arrow keys for seeking
    if (leaving || event.target instanceof HTMLVideoElement) return;
    const step = event.key === "ArrowLeft" ? onPrev : event.key === "ArrowRight" ? onNext : undefined;
    if (!step) return;
    event.preventDefault();
    step();
  };

  const remeasure = (event: { currentTarget: Media }) => measure(event.currentTarget);
  const onPanelAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    // child animations bubble up too; only the panel's own exit counts
    if (event.target === event.currentTarget && leaving) finish();
  };
  const trash = () => leave(onDelete);
  const dialogLabel = `Run — ${item.modelLabel}`;
  const cost = costOf(item);
  const CopyGlyph = copied ? CheckIcon : CopyIcon;
  const copyText = copied ? "Copied" : "Copy";

  let media = <span className="gs-noise" />;
  if (url && item.kind === "video") {
    media = (
      <video
        ref={measure}
        className="gs-lightbox-media"
        src={url}
        controls
        autoPlay
        loop
        playsInline
        onLoadedMetadata={remeasure}
      />
    );
  } else if (url) {
    media = (
      <img
        ref={measure}
        className="gs-lightbox-media"
        src={url}
        alt={item.prompt}
        onLoad={remeasure}
      />
    );
  }

  return (
    <dialog
      ref={dialog}
      className="gs-lightbox"
      aria-label={dialogLabel}
      data-closing={leaving || undefined}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={onArrow}
    >
      <div
        ref={panel}
        tabIndex={-1}
        className="gs-dialog-panel gs-lightbox-panel"
        onAnimationEnd={onPanelAnimationEnd}
      >
        <div
          className="gs-lightbox-stage"
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <figure
            className="gs-lightbox-figure"
            data-shaped={known !== null || undefined}
            style={{ aspectRatio: String(aspect), "--a": aspect.toFixed(4) } as CSSProperties}
          >
            <span className="gs-lightbox-art" style={{ background: item.art }} />
            {media}
          </figure>
        </div>

        <aside className="gs-lightbox-info">
          <header className="gs-lightbox-head">
            <div className="gs-lightbox-heading">
              <h2 className="gs-lightbox-model">
                <ModelGlyph modelId={item.modelId} label={item.modelLabel} size={22} />
                {item.modelLabel}
              </h2>
              <div className="gs-lightbox-age">{timeAgo(item.createdAt)}</div>
            </div>
            <button type="button" className="gs-icon-btn gs-lightbox-close" aria-label="Close" onClick={close}>
              <CloseIcon size={13} />
            </button>
          </header>

          <div className="gs-lightbox-body">
            <section className="gs-lightbox-section">
              <div className="gs-lightbox-section-head">
                <h3 className="gs-lightbox-caption">Prompt</h3>
                <button type="button" className="gs-lightbox-copy" data-done={copied || undefined} onClick={copyPrompt}>
                  <CopyGlyph size={12} />
                  {copyText}
                </button>
              </div>
              <p className="gs-lightbox-prompt">{item.prompt}</p>
            </section>

            <section className="gs-lightbox-section">
              <h3 className="gs-lightbox-caption">Details</h3>
              <dl className="gs-lightbox-facts">
                <DetailRow label="Model" value={item.modelLabel} />
                {detailRows(item).map(([label, value]) => (
                  <DetailRow key={label} label={label} value={value} />
                ))}
                {cost && <DetailRow label="Cost" value={`${exactDollars(cost.usd)} · ≈ ${rupees(cost.usd)} · ${cost.provider}`} />}
                <DetailRow label="Created" value={createdFormat.format(item.createdAt)} />
              </dl>
            </section>
          </div>

          <footer className="gs-lightbox-foot">
            <button type="button" className="gs-lightbox-recreate" onClick={() => leave(onReuse)}>
              <RetryIcon />
              Recreate
            </button>
            {save.phase === "failed" && (
              <p className="gs-lightbox-note" role="status">
                {CDN_REFUSED_NOTE}
              </p>
            )}
            <div className="gs-lightbox-actions">
              {url && <DownloadLink url={url} phase={save.phase} onSave={() => save.start(url)} />}
              <button
                type="button"
                className="gs-icon-btn gs-lightbox-delete"
                aria-label="Delete run"
                title="Delete run"
                onClick={trash}
              >
                <TrashIcon size={15} />
              </button>
              <button
                type="button"
                className="gs-icon-btn gs-lightbox-fave"
                data-on={favorite}
                aria-pressed={favorite}
                aria-label={favorite ? "Remove from favorites" : "Save to favorites"}
                title={favorite ? "Remove from favorites" : "Save to favorites"}
                onClick={onFavorite}
              >
                <HeartIcon size={15} filled={favorite} />
              </button>
            </div>
          </footer>
        </aside>
      </div>
    </dialog>
  );
}
