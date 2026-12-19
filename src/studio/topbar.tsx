"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import { type GalleryView, VIEW_LABELS, VIEWS } from "./data";
import { pickProvider } from "@/engine/routing";
import { useActive, useConnections } from "@/engine/stores";

import { ImageIcon, VideoIcon, AssetsIcon, HeartIcon, KeyIcon } from "./icons";
import { dollars, rupees, useBalances } from "./money";

/** Below this many dollars the amount turns amber. */
const LOW_BALANCE_USD = 1;

/** One connected account's balance; flashes when the value changes after a run. */
function BalanceAmount({ name, amount, unit }: { name: string; amount: number; unit: "USD" | "credits" }) {
  const shown = unit === "USD" ? dollars(amount) : `${Math.floor(amount).toLocaleString("en-IN")} credits`;
  const [changed, setChanged] = useState(false);
  const last = useRef(amount);
  useEffect(() => {
    if (last.current === amount) return;
    last.current = amount;
    setChanged(true);
    const timer = window.setTimeout(() => setChanged(false), 1600);
    return () => window.clearTimeout(timer);
  }, [amount]);
  const tip = `${name} balance: ${shown}${unit === "USD" ? ` (≈ ${rupees(amount)})` : ""}. Updates after every run.`;
  return (
    <span className="gs-bal" data-low={unit === "USD" && amount < LOW_BALANCE_USD} data-changed={changed} title={tip} aria-label={tip}>
      <span className="gs-bal-name">{name}</span>
      <span className="gs-bal-amount">{shown}</span>
    </span>
  );
}

type KnownBalance = { id: string; name: string; amount: number; unit: "USD" | "credits" };

/**
 * Live balances. The chip shows the account the selected model will run on (so the number that
 * drops is the one you watch); with more accounts connected, "+N" opens a list of every account.
 */
function Balances() {
  const connections = useConnections((state) => state.list);
  const modelId = useActive((state) => state.model);
  const preferred = useActive((state) => state.via[modelId]);
  const rows = useBalances(connections.map(({ id }) => id).join(","));
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: globalThis.KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const known = (rows ?? []).filter((row): row is KnownBalance => "amount" in row);
  if (known.length === 0) return null;
  const using = pickProvider(modelId, connections.map(({ id }) => id), preferred);
  const main = known.find((row) => row.id === using) ?? known[0]!;
  const others = (rows ?? []).filter((row) => row.id !== main.id);

  return (
    <div className="gs-bal-wrap" ref={box}>
      <BalanceAmount name={main.name} amount={main.amount} unit={main.unit} />
      {others.length > 0 && (
        <button
          type="button"
          className="gs-bal-more"
          aria-expanded={open}
          aria-label={`Show all ${others.length + 1} account balances`}
          onClick={() => setOpen((now) => !now)}
        >
          +{others.length}
        </button>
      )}
      {open && (
        <div className="gs-bal-menu" role="dialog" aria-label="Account balances">
          {[main, ...others].map((row) => (
            <div key={row.id} className="gs-bal-row" data-active={row.id === using}>
              <span className="gs-bal-row-name">
                {row.name}
                {row.id === using && <span className="gs-bal-row-tag">this model</span>}
              </span>
              <span className="gs-bal-row-amount">
                {"amount" in row
                  ? row.unit === "USD"
                    ? `${dollars(row.amount)} · ≈ ${rupees(row.amount)}`
                    : `${Math.floor(row.amount).toLocaleString("en-IN")} credits`
                  : "can't read"}
              </span>
            </div>
          ))}
          <p className="gs-bal-note">Read from each provider. Updates after every run and every 30 s.</p>
        </div>
      )}
      <span className="gs-bal-sep" aria-hidden />
    </div>
  );
}

const SCOPE_ICON: Record<GalleryView, ReactNode> = {
  image: <ImageIcon />,
  video: <VideoIcon />,
  assets: <AssetsIcon />,
  favorites: <HeartIcon size={15} />,
};

