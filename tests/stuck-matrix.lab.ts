// Sends every kind of person at every kind of wall, map and order, and counts who gets stuck. See stuck.lab.ts.
// node --experimental-strip-types --no-warnings tests/stuck-matrix.lab.ts <family> [part/parts] [only=text] [seeds=1,2] [every=10] [-v]
// Without seeds= every case is played once, on one of three seeds. every=10 plays one case in ten.
// Families: walls, orders, maps, forts, crowds, breaks. A part takes about a minute. Run three at once at most.
import { RAPIER, D, yard, Simulation } from './people.lab.ts';
import { watch, tell, type Stuck } from './stuck.lab.ts';
import type { Put } from './designs.ts';
import type { Blueprint, Box, Fighter, Piece, RaiderType, Rect, Scenario, UnitKind } from '../src/sim/model.ts';
import { COMPANIES, FIGHTERS, isRaiderKind } from '../src/sim/roster.ts';
import { HZ } from '../src/sim/tune.ts';
import { GROUNDS } from '../src/sim/survivalMaps.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { FORTS } from '../src/sim/challenges/castles.ts';
import { readSiege, siegeScenario, type Location } from '../src/game/siege.ts';
import { SHAPES } from '../src/sim/formations.ts';

/** Fourteen stones from bank to bank, so that a whole row leaves no way round. */
const HALF = 6.44, ACROSS = 14, WALL = 1.5;
export const FIELD: Partial<Scenario> = { id: 'sandbox', terrain: [], yard: { x0: -HALF, x1: HALF, z0: -10, z1: 20 }, build: { x0: -HALF, x1: HALF, z0: -9, z1: 11 }, entry: { x0: -5.5, x1: 5.5, z0: 15, z1: 19 }, bell: [0, 0, -7.5] };
type Lay = { puts: Put[]; add?: Partial<Piece>[]; moats?: Rect[]; terrain?: Box[]; joint?: 'mortar' | 'iron' | null };
const at = (i: number) => -HALF + .46 + i * .92;
/** A row of cut stone so many high, but for the stones whose number is in `not`. */
export const course = (z: number, high: number, not: number[] = [], n = ACROSS): Put[] => Array.from({ length: high }, () => Array.from({ length: n }, (_, i) => i).filter(i => !not.includes(i)).map((i): Put => ['stone', at(i), z])).flat();
/** Rows so many metres apart, face to face. */
export const walls = (n: number, high: number, gap: number, z = WALL, not: number[][] = []): Put[] => Array.from({ length: n }, (_, k) => course(z - k * (gap + .5), high, not[k])).flat();
/** Steps that climb towards the raiders up to a wall whose back is at z. */
const flight = (x: number, back: number, top: number, yaw = 0, base = 0): Partial<Piece> => { const rise = Math.round(top / .4), l = rise * .4; return { kind: 'stairs', x, y: base + l / 2, z: yaw === 180 ? back + l / 2 : back - l / 2, yaw, rise }; };
const fence = (z: number, not: number[] = []): Put[] => Array.from({ length: 17 }, (_, i) => i).filter(i => !not.includes(i)).map(i => ['post', -6.2 + i * .775, z]);
const deck = (z: number): Put[] => [-3.6, -1.2, 1.2, 3.6].flatMap((x): Put[] => [['post', x, z - .7], ['post', x, z + .7]]).concat([-2.4, 0, 2.4].flatMap((x): Put[] => [['beam', x, z - .7], ['beam', x, z + .7]]), [-2.4, 0, 2.4].flatMap((x): Put[] => [['plank', x, z - .45], ['plank', x, z + .45]]));

