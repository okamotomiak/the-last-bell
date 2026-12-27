// A small group picks one attacker. His partners plant their feet and
// tension their own cables. Breaking one line only loses that line's help.
import { breakFree, haulHolder, type Breakaway } from './breakaway.ts';
import { letGo } from './clubs.ts';
import { called } from './duty.ts';
import { approach, WINCH } from './flight.ts';
import { behind, clearStep, roundBack } from './rear.ts';
import { STRENGTH } from './golem.ts';
import { unseen } from './irregulars.ts';
import { clamp, dist, rot, wrap, yawQ } from './math.ts';
import { label, type V3 } from './model.ts';
import { bare, striking } from './neck.ts';
import { BOILER, canPull, spendSteam } from './steam.ts';
import { ankle, canCircle, circle, releaseCircle, startCircle, tripLength, type Circuit } from './trip.ts';
import { HZ, type Snare } from './tune.ts';
import { able, type Person, type Units } from './units.ts';
import { CABLE, HIT, prey, REEL, REELS, strikeDistance, takeAim, weakness } from './vanguard.ts';
import { afterLaunch, availableForTeam, flank, retreatReserve } from './watch.ts';
import { armsLeft, legsLeft, lost } from './wounds.ts';

type Grip = Exclude<Snare, 'loop'>;
interface Hand {
  u: Person;
  grip: Grip;
  aim?: number;
  taut?: number;
  planted?: V3;
}
interface Team {
  o: Person;
  lead: Person;
  hands: Hand[];
  start: number;
  flanked?: boolean;
  attacking?: boolean;
  casting?: number;
  lap?: Circuit;
}
const active = new WeakMap<Units, Set<Team>>();
const members = new WeakMap<Person, Team>(), targets = new WeakMap<Person, Team>();
export const claimed = (o: Person) => targets.has(o);
export function leaveTeam(u: Person) { members.delete(u); }

const fireAt = () => Math.round(REELS.aim * HIT);
const name = { face: 'face', armL: 'left arm', armR: 'right arm', legL: 'left ankle', legR: 'right ankle' };
const distance = (u: Person, o: Person) => Math.hypot(u.x - o.x, u.z - o.z);
const relative = (u: Person, o: Person) => wrap(Math.atan2(u.x - o.x, u.z - o.z) - o.yaw);
const side = (grip: Grip) => grip === 'face' ? 0 : grip.endsWith('L') ? 1 : -1;
const alignment = (u: Person, o: Person, grip: Grip) => Math.cos(relative(u, o) - side(grip) * Math.PI / 2);
const leg = (grip: Grip) => grip === 'legL' || grip === 'legR';

/** Multiply the odds of holding on, so a heave can still work even
 * against three dwarves. No rounding, no extra rolls on a solo attack. */
export const LEVERAGE = 1.8;
export const failure = (chance: number, helpers: number) => chance / (chance + (1 - chance) * LEVERAGE ** helpers);
export function grips(o: Person, lead?: Person) {
  const g = targets.get(o);
  return !g || lead && g.lead !== lead ? 0 : g.hands.filter(h => h.taut != null && able(h.u) && members.has(h.u)).length;
}
export function bowed(o: Person, tick: number) {
  const h = targets.get(o)?.hands.find(h => h.grip === 'face');
  return h?.taut == null ? 0 : clamp((tick - h.taut) / 22, 0, 1);
}

/** Angles in the creature's frame, with its left at positive x. */
function point(us: Units, o: Person, grip: Grip): V3 {
  const H = 2 * (o.hh + o.r), low = bowed(o, us.sim.tick);
  const [x, y, z] = rot(yawQ(o.yaw), grip === 'face' ? [0, H * (.89 - .17 * low), H * (.116 + .12 * low)]
    : leg(grip) ? [side(grip) * .86, .78, -.22] : [side(grip) * H * .217, H * .635, .08]);
  return [o.x + x, us.feet(o) + y, o.z + z];
}

