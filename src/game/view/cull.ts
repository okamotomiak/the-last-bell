// What nobody can see from here need not be drawn. The renderer leaves out a mesh whose sphere is out of view, so everything gets a true one, and what
// lies scattered over a whole yard is split into squares. Each view asks for itself: the camera, the sun and a mirror of water each leave out their own,
// so something behind the camera still throws its shadow into the picture.
import * as THREE from 'three';
import { Batch } from './batch.ts';
import { chooses, coarser } from './yardLod.ts';
import type { Model } from './stonewatch.ts';

/** How far cloth flies, a part drops into place or a timber bends beyond its own shape. */
const SWAY = .5;
const sizes = new WeakMap<THREE.BufferGeometry, { of: unknown; v: number; c: THREE.Vector3; r: number; off: number }>();
/** A shape whose model has not come yet. */
const NONE = { c: new THREE.Vector3(), r: 0, off: 0 };
/** Middle and reach of one shape, and how far its fixed offsets go, which a stamp does not scale. */
function shapeOf(g: THREE.BufferGeometry) {
  const p = g.attributes.position; if (!p) return NONE; let s = sizes.get(g); const v = 'data' in p ? p.data.version : p.version;
  if (!s || s.of !== p || s.v !== v) {
    const box = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute), c = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3()); let r = 0, off = 0; const a = new THREE.Vector3(), o = g.attributes.aOff, w = g.attributes.aS;
    for (let i = 0; i < p.count; i++) r = Math.max(r, a.fromBufferAttribute(p as THREE.BufferAttribute, i).distanceTo(c));
    if (o) for (let i = 0; i < o.count; i++) off = Math.max(off, Math.hypot(o.getX(i), o.getY(i), o.getZ(i)));
    let moves = false; if (w) for (let i = 0; i < w.count && !moves; i++) moves = w.getW(i) !== 0;
    sizes.set(g, s = { of: p, v, c, r, off: off + (moves ? SWAY : .02) });
  }
  return s;
}
/** A sphere around stamps, and around each of them: its middle, and how much it enlarges the shape. */
export class Reach extends THREE.Sphere {
  n = 0; each = new Float32Array(4); /** how far the shape itself reaches */ r = 0;
  /** The most any stamp shows of one unit of its shape, over the distance to it. Infinite when the point is inside one. */
  nearest(x: number, y: number, z: number) {
    let most = 0; const { each: e, r } = this;
    for (let i = 0, o = this.n * 4; i < o; i += 4) { const s = Math.max(1, e[i + 3]), d = Math.sqrt((e[i] - x) ** 2 + (e[i + 1] - y) ** 2 + (e[i + 2] - z) ** 2) - r * e[i + 3]; if (d <= 0) return Infinity; if (s / d > most) most = s / d; }
    return most;
  }
  /** How much the widest of them enlarges it. */
  largest() { let m = 1; for (let i = 3; i < this.n * 4; i += 4) m = Math.max(m, this.each[i]); return m; }
}
/** The sphere around the first n stamps of a mesh. */
export function around(mesh: THREE.InstancedMesh, n: number, out: Reach, pad = 0) {
  const { c, r, off } = shapeOf(mesh.geometry), e = mesh.instanceMatrix.array; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  const at = (o: number, k: number) => e[o + k] * c.x + e[o + 4 + k] * c.y + e[o + 8 + k] * c.z + e[o + 12 + k];
  const wide = (o: number) => Math.sqrt(Math.max(e[o] ** 2 + e[o + 1] ** 2 + e[o + 2] ** 2, e[o + 4] ** 2 + e[o + 5] ** 2 + e[o + 6] ** 2, e[o + 8] ** 2 + e[o + 9] ** 2 + e[o + 10] ** 2));
  if (out.each.length < n * 4) out.each = new Float32Array(mesh.instanceMatrix.count * 4); out.n = n; out.r = r;
  for (let i = 0, o = 0; i < n; i++, o += 16) { const x = at(o, 0), y = at(o, 1), z = at(o, 2), W = wide(o), R = W * r; out.each.set([x, y, z, W], i * 4); x0 = Math.min(x0, x - R); x1 = Math.max(x1, x + R); y0 = Math.min(y0, y - R); y1 = Math.max(y1, y + R); z0 = Math.min(z0, z - R); z1 = Math.max(z1, z + R); }
  const m = out.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); let far = 0;
  for (let i = 0, o = 0; i < n; i++, o += 16) far = Math.max(far, Math.hypot(at(o, 0) - m.x, at(o, 1) - m.y, at(o, 2) - m.z) + wide(o) * r);
  out.radius = far + off + pad; return out;
}

