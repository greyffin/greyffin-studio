"use client";

import { useCallback, useState } from "react";

import { saveFile, fileNameFor } from "./download";
import type { RunRecord } from "./history";
import type { SaveProgress } from "./selection-bar";

const REFUSED_ONE =
  "The platform’s CDN refused the read, so this run could not be saved. Open it to save it from the browser instead.";
const REFUSED_ALL =
  "The platform’s CDN refused the read, so nothing could be saved. Open a run to save it from the browser instead.";
const refusedSome = (refused: number, total: number) =>
  `${refused} of ${total} files could not be saved — the platform’s CDN refused the read. Open those runs to save them from the browser.`;

/** Saving one card's file, or every picked card's file one after another with progress. */
export function useDownloads(report: (message: string) => void) {
  const [progress, setProgress] = useState<SaveProgress | null>(null);

  const downloadOne = useCallback(
    async (record: RunRecord) => {
      const [url] = record.urls;
      if (!url) return;
      if (!(await saveFile(url, fileNameFor(record, 0)))) report(REFUSED_ONE);
    },
    [report],
  );

  const downloadAll = useCallback(
    async (records: RunRecord[]) => {
      const withFile = records.filter(({ urls }) => urls[0]);
      const total = withFile.length;
      if (total === 0) return;
      setProgress({ done: 0, total });
      let refused = 0;
      for (let position = 0; position < total; position++) {
        const record = withFile[position]!;
        const saved = await saveFile(record.urls[0]!, fileNameFor(record, position));
        if (!saved) refused += 1;
        setProgress({ done: position + 1, total });
      }
      setProgress(null);
      if (refused === 0) return;
      report(refused === total ? REFUSED_ALL : refusedSome(refused, total));
    },
    [report],
  );

  return { progress, downloadOne, downloadAll };
}
