// Modelling kit: bevelled boxes, poles and cloth collected into one geometry with colour, surface and bevel data per corner.
import * as THREE from 'three';
import { ARCH, RACK, SPEC } from '../../sim/model.ts';
import { taper } from '../../sim/ashlar.ts';
import { SPIKE } from '../../sim/spikes.ts';
import { hash } from '../../sim/math.ts';
import { ROOF, roofRise } from '../../sim/model.ts';
import { MAT_TIE, S, type Surf } from './material.ts';
import { OWN, SLAB } from './field.ts';
import { PIT } from './pitfall.ts';

export const COL = {
  bark: '#84603c', barkB: '#745236', cutWood: '#e2bd86', sawn: '#a97c49', sawnB: '#94693c', dark: '#4e3826', frame: '#5c4330',
  stone: '#bdb7a6', block: '#a9a597', wedge: '#c4b795', rock: '#7a7a74', boulder: '#6b6963', golem: '#4a4b48', mortar: '#b9b09a',
  iron: '#3c444b', ironL: '#69737b', rope: '#cdb583', hide: '#7d5a3a', hideB: '#93704b',
  pitch: '#2a3439', chalk: '#e9e2cf', ochre: '#d6943c', verd: '#4f9c82', verdD: '#2f6b5a', ember: '#b8402a', emberD: '#7c2a20', soot: '#2b2523', skin: '#d9a781', bronze: '#c98f3c',
};
type P3 = [number, number, number];
export interface Put { c?: string; s?: Surf; /** sort of stone, else common cut stone */ slab?: keyof typeof SLAB; /** grain runs along x, y or z */ ax?: 0 | 1 | 2; /** takes the instance colour */ tint?: boolean; at?: P3; r?: P3; k?: number | P3 }
const v = new THREE.Vector3(), o3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), col = new THREE.Color();
/** The normals of loose triangles. The rounded edge of a shape one metre big is nothing but aOff until the shader spreads it out, so there the corners as they will be
 *  tell which way it faces. Without that its normal has no length, the shader makes no number of it, and every edge is drawn black. */
export function facing(g: THREE.BufferGeometry) {
  g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, o = g.attributes.aOff, at = [0, 1, 2].map(() => new THREE.Vector3());
  for (let i = 0; i < n.count; i += 3) {
    if (n.getX(i) || n.getY(i) || n.getZ(i)) continue;
    at.forEach((q, j) => q.set(p.getX(i + j) * 4 + o.getX(i + j), p.getY(i + j) * 4 + o.getY(i + j), p.getZ(i + j) * 4 + o.getZ(i + j)));
    const [a, b, c] = at; b.sub(a); c.sub(a); b.cross(c).normalize(); for (let j = 0; j < 3; j++) n.setXYZ(i + j, b.x, b.y, b.z);
  }
  return g;
}
export class Kit {
  get vertices() { return this.pos.length / 3; }
  /** Put on every corner that brings no sway of its own. Buildings use it for their stages, see RISE in material.ts. */
  w = 0; private g: THREE.Matrix4 | null = null; private gq = new THREE.Quaternion(); private flip = false;
  /** Stones carry a number of their own where wood has its grain, so that each is cut from another piece of the slab, see field.ts. */
  private stones = 0; private pos: number[] = []; private col: number[] = []; private s: number[] = []; private off: number[] = [];
  /** Corners as [x, y, z, offX, offY, offZ, sway] in triples. */
  raw(pts: number[][], p: Put = {}) {
    const k = p.k ?? 1, sc: P3 = typeof k === 'number' ? [k, k, k] : k; qt.setFromEuler(eu.set(...(p.r ?? [0, 0, 0]))); m4.compose(v.set(...(p.at ?? [0, 0, 0])), qt, o3.set(...sc)); if (this.g) { m4.premultiply(this.g); qt.premultiply(this.gq); }
    col.set(p.c ?? '#ffffff'); const surf = p.s === 'wood' && (p.c === COL.bark || p.c === COL.barkB) ? S.bark : S[p.s ?? 'plain'], ax = surf === S.stone ? OWN * (p.slab ? SLAB[p.slab] : 1) + hash(++this.stones, 7) : p.ax ?? 1;
    for (const a of pts) {
      v.set(a[0], a[1], a[2]).applyMatrix4(m4); this.pos.push(v.x, v.y, v.z); v.set(a[3] ?? 0, a[4] ?? 0, a[5] ?? 0).applyQuaternion(qt); this.off.push(v.x, v.y, v.z);
      this.col.push(col.r, col.g, col.b); this.s.push(surf, this.flip && ax !== 1 && ax < OWN ? 2 - ax : ax, p.tint ? 1 : 0, a[6] ?? this.w);
    }
    return this;
  }
  /** Models f in a frame of its own, turned by ry quarter turns and then moved. */
  group(x: number, y: number, z: number, turns: number, f: () => void) { this.gq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (turns * Math.PI) / 2); this.g = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), this.gq, new THREE.Vector3(1, 1, 1)); this.flip = Math.abs(turns % 2) === 1; f(); this.g = null; this.flip = false; return this; }
  /** Parts added from here on appear when the work has come this far, see RISE. */
  on(stage: number, loss = 0) { this.w = -(stage + 2 * loss); return this; }
  geo(g: THREE.BufferGeometry, p: Put = {}) { const n = g.index ? g.toNonIndexed() : g, a = n.getAttribute('position'), pts: number[][] = []; for (let i = 0; i < a.count; i++) pts.push([a.getX(i), a.getY(i), a.getZ(i)]); return this.raw(pts, p); }
  /** Bevelled box in metres. With unit set, the box is 1 m a side and the bevel keeps its size when stretched. */
  box(w: number, h: number, d: number, p: Put = {}, bevel = 0.02, unit = false) {
    const H = [w / 2, h / 2, d / 2], b = Math.min(bevel, ...(unit ? [1] : H.map(x => x * 0.6))), tri: number[][] = [];
    const at = (s: number[], k: number) => { const q: number[] = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 3; i++) { const cut = i === k ? 0 : -s[i] * b; q[i] = s[i] * H[i] + (unit ? 0 : cut); q[i + 3] = unit ? cut : 0; } return q; };
    const full = (q: number[]) => [q[0] * 4 + q[3], q[1] * 4 + q[4], q[2] * 4 + q[5]];
    const t = (a: number[], x: number[], c: number[]) => { const A = full(a), B = full(x), C = full(c), u = B.map((e, i) => e - A[i]), w2 = C.map((e, i) => e - A[i]), n = [u[1] * w2[2] - u[2] * w2[1], u[2] * w2[0] - u[0] * w2[2], u[0] * w2[1] - u[1] * w2[0]]; tri.push(...(n[0] * A[0] + n[1] * A[1] + n[2] * A[2] > 0 ? [a, x, c] : [a, c, x])); };
    const sg = [-1, 1];
    for (let k = 0; k < 3; k++) for (const e of sg) { const i = (k + 1) % 3, j = (k + 2) % 3, c = (a: number, z: number) => { const s = [0, 0, 0]; s[k] = e; s[i] = a; s[j] = z; return at(s, k); }; t(c(-1, -1), c(1, -1), c(1, 1)); t(c(-1, -1), c(1, 1), c(-1, 1)); }
    for (let k = 0; k < 3; k++) for (const a of sg) for (const z of sg) { const i = (k + 1) % 3, j = (k + 2) % 3, c = (e: number, f: number) => { const s = [0, 0, 0]; s[k] = e; s[i] = a; s[j] = z; return at(s, f); }; t(c(-1, i), c(1, i), c(1, j)); t(c(-1, i), c(1, j), c(-1, j)); }
    for (const a of sg) for (const x of sg) for (const z of sg) t(at([a, x, z], 0), at([a, x, z], 1), at([a, x, z], 2));
    return this.raw(tri, p);
  }
  pole(rt: number, rb: number, h: number, n = 8, p: Put = {}) { return this.geo(new THREE.CylinderGeometry(rt, rb, h, n), p); }
  /** A pole between two points. */
  bar(a: P3, b: P3, r: number, p: Put = {}, n = 6) { v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = v.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()), e = new THREE.Euler().setFromQuaternion(q); return this.pole(r, r, L, n, { ...p, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: [e.x, e.y, e.z] }); }
  /** A squared timber between two points. */
  timber(a: P3, b: P3, w: number, p: Put = {}) { v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = v.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()), e = new THREE.Euler().setFromQuaternion(q); return this.box(w, L, w, { s: 'wood', c: COL.sawn, ...p, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: [e.x, e.y, e.z] }); }
  ball(r: number, p: Put = {}, detail = 1, rough = 0, seed = 1) {
    const g = new THREE.IcosahedronGeometry(r, detail), a = g.getAttribute('position');
    if (rough) for (let i = 0; i < a.count; i++) { const k = 1 + (hash(Math.round(a.getX(i) * 997) + seed * 31, Math.round(a.getY(i) * 991) * 7 + Math.round(a.getZ(i) * 983)) - 0.5) * rough; a.setXYZ(i, a.getX(i) * k, a.getY(i) * k, a.getZ(i) * k); }
    return this.geo(g, p);
  }
  wheel(r: number, w: number, p: Put = {}) { // axle along x
    const [x, y, z] = p.at ?? [0, 0, 0]; this.geo(new THREE.TorusGeometry(r - 0.035, 0.05, 5, 12).rotateY(Math.PI / 2).scale(w / 0.1, 1, 1), { c: COL.dark, s: 'wood', ax: 0, ...p });
    for (let i = 0; i < 3; i++) this.box(w * 0.5, r * 1.9, 0.07, { c: COL.sawnB, s: 'wood', at: [x, y, z], r: [(i * Math.PI) / 3, 0, 0] }, 0.01); return this.pole(0.07, 0.07, w * 1.5, 7, { c: COL.iron, s: 'iron', at: [x, y, z], r: [0, 0, Math.PI / 2] });
  }
  /** Cloth hanging from its x = 0 edge, free along +x. */
  cloth(w: number, h: number, p: Put = {}, cut: 'square' | 'tail' | 'point' = 'square', sway = 1) {
    const n = 14, pts: number[][] = [], q = (i: number, y: number) => [(i / n) * w, y * (h / 2) * (cut === 'point' ? 1 - (i / n) * 0.92 : 1), w * .028 * Math.sin(i * .89 + y * .54) * (i / n), 0, 0, 0, (i / n) * sway];
    const quad = (i: number, a: number, b: number, c: number, d: number) => pts.push(q(i, a), q(i + 1, b), q(i + 1, c), q(i, a), q(i + 1, c), q(i, d));
    for (let i = 0; i < n; i++) { const t = cut === 'tail' ? Math.max(0, i - 8) / 6 : 0, u = cut === 'tail' ? Math.max(0, i - 7) / 6 : 0; if (u > 0) { quad(i, t, u, 1, 1); quad(i, -1, -1, -u, -t); } else quad(i, -1, -1, 1, 1); }
    return this.raw(pts, p);
  }
  done() {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('aCol', f(this.col, 3)); g.setAttribute('aS', f(this.s, 4)); g.setAttribute('aOff', f(this.off, 3)); return facing(g);
  }
}
const kit = (f: (k: Kit) => void) => { const k = new Kit(); f(k); return k.done(); };
const PI = Math.PI;

