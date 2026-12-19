import { buildBody, encoderFor, get, http, pickId } from "../build";
import { runInBackground } from "../../jobs";
import type { Adapter, Ctx, JobInput, JobUpdate } from "../types";
import { bearer, dataUriOf, done, failure, kindOf, stateOf } from "./common";

type Ref = { id: string; kind: "image" | "video"; poll?: string };

/* ---------- Loopling ---------- */

const LOOPLING = "https://loopling.ai/v1";

export const loopling: Adapter = {
  async submit(ctx, job) {
    const body = await buildBody(job, job.route, {
      prompt: "prompt",
      start: "first_frame_url",
      end: "last_frame_url",
      reference: "reference_image_urls",
      video: "reference_video_urls",
      audio: "reference_audio_urls",
      aspectRatio: "aspect_ratio",
      resolution: "resolution",
      duration: "duration|int",
      generateAudio: "generate_audio",
    });
    const data = await http("Loopling", `${LOOPLING}/video/generations`, {
      headers: bearer(ctx.creds.key),
      body: { model: pickId(job.route, job), ...body },
    });
    return { id: String(data.id), kind: "video" } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id } = ref as Ref;
    const data = await http("Loopling", `${LOOPLING}/video/generations/${encodeURIComponent(id)}`, {
      headers: bearer(ctx.creds.key),
    });
    const state = stateOf(data.status);
    if (state === "completed") return done(get(data, "video.url"), "video");
    if (state === "failed" || state === "canceled") {
      const code = String(get(data, "error.code") ?? "");
      return code === "content_rejected" ? { state: "nsfw" } : { ...failure(data.error), state };
    }
    return { state };
  },
};

/* ---------- OpenRouter ---------- */

const OPENROUTER = "https://openrouter.ai/api/v1";

export const openrouter: Adapter = {
  async submit(ctx, job) {
    const headers = { ...bearer(ctx.creds.key), "X-Title": "Greyffin Studio" };
    if (job.model.surface === "video") {
      const body = await buildBody(
        job,
        job.route,
        {
          prompt: "prompt",
          start: "frame_images[]|frame:first_frame",
          end: "frame_images[]|frame:last_frame",
          reference: "input_references[]|imageurl",
          video: "input_references[]|videourl",
          audio: "input_references[]|audiourl",
          aspectRatio: "aspect_ratio",
          resolution: "resolution",
          duration: "duration|int",
          generateAudio: "generate_audio",
        },
        encoderFor("data", { video: "url", audio: "url" }),
      );
      const data = await http("OpenRouter", `${OPENROUTER}/videos`, {
        headers,
        body: { model: pickId(job.route, job), ...body },
      });
      return { id: String(data.id), kind: "video" } satisfies Ref;
    }
    const body = await buildBody(
      job,
      job.route,
      {
        prompt: "prompt",
        reference: "input_references[]|imageurl",
        aspectRatio: "aspect_ratio",
        resolution: "resolution|upper",
      },
      encoderFor("data"),
    );
    return runInBackground(async () => {
      const data = await http("OpenRouter", `${OPENROUTER}/images`, {
        headers,
        body: { model: pickId(job.route, job), response_format: "url", ...body },
      });
      const items = Array.isArray(data.data) ? (data.data as Array<Record<string, unknown>>) : [];
      const outputs = items.map((item) => ({
        url: typeof item.url === "string" ? item.url : dataUriOf(String(item.b64_json), String(item.media_type ?? "image/png")),
        kind: "image" as const,
      }));
      return outputs.length ? { state: "completed", outputs } : failure(data.error ?? "no image returned");
    });
  },
  async poll(ctx, ref) {
    const { id } = ref as Ref;
    const data = await http("OpenRouter", `${OPENROUTER}/videos/${encodeURIComponent(id)}`, {
      headers: bearer(ctx.creds.key),
    });
    const state = stateOf(data.status);
    if (state === "completed") {
      const signed = Array.isArray(data.urls) ? data.urls : [];
      if (signed.length) return done(signed, "video");
      return done(data.unsigned_urls, "video", bearer(ctx.creds.key));
    }
    if (state === "failed" || state === "canceled") return { ...failure(data.error), state };
    return { state };
  },
};

/* ---------- tein.ai ---------- */

const TEIN = "https://api.tein.ai";

