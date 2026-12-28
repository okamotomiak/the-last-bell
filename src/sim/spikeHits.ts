// What spikes do to people, checked once a tick. The rules for fitting them are in spikes.ts.
import { add, arr, dot, mul, qinv, rot, sub } from './math.ts';
import { label, type V3 } from './model.ts';
import type { Body, Simulation } from './sim.ts';
import { axisOf, FACES, faces, halfOf, signOf, SPIKE, stab } from './spikes.ts';
import { HZ } from './tune.ts';

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Raiders who have already hurt themselves on standing spikes this battle. Rows of them must not kill by themselves. */
const pricked = new WeakMap<Simulation, Set<number>>();
const struck = new WeakMap<Body, Map<number, number>>();

export function jab(S: Simulation) {
  const near = S.units.list.filter((u) => u.state !== 'down' && !u.b.gone && !u.mem.ride);
  if (!near.length) return;
  for (const b of S.bodies) {
    if (!b.spikes || b.gone) continue;
    const h = halfOf(b), reach = Math.hypot(...h) + SPIKE.long, p = S.pos(b), q = S.rotation(b), back = qinv(q);
    const lv = arr(b.rb.linvel()), wv = arr(b.rb.angvel());
    for (const u of near) {
      if (u.b.gone || Math.hypot(u.x - p[0], u.z - p[2]) > reach + u.r + (u.crawl ? u.hh : 0.5)) continue;
      const c = arr(u.b.rb.translation()), own = arr(u.b.rb.linvel());
      let best: { speed: number; at: V3; n: V3; up: boolean } | undefined;
      // A person is a rod with rounded ends. Five balls along it are close enough here.
      const axis: V3 = u.crawl ? rot(S.rotation(u.b), [0, u.hh, 0]) : [0, u.hh, 0];
      for (let i = 0; i < 5; i++) {
        const ball = add(c, mul(axis, i / 2 - 1)), local = rot(back, sub(ball, p));
        for (const face of faces(b.spikes)) {
          const k = axisOf(face), s = signOf(face), free = s * local[k] - h[k] - u.r;
          if ([0, 1, 2].some((j) => j !== k && Math.abs(local[j]) - h[j] > u.r * 0.6)) continue;
          const n = rot(q, FACES[face]), at = sub(ball, [n[0] * u.r, n[1] * u.r, n[2] * u.r]);
          const speed = -dot(sub(own, add(lv, cross(wv, sub(at, p)))), n);
          // Fast things cover more than the length of a spike between two ticks.
          if (free < -0.15 || free > SPIKE.long * 0.7 + Math.max(0, speed) / HZ) continue;
          const tread = n[1] > 0.7 && free < 0.12 && Math.hypot(own[0], own[2]) > 0.4;
          const met = Math.max(speed, tread ? 1 : 0);
          if (!best || met > best.speed) best = { speed: met, at, n, up: tread };
        }
      }
      const harm = best ? stab(best.speed) : 0;
      if (!best || !harm) continue;
      if (harm === 1) {
        // Your own people know where the points are and step round them.
        if (u.side === 'home') continue;
        const seen = pricked.get(S) ?? new Set<number>();
        pricked.set(S, seen);
        if (seen.has(u.i)) continue;
        seen.add(u.i);
      } else {
        const last = struck.get(b) ?? new Map<number, number>();
        struck.set(b, last);
        if (S.tick - (last.get(u.i) ?? -1e9) < 0.75 * HZ) continue;
        last.set(u.i, S.tick);
      }
      const why = harm > 1 ? `Driven onto the spikes of ${label(b.id)}` : `${best.up ? 'Stepped on' : 'Caught on'} the spikes of ${label(b.id)}`;
      S.units.hurt(u, harm, b.id, why, best.up ? 'spike' : 'cut', undefined, best.n);
      if (harm > 1 && u.hp > 0 && u.state !== 'fallen' && u.state !== 'recovering') S.units.topple(u, why, b.id);
      u.b.rb.wakeUp();
    }
  }
}
