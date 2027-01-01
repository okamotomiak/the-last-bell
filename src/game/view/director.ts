// The movie camera. It looks for what is most worth seeing in a recording and films it, one shot after another.
// It reads only the recording, so a live siege and a replay are filmed alike. A replay also knows what is coming, so there the
// camera is in place before it happens. Nothing here touches the simulation or three.js.
import type { V3 } from '../../sim/model.ts';
import { clamp, hash } from '../../sim/math.ts';
import { at as flies } from '../../sim/shots.ts';
import { HZ, SETTLE, type BodyMeta, type EvType, type SimEvent } from '../../sim/tune.ts';
import { POSE, alive, capLeader, frameAt, headTick, indexOf, pose, since, terrainAt, type Recording } from '../recording.ts';
import { isDown } from '../story.ts';
import { slowAt } from './response.ts';

export interface Picture { eye: V3; look: V3; fov: number }
type Kind = 'wide' | 'above' | 'arrive' | 'depart' | 'duel' | 'beast' | 'march' | 'archer' | 'engine' | 'break' | 'bell' | 'fall' | 'ride';
/** Somewhere worth looking at. slots: the people and engines it is about. */
export interface Spot { kind: Kind; p: V3; w: number; slots: number[]; size: number; heading?: number }

const { sin, cos, max, min, hypot, atan2, PI } = Math, buf = new Float32Array(POSE), wrap = (a: number) => atan2(sin(a), cos(a)), ease = (x: number) => x * x * (3 - 2 * x), mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** How much more there is to see in one of these than in a man. */
const GRAND: Record<string, number> = { golem: 3, dornak: 3, siegeGiant: 3, wyvern: 2.6, troll: 2.4, zombear: 2.2, giantEagle: 2, griffin: 1.8, reliefCavalry: 1.8, warhorse: 1.5, captain: 1.7, blackKnight: 1.7, knight: 1.5, griffinKnight: 1.8, vanguard: 2, demolitionist: 2, mountainMage: 2.2, necromancer: 1.6, warg: 1.4, harpy: 1.4 };
const grand = (b?: BodyMeta) => b?.animal === 'bear' ? 2 : GRAND[b?.type ?? ''] ?? 1;
/** What a death, or a break, is worth. */
export const LOSS: Record<string, number> = { golem: 9, dornak: 9, siegeGiant: 9, wyvern: 8, troll: 7, zombear: 7, captain: 7, giantEagle: 6, necromancer: 6, griffinKnight: 5, vanguard: 5, demolitionist: 5, mountainMage: 5, reliefCavalry: 5, blackKnight: 5, knight: 4 };
const EVENTS: Partial<Record<EvType, [Kind, number]>> = {
  'bell-fell': ['bell', 10], captured: ['bell', 9], 'bell-detached': ['bell', 8], 'capture-start': ['bell', 5], breach: ['break', 6], blast: ['break', 8], docked: ['engine', 5], wrecked: ['break', 6], part: ['break', 3], slam: ['beast', 3.5], bellow: ['beast', 2.5], grab: ['beast', 3],
  'ladder-up': ['march', 2.5], climb: ['march', 2], fired: ['engine', 2.5], split: ['break', 3], fracture: ['break', 3], release: ['break', 1], impact: ['break', 1.5], trap: ['break', 3], drop: ['archer', 2], splash: ['break', 1.5], ignite: ['break', 1.5], hurt: ['duel', .5], down: ['fall', 2], sally: ['march', 3], chop: ['engine', .4],
};
const heft = (r: Recording, e: SimEvent) => e.type === 'down' ? LOSS[r.bodies[indexOf(r).slot.get(e.id) ?? -1]?.type ?? ''] ?? 2 : e.masonry?.fallen ? 8 : EVENTS[e.type]?.[1] ?? 0;
const tallOf = (b: BodyMeta) => b.kind === 'unit' ? (b.dims[0] + b.dims[1]) * 2 : max(1.2, b.dims[1]);

/** Everything going on around a tick, the most interesting first. until: how far ahead may be looked. */
export function spotsAt(r: Recording, tick: number, until: number): Spot[] {
  const ix = indexOf(r), fi = frameAt(r, tick), raw: Spot[] = [], place = (slot: number): V3 | null => slot >= 0 && r.bodies[slot] && alive(r.bodies[slot], tick) && pose(r, slot, tick, fi, buf) ? [buf[0], buf[1], buf[2]] : null;
  const folk = (id?: string) => { const k = id === undefined ? undefined : ix.liveSlot(id, tick), b = k === undefined ? undefined : r.bodies[k]; return b && (b.kind === 'unit' || b.kind === 'engine') ? [k!] : []; };
  const add = (kind: Kind, p: V3, w: number, slots: number[], heading?: number) => { if (w > .05) raw.push({ kind, p, w, slots, heading, size: slots.reduce((n, s) => max(n, tallOf(r.bodies[s])), 1.7) }); };
  const near = (t: number) => t >= tick ? 1 - .35 * (t - tick) / max(1, until - tick) : 1 - (tick - t) / 60;
  for (let i = since(r.events, tick - 50); i < r.events.length && r.events[i].tick <= until; i++) { const e = r.events[i], k = EVENTS[e.type]; if (k) add(k[0], e.pos, heft(r, e) * near(e.tick), [...folk(e.id), ...folk(e.other)]); }
  const blows = ix.exchanges; for (let i = since(blows, tick - 50); i < blows.length && blows[i].tick <= until; i++) {
    const e = blows[i], a = r.bodies[e.from], b = r.bodies[e.to]; if (!a || !b) continue; const big = max(grand(a), grand(b));
    add(big > 1.9 ? 'beast' : 'duel', e.pos, (e.result === 'windup' ? .8 : 1.5) * big * (e.bear ? 1.4 : 1) * near(e.tick), [e.from, e.to].filter(s => alive(r.bodies[s], tick)));
  }
  for (let i = r.aims.length - 1; i >= 0 && r.aims[i].tick > tick - 900; i--) { const a = r.aims[i]; if (a.tick > tick || a.fireAt < tick - 15 || a.fireAt > max(until, tick + 60)) continue; const s = folk(a.id), p = s.length ? place(s[0]) : null; if (p) add('engine', p, 3.2, s, atan2(a.target[0] - p[0], a.target[2] - p[2])); }
  const shots = ix.shotList; for (let i = shots.length - 1; i >= 0 && shots[i].born > tick - 45; i--) { const x = shots[i], s = x.born <= until ? folk(x.by) : [], p = s.length ? place(s[0]) : null; if (p) add('archer', p, .8, s, atan2(x.vel[0], x.vel[2])); }
  const cap = capLeader(r, tick); if (cap) add('bell', r.scenario.bell, 6, folk(cap.id));
  const back = frameAt(r, tick - 20); for (const b of r.bodies) {
    if (b?.kind !== 'unit' || !alive(b, tick) || isDown(r, b.id, tick)) continue; const p = place(b.slot); if (!p) continue; const from = b.born <= tick - 20 && pose(r, b.slot, tick - 20, back, buf) ? [buf[0], buf[2]] : [p[0], p[2]], dx = p[0] - from[0], dz = p[2] - from[1], pace = hypot(dx, dz) * 3, g = grand(b);
    if (pace > .5) add(g > 1.9 ? 'beast' : 'march', p, (b.side === 'raid' ? .3 : .22) * g ** 1.6 * min(1.5, pace), [b.slot], atan2(dx, dz)); else if (g > 1.9) add('beast', p, .4 * g, [b.slot]); else if (pose(r, b.slot, tick, fi, buf)) add('archer', p, .34, [b.slot], atan2(2 * (buf[3] * buf[5] + buf[6] * buf[4]), 1 - 2 * (buf[3] ** 2 + buf[4] ** 2))); // somebody waiting: a face between two fights
  }
  raw.sort((a, b) => b.w - a.w); const out: Spot[] = [];
  for (const s of raw) {
    const o = out.find(q => hypot(q.p[0] - s.p[0], q.p[1] - s.p[1], q.p[2] - s.p[2]) < 2.6 + q.size * .4); if (!o) { if (out.length < 24) out.push({ ...s, slots: [...new Set(s.slots)] }); continue; }
    o.w += s.w * .4; o.size = max(o.size, s.size); if (o.heading === undefined && s.kind === o.kind) o.heading = s.heading; for (const k of s.slots) if (o.slots.length < 4 && !o.slots.includes(k)) o.slots.push(k);
  }
  return out.sort((a, b) => b.w - a.w);
}

