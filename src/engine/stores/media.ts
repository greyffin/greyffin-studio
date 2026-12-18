import type { MediaItem } from "../catalog";
import { savedStore } from "./browser-storage";

interface AttachedMedia {
  items: MediaItem[];
  add(item: MediaItem): void;
  remove(id: string): void;
}

/** Local previews (blob: URLs) die with the page, so they are never written to storage. */
const survivesReload = (item: MediaItem) => !item.url.startsWith("blob:");

const attachedMedia = (key: string) =>
  savedStore<AttachedMedia, Pick<AttachedMedia, "items">>(
    key,
    (setState) => ({
      items: [],
      add: (item) => setState(({ items }) => ({ items: items.concat(item) })),
      remove: (id) => setState(({ items }) => ({ items: items.filter((entry) => entry.id !== id) })),
    }),
    (tray) => ({ items: tray.items.filter(survivesReload) }),
  );

export const useImageMedia = attachedMedia("greyffin.imageMedia.v1");
export const useVideoMedia = attachedMedia("greyffin.videoMedia.v1");
