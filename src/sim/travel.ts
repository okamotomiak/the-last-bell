// How the dwarves get from one place to another when nobody needs hitting: a few steps, and then the cables. He hooks on to high timber or masonry, or to the ground beyond, lets the winches pull him along
// his way, comes down on his boots and runs on. It is the same flight as everywhere else, see flight.ts, so it takes him only where legs, weight and a taut cable do.
// Up and down walls he goes the short way as well, where the stairs would be a long way round. See "Getting about" in DESIGN.md.
import { label, type V3 } from './model.ts';
import { BURST_COST, canPull, spendSteam, SPIN_END } from './steam.ts';
import { HZ } from './tune.ts';
import { qo, yawQ } from './math.ts';
import { grip, haul, launch, loose, roomy, skid, skids, speed, supported, tied } from './flight.ts';
import { CAST, nextHook, slingshot, swing, type Arc } from './swing.ts';
import { land, under } from './irregulars.ts';
import { LEAP, loaded } from './demolition.ts';
import { CABLE, face, hop, REEL, REELS } from './vanguard.ts';
import { leaveWatch } from './watch.ts';
import { CELL } from './nav.ts';
import { able, type Goal, type Person, type Units } from './units.ts';
import type { PathOptions } from './nav.ts';
import { leaveTeam } from './takedown.ts';

/** First leg of a journey and the space to leave around raiders, in metres. */
export const TRIP = { most: 9, least: 4, foes: 3.5 } as const;
/** Ticks from the thought until he leaps, and how fast he still slides when he starts to run again, in metres a second. */
const HOOKS = 24, RUNS = 2.2;
/** Ticks he may be in the air. */
const TAKES = [26, 66] as const;
/** Stairs have to cost him this many metres more than the straight way before he goes up or down by cable. */
const DETOUR = 4;
interface Tactic {
  why: string;
  /** Cost of the next moves from the predicted stop, or null if the plan
   * has fallen through while the cables were going out. */
  reserve: (stop: V3) => number | null;
}
/** Where he was going before the cables took him. */
interface Journey {
  goal?: Goal;
  opt?: PathOptions;
  road: V3;
  arc?: Arc;
  next?: Arc;
  /** A single tactical swing. Leave enough pressure for the next move. */
  tactic?: Tactic;
  /** Earliest tick for another attempt to turn towards a new order. */
  turnAt?: number;
}
const bound = new WeakMap<Person, Journey>();
/** Only an accepted move gets a new destination. Keep the airborne arc as
 * a safe fallback, never the old walking order or an unfinished cast. */
export function reroute(u: Person, to?: V3) {
  if (u.type !== 'vanguard' && u.type !== 'demolitionist') return;
  leaveTeam(u);
  leaveWatch(u);
  const m = u.mem, arc = bound.get(u)?.arc;
  if (m.step === 'flank') { m.at = m.latch = m.step = null; u.seat = null; m.job = ''; }
  if (to && arc && m.step === 'glide') bound.set(u, { road: to, arc, turnAt: 0 });
  else bound.delete(u);
  m.nx = m.hopx = null;
  if (m.step === 'aim' || m.step === 'brink') m.cancelAim = 1;
}
const begin = (us: Units, u: Person, step: string | null) => { u.mem.step = step; u.mem.from = us.sim.tick; };

/** A march and an autonomous flank both go through the same cast, live
 * support checks, winches and braking. The destination is at boot height. */
function cast(us: Units, u: Person, to: V3, hook: V3, journey: Journey) {
  const m = u.mem;
  us.go(u, null); bound.set(u, journey);
  [m.gx, m.gy, m.gz] = to; [m.kx, m.ky, m.kz] = hook;
  begin(us, u, 'hitch'); m.seen = us.sim.tick; m.job = 'own';
  u.pose = REEL.aim; u.poseT = .2;
  return true;
}

function affordable(us: Units, u: Person, arc: Arc, tactic: Tactic) {
  const saved = tactic.reserve(arc.stop);
  return saved !== null && canPull(us, u, arc.metres, saved + (arc.swing.burst ? BURST_COST : 0));
}

export function swingTo(us: Units, u: Person, to: V3, arc: Arc, tactic: Tactic) {
  if (!affordable(us, u, arc, tactic)) return false;
  us.note(u, 'return', tactic.why);
  return cast(us, u, to, arc.hook, { road: to, arc, tactic });
}

