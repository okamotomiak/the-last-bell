// A dwarf's temporary lookout is separate from his orders and his permanent
// post. In particular, a raid must not move him in the next wave's blueprint.
import type { V3 } from './model.ts';
import { HZ } from './tune.ts';
import { footing } from './air.ts';
import { called } from './duty.ts';
import { LEAP, loaded } from './demolition.ts';
import { highRims, roomy, steady, wide } from './flight.ts';
import { under, unseen } from './irregulars.ts';
import type { Body } from './sim.ts';
import { BOILER, boiler, canPull, steamCost, steamLeft } from './steam.ts';
import { swing } from './swing.ts';
import { swingTo } from './travel.ts';
import { able, type Person, type Units } from './units.ts';
import { CABLE, hop, isHuge, middle, strikeDistance, weakness } from './vanguard.ts';

interface Watch {
  perch?: V3;
  scan: number;
  nextSwing: number;
  /** Once per attack, even if the giant turns to face him again. */
  flankUntil: number;
  returning: boolean;
}
const watches = new WeakMap<Person, Watch>();
export function leaveWatch(u: Person) { watches.delete(u); }
const flat = (u: Person, p: V3) => Math.hypot(u.x - p[0], u.z - p[2]);
const distance = (p: V3, q: V3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const floorAt = (us: Units, u: Person): V3 => [u.x, us.feet(u), u.z];
const high = 1.45;
const foe = (u: Person, o: Person) => o.side !== u.side && able(o) && !o.mem.hidden && !o.mem.ride && o.state !== 'retreat' && !unseen(o, u);
const exposed = (us: Units, u: Person, p: V3, committed = false) => us.list.some(o => foe(u, o) &&
  Math.abs(us.feet(o) - p[1]) < (!committed && isHuge(o) ? 2 * (o.hh + o.r) : high) && flat(o, p) < o.r + 2.6);
const platform = (b?: Body, committed = false) => b && !b.fire && !b.spikes && b.type !== 'post' &&
  ['stone', 'board', 'gate', 'log'].includes(b.kind) && (committed ? !b.gone && !b.shifted : steady(b));

/** Check the actual boards, including clearance for his boots on both
 * sides. A single post is a fine hook but a terrible place to stand. */
function safe(us: Units, u: Person, p: V3, committed = false) {
  const [x, y, z] = p;
  if (us.sim.nav.cell(x, z) < 0 || us.war.burning(x, z, y) || exposed(us, u, p, committed)) return false;
  // A secured plank can flex briefly under the dwarf's own pull.
  if (!platform(under(us, x, y + .45, z, .7)?.b, committed)) return false;
  if (us.home.some(o => {
    const q = o !== u && able(o) && watches.get(o)?.perch;
    return q && distance(q, p) < 1;
  })) return false;
  const h = footing(us, u, x, z, y + .45, .34, .85);
  return h !== null && Math.abs(h - y) < .18 && us.sim.shots.sees([x, y + .12, z], [x, y + 2 * middle(u), z]);
}

/** Only sample nearby upper surfaces, even in castles with several
 * thousand pieces. This also works before anyone has needed a stair map. */
function lookout(us: Units, u: Person, target: Person | null) {
  const S = us.sim, spots: { p: V3; cost: number }[] = [];
  const top = { x: u.x, y: 18, z: u.z };
  const sharing = us.home.some(o => o !== u && able(o) && watches.get(o)?.perch);
  function consider(p: V3) {
    const d = flat(u, p), shot = target ? flat(target, p) : 0;
    if (d > CABLE.hop || shot > CABLE.reach + 2 || Math.hypot(p[0] - u.home[0], p[2] - u.home[2]) > CABLE.reach) return;
    const cost = d + shot * .6 - Math.min(6, p[1]) + (distance(u.home, p) < 1.6 ? -5 : 0);
    spots.push({ p, cost });
  }
  S.w.collidersWithAabbIntersectingAabb({ x: u.x, y: 7, z: u.z }, { x: CABLE.hop, y: 7 - high, z: CABLE.hop }, c => {
    if (c.isSensor()) return true;
    const b = S.bodyOf(c);
    // Fixed map boundaries (including the cliffs beside the bell) are not posts.
    if (!platform(b)) return true;
    const q = c.projectPoint(top, true)?.point;
    if (!q || q.y < high || q.y > 12) return true;
    const centre = c.translation(), dx = centre.x - q.x, dz = centre.z - q.z;
    const inset = Math.min(1, .65 / (Math.hypot(dx, dz) || 1));
    const p: V3 = [q.x + dx * inset, q.y, q.z + dz * inset];
    consider(p);
    // Dwarves coming from the same road need distinct places to stand.
    if (sharing && inset < 1) {
      consider([centre.x, q.y, centre.z]);
      if (Math.hypot(dx, dz) > 1.2) consider([2 * centre.x - p[0], q.y, 2 * centre.z - p[2]]);
    }
    return true;
  });
  for (const { p } of spots.sort((a, b) => a.cost - b.cost).slice(0, 24)) {
    if (!safe(us, u, p)) continue;
    if (target && !S.shots.sees([p[0], p[1] + middle(u), p[2]], weakness(us, target))) continue;
    return p;
  }
}

/** Allow for kicking off on the wrong side of it. A dwarf without a
 * platform can still fight in an open yard. */
function returnCost(us: Units, o: Person, perch?: V3) {
  return perch ? steamCost(Math.hypot(Math.min(CABLE.hop, flat(o, perch) + 4), us.feet(o) - perch[1])) : 0;
}
export function retreatReserve(us: Units, u: Person, o: Person) {
  return returnCost(us, o, watches.get(u)?.perch);
}
export function afterLaunch(u: Person) {
  const w = watches.get(u);
  if (w) { w.returning = true; w.flankUntil = 0; w.scan = 0; }
}
export function refuge(u: Person) { return watches.get(u)?.perch; }

/** A shove or a bad dismount can put him directly under the boards. Get
 * out from under them on the nearest clear side, then try the climb again. */
function stepOut(us: Units, u: Person, p: V3) {
  if (flat(u, p) > 4 || p[1] - us.feet(u) < .9) return false;
  const a = Math.atan2(u.x - p[0], u.z - p[2]), clear = roomy(us, u);
  const m = u.mem;
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) for (const r of [2, 2.7, 3.6]) {
    const x = p[0] + Math.sin(a + k * Math.PI / 4) * r, z = p[2] + Math.cos(a + k * Math.PI / 4) * r;
    const d = Math.hypot(x - u.x, z - u.z);
    if (d < .35 || d > 3.6 || !us.sim.shots.sees([x, u.y, z], [x, p[1] + .5, z]) ||
        !clear([us.at(u), [x, u.y, z]]) || exposed(us, u, [x, us.feet(u), z])) continue;
    const h = footing(us, u, x, z, u.y, .25);
    if (h === null || Math.abs(h - us.feet(u)) > .2 || !canPull(us, u, distance(p, [x, h, z]))) continue;
    m.bx = x; m.bz = z; m.most = 2 + d; [m.wx, m.wy, m.wz] = p;
    m.step = 'brink'; m.from = us.sim.tick; m.job = 'own'; us.go(u, null);
    us.note(u, 'return', 'Getting clear of the overhang');
    return true;
  }
  return false;
}