export const LAYS: Record<string, () => Lay> = { open: () => ({ puts: [] }) };
for (const h of [3, 4, 5, 6, 7, 8]) LAYS[`single-${h}`] = () => ({ puts: course(WALL, h) });
for (const h of [4, 5, 7]) for (const g of [.8, 1.2, 1.6, 2.4, 4]) LAYS[`double-${h}-${g}`] = () => ({ puts: walls(2, h, g) });
for (const h of [4, 7]) for (const g of [.8, 1.6, 2.4]) LAYS[`triple-${h}-${g}`] = () => ({ puts: walls(3, h, g) });
Object.assign(LAYS, {
  door: () => ({ puts: course(WALL, 4, [7]) }),
  'door-2': () => ({ puts: course(WALL, 4, [6, 7]) }),
  'double-door': () => ({ puts: walls(2, 4, 1.6, WALL, [[2], [11]]) }),
  corner: () => ({ puts: [...course(WALL, 5, Array.from({ length: 7 }, (_, i) => i + 7)), ...Array.from({ length: 5 }, () => Array.from({ length: 5 }, (_, i): Put => ['stone', .25, 1.02 - i * .92 - .2, 90])).flat()] }),
  'dead-end': () => ({ puts: [...course(3.5, 4, [6, 7]), ...course(-1, 4, [0]), ...Array.from({ length: 4 }, () => [2.1, -.95].flatMap(x => Array.from({ length: 4 }, (_, i): Put => ['stone', x - .1, 2.75 - i * .92, 90]))).flat()] }),
  fence: () => ({ puts: fence(WALL), joint: 'iron' }),
  'fence-gap': () => ({ puts: fence(WALL, [8]), joint: 'iron' }),
  'low-tall': () => ({ puts: [...course(WALL, 2), ...fence(WALL - .6)], joint: 'iron' }),
  gate: () => ({ puts: [...course(WALL, 5, [6, 7, 8]), ['gate', at(7), WALL]] as Put[] }),
  rubble: () => ({ puts: course(WALL, 4, [5, 6, 7, 8]) }),
  trench: () => ({ puts: [], moats: [{ x0: -HALF, x1: 1, z0: 1, z1: 3.5 }, { x0: 2.2, x1: HALF, z0: 1, z1: 3.5 }] }),
  'trench-wall': () => ({ puts: course(0, 4, [10]), moats: [{ x0: -HALF, x1: -1, z0: 1.5, z1: 3.5 }] }),
  stairs: () => ({ puts: [...walls(2, 5, .02)], add: [flight(-2, WALL - .78, 2.5)] }),
  'stairs-gap': () => ({ puts: [...walls(2, 5, .02, WALL, [[7, 8], [7, 8]])], add: [flight(-3, WALL - .78, 2.5)] }),
  deck: () => ({ puts: deck(1), add: [flight(-2, .1, 2.8)], joint: 'iron' }),
} satisfies Record<string, () => Lay>);

const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
/** Even noise in 0..1 for a case, the same every time. */
const dice = (seed: string) => { let h = hash(seed); return () => { h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; h ^= h >>> 16; return (h >>> 0) / 4294967296; }; };

