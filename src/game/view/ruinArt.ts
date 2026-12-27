// What a village building breaks into, cut out of its own model, and what still stands without it. A wall in these models is a single skin, so every piece gets a back and an edge.
import * as THREE from 'three';
import { Batch } from './batch.ts';
import { CELLS, sag, stray, type CutKind, type Plane } from '../../sim/ruinCells.ts';
import { RUINS } from '../../sim/ruins.ts';
import type { Model } from './stonewatch.ts';

/** Position, normal, uv, and one bit for every cut it lies on. */
type Corner = number[];
const SKIN = .05, FINE = .3, EDGE = 1.55, BACK = .5;
const far = (p: Plane, v: Corner) => p.n[0] * v[0] + p.n[1] * v[1] + p.n[2] * v[2] - p.at + (p.rough ? p.rough * stray(v[0], v[1], v[2]) : 0);
const between = (a: Corner, b: Corner, u: number) => a.map((x, i) => x + (b[i] - x) * u);
const span = (a: Corner, b: Corner) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The triangles of a model with its roof sagging, none so long that a rough cut would be straight across it. They come a chunk at a time. */
export function* corners(source: THREE.BufferGeometry, chunk = 600): Generator<Corner[][]> {
  const p = source.getAttribute('position'), n = source.getAttribute('normal'), uv = source.getAttribute('uv'), ix = source.index!; let out: Corner[][] = [];
  const read = (i: number): Corner => { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); return [x, y - sag(x, y, z, 1), z, n.getX(i), n.getY(i), n.getZ(i), uv.getX(i), uv.getY(i), 0]; };
  const split = (a: Corner, b: Corner, c: Corner): void => {
    const ab = span(a, b), bc = span(b, c), ca = span(c, a), L = Math.max(ab, bc, ca); if (L < FINE) { out.push([a, b, c]); return; }
    if (L === ab) { const m = between(a, b, .5); split(a, m, c); split(m, b, c); } else if (L === bc) { const m = between(b, c, .5); split(b, m, a); split(m, c, a); } else { const m = between(c, a, .5); split(c, m, b); split(m, a, b); }
  };
  for (let i = 0; i < ix.count; i += 3) { split(read(ix.getX(i)), read(ix.getX(i + 1)), read(ix.getX(i + 2))); if (i % (chunk * 3) === 0 && i) { yield out; out = []; } }
  yield out;
}
/** What of these triangles lies inside a cell. */
export function within(tris: Corner[][], planes: Plane[]): Corner[][] {
  for (const [i, plane] of planes.entries()) {
    const next: Corner[][] = [];
    for (const t of tris) {
      const d = t.map(v => far(plane, v)); if (d[0] >= 0 && d[1] >= 0 && d[2] >= 0) { next.push(t); continue; } if (d[0] < 0 && d[1] < 0 && d[2] < 0) continue;
      const poly: Corner[] = [];
      for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], da = d[k], db = d[(k + 1) % 3]; if (da >= 0) poly.push(a); if (da >= 0 !== db >= 0) { const c = between(a, b, da / (da - db)); c[8] = a[8] & b[8] | 1 << i; poly.push(c); } }
      for (let k = 2; k < poly.length; k++) next.push([poly[0], poly[k - 1], poly[k]]);
    }
    tris = next;
  }
  return tris;
}
/** The skin with a back to it and an edge where it was torn. Weight in `aS.w` is 0: the shader has nothing left to cut. */
export function solid(tris: Corner[][], frame?: THREE.Matrix4): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [];
  const put = (v: Corner, x: number, y: number, z: number, nx: number, ny: number, nz: number, shade: number) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(v[6], v[7]); const c = 1.18 * shade; col.push(c, c, c); };
  const outer = (v: Corner, k = 1) => put(v, v[0], v[1], v[2], v[3], v[4], v[5], k), inner = (v: Corner, k = BACK) => put(v, v[0] - v[3] * SKIN, v[1] - v[4] * SKIN, v[2] - v[5] * SKIN, -v[3], -v[4], -v[5], k);
  for (const [a, b, c] of tris) {
    outer(a); outer(b); outer(c); inner(a); inner(c); inner(b);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) if (p[8] & q[8]) { outer(p, EDGE); inner(p, EDGE); inner(q, EDGE); outer(p, EDGE); inner(q, EDGE); outer(q, EDGE); }
  }
  const n = pos.length / 3, surf = new Float32Array(n * 4), geo = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) surf[i * 4 + 1] = 1;
  for (const [k, a, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['aCol', col, 3], ['aS', surf, 4], ['aOff', new Float32Array(n * 3), 3]] as const) geo.setAttribute(k, new THREE.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), size));
  if (frame) geo.applyMatrix4(frame); geo.addGroup(0, n, 0); return geo;
}
const blank = () => new Batch(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), { cap: 2 });
interface Broken { bits: Batch[]; /** what stands without its roof, and without its walls */ left: [Batch, Batch]; model?: Model; work?: Generator<void>; done: boolean }
/** One batch for each part, cut once a building of its kind is hit. */
export class RuinArt {
  readonly of = Object.fromEntries(Object.entries(CELLS).map(([k, cells]) => [k, { bits: cells.map(blank), left: [blank(), blank()], done: false }])) as unknown as Record<CutKind, Broken>;
  readonly all = Object.values(this.of).flatMap(o => [...o.bits, ...o.left]);
  install(kind: CutKind, model: Model) { this.of[kind].model = model; }
  has(kind: string): kind is CutKind { return !!this.of[kind as CutKind]?.model; }
  /** Cuts a little more of a building that has been hit, so that nothing is left to do in the frame its roof comes off. Called once for each time it is drawn. */
  prepare(kind: CutKind) { const o = this.of[kind]; if (!o.done) (o.work ??= this.cut(kind)).next(); }
  private finish(kind: CutKind) { const o = this.of[kind]; if (!o.done) for (const _ of o.work ??= this.cut(kind)); return o; }
  private *cut(kind: CutKind): Generator<void> {
    const o = this.of[kind], { geometry, materials } = o.model!, tris: Corner[][] = [], parts: Corner[][][] = [];
    for (const some of corners(geometry)) { tris.push(...some); yield; }
    for (const [i, c] of CELLS[kind].entries()) {
      const { at, turn } = RUINS[kind][i]; parts.push(within(tris, c.planes));
      o.bits[i].install({ geometry: solid(parts[i], new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion(...turn), new THREE.Vector3(1, 1, 1)).invert()), materials }, true); yield;
    }
    for (const s of [1, 2] as const) { o.left[s - 1].install({ geometry: solid(parts.filter((_, i) => CELLS[kind][i].stage > s).flat()), materials }, true); yield; }
    o.done = true; o.work = undefined;
  }
  bit(kind: CutKind, i: number, m: THREE.Matrix4) { this.finish(kind).bits[i]?.put(m); }
  stump(kind: CutKind, stage: 1 | 2, m: THREE.Matrix4) { this.finish(kind).left[stage - 1].put(m); }
}
