// The Host's special actions share the regular walk grid, melee scheduler,
// wounds and physics. No additional AI or random clock runs between ticks.
import { ANIM, HZ } from './tune.ts';
import { INFERNAL_RIDERS, isBow, type V3 } from './model.ts';
import { isInfernalKind } from './roster.ts';
import { BELFRY, CALL, HOOK, INFERNAL_MELEE, SOULS } from './infernalStats.ts';
import { clamp, qo, yawQ } from './math.ts';
import { able, type Person, type Units } from './units.ts';
import { raiderStrike } from './melee.ts';
import { flyer, far } from './air.ts';
import { spring } from './fantasy.ts';
import { step, under, unseen } from './irregulars.ts';

export function loadBelfry(us: Units, u: Person, seats = INFERNAL_RIDERS, carriage?: number) {
  u.mem.riders = clamp(seats, 0, INFERNAL_RIDERS);
  u.mem.carriage = carriage ?? BELFRY.hp;
  showBelfry(us, u);
}

// A fresh recording starts with a full model. Account for any empty seats
// carried over from the previous stretch of a Long Siege.
export function showBelfry(us: Units, u: Person) {
  if (u.mem.riders === INFERNAL_RIDERS) return;
  const broken = !u.mem.carriage;
  us.sim.emit('infernal', u.id, broken ? 'The belfry is broken' : 'Imps still aboard', us.at(u),
    { infernal: broken ? 'spill' : 'seats', power: Number(u.mem.riders) });
}

function passenger(us: Units, u: Person, at: V3) {
  const o = us.follow(u, 'imp');
  o.b.rb.setTranslation({ x: at[0], y: at[1], z: at[2] }, true);
  [o.x, o.y, o.z] = at;
  o.home = [o.x, o.y - o.hh - o.r, o.z];
  o.mem.carrier = u.id;
  return o;
}

/** Hits high on the carrier wear the wood. A broken belfry can never reload.
 * Riders enter the simulation individually only as they leave their seats. */
export function damageBelfry(us: Units, u: Person, amount: number, by: string) {
  if (!u.mem.carriage) return;
  u.mem.carriage = Math.max(0, Number(u.mem.carriage) - amount);
  if (u.mem.carriage) return;
  const riders = Number(u.mem.riders);
  u.castAt = undefined;
  u.mem.winding = undefined;
  u.mem.riders = 0;
  us.sim.emit('infernal', u.id, riders ? 'The belfry broke and the Imps spilled out' : 'The empty belfry broke', us.at(u),
    { infernal: 'spill', other: by, power: 0 });
  for (let i = 0; i < riders; i++) {
    const angle = u.yaw + Math.PI + (i - (riders - 1) / 2) * 1.2;
    const x = Math.sin(angle), z = Math.cos(angle);
    const imp = passenger(us, u, [u.x + x * 1.08, us.feet(u) + 2.3, u.z + z * 1.08]);
    imp.b.rb.setLinvel({ x, y: .4, z }, true);
    us.topple(imp, 'Fell from the broken belfry', by);
  }
}

function landing(us: Units, u: Person): V3 | null {
  let pick: Person | undefined, best = Infinity;
  for (const o of us.list) {
    if (o.side === u.side || !able(o) || o.b.animal || o.mem.ride || o.mem.hidden || o.state === 'retreat' || unseen(o, u)) continue;
    const d = far(o, u);
    if (d < BELFRY.min || d > BELFRY.max) continue;
    // Keep aiming at a sheltered platform. Its roof physically intercepts
    // the Imp. The target stays fixed once the bell warns the defender.
    const score = d - (us.high(o) ? 50 : 0) - (isBow(o.type) ? 24 : 0);
    if (score < best) { pick = o; best = score; }
  }
  if (!pick) return null;
  const y = us.feet(pick), a = Math.atan2(u.x - pick.x, u.z - pick.z);
  for (let k = 0; k < 8; k++) {
    const x = pick.x + .72 * Math.sin(a + k * Math.PI / 4), z = pick.z + .72 * Math.cos(a + k * Math.PI / 4);
    const h = under(us, x, y + .4, z, .75);
    if (h && Math.abs(h.y - y) < .22 && !us.list.some(o => able(o) && Math.hypot(o.x - x, o.z - z) < .55 && Math.abs(us.feet(o) - y) < 1))
      return [x, h.y, z];
  }
  return [pick.x, y, pick.z];
}

