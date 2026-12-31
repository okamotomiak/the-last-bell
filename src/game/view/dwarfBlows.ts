// How a dwarf fights on foot with somebody a head and a half taller, on top of his own clips. Those were made without anybody in front of him: his axes end at his boots, and he looks at the ground.
// Here he looks up at the other one, keeps his axes up between them, steps in and strikes where the other one is: at the belly, the hip or the ribs, on the shield, or against the blade that stops him.
// Everything comes from the two as recorded at this moment, see duels.ts, so a jump in the replay shows the same as playing up to there.
import * as T from 'three';
import type { Exchange } from '../../sim/tune.ts';
import type { Duel } from './duels.ts';

export const DWARF = new Set(['vanguard', 'demolitionist', 'mountainMage']);
/** A body on its joints: how far each has turned from the sculpt, where it is, where the sculpt has it, and what it hangs on. */
export interface Limbs { q: T.Quaternion[]; at: T.Vector3[]; rest: T.Vector3[]; parents: number[]; id: Record<string, number> }
/** One blow: how far along it is, how much of it shows, and which hands it is struck with. back: one from the other side. */
export interface Blow { p: number; w: number; hands: 'R' | 'L' | 'RL'; back: boolean; /** another number, another place to aim at */ which: number; /** what comes of it, once the recording has got that far, and how high it cuts something off if it does */ ends?: Exchange['result']; cleave?: number; /** where the skin of somebody big or low is that it goes for, in his own space, see bigFoes.ts */ aim?: T.Vector3 }
const { abs, min, max, sin, cos, atan2, sqrt, PI } = Math, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const vec = () => new T.Vector3(), X = new T.Vector3(1, 0, 0), a = vec(), b = vec(), c = vec(), d0 = vec(), pole = vec(), side = vec(), goal = vec(), wrist = vec(), haft = vec(), edge = vec(), off = vec(), by = new T.Quaternion(), rel = new T.Quaternion(), axe = new T.Quaternion(), hand = new T.Quaternion(), still = new T.Quaternion(), arc = new T.Quaternion(), M = new T.Matrix4(), N = new T.Matrix4();
const BOARDS = new Set(['footman', 'shield', 'guard']), BLADES = new Set(['orc', 'axeman', 'captain', 'knight', 'blackKnight']);
/** How high the eyes of the other one are, and the middle of the body. Whoever is not here is a man. */
const TALL: Record<string, [number, number]> = { dog: [.6, .42], warg: [.95, .7], zombear: [1.7, 1], troll: [2.5, 1.05], siegeGiant: [3.2, 1.1], golem: [3, 1.1], orc: [1.75, 1.04], shield: [1.6, 1] };
/** On an axe of his, as seen from the fist that holds it on the right: along the handle, the way the edge looks, and the middle of the edge. */
const ALONG = new T.Vector3(-.1, 0, .995), KEEN = new T.Vector3(-.5, -.86, -.05), BIT = new T.Vector3(-.07, -.13, .18);

