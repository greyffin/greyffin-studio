"use client";
/* eslint-disable @next/next/no-img-element -- shelf previews are blob/remote URLs, not optimisable assets */

import { type KeyboardEvent, memo, useEffect, useMemo, useRef, useState } from "react";

import type { MediaItem, MediaRole, ModelEntry } from "@/engine/catalog";

import { type AssetKind, ROLE_KINDS, ROLE_LABELS, defaultRole, roleNoun, rolesOf } from "./data";
import type { RunRecord } from "./history";
import { AssetsIcon, AudioIcon, CheckIcon, CloseIcon, PlayBadgeIcon, UploadIcon } from "./icons";
import type { UploadRecord } from "./uploads";

/** The two shelves the picker can show, in tab order. */
const SHELVES = [
  { id: "uploads", label: "Uploads" },
  { id: "generations", label: "Generations" },
] as const;
type Shelf = (typeof SHELVES)[number]["id"];

type Pickable = { url: string; kind: AssetKind; title: string; art?: string };

const attachedUrls = (items: MediaItem[], role: MediaRole) =>
  items.flatMap((item) => (item.role === role ? [item.url] : []));

const countOf = (items: MediaItem[], role: MediaRole) => items.filter((item) => item.role === role).length;

/** Title and hint for an empty shelf. */
function blankState(shelf: Shelf, kind: AssetKind): readonly [title: string, hint: string] {
  if (shelf === "uploads") return ["Nothing uploaded yet", "Files you send from this device stay on this shelf for the next run too."];
  return kind === "audio"
    ? ["Runs never return audio", "Attach an audio track from this device instead — it lands on the Uploads shelf."]
    : [`No finished ${kind} runs yet`, `Every ${kind} you generate lands here, ready to feed the next run.`];
}

/** Footer button text, from how the selection differs from what is attached now. */
function applyText(role: MediaRole, adding: number, dropping: number): string {
  const counted = (n: number) => `${n > 1 ? `${n} ` : ""}${roleNoun(role, n)}`;
  if (adding && dropping) return `Replace ${roleNoun(role, Math.max(adding, dropping))}`;
  if (adding) return `Add ${counted(adding)}`;
  if (dropping) return `Remove ${counted(dropping)}`;
  return "Done";
}

/**
 * Picks the inputs for one role (reference, start frame, …) from the upload shelf or from finished runs.
 * Single-slot roles apply on click; multi-slot roles collect a selection that the footer button applies.
 */
interface AssetPickerProps {
  model: ModelEntry;
  /** inputs attached to the composer right now */
  items: MediaItem[];
  uploads: UploadRecord[];
  history: RunRecord[];
  /** url of an upload that just finished, to select on arrival */
  staged: string | null;
  uploading: boolean;
  onUpload(role: MediaRole): void;
  onApply(role: MediaRole, urls: string[]): void;
  onClose(): void;
}

