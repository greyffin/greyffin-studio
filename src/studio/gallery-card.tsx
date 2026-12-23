"use client";
/* eslint-disable @next/next/no-img-element -- run media is a remote or blob URL */

import {
  memo,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";

import { costOf, type RunRecord } from "./history";
import { exactDollars, rupees } from "./money";
import { CheckIcon, DownloadIcon, HeartIcon, PlayBadgeIcon, RetryIcon, TrashIcon, WarningIcon } from "./icons";
import { ModelIcon } from "./model-icon";
import type { ActiveRun } from "./run-records";

/** What a card can ask the studio to do with its run. */
export interface CardActions {
  onOpen(id: string): void;
  /** `range` is true for shift-click, which extends the pick from the last anchor */
  onPick(id: string, index: number, range: boolean): void;
  onReuse(item: RunRecord): void;
  onFavorite(item: RunRecord): void;
  onDownload(item: RunRecord): Promise<void>;
  onDelete(item: RunRecord): void;
}

interface CardProps extends CardActions {
  item: RunRecord;
  /** Position in the visible list (for shift-click ranges and the stagger delay). */
  index: number;
  /** Width / height of the card slot. */
  shape: number;
  fresh: boolean;
  picked: boolean;
  selecting: boolean;
}

/** Prompt cut to 48 characters for accessible labels. */
const labelPrompt = (prompt: string) => (prompt.length > 48 ? prompt.slice(0, 47) + "…" : prompt);

/** Entry stagger: 35 ms per card, capped at 280 ms. */
const staggerOf = (index: number) => `${Math.min(index * 0.035, 0.28).toFixed(3)}s`;

/**
 * Size of the image "print" inside the card as percentages of the card, keeping the run's ratio.
 * Null when the stored ratio cannot be read, in which case the image simply fills the card.
 */
function printBox(ratio: string, shape: number): { width: string; height: string } | null {
  const [w, h] = ratio.split("/").map((part) => Number.parseFloat(part));
  const aspect = w && h ? w / h : Number.NaN;
  if (!(aspect > 0) || !Number.isFinite(aspect)) return null;
  return aspect < shape
    ? { width: `${(aspect / shape) * 100}%`, height: "100%" }
    : { width: "100%", height: `${(shape / aspect) * 100}%` };
}

function PickBox({
  item,
  index,
  picked,
  label,
  onPick,
}: Pick<CardProps, "item" | "index" | "picked" | "onPick"> & { label: string }) {
  const verb = picked ? "Deselect" : "Select";
  return (
    <button
      type="button"
      className="gs-card-check"
      role="checkbox"
      aria-checked={picked}
      aria-label={`Select run — ${label}`}
      title={verb}
      onClick={({ shiftKey }) => onPick(item.id, index, shiftKey)}
    >
      <span className="gs-card-check-box">
        <CheckIcon size={12} />
      </span>
    </button>
  );
}

function ToolButton({
  label,
  title,
  danger,
  children,
  ...rest
}: {
  label: string;
  title: string;
  danger?: boolean;
  children: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "type" | "title">) {
  return (
    <button
      type="button"
      className={danger ? "gs-card-tool gs-card-tool--danger" : "gs-card-tool"}
      aria-label={label}
      title={title}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Card for a run that did not deliver: reason plus a button that loads it back into the composer. */
function FailedCard({ item, index, picked, onPick, onReuse, onDelete }: CardProps) {
  const label = labelPrompt(item.prompt);
  return (
    <div className="gs-card gs-card--failed" data-picked={picked}>
      <div className="gs-miss">
        <span className="gs-miss-icon">
          <WarningIcon />
        </span>
        <span className="gs-miss-title">{item.modelLabel} didn’t deliver</span>
        <span className="gs-miss-reason">{item.error}</span>
        <button type="button" className="gs-btn-solid" title="Reuse prompt and settings" onClick={() => onReuse(item)}>
          <RetryIcon />
          Retry this run
        </button>
      </div>
      <PickBox item={item} index={index} picked={picked} label={label} onPick={onPick} />
      <div className="gs-card-tools">
        <ToolButton danger label={`Delete run — ${label}`} title="Delete run" onClick={() => onDelete(item)}>
          <TrashIcon size={15} />
        </ToolButton>
      </div>
    </div>
  );
}

function CardMedia({ item, video }: { item: RunRecord; video: RefObject<HTMLVideoElement | null> }) {
  const [url] = item.urls;
  if (!url) return null;
  if (item.kind === "video") {
    const posterFrame = url.includes("#") ? url : url + "#t=0.5";
    return <video ref={video} className="gs-card-media" src={posterFrame} muted loop playsInline preload="metadata" />;
  }
  return (
    <>
      <img className="gs-card-blur" src={url} alt="" aria-hidden="true" loading="lazy" />
      <img className="gs-card-media" src={url} alt={item.prompt} loading="lazy" />
    </>
  );
}

/** A finished run in the gallery: media, hover caption, pick box and quick actions. */
export const ResultCard = memo(function ResultCard(props: CardProps) {
  const { item, index, shape, fresh, picked, selecting } = props;
  const { onOpen, onPick, onReuse, onFavorite, onDownload, onDelete } = props;
  const video = useRef<HTMLVideoElement>(null);
  const [beating, setBeating] = useState(false);
  const [downloading, setDownloading] = useState(false);

  if (item.status === "failed") return <FailedCard {...props} />;

  const label = labelPrompt(item.prompt);
  const favorite = item.favorite === true;
  // the stored summary line, e.g. "16:9 · 720p · 5s", shown as separate chips
  const facts: string[] = [];
  if (item.meta) facts.push(...item.meta.split(" · "));
  const badge = item.kind === "video" ? item.badge : undefined;
  const cost = costOf(item);
  const hitLabel = selecting
    ? `${picked ? "Deselect" : "Select"} run — ${label}`
    : `Open run — ${item.modelLabel}: ${item.prompt}`;
  const print = printBox(item.ratio, shape);
  const style = { "--card-delay": staggerOf(index) } as Record<string, string>;
  if (print) {
    style["--print-w"] = print.width;
    style["--print-h"] = print.height;
  }

  const preview = (playing: boolean) => {
    const clip = video.current;
    if (!clip) return;
    if (playing) {
      void clip.play().catch(() => {});
      return;
    }
    clip.pause();
    clip.currentTime = 0;
  };

  const download = () => {
    if (downloading) return;
    setDownloading(true);
    void onDownload(item).finally(() => setDownloading(false));
  };

  return (
    <div
      className="gs-card"
      data-fresh={fresh}
      data-picked={picked}
      data-saving={downloading || undefined}
      data-print={print ? "" : undefined}
      style={style as CSSProperties}
      onMouseEnter={() => preview(true)}
      onMouseLeave={() => preview(false)}
    >
      <CardMedia item={item} video={video} />

      <button
        type="button"
        className="gs-card-hit"
        aria-label={hitLabel}
        onClick={(event) => (selecting ? onPick(item.id, index, event.shiftKey) : onOpen(item.id))}
      />

      <PickBox item={item} index={index} picked={picked} label={label} onPick={onPick} />

      {badge && (
        <span className="gs-card-duration">
          <PlayBadgeIcon />
          {badge}
        </span>
      )}

      <span className="gs-card-caption">
        <span className="gs-card-prompt">{item.prompt}</span>
        <span className="gs-card-facts">
          <span className="gs-card-fact gs-card-fact--model">
            <ModelIcon modelId={item.modelId} label={item.modelLabel} size={14} />
            {item.modelLabel}
          </span>
          {facts.map((fact) => (
            <span key={fact} className="gs-card-fact">
              {fact}
            </span>
          ))}
          {cost && (
            <span
              className="gs-card-fact gs-card-fact--cost"
              title={`Cost ${exactDollars(cost.usd)} (≈ ${rupees(cost.usd)}) on ${cost.provider}`}
              aria-label={`Cost ${exactDollars(cost.usd)}, about ${rupees(cost.usd)}, on ${cost.provider}`}
            >
              {exactDollars(cost.usd)}
            </span>
          )}
        </span>
      </span>

      <div className="gs-card-tools">
        <ToolButton danger label={`Delete run — ${label}`} title="Delete run" onClick={() => onDelete(item)}>
          <TrashIcon size={15} />
        </ToolButton>
        <ToolButton label={`Reuse prompt and settings — ${label}`} title="Reuse prompt and settings" onClick={() => onReuse(item)}>
          <RetryIcon size={15} />
        </ToolButton>
        {item.urls[0] && (
          <ToolButton
            label={downloading ? `Saving — ${label}` : `Download run — ${label}`}
            title={downloading ? "Saving" : "Download"}
            onClick={download}
          >
            {downloading ? <span className="gs-spinner" aria-hidden /> : <DownloadIcon size={15} />}
          </ToolButton>
        )}
        <ToolButton
          label={`${favorite ? "Remove from favorites" : "Save to favorites"} — ${label}`}
          title={favorite ? "Remove from favorites" : "Save to favorites"}
          data-on={favorite}
          data-beat={beating || undefined}
          aria-pressed={favorite}
          onClick={() => {
            if (!favorite) setBeating(true);
            onFavorite(item);
          }}
          onAnimationEnd={() => setBeating(false)}
        >
          <HeartIcon size={16} filled={favorite} />
        </ToolButton>
      </div>
    </div>
  );
});

/** Card for a run that is queued or rendering, with a running clock. */
export function PendingCard({ run }: { run: ActiveRun }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const update = () => setSeconds(Math.floor((Date.now() - run.startedAt) / 1000));
    update();
    const clock = window.setInterval(update, 1000);
    return () => window.clearInterval(clock);
  }, [run.startedAt]);

  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <div className="gs-pending" role="status" aria-label={`${run.modelLabel} rendering`}>
      <span className="gs-pending-label">Rendering</span>
      <span className="gs-pending-clock">
        {clock}
      </span>
    </div>
  );
}