// ---- pieces, unit sized where they can break ----
/** Unit radius and height. Uneven bark facets, slight taper, knots, pale end grain. */
export const logGeo = () => kit(k => {
  const n = 11, rows = [-0.5, -0.22, 0.1, 0.5], p = (i: number, r: number) => { const a = (i / n) * PI * 2 + rows[r] * 0.12, w = (1.03 - (rows[r] + 0.5) * 0.06) * (i % 2 ? 1 : 0.93) * (0.97 + 0.06 * hash(i % n, r)); return [Math.cos(a) * w, rows[r], Math.sin(a) * w]; };
  for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) k.raw([p(i, r), p(i, r + 1), p(i + 1, r + 1), p(i, r), p(i + 1, r + 1), p(i + 1, r)], { s: 'bark', tint: true, c: i % 4 === 0 ? '#d8d0c6' : '#ffffff' });
  for (const r of [0, 3]) for (let i = 0; i < n; i++) {
    const a = p(i, r), b = p(i + 1, r), y = rows[r], A = [a[0] * 0.86, y, a[2] * 0.86], B = [b[0] * 0.86, y, b[2] * 0.86], up = r === 3, f = (...q: number[][]) => (up ? q : [...q].reverse());
    k.raw(f([0, y, 0], B, A), { s: 'wood', c: COL.cutWood }); k.raw(f(A, B, b, A, b, a), { s: 'wood', c: '#7d5532' });
  }
  for (const [a, y, s] of [[0.8, 0.17, 1], [3.3, -0.2, 0.8]]) { const g = new THREE.CylinderGeometry(0.028, 0.05, 0.07, 5).toNonIndexed().rotateZ(-PI / 2).scale(s, s, s).rotateY(-a), q = g.getAttribute('position'), pts: number[][] = []; for (let i = 0; i < q.count; i++) pts.push([Math.cos(a) * 0.95, y, Math.sin(a) * 0.95, q.getX(i), q.getY(i), q.getZ(i)]); k.raw(pts, { s: 'wood', tint: true, c: '#e8c090' }); }
});
/** Squared, carved timber for the bell frame. */
export const frameGeo = () => kit(k => {
  k.box(1.72, 1, 1.72, { s: 'wood', c: '#ffffff', tint: true }, 0.035, true);
  for (const y of [-0.5, 0.5]) { const pts: number[][] = [], s = -Math.sign(y); for (const [h, t, c] of [[0.13, 0.012, COL.verdD], [0.2, 0.02, COL.ochre]] as const) { pts.length = 0; const b = new THREE.BoxGeometry(1.74, 0, 1.74).toNonIndexed(), q = b.getAttribute('position'), e = new THREE.BoxGeometry(2, 1, 2).toNonIndexed().getAttribute('position'); for (let i = 0; i < q.count; i++) pts.push([q.getX(i), y, q.getZ(i), Math.sign(e.getX(i)) * t, s * h + e.getY(i) * 0.07, Math.sign(e.getZ(i)) * t]); k.raw(pts, { c, s: c === COL.ochre ? 'bronze' : 'plain' }); } }
});
/** Torn fibres on a broken end, pointing up. */
export const splinterGeo = () => kit(k => {
  const n = 9; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, b = ((i + 1) / n) * PI * 2, h = 0.35 + 1.3 * hash(i, 4), m = (a + b) / 2 + 0.2, t = [Math.cos(m) * 0.72, h, Math.sin(m) * 0.72], A = [Math.cos(a) * 0.97, -0.05, Math.sin(a) * 0.97], B = [Math.cos(b) * 0.97, -0.05, Math.sin(b) * 0.97], O = [0, 0.12, 0]; k.raw([B, A, t, O, B, t, A, O, t], { s: 'wood', c: i % 2 ? COL.cutWood : '#d1a468' }); }
});
// Trapezoidal radial stones fit together without overlapping at the inner edge.
export const ringStoneGeo = () => {
  const geo = stoneGeo(),
    p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getZ(i) < 0) p.setX(i, p.getX(i) * taper);
  return facing(geo);
};
export const stoneGeo = () => kit(k => k.box(1, 1, 1, { s: 'stone', c: '#ffffff', tint: true }, 0.028, true));
export const brokenGeo = () => kit(k => { // rough face on a cracked stone, pointing +x, unit cross section
  const n = 4, q = (i: number, j: number) => [i && j && i < n && j < n ? (hash(i * 7, j) - 0.35) * 0.11 : 0, j / n - 0.5, i / n - 0.5, 0, (j ? (j === n ? -1 : 0) : 1) * 0.02, (i ? (i === n ? -1 : 0) : 1) * 0.02];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) k.raw([q(i, j), q(i, j + 1), q(i + 1, j + 1), q(i, j), q(i + 1, j + 1), q(i + 1, j)], { s: 'stone', tint: true, c: '#e9e2d2' });
});
export const wedgeGeo = () => kit(k => {
  const o = ARCH.outerChord / 2, i = o * ARCH.taper, h = 0.25, z = 0.25, b = 0.022, P = (x: number, y: number, e: number): [number, number, number] => [x, y, e];
  const front: P3[] = [P(-i + b, -h + b, z), P(i - b, -h + b, z), P(o - b, h - b, z), P(-o + b, h - b, z)], rim: P3[] = [P(-i, -h, z - b), P(i, -h, z - b), P(o, h, z - b), P(-o, h, z - b)], put = { s: 'stone', c: '#ffffff', tint: true } as Put;
  for (const s of [1, -1]) { const f = front.map(a => [a[0], a[1], a[2] * s]), r = rim.map(a => [a[0], a[1], a[2] * s]), w = (...q: number[][]) => (s > 0 ? q : [...q].reverse()); k.raw(w(f[0], f[1], f[2], f[0], f[2], f[3]), put); for (let a = 0; a < 4; a++) { const c = (a + 1) % 4; k.raw(w(r[a], r[c], f[c], r[a], f[c], f[a]), put); } }
  for (let a = 0; a < 4; a++) { const c = (a + 1) % 4, A = rim[a], C = rim[c], B = [A[0], A[1], -A[2]], D = [C[0], C[1], -C[2]]; k.raw([A, B, D, A, D, C], put); }
});
// Oak boards on a pair of cross rails, with the iron heads facing out.
export const merlonGeo = () => kit(k => {
  for (let i = -1; i <= 1; i++) k.box(0.32, 1, 0.68, { at: [i * 0.333, 0, 0.15], s: 'wood', ax: 1, tint: true, c: i ? '#f1dcc5' : '#fff4e2' }, 0.024, true);
  for (const y of [-0.31, 0.31]) {
    k.box(0.98, 0.14, 0.32, { at: [0, y, -0.34], s: 'wood', ax: 0, c: COL.dark }, 0.015, true);
    for (const x of [-0.335, 0, 0.335]) k.box(0.07, 0.05, 0.08, { at: [x, y, 0.5], s: 'iron', c: COL.iron }, 0.01, true);
  }
});
/** Deck of n boards along x on two battens, unit sized. */
export const deckGeo = (n: number) => kit(k => {
  for (let i = 0; i < n; i++) k.box(1, n > 1 ? 0.66 : 1, 1 / n, { at: [0, n > 1 ? 0.17 : 0, (i + 0.5) / n - 0.5], s: 'wood', ax: 0, tint: true, c: ['#ffffff', '#e2d6c8', '#f3ebdf', '#d5c8b6'][i % 4] }, 0.012, true);
  if (n > 1) for (const x of [-0.36, 0.36]) { k.box(0.07, 0.36, 0.96, { at: [x, -0.32, 0], s: 'wood', ax: 2, tint: true, c: '#a58a70' }, 0.006, true); for (let i = 0; i < n; i++) k.box(0.016, 0.1, 0.034, { at: [x, 0.5, (i + 0.5) / n - 0.5], s: 'iron', c: COL.iron }, 0.002, true); }
});
/** A square metre of a floor laid with slates in rows, each a little out of line with the next. The box is 1 x 1 x 1 and stretched to the slab. */
export const slateFloorGeo = () => kit(k => {
  k.box(1, 0.8, 1, { s: 'stone', c: '#454f59', at: [0, -0.1, 0] }, 0.004);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 2; i++) { const q = r * 2 + i, cut = r % 2 ? 0.58 : 0.42, w = i ? 1 - cut : cut; k.box(w - 0.012, 0.3, 1 / 3 - 0.012, { s: 'stone', c: ['#5d6b78', '#6c7884', '#525e6b', '#747d85', '#616b73', '#68747c'][q], at: [i ? cut / 2 : (cut - 1) / 2, 0.33 + 0.02 * hash(q, 2), (r + 0.5) / 3 - 0.5] }, 0.008); }
});
/** One metre of a gabled roof, its ridge along x and its middle at the origin: rafters and purlins, under wet hides laced down with cord or under rows of slates. `bare`: only the timber and the ridge, the covering comes from roofSkins.ts. */
export const roofGeo = (deep: number, slate: boolean, bare = false) => kit(k => {
  const rise = roofRise(deep), low = -(rise + ROOF.eave) / 2, foot = low + ROOF.eave, half = deep / 2, run = Math.hypot(half, rise), a = Math.atan2(rise, half);
  // from the ridge down to the eaves: `u` metres down the slope, `up` metres off it
  const on = (s: number, x: number, u: number, up: number): P3 => [x, foot + rise - Math.sin(a) * u + Math.cos(a) * up, s * (Math.cos(a) * u + Math.sin(a) * up)], lie = (s: number): P3 => [s * a, 0, 0];
  for (const x of [-0.44, 0.44]) { k.box(0.1, 0.12, deep - 0.06, { s: 'wood', c: COL.sawn, ax: 2, at: [x, low + 0.06, 0] }, 0.012); k.box(0.08, rise - 0.1, 0.08, { s: 'wood', c: COL.sawnB, at: [x, foot + (rise - 0.1) / 2, 0] }, 0.01); for (const s of [-1, 1]) k.box(0.09, 0.08, run - 0.05, { s: 'wood', c: COL.sawnB, ax: 2, at: on(s, x, run / 2, -0.1), r: lie(s) }, 0.012); }
  for (const s of [-1, 1]) for (const u of [0.08, run / 2, run - 0.08]) k.box(1, 0.05, 0.08, { s: 'wood', c: COL.sawn, ax: 0, at: on(s, 0, u, -0.05), r: lie(s) }, 0.008);
  if (slate) {
    const rows = Math.round(run / 0.24), w = 1 / 3;
    for (const s of [-1, 1]) {
      k.box(1, 0.02, run, { s: 'wood', c: COL.dark, ax: 2, at: on(s, 0, run / 2, -0.015), r: lie(s) }, 0.004);
      if (!bare) for (let r = 0; r < rows; r++) for (let i = 0; i < 3; i++) { const q = r * 3 + i + (s > 0 ? 50 : 0), off = r % 2 ? 0.045 : -0.045; k.box(w - 0.014, 0.022, 0.31, { s: 'stone', c: ['#5d6b78', '#6c7884', '#525e6b', '#747d85'][Math.floor(hash(q, 5) * 4)], at: on(s, (i - 1) * w + off, (r + 0.55) * (run / rows), 0.018 + 0.012 * hash(q, 2)), r: [s * (a - 0.07), 0, (hash(q, 3) - 0.5) * 0.03] }, 0.006); }
      k.box(1, 0.035, 0.2, { s: 'stone', c: '#4d5863', at: on(s, 0, 0.07, 0.05), r: lie(s) }, 0.008);
    }
  } else for (const s of [-1, 1]) {
    k.box(1, 0.03, run, { s: 'hide', c: COL.hide, ax: 2, at: on(s, 0, run / 2, 0), r: lie(s) }, 0.01);
    if (bare) continue;
    for (const [i, x] of [-0.25, 0.25].entries()) { const q = i + (s > 0 ? 9 : 0) + deep * 3; k.box(0.54, 0.03, run + 0.05 + 0.06 * hash(q, 1), { s: 'hide', c: [COL.hide, COL.hideB, '#6b4b30'][Math.floor(hash(q, 4) * 3)], ax: 2, at: on(s, x, run / 2 + 0.04, 0.022 + i * 0.012), r: [s * a, 0, (hash(q, 6) - 0.5) * 0.03] }, 0.014); }
    k.bar(on(s, -0.02, 0, 0.055), on(s, -0.02, run + 0.05, 0.055), 0.012, { s: 'rope', c: COL.rope }, 5); k.bar(on(s, -0.5, run * 0.62, 0.055), on(s, 0.5, run * 0.62, 0.055), 0.012, { s: 'rope', c: COL.rope }, 5);
  }
  if (!slate) k.pole(0.05, 0.05, 1, 8, { s: 'wood', c: COL.sawnB, at: [0, foot + rise + 0.04, 0], r: [0, 0, Math.PI / 2] });
});
/** A rock as it comes out of the ground, until its scan is there. */
export const roughGeo = (i: number) => kit(k => k.ball(1, { s: 'rock', c: ['#756d60', '#6c675d', '#7a7264'][i], k: [1.22, .9, 1.1] }, 1, .5, i * 5 + 2));
export const boulderGeo = () => kit(k => k.ball(1, { s: 'stone', c: '#ffffff', tint: true }, 2, 0.17, 3));
export const rockGeo = () => kit(k => k.ball(1, { s: 'rock', c: '#ffffff', tint: true }, 1, 0.5, 5));
export const bellGeo = () => {
  const g = new THREE.LatheGeometry([[0, 0.5], [0.12, 0.5], [0.2, 0.46], [0.27, 0.36], [0.3, 0.3], [0.31, 0.285], [0.305, 0.26], [0.325, 0.1], [0.36, -0.1], [0.43, -0.28], [0.445, -0.3], [0.45, -0.33], [0.53, -0.42], [0.6, -0.5], [0.565, -0.515], [0.5, -0.46], [0.38, -0.25], [0.28, 0.15], [0, 0.34]].map(([x, y]) => new THREE.Vector2(x * 0.62, y * 0.72)), 28), k = new Kit(); k.geo(g, { c: COL.bronze, s: 'bronze' });
  k.pole(0.06, 0.045, 0.12, 8, { c: COL.bronze, s: 'bronze', at: [0, 0.4, 0] }); const d = k.done(), n = d.getAttribute('normal'), src = g.toNonIndexed().getAttribute('normal'); for (let i = 0; i < src.count; i++) n.setXYZ(i, src.getX(i), src.getY(i), src.getZ(i)); return d;
};
/** Clapper, yoke and pull rope, hung inside the bell. */
export const clapperGeo = () => kit(k => { k.bar([0, 0.2, 0], [0, -0.36, 0], 0.018, { c: COL.iron, s: 'iron' }).ball(0.065, { c: COL.iron, s: 'iron', at: [0, -0.37, 0] }).bar([0, -0.4, 0], [0.02, -0.95, 0.01], 0.013, { c: COL.rope, s: 'rope' }).ball(0.035, { c: COL.ember, at: [0.02, -0.97, 0.01] }); for (const x of [-0.07, 0.07]) k.box(0.035, 0.32, 0.07, { c: COL.iron, s: 'iron', at: [x, 0.5, 0] }, 0.006); });

