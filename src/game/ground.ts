// The rules for rock blocks a player shapes the Sandbox ground from. Pure, no store.
import { clamp } from '../sim/math.ts';
import type { Box, Rect, V3 } from '../sim/model.ts';

/** max rocks; size step in metres; full height and full width or depth limits; space kept clear in front of the raiders' entry; how far past the yard's back and sides a rock may reach (the stair does) */
export const ROCKS = { max: 24, step: 0.25, tall: [0.25, 5], wide: [0.5, 12], gap: 0.5, over: 1 } as const;
export interface Room { yard: Rect; entry: Rect }
const snap = (v: number) => Math.round(v / ROCKS.step) * ROCKS.step;
const real = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Fits a rock to the rules: on the floor, within size limits, inside the yard (give or take ROCKS.over) and clear of the entry. null if it is not a box at all. */
export function fitRock(raw: unknown, r: Room): Box | null {
  const b = raw as Box;
  if (!b || !Array.isArray(b.c) || !Array.isArray(b.h) || b.c.length !== 3 || b.h.length !== 3 || ![...b.c, ...b.h].every(real)) return null;
  const o = ROCKS.over, x0 = r.yard.x0 - o, x1 = r.yard.x1 + o, z0 = r.yard.z0 - o, z1 = r.entry.z0 - ROCKS.gap, lo = ROCKS.wide[0] / 2, hi = (room: number) => Math.min(ROCKS.wide[1], room) / 2;
  const hx = clamp(b.h[0], lo, hi(x1 - x0)), hz = clamp(b.h[2], lo, hi(z1 - z0)), hy = clamp(b.h[1], ROCKS.tall[0] / 2, ROCKS.tall[1] / 2);
  return { c: [clamp(b.c[0], x0 + hx, x1 - hx), hy, clamp(b.c[2], z0 + hz, z1 - hz)], h: [hx, hy, hz] };
}
/** Reads saved rocks: what is not a box is dropped, the rest is fitted, at most ROCKS.max. */
export const readRocks = (raw: unknown, r: Room): Box[] =>
  (Array.isArray(raw) ? raw : []).map(b => fitRock(b, r)).filter((b): b is Box => b !== null).slice(0, ROCKS.max);
/** The rock with its centre moved to x, z, snapped to the step. */
export const moveRock = (b: Box, x: number, z: number, r: Room): Box => fitRock({ c: [snap(x), b.c[1], snap(z)], h: b.h }, r)!;
/** The rock made bigger or smaller along one axis (0 width, 1 height, 2 depth) by a full size of `by` metres. */
export function sizeRock(b: Box, axis: 0 | 1 | 2, by: number, r: Room): Box {
  const h = [...b.h] as V3; h[axis] = snap(h[axis] * 2 + by) / 2;
  return fitRock({ c: b.c, h }, r)!;
}
/** A 2 × 1 × 2 m rock centred at x, z. */
export const newRock = (x: number, z: number, r: Room): Box => fitRock({ c: [snap(x), 0.5, snap(z)], h: [1, 0.5, 1] }, r)!;
/** The bell lifted onto the highest rock under it. */
export function bellOn(bell: V3, rocks: Box[]): V3 {
  let y = bell[1];
  for (const b of rocks) if (Math.abs(bell[0] - b.c[0]) <= b.h[0] && Math.abs(bell[2] - b.c[2]) <= b.h[2]) y = Math.max(y, b.c[1] + b.h[1]);
  return [bell[0], y, bell[2]];
}
