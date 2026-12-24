// Blood on a boulder lies on its faces. They bulge in and out by a sixth, so a stain laid on a smooth ball would be inside half of them.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { hash } from '../../sim/math.ts';
import type { Wound } from '../../sim/wounds.ts';
import { POSE, frameAt, indexOf, pose, type Recording } from '../recording.ts';
import { BEATS } from './gore.ts';
import { boulderGeo } from './shapes.ts';

let faces: Float32Array | undefined;
const A = new Vector3(), B = new Vector3(), C = new Vector3(), N = new Vector3(), Z = new Vector3(0, 0, 1), P = new Vector3(), Q = new Quaternion(), S = new Vector3();
/** A stain as wide as size on the face of a boulder of radius r that dir points out through, as seen from its middle. */
export function onStone(dir: Vector3, r: number, size: number) {
  faces ??= boulderGeo().getAttribute('position').array as Float32Array;
  let far = 1; N.copy(dir);
  for (let i = 0; i < faces.length; i += 9) {
    A.fromArray(faces, i); if (A.dot(dir) < .5) continue; B.fromArray(faces, i + 3); C.fromArray(faces, i + 6);
    if (S.crossVectors(A, B).dot(dir) < 0 || S.crossVectors(B, C).dot(dir) < 0 || S.crossVectors(C, A).dot(dir) < 0) continue; // the ray leaves through another one
    N.crossVectors(B.sub(A), C.sub(A)).normalize(); far = A.dot(N) / dir.dot(N); break;
  }
  return new Matrix4().compose(P.copy(dir).multiplyScalar(far * r).addScaledVector(N, .003), Q.setFromUnitVectors(Z, N), S.set(size, size, .012));
}
const X = new Float32Array(POSE), sprays = new WeakMap<Wound, (Matrix4[] | null)[]>();
/** What the neck of whoever a boulder beheaded throws onto it with every beat, if it came to lie close by. In the frame of the boulder, for `draw` to lay on. */
export function sprayed(r: Recording, w: Wound, by: number, tick: number, size: number, draw: (m: Matrix4) => void) {
  let l = sprays.get(w); if (!l) sprays.set(w, l = []); const slot = indexOf(r).slot.get(w.id); if (slot === undefined) return;
  BEATS.forEach(([after, hard], j) => {
    const at = w.tick + after + 7; if (tick < at) return;
    if (l[j] === undefined) {
      l[j] = null; if (!pose(r, slot, at, frameAt(r, at), X)) return; const neck = new Vector3(0, .55, 0).applyQuaternion(Q.set(X[3], X[4], X[5], X[6])), to = neck.add(P.set(X[0], X[1], X[2])).clone();
      if (!pose(r, by, at, frameAt(r, at), X) || to.sub(P.set(X[0], X[1], X[2])).length() > size + 1.1) return;
      to.normalize().applyQuaternion(Q.set(X[3], X[4], X[5], X[6]).invert()); const k = w.tick * 13 + j * 97;
      l[j] = Array.from({ length: Math.round(9 * hard) }, (_, i) => onStone(new Vector3(...[1, 2, 3].map(n => to.getComponent(n - 1) + (hash(k + i * 5, n) - .5) * .9)).normalize(), size, (.018 + .055 * hash(k + i * 5, 4)) * hard));
    }
    l[j]?.forEach(draw);
  });
}