function teinMode(job: JobInput): string | undefined {
  if (job.model.surface !== "video") return undefined;
  if (job.start && job.end) return "first_n_last_frames";
  if (job.start) return "image_to_video";
  if (job.references.length || job.videos.length || job.audios.length) return "multi_reference";
  return "text_to_video";
}

export const tein: Adapter = {
  async submit(ctx, job) {
    const body = await buildBody(job, job.route, {
      prompt: "prompt",
      start: "first_frame_image",
      end: "last_frame_image",
      reference: "images",
      video: "videos",
      audio: "audios",
      aspectRatio: "aspect_ratio",
      resolution: "resolution",
      duration: "duration|int",
      generateAudio: "generate_audio",
    });
    const mode = teinMode(job);
    const data = await http("tein.ai", `${TEIN}/v1/generate`, {
      headers: bearer(ctx.creds.key),
      body: { model: pickId(job.route, job), ...(mode ? { mode } : {}), ...body },
    });
    return { id: String(data.id), kind: kindOf(job.model.surface) } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id, kind } = ref as Ref;
    const data = await http("tein.ai", `${TEIN}/v1/jobs/${encodeURIComponent(id)}`, { headers: bearer(ctx.creds.key) });
    const state = stateOf(data.status);
    if (state === "completed") return done(data.data ?? data.output, kind);
    if (state === "failed" || state === "canceled") return { ...failure(data.error), state };
    return { state };
  },
  async upload(ctx, file) {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(file.bytes)], { type: file.mime }), file.name);
    const response = await fetch(`${TEIN}/v1/uploads`, { method: "POST", headers: bearer(ctx.creds.key), body: form });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const url = data.url ?? get(data, "data.url");
    if (!response.ok || typeof url !== "string") throw new Error("tein.ai upload failed");
    return url;
  },
};

/* ---------- Magnific (Freepik) ---------- */

const MAGNIFIC = "https://api.magnific.com/v1/ai";

export const magnific: Adapter = {
  async submit(ctx, job) {
    const image = job.model.surface === "image";
    const body = await buildBody(
      job,
      job.route,
      image
        ? { prompt: "prompt", reference: "reference_images", aspectRatio: "aspect_ratio|magnific", resolution: "resolution" }
        : {
            prompt: "prompt",
            start: "image",
            end: "image_end",
            reference: "reference_images",
            video: "reference_videos",
            audio: "reference_audios",
            aspectRatio: "aspect_ratio|magnific",
            duration: "duration|int",
            generateAudio: "sound_effects",
          },
    );
    const path = pickId(job.route, job);
    const data = await http("Magnific", `${MAGNIFIC}/${path}`, {
      headers: { "x-magnific-api-key": ctx.creds.key },
      body,
    });
    const id = get(data, "data.task_id");
    if (typeof id !== "string") throw new Error("Magnific did not return a task id");
    const poll = (job.route.poll ?? path).replace(/\{(\w+)\}/g, (_, key: string) => String(job.settings[key] ?? ""));
    return { id, kind: kindOf(job.model.surface), poll } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id, kind, poll } = ref as Ref;
    const data = await http("Magnific", `${MAGNIFIC}/${poll}/${encodeURIComponent(id)}`, {
      headers: { "x-magnific-api-key": ctx.creds.key },
    });
    const state = stateOf(get(data, "data.status"));
    if (state === "completed") return done(get(data, "data.generated"), kind);
    if (state === "failed") return failure(get(data, "data.error") ?? "the task failed");
    return { state };
  },
  async upload(ctx, file) {
    const headers = { "x-magnific-api-key": ctx.creds.key };
    const data = await http("Magnific", `${MAGNIFIC}/uploads/request-url`, {
      headers,
      body: { files: [{ content_type: file.mime }] },
    });
    const list = (get(data, "data.files") ?? get(data, "data") ?? get(data, "files")) as unknown;
    const slot = (Array.isArray(list) ? list[0] : list) as Record<string, unknown> | undefined;
    if (!slot || typeof slot.upload_url !== "string") throw new Error("Magnific upload could not start");
    const put = await fetch(slot.upload_url, {
      method: "PUT",
      headers: (slot.headers as Record<string, string>) ?? { "Content-Type": file.mime },
      body: new Uint8Array(file.bytes),
    });
    if (!put.ok || typeof slot.asset_url !== "string") throw new Error("Magnific upload failed");
    return slot.asset_url;
  },
};

