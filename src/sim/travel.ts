// How the dwarves get from one place to another when nobody needs hitting: a few steps, and then the cables. He hooks on to high timber or masonry, or to the ground beyond, lets the winches pull him along
// his way, comes down on his boots and runs on. It is the same flight as everywhere else, see flight.ts, so it takes him only where legs, weight and a taut cable do.
// Up and down walls he goes the short way as well, where the stairs would be a long way round. See "Getting about" in DESIGN.md.
import { label, type V3 } from './model.ts';
import { canPull, spendSteam } from './steam.ts';
import { HZ } from './tune.ts';
import { qo, yawQ } from './math.ts';
import { grip, haul, launch, loose, roomy, skid, skids, speed, supported, tied } from './flight.ts';
import { land } from './irregulars.ts';
import { LEAP, loaded } from './demolition.ts';
import { CABLE, face, hop, middle, REEL, REELS } from './vanguard.ts';
import { CELL } from './nav.ts';
import { able, type Goal, type Person, type Units } from './units.ts';
import type { PathOptions } from './nav.ts';

/** Metres one pull takes him, at most and at least, and how far he keeps from raiders. */
export const TRIP = { most: 9, least: 4, foes: 3.5 } as const;
/** Ticks from the thought until he leaps, and how fast he still slides when he starts to run again, in metres a second. */
const HOOKS = 24, RUNS = 2.2;
/** Ticks he may be in the air. */
const TAKES = [26, 66] as const;
/** Stairs have to cost him this many metres more than the straight way before he goes up or down by cable. */
const DETOUR = 4;
/** Where he was going before the cables took him. */
const bound = new WeakMap<Person, { goal: Goal; opt: PathOptions }>();
/** A new order: he does not run on to the old place when he comes down. */
export function reroute(u: Person) {
  if (u.type !== 'vanguard' && u.type !== 'demolitionist') return;
  bound.delete(u);
  const m = u.mem;
  m.nx = m.hopx = null;
  if (m.step === 'aim' || m.step === 'brink') m.cancelAim = 1;
}
const begin = (us: Units, u: Person, step: string | null) => { u.mem.step = step; u.mem.from = us.sim.tick; };

