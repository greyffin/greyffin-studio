import type { Adapter, Credentials, JobInput, JobUpdate } from "../types";

/** Public URLs of everything attached to a job, grouped the way Higgsfield's endpoints take them. */
interface Attached {
  start?: string;
  end?: string;
  refs: string[];
  videos: string[];
  audios: string[];
}

type Dials = Record<string, unknown>;
type Body = Record<string, unknown>;
type Request = { path: string; body: Body };
type Builder = (prompt: string, dials: Dials, media: Attached) => Request;

/** Drops optional fields that are absent or empty lists, so they are left out of the request entirely. */
function compact(body: Body): Body {
  const kept: Body = {};
  for (const [field, value] of Object.entries(body)) {
    if (value === undefined) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    kept[field] = value;
  }
  return kept;
}

const ifTruthy = <V,>(value: V): V | undefined => (value ? value : undefined);

// ---- endpoint families with their own body layout ---------------------------------------------

const soul =
  (path: string): Builder =>
  (prompt, dials) => ({
    path,
    body: {
      prompt,
      batch_size: Number(dials.batchSize),
      resolution: dials.resolution,
      aspect_ratio: dials.aspectRatio,
      enhance_prompt: dials.enhancePrompt,
    },
  });

const klingTurbo: Builder = (prompt, dials, { start }) => ({
  path: `kling-video/v3.0-turbo/${start ? "image" : "text"}-to-video`,
  body: compact({
    prompt,
    duration: dials.duration,
    resolution: dials.resolution,
    image_url: start,
    aspect_ratio: start ? undefined : dials.aspectRatio,
  }),
});

const kling3 =
  (family: string): Builder =>
  (prompt, dials, { start, end }) => ({
    path: `${family}/${start ? "image" : "text"}-to-video`,
    body: compact({
      prompt,
      sound: dials.sound ? "on" : "off",
      duration: dials.duration,
      cfg_scale: dials.cfgScale,
      multi_shots: dials.multiShots,
      image_url: start,
      last_image_url: start ? end : undefined,
      aspect_ratio: start ? undefined : dials.aspectRatio,
    }),
  });

const klingMotion =
  (path: string): Builder =>
  (prompt, dials, { start, videos }) => ({
    path,
    body: compact({
      prompt,
      image_url: start,
      video_url: ifTruthy(videos[0]),
      keep_original_sound: dials.keepOriginalSound ? "yes" : "no",
      character_orientation: dials.characterOrientation,
    }),
  });

function seedanceCommon(prompt: string, dials: Dials, timed: boolean): Body {
  return {
    prompt,
    resolution: dials.resolution,
    generate_audio: dials.generateAudio,
    duration: timed ? dials.duration : undefined,
    output_format: ifTruthy(dials.outputFormat),
  };
}

const seedance =
  (family: string): Builder =>
  (prompt, dials, { start, end, refs, videos, audios }) => {
    const common = seedanceCommon(prompt, dials, true);
    if (start) {
      return { path: `${family}/image-to-video`, body: compact({ ...common, image_url: start, end_image_url: end }) };
    }
    const referenced = refs.length + videos.length + audios.length > 0;
    return {
      path: `${family}/${referenced ? "reference" : "text"}-to-video`,
      body: compact({
        ...common,
        aspect_ratio: dials.aspectRatio,
        image_urls: refs,
        video_urls: videos,
        audio_urls: audios,
      }),
    };
  };

/** Seedance edit/extend: the first clip is the source, any further clips are extra references. */
const seedanceOnClip =
  (path: string, timed: boolean): Builder =>
  (prompt, dials, { refs, videos, audios }) => ({
    path,
    body: compact({
      ...seedanceCommon(prompt, dials, timed),
      video_url: ifTruthy(videos[0]),
      image_urls: refs,
      video_urls: videos.slice(1),
      audio_urls: audios,
    }),
  });