/* ---------- Kie.ai ---------- */

const KIE = "https://api.kie.ai/api/v1";

async function kie(ctx: Ctx, url: string, body?: unknown) {
  const data = await http("Kie.ai", url, { headers: bearer(ctx.creds.key), body });
  if (data.code !== undefined && Number(data.code) !== 200) throw new Error(`Kie.ai: ${String(data.msg ?? data.code)}`);
  return data;
}

export const kieAdapter: Adapter = {
  async submit(ctx, job) {
    const image = job.model.surface === "image";
    const input = await buildBody(
      job,
      job.route,
      image
        ? { prompt: "prompt", reference: "image_urls", aspectRatio: "aspect_ratio", resolution: "resolution|upper" }
        : {
            prompt: "prompt",
            start: "first_frame_url",
            end: "last_frame_url",
            reference: "reference_image_urls",
            video: "reference_video_urls",
            audio: "reference_audio_urls",
            aspectRatio: "aspect_ratio",
            resolution: "resolution",
            duration: "duration|int",
            generateAudio: "generate_audio",
          },
    );
    if (job.route.id === "veo-3-1") {
      if (job.references.length && !job.start) input.generation_type = "REFERENCE_2_VIDEO";
      else if (job.start) input.generation_type = "FIRST_AND_LAST_FRAMES_2_VIDEO";
    }
    const data = await kie(ctx, `${KIE}/jobs/createTask`, { model: pickId(job.route, job), input });
    const id = get(data, "data.taskId");
    if (typeof id !== "string") throw new Error("Kie.ai did not return a task id");
    return { id, kind: kindOf(job.model.surface) } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id, kind } = ref as Ref;
    const data = await kie(ctx, `${KIE}/jobs/recordInfo?taskId=${encodeURIComponent(id)}`);
    const state = stateOf(get(data, "data.state"));
    if (state === "completed") {
      let result = get(data, "data.resultJson");
      if (typeof result === "string") result = JSON.parse(result) as unknown;
      return done(get(result, "resultUrls"), kind);
    }
    if (state === "failed") return failure(get(data, "data.failMsg") ?? "the task failed");
    return { state };
  },
  async upload(ctx, file) {
    const data = await http("Kie.ai", "https://kieai.redpandaai.co/api/file-base64-upload", {
      headers: bearer(ctx.creds.key),
      body: {
        base64Data: `data:${file.mime};base64,${file.bytes.toString("base64")}`,
        uploadPath: "greyffin-studio",
        fileName: file.name,
      },
    });
    const url = get(data, "data.downloadUrl");
    if (typeof url !== "string") throw new Error("Kie.ai upload failed");
    return url;
  },
};

/* ---------- BytePlus ModelArk ---------- */

const ARK = "https://ark.ap-southeast.bytepluses.com/api/v3";

export const byteplus: Adapter = {
  async submit(ctx, job) {
    if (job.model.surface === "image") {
      const body = await buildBody(
        job,
        job.route,
        { prompt: "prompt", reference: "image", resolution: "size|upper" },
        encoderFor("data"),
      );
      return runInBackground(async () => {
        const data = await http("BytePlus", `${ARK}/images/generations`, {
          headers: bearer(ctx.creds.key),
          body: { model: pickId(job.route, job), response_format: "url", watermark: false, ...body },
        });
        return done(data.data, "image");
      });
    }
    const body = await buildBody(
      job,
      job.route,
      {
        prompt: "content[]|text",
        start: "content[]|role:first_frame",
        end: "content[]|role:last_frame",
        reference: "content[]|role:reference_image",
        video: "content[]|role:reference_video",
        audio: "content[]|role:reference_audio",
        aspectRatio: "ratio",
        resolution: "resolution",
        duration: "duration|int",
        generateAudio: "generate_audio",
      },
      // ModelArk takes images and audio inline, but reference videos only as a link.
      encoderFor("data", { video: "url" }),
    );
    const data = await http("BytePlus", `${ARK}/contents/generations/tasks`, {
      headers: bearer(ctx.creds.key),
      body: { model: pickId(job.route, job), watermark: false, ...body },
    });
    return { id: String(data.id), kind: "video" } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id } = ref as Ref;
    const data = await http("BytePlus", `${ARK}/contents/generations/tasks/${encodeURIComponent(id)}`, {
      headers: bearer(ctx.creds.key),
    });
    const state = stateOf(data.status);
    if (state === "completed") return done(get(data, "content.video_url"), "video");
    if (state === "failed" || state === "canceled") return { ...failure(data.error), state };
    return { state };
  },
};