/** On his way somewhere with steam in the boiler: whether the cables can take him a good part of it, and off he goes. */
export function travels(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, n = S.nav, m = u.mem, path = u.path; if (!u.goal || !u.ok || path.length - u.pi < TRIP.least / CELL || u.climb || u.leap || u.hold > 0 || m.wet || t < Number(m.looks ?? 0)) return false;
  m.looks = t + 18; const a = us.at(u), feet = us.feet(u), goal = { goal: u.goal, opt: u.pathOpt }, foes = us.list.filter(o => o.side !== u.side && able(o) && o.state !== 'retreat' && !o.mem.ride && !o.mem.hidden), near = (x: number, z: number, r: number) => foes.some(o => Math.hypot(o.x - x, o.z - z) < o.r + r); if (near(a[0], a[2], 2.2)) return false;
  const end = path[path.length - 1], high = n.height[end], legs = loaded(u) ? LEAP.laden : LEAP.light;
  if (Math.abs(high - feet) > .9 && t >= Number(m.shy ?? 0)) { // to another level
    let way = 0; for (let i = u.pi + 1; i < path.length; i++) way += Math.hypot(n.x(path[i]) - n.x(path[i - 1]), n.z(path[i]) - n.z(path[i - 1]));
    const x = n.x(end), z = n.z(end); if (way > Math.hypot(x - a[0], z - a[2]) + DETOUR && !near(x, z, TRIP.foes) && hop(us, u, [x, high, z])) { m.seen = t; return true; }
  }
  const clear = roomy(us, u); let last = Number(m.trial ?? 99), tries = 0; m.trial = null;
  for (let i = path.length - 1; i > u.pi; i--) {
    const c = path[i], x = n.x(c), z = n.z(c), d = Math.hypot(x - a[0], z - a[2]); if (d > TRIP.most || d < TRIP.least || d > last - .9 || Math.abs(n.height[c] - feet) > .3) continue; last = d;
    if (!canPull(us, u, d) || n.homeDanger[c % n.n] > 0 || near(x, z, TRIP.foes) || !clear([[a[0], a[1] + .5, a[2]], [x, a[1] + .5, z]])) continue; const hook = grip(us, a, x, z, CABLE.reach); if (!hook) continue;
    if (++tries > 1) { m.trial = d + .9; m.looks = t + 6; return false; } // planning a leap takes a while: one at a time
    const way = skids(us, u, a, [x, z], hook, legs, clear, TAKES); if (!way) continue; const down = n.node(way.c[0], way.c[2], feet); if (down < 0 || !n.clear(down, c, u.size) || n.homeDanger[down % n.n] > 0) continue; // and room to skid
    us.go(u, null); bound.set(u, goal); [m.gx, m.gz] = [x, z]; [m.kx, m.ky, m.kz] = hook; begin(us, u, 'hitch'); m.seen = t; m.job = 'own'; u.pose = REEL.aim; u.poseT = .2; return true;
  }
  return false;
}
/** Runs on to where he was going. */
function on(us: Units, u: Person) {
  const b = bound.get(u);
  bound.delete(u); u.mem.job = ''; begin(us, u, null);
  if (b) us.go(u, b.goal, b.opt);
}
/** One tick of it. Returns true while the cables have him busy. */
export function travel(us: Units, u: Person, k: number): boolean {
  const S = us.sim, m = u.mem; m.job = 'own';
  if (m.step === 'hitch') {
    const hook: V3 = [+m.kx!, +m.ky!, +m.kz!];
    const high = hook[1] > u.y + .9, windup = high ? 17 : HOOKS, fire = Math.round(windup * .45);
    if (!bound.has(u) || !S.shots.sees(us.at(u), hook) || (high && (k === fire || k === windup) && !supported(us, hook))) {
      if (k > fire) S.emit('unhook', u.id, '', us.at(u));
      u.face = null; on(us, u); return false;
    }
    us.root(u); u.face = hook; face(u, hook[0], hook[2], .2); u.pose = REEL.aim; u.poseT = Math.min(.99, .2 + .8 * k / windup); us.note(u, 'return', 'Hooking the cables up ahead'); if (k === fire) S.emit('cable', u.id, '', hook); if (k < windup) return true;
    u.face = null;
    const way = skids(us, u, us.at(u), [+m.gx!, +m.gz!], hook, loaded(u) ? LEAP.laden : LEAP.light, roomy(us, u), TAKES);
    if (!way || !spendSteam(us, u, Math.hypot(+m.gx! - u.x, +m.gz! - u.z), 'travel')) { S.emit('unhook', u.id, '', us.at(u)); on(us, u); return false; } // somebody has stepped in the way
    launch(us, u, way.f, hook); m.job = 'own'; begin(us, u, 'glide'); us.note(u, 'return', `${label(u.id)} travels by cable`); return true;
  }
  if (m.step === 'glide') {
    const n = Number(m.take), held = tied(u);
    haul(us, u, k);
    if (held && !tied(u)) S.emit('unhook', u.id, '', us.at(u));
    face(u, u.x + u.vx, u.z + u.vz, .14); u.b.rb.setRotation(qo(yawQ(u.yaw)), true); u.pose = REEL.fly; u.poseT = Math.min(.99, k / n);
    if (k < 8 || u.y > S.floor(u.x, u.z, us.feet(u) + .3) + middle(u) + .03 && k < n + HZ) return true; loose(us, u); begin(us, u, 'scud'); u.pose = REEL.alight; u.poseT = 0; S.emit('skid', u.id, '', [u.x, us.feet(u), u.z], { power: .1 }); return true;
  }
  const slides = skid(us, u); u.pose = REEL.alight; u.poseT = Math.min(.5, k / REELS.alight); if (slides && speed(u) > RUNS || k < 8) return true; // and from the skid into a run
  const v = u.b.rb.linvel(); land(us, u); u.b.rb.setLinvel(v, true); on(us, u); return true;
}
