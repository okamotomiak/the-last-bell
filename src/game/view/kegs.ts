// A demolitionist's barrel once it is out of his hands: the very one he carried, cut out of his model.
import * as T from 'three';
import type { Body } from './beastRig.ts';

const MOST = 16, M = new T.Matrix4(), Q = new T.Quaternion(), ONE = new T.Vector3(1, 1, 1);
/** In the battle it is a cylinder along y, in his model it lies along x. */
export const LAID = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -Math.PI / 2);
/** Where the end of its fuse is, from its middle, as it leaves his hands. */
export const FUSE_TIP = new T.Vector3(.05, .212, .215);
/** The triangles of a model that hang on one joint, seen from that joint. */
function cut(body: Body, joint: string): T.BufferGeometry {
  const from = body.geometry, on = body.userData.joints.indexOf(joint), { rest } = body.userData, si = from.attributes.skinIndex, sw = from.attributes.skinWeight, index = from.index!, mine: number[] = [], as = new Map<number, number>(), verts: number[] = [];
  const has = (v: number) => { for (let c = 0; c < 4; c++) if (si.getComponent(v, c) === on && sw.getComponent(v, c) > .5) return true; return false; };
  for (let i = 0; i < index.count; i += 3) { const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]; if (t.every(has)) for (const v of t) { let n = as.get(v); if (n === undefined) { as.set(v, n = verts.length); verts.push(v); } mine.push(n); } }
  const out = new T.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'tangent']) { const f = from.attributes[k]; if (!f) continue; const n = f.itemSize, a = new Float32Array(verts.length * n); verts.forEach((v, i) => { for (let c = 0; c < n; c++) a[i * n + c] = f.getComponent(v, c); }); out.setAttribute(k, new T.BufferAttribute(a, n)); }
  out.setIndex(mine); return out.translate(-rest[on * 3], -rest[on * 3 + 1], -rest[on * 3 + 2]);
}
export class Kegs {
  private mesh?: T.InstancedMesh; private of?: Body; private n = 0; private group: T.Group;
  constructor(group: T.Group) { this.group = group; }
  begin() { this.n = 0; if (this.mesh) this.mesh.count = 0; }
  put(body: Body, at: T.Vector3, turn: T.Quaternion) {
    if (this.of !== body) { this.drop(); this.mesh = new T.InstancedMesh(cut(body, 'barrel'), body.material, MOST); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.of = body; this.n = 0; }
    const m = this.mesh!; if (this.n >= MOST) return; if (!m.parent) this.group.add(m); m.setMatrixAt(this.n++, M.compose(at, Q.copy(turn).multiply(LAID), ONE)); m.count = this.n; m.instanceMatrix.needsUpdate = true;
  }
  /** The body it was cut from keeps its material. */
  private drop() { const m = this.mesh; if (!m) return; this.group.remove(m); m.geometry.dispose(); m.dispose(); this.mesh = undefined; this.of = undefined; }
  dispose() { this.drop(); }
}
