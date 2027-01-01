// The warg's body: its own clips for standing, howling, barking, stalking, walking, trotting, galloping and leaping, with what warg.ts makes it do laid on top:
// where the trunk goes as it lunges, hauls, limps or falls, where the paws are set down and where the teeth close. scripts/pack-clips.mjs packs the clips.
import * as T from 'three';
import { Clips, type Clipped } from './clips.ts';

const { clamp, smoothstep: seg } = T.MathUtils;
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1), V = () => new T.Vector3(), Q = () => new T.Quaternion();
/** How far back of its clips it stands, so that its middle is where the battle has it. */
const BACK = .07;
/** Each gait, how many strides its clip runs through, where in a stride the clip starts, and metres to a stride. In all of them the left hind paw lands first. */
const GAITS = [['Stalk', 2, 0, .83], ['Walk', 2, 0, 1.42], ['Trot', 4, .5, 1.58], ['Gallop', 4, 0, 2.84]] as const;
/** How much of each gait at a speed. */
const shares = (v: number) => { const w = seg(v, .65, 1.05), t = seg(v, 1.75, 2.15), g = seg(v, 2.8, 3.3); return [1 - w, w * (1 - t), t * (1 - g), g]; };
/** It runs slower here than its gallop is made for, and takes shorter leaps rather than floating through long ones. */
const lengths = (v: number) => [GAITS[0][3], GAITS[1][3], GAITS[2][3], clamp(.55 + .36 * v, 1.6, GAITS[3][3])];
/** Metres it covers with a stride at a speed. */
export const wargStride = (v: number) => { const l = lengths(v); return shares(v).reduce((a, w, i) => a + w * l[i], 0); };

/** What warg.ts asks of it, all seen from the ground it stands on. The paws go right fore, left fore, right hind, left hind. */
export interface Ask {
  /** strides so far */ phase: number; speed: number; time: number; seed: number;
  /** through a leap, 0 to 1, or -1 */ leap: number;
  /** nothing to do but wait for a way in */ waits: boolean;
  /** 1 for a beast that no longer breathes */ dead: number;
  /** how the trunk is moved from where it would be */ trunk: T.Matrix4;
  /** each paw: how much higher and further forward, and how far its toes hang */ paws: Float64Array; /** and how much further to its left */ aside: Float64Array; /** a dead beast's legs bend along its body only, 0 to 1 */ slack: number;
  /** the head: nose down, to its left, over to its side */ nod: number; look: number; tilt: number;
  gape: number; /** 1 while it has something in its mouth, or is about to: its breathing no longer moves the jaw */ grasp: number;
  /** how far its head has gone to `at`, and which way it holds it there */ reach: number; at: T.Vector3; hold: T.Quaternion; thick: boolean; /** how far its neck gives, in metres: less once it leans back on what it holds */ neck: number;
  /** on fire: its tail whipped to its left, and drawn in under it */ lash: number; tuck: number;
}
export const newAsk = (): Ask => ({ phase: 0, speed: 0, time: 0, seed: 0, leap: -1, waits: false, dead: 0, trunk: new T.Matrix4(), paws: new Float64Array(12), aside: new Float64Array(4), slack: 0, nod: 0, look: 0, tilt: 0, gape: 0, grasp: 0, reach: 0, at: V(), hold: Q(), thick: true, neck: .56, lash: 0, tuck: 0 });
/** What it does while it waits, once in so many seconds. */
const TURN = 11;
/** Its voice while it waits, if it barks or howls just now: which, and how far through. No two of a pack are at it together for long. */
export function voice(time: number, seed: number): ['Howl' | 'Bark', number] | undefined {
  const t = time / TURN + seed * 7.3, n = Math.floor(t), s = (t - n) * TURN, howl = Math.abs(Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453) % 1 < .5, long = howl ? 6 : 2.16;
  return s < long ? [howl ? 'Howl' : 'Bark', s / long] : undefined;
}