/** The same shape for another batch: the vertices are shared, and only the stamps are its own. */
export function share(g: THREE.BufferGeometry) {
  const s = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) if (!(a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) s.setAttribute(k, a);
  s.setIndex(g.index); for (const { start, count, materialIndex } of g.groups) s.addGroup(start, count, materialIndex); s.name = g.name; s.userData = g.userData; return s;
}

/** Stamps like a Batch, but keeps those of every square of the ground apart. */
export class Cells {
  /** what to add to the scene in place of a batch's mesh */
  mesh = new THREE.Group(); private cells = new Map<number, Batch>(); private geo: THREE.BufferGeometry; private o: NonNullable<ConstructorParameters<typeof Batch>[1]>; private side: number; private model?: Model; private mat?: THREE.Material | THREE.Material[];
  constructor(geo: THREE.BufferGeometry, side: number, o: Cells['o'] = {}) { this.geo = geo; this.side = side; this.o = o; }
  get all(): Iterable<Batch> { return this.cells.values(); }
  /** How many stamps there are in all of them. */
  get n() { let n = 0; for (const b of this.all) n += b.n; return n; }
  set cast(on: boolean) { this.o.cast = on; for (const b of this.all) b.mesh.castShadow = on; }
  begin() { for (const b of this.all) b.begin(); }
  put(m: THREE.Matrix4) {
    const e = m.elements, key = Math.floor(e[12] / this.side) * 4096 + Math.floor(e[14] / this.side); let b = this.cells.get(key);
    if (!b) { this.cells.set(key, b = new Batch(share(this.geo), { ...this.o, cap: 16 })); b.bounded = true; if (this.model) b.install({ ...this.model, geometry: share(this.model.geometry) }, true); if (this.mat) b.mesh.material = this.mat; b.begin(); this.mesh.add(b.mesh); }
    b.put(m);
  }
  end() { for (const b of this.all) b.end(); }
  install(model: Model) { if (this.model === model) return; this.model = model; for (const b of this.all) b.install({ ...model, geometry: share(model.geometry) }, true); }
  /** Another surface for all of them. */
  clad(mat: THREE.Material | THREE.Material[]) { this.mat = mat; for (const b of this.all) b.mesh.material = mat; }
  dispose() { for (const b of this.all) b.dispose(); this.cells.clear(); this.mesh.clear(); this.geo.dispose(); }
}

/** Cuts a sheet of ground into parts, `part` naming the one a triangle with this first corner goes to. Each is left out when it is not in view and drawn from fewer triangles far away. Their edges stay as they were, so they still join. */
export function tiles(g: THREE.BufferGeometry, part: (corner: number) => number, material: THREE.Material) {
  const group = new THREE.Group(), x = g.index!, cells = new Map<number, number[]>();
  for (let i = 0; i < x.count; i += 3) {
    const t = [x.getX(i), x.getX(i + 1), x.getX(i + 2)], key = part(t[0]); let c = cells.get(key); if (!c) cells.set(key, c = []); c.push(...t);
  }
  for (const list of cells.values()) {
    const mine = new Map<number, number>(), index = list.map(v => { let k = mine.get(v); if (k === undefined) mine.set(v, k = mine.size); return k; }), cut = new THREE.BufferGeometry(), from = [...mine.keys()];
    for (const [name, a] of Object.entries(g.attributes)) { const o = new THREE.BufferAttribute(new (a.array.constructor as Float32ArrayConstructor)(from.length * a.itemSize), a.itemSize, a.normalized); from.forEach((v, i) => { for (let k = 0; k < a.itemSize; k++) o.setComponent(i, k, a.getComponent(v, k)); }); cut.setAttribute(name, o); }
    cut.setIndex(index); cut.computeBoundingSphere(); const mesh = new THREE.Mesh(cut, material), { center: c, radius: r } = cut.boundingSphere!, s = new Reach(c, r); s.n = 1; s.r = r; s.each.set([c.x, c.y, c.z, 1]); cut.boundingSphere = s; mesh.receiveShadow = true;
    coarser(cut, false, true); chooses(mesh, s); group.add(mesh);
  }
  return group;
}
