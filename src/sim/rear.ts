// A neck attack starts behind the shoulders. Getting there is movement on
// real ground (or a swing to an overhead anchor), never part of the climb.
import { inRect, type V3 } from './model.ts';
import { tied, wide } from './flight.ts';
import { HZ } from './tune.ts';
import { able, type Person, type Units } from './units.ts';

/** Signed distance along its facing, measured in radii of the approach. */
export function behind(u: Person, o: Person, depth = .55) {
  const x = u.x - o.x, z = u.z - o.z;
  return x * Math.sin(o.yaw) + z * Math.cos(o.yaw) < -depth * Math.hypot(x, z);
}

// A line that's caught the far shoulder resists a pivot, right up
// until the rider takes hold. A cut line can't hold the creature.
const winches = new WeakMap<Person, Person>();
export function catchBack(u: Person, o: Person) { winches.set(o, u); }
export function onBack(o: Person) {
  const u = winches.get(o);
  return !!u && u.mem.at === o.id && u.mem.latch === 1 && able(u) && (u.mem.step === 'scale' || tied(u));
}

/** The next step has to be clear, dry, and at boot level all the way.
 * A footpath past a crowd of raiders is no use as an attack route. */
export function clearStep(us: Units, u: Person, p: V3) {
  const s = us.sim, floor = us.feet(u), [x, , z] = p;
  return s.nav.cell(x, z) >= 0 && !(floor < .6 && s.s.moats?.some(m => inRect(m, x, z, u.r))) &&
    !us.war.burning(x, z, floor) && Math.abs(s.floor(x, z, u.y) - floor) <= .32 && wide(us, u, us.at(u), p);
}

interface Run { o: Person; side: number; seen: number; changed: boolean; x: number; z: number; check: number }
const routes = new WeakMap<Person, Run>();

/** Take the tangent to a circle outside the creature's reach and follow it
 * round. Keep the chosen side even if the giant turns a little. If a
 * wall cuts us off, try the opposite flank once. */
export function roundBack(us: Units, u: Person, o: Person) {
  const tick = us.sim.tick, dx = u.x - o.x, dz = u.z - o.z, d = Math.hypot(dx, dz);
  if (Math.abs(us.feet(u) - us.feet(o)) > .75 || d < .3 || u.mem.wet) return false;
  const r = o.r + 2.65, bearing = Math.atan2(dx, dz);
  let route = routes.get(u);
  if (!route || route.o !== o || tick - route.seen > 1) {
    const side = Math.sin(bearing - o.yaw) >= 0 ? 1 : -1;
    routes.set(u, route = { o, side, seen: tick, changed: false, x: u.x, z: u.z, check: tick + HZ });
  }
  route.seen = tick;
  const stuck = tick >= route.check && Math.hypot(u.x - route.x, u.z - route.z) < .6;
  if (tick >= route.check) { route.x = u.x; route.z = u.z; route.check = tick + HZ; }
  const turn = Math.max(.4, Math.acos(Math.min(1, r / d)));
  const step = (side: number) => {
    const a = bearing + side * turn;
    const x = r * Math.sin(a) - dx, z = r * Math.cos(a) - dz, f = .88 / (Math.hypot(x, z) || 1);
    const p: V3 = [u.x + f * x, u.y, u.z + f * z];
    if (!clearStep(us, u, p) || us.list.some(b => b !== o && b.side !== u.side && able(b) &&
        Math.abs(b.y - u.y) < 2 && Math.hypot(b.x - p[0], b.z - p[2]) < 1.6 + b.r)) return false;
    u.face = null; u.seat = p; u.mem.job = 'own'; us.go(u, null);
    us.note(u, 'fight', 'Circling behind ' + us.name(o));
    return true;
  };
  if (!stuck && step(route.side)) return true;
  if (route.changed) return false;
  route.changed = true; route.side *= -1;
  return step(route.side);
}
