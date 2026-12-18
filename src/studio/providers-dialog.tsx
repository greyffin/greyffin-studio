"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";

import { MODELS } from "@/engine/catalog";
import { removeConnection, saveConnection } from "@/engine/client";
import { PROVIDERS } from "@/engine/providers/meta";
import type { ProviderMeta } from "@/engine/providers/types";
import { useConnections } from "@/engine/stores";

import { ArrowRightIcon, CheckIcon, CloseIcon, SearchIcon } from "./icons";

type Plate = "fill" | "light" | "dark";
type Connection = { masked: string; baseUrl?: string };
type ConnectionList = Awaited<ReturnType<typeof saveConnection>>;

/** Provider id → [logo file in /provider-logos, how the logo sits on its tile]. */
const PROVIDER_LOGOS: Record<string, [string, Plate]> = {
  fal: ["fal.png", "fill"],
  replicate: ["replicate.svg", "light"],
  magnific: ["magnific.svg", "fill"],
  kie: ["kie.png", "light"],
  wavespeed: ["wavespeed.svg", "fill"],
  openrouter: ["openrouter-mark.svg", "light"],
  loopling: ["loopling.svg", "fill"],
  tein: ["tein.svg", "fill"],
  byteplus: ["byteplus.png", "light"],
  google: ["google.svg", "light"],
  openai: ["openai.svg", "light"],
  xai: ["xai.svg", "light"],
  runway: ["runway.png", "fill"],
  minimax: ["minimax.svg", "light"],
  kling: ["kling.png", "fill"],
  luma: ["luma.png", "dark"],
  runware: ["runware.svg", "fill"],
  higgsfield: ["higgsfield.png", "fill"],
};

const labelOf = (modelId: string) => MODELS.find((model) => model.id === modelId)?.label;

/** Hue for a lettered tile: a small rolling hash of the id, seeded with 7. */
const letterHue = (id: string) => [...id].reduce((hue, char) => (hue * 37 + char.charCodeAt(0)) % 360, 7);

/** Two letters for a lettered tile: the first letters of the first two words, or the first two characters. */
function monogram(name: string): string {
  const [first, second] = name.replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const letters = first && second ? first.charAt(0) + second.charAt(0) : name.slice(0, 2);
  return letters.toUpperCase();
}

/** "3 video · 2 image models", or "Custom endpoint" for a provider without catalog models. */
function catalogLine(provider: ProviderMeta): string {
  const ids = new Set(Object.keys(provider.models));
  const offered = MODELS.filter((model) => ids.has(model.id));
  if (offered.length === 0) return "Custom endpoint";
  const videos = offered.filter((model) => model.surface === "video").length;
  const images = offered.length - videos;
  const parts: string[] = [];
  if (videos) parts.push(`${videos} video`);
  if (images) parts.push(`${images} image`);
  return `${parts.join(" · ")} ${offered.length === 1 ? "model" : "models"}`;
}