/** Turns a joint and all that hangs on it. */
export function sway(l: Limbs, from: number, w: T.Quaternion) { const on: boolean[] = []; for (let i = from; i < l.q.length; i++) if (i === from || on[l.parents[i]]) { on[i] = true; l.q[i].premultiply(w); } }
/** Puts every joint where its parent has it. */
export function place(l: Limbs) { for (let i = 0; i < l.at.length; i++) { const p = l.parents[i]; if (p >= 0) l.at[i].copy(l.rest[i]).sub(l.rest[p]).applyQuaternion(l.q[p]).add(l.at[p]); } }
/** Bends an arm or a leg so that its end comes to `to`, or as near as it is long. The elbow stays on the side it was on. turn: which way the hand or the boot is held then, without it as the arm has it. elbow: which side it goes to, if it is not to stay. */
export function bends(l: Limbs, upper: number, mid: number, end: number, to: T.Vector3, turn: T.Quaternion | undefined, w: number, round = false, elbow?: T.Vector3) {
  if (w < .002) return; const { at, rest, q } = l, A = rest[mid].distanceTo(rest[upper]), B = rest[end].distanceTo(rest[mid]), S = at[upper]; if (turn) hand.copy(q[end]).slerp(turn, w);
  goal.copy(at[end]).lerp(to, w); if (round) { /* round the shoulder and not through it, where the arm would flip over */ b.subVectors(at[end], S); c.subVectors(to, S); const l = b.length(), m = c.length(); by.setFromUnitVectors(b.divideScalar(l || 1), c.divideScalar(m || 1)); goal.copy(b).applyQuaternion(arc.identity().slerp(by, w)).multiplyScalar(l + (m - l) * w).add(S); }
  a.subVectors(goal, S); const D = clamp(a.length(), abs(A - B) + .04, (A + B) * .997); a.normalize(); const along = (A * A - B * B + D * D) / (2 * D), out = sqrt(max(0, A * A - along * along));
  pole.subVectors(at[mid], S); if (upper === l.id.thighL || upper === l.id.thighR) side.set(0, .1, 1); else side.copy(ELBOWS[rest[end].x > 0 ? 1 : 0]); pole.addScaledVector(side, .07 * w); /* an arm that is all but straight does not know which side its elbow is on, and would flip over */ pole.addScaledVector(a, -pole.dot(a)); if (pole.lengthSq() < 1e-6) pole.set(0, -1, 0).addScaledVector(a, a.y); pole.normalize(); if (elbow) { pole.lerp(elbow, w); pole.addScaledVector(a, -pole.dot(a)).normalize(); }
  b.copy(a).multiplyScalar(along).addScaledVector(pole, out).normalize(); c.subVectors(at[mid], S).normalize(); goal.copy(S).addScaledVector(a, D); sway(l, upper, by.setFromUnitVectors(c, b)); place(l);
  b.subVectors(goal, at[mid]).normalize(); c.subVectors(at[end], at[mid]).normalize(); sway(l, mid, by.setFromUnitVectors(c, b)); if (turn) sway(l, end, by.copy(q[end]).invert().premultiply(hand)); place(l);
}
/** Which way an axe is held whose handle points along `haft` and whose edge looks along `edge`. */
function held(right: boolean) { const s = right ? 1 : -1, frame = (m: T.Matrix4, h: T.Vector3, e: T.Vector3) => { a.copy(h).normalize(); b.copy(e).addScaledVector(a, -e.dot(a)).normalize(); return m.makeBasis(a, b, c.crossVectors(a, b)); };
  frame(M, haft, edge); frame(N, off.copy(ALONG).setX(ALONG.x * s), d0.copy(KEEN).setX(KEEN.x * s)); return axe.setFromRotationMatrix(M.multiply(N.transpose())); }
/** Brings the fist to where its axe, held along `haft` and `edge`, has the middle of its edge at `bit`, or the fist itself to `bit`. */
function brings(l: Limbs, right: boolean, bit: T.Vector3, w: number, fist = false, round = false, elbow?: T.Vector3) {
  if (w < .002) return; const s = right ? 'R' : 'L', h = l.id['hand' + s], x = l.id['axe' + s], one = l.parents[x] === h; if (x === undefined) fist = true; /* a mage strikes with his fists */ held(right); if (one) rel.copy(l.q[h]).invert().multiply(l.q[x]).invert(); else rel.identity(); still.copy(axe).multiply(rel); wrist.copy(bit);
  if (!fist) { wrist.sub(off.copy(BIT).setX(BIT.x * (right ? 1 : -1)).applyQuaternion(axe)); if (one) wrist.sub(off.subVectors(l.rest[x], l.rest[h]).applyQuaternion(still)); }
  bends(l, l.id['upper' + s], l.id['fore' + s], h, wrist, one ? still : undefined /* a fist */, w, round, elbow);
}

