// The forest golem: slow, enormously heavy, and only siege stones, bolts and falling loads really hurt it.
// It commits to one act at a time. The act and its progress travel in the ordinary pose channel, so replays need nothing new.
import { guardApproach } from './duty.ts';
import { isKnight, label, type V3 } from './model.ts';
import { LIMBS, PARTS, armsLeft, isLimb, legsLeft, lost, type Harm, type Limb, type Part } from './wounds.ts';
import type { Body } from './sim.ts';
import type { Person, Units } from './units.ts';
import { COLOSSUS } from './nav.ts';
import { ANIM, HZ } from './tune.ts';
import { add, along, arr, axisQ, clamp, dist, dot, len, mul, qmul, qo, rot, sub, v, yawQ } from './math.ts';
import { isPiece, isRigid } from './sim.ts';
import { chopTime, nearest } from './raiders.ts';
import { flesh, sweep } from './dornak.ts';
import { TOUCH } from './golemLine.ts';
import { PICKS, hold, holds, pick } from './golemGrip.ts';

/** Too heavy for a shove or a fall, and met by the body that is drawn, not by the capsule it walks with. */
export const vast = (u: { type?: string }) => u.type === 'golem' || u.type === 'dornak';
export type Act = 'awaken' | 'strike' | 'quake' | 'stagger' | /** reeling as an arm comes off */ 'torn' | /** a leg goes and it falls */ 'crash' | /** a swipe along the ground from where it lies */ 'grab' | /** without arms */ 'stamp' | 'barge';
/** Length of each act in ticks. The drawn clips stretch to fit. */
export const ACT: Record<Act, number> = { awaken: 240, strike: 150, quake: 276, stagger: 90, torn: 132, crash: 168, grab: 156, stamp: 132, barge: 138 };
/** The part of an act at which the blow arrives. Taken from the clips. */
export const CONTACT = { strike: .57, quake: .52, crash: .4, grab: TOUCH, stamp: .56, barge: .54 };
/** A golem never climbs, shoots or works, so those codes are free for what it does do. */
export const GOLEM_POSE: Record<Act, number> = { awaken: ANIM.work, strike: ANIM.sweep, quake: ANIM.leap, stagger: ANIM.cower, torn: ANIM.pull, crash: ANIM.carry, grab: ANIM.repair, stamp: ANIM.wall, barge: ANIM.water };
/** Ticks from its death to the ground, and to the heap of stone it leaves. */
export const FALLS = 120, CRUMBLES = 300;
const REACH = 3.5, SHOCK = 4.8;
/** What gets through the stone. A thrown stone or a falling log counts in full. */
const SOAK: Record<Harm, number> = { arrow: .15, bolt: .4, cut: .22, spike: .4, burn: .3, blow: 1 };
export const soak = (amount: number, how: Harm) => amount >= 99 ? amount : amount * (how === 'bolt' && amount > 2 ? .7 : SOAK[how]); // a ballista's bolt bites, a crossbow's does not
/** Hit points a moving load costs it. Its own rubble has to be heavy to count. */
export const battered = (o: Body, J: number) => o.kind === 'boulder' || o.kind === 'bolt' ? J / 360 : (J - 700) / 900;

// ---- limbs ----
/** Newton seconds an arm or a leg takes before it comes off. A ballista bolt or a mangonel stone brings about 700 to 950, a catapult stone 2000. */
export const STRENGTH = { arm: 1300, leg: 1300 };
/** Less than this only chips it, however often it lands. */
export const LEAST = 450;
/** The blow that breaks a limb is spent on the limb. It leaves the rest of the golem at least this much. */
export const SPARED = 7;
/** Ticks one arm takes to reach out, plant its fist and drag the body up to it. The body only moves in the second half. */
export const HAUL = 100, PLANT = .42;
/** Pose code while it hauls. The rest of the number runs through two hauls, the right arm first. */
export const CRAWL = ANIM.shield;
/** Moves a haul along and says how fast the body goes at that moment, against its average. */
export function haul(us: Units, u: Person) {
  const t = us.sim.tick, m = u.mem; if (t - Number(m.hauled ?? -99) > 12) m.haul = t; m.hauled = t;
  const c = (t - Number(m.haul)) / HAUL, p = c % 1; u.pose = CRAWL; u.poseT = c / 2 % 1;
  return p < PLANT ? 0 : 2 / (1 - PLANT) * Math.sin((p - PLANT) / (1 - PLANT) * Math.PI) ** 2;
}
/** Middle of a limb as it hangs, from between the feet: out to its side, up and forward. Then how far it leans out. */
export const HANGS = { arm: [1.72, 2.92, -.1, .55], leg: [.85, 1.15, -.25, .28], head: [0, 4.05, .7, 0] } as const;
type Line = { r: number; at: V3[] };
interface Frame { head: Line; body: Line; arm: Line; leg: Line }
/**
 * Where its stone really is, read off the drawn body: lines so thick, through points so far to its left, up and forward from
 * between its feet. The right side mirrors the left. The body it walks with is one narrow capsule, so what flies at it is held against these.
 */
