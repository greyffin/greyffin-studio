import type * as Next from "next";
import { Inter as InterSans } from "next/font/google";

import { StudioApp } from "@/studio/studio-app";

// Order matters: tokens, then the base layer, then component sheets that override it at equal specificity.
import "@/studio/styles/tokens.css";
import "@/studio/styles/base.css";
import "@/studio/styles/dock.css";
import "@/studio/styles/floats.css";
import "@/studio/styles/assets.css";
import "@/studio/styles/providers.css";
import "@/studio/styles/shell.css";
import "@/studio/styles/gallery.css";
import "@/studio/styles/selection.css";
import "@/studio/styles/viewer.css";

// Exposed to the studio's CSS as var(--font-gs-inter).
const interFont = InterSans({ variable: "--font-gs-inter", subsets: ["latin"], display: "swap" });

export const metadata: Next.Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  return <StudioApp fontClassName={interFont.variable} />;
}
