// What a crawling golem does with whoever its hand closes on: it has him from the touch until it throws him. He goes along the very line
// the hand is drawn on, see golemLine.ts. Who carries whom is kept the way it is in air.ts.
import { isKnight, type V3 } from './model.ts';
import { HZ } from './tune.ts';
import { add, axisQ, qa, qinv, qmul, qo, rot, sub, v, yawQ } from './math.ts';
import { ACT, vast } from './golem.ts';
import { FLUNG, TOUCH, astray, ease, hangs } from './golemLine.ts';
import { flyer, letDown, seize } from './air.ts';
import { land } from './irregulars.ts';
import { hulk } from './roster.ts';
import { lost } from './wounds.ts';
import type { Person, Units } from './units.ts';

/** How far along the act it settles which of them it goes for. */
export const PICKS = .4;
/** Which arm it grabs with: 1 for the left. */
const arm = (u: Person) => lost(u.wounds, 'armR') ? 1 : -1;
const near = (us: Units, u: Person, p: V3): V3 => { const [x, y, z] = rot(yawQ(-u.act!.yaw), sub(p, [u.x, us.feet(u), u.z])); return [arm(u) * x, y, z]; };
const there = (us: Units, u: Person, p: V3): V3 => add([u.x, us.feet(u), u.z], rot(yawQ(u.act!.yaw), [arm(u) * p[0], p[1], p[2]]));
/** Whoever stands nearest to where the hand will come round. The drawing picks by the same rule (`prey` in painter.ts), or the hand would close on somebody else. */
export function pick(us: Units, u: Person) {
  const x = u.x + Math.sin(u.act!.yaw) * 2.2, z = u.z + Math.cos(u.act!.yaw) * 2.2; let best = 1.7; u.mem.mark = null;
  for (const o of us.list) { const d = Math.hypot(o.x - x, o.z - z); if (d < best && o.side !== u.side && !o.b.animal && !o.b.gone && o.state !== 'down') { best = d; u.mem.mark = o.id; } }
}
/** One stone hand holds a man, in armour or not. Nothing larger, nothing with four legs or wings. */
export const holds = (o: Person) => !o.b.animal && !vast(o) && !hulk(o.type) && !flyer(o) && o.size < 2;

/** The hand closes on him. */
export function hold(us: Units, u: Person, o: Person) {
  const [x, y, z] = sub(near(us, u, us.at(o)), hangs(TOUCH)); seize(us, u, o); Object.assign(u.mem, { offX: x, offY: y, offZ: z });
  const q = qmul(qinv(yawQ(u.act!.yaw)), yawQ(o.yaw)); o.mem.facing = 2 * Math.atan2(q[1], q[3]); o.pose = o.poseT = 0;
  us.note(o, 'hesitate', 'In the golem’s hand'); us.sim.exchange({ tick: us.sim.tick, from: u.b.slot, to: o.b.slot, bash: true, result: 'hit', pos: [o.x, o.y + .2, o.z] });
}
/** Every tick, before anything moves: he goes where the hand goes, kicking, and out of it at the end of the arm. */
export function carry(us: Units, u: Person, o: Person) {
  const S = us.sim, a = u.act; if (a?.kind !== 'grab') return letDown(us, o, 'The golem lost its grip');
  const p = (S.tick - a.start) / ACT.grab, m = arm(u), k = astray(p), h = hangs(Math.min(p, FLUNG)), was = us.at(o);
  if (p >= FLUNG) return fling(us, u, o);
  const to = there(us, u, [h[0] + k * Number(u.mem.offX), h[1] + k * Number(u.mem.offY), h[2] + k * Number(u.mem.offZ)]); to[1] = Math.max(to[1], S.floor(to[0], to[2], to[1] - o.hh - o.r + .3) + o.hh + o.r);
  // something solid in the way knocks him out of its hand
  if (S.w.intersectionWithShape(v(to), { x: 0, y: 0, z: 0, w: 1 }, new S.R.Ball(o.r * .8), undefined, undefined, o.b.col, undefined, c => { const b = S.bodyOf(c); return !!b && !['unit', 'trap', 'bolt', 'ladder', 'engine'].includes(b.kind); })) return letDown(us, o, 'Knocked out of the golem’s hand');
  // held he kicks and pushes, and is tipped back by the whip of the arm
  const s = (p - TOUCH) * ACT.grab / HZ, on = ease(s, 0, .12), lean = axisQ([1, 0, 0], .36 * on), sway = axisQ([0, 0, 1], -m * (.3 * on * (1 - ease(p, FLUNG - .054, FLUNG)) + .1 * on * Math.sin(s * 19))), whip = ease(p, FLUNG - .092, FLUNG + .015), over = axisQ([.36, 0, -m * .933], .95 * whip), turn = axisQ([0, 1, 0], m * 1.2 * ease(p, FLUNG - .06, FLUNG + .077));
  const q = [yawQ(a.yaw), over, sway, lean, turn, yawQ(Number(o.mem.facing))].reduce(qmul), rb = o.b.rb;
  rb.setLinvel(v([(to[0] - was[0]) * HZ, (to[1] - was[1]) * HZ, (to[2] - was[2]) * HZ]), true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true); rb.setRotation(qo(q), true);
}
/** Across and away, the way the hand is going. */
function fling(us: Units, u: Person, o: Person) {
  const heavy = isKnight(o.type) ? .85 : 1, q = qa(o.b.rb.rotation()), w = rot(yawQ(u.act!.yaw), [-arm(u) * 5, 0, 2.7]);
  u.mem.prey = null; o.mem.caught = null; land(us, o); o.mem.high = us.feet(o); o.mem.drop = us.sim.tick;
  us.hurt(o, 2 - +(isKnight(o.type)), u.id, 'Thrown by the golem', 'blow'); if (o.hp > 0) { us.topple(o, 'Thrown by the golem', u.id); o.mem.flung = 1; }
  o.b.rb.setRotation(qo(q), true); o.b.rb.setLinvel(v([w[0] * heavy, 2.6 * heavy, w[2] * heavy]), true); o.b.rb.setAngvel(v(rot(yawQ(u.act!.yaw), [.9, 0, arm(u) * -2.2])), true);
}
