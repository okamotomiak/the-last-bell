// A siege giant with a pole in its hands. Any loose timber long enough will do: a post, a beam, a brace or the longer half of one. The log
// stays the same body all the while, so it can burn, be told apart in the replay, and lies where he dropped it.
import { label } from './model.ts';
import { ANIM } from './tune.ts';
import { axisQ, qmul, qo, rot, v, wrap, yawQ } from './math.ts';
import type { Body } from './sim.ts';
import { clear, mown } from './fantasy.ts';
import { able, type Person, type Units } from './units.ts';

/** What the recording shows him doing. The codes are free ones that mean something else on other people. He walks as anybody does, further on in the act while his hands are full. */
export const CLUBS = { grab: ANIM.crank, smash: ANIM.sweep, breach: ANIM.pull, sweep: ANIM.repair, pound: ANIM.leap, bears: .5 } as const;
/** Ticks to pick one up, how much of that has gone when it leaves the ground, and ticks between blows with it and without. */
export const GRAB = 84, GRIPS = .42, SMASH = 104, POUND = 78;
/** How far off he sees one, how long it must be and may be, in metres, and how heavy, in kg. */
const SEES = 13, LONG = [1.3, 5], HEAVY = 480;
export const armed = (u: Person) => u.type === 'siegeGiant' && !!u.mem.armed;
/** How far his blows reach a wall: from how far off he stands to how high up, and where he likes to stand. Others get what suits an axe. */
export const reach = (u: Person) => u.type === 'troll' || armed(u) ? { out: 2.15, up: 3.6, at: 2, hits: 2.38 } : u.type === 'siegeGiant' ? { out: 1.7, up: 3.2, at: 1.25, hits: 1.9 } : null;

/** How far round him the club goes when he sweeps with it. */
export const SWEEPS = 2.8;
/** Which way to sweep so that it takes the most of them, or null if there are not two that one sweep would reach. */
export function crowd(us: Units, u: Person): number | null {
  const near = us.list.filter(o => o.side !== u.side && able(o) && !o.mem.ride && Math.hypot(o.x - u.x, o.z - u.z) < SWEEPS && clear(us, u, o)); if (near.length < 2) return null;
  let most = 1, way: number | null = null; const at = near.map(o => Math.atan2(o.x - u.x, o.z - u.z));
  for (const a of at) for (const b of at) { const yaw = a + wrap(b - a) / 2, n = near.filter(o => mown(us, u, o, yaw, SWEEPS)).length, turn = Math.abs(wrap(yaw - u.yaw)); if (n > most || (n === most && way !== null && turn < Math.abs(wrap(way - u.yaw)))) { most = n; way = yaw; } }
  return way;
}

