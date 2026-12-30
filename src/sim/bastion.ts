// The stone siege tower of the Fantasy army: taller and far heavier than the wooden one, clad in stone, and pushed by a siege giant.
// Six orc archers stand in its gallery and shoot over the parapet. They have no weight of their own up there, as those on a Dornak have none.
import { label, type V3 } from './model.ts';
import { ANIM, ENGINE, HZ } from './tune.ts';
import { add, clamp, qo, rot, wrap, yawQ } from './math.ts';
import { HOT } from './fire.ts';
import { aboard, sweep } from './dornak.ts';
import { sight } from './raiders.ts';
import type { Engine } from './engines.ts';
import { able, type Person, type Units } from './units.ts';
import { backOf, GALLERY, HATCH, INNER, PLACES, SILL } from './bastion-plan.ts';
import { towerBuild } from './belfry.ts';

/** The floor of its gallery, and how much higher that is than in the first size. */
const deck = (e: Engine) => towerBuild('bastion', e.b.storeys).deck, rises = (e: Engine) => towerBuild('bastion', e.b.storeys).rises;
/** Ticks one of them takes down the ladder and out at the back of the first size, from one to the next, and without a mark before they go. */
export const LEAVES = 320, AFTER = 80, IDLE = 7 * HZ;
/** Whoever is strong enough to push it, and how well. */
export const SHOVES: Record<string, number> = { siegeGiant: 1, troll: .6 };