/** Where the most people are at each other's throats, seen from above: the middle of them, how many, and how far they reach. */
export function thickest(r: Recording, tick: number): { p: V3; n: number; far: number } | null {
  const fi = frameAt(r, tick), folk: [number, number, number, boolean][] = []; let best: [number, number][] = [], most = 0, y = 0;
  for (const b of r.bodies) if (b?.kind === 'unit' && alive(b, tick) && !isDown(r, b.id, tick) && pose(r, b.slot, tick, fi, buf)) folk.push([buf[0], buf[1], buf[2], b.side === 'raid']);
  for (const [x, h, z] of folk) { const near = folk.filter(q => hypot(q[0] - x, q[2] - z) < 6.5), raid = near.filter(q => q[3]).length, n = min(raid, near.length - raid) * 2 + near.length * .5; if (n > most) { most = n; best = near.map(q => [q[0], q[2]]); y = h; } }
  if (best.length < 5) return null; const cx = best.reduce((a, q) => a + q[0], 0) / best.length, cz = best.reduce((a, q) => a + q[1], 0) / best.length;
  return { p: [cx, max(0, y - .9), cz], n: most, far: max(3, ...best.map(q => hypot(q[0] - cx, q[1] - cz))) };
}

// ---- what stands in the way ----
export interface Block { c: V3; h: V3 }
const SOLID = new Set(['log', 'board', 'stone', 'wedge', 'engine', 'building', 'gate', 'bridge', 'stairs']);
/** Rock, castle and engines as upright boxes. Good enough to choose a place for a camera. */
export function blocksAt(r: Recording, tick: number): Block[] {
  const fi = frameAt(r, tick), out: Block[] = terrainAt(r, tick).map(b => ({ c: b.c, h: b.h })), { bell, ring } = r.scenario;
  // the flagpoles on both sides of the bell, and the little house it hangs in
  if (!r.scenario.convoy) for (const x of [-1, 1]) out.push({ c: [bell[0] + x * (ring + .55), bell[1] + 1.8, bell[2] - ring - .1], h: [.12, 1.8, .12] }); out.push({ c: [bell[0], bell[1] + 1.4, bell[2]], h: [.6, 1.4, .6] });
  for (const b of r.bodies) {
    if (!b || !SOLID.has(b.kind) || !alive(b, tick) || !pose(r, b.slot, tick, fi, buf)) continue; const [x, y, z, w] = [buf[3], buf[4], buf[5], buf[6]], d = b.dims, h = b.kind === 'log' ? [d[0], d[1] / 2, d[0]] : [d[0] / 2, d[1] / 2, d[2] / 2]; if (max(h[0], h[1], h[2]) < .15) continue;
    if (b.kind === 'gate') { // the frame round a gate is much taller than its door, with a beam and a winch across it
      const ax = Math.abs(1 - 2 * (y * y + z * z)), az = Math.abs(2 * (x * z - w * y)), foot = (r.blueprint.pieces.find(p => p.id === b.id)?.y ?? buf[1]) - d[1] / 2; out.push({ c: [buf[0], foot + 4.27, buf[2]], h: [1.31 * ax + .23 * az, .6, 1.31 * az + .23 * ax] });
      for (const s of [-1.14, 1.14]) out.push({ c: [buf[0] + s * (1 - 2 * (y * y + z * z)), foot + 2.3, buf[2] + s * 2 * (x * z - w * y)], h: [.12 + .15 * az, 2.3, .12 + .15 * ax] });
    }
    const m = [[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)], [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)], [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]];
    out.push({ c: [buf[0], buf[1], buf[2]], h: m.map(q => Math.abs(q[0]) * h[0] + Math.abs(q[1]) * h[1] + Math.abs(q[2]) * h[2]) as V3 });
  }
  return out;
}
/** How far along the way from a to b the first of them is met, 0 to 1. Nothing in the way gives 1. */
export function clearTo(a: V3, b: V3, blocks: Block[], pad = .1) {
  let first = 1; for (const q of blocks) {
    let t0 = 0, t1 = first; for (let k = 0; k < 3 && t0 <= t1; k++) { const d = b[k] - a[k], lo = q.c[k] - q.h[k] - pad - a[k], hi = q.c[k] + q.h[k] + pad - a[k]; if (Math.abs(d) < 1e-6) { if (lo > 0 || hi < 0) t1 = -1; } else { t0 = max(t0, min(lo / d, hi / d)); t1 = min(t1, max(lo / d, hi / d)); } }
    if (t0 <= t1 && t0 > 0) first = t0; // from inside one it can look out
  }
  return first;
}
const within = (p: V3, blocks: Block[], pad: number) => blocks.some(b => Math.abs(p[0] - b.c[0]) < b.h[0] + pad && Math.abs(p[1] - b.c[1]) < b.h[1] + pad && Math.abs(p[2] - b.c[2]) < b.h[2] + pad);