/** The platform may have broken, burned or been overrun during the cast. */
export function lostPerch(us: Units, u: Person) {
  const w = watches.get(u);
  // If he has already lifted off, a giant walking under the deck is a
  // reason to finish the climb. A missing or occupied landing still isn't safe.
  if (!w?.perch || safe(us, u, w.perch, u.mem.ride === 'air')) return false;
  w.perch = undefined; w.scan = 0;
  return true;
}

/** Prefer a swing to the back quarter. Check where the flight actually
 * stops, rather than assuming that he can land precisely on the mark. */
export function flank(us: Units, u: Person, o: Person, reserve: number, assisted = false) {
  const a = us.at(u), X = Math.sin(o.yaw), Z = Math.cos(o.yaw);
  const facing = (x: number, z: number) => (X * x + Z * z) / (Math.hypot(x, z) || 1);
  const before = facing(u.x - o.x, u.z - o.z);
  if (before < -.35 || !canPull(us, u, 6, reserve + steamCost(4))) return false;
  const side = (u.x - o.x) * Z - (u.z - o.z) * X > 0 ? -1 : 1;
  const y = us.feet(o), rise = us.feet(u) - y > 1 ? 0 : 1.65;
  const perch = refuge(u);
  function budget(stop: V3) {
    if (!foe(u, o) || flat(o, stop) > CABLE.reach || exposed(us, u, stop) || (perch && !safe(us, u, perch))) return null;
    const from: V3 = [stop[0], stop[1] + middle(u), stop[2]];
    if (!wide(us, u, from, [o.x, from[1], o.z]) || !us.sim.shots.sees(from, weakness(us, o))) return null;
    return returnCost(us, o, perch) + steamCost(strikeDistance(us, u, o, from));
  }
  let tries = 0;
  // A shorter arc between the deep and wide approaches often clears
  // the same pole and keeps enough steam for the retreat.
  const marks = [[.62, 6], [1.04, 5.3], [1.37, 6], [-.62, 6], [-1.04, 5.3], [-1.37, 6]].map(([angle, reach]): V3 =>
    [o.x - Math.sin(o.yaw + angle * side) * reach, y, o.z - Math.cos(o.yaw + angle * side) * reach]);
  // A partner can hold it still while he runs the last part. If the
  // nearest pole is short of the far shoulder, swing out to the side.
  const sideRun = assisted && before > .45, long = marks.length;
  if (sideRun) {
    const d = Math.hypot(o.x - u.x, o.z - u.z), x = (o.x - u.x) / d, z = (o.z - u.z) / d;
    for (const s of [side, -side]) {
      const along = Math.min(10, d - 1);
      marks.push([a[0] + along * x + 4.4 * z * s, y, a[2] + along * z - 4.4 * x * s]);
    }
  }
  for (const [i, to] of marks.entries()) {
    if (i === long) tries = 0;
    const d = flat(u, to);
    if (d < 6 || d > 16 || exposed(us, u, to)) continue;
    const rim = highRims(us, a, to[0], to[2], CABLE.reach, true, undefined, false, rise)
      .find(({ p }) => us.sim.shots.sees(a, p));
    if (!rim) continue;
    if (++tries > 3) continue;
    const arc = swing(us, u, a, to, rim.p, LEAP.light);
    if (!arc) continue;
    const [x, , z] = arc.stop, dx = x - o.x, dz = z - o.z, after = facing(dx, dz);
    const stop: V3 = [x, y + middle(u), z];
    // Allow for him turning while the dwarf touches down. A landing
    // directly abreast of the shoulders can turn into a frontal attack.
    const wideOfIt = sideRun && after <= before - .24 && Math.abs(Z * dx - X * dz) >= 3.2 && Math.hypot(dx, dz) < 8;
    if (after > Math.min(-.2, before - .32) && !wideOfIt) continue;
    // A post beside the landing may be between them by the time he can
    // fire. Leave room on that bearing too. Aim checks his actual shot.
    const lead = arc.f.take / HZ + .6;
    if (!wide(us, u, stop, [o.x + lead * o.vx, stop[1], o.z + lead * o.vz])) continue;
    if (swingTo(us, u, to, arc, { reserve: budget, why: `Swinging behind ${us.name(o)}` })) return true;
  }
  return false;
}

