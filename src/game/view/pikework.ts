// What a pikeman's body does with four metres of ash when something heavy runs onto the point: read off the recording, so that it is the same whenever one looks.
import { ANIM, HZ, QS, STRIDE, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, indexOf, pose, POSE, since, type Recording } from '../recording.ts';
import { GP, GW, GX, GY, GZ, HP, HW, HY, J, PL, PR, RH, RK, TP, TR, TY, sway } from './people.ts';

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
const LONG = 84, codeAt = (r: Recording, slot: number, i: number) => { const f = r.frames[i]; return f && slot < f.n ? f.xf[slot * STRIDE + 8] * 2 / QS : -1; };
/** What the pose has to know. jolt: 0 to 1 while he is driven back, and age: ticks since then. low: whether the point has been down a moment ago, so that it need not come down from upright again.
 *  mates: whoever of his own stands before him, how far to his left and how far ahead, so that his shaft goes between their heads. mine: it ran onto his own point and not onto his neighbour's. foe: whom he thrusts at: how far round to his left, how far off and how high over his soles. */
export interface Pike { jolt: number; age: number; low: boolean; mates: number[]; mine: boolean; foe?: { turn: number; far: number; high: number } }
export function pikeOf(r: Recording, b: BodyMeta, tick: number, code: number): Pike {
  const p: Pike = { jolt: 0, age: LONG, low: false, mates: [], mine: false }, list = knocks(r);
  for (let i = since(list, tick - LONG - 14); i < list.length && list[i].tick <= tick; i++) {
    const k = list[i]; let n = tick - k.tick, by = 1; if (k.slot !== b.slot) { if (r.bodies[k.slot]?.side !== b.side || !pose(r, b.slot, k.tick, frameAt(r, k.tick), A) || !pose(r, k.slot, k.tick, frameAt(r, k.tick), B) || Math.hypot(A[0] - B[0], A[2] - B[2]) > 1.6) continue; by = .7; n -= 4 + Math.floor((b.slot * .618 + k.tick * .37) % 1 * 10); /* it comes to each of them a little later than to him, and never to two at once */ if (n < 0) continue; }
    const at = by * seg(n, -2, 3) * (1 - seg(n, 18, LONG)); if (at >= p.jolt) { p.jolt = at; p.age = n; p.mine = k.slot === b.slot; }
  }
  if (code === ANIM.wall || code === ANIM.roof || code === ANIM.move) for (let i = frameAt(r, tick), end = i - 50; i >= 0 && i > end; i--) { const c = codeAt(r, b.slot, i), q = Math.floor(c + 1e-3); if (q === ANIM.strike || (q === ANIM.wall || q === ANIM.roof) && c - q > .4) { p.low = true; break; } }
  if (code === ANIM.wall || code === ANIM.roof) { mates(r, b, tick, p.mates); p.foe = aims(r, b, tick); }
  return p;
}
/** 0 to 1: how far he has gone over from the wall of points to a fight of his own. He takes a few ticks to step up to his man. */
export function leaves(r: Recording, slot: number, tick: number) {
  for (let i = frameAt(r, tick); i >= 0 && r.frames[i].tick > tick - 10; i--) { const q = Math.floor(codeAt(r, slot, i) + 1e-3); if (q === ANIM.wall || q === ANIM.roof) return seg(tick - r.frames[i].tick, 0, 10); }
  return 1;
}
/** Whom he has drawn back for, where that one is now. */
function aims(r: Recording, b: BodyMeta, tick: number) {
  const all = indexOf(r).exchanges; for (let i = since(all, tick + 1) - 1; i >= 0 && all[i].tick > tick - 66; i--) {
    const e = all[i]; if (e.from !== b.slot || e.result !== 'windup') continue; const t = Math.min(tick, e.tick + 37), fi = frameAt(r, t); if (!pose(r, b.slot, tick, frameAt(r, tick), A) || !pose(r, e.to, t, fi, B)) return;
    const f = Math.atan2(2 * (A[3] * A[5] + A[4] * A[6]), 1 - 2 * (A[3] * A[3] + A[4] * A[4])), x = B[0] - A[0], z = B[2] - A[2], turn = Math.atan2(x, z) - f; return { turn: clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -.6, .6), far: Math.hypot(x, z), high: B[1] + .15 - A[1] + b.dims[0] + b.dims[1] };
  }
}
function mates(r: Recording, b: BodyMeta, tick: number, out: number[]) {
  const fi = frameAt(r, tick); if (!pose(r, b.slot, tick, fi, A)) return; const f = Math.atan2(2 * (A[3] * A[5] + A[4] * A[6]), 1 - 2 * (A[3] * A[3] + A[4] * A[4])), s = Math.sin(f), c = Math.cos(f);
  for (const o of r.bodies) { if (!o || o === b || o.type !== 'pikeman' || o.side !== b.side || o.died <= tick || !pose(r, o.slot, tick, fi, B)) continue; const x = B[0] - A[0], z = B[2] - A[2], ahead = x * s + z * c, left = x * c - z * s; if (ahead > .35 && ahead < 2.4 && Math.abs(left) < .9) out.push(left, ahead + .22); }
}
/** Of whoever is drawn next. */
let now: Pike | undefined; export const takesPike = (p?: Pike) => { now = p; }, lowered = () => !!now?.low;
const ROOM = .5;
/** Turns and lifts the shaft until it goes past the heads of the men in front with a hand's breadth to spare, on the side where it is already. */
export function between() {
  const m = now?.mates; if (!m?.length) return; let lo = -.6, hi = .6;
  for (let i = 0; i < m.length; i += 2) { const far = Math.max(.4, m[i + 1] - J[GZ]), at = (m[i] - J[GX]) / far, w = (m[i + 1] < .95 ? .28 : ROOM) / far; if (at + w < lo || at - w > hi) continue; if (at > J[GW]) hi = Math.min(hi, at - w); else lo = Math.max(lo, at + w); }
  const was = J[GW]; J[GW] = lo > hi ? (lo + hi) / 2 : clamp(was, lo, hi); const tight = clamp(Math.max((lo - hi) * 6, Math.abs(J[GW] - was) * 4), 0, 1); J[GY] -= .06 * tight; // no gap wide enough: beneath their chins
}
/** Sets the right boot down d metres further back than the pose has it, lifted by up. */
function rearFoot(d: number, up: number) {
  const a = .41, b = .333, back = a * Math.sin(J[RH]) + b * Math.sin(J[RH] + J[RK]) + d, down = a * Math.cos(J[RH]) + b * Math.cos(J[RH] + J[RK]) - up, k = Math.acos(clamp((back * back + down * down - a * a - b * b) / (2 * a * b), -1, 1));
  J[RH] = Math.atan2(back, down) - Math.atan2(b * Math.sin(k), a + b * Math.cos(k)); J[RK] = k;
}
const put = (i: number, v: number, by: number) => { J[i] += (v - J[i]) * by; };
/** The second rank holds the shaft level under the right armpit, at the height of the breast: over the shoulders of the men in front, and nowhere near his own face. */
export function shoulders(by: number) { put(TP, .14, by); put(TY, -.8, by); put(TR, 0, by); put(HW, .72, by); put(HP, -.06, by); put(GX, -.27, by); put(GY, 1.2, by); put(GZ, .2, by); put(GP, -.05, by); put(GW, .02, by); put(PR, -.36, by); put(PL, .4, by); }
/** A thrust: the rear hand draws the shaft back, the hips and the shoulder drive it, and it runs out through the front hand, which stays where it is, until the two hands all but meet; then it is hauled in again.
 *  Everybody winds up and comes back in his own time, but the point is out on the tick that counts. u: 0 to 1 of it. */