// ---- riding along with a shot ----
/** One arrow, bolt or stone from the hand or the engine until it hits. */
export interface Ride { from: number; to: number; w: number; slot?: number; shot?: number; by: string; hit: string | null; /** how far beside and above it the camera flies */ off?: [number, number] }
const known = new WeakMap<Recording, { n: number; rides: Ride[]; moments: Moment[] }>();
function study(r: Recording) {
  const old = known.get(r); if (old && old.n === r.events.length) return old; const ix = indexOf(r), rides: Ride[] = [], moments: Moment[] = [];
  for (const s of ix.shotList) if (Number.isFinite(s.end) && s.hit && s.end - s.born > 14 && s.what !== 'hook') { const died = ix.down.get(s.hit); if (died !== undefined && Math.abs(died - s.end) < 10) rides.push({ from: s.born, to: s.end, w: 3 + (LOSS[r.bodies[ix.slot.get(s.hit) ?? -1]?.type ?? ''] ?? 1), shot: s.id, by: s.by, hit: s.hit }); }
  for (const b of r.bodies) if (b && b.parent && b.born > SETTLE && (b.kind === 'boulder' || b.kind === 'bolt') && !b.parent.startsWith('boulder')) {
    const touch = r.events[r.events.findIndex((e, i) => i >= since(r.events, b.born + 12) && (e.other === b.id || e.id === b.id))]?.tick ?? Infinity, to = min(touch, ix.thumps.find(t => t.slot === b.slot)?.tick ?? Infinity, b.died); if (!Number.isFinite(to) || to - b.born < 24 || to - b.born > 6 * HZ) continue;
    let w = 2; for (let i = since(r.events, to - 2); i < r.events.length && r.events[i].tick < to + 40; i++) { const e = r.events[i], q = ix.slot.has(b.id) && e.other === b.id; if (q) w += min(4, heft(r, e)); } if (w > 3) rides.push({ from: b.born, to, w: min(9, w), slot: b.slot, by: b.parent, hit: null });
  }
  rides.sort((a, b) => a.from - b.from);
  for (const t of ix.falls) { const e = r.events[since(r.events, t)]; if (e) moments.push({ tick: t, w: 8, p: e.pos, slots: [], big: true }); }
  for (const e of r.events) { const w = heft(r, e); if (w < 2 || e.tick < SETTLE) continue; const slots = [e.id, e.other].flatMap(id => { const k = id === undefined ? undefined : ix.slot.get(id); return k !== undefined && r.bodies[k].kind === 'unit' ? [k] : []; }); moments.push({ tick: e.tick, w, p: e.pos, slots, big: w >= 7 && (e.type === 'down' || e.type === 'bell-fell' || e.type === 'blast' || !!e.masonry?.fallen), fell: e.type === 'down' }); }
  for (const e of ix.exchanges) if (e.bear && e.result === 'hit' || e.result === 'hit' && max(grand(r.bodies[e.from]), grand(r.bodies[e.to])) > 1.9) moments.push({ tick: e.tick, w: 3, p: e.pos, slots: [e.from, e.to], big: false });
  moments.sort((a, b) => a.tick - b.tick); const out = { n: r.events.length, rides, moments }; known.set(r, out); return out;
}
/** Whether something that deserves a beat of the drum happens between these ticks: a wall, an engine or a great beast falls, or the bell is seized. */
export const struck = (r: Recording, from: number, to: number) => { const { moments } = study(r); for (let i = since(moments, from + 1); i < moments.length && moments[i].tick <= to; i++) if (moments[i].w >= 5) return true; return false; };
/** Shots that are worth riding along with. Only a recording that has gone far enough knows where one ends. */
export const ridesOf = (r: Recording) => study(r).rides;
/** How long the camera stays to watch what a shot did, in ticks. */
const LINGER = Math.round(1.1 * HZ);
/** Where the camera is on a ride. It looks over the shoulder of whoever shoots, catches up until it flies just behind, hangs back before the end, further from somebody great, and watches it strike. */
export function rideAt(r: Recording, ride: Ride, tick: number, out: Picture): boolean {
  const s = ride.shot === undefined ? undefined : indexOf(r).shots.get(ride.shot), big = !s, d = ride.slot === undefined ? 0 : r.bodies[ride.slot].dims[0], back = big ? 2.6 + d * 2 : 1.5, whole = (id: string | null) => { const b = id === null ? undefined : r.bodies[indexOf(r).slot.get(id) ?? -1]; return b?.kind === 'unit' ? tallOf(b) : 1.7; }, stop = big ? 5.5 : 1.3 + whole(ride.hit) * .95, hands = big ? 0 : .3 + whole(ride.by) * .5;
  const where = (t: number): V3 | null => { t = clamp(t, ride.from, ride.to); if (s) return flies(s, (t - s.born) / HZ); return pose(r, ride.slot!, t, frameAt(r, t), buf) ? [buf[0], buf[1], buf[2]] : null; };
  const p = where(tick), end = where(ride.to), a = where(min(tick, ride.to - 4) - 2), b = where(min(tick, ride.to - 4) + 3); if (!p || !end || !a || !b) return false;
  let v: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const n = hypot(...v) || 1; v = [v[0] / n, v[1] / n, v[2] / n]; const flat = hypot(v[0], v[2]) || 1, left = hypot(end[0] - p[0], end[1] - p[1], end[2] - p[2]), gone = clamp((tick - ride.from) / (ride.to - ride.from), 0, 1), lag = max(back + hands * (1 - ease(min(1, gone / .6))), stop - left), [side, up] = ride.off ?? (big ? [.9, .9] : [.8, .4]);
  for (let k = 0; k < 3; k++) out.eye[k] = p[k] - v[k] * lag; out.eye[0] += v[2] / flat * side; out.eye[2] -= v[0] / flat * side; out.eye[1] = max(out.eye[1] + up, .5);
  for (let k = 0; k < 3; k++) out.look[k] = mix(p[k] + v[k] * 3, end[k], clamp(1 - left / 8, 0, 1)); out.fov = big ? 50 : 46; return true;
}

