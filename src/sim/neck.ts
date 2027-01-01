// A dwarven vanguard on the back of something huge. He comes down behind its neck, hooks on, and hacks at it with one axe and then the other, while it
// reaches back for him over its shoulders and every so often rears up to throw him off. When he is through, the head comes off, or a Pit Lord goes down with his still on.
// The whole struggle runs on one clock that starts as he hooks on, so that the battle and the drawing (view/riding.ts) always agree on where it is.
import { label, type V3 } from './model.ts';
import { add, clamp, hash, rot, wrap, yawQ } from './math.ts';
import { letGo } from './clubs.ts';
import { unhand } from './irregulars.ts';
import { begin, HANGS, lies, vast } from './golem.ts';
import { lost } from './wounds.ts';
import { able, type Person, type Units } from './units.ts';
import { bowed, failure, grips, restrained } from './takedown.ts';

/** Ticks of one round: it paws at him while he hacks, then it heaves. In each round both axes come down once, at `chops`, and `heave` is when it lets go of him or not. */
export const ROUND = { all: 110, chops: [20, 54], rears: 70, heave: 92 } as const;
/** What there is to do for each of them: blows until the head is off, the harm of each, how often a heave gets rid of him, and where he hangs, in metres: his middle above its feet and behind its own. */
export const NECK: Readonly<Partial<Record<string, { blows: number; harm: number; off: number; up: number; back: number; /** how far it turns in a round, in radians */ turn: number }>>> = {
  troll: { blows: 6, harm: .8, off: .2, up: 2.55, back: .75, turn: 1.1 }, siegeGiant: { blows: 8, harm: .8, off: .22, up: 3, back: .85, turn: .9 }, golem: { blows: 12, harm: 1.4, off: .2, up: 4.1, back: 1.4, turn: .5 },
  // his horns and his collar are in the way of the axes, and he is strong enough to shake a dwarf off now and then. The Infernal Golem has a belfry on its back instead, so nobody gets at its neck
  pitLord: { blows: 8, harm: 1, off: .24, up: 2.3, back: .8, turn: 1 },
};
/** How often he goes for the neck and not for a limb. A neck he has begun on he always goes back to. */
export const GOES = .6;
const E = (x: number) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
/** How far round it has turned after so many ticks with him on its back, in parts of `turn`. It goes one way or the other, and swings on as it heaves. */
export function turned(n: number, seed: number) {
  let sum = 0; for (let r = 0; r * ROUND.all < n; r++) { const k = n - r * ROUND.all, way = hash(seed, r) < .5 ? -1 : 1; sum += way * (.55 * E((k - 14) / 50) + .45 * E((k - 74) / 22)); }
  return sum;
}
/** Where he hangs on it. */
export function nape(us: Units, o: Person): V3 { const n = NECK[o.type]!; return add([o.x, us.feet(o) + n.up - bowed(o, us.sim.tick) * .45, o.z], rot(yawQ(o.yaw), [0, 0, -n.back])); }
/** Whether he can get at its neck at all: it stands, and nobody else is up there. */
export const bare = (us: Units, u: Person, o: Person) => !!NECK[o.type] && able(o) && !lies(o) && !us.packs.busy(o) && !us.list.some(x => x !== u && x.type === 'vanguard' && able(x) && x.mem.at === o.id && (x.mem.latch || x.mem.step === 'cling'));

