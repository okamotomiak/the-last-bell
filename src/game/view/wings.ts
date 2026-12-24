// What the flyers share when they meet the ground: how thick each part of them is, and laying whatever would be under the ground along it.
import * as T from 'three';

/** For each joint how far its middle stays off the ground, 0 for the trunk, and for the last of each limb where its end is, from the joint in the bind pose. */
export type Flesh = { thick: number[]; tips: (T.Vector3 | undefined)[] };
const TRUNK = /^(hips|spine|chest|body|rump|root|tail1$|thigh|arm|neck1$|neck$)/, SKIN = /^(f\d|thumb|prim|sec|hand|wing[BC])/, v = new T.Vector3(), w = new T.Vector3(), turn = new T.Quaternion(), back = new T.Quaternion();
/** Good enough for a skeleton without its model. */
export const slim = (joints: string[]): Flesh => ({ thick: joints.map(j => TRUNK.test(j) ? 0 : .07), tips: [] });
/** Reads it off the model once. */
export function flesh(g: T.BufferGeometry, joints: string[], parents: number[], rest: T.Vector3[]): Flesh {
  const P = g.getAttribute('position'), J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), n = joints.length, far = Array<number>(n).fill(0), wide = joints.map((): number[] => []), tips: Flesh['tips'] = Array(n).fill(undefined);
  for (let i = 0; i < P.count; i++) {
    let k = 0; for (let c = 1; c < 4; c++) if (W.getComponent(i, c) > W.getComponent(i, k)) k = c; const j = J.getComponent(i, k); v.fromBufferAttribute(P, i).sub(rest[j]); const l = v.length(); if (l > far[j]) { far[j] = l; (tips[j] ??= new T.Vector3()).copy(v); }
    const next = parents.lastIndexOf(j); if (next >= 0) { w.copy(rest[next]).sub(rest[j]); const u = Math.min(1, Math.max(0, v.dot(w) / Math.max(1e-6, w.lengthSq()))); v.addScaledVector(w, -u); } wide[j].push(v.length());
  }
  return { tips: tips.map((t, i) => parents.includes(i) ? undefined : t), thick: joints.map((j, i) => TRUNK.test(j) ? 0 : SKIN.test(j) ? .07 : parents.includes(i) ? wide[i].sort((a, b) => a - b)[Math.floor(wide[i].length * .7)] ?? .03 : .04) };
}
const off: T.Vector3[] = [];
/** Lays every limb that would go through the ground along it, from its root to its end. Joints come after the ones they hang on. */
export function drape(at: T.Vector3[], q: T.Quaternion[], parents: number[], { thick, tips }: Flesh, floor: number) {
  let low = false; for (let i = 0; i < at.length && !low; i++) { low = at[i].y < floor + thick[i]; if (!low && tips[i]) low = at[i].y + v.copy(tips[i]!).applyQuaternion(q[i]).y < floor; } if (!low) return;
  for (let i = 0; i < at.length; i++) if (parents[i] >= 0) (off[i] ??= new T.Vector3()).copy(at[i]).sub(at[parents[i]]).applyQuaternion(back.copy(q[parents[i]]).invert());
  const lay = (from: T.Vector3, d: T.Vector3, bone: T.Quaternion, need: number) => {
    const l = d.length(); if (l < .02 || from.y + d.y >= need) return; const y = Math.min(l * .98, Math.max(-l, need - from.y)), flat = Math.hypot(d.x, d.z), s = Math.sqrt(l * l - y * y) / (flat || 1);
    w.set(flat > 1e-4 ? d.x * s : l, y, flat > 1e-4 ? d.z * s : 0).normalize(); bone.premultiply(turn.setFromUnitVectors(d.normalize(), w));
  };
  for (let i = 0; i < at.length; i++) {
    const p = parents[i], u = p < 0 ? p : parents[p]; if (p < 0) continue; if (u >= 0) at[p].copy(off[p]).applyQuaternion(q[u]).add(at[u]); if (thick[i]) lay(at[p], v.copy(off[i]).applyQuaternion(q[p]), q[p], floor + thick[i]);
  }
  for (let i = 0; i < at.length; i++) { const p = parents[i]; if (p >= 0) at[i].copy(off[i]).applyQuaternion(q[p]).add(at[p]); if (tips[i]) lay(at[i], v.copy(tips[i]!).applyQuaternion(q[i]), q[i], floor + .04); }
}
