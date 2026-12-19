"use client";

import { type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";

import { parseSettings } from "@/engine/catalog";
import type { ModelEntry, Surface } from "@/engine/catalog";
import { providerMeta } from "@/engine/providers/meta";
import { providersFor } from "@/engine/routing";
import { fetchQuote, type QuoteResult } from "@/engine/client";
import { assemblePlane } from "@/engine/plane";
import {
  MAX_BATCH,
  useActive,
  useConnections,
  useImageMedia,
  useImagePrompt,
  useSettings,
  useVideoMedia,
  useVideoPrompt,
} from "@/engine/stores";

import { AssetPicker } from "./asset-picker";
import { countSetting, PROMPT_PLACEHOLDERS as PLACEHOLDER_BY_SURFACE } from "./data";
import type { RunRecord } from "./history";
import { ArrowUpIcon, CaretDownIcon, CheckIcon, CloseIcon, MinusIcon, PlusIcon, WarningIcon } from "./icons";
import { useMediaTray, MediaStrip } from "./media-tray";
import { dollars, rupees } from "./money";
import { ModelIcon as ModelGlyph } from "./model-icon";
import { ModelPicker as ModelMenu } from "./model-picker";
import { ProviderLogo } from "./providers-dialog";
import { SettingChip, SettingPanel } from "./settings";

/** Which popover hangs above the composer. Settings carry their key. */
type Panel = { kind: "models" } | { kind: "assets" } | { kind: "via" } | { kind: "setting"; key: string };

const panelId = (panel: Panel) => (panel.kind === "setting" ? `setting:${panel.key}` : panel.kind);
const isOpen = (open: Panel | null, panel: Panel) => open !== null && panelId(open) === panelId(panel);

/** Tallest the prompt grows before it scrolls (matches the CSS max-height). */
const PROMPT_CEILING = 168;
/** Space between a popover and whatever it opens from. */
const FLOAT_GAP = 8;
/** Run sizes offered when the model has no count setting of its own. */
const RUN_SIZES = Array.from({ length: MAX_BATCH }, (_, i) => i + 1);

/** Rendered width of each popover, so it can be kept inside the composer. */
function panelWidth(panel: Panel, model: ModelEntry): number {
  switch (panel.kind) {
    case "models":
    case "assets":
      return 560;
    case "via":
      return 300;
    case "setting":
      return model.settings[panel.key]?.type === "enum" ? 216 : 268;
  }
}

/** Publishes the dock's height on its parent as --gs-dock-h, so the gallery can leave room for it. */
function useDockHeight(dock: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const node = dock.current;
    if (!node) return;
    const watcher = new ResizeObserver(() => {
      node.parentElement?.style.setProperty("--gs-dock-h", `${node.offsetHeight}px`);
    });
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [dock]);
}

/** Grows the textarea with its text (up to the ceiling), and again whenever its width changes. */
function useAutoGrow(field: RefObject<HTMLTextAreaElement | null>, text: string) {
  useEffect(() => {
    const node = field.current;
    if (!node) return;
    const fit = () => {
      node.style.height = "auto";
      node.style.height = `${Math.min(node.scrollHeight, PROMPT_CEILING)}px`;
    };
    fit();
    let lastWidth = node.clientWidth;
    const watcher = new ResizeObserver(() => {
      if (node.clientWidth !== lastWidth) {
        lastWidth = node.clientWidth;
        fit();
      }
    });
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [field, text]);
}

/** While a popover is open, a press outside `area` or Escape closes it. */
function useLightDismiss(active: boolean, area: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    if (!active) return;
    const onPress = (event: PointerEvent) => {
      const root = area.current;
      if (root && !root.contains(event.target as Node)) close();
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onPress);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPress);
      document.removeEventListener("keydown", onKey);
    };
    // `close` only ever clears the panel, so it is safe to leave out
  }, [active, area]);
}

/** Keyboard hint for "generate", known only after mount (it depends on the platform). */
function useSubmitHint(): string | null {
  const [hint, setHint] = useState<string | null>(null);
  useEffect(() => {
    setHint(/Mac|iP(hone|ad|od)/.test(navigator.userAgent) ? "⌘↵" : "Ctrl↵");
  }, []);
  return hint;
}

/**
 * The provider's own price for one request of what the composer holds now, re-asked (after a short pause)
 * whenever the model, provider, settings or attachments change. The prompt text never changes a price,
 * so typing does not re-ask. Null while the first answer is on its way.
 */