function fit(us: Units, u: Person, o: Person) {
  const m = u.mem;
  return able(u) && !u.engine && !u.cap && !u.vault && !u.climb && !u.leap && !u.wadingBack && u.state !== 'retreat' &&
    !m.held && !m.hidden && !m.cancelAim && (!m.attack || m.attack === o.id) && !m.march && m.hopx == null && m.form == null &&
    (!m.ride || m.ride === 'air') && us.sim.tick >= Number(m.stunned ?? 0) && !called(us, u) &&
    !us.duels.busy(u) && !us.packs.busy(u) && !us.skies.busy(u);
}

/** Assign the rear shot to the best placed axe. Avoid making a dwarf
 * leave a high perch to get a low angle on the face. */
function cost(us: Units, u: Person, o: Person, grip: Grip) {
  const a = alignment(u, o, grip), d = distance(u, o), p = point(us, o, grip);
  const high = us.feet(u) - us.feet(o) > .8;
  if (grip === 'face' && u.y + .6 > p[1] || high && !leg(grip) && a < .5 ||
      !canPull(us, u, dist(us.at(u), p), retreatReserve(us, u, o) + BOILER.ignition)) return Infinity;
  return (1 - a) * (leg(grip) ? .6 : 4) + .1 * d + (d < 3 ? 2 : 0);
}
function choose(us: Units, candidates: Person[], o: Person, two: boolean) {
  const stone = o.type === 'golem';
  const grips: Grip[] = stone ? ['legL', 'legR'] : two ? ['armL', 'armR'] : ['face'];
  const scores = candidates.map(u => grips.map(grip => cost(us, u, o, grip)));
  let best = Infinity, picked: Team | undefined;
  for (const lead of candidates) {
    const meters = stone ? tripLength(lead, o) : strikeDistance(us, lead, o);
    if (!canPull(us, lead, meters, retreatReserve(us, lead, o)) || stone && !canCircle(us, lead, o)) continue;
    const start = stone ? meters : 3 * Math.cos(relative(lead, o)) + meters * .14;
    for (const [i, a] of candidates.entries()) {
      if (a === lead) continue;
      const j = stone && !two && scores[i][1] < scores[i][0] ? 1 : 0;
      const one = start + scores[i][j];
      if (one >= best) continue;
      const hands: Hand[] = [{ u: a, grip: grips[j] }];
      if (two) {
        let k = -1;
        candidates.forEach((b, j) => {
          if (b !== a && b !== lead && (k < 0 || scores[j][1] < scores[k][1])) k = j;
        });
        if (k < 0 || one + scores[k][1] >= best) continue;
        hands.push({ u: candidates[k], grip: grips[1] });
        best = one + scores[k][1];
      } else best = one;
      picked = { lead, hands, o, start: us.sim.tick };
    }
  }
  return picked;
}

export function recruitTeam(us: Units, u: Person, o: Person) {
  if (u.side !== 'home' || !['troll', 'siegeGiant', 'golem'].includes(o.type) || claimed(o) || !fit(us, u, o) ||
      us.sim.tick < Number(o.mem.breakFree ?? 0) || legsLeft(o.wounds) !== 2 || !bare(us, u, o) ||
      us.home.some(v => v.type === 'vanguard' && able(v) && v.mem.at === o.id && v.mem.step && v.mem.step !== 'flip' && v.mem.step !== 'alight')) return false;
  const free = us.home.filter(v => v.type === 'vanguard' && !members.has(v) && !v.mem.step && !v.mem.ride &&
    us.sim.tick >= Number(v.mem.retryCable ?? 0) && fit(us, v, o) &&
    (v === u || prey(us, v, us.perched(v) ? CABLE.reach : CABLE.reach + 3.5) === o));
  if (free.length < 2) return false;
  const mates = free.filter(v => availableForTeam(us, v, o));
  if (mates.length < 2) return false;
  const triple = mates.length > 2 && (o.type === 'golem' || armsLeft(o.wounds) === 2);
  const g = (triple && choose(us, mates, o, true)) || choose(us, mates, o, false);
  if (!g) return false;
  if (!active.has(us)) active.set(us, new Set());
  active.get(us)!.add(g);
  targets.set(o, g); members.set(g.lead, g);
  for (const h of g.hands) members.set(h.u, g);
  return true;
}

