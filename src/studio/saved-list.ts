import { appKv, localMirror } from "./idb";

/**
 * How one list of records (history, uploads) is kept: as an array in IndexedDB, mirrored as JSON in localStorage.
 * Both copies are read on load and reconciled; both are written on save.
 */
export interface ListSpec<T extends { id: string; createdAt: number }> {
  /** Key inside the IndexedDB key/value store. */
  dbKey: string;
  /** localStorage key of the JSON mirror. */
  mirrorKey: string;
  /** Turns one stored value into a record, or null to drop it. */
  accept: (value: unknown) => T | null;
  /** Applies the length limit to a list that is already in display order. */
  limit: (records: T[]) => T[];
  /** Whether `candidate` should replace `kept` when both carry the same id. */
  replaces: (candidate: T, kept: T) => boolean;
}

function acceptAll<T>(values: unknown[], accept: (value: unknown) => T | null): T[] {
  const out: T[] = [];
  for (const value of values) {
    const record = accept(value);
    if (record !== null) out.push(record);
  }
  return out;
}

const newestFirst = (a: { createdAt: number }, b: { createdAt: number }) => b.createdAt - a.createdAt;

export function savedList<T extends { id: string; createdAt: number }>(spec: ListSpec<T>) {
  const clean = (values: unknown[]) => spec.limit(acceptAll(values, spec.accept));

  /** One list from two copies: per id the preferred record wins, newest first, then limited. */
  function reconcile(first: T[], second: T[]): T[] {
    const chosen = new Map<string, T>();
    for (const record of first.concat(second)) {
      const kept = chosen.get(record.id);
      chosen.set(record.id, kept && !spec.replaces(record, kept) ? kept : record);
    }
    return spec.limit(Array.from(chosen.values()).sort(newestFirst));
  }

  async function fromDatabase(): Promise<T[]> {
    try {
      const stored = await appKv().read<unknown>(spec.dbKey);
      return Array.isArray(stored) ? clean(stored) : [];
    } catch {
      return [];
    }
  }

  function fromMirror(): T[] {
    try {
      const json = localMirror()?.getItem(spec.mirrorKey);
      if (!json) return [];
      const parsed: unknown = JSON.parse(json);
      return Array.isArray(parsed) ? clean(parsed) : [];
    } catch {
      return [];
    }
  }

  async function load(): Promise<T[]> {
    const saved = await fromDatabase();
    const mirrored = fromMirror();
    if (!saved.length) return mirrored;
    if (!mirrored.length) return saved;
    return reconcile(saved, mirrored);
  }

  async function save(records: T[]): Promise<void> {
    const keep = clean(records);
    await appKv()
      .write(spec.dbKey, keep)
      .catch(() => undefined);
    try {
      localMirror()?.setItem(spec.mirrorKey, JSON.stringify(keep));
    } catch {
      // mirror is best effort (quota, private mode)
    }
  }

  return { load, save, reconcile };
}