const STAND: Frame = { head: { r: .5, at: [[0, 3.9, .7], [0, 4.2, .7]] }, body: { r: .92, at: [[0, 2.15, -.35], [0, 3.55, -.25]] }, arm: { r: .47, at: [[1.3, 3.55, -.3], [1.78, 2.8, -.5], [1.98, 1.85, .15]] }, leg: { r: .45, at: [[.65, 1.8, -.35], [1.05, 1.2, -.1], [1.15, .42, -.2]] } };
/** Fists over its head, and then in the ground. */
const RAISED: Frame = { ...STAND, arm: { r: .47, at: [[1.3, 3.75, -.4], [1.6, 4.45, -.4], [.95, 5, .2]] } };
const BOWED: Frame = { head: { r: .5, at: [[0, 1.75, 1.6], [0, 2, 1.6]] }, body: { r: .85, at: [[0, 1.65, -.2], [0, 2.4, .7]] }, arm: { r: .47, at: [[1.3, 2.3, .9], [1.55, 1.45, .95], [1, .75, 1.6]] }, leg: STAND.leg };
/** On the ground the arms are out in front, the head between them, and what is left of the legs trails behind. */
const LOW: Frame = { head: { r: .4, at: [[0, .55, 1.35], [0, .7, 1.4]] }, body: { r: .75, at: [[0, .65, -.7], [0, 1.05, .7]] }, arm: { r: .45, at: [[1.3, 1.35, .5], [2.05, 1.2, .75], [2.3, .45, 1.4]] }, leg: { r: .35, at: [[.6, .45, -1.1], [.65, .4, -2.2]] } };
/** The arm that strikes, as it comes through. */
const SWUNG: Line = { r: .47, at: [[1.35, 3.5, -.2], [1.25, 3, .3], [.85, 2.8, 1.25]] };
export const crawls = (u: Person) => u.type === 'golem' && legsLeft(u.wounds) < 2;
/** Down on the ground. It is still upright while it falls. */
export const lies = (u: Person) => crawls(u) && !(u.act?.kind === 'crash' && !u.act.hit);
/** How far people on foot keep from the middle line of one that lies there, so that nobody stands inside the stone, and how near they are to it when their blades reach. */
export const ROOM = 1.4, SKIRT = 1.85;
/** The way from that line to someone, and how long it is. */
export function clear(u: Person, x: number, z: number) {
  const sn = Math.sin(u.yaw), cs = Math.cos(u.yaw), k = clamp((x - u.x) * sn + (z - u.z) * cs, -.8, 1.3), dx = x - u.x - k * sn, dz = z - u.z - k * cs;
  return { x: dx, z: dz, d: Math.hypot(dx, dz) || 1e-3 };
}
/** Every stretch of stone it still has. */
function* stone(u: Person): Generator<[Part, V3, V3, number]> {
  if (u.type === 'dornak') return yield* flesh();
  const k = u.act?.kind, p = u.poseT, F = lies(u) ? LOW : k === 'quake' && p > .1 && p < .75 ? p < .34 ? RAISED : BOWED : STAND, swings = k === 'strike' && p > .32 && p < .66 && (lost(u.wounds, 'armR') ? 'armL' : 'armR');
  for (const part of PARTS) {
    if (lost(u.wounds, part)) continue;
    const { r, at } = part === swings ? SWUNG : part === 'head' || part === 'body' ? F[part] : F[part.startsWith('arm') ? 'arm' : 'leg'], m = part.endsWith('R') ? -1 : 1;
    for (let i = 1; i < at.length; i++) yield [part, [at[i - 1][0] * m, at[i - 1][1], at[i - 1][2]], [at[i][0] * m, at[i][1], at[i][2]], r];
  }
}
/** The part of it nearest to a point. A limb that is gone cannot be hit again. */
export function partAt(us: Units, u: Person, p: V3): Part {
  const q = rot(yawQ(-u.yaw), [p[0] - u.x, p[1] - us.feet(u), p[2] - u.z]); let best: Part = 'body', near = Infinity;
  for (const [part, a, b, r] of stone(u)) { const e = sub(b, a), d = dist(q, add(a, mul(e, clamp(dot(sub(q, a), e) / dot(e, e), 0, 1)))) - r; if (d < near) { near = d; best = part; } }
  return best;
}
/** Where a body has run into it, or comes within `reach` of it: the part, the place, and the way in. */
export function touch(us: Units, u: Person, b: Body, reach = 0) {
  const S = us.sim, turn = yawQ(u.yaw), feet: V3 = [u.x, us.feet(u), u.z]; let hit: { part: Part; at: V3; into: V3 } | null = null, near = reach;
  for (const [part, p, q, r] of stone(u)) {
    const e = sub(q, p), c = b.col.contactShape(new S.R.Capsule(len(e) / 2, r), v(add(feet, rot(turn, mul(add(p, q), .5)))), qo(qmul(turn, along(e))), reach);
    if (c && c.distance < near) { near = c.distance; hit = { part, at: arr(c.point1), into: arr(c.normal1) }; }
  }
  return hit;
}
/** Everything heavy that flies, swings or falls into it this tick: engine shots, boulders, and whatever a trap is built from. Its weight and speed alone decide what that does. */
export function pelted(us: Units, u: Person) {
  const S = us.sim; if (u.state === 'down' || u.b.gone) return; if (u.type === 'dornak') sweep(us, u);
  for (const b of S.bodies) {
    const bolt = b.kind === 'bolt', shot = bolt || b.kind === 'boulder'; if (b.gone || b.parent === u.id || !(shot || isPiece(b) || isRigid(b)) || !b.rb.isMoving()) continue;
    const kg = b.rb.mass(), lin = arr(b.rb.linvel()), spin = arr(b.rb.angvel()), long = Math.max(...b.dims), c = S.pos(b);
    if (kg * (len(lin) + len(spin) * long) < LEAST || Math.hypot(c[0] - u.x, c[2] - u.z) > 3.5 + long || !(shot || S.rigged(b))) continue;
    const t = touch(us, u, b); if (!t) continue;
    if (bolt) { S.engines.throwing.meet(b, u, t); continue; }
    const [x, y, z] = sub(t.at, c), way = add(lin, [spin[1] * z - spin[2] * y, spin[2] * x - spin[0] * z, spin[0] * y - spin[1] * x]), pace = len(way), into = dot(way, t.into); if (into < .9) continue;
    // a glancing touch brings only part of its force
    const force = kg * pace * Math.min(1, 2 * into / pace), harm = battered(b, force), had = lost(u.wounds, t.part);
    if (harm >= .5) us.batter(u, harm, b.id, `Struck by ${label(b.id)}`, 'blow', t.at, way, force, b.id, t.part);
    // it goes on with what the limb left it, or stops dead on the stone and drops
    b.rb.setLinvel(v(!had && lost(u.wounds, t.part) ? mul(lin, Math.max(.3, 1 - 1300 / force)) : sub(lin, mul(t.into, Math.max(0, dot(lin, t.into)) * (shot ? 1.2 : 1)))), true); b.rb.setAngvel(v(mul(spin, .5)), true);
    S.engines.throwing.meet(b, u, t); if (u.hp <= 0) return;
  }
}
/** Wears a limb down by what a blow adds and says whether it gives way. What it takes is the force alone, whatever brought it. */
export function wrench(us: Units, u: Person, part: Part, force: number, more: number, by: string): part is Limb {
  const o = us.sim.body(by), m = u.mem;
  // the wall it is tearing down only chips it, or it would lose its legs to every gate it walks through
  if (u.type !== 'golem' || !isLimb(part) || force < LEAST || lost(u.wounds, part) || o?.parent === u.id || (o && isPiece(o) && !us.sim.rigged(o))) return false;
  m[part] = Number(m[part] ?? 0) + more; return Number(m[part]) >= STRENGTH[part.startsWith('arm') ? 'arm' : 'leg'];
}
/** The limb flies off as one heavy stone, and the golem finds out what it has left. */
export function maim(us: Units, u: Person, limb: Limb, dir: V3, force: number, by: string) {
  const S = us.sim, arm = limb.startsWith('arm'), side = limb.endsWith('L') ? 1 : -1, feet = us.feet(u), sn = Math.sin(u.yaw), cs = Math.cos(u.yaw), falling = u.act?.kind === 'crash' && !u.act.hit, low = !falling && legsLeft(u.wounds) < (arm ? 2 : 1);
  const h = HANGS[arm ? 'arm' : 'leg'], [out, up, fore] = low ? arm ? [1.5, 1, 1] : [.9, .6, -1.4] : [Math.max(1.25, h[0]), h[1], h[2]], mass = arm ? 330 : 420, r = arm ? .4 : .42;
  const at: V3 = [u.x + cs * side * out + sn * fore, feet + up, u.z - sn * side * out + cs * fore], L = Math.hypot(dir[0], dir[2]) || 1, w = clamp(force / mass, 2.4, 6);
  const b = S.make(`limb-${limb}-${u.id}`, u.id, 'boulder', [r, 0, 0], at, qmul(yawQ(u.yaw), axisQ([0, 0, 1], side * h[3])), false, { mass, side: u.side, shape: S.R.ColliderDesc.capsule(.5, r).setMass(mass).setFriction(.8) });
  b.rb.setLinvel(v([dir[0] / L * w + cs * side * 1.6, arm ? 2.6 : 2, dir[2] / L * w - sn * side * 1.6]), true); b.rb.setAngvel(v([dir[2] / L * 3.2, side * 1.2, -dir[0] / L * 3.2]), true); b.rb.setAngularDamping(1.2);
  const name = `${limb.endsWith('L') ? 'left' : 'right'} ${arm ? 'arm' : 'leg'}`; S.emit('part', u.id, `${us.name(u)} lost its ${name}`, at, { other: by, inferred: 'A heavy blow broke the stone' });
  if (u.hp <= 0) return;
  const arms = armsLeft(u.wounds), legs = legsLeft(u.wounds);
  if (arms + legs < 2 || (legs < 2 && !arms)) return us.hurt(u, 99, by, 'Broken to pieces');
  if (u.cap > 0) us.letGo(u);
  u.path = []; u.goal = null; u.plannedAt = -1; u.mem.steady = S.tick + (arm ? ACT.torn : ACT.crash) + 4 * HZ; u.mem.poise = 0;
  if (falling) return us.note(u, 'hesitate', `Falling, its ${name} is gone too`); // it still has to come down
  if (!low) { begin(us, u, arm ? 'torn' : 'crash'); us.note(u, 'hesitate', arm ? `Reeling, its ${name} is gone` : `Falling, its ${name} is gone`); }
  else { u.act = undefined; begin(us, u, 'stagger'); us.note(u, 'hesitate', `Its ${name} is gone`); }
}
/** It lands on whatever stood in front of it. From here on it is a low, long thing, so shots over its back miss. */
function crash(us: Units, u: Person) {
  const C: V3 = [u.x + Math.sin(u.yaw) * 1.4, us.feet(u), u.z + Math.cos(u.yaw) * 1.4];
  shock(us, u, C, 3, 2, 'Crushed under the falling golem'); us.sim.emit('slam', u.id, 'The golem crashed down', C, { power: .7 });
  u.b.col.setHalfHeight(LYING / 2 - u.r); u.b.col.setTranslationWrtParent({ x: 0, y: LYING / 2 - u.hh - u.r, z: 0 });
}
/** Height of what is left standing up from the ground once it crawls. */
const LYING = 2.1;
/** Home crews aim for a limb, and all for the same one: the most cracked, or to begin with one that differs from golem to golem. */
export function flank(u: Person): V3 {
  if (u.type === 'dornak') return [0, .6, 0];
  if (lies(u)) return [0, 0, 0];
  const worn = (l: Limb) => Number(u.mem[l] ?? 0), mine = ['armR', 'legL', 'armL', 'legR'] as Limb[], left = LIMBS.map((_, i) => mine[(u.seed + i) % 4]).filter(l => !lost(u.wounds, l)), l = left.reduce((a, b) => worn(b) > worn(a) ? b : a), [x, y, z] = STAND[l.startsWith('arm') ? 'arm' : 'leg'].at[1];
  return rot(yawQ(u.yaw), [l.endsWith('R') ? -x : x, y - u.hh - u.r, z]);
}
/** Where to aim at someone: the middle of what there is to hit. */
export const heart = (u: Person) => u.type === 'infernalGolem' && u.mem.riders ? u.y + .95 : u.type === 'dornak' ? u.y + .45 : lies(u) ? u.y - u.hh - u.r + LYING / 2 : u.y;