export interface Case { id: string; secs: number; build: () => { bp: Blueprint; o: Partial<Scenario>; full?: Scenario }; start?: (s: Simulation, eye: ReturnType<typeof watch>) => void; at?: [number, (s: Simulation, eye: ReturnType<typeof watch>) => void][] }
export function field(lay: Lay, seed = 1, men: [Fighter, number, number, number?][] = []) {
  const bp = D('timber', lay.puts, lay.joint === undefined ? 'mortar' : lay.joint) as Blueprint; bp.seed = seed * 131;
  for (const [i, a] of (lay.add ?? []).entries()) bp.pieces.push({ id: `${a.kind}-${90 + i}`, yaw: 0, ...a } as Piece);
  const count: Record<string, number> = {}; bp.units = men.map(([kind, x, z, y = 0]) => ({ id: `${kind === 'ladder' ? 'ladderman' : kind}-${count[kind] = (count[kind] ?? 0) + 1}`, kind: kind as UnitKind, x, y, z, yaw: 0 }));
  return { bp, o: { ...FIELD, ...(lay.moats && { moats: lay.moats }), ...(lay.terrain && { terrain: lay.terrain }) } };
}
export interface Outcome { id: string; units: Record<string, number>; found: Stuck[]; refused: string[]; ms: number; told: string; error?: string }
export function play(c: Case, each?: (s: Simulation) => void): Outcome {
  const t0 = performance.now(), { bp, o, full } = c.build(), s = new Simulation(RAPIER, bp, full ?? yard([], { duration: 600, objective: false, march: true, units: FIGHTERS as UnitKind[], ...o }), { tune: { capture: 1e9 } }), eye = watch(s), units = new Map<string, string>(), refused: string[] = [];
  const said = eye.sent; eye.sent = (...a) => { const no = said(...a); refused.push(...no.map(n => `${n}>${a.slice(1).map(v => Number(v).toFixed(1))}`)); return no; };
  try {
    for (let i = 0; i < 100; i++) s.step(); c.start?.(s, eye); const plan = [...c.at ?? []].sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < c.secs * HZ && !s.ended; i++) { while (plan.length && plan[0][0] * HZ <= i) plan.shift()![1](s, eye); s.step(); if (i % 60 === 0) { s.drain(); for (const u of s.units.list) units.set(u.id, u.type); } eye.see(); each?.(s); }
    const n: Record<string, number> = {}; for (const t of units.values()) n[t] = (n[t] ?? 0) + 1;
    return { id: c.id, units: n, found: eye.report().filter(f => { const u = s.units.find(f.id); return u && u.hp > 0 && !u.b.gone; }), refused, ms: performance.now() - t0, told: s.units.list.filter(u => !u.b.gone).map(u => `${u.id} ${u.state}/${u.mem.step ?? ''} ${u.reason} ${u.x.toFixed(1)},${s.units.feet(u).toFixed(1)},${u.z.toFixed(1)}`).join('\n') };
  } finally { s.free(); }
}
const recruit = (s: Simulation, type: Fighter, n: number, r: () => number, z0 = 9, half = 5) => { for (let i = 0; i < n; i++) { const wide = Math.min(n, 7), x = n === 1 ? (r() - .5) * 2 * half : (i % wide - (wide - 1) / 2) * (2 * half / 7) + (r() - .5) * .3; s.units.recruit(type, x, z0 + Math.floor(i / wide) * 1.1); } };
const SIEGE: RaiderType[] = COMPANIES.slice(1).flatMap(c => [...c.kinds]).filter(isRaiderKind) as RaiderType[];
const FOOT: Fighter[] = FIGHTERS.filter(k => !['harpy', 'wyvern', 'batSwarm'].includes(k));
const order = (s: Simulation, eye: ReturnType<typeof watch>, x: number, y: number, z: number, form?: string) => { const ids = s.units.home.filter(u => u.hp > 0 && !u.b.gone && !u.mem.ride).map(u => u.id); s.command({ type: 'move', ids, x, y, z, ...(form && { form: { shape: form as 'line', yaw: 0 } }) }); s.step(); eye.sent(ids, x, y, z); };
const men = (kind: Fighter, n: number, x: number, z: number, y = 0): [Fighter, number, number, number][] => Array.from({ length: n }, (_, i) => { const w = kind === 'golem' || kind === 'dornak' ? 2.4 : 1, k = Math.min(n, w > 1 ? 4 : 6); return [kind, x + (i % k - (k - 1) / 2) * w, z - Math.floor(i / k) * w, y]; });