/** Where his right and his left elbow are while the fists are up: out, down and back. */
const ELBOWS = [new T.Vector3(-.45, -.55, -.7).normalize(), new T.Vector3(.45, -.55, -.7).normalize()] as const, fist = vec();
const spot = vec(), way = vec(), feet = [vec(), vec()], soles = [new T.Quaternion(), new T.Quaternion()], S = vec();
/** Whether a shield or a blade stops it. Each blow keeps its own end, also while the next one begins. */
const stops = (d: Duel, o: Blow) => o.aim ? false : o.ends ? o.ends === 'block' || o.ends === 'parry' : BOARDS.has(d.foe) || BLADES.has(d.foe);
/** Where the edge meets the other one, in his own space, he faces along +z. */
function mark(d: Duel, o: Blow, out: T.Vector3) {
  const r = o.ends, stopped = stops(d, o), half = d.gap / 2, middle = TALL[d.foe]?.[1] ?? .97, level = TALL[d.foe] && d.foe !== 'orc' && d.foe !== 'shield' ? 0 : clamp(d.height * 2 - .19, -.5, .5);
  if (o.aim) return r === 'evade' ? out.copy(o.aim).setZ(o.aim.z - .27) : out.copy(o.aim);
  if (stopped) { const board = BOARDS.has(d.foe) && r !== 'parry'; return out.set(board ? -.1 : 0, (board ? .98 : 1.2) + level * .5, half + .02); } // a shield is on the other one's left arm, a handle or a blade is held across the chest, higher up
  return out.set(0, (o.cleave ? clamp(o.cleave, .45, 1.5) : middle + (d.foe === 'dog' ? 0 : [0, -.18, .12][o.which % 3])) + (o.cleave ? 0 : level), d.gap - (r === 'evade' ? .42 : .15));
}
/** How much of whom he fights is no man but a beast or a giant, how far up he looks to see its eyes, in radians, and how far he takes his axes apart for jaws that come at him. */
export interface Big { by: number; up: number; opens: number }
/** Changes the pose his clips have him in. all: how much of a fight on foot it is at all. stands: 1 while he does not go anywhere. One axe: a demolitionist's left hand is a fist. loose: how far a blow has just made him let go of his guard. */
export function fights(l: Limbs, d: Duel, all: number, blows: readonly Blow[], stands: number, single: boolean, time: number, seed: number, big: Big, loose = 0) {
  if (all < .002) return; const { q, at, id } = l, near = all * d.ready; place(l);
  // How far he is into the part of a blow in which the axes are at the other one, and how much of any blow there is.
  let lands = 0, busy = 0, steps = 0;
  const at55 = (o: Blow) => seg(o.p, o.aim ? .31 : .36, o.aim ? .54 : .53) * (1 - (stops(d, o) ? seg(o.p, .66, .92) : seg(o.p, .62, .86)));
  for (const o of blows) { const w = o.w * all; lands += at55(o) * w; busy += (seg(o.p, 0, .16) * (1 - seg(o.p, .84, 1))) * w; }
  const waits = max(0, near - busy) * (1 - loose), comes = d.incoming && !d.bite ? d.comes?.result === 'hit' ? .3 * d.guard : d.guard : 0, dodges = d.incoming && d.comes?.result === 'evade' ? d.reaction * all : 0;
  // Boots where they are, before the body moves over them.
  for (const [k, s] of ['R', 'L'].entries()) { feet[k].copy(at[id['foot' + s]]); soles[k].copy(q[id['foot' + s]]); }
  // Trunk: upright enough to reach, instead of bent to the ground. Out of the way of a blow it goes back and down.
  { const lean = atan2(at[id.neck].z - at[0].z, at[id.neck].y - at[0].y); sway(l, id.spine, by.setFromAxisAngle(X, lands * .85 * (.2 - lean) + .1 * waits * (1 - comes) - .34 * dodges)); }
  let sink = .025 * waits + .05 * comes * waits + .07 * dodges; at[0].y -= sink; at[0].z -= .06 * dodges; place(l);
  for (const o of blows) {
    const w = o.w * all; if (w < .002 || o.p < .24) continue; mark(d, o, spot); const right = o.hands !== 'L'; S.copy(at[id[right ? 'upperR' : 'upperL']]);
    // Whatever his arm and his axe do not reach he goes himself.
    const far = spot.z - .24 - S.z - sqrt(max(.02, .15 - (spot.y - .08 - S.y) ** 2 - (S.x * .55) ** 2)), step = clamp(far, -.06, o.aim ? .5 : .36) * stands * w, lead = o.hands === 'RL' || right !== !!o.back ? 1 : 0, goes = seg(o.p, .24, .52) * (1 - seg(o.p, .7, .97)), lifts = sin(PI * clamp((o.p - .24) / .26, 0, 1)) + sin(PI * clamp((o.p - .72) / .24, 0, 1));
    at[0].z += step * goes; at[0].y -= .16 * max(0, step) * goes; feet[lead].z += 1.5 * step * goes; feet[lead].y += .1 * min(w, abs(step) / .12) * lifts; steps += abs(step); place(l);
  }
  if (sink > .001 || steps) for (const [k, s] of ['R', 'L'].entries()) bends(l, id['thigh' + s], id['shin' + s], id['foot' + s], feet[k], soles[k], 1);
  // Eyes on the other one's face, whatever the trunk does: part of it from the neck, the rest from the head.
  { const eye = (TALL[d.foe]?.[0] ?? 1.62), man = clamp(atan2(eye - 1.22, max(.6, d.gap)), -.6, .75), up = man + (big.up - man) * big.by, w = (.62 + .3 * big.by) * near; for (const [j, part] of [['neck', .55], ['head', 1]] as const) { a.set(0, 0, 1).applyQuaternion(q[id.head]); b.set(0, sin(up), cos(up)); by.setFromUnitVectors(a, b); const turn = 2 * Math.acos(min(1, abs(by.w))), k = part * w * min(1, .75 / max(.01, turn)); sway(l, id[j], still.identity().slerp(by, k)); } place(l); }
  // The free arm of the one with a single axe: while he strikes, the fist is held close before that shoulder with the elbow behind it, out of the way of the axe.
  if (single && busy > .002) bends(l, id.upperL, id.foreL, id.handL, fist.copy(at[id.upperL]).add(off.set(.05, -.2 + .05 * min(1, lands), .19)), undefined, min(1, busy) * .9, false, ELBOWS[1]);
  // Between blows: both axes up before the chest, one ahead of the other, never quite still. With a blow on its way they go up crossed before his face.
  if (waits > .002) for (const right of [true, false]) {
    const s = right ? -1 : 1, t = time * (1.9 + .3 * seed) + seed * 20 + (right ? 0 : 2), front = (right ? seed < .5 : seed >= .5) ? 1 : 0, k = comes * (1 - big.opens), o = big.opens;
    spot.set(s * (.25 - .15 * k + .2 * o) + .02 * sin(t * .7), .78 + .07 * front + .22 * k + .14 * o + .02 * sin(t), .3 + .07 * front + .05 * k - .12 * o + .02 * cos(t * .8)); haft.set(-s * (.2 + .45 * k - .55 * o), .75 + .1 * k + .15 * o, .62 - .4 * k - .3 * o + .08 * sin(t * .9)); edge.set(-s * .1, -.6, .75);
    if (single) spot.add(off.set(right ? .02 : -.05, right ? .1 : .12, right ? .02 : -.02)); /* one axe has to do for two: higher, and the fist before his beard */
    brings(l, right, spot, waits * .9, true, false, single ? right ? ELBOWS[0] : ELBOWS[1] : undefined);
  }
  // The blow itself: it comes in from where the clip has the axe drawn back, bites or is stopped at 55%, and goes on through or springs back.
  for (const o of blows) { const w = at55(o) * o.w * all, met = stops(d, o); if (w < .002) continue; for (const h of o.hands) {
    const right = h === 'R', s = (right ? 1 : -1) * (o.back ? -1 : 1); mark(d, o, spot); way.set(.62 * s, -.5, .2); if (o.hands === 'RL') spot.x -= .09 * s;
    const late = 1 - seg(o.p, .4, .55), on = seg(o.p, .56, .7); spot.addScaledVector(way, -.42 * late + (met ? -.3 * on : (o.aim ? .1 /* it sticks in a hide as thick as that */ : .34) * on)); if (o.ends === 'evade') spot.addScaledVector(way, .2 * on);
    haft.set(-.3 * s, .6 - (met ? 0 : (o.aim ? .2 : .7) * on), .78); edge.set(.55 * s, -.55, .63 - .3 * late); brings(l, right, spot, w, false, !!o.aim);
  } }
}
