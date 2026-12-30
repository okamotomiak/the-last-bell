// Draws what is left of broken stones. Every shard has a shape of its own, so they share one mesh, rebuilt when a stone breaks, and only where they lie is sent to the card for each picture. A shard is cut out of its whole stone here exactly as it is in the physics: the surface runs on from piece to piece, and only the cracks are new and rough.
import * as THREE from 'three';
import { hash } from '../../sim/math.ts';
import { solid, type Shard, type Side } from '../../sim/shards.ts';
import type { V3 } from '../../sim/model.ts';
import { HOME, pen } from './batch.ts';
import { shardMaterials, S } from './material.ts';

/** How far a crack wanders to either side, and how finely it is drawn, m. */
const RAGGED = .034, GRAIN = .1;
/** Floats a shard takes in the texture that says where it is: its matrix, then what `pen` says. */
const ROW = 24;
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const plus = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const far = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Smooth noise from -1 to 1. Both sides of a crack ask it about the same places, so they fit. */
function wander(p: V3, scale: number) {
  const q = p.map(x => x * scale + 50), i = q.map(Math.floor), f = q.map((x, k) => { const u = x - i[k]; return u * u * (3 - 2 * u); }); let sum = 0;
  for (let c = 0; c < 8; c++) { const o = [c & 1, c >> 1 & 1, c >> 2]; sum += hash((i[0] + o[0]) * 157 + (i[1] + o[1]) * 31, i[2] + o[2]) * o.reduce((k, on, j) => k * (on ? f[j] : 1 - f[j]), 1); }
  return sum * 2 - 1;
}
/** The two sides of a crack look opposite ways, and have to agree which way is up. */
const facing = (n: V3) => { const k = n.find(x => Math.abs(x) > 1e-3) ?? 1; return k < 0 ? -1 : 1; };

export interface ShardMesh { pos: number[]; nor: number[]; /** 1 on a crack */ raw: number[] }
/** The shard as triangles, in the frame of the whole stone. */
export function shardMesh(s: Shard, fine = true): ShardMesh {
  const out: ShardMesh = { pos: [], nor: [], raw: [] }, k = solid(s); if (!k) return out;
  const tri = (a: V3, b: V3, c: V3, crack: boolean, n?: V3) => { if (!n) { n = cross(plus(b, a, -1), plus(c, a, -1)); const l = Math.hypot(...n); if (l < 1e-9) return; n = [n[0] / l, n[1] / l, n[2] / l]; } for (const p of [a, b, c]) { out.pos.push(...p); out.nor.push(...n); out.raw.push(crack ? 1 : 0); } };
  const beside = (f: Side, a: V3, b: V3) => k.sides.find(o => o !== f && o.p.some(p => far(p, a) < 1e-4) && o.p.some(p => far(p, b) < 1e-4));
  for (const f of k.sides) {
    // the outline, wandering where a crack comes out at the face of the stone
    const line: V3[] = [];
    f.p.forEach((a, i) => {
      const b = f.p[(i + 1) % f.p.length], o = beside(f, a, b), L = far(a, b), n = fine ? Math.max(1, Math.round(L / GRAIN)) : 1; line.push(a);
      const crack = o && (f.crack >= 0) !== (o.crack >= 0) ? (f.crack >= 0 ? f.n : o.n) : undefined, face = crack && (f.crack >= 0 ? o!.n : f.n);
      let t: V3 | undefined; if (crack && face) { t = plus(crack, face, -dot(crack, face)); const l = Math.hypot(...t) * facing(crack); t = [t[0] / l, t[1] / l, t[2] / l]; }
      for (let j = 1; j < n; j++) { const p = plus(a, plus(b, a, -1), j / n); line.push(t ? plus(p, t, wander(p, 8) * RAGGED * Math.min(1, 3 * Math.min(j, n - j) / n)) : p); }
    });
    const mid = line.reduce((a, p) => plus(a, p, 1 / line.length), [0, 0, 0] as V3), m = line.length;
    if (f.crack < 0) { for (let i = 0; i < m; i++) tri(mid, line[i], line[(i + 1) % m], false, f.n); continue; }
    const rings = fine ? Math.max(1, Math.min(4, Math.round(Math.max(...line.map(p => far(p, mid))) / (GRAIN * 1.2)))) : 1, up = facing(f.n);
    const at = (i: number, r: number): V3 => { const p = plus(mid, plus(line[i % m], mid, -1), r / rings); return r === rings ? p : plus(p, f.n, up * (wander(p, 8) * RAGGED + wander(p, 21) * RAGGED * .45)); };
    for (let i = 0; i < m; i++) for (let r = 0; r < rings; r++) { tri(at(i, r), at(i, r + 1), at(i + 1, r + 1), true); if (r) tri(at(i, r), at(i + 1, r + 1), at(i + 1, r), true); }
  }
  return out;
}