/** He has it by the neck. */
export function latch(us: Units, u: Person, o: Person) {
  const S = us.sim; o.mem.climber = null; o.mem.rider = u.id; o.mem.rode = S.tick; o.mem.set = o.yaw; o.mem.neckTurn = null; if (o.engine) us.quit(o); if (o.cap > 0) us.letGo(o); us.duels.quit(us, o); if (o.type === 'siegeGiant') { letGo(us, o); unhand(us, o); }
  if (vast(o)) begin(us, o, 'stagger'); else { o.path = []; o.goal = null; }
  S.emit('latch', u.id, `${label(u.id)} hooked on to the back of ${us.name(o)}`, us.at(u), { other: o.id });
}
/** It is rid of him, whichever way. */
export function unlatch(us: Units, u: Person, o: Person | undefined, how: 'thrown' | 'done' | 'clear') {
  if (o?.mem.rider === u.id) rid(us, o); us.sim.emit('unlatch', u.id, `${label(u.id)} ${how === 'thrown' ? 'was thrown off' : 'jumped off'}`, us.at(u), { ...(o && { other: o.id }), inferred: how });
}
/** It has its hands free again, and goes back to what it was about. */
function rid(us: Units, o: Person) { o.mem.rider = null; if (!able(o)) return; o.plannedAt = -1; o.next = us.sim.tick; if (o.state === 'hesitate') { o.state = 'wait'; o.reason = ''; } if (!vast(o)) o.mem.job = ''; }
/** In the middle of a blow, which it carries through. */
export const striking = (us: Units, o: Person) => !!o.sweep || !!o.act && us.sim.tick - o.act.start < 80;
/** He has got hold of it and climbs round to its neck: it stops in its tracks and lets go of whatever it was about. */
export function grabbed(us: Units, u: Person, o: Person) { o.mem.climber = u.id; o.mem.calm = null; if (o.engine) us.quit(o); if (o.cap > 0) us.letGo(o); us.duels.quit(us, o); }
function climbed(us: Units, o: Person): boolean {
  const u = us.find(o.mem.climber as string); if (!u || !able(u) || u.mem.step !== 'scale' || u.mem.at !== o.id) { o.mem.climber = null; if (!o.mem.rider) rid(us, o); return false; }
  us.root(o); o.goal = o.face = null; o.path = []; us.note(o, 'hesitate', `${us.name(u)} is climbing on it`); if (striking(us, o)) return false; if (!o.mem.calm) { o.mem.calm = 1; us.sim.emit('grab', u.id, `${label(u.id)} got hold of ${us.name(o)}`, us.at(u), { other: o.id }); } o.act = undefined; if (!vast(o)) o.pose = o.poseT = 0; return true;
}
/** Everything it can do with him up there: turn on the spot and try to get at him. True while that keeps it busy. */
export function ridden(us: Units, o: Person): boolean {
  if (o.mem.climber && !o.mem.rider) return climbed(us, o); if (!o.mem.rider) return restrained(us, o); const u = us.find(o.mem.rider as string); if (!u || !able(u) || u.mem.step !== 'cling' || u.mem.at !== o.id) { rid(us, o); return false; }
  const n = us.sim.tick - Number(o.mem.rode); us.root(o); o.goal = o.face = null; o.path = []; o.sweep = undefined; us.note(o, 'hesitate', `Trying to get ${us.name(u)} off its back`);
  const turn = NECK[o.type]!.turn / (1 + 2 * grips(o, u));
  // Keep the angle already travelled when a line breaks mid-heave.
  const previous = Number(o.mem.neckTurn ?? turn);
  if (previous !== turn) o.mem.set = Number(o.mem.set) + (previous - turn) * turned(Math.max(0, n - 1), o.b.slot);
  o.mem.neckTurn = turn;
  o.yaw = wrap(Number(o.mem.set) + turned(n, o.b.slot) * turn);
  if (o.act && us.sim.tick - o.act.start < 80) return false; o.act = undefined; o.pose = o.poseT = 0; return true;
}
/** One axe goes into the neck. True when the head is off. */
export function chop(us: Units, u: Person, o: Person): boolean {
  const S = us.sim, n = NECK[o.type]!, done = o.mem.neck = Number(o.mem.neck ?? 0) + 1, f = rot(yawQ(o.yaw), [0, 0, 1]), at = add(us.at(u), [f[0] * .5, .5, f[2] * .5]);
  S.emit('chop', u.id, `${label(u.id)} hacked at the neck of ${us.name(o)}`, at, { other: o.id });
  if (done < n.blows && o.hp > n.harm * 1.5) { us.hurt(o, n.harm, u.id, `Hacked in the neck by ${label(u.id)}`, 'cut', 'head', f); return !able(o); }
  behead(us, u, o, f); return true;
}
/** Nothing lives without one. A golem's is a boulder of its own once it is off. */
function behead(us: Units, u: Person, o: Person, f: V3) {
  const S = us.sim, stone = o.type === 'golem'; o.hp = Math.min(o.hp, 1); us.hurt(o, 98, u.id, `${o.type === 'pitLord' ? 'Felled from behind' : 'Beheaded'} by ${label(u.id)}`, 'cut', 'head', f); if (!stone) return;
  const [out, up, fore] = HANGS.head, at = add([o.x, us.feet(o) + up, o.z], rot(yawQ(o.yaw), [out, 0, fore])), s = hash(o.b.slot, S.tick) < .5 ? -1 : 1, w = rot(yawQ(o.yaw), [s * 1.3, 0, 1.9]);
  const b = S.make(`limb-head-${o.id}`, o.id, 'boulder', [.5, 0, 0], at, yawQ(o.yaw), false, { mass: 260, side: o.side, shape: S.R.ColliderDesc.ball(.5).setMass(260).setFriction(.8) });
  b.rb.setLinvel({ x: w[0], y: 1.6, z: w[2] }, true); b.rb.setAngvel({ x: w[2] * 1.3, y: 0, z: -w[0] * 1.3 }, true); b.rb.setAngularDamping(.9); S.emit('part', o.id, `${us.name(o)} lost its head`, at, { other: u.id, inferred: 'An axe went through its neck' });
}
/** Whether a heave throws him. One that has lost an arm has a harder time of it. */
export const throws = (us: Units, u: Person, o: Person) => us.sim.rand(us.sim.tick, u.i + 227) < failure(NECK[o.type]!.off * (lost(o.wounds, 'armL') || lost(o.wounds, 'armR') ? .5 : 1), grips(o, u));