// ---- fastenings. Radius 1 is the log they hug; thickness stays in metres ----
const coil = (k: Kit, y: number, t: number, p: Put, n = 9) => { const m = 4, q = (i: number, j: number) => { const a = (i / n) * PI * 2, b = (j / m) * PI * 2 + 0.78, r = Math.cos(b) * t; return [Math.cos(a), 0, Math.sin(a), Math.cos(a) * (r + t * 0.6), y + Math.sin(b) * t, Math.sin(a) * (r + t * 0.6)]; }; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) k.raw([q(i, j), q(i, j + 1), q(i + 1, j + 1), q(i, j), q(i + 1, j + 1), q(i + 1, j)], p); };
export const ropeGeo = () => kit(k => { for (let i = 0; i < 4; i++) coil(k, (i - 1.5) * 0.042, 0.021, { s: 'rope', c: i % 2 ? '#bfa573' : COL.rope }); });
const band = (k: Kit, h: number, t: number, p: Put, n = 10) => { for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, b = ((i + 1) / n) * PI * 2, q = (e: number, y: number, o: number) => [Math.cos(e), 0, Math.sin(e), Math.cos(e) * o, y, Math.sin(e) * o]; k.raw([q(a, -h, t), q(a, h, t), q(b, h, t), q(a, -h, t), q(b, h, t), q(b, -h, t), q(a, h, t), q(a, h, 0), q(b, h, 0), q(a, h, t), q(b, h, 0), q(b, h, t), q(a, -h, 0), q(a, -h, t), q(b, -h, t), q(a, -h, 0), q(b, -h, t), q(b, -h, 0)], p); } };
const studs = (k: Kit, n: number, y: number, o: number) => { for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * PI * 2, g = new THREE.OctahedronGeometry(0.024).getAttribute('position'), pts: number[][] = []; for (let j = 0; j < g.count; j++) pts.push([Math.cos(a), 0, Math.sin(a), g.getX(j) + Math.cos(a) * o, g.getY(j) + y, g.getZ(j) + Math.sin(a) * o]); k.raw(pts, { s: 'iron', c: COL.ironL }); } };
export const strapGeo = () => kit(k => { band(k, 0.055, 0.016, { s: 'iron', c: COL.iron }); studs(k, 6, 0, 0.02); });
/** A wide bolted collar: the iron bracket, which holds a timber at its angle. */
export const collarGeo = () => kit(k => { band(k, .085, .035, { s: 'iron', c: '#66717a' }, 12); for (const y of [-.05, .05]) studs(k, 6, y, .045); });
export const footRopeGeo = () => kit(k => { for (let i = 0; i < 3; i++) coil(k, 0.1 + i * 0.042, 0.021, { s: 'rope', c: i % 2 ? '#bfa573' : COL.rope }); for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + 0.78, c = Math.cos(a), s = Math.sin(a), peg = new THREE.CylinderGeometry(0.022, 0.016, 0.2, 5).toNonIndexed().getAttribute('position'), pts: number[][] = []; for (let j = 0; j < peg.count; j++) pts.push([c, 0, s, peg.getX(j) + c * 0.17, peg.getY(j) + 0.07, peg.getZ(j) + s * 0.17]); k.raw(pts, { s: 'wood', c: COL.sawnB }); const w = 0.012; k.raw([[c, 0, s, c * 0.02 - s * w, 0.18, s * 0.02 + c * w], [c, 0, s, c * 0.02 + s * w, 0.18, s * 0.02 - c * w], [c, 0, s, c * 0.17, 0.14, s * 0.17]], { s: 'rope', c: COL.rope }); k.raw([[c, 0, s, c * 0.02 + s * w, 0.18, s * 0.02 - c * w], [c, 0, s, c * 0.02 - s * w, 0.18, s * 0.02 + c * w], [c, 0, s, c * 0.17, 0.14, s * 0.17]], { s: 'rope', c: COL.rope }); } });
export const footIronGeo = () => kit(k => { band(k, 0.14, 0.018, { s: 'iron', c: COL.iron }); studs(k, 8, 0.09, 0.02); for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2 + 0.78, g = new THREE.BoxGeometry(0.16, 0.03, 0.09).toNonIndexed().rotateY(-a).getAttribute('position'), pts: number[][] = []; for (let j = 0; j < g.count; j++) pts.push([Math.cos(a), 0, Math.sin(a), g.getX(j) + Math.cos(a) * 0.08, g.getY(j) + 0.02, g.getZ(j) + Math.sin(a) * 0.08]); k.raw(pts, { s: 'iron', c: COL.ironL }); } });
/** One length of loose rope and one plate of torn iron, for joins that have given way. */
export const strandGeo = () => kit(k => k.pole(0.5, 0.5, 1, 6, { s: 'rope', c: '#ffffff', tint: true }));
/** A sliver of torn wood, pointed at both ends. */
export const sliverGeo = () => kit(k => k.pole(0.12, 0.5, 0.55, 4, { s: 'wood', c: '#ffffff', tint: true, at: [0, 0.225, 0] }).pole(0.5, 0.06, 0.45, 4, { s: 'wood', c: '#ffffff', tint: true, at: [0, -0.275, 0] }));
export const scrapGeo = (c = '#66717a') => kit(k => k.box(1, 1, 1, { s: 'iron', c }, 0.002));
/** Ring of loose earth where a post goes into the ground. */
export const moundGeo = () => kit(k => { const n = 9, q = (i: number, e: number) => { const a = (i / n) * PI * 2, w = 0.15 + 0.07 * hash(i % n, 3); return e ? [Math.cos(a), 0, Math.sin(a), Math.cos(a) * w, -0.02, Math.sin(a) * w] : [Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9, 0, 0.07, 0]; }; for (let i = 0; i < n; i++) k.raw([q(i, 1), q(i, 0), q(i + 1, 0), q(i, 1), q(i + 1, 0), q(i + 1, 1)], { s: 'ground', c: '#7d6a4b' }); });
export const hingeGeo = () => kit(k => {
  k.bar([0, 0, -.5], [0, 0, .5], .055, { s: 'iron', c: '#37312c' });
  for (const side of [-1, 1]) {
    k.bar([0, 0, side * .26], [0, 0, side * .46], .081, { s: 'iron', c: COL.iron });
    k.bar([0, 0, side * .45], [0, 0, side * .49], .086, { s: 'iron', c: '#af8244' });
    k.bar([0, 0, side * .49], [0, 0, side * .52], .047, { s: 'iron', c: '#696259' });
  }
});
/** Two strap leaves nailed over a deck's end. Deck thickness and width stretch with the matrix, the iron stays in metres. */
export const hingeLeafGeo = () => kit(k => {
  // Each strap clears the deck's end batten, then steps down to the boards.
  const low = -.36, iron = '#66717a';
  const plate = (z: number, from: P3, to: P3, top = 0, foot = top) => {
    const b = new THREE.BoxGeometry(1, 1, 1).toNonIndexed().getAttribute('position'), pts: number[][] = [];
    for (let i = 0; i < b.count; i++) {
      const [x, y, w] = [b.getX(i), b.getY(i), b.getZ(i)].map((n, a) => from[a] + (n + .5) * (to[a] - from[a]));
      pts.push([0, b.getY(i) < 0 ? foot : top, z, x, y, w]);
    }
    k.raw(pts, { s: 'iron', c: iron });
  };
  for (const z of [-.3, .3]) {
    plate(z, [-.03, 0, -.07], [.005, .03, .07], 0, -1);
    plate(z, [-.03, 0, -.07], [.3, .03, .07]);
    plate(z, [.275, 0, -.07], [.3, .03, .07], 0, low);
    plate(z, [.3, 0, -.07], [.5, .03, .07], low);
    plate(z, [.5, 0, -.045], [.64, .03, .045], low);
    for (const [x, y] of [[.08, 0], [.22, 0], [.4, low], [.57, low]]) {
      const nail = new THREE.OctahedronGeometry(.03).getAttribute('position'), pts: number[][] = [];
      for (let i = 0; i < nail.count; i++) pts.push([0, y, z, x + nail.getX(i), .03 + nail.getY(i), nail.getZ(i)]);
      k.raw(pts, { s: 'iron', c: '#c98f3c' });
    }
  }
});
/** A bronze ball on an iron pin, radius 1: it can turn every way. */
export const swivelGeo = () => kit(k => {
  k.ball(1, { s: 'iron', c: '#e0a64c' }, 2);
  k.pole(1.05, 1.05, .2, 14, { s: 'iron', c: '#66717a' });
  k.pole(.3, .3, 2.5, 8, { s: 'iron', c: COL.ironL });
  for (const y of [-1.14, 1.14]) k.pole(.44, .44, .22, 6, { s: 'iron', c: '#66717a', at: [0, y, 0] });
});
export const loopGeo = (iron: boolean) => kit(k => { if (iron) k.box(0, 1, 1, { s: 'iron', c: COL.iron }, -0.018, true); else for (const x of [-0.04, 0, 0.04]) { const b = new THREE.BoxGeometry(1, 1, 1).toNonIndexed().getAttribute('position'), pts: number[][] = []; for (let i = 0; i < b.count; i++) pts.push([0, b.getY(i), b.getZ(i), x + b.getX(i) * 0.034, Math.sign(b.getY(i)) * 0.02, Math.sign(b.getZ(i)) * 0.02]); k.raw(pts, { s: 'rope', c: x ? COL.rope : '#bfa573' }); } });
/** A bed of lime between two stones, kept back a little from their faces. */
export const mortarGeo = () => {
  const g = kit(k => k.box(1, 1, 1, { s: 'lime', c: COL.mortar }, 0.004, true)), at = g.getAttribute('position'), off = g.getAttribute('aOff');
  for (let i = 0; i < at.count; i++) for (let k = 0; k < 3; k++) off.setComponent(i, k, off.getComponent(i, k) - 0.002 * Math.sign(at.getComponent(i, k)));
  return g;
};
export const linkGeo = () => kit(k => {
  k.geo(new THREE.TorusGeometry(.025, .0075, 5, 12).scale(1, 2.02, 1), { s: 'iron', c: COL.ironL });
});
/** Unit rope between two points: radius and length come from the matrix. */
export const cordGeo = () => kit(k => k.pole(1, 1, 1, 5, { s: 'rope', c: '#ffffff', tint: true }));