// ---- everything else: one shared body, endpoint chosen by what is attached --------------------

interface Endpoints {
  text?: string;
  image?: string;
  firstLast?: string;
  reference?: string;
  /** The reference endpoint also takes the start frame (as image_url). */
  refStart?: boolean;
  /** The reference endpoint takes one audio clip (audio_url) rather than a list. */
  singleAudio?: boolean;
  /** The image-to-video endpoint has no aspect_ratio (it follows the image). */
  noAspectOnImage?: boolean;
  /** Send generate_audio. */
  audioFlag?: boolean;
  /** Send sound: on/off. */
  sound?: boolean;
}

/** A family that has a text-to-video endpoint and a matching image-to-video one. */
const textOrImage = (family: string, extra: Partial<Endpoints> = {}): Endpoints => ({
  text: `${family}/text-to-video`,
  image: `${family}/image-to-video`,
  ...extra,
});

/** Enum settings arrive as strings ("5"), ranges as numbers; Higgsfield wants a number either way. */
const seconds = (value: unknown) => (value === undefined || value === null || value === "" ? undefined : Number(value));

const routed =
  (ends: Endpoints): Builder =>
  (prompt, dials, { start, end, refs, videos, audios }) => {
    const shared: Body = compact({
      prompt,
      aspect_ratio: ifTruthy(dials.aspectRatio),
      resolution: ifTruthy(dials.resolution),
      duration: seconds(dials.duration),
      generate_audio: ends.audioFlag && typeof dials.generateAudio === "boolean" ? dials.generateAudio : undefined,
      sound: ends.sound ? (dials.sound ? "on" : "off") : undefined,
    });
    const via = (path: string, extra: Body = {}, drop: string[] = []): Request => {
      const body = compact({ ...shared, ...extra });
      for (const field of drop) delete body[field];
      return { path, body };
    };
    const referenced = refs.length + videos.length + audios.length > 0;
    const toReference = () =>
      via(ends.reference!, {
        image_url: ends.refStart ? start : undefined,
        image_urls: refs,
        video_urls: videos,
        ...(ends.singleAudio ? { audio_url: ifTruthy(audios[0]) } : { audio_urls: audios }),
      });

    if (ends.firstLast && (start || end)) {
      return via(ends.firstLast, { first_frame_url: start, last_frame_url: end });
    }
    if (ends.reference && (referenced || (ends.refStart && start))) return toReference();
    if (ends.image && start) return via(ends.image, { image_url: start, end_image_url: end }, ends.noAspectOnImage ? ["aspect_ratio"] : []);
    if (ends.text) return via(ends.text);
    if (ends.reference) return toReference();
    const fallback = ends.image ?? ends.firstLast;
    if (!fallback) throw new Error("Model has no platform path");
    return via(fallback);
  };

/**
 * Kling O1 ("omni") and O3: a reference video goes to video-reference (with up to 4 images, no frames);
 * otherwise image-reference, which takes frames and reference images together. O1's frames-only jobs
 * use first-last-frame.
 */
const klingOmni =
  (family: string, framesEndpoint?: string): Builder =>
  (prompt, dials, { start, end, refs, videos }) => {
    const shared = { prompt, aspect_ratio: ifTruthy(dials.aspectRatio), duration: seconds(dials.duration) };
    if (videos.length) {
      if (start || end) throw new Error("Kling can't combine a start or end frame with a reference video. Remove the frame or the video.");
      return { path: `${family}/video-reference`, body: compact({ ...shared, video_urls: [videos[0]], image_urls: refs.slice(0, 4) }) };
    }
    if (framesEndpoint && start && refs.length === 0) {
      return { path: framesEndpoint, body: compact({ ...shared, first_frame_url: start, last_frame_url: end }) };
    }
    return { path: `${family}/image-reference`, body: compact({ ...shared, first_frame_url: start, last_frame_url: end, image_urls: refs }) };
  };