export function AssetPicker(props: AssetPickerProps) {
  const { model, items, uploads, history, staged, uploading, onUpload, onApply, onClose } = props;
  const slotRoles = rolesOf(model);
  const [role, setRole] = useState(() => defaultRole(model));
  const [tab, setTab] = useState<Shelf | null>(null);
  const [chosen, setChosen] = useState<string[]>(() => attachedUrls(items, defaultRole(model)));
  const tabRow = useRef<HTMLDivElement>(null);
  const lastStaged = useRef(staged);

  const kind: AssetKind = ROLE_KINDS[role];
  const limit = model.roles[role] ?? 0;
  const attached = useMemo(() => attachedUrls(items, role), [items, role]);
  const free = Math.max(0, limit - chosen.length);

  const fromUploads = useMemo<Pickable[]>(
    () =>
      uploads.flatMap((record) =>
        record.kind === kind ? [{ url: record.url, kind: record.kind, title: record.name }] : [],
      ),
    [uploads, kind],
  );
  const fromRuns = useMemo<Pickable[]>(
    () =>
      history
        .filter((record) => record.status === "completed" && record.kind === kind)
        .flatMap((record) => record.urls.map((url) => ({ url, kind, title: record.prompt, art: record.art }))),
    [history, kind],
  );

  const shelf: Shelf = tab ?? (fromUploads.length === 0 && fromRuns.length > 0 ? "generations" : "uploads");
  const shown = shelf === "uploads" ? fromUploads : fromRuns;

  useEffect(() => {
    tabRow.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  }, []);

  function switchRole(next: MediaRole) {
    setRole(next);
    setTab(null);
    setChosen(attachedUrls(items, next));
  }

  /** After a role fills up: a filled start frame moves on to a free end frame, anything else closes. */
  function finish(filled: MediaRole) {
    const endSlots = model.roles.end ?? 0;
    if (filled === "start" && endSlots > 0 && countOf(items, "end") < endSlots) {
      switchRole("end");
      return;
    }
    onClose();
  }

  /** Applies the selection; a role that is now full may hand over to the next one. */
  const commit = (urls: string[]) => {
    onApply(role, urls);
    const full = limit > 0 && urls.length >= limit;
    if (full) finish(role);
    else onClose();
  };
  const uploadHere = () => onUpload(role);

  // A finished upload is selected straight away; for a single slot it is applied at once.
  useEffect(() => {
    if (staged === null || staged === lastStaged.current) return;
    lastStaged.current = staged;
    if (limit === 1) {
      setChosen([staged]);
      commit([staged]);
    } else {
      setChosen((list) => (list.includes(staged) ? list : list.concat(staged)));
    }
  }, [staged]);

  function flip(url: string) {
    if (limit !== 1) {
      setChosen((list) => (list.includes(url) ? list.filter((entry) => entry !== url) : list.concat(url)));
      return;
    }
    const next = chosen.includes(url) ? [] : [url];
    setChosen(next);
    onApply(role, next);
    if (next.length === 1) finish(role);
  }

  function onTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const at = SHELVES.findIndex((entry) => entry.id === shelf);
    const to = (at + step + SHELVES.length) % SHELVES.length;
    setTab(SHELVES[to]!.id);
    tabRow.current?.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
  }

  const canUpload = free > 0 && !uploading;
  const one = roleNoun(role, 1);
  const uploadHint = uploading
    ? "Uploading…"
    : free > 0
      ? `Upload a ${one} from this device`
      : `Every ${one} slot is taken — press one off to free it`;

  const picked = new Set(chosen);
  const adding = chosen.filter((url) => !attached.includes(url)).length;
  const dropping = attached.filter((url) => !picked.has(url)).length;
  const [blankTitle, blankHint] = blankState(shelf, kind);

  return (
    <div className="gs-float gs-float--assets" role="dialog" aria-label="Add input">
      <div className="gs-shelf-head">
        <div ref={tabRow} className="gs-shelf-tabs" role="tablist" aria-label="Asset source" onKeyDown={onTabKey}>
          {SHELVES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              className="gs-shelf-tab"
              aria-selected={id === shelf}
              tabIndex={id === shelf ? 0 : -1}
              onClick={() => setTab(id)}
            >
              {label}
              <span className="gs-shelf-tab-n">{(id === "uploads" ? fromUploads : fromRuns).length}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          className="gs-icon-btn gs-icon-btn--ghost gs-float-close"
          title="Close"
          aria-label="Close"
          onClick={onClose}
        >
          <CloseIcon size={13} />
        </button>
      </div>

      {slotRoles.length > 1 && (
        <div className="gs-shelf-slots" role="group" aria-label="Input slot">
          {slotRoles.map((entry) => (
            <button
              key={entry}
              type="button"
              className="gs-slot-chip"
              aria-pressed={role === entry}
              onClick={() => switchRole(entry)}
            >
              {ROLE_LABELS[entry]}
              <span className="gs-slot-chip-n">
                {entry === role ? chosen.length : countOf(items, entry)}/{model.roles[entry] ?? 0}
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="gs-shelf-body gs-scroll">
        {shown.length > 0 ? (
          <div className="gs-shelf-grid">
            {shelf === "uploads" && (
              <button
                type="button"
                className="gs-shelf-item gs-shelf-item--upload"
                disabled={!canUpload}
                title={uploadHint}
                aria-label={uploadHint}
                onClick={uploadHere}
              >
                {uploading ? <span className="gs-spinner" aria-hidden /> : <UploadIcon size={17} />}
                <span className="gs-shelf-item-note">Upload file</span>
              </button>
            )}
            {shown.map((asset) => {
              const isPicked = picked.has(asset.url);
              return (
                <ShelfItem
                  key={asset.url}
                  asset={asset}
                  picked={isPicked}
                  locked={!isPicked && free === 0}
                  onFlip={flip}
                />
              );
            })}
          </div>
        ) : (
          <div className="gs-blank">
            <span className="gs-blank-ic">{shelf === "uploads" ? <UploadIcon size={15} /> : <AssetsIcon size={15} />}</span>
            <span className="gs-blank-title">{blankTitle}</span>
            <span className="gs-blank-hint">{blankHint}</span>
            {shelf === "uploads" && (
              <button type="button" className="gs-btn-solid" disabled={!canUpload} onClick={uploadHere}>
                <UploadIcon />
                Upload file
              </button>
            )}
          </div>
        )}
      </div>

      <div className="gs-shelf-foot">
        <span className="gs-shelf-tally">
          {chosen.length} of {limit} {roleNoun(role, limit)}
        </span>
        <button
          type="button"
          className="gs-shelf-apply"
          data-quiet={adding + dropping === 0}
          onClick={() => commit(chosen)}
        >
          {applyText(role, adding, dropping)}
        </button>
      </div>
    </div>
  );
}

/** One pickable asset. Videos preview on hover and rewind when the pointer leaves. */
const ShelfItem = memo(function ShelfItem({
  asset,
  picked,
  locked,
  onFlip,
}: {
  asset: Pickable;
  picked: boolean;
  locked: boolean;
  onFlip: (url: string) => void;
}) {
  const clip = useRef<HTMLVideoElement>(null);
  const { url, kind, title, art } = asset;

  let body;
  if (kind === "video") {
    body = <video ref={clip} className="gs-shelf-item-media" src={url} muted loop playsInline preload="metadata" />;
  } else if (kind === "audio") {
    body = (
      <span className="gs-shelf-item-ic">
        <AudioIcon size={20} />
      </span>
    );
  } else {
    body = <img className="gs-shelf-item-media" src={url} alt="" loading="lazy" />;
  }

  return (
    <button
      type="button"
      className="gs-shelf-item"
      data-picked={picked}
      disabled={locked}
      title={title}
      aria-label={title}
      aria-pressed={picked}
      onClick={() => onFlip(url)}
      onMouseEnter={() => {
        clip.current?.play().catch(() => {});
      }}
      onMouseLeave={() => {
        const video = clip.current;
        if (!video) return;
        video.pause();
        video.currentTime = 0;
      }}
    >
      <span className="gs-shelf-item-bg" style={art ? { background: art } : undefined} />
      {body}
      {kind === "video" && (
        <span className="gs-shelf-item-badge" aria-hidden><PlayBadgeIcon size={8} /></span>
      )}
      <span className="gs-shelf-item-tick" aria-hidden>
        <CheckIcon size={12} />
      </span>
    </button>
  );
});
