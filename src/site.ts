/** Identity and sharing metadata for the studio, used by the root layout and the web app manifest. */

const name = "Greyffin Studio";
const tagline = "AI image and video studio";

export const SITE = {
  url: "http://127.0.0.1:3000",
  name,
  tagline,
  title: `${name} — ${tagline}`,
  description:
    "A studio for image and video generation — one prompt bar, each model’s own settings, and every finished run in one gallery.",
  /** Page background, also used for the browser chrome and the installed app's splash. */
  background: "#070708",
} as const;

const shareImage = {
  url: "/og.png",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: `The ${name} lime star mark and wordmark on a near-black field, with the words ${tagline}.`,
};

type ShareText = { title?: string; description?: string };

/** Open Graph block for a page at `path`. */
export function openGraphFor(path: string, text: ShareText = {}) {
  return {
    type: "website" as const,
    siteName: SITE.name,
    locale: "en_US",
    url: path,
    title: text.title ?? SITE.title,
    description: text.description ?? SITE.description,
    images: [shareImage],
  };
}

const card = "summary_large_image";

/** Twitter/X card block. */
export function twitterFor(text: ShareText = {}) {
  return {
    card,
    title: text.title ?? SITE.title,
    description: text.description ?? SITE.description,
    images: [shareImage],
  };
}
