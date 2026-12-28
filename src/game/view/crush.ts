// How far down a rock, a log or a deck has really come over the one it kills, so that nobody is flat before it is on them.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { POSE, frameAt, indexOf, pose, type Recording } from '../recording.ts';
import { sole } from './contact.ts';
import type { BodyMeta } from '../../sim/tune.ts';

const P = new Float32Array(POSE), Q = new Quaternion(), M = new Matrix4(), O = new Vector3(), D = new Vector3();
/** Ticks after which a weight has come to rest. */
const REST = 300;
/** Nothing over them: more than a man is tall. And how far it comes down on them in a tick at the most, so that what swings in from the side presses and does not snap. */
const CLEAR = 2, SINK = .14, /** a rock drops on them as fast as it falls */ DROPS = .32;
/** How high the underside of a body is over a point on the ground. Infinite where it does not reach. Leaves its pose in P. */
export function underside(b: BodyMeta, x: number, z: number) {
  const dx = x - P[0], dz = z - P[2], r = b.dims[0];
  if (b.kind === 'boulder') { const s = r * r - dx * dx - dz * dz; return s > 0 ? P[1] - Math.sqrt(s) : Infinity; }
  // a ray straight up through the box, seen from the box
  M.makeRotationFromQuaternion(Q.set(P[3], P[4], P[5], P[6]).invert()); O.set(dx, -50, dz).applyMatrix4(M); D.set(0, 1, 0).applyMatrix4(M); let near = -1e9, far = 1e9;
  for (let k = 0; k < 3; k++) {
    const half = b.kind === 'log' && k !== 1 ? r : b.dims[k] / 2, o = O.getComponent(k), d = D.getComponent(k);
    if (Math.abs(d) < 1e-6) { if (Math.abs(o) > half) return Infinity; continue; }
    const a = (-half - o) / d, c = (half - o) / d; near = Math.max(near, Math.min(a, c)); far = Math.min(far, Math.max(a, c));
  }
  return near < far ? P[1] - 50 + near : Infinity;
}
/** Whether anything heavy is over an arm (`end` 1) or a leg (-1) on one side (`left` 1 or -1) of whoever goes down in this slot, measured the way they will lie. */
export function weighs(r: Recording, slot: number, by: string, tick: number, end: number, left: number) {
  const fi = frameAt(r, tick), killer = r.bodies[indexOf(r).slot.get(by) ?? -1]; if (!killer || !pose(r, slot, tick, fi, P)) return false;
  const [px, , pz, qx, qy, qz, qw] = P, out = left * (end > 0 ? .3 : .11), ux = qx * qy - qw * qz, uz = qy * qz + qw * qx, along = end * .5 / Math.max(.01, Math.hypot(ux, uz)), x = px + along * ux + out * (1 - 2 * (qy * qy + qz * qz)), z = pz + along * uz + out * 2 * (qx * qz - qw * qy), high = P[1];
  // a limb is as long as the thing is wide: near enough counts
  return r.bodies.some(b => b && (b === killer || killer.kind !== 'boulder' && (b.kind === 'board' || b.kind === 'log')) && tick >= b.born && tick < b.died && pose(r, b.slot, tick, fi, P) && Math.abs(P[0] - x) + Math.abs(P[2] - z) < 6 && [0, .22, -.22].some(d => underside(b, x + d, z) < high + .5 || underside(b, x, z + d) < high + .5));
}
interface Weight { from: number; low: number[] }
const known = new WeakMap<Recording, Map<number, Weight>>();
/** The lowest anything heavy has been over whoever lies in this slot since they were struck, up to a tick: how far over the ground they are on, or CLEAR. Worked out once per tick. */
export function weightOver(r: Recording, slot: number, by: string, from: number, tick: number) {
  let all = known.get(r); if (!all) known.set(r, all = new Map()); let w = all.get(slot); if (!w || w.from !== from) all.set(slot, w = { from, low: [] });
  const ix = indexOf(r), killer = r.bodies[ix.slot.get(by) ?? -1], n = Math.min(REST, Math.floor(tick - from)); if (!killer || n < 0) return CLEAR;
  // a recording that is still being made ends somewhere between its last two pictures
  const last = Math.min(n, r.frames[r.frames.length - 1].tick - from);
  for (let i = w.low.length; i <= last; i++) {
    const t = from + i, fi = frameAt(r, t); const was = w.low[i - 1] ?? CLEAR; let low = Infinity, floor = 0;
    if (pose(r, slot, t, fi, P)) {
      const x = P[0], z = P[2], ux = 2 * (P[3] * P[4] - P[6] * P[5]), uz = 2 * (P[4] * P[5] + P[6] * P[3]); floor = sole(P, r.bodies[slot].dims);
      for (const b of r.bodies) {
        if (!b || b !== killer && (killer.kind === 'boulder' || b.kind !== 'board' && b.kind !== 'log') || t < b.born || t >= b.died || !pose(r, b.slot, t, fi, P) || Math.abs(P[0] - x) + Math.abs(P[2] - z) > 6) continue;
        if (b !== killer && P[1] < floor + .5) continue; // lies on the ground itself
        for (let k = -1; k <= 1; k++) low = Math.min(low, underside(b, x + k * .5 * ux, z + k * .5 * uz));
      }
    }
    w.low[i] = Math.min(was, Math.max(low - floor, was - (killer.kind === 'boulder' ? DROPS : SINK)));
  }
  return w.low[Math.max(0, Math.min(n, w.low.length - 1))] ?? CLEAR;
}