const BUILDERS: Record<string, Builder> = {
  "soul-cinema": soul("higgsfield-ai/soul/cinema"),
  "soul-2": soul("higgsfield-ai/soul/v2/standard"),

  "kling-3-turbo": klingTurbo,
  "kling-3-std": kling3("kling-video/v3.0/std"),
  "kling-3-pro": kling3("kling-video/v3.0/pro"),
  "kling-3-4k": kling3("kling-video/v3.0/4k"),
  "kling-3-motion-std": klingMotion("kling-video/v3/motion-control/std"),
  "kling-3-motion-pro": klingMotion("kling-video/v3/motion-control/pro"),

  "seedance-2": seedance("bytedance/seedance-2.0"),
  "seedance-2-fast": seedance("bytedance/seedance-2.0/fast"),
  "seedance-2-mini": seedance("bytedance/seedance-2.0/mini"),
  "seedance-2.5": seedance("bytedance/seedance-2.5"),
  "seedance-2.5-edit": seedanceOnClip("bytedance/seedance-2.5/video-edit", false),
  "seedance-2.5-extend": seedanceOnClip("bytedance/seedance-2.5/video-extend", true),

  dop: routed({ image: "higgsfield-ai/dop/lite" }),
  "flux-2": routed({ text: "flux-2-pro" }),
  "flux-3": routed(textOrImage("blackforestlabs/flux-3")),
  "grok-imagine-2": routed({ text: "xai/grok-imagine-image-2.0" }),
  "grok-imagine-video-1.5": routed({ reference: "xai/grok-imagine-video/v1.5/reference-to-video", refStart: true, singleAudio: true }),
  "happy-horse-1.1": routed(textOrImage("alibaba/happy-horse/v1.1")),
  "happy-horse-1": routed(textOrImage("alibaba/happy-horse")),
  "ideogram-4": routed({ text: "ideogram/v4.0" }),
  // Text-only jobs use the pro text endpoint: there is no standard one.
  "kling-2.5": routed({ text: "kling-video/v2.5-turbo/pro/text-to-video", image: "kling-video/v2.5-turbo/standard/image-to-video" }),
  "kling-2.6": routed(textOrImage("kling-video/v2.6/pro", { sound: true })),
  "kling-o1": klingOmni("kling-video/omni", "kling-video/omni/first-last-frame"),
  "kling-o3": klingOmni("kling-video/o3"),
  "ltx-2.5-fast": routed({ text: "lightricks/ltx-2.5/text-to-video/fast", image: "lightricks/ltx-2.5/image-to-video/fast" }),
  "ltx-2.5-pro": routed({ text: "lightricks/ltx-2.5/text-to-video/pro", image: "lightricks/ltx-2.5/image-to-video/pro" }),
  "magi-2": routed({ ...textOrImage("sand/magi-2"), reference: "sand/magi-2/reference-to-video", audioFlag: true }),
  "minimax-hailuo-2.3": routed(textOrImage("minimax/hailuo-2.3/standard")),
  "pixverse-6": routed(textOrImage("pixverse/v6", { noAspectOnImage: true, audioFlag: true })),
  "qwen-image-3": routed({ text: "alibaba/qwen-image-3/text-to-image" }),
  "recraft-4.1": routed({ text: "recraft/v4.1/text-to-image" }),
  "wan-2.6": routed(textOrImage("wan/v2.6")),
  "wan-2.7": routed(textOrImage("wan/v2.7")),
  "wan-3-prime": routed(textOrImage("alibaba/wan-3.0-prime", { reference: "alibaba/wan-3.0-prime/reference-to-video", audioFlag: true })),
  "wan-3": routed(textOrImage("alibaba/wan-3.0", { reference: "alibaba/wan-3.0/reference-to-video", audioFlag: true })),
  "z-image-turbo": routed({ text: "z-image/turbo" }),
};

