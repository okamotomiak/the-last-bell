// A siege giant with a pole in its hands. Any loose timber long enough will do: a post, a beam, a brace or the longer half of one. The log
// stays the same body all the while, so it can burn, be told apart in the replay, and lies where he dropped it.
import { label, type V3 } from './model.ts';
import { ANIM, HZ, SAMPLE } from './tune.ts';
import { add, axisQ, clamp, dot, mul, qmul, qo, rot, v, wrap, yawQ } from './math.ts';
import type { Body } from './sim.ts';
import { clear, mown } from './fantasy.ts';
import { able, type Person, type Units } from './units.ts';

/** What the recording shows him doing. The codes are free ones that mean something else on other people. He walks as anybody does, further on in the act while his hands are full. */
export const CLUBS = { grab: ANIM.crank, smash: ANIM.sweep, breach: ANIM.pull, sweep: ANIM.repair, pound: ANIM.leap, bears: .5 } as const;
/** Ticks to pick one up, how much of that has gone when it leaves the ground, and ticks between blows with it and without. */
export const GRAB = 84, GRIPS = .42, SMASH = 104, POUND = 78;
/** Ticks for a pull that will tear a post out of the ground, and from when it comes until he has it on his shoulder. */
export const HEAVES = 284, UPROOTS = 220;
/** How far off he sees one, how long it must be and may be, in metres, and how heavy, in kg. */
const SEES = 13, LONG = [1.3, 5], HEAVY = 480;
export const armed = (u: Person) => u.type === 'siegeGiant' && !!u.mem.armed;
/** One stroke of an axe at timber, in ticks: out of the cut, up over the head and down again. An axeman and an orc put three quick blows' worth into it. */
export const HEW = 168;
/** How high up a standing post it goes in. What is left of the post is still low enough to step over, see STEP in nav.ts. */
export const CUT = .4;
/** How far his blows reach a wall: from how far off he stands to how high up, and where he likes to stand. Others get what suits an axe. */
export const reach = (u: Person) => u.type === 'infernalGolem' || u.type === 'pitLord' || u.type === 'troll' || armed(u) ? { out: 2.15, up: 3.6, at: 2, hits: 2.38 } : u.type === 'siegeGiant' ? { out: 1.7, up: 3.2, at: 1.25, hits: 1.9 } : null;

/** Fraction of the shaft behind his grip. The replay uses the same lever arm. */
export const clubButt = (length: number) => clamp(1 - 2.2 / length, .15, .5);

/** Held timber has no contact solver. Resolve the blow once, at the same
 * contact frame that hurts the target. A sweep meets the whole group at once. */
