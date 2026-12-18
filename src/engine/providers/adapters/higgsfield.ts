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
}

/** A family that has a text-to-video endpoint and a matching image-to-video one. */
const textOrImage = (family: string): Endpoints => ({
  text: `${family}/text-to-video`,
  image: `${family}/image-to-video`,
});

const routed =
  (ends: Endpoints): Builder =>
  (prompt, dials, { start, end, refs, videos }) => {
    const shared: Body = compact({
      prompt,
      aspect_ratio: ifTruthy(dials.aspectRatio),
      resolution: ifTruthy(dials.resolution),
      duration: typeof dials.duration === "number" ? dials.duration : undefined,
    });
    const via = (path: string, extra: Body = {}): Request => ({ path, body: compact({ ...shared, ...extra }) });

    if (ends.firstLast && (start || end)) {
      return via(ends.firstLast, { first_frame_url: start, last_frame_url: end });
    }
    if (ends.image && start) return via(ends.image, { image_url: start, last_image_url: end });
    if (ends.reference && refs.length + videos.length > 0) {
      return via(ends.reference, { image_urls: refs, video_urls: videos });
    }
    if (ends.text) return via(ends.text, { image_urls: refs });
    const fallback = ends.image ?? ends.reference ?? ends.firstLast;
    if (!fallback) throw new Error("Model has no platform path");
    return via(fallback);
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
  "grok-imagine-video-1.5": routed({ reference: "xai/grok-imagine-video/v1.5/reference-to-video" }),
  "happy-horse-1.1": routed(textOrImage("alibaba/happy-horse/v1.1")),
  "happy-horse-1": routed(textOrImage("alibaba/happy-horse")),
  "ideogram-4": routed({ text: "ideogram/v4.0" }),
  "kling-2.5": routed({ image: "kling-video/v2.5-turbo/standard/image-to-video" }),
  "kling-2.6": routed(textOrImage("kling-video/v2.6/pro")),
  "kling-o1": routed({ firstLast: "kling-video/omni/first-last-frame" }),
  "kling-o3": routed({ firstLast: "kling-video/o3/first-last-frame" }),
  "ltx-2.5-fast": routed({ text: "lightricks/ltx-2.5/text-to-video/fast" }),
  "ltx-2.5-pro": routed({ text: "lightricks/ltx-2.5/text-to-video/pro" }),
  "minimax-h3": routed(textOrImage("minimax/h3")),
  "minimax-hailuo-2.3": routed(textOrImage("minimax/hailuo-2.3/standard")),
  "pixverse-6": routed(textOrImage("pixverse/v6")),
  "qwen-image-3": routed({ text: "alibaba/qwen-image-3/text-to-image" }),
  "recraft-4.1": routed({ text: "recraft/v4.1/text-to-image" }),
  "wan-2.6": routed(textOrImage("wan/v2.6")),
  "wan-2.7": routed(textOrImage("wan/v2.7")),
  "wan-3-prime": routed(textOrImage("alibaba/wan-3.0-prime")),
  "wan-3": routed(textOrImage("alibaba/wan-3.0")),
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
