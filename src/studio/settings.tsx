"use client";

import { type ReactNode } from "react";

import type { ModelEntry } from "@/engine/catalog";
import { useSettings } from "@/engine/stores";

import { ratioBox, settingLabel, settingPillLabel, settingValueLabel } from "./data";
import { FormatIcon, GemIcon, ClockIcon, AudioIcon } from "./icons";
import { ChoiceList, FormField, RangeInput } from "./ui";

type Values = Record<string, unknown>;

const SOUND_KEYS = new Set(["generateAudio", "sound", "keepOriginalSound"]);

/** Miniature aspect frame shown in the aspect-ratio chip; dashed when the ratio is "auto". */
function AspectMark({ value }: { value: unknown }) {
  // a non-string value (no ratio chosen) draws the dashed "auto" frame
  let box: ReturnType<typeof ratioBox> = null;
  if (typeof value === "string") box = ratioBox(value);
  return (
    <span className="gs-knob-ratio">
      <span className="gs-knob-ratio-box" data-auto={box ? undefined : true} style={box ?? undefined} />
    </span>
  );
}

function markFor(key: string, value: unknown): ReactNode {
  switch (key) {
    case "aspectRatio":
      return <AspectMark value={value} />;
    case "resolution":
      return <GemIcon size={13} />;
    case "duration":
      return <ClockIcon size={13} />;
    case "outputFormat":
      return <FormatIcon size={13} />;
    default:
      return SOUND_KEYS.has(key) ? <AudioIcon size={13} /> : null;
  }
}

function KnobMark({ settingKey, value }: { settingKey: string; value: unknown }) {
  const mark = markFor(settingKey, value);
  if (!mark) return null;
  return (
    <span className="gs-knob-ic" aria-hidden>
      {mark}
    </span>
  );
}

/**
 * One setting in the composer bar. On/off settings flip in place;
 * every other kind asks the composer to open its popover.
 */
export function SettingChip({
  model,
  settingKey,
  values,
  open,
  onOpen,
}: {
  model: ModelEntry;
  settingKey: string;
  values: Values;
  open: boolean;
  /** opens this setting's panel above `trigger` */
  onOpen(trigger: HTMLElement): void;
}) {
  const update = useSettings((state) => state.set);
  const spec = model.settings[settingKey];
  if (!spec) return null;

  const name = settingLabel(settingKey);
  const current = values[settingKey];

  if (spec.type === "boolean") {
    const enabled = current === true;
    return (
      <button
        type="button"
        className="gs-knob gs-knob--toggle"
        aria-pressed={enabled}
        aria-label={`${name} — ${enabled ? "on" : "off"}`}
        onClick={() => update(model.id, { [settingKey]: !enabled })}
      >
        <KnobMark settingKey={settingKey} value={current} />
        <span className="gs-knob-text">{settingPillLabel(settingKey)}</span>
      </button>
    );
  }

  const shown = settingValueLabel(settingKey, current);
  return (
    <button
      type="button"
      className="gs-knob gs-tip"
      data-tip={name}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={`${name} — ${shown}`}
      onClick={({ currentTarget }) => onOpen(currentTarget)}
    >
      <KnobMark settingKey={settingKey} value={current} />
      <span className="gs-knob-text">{shown}</span>
    </button>
  );
}

/** Popover body for a setting: a pick list for enums, a slider for numbers. */
export function SettingPanel({ model, settingKey, values }: { model: ModelEntry; settingKey: string; values: Values }) {
  const update = useSettings((state) => state.set);
  const spec = model.settings[settingKey];
  if (!spec || spec.type === "boolean") return null;

  const name = settingLabel(settingKey);
  const current = values[settingKey];
  const write = (next: string | number) => update(model.id, { [settingKey]: next });

  if (spec.type === "enum") {
    const chosen = typeof current === "string" ? current : spec.default;
    const choices = spec.values.map((entry) => ({ value: entry, label: settingValueLabel(settingKey, entry) }));
    return (
      <div className="gs-float gs-float--choices" role="dialog" aria-label={name}>
        <FormField label={name}>
          <ChoiceList choices={choices} chosen={chosen} showRatio={settingKey === "aspectRatio"} onChoose={write} />
        </FormField>
      </div>
    );
  }

  const amount = typeof current === "number" ? current : spec.default;
  return (
    <div className="gs-float gs-float--range gs-scroll" role="dialog" aria-label={name}>
      <FormField label={name} readout={settingValueLabel(settingKey, amount)}>
        <RangeInput label={name} min={spec.min} max={spec.max} step={spec.step ?? 1} value={amount} onInput={write} />
      </FormField>
    </div>
  );
}