/** On his way somewhere with steam in the boiler: whether the cables can take him a good part of it, and off he goes. */
export function travels(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, n = S.nav, m = u.mem, path = u.path; if (!u.goal || !u.ok || path.length - u.pi < TRIP.least / CELL || u.climb || u.leap || u.hold > 0 || m.wet || t < Number(m.looks ?? 0)) return false;
  m.looks = t + 18; const a = us.at(u), feet = us.feet(u), goal = { goal: u.goal, opt: u.pathOpt }, foes = us.list.filter(o => o.side !== u.side && able(o) && o.state !== 'retreat' && !o.mem.ride && !o.mem.hidden), near = (x: number, z: number, r: number) => foes.some(o => Math.hypot(o.x - x, o.z - z) < o.r + r); if (near(a[0], a[2], 2.2)) return false;
  const end = path[path.length - 1], high = n.height[end], legs = loaded(u) ? LEAP.laden : LEAP.light;
  if (Math.abs(high - feet) > .9 && t >= Number(m.shy ?? 0)) { // to another level
    let way = 0; for (let i = u.pi + 1; i < path.length; i++) way += Math.hypot(n.x(path[i]) - n.x(path[i - 1]), n.z(path[i]) - n.z(path[i - 1]));
    const x = n.x(end), z = n.z(end); if (way > Math.hypot(x - a[0], z - a[2]) + DETOUR && !near(x, z, TRIP.foes) && hop(us, u, [x, high, z])) { m.seen = t; return true; }
  }
  const clear = roomy(us, u), road: V3 = [n.x(end), high, n.z(end)]; let last = Number(m.trial ?? 99), tries = 0; m.trial = null;
  if (!near(a[0], a[2], TRIP.foes)) {
    const pair = slingshot(us, u, a, road, legs, CABLE.reach);
    if (pair) return cast(us, u, road, pair.hook, { ...goal, road, arc: pair });
  }
  for (let i = path.length - 1; i > u.pi; i--) {
    const c = path[i], x = n.x(c), z = n.z(c), d = Math.hypot(x - a[0], z - a[2]); if (d > TRIP.most || d < TRIP.least || d > last - .9 || Math.abs(n.height[c] - feet) > .3) continue; last = d;
    if (!canPull(us, u, d) || n.homeDanger[c % n.n] > 0 || near(x, z, TRIP.foes) || !clear([[a[0], a[1] + .5, a[2]], [x, a[1] + .5, z]])) continue; const hook = grip(us, a, x, z, CABLE.reach, true); if (!hook) continue;
    if (++tries > 1) { m.trial = d + .9; m.looks = t + 6; return false; } // planning a leap takes a while: one at a time
    const arc = swing(us, u, a, [x, feet, z], hook, legs, undefined, road) ?? undefined;
    if (!arc) {
      const way = skids(us, u, a, [x, z], hook, legs, clear, TAKES); if (!way) continue;
      const down = n.node(way.c[0], way.c[2], feet); if (down < 0 || !n.clear(down, c, u.size) || n.homeDanger[down % n.n] > 0) continue;
    }
    return cast(us, u, [x, feet, z], hook, { ...goal, road, arc });
  }
  return false;
}
/** Runs on to where he was going. */
function on(us: Units, u: Person) {
  const b = bound.get(u);
  bound.delete(u); u.mem.job = ''; begin(us, u, null);
  if (b?.goal) us.go(u, b.goal, b.opt);
}
function lift(us: Units, u: Person, journey: Journey, arc: Arc) {
  const m = u.mem, f = arc.f, v = u.b.rb.linvel();
  if (arc.swing.linked) {
    // A hit or obstruction during the cast invalidates the predicted arc.
    if (Math.hypot(v.x - f.v[0], v.y - f.v[1], v.z - f.v[2]) > .3) return false;
    f.v = [v.x, v.y, v.z];
  }
  if (journey.tactic && !affordable(us, u, arc, journey.tactic)) return false;
  if (!spendSteam(us, u, arc.metres, 'travel', arc.swing)) return false;
  journey.arc = arc; journey.turnAt = undefined; m.swinging = 1;
  m.gx = arc.stop[0]; m.gz = arc.stop[2];
  launch(us, u, f, arc.hook);
  haul(us, u, 0, undefined, { swing: true });
  begin(us, u, 'glide');
  m.job = 'own'; u.pose = REEL.fly; u.poseT = 0;
  us.note(u, 'return', journey.tactic?.why ?? (arc.swing.linked ? 'Swinging to the next high anchor' : 'Swinging above the road'));
  return true;
}

/** Midair decisions never spend the next pull in advance. There is always
 * a checked landing if the order changes, or someone knocks the post down. */
function link(us: Units, u: Person, k: number) {
  const m = u.mem, journey = bound.get(u), arc = journey?.arc;
  if (m.casting != null) {
    if (journey?.next && us.sim.tick < Number(m.casting) + CAST) return false;
    m.casting = null;
    if (journey?.next) {
      const next = journey.next; journey.next = undefined;
      if (supported(us, next.hook) && us.sim.shots.sees(us.at(u), next.hook) && lift(us, u, journey, next)) return true;
    }
    us.sim.emit('unhook', u.id, '', us.at(u));
  }
  if (!journey || !arc || journey.tactic || tied(u) || Math.abs(journey.road[1] - arc.stop[1]) > .25) return false;
  if (arc.f.second && journey.turnAt === undefined) return false;
  const take = arc.f.take;
  if (journey.turnAt !== undefined) {
    // Finish the rotation before the new line goes taut. A post that was
    // too far ahead to turn him may work a few ticks farther down the arc.
    if (k + CAST < take * SPIN_END || k + CAST >= take || us.sim.tick < journey.turnAt) return false;
    journey.turnAt = us.sim.tick + CAST;
  } else if (k !== Math.round(take * .52) && k !== Math.round(take * .61) && k !== Math.round(take * .69)) return false;
  const next = nextHook(us, u, journey.road, arc, CABLE.reach, journey.turnAt !== undefined);
  if (next) {
    journey.next = next; m.casting = us.sim.tick;
    us.sim.emit('cable', u.id, '', next.hook, { castTicks: CAST });
  }
  return false;
}

