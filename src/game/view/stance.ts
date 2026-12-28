// Death takes someone out of the very stance they were drawn in. While they live they are drawn turned to the enemy, a step
// aside, with their hands up. The recording knows none of that, so the last of it is kept and let go of as they fall.
import * as THREE from 'three';
import type { Walk } from './people.ts';

export interface Stance { /** how far from the recorded spot they were drawn */ x: number; z: number; /** and how far turned, about themselves */ q: THREE.Quaternion; /** the last pose, and how much lower the hips were than it says */ pose: Float32Array; hips: number; /** 0 when they were never seen alive */ seen: number; /** how far the jaws that hold them last pulled the body along, and when */ hauled: { by: THREE.Vector3; tick: number }; /** arms and legs as last drawn, each seen from what it hangs on */ limbs: Limb[] }
interface Limb { q: THREE.Quaternion; bend: number; tick: number }
export const newStance = (n: number): Stance => ({ limbs: Array.from({ length: 4 }, () => ({ q: new THREE.Quaternion(), bend: 0, tick: NaN })), x: 0, z: 0, q: new THREE.Quaternion(), pose: new Float32Array(n), hips: 0, seen: 0, hauled: { by: new THREE.Vector3(), tick: NaN } });
/** Ticks until the pose is all the fall's, and until the body has come round to the way the battle has it. */
export const LIMP = 12, ROUND = 30;
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), NONE = new THREE.Quaternion();
const ease = (u: number) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };

/** a: the recorded pose, tall: of the whole body. at and turn: where the feet are drawn, and how. */
export function keepStance(s: Stance, a: ArrayLike<number>, tall: number, at: THREE.Vector3, turn: THREE.Quaternion) {
  Q.set(a[3], a[4], a[5], a[6]); V.set(0, -tall / 2, 0).applyQuaternion(Q);
  s.x = at.x - a[0] - V.x; s.z = at.z - a[2] - V.z; s.q.copy(Q.invert()).multiply(turn); s.seen = 1;
}
/** since: ticks since the end. Moves at and turn on from where the recording has them. */
export function leaveStance(w: Walk, down: number, since: number, at: THREE.Vector3, turn: THREE.Quaternion) {
  const s = w.stance; if (!s.seen || since >= ROUND) return;
  // the body may still have been coming round by itself
  if (w.code !== down && w.behind) s.q.multiply(Q.setFromAxisAngle(UP, w.behind));
  const k = 1 - ease(since / ROUND); at.x += s.x * k; at.z += s.z * k; turn.multiply(Q.copy(NONE).slerp(s.q, k));
}

const R = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), M = new THREE.Matrix4();
/** Hands on a grip and boots on the ground are not where the pose alone has them. When that hold ends they set out from where they were seen.
    since: ticks since it ended, or less than none while it lasts. Returns the bend of the knee or elbow. ponytail: a jump straight into those few ticks shows the limb without this. */
export function easeLimb(l: Limb, upper: THREE.Matrix4, root: THREE.Matrix4, bend: number, tick: number, since: number, /** how many times faster: jaws do not wait */ fast = 1) {
  R.setFromRotationMatrix(M.extractRotation(root)).invert(); upper.decompose(P, Q, S); if (!(S.x > .01)) return bend; Q.premultiply(R);
  if (since < 0 || since * fast >= LIMP) { l.q.copy(Q); l.bend = bend; l.tick = tick; return bend; }
  if (!(Math.abs(tick - since - l.tick) < 6.5)) return bend; // a slow machine shows every sixth tick
  const k = 1 - ease((since * fast + 1) / (LIMP + 1)); upper.compose(P, Q.slerp(l.q, k).premultiply(R.invert()), S); return bend + (l.bend - bend) * k;
}
/** How far a shin is bent back from its thigh. */
export const bendOf = (thigh: THREE.Matrix4, shin: THREE.Matrix4) => { Q.setFromRotationMatrix(M.extractRotation(thigh)).invert().multiply(R.setFromRotationMatrix(M.extractRotation(shin))); return 2 * Math.atan2(Q.x, Q.w); };
