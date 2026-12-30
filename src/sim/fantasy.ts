import { SPEC, isKnight, label, type V3 } from './model.ts';
import { ANIM, HZ } from './tune.ts';
import { qo, yawQ } from './math.ts';
import { fist } from './limbs.ts';
import type { Person, Units } from './units.ts';

export const WARG_RISE = SPEC.post.size[1] / 2;
const reach = 2.35;

// Commit to the direction at wind-up. Anyone who leaves the arc before
// contact escapes. Check the club's line separately for each defender.
export function sweep(us: Units, u: Person, target?: Person) {
  const S = us.sim;
  if (!u.sweep && target) {
    const effect = us.combat(u);
    if (us.hesitates(u, effect.hesitate)) return;
    us.note(u, 'fight', fist(u) ? 'Winding up a sweep with its fist' : 'Winding up a club sweep');
    const yaw = Math.atan2(target.x - u.x, target.z - u.z);
    u.sweep = { start: S.tick, duration: Math.round(103 * u.grip * effect.time), yaw, hit: false };
    S.exchange({ tick: S.tick, from: u.b.slot, to: target.b.slot, result: 'windup', bash: false, pos: us.at(target) });
  }
  const swing = u.sweep;
  if (!swing) return;
  const p = (S.tick - swing.start) / swing.duration;
  if (p >= 1) {
    u.sweep = undefined; u.mem.job = ''; u.face = null; u.next = S.tick;
    return;
  }
  const x = Math.sin(swing.yaw), z = Math.cos(swing.yaw);
  u.face = [u.x + x, u.y, u.z + z];
  us.root(u);
  u.pose = ANIM.sweep; u.poseT = p;
  if (swing.hit || p < .55) return;
  swing.hit = true;
  mow(us, u, swing.yaw, reach, fist(u), 'Flung back by a troll');
}

/** Whether a club that comes round from one side to the other meets somebody: ahead or to either side, but not behind. */
export const mown = (us: Units, u: Person, o: Person, yaw: number, far: number) => {
  if (o.side === u.side || o.b.gone || o.mem.hidden || o.hp <= 0 || o.state === 'fallen' || o.state === 'recovering') return false;
  const dx = o.x - u.x, dz = o.z - u.z, d = Math.hypot(dx, dz);
  return d >= .01 && d <= far && Math.sin(yaw) * dx + Math.cos(yaw) * dz >= .33 * d && Math.abs(us.feet(o) - us.feet(u)) <= .85;
};
/** Nothing solid between them. What he holds in his own hands does not count. */
export const clear = (us: Units, u: Person, o: Person) => us.sim.shots.sees([u.x, us.feet(u) + 1.14, u.z], [o.x, o.y + .22, o.z], u.mem.armed ? [String(u.mem.club)] : []);
/** Everybody it meets goes flying, the troll's victims and the siege giant's alike. */
export function mow(us: Units, u: Person, yaw: number, far: number, bare: boolean, why: string) {
  const S = us.sim, k = bare ? .7 : 1;
  let struck = 0;
  for (const o of us.list) {
    if (!mown(us, u, o, yaw, far)) continue;
    const dx = o.x - u.x, dz = o.z - u.z, d = Math.hypot(dx, dz);
    const pos: V3 = [o.x, o.y + .22, o.z];
    if (!clear(us, u, o)) continue;
    struck += o.mass;
    const knight = isKnight(o.type), guard = o.type === 'guard';
    const speed = knight ? 3.6 : guard ? 4.9 : 6.3;
    const lift = knight ? 3.35 : guard ? 4.18 : 4.85;
    // Impulse first so even a lethal strike carries the fallen body away.
    o.b.rb.applyImpulse({ x: dx / d * speed * k * o.mass, y: lift * k * o.mass, z: dz / d * speed * k * o.mass }, true);
    us.hurt(o, knight || bare ? 1 : 2, u.id, bare ? 'Knocked aside by a fist' : 'Caught by a sweeping club');
    if (o.hp > 0) {
      us.topple(o, why, u.id);
      o.mem.flung = 1;
    }
    S.exchange({ tick: S.tick, from: u.b.slot, to: o.b.slot, bash: true, result: 'hit', pos });
  }
  return struck;
}

