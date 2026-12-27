// A siege giant that fights the winches. Every three seconds of tension it wrenches
// at the cables, and a heave that throws the dwarf off its neck tears them all loose.
// Whoever held a line then either lets go in time or is pulled off his feet, along the cable.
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

interface Spot { x: number; z: number }
/** How wide of the giant's middle he goes past it, so that it does not catch him with its own body. */
const CLEAR = 1.7;
/** A cable can only pull: towards the hook, and up, as hard as it takes to come down beside the giant.
 * One that runs straight at its middle goes past the front of it, or when he stood before it past the side given. */
export function haulImpulse(from: Spot, hook: Spot, giant: Spot & { yaw: number }, side: number, mass: number) {
  const cx = giant.x - from.x, cz = giant.z - from.z, far = Math.hypot(cx, cz) || 1, x = cx / far, z = cz / far;
  const hx = hook.x - from.x, hz = hook.z - from.z, wide = Math.atan2(x * hz - z * hx, x * hx + z * hz);
  const front = x * Math.cos(giant.yaw) - z * Math.sin(giant.yaw), way = Math.abs(front) > .3 ? Math.sign(front) : side;
  const a = way * Math.max(way * wide, Math.asin(Math.min(1, CLEAR / far))), c = Math.cos(a), s = Math.sin(a);
  const fast = Math.min(8, Math.max(4.5, .95 * far));
  return { x: mass * fast * (x * c - z * s), y: mass * 4.4, z: mass * fast * (z * c + x * s) };
}

interface Pushed { worldCom(): Vec; mass(): number; applyImpulseAtPoint(v: Vec, p: Vec, wake: boolean): void }
interface Vec { x: number; y: number; z: number }
/** One pull above his middle, so that he goes head first and tumbles. */
export function haulHolder(rb: Pushed, hook: Spot, giant: Spot & { yaw: number }, side: number) {
  const p = rb.worldCom();
  rb.applyImpulseAtPoint(haulImpulse(p, hook, giant, side, rb.mass()), { x: p.x, y: p.y + .14, z: p.z }, true);
}