/** A pole can take him most of the way to a distant deck, keeping his
 * boots off the road. Leave room to brake outside its supporting posts. */
function cross(us: Units, u: Person, p: V3) {
  const d = flat(u, p), a = us.at(u);
  if (d < 8 || !canPull(us, u, 6, steamCost(Math.hypot(3, p[1] - us.feet(u))))) return false;
  const x = (p[0] - u.x) / d, z = (p[2] - u.z) / d;
  for (const side of [0, 2.8, -2.8]) {
    const to: V3 = [p[0] - x * 2.3 + side * z, us.feet(u), p[2] - z * 2.3 - side * x];
    const hook = highRims(us, a, to[0], to[2], CABLE.reach, true)
      .find(({ p }) => p[1] > a[1] + 1.65 && us.sim.shots.sees(a, p));
    if (!hook) continue;
    const arc = swing(us, u, a, to, hook.p, loaded(u) ? LEAP.laden : LEAP.light);
    if (!arc || distance(arc.stop, p) > d - 1) continue;
    const reserve = (stop: V3) => exposed(us, u, stop) || !safe(us, u, p) ? null : steamCost(distance(stop, p) + .5);
    if (swingTo(us, u, to, arc, { reserve, why: 'Swinging back to high ground' })) return true;
  }
  return false;
}

