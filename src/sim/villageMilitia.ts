import { walk } from './duty.ts';
import { strike } from './melee.ts';
import type { Simulation } from './sim.ts';
import type { Priority } from './staffing.ts';
import { HZ } from './tune.ts';
import { able, type Person } from './units.ts';
import type { Alarm } from './villagers.ts';

const REACH = 1.14;
const fit = (u: Person) => able(u) && u.hp > .75 * u.maxHp &&
  !u.mem.arms && !u.mem.load && !u.mem.fire && !u.mem.pail;

/** The last line at the bell. These remain villagers with tools, two hit points
 * and no ability to passively contest the bell like trained guards. */
export class VillageMilitia {
  private watch: Person[] = [];
  private lastThreat = -Infinity;

  has(u: Person) { return this.watch.includes(u); }

  /** Run with the village alarm and immediately after an order. Keep the same
   * hands on watch while the fight ebbs and flows around the bell. */
  update(S: Simulation, mode: Alarm, villagers: Person[],
    priority: (u: Person) => Priority, brave: (u: Person) => boolean, called: (u: Person) => void) {
    const U = S.units, [x, , z] = S.s.bell;
    const distance = (u: Person) => Math.hypot(u.x - x, u.z - z);
    if (mode !== 'auto') this.lastThreat = -Infinity;
    else if (U.list.some(o => o.side === 'raid' && able(o) && !o.mem.hidden && o.state !== 'retreat' &&
      (o.cap > 0 || (distance(o) < S.s.ring + 1.5 && U.war.reach(o))))) this.lastThreat = S.tick;
    const limit = mode === 'rally' ? 3 :
      mode === 'auto' && S.tick - this.lastThreat < 2 * HZ ? (villagers.length > 4 ? 2 : 1) : 0;
    // A volunteer takes precedence, then someone already posted. A brave hand
    // will come a little further, but a neighbour can get there in time.
    const score = (u: Person) => (priority(u) === 'prefer' ? 200 : 0) +
      (this.has(u) ? 100 : 0) + (brave(u) ? 5 : 0) - distance(u);
    const next = limit ? villagers.filter(u => fit(u) && priority(u) !== 'never' &&
      (u.mem.hidden || S.tick === 0 || U.war.at(u) === U.war.home))
      .sort((a, b) => score(b) - score(a) || a.i - b.i).slice(0, limit) : [];
    for (const u of this.watch) if (!next.includes(u) && able(u)) {
      U.go(u, null);
      u.face = null;
      u.mem.job = '';
    }
    for (const u of next) if (!this.has(u)) {
      u.mem.at = null;
      u.mem.job = '';
      called(u);
    }
    // Walking to the left or right of the bell changes distance, not post.
    this.watch = next.sort((a, b) => a.i - b.i);
  }

  /** Close only on raiders at the bell. Test reach and clear space every tick,
   * including the tick a normal, non-soldier mattock swing lands. */
  think(S: Simulation, u: Person): boolean {
    const post = this.watch.indexOf(u);
    if (post < 0 || !fit(u)) return false;
    const U = S.units, [x, , z] = S.s.bell;
    const danger = (o: Person) => o.side === 'raid' && able(o) && o.state !== 'retreat' &&
      Math.hypot(o.x - x, o.z - z) < S.s.ring + 1.5 && U.war.reach(o);
    const foe = U.foe(u, 6, o => o.cap > 0 && danger(o)) ?? U.foe(u, 6, danger);
    u.face = null;
    if (foe) {
      U.note(u, 'fight', 'Defending the bell from ' + U.name(foe));
      if (Math.hypot(u.x - foe.x, u.z - foe.z) < REACH && Math.abs(U.feet(u) - U.feet(foe)) < .7 &&
          S.shots.sees(U.at(u), U.at(foe))) {
        U.go(u, null);
        U.root(u);
        strike(U, u, foe);
      } else walk(U, u, foe.x, foe.z, .46, 'Protecting the bell', .3);
    } else {
      const px = x + [0, -1.12, 1.12][post], pz = z + (post ? 1 : 1.5);
      if (Math.hypot(u.x - px, u.z - pz) > .6) {
        walk(U, u, px, pz, .35, 'Rallying to the bell');
        U.note(u, 'return', 'Rallying to the bell');
      } else {
        U.go(u, null);
        u.face = [px, u.y, pz + 2];
        U.note(u, 'guard', 'Standing watch at the bell');
      }
    }
    return true;
  }
}
