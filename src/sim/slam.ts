// People knocked off their feet by something far heavier. A griffin lands on them; a horse at the gallop and a wyvern gliding low go through them.
import type { V3 } from './model.ts';
import { clamp } from './math.ts';
import { knock } from './golem.ts';
import { able, type Person, type Units } from './units.ts';

/** `r` is how far the landing is felt, `under` how close somebody has to be to end up beneath it and take `harm`, `stun` how many ticks they lie there, `rest` how
 *  many until it can do that again, and `speed` and `more` how fast they are thrown at the edge and how much faster in the middle, m/s. */
export interface Blow { r: number; under: number; harm: number; stun: number; rest: number; speed: number; more: number }
/** Who would be thrown down if `beast` landed there: everybody lighter than it is. */
export const beneath = (us: Units, beast: Person, at: V3, r: number) => us.list.filter(o => o.side !== beast.side && able(o) && o.mass < beast.mass && !o.mem.hidden && o.mem.ride !== 'air' && Math.abs(us.feet(o) - at[1]) < 1.4 && Math.hypot(o.x - at[0], o.z - at[2]) < r && !us.bears.busy(o) && !us.duels.busy(o) && !us.packs.busy(o));
/** They are thrown back off their feet and lie there stunned; before it has rested it only shoves them over. `by` gets the credit. A pike has to be set again after that. */
export function flatten(us: Units, by: Person, beast: Person, at: V3, w: Blow, crushed: string, thrown: string): Person[] {
  const t = us.sim.tick, hit = beneath(us, beast, at, w.r), fresh = t >= Number(beast.mem.rested ?? 0); if (!hit.length) return hit; if (fresh) beast.mem.rested = t + w.rest;
  for (const o of hit) {
    const dx = o.x - at[0], dz = o.z - at[2], d = Math.hypot(dx, dz), n = 1 - d / w.r, near = d < .05, x = near ? Math.sin(beast.yaw) : dx / d, z = near ? Math.cos(beast.yaw) : dz / d;
    if (fresh) o.mem.stunned = t + w.stun; o.mem.set = undefined;
    knock(us, by, o, x, z, (w.speed + w.more * n) * Math.min(1, 160 / o.mass), .8, fresh && d < w.under ? w.harm : 0, crushed, thrown);
  }
  return hit;
}
/** Ridden down by `m`, or by a wyvern: thrown the way it goes, and out of its path. What is heavier than it only gives a step. `by` gets the credit, and `k` is how
 *  much of the speed goes into the throw. A pike has to be set again after that. */
export function bowl(us: Units, by: Person, m: Person, o: Person, harm: number, why: string, k = 1) {
  const hs = Math.hypot(m.vx, m.vz) || 1, fx = m.vx / hs, fz = m.vz / hs, out = (o.x - m.x) * fz - (o.z - m.z) * fx, side = clamp(out, -.8, .8) * hs, v: V3 = [(m.vx + fz * side) * k, 0, (m.vz - fx * side) * k];
  if (harm) us.hurt(o, harm, by.id, why, harm > 1 ? 'cut' : 'blow', undefined, v, false, 50 * hs); if (o.mass >= m.mass) { us.push(o, v, 3.6, by.id); return; } if (o.hp > 0) us.topple(o, why, by.id); us.fling(o, v, m.mass); o.mem.set = undefined;
}