/** A helper recruited before his own decision tick must keep enough
 * steam to return to the boards too. */
function survey(us: Units, u: Person, target: Person | null) {
  const m = u.mem, t = us.sim.tick;
  if (u.side !== 'home' || m.held || m.attack || m.march || m.hopx != null || m.form != null || m.prey || called(us, u)) {
    leaveWatch(u); return false;
  }
  let w = watches.get(u);
  if (!w) {
    // Once threatened, keep looking even between attackers. A dwarf held
    // up in a fight at the foot of the deck can still rejoin his mates.
    if (!target && !us.list.some(o => foe(u, o) && flat(o, u.home) < (isHuge(o) ? CABLE.post : CABLE.hop))) return false;
    w = { scan: 0, nextSwing: 0, returning: false, flankUntil: 0 };
    watches.set(u, w);
  }
  const at = floorAt(us, u), above = at[1] >= high;
  if (t >= w.scan) {
    w.scan = t + HZ / 2;
    if (above && safe(us, u, at)) w.perch = at;
    else if (!w.perch || !safe(us, u, w.perch) || flat(u, w.perch) > CABLE.hop) w.perch = lookout(us, u, target);
  }
  const p = w.perch, home = p && distance(p, at) < 1.5 && Math.abs(p[1] - at[1]) < .45;
  if (home) w.returning = false;
  return { at, w, p, home };
}

export function availableForTeam(us: Units, u: Person, target: Person) {
  const site = survey(us, u, target);
  return !site || !site.p || !site.w.returning;
}

/** Called on the normal defender decision tick. True when positioning or
 * waiting takes precedence over an immediate shot or a walk home. */
export function watch(us: Units, u: Person, target: Person | null, ready: boolean): boolean {
  const site = survey(us, u, target);
  if (!site) return false;
  const { at, w, p, home } = site, m = u.mem, t = us.sim.tick;
  const reserve = target ? returnCost(us, target, p) : 0;
  const shot = target ? strikeDistance(us, u, target) : 0;
  const attack = target && ready && canPull(us, u, shot, reserve);
  const urgent = target && (target.id === us.sim.orders.target || flat(target, us.objective(u)) < 5);
  if (attack && !urgent && !w.returning && t >= w.flankUntil && t >= w.nextSwing) {
    w.nextSwing = t + HZ / 4;
    if (flank(us, u, target, reserve)) {
      w.flankUntil = t + 5 * HZ;
      return true;
    }
  }
  if (!p) { w.returning = false; return false; }
  if (home) {
    if (attack) {
      // Let an approaching giant pass the pole. A long frontal cast
      // spends the very steam that could take him round to the back.
      const dx = u.x - target.x, dz = u.z - target.z, d = Math.hypot(dx, dz);
      const closes = dx * target.vx + dz * target.vz > .08 * d;
      const rear = dx * Math.sin(target.yaw) + dz * Math.cos(target.yaw) < -.25 * d;
      // A newly arrived raider needs a few steps to show his heading.
      if (urgent || rear || d < 5.5 || !closes && t - target.b.born >= 1.5 * HZ) return false;
    }
    if (u.goal) us.go(u, null);
    us.root(u); m.job = 'own'; u.face = target ? us.at(target) : null;
    us.note(u, 'guard', !target ? 'Watching from high ground' : attack ? 'Waiting for a flank to open' :
      steamCost(shot) + reserve > boiler(u.type, u.career).most ? 'Waiting for a closer shot' : 'Saving steam for the attack and the return');
    return true;
  }
  if (target && !w.returning && t < w.flankUntil) {
    if (attack) return false;
    // A moving giant can add a few metres to the trip. If the landing
    // is clear and pressure is almost there, keep the rear position.
    if (steamLeft(u, t + HZ / 2) >= steamCost(shot) + reserve && !exposed(us, u, at)) {
      us.root(u); m.job = 'own'; u.face = us.at(target);
      us.note(u, 'guard', 'Saving steam for the attack and the return');
      return true;
    }
  }
  if (ready && canPull(us, u, distance(at, p))) {
    if (cross(us, u, p) || hop(us, u, p) || stepOut(us, u, p)) return true;
    w.perch = undefined; w.returning = false; w.scan = t + HZ;
    return false;
  }
  // Leave the usual close defence and evasion available on the ground.
  return false;
}
