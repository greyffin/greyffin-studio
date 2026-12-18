import type * as Next from "next";

import { SITE } from "@/site";

type Manifest = Next.MetadataRoute.Manifest;
type Icon = NonNullable<Manifest["icons"]>[number];

const STORE_CATEGORIES = ["productivity", "graphics", "photo"];

const icon = (file: string, sizes: string, type: string, purpose: Icon["purpose"] = "any"): Icon => ({
  src: `/${file}`,
  sizes,
  type,
  purpose,
});

export default function webAppManifest(): Manifest {
  return {
    name: SITE.title,
    short_name: SITE.name,
    description: SITE.description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: SITE.background,
    theme_color: SITE.background,
    categories: STORE_CATEGORIES,
    icons: [
      icon("icon.svg", "any", "image/svg+xml"),
      icon("icon-192.png", "192x192", "image/png"),
      icon("icon-512.png", "512x512", "image/png"),
      icon("icon-maskable-512.png", "512x512", "image/png", "maskable"),
    ],
  };
}