/* ---------- xAI ---------- */

const XAI = "https://api.x.ai/v1";

export const xai: Adapter = {
  async submit(ctx, job) {
    if (job.model.surface === "image") {
      const edit = job.references.length > 0;
      const body = await buildBody(
        job,
        job.route,
        { prompt: "prompt", reference: "images[]|url", aspectRatio: "aspect_ratio", resolution: "resolution" },
        encoderFor("data"),
      );
      return runInBackground(async () => {
        const data = await http("xAI", `${XAI}/images/${edit ? "edits" : "generations"}`, {
          headers: bearer(ctx.creds.key),
          body: { model: pickId(job.route, job), response_format: "url", ...body },
        });
        return done(data.data, "image");
      });
    }
    const body = await buildBody(
      job,
      job.route,
      {
        prompt: "prompt",
        start: "image|url",
        end: "last_frame|url",
        reference: "reference_images[]|url",
        aspectRatio: "aspect_ratio",
        resolution: "resolution",
        duration: "duration|int",
        generateAudio: "generate_audio",
      },
      encoderFor("data"),
    );
    const data = await http("xAI", `${XAI}/videos/generations`, {
      headers: bearer(ctx.creds.key),
      body: { model: pickId(job.route, job), ...body },
    });
    return { id: String(data.request_id ?? data.id), kind: "video" } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id } = ref as Ref;
    const data = await http("xAI", `${XAI}/videos/${encodeURIComponent(id)}`, { headers: bearer(ctx.creds.key) });
    const state = stateOf(data.status);
    if (state === "completed") return done(get(data, "video.url"), "video");
    if (state === "failed") return failure(data.error);
    return { state };
  },
};

/* ---------- Runway ---------- */

const RUNWAY = "https://api.dev.runwayml.com/v1";
const runwayHeaders = (key: string) => ({ ...bearer(key), "X-Runway-Version": "2024-11-06" });

export const runway: Adapter = {
  async submit(ctx, job) {
    const body = await buildBody(
      job,
      job.route,
      {
        prompt: "promptText",
        start: "promptImage[]|uri:first",
        end: "promptImage[]|uri:last",
        aspectRatio: "ratio|pixels",
        duration: "duration|int",
        generateAudio: "audio",
      },
      encoderFor("data"),
    );
    const data = await http("Runway", `${RUNWAY}/${job.start ? "image_to_video" : "text_to_video"}`, {
      headers: runwayHeaders(ctx.creds.key),
      body: { model: pickId(job.route, job), ...body },
    });
    return { id: String(data.id), kind: "video" } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id } = ref as Ref;
    const data = await http("Runway", `${RUNWAY}/tasks/${encodeURIComponent(id)}`, { headers: runwayHeaders(ctx.creds.key) });
    const state = stateOf(data.status);
    if (state === "completed") return done(data.output, "video");
    if (state === "failed" || state === "canceled") return { ...failure(data.failure ?? data.failureCode), state };
    return { state };
  },
};

/* ---------- MiniMax ---------- */

const MINIMAX = "https://api.minimax.io";

