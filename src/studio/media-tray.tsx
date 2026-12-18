"use client";
/* eslint-disable @next/next/no-img-element -- previews are blob: or remote URLs */

import { type ReactNode, useEffect, useRef, useState } from "react";

import type { MediaItem, MediaRole, ModelEntry } from "@/engine/catalog";
import { useImageMedia, useVideoMedia } from "@/engine/stores";
import { uploadMedia } from "@/engine/upload";

import { ROLE_ACCEPT, ROLE_LABELS, ROLE_TAGS, rolesOf } from "./data";
import { AudioIcon, VideoIcon, CloseIcon } from "./icons";
import { type UploadRecord, kindOfFile, loadUploads, mergeUploads, rememberUpload, saveUploads } from "./uploads";

/** The attached-media store of the model's surface (image and video keep separate trays). */
function useSurfaceMedia(model: ModelEntry) {
  const forImage = useImageMedia();
  const forVideo = useVideoMedia();
  return model.surface === "image" ? forImage : forVideo;
}

/**
 * The upload shelf: files sent from this device, remembered across runs.
 * Nothing is written back until the stored shelf has been read once, so a slow read never wipes it.
 */
function useUploadShelf() {
  const [records, setRecords] = useState<UploadRecord[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    loadUploads().then(
      (stored) => {
        if (!alive) return;
        setRecords((fresh) => mergeUploads(stored, fresh));
        setReady(true);
      },
      () => {
        if (alive) setReady(true);
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (ready) void saveUploads(records);
  }, [ready, records]);

  return [records, setRecords] as const;
}

function failureText(caught: unknown): string {
  if (!(caught instanceof Error)) return "Upload failed. Retry, or drop the file and generate from the prompt alone.";
  const reason = caught.message;
  return `Upload failed — ${reason}. Check the Blob store is configured, then retry.`;
}

export type MediaTray = {
  roles: MediaRole[];
  items: MediaItem[];
  uploads: UploadRecord[];
  /** URL of the most recent finished upload, for the asset picker to select. */
  staged: string | null;
  uploading: boolean;
  /** Every input slot of the model is taken. */
  allFull: boolean;
  /** The hidden file input; render it once inside the composer. */
  input: ReactNode;
  /** Opens the file chooser for one role. */
  begin(role: MediaRole): void;
  apply(role: MediaRole, urls: string[]): void;
};

export function useMediaTray(model: ModelEntry, onError: (message: string | null) => void): MediaTray {
  const media = useSurfaceMedia(model);
  const [uploads, setUploads] = useUploadShelf();
  const [sending, setSending] = useState(false);
  const [lastUpload, setLastUpload] = useState<null | string>(null);
  const picker = useRef<HTMLInputElement>(null);

  const slotRoles = rolesOf(model);
  const used = (role: MediaRole) => media.items.reduce((n, item) => (item.role === role ? n + 1 : n), 0);
  const allFull = slotRoles.length > 0 && slotRoles.every((role) => used(role) >= (model.roles[role] ?? 0));

  async function send(file: File) {
    onError(null);
    setSending(true);
    try {
      const { url } = await uploadMedia(file);
      setLastUpload(url);
      const record: UploadRecord = {
        id: crypto.randomUUID(),
        url,
        kind: kindOfFile(file),
        name: file.name,
        createdAt: Date.now(),
      };
      setUploads((shelf) => rememberUpload(shelf, record));
    } catch (caught) {
      onError(failureText(caught));
    } finally {
      setSending(false);
    }
  }

  const begin = (role: MediaRole) => {
    const node = picker.current;
    if (!node) return;
    node.accept = ROLE_ACCEPT[role];
    node.click();
  };

  /** Makes `urls` the exact contents of one role's slots, keeping items that are already attached. */
  const apply = (role: MediaRole, urls: string[]) => {
    const wanted = new Set(urls);
    const kept = new Set<string>();
    for (const present of media.items) {
      if (present.role === role) {
        if (wanted.has(present.url)) kept.add(present.url);
        else media.remove(present.id);
      }
    }
    for (const url of urls) {
      if (!kept.has(url)) media.add({ id: crypto.randomUUID(), url, role });
    }
  };

  const input = (
    <input
      ref={picker}
      type="file"
      hidden
      onChange={(event) => {
        const chooser = event.target;
        const [file] = chooser.files ?? [];
        chooser.value = "";
        if (file) void send(file);
      }}
    />
  );

  return {
    roles: slotRoles,
    items: media.items,
    uploads,
    staged: lastUpload,
    uploading: sending,
    allFull,
    input,
    begin,
    apply,
  };
}

function InputPreview({ item }: { item: MediaItem }) {
  if (item.role === "audio" || item.role === "video") {
    return (
      <span className="gs-inputs-ic">{item.role === "audio" ? <AudioIcon size={20} /> : <VideoIcon size={20} />}</span>
    );
  }
  return (
    <img
      className="gs-inputs-img"
      src={item.url}
      alt=""
      onError={({ currentTarget }) => {
        currentTarget.style.visibility = "hidden";
      }}
    />
  );
}

/** Thumbnails of the inputs attached for this model, each with a remove button. */
export function MediaStrip(props: { model: ModelEntry }) {
  const { roles } = props.model;
  const { items, remove } = useSurfaceMedia(props.model);
  const attached = items.filter((item) => Boolean(roles[item.role]));
  if (attached.length === 0) return null;

  return (
    <ul className="gs-inputs">
      {attached.map((item) => {
        const what = ROLE_LABELS[item.role].toLowerCase();
        return (
          <li key={item.id} className="gs-inputs-item">
            <span className="gs-inputs-tile">
              <InputPreview item={item} />
              <span className="gs-inputs-tag">{ROLE_TAGS[item.role]}</span>
            </span>
            <button
              type="button"
              className="gs-inputs-x"
              aria-label={`Remove ${what}`}
              onClick={() => remove(item.id)}
            >
              <CloseIcon size={10} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