// ---- gate, bridge, traps, small things ----
const G = SPEC.gate.size, BR = SPEC.bridge.size;
export const gateGeo = () => kit(k => {
  const n = 6, w = (G[0] - 0.16) / n; for (let i = 0; i < n; i++) k.box(w, G[1] - 0.14, 0.1, { s: 'wood', c: i % 2 ? COL.sawn : COL.sawnB, at: [(i + 0.5 - n / 2) * w, 0.07, 0] }, 0.014);
  for (let i = 0; i < n; i++) k.geo(new THREE.ConeGeometry(0.075, 0.17, 4), { s: 'iron', c: COL.ironL, at: [(i + 0.5 - n / 2) * w, -G[1] / 2 + 0.07, 0], r: [PI, 0.78, 0] });
  for (const y of [-0.62, 0.05, 0.75]) { k.box(G[0] - 0.14, 0.12, 0.17, { s: 'iron', c: COL.iron, at: [0, y, 0], ax: 0 }, 0.012); for (let i = 0; i < n; i++) for (const z of [-0.095, 0.095]) k.geo(new THREE.OctahedronGeometry(0.036), { s: 'iron', c: COL.ironL, at: [(i + 0.5 - n / 2) * w, y, z] }); }
  for (const s of [-1, 1]) { k.timber([s * -0.95, -0.55, 0.075], [s * 0.95, 0.68, 0.075], 0.085, { c: COL.dark }); k.geo(new THREE.TorusGeometry(0.09, 0.018, 5, 10), { s: 'iron', c: COL.ironL, at: [s * 0.8, G[1] / 2 - 0.06, 0] }); }
});
// The winding shaft turns about its own axle. Two iron dogs on the end
// discs make the rotation legible even when seen along the wall.
export const winchGeo = () => kit(k => {
  k.pole(.1, .1, 2.62, 10, { s: 'wood', c: COL.sawn, r: [0, 0, PI / 2] });
  for (const side of [-1, 1]) {
    k.pole(.14, .14, .09, 9, { s: 'rope', c: COL.rope, at: [side * .8, 0, 0], r: [0, 0, PI / 2] });
    k.pole(.185, .185, .07, 10, { s: 'wood', c: COL.sawnB, at: [side * 1.28, 0, 0], r: [0, 0, PI / 2] });
    k.box(.045, .33, .055, { s: 'iron', c: COL.iron, at: [side * 1.32, 0, 0] }, .01);
  }
});
/** Rails and winch beam that hold the gate, origin at the closed gate's centre. */
export const gateFrameGeo = () => kit(k => {
  const b = -G[1] / 2, top = b + 4.62; for (const x of [-1, 1]) { for (const z of [-1, 1]) k.box(0.11, 4.6, 0.1, { s: 'wood', c: COL.dark, at: [x * 1.14, b + 2.3, z * 0.17] }, 0.015); for (const y of [0.4, 2.35, 4.2]) k.box(0.14, 0.08, 0.46, { s: 'iron', c: COL.iron, at: [x * 1.14, b + y, 0] }, 0.01); }
  k.box(2.62, 0.2, 0.46, { s: 'wood', c: COL.frame, ax: 0, at: [0, top, 0] }, 0.03);
});
export const bridgeGeo = () => kit(k => {
  const n = 9, d = BR[2] / n; for (let i = 0; i < n; i++) k.box(BR[0] - 0.1, 0.09, d, { s: 'wood', ax: 0, c: [COL.sawn, COL.sawnB, '#a07447'][i % 3], at: [0, 0.055, (i + 0.5 - n / 2) * d] }, 0.013);
  for (const x of [-0.95, 0, 0.95]) k.box(0.16, 0.12, BR[2] - 0.04, { s: 'wood', ax: 2, c: COL.dark, at: [x, -0.04, 0] }, 0.015); for (const x of [-1.17, 1.17]) k.box(0.07, 0.2, BR[2], { s: 'wood', ax: 2, c: COL.frame, at: [x, 0.02, 0] }, 0.012);
  for (const z of [-1.2, 0.1, 1.32]) k.box(BR[0] + 0.02, 0.025, 0.11, { s: 'iron', c: COL.iron, at: [0, 0.106, z] }, 0.006); for (const x of [-1.12, 1.12]) k.geo(new THREE.TorusGeometry(0.07, 0.017, 5, 9), { s: 'iron', c: COL.ironL, at: [x, 0.16, 1.38], r: [0, PI / 2, 0] });
});
/** Two winch posts beside the hinge, origin at the hinge. */
export const bridgeFrameGeo = () => kit(k => { for (const x of [-1, 1]) { k.box(0.2, 2.9, 0.22, { s: 'wood', c: COL.frame, at: [x * 1.36, 1.35, -0.12] }, 0.03).box(0.26, 0.12, 0.28, { s: 'bronze', c: COL.ochre, at: [x * 1.36, 2.84, -0.12] }, 0.02).pole(0.1, 0.1, 0.1, 9, { s: 'iron', c: COL.ironL, at: [x * 1.22, 2.6, -0.02], r: [0, 0, PI / 2] }); } k.pole(0.06, 0.06, 2.9, 7, { s: 'iron', c: COL.iron, at: [0, -0.02, 0], r: [0, 0, PI / 2] }); });
const spike = (k: Kit, x: number, z: number, i: number) => { for (let j = 0; j < 4; j++) { const a = hash(i, j) * 6, up = j ? -0.3 : 1.2; k.geo(new THREE.ConeGeometry(0.018, 0.14, 4).translate(0, 0.07, 0), { s: 'iron', c: j ? COL.ironL : '#a9b3b8', at: [x, 0.05, z], r: [j ? 1.75 * Math.cos(a + j * 2.1) : 0.1, a, j ? 1.75 * Math.sin(a + j * 2.1) : up * 0.1] }); } };
/** One iron spike on its base plate, standing on y = 0 and pointing up. */
export const spikeGeo = () => kit(k => { k.box(.085, .014, .085, { s: 'iron', c: COL.iron, at: [0, .004, 0] }, .004).pole(.002, .03, SPIKE.long, 6, { s: 'iron', c: COL.ironL, at: [0, SPIKE.long / 2, 0] }); });
export const caltropsGeo = () => kit(k => { for (let i = 0; i < 24; i++) spike(k, (((i % 6) + 0.5) / 6 - 0.5) * 1.5 + (hash(i, 1) - 0.5) * 0.16, ((Math.floor(i / 6) + 0.5) / 4 - 0.5) * 1.1 + (hash(i, 2) - 0.5) * 0.16, i); });
/** Crooked sticks laid crosswise with a thin litter of leaves. The stakes show through the gaps. */
export const pitLidGeo = () => kit(k => {
  const n = 6; for (let e = 0; e < 2; e++) for (let i = 0; i < n; i++) {
    const s = e * 31 + i, off = (i / (n - 1) - .5) * 1.04, y = .02 + .03 * e, r = .013 + .007 * hash(s, 3), a = -.66 - .06 * hash(s, 4), b = .66 + .06 * hash(s, 5), w = (j: number) => off + (hash(s, j) - .5) * .13, p = (l: number, o: number, h: number): P3 => e ? [o, h, l] : [l, h, o], m = p((hash(s, 9) - .5) * .4, w(6), y + .008), of = { s: 'bark', c: i % 2 ? COL.bark : COL.barkB } as const;
    k.bar(p(a, w(7), y), m, r, of, 5).bar(m, p(b, w(8), y), r * .85, of, 5);
  }
  for (let i = 0; i < 34; i++) { // most of it round the edge and in a few drifts
    const far = hash(i, 3) < .6, t = hash(i, 4) * 1.2 - .6, u = (hash(i, 5) < .5 ? -1 : 1) * (.44 + .2 * hash(i, 6)), x = far ? (i % 2 ? t : u) : (hash(i, 7) - .5) * .8, z = far ? (i % 2 ? u : t) : (hash(i, 8) - .5) * .8, r = .05 + .045 * hash(i, 9);
    k.geo(new THREE.CircleGeometry(r, 5).scale(1, .55, 1).rotateX(-PI / 2 + (hash(i, 10) - .5) * .7).rotateY(hash(i, 11) * 6.28), { c: ['#6d7a3c', '#8a7a3e', '#59662f', '#9a6f35'][i % 4], at: [x, .072 + .02 * hash(i, 12), z] });
  }
});
/** Where the stakes of a pit stand: foot, tip and thickness. */
export const pitStakes = () => Array.from({ length: 16 }, (_, i) => {
  const x = ((i % 4) - 1.5) * .25 + (hash(i, 21) - .5) * .1, z = (Math.floor(i / 4) - 1.5) * .25 + (hash(i, 22) - .5) * .1;
  return { foot: [x, -PIT.deep, z] as P3, tip: [x + (hash(i, 23) - .5) * .14, -.07 - .24 * hash(i, 24), z + (hash(i, 25) - .5) * .14] as P3, r: .038 + .012 * hash(i, 26) };
});
/** The hole itself: earth walls that darken on the way down, and sharpened stakes that stand up out of the dark. */
export const pitHoleGeo = () => kit(k => {
  const N = 7, rows = [-.004, -.1, -.3, -.6, -1, -PIT.deep], tone = ['#86694a', '#6d5236', '#523b25', '#372717', '#20160d'], top = PIT.mouth + .05;
  // corners are shared by two walls, so nothing gapes there
  const at = (e: number, i: number, j: number) => { const t = i / N * 2 - 1, d = -rows[j] / PIT.deep, half = top + (PIT.floor - top) * Math.max(0, d) + (i % N && j ? (hash(e * 9 + i, j + 60) - .5) * .05 : 0), a = e * PI / 2, u = t * (top + (PIT.floor - top) * Math.max(0, d)); return [Math.cos(a) * half + Math.sin(a) * u, rows[j], Math.cos(a) * u - Math.sin(a) * half]; };
  for (let e = 0; e < 4; e++) for (let i = 0; i < N; i++) for (let j = 0; j < 5; j++) k.raw([at(e, i, j), at(e, i, j + 1), at(e, i + 1, j), at(e, i + 1, j), at(e, i, j + 1), at(e, i + 1, j + 1)], { c: '#' + new THREE.Color(tone[j]).multiplyScalar(.82 + .36 * hash(e * 9 + i, j + 80)).getHexString() });
  k.geo(new THREE.PlaneGeometry(PIT.floor * 2.1, PIT.floor * 2.1).rotateX(-PI / 2), { c: '#160f09', at: [0, -PIT.deep + .01, 0] });
  for (const { foot, tip, r } of pitStakes()) {
    const on = (f: number): P3 => [0, 1, 2].map(i => foot[i] + (tip[i] - foot[i]) * f) as P3, neck = 1 - .34 / (tip[1] - foot[1]);
    k.bar(foot, on(.45), r, { s: 'bark', c: '#2a1d12' }, 6).bar(on(.45), on(neck), r, { s: 'bark', c: '#6e5033' }, 6);
    // hewn to a point, pale where the axe went
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(tip[0] - foot[0], tip[1] - foot[1], tip[2] - foot[2]).normalize()), u = new THREE.Euler().setFromQuaternion(q);
    k.geo(new THREE.ConeGeometry(r * 1.04, .34, 5), { s: 'wood', c: '#f0cf9a', at: on((neck + 1) / 2), r: [u.x, u.y, u.z] });
  }
});
/** What is left round the mouth when the lid has gone: thrown up earth and the snapped ends of the sticks. */
export const pitRimGeo = () => kit(k => {
  for (let e = 0; e < 4; e++) k.group(0, 0, 0, e, () => {
    for (let i = 0; i < 9; i++) { const s = e * 17 + i, r = .035 + .04 * hash(s, 41); k.ball(r, { s: 'ground', c: ['#6d5538', '#7c6243', '#5b452c'][i % 3], at: [PIT.mouth + .05 + .09 * hash(s, 42), r * .25, (i / 8 - .5) * 1.24], k: [1.2, .7, 1.2] }, 0, .5, s + 1); }
    for (let i = 0; i < 4; i++) { const s = e * 17 + i, z = (i / 3 - .5) * .9 + (hash(s, 43) - .5) * .1, l = .1 + .2 * hash(s, 44); k.bar([.74, .03, z], [.55 - l, .035 - l * (.15 + .8 * hash(s, 45)), z + (hash(s, 46) - .5) * .16], .014 + .005 * hash(s, 47), { s: 'bark', c: i % 2 ? COL.bark : COL.barkB }, 5); }
  });
});
export const snareGeo = (sprung: boolean, loop = true) => kit(k => {
  const rope = { s: 'rope', c: COL.rope } as const, tip: P3 = sprung ? [-0.3, 2.1, -0.1] : [0.1, 0.95, -0.02]; k.pole(0.06, 0.09, 0.8, 6, { s: 'wood', c: COL.sawnB, at: [-0.5, 0.34, -0.3] }).bar([-0.5, 0.7, -0.3], tip, 0.035, { s: 'wood', c: COL.sawn });
  for (let j = 0; j < 3; j++) k.geo(new THREE.TorusGeometry(.07, .016, 4, 9), {
    ...rope, at: [-.5, .65 + j * .031, -.3], r: [PI / 2, 0, .08],
  });
  if (sprung) k.geo(new THREE.TorusGeometry(0.2, 0.03, 5, 10), { ...rope, at: [-0.2, 1.05, -0.04], r: [0.3, 0.4, 0] }).bar(tip, [-0.2, 1.25, -0.05], 0.02, rope, 4); else { if (loop) k.geo(new THREE.TorusGeometry(0.42, 0.032, 5, 16), { ...rope, at: [0.1, 0.04, 0.08], r: [PI / 2, 0, 0] }); k.bar(tip, [0.1, 0.05, -0.34], 0.02, rope, 4); for (let i = 0; i < 4; i++) k.bar([0.1 + Math.cos(i * 1.57 + 0.6) * 0.48, 0, 0.08 + Math.sin(i * 1.57 + 0.6) * 0.48], [0.1 + Math.cos(i * 1.57 + 0.6) * 0.5, 0.16, 0.08 + Math.sin(i * 1.57 + 0.6) * 0.5], 0.026, { s: 'wood', c: COL.cutWood }); }
});
/** Rings stay normal to the long axis, even when a bent rod is stretched in the painter. */
function rod(k: Kit, path: P3[], radii: number[], seed: number, sides: number, ax: 0 | 1, c: string) {
  const rings = path.map(([x, y, z], i) => Array.from({ length: sides }, (_, j): P3 => {
    const a = seed + 2 * PI * j / sides, r = radii[i] * (0.91 + 0.16 * hash(seed, j));
    const u = r * Math.cos(a), v = r * Math.sin(a);
    return ax === 1 ? [x + u, y, z + v] : [x, y + v, z + u];
  }));
  const skin: P3[] = [], cuts: P3[] = [], end = rings.length - 1;
  for (let j = 0; j < sides; j++) {
    const h = (j + 1) % sides;
    for (let i = 1; i <= end; i++) {
      const a = rings[i - 1], b = rings[i];
      skin.push(a[j], b[j], b[h], a[j], b[h], a[h]);
    }
    cuts.push(path[0], rings[0][j], rings[0][h], path[end], rings[end][h], rings[end][j]);
  }
  k.raw(skin, { s: 'brush', c, ax });
  k.raw(cuts, { s: 'wood', ax, c: seed % 3 ? '#c79762' : '#e0b37c' });
}

