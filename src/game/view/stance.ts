// Death takes someone out of the very stance they were drawn in. While they live they are drawn turned to the enemy, a step
// aside, with their hands up. The recording knows none of that, so the last of it is kept and let go of as they fall.
import * as THREE from 'three';
import type { Walk } from './people.ts';

export interface Stance { /** how far from the recorded spot they were drawn */ x: number; z: number; /** and how far turned, about themselves */ q: THREE.Quaternion; /** the last pose, and how much lower the hips were than it says */ pose: Float32Array; hips: number; /** 0 when they were never seen alive */ seen: number }
export const newStance = (n: number): Stance => ({ x: 0, z: 0, q: new THREE.Quaternion(), pose: new Float32Array(n), hips: 0, seen: 0 });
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
