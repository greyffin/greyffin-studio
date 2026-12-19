<p align="center">
  <img src="docs/banner.png" alt="Greyffin Studio: every AI image and video model, with your own keys" width="100%">
</p>

<p align="center">
  <b>The open-source studio for AI image and video generation.</b><br>
  Seedance, Veo, Kling, Nano Banana, GPT Image and 45+ more models in one place.<br>
  Bring your own API key from any of 18 providers and pay them directly. No subscription, no markup.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/license-AGPL--3.0-d1fe17?style=flat-square&labelColor=111"></a>
  <img alt="57 models" src="https://img.shields.io/badge/models-57-d1fe17?style=flat-square&labelColor=111">
  <img alt="18 providers" src="https://img.shields.io/badge/providers-18-d1fe17?style=flat-square&labelColor=111">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-white?style=flat-square&logo=nextdotjs&logoColor=white&labelColor=111">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-white?style=flat-square&logo=react&logoColor=61dafb&labelColor=111">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-white?style=flat-square&logo=typescript&logoColor=3178c6&labelColor=111">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#features">Features</a> ·
  <a href="#providers">Providers</a> ·
  <a href="#models">Models</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#faq">FAQ</a>
</p>

## Why Greyffin Studio

Subscription studios like Higgsfield and Magnific bundle many models behind one monthly plan and
their own credits. Greyffin Studio gives you the same kind of studio, but **you choose where the
compute comes from**:

- **One studio, every model.** Generate images and videos with 57 models from ByteDance, Google,
  OpenAI, Meta, Kuaishou, Alibaba, MiniMax, xAI, Runway, Luma and more, all from one prompt box.
- **Your keys, your bill.** Paste an API key from fal.ai, Kie.ai, Replicate, BytePlus or any of
  18 providers. You pay the provider's own price, with no middleman in between.
- **Switch providers in one click.** When a model is offered by several of your providers, the
  **via** pill lets you pick the cheapest or fastest one for every run.
- **Your work stays with you.** Every upload and finished result is saved on your own machine,
  so nothing disappears when a provider's download link expires.

## Features

| | |
|---|---|
| **Every model, one picker** | Search 16 image and 41 video models. Each shows what it accepts, its top resolution and which of your providers can run it. |
| **Frames and references** | Start and end frames, up to 14 reference images, and video or audio references. The composer only offers the inputs the chosen model accepts. |
| **Built for video** | Aspect ratio, resolution, duration and audio controls for each model. Up to 4 takes per press, rendering in the background while you keep working. |
| **Provider routing** | When a model is offered by several of your providers, the **via** pill picks which one runs it. |
| **Result viewer** | Every result keeps its prompt, model and settings. Recreate it in one click, copy the prompt, download, favourite or delete. |
| **Library** | A gallery that stays fast with thousands of results, an Assets library of your uploads, and Favorites. |
| **Bulk actions** | Select many results to download or delete at once, with undo. |
| **Keyboard and mobile** | <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Enter</kbd> to generate, and a layout that works on phones. |

## Quick start