/** The same bundle is carried, thrown and stacked. The painter stretches Y much
 * more than X/Z, so cut each branch across Y to keep its ends round. */
export const fascineGeo = () => kit(k => {
  const bark = ['#644332', '#8c6843', '#554131', '#986c43', '#725640', '#504032'];
  const stick = (path: P3[], radii: number[], seed: number, sides: number) =>
    rod(k, path, radii, seed, sides, 1, bark[seed % bark.length]);
  // A dark core, a ring of crooked rods and a skirt of finer split ends.
  for (let i = 0; i < 24; i++) {
    const outer = i >= 8, ring = i === 0 ? 0 : outer ? .8 : .42;
    const a = outer ? (i - 8) * PI / 8 : i * 2 * PI / 7;
    const at = (y: number, radius: number, twist = 0): P3 => [radius * Math.cos(a + twist), y, radius * Math.sin(a + twist)];
    const r = outer ? .13 + hash(i, 1) * .075 : .22;
    const low = -.37 - hash(i, 2) * .19, high = .36 + hash(i, 3) * .21;
    const start = at(low, ring * (.95 + .34 * hash(i, 4)), .24 * hash(i, 9) - .16);
    const tip = at(high, ring * (1 + .32 * hash(i, 5)), .32 * hash(i, 10) - .14);
    const taper = .44 + .54 * hash(i, 11);
    stick([start, at(-.27, ring), at(.28, ring, .05), tip], [r * (i % 2 ? taper : 1), r, r * .93, r * (i % 2 ? .94 : taper)], i, 5);
    if (!outer) continue;
    const side = i % 2 ? 1 : -1, y = side * (.49 + .12 * hash(i, 7));
    const fork = at(side * .42, 1.01, -.07), bend = .6 * hash(i, 12) - .3;
    stick([at(side * .3, ring), fork, at(y, 1.07 + hash(i, 8) * .38, bend)], [.084, .053, .029], i + 3, 4);
    if (i % 3) stick([fork, at(side * .51, 1.36, bend - .37)], [.052, .015], i + 4, 3);
  }
  // Two turns of hemp per tie, with the hitch staggered around the bundle.
  for (const [i, y] of [-.28, 0, .28].entries()) {
    const a = i * 2.4;
    for (const side of [-1, 1]) {
      const loop = new THREE.TorusGeometry(.974, .062, 5, 16).rotateX(PI / 2).scale(1, .15, 1);
      k.geo(loop, { s: 'rope', c: side < 0 ? '#a47a4d' : '#d3b47a', at: [0, y + side * .009, 0], r: [.009, a, .006] });
    }
    k.ball(.118, { s: 'rope', c: '#b89059', at: [Math.cos(a), y, Math.sin(a)], k: [1, .19, 1] }, 0);
  }
});
/** Packed earth under the mat, also used when bodies alone filled the trench. */
export const causewayGeo = () => kit(k => {
  const n = 9, h = (i: number, j: number) => i === 0 || j === 0 || i === n || j === n ? -0.03 : 0.03 + (hash(i, j) - 0.5) * 0.03, at = (i: number, j: number) => [(i / n - 0.5) * 2.04, h(i, j), (j / n - 0.5) * 2.04];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) k.raw([at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i + 1, j)], { s: 'ground', c: ['#6f5a3b', '#745e3e', '#6a5638', '#786240'][Math.floor(hash(i, j + 7) * 4)] });
});
/** Cross logs over two runners. The trodden earth thins out into the gaps,
 * leaving the cut ends and both runs of lashing exposed. Local Z crosses the water. */
