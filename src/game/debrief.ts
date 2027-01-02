// What a siege teaches for the next one: a few things to change, and the numbers behind the charts of the review. Pure.
import { UNIT_SPEC, SPEC, cost, isBow, isKind, isTrap, isWood, obb, waterOf, type Fighter, type Piece, type Rect, type V3 } from '../sim/model.ts';
import { HZ, SETTLE, timeOf, type BodyMeta, type SimEvent } from '../sim/tune.ts';
import { entryOf } from './guide/entries.ts';
import { pageOf } from './guide/faces.ts';
import { PAGES } from './guide/find.ts';
import { alive, creditsAt, frameAt, headTick, indexOf, joinKind, placeAt, rootId, type Recording } from './recording.ts';
import { ENEMIES, RAIDERS, clock, isDown, raidCount, raidersAt, whyFell, type Step } from './story.ts';
import { realBreak, trapRead } from './trapRead.ts';

/** One thing to do differently, with what happened as the reason. */
export interface Lesson { key: string; icon: string; head: string; text: string; /** the moment it is about */ at?: { tick: number; id: string; pos: V3 }; /** a page of the field guide instead */ page?: string; /** how much it would have changed */ weight: number }
export interface Bar { key: string; name: string; /** a portrait, see UnitIcon */ face: string; n: number; also?: string; page?: string; /** nobody on either side can take the credit */ plain?: true }
export interface Mark { /** the number on the chart and beside the line of text */ no: number; tick: number; step: Step }
export interface Battle { ticks: number[]; raid: number[]; home: number[]; marks: Mark[]; /** the recording begins later than the siege did */ late: boolean }
export interface Fallen { id: string; tick: number; x: number; z: number; pos: V3; raid: boolean; name: string }
export interface Plan { view: Rect; pieces: { id: string; at: [number, number][]; mat: 'wood' | 'stone' | 'trap'; gone: boolean }[]; water: Rect[]; rock: Rect[]; ways: [number, number][][]; /** the way of whoever took the bell */ taker: [number, number][]; fallen: Fallen[]; engines: { id: string; type: string; x: number; z: number; raid: boolean; wrecked: boolean }[] }
export interface Totals { raid: { all: number; down: number; fled: number }; home: { all: number; down: number }; castle: { all: number; gone: number } }