export function begin(us: Units, u: Person, kind: Act, yaw = u.yaw, to = u) {
  u.act = { kind, start: us.sim.tick, yaw, hit: false }; u.mem.job = kind; u.mem.jam = 0;
  if (kind === 'strike' || kind === 'quake') us.sim.exchange({ tick: us.sim.tick, from: u.b.slot, to: to.b.slot, bash: false, result: 'windup', pos: us.at(to) });
}
export function awaken(us: Units, u: Person) { begin(us, u, 'awaken'); us.note(u, 'seek', 'Waking'); }

/** Hard blows close together break its stride. It cannot be kept off balance for good. */
export function rattle(us: Units, u: Person, amount: number) {
  const t = us.sim.tick, m = u.mem, left = Math.max(0, Number(m.poise ?? 0) - (t - Number(m.poiseAt ?? t)) / HZ);
  m.poise = left + amount; m.poiseAt = t;
  if (amount >= 2.5 || left + amount >= 5) stagger(us, u, 'Staggered by heavy blows');
}
export function stagger(us: Units, u: Person, why: string) {
  const t = us.sim.tick; if (u.act && u.act.kind !== 'strike' && u.act.kind !== 'quake' && u.act.kind !== 'grab' && u.act.kind !== 'stamp' && u.act.kind !== 'barge' || t < Number(u.mem.steady ?? 0)) return;
  u.mem.steady = t + ACT.stagger + 4 * HZ; u.mem.poise = 0; if (u.cap > 0) us.letGo(u);
  begin(us, u, 'stagger'); us.note(u, 'hesitate', why);
}