function useQuote(surface: Surface, modelId: string, providerId: string | null, settings: unknown): { quote: QuoteResult | null; loading: boolean } {
  const attached = (surface === "image" ? useImageMedia : useVideoMedia)((state) => state.items);
  const key = JSON.stringify([modelId, providerId, settings, attached.map(({ role, url }) => [role, url])]);
  const [state, setState] = useState<{ key: string; quote: QuoteResult } | null>(null);
  useEffect(() => {
    if (!providerId) return;
    let stale = false;
    const timer = window.setTimeout(() => {
      fetchQuote({ ...assemblePlane(), prompt: { text: "" } })
        .catch((caught: unknown): QuoteResult => ({ unavailable: caught instanceof Error ? caught.message : String(caught) }))
        .then((quote) => {
          if (!stale) setState({ key, quote });
        });
    }, 450);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [key, providerId]);
  if (!providerId) return { quote: null, loading: false };
  return { quote: state?.quote ?? null, loading: state?.key !== key };
}

interface ComposerProps {
  surface: Surface;
  model: ModelEntry;
  /** provider the next run goes through; null when none is connected for this model */
  providerId: string | null;
  onConnect(providerId: string | null): void;
  generating: boolean;
  error: string | null;
  /** each increment focuses the prompt */
  focusNonce: number;
  history: RunRecord[];
  notice?: ReactNode;
  /** the selection bar, shown in place of the prompt box while runs are picked */
  selection: ReactNode;
  selecting: boolean;
  onError(message: string | null): void;
  onGenerate(): void;
}

/** The bottom dock: prompt box, input tray, model / provider / setting knobs, takes stepper and Generate. */
export function Composer(props: ComposerProps) {
  const { surface, model, providerId, onConnect, generating, error, focusNonce, history } = props;
  const { notice, selection, selecting, onError, onGenerate } = props;
  const { setModel, setVia, batch, setBatch } = useActive();
  const imageDraft = useImagePrompt();
  const videoDraft = useVideoPrompt();
  const draft = surface === "image" ? imageDraft : videoDraft;
  const stored = useSettings();
  const values = parseSettings(model, stored.byModel[model.id] ?? {});
  const inputs = useMediaTray(model, onError);
  const hint = useSubmitHint();

  const [panel, setPanel] = useState<Panel | null>(null);
  const [spot, setSpot] = useState({ x: 0, y: 0 });
  const dock = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const close = () => setPanel(null);

  useDockHeight(dock);
  useAutoGrow(field, draft.text);
  useLightDismiss(panel !== null, inner, close);

  useEffect(() => {
    if (focusNonce > 0) field.current?.focus();
  }, [focusNonce]);

  useEffect(() => {
    if (selecting) setPanel(null);
  }, [selecting]);

  // Runs are sized either by the model's own count setting or by the studio's batch.
  const countDial = countSetting(model);
  const sizes = countDial ? countDial.counts : RUN_SIZES;
  const takes = countDial ? Number(values[countDial.key]) || sizes[0]! : batch;
  const chipKeys = Object.keys(model.settings).filter((key) => key !== countDial?.key);

  const changeTakes = (next: number) => {
    if (countDial) stored.set(model.id, { [countDial.key]: countDial.kind === "enum" ? String(next) : next });
    else setBatch(next);
  };

  /** Opens `next` above its trigger (kept inside the composer), or closes it if it is already open. */
  function flip(next: Panel, trigger: HTMLElement) {
    if (isOpen(panel, next)) {
      setPanel(null);
      return;
    }
    const host = inner.current;
    if (!host) return;
    const hostBox = host.getBoundingClientRect();
    const from = trigger.getBoundingClientRect();
    const strip = host.querySelector(".gs-inputs");
    const top = strip ? Math.min(from.top, strip.getBoundingClientRect().top) : from.top;
    const room = host.clientWidth;
    const span = Math.min(panelWidth(next, model), room);
    const left = Math.min(from.left - hostBox.left, room - span);
    setSpot({ x: Math.round(Math.max(0, left)), y: Math.round(hostBox.bottom - top + FLOAT_GAP) });
    setPanel(next);
  }

  const empty = draft.text.trim().length === 0;
  const addLabel = inputs.allFull ? "Change the inputs" : "Add an input";
  const runLabel = takes > 1 ? `Generate ${takes} takes` : "Generate";

  // A model with its own count setting prices every take in its one request; otherwise each take is a request.
  const { quote, loading: pricing } = useQuote(surface, model.id, providerId, values);
  const total = quote && "amount" in quote ? quote.amount * (countDial ? 1 : takes) : null;
  const priceText = total === null ? null : dollars(total);
  const priceTip =
    quote && "amount" in quote
      ? `${priceText} (≈ ${rupees(total!)}) on ${quote.provider}${!countDial && takes > 1 ? ` · ${dollars(quote.amount)} per take` : ""}`
      : quote
        ? `Price not available: ${quote.unavailable.replace(/^[^:]*:\s*/, "")}`
        : providerId
          ? "Checking the price…"
          : null;
  const runTip = empty ? "Write a prompt first" : [runLabel, priceTip, hint ?? "⌘↵"].filter(Boolean).join(" · ");
  const floatAt = { "--gs-float-x": `${spot.x}px`, "--gs-float-y": `${spot.y}px` } as CSSProperties;

  const onPromptKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
    event.preventDefault();
    if (!empty) onGenerate();
  };

  return (
    <div ref={dock} className="gs-dock" data-selecting={selecting}>
      <div ref={inner} className="gs-dock-inner" style={floatAt}>
        {notice}
        {error && <ErrorBanner message={error} onDismiss={() => onError(null)} />}

        {panel?.kind === "setting" && <SettingPanel model={model} settingKey={panel.key} values={values} />}
        {panel?.kind === "assets" && (
          <AssetPicker
            model={model}
            items={inputs.items}
            uploads={inputs.uploads}
            history={history}
            staged={inputs.staged}
            uploading={inputs.uploading}
            onUpload={inputs.begin}
            onApply={inputs.apply}
            onClose={close}
          />
        )}
        {panel?.kind === "via" && (
          <ViaMenu
            modelId={model.id}
            current={providerId}
            onPick={(id) => {
              setVia(model.id, id);
              close();
            }}
            onConnect={(id) => {
              close();
              onConnect(id);
            }}
          />
        )}
        {panel?.kind === "models" && (
          <ModelMenu
            selectedId={model.id}
            surface={surface}
            onPick={(next) => {
              setModel(next.id);
              close();
            }}
            onClose={close}
          />
        )}

        <div className="gs-dock-stage">
          <div className="gs-promptbox">
            <MediaStrip model={model} />{/* attached inputs */}

            <div className="gs-promptbox-top">
              {inputs.roles.length !== 0 && (
                <>
                  {inputs.input}
                  <button
                    type="button"
                    className="gs-add-input gs-tip gs-tip--start"
                    data-tip={addLabel}
                    disabled={inputs.allFull}
                    aria-label={inputs.uploading ? "Uploading" : addLabel}
                    aria-haspopup="dialog"
                    aria-expanded={panel?.kind === "assets"}
                    onClick={(event) => flip({ kind: "assets" }, event.currentTarget)}
                  >
                    {inputs.uploading ? <span className="gs-spinner" aria-hidden /> : <PlusIcon size={16} />}
                  </button>
                </>
              )}

              <textarea
                ref={field}
                className="gs-promptbox-input"
                rows={1}
                aria-label="Prompt"
                placeholder={PLACEHOLDER_BY_SURFACE[surface]}
                value={draft.text}
                onChange={(event) => draft.setText(event.target.value)}
                onPointerDown={close}
                onFocus={close}
                onKeyDown={onPromptKey}
              />
            </div>

            <div className="gs-promptbox-bar">
              <div className="gs-promptbox-opts">
                <button
                  type="button"
                  className="gs-knob gs-knob--model gs-tip"
                  data-tip="Change model"
                  aria-haspopup="dialog"
                  aria-expanded={panel?.kind === "models"}
                  onClick={(event) => flip({ kind: "models" }, event.currentTarget)}
                >
                  <ModelGlyph modelId={model.id} label={model.label} size={20} />
                  <span className="gs-knob-title">{model.label}</span>
                  <Chevron />
                </button>

                <button
                  type="button"
                  className="gs-knob gs-knob--via gs-tip"
                  data-tip="Choose provider"
                  data-missing={!providerId}
                  aria-haspopup="dialog"
                  aria-expanded={panel?.kind === "via"}
                  onClick={(event) => flip({ kind: "via" }, event.currentTarget)}
                >
                  <span className="gs-knob-text">
                    {providerId ? `via ${providerMeta(providerId)?.name ?? providerId}` : "Connect provider"}
                  </span>
                  <Chevron />
                </button>

                {chipKeys.map((key) => (
                  <SettingChip
                    key={key}
                    model={model}
                    settingKey={key}
                    values={values}
                    open={isOpen(panel, { kind: "setting", key })}
                    onOpen={(trigger) => flip({ kind: "setting", key }, trigger)}
                  />
                ))}

                <TakesStepper value={takes} options={sizes} onChange={changeTakes} />
              </div>

              <span className="gs-go-slot gs-tip gs-tip--end" data-tip={runTip}>
                <button
                  type="button"
                  className="gs-go"
                  disabled={empty}
                  data-busy={generating}
                  aria-label={priceText ? `${runLabel}, costs ${priceText}` : runLabel}
                  onClick={onGenerate}
                >
                  {generating && <span className="gs-go-shimmer" aria-hidden />}
                  <span className="gs-go-arrow" aria-hidden>
                    <ArrowUpIcon size={15} />
                  </span>
                  <span className="gs-go-text">Generate</span>
                  {(priceText || pricing) && (
                    <span className="gs-go-price" data-loading={pricing}>
                      {priceText ?? "$ …"}
                    </span>
                  )}
                </button>
              </span>
            </div>
          </div>

          {selection}
        </div>
      </div>
    </div>
  );
}

