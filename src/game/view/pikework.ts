// What a pikeman's body does with four metres of ash when something heavy runs onto the point: read off the recording, so that it is the same whenever one looks.
import { ANIM, HZ, QS, STRIDE, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, indexOf, pose, POSE, since, type Recording } from '../recording.ts';
import { GP, GW, GX, GY, GZ, HP, HY, J, RH, RK, TP, TR, TY, sway } from './people.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
/** Somebody has run onto a pike. That is a hit nobody drew back for. */
export interface Knock { tick: number; slot: number }
const known = new WeakMap<Recording, { n: number; list: Knock[] }>(), A = new Float32Array(POSE), B = new Float32Array(POSE);
export function knocks(r: Recording) {
  const all = indexOf(r).exchanges; let k = known.get(r); if (!k || k.n > all.length) known.set(r, k = { n: 0, list: [] });
  for (; k.n < all.length; k.n++) {
    const e = all[k.n]; if (e.result !== 'hit' || r.bodies[e.from]?.type !== 'pikeman') continue; let drew = false;
    for (let i = k.n - 1; i >= 0 && all[i].tick > e.tick - 60; i--) if (all[i].from === e.from && all[i].result === 'windup' && all[i].tick < e.tick - 10) { drew = true; break; }
    if (!drew) k.list.push({ tick: e.tick, slot: e.from });
  }
  return k.list;
}
const LONG = 48, codeAt = (r: Recording, slot: number, i: number) => { const f = r.frames[i]; return f && slot < f.n ? f.xf[slot * STRIDE + 8] * 2 / QS : -1; };
/** What the pose has to know. jolt: 0 to 1 while he is driven back, and age: ticks since then. low: whether the point has been down a moment ago, so that it need not come down from upright again.
 *  mates: whoever of his own stands before him, how far to his left and how far ahead, so that his shaft goes between their heads. mine: it ran onto his own point and not onto his neighbour's. */
