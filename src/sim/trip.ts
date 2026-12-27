// One winch draws him in towards the ankles. His boots and second winch
// drive him across the line while the first supplies the centripetal force.
// Count the angle he *travels*, even if he gets shoved backwards.
import { clamp, qo, wrap, yawQ } from './math.ts';
import { haul, launch, LEGS, loose, tied, wide, WINCH } from './flight.ts';
import { land } from './irregulars.ts';
import { inRect, type V3 } from './model.ts';
import { HZ } from './tune.ts';
import type { Person, Units } from './units.ts';
import { face, middle, REEL } from './vanguard.ts';

const LAP = 2 * Math.PI, RADIUS = 2.75, RUN = 7.2;
export const ankle = (us: Units, o: Person): V3 => [o.x, us.feet(o) + .78, o.z];
const radius = (u: Person, o: Person) => Math.hypot(u.x - o.x, u.z - o.z);
const bearing = (u: Person, o: Person) => Math.atan2(u.x - o.x, u.z - o.z);
export const tripLength = (u: Person, o: Person) => LAP * RADIUS + Math.max(0, radius(u, o) - RADIUS);

/** Check the whole turn before committing: open, fairly level ground,
 * with room for both shoulders all the way round and a line to the feet. */
export function canCircle(us: Units, u: Person, o: Person) {
  const d = radius(u, o), at = ankle(us, o), floor = us.feet(o);
  if (d < RADIUS - .55 || Math.abs(us.feet(u) - floor) > .55 || !wide(us, u, us.at(u), at)) return false;
  const point = (a: number): V3 => [o.x + Math.sin(a) * RADIUS, floor + middle(u), o.z + Math.cos(a) * RADIUS];
  let prev = point(0);
  for (let i = 1; i <= 16; i++) {
    const p = point(i * LAP / 16);
    if (us.sim.nav.cell(p[0], p[2]) < 0 || Math.abs(us.sim.floor(p[0], p[2], floor + .6) - floor) > .35 ||
        floor < .6 && us.sim.s.moats?.some(m => inRect(m, p[0], p[2], u.r)) || us.war.burning(p[0], p[2], floor) ||
        !wide(us, u, prev, p) || !us.sim.shots.sees(at, p)) return false;
    prev = p;
  }
  return true;
}

export interface Circuit { start: number; angle: number; arc: number; sign: number }
export function startCircle(us: Units, u: Person, o: Person, mate: Person): Circuit {
  const a = bearing(u, o), sign = wrap(bearing(mate, o) - a) > 0 ? -1 : 1;
  const v: V3 = [Math.cos(a) * sign * LEGS.out, LEGS.up * .77, -Math.sin(a) * sign * LEGS.out];
  const ticks = 5 * HZ;
  launch(us, u, { v, pull: WINCH.most, on: ticks, take: ticks, end: v }, ankle(us, o), o.b);
  u.mem.step = 'circle'; u.mem.from = us.sim.tick; u.mem.gx = u.x; u.mem.gz = u.z;
  us.note(u, 'fight', 'Winding the cables around both ankles');
  return { start: us.sim.tick, angle: a, arc: 0, sign };
}

export function circle(us: Units, u: Person, o: Person, lap: Circuit) {
  const k = us.sim.tick - lap.start, r = radius(u, o), a = bearing(u, o), da = wrap(a - lap.angle);
  if (!tied(u) || r < 1.98 || Math.abs(da) > .24 || k >= 5 * HZ || Math.abs(us.feet(u) - us.feet(o)) > 1.1 ||
      !us.sim.shots.sees(us.at(u), ankle(us, o))) return 'break';
  lap.arc += da * lap.sign;
  lap.angle = a;
  if (lap.arc >= LAP) return 'pull';
  const x = Math.sin(a), z = Math.cos(a), s = lap.sign, rb = u.b.rb, v = rb.linvel();
  const radial = (v.x - o.vx) * x + (v.z - o.vz) * z, across = s * ((v.x - o.vx) * z - (v.z - o.vz) * x);
  // Pay out on an inward skid. Never push out through a slack rope.
  const goal = clamp((RADIUS - r) * 2.5, -6, 3);
  const pull = clamp(across * across / r + 5 * (radial - goal), 0, WINCH.most);
  const drive = clamp((RUN - across) * 5 + across * radial / r, -10, 11);
  const ahead: V3 = [u.x + (s * z * across + x * radial) * .1, u.y, u.z + (-s * x * across + z * radial) * .1];
  if (!wide(us, u, us.at(u), ahead)) return 'break';
  u.mem.pull = pull;
  haul(us, u, k, undefined, { swing: true });
  const kick = v.y < .15 && us.feet(u) < us.sim.floor(u.x, u.z, us.feet(u) + .25) + .045;
  const J = rb.mass() * s * drive / HZ;
  rb.applyImpulse({ x: J * z, y: kick ? rb.mass() * (2.1 - v.y) : 0, z: -J * x }, true);
  face(u, u.x + s * z - .4 * x, u.z - s * x - .4 * z, .2);
  rb.setRotation(qo(yawQ(u.yaw)), true);
  u.pose = REEL.fly; u.poseT = .5 + .45 * lap.arc / LAP;
  u.mem.gx = u.x; u.mem.gz = u.z;
  return 'running';
}

/** Let the runner skid out along the tangent, even when the line snaps. */
export function releaseCircle(us: Units, u: Person) {
  loose(us, u);
  if (u.mem.step !== 'circle') return;
  u.mem.step = null;
  if (u.mem.ride !== 'air') return;
  if (u.b.gone || u.state === 'fallen' || u.state === 'down') { u.mem.ride = null; return; }
  const v = u.b.rb.linvel();
  land(us, u);
  u.b.rb.setLinvel(v, true);
}
