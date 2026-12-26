// How a gate and a drawbridge come apart: where each broken bit was in the whole. The physics throws these bits, and the view cuts the same shapes out of the model.
import type { Q4, V3 } from './model.ts';

/** From one corner to the other in the whole piece. `upright` bits lie with their length along y. `torn`: the low and the high end of the length, true where it broke. */
export interface Bit { lo: V3; hi: V3; upright: boolean; torn: [boolean, boolean] }
export type BitKind = 'gate' | 'bridge';

const POLE = 2.26 / 9, FOOT = -1.11, HEAD = 1.14;
/** Poles a to b of the nine, broken at the heights given. */
const poles = (a: number, b: number, ...cuts: number[]): Bit[] => { const at = [FOOT, ...cuts, HEAD]; return at.slice(1).map((y, i) => ({ lo: [a * POLE - 1.13, at[i], -.1], hi: [(b + 1) * POLE - 1.13, y, .1], upright: true, torn: [i > 0, i < at.length - 2] })); };
const part = (b: Bit[], i: number) => [b[i]];
/** Planks of a drawbridge from z0 to z1, broken across at x. */
const planks = (z0: number, z1: number, ...cuts: number[]): Bit[] => { const at = [-1.2, ...cuts, 1.2]; return at.slice(1).map((x, i) => ({ lo: [at[i], -.08, z0], hi: [x, .09, z1], upright: false, torn: [i > 0, i < at.length - 2] })); };
/** Two or three poles stay together where an iron band still holds them, the rest break one by one. */
export const BITS: Record<BitKind, Bit[]> = {
  gate: [
    ...part(poles(0, 1, -.18), 0), ...part(poles(0, 0, -.18), 1), ...part(poles(1, 1, -.18), 1),
    ...poles(2, 2, .34), ...poles(3, 3, -.22), ...poles(4, 4, .12), ...poles(5, 5, -.3),
    ...part(poles(6, 7, .22), 1), ...part(poles(6, 6, .22), 0), ...part(poles(7, 7, .22), 0), ...poles(8, 8),
  ],
  bridge: [...planks(-1.5, -.98), ...planks(-.98, -.6, .3), ...planks(-.6, -.2, -.35), ...planks(-.2, .22, .1), ...planks(.22, .62, -.2), ...planks(.62, .98, .45), ...planks(.98, 1.5)],
};
export const bitsOf = (kind: string): Bit[] | undefined => BITS[kind as BitKind];
export type BitName = `${BitKind}-${number}`;
/** The bit a name stands for. Names come out of saves, so anything may be asked. */
export function bitOf(name: unknown): Bit | undefined { const m = typeof name === 'string' && /^(gate|bridge)-(\d+)$/.exec(name); return m ? BITS[m[1] as BitKind][+m[2]] : undefined; }
/** Length, thickness and width of a bit as a board. */
export const bitSize = ({ lo, hi, upright }: Bit): V3 => upright ? [hi[1] - lo[1], hi[0] - lo[0], hi[2] - lo[2]] : [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
export const bitMiddle = ({ lo, hi }: Bit): V3 => [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
/** Turns a board's length upright. */
export const UPRIGHT: Q4 = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
