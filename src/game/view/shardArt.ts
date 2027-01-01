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
export function wander(p: V3, scale: number) {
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
    // rings closing in on the middle, each with as many corners as its length asks for: on a great stone one fan would be all long thin splinters
    const R = Math.max(...line.map(p => far(p, mid))), rings = fine ? Math.max(1, Math.min(14, Math.round(R / (GRAIN * 1.2)))) : 1, up = facing(f.n), swell = Math.min(.05, Math.max(0, R - .45) * .06);
    const round = Array.from({ length: m + 1 }, (_, i) => i).map(i => (i ? far(line[i % m], line[i - 1]) : 0)); for (let i = 1; i <= m; i++) round[i] += round[i - 1];
    const ring = (r: number) => {
      if (r === rings) return { at: round.map(x => x / round[m]), p: [...line, line[0]] };
      const n = Math.max(5, Math.min(m, Math.round(m * r / rings))), at = Array.from({ length: n + 1 }, (_, j) => j / n); let i = 0;
      const p = at.map((u, j) => { while (i < m - 1 && round[i + 1] < u * round[m]) i++; const q = j === n ? line[0] : plus(line[i], plus(line[i + 1 < m ? i + 1 : 0], line[i], -1), (u * round[m] - round[i]) / (round[i + 1] - round[i] || 1)), o = plus(mid, plus(q, mid, -1), r / rings); return raise(o, r); });
      return { at, p };
    };
    const raise = (p: V3, r: number) => plus(p, f.n, up * (wander(p, 8) * RAGGED + wander(p, 21) * RAGGED * .45 + wander(p, 2.3) * swell * Math.min(1, (rings - r) / 3)));
    let inner = ring(1); if (rings > 1) { const c = raise(mid, 0); for (let j = 1; j < inner.p.length; j++) tri(c, inner.p[j - 1], inner.p[j], true); } else for (let i = 0; i < m; i++) tri(raise(mid, 0), line[i], line[(i + 1) % m], true);
    for (let r = 2; r <= rings; r++) {
      const outer = ring(r), I = inner.p.length - 1, O = outer.p.length - 1;
      for (let i = 0, o = 0; i < I || o < O;) if (i >= I || o < O && outer.at[o + 1] <= inner.at[i + 1]) { tri(inner.p[i], outer.p[o], outer.p[o + 1], true); o++; } else { tri(inner.p[i], outer.p[o], inner.p[i + 1], true); i++; }
      inner = outer;
    }
  }
  return out;
}

const ends = new Map<string, Shard>();
/** Stones that break the plain way, straight across, are drawn as shards too: the same stone with a crack at each end that broke. */
export function brokenOff(dims: V3, cut: readonly [boolean, boolean]): Shard {
  const key = `${dims.map(x => x.toFixed(3))} ${cut}`; let s = ends.get(key); if (s) return s;
  const more = .4, n = +cut[0] + +cut[1], of: V3 = [dims[0] + more * n, dims[1], dims[2]], cuts: number[] = [];
  if (cut[0]) cuts.push(-1, 0, 0, of[0] / 2 - more); if (cut[1]) cuts.push(1, 0, 0, of[0] / 2 - more);
  if (ends.size > 500) ends.clear(); ends.set(key, s = { of, cuts }); return s;
}

