// A ram is the only engine where one pair of hands can do the work of four.
// Reserve capacity on the approach, but count power only at the working place.
import type { Engine } from './engines.ts';
import { label, type V3 } from './model.ts';
import { HZ } from './tune.ts';
import { able, type Person, type Units } from './units.ts';
import { quickerByRam } from './raiders.ts';
import { armed } from './clubs.ts';
import { putDownLoad } from './irregulars.ts';
import { wallStone } from './stoneBreach.ts';
import { section } from './timberBreach.ts';

export function ramHands(type?: string) {
  switch (type) {
    case 'siegeGiant': return 4;
    case 'troll': return 2;
    case 'crew': case 'footman': case 'axeman': case 'orc': case 'shield': return 1;
    default: return 0;
  }
}

// Keep infantry beside the log. A tall operator cannot fit under the roof.
// A pair of trolls share the rear crossbar, one on either end.
export function ramSeat(us: Units, e: Engine, i: number): V3 {
  const type = us.find(e.crew[i])?.type;
  let ahead = 0, heavy = 0;
  for (let k = 0; k < e.crew.length; k++) {
    if (ramHands(us.find(e.crew[k])?.type) > 1) {
      if (k < i) ahead++;
      heavy++;
    }
  }
  if (ramHands(type) <= 1) return e.spots[i - ahead];
  return [heavy < 2 ? 0 : ahead ? -.78 : .78, -e.b.dims[1] / 2, type === 'siegeGiant' ? -3.22 : -2.82];
}

function available(us: Units, u: Person) {
  if (u.side !== 'raid' || !able(u) || u.engine || u.seat || u.cap || u.climb || u.via || u.act || u.sweep ||
      u.mem.ride || u.mem.load || u.mem.hauls || u.mem.ramCall || u.resolve?.reaction || us.testudos.has(u)) return false;
  if (u.state === 'retreat' || u.state === 'fight' || u.state === 'capture' || u.state === 'dodge') return false;
  // Don't cancel a throw, a pickup or the lowering animation at the bell.
  return (!u.mem.step || u.mem.step === 'bear') && Number(u.mem.lowerTick ?? -2) < us.sim.tick - 1;
}

function ready(e: Engine) {
  return e.alive && e.came && e.need && e.b.fire < .5 && e.course?.phase !== 'done' && e.course?.phase !== 'back';
}

/** Prefer the ram to a long hand breach, but finish a nearly severed post.
 * A captain can call infantry from farther away. He never leaves his command
 * to work the beam himself. */
export function recoverRams(us: Units) {
  const S = us.sim;
  for (const e of S.engines.list) {
    if (e.type !== 'ram' || e.side !== 'raid' || !ready(e) || e.crew.length >= e.need) continue;
    let filled = 0;
    for (const id of e.crew) filled += ramHands(us.find(id)?.type);
    if (filled >= e.need || us.list.some(u => u.mem.ramCall === e.id && S.tick <= Number(u.mem.ramUntil) && able(u) && u.state !== 'retreat')) continue;
    const [x, , z] = S.pos(e.b), target = e.course?.who ? S.body(e.course.who) : undefined;
    const hard = target && !target.gone && (target.kind === 'gate' || wallStone(target) ||
      ((target.kind === 'log' || target.kind === 'board') && section(target) * (1 - target.wear) >= 1.5));
    const captain = us.list.find(u => u.type === 'captain' && available(us, u) && Math.hypot(u.x - x, u.z - z) <= 12);
    const candidates: { u: Person; score: number; called: boolean }[] = [];
    for (const u of us.list) {
      const hands = ramHands(u.type);
      if (!hands || !available(us, u)) continue;
      const d = Math.hypot(u.x - x, u.z - z);
      const called = !!captain && hands === 1 && Math.hypot(u.x - captain.x, u.z - captain.z) <= 12;
      if (d > (called ? 20 : 14) || us.war.reach(u)) continue;
      if (u.mem.job === 'chop' && u.mem.on === u.mem.piece) {
        const b = S.body(String(u.mem.piece));
        if (!hard || !target || !b || b.gone || u.mem.prying) continue;
        const roll = Math.max(0, e.course?.left ?? 0);
        const rate = Math.min(1, Math.max(2, filled + hands) / e.need);
        if (!quickerByRam(S, u, b, target, d, roll, rate)) continue;
      }
      // Getting a stopped ram rolling is worth a short detour by a stronger unit.
      candidates.push({ u, called, score: d - (hands - 1) * (hard ? 2 : 1) - (called ? 2 : 0) });
    }
    // Keep shields screening under arrow fire unless the ram would stall.
    const screens = (u: Person) => u.type === 'shield' && (u.mem.job === 'screen' ||
      (us.war.eyes.length > 0 && us.war.seen(S.nav.cell(x, z)) > 0));
    candidates.sort((a, b) => +screens(a.u) - +screens(b.u) || a.score - b.score);
    if (filled + candidates.reduce((sum, c) => sum + ramHands(c.u.type), 0) < 2) continue;
    let sent = 0;
    for (const { u, called } of candidates) {
      const hands = ramHands(u.type);
      if (filled >= e.need) break;
      if (filled >= 2 && (screens(u) || filled + hands > e.need)) continue;
      if (u.type === 'siegeGiant' && (armed(u) || u.mem.holds)) {
        // No assignment or power until the real physics body is on the ground.
        u.mem.ramCall = e.id;
        u.mem.ramUntil = S.tick + HZ * 2;
      } else us.war.join(u, e);
      if (called) sent++;
      filled += hands;
    }
    if (captain && sent) S.emit('muster', captain.id, `${label(captain.id)} sent ${sent} to recover ${label(e.id)}`, [captain.x, 0, captain.z], { other: e.id });
  }
}

export function answerRamCall(us: Units, u: Person) {
  const e = us.sim.engines.find(String(u.mem.ramCall));
  if (e && ready(e) && !u.engine && us.sim.tick <= Number(u.mem.ramUntil) && u.state !== 'retreat') {
    if (putDownLoad(us, u, us.sim.pos(e.b))) return true;
    if (!armed(u) && !u.mem.holds && e.crew.length < e.need) us.war.join(u, e);
  }
  u.mem.ramCall = null;
  return false;
}