/** Everybody at a tick, as a camera has to keep clear of them: the middle, how high they reach from there and how far to the side, with their arms and wings. Whoever lies takes up more ground and less air. */
interface Bulk { x: number; z: number; foot: number; top: number; wide: number; slot: number }
function crowd(r: Recording, tick: number): Bulk[] {
  const fi = frameAt(r, tick), out: Bulk[] = [];
  for (const b of r.bodies) if (b?.kind === 'unit' && alive(b, tick) && pose(r, b.slot, tick, fi, buf)) { const tall = tallOf(b), foot = buf[1] - tall / 2, down = isDown(r, b.id, tick); out.push({ x: buf[0], z: buf[2], foot, top: foot + (down ? b.dims[0] * 2.2 : tall), wide: max(b.dims[0], down ? tall * .4 : tall * (WINGED.has(b.type ?? '') ? .75 : .12)), slot: b.slot }); }
  return out;
}
/** How far a point is from the outside of somebody, 0 inside. */
const apart = (p: V3, q: Bulk) => hypot(max(0, hypot(p[0] - q.x, p[2] - q.z) - q.wide), max(0, q.foot - p[1], p[1] - q.top));
/** How near the lens may come to anybody. A little closer and they are left out of the picture, see atLens. */
export const ROOM = .55;
/** Finds a line for the camera that nothing and nobody stands in, most of all where it strikes. Without one there is no ride. */
export function clearRide(r: Recording, ride: Ride, ground: (x: number, z: number) => number): Ride | null {
  if (ride.off) return ride; const big = ride.shot === undefined, k = big ? 1 : .5, p: Picture = { eye: [0, 0, 0], look: [0, 0, 0], fov: 40 }, start = blocksAt(r, ride.from), late = blocksAt(r, ride.to), hit = ride.hit === null ? -1 : indexOf(r).slot.get(ride.hit) ?? -1, by = indexOf(r).slot.get(ride.by) ?? -1; let best: Ride | null = null, low = 1.2;
  const last = min(ride.to + LINGER, headTick(r) - 1), steps: { t: number; u: number; folk: Bulk[] }[] = []; for (let t = ride.from; t < ride.to; t += max(1, (ride.to - ride.from) / 40)) steps.push({ t, u: (t - ride.from) / (ride.to - ride.from), folk: crowd(r, t) }); for (let t = ride.to; t <= last; t += 6) steps.push({ t, u: 1, folk: crowd(r, t) });
  search: for (const [side, up] of [[1.6, .8], [-1.6, .8], [1.6, 1.8], [-1.6, 1.8], [2.8, .8], [-2.8, .8], [1, .6], [-1, .6], [0, 2], [2.6, .4], [-2.6, .4], [2.6, 2.8], [-2.6, 2.8], [0, 3.4], [4, 2], [-4, 2]]) {
    const q: Ride = { ...ride, off: [side * k, up * k] }; let bad = Math.abs(side) * .1 + up * .1 + (side ? 0 : .15); // a little from the side one sees it go in
    for (const { t, folk } of steps) { if (!rideAt(r, q, t, p)) return null; for (const f of folk) if (apart(p.eye, f) < ROOM) continue search; }
    for (const u of [.35, .6, .8, .92, 1]) { if (!rideAt(r, q, ride.from + (ride.to - ride.from) * u, p)) return null; const at = u < .8 ? start : late, seen = clearTo(p.look, p.eye, at, .02); if (within(p.eye, at, .25) || p.eye[1] < ground(p.eye[0], p.eye[2]) + .2) bad += u < .8 ? .7 : 2; if (seen < .97 && (u === 1 ? seen > .08 : seen > .5)) bad += u < .8 ? .4 : 1.5; }
    // at the end p is where it strikes: a back in front of that is no picture
    for (const f of steps.find(x => x.u === 1)!.folk) { if (f.slot === hit || f.slot === by) continue; const dx = p.look[0] - p.eye[0], dz = p.look[2] - p.eye[2], n = dx * dx + dz * dz || 1, m = clamp(((f.x - p.eye[0]) * dx + (f.z - p.eye[2]) * dz) / n, 0, .85), y = mix(p.eye[1], p.look[1], m); if (hypot(p.eye[0] + dx * m - f.x, p.eye[2] + dz * m - f.z) < f.wide + .05 && y > f.foot && y < f.top) bad += .6; }
    if (bad < low) { low = bad; best = q; }
  } return best;
}

// ---- slow motion ----
/** Slow around the biggest moments and while a shot is in the air, 1 the rest of the time. Only ever asked in a replay. */
export function slowMotion(r: Recording, tick: number, star?: string | null, ride?: Ride | null, clip?: Clip | null) {
  const { moments } = study(r); let k = clip?.pace ?? 1; if (ride && tick <= ride.to + 12) { const secs = (ride.to - ride.from) / HZ; k = tick < ride.to - 3 ? clamp(secs / (ride.shot === undefined ? 2.6 : 1.7), .22, 1) : .3; }
  if (clip && !clip.hero) return k; // in a film only the biggest moments are worth it
  for (let i = since(moments, tick - 48); i < moments.length && moments[i].tick <= tick + 18; i++) { const m = moments[i]; if (m.big || star && m.fell && m.slots.some(s => r.bodies[s].id === star)) k = min(k, slowAt([m.tick], tick)); }
  return k;
}

