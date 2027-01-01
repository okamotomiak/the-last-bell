// Small key-value store: files on this computer when the game's own server runs (src/app/saves), IndexedDB anywhere else.
// Every call resolves; a failure flips `usable` so the UI can offer a download instead.
const PLAYER = 'the-last-bell:player', chosen = () => { try { return localStorage.getItem(PLAYER) ?? ''; } catch { return ''; } };
/** `folder` is where the saves are on this computer, or empty while the browser keeps them. */
export const storage = { usable: true, folder: '' };
/** Whose saves this tab uses. The first player has no id, so saves from before there were players are theirs. */
export const me = typeof localStorage === 'undefined' ? '' : chosen();
const dbs = new Map<string, Promise<IDBDatabase>>();
const open = (who: string) => {
  const had = dbs.get(who); if (had) return had;
  const db = new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('the-last-bell' + (who && ':' + who), 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error('blocked'));
  });
  dbs.set(who, db); return db;
};
async function tx<T>(who: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    // some browsers never answer when storage is switched off, and the game must still start
    const d = await Promise.race([open(who), new Promise<never>((_, no) => setTimeout(() => no(new Error('storage is silent')), 3000))]);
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
const of = (who: string) => '?player=' + who, at = (who: string, k: string) => of(who) + '&key=' + encodeURIComponent(k);
const put = (who: string, k: string, body: Blob) => ask(at(who, k), { method: 'PUT', body, keepalive: body.size < 60_000 }); // a small save still arrives when the tab closes
/** Someone who plays here. The list of them belongs to nobody, and is kept beside the first player's saves. */
export interface Player { id: string; name: string }
const LIST = 'players', FIRST: Player[] = [{ id: '', name: 'Player 1' }];
/** The id names a folder, so it is plain letters and no one else has it. */
export function newPlayer(name: string, list: Player[]): Player {
  const base = name.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'player';
  let id = base; for (let n = 2; list.some(p => p.id === id); n++) id = `${base}-${n}`;
  return { id, name };
}
const MOVED = 'the-last-bell:moved', SMALL = ['sid', 'prefs', 'taught', 'seen'];
/** Brings along what this browser kept before there was a folder, as a player of its own if the folder is in use. The browser's own copy stays where it is. */
async function moveIn(there: string[]) {
  if (localStorage.getItem(MOVED)) return;
  const keys = (await tx('', 'readonly', s => s.getAllKeys()) ?? []).map(String).filter(k => /^[\w:-]{1,80}$/.test(k)); if (!storage.usable) throw new Error('browser saves unread');
  const mine = new Map<string, Blob>(); for (const k of keys) mine.set(k, pack(await tx('', 'readonly', s => s.get(k)))); if (!storage.usable) throw new Error('browser saves unread');
  if (!there.length) for (const [k, b] of mine) await put('', k, b);
  else if (keys.some(k => !SMALL.includes(k))) {
    const r = await ask(at('', LIST)), list = r.status === 204 ? FIRST : unpack(await r.arrayBuffer()) as Player[], p = newPlayer(`Saves from port ${location.port}`, list);
    for (const [k, b] of mine) await put(p.id, k, b);
    await put('', LIST, pack([...list, p]));
  }
  localStorage.setItem(MOVED, '1');
}
/** A browser driven by a script keeps to itself, so that tests never touch the player's saves. */
const files = typeof location !== 'undefined' && (process.env.NODE_ENV === 'development' || location.protocol === 'bell:' /* the Mac app: mac/serve.mjs */) && !navigator.webdriver && !/Headless/.test(navigator.userAgent);
let found: Promise<boolean> | null = null;
const onDisk = () => found ??= (async () => {
  const r = await fetch('/saves'); if (r.status === 403 || r.status === 404) return false; // played from another device
  if (!r.ok) throw new Error('saves ' + r.status);
  const { folder, keys } = await r.json() as { folder: string; keys: string[] };
  await moveIn(keys); storage.folder = folder + (me && '/players/' + me); return true;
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
export const load = <T>(k: string, who = me) => turn(false, async () => { const r = await ask(at(who, k)); return r.status === 204 ? undefined : unpack(await r.arrayBuffer()) as T; }, () => tx<T>(who, 'readonly', (s) => s.get(k) as IDBRequest<T>));
export const save = (k: string, v: unknown, who = me) => { const now = files ? pack(v) : null; return turn<IDBValidKey>(true, () => put(who, k, now!).then(() => k), () => tx(who, 'readwrite', (s) => s.put(v, k))); };
/** What there is a save of, in order. */
export const saved = async (who = me) => ((await turn(false, async () => (await (await ask(of(who))).json() as { keys: string[] }).keys, () => tx(who, 'readonly', s => s.getAllKeys()).then(k => k?.map(String)))) ?? []).sort();
export const forget = (k: string) => turn<unknown>(true, () => ask(at(me, k), { method: 'DELETE' }), () => tx(me, 'readwrite', (s) => s.delete(k)));
/** Everything one player has. The list of players stays. */
export const forgetAll = async (who = me) => { const list = await players(), browser = () => tx(who, 'readwrite', (s) => s.clear()); await turn<unknown>(true, () => ask(of(who), { method: 'DELETE' }).then(browser), browser); if (!who) await save(LIST, list, ''); };

// ---- players ----
export const players = async () => { const list = await load<Player[]>(LIST, ''); return Array.isArray(list) && list.length ? list : FIRST; };
/** Starts this tab again as somebody else, once everything is written. */
export async function playAs(id: string) { await line; localStorage.setItem(PLAYER, id); location.reload(); }
export async function addPlayer(name: string) {
  const list = await players(), p = newPlayer(name, list), prefs = await load('prefs');
  await forgetAll(p.id); if (prefs) await save('prefs', prefs, p.id); // the same sound and picture as whoever was here
  await save(LIST, [...list, p], ''); if (storage.usable) await playAs(p.id);
}
export const renamePlayer = async (id: string, name: string) => save(LIST, (await players()).map(p => p.id === id ? { id, name } : p), '');
export const dropPlayer = async (id: string) => { await save(LIST, (await players()).filter(p => p.id !== id), ''); await forgetAll(id); };
