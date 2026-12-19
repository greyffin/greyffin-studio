import type { MediaRole, ModelEntry, SettingField } from "./types";

type Roles = Partial<Record<MediaRole, number>>;
type Fields = Record<string, SettingField>;

const enumOf = (values: readonly string[], fallback = values[0]!): SettingField => ({
  type: "enum",
  values,
  default: fallback,
});
const range = (min: number, max: number, fallback: number, step?: number): SettingField => ({
  type: "range",
  min,
  max,
  default: fallback,
  ...(step ? { step } : {}),
});
const flag = (fallback: boolean): SettingField => ({ type: "boolean", default: fallback });

const WIDE = ["16:9", "9:16", "1:1"] as const;
const CINEMA = ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"] as const;
const PHOTO = ["1:1", "4:3", "3:4", "16:9", "9:16", "3:2", "2:3", "21:9"] as const;

function video(id: string, label: string, roles: Roles, settings: Fields = {}): ModelEntry {
  return {
    id,
    surface: "video",
    label,
    roles,
    settings: {
      aspectRatio: enumOf(WIDE),
      resolution: enumOf(["720p", "1080p"]),
      duration: range(4, 10, 5),
      ...settings,
    },
  };
}

function image(id: string, label: string, references: number, settings: Fields = {}): ModelEntry {
  return {
    id,
    surface: "image",
    label,
    roles: references ? { reference: references } : {},
    settings: {
      aspectRatio: enumOf(["1:1", ...PHOTO.filter((ratio) => ratio !== "1:1")]),
      resolution: enumOf(["1k", "2k", "4k"]),
      ...settings,
    },
  };
}

const seedance = (resolutions: string[], max: number): Fields => ({
  aspectRatio: enumOf(CINEMA),
  resolution: enumOf(resolutions, resolutions.includes("720p") ? "720p" : resolutions[0]),
  duration: range(4, max, 5),
  generateAudio: flag(true),
});

const MUSE_VIDEO: Fields = {
  aspectRatio: enumOf(CINEMA),
  resolution: enumOf(["720p"]),
  duration: range(4, 30, 5),
};

const kling3: Fields = {
  aspectRatio: enumOf(WIDE),
  duration: range(3, 15, 5),
  sound: flag(true),
};

