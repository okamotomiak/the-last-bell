// What the forest golem does with its hands. No clip has keys for the fingers: how far each joint is bent follows from what the golem is
// doing and how far through it is, so any moment can be drawn from cold. The hands themselves are made by scripts/golem-hands.mjs.
import * as T from 'three';
import { ACT, CONTACT, CRAWL, PLANT, type Act } from '../../sim/golem.ts';
import { HZ } from '../../sim/tune.ts';

/** How far the three joints of a finger and the two of the thumb are bent, in radians from straight, and how far the fingers are spread. */
export type Grip = readonly [number, number, number, number, number, number];
/** As the model was built. */
export const REST: Grip = [.42, .5, .4, .25, .3, 0];
const LOOSE: Grip = [.3, .55, .45, .2, .35, 0], FIST: Grip = [1.5, 1.6, .85, .95, .75, 0], WIDE: Grip = [-.12, .28, .3, -.3, .05, .17], CLAW: Grip = [.1, .75, .7, -.15, .35, .13],
  /** down on the ground it leans on the middle joints of its fingers, the way a gorilla does */ KNUCKLES: Grip = [.3, 1.6, 1.1, .45, .6, .03], /** round the trunk of a man */ HOLD: Grip = [.72, .85, .7, .55, .75, .04], SLACK: Grip = [.35, .7, .5, .3, .4, .03];
const FINGERS = ['Index', 'Middle', 'Ring'] as const, SIDES = ['L', 'R'] as const, N = 6;
/** The bones of a hand, and what each bends about on the right hand. */
export const BEND = new T.Vector3(0, .5026, .8645), THUMB = new T.Vector3(.3244, .9421, .0852), SPREAD = new T.Vector3(1, 0, 0);
export const HAND = [...FINGERS.flatMap(f => [1, 2, 3].map(i => f + i)), 'Thumb1', 'Thumb2'];

