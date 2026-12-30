// First aid in the Long Siege. Two living people walk together under the
// ordinary movement and collision rules. Neither one's post is changed.
import { loaded } from './demolition.ts';
import { label, type V3 } from './model.ts';
import type { Realm } from './realm.ts';
import type { Body } from './sim.ts';
import type { Priority } from './staffing.ts';
import { ANIM, HZ } from './tune.ts';
import { able, type Person } from './units.ts';
import { stageOf } from './village.ts';

interface Visit {
  helper: Person; patient: Person;
  post: V3; started: number; wave: number;
  refuge?: { b: Body; door: V3 };
  together: boolean; bandaging: number;
}

const gap = (a: Person, b: Person) => Math.hypot(a.x - b.x, a.z - b.z);
const safe = (b: Body) => !b.gone && !stageOf(b.wear) && b.fire < .05;
// Allow a few ticks of ordinary recovery after the last raider falls.
const wounded = (u: Person) => u.hp <= u.maxHp / 2 + .1;
const available = (u: Person) => able(u) && u.hp > 0 && u.b.fire < .05 && !u.seat && !u.engine &&
  !u.crawl && !u.leap && !u.vault && !u.wadingBack && !u.mem.hidden && !u.mem.ride &&
  !u.mem.arms && !u.mem.fire && !u.mem.pail && !u.mem.load && !u.mem.march && !u.mem.attack &&
  !u.mem.called && !u.mem.raised && !u.mem.flock && !u.mem.step && !loaded(u) &&
  u.state !== 'fight' && u.state !== 'shoot' && u.state !== 'dodge';

function refuge(r: Realm, u: Person): Visit['refuge'] {
  // Stay orders and formations are treated in place.
  if (u.mem.sent || u.mem.form != null) return;
  const war = r.sim.units.war, component = war.at(u);
  let best: Visit['refuge'], score = Infinity;
  for (const { b, kind } of r.places.values()) {
    if ((kind !== 'healer' && kind !== 'house') || r.s.sites[b.id].done < 1 || !safe(b)) continue;
    const door = r.door(b, u.i), d = Math.hypot(door[0] - u.x, door[2] - u.z);
    if (d > 10 || !r.inZone(door) || war.ground(door[0], door[2]) !== component) continue;
    const value = d - (kind === 'healer' ? 5 : 0);
    if (value < score) { best = { b, door }; score = value; }
  }
  return best;
}

export class Rescue {
  private paired = new Map<Person, Visit>();
  private retry = new WeakMap<Person, number>();

  busy(u: Person) { return this.paired.has(u); }
  helping(u: Person) { return this.paired.get(u)?.helper === u; }