export const MODELS: readonly ModelEntry[] = [
  video("seedance-2.5", "Seedance 2.5", { start: 1, end: 1, reference: 30, video: 10, audio: 10 }, seedance(["480p", "720p", "1080p", "4k"], 30)),
  video("seedance-2.5-flash", "Seedance 2.5 Flash", { start: 1, end: 1, reference: 10, video: 5, audio: 5 }, seedance(["480p", "720p"], 30)),
  video("seedance-2", "Seedance 2.0", { start: 1, end: 1, reference: 9, video: 3, audio: 3 }, seedance(["480p", "720p", "1080p", "4k"], 15)),
  video("seedance-2-fast", "Seedance 2.0 Fast", { start: 1, end: 1, reference: 9, video: 3, audio: 3 }, seedance(["480p", "720p"], 15)),
  video("seedance-2-mini", "Seedance 2.0 Mini", { start: 1, end: 1, reference: 9, video: 3, audio: 3 }, seedance(["480p", "720p"], 15)),
  video("seedance-2.5-edit", "Seedance 2.5 Edit", { video: 1, reference: 30, audio: 10 }, {
    aspectRatio: enumOf(CINEMA),
    resolution: enumOf(["480p", "720p"], "720p"),
    duration: range(4, 30, 5),
    generateAudio: flag(true),
  }),
  video("seedance-2.5-extend", "Seedance 2.5 Extend", { video: 1, reference: 30, audio: 10 }, {
    resolution: enumOf(["480p", "720p"], "720p"),
    duration: range(4, 30, 5),
    generateAudio: flag(true),
  }),
  video("veo-3.1", "Veo 3.1", { start: 1, end: 1, reference: 3 }, {
    aspectRatio: enumOf(["16:9", "9:16"]),
    resolution: enumOf(["720p", "1080p", "4k"]),
    duration: enumOf(["8", "6", "4"]),
    generateAudio: flag(true),
  }),
  video("veo-3.1-fast", "Veo 3.1 Fast", { start: 1, end: 1 }, {
    aspectRatio: enumOf(["16:9", "9:16"]),
    resolution: enumOf(["720p", "1080p"]),
    duration: enumOf(["8", "6", "4"]),
    generateAudio: flag(true),
  }),
  video("kling-4", "Kling 4.0", { start: 1, end: 1 }, {
    aspectRatio: enumOf(CINEMA),
    resolution: enumOf(["720p", "1080p", "4k"], "1080p"),
    duration: range(3, 15, 5),
  }),
  video("kling-3-turbo", "Kling 3.0 Turbo", { start: 1 }, { duration: range(3, 15, 5) }),
  video("kling-3-std", "Kling 3.0 Standard", { start: 1, end: 1 }, { ...kling3, resolution: enumOf(["720p"]) }),
  video("kling-3-pro", "Kling 3.0 Pro", { start: 1, end: 1 }, { ...kling3, resolution: enumOf(["1080p"]) }),
  video("kling-3-4k", "Kling 3.0 4K", { start: 1, end: 1 }, { ...kling3, resolution: enumOf(["4k"]) }),
  {
    id: "kling-3-motion-std",
    surface: "video",
    label: "Kling 3.0 Motion Control",
    roles: { start: 1, video: 1 },
    settings: { keepOriginalSound: flag(true), characterOrientation: enumOf(["video", "image"]) },
  },
  {
    id: "kling-3-motion-pro",
    surface: "video",
    label: "Kling 3.0 Motion Control Pro",
    roles: { start: 1, video: 1 },
    settings: { keepOriginalSound: flag(true), characterOrientation: enumOf(["video", "image"]) },
  },
  video("kling-o3", "Kling O3", { start: 1, end: 1 }),
  video("kling-o1", "Kling O1", { start: 1, end: 1 }),
  video("kling-2.6", "Kling 2.6", { start: 1 }, { duration: enumOf(["5", "10"]), sound: flag(true) }),
  video("kling-2.5", "Kling 2.5 Turbo", { start: 1, end: 1 }, { duration: enumOf(["5", "10"]) }),
  video("wan-3", "Wan 3.0", { start: 1, end: 1, reference: 10, video: 5, audio: 5 }, {
    aspectRatio: enumOf(["16:9", "9:16", "1:1", "4:3", "3:4"]),
    resolution: enumOf(["480p", "720p", "1080p"], "720p"),
    duration: range(2, 30, 5),
    generateAudio: flag(true),
  }),
  video("wan-3-prime", "Wan 3.0 Prime", { start: 1, end: 1, reference: 10, video: 5, audio: 5 }, {
    aspectRatio: enumOf(["16:9", "9:16", "1:1", "4:3", "3:4"]),
    resolution: enumOf(["480p", "720p", "1080p"], "720p"),
    duration: range(2, 30, 5),
    generateAudio: flag(true),
  }),
  video("wan-2.7", "Wan 2.7", { start: 1, end: 1 }, {
    aspectRatio: enumOf(["16:9", "9:16", "1:1", "4:3", "3:4"]),
    duration: range(2, 15, 5),
  }),
  video("wan-2.6", "Wan 2.6", { start: 1 }, { duration: enumOf(["5", "10", "15"]) }),
  video("minimax-h3", "MiniMax Hailuo 3", { start: 1, end: 1, reference: 9, video: 3, audio: 3 }, {
    aspectRatio: enumOf(CINEMA),
    resolution: enumOf(["768p", "1080p"]),
    duration: range(4, 15, 6),
  }),
  video("minimax-hailuo-2.3", "MiniMax Hailuo 2.3", { start: 1 }, {
    resolution: enumOf(["768p", "1080p"]),
    duration: enumOf(["6", "10"]),
  }),
  video("grok-imagine-video-1.5", "Grok Imagine Video 1.5", { start: 1, end: 1, reference: 7 }, {
    aspectRatio: enumOf(CINEMA),
    resolution: enumOf(["480p", "720p", "1080p"], "720p"),
    duration: range(1, 15, 8),
    generateAudio: flag(true),
  }),
  video("runway-gen-4.5", "Runway Gen-4.5", { start: 1 }, {
    aspectRatio: enumOf(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"]),
    resolution: enumOf(["720p"]),
    duration: range(2, 10, 5),
  }),
  video("ray-3.2", "Luma Ray 3.2", { start: 1, end: 1 }, {
    aspectRatio: enumOf(["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"]),
    resolution: enumOf(["540p", "720p", "1080p"], "720p"),
    duration: enumOf(["5", "10"]),
  }),
  video("magi-2", "MAGI-2", { start: 1 }, {
    aspectRatio: enumOf(["16:9", "9:16", "1:1"]),
    resolution: enumOf(["1080p"]),
    duration: range(4, 10, 5),
  }),
  // Meta Muse Video 2: 720p with sound (always on), 4-30 s. Edit takes up to 5 clips; Extend continues one clip.
  video("muse-video-2", "Muse Video 2", { start: 1, reference: 20, audio: 5 }, MUSE_VIDEO),
  video("muse-video-2-edit", "Muse Video 2 Edit", { video: 5, reference: 20, audio: 5 }, MUSE_VIDEO),
  video("muse-video-2-extend", "Muse Video 2 Extend", { video: 1, reference: 20, audio: 5 }, MUSE_VIDEO),
  video("happywan", "HappyWan", { start: 1 }, {
    aspectRatio: enumOf(["16:9", "9:16", "1:1"]),
    resolution: enumOf(["480p", "720p", "1080p"], "720p"),
    duration: range(4, 10, 5),
  }),
  video("happy-horse-1.1", "Happy Horse 1.1", { start: 1 }),
  video("happy-horse-1", "Happy Horse 1.0", { start: 1 }),
  video("ltx-2.5-pro", "LTX 2.5 Pro", { start: 1 }),
  video("ltx-2.5-fast", "LTX 2.5 Fast", { start: 1 }),
  video("pixverse-6", "PixVerse 6", { start: 1 }),
  video("flux-3", "Flux 3 Video", { start: 1 }),
  video("dop", "DoP", { start: 1 }),

  image("nano-banana-pro", "Nano Banana Pro", 14),
  image("nano-banana-3", "Nano Banana 3", 14),
  image("nano-banana-2", "Nano Banana 2", 14),
  image("gpt-image-2", "GPT Image 2", 16, { resolution: enumOf(["1k", "2k", "4k"]) }),
  image("seedream-5", "Seedream 5 Pro", 10, { resolution: enumOf(["2k"]) }),
  image("seedream-4.5", "Seedream 4.5", 14, { resolution: enumOf(["2k", "4k"]) }),
  image("muse-image-2", "Muse Image 2", 10),
  image("muse-image", "Muse Image", 10),
  image("flux-2", "Flux 2 Pro", 8),
  image("grok-imagine-2", "Grok Imagine 2.0", 5),
  image("ideogram-4", "Ideogram 4.0", 5),
  image("recraft-4.1", "Recraft 4.1", 0),
  image("qwen-image-3", "Qwen Image 3", 3),
  image("z-image-turbo", "Z-Image Turbo", 0),
  {
    id: "soul-2",
    surface: "image",
    label: "Soul 2",
    roles: {},
    settings: {
      aspectRatio: enumOf(["1:1", "9:16", "16:9", "4:3", "3:4", "2:3", "3:2"]),
      resolution: enumOf(["720p", "1080p"]),
      batchSize: enumOf(["1", "4"]),
      enhancePrompt: flag(false),
    },
  },
  {
    id: "soul-cinema",
    surface: "image",
    label: "Soul Cinema",
    roles: {},
    settings: {
      aspectRatio: enumOf(["1:1", "9:16", "16:9", "4:3", "3:4", "2:3", "3:2"]),
      resolution: enumOf(["720p", "1080p"]),
      batchSize: enumOf(["1", "4"]),
      enhancePrompt: flag(false),
    },
  },
];