You need [Node.js](https://nodejs.org) 20.9 or newer and [pnpm](https://pnpm.io).

```bash
git clone https://github.com/greyffin/greyffin-studio.git
cd greyffin-studio
pnpm install
pnpm build
pnpm start
```

Open **http://127.0.0.1:3000**, click **Connect provider** in the top bar, paste an API key and
start generating. No environment variables or sign-up needed.

For development with hot reload, run `pnpm dev` instead of `build` and `start`.

## Providers

| | Provider | What you get |
|:-:|---|---|
| <img src="docs/logos/fal.png" width="24" alt=""> | **fal.ai** | Largest catalog: Seedance, Kling, Veo, Wan, Nano Banana, Flux and more |
| <img src="docs/logos/kie.png" width="24" alt=""> | **Kie.ai** | Low prices on Seedance, Veo 3.1, Kling, Wan, Hailuo, Nano Banana, GPT Image, Seedream, Flux |
| <img src="docs/logos/replicate.png" width="24" alt=""> | **Replicate** | Official models, pay per run |
| <img src="docs/logos/magnific.png" width="24" alt=""> | **Magnific (Freepik)** | Seedance, Veo 3.1, Kling 3, Wan 3, Nano Banana Pro, Seedream, GPT Image |
| <img src="docs/logos/wavespeed.png" width="24" alt=""> | **WaveSpeedAI** | Seedance, Veo 3.1, Kling, Wan, Hailuo, Ray 3.2, Grok, Nano Banana, GPT Image |
| <img src="docs/logos/openrouter.png" width="24" alt=""> | **OpenRouter** | Veo 3.1, Seedance 2.0, Hailuo 3, Wan 3, Grok video, GPT Image, Seedream, Flux |
| <img src="docs/logos/byteplus.png" width="24" alt=""> | **BytePlus ModelArk** | Official Seedance and Seedream |
| <img src="docs/logos/runware.png" width="24" alt=""> | **Runware** | Seedance, Veo 3.1, Kling, Wan, Hailuo |
| <img src="docs/logos/tein.png" width="24" alt=""> | **tein.ai** | Seedance, Wan, Hailuo, Kling 4, Nano Banana, GPT Image, Seedream |
| <img src="docs/logos/loopling.png" width="24" alt=""> | **Loopling** | Seedance 2.x, HappyWan, MAGI-2 |
| <img src="docs/logos/google.png" width="24" alt=""> | **Google AI Studio** | Nano Banana Pro, 3 and 2 |
| <img src="docs/logos/openai.png" width="24" alt=""> | **OpenAI** | GPT Image 2 |
| <img src="docs/logos/xai.png" width="24" alt=""> | **xAI** | Grok Imagine image and video |
| <img src="docs/logos/runway.png" width="24" alt=""> | **Runway** | Gen-4.5, Veo 3.1 |
| <img src="docs/logos/kling.png" width="24" alt=""> | **Kling AI** | Kling 4, 3, 2.6 and 2.5 |
| <img src="docs/logos/minimax.png" width="24" alt=""> | **MiniMax** | Hailuo 3 and 2.3 |
| <img src="docs/logos/luma.png" width="24" alt=""> | **Luma AI** | Ray 3.2 |
| <img src="docs/logos/higgsfield.png" width="24" alt=""> | **Higgsfield** | Soul, DoP and the Higgsfield catalog |

## Models

**Image (14)**
Nano Banana Pro · Nano Banana 3 · Nano Banana 2 · GPT Image 2 · Seedream 5 Pro · Seedream 4.5 ·
Flux 2 Pro · Grok Imagine 2.0 · Ideogram 4.0 · Recraft 4.1 · Qwen Image 3 · Z-Image Turbo ·
Soul 2 · Soul Cinema

**Video (38)**
Seedance 2.5 · Seedance 2.5 Flash · Seedance 2.5 Edit · Seedance 2.5 Extend · Seedance 2.0 ·
Seedance 2.0 Fast · Seedance 2.0 Mini · Veo 3.1 · Veo 3.1 Fast · Kling 4.0 · Kling 3.0 Turbo ·
Kling 3.0 Standard · Kling 3.0 Pro · Kling 3.0 4K · Kling 3.0 Motion Control ·
Kling 3.0 Motion Control Pro · Kling O3 · Kling O1 · Kling 2.6 · Kling 2.5 Turbo · Wan 3.0 ·
Wan 3.0 Prime · Wan 2.7 · Wan 2.6 · MiniMax Hailuo 3 · MiniMax Hailuo 2.3 ·
Grok Imagine Video 1.5 · Runway Gen-4.5 · Luma Ray 3.2 · MAGI-2 · HappyWan · Happy Horse 1.1 ·
Happy Horse 1.0 · LTX 2.5 Pro · LTX 2.5 Fast · PixVerse 6 · Flux 3 Video · DoP

Which models you can run depends on the providers you connect. The model picker shows the
providers for each one.

## How it works

```mermaid
flowchart LR
  A["Studio in your browser<br/>prompt, frames, settings"] -->|"one request"| B["Greyffin server<br/>on your machine"]
  B -->|"translated for that provider,<br/>sent with your key"| C["Provider API<br/>fal, Kie, BytePlus, ..."]
  C -->|"status and result"| B
  B -->|"result saved locally"| A
```

1. You write a prompt, attach inputs, and pick a model and a provider.
2. The local server translates the request into that provider's own API format and sends it
   with your key.
3. The studio checks progress in the background, so you can keep working.
4. When a result is ready, it is saved to `.studio-data/files/` and appears in your gallery.

## Privacy

- **Keys** are stored in a private, httpOnly cookie in your browser and are only sent to the
  provider they belong to.
- **Files** (your uploads and every result) are saved in `.studio-data/files/` on your machine.
- **History** lives in your browser. There is no tracking and no analytics.

## Project structure

```
src/
├── app/            Next.js app and API routes (generate, status, files, providers)
├── engine/
│   ├── catalog/    the model list: inputs and settings for each model
│   ├── providers/  the provider list, request mapping and one adapter per API
│   └── stores/     saved studio state (active model, prompt, settings)
└── studio/         the interface: gallery, prompt dock, pickers, viewer
    └── styles/     stylesheets, one per part of the interface
```

### Adding a provider

1. Add its entry and model routes to `src/engine/providers/meta.ts`.
2. Add an adapter (submit, poll, optional upload) in `src/engine/providers/adapters/`.
3. Register it in `src/engine/providers/adapters/index.ts`.

Field names are mapped with the small spec language described at the top of
`src/engine/providers/build.ts`.

## FAQ

**Is it free?**
The studio is free and open source. You only pay the providers you connect, at their own prices.

**Which provider should I start with?**
fal.ai has the widest catalog. Kie.ai is often the cheapest for Veo, Kling and Seedance.
BytePlus ModelArk is the official home of Seedance and Seedream.

**Do I need an account?**
No. There is no sign-up and no Greyffin account, only your provider keys.

**Can I host it for other people?**
It is built to run on your own computer and listens on `127.0.0.1` by default. Before putting it
on a public server, add the protections any shared service needs, such as rate limits and
upload limits.

## Credits

- Interface icons are drawn for Greyffin Studio.
- Provider and model logos belong to their owners and are shown only to identify each service.
  Greyffin Studio is not affiliated with any provider or model maker listed.

## License

Copyright © 2026 Greyffin. Released under the
[GNU Affero General Public License v3.0](LICENSE).
If you run a modified version as a public service, you must offer its source code to its users.
