// The grappler's rope: how far she is from the stone it hangs over, and the way it takes over the edge and through her hands.
import * as THREE from 'three';
import { alive, frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';

type Shot = Recording['shots'][number];
/** Where a hook holds: the way out from the wall (level), and how far it is from there to the face. */
export type Grip = { x: number; z: number; deep: number };
const held = new WeakMap<Shot, Grip>(), at = new Float32Array(POSE), Q = new THREE.Quaternion(), D = new THREE.Vector3(), P = new THREE.Vector3();
export function gripOf(r: Recording, s: Shot): Grip {
  const known = held.get(s); if (known) return known;
  const n = Math.hypot(s.vel[0], s.vel[2]) || 1, g = { x: -s.vel[0] / n, z: -s.vel[2] / n, deep: 0 }, t = (s.end! - s.born) / 60, x = s.from[0] + s.vel[0] * t, y = s.from[1] + s.vel[1] * t + s.acc[1] * t * t / 2, z = s.from[2] + s.vel[2] * t, fi = frameAt(r, s.end!);
  for (const b of r.bodies) {
    if (!b || b.kind === 'unit' || !alive(b, s.end!) || !pose(r, b.slot, s.end!, fi, at) || Math.hypot(at[0] - x, at[2] - z) > 3) continue;
    // out of the box from the hook, level
    const half = [b.dims[0], b.dims[1] ?? b.dims[0], b.dims[2] ?? b.dims[0]].map(d => d / 2), inv = Q.set(at[3], at[4], at[5], at[6]).invert(); P.set(x - at[0], y - .12 - at[1], z - at[2]).applyQuaternion(inv); D.set(g.x, 0, g.z).applyQuaternion(inv);
    const p = P.toArray(), d = D.toArray(); if (p.some((v, i) => Math.abs(v) > half[i] + .1)) continue;
    g.deep = Math.max(g.deep, Math.min(1, ...d.map((v, i) => Math.abs(v) < .01 ? 9 : (half[i] - p[i] * Math.sign(v)) / Math.abs(v))));
  }
  held.set(s, g); return g;
}
/** The rope from the hook at `hook` high, as [out from the hook, height, to the left of whoever climbs]: along the top of the stone, over its edge and down. Whoever hangs with their feet at `feet` draws it
 *  out from the wall, and `holds` are the hands on it: it bends at each, and what is under them is slack and swings. */
export function ropeOver(hook: number, deep: number, low: number, feet?: number, holds: readonly (readonly [number, number, number])[] = [], time = 0): [number, number, number][] {
  const over = deep + .03, y = hook + .16; /* the hook is drawn sunk by .14 */ if (feet === undefined) return [[0, y, 0], [over, y, 0], [over, low, 0]];
  const way: [number, number, number][] = [[0, y, 0], [over, y, 0]]; let out = over, side = 0, top = y;
  const spots = holds.map(([h, left, firm]) => { const t = Math.max(low, Math.min(y - .05, hook + .03 + h * .96)); return { t, firm, side: left * .96, out: over + Math.min(.14 * firm, .6 * (y - t)) }; });
  spots.forEach((a, i) => { // past a hand that is on its way to the next hold the rope runs straight on to the other one
    const o = spots[1 - i], f = i ? 1 : (y - a.t) / Math.max(.01, y - o.t); top = Math.min(a.t, top); out = over + (o.out - over) * f * (1 - a.firm) + (a.out - over) * a.firm; side = o.side * f * (1 - a.firm) + a.side * a.firm; way.push([out, top, side]);
  });
  if (!holds.length) { top = Math.min(feet + .85, y - .1); out = over + Math.min(.14, .6 * (y - top)); way.push([out, top, 0]); }
  const s = Math.min(1, (top - low) / 1.2) * Math.max(0, ...holds.map(h => h[2])); for (let i = 1; i <= 6; i++) { const f = i / 6; way.push([out + (over + .05 - out) * f + .05 * s * Math.sin(Math.PI * f), top + (low - top) * f, side * (1 - f) ** 2 + .2 * s * f * Math.sin(time * 3.7 - 4 * f)]); }
  return way;
}
const thrownBy = (ix: Index, id: string, tick: number) => { let s: Shot | undefined; for (const i of ix.tossed) { const o = ix.shots.get(i)!; if (o.what === 'hook' && o.by === id && o.end !== null && o.end <= tick && (!s || o.born > s.born)) s = o; } return s; };
/** The hook she hangs by: the one she threw last, once it holds, or somebody else's whose rope she has taken hold of since. */
export function hookOf(ix: Index, id: string, tick: number) {
  const s = thrownBy(ix, id, tick), lent = ix.borrowed.get(id)?.findLast(b => b.tick <= tick); return lent && lent.line !== id && (!s || lent.tick > s.born) ? thrownBy(ix, lent.line, tick) : s;
}
/** How much of the climb is left with her middle this high: the battle lets go of the rope .88 over the hook. */
export const riseOf = (hook: Shot, y: number) => { const t = (hook.end! - hook.born) / 60; return hook.from[1] + hook.vel[1] * t + hook.acc[1] * t * t / 2 + .88 - y; };
/** How far the face of the wall she climbs is before her, less than nothing once she is in over it. */
export function faceAhead(r: Recording, ix: Index, id: string, tick: number, p: ArrayLike<number>): number | undefined {
  const s = hookOf(ix, id, tick);
  if (!s) return; const g = gripOf(r, s), t = (s.end! - s.born) / 60; return (p[0] - s.from[0] - s.vel[0] * t) * g.x + (p[2] - s.from[2] - s.vel[2] * t) * g.z - g.deep;
}