/** Everything standing that its fists could break. Never the bell or its frame. */
const hostileEngine = (b: Body) => !b.gone && b.kind === 'engine' && b.side === 'raid';
export const breakable = (b: Body) => !b.gone && !b.frame && b.side !== 'raid' && (isPiece(b) || isRigid(b) || b.kind === 'building' || b.kind === 'engine');
/** A blow of so many seconds of axe work, less for stone and for a part that others hold up. */
export function smash(us: Units, u: Person, b: Body, force: number, at: V3, push: V3) {
  const S = us.sim, stone = b.kind === 'stone' || b.kind === 'wedge';
  if (b.kind === 'engine') { const e = S.engines.find(b.id); if (e?.alive) S.engines.damage(e, force / 3, u.id, 'Smashed'); return; }
  const held = S.links.reduce((n, l) => n + +(l.a === b || l.b === b), 0), T = S.T;
  const amount = force * (stone ? .33 / T.stoneStrength : 1 / T.woodStrength) / (1 + .12 * Math.min(4, held)) / chopTime(b, 0) * T.chopRate;
  const broke = S.damage(b, amount, u.id, 'Smashed', at);
  if (b.kind === 'building' || (!broke && !isPiece(b))) return;
  for (const o of broke ? [S.body(b.id + 'a'), S.body(b.id + 'b')] : [b]) if (o && !o.gone && o.rb.isDynamic()) {
    const m = Math.min(o.rb.mass(), 160); o.rb.applyImpulseAtPoint({ x: push[0] * m, y: push[1] * m, z: push[2] * m }, { x: at[0], y: at[1], z: at[2] }, true);
  }
}
export function knock(us: Units, u: Person, o: Person, x: number, z: number, speed: number, lift: number, harm: number, how: string, thrown = 'Thrown by the golem') {
  const S = us.sim, heavy = isKnight(o.type) ? .65 : 1;
  o.b.rb.applyImpulse({ x: x * speed * heavy * o.mass, y: lift * heavy * o.mass, z: z * speed * heavy * o.mass }, true);
  if (harm > 0) us.hurt(o, Math.max(1, harm - +(isKnight(o.type))), u.id, how);
  if (o.hp > 0) { us.topple(o, thrown, u.id); o.mem.flung = 1; }
  S.exchange({ tick: S.tick, from: u.b.slot, to: o.b.slot, bash: true, result: 'hit', pos: [o.x, o.y + .2, o.z] });
}
export const standing = (o: Person) => !o.b.gone && !o.mem.ride && !o.mem.hidden && o.hp > 0 && o.state !== 'down' && o.state !== 'fallen' && o.state !== 'recovering';