export const treadGeo = () => kit(k => {
  const bark = ['#a2917c', '#7c6956', '#b9a58d', '#8d7b70', '#786557', '#ae9175'];
  const logs = 15, step = 2 / logs;
  for (let i = 0; i < logs; i++) {
    const z = (i + .5) * step - 1, r = .061 + .014 * hash(i, 31);
    const xs = [-.96 - .105 * hash(i, 32), -MAT_TIE, -.24, .26, MAT_TIE, .96 + .105 * hash(i, 33)];
    const path = xs.map((x, j): P3 => [x, .006 + hash(i, j + 9) * .016 - .012 * x * x, z + .021 * (hash(i, 60 + j) - .5)]);
    const radii = xs.map(x => r * (1 + (i % 2 ? x : -x) * .1));
    rod(k, path, radii, i, 10, 0, bark[Math.floor(hash(i, 7) * bark.length)]);
  }
  for (const x of [-MAT_TIE, MAT_TIE]) {
    k.bar([x, -.093, -1], [x, -.093, 1], .068, { s: 'bark', ax: 2, c: '#534033' }, 9);
    for (const side of [-1, 1]) {
      const points = [];
      for (let j = 0; j <= logs * 2; j++) {
        const z = j * step / 2 - 1, end = j === 0 || j === logs * 2;
        points.push(new THREE.Vector3(x + .014 * Math.sin(z * 8) + side * .011 * Math.cos(j),
          end ? -.032 : (j % 2 ? .081 : .047) + .009 * side * Math.sin(j), z));
      }
      k.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 60, .012, 5), { s: 'rope', c: side < 0 ? '#b59870' : '#cdb186' });
    }
  }
  // Break up the outline of the dirt on each side. The crown is worn into two shallow ruts.
  const rows: P3[][] = [];
  for (let j = 0; j <= 2 * logs; j++) {
    const z = j / logs - 1, edge = j === 0 || j === logs * 2;
    const row: P3[] = [];
    for (let i = -6; i <= 6; i++) {
      const a = Math.abs(i), x = i * .101 + (hash(i, j) - .5) * (a === 6 ? .17 : .06);
      const y = .099 + (hash(i, j + 55) - .5) * .021 - (a === 3 ? .015 : 0) - (j % 2 ? 0 : .009);
      row.push([x, edge || a === 6 ? .012 : a === 5 ? y - .024 : y, z + (edge ? 0 : .04 * (hash(j, i) - .5))]);
    }
    rows.push(row);
    if (!j) continue;
    const prev = rows[j - 1];
    for (let i = 0; i < row.length - 1; i++) {
      k.raw([prev[i], row[i], row[i + 1], prev[i], row[i + 1], prev[i + 1]],
        { s: 'mud', c: ['#957f67', '#907a61', '#99826b'][Math.floor(hash(i, j) * 3)] });
    }
  }
  for (let i = 0; i < 68; i++) {
    const side = i % 2 ? -1 : 1, x = side * (.28 + .31 * hash(i, 41)), z = (hash(i, 42) - .5) * 1.76;
    const y = Math.abs(x) > .47 ? .08 : .098;
    if (i % 3 === 0) {
      k.ball(.012 + hash(i, 46) * .017, { s: 'mud', at: [x, y - .008, z], c: '#796450', k: [1, .65, 1.3] }, 0);
      continue;
    }
    const dx = .11 * (hash(i, 43) - .6) * side, dz = .04 + .103 * hash(i, 44);
    const twig: Put = { s: 'bark', ax: 2, c: i % 4 ? '#a58a65' : '#66523e' };
    k.bar([x - dx, y - .009, z - dz], [x, y + .006, z], .009, twig, 4);
    k.bar([x, y + .006, z], [x + dx + .039, y - .008, z + dz], .007, twig, 4);
    if (i % 5 === 0) k.bar([x, y + .006, z], [x - .08, y, z + .056], .005, twig, 4);
  }
});