const LEGS = [['shoulder_R', 'elbow_R', 'wrist_R', 'paw_R'], ['shoulder_L', 'elbow_L', 'wrist_L', 'paw_L'], ['hip_R', 'stifle_R', 'hock_R', 'hindpaw_R'], ['hip_L', 'stifle_L', 'hock_L', 'hindpaw_L']];
const a = V(), b = V(), c = V(), d = V(), n = V(), r = Q(), r2 = Q(), base = V(), was = V(), size = V(), lay = Q(), by = V();
const TAIL = [['tail1', .55], ['tail2', .35], ['tail3', .3], ['tail4', .25]] as const;
export class WargRig extends Clips {
  private slide: number[]; private legs: number[][]; private under: boolean[][]; private skull: number[]; private home: T.Vector3[];
  /** Its head as the sculpt has it is turned a little to one side. */
  private straight: T.Quaternion; private teeth: T.Vector3; /** How its jaw lies in its head with the mouth shut. */ private closed: T.Quaternion;
  readonly paw = LEGS.map(V); /** Between its teeth, and how its head is held. */ readonly bite = V(); readonly head = Q();
  constructor(b: Clipped) {
    super(b); const { id, rest, parents } = this; this.slide = ['body', 'scapula_L', 'scapula_R', 'hips'].map(j => id[j]); this.legs = LEGS.map(l => l.map(j => id[j]));
    const below = (j: number) => parents.map((_, i) => { for (let k = i; k >= 0; k = parents[k]) if (k === j) return true; return false; });
    this.under = this.legs.map(l => below(l[0])); this.skull = below(id.head).flatMap((on, i) => on ? [i] : []);
    const m = rest[id.muzzle].clone().sub(rest[id.head]); this.straight = Q().setFromAxisAngle(Y, -Math.atan2(m.x, m.z)); this.teeth = rest[id.bite].clone().sub(rest[id.head]).applyQuaternion(this.straight); this.teeth.x = 0;
    this.clear(); this.add('Stand', 0, 1); this.place(); this.home = this.legs.map(l => this.at[l[3]].clone()); this.closed = this.q[id.head].clone().invert().multiply(this.q[id.jaw]);
  }
  private place() {
    const { at, q, rest, parents, slide, move } = this; for (const x of q) x.normalize();
    for (let i = 0; i < at.length; i++) { const p = parents[i], s = slide.indexOf(i); at[i].copy(rest[i]); if (s === 0) { at[i].x += move[0]; at[i].y += move[1]; at[i].z += move[2] - BACK; } else if (p >= 0) { at[i].sub(rest[p]); if (s > 0) { at[i].x += move[s * 3]; at[i].y += move[s * 3 + 1]; at[i].z += move[s * 3 + 2]; } at[i].applyQuaternion(q[p]).add(at[p]); } }
  }
  /** Bends one leg so that its paw comes to `to`, the foot itself held as it was. */
  private step(l: number, to: T.Vector3, foot: T.Quaternion, toes: number, slack = 0) {
    const { at, q, rest } = this, [i, j, k, p] = this.legs[l]; r.setFromAxisAngle(X, toes).multiply(foot); lay.copy(q[k]).invert().premultiply(r);
    const wrist = c.copy(rest[p]).sub(rest[k]).applyQuaternion(r).negate().add(to), l1 = rest[i].distanceTo(rest[j]), l2 = rest[j].distanceTo(rest[k]), A = at[i], far = clamp(a.copy(wrist).sub(A).length(), Math.abs(l1 - l2) + .02, (l1 + l2) * .999); a.normalize();
    n.copy(at[j]).sub(A); n.addScaledVector(a, -n.dot(a)); if (n.lengthSq() < 1e-6) n.set(0, 0, l < 2 ? -1 : 1); n.normalize(); if (slack) { n.lerp(by.set(0, 0, l < 2 ? -1 : 1), slack); n.addScaledVector(a, -n.dot(a)).normalize(); }
    const x = (far * far + l1 * l1 - l2 * l2) / 2 / far; b.copy(A).addScaledVector(a, x).addScaledVector(n, Math.sqrt(Math.max(0, l1 * l1 - x * x))); d.copy(A).addScaledVector(a, far);
    r.setFromUnitVectors(was.copy(at[j]).sub(A).normalize(), by.copy(b).sub(A).normalize()); r2.setFromUnitVectors(was.copy(at[k]).sub(at[j]).normalize(), by.copy(d).sub(b).normalize());
    const e = this.parents; for (let m = i; m < at.length; m++) if (this.under[l][m]) { if (m === i) q[m].premultiply(r); else if (m === j || (e[m] === i && m !== k)) q[m].premultiply(r2); else q[m].premultiply(lay); at[m].copy(m === i ? A : by.copy(rest[m]).sub(rest[e[m]]).applyQuaternion(q[e[m]]).add(at[e[m]])); }
  }
  /** Poses it. Afterwards `at` and `q` have every joint, from the ground it stands on. */
  act(s: Ask) {
    this.clear(); const { at, q, id, legs, home } = this, leap = s.leap >= 0 ? 1 : 0, go = leap ? 0 : seg(s.speed, .06, .4) * (1 - s.dead), still = 1 - go - leap, w = shares(s.speed), l = lengths(s.speed), said = s.waits && still > .02 ? voice(s.time, s.seed) : undefined;
    const say = said ? still * seg(said[1], 0, .08) * (1 - seg(said[1], .92, 1)) : 0; this.add('Stand', (1 - s.dead) * (s.time / 6 + s.seed), still - say); if (said) this.add(said[0], said[1], say);
    // Off with the hind legs, stretched out through the air, down on the forepaws.
    if (leap) { const down = seg(s.leap, .45, .95); this.add('Leap_Bite', (10.5 + 5.5 * seg(s.leap, 0, .6)) / 45, 1 - down); this.add('Leap_Bite', (25 + 3 * s.leap) / 45, down); this.move[1] *= .25; this.move[2] = .1; }
    let short = 0; w.forEach((x, i) => { this.add(GAITS[i][0], (s.phase + GAITS[i][2]) / GAITS[i][1], x * go); short += x * go * (1 - l[i] / GAITS[i][3]); });
    if (s.lash || s.tuck) for (const [j, k] of TAIL) { this.swing(j, Y, s.lash * k); this.swing(j, X, -s.tuck * k); }
    this.place(); const feet = legs.map(l => q[l[3]].clone()); legs.forEach((l, i) => { const p = this.paw[i].copy(at[l[3]]), o = i * 3; p.z -= short * (p.z - home[i].z); p.y += s.paws[o]; p.z += s.paws[o + 1]; p.x += s.aside[i]; });
    s.trunk.decompose(a, r, size); if (Math.abs(r.w) < 1 - 1e-9 || a.lengthSq() > 1e-9) for (let i = 0; i < at.length; i++) { at[i].applyMatrix4(s.trunk); q[i].premultiply(r); }
    legs.forEach((_, i) => { if (!leap) this.step(i, this.paw[i], feet[i], s.paws[i * 3 + 2], s.slack); });
    if (s.grasp) { r2.copy(q[id.head]).invert().multiply(q[id.jaw]); r.copy(r2).slerp(this.closed, s.grasp).premultiply(q[id.head]).multiply(r2.copy(q[id.jaw]).invert()); this.chew(r); }
    this.neckTo(s);
    if (s.gape) this.chew(r.setFromAxisAngle(b.copy(X).applyQuaternion(this.head), s.gape));
  }
  /** Turns its lower jaw, with the tongue. */
  private chew(r: T.Quaternion) {
    const { at, q, id, skull, parents } = this, j = id.jaw; for (const i of skull) { let k = i; while (k > j) k = parents[k]; if (k !== j) continue; if (i !== j) at[i].sub(at[j]).applyQuaternion(r).add(at[j]); q[i].premultiply(r); }
  }
  private neckTo(s: Ask) {
    const { at, q, id, skull } = this, h = id.head, n1 = id.neck1, n2 = id.neck2, old = c.copy(at[h]), oldQ = r2.copy(q[h]); base.copy(at[n1]);
    // The neck carries most of a nod and a look, the head the rest.
    r.setFromAxisAngle(Y, s.look * .6).multiply(lay.setFromAxisAngle(X, s.nod * .6)); for (const i of [n2, h]) at[i].sub(base).applyQuaternion(r).add(base); q[n1].premultiply(r); q[n2].premultiply(r);
    lay.setFromEuler(E.set(s.nod, s.look, s.tilt, 'YXZ')); q[h].premultiply(lay);
    if (s.reach > 0) {
      const aim = this.head.copy(s.hold).multiply(this.straight), to = d.copy(this.teeth).multiplyScalar(s.thick ? 1 : .94).applyQuaternion(s.hold).negate().add(s.at).sub(base), long = to.length(); to.multiplyScalar(clamp(long, .12, s.neck) / (long || 1)).add(base);
      was.copy(at[h]).sub(base); at[h].lerp(to, s.reach); by.copy(at[h]).sub(base); const grown = by.length() / was.length(); r.setFromUnitVectors(was.normalize(), by.normalize());
      at[n2].sub(base).applyQuaternion(r).multiplyScalar(grown).add(base); q[n1].premultiply(r); q[n2].premultiply(r); q[h].slerp(aim, s.reach);
    }
    r.copy(q[h]).multiply(oldQ.invert()); for (const i of skull) if (i !== h) { at[i].sub(old).applyQuaternion(r).add(at[h]); q[i].premultiply(r); }
    this.head.copy(q[h]).multiply(lay.copy(this.straight).invert()); this.bite.copy(this.teeth).applyQuaternion(this.head).add(at[h]);
  }
  /** Where joint `i` is, for whoever draws it at `feet`. */
  joint(i: number, feet: T.Matrix4, out: T.Matrix4) { return out.compose(this.at[i], this.q[i], one).premultiply(feet); }
}
const E = new T.Euler();
