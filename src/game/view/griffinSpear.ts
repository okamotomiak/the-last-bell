// The spear of a griffin knight, as long as a pike: carried upright in the saddle, lowered as they come down, and thrust from up there at whoever lies or stands within its reach.
// Whom it goes for and when is read off the recording, so that a jump in the replay shows the same.
import { Matrix4, Vector3 } from 'three';
import { ANIM, HZ, QS, STRIDE, type BodyMeta } from '../../sim/tune.ts';
import { SPEAR } from '../../sim/saddle.ts';
import { frameAt, indexOf, pose, POSE, since, type Recording } from '../recording.ts';
import { holds } from './griffinKnight.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
/** From where it lies in the hand to the point, in his own measure, and how far it may run back and forth through the hand. */
const POINT = 2.94, BACK = -1.75, OUT = .5, /** ticks it takes to come down from upright, and to go up again */ COMES = 14, SIZE = 1.03, /** how deep the point goes in */ DEEP = .18;
/** by: how far it is brought to bear, 0 upright to 1. slide: how far it has gone forward through the hand. x, y, z: the hand. p: how far the thrust is. low: 1 at somebody on the ground. hit: how far he is through a blow he has taken, or below nought. */
export interface Spear { by: number; slide: number; pitch: number; yaw: number; x: number; y: number; z: number; p: number; low: number; hit: number }
const A = new Float32Array(POSE), M = new Matrix4(), T = new Vector3();
const strikes = (r: Recording, slot: number, i: number) => { const f = r.frames[i]; return !!f && slot < f.n && Math.floor(f.xf[slot * STRIDE + 8] * 2 / QS + 1e-3) === ANIM.strike; };
/** 0 to 1: how much of the last moments they have been at it. */
function bears(r: Recording, slot: number, tick: number) { let n = 0; for (let k = 0; k < COMES; k += 2) if (strikes(r, slot, frameAt(r, Math.max(0, tick - k)))) n++; return seg(n / (COMES / 2), 0, 1); }
/** How long he feels a blow, ticks. */
const FEELS = 36;
/** at: the saddle, as it is drawn. p: how far the thrust is. */
export function spearOf(r: Recording | null | undefined, b: BodyMeta, tick: number, at: Matrix4, p: number): Spear {
  const s: Spear = { by: 0, slide: 0, pitch: 0, yaw: 0, x: 0, y: 0, z: 0, p, low: 0, hit: -1 }; if (!r || b.slot < 0) return s;
  const hurt = indexOf(r).hurts.get(b.id)?.findLast(t => t <= tick); if (hurt !== undefined && tick - hurt < FEELS) s.hit = (tick - hurt) / FEELS;
  s.by = bears(r, b.slot, tick); if (!s.by) return s;
  const all = indexOf(r).exchanges; let foe = -1; for (let i = since(all, tick + 1) - 1; i >= 0 && all[i].tick > tick - 2 * SPEAR.every; i--) if (all[i].from === b.slot) { foe = all[i].to; break; }
  if (foe < 0 || !pose(r, foe, Math.min(tick + 2, r.frames[r.frames.length - 1].tick), frameAt(r, tick), A)) { s.by = 0; return s; }
  // where the mark is, measured from the soles of the rider. Whoever lies there is struck in the middle, and whoever stands in the chest
  const up = 1 - 2 * (A[3] * A[3] + A[5] * A[5]); T.set(A[0], A[1] + .25 * clamp(up, 0, 1), A[2]).applyMatrix4(M.copy(at).invert()).divideScalar(SIZE); s.low = 1 - seg(T.y, -.15, .25);
  // One hand cannot let the shaft run and drive it at once: he takes hold where the thrust will just go home, and hand and shoulder do the rest
  s.yaw = clamp(Math.atan2(T.x, T.z), -SPEAR.round, SPEAR.round); holds(s, .55); s.slide = clamp(Math.hypot(T.x - s.x, T.y - s.y, T.z - s.z) + DEEP - POINT, BACK, OUT) * s.by;
  holds(s, p); const dx = T.x - s.x, dy = T.y - s.y, dz = T.z - s.z; s.yaw = Math.atan2(dx, dz); s.pitch = -Math.atan2(dy, Math.hypot(dx, dz)); return s;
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