// Look straight ahead toward the bell for a low wall, or spring at a
// defender in the open. Sample the full arc before leaving the ground.
// Rapier owns the flight, so a new obstacle can still interrupt it.
export function pounce(us: Units, u: Person) {
  const S = us.sim, n = S.nav, B = S.s.bell;
  if (u.hold || u.slow < .8 || S.tick < Number(u.mem.jumpReady ?? 0) || Math.abs(u.b.rb.linvel().y) > .35) return false;
  const foe = us.foe(u, 5.4, o => o.state !== 'fallen' && !us.perched(o));
  const dx = (foe?.x ?? B[0]) - u.x, dz = (foe?.z ?? B[2]) - u.z, d = Math.hypot(dx, dz);
  if (d < 3.25 || S.T.gravity <= 0 || foe?.b.animal && S.tick >= Number(foe.mem.parted ?? 0)) return false; // a bear or a dog it goes for on foot, see bearDuel.ts
  const x = dx / d, z = dz / d, ground = us.feet(u);
  const distance = Math.min(4.3, d - (foe ? 1.05 : .35));
  const cell = (m: number) => n.node(u.x + x * m, u.z + z * m, ground);
  const landing = cell(distance);
  let front = 0;
  for (let m = .25; m < d; m += .25) {
    const c = cell(m);
    if (c < 0 || n.height[c] < ground - .45 || n.height[c] > ground + WARG_RISE) return false;
    if (n.height[c] > ground + .36) { front = m; break; }
    if (m > distance && foe) break;
  }
  if (!foe && !front) return false;
  // The gap between two posts reads as open ground, but it is too narrow for shoulders. Tall posts behind a low wall are a wall too high to jump.
  if (front) for (let m = front; m < Math.min(d, front + 2.4); m += .1) {
    const c = cell(m); if (c < 0) continue; if (n.height[c] > ground + WARG_RISE) return false; if (!n.blocked[0][c] || n.height[c] > ground + .36) continue;
    for (const e of [-.4, -.2, .2, .4]) { const q = n.cell(u.x + x * m + z * e, u.z + z * m - x * e); if (q >= 0 && n.height[q] > ground + WARG_RISE) return false; }
  }
  if (front > 2.45) {
    // Approach a viable takeoff even if the ordinary walking route goes around.
    const run = cell(front - 1.9), here = cell(0);
    if (run < 0 || here < 0 || !n.clear(here, run, 0)) return false;
    us.go(u, { x: n.x(run), z: n.z(run), r: .12, why: 'Running up to jump' });
    u.mem.job = 'runup'; u.face = null;
    us.note(u, 'seek', 'Running up to jump');
    return true;
  }
  if (landing < 0 || n.blocked[0][landing] || Math.abs(n.height[landing] - ground) > .22) return false;
  let wall = false;
  for (let i = 1; i < 20; i++) {
    const f = i / 20, c = cell(f * distance);
    if (c < 0 || n.height[c] < ground - .45 || n.height[c] > ground + 4 * WARG_RISE * f * (1 - f)) return false;
    if (n.height[c] > ground + .36) wall = true;
  }
  if (!wall && !foe) return false;
  spring(us, u, x, z, distance, wall ? 'Leaping over the wall' : 'Pouncing', wall ? 'Warg leapt over a low wall' : 'Warg sprang at ' + label(foe!.id));
  return true;
}
/** Off the ground, so far in the direction x, z. The caller has seen to it that the way is clear. */
export function spring(us: Units, u: Person, x: number, z: number, distance: number, why: string, told: string) {
  const S = us.sim, vy = Math.sqrt(2 * S.T.gravity * WARG_RISE), time = 2 * vy / S.T.gravity;
  u.yaw = Math.atan2(x, z);
  u.b.rb.setRotation(qo(yawQ(u.yaw)), true);
  u.b.rb.setLinvel({ x: x * distance / time, y: vy, z: z * distance / time }, true);
  u.leap = { start: S.tick, duration: Math.round(time * HZ) };
  u.mem.jumpReady = S.tick + 3 * HZ;
  u.mem.job = ''; u.path = []; u.goal = null; u.face = null;
  u.pose = ANIM.leap; u.poseT = 0;
  us.note(u, u.state === 'retreat' ? 'retreat' : 'seek', why);
  S.emit('climb', u.id, told, us.at(u));
}
