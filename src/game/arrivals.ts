// When what is being fetched has arrived. The yard counts everything it needs for its first picture, says when that is complete, and leaves the rest for afterwards.
// Knows nothing of three.js, so that the store can wait for the yard without loading it.

let open = 0, still = 0, from = 0, ready = true, waiting: (() => void)[] = [], after: (() => unknown)[] = [], working = false;
const rest = (ms: number) => new Promise<void>(r => { setTimeout(r, ms); });
/** Until the page has nothing better to do, or for two seconds at most. */
const idle = () => new Promise<void>(r => { if (typeof requestIdleCallback === 'undefined') setTimeout(r, 60); else requestIdleCallback(() => r(), { timeout: 2000 }); });
/** Frames without anything on its way, and without anybody asking for more, with which the yard counts as complete. The cover goes after that frame has been drawn. */
const QUIET = 1;
/** How long the yard waits for everything before it is drawn as far as it is there, ms. */
const PATIENCE = 6000;

export const arrivals = {
  get ready() { return ready; },
  /** How many things are on their way. */
  get busy() { return open; },
  /** Something that has to be there before the yard counts as complete. */
  hold<T>(p: Promise<T>): Promise<T> { open++; still = 0; const done = () => { open--; still = 0; }; p.then(done, done); return p; },
  /** Counts whatever the usual loaders of three.js fetch as well. */
  watch(m: { itemStart: (url: string) => void; itemEnd: (url: string) => void; lbWatched?: boolean }) {
    if (m.lbWatched) return; m.lbWatched = true; const { itemStart, itemEnd } = m;
    m.itemStart = url => { open++; still = 0; itemStart(url); }; m.itemEnd = url => { open = Math.max(0, open - 1); still = 0; itemEnd(url); };
  },
  /** A new yard is being put up. */
  begin() { ready = false; still = 0; after = []; from = performance.now(); performance.mark?.('yard-begun'); performance.clearMarks?.('yard-ready'); },
  /** Whether a picture would only show half of what belongs there. Drawing it all the same would hold up what is still being unpacked. */
  get early() { return !ready && open > 0 && performance.now() - from < PATIENCE; },
  /** Whether the yard has taken so long that it is shown whatever is still missing. */
  get late() { return performance.now() - from > 2 * PATIENCE; },
  /** Before each picture of the yard, once everything in it has been put in its place and has asked for what it lacks. */
  drawn() {
    if (ready) return; if (open && performance.now() - from >= PATIENCE) for (const go of waiting.splice(0)) go(); // drawn as far as it is there: whoever waited may see it, and the rest comes in as it arrives
    if ((still = open ? 0 : still + 1) < QUIET) return;
    ready = true; if (typeof performance !== 'undefined') performance.mark('yard-ready'); for (const go of waiting.splice(0)) go(); void work();
  },
  /** Until the yard is drawn, complete or as far as it has come in good time, but never longer than `ms`. */
  until(ms: number) { return ready ? Promise.resolve() : Promise.race([new Promise<void>(r => { waiting.push(r); }), rest(ms)]); },
  /** For a picture that may have a new yard in it once `soon` is over: says true while there is nothing to see of it, and false when there is. Returns what calls it off. */
  veil(soon: Promise<unknown>, say: (on: boolean) => void, ms = 20000) {
    let here = true; void (async () => { await soon; if (here && !ready) { say(true); await arrivals.until(ms); } if (here) say(false); })(); return () => { here = false; };
  },
  /** Something to do once the yard is complete, one after the other and only while the page is idle. A new yard drops what has not begun. */
  later(job: () => unknown) { after.push(job); if (ready) void work(); },
};
async function work() {
  if (working) return; working = true;
  try { while (ready && after.length) { await idle(); if (!ready) break; try { await after.shift()?.(); } catch { /* whoever needs it asks again */ } } } finally { working = false; }
}

/** Whether somebody asked their browser to save data. */
export const saving = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
/** Whether there is memory to spare for a yard behind the title. Browsers that do not say how much there is get it unless they run on a phone or tablet. */
export const roomy = () => !saving() && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) >= 8 && !(typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
const had = new Set<string>();
/** Brings files into the browser's cache without opening them, so that they are there at once when they are first drawn. Not for somebody who asked their browser to save data. */
export async function ahead(...urls: string[]) {
  if (typeof fetch === 'undefined' || typeof document === 'undefined' || saving()) return;
  for (const url of urls) if (!had.has(url)) { had.add(url); try { const r = await fetch(url, { priority: 'low' } as RequestInit); await r.arrayBuffer(); } catch { had.delete(url); } }
}