export function cases(family: string, seeds: number[]): Case[] {
  const out: Case[] = [];
  if (family === 'walls') for (const seed of seeds) for (const lay of Object.keys(LAYS).filter(l => !['stairs', 'deck'].includes(l))) for (const type of SIEGE) for (const n of ['stealthGrappler', 'ladder', 'zombear'].includes(type) ? [1, 5, 12] : [seed % 2 ? 5 : 12]) {
    if ((type === 'golem' || type === 'dornak') && n > 5) continue; const id = `walls/${lay}/${type}x${n}/${seed}`;
    out.push({ id, secs: type === 'golem' || type === 'dornak' ? 60 : 70, build: () => field(LAYS[lay](), seed), start: s => { if (lay === 'gate' && seed % 2) s.command({ type: 'gate', id: 'gate-1', open: true }); recruit(s, type, n, dice(id)); } });
  }
  if (family === 'orders') {
    const O: [string, string, [number, number, number], [number, number, number][], number?][] = [
      ['across', 'open', [0, 0, -4], [[0, 0, 8]]], ['door', 'door', [0, 0, -4], [[0, 0, 8], [0, 0, -4]]], ['door-2', 'door-2', [0, 0, -4], [[0, 0, 8]]], ['zigzag', 'double-door', [0, 0, -4], [[0, 0, 8]]], ['between', 'double-door', [0, 0, -4], [[0, 0, .45]]],
      ['up', 'stairs', [0, 0, -4], [[3, 2.5, 1.2]]], ['up-down', 'stairs', [0, 0, -4], [[3, 2.5, 1.2], [3, 0, -4]]], ['on-stairs', 'stairs', [0, 0, -4], [[-2, 1.2, -.4]]], ['mid-climb', 'stairs', [0, 0, -4], [[3, 2.5, 1.2], [4, 0, -5]], 4],
      ['far-side', 'stairs-gap', [0, 0, -4], [[-3, 0, 4]]], ['deck', 'deck', [0, 0, -4], [[1, 2.84, 1]]], ['deck-off', 'deck', [0, 0, -4], [[1, 2.84, 1], [0, 0, 6]]], ['under-deck', 'deck', [0, 0, -4], [[0, 0, 1]]],
      ['sealed', 'single-5', [0, 0, -4], [[0, 0, 8]]], ['wall-top', 'single-4', [0, 0, -4], [[0, 2, 1.5]]], ['thin-top', 'double-4-1.2', [0, 0, -4], [[0, 2, 1.5]]], ['into-gap', 'double-4-1.6', [0, 0, -4], [[0, 0, .45]]], ['narrow-gap', 'double-4-.8', [0, 0, -4], [[0, 0, .85]]], ['gap-out', 'double-4-1.6', [0, 0, -4], [[0, 0, .45], [0, 0, 8]]],
      ['dead-end', 'dead-end', [0, 0, 1.2], [[0, 0, -5]]], ['corner', 'corner', [-3, 0, -4], [[3, 0, -4]]], ['fence', 'fence-gap', [0, 0, -4], [[0, 0, 8]]], ['trench', 'trench', [0, 0, -4], [[0, 0, 8]]], ['gate', 'gate', [0, 0, -4], [[0, 0, 8]]], ['swing-turn', 'double-5-2.4', [0, 0, -5], [[0, 0, 8], [-4, 0, -5]], 2],
    ];
    for (const seed of seeds) for (const [name, lay0, from, to, wait = 20] of O) for (const kind of FOOT) for (const n of [1, seed % 2 ? 5 : 12]) {
      if ((kind === 'golem' || kind === 'dornak') && n > 1) continue; const lay = lay0.replace('-.8', '-0.8'), id = `orders/${name}/${kind}x${n}/${seed}`, r = dice(id), dx = (r() - .5) * 1.5;
      out.push({ id, secs: 45 + (to.length - 1) * wait, build: () => field(LAYS[lay](), seed, men(kind, n, from[0] + dx, from[2] < 0 ? -3.4 : from[2])), start: s => { if (lay === 'gate') s.command({ type: 'gate', id: 'gate-1', open: true }); }, at: to.map((p, i) => [.5 + i * wait, (s, eye) => order(s, eye, ...p)]) });
    }
    for (const seed of seeds) for (const shape of SHAPES) for (const kind of ['guard', 'knight', 'pikeman', 'archer', 'footman', 'orc'] as Fighter[]) for (const lay of ['gate', 'door-2', 'open']) out.push({ id: `orders/form-${shape}-${lay}/${kind}x12/${seed}`, secs: 45, build: () => field(LAYS[lay](), seed, men(kind, 12, 0, -3)), start: s => { if (lay === 'gate') s.command({ type: 'gate', id: 'gate-1', open: true }); }, at: [[1, (s, eye) => order(s, eye, 0, 0, 7, shape)]] });
  }
  if (family === 'maps') for (const seed of seeds) for (const g of GROUNDS) for (const kind of FOOT) {
    const id = `maps/${g.id}/${kind}/${seed}`, sc = () => { const v = survivalScenario({ ...newSurvival('normal', seed, 'classic', false, g.id) }); return { terrain: v.terrain, moats: v.moats, yard: v.yard, build: v.build, entry: v.entry, bell: v.bell, id: 'sandbox' }; };
    if (isRaiderKind(kind)) out.push({ id: id + '/raid', secs: 60, build: () => ({ bp: field({ puts: [] }, seed).bp, o: sc() }), start: s => { const r = dice(id), e = s.s.entry; for (let i = 0; i < (kind === 'golem' || kind === 'dornak' ? 2 : 6); i++) s.units.recruit(kind as RaiderType, e.x0 + (e.x1 - e.x0) * ((i + .5) / 6) + r() * .4, e.z0 + 1.5); } });
    out.push({ id: id + '/sent', secs: 65, build: () => ({ bp: field({ puts: [] }, seed, men(kind, kind === 'golem' || kind === 'dornak' ? 1 : 4, 0, -3)).bp, o: sc() }), at: [0, 20, 40].map(t => [t + .5, (s, eye) => { const r = dice(id + t), b = s.s.yard; for (let k = 0; k < 30; k++) { const x = b.x0 + 1.5 + r() * (b.x1 - b.x0 - 3), z = b.z0 + 1.5 + r() * (b.z1 - b.z0 - 3), c = s.nav.cell(x, z); if (c < 0 || s.nav.blocked[3][c] || s.nav.blocked[1][c] || !s.units.war.comp[c]) continue; return order(s, eye, x, s.nav.height[c], z); } }] as NonNullable<Case['at']>[number]) });
  }
  if (family === 'forts') for (const seed of seeds) for (const place of ['narrows', 'lantern', 'frost'] as Location[]) for (const kind of [...SIEGE, 'guard', 'archer', 'knight', 'vanguard', 'demolitionist'] as Fighter[]) {
    const id = `forts/${place}/${kind}/${seed}`, base = () => { const s = siegeScenario(readSiege({ location: place, people: {}, engines: [], duration: 600 })); return { ...s, objective: false, march: true, groups: [] } as Scenario; }, bp = (s: Scenario, people: Blueprint['units']) => ({ ...structuredClone(s.starter), seed: seed * 131, units: people }) as Blueprint;
    if (isRaiderKind(kind)) out.push({ id: id + '/raid', secs: 80, build: () => { const s = base(); return { bp: bp(s, []), o: {}, full: s }; }, start: s => { const r = dice(id), n = kind === 'golem' || kind === 'dornak' ? 2 : 8; for (let i = 0; i < n; i++) s.units.recruit(kind as RaiderType, -14 + 28 * ((i + r()) / n), 9 + (i % 2) * 1.2); } });
    else if (kind !== 'archer') out.push({ id: id + '/sent', secs: 110, build: () => { const s = base(), f = FORTS[place as 'frost'].bell; return { bp: bp(s, men(kind, 4, f[0] + 0, f[2] + 4, f[1]).map(([k, x, z, y], i) => ({ id: `${k}-${i + 1}`, kind: k as UnitKind, x, y: y ?? 0, z, yaw: 0 }))), o: {}, full: s }; }, at: [0, 22, 44, 66, 88].map(t => [t + .5, (s, eye) => { const r = dice(id + t), b = s.s.yard; s.nav.tall || (s.nav.tall = true, s.refresh()); for (let k = 0; k < 60; k++) { const x = b.x0 + 2 + r() * (b.x1 - b.x0 - 4), z = b.z0 + 2 + r() * (18 - b.z0), c = s.nav.cell(x, z); if (c < 0 || s.nav.blocked[1][c] || !s.units.war.comp[c] || s.nav.aloft(c)) continue; return order(s, eye, x, s.nav.height[c], z); } }] as NonNullable<Case['at']>[number]) });
  }
  if (family === 'crowds') for (const seed of seeds) for (const lay of ['open', 'single-4', 'single-6', 'double-4-1.6', 'double-7-1.6', 'triple-4-1.6', 'door', 'door-2', 'double-door', 'dead-end', 'corner', 'fence', 'fence-gap', 'low-tall', 'gate', 'trench', 'trench-wall', 'stairs-gap']) for (const mix of [['footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain'], ['orc', 'orcbow', 'warg', 'troll'], ['zombie', 'zombear'], ['stealthGrappler', 'footman'], ['sapper', 'torch', 'crew', 'necromancer', 'powderGoblin'], ['siegeGiant', 'golem', 'mountedArcher', 'footman']] as RaiderType[][]) { const id = `crowds/${lay}/${mix.join('+')}/${seed}`; out.push({ id, secs: 75, build: () => field(LAYS[lay](), seed), start: s => { const n = mix.includes('golem') ? 14 : 30 + seed % 3 * 5; for (let i = 0; i < n; i++) s.units.recruit(mix[i % mix.length === 1 && mix.includes('golem') && i > 6 ? 3 : i % mix.length], ((i % 8) - 3.5) * 1.35, 6 + Math.floor(i / 8) * 1.7); } }); }
  if (family === 'breaks') {
    const hit = (s: Simulation, f: (id: string, x: number, y: number, z: number) => boolean) => { for (const b of [...s.bodies]) if (!b.gone && b.type && !b.frame) { const p = s.pos(b); if (f(b.id, ...p)) { for (const l of [...s.links]) if (l.a === b || l.b === b) s.release(l, null, 0, 'test'); b.rb.applyImpulse({ x: 0, y: b.rb.mass() * 1, z: -b.rb.mass() * 5 }, true); } } };
    for (const seed of seeds) for (const type of SIEGE.filter(t => t !== 'golem' && t !== 'dornak')) for (const [name, lay, t] of [['fall-early', 'single-5', 6], ['fall-climb', 'single-5', 11], ['fall-double', 'double-5-1.6', 13], ['gate-shuts', 'gate', 5]] as const) { const id = `breaks/${name}/${type}/${seed}`; out.push({ id, secs: 75, build: () => field(LAYS[lay](), seed), start: s => { if (lay === 'gate') s.command({ type: 'gate', id: 'gate-1', open: true }); recruit(s, type, 8, dice(id), 6); }, at: lay === 'gate' ? [[t, s => s.command({ type: 'gate', id: 'gate-1', open: false })], [t + 12, s => s.command({ type: 'gate', id: 'gate-1', open: true })]] : [[t, s => hit(s, (id, x) => id.startsWith('stone') && Math.abs(x) < 1.9)]] }); }
    for (const seed of seeds) for (const kind of ['stealthGrappler', 'ladder'] as RaiderType[]) for (const lay of ['single-5', 'double-4-1.6']) for (const secs of [1, 2, 3]) { const id = `breaks/${kind === 'ladder' ? 'ladder-breaks' : 'rope-cut'}-${lay}-${secs}/${kind}/${seed}`; let up = 0; out.push({ id, secs: 75, build: () => field(LAYS[lay](), seed), start: s => { up = 0; recruit(s, kind, 5, dice(id), 6); }, at: Array.from({ length: 60 }, (_, i) => [i * .5, (s: Simulation) => { if (up < 0) return; if (kind === 'ladder') { const u = s.units.list.find(u => u.climb); if (u && ++up > secs * 2) { up = -1; const l = s.units.ladders.list.find(l => l.id === u.climb!.link.id); if (l) l.shoved = 1; for (let k = 0; k < 200 && l && l.state === 'up'; k++) s.units.ladders.shove(l, 'test'); } } else { const u = s.units.list.find(u => u.mem.step === 'rope'); if (u && ++up > secs * 2) { up = -1; u.mem.sawn = 2; } } }] as NonNullable<Case['at']>[number]) }); }
    for (const seed of seeds) for (const kind of FOOT) if (kind !== 'golem' && kind !== 'dornak') { out.push({ id: `breaks/sent-gate-shuts/${kind}/${seed}`, secs: 60, build: () => field(LAYS.gate(), seed, men(kind, 8, 0, -3)), start: s => { s.command({ type: 'gate', id: 'gate-1', open: true }); }, at: [[1, (s, eye) => order(s, eye, 0, 0, 8)], [4, s => s.command({ type: 'gate', id: 'gate-1', open: false })], [14, s => s.command({ type: 'gate', id: 'gate-1', open: true })], [18, (s, eye) => order(s, eye, 0, 0, 8)]] }); out.push({ id: `breaks/sent-wall-falls/${kind}/${seed}`, secs: 60, build: () => field(LAYS.stairs(), seed, men(kind, 5, 0, -3)), at: [[1, (s, eye) => order(s, eye, 2, 2.5, 1.2)], [12, s => hit(s, (id, x) => id.startsWith('stone') && x > .5 && x < 3)], [20, (s, eye) => order(s, eye, -3, 0, -5)]] }); }
  }
  return out;
}

