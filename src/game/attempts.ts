// What is kept of every run, and what two of them have to say to each other. A recording is too big to keep many of, so the numbers go into the log. Pure.
import { fittings, type Fitting } from '../sim/fittings.ts';
import { SPEC, UNIT_SPEC, cost, isKind, isWreck, type Blueprint, type Fighter, type Scenario } from '../sim/model.ts';
import { timeOf } from '../sim/tune.ts';
import { debrief } from './debrief.ts';
import { headTick, type Recording } from './recording.ts';
import { attackCost } from './siege.ts';

/** The numbers of one run. Pairs are how many, and out of how many. */
export interface Tally {
  raid: [number, number]; home: [number, number]; castle: [number, number];
  /** who or what stopped the raiders, the best first */ by: [string, number][];
  /** how many of each piece, fastening and defender the castle had */ built: Record<string, number>;
  /** what the raiders were worth */ foe: number;
  /** the same for two runs against the same raid */ siege: string;
}
export interface Line { n: number; won: boolean; reason: string; stars: number; cost: number; seconds: number; wave?: number; ammoSpent?: number; /** missing on runs from before it was kept */ tally?: Tally }

const sign = (x: unknown) => { let h = 5381; for (const c of JSON.stringify(x)) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
/** Who came, when, from where and in what weather. An engine's own number is left out: it moves up when the player owns one too. */
const siegeOf = (s: Scenario) => sign([s.groups.map(g => [g.type, g.count, g.t, g.from]), (s.engines ?? []).map(e => [e.type, e.x, e.z, e.t, e.crew, ...(e.storeys ? [e.storeys] : [])]), s.impacts, s.weather, s.duration, s.yard, s.bell]);
/** What the player put there. What the map came with does not count. */
export function builtOf(bp: Blueprint): Record<string, number> {
  const out: Record<string, number> = {}, add = (k: string) => { out[k] = (out[k] ?? 0) + 1; };
  for (const p of bp.pieces) if (!p.fixed && !p.inactive && !isWreck(p.id)) add(p.gear ? `gear:${p.gear.kind}` : p.kind);
  if (!bp.pieces.some(p => p.fixed)) for (const f of bp.fastenings) add(`tie:${f.kind}`);
  for (const u of bp.units ?? []) add(u.kind); return out;
}
export function tallyOf(r: Recording): Tally {
  const { totals: t, stoppers } = debrief(r);
  return { raid: [t.raid.down + t.raid.fled, t.raid.all], home: [t.home.down, t.home.all], castle: [t.castle.gone, t.castle.all], by: stoppers.filter(b => b.n).map(b => [b.key, b.n]), built: builtOf(r.blueprint), foe: attackCost(r.scenario).total, siege: siegeOf(r.scenario) };
}
/** The line a run gets in the log. The progress of the player hangs on this being written, so a tally that fails is left out. */
export function lineOf(r: Recording, n = r.n ?? 0): Line {
  let tally: Tally | undefined; try { tally = tallyOf(r); } catch (e) { console.error('No tally for this run', e); }
  return { n, won: !!r.result?.won, reason: r.result?.reason ?? 'Stopped early', stars: r.result?.stars ?? 0, cost: cost(r.blueprint), seconds: +timeOf(r.result?.tick ?? headTick(r)).toFixed(1), ...(tally && { tally }) };
}

export interface Entry { line: Line; rec?: Recording }
const kept = new WeakMap<Recording, Line>();
const lineFor = (r: Recording) => { let l = kept.get(r); if (!l) kept.set(r, l = lineOf(r)); return l; };
/** Every run there is something to say about, the oldest first. Runs from before the tally was kept get one while their recording is still there. */
export function entries(log: Line[], runs: Recording[], r: Recording): Entry[] {
  const recs = [...new Set([...runs, r])].filter(x => x.scenario.id === r.scenario.id), used = new Set<Recording>();
  const out = log.map((line): Entry => { const rec = recs.find(x => x.n === line.n); if (!rec) return { line }; used.add(rec); return { rec, line: line.tally ? line : { ...line, tally: lineFor(rec).tally } }; });
  return [...recs.filter(x => !used.has(x)).map(rec => ({ rec, line: lineFor(rec) })), ...out].sort((a, b) => a.line.n - b.line.n);
}
/** The run the game would call the best: the most stars, then the fewest credits. */
export const bestOf = (all: Entry[]) => all.reduce<Entry | null>((m, x) => x.line.won && (!m || x.line.stars > m.line.stars || (x.line.stars === m.line.stars && x.line.cost < m.line.cost)) ? x : m, null);

export type Measure = 'raid' | 'home' | 'castle' | 'cost' | 'foe' | 'seconds';
export const MEASURES: Record<Measure, { name: string; side: 'raid' | 'home' | 'plain'; /** which way is good. Money is not: what it bought is what counts */ good?: 1 | -1; more: string; less: string; unit?: string }> = {
  raid: { name: 'Raiders stopped', side: 'raid', good: 1, more: 'more', less: 'fewer' },
  home: { name: 'People lost', side: 'home', good: -1, more: 'more', less: 'fewer' },
  castle: { name: 'Pieces lost', side: 'plain', good: -1, more: 'more', less: 'fewer' },
  cost: { name: 'Your credits', side: 'plain', more: 'more', less: 'less' },
  foe: { name: 'Raiders\' credits', side: 'plain', more: 'more', less: 'less' },
  seconds: { name: 'Seconds held', side: 'plain', good: 1, more: 'longer', less: 'shorter', unit: ' s' },
};
export const valueOf = (l: Line, m: Measure): number | null => m === 'cost' ? l.cost : m === 'seconds' ? Math.round(l.seconds) : !l.tally ? null : m === 'foe' ? l.tally.foe : l.tally[m][0];
export const outOf = (l: Line, m: Measure): number | null => (m === 'raid' || m === 'home' || m === 'castle') && l.tally ? l.tally[m][1] : null;

export interface Row { key: Measure; a: number; b: number; ofA: number | null; ofB: number | null; /** the whole length of a bar */ top: number; say: string; better: boolean | null }
export const sameSiege = (a: Line, b: Line) => !a.tally || !b.tally || a.tally.siege === b.tally.siege;
/** Two runs side by side, `b` the one that is looked at. A measure that is not known for both, or was nothing both times, is left out, and nothing is called better or worse against another raid. */
export function compare(a: Line, b: Line, sandbox = false): Row[] {
  const fair = sameSiege(a, b), won = a.won && b.won;
  return (Object.keys(MEASURES) as Measure[]).flatMap((key): Row[] => {
    const m = MEASURES[key], x = valueOf(a, key), y = valueOf(b, key), ofA = outOf(a, key), ofB = outOf(b, key);
    if (x === null || y === null || (key === 'foe' && !sandbox) || (key === 'seconds' && (won || x === y)) || ((key === 'home' || key === 'castle') && !x && !y)) return [];
    const d = y - x;
    return [{ key, a: x, b: y, ofA, ofB, top: Math.max(1, x, y, ofA ?? 0, ofB ?? 0), say: d === 0 ? 'Same' : `${Math.abs(d)}${m.unit ?? ''} ${d > 0 ? m.more : m.less}`, better: !d || !m.good || !fair ? null : d * m.good > 0 }];
  });
}
/** The same for each thing that stopped raiders, the busiest first. */
export function stoppedBy(a: Line, b: Line): { key: string; a: number; b: number }[] {
  if (!a.tally || !b.tally) return []; const A = new Map(a.tally.by), B = new Map(b.tally.by);
  return [...new Set([...B.keys(), ...A.keys()])].map(key => ({ key, a: A.get(key) ?? 0, b: B.get(key) ?? 0 })).sort((x, y) => Math.max(y.a, y.b) - Math.max(x.a, x.b) || y.b - x.b);
}

const PLURAL: Record<string, string> = { Oil: 'Oil', Crew: 'Crew' };
/** The name and the portrait of something in a castle. */
export function part(key: string, n = 1): { name: string; face: string; gear?: true } {
  const [group, kind] = key.includes(':') ? key.split(':') : ['', key];
  const one = group === 'tie' ? { rope: 'Rope', iron: 'Iron fastening', mortar: 'Mortar joint' }[kind] ?? 'Fastening' : group === 'gear' ? fittings[kind as Fitting]?.label ?? 'Device' : (Object.hasOwn(UNIT_SPEC, kind) ? UNIT_SPEC[kind as Fighter].name : isKind(kind) ? SPEC[kind].name : kind);
  return { name: n === 1 ? one : PLURAL[one] ?? (one.endsWith('s') ? one : one.endsWith('man') ? one.replace(/man$/, 'men') : `${one}s`), face: group === 'tie' ? 'fasten' : kind, ...(group === 'gear' && { gear: true as const }) };
}
export interface Change { /** more or fewer of something, the biggest change first */ parts: { key: string; by: number }[]; /** the same pieces and people in another place, or cut or set differently. Null when a castle is no longer known */ moved: number | null; altered: number | null }
const flat = (x: unknown): string => JSON.stringify(x, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v);
export function changes(a: Entry, b: Entry): Change | null {
  const A = a.line.tally?.built, B = b.line.tally?.built; if (!A || !B) return null;
  const parts = [...new Set([...Object.keys(A), ...Object.keys(B)])].map(key => ({ key, by: (B[key] ?? 0) - (A[key] ?? 0) })).filter(x => x.by).sort((x, y) => +x.key.startsWith('tie:') - +y.key.startsWith('tie:') || Math.abs(y.by) - Math.abs(x.by));
  if (!a.rec || !b.rec) return { parts, moved: null, altered: null }; let moved = 0, altered = 0;
  const all = (bp: Blueprint) => new Map([...bp.pieces.filter(p => !p.fixed && !isWreck(p.id)), ...(bp.units ?? [])].map(x => [x.id, x as { id: string; x: number; y?: number; z: number; yaw?: number; career?: unknown }])), was = all(a.rec.blueprint);
  for (const [id, q] of all(b.rec.blueprint)) { const p = was.get(id); if (!p) continue; if (Math.hypot(p.x - q.x, (p.y ?? 0) - (q.y ?? 0), p.z - q.z) > .02 || (p.yaw ?? 0) !== (q.yaw ?? 0)) moved++; else if (flat({ ...p, career: 0, x: 0, y: 0, z: 0 }) !== flat({ ...q, career: 0, x: 0, y: 0, z: 0 })) altered++; }
  return { parts, moved, altered };
}
