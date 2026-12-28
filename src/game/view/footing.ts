// People on a deck that gives way, and under it: they fight for their balance, crouch, claw at the planks and slide, and whoever is
// beneath ducks. All of it is read off the recording at the tick asked for, so that it is the same whenever one looks.
import { Quaternion, Vector3 } from 'three';
import { ANIM, HZ, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, pose, POSE, rootId, since, type Recording } from '../recording.ts';
import { GIVES, manner, OVER, sprawls } from './aslide.ts';
import { sole } from './contact.ts';
import type { Lost } from './bearPose.ts';
import type { Fate } from './gore.ts';
import { flail, GL, GR, HP, HW, J, LE, LH, LK, LX, LZ, RE, RH, RK, RX, RZ, TP, TR, TY, HY } from './people.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** Ticks for which a deck that has moved is watched. */
const WATCH = 10 * HZ;
const A = new Float32Array(POSE), B = new Float32Array(POSE), D = new Float32Array(POSE), Q = new Quaternion(), N = new Vector3(), P = new Vector3();
/** slip: how far the balance is gone, 0 to 1. ahead, side: which way is down the slope, seen from him, side to his left. air: how free he falls. duck: how low he is under what comes down.
 *  lie: how far he is off his feet, and how (see aslide.ts). slope: of the deck, radians. gap: how high it is over his soles. floor: how high the ground is right under him. tuck: how far he is rolled up, from the way he slid to the way he comes to lie. */