/** Index of the tab a key moves to from `at`, or null for keys the tab list ignores. */
function tabTarget(key: string, at: number, count: number): number | null {
  switch (key) {
    case "ArrowRight":
      return (at + 1) % count;
    case "ArrowLeft":
      return (at + count - 1) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}

/** Position of the highlight behind the selected tab, measured from the DOM; null until first measured. */
function useGlider(list: RefObject<HTMLDivElement | null>, view: GalleryView) {
  const [glider, setGlider] = useState<{ left: number; width: number } | null>(null);

  useEffect(() => {
    const tabs = list.current;
    if (!tabs) return;
    let stale = false;
    const place = () => {
      const selected = tabs.querySelector<HTMLElement>('[aria-selected="true"]');
      if (stale || !selected) return;
      setGlider({ left: selected.offsetLeft, width: selected.offsetWidth });
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(tabs);
    // Widths change once the web font arrives.
    void document.fonts.ready.then(place);
    return () => {
      stale = true;
      resize.disconnect();
    };
  }, [list, view]);

  return glider;
}

function Logo() {
  return (
    <div className="gs-logo gs-hud-enter" aria-hidden="true">
      <span className="gs-logo-glyph">
        <svg width="17" height="17" viewBox="76 76 360 360" fill="currentColor">
          <path d="m251.55 435.28c-1.99-0.19-5.55-0.76-6.82-1.08-1.06-0.25-0.93 0.24-1.54-5.88-0.47-4.7-0.98-9.3-1.27-11.33-0.32-2.33-1.47-9.51-1.7-10.59-0.1-0.57-0.34-1.82-0.53-2.76-0.84-4.59-3-13.63-4.44-18.59-10.17-35.01-28.34-62.79-53.48-81.83-9.51-7.2-20.78-13.68-32.51-18.7-2.2-0.96-4.68-1.97-5.5-2.27-0.81-0.29-1.76-0.65-2.12-0.8-0.34-0.17-1.06-0.45-1.59-0.62-0.53-0.17-1.76-0.61-2.75-0.99-1.78-0.66-3.82-1.32-7.52-2.42-1.04-0.31-2.65-0.78-3.54-1.08-0.91-0.27-2.62-0.74-3.81-1.01-1.21-0.3-3.37-0.83-4.83-1.19-9.06-2.24-22.26-4.21-34.73-5.19-2.39-0.19-4.34-0.36-4.36-0.38-0.17-0.17-1.17-5.36-1.38-7.05-0.36-3.07-0.15-10.1 0.42-13.11 0.49-2.63 0.87-4.15 1.08-4.41 0.07-0.08 0.79-0.19 1.61-0.25 11.48-0.7 20.65-1.88 31.33-4.02 9.53-1.93 17.51-4.09 26.26-7.14 25.88-9.02 47.2-22.81 63.02-40.73 5.25-5.95 8.43-10.16 13.34-17.68 5.57-8.53 11.8-20.97 15.44-30.86 0.6-1.61 1.17-3.11 1.27-3.34 0.26-0.53 2.93-8.6 3.77-11.44 1.34-4.4 3.31-11.69 3.56-13.13 0.04-0.34 0.19-0.91 0.28-1.27 0.74-2.54 2.66-12.81 3.3-17.47 0.17-1.34 0.36-2.71 0.42-3.07 0.64-4.3 1-7.8 1.55-14.38l0.15-1.89 1.95-0.38c6.54-1.25 14.99-1.21 21.32 0.09l1.25 0.25 0.09 1.06c0.55 7.81 1.65 17.03 2.71 22.98 0.06 0.29 0.21 1.14 0.32 1.9 0.27 1.7 1.48 7.65 1.58 7.82 0.05 0.08 0.13 0.55 0.22 1.08 0.08 0.53 0.16 0.99 0.21 1.08 0.04 0.06 0.15 0.44 0.21 0.85 0.06 0.4 0.17 0.89 0.23 1.08 0.07 0.19 0.13 0.53 0.17 0.74 0.19 0.95 2.48 9.32 3.37 12.24 0.87 2.92 3.07 9.66 3.32 10.16 0.11 0.24 0.6 1.49 1.06 2.76 1.23 3.28 3.62 9.27 3.81 9.53 0.09 0.12 0.32 0.7 0.53 1.27 0.22 0.59 0.47 1.16 0.53 1.27 0.09 0.13 0.81 1.59 1.59 3.28 1.61 3.45 4.87 9.68 6.46 12.33 4.72 7.92 11.4 17.21 16.41 22.83 5.81 6.48 9.7 10.18 17.37 16.47 2.86 2.37 8.28 6.14 13.91 9.68 3.67 2.29 11.42 6.46 14.96 8.03 0.89 0.38 2.16 0.95 2.79 1.25 3.77 1.76 11.08 4.59 16.31 6.35 8.15 2.73 16.05 4.85 24.88 6.61 4.15 0.82 5.28 1.04 8.16 1.46 2.07 0.3 9.17 1.19 10.37 1.29 0.77 0.06 1.57 0.15 1.8 0.21 0.24 0.05 1.3 0.15 2.33 0.21 1.06 0.09 2.08 0.2 2.29 0.24 0.21 0.04 1.59 0.12 3.07 0.21 1.48 0.06 2.92 0.17 3.22 0.19 0.3 0.04 0.64 0.06 0.76 0.08 0.32 0.03 0.83 1.87 1.38 5 0.32 1.87 0.47 3.67 0.51 6.78 0.08 4.4-0.07 6.04-0.98 10.65-0.38 2.01-0.5 2.37-0.84 2.37-0.89 0-12.37 1.08-14.72 1.38-11.14 1.44-20.76 3.18-27.3 4.94-1.27 0.33-2.61 0.69-2.97 0.76-1.75 0.4-11.75 3.47-13.97 4.3-11.23 4.17-18.15 7.26-25.9 11.54-13.24 7.28-22.94 14.55-32.79 24.54-10.65 10.85-19.5 23.38-26.87 38.1-5.51 11-10.27 23.98-13.68 37.28-1.76 6.92-4.58 21.43-4.96 25.73-0.06 0.7-0.21 1.88-0.32 2.65-0.48 3.26-0.67 5.01-1.06 9.4-0.27 3.01-0.5 4.7-0.67 4.81-0.41 0.25-3.79 0.82-6.74 1.16-2.86 0.32-7.33 0.34-10.06 0.06z" />
        </svg>
      </span>
      <span className="gs-logo-word">
        Greyffin <span>Studio</span>
      </span>
    </div>
  );
}

/** Floating header: logo, gallery scope tabs and the providers button. */
export function Topbar({
  view,
  onView,
  busy,
  connectedCount,
  onKeys,
}: {
  view: GalleryView;
  onView(next: GalleryView): void;
  busy: boolean;
  /** Connected providers, or -1 while the list is still loading. */
  connectedCount: number;
  onKeys: () => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const glider = useGlider(list, view);

  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const to = tabTarget(event.key, VIEWS.indexOf(view), VIEWS.length);
    if (to === null) return;
    event.preventDefault();
    onView(VIEWS[to]!);
    list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
  };

  const gliderStyle = {
    "--glider-x": `${glider?.left ?? 0}px`,
    "--glider-w": `${glider?.width ?? 0}px`,
  } as CSSProperties;

  const connected = connectedCount > 0;
  const providerText = connected
    ? `${connectedCount} ${connectedCount === 1 ? "provider" : "providers"}`
    : "Connect provider";

  return (
    <div className="gs-hud">
      <h1 className="gs-visually-hidden">Greyffin Studio — AI image and video studio</h1>

      <Logo />

      <div className="gs-hud-pill gs-hud-enter">
        <div className="gs-scope" role="tablist" aria-label="Gallery scope" ref={list} onKeyDown={onTabKey}>
          <span className="gs-scope-glider" data-ready={glider !== null} aria-hidden style={gliderStyle} />
          {VIEWS.map((scope) => {
            const selected = scope === view;
            return (
              <button
                key={scope}
                id={`gs-tab-${scope}`}
                type="button"
                role="tab"
                className="gs-scope-tab"
                data-view={scope}
                aria-selected={selected}
                aria-controls="gs-panel"
                aria-label={VIEW_LABELS[scope]}
                tabIndex={selected ? undefined : -1}
                title={scope === "favorites" ? VIEW_LABELS[scope] : undefined}
                onClick={() => onView(scope)}
              >
                {SCOPE_ICON[scope]}
                <span className="gs-scope-text">{VIEW_LABELS[scope]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="gs-hud-pill gs-hud-enter">
        <Balances />
        <button
          type="button"
          className="gs-conn"
          data-busy={busy}
          data-ready={connected}
          aria-label="Providers and API keys"
          title="Providers and API keys"
          onClick={onKeys}
        >
          <KeyIcon />
          <span className="gs-conn-text">{providerText}</span>
          <span className="gs-conn-dot" />
        </button>
      </div>
    </div>
  );
}
