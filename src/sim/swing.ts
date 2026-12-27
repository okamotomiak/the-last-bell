// A high hook can lift a travelling dwarf over the road. Each pull has to work
// on its own, including the landing and braking distance. That lets him decide
// on the way down whether he can link another swing without touching ground.
import type { V3 } from './model.ts';
import type { Person, Units } from './units.ts';
import { advanceFlight, G, highRims, LEGS, roomy, SKID, track, WINCH, type Flight } from './flight.ts';
import { BURST_COST, canPull, type Swing } from './steam.ts';
import { HZ } from './tune.ts';
import { footing } from './air.ts';

/** How long the barbs take to reach the next timber. */
export const CAST = 5;
export interface Arc {
  hook: V3;
  f: Flight;
  stop: V3;
  metres: number;
  swing: Swing;
}
type Option = Arc & { cost: number };

/** Try throws of the legs from the ground. In the air there is no second
 * jump. The only choices left are how hard to pull and when to let go. */
export function swing(us: Units, u: Person, a: V3, to: V3, hook: V3, legs: number, incoming?: { velocity: V3; paidTo: V3; turning: boolean }, road?: V3): Option | null {
  const L = Math.hypot(to[0] - a[0], to[2] - a[2]);
  const feet = to[1], level = feet + u.hh + u.r + .02, linked = !!incoming;
  // Diving off a lookout, a post level with his belt is still well above
  // the landing. The drop supplies height that his legs would otherwise add.
  const drop = !linked && a[1] - level > 1 ? a[1] - level : 0;
  // Off a taller deck, jump clear of the boards first. Reel in on the
  // descent so the tension also checks his fall before his boots touch.
  const from = drop > 3.6 ? Math.round(.75 * HZ) : 0;
  const turn = incoming?.turning;
  if (L < (turn ? 4 : 6) || hook[1] - a[1] < (linked ? 1 : drop ? 0 : 1.65) || !canPull(us, u, turn ? 2.5 : 5)) return null;
  const X = (to[0] - a[0]) / L, Z = (to[2] - a[2]) / L;
  const x = hook[0] - a[0], z = hook[2] - a[2], across = x * Z - z * X;
  const lateral = across / Math.hypot(x, hook[1] - a[1], z);
  const side = (turn ? x * incoming.velocity[2] - z * incoming.velocity[0] : across) < 0 ? -1 : 1;
  const options: Option[] = [];
  // A short steam pulse bends the flight around a high anchor.
  // Keep ordinary pulls available if the landing or boiler rules it out.
  // On a straight road, look past the first waypoint for braking space.
  // The extended arc still has to pass all swept clearance and footing checks.
  const ahead = road ? (road[0] - a[0]) * X + (road[2] - a[2]) * Z : 0;
  const straight = road && Math.abs(road[1] - feet) < .2 && Math.abs((road[0] - a[0]) * Z - (road[2] - a[2]) * X) < .8;
  const runway = straight && ahead >= 14 && x * X + z * Z >= 5.5 ? Math.min(19, ahead) : L;
  const boost = (turn || (linked && Math.abs(across) > .9) || runway > L) && canPull(us, u, 2.5, BURST_COST);
  const limit = u.type === 'demolitionist' && !u.mem.spent ? WINCH.ladenBurst : WINCH.burst;
  for (const pull of boost ? [limit, WINCH.most, 22, 18, 14] : [WINCH.most, 22, 18, 14]) {
    const burst = pull > WINCH.most;
    const range = burst ? runway : L;
    for (const on of burst ? [8, 10, 12, 14, 16, 18, 20] : linked ? [16, 19, 22, 25, 28, 31, 34] : [14, 17, 20, 23, 26, 29]) {
      // Push slightly away from an off-centre tree, then let it swing him back.
      const out = -lateral * pull * (on - 3) / HZ;
      for (const speed of linked ? [0] : [2.9, 2.2, 1.5, .8, .2]) {
        if (!linked && Math.hypot(speed, out) > LEGS.out * legs) continue;
        const start: V3 = incoming?.velocity ?? [speed * X + out * Z, (drop && !from ? 1.7 : LEGS.up) * legs, speed * Z - out * X];
        const p: V3 = [...a], v: V3 = [...start];
        let peak = p[1], take = 0, low = p[1];
        for (; take < 108; take++) {
          advanceFlight(p, v, hook, pull, on, take - from);
          peak = Math.max(peak, p[1]);
          if (linked && take < on) low = Math.min(low, p[1]);
          if (p[1] < level && v[1] < 0) { take++; break; }
        }
        if (take >= 108 || take <= from + on || take < (linked ? 36 : 52) || peak - level < .85 || (linked && low - level < .28)) continue;
        const pace = Math.hypot(v[0], v[2]);
        if (pace < 3.1 || pace > (burst ? 15 : 11) || v[1] < -8.9 || (linked && !turn && peak < low + .32)) continue;
        const brake = pace / (2 * SKID * (burst ? 1.45 : 1));
        const stop: V3 = [p[0] + v[0] * brake, feet, p[2] + v[2] * brake];
        const dx = stop[0] - a[0], dz = stop[2] - a[2], along = dx * X + dz * Z, miss = Math.abs(dx * Z - dz * X);
        // The first withdrawal already covered the coast to its stopping
        // point. A new hook pays for the extension, not the same road twice.
        const metres = incoming ? Math.hypot(stop[0] - incoming.paidTo[0], stop[2] - incoming.paidTo[2]) : Math.hypot(dx, dz, drop);
        let cost: number;
        if (turn) {
          // Momentum carries him outside a straight line. Prefer a landing
          // closer to the new order, already travelling in that direction.
          const left = Math.hypot(to[0] - stop[0], to[2] - stop[2]);
          const before = Math.hypot(to[0] - incoming.paidTo[0], to[2] - incoming.paidTo[2]);
          const heading = (v[0] * X + v[2] * Z) / pace;
          if (before - left < 2.5 || heading < .65 || along < 1.5 || along > L + .5 || miss > 4.5 || take <= on) continue;
          cost = left + .45 * miss + 3 * (1 - heading) + .05 * metres;
        } else {
          if (incoming && (stop[0] - incoming.paidTo[0]) * X + (stop[2] - incoming.paidTo[2]) * Z < 2.5) continue;
          if (along < (burst && !linked ? 11 : 5.5) || along > range + .15 || miss > Math.min(2.7, .7 + (range - along) * .42)) continue;
          cost = Math.abs((linked ? Math.min(13, L) : range) - along) + miss * 1.7 - Math.min(3.4, peak - level) * 1.7 + take / 160;
        }
        if (!canPull(us, u, metres, burst ? BURST_COST : 0)) continue;
        if (burst) cost -= .25 * pace + (linked ? 0 : along - L);
        const move = take < 46 || peak - level < .9 ? 'bank' : linked || Math.abs(across) > .9 ? 'roll' : 'tuck';
        options.push({ cost, hook, f: { v: start, pull, on, from, take, end: v }, stop, metres, swing: { move, ticks: take, release: from + on, side, linked, burst } });
      }
    }
  }

  return clearArc(us, u, a, feet, options);
}