/** The provider's logo on a rounded tile; a lettered gradient tile when there is no logo or it fails. */
export function ProviderLogo({ id, name, size = 34 }: { id: string; name: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const known = failed ? undefined : PROVIDER_LOGOS[id];
  const box = { width: size, height: size, borderRadius: Math.round(size * 0.3) };

  if (known) {
    const [file, plate] = known;
    return (
      <span className="gs-vendor-logo gs-vendor-logo--img" data-tile={plate} aria-hidden style={box}>
        <img src={`/provider-logos/${file}`} alt="" draggable={false} onError={() => setFailed(true)} />
      </span>
    );
  }

  const hue = letterHue(id);
  return (
    <span
      className="gs-vendor-logo"
      aria-hidden
      style={{
        ...box,
        fontSize: Math.round(size * 0.36),
        background: `linear-gradient(145deg, hsl(${hue} 55% 34%), hsl(${(hue + 40) % 360} 60% 18%))`,
      }}
    >
      {monogram(name)}
    </span>
  );
}

function searchText(provider: ProviderMeta): string {
  const models = Object.keys(provider.models).map((id) => labelOf(id) ?? id);
  return [provider.name, provider.blurb, models.join(" ")].join(" ").toLowerCase();
}

/** Modal list of every provider: connected ones first, each row unfolds into a key form. */
export function ProvidersDialog({ focus, onClose }: { focus?: string | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const connections = useConnections((state) => state.list);
  const replaceConnections = useConnections((state) => state.set);
  const [filter, setFilter] = useState("");
  const [expanded, setExpanded] = useState<string | null>(focus ?? null);

  useEffect(() => {
    dialog.current?.showModal();
    if (!focus) search.current?.focus();
  }, [focus]);

  const byId = useMemo(() => new Map(connections.map((entry) => [entry.id, entry])), [connections]);
  const needle = filter.trim().toLowerCase();
  const found = needle ? PROVIDERS.filter((provider) => searchText(provider).includes(needle)) : PROVIDERS;
  const connected = found.filter((provider) => byId.has(provider.id));
  const others = found.filter((provider) => !byId.has(provider.id));

  const renderRow = (provider: ProviderMeta) => (
    <ProviderRow
      key={provider.id}
      provider={provider}
      connection={byId.get(provider.id)}
      open={expanded === provider.id}
      onToggle={() => setExpanded((now) => (now === provider.id ? null : provider.id))}
      onSaved={(list) => {
        replaceConnections(list);
        setExpanded(null);
      }}
    />
  );

  return (
    <dialog
      ref={dialog}
      aria-labelledby="gs-vendors-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
    >
      <div className="gs-dialog-panel gs-vendors">
        <div className="gs-vendors-head">
          <div>
            <div id="gs-vendors-title" className="gs-vendors-title">
              Providers
            </div>
            <p className="gs-vendors-intro">
              Choose where you bought your API credits and paste the key. Keys stay in a private cookie in this
              browser and are only ever sent to that provider.
            </p>
          </div>
          <button type="button" className="gs-icon-btn" aria-label="Close" onClick={onClose}>
            <CloseIcon size={13} />
          </button>
        </div>

        <label className="gs-vendors-search">
          <SearchIcon size={15} />
          <input
            ref={search}
            value={filter}
            placeholder="Search providers or models, e.g. Kling, Veo, fal"
            aria-label="Search providers"
            onChange={(event) => setFilter(event.target.value)}
          />
        </label>

        <div className="gs-vendors-list gs-scroll">
          {connected.length > 0 && (
            <>
              <div className="gs-vendors-group">Connected</div>
              {connected.map(renderRow)}
            </>
          )}
          {others.length > 0 && (
            <>
              <div className="gs-vendors-group">{connected.length ? "More providers" : "All providers"}</div>
              {others.map(renderRow)}
            </>
          )}
          {found.length === 0 && <div className="gs-vendors-none">No provider matches “{filter.trim()}”.</div>}
        </div>
      </div>
    </dialog>
  );
}

const MODEL_TAGS_SHOWN = 14;

function ProviderRow({
  provider,
  connection,
  open,
  onToggle,
  onSaved,
}: {
  provider: ProviderMeta;
  connection?: Connection;
  open: boolean;
  onToggle: () => void;
  onSaved: (list: ConnectionList) => void;
}) {
  const [secret, setSecret] = useState("");
  const [endpoint, setEndpoint] = useState(connection?.baseUrl ?? provider.baseUrl?.default ?? "");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const keyField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) keyField.current?.focus();
  }, [open]);

  const tags = Object.keys(provider.models).flatMap((id) => {
    const label = labelOf(id);
    return label ? [label] : [];
  });

  /** Runs one key request, showing `fallback` when it fails without a message. */
  async function run(request: () => Promise<ConnectionList>, fallback: string, after?: () => void) {
    setPending(true);
    setProblem(null);
    try {
      onSaved(await request());
      after?.();
    } catch (caught) {
      setProblem(caught instanceof Error ? caught.message : fallback);
    } finally {
      setPending(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(
      () => saveConnection(provider.id, secret, provider.baseUrl ? endpoint : undefined),
      "Could not save the key",
      () => setSecret(""),
    );
  }

  return (
    <div className="gs-vendor" data-open={open} data-connected={connection !== undefined}>
      <button type="button" className="gs-vendor-head" aria-expanded={open} onClick={onToggle}>
        <ProviderLogo id={provider.id} name={provider.name} />
        <span className="gs-vendor-text">
          <span className="gs-vendor-name">{provider.name}</span>
          <span className="gs-vendor-sub">
            {provider.blurb} · {catalogLine(provider)}
          </span>
        </span>
        {connection ? (
          <span className="gs-vendor-status" data-on>
            <CheckIcon /> {connection.masked}
          </span>
        ) : (
          <span className="gs-vendor-status">Connect</span>
        )}
      </button>

      {open && (
        <form className="gs-vendor-form" onSubmit={submit}>
          <div className="gs-vendor-links">
            <a href={provider.keyUrl} target="_blank" rel="noreferrer">
              Get a {provider.name} key <ArrowRightIcon />
            </a>
            <a href={provider.docsUrl} target="_blank" rel="noreferrer">
              API docs <ArrowRightIcon />
            </a>
          </div>

          {provider.baseUrl && (
            <label className="gs-form-field">
              <div className="gs-form-label">{provider.baseUrl.label}</div>
              <input
                className="gs-textfield"
                value={endpoint}
                placeholder={provider.baseUrl.placeholder}
                spellCheck={false}
                onChange={(event) => setEndpoint(event.target.value)}
              />
            </label>
          )}

          <label className="gs-form-field">
            <div className="gs-form-label">{connection ? "Replace key" : "API key"}</div>
            <input
              ref={keyField}
              className="gs-textfield"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={secret}
              placeholder={provider.keyPlaceholder}
              onChange={(event) => setSecret(event.target.value)}
            />
          </label>

          {tags.length > 0 && (
            <div className="gs-vendor-models">
              {tags.slice(0, MODEL_TAGS_SHOWN).map((label) => (
                <span key={label}>{label}</span>
              ))}
              {tags.length > MODEL_TAGS_SHOWN && <span>+{tags.length - MODEL_TAGS_SHOWN} more</span>}
            </div>
          )}

          {problem && (
            <div className="gs-error" role="alert">
              <span className="gs-error-msg">{problem}</span>
            </div>
          )}

          <div className="gs-vendor-actions">
            {connection && (
              <button
                type="button"
                className="gs-vendor-drop"
                disabled={pending}
                onClick={() => void run(() => removeConnection(provider.id), "Could not remove the key")}
              >
                Disconnect
              </button>
            )}
            <button type="submit" className="gs-vendor-save" disabled={pending || !secret.trim()}>
              {pending ? "Saving…" : connection ? "Replace key" : "Connect"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
