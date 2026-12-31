// Instanced drawing without allocation: set the pen, then stamp a shape wherever it belongs.
import type { Closeup } from './closeup.ts';
import type { Crowd } from './lod.ts';
import type { StainLayer } from './blood.ts';
import * as THREE from 'three';
import type { Model } from './stonewatch.ts';
import { depth, fx } from './material.ts';
import { around, Reach } from './cull.ts';
import { chooses, coarser } from './yardLod.ts';
import { Sent } from './sent.ts';

/** In place of heat: one of ours, drawn with a light along the edge so they stand out from stone. */
export const HOME = -9;
/** State shared by every stamp until it is changed. */
export const pen = {
  r: 1, g: 1, b: 1, wear: 0, scorch: 0, seed: 0, sel: 0, ghost: 0, fire: 0, bite: -99, heat: 0,
  reset() { pen.r = pen.g = pen.b = 1; pen.wear = pen.scorch = pen.seed = pen.sel = pen.ghost = pen.fire = pen.heat = 0; pen.bite = -99; },
  tint(c: THREE.Color, k = 1) { pen.r = c.r * k; pen.g = c.g * k; pen.b = c.b * k; },
};
const BIG = new THREE.Sphere(new THREE.Vector3(), 1e5);
export class Batch {
  stain?: StainLayer;
  /** Left out of a view it is not in. For shapes that stay where their stamps are: a figure's bones reach further. */
  bounded = false; private model = false;
  mesh: THREE.InstancedMesh; n = 0; private sphered = -1; private cap: number; private at: THREE.InstancedBufferAttribute[] = []; private sent: Sent[] = [];
  constructor(geo: THREE.BufferGeometry, o: { cap?: number; mat?: THREE.Material; cast?: boolean; receive?: boolean } = {}) {
    this.cap = o.cap ?? 32; this.mesh = new THREE.InstancedMesh(geo, o.mat ?? fx, this.cap);
    const m = this.mesh; m.castShadow = o.cast ?? true; m.receiveShadow = o.receive ?? true; m.frustumCulled = false; m.boundingSphere = BIG; m.customDepthMaterial = depth; m.raycast = () => {}; m.visible = false; m.count = 0; m.matrixAutoUpdate = false;
    this.grow(this.cap);
  }
  private grow(cap: number) {
    const g = this.mesh.geometry, mk = (n: number, old?: THREE.InstancedBufferAttribute) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n); a.setUsage(THREE.DynamicDrawUsage); if (old) (a.array as Float32Array).set(old.array as Float32Array); return a; };
    const [M, C, A, B] = this.at; this.cap = cap; this.mesh.dispose();
    this.at = [mk(16, M), mk(3, C), mk(4, A), mk(4, B)]; this.sent = this.at.map(() => new Sent()); this.mesh.instanceMatrix = this.at[0];
    g.setAttribute('iCol', this.at[1]); g.setAttribute('iA', this.at[2]); g.setAttribute('iB', this.at[3]);
  }
  // The pack owns the shared model. Each batch owns its instance buffers,
  // including stamps made before the asynchronous load completed.
  install(model: Model, /** nobody else has the geometry itself, though perhaps its parts */ mine = false) {
    if (this.mesh.material === model.materials) return;
    const geo = mine ? model.geometry : model.geometry.clone();
    geo.setAttribute('iCol', this.at[1]);
    geo.setAttribute('iA', this.at[2]);
    geo.setAttribute('iB', this.at[3]);
    this.mesh.geometry.dispose();
    this.mesh.geometry = geo;
    this.mesh.material = model.materials; this.model = true; if (this.bounded && this.n) this.bound(); else this.sphered = -1;
  }
  /** Always drawn in full: its details are finer than what the simplifier measures. */
  whole = false;
  /** The model it was given for good. */
  fit?: Model;
  /** Fetches the real model. Called once, the first time anything is drawn in this batch. */
  ask?: () => void;
  private fetch() { if (this.ask) { const { ask } = this; this.ask = undefined; ask(); } }
  /** Whether the real model is there. Looking counts as drawing: whoever puts something plainer in its place until it is there would never have it fetched otherwise. */
  get genuine() { this.fetch(); return Array.isArray(this.mesh.material); }
  /** Has a detailed model for closeups. */
  near?: Closeup<Model>;
  /** Shares everybody out over lighter and more detailed models. */
  crowd?: Crowd;
  begin() { this.near?.tick(this.n > 0); this.n = 0; }
  put(m: THREE.Matrix4) {
    if (this.n >= this.cap) this.grow(this.cap * 2);
    this.stain?.put(this.mesh, this.n);
    const i = this.n++, [M, C, A, B] = this.at, e = m.elements, a = M.array as Float32Array; let o = i * 16; for (let k = 0; k < 16; k++) a[o + k] = e[k];
    o = i * 3; C.array[o] = pen.r; C.array[o + 1] = pen.g; C.array[o + 2] = pen.b;
    o = i * 4; A.array[o] = pen.wear; A.array[o + 1] = pen.scorch; A.array[o + 2] = pen.seed; A.array[o + 3] = pen.sel;
    B.array[o] = pen.ghost; B.array[o + 1] = pen.fire; B.array[o + 2] = pen.bite; B.array[o + 3] = pen.heat;
  }
  end() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (!this.n) return;
    this.fetch();
    this.stain?.end(this.n);
    if (this.crowd?.share(this.n)) return;
    let moved = false; for (const [i, a] of this.at.entries()) if (this.sent[i].send(a, this.n) && !i) moved = true;
    if (this.bounded && (moved || this.sphered !== this.n)) this.bound();
  }
  private bound() {
    const m = this.mesh; if (!(m.boundingSphere instanceof Reach)) { const s = m.boundingSphere = new Reach(); m.frustumCulled = true; chooses(m, s); }
    around(m, this.sphered = this.n, m.boundingSphere as Reach); /* a crowd has lists of its own, and counts on the index being the model's */ if (this.model && !this.whole && !this.crowd) coarser(m.geometry, [m.material].flat().some(o => !!(o as THREE.MeshStandardMaterial).map));
  }
  /** For scenery that never moves. */
  static still(geo: THREE.BufferGeometry, o: ConstructorParameters<typeof Batch>[1] = {}, at: THREE.Matrix4[] = [new THREE.Matrix4()]) {
    const b = new Batch(geo, { cap: at.length, ...o }); b.bounded = true; pen.reset(); at.forEach((m, i) => { pen.seed = (i * 0.137) % 1; b.put(m); }); b.end(); return b;
  }
  dispose() { this.near?.end(); this.crowd?.dispose(); this.stain?.dispose(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