export interface Footing { slip: number; ahead: number; side: number; air: number; duck: number; lie: number; how: number; slope: number; gap: number; floor: number; tuck?: number }
/** The decks that have moved of late, and since when. The same list for everybody at one tick. */
let of: Recording | undefined, at = -1, loose: { b: BodyMeta; from: number }[] = [];
export function moving(r: Recording, tick: number) {
  if (r === of && tick === at) return loose; of = r; at = tick; loose = []; let first: Map<string, number> | undefined;
  for (let i = since(r.events, tick - WATCH); i < r.events.length && r.events[i].tick <= tick; i++) { const e = r.events[i]; if (e.type !== 'shift') continue; const id = rootId(e.id); if (!(first ??= new Map()).has(id)) first.set(id, e.tick); }
  if (first) for (const b of r.bodies) { if (b?.kind !== 'board' || tick < b.born || tick >= b.died) continue; const from = first.get(rootId(b.id)); if (from !== undefined) loose.push({ b, from }); }
  return loose;
}
/** Ticks for which a slide still tells: nobody stands straight up again the moment he has slid off. */
const TELLS = 30, KEEP = 128, ROW = 8, DOWN = 14; // it takes him that many ticks to go down
/** What was read of late, by slot: the tick, slip, ahead, side, duck, slope, gap and whether he is falling. Once the frame after a tick is there, that tick never reads differently. */
const reads = new WeakMap<Recording, Map<number, Float32Array>>(), row = new Float32Array(ROW);
/** One tick by itself: how far the deck under him has gone, which way is down, and what is coming down on him. */
function read(r: Recording, b: BodyMeta, t: number) {
  let of = reads.get(r); if (!of) reads.set(r, of = new Map()); let o = of.get(b.slot); if (!o) of.set(b.slot, o = new Float32Array(KEEP * ROW).fill(-1)); const i = Math.floor(t % KEEP) * ROW /* the picture is often between two ticks */; if (o[i] === t) return o.subarray(i, i + ROW);
  const fi = frameAt(r, t), out = fi + 1 < r.frames.length ? o.subarray(i, i + ROW) : row; out.fill(0); out[0] = t; const decks = moving(r, t); if (t < b.born || !decks.length || !pose(r, b.slot, t, fi, A)) return out;
  if (pose(r, b.slot, t - 5, frameAt(r, t - 5), B) && (B[1] - A[1]) * HZ / 5 > 1.2) out[7] = 1;
  const x = A[0], y = sole(A, b.dims), z = A[2], face = Math.atan2(2 * (A[3] * A[5] + A[4] * A[6]), 1 - 2 * (A[3] * A[3] + A[4] * A[4]));
  for (const { b: d, from } of decks) {
    if (t < from || !pose(r, d.slot, t, fi, D) || Math.abs(D[0] - x) + Math.abs(D[2] - z) > 4) continue;
    Q.set(D[3], D[4], D[5], D[6]); N.set(0, 1, 0).applyQuaternion(Q); if (N.y < 0) N.negate(); if (N.y < .05) continue;
    // how high its upper face is over his soles, right where he is, if it reaches that far
    const h = D[1] + (d.dims[1] / 2 - N.x * (x - D[0]) - N.z * (z - D[2])) / N.y - y; P.set(x - D[0], y + h - D[1], z - D[2]).applyQuaternion(Q.invert()); const beyond = Math.max(Math.abs(P.x) - d.dims[0] / 2, Math.abs(P.z) - d.dims[2] / 2); if (beyond > 1.1) continue;
    if (h > 1 && h < 3.2) out[4] = Math.max(out[4], (1 - seg(beyond, .4, 1.1)) * seg(t, from + 2, from + 14) * (1 - seg(t, from + 80, from + 120)));
    if (Math.abs(h) > .5 || beyond > .2) continue; const flat = Math.hypot(N.x, N.z);
    // it tips, or it goes down under him all in one piece
    const by = Math.max(seg(Math.acos(Math.min(1, N.y)), .13, .46), pose(r, d.slot, t - 5, frameAt(r, t - 5), B) ? seg((B[1] - D[1]) * HZ / 5, 1.2, 3) : 0); if (by <= out[1]) continue; const s = Math.sin(face), c = Math.cos(face), way = seg(flat, .05, .2) / Math.max(flat, .05); out[1] = by; out[2] = (N.x * s + N.z * c) * way; out[3] = (N.x * c - N.z * s) * way; out[5] = Math.acos(Math.min(1, N.y)); out[6] = h;
  }
  return out;
}
/** When everybody went down and got up again, in turn. */
const tumbles = new WeakMap<Recording, { n: number; of: Map<string, number[]> }>();
/** When he went down, if he has not got up again since, and when he will have. */
function fellAt(r: Recording, id: string, tick: number) {
  let t = tumbles.get(r); if (!t || t.n > r.events.length) tumbles.set(r, t = { n: 0, of: new Map() });
  for (; t.n < r.events.length; t.n++) { const e = r.events[t.n]; if (e.type !== 'fall' && e.type !== 'recover') continue; let l = t.of.get(e.id); if (!l) t.of.set(e.id, l = []); if (l.length % 2 === +(e.type === 'recover')) l.push(e.tick); }
  const l = t.of.get(id); if (l) for (let i = l.length - 1 & ~1; i >= 0; i -= 2) if (l[i] <= tick) return { from: l[i], to: l[i + 1] ?? Infinity }; return undefined;
}
/** Ticks for which somebody who came off a deck goes on down as he was, until he lies: he does not land on his feet first. */
const FALLS = 44, SLIDES = 60;
const dropped = new WeakMap<Recording, Map<string, Fate | null>>();
/** Whoever is thrown off a deck lets go of what he held as he loses his footing, once his arrow is away, and takes it up as he gets to them again. */
export function flingsAway(r: Recording, b: BodyMeta, tick: number): Lost | undefined {
  const f = fellAt(r, b.id, tick + SLIDES); if (!f || b.animal || tick > f.to + 40) return; let all = dropped.get(r); if (!all) dropped.set(r, all = new Map()); const key = b.id + f.from; let fate = all.get(key);
  if (fate === undefined) {
    if (r.frames[r.frames.length - 1].tick < f.from) return; const on = footingOf(r, b, f.from, 0); fate = null; let t = f.from; if (on && on.lie > .3) while (t > f.from - SLIDES && (footingOf(r, b, t - 2, 0)?.slip ?? 0) > .9 && pose(r, b.slot, t - 2, frameAt(r, t - 2), A) && !(Math.floor(A[8] + 1e-3) === ANIM.shoot && A[8] % 1 < .6)) t -= 2; if (on && on.lie > .3 && pose(r, b.slot, t, frameAt(r, t), A)) { const face = 2 * Math.atan2(A[4], A[6]), high = sole(A, b.dims) - on.floor; fate = { tick: t, yaw: Math.atan2(on.side, on.ahead) + .5, flat: 0, broken: {}, cues: [], up: high + .85, at: [A[0], on.floor, A[2], face] }; } all.set(key, fate);
  }
  return fate && tick >= fate.tick ? { fate, gone: 1 - seg(tick - f.to, 14, 40) } : undefined;
}
export function footingOf(r: Recording | null | undefined, b: BodyMeta, tick: number, code: number): Footing | undefined {
  if (!r || b.slot < 0 || code === ANIM.down || code === ANIM.climb || code === ANIM.crawl || code === ANIM.vault || !moving(r, tick).length) return;
  const f: Footing = { slip: 0, ahead: 0, side: 0, air: 0, duck: 0, lie: 0, how: manner(b.slot), slope: 0, gap: 0, floor: 0 }, fell = fellAt(r, b.id, tick), gone = fell && fell.to > tick ? fell.from : Infinity; let sum = 0, off = 0;
  // Every tick counts, and the older it is the less: he never changes over from one plank to the next, or from ducking to walking, at once.
  for (let k = TELLS + DOWN + Math.min(FALLS, Math.max(0, tick - gone)); k >= 0; k--) { if (tick < k) continue; const o = read(r, b, tick - k), w = o[1]; f.slip = Math.max(w, f.slip - 1 / TELLS); f.ahead = f.ahead * .85 + o[2] * w; f.side = f.side * .85 + o[3] * w; f.slope = f.slope * .85 + o[5] * w; f.gap = f.gap * .85 + o[6] * w; off = Math.max(b.animal ? 0 : seg(o[5], GIVES[f.how], GIVES[f.how] + .16), off - (o[7] || tick - k > gone && tick - k < gone + FALLS ? 0 : 1 / TELLS)); if (k < DOWN) f.lie += off / DOWN; sum = sum * .85 + w; if (k < 12) f.duck += o[4] / 12; }
  // whoever is struck down while he crouches there stays down until he has got to his feet again
  if (fell && f.duck < 1 && tick < fell.to + 24) { let low = 0; for (let k = 0; k < 12; k++) low += read(r, b, Math.max(b.born, fell.from - k))[4] / 12; f.duck = Math.max(f.duck, low * (1 - seg(tick - fell.to, 0, 24))); }
  if (sum) { f.ahead /= sum; f.side /= sum; f.slope /= sum; f.gap /= sum; }
  // off the deck there is no slope any more that would hold him: he goes over on to the flat of his back or his belly as he comes down
  if (tick > gone) { const flat = seg(tick, gone, gone + 26), by = f.how === OVER ? 0 : Math.PI * flat, { ahead, side } = f; f.ahead = ahead * Math.cos(by) - side * Math.sin(by); f.side = ahead * Math.sin(by) + side * Math.cos(by); f.slope *= 1 - flat; f.gap *= 1 - flat; f.tuck = flat; }
  if (f.slip && pose(r, b.slot, tick, frameAt(r, tick), A) && pose(r, b.slot, tick - 5, frameAt(r, tick - 5), D)) f.air = Math.min(1, 2 * f.slip) * seg((D[1] - A[1]) * HZ / 5, 1.6, 3.4);
  if (f.lie > 0 && pose(r, b.slot, tick, frameAt(r, tick), A)) for (const t of r.scenario.terrain) if (Math.abs(A[0] - t.c[0]) < t.h[0] && Math.abs(A[2] - t.c[2]) < t.h[2] && t.c[1] + t.h[1] <= A[1]) f.floor = Math.max(f.floor, t.c[1] + t.h[1]);
  return f.slip > .01 || f.duck > .01 || f.lie > .005 ? f : undefined;
}
/** Of whoever is drawn next. */
let now: Footing | undefined; export const takesFooting = (f?: Footing) => { now = f; };
/** How much of the trunk and the arms the recorded walk may have: none of somebody who ducks or slides. */
export const strolls = () => now ? 1 - Math.max(now.slip, now.duck) : 1;
/** And how much of his footing he has left. */
export const treads = () => now ? 1 - now.slip : 1;
/** Whoever slides down a deck is laid on it by aslide.ts, and whoever is low under one is low already: neither folds up as on the ground. */
export const keeps = () => now ? (1 - now.lie) * (1 - now.duck) : 1;
/** Whoever slides has his legs apart, most of all the one on his belly, whose knees go up the planks to either side of him. */
export const legsApart = () => now ? now.lie * [.32, .6, .25][now.how] : 0;
export function scrambles(code: number, p: number, flop: number, time: number, seed: number) {
  if (!now) return; const on = 1 - flop, k = now.slip * on, set = (i: number, v: number, by: number) => { J[i] += (v - J[i]) * by; };
  const duck = code === ANIM.move || code === ANIM.strike || code === ANIM.shield || code === ANIM.work ? now.duck * on * (1 - now.slip) : 0;
  if (duck) { // down on his haunches with his head drawn in, and off on two feet and a hand: the legs go on walking
    const paw = Math.sin(time * (9 + 2 * seed) + seed * 40);
    set(TP, 1.02 + .07 * paw, duck); set(TR, .1 * paw, duck); set(TY, .16 * paw, duck); set(HP, -.12, duck); set(HY, -.33, duck); for (const [h, n] of [[RH, RK], [LH, LK]]) { J[h] -= .85 * duck; J[n] += 1.3 * duck; }
    set(GL, 0, seg(duck, 0, .35)); /* the hand is off the haft before his back goes down over it */ set(LX, -1.4 - .4 * paw, duck); set(LE, -.35 - .3 * Math.max(0, paw), duck); set(LZ, .3, duck);
  }
  if (k) reels(code, p, k, on, time, seed);
  if (now.lie) sprawls(now, time, seed);
}
/** He fights for his balance. */
function reels(code: number, p: number, k: number, on: number, time: number, seed: number) {
  const { ahead, side, air } = now!, set = (i: number, v: number, by: number) => { J[i] += (v - J[i]) * by; };
  // an archer who has drawn holds on a moment longer, and then his shot goes wherever it goes
  const arms = code === ANIM.shoot && p < .62 ? k * seg(now!.slip, .2, .75) : k, w = time * (10 + 4 * seed) + seed * 40, s = Math.sin(w), c = Math.cos(w), claw = seg(now!.slip, .45, 1), down = Math.max(0, ahead), up = Math.max(0, -ahead), low = .35 + .65 * claw;
  // low against the slope with the body, the leg on the high side drawn up under him, the other long and braced
  set(HY, -.24 * claw, k); set(TP, .22 - .5 * down * low + 1.05 * up * low + .08 * s, k); set(TR, .5 * side * low + .14 * c * (1 - .4 * claw), k); set(TY, .25 * side + .2 * s, arms); set(HP, .1 + .35 * down - .5 * up, k); set(HW, .3 * side, k);
  set(RH, -.95 * low - .3 * down - .35 * side * low - .2 * s, k); set(RK, 1.6 * low + .5 * side * low - .4 * down * low + .2 * s, k); set(LH, -.95 * low - .3 * down + .35 * side * low + .3 * up + .2 * s, k); set(LK, 1.6 * low - .5 * side * low + .3 * up * low - .2 * s, k);
  // both arms beat the air, elbows bent, until the hand on the high side is down on the wood and paws at it
  const right = claw * seg(side + .5 * (seed - .5), -.15, .15), left = claw - right; set(GR, 0, arms); set(GL, 0, arms);
  const swing = (x: number, z: number, e: number, mine: number, a: number, b: number, out: number) => { // the one that has the wood under it, and the one that has not
    set(x, mix(-.55 + 1.15 * a, -1.25 - .55 * up + .5 * down + .4 * a, mine), arms); set(z, out * mix(1 + .45 * b, .75 + .2 * b, mine), arms); set(e, mix(-1 - .6 * a, -.5 - .35 * b, mine), arms);
  };
  swing(RX, RZ, RE, right, s, c, -1); swing(LX, LZ, LE, left, -s, c, 1);
  if (air) flail(time, air * on * Math.min(1, arms * 2) * (1 - .6 * now!.lie), seed, .45);
}