/** Lies there for anybody to take. */
const lies = (us: Units, b: Body) => {
  const S = us.sim; if (b.kind !== 'log' || b.gone || b.frame || b.held || us.war.clearing.has(b) || !b.shifted || b.fire > .1 || b.dims[1] < LONG[0] || b.dims[1] > LONG[1] || b.rb.mass() > HEAVY) return false;
  const q = b.rb.linvel(), p = S.pos(b); return Math.hypot(q.x, q.y, q.z) < .6 && Math.abs(rot(S.rotation(b), [0, 1, 0])[1]) < .6 && p[1] < 1.1 + S.floor(p[0], p[2], .5) && !S.links.some(l => l.a === b || l.b === b) && !S.rigged(b);
};
/** The nearest pole he can walk up to that no other giant is after, and how far off it is. */
export function pole(us: Units, u: Person): { b: Body; d: number } | null {
  const S = us.sim, n = S.nav; let d = SEES, b: Body | undefined;
  for (const k of S.bodies) { if (k.kind !== 'log' || !lies(us, k)) continue; const p = S.pos(k), far = Math.hypot(p[0] - u.x, p[2] - u.z); if (far >= d || us.list.some(o => o !== u && o.mem.club === k.id && able(o))) continue; const c = n.cell(p[0], p[2]); if (c < 0 || (us.war.comp[n.nearestFree(c, u.size)] !== us.war.at(u) && far > 2.2)) continue; d = far; b = k; }
  return b ? { b, d } : null;
}
export function seek(us: Units, u: Person, b: Body) { u.mem.club = b.id; u.mem.step = 'pole'; u.mem.from = us.sim.tick; }
/** Walks up to the one he has chosen and picks it up. True while that has him busy. */
export function grabs(us: Units, u: Person): boolean {
  const S = us.sim, t = S.tick, m = u.mem; if (m.step !== 'pole' && m.step !== 'grab') return false;
  const b = S.body(m.club as string), give = () => { m.club = m.step = null; m.scour = t + 60; u.seat = null; return false; }; if (m.step === 'grab' && t - Number(m.from) >= GRAB) { m.step = null; return false; } if (!b || (!m.armed && !lies(us, b)) || t - Number(m.from) > 900) return give();
  const p = S.pos(b), d = Math.hypot(p[0] - u.x, p[2] - u.z), a = Math.atan2(p[0] - u.x, p[2] - u.z), why = `Going for ${label(b.id)}`; m.job = 'own'; u.face = m.armed ? null : p;
  if (m.step === 'pole') {
    us.note(u, 'breach', why); if (d > 1.5) { us.go(u, { x: p[0] - Math.sin(a) * 1.05, z: p[2] - Math.cos(a) * 1.05, r: .35, why }, {}); if (d < 1.9 && Math.hypot(u.vx, u.vz) < .1 && t - Number(m.from) > 60) u.seat = [p[0], 0, p[2]]; return true; }
    u.seat = null; us.go(u, null); us.root(u); if (Math.abs(wrap(a - u.yaw)) < .25) { m.step = 'grab'; m.from = t; } return true;
  }
  const k = t - Number(m.from); us.root(u); us.note(u, 'breach', `Picking up ${label(b.id)}`); u.pose = CLUBS.grab; u.poseT = Math.min(.99, k / GRAB);
  if (!m.armed && k >= Math.round(GRAB * GRIPS)) take(us, u, b); return true;
}
function take(us: Units, u: Person, b: Body) {
  const m = u.mem; m.armed = us.sim.tick; m.groups = b.col.collisionGroups(); b.held = true; b.shifted = true; b.col.setCollisionGroups(0); b.rb.setGravityScale(0, true);
  us.sim.emit('grab', u.id, `${label(u.id)} picked up ${label(b.id)} for a club`, us.sim.pos(b), { other: b.id, club: 'takes' });
}
/** Lets go of it, wherever it is. Everything that disarms him ends here. */
export function letGo(us: Units, u: Person) {
  const m = u.mem, b = us.sim.body(m.club as string), had = m.armed; m.club = m.armed = null; if (m.step === 'pole' || m.step === 'grab') m.step = null; if (!had || !b || b.gone) return;
  b.held = undefined; b.rb.setGravityScale(1, true); b.col.setCollisionGroups(Number(m.groups)); b.rb.setLinvel({ x: u.vx, y: -.5, z: u.vz }, true); b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
  us.sim.emit('grab', u.id, `${label(u.id)} dropped ${label(b.id)}`, us.sim.pos(b), { other: b.id, club: 'drops' });
}
/** Every tick, whoever's turn it is to think: the club goes where he goes, butt by his right hip and slanting up before him. What the replay shows in his hands is worked out in clubwork.ts. */
export function bears(us: Units, u: Person) {
  const m = u.mem; if (!m.club) return; if (!able(u) || u.state === 'retreat') return letGo(us, u); if (!m.armed) return;
  const S = us.sim, b = S.body(m.club as string); if (!b || b.gone) { m.club = m.armed = null; return; } if (b.fire > .1) return letGo(us, u);
  const s = Math.sin(u.yaw), c = Math.cos(u.yaw), q = qmul(yawQ(u.yaw), axisQ([1, 0, 0], .7)), up = rot(q, [0, 1, 0]), l = b.dims[1] * .3;
  b.rb.setTranslation(v([u.x - c * .5 + s * .6 + up[0] * l, us.feet(u) + 1.5 + up[1] * l, u.z + s * .5 + c * .6 + up[2] * l]), true); b.rb.setRotation(qo(q), true); b.rb.setLinvel({ x: u.vx, y: 0, z: u.vz }, true); b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
}
/** Walking and waiting with it. */
export const shows = (u: Person) => { if (armed(u) && u.pose === ANIM.move) u.poseT = CLUBS.bears; };