/** One exposed flank, facing +X. The bundles sit out over the sloping bank.
 * Two courses of split brush, with hoops of hemp and three retaining stakes. */
export const fascineEdgeGeo = () => kit(k => {
  for (let layer = 0; layer < 2; layer++) {
    const y = -.161 - layer * .236, x = .892 + layer * .026;
    k.bar([x, y, -.94], [x, y, .94], .112, { s: 'bark', ax: 2, c: '#372820' }, 10);
    for (let i = 0; i < 16; i++) {
      const a = i * .24 - 1.84, seed = layer * 16 + i;
      const r = .012 + hash(seed, 1) * .011, c = ['#5b4436', '#85694f', '#70523c', '#997956'][i % 4];
      let p: P3 = [x + Math.cos(a) * .128, y + Math.sin(a) * .128, -.83 - hash(seed, 2) * .2];
      for (let j = 1; j <= 4; j++) {
        const t = a + (hash(seed, j + 5) - .5) * .36;
        const q: P3 = [x + Math.cos(t) * .121, y + Math.sin(t) * .121, j === 4 ? .85 + hash(seed, 3) * .17 : (j - 2) * .48];
        k.bar(p, q, r, { s: 'bark', ax: 2, c }, 5);
        p = q;
      }
    }
    for (const z of [-.67, -.27, .25, .68]) for (const side of [-1, 1]) {
      k.geo(new THREE.TorusGeometry(.14, .012, 4, 14), { at: [x, y, z + side * .012], r: [.1, .07, 0], s: 'rope', c: '#af905d' });
    }
  }
  for (const z of [-.87, .025, .87]) {
    const top = z > 0 ? .196 : .163, x = 1.042;
    rod(k, [[x + .052, -.65, z], [x, -.06, z], [x - .012, top, z + .014]], [.062, .05, .046], z * 41, 8, 1, '#806249');
    for (const [i, y] of [-.28, -.066, -.04, -.014].entries()) {
      k.geo(new THREE.TorusGeometry(.055, .014, 5, 10), { at: [x + (i ? 0 : .018), y, z], s: 'rope', c: '#c4a272', r: [PI / 2 + .16 * Math.cos(i), 0, .09] });
    }
    k.bar([x, -.032, z], [.755, .065, z + .073], .013, { s: 'rope', c: '#b89967' });
  }
});
/** Where a section would be dug, and the edge of one that is picked. */
export const moatPlanGeo = () => kit(k => { k.box(1.9, 0.03, 1.9, { s: 'plain', c: '#4d8296', at: [0, 0.03, 0] }, 0); for (const s of [-1, 1]) { k.box(2, 0.07, 0.07, { s: 'ground', c: '#8b7350', at: [0, 0.04, s * 0.965] }, 0.01); k.box(0.07, 0.07, 1.86, { s: 'ground', c: '#8b7350', at: [s * 0.965, 0.04, 0] }, 0.01); } });
/** A low heap of sand, with soft edges and wind ripples. The bags are apart, because only the heap gets lower. */
export const sandGeo = () => kit(k => {
  const n = 40, rings = 12;
  const heap = (r0: number, r1: number, top: (x: number, z: number, r: number) => number, c: string) => {
    const g = new THREE.RingGeometry(r0, r1, n, rings).rotateX(-PI / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), w = p.getZ(i), r = Math.hypot(u, w), a = Math.atan2(w, u), q = Math.pow(Math.pow(Math.abs(Math.cos(a)), 3.4) + Math.pow(Math.abs(Math.sin(a)), 3.4), -1 / 3.4), rim = q * (0.97 + 0.025 * Math.sin(a * 5 + 1) + 0.02 * Math.sin(a * 9 + 2));
      const x = u * rim * 0.95, z = w * rim * 0.75; p.setXYZ(i, x, top(x, z, r), z);
    }
    k.geo(g, { s: 'ground', c });
  };
  // some of it always lies about on the grass round the heap
  heap(0.9, 1.13, (x, z, r) => 0.013 - 0.03 * THREE.MathUtils.smoothstep(r, 1.0, 1.13) * (0.6 + Math.sin(x * 21) * Math.cos(z * 19)), '#a8956a');
  heap(0.001, 1, (x, z, r) => 0.012 + (1 - THREE.MathUtils.smoothstep(r, 0.5, 1)) * (0.285 + 0.014 * Math.sin(x * 4.1 + 0.6) * Math.cos(z * 3.7) + 0.008 * Math.sin(z * 27 + 2.2 * Math.sin(x * 3.3))), '#dcc28a');
});
export const sandBagsGeo = () => kit(k => {
  const bag = (x: number, y: number, z: number, yaw: number, c: string) => {
    const g = new THREE.SphereGeometry(1, 24, 14), p = g.attributes.position, f = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
    for (let i = 0; i < p.count; i++) { const u = f(p.getX(i), 0.7), sag = 1 - 0.18 * Math.pow(Math.abs(u), 4); p.setXYZ(i, u * 0.24, f(p.getY(i), 0.7) * 0.072 * sag, f(p.getZ(i), 0.75) * 0.13 * sag); }
    k.group(x, y, z, yaw, () => { k.geo(g, { s: 'wool', c }); k.box(0.012, 0.05, 0.15, { s: 'wool', c: '#5f5136', at: [0.215, 0, 0] }, 0.004); k.box(0.05, 0.05, 0.13, { s: 'wool', c, at: [0.25, 0, 0] }, 0.012); });
  };
  bag(-0.78, 0.062, 0.66, 0.3, '#c0a472'); bag(-0.34, 0.062, 0.76, 0.06, '#ae9362'); bag(-0.57, 0.185, 0.71, 0.18, '#cbb07e'); bag(0.86, 0.062, -0.6, -0.7, '#b69a68');
});
export const oilGeo = (jars = true) => kit(k => { const n = 16, p = (i: number, r: number) => { const a = (i / n) * PI * 2, w = r * (0.8 + 0.2 * hash(i % n, 2)); return [Math.cos(a) * w, 0.016, Math.sin(a) * w]; }; for (let i = 0; i < n; i++) k.raw([[0, 0.018, 0], p(i + 1, 0.82), p(i, 0.82)], { c: '#ffffff', tint: true, s: 'iron' }), k.raw([p(i, 0.82), p(i + 1, 0.82), p(i + 1, 0.95), p(i, 0.82), p(i + 1, 0.95), p(i, 0.95)], { c: '#4b3c27', s: 'ground' }); // a soaked edge, then light lying on the surface
  for (const [r, a0, m, w, c] of [[0.56, 2.1, 5, 0.07, '#8d8468'], [0.33, 2.5, 4, 0.05, '#6c6350'], [0.6, 5.5, 3, 0.04, '#5d5b62']] as [number, number, number, number, string][]) for (let i = 0; i < m; i++) { const q = (j: number, d: number) => { const a = a0 + j * 0.22, e = Math.sin((j / m) * PI) * w; return [Math.cos(a) * (r + d * e), 0.021, Math.sin(a) * (r + d * e)]; }; k.raw([q(i, -1), q(i + 1, -1), q(i + 1, 1), q(i, -1), q(i + 1, 1), q(i, 1)], { c }); }
  if (!jars) return;
  const jar = new THREE.LatheGeometry([
    [.072, 0], [.089, .015], [.118, .095], [.109, .158], [.058, .197],
    [.052, .222], [.065, .23], [.063, .249], [.042, .247], [.04, .208],
  ].map(([r, y]) => new THREE.Vector2(r, y)), 12);
  for (const [x, z] of [[.75, -.72], [-.8, .66]]) {
    const clay = { c: x > 0 ? '#a55e39' : '#8b462c', s: 'stone' } as const;
    k.geo(jar, { ...clay, at: [x, 0, z] });
    k.geo(new THREE.TorusGeometry(.053, .014, 5, 10), { ...clay, at: [x + Math.sign(x)*.092, .165, z] });
    k.pole(.043, .043, .012, 12, { c: '#251b16', s: 'iron', at: [x, .211, z] });
    k.geo(new THREE.TorusGeometry(.114, .005, 4, 12), { c: COL.ochre, at: [x, .137, z], r: [PI / 2, 0, 0] });
  }
});
export const rackGeo = () => kit(k => { for (const x of [-0.95, 0.95]) k.timber([x, 0, -0.5], [x, 0.95, -0.42], 0.11, { c: COL.dark }).timber([x, 0.08, -0.5], [x, 0.06, 0.5], 0.11, { c: COL.dark }).timber([x, 0.9, -0.42], [x, 0.1, 0.42], 0.08, { c: COL.sawnB }); });
// The sloping struts bear against the wall. A short arm carries the rope
// over the wall walk, with a bright wooden toggle visible from behind.
export const wallRackGeo = () => kit(k => {
  for (const x of RACK.hooks) {
    k.timber([x, -.61, -.5], [x, .03, .39], .11, { c: COL.sawnB });
    k.timber([x, -.68, -.48], [x, .09, -.48], .105, { c: COL.dark });
    k.box(.15, .09, .44, { c: COL.iron, s: 'iron', at: [x, .055, -.64] }, .015);
  }
  k.timber([0, .04, -.47], [0, .65, -.47], .085, { c: COL.sawnB });
  k.timber([0, .55, -.45], [0, .55, -RACK.cord], .065, { c: COL.sawn });
  k.bar([0, .55, -.45], [0, .18, .46], .023, { s: 'rope', c: COL.chalk });
});
export const pullCordGeo = () => kit(k => k.bar([0, 0, 0], [0, -1, 0], .022, { s: 'rope', c: COL.chalk }, 6));
export const toggleGeo = () => kit(k => {
  k.timber([-.19, 0, 0], [.19, 0, 0], .075, { c: COL.ember });
  k.box(.09, .105, .105, { c: COL.chalk, at: [0, 0, 0], s: 'rope' }, .01);
});
/** Pegs and trip line in front of a log rack. */
export const tripGeo = () => kit(k => { for (const x of [-1.1, 1.1]) k.bar([x, 0, 0], [x, 0.26, 0], 0.025, { s: 'wood', c: COL.sawnB }); k.bar([-1.1, 0.2, 0], [1.1, 0.2, 0], 0.009, { s: 'rope', c: COL.chalk }, 4); for (const x of [-0.5, 0.1, 0.6]) k.raw([[x, 0.2, 0.004], [x + 0.05, 0.1, 0.004], [x + 0.1, 0.2, 0.004], [x, 0.2, -0.004], [x + 0.1, 0.2, -0.004], [x + 0.05, 0.1, -0.004]], { c: COL.ember }); });
export const LADDER_RUNGS = 13;
export const ladderGeo = () => kit(k => {
  for (const x of [-.24, .24]) k.pole(.036, .042, 1, 8, { s: 'wood', c: COL.sawn, at: [x, 0, 0] });
  // Only the spacing changes as the ladder extends. Keep the rungs and bindings at full thickness.
  const rung = new THREE.CylinderGeometry(.024, .024, .55, 7).rotateZ(PI / 2).toNonIndexed().getAttribute('position');
  const loop = new THREE.TorusGeometry(.046, .011, 4, 8).rotateX(PI / 2).rotateZ(.48).toNonIndexed().getAttribute('position');
  for (let i = 0; i < LADDER_RUNGS; i++) {
    const y = (i + .5) / LADDER_RUNGS - .5;
    k.raw(Array.from({ length: rung.count }, (_, j) => [rung.getX(j), y, 0, 0, rung.getY(j), rung.getZ(j)]),
      { s: 'wood', c: COL.cutWood, ax: 0 });
    for (const x of [-.24, .24]) k.raw(Array.from({ length: loop.count }, (_, j) =>
      [x + loop.getX(j), y, 0, 0, loop.getY(j), loop.getZ(j)]), { s: 'rope', c: COL.dark });
  }
});
export const arrowGeo = () => kit(k => {
  k.pole(.011, .011, .8, 6, { s: 'wood', c: COL.cutWood, at: [0, -.4, 0] });
  k.pole(.018, .014, .044, 6, { s: 'iron', c: COL.iron, at: [0, -.038, 0] });
  k.geo(new THREE.ConeGeometry(.03, .11, 4), { s: 'iron', c: COL.ironL, at: [0, .03, 0] });
  for (let i = 0; i < 3; i++) {
    const a = [0, -.61, 0], b = [.046, -.695, 0], c = [.05, -.78, 0], d = [0, -.756, 0];
    k.raw([a,b,c,a,c,d,c,b,a,d,c,a], { tint: true, c: '#fff6e7', r: [0, i * PI * 2 / 3, 0] });
  }
});
export const boltGeo = () => kit(k => { k.pole(1, 1, 0.86, 7, { s: 'wood', c: COL.sawn, at: [0, -0.05, 0] }).geo(new THREE.ConeGeometry(1.7, 0.16, 5), { s: 'iron', c: COL.ironL, at: [0, 0.44, 0] }); for (const r of [0, PI / 2]) k.box(5, 0.2, 0.2, { c: COL.ember, at: [0, -0.38, 0], r: [0, r, 0] }, 0); });
export const grassGeo = () => kit(k => {
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, r = .024 + .114 * hash(i, 1), x = Math.cos(a), z = Math.sin(a);
    const h = .128 + .205 * hash(i, 2), lean = .16 + .6 * hash(i, 4);
    const blade = (t: number, edge: number) => {
      const d = r + lean * h * t * t, w = edge * .012 * (1 - t * t);
      return [x*d - z*w, t*h, z*d + x*w, 0, 0, 0, t*h*1.9];
    };
    const a0=blade(0,-1), a1=blade(0,1), b0=blade(.58,-1), b1=blade(.58,1);
    k.raw([a0,a1,b1,a0,b1,b0], { s: 'grass', tint: true, c: '#c0c69c' });
    k.raw([b0,b1,blade(1,0)], { s: 'grass', tint: true, c: i%3 ? '#fff7dd' : '#e9e598' });
  }
});