/** One tick of it. Returns true while the cables have him busy. */
export function travel(us: Units, u: Person, k: number): boolean {
  const S = us.sim, m = u.mem; m.job = 'own';
  if (m.step === 'hitch') {
    const hook: V3 = [+m.kx!, +m.ky!, +m.kz!];
    const journey = bound.get(u);
    const second = journey?.arc?.f.second;
    const high = hook[1] > u.y + .9 || !!journey?.tactic, windup = high ? 17 : HOOKS, fire = Math.round(windup * .45);
    if (!journey || (second ? [hook, second] : [hook]).some(h =>
      !S.shots.sees(us.at(u), h) || high && (k === fire || k === windup) && !supported(us, h))) {
      if (k > fire) S.emit('unhook', u.id, '', us.at(u));
      u.face = null; on(us, u); return false;
    }
    const aim: V3 = second ? [(hook[0] + second[0]) / 2, (hook[1] + second[1]) / 2, (hook[2] + second[2]) / 2] : hook;
    us.root(u); u.face = aim; face(u, aim[0], aim[2], .2); u.pose = REEL.aim; u.poseT = Math.min(.99, .2 + .8 * k / windup);
    us.note(u, 'return', journey.tactic?.why ?? 'Hooking the cables up ahead');
    if (k === fire) S.emit('cable', u.id, '', hook, second ? { secondHook: second } : {}); if (k < windup) return true;
    u.face = null;
    if (journey.arc) {
      const arc = second ? slingshot(us, u, us.at(u), journey.road, loaded(u) ? LEAP.laden : LEAP.light, CABLE.reach, journey.arc)
        : swing(us, u, us.at(u), [+m.gx!, journey.tactic ? +m.gy! : us.feet(u), +m.gz!], hook, loaded(u) ? LEAP.laden : LEAP.light, undefined, journey.tactic ? undefined : journey.road);
      if (arc && lift(us, u, journey, arc)) return true;
      // An uncontrolled skid into the fight is no substitute for the planned landing.
      if (second || journey.tactic) { S.emit('unhook', u.id, '', us.at(u)); on(us, u); return false; }
      journey.arc = undefined;
    }
    const way = skids(us, u, us.at(u), [+m.gx!, +m.gz!], hook, loaded(u) ? LEAP.laden : LEAP.light, roomy(us, u), TAKES);
    if (!way || !spendSteam(us, u, Math.hypot(+m.gx! - u.x, +m.gz! - u.z), 'travel')) { S.emit('unhook', u.id, '', us.at(u)); on(us, u); return false; } // somebody has stepped in the way
    m.swinging = null; launch(us, u, way.f, hook); m.job = 'own'; begin(us, u, 'glide'); us.note(u, 'return', `${label(u.id)} travels by cable`); return true;
  }
  if (m.step === 'glide') {
    if (link(us, u, k)) return true;
    const n = Number(m.take), held = tied(u), arc = bound.get(u)?.arc;
    if (held && arc && !arc.f.second && (!S.shots.sees(us.at(u), arc.hook) || k % 3 === 0 && !supported(us, arc.hook))) {
      loose(us, u);
      // The lost support invalidates the predicted handoff.
      bound.get(u)!.arc = undefined;
    }
    haul(us, u, k, undefined, { swing: !!m.swinging });
    if (held && !tied(u)) {
      if (arc?.f.second && k < arc.f.on) bound.get(u)!.arc = undefined;
      S.emit('unhook', u.id, '', us.at(u));
    }
    face(u, u.x + u.vx, u.z + u.vz, .14); u.b.rb.setRotation(qo(yawQ(u.yaw)), true); u.pose = REEL.fly; u.poseT = Math.min(.99, k / n);
    // The nearest navigation layer can be the lintel above a high swing.
    // Only start the skid when his boots actually meet a surface below him.
    if (k < 8 || k < n + HZ && (u.b.rb.linvel().y > .5 || !under(us, u.x, us.feet(u) + .2, u.z, .25))) return true;
    loose(us, u); m.casting = m.swinging = null; begin(us, u, 'scud'); u.pose = REEL.alight; u.poseT = 0; S.emit('skid', u.id, '', [u.x, us.feet(u), u.z], { power: .1 }); return true;
  }
  const slides = skid(us, u); u.pose = REEL.alight; u.poseT = Math.min(.5, k / REELS.alight); if (slides && speed(u) > RUNS || k < 8) return true; // and from the skid into a run
  const v = u.b.rb.linvel(); land(us, u); u.b.rb.setLinvel(v, true); on(us, u); return true;
}
