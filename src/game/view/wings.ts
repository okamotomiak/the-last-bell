// What the flyers share when they meet the ground: how thick each part of them is, and laying whatever would be under the ground along it.
import * as T from 'three';
import { ANIM, QS, STRIDE, type BodyMeta } from '../../sim/tune.ts';
import { WING } from '../../sim/air.ts';
import { frameAt, indexOf, pose, POSE, since, alive, type Recording } from '../recording.ts';
import { floorUnder } from './creatureLimbs.ts';
import type { WyvernRig } from './clipRig.ts';
import type { Noise } from './gait.ts';
import { CREATURES, type State } from './mountRig.ts';

/** For each joint how far its middle stays off the ground, 0 for the trunk, and for the last of each limb where its end is, from the joint in the bind pose. */
export type Flesh = { thick: number[]; tips: (T.Vector3 | undefined)[] };
const TRUNK = /^(hips|spine|chest|body|rump|root|tail1$|thigh|arm|neck1$|neck$)/, SKIN = /^(f\d|thumb|prim|sec|hand|wing[BC])/, v = new T.Vector3(), w = new T.Vector3(), turn = new T.Quaternion(), back = new T.Quaternion();
/** Good enough for a skeleton without its model. */
export const slim = (joints: string[]): Flesh => ({ thick: joints.map(j => TRUNK.test(j) ? 0 : .07), tips: [] });
/** Reads it off the model once. */
export function flesh(g: T.BufferGeometry, joints: string[], parents: number[], rest: T.Vector3[]): Flesh {
  const P = g.getAttribute('position'), J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), n = joints.length, far = Array<number>(n).fill(0), wide = joints.map((): number[] => []), tips: Flesh['tips'] = Array(n).fill(undefined);
  for (let i = 0; i < P.count; i++) {
    let k = 0; for (let c = 1; c < 4; c++) if (W.getComponent(i, c) > W.getComponent(i, k)) k = c; const j = J.getComponent(i, k); v.fromBufferAttribute(P, i).sub(rest[j]); const l = v.length(); if (l > far[j]) { far[j] = l; (tips[j] ??= new T.Vector3()).copy(v); }
    const next = parents.lastIndexOf(j); if (next >= 0) { w.copy(rest[next]).sub(rest[j]); const u = Math.min(1, Math.max(0, v.dot(w) / Math.max(1e-6, w.lengthSq()))); v.addScaledVector(w, -u); } wide[j].push(v.length());
  }
  return { tips: tips.map((t, i) => parents.includes(i) ? undefined : t), thick: joints.map((j, i) => TRUNK.test(j) ? 0 : SKIN.test(j) ? .07 : parents.includes(i) ? wide[i].sort((a, b) => a - b)[Math.floor(wide[i].length * .7)] ?? .03 : .04) };
}
const off: T.Vector3[] = [];
/** Lays every limb that would go through the ground along it, from its root to its end. Joints come after the ones they hang on. */
export function drape(at: T.Vector3[], q: T.Quaternion[], parents: number[], { thick, tips }: Flesh, floor: number) {
  let low = false; for (let i = 0; i < at.length && !low; i++) { low = at[i].y < floor + thick[i]; if (!low && tips[i]) low = at[i].y + v.copy(tips[i]!).applyQuaternion(q[i]).y < floor; } if (!low) return;
  for (let i = 0; i < at.length; i++) if (parents[i] >= 0) (off[i] ??= new T.Vector3()).copy(at[i]).sub(at[parents[i]]).applyQuaternion(back.copy(q[parents[i]]).invert());
  const lay = (from: T.Vector3, d: T.Vector3, bone: T.Quaternion, need: number) => {
    const l = d.length(); if (l < .02 || from.y + d.y >= need) return; const y = Math.min(l * .98, Math.max(-l, need - from.y)), flat = Math.hypot(d.x, d.z), s = Math.sqrt(l * l - y * y) / (flat || 1);
    w.set(flat > 1e-4 ? d.x * s : l, y, flat > 1e-4 ? d.z * s : 0).normalize(); bone.premultiply(turn.setFromUnitVectors(d.normalize(), w));
  };
  for (let i = 0; i < at.length; i++) {
    const p = parents[i], u = p < 0 ? p : parents[p]; if (p < 0) continue; if (u >= 0) at[p].copy(off[p]).applyQuaternion(q[u]).add(at[u]); if (thick[i]) lay(at[p], v.copy(off[i]).applyQuaternion(q[p]), q[p], floor + thick[i]);
  }
  for (let i = 0; i < at.length; i++) { const p = parents[i]; if (p >= 0) at[i].copy(off[i]).applyQuaternion(q[p]).add(at[p]); if (tips[i]) lay(at[i], v.copy(tips[i]!).applyQuaternion(q[i]), q[i], floor + .04); }
}

