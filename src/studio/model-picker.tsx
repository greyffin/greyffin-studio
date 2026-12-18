"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";

import { MODELS } from "@/engine/catalog";
import type { ModelEntry, Surface } from "@/engine/catalog";
import { providersFor } from "@/engine/routing";
import { useConnections } from "@/engine/stores";

import { describeModel, SURFACE_LABELS } from "./data";
import { SearchIcon, CheckIcon, CloseIcon } from "./icons";
import { ModelIcon as ModelGlyph } from "./model-icon";

type Host = { id: string; name: string };

const SEARCH_LABEL = "Search models";

const names = (hosts: Host[]) => hosts.map((host) => host.name).join(", ");

/** The third line of a model row: where it runs now, or which providers would unlock it. */
function hostLine(hosts: Host[], live: Host[]): string {
  if (live.length > 0) return `via ${names(live)}`;
  if (hosts.length === 0) return "No provider yet";
  const extra = hosts.length > 3 ? ` +${hosts.length - 3}` : "";
  return `Connect ${names(hosts.slice(0, 3))}${extra}`;
}

interface RowProps {
  model: ModelEntry;
  /** ids of the connected providers */
  linked: Set<string>;
  current: boolean;
  onPick(model: ModelEntry): void;
}

function ModelRow({ model, linked, current, onPick }: RowProps) {
  const hosts = providersFor(model.id);
  const live = hosts.filter((host) => linked.has(host.id));
  const choose = () => onPick(model);
  return (
    <button
      type="button"
      className="gs-model"
      data-off={live.length > 0 ? undefined : true}
      aria-current={current ? true : undefined}
      onClick={choose}
    >
      <ModelGlyph modelId={model.id} label={model.label} size={36} large />
      <span className="gs-model-info">
        <span className="gs-model-name">{model.label}</span>
        <span className="gs-model-desc">{describeModel(model)}</span>
        <span className="gs-model-hosts">{hostLine(hosts, live)}</span>
      </span>
      <span className="gs-model-tick" aria-hidden>
        {current && <CheckIcon />}
      </span>
    </button>
  );
}

/** Searchable list of the surface's models; runnable ones (a provider is connected) come first. */
export function ModelPicker(props: {
  selectedId: string;
  surface: Surface;
  onPick(model: ModelEntry): void;
  onClose(): void;
}) {
  const { selectedId, surface, onPick, onClose } = props;
  const connections = useConnections(({ list }) => list);
  const [term, setTerm] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => field.current?.focus(), []);

  const linked = new Set(connections.map((entry) => entry.id));
  const runnable = (model: ModelEntry) => providersFor(model.id).some((host) => linked.has(host.id));
  const all = MODELS.filter((model) => model.surface === surface);
  const ordered = [...all.filter(runnable), ...all.filter((model) => !runnable(model))];

  const needle = term.trim().toLowerCase();
  const shown = needle
    ? ordered.filter((model) => `${model.label} ${model.id} ${describeModel(model)}`.toLowerCase().includes(needle))
    : ordered;
  const noun = SURFACE_LABELS[surface];

  return (
    <div
      className="gs-float gs-float--models"
      role="dialog"
      aria-label="Models"
      style={{ "--gs-models-rows": ordered.length } as CSSProperties}
    >
      <div className="gs-models-search">
        <span className="gs-models-search-ic" aria-hidden>
          <SearchIcon size={16} />
        </span>
        <input
          ref={field}
          className="gs-models-query"
          placeholder={SEARCH_LABEL}
          aria-label={SEARCH_LABEL}
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
            scroller.current?.scrollTo({ top: 0 });
          }}
        />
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

      <div ref={scroller} className="gs-models-list gs-scroll">
        <div className="gs-float-label gs-models-count">
          {needle ? `${shown.length} of ${ordered.length} ${noun.toLowerCase()} models` : `${noun} models`}
        </div>

        {shown.length === 0 && (
          <div className="gs-blank">
            <span className="gs-blank-ic">
              <SearchIcon size={15} />
            </span>
            <span className="gs-blank-title">No model matches “{term.trim()}”</span>
            <span className="gs-blank-hint">
              The {noun.toLowerCase()} catalog holds {ordered.length} models.
            </span>
            <button
              type="button"
              className="gs-btn-solid"
              onClick={() => {
                setTerm("");
                field.current?.focus();
              }}
            >
              Clear search
            </button>
          </div>
        )}

        {shown.map((model) => (
          <ModelRow key={model.id} model={model} linked={linked} current={model.id === selectedId} onPick={onPick} />
        ))}
      </div>
    </div>
  );
}
