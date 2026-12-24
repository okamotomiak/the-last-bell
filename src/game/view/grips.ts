// The claws of a harpy or an eagle on the shoulders of whoever hangs in them. The bird leans into its bends, they hang from it like a weight on a rope and lean later:
// its legs go with them, one claw to each shoulder, with the head free in between.
import * as T from 'three';

/** How far from the middle of their neck each claw has them. */
export const GRIP = .2;
const Z = new T.Vector3(0, 0, 1), a = new T.Vector3(), b = new T.Vector3(), q = new T.Quaternion(), mid = new T.Vector3(), ends = [new T.Vector3(), new T.Vector3()];
const LEGS = [['thighL', 'shinL', 'padL'], ['thighR', 'shinR', 'padR']], LONG = [['thigh_L', 'shin_L', 'foot_L', 'toes_L'], ['thigh_R', 'shin_R', 'foot_R', 'toes_R']];
/** Turns a joint, and all that hangs on it, about where it is. */
function turn(rig: { at: T.Vector3[]; q: T.Quaternion[] }, parents: number[], from: number, by: T.Quaternion) {
  const on = new Set([from]); for (let i = from; i < parents.length; i++) if (i === from || on.has(parents[i])) { on.add(i); rig.q[i].premultiply(by); if (i !== from) rig.at[i].sub(rig.at[from]).applyQuaternion(by).add(rig.at[from]); }
}
/** `bank`: how far the bird leans. `lean`: how far they do. `by`: how firmly it has them. */
export function grips(rig: { at: T.Vector3[]; q: T.Quaternion[] }, { joints, parents }: { joints: string[]; parents: number[] }, bank: number, lean: number, by: number) {
  if (by < .01) return; const legs = (joints.includes('padL') ? LEGS : LONG).map(l => l.map(j => joints.indexOf(j))); q.setFromAxisAngle(Z, (lean - bank) * by); for (const l of legs) turn(rig, parents, l[0], q);
  legs.forEach((l, k) => ends[k].copy(rig.at[l[l.length - 1]])); mid.copy(ends[0]).add(ends[1]).multiplyScalar(.5);
  legs.forEach((l, k) => { const to = b.set(k ? -GRIP : GRIP, 0, 0).applyAxisAngle(Z, lean).add(mid).sub(ends[k]).multiplyScalar(by).add(ends[k]).clone(), end = rig.at[l[l.length - 1]]; for (let n = 0; n < 4; n++) for (let j = l.length - 2; j >= 0; j--) turn(rig, parents, l[j], q.setFromUnitVectors(a.copy(end).sub(rig.at[l[j]]).normalize(), b.copy(to).sub(rig.at[l[j]]).normalize())); });
}