const it = new Float32Array(POSE), seg = (x: number, a: number, b: number) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
/** A wyvern lands close by the engines, closer than there is room for: it is drawn beside what stands in front of it, up to half a metre from where the battle has it, and turned to whoever it faces from there.
 *  Tells it whom it strikes at, too. Moves `at` and gives the turn. */
export function stance(rig: WyvernRig, r: Recording, slot: number, tick: number, code: number, p: number, yaw: number, down: number, at: T.Vector3) {
  const fi = frameAt(r, tick), sin = Math.sin(yaw), cos = Math.cos(yaw), x = at.x, z = at.z; let aside = 0, under = false; /* standing on top of an engine, it stays over it and bites down at it */
  for (const b of r.bodies) { if (b?.kind !== 'engine' || !alive(b, tick) || !pose(r, b.slot, tick, fi, it)) continue; const dx = it[0] - x, dz = it[2] - z; if (at.y > it[1] + b.dims[1] / 2 - .25) { if (Math.hypot(dx, dz) < .8) under = true; continue; } const side = dx * cos - dz * sin, ahead = dx * sin + dz * cos, need = Math.min(.55, b.dims[0] / 2 + .5 - Math.abs(side)); if (need > 0) aside -= Math.min(1, Math.max(-1, side / .35)) * need * seg(ahead, -1.4, -.6) * (1 - seg(ahead, 1.7, 2.9)) * down; }
  aside = Math.min(.55, Math.max(-.55, aside)); const by = -Math.atan2(aside, 2.2); at.x += cos * aside; at.z -= sin * aside; rig.prey = undefined; rig.tight = 0;
  if (code === ANIM.strike || code === ANIM.sweep) {
    const long = (code === ANIM.strike ? 80 : 96), blows = indexOf(r).exchanges, from = tick - p * long; let to = -1; for (let i = since(blows, from - 28); i < blows.length && blows[i].tick <= tick && to < 0; i++) if (blows[i].from === slot && blows[i].result === 'windup') to = blows[i].to;
    for (const b of r.bodies) if (!under && b?.kind === 'engine' && alive(b, from) && pose(r, b.slot, from, frameAt(r, from), it) && Math.hypot(it[0] - x, it[2] - z) < 2.6) rig.tight = (it[0] - at.x) * Math.cos(yaw + by) - (it[2] - at.z) * Math.sin(yaw + by) < 0 ? -1 : 1;
    const when = Math.min(tick, from + long * .55); if (under) rig.prey = aim.set(0, -.1, .95); if (to >= 0 && pose(r, to, when, frameAt(r, when), it)) { const s = Math.sin(yaw + by), c = Math.cos(yaw + by), dx = it[0] - at.x, dz = it[2] - at.z; rig.prey = aim.set(dx * c - dz * s, it[1] + .45 - at.y, dx * s + dz * c); }
  }
  return by;
}
const aim = new T.Vector3();

