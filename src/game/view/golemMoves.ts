// The golem's moves on the ground, read from its animated clips: how its body lies, where its fists are and which way its elbows point,
// at any moment and for either side. golemLimbs.ts puts the fists where the yard wants them and bends everything else as it is here.
import * as T from 'three';

/** One pose on the ground: where the pelvis is, nine bones against their parents, then for the right and the left arm where the fist is, how it is turned and where the elbow points. Metres of the model, from between its feet. */
export const POSED = ['Pelvis', 'Ribcage', 'Brow', 'LHip', 'LKnee', 'LSole', 'RHip', 'RKnee', 'RSole'] as const;
export const ARM = 3 + POSED.length * 4, ARM_SIZE = 10, SETS = ARM + 2 * ARM_SIZE;
/** Where the turns sit in a pose. */
export const TURNS = [...POSED.map((_, i) => 3 + i * 4), ARM + 3, ARM + ARM_SIZE + 3];
const FPS = 30, LEG = 3 + 3 * 4, LEG_SIZE = 12;
type Joint = { at: T.Vector3; q: T.Quaternion };
const A = new T.Quaternion(), B = new T.Quaternion(), V = new T.Vector3(), M = new Float32Array(SETS);

export class Move {
  private keys: Float32Array[] = []; private seconds: number;
  constructor(root: T.Object3D, clip: T.AnimationClip) {
    this.seconds = clip.duration; const track = (n: string) => clip.tracks.find(t => t.name === n), n = Math.round(clip.duration * FPS) + 1, joints = new Map<string, Joint>(), pelvis = track('Pelvis.position')!;
    const joint = (name: string, i: number): Joint => {
      const b = root.getObjectByName(name)!, t = track(`${name}.quaternion`)!, up = name === 'Pelvis' ? undefined : joints.get(b.parent!.name)!, j = { at: name === 'Pelvis' ? new T.Vector3().fromArray(pelvis.values, i * 3) : b.position.clone(), q: new T.Quaternion().fromArray(t.values, i * 4) };
      if (up) { j.at.applyQuaternion(up.q).add(up.at); j.q.premultiply(up.q); } joints.set(name, j); return j;
    };
    for (let i = 0; i < n; i++) {
      const out = new Float32Array(SETS); out.set(pelvis.values.subarray(i * 3, i * 3 + 3)); POSED.forEach((b, k) => { joint(b, i); out.set(track(`${b}.quaternion`)!.values.subarray(i * 4, i * 4 + 4), 3 + k * 4); });
      (['R', 'L'] as const).forEach((s, k) => {
        const to = ARM + k * ARM_SIZE, a = joint(`${s}Upper`, i).at, b = joint(`${s}Elbow`, i).at, f = joint(`${s}Fist`, i), line = V.copy(f.at).sub(a).normalize(), out3 = b.clone().sub(a); out3.addScaledVector(line, -out3.dot(line)).normalize();
        f.at.toArray(out, to); f.q.toArray(out, to + 3); out3.toArray(out, to + 7);
      });
      this.keys.push(out);
    }
  }
  /** The pose so far through the clip, `u` from 0 to 1. Made for the right arm, so for the left one it is turned about. */
  at(u: number, left: boolean, out: Float32Array) {
    const f = T.MathUtils.clamp(u, 0, 1) * this.seconds * FPS, i = Math.min(this.keys.length - 2, Math.floor(f)); out.set(this.keys[i]); towards(out, this.keys[i + 1], f - i); if (left) flip(out); return out;
  }
}
/** Moves one pose some of the way to another. */
export function towards(out: Float32Array, to: Float32Array, k: number) {
  for (let i = 0; i < SETS; i++) if (!TURNS.some(t => i >= t && i < t + 4)) out[i] += (to[i] - out[i]) * k;
  for (const t of TURNS) A.fromArray(out, t).slerp(B.fromArray(to, t), k).toArray(out, t);
}
/** Adds what changed between two poses, or only some of it. */
export function carry(out: Float32Array, was: Float32Array, is: Float32Array, k: number) {
  for (let i = 0; i < SETS; i++) if (!TURNS.some(t => i >= t && i < t + 4)) out[i] += (was[i] - is[i]) * k;
  for (const t of TURNS) { A.fromArray(was, t).multiply(B.fromArray(is, t).invert()); B.identity().slerp(A, k).multiply(A.fromArray(out, t)).toArray(out, t); }
}
/** Left for right: each leg's three turns and all of each arm change places. */
function flip(p: Float32Array) {
  M.set(p); for (const [a, b, n] of [[LEG, LEG + LEG_SIZE, LEG_SIZE], [ARM, ARM + ARM_SIZE, ARM_SIZE]]) for (let i = 0; i < n; i++) { p[a + i] = M[b + i]; p[b + i] = M[a + i]; }
  p[0] *= -1; for (const t of TURNS) { p[t + 1] *= -1; p[t + 2] *= -1; } for (const a of [ARM, ARM + ARM_SIZE]) { p[a] *= -1; p[a + 7] *= -1; }
}
export interface Moves { grab: Move; crawl: Move; one: Move }
export const readMoves = (root: T.Object3D, clips: T.AnimationClip[]): Moves => { const m = (n: string) => new Move(root, clips.find(c => c.name === n)!); return { grab: m('Grab'), crawl: m('Crawl'), one: m('Crawl_One') }; };