export function clubImpact(us: Units, u: Person, blow: 'wall' | 'smash' | 'sweep', mass: number, hit: V3, velocity: V3 = [0, 0, 0]) {
  const S = us.sim, b = S.body(u.mem.club as string);
  if (!armed(u) || !b?.held || b.gone || mass <= 0) return;
  const [radius, length] = b.dims, arm = length * (1 - clubButt(length)), centre = arm - length / 2;
  // Cylinder inertia about the hand, converted to effective mass at the tip.
  const inertia = b.rb.mass() * (length ** 2 / 12 + radius ** 2 / 4 + centre ** 2);
  const tipMass = inertia / (arm * arm);
  const yaw = Math.atan2(hit[0] - u.x, hit[2] - u.z);
  const down = blow === 'wall' ? Math.asin(clamp((us.feet(u) + 2 - hit[1]) / arm, 0, .8)) : blow === 'smash' ? .62 : .16;
  // A wall arrests the swing before the shaft points straight ahead.
  const gap = Math.hypot(hit[0] - u.x, hit[2] - u.z);
  const turn = blow === 'wall' ? -Math.acos(clamp((gap - .66) / (arm * Math.cos(down)), .3, 1)) : 0;
  const q = qmul(yawQ(yaw + turn), axisQ([1, 0, 0], Math.PI / 2 + down)), along = rot(q, [0, 1, 0]);
  const across = blow !== 'smash', tangent = rot(q, across ? [1, 0, 0] : [0, 0, 1]);
  // Mean angular speed over the last windup interval in clubwork.ts:
  // a steep overhead arc, a level sweep, or a shorter turn into a wall.
  const arcRate = blow === 'smash' ? 1.97 / .08 : blow === 'sweep' ? 1.25 / .07 : 1.2 / .07;
  const omega = arcRate * HZ / Number(u.mem.every ?? SMASH);
  const speed = Math.max(0, omega * arm + dot(tangent, [u.vx, 0, u.vz]) - dot(tangent, velocity));
  const impulse = speed / (1 / tipMass + 1 / mass);
  // Compare the bending impulse at the hand to a stock post struck two
  // metres out. The section modulus of a round shaft scales with r cubed.
  const limit = S.T.splitLog * S.T.woodStrength * (radius / .2) ** 3 * (1 - .8 * b.wear);
  const load = impulse * arm / (2 * limit);
  b.load = Math.max(b.load, load);
  if (load <= 1) {
    if (load > .45) b.wear = Math.max(b.wear, Math.min(.9, b.wear + .12 * load));
    return;
  }

  // The body normally rides at his hip. Put it on the swing before splitting
  // so both loose ends inherit the motion at contact, not his walking speed.
  const middle = add(hit, mul(along, -length / 2));
  b.rb.setTranslation(v(middle), true); b.rb.setRotation(qo(q), true);
  letGo(us, u);
  const remaining = Math.max(0, omega - impulse * arm / inertia);
  b.rb.setLinvel(v(add([u.vx, 0, u.vz], mul(tangent, remaining * centre))), true);
  b.rb.setAngvel(v(rot(q, across ? [0, 0, -remaining] : [remaining, 0, 0])), true);
  const tear = add(add(middle, mul(along, .3 * arm - centre)), mul(tangent, radius));
  S.split(b, tear, u.id, impulse, 'Bent under the impact of the swing');
}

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
  const S = us.sim, t = S.tick, m = u.mem;
  if (m.step === 'uproot') {
    const k = t - Number(m.from); if (!m.armed || k >= UPROOTS) { m.step = null; return false; }
    m.job = 'own'; u.face = null; us.go(u, null); us.root(u); us.note(u, 'breach', `Tearing out ${label(m.club as string)}`); u.pose = ANIM.uproot; u.poseT = k / UPROOTS; return true;
  }
  if (m.step !== 'pole' && m.step !== 'grab') return false;
  const b = S.body(m.club as string), give = () => { m.club = m.step = null; m.scour = t + 60; u.seat = null; return false; }; if (m.step === 'grab' && t - Number(m.from) >= GRAB) { m.step = null; return false; } if (!b || (!m.armed && !lies(us, b)) || t - Number(m.from) > 900) return give();
  const p = S.pos(b), d = Math.hypot(p[0] - u.x, p[2] - u.z), a = Math.atan2(p[0] - u.x, p[2] - u.z), why = `Going for ${label(b.id)}`; m.job = 'own'; u.face = m.armed ? null : p;
  if (m.step === 'pole') {
    us.note(u, 'breach', why); if (d > 1.5) { us.go(u, { x: p[0] - Math.sin(a) * 1.05, z: p[2] - Math.cos(a) * 1.05, r: .35, why }, {}); if (d < 1.9 && Math.hypot(u.vx, u.vz) < .1 && t - Number(m.from) > 60) u.seat = [p[0], 0, p[2]]; return true; }
    u.seat = null; us.go(u, null); us.root(u); if (Math.abs(wrap(a - u.yaw)) < .25) { m.step = 'grab'; m.from = t; } return true;
  }
  const k = t - Number(m.from); us.root(u); us.note(u, 'breach', `Picking up ${label(b.id)}`); u.pose = CLUBS.grab; u.poseT = Math.min(.99, k / GRAB);
  if (!m.armed && k >= Math.round(GRAB * GRIPS)) take(us, u, b); return true;
}
/** A standing post that he can keep in his hands once the last rope gives. */
export function upright(us: Units, u: Person, b: Body) {
  const S = us.sim; if (u.type !== 'siegeGiant' || u.mem.club || u.mem.stone || b.kind !== 'log' || b.gone || b.frame || b.held || us.war.clearing.has(b) || b.fire > .1 || b.dims[1] < LONG[0] || b.dims[1] > LONG[1] || b.rb.mass() > HEAVY || S.rigged(b)) return false;
  const p = S.pos(b); return Math.abs(rot(S.rotation(b), [0, 1, 0])[1]) > .9 && Math.abs(p[1] - b.dims[1] / 2 - us.feet(u)) < .35;
}
/** It comes out of the ground, and he has it. */
export function uproots(us: Units, u: Person, b: Body) { const m = u.mem; m.club = b.id; take(us, u, b, true); m.step = 'uproot'; m.from = us.sim.tick; m.job = 'own'; u.seat = null; }
function take(us: Units, u: Person, b: Body, torn = false) {
  const m = u.mem; m.armed = us.sim.tick; m.groups = b.col.collisionGroups(); b.held = true; b.shifted = true; b.col.setCollisionGroups(0); b.rb.setGravityScale(0, true);
  us.sim.emit('grab', u.id, `${label(u.id)} ${torn ? `tore ${label(b.id)} out of the ground` : `picked up ${label(b.id)}`} for a club`, us.sim.pos(b), { other: b.id, club: 'takes', ...(torn && { uproots: true as const, power: b.dims[1], wide: b.dims[0] }) });
}
/** Lets go of it, wherever it is. Everything that disarms him ends here. */
export function letGo(us: Units, u: Person) {
  const m = u.mem, b = us.sim.body(m.club as string), had = m.armed; m.club = m.armed = null; if (m.step === 'pole' || m.step === 'grab' || m.step === 'uproot') m.step = null; if (!had || !b || b.gone) return;
  b.held = undefined; b.rb.setGravityScale(1, true); b.col.setCollisionGroups(Number(m.groups)); b.rb.setLinvel({ x: u.vx, y: -.5, z: u.vz }, true); b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
  us.sim.emit('grab', u.id, `${label(u.id)} dropped ${label(b.id)}`, us.sim.pos(b), { other: b.id, club: 'drops' });
}
// A full stop at the bell. Kneel, lay the pole lengthwise beside the
// right foot, open the fingers, then stand up again before taking the rope.
export const LOWER = HZ, RELEASE = Math.round(LOWER * 2 / 3);
export function restClub(radius: number) {
  return { side: -1.03 - radius, high: radius + .085, ahead: .47 };
}
export function lowerClub(us: Units, u: Person, k: number) {
  const S = us.sim, m = u.mem;
  if (k < RELEASE - SAMPLE || k > RELEASE) return;
  // The first free pose interpolates from the preceding recorded sample.
  // Park it by the hand for that sample so it never jumps back up to his shoulder.
  const b = S.body(m.club as string);
  if (b && !b.gone) {
    const [radius, length] = b.dims;
    const { side, high, ahead } = restClub(radius);
    const yaw = yawQ(u.yaw), behind = length * (.5 - clubButt(length));
    const centre = add([u.x, us.feet(u), u.z], rot(yaw, [side, high, ahead - behind]));
    b.rb.setTranslation(v(centre), true);
    b.rb.setRotation(qo(qmul(yaw, axisQ([1, 0, 0], -Math.PI / 2))), true);
  }
  if (k === RELEASE) letGo(us, u);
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