/** Reach, how far it gets at people if that is further, seconds of axe work, harm, how high it gets, and the height it comes in at. */
interface Swing { reach: number; far?: number; force: number; harm: number; high: number; at: number }
const BOTH: Swing = { reach: REACH, force: 17, harm: 3, high: 3.1, at: 1.3 }, ONE: Swing = { reach: 2.9, force: 10, harm: 2, high: 3.1, at: 1.3 };
const GRAB: Swing = { reach: 2.7, far: 3.3, force: 8, harm: 2, high: 1, at: .7 }, BARGE: Swing = { reach: 2, force: 5, harm: 1, high: 2.6, at: 1.3 };
const swing = (u: Person, kind: Act): Swing => kind === 'grab' ? GRAB : kind === 'barge' ? BARGE : armsLeft(u.wounds) < 2 ? ONE : BOTH;
/** One arm across the front. Everyone and everything in the arc takes it. */
function strike(us: Units, u: Person) {
  const S = us.sim, { yaw, kind, high } = u.act!, w = swing(u, kind), soft = w.force / BOTH.force, x = Math.sin(yaw), z = Math.cos(yaw), feet = us.feet(u), eye: V3 = [u.x, feet + Math.min(2.9, w.high), u.z];
  let got: Person | undefined;
  for (const o of [...us.list]) {
    if (o.side === u.side || !standing(o)) continue;
    const dx = o.x - u.x, dz = o.z - u.z, d = Math.hypot(dx, dz) || 1, up = us.feet(o) - feet;
    if (d > (w.far ?? w.reach) || dx * x + dz * z < .25 * d || up < -.9 || up > w.high || !S.shots.sees(eye, [o.x, o.y + .3, o.z])) continue;
    if (kind === 'grab' && u.mem.mark === o.id && holds(o)) { got = o; continue; } // the hand closes on this one, see golemGrip.ts
    knock(us, u, o, dx / d, dz / d, 3 + 4.5 * soft, 2 + 2.6 * soft, w.harm, 'Struck down by a golem');
  }
  if (got) hold(us, u, got);
  const P: V3 = [u.x + x * .6 * w.reach, feet + (high ?? w.at), u.z + z * .6 * w.reach];
  for (const b of S.bodies.filter(u.side === 'home' ? hostileEngine : breakable)) {
    // the fist comes through at every height from knee to chest
    const at = nearest(S, b, P), d = Math.hypot(at[0] - P[0], Math.max(0, Math.abs(at[1] - P[1]) - Math.min(.9, w.at)), at[2] - P[2]); if (d > 1.5) continue;
    const near = 1 - d / 1.5 * .8; smash(us, u, b, w.force * near, at, [x * 4 * near * soft, near * soft, z * 4 * near * soft]);
  }
  S.emit('slam', u.id, 'The golem struck', P, { power: .4 });
}
/** With no arms left it lifts a foot and brings it down on whoever is close. */
function stamp(us: Units, u: Person) {
  const { yaw } = u.act!, C: V3 = [u.x + Math.sin(yaw), us.feet(u), u.z + Math.cos(yaw)];
  shock(us, u, C, 2.4, 2, 'Stamped on by the golem'); us.sim.emit('slam', u.id, 'The golem stamped', C, { power: .4 });
}
const LANDS: Partial<Record<Act, (us: Units, u: Person) => void>> = { strike, quake, crash, grab: strike, barge: strike, stamp };
/** Both fists into the ground. The shock runs along it, so what stands on it suffers and what is up high only falls when its footing goes. */
function quake(us: Units, u: Person) {
  const S = us.sim, { yaw } = u.act!, feet = us.feet(u), C: V3 = [u.x + Math.sin(yaw) * 2, feet, u.z + Math.cos(yaw) * 2];
  shock(us, u, C, SHOCK, 3, 'Crushed by the golem’s slam');
  for (const b of S.bodies.filter(u.side === 'home' ? hostileEngine : breakable)) {
    const at = nearest(S, b, C), d = Math.hypot(at[0] - C[0], at[2] - C[2]); if (d > SHOCK || at[1] > feet + .7) continue;
    const near = (1 - d / SHOCK) ** 1.3, k = d || 1; smash(us, u, b, 21 * near, at, [(at[0] - C[0]) / k * 4 * near, 2 * near, (at[2] - C[2]) / k * 4 * near]);
  }
  S.realm?.mark(C, 'dent'); S.emit('slam', u.id, 'The golem slammed the ground', C, { power: 1 });
}
function shock(us: Units, u: Person, C: V3, radius: number, harm: number, how: string) {
  for (const o of [...us.list]) {
    if (o === u || vast(o) || !standing(o) || Math.abs(us.feet(o) - C[1]) > .6) continue;
    const dx = o.x - C[0], dz = o.z - C[2], d = Math.hypot(dx, dz) || 1, near = 1 - d / radius; if (near <= 0) continue;
    const foe = o.side !== u.side; if (!foe && near < .4) continue; // its own side only suffers up close, and only a tumble
    knock(us, u, o, dx / d, dz / d, 2.2 + 5.5 * near, 2.4 + 2.6 * near, foe ? Math.ceil(harm * near) : 0, how);
  }
}