function freeHand(us: Units, h: Hand, torn?: { by: Person; breakaway: Breakaway }) {
  const { u } = h;
  if (h.aim != null && us.sim.tick - h.aim > fireAt()) us.sim.emit('unhook', u.id, torn ? `${us.name(torn.by)} tore loose from the cables of ${label(u.id)}` : '', [u.x, u.y, u.z], torn && { other: torn.by.id, breakaway: torn.breakaway });
  u.face = u.seat = null;
  if (able(u) && u.mem.job === 'own') { u.mem.job = ''; u.mem.retryCable = us.sim.tick + HZ / 2; }
  members.delete(u);
}
function finish(us: Units, g: Team) {
  const { lead, o } = g;
  for (const h of g.hands) freeHand(us, h);
  if (g.casting != null && us.sim.tick - g.casting > fireAt()) us.sim.emit('unhook', lead.id, '', [lead.x, lead.y, lead.z]);
  if (g.lap) releaseCircle(us, lead);
  if (!g.attacking && !lead.mem.step) { lead.face = lead.seat = null; lead.mem.job = ''; }
  targets.delete(o); members.delete(lead); active.get(us)?.delete(g);
  o.mem.breakFree = us.sim.tick + 3 * HZ;
  if (able(o) && !o.mem.rider && !o.mem.climber && !o.act) { o.next = us.sim.tick; o.plannedAt = -1; }
}

/** The giant tears loose from every cable that holds it. The hold ends once,
 * and some of those who held on are pulled off their feet, towards it. */
export function escape(us: Units, o: Person, phase: 'circling' | 'heaved') {
  const g = targets.get(o), S = us.sim;
  if (!g) return false;
  const hands = g.hands.map(h => ({ h, i: h.u.i, grip: h.grip, taut: h.taut, able: able(h.u) && members.get(h.u) === g }));
  const loose = breakFree({ type: o.type, down: !able(o), hp: o.hp, i: o.i }, hands, S.tick, (a, b) => S.rand(a, b), phase);
  if (!loose.length) return false;
  for (const { hand: { h }, breakaway } of loose) {
    freeHand(us, h, { by: o, breakaway }); g.hands.splice(g.hands.indexOf(h), 1);
  }
  const at = loose.map(({ snare }) => { const [x, , z] = point(us, o, snare); return { x, z }; }); // before the hold ends, which lets its head come up
  finish(us, g);
  for (const [i, { hand: { h: { u } }, side, breakaway }] of loose.entries()) if (breakaway === 'flung') {
    us.topple(u, 'Hauled off his feet by ' + us.name(o), o.id);
    u.b.rb.setAngularDamping(3); u.mem.flung = 1; u.mem.swept = o.id;
    haulHolder(u.b.rb, at[i], o, side);
  }
  return true;
}

function line(us: Units, o: Person, h: Hand) {
  const { u, grip } = h, p = point(us, o, grip);
  return (!h.planted || dist(us.at(u), h.planted) < 1.25 && Math.abs(h.planted[1] - u.y) < .36) &&
    (grip === 'face' || !lost(o.wounds, grip)) && distance(u, o) > 1.55 &&
    dist(us.at(u), p) <= CABLE.reach + 1 && (leg(grip) || alignment(u, o, grip) > -.04) &&
    approach(us, u, o, p) && us.sim.shots.sees(us.eye(u), p);
}

/** Invalidate ropes even if a casualty, a new order or another fight
 * stopped the dwarf's own brain. Always run before the heave roll. */