export interface Pike { jolt: number; age: number; low: boolean; mates: number[]; mine: boolean }
export function pikeOf(r: Recording, b: BodyMeta, tick: number, code: number): Pike {
  const p: Pike = { jolt: 0, age: LONG, low: false, mates: [], mine: false }, list = knocks(r);
  for (let i = since(list, tick - LONG - 14); i < list.length && list[i].tick <= tick; i++) {
    const k = list[i]; let n = tick - k.tick, by = 1; if (k.slot !== b.slot) { if (r.bodies[k.slot]?.side !== b.side || !pose(r, b.slot, k.tick, frameAt(r, k.tick), A) || !pose(r, k.slot, k.tick, frameAt(r, k.tick), B) || Math.hypot(A[0] - B[0], A[2] - B[2]) > 1.6) continue; by = .7; n -= 4 + Math.floor((b.slot * .618 + k.tick * .37) % 1 * 10); /* it comes to each of them a little later than to him, and never to two at once */ if (n < 0) continue; }
    const at = by * seg(n, 0, 5) * (1 - seg(n, 13, LONG)); if (at >= p.jolt) { p.jolt = at; p.age = n; p.mine = k.slot === b.slot; }
  }
  if (code === ANIM.wall || code === ANIM.roof || code === ANIM.move) for (let i = frameAt(r, tick), end = i - 50; i >= 0 && i > end; i--) { const c = codeAt(r, b.slot, i), q = Math.floor(c + 1e-3); if (q === ANIM.strike || (q === ANIM.wall || q === ANIM.roof) && c - q > .4) { p.low = true; break; } }
  if (code === ANIM.wall || code === ANIM.roof) mates(r, b, tick, p.mates);
  return p;
}
/** 0 to 1: how far he has gone over from the wall of points to a fight of his own. He takes a few ticks to step up to his man. */
export function leaves(r: Recording, slot: number, tick: number) {
  for (let i = frameAt(r, tick); i >= 0 && r.frames[i].tick > tick - 10; i--) { const q = Math.floor(codeAt(r, slot, i) + 1e-3); if (q === ANIM.wall || q === ANIM.roof) return seg(tick - r.frames[i].tick, 0, 10); }
  return 1;
}
function mates(r: Recording, b: BodyMeta, tick: number, out: number[]) {
  const fi = frameAt(r, tick); if (!pose(r, b.slot, tick, fi, A)) return; const f = Math.atan2(2 * (A[3] * A[5] + A[4] * A[6]), 1 - 2 * (A[3] * A[3] + A[4] * A[4])), s = Math.sin(f), c = Math.cos(f);
  for (const o of r.bodies) { if (!o || o === b || o.type !== 'pikeman' || o.side !== b.side || o.died <= tick || !pose(r, o.slot, tick, fi, B)) continue; const x = B[0] - A[0], z = B[2] - A[2], ahead = x * s + z * c, left = x * c - z * s; if (ahead > .35 && ahead < 2.4 && Math.abs(left) < .9) out.push(left, ahead + .22); }
}
/** Of whoever is drawn next. */
let now: Pike | undefined; export const takesPike = (p?: Pike) => { now = p; }, lowered = () => !!now?.low;
const ROOM = .58;
/** Turns and lifts the shaft until it goes past the heads of the men in front with a hand's breadth to spare, on the side where it is already. */
export function between() {
  const m = now?.mates; if (!m?.length) return; let lo = -.6, hi = .6;
  for (let i = 0; i < m.length; i += 2) { const far = Math.max(.4, m[i + 1] - J[GZ]), at = (m[i] - J[GX]) / far, w = (m[i + 1] < .95 ? .28 : ROOM) / far; if (at + w < lo || at - w > hi) continue; if (at > J[GW]) hi = Math.min(hi, at - w); else lo = Math.max(lo, at + w); }
  const was = J[GW]; J[GW] = lo > hi ? (lo + hi) / 2 : clamp(was, lo, hi); const tight = clamp(Math.max((lo - hi) * 6, Math.abs(J[GW] - was) * 4), 0, 1); J[GP] -= .1 * tight; J[GY] += .06 * tight; // no gap wide enough: over their heads
}
/** Sets the right boot down d metres further back than the pose has it, lifted by up. */
function rearFoot(d: number, up: number) {
  const a = .41, b = .333, back = a * Math.sin(J[RH]) + b * Math.sin(J[RH] + J[RK]) + d, down = a * Math.cos(J[RH]) + b * Math.cos(J[RH] + J[RK]) - up, k = Math.acos(clamp((back * back + down * down - a * a - b * b) / (2 * a * b), -1, 1));
  J[RH] = Math.atan2(back, down) - Math.atan2(b * Math.sin(k), a + b * Math.cos(k)); J[RK] = k;
}
/** The weight throws him back: the shoulder is driven round, the rear boot goes back once and catches him, and he comes up again against it. A butt that is in the ground stays there. */
export function driven(set = false) {
  const k = now?.jolt ?? 0; if (k < .01) return; const n = now!.age, shake = Math.exp(-n / 9) * Math.sin(n * .8) * k, step = seg(n, 4, 13) * (1 - seg(n, 30, 42)), up = .1 * (Math.sin(Math.PI * clamp((n - 4) / 9, 0, 1)) + .6 * Math.sin(Math.PI * clamp((n - 30) / 12, 0, 1)));
  J[TP] -= .42 * k; J[TY] -= .3 * k + .1 * shake; J[TR] += .1 * k; J[HP] += .4 * k; J[HY] -= .05 * k; sway(-.3 * k); rearFoot(.26 * step, up);
  if (set) { J[GP] -= .05 * k + .03 * shake; J[GZ] -= .06 * k; } else { J[GZ] -= .16 * k; J[GY] += .03 * k; J[GP] -= .06 * k + .04 * shake; }
}
/** On the march the shaft gives under its own weight at every step. */
let give = 0; export const gives = (by: number) => { give = by; };
/** How far the middle of the shaft is bent up, metres: ash bends once, a little and stiffly, and is straight again. */
export const bentPike = () => { const n = now?.age ?? LONG; return n >= LONG || !now!.jolt || !now!.mine ? give : .14 * seg(n, 0, 4) * (1 - seg(n, 7, 20)); };
/** For the shader, through bite like the bows. */
export const biteOf = (bend: number) => -190 + bend;
/** Where the heel digs in, and what is thrown up there. */
export function heels(r: Recording, tick: number, dust: (at: readonly number[], secs: number, key: number) => void) {
  const list = knocks(r); for (let i = since(list, tick - 70); i < list.length && list[i].tick + 3 <= tick; i++) { const k = list[i]; if (!pose(r, k.slot, k.tick, frameAt(r, k.tick), A)) continue; const f = Math.atan2(2 * (A[3] * A[5] + A[4] * A[6]), 1 - 2 * (A[3] * A[3] + A[4] * A[4])), b = r.bodies[k.slot]!; dust([A[0] - .5 * Math.sin(f), A[1] - b.dims[0] - b.dims[1] + .05, A[2] - .5 * Math.cos(f)], (tick - k.tick - 3) / HZ, k.tick * 13 + k.slot); }
}
