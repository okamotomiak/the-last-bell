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
/** The rope from the hook at `hook` high, as [out from the hook, height]: along the top of the stone, over its edge and down, through the hands of whoever hangs with their feet at `feet`. */
export function ropeOver(hook: number, deep: number, low: number, feet?: number): [number, number][] {
  const over = deep + .03, y = hook + .16; /* the hook is drawn sunk by .14 */ if (feet === undefined) return [[0, y], [over, y], [over, low]];
  const top = Math.min(feet + .85, y - .1), out = over + Math.min(.14, .6 * (y - top)); return [[0, y], [over, y], [out, top], [out, Math.min(top, Math.max(low, feet + .3))], [over + .05, low]];
}
/** The hook she threw last, once it holds. */
export function hookOf(ix: Index, id: string, tick: number) {
  let s: Shot | undefined; for (const i of ix.tossed) { const o = ix.shots.get(i)!; if (o.what === 'hook' && o.by === id && o.end !== null && o.end <= tick && (!s || o.born > s.born)) s = o; } return s;
}
/** How much of the climb is left with her middle this high: the battle lets go of the rope .88 over the hook. */
export const riseOf = (hook: Shot, y: number) => { const t = (hook.end! - hook.born) / 60; return hook.from[1] + hook.vel[1] * t + hook.acc[1] * t * t / 2 + .88 - y; };
/** How far the face of the wall she climbs is before her, less than nothing once she is in over it. */
export function faceAhead(r: Recording, ix: Index, id: string, tick: number, p: ArrayLike<number>): number | undefined {
  const s = hookOf(ix, id, tick);
  if (!s) return; const g = gripOf(r, s), t = (s.end! - s.born) / 60; return (p[0] - s.from[0] - s.vel[0] * t) * g.x + (p[2] - s.from[2] - s.vel[2] * t) * g.z - g.deep;
}