/** The wood over somebody it struck who still holds it up, as it is at one tick. */
export interface Roof { /** when it struck */ from: number; /** its underside, over the ground he stands on */ over: number; /** and how high he still holds up what he has of it: nobody straightens up again once it has him down */ high: number; /** which way up the piece over him is */ q?: number[]; /** where he is under it: he stays where he was struck and is shoved along to where the battle has him */ x: number; z: number; /** when it had come down all the way on him */ crushed?: number; /** or had left him behind */ gone?: number }
const roofs = new WeakMap<Recording, Map<number, Roof[]>>();
/** Under this height nobody holds anything up any more: it lies on those who lie there. */
export const SPENT = .95;
/** What a deck does over whoever it struck, read tick by tick from the recording. Nothing if it never was over him. */
export function roofOver(r: Recording, slot: number, by: string, from: number, tick: number): Roof | undefined {
  let all = roofs.get(r); if (!all) roofs.set(r, all = new Map()); let l = all.get(slot); if (!l || l[0]?.from !== from) all.set(slot, l = []);
  const ix = indexOf(r), killer = r.bodies[ix.slot.get(by) ?? -1], last = Math.min(tick, from + REST, r.frames[r.frames.length - 1].tick); if (!killer || tick < from) return;
  for (let t = from + l.length; t <= last; t++) {
    const fi = frameAt(r, t); if (!pose(r, slot, from, frameAt(r, from), P)) return; let x = P[0], z = P[2]; const floor = P[1] - r.bodies[slot].dims[0] - r.bodies[slot].dims[1];
    if (pose(r, slot, t, fi, P)) { const u = Math.min(1, Math.max(0, (t - from - 30) / 55)), k = u * u * (3 - 2 * u); x += (P[0] - x) * k; z += (P[2] - z) * k; }
    const o: Roof = { from, over: Infinity, high: 0, x, z, crushed: l.at(-1)?.crushed, gone: l.at(-1)?.gone };
    for (const b of r.bodies) {
      if (!b || b !== killer && b.kind !== 'board' && b.kind !== 'log' || t < b.born || t >= b.died || !pose(r, b.slot, t, fi, P) || Math.abs(P[0] - x) + Math.abs(P[2] - z) > 6 || P[1] < floor + .5) continue;
      const slope = .2 * Math.hypot(2 * (P[3] * P[4] - P[6] * P[5]), 2 * (P[4] * P[5] + P[6] * P[3])); // the fists and the bent back reach further than the column does
      for (const [dx, dz] of COLUMN) { const h = underside(b, x + dx, z + dz) - floor - slope; if (h > 0 && h < o.over) { o.over = h; o.q = [P[3], P[4], P[5], P[6]]; } }
    }
    o.high = Math.min(o.over, (l.at(-1)?.high ?? 2) + .004); if (!o.q) o.q = l.at(-1)?.q;
    l.push(o); if (o.crushed ?? o.gone) continue;
    if (Math.min(o.over, weightOver(r, slot, by, from, t)) < SPENT) o.crushed = t; else if (l.length > 2 && !l.slice(-3).some(q => q.over < (t - from > 44 + 7 * (slot % 6) ? 1.93 : 2.3))) o.gone = t; // what stays up there for good nobody holds for long: one after the other gives
  }
  return l.length < 3 || l.slice(0, 3).some(q => q.over < 2.3) ? l[Math.min(tick - from, l.length - 1)] : undefined;
}
const COLUMN = [[0, 0], [.25, 0], [-.25, 0], [0, .25], [0, -.25]];