// ---- the best of a battle ----
interface Moment { tick: number; w: number; p: V3; slots: number[]; /** slowed down */ big: boolean; /** somebody died of it */ fell?: boolean }
/** One stretch of the highlights and what it is about. */
export interface Clip {
  from: number; to: number; ride?: Ride; p: V3; slots: number[]; w: number;
  /** how it is filmed, when that is settled already */
  kind?: Kind;
  /** here the film goes on from another side, closer: first who does it, then what comes of it */
  cut?: number;
  /** one of the biggest moments, the only ones that are slowed down */
  hero?: number;
  /** how fast it runs, 1 unless it says so */
  pace?: number;
  /** how far a crowd reaches */
  far?: number;
}
/** How long a stretch takes to watch, slow motion included. */
export function watching(r: Recording, c: Clip) { let n = 0; for (let t = c.from; t < c.to; t += 3) n += min(3, c.to - t) / HZ / slowMotion(r, t, null, c.ride && t >= c.ride.from ? c.ride : null, c); return n; }
/** The whole battle in a minute at most: the castle from the air, the raiders coming on, the best moments as they happened, and up into the air again at the end. */
export function highlights(r: Recording): Clip[] {
  const { moments, rides } = study(r), end = headTick(r), start = r.frames[0]?.tick ?? 0, last = r.result?.tick ?? end, ix = indexOf(r), all: (Clip & { /** when it happens */ at: number })[] = [];
  for (const m of moments) { const two = m.w >= 4 && m.slots.length > 0; all.push({ at: m.tick, from: m.tick - (two ? 3 : 2) * HZ, to: m.tick + 2.3 * HZ, cut: two ? Math.round(m.tick - .8 * HZ) : undefined, p: m.p, slots: m.slots, w: m.w, hero: m.big ? m.tick : undefined }); }
  for (const q of rides) { const k = ix.slot.get(q.by); all.push({ at: q.to, from: q.from - 1.5 * HZ, to: q.to + 1.1 * HZ, ride: q, p: [0, 0, 0], slots: k === undefined ? [] : [k], w: q.w * .9 }); }
  // many things at once are worth more than one
  for (const c of all) if (!c.ride) { const mid = (c.from + c.to) / 2; let more = 0; for (let i = since(moments, mid - HZ); i < moments.length && moments[i].tick < mid + HZ; i++) more += moments[i].w; c.w += min(6, (more - c.w) * .15);
    // stones that come down where nobody is are no story
    const at = Math.round(c.cut ?? mid), fi = frameAt(r, at); let near = 0; for (const b of r.bodies) if (b?.kind === 'unit' && alive(b, at) && pose(r, b.slot, at, fi, buf) && hypot(buf[0] - c.p[0], buf[1] - c.p[1], buf[2] - c.p[2]) < 7) near++; c.w *= .2 + .8 * min(1, near / 3); if (!near) c.hero = undefined; }
  const OPEN = 5 * HZ, CLOSE = 2.6 * HZ, /** the shortest the last look from the air can be, kept free whatever happens at the end */ LEAST = 1.2 * HZ, first = min(start + OPEN, end * .2), got: Clip[] = [], room = (c: Pick<Clip, 'from' | 'to'>, gap = 30) => !got.some(g => c.from < g.to + gap && c.to > g.from - gap), heroes = () => got.filter(c => c.hero).length; let long = 0, rode = 0;
  /** The same people or the same corner of the yard again are worth less each time. */
  const worth = (c: Clip) => c.w * got.reduce((k, g) => k * (g.slots.some(x => c.slots.includes(x)) ? .4 : 1) * (!c.ride && !g.ride && hypot(g.p[0] - c.p[0], g.p[2] - c.p[2]) < 5 ? .55 : 1), 1);
  while (long < 32) {
    let pick: Clip | null = null, best = 0;
    for (const c of all) { const v = worth(c); if (v <= best || c.ride && rode >= 2) continue; const bell = c.w >= 8 && c.to > last - HZ, from = Math.round(max(first, c.from)), to = Math.round(min(end - (bell ? LEAST : CLOSE), c.to)); if (to - from < 1.6 * HZ || to < c.at + .3 * HZ /* over before it happens: the last look from the air has it */ || !room({ from, to })) continue; pick = { ...c, from, to, hero: heroes() < 2 ? c.hero : undefined }; best = v; if (pick.cut && (pick.cut < from + .8 * HZ || pick.cut > to - .8 * HZ)) pick.cut = undefined; }
    if (!pick || long > 17 && best < 1.6) break; const secs = watching(r, pick); if (long + secs > 40) { all.splice(all.findIndex(c => c.p === pick!.p && c.ride === pick!.ride && c.w === pick!.w), 1); continue; } got.push(pick); long += secs; if (pick.ride) rode++;
  }
  /** A quiet place in the film for a look from somewhere else, as good as it gets. */
  const between = (a: number, b: number, len: number, value: (t: number) => Clip | null) => { let best: Clip | null = null; for (let t = a; t + len <= b; t += HZ / 2) { const at = Math.round(t); if (!room({ from: at, to: at + len }, 0)) continue; const c = value(at); if (c && (!best || c.w > best.w)) best = c; } if (best) { got.push(best); long += watching(r, best); } };
  const overhead = (t: number): Clip | null => { const c = thickest(r, t + 2 * HZ); return c && { from: t, to: t + 4 * HZ, p: c.p, slots: [], w: c.n, kind: 'above', far: c.far }; };
  between(max(first, end * .25), end - CLOSE, 4 * HZ, overhead);
  const lead = got.reduce((n, c) => min(n, c.from), end - CLOSE);
  between(max(first, lead - 14 * HZ), lead, 3.4 * HZ, t => { const s = spotsAt(r, t + HZ, t + 3 * HZ).find(q => (q.kind === 'march' || q.kind === 'beast') && q.slots.some(k => r.bodies[k].side === 'raid')); return s ? { from: t, to: t + 3.4 * HZ, p: s.p, slots: s.slots, w: s.w, kind: s.kind } : null; });
  // a fight in which little broke and few fell: fill up with the busiest stretches
  for (let i = 0; i < 8 && long < 24; i++) { const was = got.length; between(first, end - CLOSE, 4 * HZ, t => { const s = spotsAt(r, t + 2 * HZ, t + 3 * HZ).find(q => !got.some(g => g.kind !== 'above' && g.slots.some(x => q.slots.includes(x)))) ?? spotsAt(r, t + 2 * HZ, t + 3 * HZ)[0]; return s ? { from: t, to: t + 4 * HZ, p: s.p, slots: s.slots, w: s.w } : null; }); if (got.length === was) break; }
  got.sort((a, b) => a.from - b.from); const early = got[0]?.from ?? end - CLOSE, late = got.at(-1)?.to ?? start, home = { p: r.scenario.bell, slots: [], w: 1 };
  const open = Math.round(max(start, early - 9 * HZ)), shut = min(open + OPEN, early); if (shut - open > 1.5 * HZ) got.unshift({ ...home, from: open, to: shut, kind: 'arrive' });
  const go = Math.round(max(late, end - 4 * HZ)); if (end - go > HZ) got.push({ ...home, from: go, to: end - 1, kind: 'depart', pace: clamp((end - go) / HZ / 5, .4, .75) });
  return got;
}

