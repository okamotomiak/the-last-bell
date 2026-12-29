import { add, mul, sub } from './math.ts';
import type { V3 } from './model.ts';
import type { Simulation } from './sim.ts';
import type { Person, Units } from './units.ts';
import { ARROW } from './tune.ts';

// A bowman can vary the draw. Solving for speed at the desired angle
// avoids the almost vertical shots a fixed-speed high trajectory gives
// on a small battlefield. The arrow still flies under ordinary gravity.
export const VOLLEY_DISTANCE = 14;
export function plungingShot(s: Simulation, from: V3, target: V3, pace: V3, ignore: string, scatter: V3 = [0, 0, 0]): V3 | null {
  const d = sub(add(target, scatter), from), g = s.T.gravity, wind = s.weather.wind;
  let t = 0, dx = 0, dz = 0;
  for (let i = 0; i < 4; i++) {
    const drift = .35 * ARROW.wind * t * t;
    dx = d[0] + pace[0] * t - wind[0] * drift;
    dz = d[2] + pace[2] * t - wind[1] * drift;
    const range = Math.hypot(dx, dz);
    const rise = range * Math.tan((38 + Math.min(7, range / 5)) * Math.PI / 180);
    if (rise <= d[1] || range < 2) return null;
    t = Math.sqrt(2 * (rise - d[1]) / g);
  }
  const velocity: V3 = [dx / t, d[1] / t + g * t / 2, dz / t];
  if (Math.hypot(...velocity) > ARROW.speed) return null;
  // Check the curved path, including the descent behind a parapet.
  // The live projectile still tests collisions every simulation tick.
  const acc: V3 = [wind[0] * ARROW.wind, -g, wind[1] * ARROW.wind];
  const skip = [ignore];
  let prev = from;
  for (let i = 1; i <= 10; i++) {
    const dt = i * t / 10;
    const next = add(add(from, mul(velocity, dt)), mul(acc, dt * dt / 2));
    if (!s.shots.sees(prev, next, skip)) return null;
    prev = next;
  }
  return velocity;
}

// Prefer the middle of an advancing group. Share the count across the
// bowmen looking at it this tick, and cap its influence below explicit orders.
export function formation(us: Units, target: Person) {
  if (target.mem.counted !== us.sim.tick) {
    let n = 0;
    for (const o of us.list) {
      if (o === target || o.side !== target.side || o.b.gone || o.state === 'down' || o.state === 'retreat') continue;
      if ((o.x - target.x) ** 2 + (o.z - target.z) ** 2 < 3 ** 2 && Math.abs(o.y - target.y) < 2 && ++n === 5) break;
    }
    target.mem.counted = us.sim.tick;
    target.mem.cluster = n;
  }
  return Number(target.mem.cluster);
}

// Join a nearby draw only while the others are still nocking. Every
// bowman has to draw and reload, even when falling in with a new group.
export function joinDraw(us: Units, u: Person, every: number) {
  const t = us.sim.tick;
  for (const ally of us.home) {
    if (ally === u || ally.type !== 'longbow' || !ally.mem.plunge || ally.b.gone ||
      Number(ally.mem.swung) < t - 1 || ally.mem.every !== every || Math.hypot(ally.x - u.x, ally.z - u.z) > 10) continue;
    const age = t - Number(ally.mem.swing);
    if (age >= 0 && age < .22 * every) return age;
  }
  return 0;
}
