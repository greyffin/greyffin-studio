import type * as Next from "next";

import { SITE, openGraphFor, twitterFor } from "@/site";

import "./base.css";

const crawl = { index: true, follow: true } as const;
/** Keep phone numbers, addresses and emails in copy as plain text. */
const noAutoLinks = { telephone: false, address: false, email: false };

export const metadata: Next.Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.title, template: "%s — " + SITE.name },
  description: SITE.description,
  applicationName: SITE.name,
  creator: SITE.name,
  publisher: SITE.name,
  referrer: "origin-when-cross-origin" as const,
  formatDetection: noAutoLinks,
  appleWebApp: { title: SITE.name },
  openGraph: openGraphFor("/"),
  twitter: twitterFor(),
  robots: {
    ...crawl,
    googleBot: { ...crawl, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
};

export const viewport: Next.Viewport = { colorScheme: "dark", themeColor: SITE.background };

export default function RootLayout(props: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{props.children}</body>
    </html>
  );
}
