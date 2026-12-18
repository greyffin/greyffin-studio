"use client";

import type { RunRecord } from "./history";
import { UndoIcon, CloseIcon } from "./icons";
import { UNDO_WINDOW_MS } from "./use-undo-delete";

/** What the toast calls the deleted runs: the quoted prompt of a single run, otherwise a count. */
function deletedSubject(records: RunRecord[]): string {
  if (records.length !== 1) return `${records.length} runs`;
  const [only] = records;
  return only!.prompt ? `“${only!.prompt}”` : `${only!.modelLabel} run`;
}

/** Toast above the composer after a delete, with a bar that drains over the undo window. */
export function UndoToast({
  records,
  onUndo,
  onDismiss,
}: {
  records: RunRecord[];
  onUndo: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="gs-toast" role="status">
      <span className="gs-toast-timer" aria-hidden style={{ animationDuration: `${UNDO_WINDOW_MS}ms` }} />
      <span className="gs-toast-text">{"Deleted " + deletedSubject(records)}</span>
      <button type="button" className="gs-toast-undo" onClick={onUndo}>
        <UndoIcon />
        Undo
      </button>
      <button type="button" className="gs-icon-btn gs-icon-btn--ghost" aria-label="Dismiss" onClick={onDismiss}>
        <CloseIcon size={12} />
      </button>
    </div>
  );
}
