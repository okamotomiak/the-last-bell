// What a pikeman's body does with four metres of ash when something heavy runs onto the point: read off the recording, so that it is the same whenever one looks.
import { ANIM, HZ, QS, STRIDE, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, indexOf, pose, POSE, since, type Recording } from '../recording.ts';
import { GP, GY, GZ, HP, HY, J, RX, RZ, TP, TR, TY, sway } from './people.ts';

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
/** What the pose has to know. jolt: 0 to 1 while he is driven back, and age: ticks since then. low: whether the point has been down a moment ago, so that it need not come down from upright again. */
export interface Pike { jolt: number; age: number; low: boolean }
export function pikeOf(r: Recording, b: BodyMeta, tick: number, code: number): Pike {
  const p: Pike = { jolt: 0, age: LONG, low: false }, list = knocks(r);
  for (let i = since(list, tick - LONG); i < list.length && list[i].tick <= tick; i++) {
    const k = list[i], n = tick - k.tick; let by = 1; if (k.slot !== b.slot) { if (r.bodies[k.slot]?.side !== b.side || !pose(r, b.slot, k.tick, frameAt(r, k.tick), A) || !pose(r, k.slot, k.tick, frameAt(r, k.tick), B) || Math.hypot(A[0] - B[0], A[2] - B[2]) > 1.6) continue; by = .6; }
    const at = by * seg(n, 0, 5) * (1 - seg(n, 13, LONG)); if (at >= p.jolt) { p.jolt = at; p.age = n; }
  }
  if (code === ANIM.wall || code === ANIM.roof || code === ANIM.move) for (let i = frameAt(r, tick), end = i - 50; i >= 0 && i > end; i--) { const c = codeAt(r, b.slot, i), q = Math.floor(c + 1e-3); if (q === ANIM.strike || (q === ANIM.wall || q === ANIM.roof) && c - q > .4) { p.low = true; break; } }
  return p;
}
/** Of whoever is drawn next. */
let now: Pike | undefined; export const takesPike = (p?: Pike) => { now = p; }, lowered = () => !!now?.low;
/** Back into the rear knee, the shoulder driven round and the head down behind it, and up again against the weight. */
export function driven() {
  const k = now?.jolt ?? 0; if (k < .01) return; const shake = Math.exp(-now!.age / 9) * Math.sin(now!.age * .8) * k;
  J[TP] -= .3 * k; J[TY] -= .36 * k + .1 * shake; J[TR] += .1 * k; J[HP] += .36 * k; J[HY] -= .08 * k; J[GZ] -= .12 * k; J[GY] += .03 * k; J[GP] -= .07 * k + .05 * shake; sway(-.3 * k);
}
/** How far the middle of the shaft is bent up, metres: it gives, and swings back past straight. */
export const bentPike = () => { const n = now?.age ?? LONG; return n >= LONG ? 0 : (now!.jolt > 0 ? 1 : 0) * .34 * seg(n, 0, 3) * Math.exp(-n / 13) * Math.cos(n * .42); };
/** For the shader, through bite like the bows. */
export const biteOf = (bend: number) => -190 + bend;
/** Where the heel digs in, and what is thrown up there. */
export function heels(r: Recording, tick: number, dust: (at: readonly number[], secs: number, key: number) => void) {
  const list = knocks(r); for (let i = since(list, tick - 70); i < list.length && list[i].tick + 3 <= tick; i++) { const k = list[i]; if (!pose(r, k.slot, k.tick, frameAt(r, k.tick), A)) continue; const f = Math.atan2(2 * (A[3] * A[5] + A[4] * A[6]), 1 - 2 * (A[3] * A[3] + A[4] * A[4])), b = r.bodies[k.slot]!; dust([A[0] - .5 * Math.sin(f), A[1] - b.dims[0] - b.dims[1] + .05, A[2] - .5 * Math.cos(f)], (tick - k.tick - 3) / HZ, k.tick * 13 + k.slot); }
}