/** They come with it, or as many as a save says were left. */
export function garrison(us: Units, e: Engine, n = PLACES.length) {
  const p = us.sim.pos(e.b);
  for (let i = 0; i < Math.min(n, PLACES.length); i++) {
    const o = us.recruit('orcbow', p[0], p[2]); o.mem.ride = e.id; o.mem.post = i; o.nerve *= 2; o.mem.calm = us.sim.tick;
    o.b.col.setCollisionGroups(0); o.b.rb.setGravityScale(0, true); us.note(o, 'seek', 'Riding on the siege tower');
  }
  carry(us, e);
}
/** The way down for one of them, `u` of it: to the hatch, down the ladder inside, out at the back and down the rungs. */
export function wayDown(u: number, [x, z]: readonly [number, number], D = 0): V3 {
  const more = longer(D) / LEAVES, t = u * (1 + more), at = (a: number, b: number) => { const k = clamp((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, inn = at(0, .16), low = at(.16, .42 + more), out = at(.42 + more, .62 + more), foot = at(.62 + more, 1 + more), top = GALLERY + D;
  return [x * (1 - inn), top + (SILL - top) * low - SILL * foot, z + (INNER - z) * inn + (backOf(D) - INNER) * out];
}
/** Ticks the ladders of a taller one take on top of that. */
const longer = (D: number) => 52 * D;
/** Stands its archers where the gallery now is. */
export function carry(us: Units, e: Engine) {
  const crew = aboard(us, e); if (!crew.length) return; const S = us.sim, t = S.tick, D = rises(e), floor = deck(e), p = S.pos(e.b), q = S.rotation(e.b), h = e.b.dims[1], lv = e.b.rb.linvel();
  for (const o of crew) {
    const post = PLACES[Number(o.mem.post)], off = o.mem.off ? (t - Number(o.mem.off)) / (LEAVES + longer(D)) : 0, w = add(p, rot(q, (([x, y, z]) => [x, y - h / 2, z])(off ? wayDown(off, post, D) : [post[0], floor, post[1]] as V3) as V3)), y = w[1] + o.hh + o.r + .02;
    o.b.rb.setTranslation({ x: w[0], y, z: w[2] }, true); o.b.rb.setLinvel(lv, true); o.b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); o.b.rb.setRotation(qo(yawQ(o.yaw)), true);
    o.x = w[0]; o.y = y; o.z = w[2]; o.vx = lv.x; o.vz = lv.z; o.air = 0;
    if (off) { o.pose = ANIM.climb; o.poseT = off * 6 % 1; o.yaw = yaw(us, e); }
    if (off >= 1) { loosen(o); us.note(o, 'seek', 'Out of the tower, into the fight'); }
  }
  sweep(us, e);
}
/** Back on their own feet, with weight again. */
function loosen(o: Person) {
  o.mem.ride = o.mem.off = o.mem.post = null; o.mem.job = undefined; o.pose = 0; o.b.rb.setGravityScale(1, true); o.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); o.b.col.setCollisionGroups(0x0001ffff); o.path = []; o.goal = null; o.plannedAt = -1; o.next = 0; o.mem.chose = undefined;
}
/** Out over the parapet on their own side, dead or alive. */
export function thrown(us: Units, o: Person, e: Engine) {
  const [x, z] = PLACES[Number(o.mem.post)] ?? [1, 0], q = us.sim.rotation(e.b), side = Math.sign(x), high = us.feet(o); loosen(o);
  const w = add(us.sim.pos(e.b), rot(q, [side * (ENGINE.bastion.dims[0] / 2 + .4), deck(e) + 1 - e.b.dims[1] / 2, z])), out = rot(q, [side, 0, 0]);
  o.b.rb.setTranslation({ x: w[0], y: w[1] + .4, z: w[2] }, true); o.x = w[0]; o.y = w[1] + .4; o.z = w[2]; o.b.rb.setAngularDamping(1.6);
  o.b.rb.setLinvel({ x: out[0] * 1.6, y: 1.4, z: out[2] * 1.6 }, true); o.mem.high = high; o.mem.drop = us.sim.tick;
}
/** It comes apart under them. */
export function spill(us: Units, e: Engine) { for (const o of aboard(us, e)) { thrown(us, o, e); if (o.state !== 'down') us.topple(o, 'Thrown from the siege tower', null); } }

/** What an archer does up there: picks a mark as on the ground and shoots over the parapet. With the ramp down, or with nobody left to push, they climb down once there is nothing more to shoot at. */
export function gallery(us: Units, o: Person, e: Engine) {
  const S = us.sim, t = S.tick, m = o.mem; o.pose = 0; o.poseT = 0;
  if (m.off) return; // on the way down, see carry
  const f = o.state === 'retreat' || e.b.fire > HOT ? undefined : sight(us, o), aim = f ? Math.atan2(f.x - o.x, f.z - o.z) : yaw(us, e) + PLACES[Number(m.post)][0] * .4;
  o.yaw += wrap(aim - o.yaw) * .12; if (f) m.calm = t;
  // one after another, and only from a tower that stands
  if (o.state === 'retreat' || e.b.fire > HOT || (t - Math.max(Number(m.calm), e.course?.phase === 'done' ? e.course.since : 0) > IDLE && !(e.need && e.rate))) {
    const last = Math.max(-AFTER, ...aboard(us, e).map(k => Number(k.mem.off ?? -AFTER)));
    if (t - last >= AFTER) { m.off = t; e.b.aux = Math.max(e.b.aux, HATCH); if (o.state !== 'retreat') us.note(o, 'climb', `Climbing down inside ${label(e.id)}`); }
    return;
  }
  if (!f) return us.note(o, 'seek', 'Riding on the siege tower');
  us.note(o, 'shoot', `Shooting at ${us.name(f)} from the siege tower`); const d = Math.hypot(f.x - o.x, f.z - o.z);
  us.swing(o, 190 / S.T.fireRate, ANIM.shoot, () => us.loose(o, [f.x, f.y + .15, f.z], f, .023 + d * .001));
}
const yaw = (us: Units, e: Engine) => { const f = rot(us.sim.rotation(e.b), [0, 0, 1]); return Math.atan2(f[0], f[2]); };

/** Somebody big enough goes to push a tower that nobody pushes. */
export function takesOver(us: Units, u: Person): boolean {
  if (!SHOVES[u.type] || u.side !== 'raid' || u.engine || !able(u) || (us.sim.tick + u.i) % 30) return false;
  const e = us.sim.engines.vacancy('raid', [u.x, u.y, u.z], 26, 'bastion'); if (!e || e.b.fire > .5) return false;
  us.war.join(u, e); return true;
}
/** How fast it goes: at the pace of whoever pushes, or half and half where two do. */
export const strength = (us: Units, e: Engine) => { const crew = e.crew.slice(0, e.need); return crew.reduce((n, id) => n + (SHOVES[us.find(id)?.type ?? ''] ?? 1), 0) / (crew.length || 1); };
