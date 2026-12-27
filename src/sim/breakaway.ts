// A siege giant that fights the winches. Every three seconds of tension it wrenches
// at the cables, and a heave that throws the dwarf off its neck tears them all loose.
// Whoever held a line then either lets go in time or is thrown off his feet.
import type { Snare } from './tune.ts';

export type Held = 'face' | 'armL' | 'armR';
const GRIPS: readonly (Snare | undefined)[] = ['face', 'armL', 'armR'];
export const pinned = (snare?: Snare): snare is Held => GRIPS.includes(snare);
/** Ticks from one wrench to the next, counted from the first cable that pulled tight. */
export const WRENCH_TICKS = 180;
/** Whether the cable just slipped off, or took the dwarf with it. */
export type Breakaway = 'flung' | 'released';
export interface Holder { i: number; able: boolean; grip: Snare; taut?: number; end?: number }
export interface Loose<H> { hand: H; tick: number; snare: Held; side: 1 | -1; breakaway: Breakaway }

/** Each cable that comes loose on this tick, or none. `rand` is keyed, so a replay agrees. */
export function breakFree<H extends Holder>(giant: { type?: string; down?: boolean; hp: number; i: number }, hands: readonly H[], tick: number,
  rand: (a: number, b: number) => number, phase: 'circling' | 'heaved'): Loose<H>[] {
  if (giant.type !== 'siegeGiant' || giant.down || giant.hp <= 0)
    return [];

  const taut: (H & { taut: number; grip: Held })[] = [];
  for (const h of hands) {
    if (!h.able || h.taut == null || h.taut > tick ||
        !pinned(h.grip)) continue;
    if (h.end != null && h.end <= tick) continue;
    if (!taut.some(a => a.i === h.i)) taut.push(h as H & { taut: number; grip: Held });
  }

  if (!taut.length) return [];

  if (phase === 'circling') {
    const age = tick - Math.min(...taut.map(h => h.taut));
    if (age <= 0 || age % WRENCH_TICKS !== 0) return [];
    const chance = .28 / (.28 + .72 * 1.8 ** (taut.length - 1));
    if (rand(tick, 330 + 2 * giant.i) >= chance) return [];
  }

  return taut.map(h => ({
    hand: h,
    tick,
    snare: h.grip,
    side: h.grip === 'armL' ? 1 :
      h.grip === 'armR' ? -1 : (h.i % 2 ? 1 : -1),
    breakaway: rand(tick, 347 + 2 * h.i) < .5
      ? 'flung' : 'released'
  }));
}

/** Outward, upward and a little to one side, for a body of this mass. */
export function flingImpulse(dx: number, dz: number, side: number, mass: number) {
  const r = Math.hypot(dx, dz);
  const x = r > 1e-6 ? dx / r : side;
  const z = r > 1e-6 ? dz / r : 0;
  return {
    x: mass * (5.6 * x - side * 2.8 * z),
    y: mass * 3.45,
    z: mass * (5.6 * z + side * 2.8 * x)
  };
}

interface Pushed { worldCom(): Vec; mass(): number; applyImpulseAtPoint(v: Vec, p: Vec, wake: boolean): void }
interface Vec { x: number; y: number; z: number }
/** One kick above his middle, so that he tumbles as he goes. */
export function kickHolder(rb: Pushed, giantCenter: { x: number; z: number }, side: number) {
  const p = rb.worldCom();
  const impulse = flingImpulse(
    p.x - giantCenter.x,
    p.z - giantCenter.z,
    side,
    rb.mass()
  );
  rb.applyImpulseAtPoint(
    impulse,
    {x:p.x, y:p.y + .14, z:p.z},
    true
  );
}