function clearArc(us: Units, u: Person, a: V3, feet: number, options: Option[]) {
  const S = us.sim, nav = S.nav, level = feet + u.hh + u.r + .02;
  const clear = roomy(us, u);
  // Blocked long landings must not crowd out all ordinary candidates.
  let bursts = 0, ordinary = 0;
  for (const arc of options.sort((a, b) => a.cost - b.cost)) {
    if (arc.swing.burst ? ++bursts > 6 : ++ordinary > 6) continue;
    const { hook } = arc, second = arc.f.second;
    const path = track(a, arc.f, hook), touch = path[path.length - 1], stop = arc.stop;
    const from = nav.node(touch[0], touch[2], feet), end = nav.node(stop[0], stop[2], feet);
    if (from < 0 || end < 0 || !nav.clear(from, end, u.size) || nav.homeDanger[from % nav.n] || nav.homeDanger[end % nav.n]) continue;
    if (![touch, stop].every(p => {
      const h = footing(us, u, p[0], p[2], level + .3, .24, .3);
      return h !== null && Math.abs(h - feet) < .16;
    })) continue;
    if (arc.swing.burst) {
      // Faster skids can cross several cells. Check the entire braking lane.
      const steps = Math.ceil(Math.hypot(stop[0] - touch[0], stop[2] - touch[2]) / .5);
      let safe = true;
      for (let i = 1; i < steps; i++) {
        const x = touch[0] + (stop[0] - touch[0]) * i / steps, z = touch[2] + (stop[2] - touch[2]) * i / steps;
        const node = nav.node(x, z, feet);
        if (node < 0 || nav.homeDanger[node % nav.n] || Math.abs(nav.height[node] - feet) > .16 ||
            us.list.some(o => o.side !== u.side && o.state !== 'down' && !o.b.gone && Math.hypot(x - o.x, z - o.z) < 3.5 + o.r)) {
          safe = false;
          break;
        }
      }
      if (!safe) continue;
    }
    if (us.list.some(o => o.side !== u.side && o.state !== 'down' && !o.b.gone && [touch, stop].some(p => Math.hypot(p[0] - o.x, p[2] - o.z) < 3.5 + o.r))) continue;
    // Leave room above as well as below the belt, especially under a lintel.
    if (!clear(path) || !path.every((p, i) => {
      const last = path[i - 1];
      return !i || (i * 4 > arc.swing.release || S.shots.sees(p, hook) && (!second || S.shots.sees(p, second))) &&
        S.shots.sees([last[0], last[1] + .78, last[2]], [p[0], p[1] + .78, p[2]]);
    })) continue;
    return arc;
  }
  return null;
}