export const minimax: Adapter = {
  async submit(ctx, job) {
    const v2 = !job.route.id.startsWith("MiniMax-Hailuo");
    const body = await buildBody(
      job,
      job.route,
      v2
        ? {
            prompt: "content[]|text",
            start: "content[]|role:first_frame",
            end: "content[]|role:last_frame",
            reference: "content[]|role:reference_image",
            video: "content[]|role:reference_video",
            audio: "content[]|role:reference_audio",
            aspectRatio: "ratio",
            resolution: "resolution|upper",
            duration: "duration|int",
            generateAudio: "generate_audio",
          }
        : { prompt: "prompt", start: "first_frame_image", end: "last_frame_image", resolution: "resolution|upper", duration: "duration|int" },
      // MiniMax advises links for video (64 MB request limit).
      encoderFor("data", { video: "url" }),
    );
    if (v2 && job.start) body.ratio = "adaptive";
    const data = await http("MiniMax", `${MINIMAX}/${v2 ? "v2" : "v1"}/video_generation`, {
      headers: bearer(ctx.creds.key),
      body: { model: pickId(job.route, job), ...body },
    });
    const id = data.task_id ?? get(data, "data.task_id") ?? get(data, "task.task_id");
    if (!id) throw new Error(`MiniMax: ${String(get(data, "base_resp.status_msg") ?? "no task id returned")}`);
    return { id: String(id), kind: "video", poll: v2 ? "v2" : "v1" } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id, poll } = ref as Ref;
    if (poll === "v2") {
      const data = await http("MiniMax", `${MINIMAX}/v2/query/video_generation/${encodeURIComponent(id)}`, {
        headers: bearer(ctx.creds.key),
      });
      const state = stateOf(get(data, "task.status") ?? data.status);
      if (state === "completed") return done(get(data, "task.content.url") ?? get(data, "task.content"), "video");
      if (state === "failed") return failure(get(data, "task.error") ?? get(data, "base_resp.status_msg"));
      return { state };
    }
    const data = await http("MiniMax", `${MINIMAX}/v1/query/video_generation?task_id=${encodeURIComponent(id)}`, {
      headers: bearer(ctx.creds.key),
    });
    const state = stateOf(data.status);
    if (state === "completed") {
      const file = await http("MiniMax", `${MINIMAX}/v1/files/retrieve?file_id=${encodeURIComponent(String(data.file_id))}`, {
        headers: bearer(ctx.creds.key),
      });
      return done(get(file, "file.download_url"), "video");
    }
    if (state === "failed") return failure(get(data, "base_resp.status_msg"));
    return { state };
  },
};

/* ---------- Kling (official) ---------- */

const KLING = "https://api-singapore.klingai.com";

export const kling: Adapter = {
  async submit(ctx, job) {
    // The end frame only goes out in image-to-video mode, which a start frame selects.
    if (job.end && !job.start) throw new Error(`Kling needs a start frame to use an end frame. Add a start frame, or remove the end frame.`);
    const version = pickId(job.route, job);
    const imageMode = Boolean(job.start);
    const body = await buildBody(
      job,
      job.route,
      imageMode
        ? {
            prompt: "contents[]|content:prompt",
            start: "contents[]|content:first_frame",
            end: "contents[]|content:last_frame",
            resolution: "settings.resolution",
            duration: "settings.duration|int",
            sound: "settings.audio|native",
          }
        : {
            prompt: "prompt",
            aspectRatio: "settings.aspect_ratio",
            resolution: "settings.resolution",
            duration: "settings.duration|int",
            sound: "settings.audio|native",
          },
      encoderFor("data"),
    );
    if (imageMode && Array.isArray(body.contents)) {
      body.contents = (body.contents as Array<Record<string, unknown>>).map((item) =>
        item.type === "prompt" ? { type: "prompt", text: item.url } : item,
      );
    }
    const data = await http("Kling", `${KLING}/${imageMode ? "image-to-video" : "text-to-video"}/${version}`, {
      headers: bearer(ctx.creds.key),
      body,
    });
    const id = get(data, "data.task_id") ?? data.task_id ?? get(data, "data.id");
    if (!id) throw new Error(`Kling: ${String(data.message ?? "no task id returned")}`);
    return { id: String(id), kind: "video" } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id } = ref as Ref;
    const data = await http("Kling", `${KLING}/tasks?task_ids=${encodeURIComponent(id)}`, { headers: bearer(ctx.creds.key) });
    const task = (Array.isArray(data.data) ? data.data[0] : data.data) as Record<string, unknown> | undefined;
    const state = stateOf(task?.status);
    if (state === "completed") {
      const outputs = (Array.isArray(task?.outputs) ? task.outputs : []) as Array<Record<string, unknown>>;
      return done(outputs.filter((output) => !output.type || output.type === "video"), "video");
    }
    if (state === "failed") return failure(task?.status_msg ?? task?.error);
    return { state };
  },
};

/* ---------- Luma ---------- */

const LUMA = "https://agents.lumalabs.ai/v1";

