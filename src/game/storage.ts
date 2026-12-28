// Small key-value store: files on this computer when the game's own server runs (src/app/saves), IndexedDB anywhere else.
// Every call resolves; a failure flips `usable` so the UI can offer a download instead.
let db: Promise<IDBDatabase> | null = null;
/** `folder` is where the saves are on this computer, or empty while the browser keeps them. */
export const storage = { usable: true, folder: '' };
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
    // some browsers never answer when storage is switched off, and the game must still start
    const d = await Promise.race([open(), new Promise<never>((_, no) => setTimeout(() => no(new Error('storage is silent')), 3000))]);
    const got = await new Promise<T>((ok, no) => {
      const t = d.transaction('kv', mode),
        r = f(t.objectStore('kv'));
      t.oncomplete = () => ok(r.result);
      t.onerror = () => no(t.error);
      t.onabort = () => no(t.error);
    });
    storage.usable = true;
    return got;
  } catch {
    storage.usable = false;
    return undefined;
  }
}

// ---- files on this computer ----
const ARRAYS = { Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array };
type Packed = { $: keyof typeof ARRAYS | 'number'; at: number | string; n?: number };
/** One line of JSON, then the raw numbers of a recording. JSON alone would lose typed arrays and Infinity. */
export function pack(v: unknown): Blob {
  const raw: BlobPart[] = []; let at = 0;
  const head = JSON.stringify(v, (_, x) => {
    if (ArrayBuffer.isView(x)) { const p: Packed = { $: x.constructor.name as keyof typeof ARRAYS, at, n: x.byteLength }; raw.push(new Uint8Array(x.buffer as ArrayBuffer, x.byteOffset, x.byteLength).slice()); at += x.byteLength; return p; }
    return typeof x === 'number' && !Number.isFinite(x) ? { $: 'number', at: String(x) } : x;
  });
  return new Blob(raw.length ? [head, '\n', ...raw] : [head ?? 'null']);
}
export function unpack(b: ArrayBuffer): unknown {
  const all = new Uint8Array(b), end = all.indexOf(10), from = end + 1;
  return JSON.parse(new TextDecoder().decode(end < 0 ? all : all.subarray(0, end)), (_, x) =>
    !x?.$ ? x : x.$ === 'number' ? Number(x.at) : new ARRAYS[x.$ as keyof typeof ARRAYS](b.slice(from + x.at, from + x.at + x.n)));
}
const ask = async (query: string, init?: RequestInit) => { const r = await fetch('/saves' + query, init); if (!r.ok) throw new Error('saves ' + r.status); return r; };
const at = (k: string) => '?key=' + encodeURIComponent(k);
const put = (k: string, body: Blob, aside = '') => ask(at(k) + aside, { method: 'PUT', body, keepalive: body.size < 60_000 }); // a small save still arrives when the tab closes
const MOVED = 'the-last-bell:moved', SMALL = ['sid', 'prefs', 'taught', 'seen'];
/** Brings along what this browser kept before there was a folder. The browser's own copy stays where it is. */
async function moveIn(there: string[]) {
  if (localStorage.getItem(MOVED)) return;
  const keys = (await tx('readonly', s => s.getAllKeys()) ?? []).map(String).filter(k => /^[\w:-]{1,80}$/.test(k)); if (!storage.usable) throw new Error('browser saves unread');
  const mine = new Map<string, Blob>(); for (const k of keys) mine.set(k, pack(await tx('readonly', s => s.get(k)))); if (!storage.usable) throw new Error('browser saves unread');
  if (there.length && keys.some(k => !SMALL.includes(k))) {
    const stamp = new Date().toISOString().slice(0, 19).replace(/\W/g, '-');
    if (confirm('This browser has its own saves, and so does your save folder. Use the ones from this browser?\n\nThe other set is kept too, under "other saves" in the folder.')) {
      for (const k of there) await put(k, await (await ask(at(k))).blob(), '&aside=folder-' + stamp);
      await ask('', { method: 'DELETE' }); there = [];
    } else for (const [k, b] of mine) await put(k, b, '&aside=browser-' + location.port + '-' + stamp);
  }
  if (!there.length) for (const [k, b] of mine) await put(k, b);
  localStorage.setItem(MOVED, '1');
}
/** A browser driven by a script keeps to itself, so that tests never touch the player's saves. */
const files = process.env.NODE_ENV === 'development' && typeof location !== 'undefined' && !navigator.webdriver && !/Headless/.test(navigator.userAgent);
let found: Promise<boolean> | null = null;
const onDisk = () => found ??= (async () => {
  const r = await fetch('/saves'); if (r.status === 403 || r.status === 404) return false; // played from another device
  if (!r.ok) throw new Error('saves ' + r.status);
  const { folder, keys } = await r.json() as { folder: string; keys: string[] };
  await moveIn(keys); storage.folder = folder; return true;
})().catch(e => { found = null; throw e; });
let line: Promise<unknown> = Promise.resolve();
/** Changes go one after another, and a load waits for the ones before it, as in IndexedDB. */
function turn<T>(changes: boolean, disk: () => Promise<T>, browser: () => Promise<T | undefined>): Promise<T | undefined> {
  if (!files) return browser();
  const p = line.then(async () => {
    try { if (!await onDisk()) return await browser(); const got = await disk(); storage.usable = true; return got; }
    catch { storage.usable = false; return undefined; }
  });
  if (changes) line = p;
  return p;
}
export const load = <T>(k: string) => turn(false, async () => { const r = await ask(at(k)); return r.status === 204 ? undefined : unpack(await r.arrayBuffer()) as T; }, () => tx<T>('readonly', (s) => s.get(k) as IDBRequest<T>));
export const save = (k: string, v: unknown) => { const now = files ? pack(v) : null; return turn<IDBValidKey>(true, () => put(k, now!).then(() => k), () => tx('readwrite', (s) => s.put(v, k))); };
export const forget = (k: string) => turn<unknown>(true, () => ask(at(k), { method: 'DELETE' }), () => tx('readwrite', (s) => s.delete(k)));
export const forgetAll = () => { const browser = () => tx('readwrite', (s) => s.clear()); return turn<unknown>(true, () => ask('', { method: 'DELETE' }).then(browser), browser); };