export function checkTeams(us: Units) {
  const all = active.get(us);
  if (!all?.size) return;
  const t = us.sim.tick;
  for (const g of all) {
    const { lead, o } = g;
    // If a different job or reaction kept him out for a tick, don't
    // resume half a cast later and pull on a cable he never fired.
    const present = (u: Person) => members.get(u) === g && (t <= g.start + 1 || u.mem.seen === t - 1) && fit(us, u, o);
    if (!present(lead) || !able(o) || o.mem.ride || o.mem.hidden || o.state === 'retreat' ||
        legsLeft(o.wounds) < 2 || us.packs.busy(o) || unseen(o, lead) || t - g.start > 19 * HZ ||
        g.attacking && (lead.mem.at !== o.id || !lead.mem.latch) ||
        !g.attacking && !g.lap && t - g.start > 9 * HZ) {
      finish(us, g); continue;
    }
    for (const h of g.hands.slice()) {
      const u = h.u;
      if (!present(u) || u.mem.ride || u.mem.step || unseen(o, u) ||
          h.aim != null && !line(us, o, h) || h.taut != null && (t - h.taut) % 80 === 0 &&
          (!canPull(us, u, 0, retreatReserve(us, u, o)) || !spendSteam(us, u, 0, 'brace'))) {
        freeHand(us, h); g.hands.splice(g.hands.indexOf(h), 1);
      }
    }
    if (!g.hands.length) { finish(us, g); continue; }
    // Until somebody goes for the neck it can wrench at the cables. A blow it has begun comes first.
    if (!g.attacking && !striking(us, o)) escape(us, o, 'circling');
  }
}

/** A taut line checks its advance. It can still finish a committed blow. */
export function restrained(us: Units, o: Person) {
  const g = targets.get(o);
  if (!g || !grips(o) || o.act || striking(us, o)) return false;
  if (o.engine) us.quit(o);
  if (o.cap > 0) us.letGo(o);
  if (o.type === 'siegeGiant' && o.mem.club) letGo(us, o);
  us.root(o); o.goal = o.face = null; o.path = []; o.pose = o.poseT = 0;
  us.note(o, 'hesitate', o.type === 'golem' ? 'Straining against the ankle cables' : 'Fighting the winches');
  return true;
}

/** Take a few steps round its flank. Each step needs solid, clear ground.
 * A dwarf on a raised platform will only help from where he stands. */
function position(us: Units, o: Person, u: Person, grip?: Grip) {
  const d = distance(u, o);
  if (d <= CABLE.reach - .45 && (!grip || d >= (leg(grip) ? 4.4 : 2.65) && (leg(grip) || alignment(u, o, grip) >= .5))) return true;
  if (Math.abs(us.feet(u) - us.feet(o)) > .8) return false;
  const delta = !grip || leg(grip) ? 0 : wrap(side(grip) * Math.PI / 2 - relative(u, o));
  const a = Math.atan2(u.x - o.x, u.z - o.z) + clamp(delta, -.68, .68);
  const r = Math.max(4.8, Math.min(6, d)), dx = o.x + r * Math.sin(a) - u.x, dz = o.z + r * Math.cos(a) - u.z;
  const f = .85 / (Math.hypot(dx, dz) || 1), p: V3 = [u.x + dx * f, u.y, u.z + dz * f];
  if (clearStep(us, u, p)) u.seat = p;
  us.note(u, 'fight', grip ? 'Getting an angle on the ' + name[grip] : 'Closing in for a team attack');
  return false;
}

/** Equal and opposite impulses. On foot the boots slip well before
 * reaching full winch power. If he gets dragged away the line releases. */
function pull(u: Person, o: Person, p: V3, age: number) {
  const x = p[0] - u.x, y = p[1] - u.y, z = p[2] - u.z;
  const effort = Math.min(1, age / WINCH.ramp) * (1 + .14 * Math.sin(age * .18));
  const j = Math.min(WINCH.most, 3.4 * effort) * u.mass / (HZ * Math.hypot(x, y, z));
  u.b.rb.applyImpulse({ x: x * j, y: y * j, z: z * j }, true);
  o.b.rb.applyImpulse({ x: -x * j, y: -y * j, z: -z * j }, true);
}

function brace(us: Units, o: Person, h: Hand) {
  const { u, grip } = h, S = us.sim;
  u.mem.job = 'own'; us.go(u, null); u.seat = null;
  if (h.aim == null) {
    if (!position(us, o, u, grip) || !line(us, o, h)) return;
    if (o.act?.kind === 'awaken') {
      u.face = ankle(us, o); us.root(u); us.note(u, 'fight', 'Waiting for the golem to stand'); return;
    }
    h.aim = S.tick;
  }
  const p = point(us, o, grip), k = S.tick - h.aim;
  us.root(u); u.face = p; u.pose = REEL.aim; u.poseT = Math.min(.99, k / REELS.aim);
  if (k === fireAt()) S.emit('cable', u.id, label(u.id) + ' fired at the ' + name[grip] + ' of ' + us.name(o), p, { other: o.id, snare: grip });
  if (k === REELS.aim) {
    const length = dist(us.at(u), p);
    if (!canPull(us, u, length, retreatReserve(us, u, o)) || !spendSteam(us, u, length, 'brace')) { leaveTeam(u); return; }
    h.taut = S.tick; h.planted = us.at(u); afterLaunch(u);
  }
  if (h.taut != null) pull(u, o, p, k - REELS.aim);
  us.note(u, 'fight', h.taut == null ? 'Aiming at the ' + name[grip] : grip === 'face' ? 'Pulling the head down to expose the neck' : 'Pinning the ' + name[grip]);
}

