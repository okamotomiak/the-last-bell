// One response to the whole burst of noise, injuries and falling masonry.
// All clocks are simulation ticks. Personality never consumes a combat roll.
import { hash } from './math.ts';
import { ANIM, HZ } from './tune.ts';
import { label } from './model.ts';
import { flyer } from './air.ts';
import { isMount } from './roster.ts';
import { able, type Person, type Units } from './units.ts';

type Reaction =
  | { kind: 'shock'; until: number }
  | { kind: 'hesitate'; until: number }
  | { kind: 'regroup'; until: number; ally: Person; contact: number };
export interface Resolve {
  reaction?: Reaction;
  retry: number;
  routed?: true;
}

// Keep a short distance from the danger, on the same reachable patch of ground.
// Prefer a captain or someone still advancing to following a second frightened man.
function canRally(o: Person) {
  return able(o) && o.state !== 'retreat' && !o.resolve?.reaction && !o.resolve?.routed &&
    o.type !== 'zombie' && o.type !== 'warg' && o.type !== 'golem' && o.type !== 'dornak' && o.type !== 'zombear' && !isMount(o.type) && !flyer(o) && !o.mem.ride && !o.engine && !o.mem.load;
}

function rallyPoint(us: Units, u: Person) {
  const bell = us.objective(u), here = us.war.at(u);
  if (!here) return;
  const distance = Math.hypot(u.x - bell[0], u.z - bell[2]);
  let best: Person | undefined, score = Infinity;
  for (const o of us.raiders) {
    if (o === u || !canRally(o) || us.objective(o) !== bell) continue;
    const gap = Math.hypot(o.x - u.x, o.z - u.z);
    if (gap > 5 || Math.abs(o.y - u.y) > 1.1 || us.war.at(o) !== here) continue;
    const back = Math.hypot(o.x - bell[0], o.z - bell[2]) - distance;
    const cost = gap - Math.min(back, 2) * .8 + (back < .5 ? 2 : 0) +
      o.stress / o.nerve - (o.type === 'captain' ? 4 : 0);
    if (cost < score) { best = o; score = cost; }
  }
  return best;
}

export function shaken(u: Person, tick: number) {
  if (u.side !== 'raid' || u.stress <= u.nerve || u.state === 'retreat' || !able(u)) return;
  const r = u.resolve ??= { retry: 0 };
  if (!r.reaction) r.reaction = { kind: 'shock', until: tick + Math.round(u.decide * .45) };
}

/** Heads down for that long, whatever their nerve: a volley has just come in. Not for the very big, for riders, or for whoever is already running, falling or on a ladder. */
export function duck(us: Units, u: Person, ticks: number) {
  if (!able(u) || u.mass > 160 || u.state === 'retreat' || u.state === 'climb' || u.climb || u.leap || u.mem.ride || u.engine || u.b.animal || flyer(u) || u.type === 'zombie' || us.duels.busy(u) || us.packs.busy(u)) return;
  const until = us.sim.tick + ticks, r = u.resolve ??= { retry: 0 }; if (r.reaction?.kind === 'hesitate' && r.reaction.until > until) return;
  us.letGo(u); u.path = []; u.plannedAt = -1; r.reaction = { kind: 'hesitate', until }; us.go(u, null); us.note(u, 'hesitate', 'Ducking from a volley');
}

