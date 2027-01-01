// A sword or club keeps the same cadence, reach and impact when its owner changes teams.
import { isInfernalKind } from './roster.ts';
import { INFERNAL_HIT, INFERNAL_MELEE } from './infernalStats.ts';
import { spent, weary } from './wind.ts';
import { flyer } from './air.ts';
import { board, through } from './shields.ts';
import { isBlade, label } from './model.ts';
import { ANIM, HZ } from './tune.ts';
import { AFTER } from './demolition.ts';
import { able, type Person, type Units } from './units.ts';
import { mods } from './veterans.ts';

/** Kicks and the knight's existing heavy shove share a recovery window. */
const recovered = (t: number, u: Person, foe: Person) =>
  t >= Number(u.mem.nextKick ?? 0) && t >= Number(foe.mem.kickSafe ?? 0);

/** A boot needs a steady footing and a clear path at waist height. */
function inBootReach(us: Units, u: Person, foe: Person, reach: number) {
  if (!able(u) || !able(foe) || u.side === foe.side || u.limp < 1 || spent(us, u) ||
      foe.b.animal || foe.mass > 125 || foe.type === 'warg' || flyer(foe) ||
      us.sim.tick < Number(foe.mem.kickSafe ?? 0)) return false;
  const dx = foe.x - u.x, dz = foe.z - u.z, d = Math.hypot(dx, dz);
  if (d > reach || d < .25 || dx * Math.sin(u.yaw) + dz * Math.cos(u.yaw) < .55 * d) return false;
  for (const p of [u, foe]) if (p.mem.ride || p.mem.caught || p.mem.hidden || p.leap || p.vault || Math.abs(p.b.rb.linvel().y) > 1.5) return false;
  const y = us.feet(u), h = us.feet(foe);
  return Math.abs(y - h) < .3 && us.sim.shots.sees([u.x, y + .76, u.z], [foe.x, h + .84, foe.z]);
}

/** A braced shield must actually lie between the boot and its target. */
function stopped(us: Units, u: Person, foe: Person) {
  if (foe.pose !== ANIM.shield && foe.pose !== ANIM.wall && foe.pose !== ANIM.cower) return false;
  const y = us.feet(u) + .76, h = us.feet(foe);
  const shield = board(foe.type, foe.pose, foe.x, h, foe.z, foe.yaw, foe.poseT);
  return shield && through([u.x, y, u.z], [foe.x - u.x, h + .84 - y, foe.z - u.z], shield) !== null;
}

/** Knights and orcs make space on the fourth blow, or sooner after a close
 * parry. Commit to one opponent and spend the blow even if they get away. */
export function frontKick(us: Units, u: Person, foe: Person | undefined, contact: boolean) {
  const S = us.sim, t = S.tick, m = u.mem;
  if (!contact) {
    if (!foe) return false;
    const fourth = Number(m.blows ?? 0) % 4 === 3;
    const counter = m.turnedBy === foe.id && t - Number(m.turnedAt) < HZ;
    if ((!fourth && !counter) || !recovered(t, u, foe) || !inBootReach(us, u, foe, fourth ? 1.12 : 1)) return false;
    m.bootTarget = foe.id; m.nextKick = t + 5 * HZ; m.turnedBy = null;
  }
  if (!m.bootTarget) return false;
  const target = m.bootTarget === foe?.id ? foe : us.find(String(m.bootTarget));
  if (contact) { m.bootTarget = null; m.blows = Number(m.blows ?? 0) + 1; }
  if (!target || target.b.gone) return true;
  const dx = target.x - u.x, dz = target.z - u.z;
  const result = !contact ? 'windup' : target !== foe || !inBootReach(us, u, target, 1.17) ? 'evade' :
    stopped(us, u, target) ? 'block' : 'hit';
  S.exchange({ tick: t, from: u.b.slot, to: target.b.slot, kick: true, bash: result === 'hit', result,
    pos: [u.x + dx * .77, us.feet(target) + .84, u.z + dz * .77] });
  if (result === 'hit') us.push(target, [dx, 0, dz], u.type === 'orc' ? 3.9 : 3.55, u.id, 'Kicked');
  return true;
}