/** The claws of a flyer that has somebody: the middle between its feet, how far back they swing, and how much whoever it is still stands on their own feet as they are lifted off or set down. */
export type Claws = { at: T.Vector3; yaw: number; swing: number; /** and how far out to the side */ lean: number; x: number; z: number; stands: number; /** seconds since they closed, and which way whoever it is faced then: it takes a while to turn them */ held: number; faced?: number; /** how far the soles of whoever hangs in them are above what is under them */ low: number };
const place = new T.Vector3(), own = new T.Quaternion(), turned = new T.Quaternion(), swung = new T.Quaternion(), ONE = new T.Vector3(1, 1, 1), low = new T.Matrix4(), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
/** From their soles to the claws in their shoulders, as a share of their height. */
export const NAPE = .805;
/** How far whoever hangs from claws draws the knees up, over a wall or the ground close below. */
export const hung = { knees: 0, /** how far they are off their feet */ free: 0 };
/** Between the last moment on their own feet and the first in the claws they are recorded as whirled round: they stand as they stood until the claws have them. */
export function takenSoon(r: Recording, slot: number, tick: number, a: Float32Array, tall: number, out: T.Matrix4): T.Matrix4 | undefined {
  const fi = frameAt(r, tick), next = r.frames[fi + 1]; if (!next || Math.floor(a[8] + 1e-3) === ANIM.cower && a[8] > ANIM.cower + .8 || !pose(r, slot, next.tick, fi + 1, it) || it[8] <= ANIM.cower + .8 || it[8] >= ANIM.cower + 1 || !pose(r, slot, r.frames[fi].tick, fi, it)) return;
  hung.free = 0; return out.compose(place.set(it[0], it[1] - tall / 2, it[2]), own.set(it[3], it[4], it[5], it[6]), ONE);
}
/** Hangs whoever is at `a` by the shoulders from the claws nearest to them. */
export function hangs(all: Claws[], a: Float32Array, tall: number, out: T.Matrix4): T.Matrix4 | undefined {
  let c: Claws | undefined, near = .9; for (const k of all) { const d = Math.hypot(k.x - a[0], k.z - a[2]); if (d < near) { near = d; c = k; } } if (!c) return;
  const sole = a[1] - tall / 2, off = sole - (c.at.y - 1.3 - c.low); /* the battle has them a foot off the ground at once: they are pulled off it */ place.set(a[0], sole - (off > 0 && off < .6 ? off * (1 - seg(c.held, 0, .25)) : 0) + NAPE * tall, a[2]).sub(c.at).multiplyScalar(c.stands).add(c.at); own.set(a[3], a[4], a[5], a[6]); let yaw = c.yaw; if (c.faced !== undefined && c.held < .9) own.setFromAxisAngle(Y, yaw = c.faced + wrap(yaw - c.faced) * seg(c.held, 0, .9)); turned.setFromAxisAngle(Y, yaw).multiply(swung.setFromAxisAngle(Z, c.lean)).multiply(swung.setFromAxisAngle(X, c.swing)).slerp(own, c.stands); hung.free = 1 - c.stands; hung.knees = hung.free * (1 - seg(c.low, .2, 1.1));
  return out.compose(place, turned, ONE).multiply(low.makeTranslation(0, -NAPE * tall, 0));
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** The tick on which its claws last closed on somebody, or will soon. */
function closed(r: Recording, slot: number, tick: number) {
  const fi = frameAt(r, tick), k = r.bodies[slot]?.kind === 'unit' ? 2 / QS : 1 / QS, has = (i: number) => slot < r.frames[i].n && Math.floor(r.frames[i].xf[slot * STRIDE + 8] * k + 1e-3) === WING.clutch;
  for (let i = Math.min(r.frames.length - 1, fi + 27); i > 0 && i > fi - 54; i--) if (has(i) && !has(i - 1)) return r.frames[i].tick;
}
/** Which way whoever it has just taken faced as they were taken. */
export function facedThen(r: Recording, slot: number, tick: number, s: State): number | undefined {
  if (s.held > .95) return; const when = closed(r, slot, tick); if (when === undefined || !pose(r, slot, when, frameAt(r, when), it)) return; const x = it[0], z = it[2]; let near = .9, on = -1;
  for (const b of r.bodies) if (b?.kind === 'unit' && b.slot !== slot && pose(r, b.slot, when, frameAt(r, when), it) && it[8] > ANIM.cower + .8 && it[8] < ANIM.cower + 1) { const d = Math.hypot(it[0] - x, it[2] - z); if (d < near) { near = d; on = b.slot; } }
  const was = Math.max(0, when - 4); return on >= 0 && pose(r, on, was, frameAt(r, was), it) ? 2 * Math.atan2(it[4], it[6]) : undefined;
}
/** Neither a harpy nor an eagle stops in the air over whoever it takes, to spin round there. It comes in fast on a line, goes on along it with them in its claws, and leans into a wide bend on to the way it is recorded to go. Moves `at`, banks it and gives the way it faces. */
export function sweeps(r: Recording, slot: number, tick: number, yaw: number, at: T.Vector3, s?: State): number {
  const when = closed(r, slot, tick); if (when === undefined) return yaw; const way = (t: number) => pose(r, slot, t, frameAt(r, t), it) ? 2 * Math.atan2(it[4], it[6]) : yaw, a = way(when); let by = 0; for (let i = 0, was = a; i < 7; i++) { const next = way(when + 12 * i + 12); by += wrap(next - was); was = next; }
  const t = (tick - when) / 60, mid = a + by / 2, w = t < 0 ? .4 : .8, on = 1.8 * t * Math.exp(-.5 * (t / w) ** 2), wide = Math.abs(by) > .6 ? .9 * seg(t, .25, 1.1) * (1 - seg(t, 1.2, 2.6)) : 0;
  at.x += Math.sin(a) * on + Math.sin(mid) * wide; at.z += Math.cos(a) * on + Math.cos(mid) * wide; if (t <= 0 || t >= 1.7) return yaw; if (s) { const own = seg(t, 0, .15) * (1 - seg(t, 1.35, 1.7)); const leans = (t: number) => -Math.min(.8, Math.abs(by) * .3) * Math.sign(by) * Math.sin(Math.PI * seg(t, .05, 1.7)); s.bank += (leans(t) - s.bank) * own; s.sway += (.6 * leans(t - .24) - s.sway) * own; } return a + by * seg(t, .12, 1.7);
}

/** The eagle takes a captive back in the same place where the harpy has them. It is drawn coming down on her from above, and she is knocked aside and down once she has let go.
 *  Moves `at`, tips the harpy over (`below` tells where her claws are from her middle when she loses them), and says where she had them by the shoulders: from there they are pulled up into the eagle's claws. */
export function apart(r: Recording, slot: number, type: string, tick: number, s: State, at: T.Vector3, below: (harpy: BodyMeta, tick: number) => T.Vector3): T.Vector3 | undefined {
  const other = type === 'giantEagle' ? 'harpy' : type === 'harpy' ? 'giantEagle' : ''; if (!other) return; s.reel = 0; const fi = frameAt(r, tick), x = at.x, z = at.z; let rise = -1, had: T.Vector3 | undefined;
  for (const b of r.bodies) {
    if (b?.type !== other || !alive(b, tick) || !pose(r, b.slot, tick, fi, it) || it[8] >= ANIM.down && it[8] < ANIM.down + 1) continue; const near = 1 - seg(Math.hypot(it[0] - x, it[2] - z, (it[1] - at.y) * .5), .7, 2.1); if (near <= 0) continue;
    if (type === 'giantEagle') { /* above her until it has hold, then down after its catch */ rise = Math.max(rise, near * (s.held ? .5 * (1 - seg(s.held, .04, .36)) - .6 * seg(s.held, .04, .36) * (1 - seg(s.held, .4, 1)) : .5)); const turn = 2 * Math.atan2(it[4], it[6]); had = from.set(it[0], it[1], it[2]); sweeps(r, b.slot, tick, 0, had); if (s.held && s.held < .4) had.add(below(b, Math.round(tick / 3 - s.held * 20) * 3).applyAxisAngle(Y, turn)); continue; }
  }
  if (type === 'harpy' && s.lost < 3) robbed(r, slot, tick, s, at);
  if (had) at.y += rise; return had;
}
const from = new T.Vector3();
/** She was hit as she lost them: she is thrown off ahead of it and to the side, wings and legs every way, turns right over and drops before her wings bite again. */
function robbed(r: Recording, slot: number, tick: number, s: State, at: T.Vector3) {
  const when = Math.max(0, tick - s.lost * 60 - 2), fi = frameAt(r, when); if (!pose(r, slot, when, fi, it)) return; const x = it[0], y = it[1], z = it[2];
  for (const b of r.bodies) if (b?.type === 'giantEagle' && pose(r, b.slot, when, fi, it) && Math.hypot(it[0] - x, it[2] - z, (it[1] - y) * .6) < 1.9) {
    const yaw = 2 * Math.atan2(it[4], it[6]), t = s.lost, out = seg(t, .04, .32) * (1 - seg(t, 1.4, 3)), limp = seg(t, 0, .08) * (1 - seg(t, .7, 1.25)); at.x += (1.9 * Math.sin(yaw) - 1.4 * Math.cos(yaw)) * out; at.z += (1.9 * Math.cos(yaw) + 1.4 * Math.sin(yaw)) * out; at.y -= 1.05 * seg(t, .03, .2) * Math.sin(Math.PI * Math.min(1, t / 1.7)); if (t < 1.2) s.bank += 2 * Math.PI * seg(t, -.15, 1.2); s.reel = limp; s.flap *= 1 - .75 * limp; s.dive *= seg(t, 1.1, 2.6); return;
  }
}

/** Everybody on their feet at a moment, once for all the bats: where their soles are, how tall, and how much they are in the way: whoever goes down is so for a while yet, or the bats would jump into his place. */
let seen: { r: Recording; tick: number; all: number[] } | undefined;
const fell = (r: Recording, id: string, tick: number) => { for (let i = since(r.events, tick - 40); i < r.events.length && r.events[i].tick <= tick + 3; i++) { const e = r.events[i]; if (e.type === 'down' && e.id === id) return 1 - seg(tick - e.tick, 0, 40); } return 0; };
function crowd(r: Recording, tick: number) {
  if (seen?.r === r && seen.tick === tick) return seen.all; const all: number[] = [], fi = frameAt(r, tick);
  for (const b of r.bodies) if (b?.kind === 'unit' && !b.animal && !(b.type! in CREATURES) && pose(r, b.slot, tick, fi, it)) { const tall = b.dims[0] + b.dims[1], down = Math.floor(it[8] + 1e-3) === ANIM.down, w = down ? fell(r, b.id, tick) : 1; if (w > 0) all.push(it[0], it[1] - tall, it[2], tall * 2, w); }
  seen = { r, tick, all }; return all;
}
/** A number from 0 to 1 that belongs to the nth dart of one bat. */
const luck = (slot: number, n: number, c: number) => { const h = Math.sin(slot * 127.1 + n * 311.7 + c * 74.7) * 43758.5453; return h - Math.floor(h); };
/** A bat hangs in one spot, beating, and darts to the next in a quarter of a second, never twice the same way: which dart it is in, and how far along. */
const dart = (slot: number, tick: number) => { const every = 20 + slot * 3 % 8, t = tick / every + slot * .37, n = Math.floor(t); return { n, u: (t - n) * every, go: seg((t - n) * every, 0, 16) }; };
const other = new Float32Array(POSE);
const spots = new WeakMap<Recording, Map<number, T.Vector3>>();
/** The place from which it sets out on its nth dart: about where the battle has it then, beside a head on a ring round it, and clear of the ground. Nothing that happens later moves it. */
function spot(r: Recording, slot: number, n: number, out: T.Vector3) {
  let all = spots.get(r); if (!all) spots.set(r, all = new Map()); const key = slot * 1e5 + n, had = all.get(key); if (had) return out.copy(had);
  const every = 20 + slot * 3 % 8, t = (n - slot * .37 - .5) * every, { born, died = Infinity } = r.bodies[slot], end = r.frames[r.frames.length - 1].tick, when = Math.max(born, Math.min(end, died - 1, t)), heads = crowd(r, when); pose(r, slot, when, frameAt(r, when), other);
  const [x, y, z] = other, off = (c: number) => luck(slot, n, c) - .5; out.set(x + .7 * off(0), y + .54 * off(1), z + .72 * off(2));
  for (let i = 0; i < heads.length; i += 5) {
    const h = y - heads[i + 1], by = (1 - seg(Math.hypot(x - heads[i], z - heads[i + 2]), .5, 1.45)) * seg(h, -.6, .1) * (1 - seg(h, heads[i + 3] + .3, heads[i + 3] + 1)) * heads[i + 4]; if (by <= 0) continue;
    const a = slot * 2.4 + (slot % 2 ? 1 : -1) * t * .012 + 1.6 * off(0), wide = .94 + .29 * off(2); out.x += (heads[i] + Math.sin(a) * wide - out.x) * by; out.z += (heads[i + 2] + Math.cos(a) * wide - out.z) * by;
  }
  clear(r, when, y, out); if (t < end) all.set(key, out.clone()); return out;
}
/** Never through the ground or a deck: the one the battle has it over, at height y, however far it darts below that. */
function clear(r: Recording, tick: number, y: number, at: T.Vector3) { const f = floorUnder(r, tick, at.x, at.z, Math.max(at.y, y) + .6, 1), h = at.y - f; if (h < 1) at.y = f + .6 + .4 * Math.exp((h - 1) / .4); }
const far = new T.Vector3(), near = new T.Vector3(), mine = new T.Vector3();
/** Straight from the one place to the next. */
function dashes(r: Recording, slot: number, tick: number, out: T.Vector3) { const { n, go } = dart(slot, tick); spot(r, slot, n, out).lerp(spot(r, slot, n + 1, far), go); out.y += .03 * Math.sin(tick * .5 + slot); return out; }
/** Where a bat is drawn: it darts about, keeps out of the way of the others, and goes round a head instead of through it, and where it cannot go round, over it. */
function flits(r: Recording, slot: number, tick: number, all: number[], out: T.Vector3) {
  dashes(r, slot, tick, out); mine.copy(out);
  for (const b of r.bodies) if (b && b.slot !== slot && b.type === 'batSwarm' && alive(b, tick)) {
    const d = mine.distanceTo(dashes(r, b.slot, tick, near)); if (d > .95) continue; const by = .52 * (1 - seg(d, .1, .95)), a = (slot - b.slot) * 2.1; near.sub(mine).negate(); near.x += .12 * Math.sin(a); near.z += .12 * Math.cos(a); near.y += .1 * Math.sign(slot - b.slot); out.addScaledVector(near, by / (near.length() + .7));
  }
  for (let i = 0; i < all.length; i += 5) { const w = all[i + 4], d = Math.hypot(out.x - all[i], out.z - all[i + 2]), h = out.y - all[i + 1], top = all[i + 1] + all[i + 3] + .52; if (d < .74 && d > .05) { /* and clear of the shoulders and arms of whoever stands beside them */ const by = w * (.74 - d) * .8 * seg(d, .05, .35) * seg(h, -.5, 0) * (1 - seg(h, all[i + 3], all[i + 3] + .5)) / d; out.x += (out.x - all[i]) * by; out.z += (out.z - all[i + 2]) * by; } if (d < .9 && out.y < top) out.y += w * (top - out.y) * (1 - seg(d, .4, .9)) * seg(out.y - all[i + 1], -.6, .4); }
  return out;
}
const p0 = new T.Vector3(), p1 = new T.Vector3(), p2 = new T.Vector3();
/** Moves `at` to where this bat is drawn, leans it into its turns, and gives the way it faces. A dead one drops from there and comes to lie where the battle has it. */
export function flutter(r: Recording, slot: number, tick: number, s: State, yaw: number, at: T.Vector3): number {
  const by = s.dead > 0 ? 1 - seg(s.dead, 0, .35) : 1; if (by <= 0) return yaw; if (s.dead > 0) tick = Math.max(r.bodies[slot].born, Math.ceil(tick - s.dead * 60) - 1); const all = crowd(r, tick); flits(r, slot, tick, all, p0); pose(r, slot, tick, frameAt(r, tick), it); clear(r, tick, it[1], p0); at.x += (p0.x - it[0]) * by; at.y += (p0.y - it[1]) * by; at.z += (p0.z - it[2]) * by;
  const { n, u } = dart(slot, tick); spot(r, slot, n, p0); spot(r, slot, n - 1, p1); spot(r, slot, n + 1, p2);
  /* it swings round to where it goes as it sets out, and leans into that */ const was = Math.atan2(p0.x - p1.x, p0.z - p1.z), turn = wrap(Math.atan2(p2.x - p0.x, p2.z - p0.z) - was); s.bank += (-Math.max(-.72, Math.min(.72, turn)) * Math.sin(Math.PI * seg(u, 0, 16)) - s.bank) * by; s.dart = u / (20 + slot * 3 % 8); s.nose = .68 - 1.05 * seg(u, -1, 5) * (1 - seg(u, 5, 12)) + .16 * seg(u, 7, 12) * (1 - seg(u, 13, 20)); return yaw + wrap(was + turn * seg(u, -2, 9) - yaw) * by;
}
/** Bats in somebody's face: how close, from which side (left is above 0) and from how far in front. Undefined when there are none. */
export type Beset = { by: number; side: number; front: number; /** how nearly its claws are on them */ close?: number; /** it is a bigger thing that comes down on them from above */ over?: boolean; /** it lands beside them */ lands?: boolean; /** they hold a bow */ bow?: boolean };
/** A wyvern as it comes down beside people: how much of a fright it gives, 0 to 1, gone soon after it stands. */
export const frights = (s: State) => s.dead ? 0 : s.air > .5 ? .62 * seg(s.flare, .3, 1) * seg(-s.climb, .1, .6) : (.62 + .38 * seg(s.foot, 0, .1)) * (1 - seg(s.foot, .25, 1.1));
/** Somebody a harpy or an eagle is about to seize sees it in the last moment. */
export function stooped(birds: readonly T.Vector3[], x: number, y: number, z: number, yaw: number): Beset | undefined {
  let by = 0, side = 0, front = 0, close = 0; for (const b of birds) { const dx = b.x - x, dz = b.z - z, l = Math.hypot(dx, dz), near = (1 - seg(l, 1, 2.5)) * seg(b.y - y, .3, .8) * (1 - seg(b.y - y, 3, 4)); if (near <= by) continue; by = near; close = 1 - seg(l, .02, .62); side = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(l, .3); front = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.max(l, .3); }
  return by > .01 ? { by, side, front, close, over: true } : undefined;
}
/** Whoever is within a few steps of where a wyvern comes down starts back from it, each a little after the other. */
export function starts(landers: readonly { at: T.Vector3; by: number }[], x: number, y: number, z: number, yaw: number): Beset | undefined {
  for (const { at, by } of landers) { const dx = at.x - x, dz = at.z - z, l = Math.hypot(dx, dz), near = seg(by, l * .02, .9 + l * .02) * (1 - seg(l, 4.2, 6)) * (1 - seg(at.y - y, 2, 3)); if (near > .01) return { by: near, side: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(l, .3), front: (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.max(l, .3), over: true, lands: true }; }
}
export function beset(bats: readonly T.Vector3[], x: number, y: number, z: number, yaw: number, tall: number): Beset | undefined {
  let by = 0, side = 0, front = 0, sum = 0; for (const b of bats) { const dx = b.x - x, dz = b.z - z, near = 1 - seg(Math.hypot(dx, dz, (b.y - y - tall * .9) * .8), .65, 1.5); if (near <= 0) continue; by = Math.max(by, near); sum += near; side += near * (dx * Math.cos(yaw) - dz * Math.sin(yaw)); front += near * (dx * Math.sin(yaw) + dz * Math.cos(yaw)); }
  if (!by) return; const l = Math.hypot(side, front, .25 * sum); return { by, side: side / l, front: front / l };
}

/** Whether what it stands on here is wood. */
function boards(r: Recording, tick: number, at: T.Vector3) { const fi = frameAt(r, tick); return r.bodies.some(b => b && (b.kind === 'board' || b.kind === 'bridge') && alive(b, tick) && pose(r, b.slot, tick, fi, it) && Math.abs(it[1] + b.dims[1] / 2 - at.y) < .3 && Math.hypot(it[0] - at.x, it[2] - at.z) < 1.4); }
/** What was last seen of a flyer: the wing beat it was in, the quarter of its stride, whether it stood. */
export type Told = { tick: number; beat: number; paw: number; up: boolean; /** how far along its bite was */ bite: number; /** nothing of it on the ground */ clear: boolean; /** seconds since it landed */ foot: number };
/** Notes the wings as they beat down, the paws and claws as they come down, and the landing. A flock is heard as one now and then, not wing by wing. */
export function tells(k: Told | undefined, type: string, slot: number, tick: number, s: State, at: T.Vector3, out: Noise[], r?: Recording): Told {
  const bat = type === 'batSwarm', walks = type === 'griffin' || type === 'wyvern', now = { tick, beat: Math.floor(bat ? tick / 75 + slot * .37 : s.beat - .15), paw: Math.floor(s.gait * (type === 'griffin' ? 4 : 2)), up: s.air > (type === 'griffin' ? .24 : .5) /* a griffin is heard as its front claws come down */, bite: s.blow ? s.swung : 0, clear: s.air > .97, foot: s.foot };
  if (!k || tick <= k.tick || tick - k.tick > 12 || s.dead || out.length > 60) return now; const say = (what: Noise['what'], speed: number) => out.push({ what, type, x: at.x, y: at.y, z: at.z, speed });
  if (type === 'griffin' && !now.up) { /* it shakes its feathers out, and is out of breath */ const past = (t: number) => k.foot < t && s.foot >= t; if (past(.88)) say('ruffle', 1); if (past(1.3)) say('beastbreath', 1); }
  if (k.bite && k.bite < .55 && now.bite >= .55) { say('jaws', 1); say('step', 2); /* its whole weight comes down on the foot it lunges on to */ } if (now.up && now.beat !== k.beat && (bat || s.flap > .3)) say('wing', s.flap); if (type === 'griffin' && k.clear && !now.clear && now.up) say('step', 5); if (walks && k.up && !now.up) say('settle', r && boards(r, tick, at) ? 2 : 1); else if (type === 'griffin' && !now.up && s.air < .1 && now.paw !== k.paw && Math.abs(s.v) > .3) say('step', Math.abs(s.v));
  return now;
}