/** The row of a place that is empty: every corner of what stood there falls on one point, so nothing of it is drawn. */
const NOWHERE = new Float32Array(ROW); NOWHERE[15] = 1;
/** Where a shard stands in the buffers: from which corner on, how many, and the colour that is on the card. `seen` is the last picture it was in. */
interface Place { shard: Shard | null; at: number; n: number; raw: number[]; r: number; g: number; b: number; R: number; G: number; B: number; seen: number; /** the same shard once more */ twin: number }
// Every shard keeps its place for as long as it is there. While a wall comes down some go and others come with nearly every picture, and
// then only the new ones have to be sent. One that goes leaves a hole, and the rest close up once there are too many holes.
export class ShardArt {
  readonly mesh: THREE.Mesh; private places: Place[] = []; private of = new Map<Shard, number>(); private made = new WeakMap<Shard, ShardMesh>(); private turn = 0; private n = 0; private fresh = 0; /** corners in use, those of them that belong to nobody any more, and how many fit in */ private size = 0; private holes = 0; private room = 0;
  private rows = 64; private data = new Float32Array(this.rows * ROW); private where = { value: this.texture() }; fine = true; private was = true;
  constructor() {
    const { surface, shadow } = shardMaterials(this.where);
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), surface); this.mesh.customDepthMaterial = shadow; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.matrixAutoUpdate = false; this.mesh.raycast = () => {};
    (this.mesh as THREE.Mesh & { boundingSphere: THREE.Sphere }).boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); // or three would go through every corner to sort it, each time they change
  }
  private texture() { const t = new THREE.DataTexture(this.data, ROW / 4, this.rows, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }
  begin() { this.turn++; this.n = this.fresh = 0; }
  /** `m` is where the middle of the whole stone would be. The colour is that of the pen, and the only thing about a shard that may not change from picture to picture. */
  put(s: Shard, m: THREE.Matrix4) {
    const { places, turn } = this; let i = this.of.get(s) ?? -1, last = -1; while (i >= 0 && places[i].seen === turn) { last = i; i = places[i].twin; }
    if (i < 0) { i = places.length; places.push({ shard: s, at: -1, n: 0, raw: [], r: -1, g: -1, b: -1, R: 0, G: 0, B: 0, seen: turn, twin: -1 }); if (last < 0) this.of.set(s, i); else places[last].twin = i; this.fresh++; }
    if (i >= this.rows) { this.rows *= 2; const old = this.data; this.data = new Float32Array(this.rows * ROW); this.data.set(old); this.where.value.dispose(); this.where.value = this.texture(); }
    const p = places[i]; p.seen = turn; p.R = pen.r; p.G = pen.g; p.B = pen.b; this.n++; const d = this.data, e = m.elements, o = i * ROW; for (let k = 0; k < 16; k++) d[o + k] = e[k];
    d[o + 16] = pen.wear; d[o + 17] = pen.scorch; d[o + 18] = pen.seed; d[o + 19] = pen.sel; d[o + 20] = pen.ghost; d[o + 21] = pen.fire; d[o + 22] = -99; d[o + 23] = pen.heat === HOME ? 0 : pen.heat;
  }
  end() {
    const { n, turn } = this; this.mesh.visible = n > 0; if (!n) return; this.where.value.needsUpdate = true;
    let changed = this.fresh > 0, off = false; for (const p of this.places) if (p.seen !== turn) { if (p.shard) { this.leaves(p); changed = true; } } else if (!(Math.abs(p.R - p.r) < .004 && Math.abs(p.G - p.g) < .004 && Math.abs(p.B - p.b) < .004)) off = true;
    if (this.was !== this.fine) { this.made = new WeakMap(); this.was = this.fine; this.closeUp(); } else if (this.holes > Math.max(20000, this.size / 3) || this.places.length > 64 + 3 * n) this.closeUp(); else if (!changed && !off) return;
    const from = this.size; for (const p of this.places) if (p.shard && p.at < 0) { let g = this.made.get(p.shard); if (!g) this.made.set(p.shard, g = shardMesh(p.shard, this.fine)); p.at = this.size; p.n = g.raw.length; p.raw = g.raw; this.size += p.n; }
    const { size } = this; if (size > this.room) this.grow(size, from); const { position, normal, aCol, aHalf, aId } = this.mesh.geometry.attributes as Record<string, THREE.BufferAttribute>, pos = position.array, nor = normal.array, col = aCol.array, half = aHalf.array, id = aId.array;
    this.places.forEach((p, i) => {
      if (!p.shard) return; const isNew = p.at >= from, dyed = p.r !== p.R || p.g !== p.G || p.b !== p.B; if (!isNew && !dyed) return; const { raw, at } = p; p.r = p.R; p.g = p.G; p.b = p.B;
      for (let j = 0, o = at * 3; j < raw.length; j++, o += 3) { const k = raw[j] ? 1.16 : 1; col[o] = p.r * k; col[o + 1] = p.g * k; col[o + 2] = p.b * k; }
      if (!isNew) { if (raw.length) { aCol.addUpdateRange(at * 3, raw.length * 3); aCol.needsUpdate = true; } return; } // a little darker or paler than before
      const g = this.made.get(p.shard)!, { of } = p.shard; pos.set(g.pos, at * 3); nor.set(g.nor, at * 3); for (let j = 0; j < raw.length; j++) { const o = at + j; for (let c = 0; c < 3; c++) half[o * 3 + c] = raw[j] ? 0 : of[c] / 2; id[o] = i; }
    });
    this.mesh.geometry.setDrawRange(0, size); if (size > from) for (const a of [position, normal, aCol, aHalf, aId]) { a.addUpdateRange(from * a.itemSize, (size - from) * a.itemSize); a.needsUpdate = true; }
  }
  private leaves(p: Place) { const i = this.places.indexOf(p); if (this.of.get(p.shard!) === i) this.of.delete(p.shard!); p.shard = null; p.twin = -1; this.holes += p.n; this.data.set(NOWHERE, i * ROW); }
  /** Everybody still there moves up, and all of it is built and sent again. */
  private closeUp() {
    const { data } = this; this.of.clear(); this.size = this.holes = 0; let k = 0;
    this.places.forEach((p, i) => { if (!p.shard) return; if (i !== k) data.copyWithin(k * ROW, i * ROW, (i + 1) * ROW); this.places[k] = p; p.at = p.twin = -1; const first = this.of.get(p.shard); if (first === undefined) this.of.set(p.shard, k); else { let l = this.places[first]; while (l.twin >= 0) l = this.places[l.twin]; l.twin = k; } k++; }); this.places.length = k;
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