  /** Half-second work dispatch. One villager per wound, worst hurt first. */
  dispatch(r: Realm, pool: Person[], priority: (u: Person) => Priority) {
    if (!pool.length && !this.paired.size) return;
    const S = r.sim, U = S.units;
    const quiet = !r.hiding && S.orders.stance !== 'back' && !S.orders.sally && !r.fighting();
    if (!quiet && !this.paired.size) return;
    const workers = new Set(pool.filter(u => available(u) && !wounded(u) && priority(u) !== 'never'));
    for (const [u, v] of this.paired) {
      if (u !== v.helper) continue;
      if (!quiet || !workers.has(u) || !available(v.patient) || !r.inZone(U.at(v.patient)) ||
          U.war.at(u) !== U.war.at(v.patient) || (v.patient.type === 'villager' && !pool.includes(v.patient))) {
        this.release(r, v);
      } else if (v.refuge && U.war.ground(v.refuge.door[0], v.refuge.door[2]) !== U.war.at(v.patient)) {
        v.refuge = undefined; // A closed gate or fresh wall means treating them here.
      }
    }
    if (!quiet || !workers.size) return;
    const patients = U.home.filter(u => {
      // A dressing can leave someone below half health. Save that fact until
      // the wound closes or a new hit removes the dressing in Realm.injured.
      const treated = r.s.treated;
      if (treated?.[u.id] !== undefined) {
        if (!u.b.gone && u.hp > 0 && wounded(u) && u.hp >= treated[u.id]) return false;
        delete treated[u.id];
      }
      if (!wounded(u) || this.busy(u) || S.tick < (this.retry.get(u) ?? 0) || !available(u)) return false;
      if (u.type === 'villager' ? !pool.includes(u) : u.state !== 'guard' || u.type === 'griffinKnight') return false;
      return r.inZone(U.at(u)) && !U.perched(u);
    }).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || a.i - b.i);
    for (const patient of patients) {
      const component = U.war.at(patient);
      if (!component) continue;
      let helper: Person | undefined, best = Infinity;
      for (const u of workers) {
        const d = gap(u, patient);
        if (this.busy(u) || d > 12 || U.war.at(u) !== component) continue;
        const score = d + (u.mem.site ? 8 : 0) - (priority(u) === 'prefer' ? 24 : 0);
        if (score < best) { best = score; helper = u; }
      }
      if (!helper) continue;
      const v: Visit = { helper, patient, post: patient.home, wave: r.s.wave, started: S.tick,
        refuge: refuge(r, patient), together: false, bandaging: 0 };
      this.paired.set(helper, v); this.paired.set(patient, v);
    }
  }

  private release(r: Realm, v: Visit) {
    for (const u of [v.helper, v.patient]) {
      this.paired.delete(u);
      if (u.mem.job !== 'rescue' || !able(u)) continue;
      u.mem.job = ''; u.face = null;
      r.sim.units.go(u, null);
      r.sim.units.note(u, 'guard', 'Back to duty');
    }
  }

  think(r: Realm, u: Person): boolean {
    const v = this.paired.get(u);
    if (!v) return false;
    const S = r.sim, U = S.units, { helper, patient } = v, helping = u === helper;
    if (!available(helper) || !available(patient) || patient.home !== v.post || r.hiding ||
        S.orders.stance === 'back' || S.orders.sally || r.s.wave !== v.wave ||
        S.tick - v.started > (v.together ? 20 : 8) * HZ) {
      this.retry.set(patient, S.tick + 5 * HZ);
      this.release(r, v); return false;
    }
    u.mem.at = null; u.mem.job = 'rescue'; u.face = null;
    const near = gap(helper, patient) <= 1.05 && Math.abs(patient.y - helper.y) < .8 &&
      S.shots.sees(U.at(helper), U.at(patient));
    if (near) v.together = true;
    if (v.refuge && (!safe(v.refuge.b) || !r.inZone(v.refuge.door) || S.tick - v.started > 15 * HZ))
      v.refuge = undefined;
    const door = v.refuge?.door;
    const walk = (to: V3, why: string, radius: number) => {
      if (!u.goal || u.goal.why !== why || Math.hypot(u.goal.x - to[0], u.goal.z - to[2]) > .55)
        U.go(u, { x: to[0], z: to[2], r: radius, why }, { map: S.nav.homeDanger, fear: 1 });
      U.note(u, 'return', why);
      return true;
    };
    if (door && v.together && Math.hypot(patient.x - door[0], patient.z - door[2]) > .9) {
      // The patient sets the pace and waits if separated at a corner.
      if (!helping && gap(helper, patient) < 1.5) {
        u.slow = Math.min(u.slow, .66);
        return walk(door, 'Going for first aid', .45);
      }
      if (helping) {
        if (near) { u.pose = ANIM.escort; u.poseT = S.tick % HZ / HZ; }
        return walk(U.at(patient), 'Helping ' + label(patient.id) + ' to shelter', .45);
      }
    }
    if (helping && !near) return walk(U.at(patient), 'Going to help ' + label(patient.id), .45);
    U.go(u, null); U.root(u);
    u.face = U.at(helping ? patient : helper);
    const duration = 2 * HZ, progress = v.bandaging / duration;
    if (!helping) {
      u.pose = near ? ANIM.patient : ANIM.cower; u.poseT = near ? progress : .45;
      U.note(u, 'guard', near ? 'Receiving first aid' : 'Waiting for first aid');
    } else {
      u.pose = ANIM.bandage; u.poseT = progress;
      U.note(u, 'repair', 'Bandaging ' + label(patient.id), false, patient.id);
      if (++v.bandaging >= duration) {
        if (!r.fighting()) {
          r.rescueDone(helper, patient);
          if (wounded(patient)) (r.s.treated ??= {})[patient.id] = patient.hp;
          S.emit('recovered', helper.id, label(helper.id) + ' gave first aid to ' + label(patient.id), U.at(patient), { other: patient.id });
        }
        this.release(r, v);
      }
    }
    return true;
  }
}
