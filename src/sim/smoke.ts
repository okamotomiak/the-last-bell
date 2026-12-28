import type { V3 } from './model.ts';
import type { Simulation } from './sim.ts';
import { HZ } from './tune.ts';

export const LIFE = 7.5;
export interface Cloud { start: number; origin: V3; wind: number[]; limits: number[] }

// Freeze the silhouette at release so scrubbing a replay doesn't need a physics world.
export function releaseSmoke(S: Simulation, id: string, origin: V3, bomb = false) {
  const [x, y, z] = origin;
  const ray = (dx: number, dz: number) => {
    const hit = S.w.castRay(new S.R.Ray({ x, y: y + .65, z }, { x: dx, y: 0, z: dz }), 6, true,
      undefined, undefined, undefined, undefined, c => {
        const b = S.bodyOf(c);
        return !c.isSensor() && (!b || (b.id !== id && b.kind !== 'unit' && b.kind !== 'bolt' && b.kind !== 'ladder'));
      });
    return hit ? Math.max(0, hit.timeOfImpact - .08) : 6;
  };
  const limits = Array.from({length: 32}, (_, i) => ray(Math.cos(i * Math.PI / 16), Math.sin(i * Math.PI / 16)));
  const cloud = { start: S.tick, origin, wind: [...S.weather.wind], limits };
  S.shots.clouds.push(cloud);
  S.emit('smoulder', id, bomb ? 'Grappler dropped a smoke bomb' : 'The clay pot shattered and released smoke', origin,
    { cloud, ...(bomb ? { smokeBomb: true } : {}) });
}

export function plume(c: Cloud, age: number) {
  const growth = Math.min(1, Math.max(0, age * 2));
  const drift = Math.min(age * .16, 2.3 / (Math.hypot(...c.wind) || 1));
  return { dx: c.wind[0] * drift, dz: c.wind[1] * drift, radius: .35 + 3.15 * growth,
    height: .55 + 1.95 * growth, density: Math.max(0, Math.min(1, (LIFE - age) / 3)) };
}

export function boundary(c: Cloud, x: number, z: number) {
  const i = Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 1) * 32) % 32;
  return Math.min(c.limits[i], c.limits[(i + 1) % 32]);
}

// Accumulate optical depth along the eye ray, including overlapping clouds.
// The same test works from either side and leaves close combat possible.
export function obscured(clouds: Cloud[], tick: number, a: V3, b: V3) {
  if (!clouds.length) return false;
  const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2];
  const length = Math.hypot(vx, vy, vz);
  if (length <= 1.2) return false;
  const steps = Math.ceil(length / .24);
  let depth = 0;
  for (const c of clouds) {
    const age = (tick - c.start) / HZ;
    if (age < 0 || age >= LIFE) continue;
    const [x, y, z] = c.origin;
    if (Math.min(a[0], b[0]) > x + 6 || Math.max(a[0], b[0]) < x - 6 ||
        Math.min(a[2], b[2]) > z + 6 || Math.max(a[2], b[2]) < z - 6) continue;
    const f = plume(c, age);
    for (let i = 0; i < steps; i++) {
      const t = (i + .5) / steps, h = a[1] + vy * t - y + .35;
      if (h < 0 || h > f.height) continue;
      const dx = a[0] + vx * t - x, dz = a[2] + vz * t - z;
      const r = Math.hypot(dx - f.dx, dz - f.dz) / f.radius;
      if (r >= 1 || Math.hypot(dx, dz) > boundary(c, dx, dz)) continue;
      depth += f.density * Math.min(1, (1 - r) * 4) * length / steps;
      if (depth > 1.2) return true;
    }
  }
  return false;
}
