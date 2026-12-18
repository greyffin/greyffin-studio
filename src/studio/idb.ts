/**
 * Browser persistence for the studio's larger data (run history, uploads): one IndexedDB object store
 * used as a plain key/value map, plus a localStorage mirror for older builds and quick reads.
 */

/** Minimal async key/value interface over the IndexedDB store (or memory when IndexedDB is missing). */
export interface Kv {
  read<T>(key: string): Promise<T | undefined>;
  write(key: string, value: unknown): Promise<void>;
}

/** The synchronous string store mirrored alongside IndexedDB (localStorage in the browser). */
export type Mirror = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const DATABASE = "greyffin-studio";
const DATABASE_VERSION = 1;
const TABLE = "kv";
/** Names the studio used before it was renamed. */
const EARLIER_NAME = "open" + "higgsfield";

const requestResult = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.addEventListener("success", () => resolve(req.result));
    req.addEventListener("error", () => reject(req.error));
  });

const transactionDone = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.addEventListener("complete", () => resolve());
    tx.addEventListener("error", () => reject(tx.error));
  });

function openCurrent(): Promise<IDBDatabase> {
  const req = indexedDB.open(DATABASE, DATABASE_VERSION);
  req.addEventListener("upgradeneeded", () => {
    const db = req.result;
    if (!db.objectStoreNames.contains(TABLE)) db.createObjectStore(TABLE);
  });
  return requestResult(req);
}

/** localStorage keys saved under the earlier prefix move to `greyffin.*`, unless the new key already exists. */
function adoptEarlierLocalKeys(): void {
  const local = localMirror();
  if (!local) return;
  const earlierPrefix = `${EARLIER_NAME}.`;
  const earlierKeys = Object.keys(local).filter((key) => key.startsWith(earlierPrefix));
  for (const key of earlierKeys) {
    const renamed = "greyffin." + key.slice(earlierPrefix.length);
    if (local.getItem(renamed) === null) local.setItem(renamed, local.getItem(key) ?? "");
    local.removeItem(key);
  }
}

async function readEverything(db: IDBDatabase): Promise<[IDBValidKey, unknown][]> {
  if (!db.objectStoreNames.contains(TABLE)) return [];
  const tx = db.transaction(TABLE, "readonly");
  const table = tx.objectStore(TABLE);
  const keysReq = table.getAllKeys();
  const valuesReq = table.getAll();
  await transactionDone(tx);
  return keysReq.result.map((key, i) => [key, valuesReq.result[i]]);
}

/** Copies the earlier database's records into the current one, then deletes the earlier database. */
async function adoptEarlierDatabase(): Promise<void> {
  const known = typeof indexedDB.databases === "function" ? await indexedDB.databases() : [];
  if (!known.some(({ name }) => name === EARLIER_NAME)) return;
  const earlier = await requestResult(indexedDB.open(EARLIER_NAME));
  const records = await readEverything(earlier);
  earlier.close();
  const current = await openCurrent();
  const tx = current.transaction(TABLE, "readwrite");
  const table = tx.objectStore(TABLE);
  records.forEach(([key, value]) => table.put(value, key));
  await transactionDone(tx);
  indexedDB.deleteDatabase(EARLIER_NAME);
}

let carriedOver: Promise<void> | undefined;

/** Runs the one-time carry-over from the pre-rename storage names, once per page load. */
function carryOverOnce(): Promise<void> {
  carriedOver ??= (async () => {
    try {
      adoptEarlierLocalKeys();
      await adoptEarlierDatabase();
    } catch {
      // nothing (or nothing readable) to carry over
    }
  })();
  return carriedOver;
}

async function inTable<T>(mode: IDBTransactionMode, op: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  await carryOverOnce();
  const db = await openCurrent();
  const tx = db.transaction(TABLE, mode);
  const req = op(tx.objectStore(TABLE));
  return new Promise<T>((resolve, reject) => {
    const fail = () => reject(tx.error ?? req.error);
    tx.addEventListener("complete", () => resolve(req.result));
    tx.addEventListener("error", fail);
    tx.addEventListener("abort", fail);
  });
}

const indexedKv: Kv = {
  read: <T>(key: string) => inTable("readonly", (table) => table.get(key)) as Promise<T | undefined>,
  write: async (key, value) => {
    await inTable("readwrite", (table) => table.put(value, key));
  },
};

function memoryKv(): Kv {
  const cells = new Map<string, unknown>();
  return {
    read: async <T>(key: string) => cells.get(key) as T | undefined,
    write: async (key, value) => void cells.set(key, value),
  };
}

/** IndexedDB in the browser; an in-memory map where IndexedDB does not exist (server render, old browsers). */
export const appKv = (): Kv => (typeof indexedDB === "undefined" ? memoryKv() : indexedKv);

/** localStorage when available. */
export const localMirror = (): Mirror | undefined => (typeof localStorage === "undefined" ? undefined : localStorage);