/** Resolves every attachment to a public URL, in the order start, end, references, clips, audio. */
async function collectMedia(job: JobInput): Promise<Attached> {
  const each = (files: JobInput["references"]) => Promise.all(files.map((file) => file.publicUrl()));
  // An empty URL counts as nothing attached.
  const start = (job.start && (await job.start.publicUrl())) || undefined;
  const end = (job.end && (await job.end.publicUrl())) || undefined;
  const refs = await each(job.references);
  const videos = await each(job.videos);
  const audios = await each(job.audios);
  return { start, end, refs, videos, audios };
}

function parseReply(text: string): Record<string, unknown> {
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { detail: text };
  }
}

/** Calls the Higgsfield API at the address saved with the key. POST when a payload is given, GET otherwise. */
async function callHiggsfield(creds: Credentials, path: string, payload?: Body): Promise<Record<string, unknown>> {
  const root = (creds.baseUrl ?? "").replace(/\/+$/, "");
  if (!root) throw new Error("Set the Higgsfield API address in Providers");
  const headers: Record<string, string> = { Authorization: `Key ${creds.key}` };
  const init: RequestInit = { method: payload ? "POST" : "GET", headers };
  if (payload) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(payload);
  }
  const response = await fetch(root + path, init);
  const reply = parseReply(await response.text());
  if (response.ok) return reply;
  const detail = reply.detail;
  throw new Error(typeof detail === "string" ? detail : `Higgsfield request failed (${response.status})`);
}

/** What submit hands back and poll receives: the Higgsfield request id plus which surface asked for it. */
type Ticket = { id: string; kind: "image" | "video" };

function finishedOutputs(reply: Record<string, unknown>, kind: Ticket["kind"]): NonNullable<JobUpdate["outputs"]> {
  const clip = (reply.video as { url?: string } | null | undefined)?.url;
  if (clip) return [{ url: clip, kind: "video" }];
  const stills = Array.isArray(reply.images) ? (reply.images as { url?: string }[]) : [];
  const outputKind = kind === "video" ? "video" : "image";
  const found: NonNullable<JobUpdate["outputs"]> = [];
  for (const still of stills) {
    if (still.url) found.push({ url: still.url, kind: outputKind });
  }
  return found;
}

export const higgsfield: Adapter = {
  async submit(ctx, job) {
    // Checked before anything is uploaded. Every Higgsfield endpoint takes an end frame only next to a start frame.
    if (job.end && !job.start) throw new Error("Higgsfield needs a start frame to use an end frame. Add a start frame, or remove the end frame.");
    if ((job.model.id === "kling-o1" || job.model.id === "kling-o3") && job.videos.length && (job.start || job.end)) {
      throw new Error("Kling can't combine a start or end frame with a reference video. Remove the frame or the video.");
    }
    const media = await collectMedia(job);
    const build = BUILDERS[job.model.id];
    if (!build) throw new Error(`Higgsfield has no route for ${job.model.id}`);
    const { path, body } = build(job.prompt, job.settings, media);
    const reply = await callHiggsfield(ctx.creds, `/${path}`, body);
    const requestId = reply.request_id;
    if (typeof requestId !== "string") throw new Error("Higgsfield did not return a request id");
    const ticket: Ticket = { id: requestId, kind: job.model.surface };
    return ticket;
  },

  async poll(ctx, ref): Promise<JobUpdate> {
    const { id, kind } = ref as Ticket;
    const reply = await callHiggsfield(ctx.creds, `/requests/${encodeURIComponent(id)}/status`);
    switch (String(reply.status ?? "")) {
      case "completed":
        return { state: "completed", outputs: finishedOutputs(reply, kind) };
      case "failed":
        return { state: "failed", error: typeof reply.error === "string" ? reply.error : undefined };
      case "nsfw":
        return { state: "nsfw" };
      case "canceled":
        return { state: "canceled" };
      case "queued":
        return { state: "queued" };
      default:
        return { state: "running" };
    }
  },
};
