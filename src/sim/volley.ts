// The volley cart: ten crossbows in two rows on one rack, and where each of them stands.
import type { V3 } from './model.ts';

/** bows and the ticks from one to the next, how far from the middle of the knot they are laid, and the scatter of one bolt: near by, and more for every metre. */
export const FAN = { bows: 10, gap: 4, wide: 3, near: 0.3, far: 0.03 };
/** From one side to the other. Every second crossbow is shorter, so that the bows clear each other. */
export const BOWS_X = [-0.84, -0.42, 0, 0.42, 0.84];
/** Top of the lower and the upper beam above the ground, how far the bolts lie ahead of the middle, and how high the box around the cart is. */
export const RACK = { low: 1.54, high: 2, z: 0.75, box: 1.3 };
/** The bow that goes off first, second and so on: 0 to 4 are the upper row from left to right, 5 to 9 the lower. */
export const order = [0, 9, 2, 7, 4, 5, 1, 8, 3, 6];
/** Where bow k lets its bolt go, from the middle of the engine's box, once the cart has turned that far. */
export function bowAt(k: number, turn: number): V3 {
  const x = BOWS_X[k % 5], y = (k < 5 ? RACK.high : RACK.low) - RACK.box / 2, z = RACK.z, c = Math.cos(turn), s = Math.sin(turn);
  return [x * c + z * s, y, -x * s + z * c];
}