export function strike(us: Units, u: Person, f: Person) {
  const S = us.sim, g = isBlade(u.type), big = u.type === 'knight'; u.face = [f.x, f.y, f.z];
  us.swing(u, g ? (big ? 50 : 56) : 84, ANIM.strike, () => {
    const n = (u.mem.blows = Number(u.mem.blows ?? 0) + 1);
    const hit = S.rand(S.tick, u.i + 50) < (g ? 0.66 : 0.3) * (u.type === 'demolitionist' ? AFTER.hits : 1) * us.combat(u).hit;
    const bash = u.equipment === 'guard' && n % 4 === 0;
    if (bash) us.hurt(f, 2, u.id, 'Bashed with a spiked shield', 'blow');
    else if (hit) us.hurt(f, big ? 2 : 1, u.id, `Struck by ${label(u.id)}`, u.type === 'mason' ? 'blow' : 'cut');
    let swept: Person | undefined;
    if (hit && u.equipment === 'knight') {
      const other = swept = us.list.find(o => o !== f && o.side !== u.side && !o.b.gone && o.state !== 'down' &&
        !o.mem.hidden && Math.abs(o.y-u.y)<1 && Math.hypot(o.x-u.x,o.z-u.z)<1.55 &&
        Math.hypot(o.x-f.x,o.z-f.z)<1.25 && (o.x-u.x)*(f.x-u.x)+(o.z-u.z)*(f.z-u.z)>0 &&
        S.shots.sees(us.eye(u), [o.x,o.y,o.z], [u.id,o.id,f.id]));
      if (other) us.hurt(other, 1, u.id, 'Caught in a greatsword sweep', 'cut');
    }
    // A champion's sword goes on into one more, whoever a greatsword has caught already.
    const second = hit && mods(u.type, u.career).cleave ? us.foe(u, 1.8, o => o !== f && o !== swept && o.state !== 'retreat') : null;
    if (second) us.hurt(second, 1, u.id, `Struck by ${label(u.id)}`, 'cut');
    const shove = n % 4 === 0 && (!big || recovered(S.tick, u, f));
    if (f.state !== 'down') us.push(f, [f.x - u.x, 0, f.z - u.z], g ? (shove ? 3.4 : 1.5) : 0.6, u.id);
  }, f);
}

export function raiderStrike(us: Units, u: Person, f: Person) {
  const S = us.sim, t = S.tick;
  u.face = [f.x, f.y, f.z];
  if (isInfernalKind(u.type)) {
    const { damage, ticks } = INFERNAL_MELEE[u.type];
    const blunt = u.type === 'infernalGolem' || u.type === 'hellsmith';
    return us.swing(u, ticks, ANIM.strike, () => {
      const vsBlade = damage >= 3 ? .62 : damage === 2 ? .51 : .36;
      if (S.rand(t, u.i) < (isBlade(f.type) && able(f) ? vsBlade : INFERNAL_HIT) * us.combat(u).hit)
        us.hurt(f, damage, u.id, 'Struck by ' + us.name(u), blunt ? 'blow' : 'cut');
      if (u.type === 'pitLord') S.emit('infernal', u.id, 'A royal seal scorched the earth', [f.x, us.feet(f), f.z], { infernal: 'stamp' });
      us.push(f, [f.x - u.x, 0, f.z - u.z], damage >= 3 ? 3.6 : .7, u.id);
    }, f);
  }
  const long = u.type === 'blackKnight', blunt = u.type === 'zombie' || u.type === 'crew' || u.type === 'ladder' || u.type === 'mountainMage';
  us.swing(u, u.type === 'warg' ? 49 : u.type === 'orc' ? 62 : long ? 56 : 72, ANIM.strike, () => {
    if (u.type === 'orc') u.mem.blows = Number(u.mem.blows ?? 0) + 1;
    const vsBlade = (long ? .56 : u.type === 'axeman' || u.type === 'orc' ? .42 : .34) + weary(us, f).open;
    const hit = S.rand(t, u.i) < (isBlade(f.type) && able(f) ? vsBlade : .6) * us.combat(u).hit;
    if (hit) us.hurt(f, long ? 2 : 1, u.id, `Struck by ${label(u.id)}`, blunt ? 'blow' : 'cut');
    us.push(f, [f.x - u.x, 0, f.z - u.z], .7, u.id);
  }, f);
}
