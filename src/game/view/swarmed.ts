// An archer with bats about his head. In the battle he faces whichever bat is nearest and spins on the spot; one sees him take his time over it.
import { ANIM, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Recording } from '../recording.ts';
import { LOOSE } from './shooting.ts';

const at = new Float32Array(POSE), ease = (u: number) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
const yawOf = (a: ArrayLike<number>) => 2 * Math.atan2(a[4], a[6]), towards = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const busy = (aux: number) => { const code = Math.floor(aux + 1e-3); return code === ANIM.strike || code === ANIM.shoot; };
/** When each of his blows landed and each of his arrows left, and which way he faced then. */
interface Blows { n: number; last: number; was: number; all: { tick: number; yaw: number }[] }
const kept = new WeakMap<Recording, Map<number, Blows>>();
function blows(r: Recording, slot: number) {
  let of = kept.get(r); if (!of) kept.set(r, of = new Map()); let k = of.get(slot);
  // frames are only ever added; a recording that was cut short and went on differently starts over
  if (!k || k.n > r.frames.length || k.n && r.frames[k.n - 1].tick !== k.last) of.set(slot, k = { n: 0, last: 0, was: 0, all: [] });
  for (; k.n < r.frames.length; k.n++) { const { tick } = r.frames[k.n]; k.last = tick; if (tick < r.bodies[slot].born || !pose(r, slot, tick, k.n, at)) continue; const p = at[8] - Math.floor(at[8] + 1e-3), now = busy(at[8]) ? p : 0; if (now >= LOOSE && k.was < LOOSE && k.was > 0) k.all.push({ tick, yaw: yawOf(at) }); k.was = now; }
  return k.all;
}
/** Ticks after a blow until he turns to the next one, how long that takes him, and how far apart two of them can be. */
const AFTER = 6, ROUND = 36, REST = 150;
/** Who does so. */
export const swats = (b: BodyMeta) => b.type === 'archer' || b.type === 'crossbow';
/** Changes the way he faces in `a`: at every blow and every shot it is where that goes. In between he keeps to it, then comes round once, with steps, to where the next one goes. */
export function faces(r: Recording, b: BodyMeta, tick: number, a: Float32Array) {
  if (!swats(b) || b.slot < 0 || !busy(a[8]) || Math.hypot(a[3], a[5]) > .1 || !r.bodies.some(o => o?.type === 'batSwarm' && o.side !== b.side)) return;
  const all = blows(r, b.slot); let i = all.length; while (i > 0 && all[i - 1].tick > tick) i--;
  const last = i > 0 && tick - all[i - 1].tick < REST ? all[i - 1] : undefined, next = i < all.length && all[i].tick - (last ?? { tick }).tick < REST ? all[i] : undefined, yaw = yawOf(a); let to = yaw;
  if (last) to = towards(last.yaw, next ? next.yaw : yaw, ease((tick - last.tick - AFTER) / Math.min(ROUND, next ? Math.max(9, next.tick - last.tick - 2 * AFTER) : ROUND)));
  else if (next) to = towards(yaw, next.yaw, ease(1 - (next.tick - tick - 12) / ROUND));
  a[3] = a[5] = 0; a[4] = Math.sin(to / 2); a[6] = Math.cos(to / 2);
}