// A fresh shock can break a recent recovery, but cannot keep restarting the pause.
export function react(us: Units, u: Person): boolean {
  const r = u.resolve!, reaction = r.reaction!, t = us.sim.tick;
  if (reaction.kind === 'shock') {
    if (t < reaction.until || (u.state === 'dodge' && t < Number(u.mem.until))) return false;
    r.reaction = undefined;
    if (u.stress <= u.nerve) return false;
    const ally = rallyPoint(us, u);
    const pressure = u.stress / u.nerve + .24 * (1 - u.hp / u.maxHp)
      + .4 * (.5 - hash(u.seed, 64)) - (ally ? .08 : 0) - (us.led(u) ? .22 : 0);
    const committed = u.state === 'fight' || u.state === 'capture' || u.state === 'breach';
    const working = u.engine || (u.seat && !u.mem.nook) || u.mem.load || us.ladders.of(u) || u.sweep;
    if (t < r.retry || pressure >= 1.5 || u.type === 'warg' || (working && pressure >= 1.14)) {
      us.retreat(u);
      return false;
    }
    // Repeated scares while pinned should wear a group down, even a few seconds apart.
    r.retry = t + 10 * HZ;
    if (pressure < 1.14 || working || (committed && pressure < 1.3)) {
      u.stress = .71 * u.nerve;
      us.note(u, u.state, 'Scared, but pressing on');
      return false;
    }
    // Stop a capture before moving off the ring. Never fulfill a job while shaking.
    us.letGo(u);
    u.mem.job = '';
    u.path = [];
    u.plannedAt = -1;
    u.next = t;
    u.face = us.objective(u);
    const delay = Math.floor(hash(u.seed, 65) * .55 * HZ);
    if (pressure >= 1.25 && ally) {
      r.reaction = { kind: 'regroup', until: t + 2 * HZ + delay, ally, contact: 0 };
      us.go(u, { x: ally.x, z: ally.z, r: .75, why: 'Regrouping' }, { links: false });
      us.note(u, 'regroup', 'Regrouping with ' + label(ally.id));
    } else {
      r.reaction = { kind: 'hesitate', until: t + Math.round(.52 * HZ) + delay };
      us.go(u, null);
      us.note(u, 'hesitate', 'Taking cover for a moment');
    }
  }
  const a = r.reaction!;
  const pause = a.kind === 'hesitate';
  let together = false, rallied = false;
  if (a.kind === 'regroup') {
    const ally = a.ally;
    if (!canRally(ally)) {
      const replacement = rallyPoint(us, u);
      if (replacement) {
        a.ally = replacement;
        a.contact = 0;
        us.note(u, 'regroup', 'Regrouping with ' + label(replacement.id));
      } else a.until = t;
    }
    const o = a.ally;
    together = t < a.until && Math.hypot(o.x - u.x, o.z - u.z) < 1.6 && Math.abs(o.y - u.y) < 1.1;
    // Brief shoulder-to-shoulder contact counts even if the ally is moving.
    if (together) a.contact++;
    // Brace beside a stationary ally, but move off with one who advances.
    rallied = a.contact >= Math.round(.65 * HZ) || (!together && a.contact >= 10);
    if (!together) a.contact = 0;
    if (!together && ((t + u.i) % 6 === 0 || ally !== o))
      us.go(u, { x: o.x, z: o.z, r: .75, why: 'Regrouping' }, { links: false });
  }
  const dangerous = (t + u.i) % 6 === 0 && us.war.dodge(u);
  if (dangerous || t >= a.until || u.stress > 1.75 * u.nerve || rallied) {
    r.reaction = undefined;
    u.pose = ANIM.move;
    u.poseT = 0;
    u.face = null;
    if (u.stress > 1.75 * u.nerve || (!dangerous && !pause && !rallied && !us.led(u))) {
      us.retreat(u);
      return false;
    }
    u.stress = u.nerve * (rallied || us.led(u) ? .52 : .72);
    if (!dangerous) {
      us.go(u, null);
      u.mem.job = undefined;
      u.next = t;
      u.plannedAt = -1;
      us.note(u, 'seek', rallied ? 'Back with the others' : 'Ready to move again');
    }
    return false;
  }
  u.pose = ANIM.move;
  u.poseT = 0;
  if (pause || together) {
    us.root(u);
    u.pose = pause ? ANIM.cower : ANIM.shield;
    u.poseT = .5;
  }
  return true;
}