export const luma: Adapter = {
  async submit(ctx, job) {
    const body = await buildBody(
      job,
      job.route,
      {
        prompt: "prompt",
        start: "video.start_frame|inline",
        end: "video.end_frame|inline",
        aspectRatio: "aspect_ratio",
        resolution: "video.resolution",
        duration: "video.duration|sec",
      },
      encoderFor("data"),
    );
    const data = await http("Luma", `${LUMA}/generations`, {
      headers: bearer(ctx.creds.key),
      body: { model: pickId(job.route, job), type: "video", ...body },
    });
    return { id: String(data.id), kind: "video" } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id } = ref as Ref;
    const data = await http("Luma", `${LUMA}/generations/${encodeURIComponent(id)}`, { headers: bearer(ctx.creds.key) });
    const state = stateOf(data.state);
    if (state === "completed") return done(data.output, "video");
    if (state === "failed") return failure(data.failure_reason ?? data.error);
    return { state };
  },
};

/* ---------- Google AI Studio (Gemini images) ---------- */

export const gemini: Adapter = {
  async submit(ctx, job) {
    const parts: Array<Record<string, unknown>> = [{ text: job.prompt }];
    for (const file of job.references) {
      const blob = await file.read();
      parts.push({ inline_data: { mime_type: blob.mime, data: blob.bytes.toString("base64") } });
    }
    const imageConfig: Record<string, unknown> = {};
    if (job.settings.aspectRatio) imageConfig.aspectRatio = job.settings.aspectRatio;
    if (job.settings.resolution) imageConfig.imageSize = String(job.settings.resolution).toUpperCase();
    const model = pickId(job.route, job);
    return runInBackground(async () => {
      const data = await http(
        "Google",
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          headers: { "x-goog-api-key": ctx.creds.key },
          body: {
            contents: [{ parts }],
            generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig },
          },
        },
      );
      const found = ((get(data, "candidates.0.content.parts") as Array<Record<string, unknown>>) ?? [])
        .map((part) => (part.inline_data ?? part.inlineData) as Record<string, string> | undefined)
        .filter((inline): inline is Record<string, string> => Boolean(inline?.data))
        .map((inline) => ({ url: dataUriOf(inline.data!, inline.mime_type ?? inline.mimeType ?? "image/png"), kind: "image" as const }));
      if (found.length) return { state: "completed", outputs: found } satisfies JobUpdate;
      return failure(get(data, "candidates.0.finishReason") ?? get(data, "promptFeedback.blockReason") ?? "no image returned");
    });
  },
  async poll() {
    return { state: "failed", error: "unexpected poll" };
  },
};

/* ---------- OpenAI (images) ---------- */

function openaiSize(ratio: unknown): string {
  const [w, h] = String(ratio ?? "1:1").split(":").map(Number);
  if (!w || !h || w === h) return "1024x1024";
  return w > h ? "1536x1024" : "1024x1536";
}

export const openai: Adapter = {
  async submit(ctx, job) {
    const model = pickId(job.route, job);
    const edit = job.references.length > 0;
    const images = edit ? await Promise.all(job.references.map(async (file) => ({ image_url: await file.dataUri() }))) : [];
    return runInBackground(async () => {
      const data = await http("OpenAI", `https://api.openai.com/v1/images/${edit ? "edits" : "generations"}`, {
        headers: bearer(ctx.creds.key),
        body: { model, prompt: job.prompt, size: openaiSize(job.settings.aspectRatio), ...(edit ? { images } : {}) },
      });
      const items = (Array.isArray(data.data) ? data.data : []) as Array<Record<string, string>>;
      const outputs = items
        .map((item) => (item.b64_json ? dataUriOf(item.b64_json) : item.url))
        .filter(Boolean)
        .map((url) => ({ url: url!, kind: "image" as const }));
      return outputs.length ? { state: "completed", outputs } : failure(data.error ?? "no image returned");
    });
  },
  async poll() {
    return { state: "failed", error: "unexpected poll" };
  },
};

/* ---------- Runware ---------- */

const RUNWARE = "https://api.runware.ai/v1";