function throwImp(us: Units, u: Person): boolean {
  const S = us.sim, m = u.mem;
  if (!m.riders || S.tick < Number(m.nextThrow ?? 0)) return false;
  if (!u.castAt) {
    if ((S.tick + u.i) % 12 || us.foe(u, 2.2)) return false;
    const target = landing(us, u);
    if (!target) return false;
    u.castAt = target;
    m.winding = S.tick;
    S.emit('infernal', u.id, 'The belfry rang for a throw', target, { infernal: 'windup', castTicks: BELFRY.windup, power: Number(m.riders) });
  }
  const at = u.castAt;
  u.face = at; us.root(u); us.note(u, 'fight', 'Winding up to throw an Imp');
  u.pose = ANIM.throw; u.poseT = (S.tick - Number(m.winding)) / BELFRY.windup;
  if (u.poseT < 1) return true;
  const sin = Math.sin(u.yaw), cos = Math.cos(u.yaw);
  const start: V3 = [u.x + 1.1 * sin - .8 * cos, us.feet(u) + 3.6, u.z + 1.1 * cos + .8 * sin];
  const imp = passenger(us, u, start);
  const dx = at[0] - start[0], dz = at[2] - start[2];
  const ticks = Math.round((1.45 + Math.hypot(dx, dz) / 25) * HZ), seconds = ticks / HZ;
  imp.yaw = Math.atan2(dx, dz);
  imp.b.rb.setRotation(qo(yawQ(imp.yaw)), true);
  // Real capsule in flight, with continuous collision detection for thin roofs.
  imp.b.rb.enableCcd(true);
  imp.b.rb.setLinvel({ x: dx / seconds, y: (at[1] + imp.r + imp.hh - start[1]) / seconds + S.T.gravity * seconds / 2, z: dz / seconds }, true);
  imp.leap = { start: S.tick, duration: ticks };
  imp.pose = ANIM.leap;
  us.note(imp, 'seek', 'Flying from the belfry');
  m.riders = Number(m.riders) - 1;
  m.nextThrow = S.tick + BELFRY.reload;
  u.castAt = undefined;
  m.winding = undefined;
  S.emit('infernal', u.id, 'An Imp flew from the belfry', at,
    { infernal: 'throw', castTicks: ticks, other: imp.id, power: Number(m.riders) });
  return true;
}

export function impLanded(us: Units, u: Person) {
  u.b.rb.enableCcd(false);
  u.mem.rolled = us.sim.tick;
  u.home = [u.x, us.feet(u), u.z];
  us.note(u, 'fight', 'Rolling to its feet');
}

// A successful lob can leave the Imp on a disconnected platform. Fight
// the occupants there, even though ground troops cannot path to them.
function raidPlatform(us: Units, u: Person): boolean {
  const age = us.sim.tick - Number(u.mem.rolled);
  if (age < BELFRY.roll) {
    us.root(u); u.pose = ANIM.vault; u.poseT = age / BELFRY.roll;
    return true;
  }
  if (u.side !== 'raid' || !us.perched(u)) return false;
  const o = us.foe(u, 4, f => able(f) && us.sim.shots.sees(us.at(u), us.at(f)));
  const to = o ? us.at(o) : us.objective(u), d = Math.hypot(to[0] - u.x, to[2] - u.z);
  us.note(u, o ? 'fight' : 'seek', o ? 'Raiding the platform' : 'Leaving the platform');
  u.face = to;
  if (o && d <= INFERNAL_MELEE.imp.reach) { us.root(u); raiderStrike(us, u, o); }
  else if (d > .01) {
    const v = u.b.rb.linvel();
    u.b.rb.setLinvel({ x: 2 * (to[0] - u.x) / d, y: v.y, z: 2 * (to[2] - u.z) / d }, true);
  }
  return true;
}

/** Every death supplies at most one soul, even when two lanterns overlap. */
export function takeSoul(us: Units, fallen: Person) {
  let owner: Person | undefined, closest: number = SOULS.range;
  for (const u of us.list) {
    if (u.type !== 'soulReaper' || !able(u) || u.state === 'retreat' || Number(u.mem.souls ?? 0) >= SOULS.max) continue;
    const d = Math.hypot(u.x - fallen.x, u.z - fallen.z, u.y - fallen.y);
    if (d <= closest) { owner = u; closest = d; }
  }
  if (!owner) return;
  owner.mem.souls = Number(owner.mem.souls ?? 0) + 1;
  owner.hp = Math.min(owner.maxHp, owner.hp + 1);
  us.sim.emit('infernal', owner.id, 'A window lit in the soul lantern', us.at(fallen),
    { infernal: 'soul', power: owner.mem.souls, other: fallen.id });
}