function Chevron() {
  return (
    <span className="gs-chevron">
      <CaretDownIcon />
    </span>
  );
}

const DISMISS_LABEL = "Dismiss error";

function ErrorBanner({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  return (
    <div className="gs-error" role="alert">
      <span className="gs-error-ic">
        <WarningIcon />
      </span>
      <span className="gs-error-msg">{message}</span>
      <button
        type="button"
        className="gs-icon-btn gs-icon-btn--ghost"
        title={DISMISS_LABEL}
        aria-label={DISMISS_LABEL}
        onClick={onDismiss}
      >
        <CloseIcon size={12} />
      </button>
    </div>
  );
}

const STEP_KEYS: Record<string, 1 | -1> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };

/** − n/max + control for how many takes one run makes; also a keyboard spinbutton. */
function TakesStepper(props: { value: number; options: number[]; onChange(next: number): void }) {
  const { value, options, onChange } = props;
  const at = Math.max(0, options.indexOf(value));
  const lastAt = options.length - 1;
  const lowest = options[0]!;
  const highest = options[lastAt]!;
  const noun = value === 1 ? "take" : "takes";

  const move = (by: number) => {
    const target = options[Math.min(lastAt, Math.max(0, at + by))]!;
    if (target !== value) onChange(target);
  };

  const onKey = (event: KeyboardEvent<HTMLSpanElement>) => {
    const by = STEP_KEYS[event.key];
    if (by) {
      event.preventDefault();
      move(by);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      onChange(event.key === "Home" ? lowest : highest);
    }
  };

  return (
    <div className="gs-takes gs-tip" data-tip={`${value} ${noun} per run`}>
      <button type="button" className="gs-takes-btn" aria-label="Fewer takes" disabled={at <= 0} onClick={() => move(-1)}>
        <MinusIcon size={12} />
      </button>
      <span
        className="gs-takes-num"
        role="spinbutton"
        tabIndex={0}
        aria-label="Takes"
        aria-valuemin={lowest}
        aria-valuemax={highest}
        aria-valuenow={value}
        aria-valuetext={`${value} ${noun} of ${highest}`}
        onKeyDown={onKey}
      >
        {value}
        <span className="gs-takes-of" aria-hidden>
          /{highest}
        </span>
      </span>
      <button type="button" className="gs-takes-btn" aria-label="More takes" disabled={at >= lastAt} onClick={() => move(1)}>
        <PlusIcon size={12} />
      </button>
    </div>
  );
}