export class ShardArt {
  readonly mesh: THREE.Mesh; private want: Shard[] = []; private tints: number[] = []; private have: Shard[] = []; private worn: number[] = []; private made = new WeakMap<Shard, ShardMesh>(); /** where in the buffers each of them begins, and how many corners fit in there */ private starts: number[] = [0]; private room = 0;
  private rows = 64; private data = new Float32Array(this.rows * ROW); private where = { value: this.texture() }; fine = true; private was = true;
  constructor() {
    const { surface, shadow } = shardMaterials(this.where);
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), surface); this.mesh.customDepthMaterial = shadow; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.matrixAutoUpdate = false; this.mesh.raycast = () => {};
    (this.mesh as THREE.Mesh & { boundingSphere: THREE.Sphere }).boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); // or three would go through every corner to sort it, each time they change
  }
  private texture() { const t = new THREE.DataTexture(this.data, ROW / 4, this.rows, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }
  begin() { this.want.length = this.tints.length = 0; }
  /** `m` is where the middle of the whole stone would be. The colour is that of the pen, and the only thing about a shard that may not change from picture to picture. */
  put(s: Shard, m: THREE.Matrix4) {
    const i = this.want.length; if (i >= this.rows) { this.rows *= 2; const old = this.data; this.data = new Float32Array(this.rows * ROW); this.data.set(old); this.where.value.dispose(); this.where.value = this.texture(); }
this.want.push(s); this.tints.push(pen.r, pen.g, pen.b); const d = this.data, e = m.elements, o = i * ROW; for (let k = 0; k < 16; k++) d[o + k] = e[k];
    d[o + 16] = pen.wear; d[o + 17] = pen.scorch; d[o + 18] = pen.seed; d[o + 19] = pen.sel; d[o + 20] = pen.ghost; d[o + 21] = pen.fire; d[o + 22] = -99; d[o + 23] = pen.heat === HOME ? 0 : pen.heat;
  }
  end() {
    const n = this.want.length; this.mesh.visible = n > 0; if (!n) return; this.where.value.needsUpdate = true;
    const { want, have, tints, worn } = this; let i = 0, stale = this.was !== this.fine || n !== have.length;
    if (!stale) for (; i < n && !stale; i++) stale = want[i] !== have[i] || !(Math.abs(tints[i * 3] - worn[i * 3]) < .004 && Math.abs(tints[i * 3 + 1] - worn[i * 3 + 1]) < .004 && Math.abs(tints[i * 3 + 2] - worn[i * 3 + 2]) < .004);
    if (!stale) return; if (this.was !== this.fine) { this.made = new WeakMap(); have.length = 0; } this.was = this.fine;
    // While a wall comes down the list changes with nearly every picture, mostly at its end. What stands before the first change stays on the card as it is.
    let keep = 0; while (keep < n && want[keep] === have[keep] && tints[keep * 3] === worn[keep * 3] && tints[keep * 3 + 1] === worn[keep * 3 + 1] && tints[keep * 3 + 2] === worn[keep * 3 + 2]) keep++;
    const { starts } = this, from = keep ? starts[keep] : 0; starts[0] = 0; have.length = n; worn.length = n * 3;
    for (i = keep; i < n; i++) { const s = have[i] = want[i]; for (let c = 0; c < 3; c++) worn[i * 3 + c] = tints[i * 3 + c]; let g = this.made.get(s); if (!g) this.made.set(s, g = shardMesh(s, this.fine)); starts[i + 1] = starts[i] + g.raw.length; }
    const size = starts[n]; if (size > this.room) this.grow(size, from); const { position, normal, aCol, aHalf, aId } = this.mesh.geometry.attributes, pos = position.array, nor = normal.array, col = aCol.array, half = aHalf.array, id = aId.array;
    for (i = keep; i < n; i++) {
      const g = this.made.get(have[i])!, { of } = have[i]; let o = starts[i]; pos.set(g.pos, o * 3); nor.set(g.nor, o * 3);
      for (let j = 0; j < g.raw.length; j++, o++) { const raw = g.raw[j], k = raw ? 1.16 : 1; for (let c = 0; c < 3; c++) { col[o * 3 + c] = worn[i * 3 + c] * k; half[o * 3 + c] = raw ? 0 : of[c] / 2; } id[o] = i; }
    }
    this.mesh.geometry.setDrawRange(0, size); if (size > from) for (const a of [position, normal, aCol, aHalf, aId] as THREE.BufferAttribute[]) { a.addUpdateRange(from * a.itemSize, (size - from) * a.itemSize); a.needsUpdate = true; }
  }
  /** Room for so many corners and half as many again, with the first `keep` of them brought along. */
  private grow(size: number, keep: number) {
    const old = this.mesh.geometry, geo = new THREE.BufferGeometry(); this.room = Math.max(4096, Math.ceil(size * 1.5));
    for (const [k, c] of [['position', 3], ['normal', 3], ['aCol', 3], ['aHalf', 3], ['aS', 4], ['aId', 1]] as const) { const a = new THREE.BufferAttribute(new Float32Array(this.room * c), c); a.setUsage(THREE.DynamicDrawUsage); if (keep) (a.array as Float32Array).set((old.attributes[k].array as Float32Array).subarray(0, keep * c)); geo.setAttribute(k, a); }
    const kind = geo.attributes.aS.array; for (let o = 0; o < this.room; o++) { kind[o * 4] = S.stone; kind[o * 4 + 1] = 1; } // the same for all of them
    old.dispose(); this.mesh.geometry = geo;
  }
  dispose() { this.mesh.geometry.dispose(); this.where.value.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.customDepthMaterial?.dispose(); }
}