export function golemBrain(us: Units, u: Person) {
  const S = us.sim, t = S.tick, a = u.act;
  if (a) {
    const p = (t - a.start) / (ACT[a.kind] * (a.kind === 'strike' ? (1 + (u.grip - 1) * .4) * (armsLeft(u.wounds) < 2 ? 1.15 : 1) : 1));
    if (p >= 1) { u.act = undefined; u.mem.job = ''; u.pose = 0; u.next = t; u.plannedAt = -1; u.path = []; return; }
    us.root(u); u.pose = GOLEM_POSE[a.kind]; u.poseT = p; if (a.kind === 'grab' && t - a.start === Math.round(PICKS * ACT.grab)) pick(us, u);
    if (!a.hit && LANDS[a.kind] && p >= CONTACT[a.kind as keyof typeof CONTACT]) { a.hit = true; LANDS[a.kind]!(us, u); }
    return;
  }
  if (u.state === 'capture') return;
  if (Number(u.mem.hauled ?? -9) < t - 1) { u.pose = 0; u.poseT = 0; } /* else it is mid haul */ if ((t + u.i) % 6) return;
  const feet = us.feet(u), arms = armsLeft(u.wounds), low = crawls(u), blow: Act = low ? 'grab' : arms ? 'strike' : 'barge', w = swing(u, blow), eye: V3 = [u.x, feet + Math.min(2.9, w.high), u.z], ready = arms > 1 && !low && t >= Number(u.mem.quakeAt ?? 0);
  const aim = (x: number, z: number) => Math.atan2(x - u.x, z - u.z);
  const slam = (yaw: number, why: string) => { u.mem.quakeAt = t + 14 * HZ; begin(us, u, 'quake', yaw); us.note(u, 'fight', why); };
  const foes = us.list.filter(o => o.side !== u.side && standing(o) && Math.hypot(o.x - u.x, o.z - u.z) < 4.4 && us.feet(o) - feet > -.9 && us.feet(o) - feet < w.high && S.shots.sees(eye, [o.x, o.y + .3, o.z]));
  if (foes.length) {
    const low = foes.filter(o => us.feet(o) - feet < .6), f = foes.reduce((a, b) => Math.hypot(a.x - u.x, a.z - u.z) <= Math.hypot(b.x - u.x, b.z - u.z) ? a : b);
    if (ready && low.length >= 3) return slam(aim(low.reduce((s, o) => s + o.x, 0) / low.length, low.reduce((s, o) => s + o.z, 0) / low.length), 'Raising both fists');
    if (Math.hypot(f.x - u.x, f.z - u.z) < (w === BOTH ? 2.9 : (w.far ?? w.reach) - .2)) { const foot = blow === 'barge' && us.feet(f) - feet < .6; begin(us, u, foot ? 'stamp' : blow, aim(f.x, f.z), f); return us.note(u, 'fight', foot ? `Stamping on ${us.name(f)}` : `Swinging at ${us.name(f)}`); }
  }
  if (u.side === 'home') {
    const e = S.bodies.find(b => hostileEngine(b) && dist(nearest(S, b, eye), eye) < w.reach - .1);
    if (e) { const p = S.pos(e); begin(us, u, blow, aim(p[0], p[2])); return us.note(u, 'fight', 'Smashing ' + label(e.id)); }
    return guardApproach(us, u, 1.65);
  }
  // whatever hangs low enough to shut its way it can also reach, beams over its head as well
  const touch = (b: Body, r: number) => { const q = nearest(S, b, [u.x, feet + w.at, u.z]); return q[1] - feet < COLOSSUS && Math.hypot(q[0] - u.x, q[2] - u.z) < r ? q : null; };
  const hit = (b: Body, q: V3) => {
    const many = S.bodies.filter(o => breakable(o) && isPiece(o) && dist(S.pos(o), q) < 3).length;
    if (ready && many >= 5) return slam(aim(q[0], q[2]), `Bringing its fists down by ${label(b.id)}`);
    begin(us, u, blow, aim(q[0], q[2])); if (q[1] - feet > w.high - .5) u.act!.high = q[1] - feet; us.note(u, 'breach', `${blow === 'barge' ? 'Shouldering' : blow === 'grab' ? 'Clawing at' : 'Smashing'} ${label(b.id)}`);
  };
  for (const b of S.bodies) if ((b.kind === 'engine' || b.kind === 'building') && breakable(b)) { const q = touch(b, 2.6); if (q) return hit(b, q); }
  if (us.war.reach(u)) {
    if (Number(u.mem.jam ?? 0) > 1) { const b = S.bodies.find(b => breakable(b) && touch(b, 1.6)); if (b) return hit(b, touch(b, 1.6)!); }
    if (u.mem.job !== 'go') { u.mem.job = 'go'; us.go(u, null); u.state = 'wait'; u.reason = ''; }
    return;
  }
  const was = u.mem.job === 'breach' ? S.body(u.mem.piece as string) : undefined, q = was && touch(was, 2.4); if (was && q) return hit(was, q);
  if (was && t < Number(u.mem.look ?? 0)) return; u.mem.look = t + 60;
  const n = S.nav, B = us.objective(u), memo = new Map<string, number>();
  const through = (id: string) => { let k = memo.get(id); if (k === undefined) { const b = S.body(id); memo.set(id, k = !b || !breakable(b) ? Infinity : b.kind === 'engine' ? 8 : 2 + chopTime(b) * (b.kind === 'stone' || b.kind === 'wedge' ? 2 : 1)); } return k; };
  const r = n.path(u.x, u.z, B[0], B[2], 1.6, u.size, u.seed, { through }), b = r.ok && r.breach.length ? S.body(r.breach[0]) : undefined;
  if (!b) return us.war.muster(u, 'Looking for a way through');
  const i = r.cells.findIndex(c => n.blocked[u.size][c] || n.height[c] > feet + .6), c = r.cells[Math.max(0, i - 1)], near = touch(b, 2.4);
  if (near) return hit(b, near);
  u.mem.job = 'breach'; u.mem.piece = b.id; us.go(u, { x: n.x(c), z: n.z(c), r: .2, why: `Going for ${label(b.id)}` }, { through }); us.note(u, 'breach', `Making for ${label(b.id)}`);
}