export const runware: Adapter = {
  async submit(ctx, job) {
    const body = await buildBody(
      job,
      job.route,
      {
        prompt: "positivePrompt",
        start: "inputs.frameImages[]|image",
        end: "inputs.frameImages[]|image",
        reference: "inputs.referenceImages",
        video: "inputs.referenceVideos",
        audio: "inputs.referenceAudios",
        resolution: "resolution",
        duration: "duration|int",
      },
      // Runware takes reference videos and audio only as links or uploaded ids.
      encoderFor("data", { video: "url", audio: "url" }),
    );
    const frames = (body.inputs as Record<string, unknown> | undefined)?.frameImages as Array<Record<string, unknown>> | undefined;
    // The start frame (when attached) comes first; an end frame on its own is still the last frame.
    if (frames) frames.forEach((frame, index) => (frame.frame = index === 0 && job.start ? "first" : "last"));
    const taskUUID = crypto.randomUUID();
    const data = await http("Runware", RUNWARE, {
      headers: bearer(ctx.creds.key),
      body: [{ taskType: "videoInference", taskUUID, deliveryMethod: "async", model: pickId(job.route, job), ...body }],
    });
    if (Array.isArray(data.errors) && data.errors.length) throw new Error(`Runware: ${String(get(data, "errors.0.message"))}`);
    return { id: taskUUID, kind: "video" } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id } = ref as Ref;
    const data = await http("Runware", RUNWARE, {
      headers: bearer(ctx.creds.key),
      body: [{ taskType: "getResponse", taskUUID: id }],
    });
    if (Array.isArray(data.errors) && data.errors.length) return failure(get(data, "errors.0.message"));
    const item = (Array.isArray(data.data) ? data.data[0] : undefined) as Record<string, unknown> | undefined;
    const state = stateOf(item?.status);
    if (state === "completed") return done(item?.videoURL, "video");
    if (state === "failed") return failure(item?.error ?? "the task failed");
    return { state };
  },
};

/* ---------- WaveSpeedAI ---------- */

const WAVESPEED = "https://api.wavespeed.ai/api/v3";

export const wavespeed: Adapter = {
  async submit(ctx, job) {
    const image = job.model.surface === "image";
    const body = await buildBody(
      job,
      job.route,
      image
        ? { prompt: "prompt", reference: "images", aspectRatio: "aspect_ratio", resolution: "resolution" }
        : {
            prompt: "prompt",
            start: "image",
            end: "last_image",
            reference: "reference_images",
            video: "reference_videos",
            audio: "reference_audios",
            aspectRatio: "aspect_ratio",
            resolution: "resolution",
            duration: "duration|int",
            generateAudio: "generate_audio",
          },
    );
    if (job.start && !image) delete body.aspect_ratio;
    const data = await http("WaveSpeed", `${WAVESPEED}/${pickId(job.route, job)}`, {
      headers: bearer(ctx.creds.key),
      body,
    });
    const id = get(data, "data.id");
    if (typeof id !== "string") throw new Error(`WaveSpeed: ${String(data.message ?? "no prediction id returned")}`);
    return { id, kind: kindOf(job.model.surface) } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id, kind } = ref as Ref;
    const data = await http("WaveSpeed", `${WAVESPEED}/predictions/${encodeURIComponent(id)}/result`, {
      headers: bearer(ctx.creds.key),
    });
    const status = String(get(data, "data.status") ?? "");
    if (status === "completed") return done(get(data, "data.outputs"), kind);
    if (["failed", "timeout", "deleted"].includes(status)) return failure(get(data, "data.error") ?? status);
    if (status === "cancelled") return { state: "canceled" };
    return { state: status === "created" ? "queued" : "running" };
  },
  async upload(ctx, file) {
    const data = await http("WaveSpeed", `${WAVESPEED}/media/uploads`, {
      headers: bearer(ctx.creds.key),
      body: { filename: file.name, size: file.bytes.length, content_type: file.mime },
    });
    const upload = get(data, "data.upload") as { url?: string; headers?: Record<string, string> } | undefined;
    const url = get(data, "data.download_url");
    if (!upload?.url || typeof url !== "string") throw new Error("WaveSpeed upload could not start");
    const put = await fetch(upload.url, { method: "PUT", headers: upload.headers ?? {}, body: new Uint8Array(file.bytes) });
    if (!put.ok) throw new Error("WaveSpeed upload failed");
    return url;
  },
};

/* ---------- fal.ai ---------- */

type FalRef = Ref & { status: string; result: string };

const falAuth = (key: string) => ({ Authorization: `Key ${key}` });

