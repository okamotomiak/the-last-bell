// Small IndexedDB key-value store. Every call resolves; a failure flips `usable` so the UI can offer a download instead.
let db: Promise<IDBDatabase> | null = null;
export const storage = { usable: true };
const open = () =>
  (db ??= new Promise((ok, no) => {
    const r = indexedDB.open('the-last-bell', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error('blocked'));
  }));
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const d = await open();
    return await new Promise<T>((ok, no) => {
      const t = d.transaction('kv', mode),
        r = f(t.objectStore('kv'));
      t.oncomplete = () => ok(r.result);
      t.onerror = () => no(t.error);
      t.onabort = () => no(t.error);
    });
  } catch {
    storage.usable = false;
    return undefined;
  }
}
export const load = <T>(k: string) => tx<T>('readonly', (s) => s.get(k) as IDBRequest<T>);
export const save = (k: string, v: unknown) => tx('readwrite', (s) => s.put(v, k));