// ---- one shot after another ----
interface Take { kind: Kind; spot: Spot; at: V3; len: number; az: number; spin: number; d: [number, number]; h: [number, number]; fov: [number, number]; aim: number; still: boolean; ride?: Ride; from: number }
/** How each kind of thing is filmed: distance, height of the eye above the feet and lens at both ends, how fast it goes round, and from where against the way they face (0 is from the front). */
type Recipe = { len: number; d: [number, number]; h: [number, number]; fov: [number, number]; spin: number; side?: number[]; still?: boolean };
const RECIPES: Record<Exclude<Kind, 'ride'>, Recipe[]> = {
  wide: [{ len: 7, d: [.95, .8], h: [.52, .4], fov: [38, 36], spin: .05 }, { len: 6.5, d: [.74, .9], h: [.2, .45], fov: [42, 40], spin: .07 }],
  above: [{ len: 5.5, d: [5.8, 4.2], h: [13, 10], fov: [44, 42], spin: .07 }, { len: 5, d: [3.4, 4.2], h: [10, 12], fov: [46, 46], spin: -.09 }],
  arrive: [{ len: 5.6, d: [.42, .8], h: [.8, .3], fov: [42, 38], spin: .05 }],
  depart: [{ len: 6, d: [.5, .3], h: [.36, .8], fov: [38, 42], spin: .07 }],
  duel: [{ len: 5.5, d: [5.4, 4.6], h: [1.2, 1.5], fov: [34, 31], spin: .17 }, { len: 4.5, d: [4.6, 4.9], h: [.45, .7], fov: [38, 38], spin: .07 }, { len: 4.5, d: [8, 5], h: [2, 1.3], fov: [32, 30], spin: .05 }],
  beast: [{ len: 6, d: [6.4, 5.6], h: [.7, 1.1], fov: [40, 38], spin: .12, side: [.6, 1.2, 0] }, { len: 5, d: [9, 6.4], h: [2.6, 1.4], fov: [36, 34], spin: .08 }],
  march: [{ len: 5.5, d: [6.4, 5.6], h: [1, 1.3], fov: [36, 34], spin: .05, side: [.5, .9] }, { len: 5, d: [7, 7], h: [.6, .6], fov: [38, 34], spin: 0, side: [.35, .7], still: true }, { len: 5, d: [6, 6.8], h: [2.4, 2.8], fov: [40, 40], spin: .04, side: [2.7, 3.1] }],
  archer: [{ len: 4.5, d: [4.4, 4.1], h: [2.1, 2], fov: [42, 40], spin: .04, side: [2.6, 2.9] }, { len: 4, d: [4.6, 4.2], h: [1.4, 1.5], fov: [32, 29], spin: .07, side: [.6, 1] }],
  engine: [{ len: 5, d: [9, 8], h: [1, 1.8], fov: [40, 38], spin: .08, side: [2.2, 1.6, .9] }, { len: 5, d: [10.5, 9], h: [3, 2.2], fov: [36, 34], spin: .06 }],
  break: [{ len: 5, d: [9.5, 7.6], h: [1.2, 2.2], fov: [42, 38], spin: .1 }, { len: 4.5, d: [8, 8.8], h: [.6, 1], fov: [44, 42], spin: .06 }],
  bell: [{ len: 6, d: [7, 5.4], h: [1.8, 1.5], fov: [38, 35], spin: .1 }],
  fall: [{ len: 4, d: [5.4, 4.8], h: [.6, 1], fov: [36, 33], spin: .09 }, { len: 4, d: [6.6, 5.2], h: [2.4, 1.7], fov: [34, 32], spin: .07 }],
};
/** After how many ticks a stretch of watching is over. Live, nobody knows. */
const later = (r: Recording, tick: number, secs: number, s: Setting) => { if (!s.replay) return tick; let t = tick; for (let n = 0; n < secs; n += .1) t += .1 * HZ * slowMotion(r, t, null, null, s.clip) * (s.speed ?? 1); return min(t, s.clip?.cut && tick < s.clip.cut ? s.clip.cut : s.clip?.to ?? Infinity, headTick(r) - 2); };
export interface Setting { /** how far ahead the recording may be read, in ticks */ until: number; /** a replay: shots can be ridden */ replay: boolean; home: { look: V3; d: number }; calm: boolean; aspect: number; ground: (x: number, z: number) => number; clip?: Clip | null; speed?: number }
/** Shots of a place and not of somebody: the camera does not follow, and nobody can step in the way. */
const PLACE = new Set<Kind>(['wide', 'above', 'arrive', 'depart']);
/** Wings reach much further than whoever they carry is tall. */
const WINGED = new Set<string>(['wyvern', 'griffin', 'griffinKnight', 'giantEagle', 'harpy']);
/** How high the camera may go to see over a crowd, in metres above where the recipe has it. */
const LIFTS = [0, 1.1, 2.6];
export class Director {
  take: Take | null = null; age = 0;
  private was: Take[] = []; private at: V3 = [0, 0, 0]; private mid: V3 = [0, 0, 0]; private stand: V3 | null = null; private n = 0; private checked = 0; private blind = 0; private rode = -1e9; /** a ride without a clear line, not to be looked for again */ private shut: Ride | null = null; private clip: Clip | null = null; private jumps = -1; private seen = -1;
  /** the ride it is on, for the slow motion */
  get ride() { return this.take?.ride ?? null; }
  /** Moves on by dt seconds of watching and says where the camera is. */
  film(r: Recording, tick: number, dt: number, jumps: number, s: Setting, out: Picture) {
    const other = s.clip?.cut !== undefined && this.seen < s.clip.cut && tick >= s.clip.cut, cut = other || !this.take || jumps !== this.jumps || (s.clip ?? null) !== this.clip || tick < this.take.from - 1; this.seen = tick; if (cut) this.checked = 0; this.jumps = jumps; this.age += dt; this.checked -= dt;
    const t = this.take, last = !!s.clip && s.clip.to - tick < 1.5 * HZ /* no new angle for the last moment of a scene */, over = !cut && t && !last && (t.ride ? tick > t.ride.to + LINGER : this.age >= t.len);
    let ride: Ride | undefined, next: Spot | undefined;
    if (s.clip?.ride && s.clip.ride !== this.shut && !this.take?.ride && tick >= s.clip.ride.from && tick < s.clip.ride.to - 4) ride = s.clip.ride;
    else if (s.replay && !s.clip && !this.take?.ride && (cut || this.age > 1.6) && tick - this.rode > 14 * HZ ) ride = ridesOf(r).find(q => q.from <= tick && q.from > tick - 5 && q.w >= 4);
    if (!ride && !cut && !over && !t!.ride && this.checked <= 0) { // a look round four times a second: has something bigger begun, or has something come in the way?
      this.checked = .25; const best = spotsAt(r, tick, min(s.until, tick + 1.2 * HZ))[0], now = this.at;
      if (!s.clip && this.age > 2.2 && best && best.w > 6 && best.w > 2.4 * t!.spot.w && hypot(best.p[0] - now[0], best.p[2] - now[2]) > 3) next = best;
      if (!PLACE.has(t!.kind) && !last) { const seen = clearTo(out.look, out.eye, blocksAt(r, tick)); this.blind = seen < .97 && seen > .12 ? this.blind + .25 : 0; if (this.blind >= .75 && this.age > 1.4) next ??= undefined, this.age = 1e9; }
    }
    if (ride) { const open = clearRide(r, ride, s.ground); if (!open) { this.rode = tick - 13 * HZ; this.shut = ride; } ride = open ?? undefined; }
    if (ride) { this.begin({ kind: 'ride', spot: { kind: 'ride', p: [0, 0, 0], w: 9, slots: [], size: 1 }, at: [0, 0, 0], len: 99, az: 0, spin: 0, d: [0, 0], h: [0, 0], fov: [46, 46], aim: 0, still: false, ride, from: tick }, s); this.rode = tick; }
    else if (cut || over || next || this.age >= 1e9) this.begin(this.plan(r, tick, s, next), s);
    this.picture(r, tick, cut || this.age === 0 ? 0 : dt, s, out);
  }
  private begin(t: Take, s: Setting) { this.take = t; this.age = 0; this.blind = 0; this.checked = .5; this.clip = s.clip ?? null; this.was = [...this.was.slice(-5), t]; this.at = [...t.at]; this.mid = [...t.at]; this.stand = null; this.n++; }
  /** Who the shot is about, where they are now. */
  private middle(r: Recording, t: Pick<Take, 'spot' | 'at'>, tick: number): V3 {
    const fi = frameAt(r, tick), sum: V3 = [0, 0, 0]; let n = 0; for (const k of t.spot.slots) { const b = r.bodies[k]; if (!b || !alive(b, tick) || !pose(r, k, tick, fi, buf)) continue; const y = buf[1] - (b.kind === 'unit' ? b.dims[0] + b.dims[1] : b.dims[1] / 2); if (n && hypot(buf[0] - sum[0] / n, buf[2] - sum[2] / n) > 5) continue; sum[0] += buf[0]; sum[1] += isDown(r, b.id, tick) ? max(0, buf[1] - .4) : y; sum[2] += buf[2]; n++; }
    return n ? [sum[0] / n, sum[1] / n, sum[2] / n] : [...t.at];
  }
  private plan(r: Recording, tick: number, s: Setting, forced?: Spot): Take {
    const last = this.was.at(-1), since = (kind: Kind) => this.was.length - this.was.findLastIndex(t => t.kind === kind), home: Spot = { kind: 'wide', p: s.home.look, w: 1, slots: [], size: 1.7 }, clip = s.clip;
    const spots = clip ? [] : spotsAt(r, tick, min(s.until, tick + 6 * HZ)), quiet = !spots.length || spots[0].w < 1.2, sizeOf = (slots: number[]) => slots.reduce((n, k) => max(n, tallOf(r.bodies[k])), 1.7);
    const fresh = (q: Spot) => { let k = last?.spot.slots.some(x => q.slots.includes(x)) ? .5 : 1; for (const [i, w] of this.was.entries()) { const old = (i + 1) / this.was.length; if (w.kind === q.kind) k *= 1 - .22 * old; if (w.spot.slots.some(x => q.slots.includes(x))) k *= 1 - .45 * old; } return k; };
    let spot = forced, far = clip?.far ?? 0;
    if (clip && clip.kind) spot = { kind: clip.kind, p: PLACE.has(clip.kind) && clip.kind !== 'above' ? s.home.look : clip.p, w: 9, slots: clip.slots, size: sizeOf(clip.slots) };
    else if (clip?.ride) spot = { kind: clip.ride.shot === undefined ? 'engine' : 'archer', p: clip.p, w: 9, slots: clip.slots, size: sizeOf(clip.slots) };
    else if (clip) { const close = clip.cut !== undefined && tick >= clip.cut, slots = close ? clip.slots.slice(0, 1) : clip.slots; spot = { kind: close || slots.length === 1 ? 'fall' : slots.length ? 'duel' : 'break', p: clip.p, w: 9, slots, size: sizeOf(slots) }; }
    if (!spot && (!this.was.length || quiet && since('wide') > 4 || since('wide') > 8 && spots[0].w < 9)) spot = home;
    if (!spot && since('above') > 5 && since('wide') > 2 && spots[0]?.w < 9) { const c = thickest(r, tick); if (c && c.n > 6) { spot = { kind: 'above', p: c.p, w: 5, slots: [], size: 1.7 }; far = c.far; } }
    spot ??= spots.reduce<Spot | undefined>((a, b) => !a || b.w * fresh(b) > a.w * fresh(a) ? b : a, undefined) ?? home;

    const kind = spot.kind as Exclude<Kind, 'ride'>, air = PLACE.has(kind), wide = air && kind !== 'above', recipes = RECIPES[kind], recipe = recipes[(this.n + Math.floor(hash(this.n, 7) * recipes.length)) % recipes.length], squeeze = max(1, 1.25 / s.aspect);
    const k = wide ? s.home.d : kind === 'above' ? clamp(far / 5.5, .8, 1.5) : spot.size > 2.2 ? spot.size / 2.2 : 1, d = recipe.d.map(x => x * k * squeeze) as [number, number], h = recipe.h.map(x => x * k) as [number, number], aim = wide ? .9 : spot.size > 2.2 ? spot.size * .55 : kind === 'break' ? .5 : 1.05;
    const at0 = { spot, at: [spot.p[0], max(0, spot.p[1] - (spot.slots.length ? .9 : 0)), spot.p[2]] as V3 }, at = air ? [...spot.p] as V3 : this.middle(r, at0, tick), y = r.scenario.yard, len = recipe.len * (.85 + .3 * hash(this.n, 5)) * (s.speed && s.speed > 1 ? .8 : 1);

    // a replay knows where everybody will be, so the camera is chosen for the whole of the shot and not only for its first picture
    const steps = (s.replay ? [0, .35, .7, 1] : [0, .5, 1]).map(u => {
      const t = later(r, tick, len * u, s), fi = frameAt(r, t), people: V3[] = [], heads: [number, number, number, number][] = [];
      if (!wide) for (const b of r.bodies) if (b?.kind === 'unit' && alive(b, t) && pose(r, b.slot, t, fi, buf)) { if (spot!.slots.includes(b.slot)) people.push([buf[0], buf[1], buf[2]]); else heads.push([buf[0], buf[1], buf[2], tallOf(b) * (WINGED.has(b.type ?? '') ? .75 : .4)]); }
      return { u, at: air ? at : this.middle(r, at0, t), people, heads, blocks: null as Block[] | null, t };
    });
    const before = blocksAt(r, tick), after = steps.at(-1)!.t > tick + 20 ? blocksAt(r, steps.at(-1)!.t) : before; for (const x of steps) x.blocks = x.u < .5 ? before : after;
    const pair = steps[0].people.length === 2 ? atan2(steps[0].people[1][0] - steps[0].people[0][0], steps[0].people[1][2] - steps[0].people[0][2]) : null;
    let az = 0, spin = 0, lift = 0, low = 1e9; const start = hash(this.n, 3) * PI * 2, turn = s.calm ? 0 : recipe.spin;
    for (const up of air ? [0] : LIFTS) for (let i = 0; i < 24; i++) for (const way of turn ? [-1, 1] : [1]) {
      const a = start + i / 24 * PI * 2, rise = up * max(1, k * .7); let bad = hash(i, this.n) * .3 + up * .22;
      if (spot.heading !== undefined && recipe.side) { const off = Math.abs(wrap(a - spot.heading)); bad += min(...recipe.side.map(x => Math.abs(off - x))) * 1.6; }
      if (pair !== null) bad += Math.abs(cos(a - pair)) * 1.1; // two people are seen side by side and not one behind the other
      if (wide) bad += (1 - cos(a)) * .7; // from the raiders' side the castle looks its best
      if (last && last.kind !== 'ride' && !air && !PLACE.has(last.kind) && hypot(last.at[0] - at[0], last.at[2] - at[2]) < 5 && Math.abs(wrap(last.az + last.spin * this.age - a)) < .55) bad += 2.5; // two shots of one thing from nearly the same place look like a mistake
      for (const { u, at: mid, people, heads, blocks } of steps) {
        if (bad >= low) break;
        const g = a + way * turn * len * u, D = mix(d[0], d[1], u), eye: V3 = [mid[0] + sin(g) * D, mid[1] + mix(h[0], h[1], u) + rise, mid[2] + cos(g) * D], ground = s.ground(eye[0], eye[2]) + .35; if (eye[1] < ground) { bad += (ground - eye[1]) * .8; eye[1] = ground; }
        if (within(eye, blocks!, .35)) bad += 5; else if (within(eye, blocks!, 1)) bad += .8; if (eye[0] < y.x0 || eye[0] > y.x1 || eye[2] < y.z0) bad += wide ? .3 : kind === 'above' ? 0 : 1.6; if (wide) continue;
        const look: V3 = [mid[0], mid[1] + aim, mid[2]], L = hypot(look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]), aims = people.length ? people : [look];
        for (const [x, z, q, size] of heads) { // a stranger's back, or a wing across the lens
          const dx = x - eye[0], dy = z - eye[1], dz = q - eye[2], m = (dx * (look[0] - eye[0]) + dy * (look[1] - eye[1]) + dz * (look[2] - eye[2])) / L, off = dx * dx + dy * dy + dz * dz; if (off < (size + 1.1) ** 2) bad += 2.2; else if (m > .2 && m < L * .8 && off - m * m < (size + .12) ** 2) bad += size > 1 ? 1.4 : .6; if (bad >= low) break;
        }
        for (const p of [look, ...aims]) { if (bad >= low) break; const seen = clearTo(p, eye, blocks!); bad += seen > .97 ? 0 : (seen < .15 && p === look ? .7 : 2.4) / (p === look ? 1 : aims.length); }
      }
      if (bad < low) { low = bad; az = a; spin = way * turn; lift = rise; }
    }
    return { kind, spot, at, len, az, spin, d, h: [h[0] + lift, h[1] + lift], fov: s.calm ? [recipe.fov[1], recipe.fov[1]] : recipe.fov, aim, still: !!recipe.still, from: tick };
  }
  private picture(r: Recording, tick: number, dt: number, s: Setting, out: Picture) {
    const t = this.take!; if (t.ride) { if (!rideAt(r, t.ride, tick, out)) this.age = 1e9; return; }
    if (!PLACE.has(t.kind)) { // eased twice and never faster than a rider, so nobody dying or joining makes it jerk
      const goal = this.middle(r, t, tick), fast = max(1, s.speed ?? 1), near = 1 - Math.exp(-dt * 6 * fast), step: V3 = [0, 0, 0]; for (let i = 0; i < 3; i++) { this.mid[i] += (goal[i] - this.mid[i]) * near; step[i] = (this.mid[i] - this.at[i]) * near; }
      const cap = min(1, 9 * fast * dt / (hypot(...step) || 1)); for (let i = 0; i < 3; i++) this.at[i] += step[i] * cap;
    }
    const u = s.calm ? .6 : ease(clamp(this.age / t.len, 0, 1)), g = t.az + t.spin * this.age, D = mix(t.d[0], t.d[1], u), p = t.still ? this.stand ??= [...this.at] : this.at;
    if (t.still) { // whoever walks up to a camera that stands makes it give ground
      const x = p[0] + sin(g) * D - this.at[0], z = p[2] + cos(g) * D - this.at[2], away = hypot(x, z), more = 3.3 - away; if (more > 0) { p[0] += (away ? x / away : sin(g)) * more; p[2] += (away ? z / away : cos(g)) * more; }
    }
    out.eye[0] = p[0] + sin(g) * D; out.eye[1] = p[1] + mix(t.h[0], t.h[1], u); out.eye[2] = p[2] + cos(g) * D; out.look[0] = this.at[0]; out.look[1] = this.at[1] + t.aim; out.look[2] = this.at[2]; out.fov = mix(t.fov[0], t.fov[1], u);
    if (!s.calm) { const a = this.age + this.n * 7, k = .012 * D ** .5; out.eye[0] += sin(a * 1.1) * k; out.eye[1] += sin(a * 1.7 + 1) * k; out.eye[2] += cos(a * .9) * k; } // held in a hand
    out.eye[1] = max(out.eye[1], s.ground(out.eye[0], out.eye[2]) + .35);
  }
}