/** Predict only the five free-fall ticks while the hooks fly out. */
export function nextHook(us: Units, u: Person, to: V3, last: Arc, reach: number, turning = false): Arc | null {
  const p = us.at(u), v = u.b.rb.linvel(), d = Math.hypot(to[0] - p[0], to[2] - p[2]);
  if (d < (turning ? 4 : 7) || !canPull(us, u, turning ? 2.5 : 5.5)) return null;
  const a: V3 = [...p], incoming: V3 = [v.x, v.y, v.z];
  for (let i = 0; i < CAST; i++) {
    incoming[1] -= G / HZ;
    for (let j = 0; j < 3; j++) a[j] += incoming[j] / HZ;
  }
  const rims = highRims(us, a, a[0] + (to[0] - p[0]) * 2.5 / d, a[2] + (to[2] - p[2]) * 2.5 / d, reach, true, last.hook, turning);
  let best: Option | null = null, tries = 0;
  for (const { p: hook } of rims) {
    if (!us.sim.shots.sees(a, hook)) continue;
    if (us.sim.shots.sees(p, hook)) {
      const arc = swing(us, u, a, to, hook, 0, { velocity: incoming, paidTo: last.stop, turning });
      if (arc && (!best || arc.cost < best.cost)) best = arc;
    }
    if (!turning || ++tries === 5) break;
  }
  return best;
}

/** Look for a wide fork near the end of both cables. A second pass at
 * takeoff checks the exact same pair, even if the order or scenery changed. */
export function slingshot(us: Units, u: Person, a: V3, road: V3, legs: number, reach: number, fixed?: Arc): Arc | null {
  const dx = road[0] - a[0], dz = road[2] - a[2], distance = Math.hypot(dx, dz);
  if (distance < 24 || Math.abs(road[1] - us.feet(u)) > .25 || !canPull(us, u, 17, BURST_COST)) return null;
  const X = dx / distance, Z = dz / distance;
  const along = (p: V3) => (p[0] - a[0]) * X + (p[2] - a[2]) * Z;
  const across = (p: V3) => (p[0] - a[0]) * Z - (p[2] - a[2]) * X;
  const length = (h: V3) => Math.hypot(h[0] - a[0], h[1] - a[1], h[2] - a[2]);
  const rims = fixed?.f.second ? [fixed.hook, fixed.f.second] :
    highRims(us, a, a[0] + X * 10, a[2] + Z * 10, reach, true, undefined, true, 2.5).map(r => r.p);
  const visible = rims.filter(h => Math.abs(across(h)) >= 2 && along(h) >= 7 && length(h) <= reach &&
    us.sim.shots.sees(a, h)).sort((l, r) => length(r) - length(l));
  const left = visible.filter(h => across(h) > 0).slice(0, 4);
  const right = visible.filter(h => across(h) < 0).slice(0, 4);
  const options: Option[] = [];
  for (const hook of left) for (const second of right) {
    if (Math.abs(along(hook) - along(second)) > 2 || Math.abs(hook[1] - second[1]) > 2) continue;
    const gate = (along(hook) + along(second)) / 2;
    // Counter a slightly asymmetric pair with the initial stride. Airborne
    // motion comes exclusively from the two winches and gravity.
    const offset = -(across(hook) + across(second)) * .8;
    if (Math.abs(offset) > 2) continue;
    const start: V3 = [2 * legs * X + offset * Z, LEGS.up * legs, 2 * legs * Z - offset * X];
    for (let pull = 6; pull <= 17 * legs; pull += .5) {
      const p: V3 = [...a], v: V3 = [...start];
      let take = 0, on = 0;
      // Cut both lines at the anchor plane, before they start pulling back.
      while (take < 160) {
        if (!on && along(p) >= gate) on = take;
        advanceFlight(p, v, hook, pull, on || 160, take++, second);
        if (v[1] < 0 && p[1] <= a[1]) break;
      }
      if (!on || take >= 160 || v[1] < -8.9 || along(p) - gate < 7) continue;
      const pace = Math.hypot(v[0], v[2]), brake = pace / (2 * SKID * 1.45);
      const stop: V3 = [p[0] + v[0] * brake, road[1], p[2] + v[2] * brake];
      // Only charge for airborne travel. The long unpowered skid still
      // needs clear ground all the way to the stopping point.
      const metres = Math.hypot(p[0] - a[0], p[2] - a[2]);
      if (metres < 17 || pace > 18 || along(stop) > distance || Math.abs(across(stop)) > 2 ||
          !canPull(us, u, metres, BURST_COST)) continue;
      const cost = distance - along(stop) + 2 * Math.abs(across(stop)) + 2 * reach - length(hook) - length(second);
      options.push({ hook, cost, metres, stop, f: { second, v: start, pull, on, take, end: v },
        swing: { move: 'roll', side: offset < 0 ? -1 : 1, ticks: take, release: on, linked: false, burst: true, paired: true } });
    }
  }
  return clearArc(us, u, a, road[1], options);
}