const smooth = T.MathUtils.smoothstep, Q = new T.Quaternion(), A = new T.Vector3();
type Keys = readonly (readonly [number, Grip])[];
/** The hand that does it and the other one, each from pose to pose: how far through the act, and how the hand is by then. */
const MOVES: Partial<Record<Act, readonly [Keys, Keys]>> = (() => {
  const c = CONTACT, both = (k: Keys) => [k, k] as const;
  return {
    awaken: both([[0, SLACK], [.3, SLACK], [.46, WIDE], [.62, FIST], [.8, FIST], [1, LOOSE]]),
    strike: [[[0, LOOSE], [.2, CLAW], [.36, CLAW], [.48, FIST], [.72, FIST], [1, LOOSE]], [[0, LOOSE], [.3, FIST], [.75, FIST], [1, LOOSE]]],
    quake: both([[0, LOOSE], [.18, WIDE], [.36, KNUCKLES], [.74, KNUCKLES], [1, LOOSE]]),
    stagger: both([[0, LOOSE], [.14, WIDE], [.5, CLAW], [1, LOOSE]]),
    torn: both([[0, LOOSE], [.08, WIDE], [.4, CLAW], [.66, FIST], [1, LOOSE]]),
    crash: both([[0, LOOSE], [.06, WIDE], [.24, WIDE], [.34, KNUCKLES], [.62, KNUCKLES], [.7, CLAW], [.8, KNUCKLES], [1, KNUCKLES]]),
    // it opens as it is drawn back, comes round him open, shuts on him and opens again to let him go
    grab: [[[0, KNUCKLES], [.12, CLAW], [.3, WIDE], [c.grab - .035, WIDE], [c.grab + .035, HOLD], [.7, HOLD], [.755, WIDE], [.86, CLAW], [.95, KNUCKLES], [1, KNUCKLES]], [[0, KNUCKLES], [1, KNUCKLES]]],
  };
})();
/** Hauling: the fist that swings out ahead opens on the way and closes as it comes down. */
const REACH: Keys = [[0, KNUCKLES], [.25, SLACK], [.65, CLAW], [1, KNUCKLES]];
function along(keys: Keys, u: number, out: Float32Array, at: number) {
  let i = 1; while (i < keys.length - 1 && u > keys[i][0]) i++; const [a, p] = keys[i - 1], [b, q] = keys[i], w = smooth(u, a, b); for (let k = 0; k < N; k++) out[at + k] = p[k] + (q[k] - p[k]) * w;
}
const HANDS = new Float32Array(2 * N), WAS = new Float32Array(2 * N), DEAD = new Float32Array(2 * N);
export interface Handed { kind?: Act; u: number; /** the arm that does it */ lead: 'L' | 'R'; /** its bent code while it hauls itself along */ aux: number; one: boolean; low: boolean; seconds: number }
/** Both hands at one moment, the left one first. */
function hands(o: Handed, out: Float32Array) {
  const move = o.kind && MOVES[o.kind], base = o.low ? KNUCKLES : LOOSE;
  for (const [i, s] of SIDES.entries()) {
    if (move) along(move[s === o.lead ? 0 : 1], o.u, out, i * N);
    else if (o.low && Math.floor(o.aux + 1e-3) === CRAWL) { const c = Math.max(0, o.aux - CRAWL) * 2, n = Math.floor(c), swings = o.one || s === (n % 2 ? 'L' : 'R'); along(REACH, swings ? Math.min(1, (c - n) / PLANT) : 1, out, i * N); }
    else out.set(base, i * N);
    if (!o.low && !move) { const w = .06 * Math.sin(o.seconds * 1.1 + i * 1.9); for (let k = 0; k < 3; k++) out[i * N + k] += w; } // they are never quite still
  }
}
/** Half as thick as a finger, and how far its weight presses it into the earth. The tips are this far beyond the last joints. Metres of the model. */
const THICK = .095, SUNK = .03, TIPS = [.145, .125, .13, .175], AHEAD = new T.Vector3(-.03, -.86, .5).normalize(), LEAN = [.09, 0, -.1];
/** The hands of one golem. */
export class Hands {
  private bones: T.Bone[][]; private set = new Float32Array(2 * N); private tips: T.Vector3[][];
  constructor(root: T.Object3D) { this.bones = SIDES.map(s => HAND.map(n => root.getObjectByName(s + n) as T.Bone));
    // where each finger ends, as seen from its last bone in the pose it was built in
    this.tips = SIDES.map((_, i) => TIPS.map((len, f) => { const v = f < 3 ? AHEAD.clone().addScaledVector(BEND, LEAN[f]).normalize().applyAxisAngle(BEND, REST[0] + REST[1] + REST[2]) : AHEAD.clone().multiplyScalar(.62).addScaledVector(BEND, .72).addScaledVector(A.set(1, 0, 0).addScaledVector(AHEAD, -AHEAD.x).normalize(), .3).normalize().applyAxisAngle(THUMB, REST[3] + REST[4]); v.multiplyScalar(len - THICK * .7); if (!i) v.x *= -1; return v; }));
  }
  /** `before` is what it was doing just ahead of this act, `fell` for how long it has been dead. */
  pose(o: Handed, before?: Handed, fell?: number) {
    hands(o, HANDS); const age = o.kind ? o.u * ACT[o.kind] / HZ : 9;
    if (before && age < .25) { hands(before, WAS); const w = smooth(age, 0, .25); for (let i = 0; i < HANDS.length; i++) HANDS[i] = WAS[i] + (HANDS[i] - WAS[i]) * w; }
    if (fell !== undefined) { if (before) hands(before, HANDS); const w = smooth(fell, .1, 1.1); DEAD.set(SLACK); DEAD.set(SLACK, N); for (let i = 0; i < HANDS.length; i++) HANDS[i] += (DEAD[i] - HANDS[i]) * w; }
    this.set.set(HANDS); SIDES.forEach((_, i) => this.bend(i, 0));
  }
  /** Bends the joints of one hand as they are set, or some of the way to a fist. */
  private bend(i: number, shut: number) {
    const hand = this.bones[i], s = i ? 1 : -1, by = (k: number) => this.set[i * N + k] + (Math.max(this.set[i * N + k], FIST[k]) - this.set[i * N + k]) * shut, turn = (b: T.Bone, axis: T.Vector3, a: number) => b.quaternion.setFromAxisAngle(A.set(axis.x, axis.y * s, axis.z * s), a);
    for (let f = 0; f < 3; f++) {
      const lag = 1 + (f - 1) * .07; // the outer finger shuts a little ahead of the others
      for (let k = 0; k < 3; k++) turn(hand[f * 3 + k], BEND, by(k) * lag - REST[k]);
      hand[f * 3].quaternion.premultiply(Q.setFromAxisAngle(SPREAD, (f - 1) * this.set[i * N + 5]));
    }
    for (let k = 0; k < 2; k++) turn(hand[9 + k], THUMB, by(3 + k) - REST[3 + k]);
  }
  /** Nothing of a hand goes into the ground: what would is bent further, until the stone rests on it. Called once the arms are where they will be. */
  settle(floor: number, scale: number) {
    this.bones.forEach((hand, i) => {
      const wrist = hand[0].parent!; wrist.updateWorldMatrix(true, false); if (A.setFromMatrixPosition(wrist.matrixWorld).y - floor > 1.1 * scale) return;
      const deep = () => { let y = Infinity; wrist.updateWorldMatrix(false, true); for (const b of hand) y = Math.min(y, A.setFromMatrixPosition(b.matrixWorld).y); this.tips[i].forEach((t, f) => { y = Math.min(y, A.copy(t).applyMatrix4(hand[f < 3 ? f * 3 + 2 : 10].matrixWorld).y); }); return y - floor < (THICK - SUNK) * scale; };
      if (!deep()) return; let a = 0, b = 1; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; this.bend(i, m); if (deep()) a = m; else b = m; } this.bend(i, b);
    });
  }
}
