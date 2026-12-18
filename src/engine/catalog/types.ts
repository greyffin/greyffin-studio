/** The two halves of the studio. A model produces stills or clips, never both. */
export const SURFACE_IDS = ["image", "video"] as const;
export type Surface = (typeof SURFACE_IDS)[number];

/** Slots a model accepts input media in. */
export const MEDIA_ROLES = ["start", "end", "reference", "video", "audio"] as const;
export type MediaRole = (typeof MEDIA_ROLES)[number];

/** How many inputs of each role a model takes; a missing role is not accepted. */
export type RoleLimits = { [R in MediaRole]?: number };

/** Inputs grouped by the slot they fill. */
export type MediaByRole = { [R in MediaRole]?: MediaItem[] };

/** One attached input, already uploaded to a URL the server can read. */
export interface MediaItem {
  id: string;
  url: string;
  role: MediaRole;
}

interface ChoiceDial {
  type: "enum";
  values: readonly string[];
  default: string;
}

interface SliderDial {
  type: "range";
  min: number;
  max: number;
  step?: number;
  default: number;
}

interface ToggleDial {
  type: "boolean";
  default: boolean;
}

/** A single user-adjustable setting, with the value used when nothing valid is stored. */
export type SettingField = ChoiceDial | SliderDial | ToggleDial;

export interface ModelEntry {
  id: string;
  label: string;
  surface: Surface;
  roles: RoleLimits;
  settings: { [dial: string]: SettingField };
  blurb?: string;
}

/** Everything the server needs to start one run. Sent as the body of POST /api/generate. */
export interface GenerationPlane {
  model: string;
  provider: string | null;
  prompt: { text: string };
  media: MediaByRole;
  settings: { [dial: string]: unknown };
}
