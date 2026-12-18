"use client";

import { type CSSProperties, type ReactNode, useLayoutEffect, useRef } from "react";

import { ratioBox } from "./data";
import { CheckIcon } from "./icons";

/** A labelled block for a popover; with `readout` the current value sits right of the label. */
export function FormField({ label, readout, children }: { label: string; readout?: string; children: ReactNode }) {
  const title = <div className="gs-form-label">{label}</div>;
  return (
    <div className="gs-form-field">
      {readout === undefined ? (
        title
      ) : (
        <div className="gs-form-field-head">
          {title}
          <div className="gs-form-readout">{readout}</div>
        </div>
      )}
      {children}
    </div>
  );
}

type Choice = { value: string; label: string };

/** Small frame drawn in the proportions of an aspect ratio ("auto" gets a dashed placeholder). */
function RatioShape({ ratio }: { ratio: string }) {
  const box = ratioBox(ratio);
  return (
    <span className="gs-choice-shape" aria-hidden>
      <span className="gs-choice-frame" data-auto={box ? undefined : true} style={box ?? undefined} />
    </span>
  );
}

/** Vertical list of toggle buttons; opens scrolled so the chosen entry sits mid-list. */
export function ChoiceList({
  choices,
  chosen,
  onChoose,
  showRatio = false,
}: {
  choices: readonly Choice[];
  chosen: string;
  onChoose: (value: string) => void;
  showRatio?: boolean;
}) {
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const host = scroller.current;
    const hit = host?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!host || !hit) return;
    const centred = hit.offsetTop - (host.clientHeight - hit.offsetHeight) / 2;
    host.scrollTop = centred > 0 ? centred : 0;
  }, []);

  return (
    <div ref={scroller} role="group" className="gs-choices gs-scroll">
      {choices.map(({ value, label }) => {
        const isOn = value === chosen;
        return (
          <button key={value} type="button" className="gs-choice" aria-pressed={isOn} onClick={() => onChoose(value)}>
            {showRatio && <RatioShape ratio={value} />}
            <span className="gs-choice-text">{label}</span>
            {isOn && (
              <span className="gs-choice-tick" aria-hidden>
                <CheckIcon size={12} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Native range input whose filled part is painted through a custom property. */
export function RangeInput({
  label,
  min,
  max,
  step = 1,
  value,
  onInput,
}: {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onInput: (value: number) => void;
}) {
  const span = max - min || 1;
  const filled = ((value - min) / span) * 100;
  return (
    <input
      type="range"
      className="gs-range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      style={{ "--gs-range-fill": `${filled.toFixed(1)}%` } as CSSProperties}
      onChange={(event) => onInput(Number(event.target.value))}
    />
  );
}