const FOE = new Set(PAGES.filter(e => e.group === 'raiders' || e.group === 'siege').map(e => e.id));
const endOf = (r: Recording) => r.result?.tick ?? headTick(r);
const people = (r: Recording, side: 'home' | 'raid') => r.bodies.filter(b => b?.kind === 'unit' && b.side === side && !b.animal);
const secs = (tick: number) => clock(Math.max(0, timeOf(tick)));
const span = (ticks: number) => { const s = Math.max(1, Math.round(ticks / HZ)); return s === 1 ? '1 second' : s < 120 ? `${s} seconds` : `${Math.round(s / 60)} minutes`; };
const some = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const an = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name.toLowerCase()}`;

/** Who or what is behind a blow. Stones and bolts count for whoever threw them. */
export interface Culprit { id: string; type: string; side?: 'home' | 'raid'; engine: boolean }
export function culprit(r: Recording, by: string | undefined): Culprit | null {
  if (!by || by === 'ground' || by === 'water') return null; if (by === 'fire') return { id: by, type: 'fire', engine: false };
  const slots = indexOf(r).slot; let b: BodyMeta | undefined = r.bodies[slots.get(by) ?? -1]; if (b && (b.kind === 'boulder' || b.kind === 'bolt') && b.parent) b = r.bodies[slots.get(b.parent) ?? -1] ?? b;
  if (!b) { const type = rootId(by).replace(/-\d+$/, ''); return isKind(type) ? { id: rootId(by), type, side: 'home', engine: false } : null; }
  if (b.animal) return { id: b.id, type: b.animal, side: b.side, engine: false };
  return { id: b.kind === 'unit' || b.kind === 'engine' ? b.id : rootId(b.id), type: b.type ?? b.kind, side: b.side ?? 'home', engine: b.kind === 'engine' };
}
const foeName = (type: string, engine: boolean) => (engine ? ENEMIES[type] : undefined) ?? RAIDERS[type as Fighter] ?? { name: entryOf(pageOf(type, engine)).name, many: entryOf(pageOf(type, engine)).name.toLowerCase() + 's' };

/** Pieces that move on purpose are never called knocked down. */
const still = (p: Piece) => !p.gear && !p.sling && !p.cargo && !p.inactive && !isTrap(p.kind) && !['gate', 'bridge', 'rocks', 'moat'].includes(p.kind) && SPEC[p.kind].mat !== 'engine';
/** The pieces that broke, burnt or ended up somewhere else, and when. What a trap dropped on purpose is not among them. */
export function knockedDown(r: Recording): Map<string, number> {
  const out = new Map<string, number>(), end = endOf(r), idx = indexOf(r), first = frameAt(r, SETTLE), last = frameAt(r, end), home = new Map(r.blueprint.pieces.filter(still).map(p => [p.id, p])), { spent } = trapRead(r), broke = realBreak(r);
  for (const e of r.events) { if (e.tick > end) break; const id = rootId(e.id); if (home.has(id) && !out.has(id) && (e.type === 'split' || e.type === 'fracture' || e.type === 'burnt') && broke(e)) out.set(id, e.tick); }
  const loose = new Map<string, number>(); for (const e of r.events) if (e.tick <= end && e.tick > SETTLE && broke(e)) { const id = rootId(e.id); if (!loose.has(id)) loose.set(id, e.tick); }
  for (const id of home.keys()) { if (out.has(id) || (spent.has(id) && !loose.has(id))) continue; const slot = idx.slot.get(id); if (slot === undefined) continue; const a = placeAt(r, slot, first), b = placeAt(r, slot, last); if (a && b && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 0.6) out.set(id, loose.get(id) ?? end); }
  return out;
}

export function totals(r: Recording, gone = knockedDown(r)): Totals {
  const end = endOf(r), raid = people(r, 'raid'), home = people(r, 'home'), down = (list: BodyMeta[]) => list.filter(b => isDown(r, b.id, end)).length;
  const fled = new Set(r.events.filter(e => e.type === 'retreat' && e.tick <= end).map(e => e.id)), n = down(raid), came = new Set(raid.map(b => b.id)).size;
  return { raid: { all: r.scenario.village ? came : Math.max(came, raidCount(r.scenario).total), down: n, fled: raid.filter(b => fled.has(b.id) && !isDown(r, b.id, end)).length }, home: { all: home.length, down: down(home) }, castle: { all: r.blueprint.pieces.filter(still).length, gone: gone.size } };
}

/** How many stood on each side, about a hundred points along the siege. */
export function battle(r: Recording, chain = whyFell(r)): Battle {
  const from = Math.max(r.frames[0]?.tick ?? 0, SETTLE), end = Math.max(endOf(r), from + HZ), n = Math.min(100, Math.max(12, Math.round((end - from) / HZ))), ticks = Array.from({ length: n + 1 }, (_, i) => Math.round(from + (end - from) * i / n)), home = people(r, 'home');
  return { ticks, raid: ticks.map(t => raidersAt(r, t).filter(b => !b.animal).length), home: ticks.map(t => home.filter(b => alive(b, t) && !isDown(r, b.id, t)).length), marks: chain.map((step, i) => ({ no: i + 1, tick: step.tick, step })), late: from > SETTLE + HZ };
}

const PLURAL: Record<string, string> = { crossbow: 'Crossbows', pikeman: 'Pikemen', griffinKnight: 'Griffin knights', reliefCavalry: 'Relief knights', giantEagle: 'Giant eagles', caltrops: 'Caltrops', oil: 'Oil', rocks: 'Rock piles', logroll: 'Log rolls', moat: 'Moats' };
const FALLING = 'falling', ownSide = 'their-own';
const OTHER: Record<string, [string, string]> = { fled: ['Ran away', 'footman'], fall: ['Falls', 'fall'], fire: ['Fire', 'fire'], [FALLING]: ['Falling wood and stone', 'stone'], [ownSide]: ['Their own side', 'footman'] };
/** The name and the portrait of something that stopped raiders. */
export function stopper(k: string, one = false): { name: string; face: string } {
  const s = PLURAL[k] ?? ((Object.hasOwn(UNIT_SPEC, k) ? UNIT_SPEC[k as Fighter]?.name : isKind(k) ? SPEC[k].name : entryOf(k).name) || k);
  return { name: OTHER[k]?.[0] ?? (PLURAL[k] || one ? s : s.endsWith('man') ? s.replace(/man$/, 'men') : `${s}s`), face: OTHER[k]?.[1] ?? k };
}
/** What brought the raiders down, the best first. Everyone who carries a weapon is listed, also those who stopped nobody. */
export function stoppers(r: Recording): Bar[] {
  const end = endOf(r), raid = new Set(people(r, 'raid').map(b => b.id)), n = new Map<string, number>(), add = (k: string, by = 1) => n.set(k, (n.get(k) ?? 0) + by), seen = new Set<string>();
  for (const e of r.events) {
    if (e.tick > end) break; if (e.type !== 'down' || !raid.has(e.id) || seen.has(e.id)) continue; seen.add(e.id); const c = culprit(r, e.other);
    add(!c ? 'fall' : c.type === 'fire' ? 'fire' : c.side === 'raid' ? ownSide : isKind(c.type) && !isTrap(c.type) && SPEC[c.type].mat !== 'engine' ? FALLING : c.type);
  }
  const posted = new Map<string, number>(); for (const b of r.bodies) if (b && b.side !== 'raid' && !b.animal && b.type && b.type !== 'villager' && (b.kind === 'unit' || b.kind === 'engine')) posted.set(b.type, (posted.get(b.type) ?? 0) + 1);
  for (const p of r.blueprint.pieces) if (isTrap(p.kind)) posted.set(p.kind, (posted.get(p.kind) ?? 0) + 1);
  for (const k of posted.keys()) if (!n.has(k) && k !== 'mason') n.set(k, 0);
  const fled = totals(r, new Map()).raid.fled; if (fled) n.set('fled', fled);
  return [...n].map(([k, v]) => ({ key: k, ...stopper(k, (posted.get(k) ?? 1) === 1), n: v, also: posted.get(k) ? `${posted.get(k)} posted` : undefined, ...(['fled', 'fall', ownSide].includes(k) && { plain: true as const }) })).sort((a, b) => b.n - a.n || (posted.get(b.key) ?? 0) - (posted.get(a.key) ?? 0));
}

interface Harm { type: string; engine: boolean; felled: Set<string>; pieces: Set<string>; last: SimEvent }
/** What each kind of enemy did: the people it felled, and the pieces it broke itself. What fell after that has no name on it. */
function harms(r: Recording): Harm[] {
  const end = endOf(r), broke = realBreak(r), home = new Set(people(r, 'home').map(b => b.id)), mine = new Set(r.blueprint.pieces.map(p => p.id)), out = new Map<string, Harm>();
  for (const e of r.events) {
    if (e.tick > end) break; const felled = e.type === 'down' && home.has(e.id), piece = broke(e) && mine.has(rootId(e.id)); if (!felled && !piece) continue;
    const c = culprit(r, e.other); if (!c || c.side !== 'raid') continue; const k = `${c.type}:${c.engine}`, h = out.get(k) ?? { type: c.type, engine: c.engine, felled: new Set<string>(), pieces: new Set<string>(), last: e };
    (felled ? h.felled : h.pieces).add(rootId(e.id)); if (felled || !h.felled.size) h.last = e; out.set(k, h);
  }
  return [...out.values()].sort((a, b) => b.felled.size - a.felled.size || b.pieces.size - a.pieces.size);
}
/** What hurt you, the worst first. */
export const hurters = (r: Recording): Bar[] => harms(r).map(h => { const page = pageOf(h.type, h.engine), who = foeName(h.type, h.engine), many = r.bodies.filter(b => b?.side === 'raid' && b.type === h.type && (b.kind === 'engine') === h.engine).length; return { key: `${h.type}:${h.engine}`, name: many === 1 ? who.name : upper(who.many), face: h.type, n: h.felled.size, also: h.pieces.size ? `Broke ${some(h.pieces.size, 'piece')}` : undefined, page: FOE.has(page) ? page : undefined }; });

/** The yard from above, as it was when the siege ended. The bell is at the top. */
export function plan(r: Recording, gone = knockedDown(r)): Plan {
  const s = r.scenario, end = endOf(r), first = frameAt(r, SETTLE), pieces: Plan['pieces'] = [];
  for (const p of r.blueprint.pieces) { if (p.inactive || p.kind === 'moat') continue; const o = obb(p), flat = [0, 1, 2].filter(i => i !== up(o.ax)), [a, b] = flat, c = (sa: number, sb: number): [number, number] => [o.c[0] + o.ax[a][0] * o.h[a] * sa + o.ax[b][0] * o.h[b] * sb, o.c[2] + o.ax[a][2] * o.h[a] * sa + o.ax[b][2] * o.h[b] * sb]; pieces.push({ id: p.id, at: [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)], mat: isTrap(p.kind) ? 'trap' : SPEC[p.kind].mat === 'stone' ? 'stone' : 'wood', gone: gone.has(p.id) }); }
  const way = (b: BodyMeta, to: number) => { const out: [number, number][] = [], step = Math.max(HZ / 4, Math.round((to - b.born) / 60)); for (let t = b.born; t <= to; t += step) { if (!alive(b, t)) break; const p = placeAt(r, b.slot, frameAt(r, t)); if (!p) continue; const q = out.at(-1); if (!q || Math.hypot(q[0] - p[0], q[1] - p[2]) > 0.35) out.push([p[0], p[2]]); } return out; };
  const downs = new Map<string, SimEvent>(); for (const e of r.events) if (e.type === 'down' && e.tick <= end && !downs.has(e.id)) downs.set(e.id, e);
  const cap = r.result && !r.result.won ? r.events.findLast(e => e.type === 'captured' && e.tick <= end) : undefined, raid = people(r, 'raid'), took = raid.find(b => b.id === cap?.id);
  const ways = raid.filter(b => b !== took).map(b => way(b, Math.min(end, downs.get(b.id)?.tick ?? end))).filter(w => w.length > 1), taker = took && cap ? [...way(took, cap.tick), [s.bell[0], s.bell[2]] as [number, number]] : [];
  const fallen = [...raid, ...people(r, 'home')].flatMap(b => { const e = downs.get(b.id); return e ? [{ id: b.id, tick: e.tick, x: e.pos[0], z: e.pos[2], pos: e.pos, raid: b.side === 'raid', name: b.side === 'raid' ? foeName(b.type!, false).name : UNIT_SPEC[b.type as Fighter]?.name ?? 'Villager' }] : []; });
  const engines = r.bodies.flatMap(b => { if (b?.kind !== 'engine' || !b.type) return []; const p = placeAt(r, b.slot, Math.max(first, frameAt(r, Math.min(end, b.died - 1)))) ?? placeAt(r, b.slot, first); return p ? [{ id: b.id, type: b.type, x: p[0], z: p[2], raid: b.side === 'raid', wrecked: r.events.some(e => e.type === 'wrecked' && e.id === b.id && e.tick <= end) }] : []; });
  // The castle and the ground in front of it. The long road to it says little and would make everything small.
  const xs = [s.bell[0], ...pieces.flatMap(p => p.at.map(q => q[0])), ...fallen.map(f => f.x), ...taker.slice(-40).map(q => q[0])], zs = [s.bell[2], ...pieces.flatMap(p => p.at.map(q => q[1])), ...fallen.map(f => f.z)], front = Math.max(s.bell[2] + 8, ...pieces.flatMap(p => p.at.map(q => q[1])));
  const view = { x0: Math.max(s.yard.x0 - 4, Math.min(...xs)) - 1.5, x1: Math.min(s.yard.x1 + 4, Math.max(...xs)) + 1.5, z0: Math.max(s.yard.z0 - 2, Math.min(...zs)) - 1.5, z1: Math.min(front + 9, Math.max(front + 2, ...zs)) + 1.5 }, w = view.x1 - view.x0, h = view.z1 - view.z0;
  if (w < h * 0.9) { const more = (h * 0.9 - w) / 2; view.x0 -= more; view.x1 += more; }
  return { view, pieces, water: waterOf(s, r.blueprint.pieces), rock: s.terrain.filter(t => t.c[1] + t.h[1] > 1).map(t => ({ x0: t.c[0] - t.h[0], x1: t.c[0] + t.h[0], z0: t.c[2] - t.h[2], z1: t.c[2] + t.h[2] })), ways, taker, fallen, engines };
}
/** Which of its own axes points up most. */
const up = (ax: readonly V3[]) => [0, 1, 2].reduce((a, b) => Math.abs(ax[b][1]) > Math.abs(ax[a][1]) ? b : a, 0);

const seen = (e: SimEvent) => ({ tick: e.tick, id: e.id, pos: e.pos });
/** Three or fewer in words that read well: "your only guard", "both of your guards", "all 4 of your guards". */
const all = (n: number, one: string) => n === 1 ? `your only ${one}` : n === 2 ? `both of your ${one}s` : `all ${n} of your ${one}s`;
const pieceName = (r: Recording, id: string) => { const k = r.blueprint.pieces.find(p => p.id === rootId(id))?.kind; return k ? SPEC[k].name.toLowerCase() : 'piece'; };
/** The way in: a hole, a ladder or a ramp, or an open road. */
function wayIn(r: Recording, chain: Step[]): Lesson | null {
  const last = chain.at(-1), root = chain[0], find = (s: Step) => r.events.find(e => e.tick === s.tick && e.id === s.id && e.type === s.icon), of = (icon: string, head: string, text: string, at: Lesson['at']): Lesson => ({ key: 'in', icon, head, text, at, weight: 100 }); if (!last) return null;
  const crossed = chain.findIndex(s => s.icon === 'breach');
  if (crossed > 0) {
    const first = find(root); if (first && trapRead(r).cause(first) === 'early') return null; // the trap has a lesson of its own
    const who = [root, chain[crossed - 1]].map(s => culprit(r, find(s)?.other)).find(c => c?.side === 'raid' || c?.type === 'fire'), open = chain[crossed].tick - root.tick, piece = pieceName(r, root.id), tie = first?.type === 'release' ? joinKind(r, first) : undefined;
    const then = open < HZ * 1.5 ? 'They were through at once.' : `They were through ${span(open)} later.`, by = who?.side === 'raid' ? upper(an(foeName(who.type, who.engine).name)) : null;
    if (first?.type === 'burnt' || who?.type === 'fire') return of('fire', 'Use stone where it burnt', `${upper(an(piece))} burnt through at ${secs(root.tick)}. ${then}`, root);
    if (by && who!.type === 'ram') return of('ram', 'Meet the ram with stone', `It broke ${an(piece)} at ${secs(root.tick)}. ${then}`, root);
    if (by && !who!.engine && isWood(r.blueprint.pieces.find(p => p.id === rootId(root.id))?.kind)) return of('stone', 'Use stone where they cut through', `${by} broke ${an(piece)} at ${secs(root.tick)}. ${then}`, root);
    if (by) return of('broken', 'Put a second wall behind this gap', `${by} broke ${an(piece)} at ${secs(root.tick)}. ${then}`, root);
    return tie === 'rope' ? of('fasten', 'Use iron where this rope gave way', `The rope on ${an(piece)} broke at ${secs(root.tick)}. ${then}`, root) : of('broken', 'Put a second wall behind this gap', `${upper(an(piece))} ${first?.type === 'release' ? 'came loose' : 'broke'} at ${secs(root.tick)}. ${then}`, root);
  }
  const climb = chain.find(s => s.icon === 'climb');
  if (climb) { const raised = chain.find(s => s.icon === 'ladder-up' || s.icon === 'docked') ?? climb; return raised.icon === 'docked' ? of('tower', 'Guard the wall where the ramp lands', `The ramp came down at ${secs(raised.tick)}, and they walked over it.`, raised) : of('ladder', 'Keep a guard on top of this wall', `Their ladder went up at ${secs(raised.tick)}. A guard up there can push it off.`, raised); }
  const road = chain.find(s => s.icon === 'reroute'); if (road) return of('gate', 'Close the way to the bell', 'They walked in. No wall, gate or trap stood in the way.', road);
  const bell = chain.find(s => s.icon === 'bell-fell' || s.icon === 'bell-detached');
  if (bell) { const c = culprit(r, find(root)?.other); return of('bell', 'Shield the frame that holds the bell', `The bell came down at ${secs(bell.tick)}.${c?.side === 'raid' ? ` ${upper(an(foeName(c.type, c.engine).name))} started it.` : c?.type === 'fire' || root.icon === 'burnt' ? ' Fire started it.' : ''}`, root); }
  return of('target', 'What was missing', `${(r.result?.reason ?? last.text).replace(/\.$/, '')}.`, last);
}
/** Who stood by the bell when somebody reached for it. */
function atBell(r: Recording): Lesson | null {
  const lost = !!r.result && !r.result.won, end = endOf(r), cap = lost ? r.events.findLast(e => e.type === 'captured' && e.tick <= end) : undefined; if (lost && !cap) return null;
  const start = r.events.findLast(e => e.type === 'capture-start' && e.tick <= end && (!cap || e.id === cap.id)); if (!start) return null;
  const b = r.bodies.find(x => x?.id === start.id), who = b?.type ? foeName(b.type, false).name.toLowerCase() : 'raider', fighters = people(r, 'home').filter(x => x.type && !isBow(x.type) && x.type !== 'mason' && x.type !== 'villager'), word = fighters.every(x => x.type === 'guard') ? 'guard' : 'fighter';
  const fi = frameAt(r, start.tick), far = (x: BodyMeta) => { const p = placeAt(r, x.slot, fi); return p ? Math.hypot(p[0] - start.pos[0], p[2] - start.pos[2]) : Infinity; }, up = fighters.filter(x => alive(x, start.tick) && !isDown(r, x.id, start.tick)).map(far).sort((a, c) => a - c), by = up.filter(d => d < 4).length;
  const of = (weight: number, head: string, text: string): Lesson => ({ key: 'bell', icon: 'guard', head, text, at: seen(start), weight });
  if (!lost) return of(90, by ? 'Put one more guard at the bell' : 'Post a guard at the bell', `It was close. ${upper(an(who))} had hands on the bell at ${secs(start.tick)}.`);
  if (!fighters.length) return of(90, 'Post a guard at the bell', `You had no guards. The ${who} took the bell with nobody in the way.`);
  if (!up.length) return of(80, 'Keep a guard back at the bell', `${upper(all(fighters.length, word))} ${fighters.length === 1 ? 'was' : 'were'} down before the ${who} got there.`);
  if (!by) return of(85, 'Post a guard at the bell', `Your nearest ${word} was ${Math.round(up[0])} metres away when the ${who} got there.`);
  return of(62, 'Put more guards at the bell', `${some(Math.max(1, raidersAt(r, start.tick).filter(x => far(x) < 5).length), 'raider')} reached it, against ${some(by, word)}.`);
}
/** The kind of enemy that did the most harm, and its page. */
function worst(r: Recording, t: Totals): Lesson | null {
  const h = harms(r).sort((a, b) => b.felled.size + b.pieces.size / 3 - a.felled.size - a.pieces.size / 3)[0]; if (!h || h.felled.size + h.pieces.size / 3 < 2) return null;
  const end = endOf(r), page = pageOf(h.type, h.engine), who = foeName(h.type, h.engine), list = r.bodies.filter(b => b?.side === 'raid' && b.type === h.type && (b.kind === 'engine') === h.engine), stopped = list.filter(b => h.engine ? r.events.some(e => e.type === 'wrecked' && e.id === b.id && e.tick <= end) : isDown(r, b.id, end)).length, one = list.length === 1;
  const did = h.felled.size >= 2 ? `felled ${h.felled.size === t.home.all ? `all ${h.felled.size} of your people` : `${h.felled.size} of your ${t.home.all} people`}` : `broke ${some(h.pieces.size, 'piece')} of your castle`, name = who[one ? 'name' : 'many'].toLowerCase();
  const then = one ? (stopped ? 'You stopped it, but late.' : 'Nobody stopped it.') : stopped === list.length ? 'You stopped them, but late.' : `You ${h.engine ? 'wrecked' : 'stopped'} ${stopped ? `${stopped} of ${list.length}` : `none of the ${list.length}`}.`;
  return { key: 'worst', icon: h.type, head: `Stop ${h.engine ? 'their' : 'the'} ${name} sooner`, text: `${one ? 'It' : 'They'} ${did}. ${then}`, ...(FOE.has(page) ? { page } : { at: seen(h.last) }), weight: 40 + 60 * Math.min(1, h.felled.size / Math.max(1, t.home.all)) };
}
/** Credits that did not fight. */
function purse(r: Recording): Lesson | null {
  if (r.scenario.village || r.scenario.id === 'sandbox') return null; const s = r.scenario, left = Math.floor(s.supply ? creditsAt(r, endOf(r)) : s.budget ? s.budget - cost(r.blueprint) : 0), can = s.units ?? ['archer', 'guard', 'mason'], k = (['guard', 'archer'] as const).find(u => can.includes(u)), price = k ? UNIT_SPEC[k].cost : 20;
  if (left < price * 2) return null; const n = Math.min(Math.floor(left / price), (s.crew ?? 40) - r.blueprint.units.length);
  return { key: 'purse', icon: 'coin', head: `Spend your last ${left} credits`, text: k && n > 1 ? `They would have paid for ${n} more ${k}s.` : s.id === 'survival' ? 'Your castle had no room for more people. Build more of it and they fit.' : 'Put them into walls, traps or engines.', weight: 50 + Math.min(45, left / 3) };
}
/** Archers with a whole siege and not one arrow. */
function idle(r: Recording): Lesson | null {
  const end = endOf(r), shot = new Set(r.shots.map(s => s.by)), bows = people(r, 'home').filter(b => isBow(b.type) && b.born <= SETTLE), quiet = bows.filter(b => !shot.has(b.id) && !r.before?.[b.id]?.shots && (!isDown(r, b.id, SETTLE + 20 * HZ)) && end > SETTLE + 20 * HZ); if (!quiet.length) return null;
  const b = quiet[0], tick = Math.max(SETTLE, (r.events.find(e => e.type === 'down' && e.id === b.id)?.tick ?? end) - 2 * HZ), pos = placeAt(r, b.slot, frameAt(r, tick)); return { key: 'idle', icon: 'archer', head: quiet.length === 1 ? 'Move the archer who never shot' : 'Move the archers who never shot', text: `${quiet.length === bows.length ? upper(all(bows.length, 'archer')) : `${quiet.length} of your ${bows.length} archers`} loosed no arrow. Give them a clear view of the road.`, at: pos ? { tick: tick + 30, id: b.id, pos } : undefined, weight: 45 + 40 * quiet.length / bows.length };
}
/** A trap that let its load go before anybody was under it. */
function early(r: Recording): Lesson | null {
  const run = trapRead(r).runs.find(t => t.state === 'early'), e = run?.at; if (!e || e.tick > endOf(r)) return null; const by = culprit(r, e.other), foe = by?.side === 'raid' ? foeName(by.type, by.engine).name.toLowerCase() : e.type === 'burnt' || by?.type === 'fire' ? 'fire' : null, rope = e.type === 'release';
  const at = e.tick <= SETTLE ? 'before the raid even began' : `at ${secs(e.tick)}, before anybody set it off`;
  return { key: 'early', icon: rope ? 'fasten' : 'broken', head: foe ? 'Keep this trap out of harm' : 'Hang this trap more firmly', text: `${foe ? `${foe === 'fire' ? 'Fire' : upper(an(foe))} brought it down` : rope ? `${joinKind(r, e) === 'rope' ? 'A rope' : 'A fastening'} on it gave way` : `Its ${pieceName(r, e.id)} broke`} ${at}.`, at: seen(e), weight: r.result && !r.result.won ? 95 : 72 };
}
/** Traps nobody walked into. */
function cold(r: Recording): Lesson | null {
  const end = endOf(r), traps = r.blueprint.pieces.filter(p => isTrap(p.kind) && !p.gear && p.kind !== 'moat'), hit = new Set<string>(); if (!traps.length) return null;
  for (const e of r.events) { if (e.tick > end) break; if (e.type === 'trap' || e.rack) hit.add(rootId(e.id)); if (e.other) hit.add(rootId(e.other)); }
  const idle = traps.filter(p => !hit.has(p.id)); if (!idle.length) return null; const p = idle[0];
  return { key: 'traps', icon: p.kind, head: idle.length === 1 ? 'Move this trap onto their path' : 'Move your traps onto their path', text: `${idle.length === traps.length ? upper(all(traps.length, 'trap')) : `${idle.length} of your ${traps.length} traps`} caught nobody. The map shows the way they came.`, at: { tick: Math.min(end, SETTLE + 60), id: p.id, pos: [p.x, p.y, p.z] }, weight: 55 };
}
/** Bows that fell silent. */
function dry(r: Recording): Lesson | null {
  const end = endOf(r), out = r.events.filter(e => e.type === 'order' && e.tick <= end && / out · need /.test(e.observed)); if (!out.length) return null; const n = new Set(out.map(e => e.id)).size, e = out[0];
  return { key: 'ammo', icon: 'coin', head: 'Keep some credits back for ammo', text: `${n === 1 ? 'Somebody' : `${n} of your people`} ran out at ${secs(e.tick)}, with nothing left to buy more.`, at: seen(e), weight: 75 };
}
function mend(r: Recording, t: Totals): Lesson | null {
  const can = r.scenario.units ?? ['archer', 'guard', 'mason']; if (t.castle.gone < 3 || !can.includes('mason') || r.blueprint.units.some(u => u.kind === 'mason')) return null;
  return { key: 'mason', icon: 'mason', head: 'Bring a mason', text: `${t.castle.gone} pieces came down and nobody was there to brace the wall or fill the gaps.`, weight: 42 };
}
/** What to change, the most telling first and never more than three. After a loss the first one always has a moment to look at. */
export function lessons(r: Recording, t = totals(r), chain = whyFell(r)): Lesson[] {
  const lost = !!r.result && !r.result.won, list = [lost ? wayIn(r, chain) : null, atBell(r), worst(r, t), dry(r), lost ? purse(r) : null, idle(r), early(r), cold(r), mend(r, t)];
  return list.filter(l => !!l).sort((a, b) => b.weight - a.weight).slice(0, 3);
}

export interface Debrief { totals: Totals; lessons: Lesson[]; battle: Battle; stoppers: Bar[]; hurters: Bar[]; plan: Plan }
const done = new WeakMap<Recording, { head: number; d: Debrief }>();
export function debrief(r: Recording): Debrief {
  const was = done.get(r), head = endOf(r) + r.events.length; if (was?.head === head) return was.d; const gone = knockedDown(r), t = totals(r, gone), chain = whyFell(r);
  const d = { totals: t, lessons: lessons(r, t, chain), battle: battle(r, chain), stoppers: stoppers(r), hurters: hurters(r), plan: plan(r, gone) }; done.set(r, { head, d }); return d;
}
