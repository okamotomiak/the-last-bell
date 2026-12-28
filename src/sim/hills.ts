// Gentle hills on the battlefield. The land is one smooth shape; the battle stands on low steps cut to follow it, a boot's height off at most.
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Box, Rect, Scenario } from './model.ts';

/** A round-shouldered hill `h` high. It is level within `flat` of its middle, and runs out to nothing over `run` beyond that. */
export interface Hill { x: number; z: number; flat: [number, number]; run: [number, number]; h: number }
const STEP = 0.15;

/** Height of the hills at a point, as they are drawn. */
export function rise(s: Pick<Scenario, 'hills'>, x: number, z: number) {
  let top = 0;
  for (const o of s.hills ?? []) {
    const f = Math.hypot(Math.max(0, Math.abs(x - o.x) - o.flat[0]) / o.run[0], Math.max(0, Math.abs(z - o.z) - o.flat[1]) / o.run[1]);
    if (f < 1) top = Math.max(top, o.h * (1 - f * f * (3 - 2 * f)));
  }
  return top;
}
/** How far down the slope, from 0 at the crown to 1 at the foot, a hill has lost the share `d` of its height. */
const down = (d: number) => 0.5 - Math.sin(Math.asin(1 - 2 * d) / 3);
/** The steps people, stones and wheels stand on. Each is a few boxes that together follow the curve of the hill. */
export function steps(hills: Hill[], yard: Rect): Box[] {
  const out: Box[] = [], hold = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  for (const o of hills) {
    const n = Math.round(o.h / STEP);
    for (let i = 1; i <= n; i++) {
      const y = (o.h * i) / n, f = down(1 - (i - 0.5) / n); // a step begins where the slope is half way up to it
      const arcs = Math.max(3, Math.round(f * Math.max(...o.run))); // about one corner a metre
      for (let j = 0; j < arcs; j++) {
        const a = ((j + 0.5) / arcs) * (Math.PI / 2), hx = o.flat[0] + o.run[0] * f * Math.cos(a), hz = o.flat[1] + o.run[1] * f * Math.sin(a);
        const x0 = hold(o.x - hx, yard.x0, yard.x1), x1 = hold(o.x + hx, yard.x0, yard.x1), z0 = hold(o.z - hz, yard.z0, yard.z1), z1 = hold(o.z + hz, yard.z0, yard.z1);
        if (x1 - x0 > 0.2 && z1 - z0 > 0.2 && !out.some(b => b.c[1] === y / 2 && b.c[0] - b.h[0] <= x0 && b.c[0] + b.h[0] >= x1 && b.c[2] - b.h[2] <= z0 && b.c[2] + b.h[2] >= z1))
          out.push({ c: [(x0 + x1) / 2, y / 2, (z0 + z1) / 2], h: [(x1 - x0) / 2, y / 2, (z1 - z0) / 2], as: 'hill' });
      }
    }
  }
  return out;
}

/** People stand on the steps. Wheels roll on one smooth slope a little under them, and pass through the steps. */
export const STEPS = 0x0800ffff, SLOPE = 0x10001000, WHEELS = 0xfffff7ff;
export function slope(R: typeof RAPIER, s: Pick<Scenario, 'hills' | 'yard'>) {
  const y = s.yard, w = y.x1 - y.x0, d = y.z1 - y.z0, nx = Math.round(w * 2), nz = Math.round(d * 2), at = new Float32Array((nx + 1) * (nz + 1));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) at[i * (nz + 1) + j] = rise(s, y.x0 + (i * w) / nx, y.z0 + (j * d) / nz);
  return R.ColliderDesc.heightfield(nz, nx, at, { x: w, y: 1, z: d }, R.HeightFieldFlags.FIX_INTERNAL_EDGES).setTranslation((y.x0 + y.x1) / 2, -0.08, (y.z0 + y.z1) / 2).setCollisionGroups(SLOPE);
}