if (process.argv[1]?.endsWith('stuck-matrix.lab.ts')) {
  const [, , family, ...rest] = process.argv, [part, parts] = (rest.find(a => /^\d+\/\d+$/.test(a)) ?? '1/1').split('/').map(Number), only = rest.filter(a => a.startsWith('only=')).map(a => a.slice(5)), given = rest.find(a => a.startsWith('seeds='))?.slice(6), seeds = (given ?? '1,2,3').split(',').map(Number), every = Number(rest.find(a => a.startsWith('every='))?.slice(6) ?? 1), loud = rest.includes('-v');
  const spread = (id: string) => { const bits = id.split('/'), seed = bits.findIndex((b, i) => i > 0 && /^\d$/.test(b)), rest = bits.filter((_, i) => i !== seed).join('/').replace(/x\d+/, ''); return hash(rest) % 3 === Number(bits[seed]) - 1; };
  const list = cases(family, seeds).filter(c => given || spread(c.id)).filter(c => every === 1 || hash(c.id) % every === 0).filter(c => only.every(o => new RegExp(o).test(c.id))).filter((_, i) => i % parts === part - 1), sum: Record<string, [stuck: number, all: number, spent: number]> = {}; let bad = 0, refused = 0; const t0 = Date.now();
  for (const c of list) {
    let r: Outcome; try { r = play(c); } catch (e) { console.log(`ERROR ${c.id} ${(e as Error).stack?.split('\n').slice(0, 3).join(' | ')}`); continue; }
    for (const [t, n] of Object.entries(r.units)) (sum[t] ??= [0, 0, 0])[1] += n; for (const f of r.found) (sum[f.type] ??= [0, 0, 0])[f.what === 'spent' ? 2 : 0]++; refused += r.refused.length;
    const found = r.found.filter(f => f.what !== 'spent'); if (found.length) { bad++; console.log(`STUCK ${c.id} :: ${found.slice(0, loud ? 99 : 3).map(tell).join(' ;; ')}${!loud && found.length > 3 ? ` ;; and ${found.length - 3} more` : ''}`); }
    if (loud) console.log(`${c.id} ${r.ms.toFixed(0)}ms refused ${r.refused.join(' ')}\n${r.told}`);
  }
  console.log(`SUM ${JSON.stringify({ family, part, parts, cases: list.length, bad, refused, secs: (Date.now() - t0) / 1000, types: sum })}`);
}
