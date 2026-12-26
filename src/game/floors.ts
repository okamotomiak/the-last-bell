// The floors of the castle, one above another, and how much of it is shown: a floor hides whoever is under it.
import { aabbHalf, obb, sizeOf, type Blueprint, type Piece } from '../sim/model.ts';

/** Less than this is a ledge or a step, not a floor to look under. */
const HIGH = 1.9, WIDE = 5, NEAR = 0.6;
const lies = (p: Piece) => { const d = sizeOf(p); return (p.kind === 'plank' || p.slate) && p.kind !== 'roof' && d[1] < 0.3 && aabbHalf(obb(p))[1] < 0.4; };
const seen = new WeakMap<Piece[], number[]>();
/** How high the floors lie, from the lowest up. The ground is not among them. */
export function floorsOf(bp: Blueprint): number[] {
  const known = seen.get(bp.pieces); if (known) return known;
  const tops = bp.pieces.filter(lies).map(p => { const d = sizeOf(p); return { y: p.y + d[1] / 2, area: d[0] * d[2] }; }).filter(t => t.y > HIGH).sort((a, b) => a.y - b.y), all: { y: number; area: number }[] = [];
  for (const t of tops) { const last = all.at(-1); if (last && t.y - last.y < NEAR) last.area += t.area; else all.push({ ...t }); }
  const out = all.filter(f => f.area >= WIDE).map(f => f.y); seen.set(bp.pieces, out); return out;
}
/** With `up` floors shown above the ground, nothing over this height is. */
export const cutAt = (bp: Blueprint, up: number | null) => { const f = up === null ? undefined : floorsOf(bp)[up]; return f === undefined ? Infinity : f - 0.55; };
export const below = (bp: Blueprint, cut: number): Blueprint => cut === Infinity ? bp : { ...bp, pieces: bp.pieces.filter(p => p.y < cut), units: bp.units?.filter(u => u.y < cut - 0.5) };
/** The point of a floor nearest to one just past the edge of it, for a corner that is meant and barely missed. */
export function onto(bp: Blueprint, floor: number, x: number, z: number, reach = 0.3): [number, number] | null {
  let best: [number, number] | null = null, off = reach;
  for (const p of bp.pieces) {
    if (!lies(p) || Math.abs(p.y + sizeOf(p)[1] / 2 - floor) > NEAR) continue; const o = obb(p), h = [0, 2].map(i => o.h[0] * Math.abs(o.ax[0][i]) + o.h[1] * Math.abs(o.ax[1][i]) + o.h[2] * Math.abs(o.ax[2][i]));
    const u = Math.max(p.x - h[0], Math.min(p.x + h[0], x)), v = Math.max(p.z - h[1], Math.min(p.z + h[1], z)), d = Math.hypot(u - x, v - z); if (d < off) { off = d; best = [u, v]; }
  }
  return best;
}
/** What stands along the edge of a floor to hide behind. Another floor is meant for the one it stands on, so aiming looks past it. */
export const shields = (p: Piece) => { const d = sizeOf(p); return (p.kind === 'merlon' || p.kind === 'stone') && !p.slate && d[1] <= 1.2 && Math.min(d[0], d[2]) <= 0.37; };
/** From the whole castle down to the ground floor, and round again. */
export const nextFloor = (bp: Blueprint, up: number | null) => { const n = floorsOf(bp).length; return !n || up === 0 ? null : Math.min(up ?? n, n) - 1; };