export const fal: Adapter = {
  async submit(ctx, job) {
    const image = job.model.surface === "image";
    const body = await buildBody(
      job,
      job.route,
      image
        ? { prompt: "prompt", reference: "image_urls", aspectRatio: "aspect_ratio", resolution: "resolution", batchSize: "num_images|int" }
        : {
            prompt: "prompt",
            start: "image_url",
            end: "end_image_url",
            reference: "image_urls",
            video: "video_urls",
            audio: "audio_urls",
            aspectRatio: "aspect_ratio",
            resolution: "resolution",
            duration: "duration|str",
            generateAudio: "generate_audio",
          },
    );
    const id = pickId(job.route, job);
    const data = await http("fal", `https://queue.fal.run/${id}`, { headers: falAuth(ctx.creds.key), body });
    const request = String(data.request_id ?? "");
    if (!request) throw new Error("fal: no request id returned");
    const app = id.split("/").slice(0, 2).join("/");
    const base = `https://queue.fal.run/${app}/requests/${request}`;
    return {
      id: request,
      kind: kindOf(job.model.surface),
      status: typeof data.status_url === "string" ? data.status_url : `${base}/status`,
      result: typeof data.response_url === "string" ? data.response_url : base,
    } satisfies FalRef;
  },
  async poll(ctx, ref) {
    const { kind, status, result } = ref as FalRef;
    const headers = falAuth(ctx.creds.key);
    const state = await http("fal", status, { headers });
    if (state.status === "IN_QUEUE") return { state: "queued" };
    if (state.status !== "COMPLETED") return { state: "running" };
    if (state.error) return failure(state.error);
    const data = await http("fal", result, { headers });
    if (data.error || data.detail) return failure(data.error ?? data.detail);
    return done(kind === "video" ? get(data, "video.url") : get(data, "images"), kind);
  },
  async upload(ctx, file) {
    const data = await http("fal", "https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3", {
      headers: falAuth(ctx.creds.key),
      body: { file_name: file.name, content_type: file.mime },
    });
    if (typeof data.upload_url !== "string" || typeof data.file_url !== "string") throw new Error("fal upload could not start");
    const put = await fetch(data.upload_url, { method: "PUT", headers: { "Content-Type": file.mime }, body: new Uint8Array(file.bytes) });
    if (!put.ok) throw new Error("fal upload failed");
    return data.file_url;
  },
};

/* ---------- Replicate ---------- */

const REPLICATE = "https://api.replicate.com/v1";

export const replicate: Adapter = {
  async submit(ctx, job) {
    const image = job.model.surface === "image";
    const input = await buildBody(
      job,
      job.route,
      image
        ? { prompt: "prompt", reference: "image_input", aspectRatio: "aspect_ratio", resolution: "resolution" }
        : {
            prompt: "prompt",
            start: "image",
            end: "last_frame_image",
            reference: "reference_images",
            video: "reference_videos",
            audio: "reference_audios",
            aspectRatio: "aspect_ratio",
            resolution: "resolution",
            duration: "duration|int",
            generateAudio: "generate_audio",
          },
    );
    const data = await http("Replicate", `${REPLICATE}/models/${pickId(job.route, job)}/predictions`, {
      headers: bearer(ctx.creds.key),
      body: { input },
    });
    if (typeof data.id !== "string") throw new Error(`Replicate: ${String(data.detail ?? "no prediction id returned")}`);
    return { id: data.id, kind: kindOf(job.model.surface) } satisfies Ref;
  },
  async poll(ctx, ref) {
    const { id, kind } = ref as Ref;
    const headers = bearer(ctx.creds.key);
    const data = await http("Replicate", `${REPLICATE}/predictions/${encodeURIComponent(id)}`, { headers });
    const status = String(data.status ?? "");
    if (status === "succeeded") return done(data.output, kind, headers);
    if (status === "failed") return failure(data.error ?? "failed");
    if (status === "canceled" || status === "aborted") return { state: "canceled" };
    return { state: status === "starting" ? "queued" : "running" };
  },
  async upload(ctx, file) {
    const form = new FormData();
    form.append("content", new Blob([new Uint8Array(file.bytes)], { type: file.mime }), file.name);
    form.append("filename", file.name);
    form.append("type", file.mime);
    const res = await fetch(`${REPLICATE}/files`, { method: "POST", headers: bearer(ctx.creds.key), body: form });
    const data = (await res.json().catch(() => ({}))) as { urls?: { get?: string }; detail?: string };
    if (!res.ok || !data.urls?.get) throw new Error(`Replicate upload failed${data.detail ? `: ${data.detail}` : ""}`);
    return data.urls.get;
  },
};