/** "Run this model through": connected providers to pick from, then the ones that still need a key. */
function ViaMenu({
  modelId,
  current,
  onPick,
  onConnect,
}: {
  modelId: string;
  current: string | null;
  onPick: (providerId: string) => void;
  onConnect: (providerId: string | null) => void;
}) {
  const connections = useConnections((state) => state.list);
  const linked = new Set(connections.map((entry) => entry.id));
  const hosts = providersFor(modelId);
  const usable = hosts.filter((host) => linked.has(host.id));
  const locked = hosts.filter((host) => !linked.has(host.id));

  return (
    <div className="gs-float gs-float--via" role="dialog" aria-label="Provider">
      <div className="gs-float-label">Run this model through</div>
      {usable.map((host) => (
        <button key={host.id} type="button" className="gs-via-opt" onClick={() => onPick(host.id)}>
          <ProviderLogo id={host.id} name={host.name} size={24} />
          <span className="gs-via-opt-name">{host.name}</span>
          <span className="gs-via-opt-tick">{host.id === current && <CheckIcon />}</span>
        </button>
      ))}
      {locked.length > 0 && (
        <div className="gs-float-label">{usable.length ? "Also available on" : "Available on"}</div>
      )}
      {locked.map((host) => (
        <button key={host.id} type="button" className="gs-via-opt" data-off onClick={() => onConnect(host.id)}>
          <ProviderLogo id={host.id} name={host.name} size={24} />
          <span className="gs-via-opt-name">{host.name}</span>
          <span className="gs-via-opt-cta">Connect</span>
        </button>
      ))}
      {hosts.length === 0 && <div className="gs-via-none">No provider offers this model yet.</div>}
    </div>
  );
}
