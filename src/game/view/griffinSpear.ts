// The spear of a griffin knight, as long as a pike: carried upright in the saddle, lowered as they come down, and thrust from up there at whoever lies or stands within its reach.
// Whom it goes for and when is read off the recording, so that a jump in the replay shows the same.
import { Matrix4, Vector3 } from 'three';
import { ANIM, HZ, QS, STRIDE, type BodyMeta } from '../../sim/tune.ts';
import { SPEAR } from '../../sim/saddle.ts';
import { frameAt, indexOf, pose, POSE, since, type Recording } from '../recording.ts';
import { GL, GO, GP, GR, GW, GX, GY, GZ, HP, HW, J, TP, TR, TY } from './people.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** From where it lies in the hand to the point, in his own measure, and how far it may run back and forth through the hand. */
const POINT = 2.94, BACK = -1.75, OUT = .5, /** ticks it takes to come down from upright, and to go up again */ COMES = 14, SIZE = 1.03;
/** by: how far it is brought to bear, 0 upright to 1. slide: how far it has gone forward through the hand. x, y, z: the hand. */
export interface Spear { by: number; slide: number; pitch: number; yaw: number; x: number; y: number; z: number; out: number }
const A = new Float32Array(POSE), M = new Matrix4(), T = new Vector3();
const strikes = (r: Recording, slot: number, i: number) => { const f = r.frames[i]; return !!f && slot < f.n && Math.floor(f.xf[slot * STRIDE + 8] * 2 / QS + 1e-3) === ANIM.strike; };
/** 0 to 1: how much of the last moments they have been at it. */
function bears(r: Recording, slot: number, tick: number) { let n = 0; for (let k = 0; k < COMES; k += 2) if (strikes(r, slot, frameAt(r, Math.max(0, tick - k)))) n++; return seg(n / (COMES / 2), 0, 1); }
/** How far the point is short of the mark, metres: drawn back, driven in, held there and pulled out. */
const gap = (p: number) => .6 + .4 * seg(p, .1, .4) - 1.2 * seg(p, .42, .55) + .8 * seg(p, .68, .88);
/** at: the saddle, as it is drawn. p: how far the thrust is. */
export function spearOf(r: Recording | null | undefined, b: BodyMeta, tick: number, at: Matrix4, p: number): Spear {
  const s: Spear = { by: 0, slide: 0, pitch: 0, yaw: 0, x: 0, y: 0, z: 0, out: 0 }; if (!r || b.slot < 0) return s; s.by = bears(r, b.slot, tick); if (!s.by) return s;
  const all = indexOf(r).exchanges; let foe = -1; for (let i = since(all, tick + 1) - 1; i >= 0 && all[i].tick > tick - 2 * SPEAR.every; i--) if (all[i].from === b.slot) { foe = all[i].to; break; }
  if (foe < 0 || !pose(r, foe, Math.min(tick + 2, r.frames[r.frames.length - 1].tick), frameAt(r, tick), A)) { s.by = 0; return s; }
  // where the mark is, measured from the soles of the rider. Whoever lies there is struck in the middle, and whoever stands in the chest
  const up = 1 - 2 * (A[3] * A[3] + A[5] * A[5]); T.set(A[0], A[1] + .25 * clamp(up, 0, 1), A[2]).applyMatrix4(M.copy(at).invert()).divideScalar(SIZE);
  const round = Math.atan2(T.x, T.z), yaw = clamp(round, -SPEAR.round, SPEAR.round), side = clamp(Math.abs(yaw) - .7, 0, 1.3) * Math.sign(yaw), c = Math.cos(side), n = Math.sin(side); s.out = seg(p, .4, .55) * (1 - seg(p, .68, .9));
  // the neck is in the way straight ahead: the hand goes well out to the right of it, or across to the left for a mark on that side
  const hx = mix(-.5, .3, seg(round, .12, .5)), hz = -.06 - .16 * seg(p, .1, .4) * (1 - s.out) + .4 * s.out; s.x = hx * c + hz * n; s.z = hz * c - hx * n; s.y = 1.2 + .1 * seg(Math.abs(yaw), .1, .5) - .1 * s.out;
  const dx = T.x - s.x, dy = T.y - s.y, dz = T.z - s.z, flat = Math.hypot(dx, dz), far = Math.hypot(flat, dy); s.yaw = Math.atan2(dx, dz); s.pitch = -Math.atan2(dy, flat); s.slide = clamp(far - gap(p) - POINT, BACK, OUT) * s.by; return s;
}
/** Once sit() has put them in the saddle: the spear in the right hand, and the trunk behind the thrust. low: 0 to 1, how far they lower it ahead of them to land. */
export function wields(s: Spear, post: number, run: number, low: number) {
  const up = -(1.36 - .16 * run) * (1 - .62 * low) - .05 * post, k = (i: number, a: number, b: number) => { J[i] = mix(a, b, s.by); };
  k(GX, -.36, s.x); k(GY, 1.06 + .012 * post, s.y); k(GZ, .2 + .06 * low, s.z); k(GP, up, s.pitch); k(GW, -.1, s.yaw); J[GO] = 0; J[GR] = 1; J[GL] = 0;
  J[TP] += s.by * (.12 + .3 * s.out * Math.cos(s.yaw)); J[TR] -= .16 * s.by * s.out * Math.sin(s.yaw); J[TY] = mix(J[TY], clamp(s.yaw * .72, -1.4, 1.4) + .22 * s.out, s.by); J[HP] += .22 * s.by; J[HW] = mix(J[HW], clamp(s.yaw * .3, -.5, .5), s.by);
}
const gone = new WeakMap<Recording, { n: number; at: Map<string, number> }>();
/** The tick a griffin knight has left the saddle, and let go of the spear: thrown, killed, or got down. */
export function letGo(r: Recording, id: string) {
  let k = gone.get(r); if (!k || k.n > r.events.length) gone.set(r, k = { n: 0, at: new Map() });
  for (; k.n < r.events.length; k.n++) { const e = r.events[k.n]; if (/^griffinKnight/.test(e.id) && (e.type === 'fall' || e.type === 'down' || e.type === 'recover') && !k.at.has(e.id)) k.at.set(e.id, e.tick); }
  return k.at.get(id);
}
/** How long it lies there. */
export const LIES = 15 * HZ;