export function stabs(u: number, seed: number, rear: boolean) {
  const own = seed * 7.31 % 1, late = seed * 17.9 % 1, x = clamp((u - .4) / .15, 0, 1), out = x * x * (1 - seg(u, .59 + .1 * late, .84 + .15 * late)), back = seg(u, .02 + .12 * own, .18 + .18 * own) * (1 - x), foe = now?.foe, on = seg(u, .05, .38) * (1 - seg(u, .72, .98)), front = J[GZ] + J[PL], reach = foe ? clamp(foe.far - 2.75, .34, .62) : .55;
  if (foe) { const up = Math.atan2(foe.high - J[GY], foe.far); put(GW, foe.turn, on); put(GP, -clamp(up, rear ? -.04 : -.22, .2), on); }
  J[TY] += -.35 * back + .95 * out; J[HW] += .25 * back - .72 * out; J[TP] += -.08 * back + .2 * out; J[TR] += -.05 * out; sway(-.15 * back + .26 * out);
  J[GZ] += -.26 * back + reach * out; J[GY] += .02 * back - .04 * out; J[PL] = Math.max(J[PR] + .17, front + .05 * out - J[GZ]);
}
/** How quickly his arms come after what the pose wants of them: a blow and a shock are there at once. */
export const brisk = (p: number) => p > .5 || now && now.jolt > .01 && now.age < 24 ? 60 : 13;
/** The weight throws him back: the shoulder is driven round, the rear boot goes back once and catches him, and he comes up again against it. A butt that is in the ground stays there. */
export function driven(set = false) {
  const k = now?.jolt ?? 0; if (k < .01) return; const n = now!.age, shake = Math.exp(-n / 9) * Math.sin(n * .8) * k, step = seg(n, 3, 12) * (1 - seg(n, 46, 60)), up = .1 * (Math.sin(Math.PI * clamp((n - 3) / 9, 0, 1)) + .6 * Math.sin(Math.PI * clamp((n - 46) / 14, 0, 1)));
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