function lunge(us: Units, u: Person) {
  const t = us.sim.tick, m = u.mem;
  if (t < Number(m.jumpReady ?? 0) || us.sim.T.gravity <= 0) return false;
  if (!m.scent) {
    if ((t + u.i) % 6 || u.hold || Math.abs(u.b.rb.linvel().y) > .35) return false;
    const foe = us.foe(u, 5.4, o => able(o) && !o.mem.ride && !us.perched(o) && us.sim.shots.sees(us.at(u), us.at(o)));
    if (!foe || far(u, foe) < 2.5) return false;
    m.scent = foe.id; m.sit = t;
  }
  const target = us.find(String(m.scent));
  if (!target || !able(target)) { m.scent = null; return false; }
  u.face = us.at(target); u.pose = ANIM.cower; u.poseT = (t - Number(m.sit)) / 30;
  if (u.poseT < 1) { us.root(u); us.note(u, 'wait', 'Sitting before the lunge'); return true; }
  m.scent = null; m.jumpReady = t + 3 * HZ;
  const d = far(u, target);
  if (d < 1.5 || d > 6 || u.hold > 2 || !us.sim.shots.sees(us.at(u), us.at(target))) return false;
  spring(us, u, (target.x-u.x)/d, (target.z-u.z)/d, Math.min(4.5, d-.8), 'Lunging', 'A Hellhound sprang at ' + us.name(target));
  return true;
}

/** The Host is made of fire. Those it belongs to walk through flames unhurt, only the wood on the
 * Golem's back burns, and a Cinderborn that catches some goes up where it stands. True if it hurts nobody. */
export function fireproof(us: Units, u: Person, by: string): boolean {
  if (u.type === 'hellsmith' || u.type === 'pitLord') return true;
  if (u.type === 'infernalGolem') { damageBelfry(us, u, 1, by); return true; }
  if (u.type !== 'cinderborn') return false;
  if (u.mem.step === 'fuse' || u.mem.blown) return true;
  if (!able(u) || u.mem.ride) return false;
  us.go(u, null); u.mem.mark = null; u.mem.wx = null; step(us, u, 'fuse');
  us.sim.emit('smoulder', u.id, `${us.name(u)} caught fire, and its fuse is burning`, us.at(u), { other: by });
  return true;
}

const dwarf = (o: Person) => o.type === 'vanguard' || o.type === 'demolitionist' || o.type === 'mountainMage';
/** How often a vanguard gets an axe to the chain before it has reeled him in, and how much of the pull has gone by then. */
export const CUT = { chance: .5, at: .66 } as const;

function bait(us: Units, u: Person) {
  const t = us.sim.tick, m = u.mem, chain = u.type === 'chainFiend', spec = chain ? HOOK : CALL;
  if (t < Number(m.nextCast ?? 0)) return false;
  if (!m.bait) {
    if ((t + u.i) % 12) return false;
    let best = Infinity;
    for (const o of us.list) {
      if (o.side === u.side || !able(o) || o.b.animal || o.mem.ride || o.mem.hidden || o.mass > 125 || flyer(o) || o.state === 'retreat' || unseen(o,u) || Number(o.mem.spellUntil) > t) continue;
      const d = Math.hypot(o.x-u.x, o.y-u.y, o.z-u.z), score = d - (isBow(o.type) ? 12 : 0);
      if (d < 1.7 || d > spec.range || score >= best || !us.sim.shots.visible(us.eye(u), us.eye(o))) continue;
      m.bait = o.id; m.castStart = t; best = score;
    }
    if (!m.bait) return false;
    const o = us.find(String(m.bait))!;
    us.sim.emit('infernal', u.id, chain ? 'A hook flew at ' + us.name(o) : 'A false salute drew the eye of ' + us.name(o), us.at(o),
      { infernal: chain ? 'hook' : 'call', other: o.id, castTicks: spec.ticks });
  }
  const o = us.find(String(m.bait));
  if (!o || !able(o) || o.mem.ride || far(o,u) > spec.range + 1 || !us.sim.shots.visible(us.eye(u), us.eye(o))) {
    m.bait = null; m.nextCast = t + HZ; return false;
  }
  const k = t - Number(m.castStart);
  u.pose = chain ? ANIM.pull : ANIM.shoot; u.poseT = k / spec.ticks;
  u.face = us.at(o); us.root(u);
  us.note(u, 'fight', (chain ? 'Reeling in ' : 'Calling to ') + us.name(o));
  if (chain && k >= spec.ticks / 3 && far(o,u) > 1.1) {
    us.quit(o);
    us.push(o, [u.x-o.x, 0, u.z-o.z], .66, u.id);
  }
  // The hook has hold of him, but his hands are free and there is an axe in each.
  if (chain && o.type === 'vanguard' && k === Math.round(spec.ticks * CUT.at) && us.sim.rand(t, o.i + 263) < CUT.chance) {
    us.sim.emit('infernal', u.id, us.name(o) + ' cut the chain of ' + us.name(u), us.at(o), { infernal: 'cut', other: o.id });
    m.bait = null; m.nextCast = t + spec.cooldown * 2; u.pose = 0; u.face = null;
    return true;
  }
  if (k < spec.ticks) return true;
  if (chain) us.hurt(o, 1, u.id, 'Hooked by a Chain Fiend', 'cut');
  else {
    o.mem.calledBy = u.id; o.mem.spellUntil = t + CALL.spell * (dwarf(o) ? .5 : 1); // nobody is as stubborn as a dwarf
    us.quit(o); if (o.cap) us.letGo(o);
  }
  m.bait = null; m.nextCast = t + spec.cooldown;
  return true;
}

