// An archer with bats about his head. In the battle he faces whichever bat is nearest and spins on the spot; one sees him take his time over it.
import { ANIM, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Recording } from '../recording.ts';
import { LOOSE } from './shooting.ts';

const at = new Float32Array(POSE), ease = (u: number) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
const yawOf = (a: ArrayLike<number>) => 2 * Math.atan2(a[4], a[6]), towards = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const busy = (aux: number) => { const code = Math.floor(aux + 1e-3); return code === ANIM.strike || code === ANIM.shoot; };
/** On his feet, and at it. */
const fights = (a: ArrayLike<number>) => busy(a[8]) && Math.hypot(a[3], a[5]) <= .1;
/** When each of his blows landed and each of his arrows left, and which way he faced then; and the same for when he began to fight and when he left off, for there he is drawn as the battle has him. */
interface Blows { n: number; last: number; was: number; yaw: number; on: boolean; all: { tick: number; yaw: number; off?: boolean }[] }
const kept = new WeakMap<Recording, Map<number, Blows>>();
function blows(r: Recording, slot: number) {
  let of = kept.get(r); if (!of) kept.set(r, of = new Map()); let k = of.get(slot);
  // frames are only ever added; a recording that was cut short and went on differently starts over
  if (!k || k.n > r.frames.length || k.n && r.frames[k.n - 1].tick !== k.last) of.set(slot, k = { n: 0, last: 0, was: 0, yaw: 0, on: false, all: [] });
  for (; k.n < r.frames.length; k.n++) {
    const { tick } = r.frames[k.n], before = k.last; k.last = tick; if (tick < r.bodies[slot].born || !pose(r, slot, tick, k.n, at)) continue;
    const on = fights(at), now = on ? at[8] - Math.floor(at[8] + 1e-3) : 0, yaw = yawOf(at); if (on && !k.on) k.all.push({ tick, yaw }); else if (k.on && !on) k.all.push({ tick: before, yaw: k.yaw, off: true });
    if (now >= LOOSE && k.was < LOOSE && k.was > 0) k.all.push({ tick, yaw }); k.was = now; k.on = on; k.yaw = yaw;
  }
  return k.all;
}
/** Ticks after a blow until he turns to the next one, and how long that takes him, if there is so much time. */
const AFTER = 6, ROUND = 36;
/** Who does so. */
export const swats = (b: BodyMeta) => b.type === 'archer' || b.type === 'longbow' || b.type === 'crossbow';
/** Changes the way he faces in `a`: at every blow and every shot it is where that goes. In between he keeps to it, then comes round once, with steps, to where the next one goes. */
export function faces(r: Recording, b: BodyMeta, tick: number, a: Float32Array) {
  if (!swats(b) || b.slot < 0 || !fights(a) || !r.bodies.some(o => o?.type === 'batSwarm' && o.side !== b.side)) return;
  const all = blows(r, b.slot); let i = all.length; while (i > 0 && all[i - 1].tick > tick) i--;
  const last = all[i - 1], next = all[i]; if (!last || last.off) return;
  const gap = next ? next.tick - last.tick : 0, wait = Math.min(AFTER, gap / 6), to = next ? towards(last.yaw, next.yaw, ease((tick - last.tick - wait) / Math.min(ROUND, gap - 2 * wait))) : last.yaw;
  a[3] = a[5] = 0; a[4] = Math.sin(to / 2); a[6] = Math.cos(to / 2);
}