/** Runs while it lies dead: the ground shakes when it lands, and in the end only stone is left. */
export function collapse(us: Units, u: Person) {
  const S = us.sim, t = S.tick - u.since, x = Math.sin(u.yaw), z = Math.cos(u.yaw), feet = us.feet(u);
  if (t === FALLS) { const C: V3 = [u.x + x * 1.6, feet, u.z + z * 1.6]; shock(us, u, C, 2.8, 2, 'Crushed under the falling golem'); S.emit('slam', u.id, 'The golem crashed down', C, { power: .7 }); }
  if (t !== CRUMBLES) return;
  S.later(() => {
    S.remove(u.b); S.emit('slam', u.id, 'Only stone is left', [u.x + x, feet, u.z + z], { power: .45 });
    // ponytail: at most three heaps' worth of stone, fewer pieces once the yard is crowded
    const mass = [700, 500, 450, 350, 250, 150].slice(0, S.bodies.filter(b => !b.gone).length > 500 ? 3 : 6);
    mass.forEach((m, k) => {
      const f = [.9, 2, -.1, 1.5, 2.6, .5][k], s = [0, .55, .6, -.75, -.4, -.7][k];
      const b = S.boulder([u.x + x * f + z * s, feet + .5 - k * .04, u.z + z * f - x * s], [z * s, 0, -x * s], m, 'raid', u.id); b.rb.setAngularDamping(4);
    });
  });
}