function loop(us: Units, g: Team) {
  const { o, lead: u } = g, S = us.sim, at = ankle(us, o);
  if (!g.lap) {
    g.casting ??= S.tick;
    const k = S.tick - g.casting;
    us.root(u); u.face = at; u.pose = REEL.aim; u.poseT = Math.min(.99, k / REELS.aim);
    us.note(u, 'fight', 'Taking aim between the ankles');
    if (!approach(us, u, o, at)) return finish(us, g);
    if (k === fireAt()) S.emit('cable', u.id, label(u.id) + ' fired the trip line', at, { other: o.id, snare: 'loop' });
    if (k < REELS.aim) return;
    const length = tripLength(u, o);
    if (!canCircle(us, u, o) || !canPull(us, u, length, retreatReserve(us, u, o)) || !spendSteam(us, u, length, 'circle')) return finish(us, g);
    afterLaunch(u); g.lap = startCircle(us, u, o, g.hands[0].u);
  }
  const result = circle(us, u, o, g.lap);
  if (result === 'running') return;
  if (result === 'pull') {
    const win = S.rand(S.tick, u.i + 239) >= failure(.58, grips(o));
    S.emit('trip', u.id, win ? 'The winches pulled the golem off its feet' : 'The golem stepped free of the loop', at, { other: o.id, inferred: win ? 'tripped' : 'escaped' });
    if (win) {
      const h = g.hands[0];
      us.batter(o, 2, u.id, 'Tripped by the vanguards', 'blow', point(us, o, h.grip), [h.u.x - o.x, 0, h.u.z - o.z],
        STRENGTH.leg, u.id + '-trip', h.grip as 'legL' | 'legR');
    }
  }
  finish(us, g);
}

/** The attacker keeps the normal flight, climb, chops and escape. */
export function help(us: Units, u: Person) {
  const g = members.get(u);
  if (!g) return false;
  const { o, lead } = g;
  if (lead !== u) { brace(us, o, g.hands.find(h => h.u === u)!); return true; }
  if (g.attacking || u.mem.step && !g.lap) return false;
  u.mem.job = 'own'; us.go(u, null); u.seat = null;
  if (!g.lap && !position(us, o, u)) return true;
  if (!g.flanked && o.type !== 'golem') {
    g.flanked = true;
    if (flank(us, u, o, retreatReserve(us, u, o), true)) return true;
  }
  if (o.type !== 'golem' && !behind(u, o, .65)) {
    if (roundBack(us, u, o)) return true;
    finish(us, g); return false;
  }
  const waiting = g.hands.some(h => h.taut == null);
  // Give the far flank time to come round. If it is cut off, the first
  // cable can still buy the attacker one chance before the group splits.
  if (waiting && (o.type === 'golem' || !grips(o) || us.sim.tick - g.start < 5.5 * HZ)) {
    us.root(u); u.face = us.at(o); us.note(u, 'fight', 'Waiting for the other cables to pull tight'); return true;
  }
  if (o.type === 'golem') { loop(us, g); return true; }
  if (!bare(us, u, o) || !approach(us, u, o, weakness(us, o)) || !canPull(us, u, strikeDistance(us, u, o), retreatReserve(us, u, o))) {
    finish(us, g); return false;
  }
  g.attacking = true; u.mem.at = o.id; u.mem.side = null; u.mem.latch = 1;
  takeAim(us, u, weakness(us, o), 'Going for the exposed neck of ' + us.name(o));
  return true;
}