/** A call interrupts attacks. A ledge, wall or trap still stops the victim. */
export function beckoned(us: Units, u: Person) {
  if (!u.mem.calledBy) return false;
  const by = us.find(String(u.mem.calledBy));
  if (!by || !able(by) || u.state === 'retreat' || us.sim.tick >= Number(u.mem.spellUntil) ||
    !us.sim.shots.visible(us.eye(u), us.eye(by))) {
    u.mem.calledBy = null; u.mem.spellUntil = 0; u.mem.job = ''; u.face = null;
    us.go(u, null); return false;
  }
  u.face = us.at(by); u.pose = ANIM.move; u.poseT = 0;
  us.note(u, 'hesitate', 'Following the Succubus’s call');
  if (us.perched(u) || far(u, by) < 1.5) us.root(u);
  else {
    us.go(u, { x: by.x, z: by.z, r: 1.1, why: 'Following the call' });
    if (us.sim.tick >= u.next) { us.plan(u); u.next = us.sim.tick + u.decide; }
  }
  return true;
}

function mend(us: Units, u: Person) {
  const t = us.sim.tick;
  if (t < Number(u.mem.nextMend ?? 0)) return false;
  const o = us.list.find(o => o.side === u.side && o.type === 'infernalGolem' && able(o) &&
    o.mem.riders && o.mem.carriage && Number(o.mem.carriage) < BELFRY.hp && far(o,u) < 2.4 && us.sim.shots.sees(us.at(u), us.at(o)));
  if (!o) return false;
  us.root(u); u.face = us.at(o);
  us.note(u, 'repair', 'Hammering the belfry back together');
  us.swing(u, 90, ANIM.repair, () => {
    o.mem.carriage = Math.min(BELFRY.hp, Number(o.mem.carriage) + 2);
    u.mem.nextMend = t + 4 * HZ;
    us.sim.emit('repair', u.id, 'A Hellsmith mended the belfry', us.at(o), { other: o.id });
  });
  return true;
}

export function infernal(us: Units, u: Person) {
  if (!isInfernalKind(u.type) || u.mem.ride || u.engine || u.mem.load) return false;
  if (u.type === 'imp' && u.mem.carrier && raidPlatform(us,u)) return true;
  if (u.type === 'hellhound' && lunge(us,u)) return true;
  if (u.type === 'infernalGolem' && throwImp(us,u)) return true;
  if ((u.type === 'chainFiend' || u.type === 'succubus') && bait(us,u)) return true;
  if (u.type === 'hellsmith' && mend(us,u)) return true;
  const stats = INFERNAL_MELEE[u.type];
  if (stats.reach <= 1.35 || u.type === 'cinderborn') return false;
  const foe = us.foe(u, stats.reach, o => us.sim.shots.sees(us.at(u), us.at(o)));
  if (!foe) return false;
  us.root(u); us.note(u, 'fight', 'Fighting ' + us.name(foe)); raiderStrike(us,u,foe);
  return true;
}
