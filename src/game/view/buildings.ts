import type { WorkPose } from './work.ts';
import { fitKit } from './field-kit.ts';
// The village of the Long Siege. Each building is one mesh whose parts know when they are put up and when they fall off, plus a few things that move.
// Origin on the ground in the middle, door side at +z. k.on(stage, loss) sets both, see RISE in material.ts.
import { stageOf } from '../../sim/village.ts';
import * as THREE from 'three';
import { SPEC, type BuildingKind, type V3 } from '../../sim/model.ts';
import { hash } from '../../sim/math.ts';
import { Batch, pen } from './batch.ts';
import { Kit, COL, type Put } from './shapes.ts';
import { joint } from './engines.ts';
import { fxCloth } from './material.ts';
import { RuinArt } from './ruinArt.ts';
import { CELLS, SAG, sag, type CutKind } from '../../sim/ruinCells.ts';
import type { Surf } from './material.ts';

const kit = (f: (k: Kit) => void) => { const k = new Kit(); f(k); return k.done(); }, PI = Math.PI, SIDES = [-1, 1];
const C = { plaster: '#e8d8b6', white: '#f1ebdd', daub: '#8a6c48', oak: '#5f452f', oakL: '#7a5a3c', glow: '#c46c1e', soil: '#6a4f36', copper: '#4f9482', copperD: '#3a7566', canvas: '#e6dcc2', leaf: '#6d8f45', leafD: '#4f7038', clay: '#b0653c', clayD: '#8c4c2d' };
const THATCH = ['#b98a56', '#a87c4b', '#c69a66', '#997243'], SHINGLE = ['#8f6a45', '#7d5a3a', '#9b7650', '#6e4f34'], BOARD = [COL.sawn, COL.sawnB, '#b1824f', '#9e7245'], CUT = ['#cfc8b5', '#c3bca8', '#d8d1be', '#bab39f'], ROUGH = ['#9b968a', '#8d887c', '#a8a294'];
const pick = <T,>(a: T[], i: number, j = 0) => a[Math.floor(hash(i, j + 3) * a.length)];

/** Trodden ground with a ragged edge, in place of a slab. */
const yard = (k: Kit, w: number, d: number, c: string, seed: number) => { const n = 30, p = (i: number) => { const a = ((i % n) / n) * PI * 2, x = Math.cos(a), z = Math.sin(a), q = (0.93 + 0.14 * hash(i % n, seed)) / (Math.abs(x) ** 5 + Math.abs(z) ** 5) ** 0.2; return [(x * q * w) / 2, 0.012, (z * q * d) / 2]; }; for (let i = 0; i < n; i++) k.raw([[0, 0.03, 0], p(i + 1), p(i)], { s: 'ground', c }); };
/** Plain box, for what is small or half hidden. */
const bx = (k: Kit, w: number, h: number, d: number, x: number, y: number, z: number, p: Put = {}) => k.geo(new THREE.BoxGeometry(w, h, d), { s: 'wood', c: COL.sawn, ax: w > h && w > d ? 0 : d > h ? 2 : 1, at: [x, y, z], ...p });
/** Bevelled box, for what catches the eye. */
const bb = (k: Kit, w: number, h: number, d: number, x: number, y: number, z: number, p: Put = {}, b = 0.018) => k.box(w, h, d, { s: 'wood', c: COL.sawn, ax: w > h && w > d ? 0 : d > h ? 2 : 1, at: [x, y, z], ...p }, b);
/** Squared timber with the grain along it. */
const tb = (k: Kit, a: V3, b: V3, w: number, c: string = C.oak, p: Put = {}) => { const d = a.map((v, i) => Math.abs(v - b[i])); return k.timber(a, b, w, { c, ax: d[1] >= d[0] && d[1] >= d[2] ? 1 : d[0] > d[2] ? 0 : 2, ...p }); };
const rod = (k: Kit, a: V3, b: V3, r: number, c: string = COL.sawnB, n = 5, s: Surf = 'wood') => { const d = a.map((v, i) => Math.abs(v - b[i])); return k.bar(a, b, r, { s, c, ax: d[1] >= d[0] && d[1] >= d[2] ? 1 : d[0] > d[2] ? 0 : 2 }, n); };
/** A round log lying along x or z with pale ends. */
const logAt = (k: Kit, r: number, L: number, x: number, y: number, z: number, along: 0 | 2, n = 7) => { const t: V3 = along ? [PI / 2, 0, 0] : [0, 0, PI / 2]; return k.pole(r, r * 1.04, L, n, { s: 'wood', c: COL.bark, ax: along, at: [x, y, z], r: t }).pole(r * 0.84, r * 0.84, L + 0.012, n, { s: 'wood', c: COL.cutWood, ax: along, at: [x, y, z], r: t }); };
/** A row of squared stones round the foot of the walls. */
function plinth(k: Kit, X: number, Z: number, h: number) {
  for (let e = 0; e < 4; e++) { const L = (e % 2 ? Z : X) * 2, n = Math.round(L / 0.36); k.group(0, 0, 0, e, () => { for (let i = 0; i < n; i++) bx(k, L / n - 0.015, h * (0.86 + 0.28 * hash(i, e)), 0.16, (i + 0.5 - n / 2) * (L / n), h / 2 - 0.02, (e % 2 ? X : Z) - 0.03 + 0.02 * hash(i, e + 5), { s: 'stone', c: pick(ROUGH, i, e), r: [0, (hash(i, e + 9) - 0.5) * 0.08, 0] }); }); }
}
/** A framed window that glows, w by h, facing +z. */
function pane(k: Kit, x: number, y: number, z: number, w: number, h: number, o: { v?: number; r?: number; shut?: boolean; box?: boolean } = {}) {
  bx(k, w, h, 0.03, x, y, z + 0.012, { s: 'lamp', c: C.glow }); for (const s of SIDES) bb(k, 0.055, h + 0.1, 0.07, x + s * (w / 2 + 0.015), y, z + 0.03, { c: C.oakL }, 0.01); bb(k, w + 0.16, 0.06, 0.09, x, y + h / 2 + 0.025, z + 0.035, { c: C.oakL }, 0.01); bb(k, w + 0.2, 0.05, 0.12, x, y - h / 2 - 0.02, z + 0.05, { c: C.oakL }, 0.01);
  // Deep sill, with two corbels under the return.
  bb(k, w + .163, .044, .143, x, y - h/2 - .041, z + .065, { c: C.oakL }, .008);
  for (const side of SIDES) {
    const a = x + side * w * .4;
    tb(k, [a, y - h/2 - .154, z + .013], [a, y - h/2 - .06, z + .11], .036);
  }
  const v = o.v ?? 1, r = o.r ?? 1; for (let i = 1; i <= v; i++) bx(k, 0.022, h, 0.025, x - w / 2 + (i * w) / (v + 1), y, z + 0.035, { c: C.oak }); for (let i = 1; i <= r; i++) bx(k, w, 0.022, 0.025, x, y - h / 2 + (i * h) / (r + 1), z + 0.035, { c: C.oak });
  if (o.shut) for (const s of SIDES) { const a = x + s * (w / 2 + 0.045 + w * 0.26); bb(k, w * 0.5, h + 0.05, 0.03, a, y, z + 0.04, { c: '#ffffff', tint: true, r: [0, -s * 0.16, 0] }, 0.008); for (const e of SIDES) bx(k, w * 0.46, 0.035, 0.02, a, y + e * h * 0.3, z + 0.062, { c: C.oak, r: [0, -s * 0.16, 0] }); }
  if (o.box) { bb(k, w + 0.1, 0.1, 0.12, x, y - h / 2 - 0.1, z + 0.1, { c: COL.sawnB }, 0.01); for (let i = 0; i < 6; i++) { const q = x + (i / 5 - 0.5) * w; k.ball(0.05 + 0.02 * hash(i, 2), { c: i % 2 ? C.leaf : C.leafD, at: [q, y - h / 2 - 0.035, z + 0.1] }, 0, 0.3, i); if (i % 2) k.ball(0.028, { c: i % 3 ? COL.ochre : COL.ember, at: [q + 0.02, y - h / 2 + 0.02, z + 0.13] }, 0); } }
}
/** A boarded door with iron straps and a ring, facing +z. */
function door(k: Kit, x: number, y: number, z: number, w: number, h: number, n = 4) {
  for (let i = 0; i < n; i++) bx(k, w / n - 0.008, h, 0.04, x + (i + 0.5 - n / 2) * (w / n), y + h / 2, z + 0.02 + 0.006 * (i % 2), { c: i % 2 ? '#ffffff' : '#e4dccf', tint: true }); for (const e of [0.2, 0.78]) { bx(k, w * 0.82, 0.045, 0.02, x - w * 0.06, y + h * e, z + 0.052, { s: 'iron', c: COL.iron }); k.geo(new THREE.OctahedronGeometry(0.022), { s: 'iron', c: COL.ironL, at: [x - w * 0.36, y + h * e, z + 0.065] }); }
  for (const e of [.2, .78]) {
    for (const dx of [-.18, .05, .26]) k.ball(.015, { c: COL.ironL, s: 'iron', at: [x + dx * w, y + h * e, z + .066] }, 0);
    k.pole(.018, .018, .107, 8, { c: COL.iron, s: 'iron', at: [x - .46 * w, y + h * e, z + .066] });
  }
  k.geo(new THREE.TorusGeometry(0.038, 0.01, 4, 8), { s: 'iron', c: COL.ironL, at: [x + w * 0.33, y + h * 0.5, z + 0.06] }); for (const s of SIDES) bb(k, 0.085, h + 0.02, 0.1, x + s * (w / 2 + 0.035), y + h / 2, z + 0.02, { c: C.oak }, 0.012); bb(k, w + 0.24, 0.1, 0.12, x, y + h + 0.05, z + 0.025, { c: C.oak }, 0.014);
}
/** A timber framed wall facing +z. xs are the posts, fill says what stands between them: . plain, / or \ a brace, w room for a window, d room for a door. */
function framed(k: Kit, xs: number[], y0: number, y1: number, z: number, t: number, fill: string, plaster = C.plaster) {
  const L = xs[0], R = xs[xs.length - 1], H = y1 - y0; k.on(t); bb(k, R - L + 0.12, 0.11, 0.13, (L + R) / 2, y0 + 0.03, z, { c: C.oak }, 0.014); for (const [i, x] of xs.entries()) { k.on(t + 0.03 + i * 0.015); const end = !i || i === xs.length - 1; if (end) bb(k, 0.13, H, 0.13, x, y0 + H / 2, z - 0.01, { c: C.oak }, 0.016); else bx(k, 0.085, H, 0.1, x, y0 + H / 2, z, { c: C.oak }); } k.on(t + 0.12); bb(k, R - L + 0.16, 0.11, 0.14, (L + R) / 2, y1 - 0.04, z, { c: C.oak }, 0.014);
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], b = xs[i + 1], w = b - a, f = fill[i], x = (a + b) / 2, low = f === 'd' ? 1.12 : 0, key = Math.round(z * 90 + i * 7 + t * 50); if (f === '/' || f === '\\') { k.on(t + 0.1); const s = f === '/' ? 1 : -1; tb(k, [x - (s * w) / 2, y0 + 0.08, z - 0.005], [x + (s * w) / 2, y1 - 0.1, z - 0.005], 0.085); }
    k.on(0.4 + 0.02 * i); bx(k, w, H - low, 0.025, x, y0 + (H + low) / 2, z - 0.06, { c: C.daub, s: 'plaster' }); const parts = f === 'w' ? [[0, 0.46], [0.46, 1]] : [[low / H, 1]];
    for (const [j, [p, q]] of parts.entries()) { k.on(0.48 + 0.03 * i + 0.02 * j, hash(key, j) > 0.45 ? 3 + Math.floor(hash(key, j + 5) * 6) : 0); bx(k, w - 0.02, H * (q - p) - 0.015, 0.05, x, y0 + (H * (p + q)) / 2, z - 0.022, { s: 'plaster', c: plaster }); } if (f === 'w') { k.on(t + 0.1); bx(k, w, 0.08, 0.1, x, y0 + H * 0.46, z, { c: C.oak }); }
  }
}
interface Slope { x0: number; y0: number; x1: number; y1: number; z0: number; z1: number; rows: number; cols: number; t: number; c: string[]; s: Surf; from: number; to: number; rag?: number; seed?: number; sides?: number[] }
/** Courses of thatch or shingle on both sides of a ridge along z, from the eave at x0 up to x1. */
function slope(k: Kit, o: Slope) {
  const dx = o.x0 - o.x1, dy = o.y1 - o.y0, L = Math.hypot(dx, dy), a = Math.atan2(dy, dx), h = L / o.rows, sd = o.seed ?? 0;
  for (const s of o.sides ?? SIDES) for (let r = 0; r < o.rows; r++) for (let i = 0; i < o.cols; i++) {
    const key = r * 31 + i + (s > 0 ? 500 : 0) + sd * 997, u = (r + 0.5) / o.rows, w = (o.z1 - o.z0) / o.cols, e = (hash(key, 1) - 0.5) * (o.rag ?? 0.1), lost = hash(key, 2) > 0.5 ? 1 + Math.floor(hash(key, 3) * 8.9) : 0, half = r % 2 ? 0.5 : 0, z = o.z0 + (i + 0.5) * w + (i && i < o.cols - 1 ? (half - 0.25) * w * 0.3 : 0);
    k.on(o.from + ((o.to - o.from) * (r + i / o.cols)) / o.rows, lost); k.box(h * 1.34 + e, o.t, w * 1.015, { s: o.s, c: pick(o.c, key), ax: o.s === 'thatch' ? 2 : 0, at: [s * (o.x1 + dx * (1 - u) + e * 0.35), o.y0 + dy * u - e * 0.3, z], r: [(hash(key, 4) - 0.5) * 0.03, 0, -s * (a - 0.07)] });
    if (!r && o.s === 'thatch') {
      for (let j = 0; j < 7; j++) {
        const zz = z + w * (j-3) / 7, fray = hash(j, key) * .086;
        rod(k, [s * (o.x0 - .12), o.y0 + .09, zz], [s * (o.x0 + .09 + fray), o.y0 - .1 - fray, zz + .012], .014, pick(o.c, key, j), 4, 'thatch');
      }
    }
  }
}
const cone = (k: Kit, r: number, h: number, n: number, p: Put) => k.geo(new THREE.ConeGeometry(r, h, n), p);
/** A staved barrel. */
const barrel = (k: Kit, x: number, z: number, r: number, h: number, y = 0, full: string = '#3d3226') => { k.geo(new THREE.LatheGeometry([[r * 0.8, 0], [r, h * 0.33], [r, h * 0.66], [r * 0.82, h], [r * 0.7, h], [r * 0.7, h - 0.05]].map(([a, b]) => new THREE.Vector2(a, b)), 9), { s: 'wood', c: COL.sawnB, at: [x, y, z] }).pole(r * 0.72, r * 0.72, 0.02, 9, { s: full === '#3d3226' ? 'wood' : 'iron', c: full, at: [x, y + h - 0.035, z] }); for (const e of [0.2, 0.78]) k.pole(r * 0.985, r * 0.985, 0.045, 9, { s: 'iron', c: COL.iron, at: [x, y + h * e, z] }); };
const sack = (k: Kit, x: number, y: number, z: number, s: number, c: string, ry = 0) => k.geo(new THREE.LatheGeometry([[0, 0], [0.15, 0.01], [0.175, 0.1], [0.16, 0.24], [0.07, 0.32], [0.045, 0.335], [0.085, 0.4], [0, 0.38]].map(([a, b]) => new THREE.Vector2(a * s, b * s)), 7), { c, s: 'skin', at: [x, y, z], r: [0, ry, 0] }).pole(0.055 * s, 0.055 * s, 0.03 * s, 6, { c: COL.rope, s: 'rope', at: [x, y + 0.33 * s, z] });
const crate = (k: Kit, x: number, y: number, z: number, s: number, ry = 0) => { bb(k, s, s * 0.8, s, x, y + s * 0.4, z, { c: BOARD[2], r: [0, ry, 0] }, 0.012); const c = Math.cos(ry), n = Math.sin(ry); for (const e of SIDES) for (const f of SIDES) { const a = (e * s) / 2, b = (f * s) / 2; bx(k, 0.055, s * 0.82, 0.055, x + a * c + b * n, y + s * 0.4, z - a * n + b * c, { c: C.oakL, r: [0, ry, 0] }); } };
/** Blades and heads for a tuft, in triples, swaying by height. */
const blade = (k: Kit, x: number, z: number, a: number, h: number, lean: number, w: number, c: string, y = 0) => { const dx = Math.cos(a) * h * lean, dz = Math.sin(a) * h * lean, e = -Math.sin(a) * w, f = Math.cos(a) * w; return k.raw([[x - e, y, z - f, 0, 0, 0, 0.001], [x + e, y, z + f, 0, 0, 0, 0.001], [x + dx, y + h, z + dz, 0, 0, 0, h * 1.4]], { s: 'grass', c }); };

const BUILD: Record<BuildingKind, (k: Kit) => void> = {
  house: k => {
    const X = 0.97, Z = 0.86, H = 1.36, R = 2.5, E = 1.17; k.on(0); plinth(k, X + 0.04, Z + 0.04, 0.2); bx(k, X * 2, 0.06, Z * 2, 0, 0.1, 0, { c: COL.dark, ax: 0 }); bb(k, 0.74, 0.1, 0.24, -0.3, 0.05, Z + 0.15, { s: 'stone', c: CUT[0] }, 0.025);
    k.group(0, 0, 0, 0, () => framed(k, [-X, -0.64, 0.04, 0.9], 0.16, H, Z, 0.06, '.dw')); k.group(0, 0, 0, 2, () => framed(k, [-X, -0.32, 0.32, X], 0.16, H, Z, 0.07, '/.\\')); for (const t of [1, 3]) k.group(0, 0, 0, t, () => { framed(k, [-Z, -0.28, 0.28, Z], 0.16, H, X, 0.08, '/w\\'); k.on(0.9); pane(k, 0, 1.02, X, 0.34, 0.36); });
    // gables: plaster over daub, king post, collar and struts
    for (const t of [0, 2]) k.group(0, 0, 0, t, () => { const y = (x: number) => H + (R - H) * (1 - Math.abs(x) / E) - 0.06; for (const [z, c, s, at, loss] of [[Z - 0.06, C.daub, 'rope', 0.46, 0], [Z, C.plaster, 'stone', 0.58, 0]] as [number, string, Surf, number, number][]) { k.on(at, loss); for (const e of SIDES) { const q = [[0, H, z], [e * X, H, z], [0, y(0), z]]; k.raw(e > 0 ? q : [...q].reverse(), { c, s }).raw((e > 0 ? [...q].reverse() : q).map(p => [p[0], p[1], p[2] - 0.02]), { c: C.daub, s: 'plaster' }); } } k.on(0.24); tb(k, [0, H, Z], [0, R - 0.1, Z], 0.1); tb(k, [-0.56, 1.86, Z], [0.56, 1.86, Z], 0.095); for (const e of SIDES) tb(k, [e * 0.74, H, Z], [e * 0.1, 1.84, Z], 0.075); });
    k.on(0.3); for (let i = 0; i < 4; i++) for (const s of SIDES) { k.on(0.28 + i * 0.02); tb(k, [s * (E - 0.04), H - 0.14, -0.84 + i * 0.56], [0, R - 0.09, -0.84 + i * 0.56], 0.075, C.oakL); } for (const s of SIDES) for (const u of [0.35, 0.7]) rod(k, [s * E * (1 - u), H - 0.12 + (R - H) * u, -0.98], [s * E * (1 - u), H - 0.12 + (R - H) * u, 0.98], 0.028, COL.sawnB, 4);
    slope(k, { x0: E, y0: H - 0.1, x1: 0.05, y1: R + 0.02, z0: -1.04, z1: 1.04, rows: 5, cols: 5, t: 0.13, c: THATCH, s: 'thatch', from: 0.64, to: 0.84, rag: 0.13 });
    k.on(0.86); for (let i = 0; i < 5; i++) { k.on(0.85 + i * 0.008, i === 1 ? 6 : 0); k.pole(0.135, 0.135, 0.44, 7, { s: 'thatch', ax: 2, c: THATCH[(i * 3) % 4], at: [0, R + 0.045, -0.84 + i * 0.42], r: [PI / 2, 0.3 * i, 0] }); } for (let i = 0; i < 6; i++) for (const s of SIDES) rod(k, [s * 0.3, R - 0.16, -0.9 + i * 0.36], [s * 0.04, R + 0.2, -0.9 + i * 0.36 + s * 0.13], 0.014, COL.sawnB, 4); for (const s of SIDES) rod(k, [s * 0.25, R - 0.09, -1], [s * 0.25, R - 0.09, 1], 0.014, COL.sawnB, 4);
    k.on(0.88); for (const z of [-1.05, 1.05]) for (const s of SIDES) tb(k, [s * (E + 0.05), H - 0.16, z], [-s * 0.07, R + 0.09, z], 0.07, C.oakL);
    // chimney of rough stones with a clay pot
    for (let r = 0; r < 8; r++) for (let i = 0; i < 2; i++) { k.on(0.42 + r * 0.03); const y = 1.62 + r * 0.165, w = 0.21 + 0.03 * hash(r, i), z = -0.42; if (r % 2) bx(k, w, 0.155, 0.4, 0.56 + (i - 0.5) * 0.21, y, z, { s: 'stone', c: pick(ROUGH, r, i) }); else bx(k, 0.42, 0.155, w - 0.02, 0.56, y, z + (i - 0.5) * 0.2, { s: 'stone', c: pick(ROUGH, r, i + 4) }); } k.on(0.68); bb(k, 0.52, 0.08, 0.5, 0.56, 2.94, -0.42, { s: 'stone', c: CUT[3] }, 0.02); k.pole(0.085, 0.11, 0.2, 8, { c: C.clay, s: 'stone', at: [0.56, 3.07, -0.42] }).pole(0.065, 0.065, 0.01, 8, { c: COL.soot, at: [0.56, 3.172, -0.42] });
    k.on(0.89); door(k, -0.3, 0.14, Z, 0.52, 1.06); k.on(0.91); pane(k, 0.47, 1.0, Z, 0.36, 0.38, { shut: true, box: true }); k.on(0.92); pane(k, 0, 2.06, Z + 0.02, 0.2, 0.2);
    k.on(0.93); barrel(k, 1.04, 0.86, 0.13, 0.44, 0, '#48707a'); for (let i = 0; i < 11; i++) { const r = i < 5 ? 0 : i < 9 ? 1 : 2, q = i - [0, 5, 9][r]; logAt(k, 0.055, 0.2, -1.08, 0.06 + r * 0.095, -0.62 + (q + r * 0.5) * 0.115, 0, 5); } tb(k, [-0.02, 1.36, Z + 0.1], [-0.02, 1.36, Z + 0.26], 0.04); k.box(0.1, 0.13, 0.1, { s: 'lamp', c: C.glow, at: [-0.02, 1.22, Z + 0.22] }, 0.02).box(0.13, 0.03, 0.13, { s: 'iron', c: COL.iron, at: [-0.02, 1.3, Z + 0.22] }, 0.01);
  },
  lumber: k => {
    const y = (z: number) => 1.4 + (z + 1.06) * 0.42; // the roof climbs towards the front
    k.on(0); yard(k, 2.5, 2.3, '#9a8158', 3); for (const x of [-1.06, 0, 1.06]) for (const z of [-0.96, 0.12]) if (x || z < 0) bb(k, 0.24, 0.14, 0.24, x, 0.06, z, { s: 'stone', c: pick(ROUGH, x * 9, z) }, 0.03);
    for (const [i, x] of [-1.06, 0, 1.06].entries()) { k.on(0.06 + i * 0.04); bb(k, 0.13, y(-0.96) - 0.12, 0.13, x, y(-0.96) / 2, -0.96, { c: C.oakL }); if (x) { bb(k, 0.13, y(0.12) - 0.12, 0.13, x, y(0.12) / 2, 0.12, { c: C.oakL }); k.on(0.22); tb(k, [x, y(0.12) - 0.5, 0.12], [x - Math.sign(x) * 0.42, y(0.12) - 0.07, 0.12], 0.075, C.oak).timber([x, y(0.12) - 0.48, 0.12], [x, y(-0.3) - 0.06, -0.3], 0.07, { c: C.oak }); } }
    k.on(0.2); for (const z of [-0.96, 0.12]) bb(k, 2.36, 0.12, 0.12, 0, y(z) - 0.05, z, { c: C.oak }); for (let i = 0; i < 5; i++) { k.on(0.28 + i * 0.02); tb(k, [-1.1 + i * 0.55, y(-1.14), -1.14], [-1.1 + i * 0.55, y(0.42), 0.42], 0.08, C.oakL); }
    for (let i = 0; i < 5; i++) { k.on(0.4 + i * 0.03, [0, 4, 0, 6, 8][i]); bx(k, 2.1, 0.19, 0.035, 0, 0.24 + i * 0.225, -1.03, { c: pick(BOARD, i), r: [0, 0, (hash(i, 3) - 0.5) * 0.02] }); } for (let i = 0; i < 3; i++) { k.on(0.52 + i * 0.03, [0, 5, 7][i]); bx(k, 0.035, 0.19, 1.04, -1.12, 0.24 + i * 0.225, -0.42, { c: pick(BOARD, i, 4) }); }
    const n = 11, ang = -Math.atan(0.42); for (let l = 0; l < 2; l++) for (let i = 0; i < n - l; i++) { k.on(0.6 + (i / n) * 0.16 + l * 0.08, hash(i, l + 2) > 0.5 ? 2 + Math.floor(hash(i, l + 7) * 7) : 0); const L = 1.82 - l * 0.02 + (hash(i, l) - 0.5) * 0.1; bx(k, 0.2, 0.032, L, -1.13 + (i + l * 0.5) * 0.226, y(-0.34) + 0.06 + l * 0.034, -0.34, { c: l ? ['#a5825a', '#8f7050', '#b08d62', '#7f6247'][i % 4] : '#6e543a', ax: 2, r: [ang, 0, (hash(i, l + 4) - 0.5) * 0.05] }); }
    k.on(0.87); for (const z of [-0.9, 0.3]) { k.pole(0.035, 0.035, 2.5, 6, { s: 'wood', c: COL.barkB, ax: 0, at: [0, y(z) + 0.14, z], r: [0, 0, PI / 2] }); for (const x of [-0.9, 0.1, 0.8]) k.ball(0.08, { s: 'stone', c: ROUGH[1], at: [x, y(z) + 0.17, z + 0.06] }, 0, 0.3, x * 9); }
    // stacked logs, end on, and sawn boards with air between them
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { k.on(0.8 + (r * 4 + i) * 0.008, r === 2 ? 5 : 0); logAt(k, 0.135 - 0.02 * hash(i, r), 1.02 + 0.1 * hash(i, r + 3), -0.83 + (i + r * 0.5) * 0.27, 0.15 + r * 0.228, -0.42 + 0.06 * hash(r, i), 2, 8); } for (const x of [-1, 0.14]) rod(k, [x, 0, 0.02], [x, 0.55, 0.02], 0.03, COL.sawnB);
    for (let r = 0; r < 6; r++) { k.on(0.82 + r * 0.01, r > 4 ? 4 : 0); for (let i = 0; i < 3; i++) bx(k, 0.19, 0.045, 1.0 + 0.1 * hash(i, r), 0.53 + i * 0.205, 0.1 + r * 0.085, -0.42 + 0.05 * hash(r, i + 2), { c: i % 2 ? COL.cutWood : '#d1a468', ax: 2 }); if (r) for (const z of [-0.75, 0]) bx(k, 0.6, 0.03, 0.05, 0.73, 0.06 + r * 0.085, z - 0.05, { c: COL.sawnB }); } bx(k, 0.66, 0.06, 0.09, 0.73, 0.04, -0.8, { c: C.oak }); bx(k, 0.66, 0.06, 0.09, 0.73, 0.04, -0.05, { c: C.oak });
    // chopping block, axe and split billets
    k.on(0.91); k.pole(0.19, 0.23, 0.4, 9, { s: 'wood', c: COL.bark, at: [-0.66, 0.2, 0.66] }).pole(0.165, 0.165, 0.012, 9, { s: 'wood', c: COL.cutWood, at: [-0.66, 0.402, 0.66] }); tb(k, [-0.7, 0.43, 0.67], [-0.3, 0.83, 0.79], 0.034, COL.cutWood); k.box(0.05, 0.19, 0.11, { s: 'iron', c: COL.ironL, at: [-0.71, 0.45, 0.66], r: [0, 0.3, 0.6] }, 0.012);
    for (let i = 0; i < 9; i++) { const a = hash(i, 1) * 6.3, r = 0.3 + 0.2 * hash(i, 2); k.geo(new THREE.CylinderGeometry(0.075, 0.075, 0.32, 5, 1, false, 0, PI), { s: 'wood', c: i % 2 ? COL.cutWood : '#c99a62', at: [-0.66 + Math.cos(a) * r, 0.04 + 0.03 * (i % 3), 0.7 + Math.sin(a) * r * 0.75], r: [PI / 2, a * 3, i % 2 ? 1.2 : 0.2] }); } for (let i = 0; i < 16; i++) bx(k, 0.05, 0.012, 0.028, -0.9 + hash(i, 5) * 2, 0.03, 0.44 + hash(i, 6) * 0.6, { c: COL.cutWood, r: [0.2 * hash(i, 3), hash(i, 7) * 3, 0] });
  },
  quarry: k => {
    k.on(0); yard(k, 2.5, 2.5, '#a2957b', 5);
    // a striped awning over the cutting bench
    const P: V3[] = [[-1.08, 1.62, -0.22], [0.3, 1.62, -0.22], [-1.08, 1.95, -1.08], [0.3, 1.95, -1.08]]; for (const [i, p] of P.entries()) { k.on(0.08 + i * 0.05); bb(k, 0.1, p[1], 0.1, p[0], p[1] / 2, p[2], { c: C.oakL }); k.on(0.3); rod(k, [p[0], p[1] - 0.08, p[2]], [p[0] + (p[0] < 0 ? -0.1 : 0.14), 0.02, p[2] + (p[2] < -1 ? -0.08 : 0.18)], 0.011, COL.rope, 4, 'rope'); } k.on(0.26); for (const [a, b] of [[0, 1], [2, 3], [0, 2], [1, 3]]) tb(k, [P[a][0], P[a][1] - 0.13, P[a][2]], [P[b][0], P[b][1] - 0.13, P[b][2]], 0.075, C.oak);
    const nx = 8, nz = 4, q = (i: number, j: number) => { const u = i / nx, v = j / nz, sag = Math.sin(u * PI) * Math.sin(Math.min(1, v) * PI) * 0.13; return [-1.17 + u * 1.56, 2.0 - v * 0.37 - sag, -1.16 + v * 1.04]; }; for (let i = 0; i < nx; i++) { k.on(0.5 + i * 0.03, [0, 5, 0, 7, 0, 3, 0, 8][i]); const c = i % 2 ? COL.verd : C.canvas; for (let j = 0; j < nz; j++) { const t = [q(i, j), q(i, j + 1), q(i + 1, j + 1), q(i, j), q(i + 1, j + 1), q(i + 1, j)]; k.raw(t, { c }).raw([...t].reverse(), { c: i % 2 ? COL.verdD : '#b9ae94' }); } const a = q(i, nz), b = q(i + 1, nz), m = [(a[0] + b[0]) / 2, a[1] - 0.17, a[2] + 0.02], a2 = [a[0], a[1] - 0.1, a[2] + 0.01], b2 = [b[0], b[1] - 0.1, b[2] + 0.01], t = [a, a2, b2, a, b2, b, a2, m, b2]; k.raw(t, { c }).raw([...t].reverse(), { c: i % 2 ? COL.verdD : '#b9ae94' }); }
    // bench with a half dressed block, mallet and chisels
    k.on(0.78); bb(k, 0.96, 0.1, 0.5, -0.4, 0.56, -0.62, { c: COL.sawnB }, 0.02); for (const x of [-0.78, -0.02]) for (const z of [-0.8, -0.44]) tb(k, [x, 0, z], [x * 0.96 - 0.02, 0.52, z], 0.09); k.on(0.82); bb(k, 0.46, 0.32, 0.34, -0.5, 0.77, -0.62, { s: 'stone', c: CUT[2] }, 0.03); k.ball(0.17, { s: 'stone', c: ROUGH[2], at: [-0.3, 0.8, -0.62] }, 1, 0.45, 4); k.pole(0.065, 0.055, 0.12, 8, { s: 'wood', c: C.oakL, at: [-0.02, 0.68, -0.56], r: [0, 0, PI / 2] }); rod(k, [-0.02, 0.66, -0.52], [0.02, 0.64, -0.3], 0.016, COL.cutWood); for (const i of [0, 1]) rod(k, [-0.12 + i * 0.07, 0.625, -0.46], [-0.16 + i * 0.07, 0.625, -0.66], 0.011, COL.ironL, 4, 'iron');
    // rough rock on one side, dressed stones on the other
    for (let i = 0; i < 8; i++) { k.on(0.7 + i * 0.02, i > 5 ? 4 : 0); const r = [0.3, 0.26, 0.22, 0.24, 0.19, 0.16, 0.2, 0.15][i]; k.ball(r, { s: 'stone', c: ROUGH[i % 3], at: [[-0.82, -0.42, -0.98, -0.66, -0.32, -1.02, -0.68, -0.44][i], [0.19, 0.17, 0.14, 0.14, 0.11, 0.09, 0.42, 0.36][i], [0.34, 0.22, 0.74, 0.8, 0.66, 1.02, 0.46, 0.42][i]], r: [i, i * 2.3, 0] }, 1, 0.42, i + 2); }
    for (let r = 0; r < 4; r++) for (let i = 0; i < (r === 3 ? 1 : 2); i++) for (let j = 0; j < (r > 1 ? 1 : 2); j++) { k.on(0.8 + (r * 4 + i * 2 + j) * 0.007, r > 1 ? 3 + r + i : 0); bb(k, 0.42, 0.205, 0.31, 0.7 + (i - 0.5) * 0.435 + (r === 3 ? 0.2 : 0), 0.125 + r * 0.21, -0.8 + j * 0.325 + 0.02 * hash(r, i), { s: 'stone', c: CUT[(i + j * 2 + r) % 4], r: [0, (hash(i + j * 3, r) - 0.5) * 0.06, 0] }, 0.02); }
    // tripod with a pulley and a windlass; the rope and its load move, see LIVE
    const A: V3 = [0.5, 2.42, 0.42]; for (const [i, p] of ([[-0.12, 0, 0.98], [1.1, 0, 0.98], [0.5, 0, -0.34]] as V3[]).entries()) { k.on(0.34 + i * 0.05); const d = A.map((v, j) => v + (v - p[j]) * 0.05) as V3; k.bar(p, d, 0.055, { s: 'wood', c: COL.sawn }, 7); bx(k, 0.2, 0.05, 0.2, p[0], 0.02, p[2], { s: 'stone', c: ROUGH[i] }); } k.on(0.5); for (let i = 0; i < 3; i++) k.geo(new THREE.TorusGeometry(0.095, 0.02, 4, 9), { s: 'rope', c: i % 2 ? '#bfa573' : COL.rope, at: [A[0], A[1] - 0.06 + i * 0.04, A[2]], r: [PI / 2, 0, 0] }); k.pole(0.085, 0.085, 0.055, 10, { s: 'wood', c: C.oak, at: [A[0], A[1] - 0.22, A[2]], r: [0, 0, PI / 2] }).box(0.1, 0.2, 0.05, { s: 'iron', c: COL.iron, at: [A[0], A[1] - 0.16, A[2]] }, 0.01);
    k.on(0.56); k.pole(0.06, 0.06, 1.12, 8, { s: 'wood', c: COL.sawnB, ax: 0, at: [0.49, 0.52, 0.86], r: [0, 0, PI / 2] }).pole(0.085, 0.085, 0.34, 9, { s: 'rope', c: COL.rope, at: [0.49, 0.52, 0.86], r: [0, 0, PI / 2] }); for (const x of [-0.04, 1.02]) for (const a of [0.4, 1.97]) k.box(0.025, 0.42, 0.04, { s: 'wood', c: COL.cutWood, at: [x, 0.52, 0.86], r: [a, 0, 0] }, 0.006); rod(k, [0.49, 0.6, 0.85], [A[0], A[1] - 0.24, A[2] + 0.08], 0.012, COL.rope, 4, 'rope');
    k.on(0.92); for (let i = 0; i < 34; i++) { const r = 0.025 + 0.035 * hash(i, 1); k.geo(new THREE.TetrahedronGeometry(r), { s: 'stone', c: pick(CUT, i), at: [-1.05 + hash(i, 2) * 2.1, 0.03, -0.3 + hash(i, 3) * 1.35], r: [i, i * 2, 0] }); } k.box(0.34, 0.05, 0.05, { s: 'wood', ax: 0, c: COL.cutWood, at: [0.02, 0.05, 0.14], r: [0, 0.5, 0] }, 0.006).box(0.05, 0.05, 0.28, { s: 'wood', ax: 2, c: COL.cutWood, at: [-0.06, 0.05, 0.34], r: [0, 0.5, 0] }, 0.006);
  },
  farm: k => {
    const bed = (x: number, z: number, w: number, d: number, t: number, rows: number) => { k.on(t); bx(k, w, 0.1, d, x, 0.03, z, { s: 'mud', c: C.soil }); for (const s of SIDES) { bx(k, 0.05, 0.16, d + 0.05, x + s * (w / 2), 0.07, z, { c: pick(BOARD, t * 90 + s) }); bx(k, w + 0.05, 0.16, 0.05, x, 0.07, z + s * (d / 2), { c: pick(BOARD, t * 70 + s, 2) }); } for (let i = 0; i < rows; i++) { k.on(t + 0.06 + i * 0.01); k.pole(0.055, 0.115, d - 0.1, 4, { s: 'mud', c: i % 2 ? '#775a3d' : '#6f5338', at: [x + ((i + 0.5) / rows - 0.5) * (w - 0.06), 0.09, z], r: [PI / 2, PI / 4, 0] }); } };
    k.on(0); yard(k, 3.3, 2.95, '#92794f', 7); bed(-0.83, -0.06, 1.24, 2.28, 0.05, 6); bed(0.82, -0.66, 1.24, 1.08, 0.2, 4); bed(0.82, 0.63, 1.24, 0.9, 0.32, 4);
    // a fence with a gap at the front
    const post = (x: number, z: number, i: number) => { k.on(0.44 + i * 0.006, hash(i, 8) > 0.75 ? 7 : 0); k.pole(0.034, 0.042, 0.62 + 0.08 * hash(i, 1), 6, { s: 'wood', c: i % 2 ? COL.sawnB : COL.barkB, at: [x, 0.3, z], r: [(hash(i, 2) - 0.5) * 0.1, i, (hash(i, 3) - 0.5) * 0.1] }); }; let n = 0; const run = (a: [number, number], b: [number, number], m: number) => { for (let i = 0; i <= m; i++) post(a[0] + ((b[0] - a[0]) * i) / m, a[1] + ((b[1] - a[1]) * i) / m, n++); for (let i = 0; i < m; i++) for (const y of [0.26, 0.48]) { k.on(0.56 + n * 0.004 + i * 0.01, hash(n + i, y * 90) > 0.5 ? 2 + Math.floor(hash(n + i, 4) * 7) : 0); const p = (u: number, e: number): V3 => [a[0] + ((b[0] - a[0]) * u) / m, y + (hash(i + e, n + y * 10) - 0.5) * 0.05, a[1] + ((b[1] - a[1]) * u) / m]; rod(k, p(i - 0.05, 0), p(i + 1.05, 1), 0.024, i % 2 ? COL.sawn : '#b98d58', 5); } };
    run([-1.53, 1.3], [-1.53, -1.32], 4); run([-1.53, -1.32], [1.53, -1.32], 5); run([1.53, -1.32], [1.53, 1.3], 4); run([-1.53, 1.3], [-0.3, 1.3], 2); run([0.3, 1.3], [1.53, 1.3], 2); for (const x of [-0.3, 0.3]) bb(k, 0.1, 0.86, 0.1, x, 0.42, 1.3, { c: C.oakL }), bb(k, 0.13, 0.05, 0.13, x, 0.87, 1.3, { c: COL.ochre, s: 'bronze' }, 0.012);
    // the scarecrow stands on the path at the back
    k.on(0.84); k.pole(0.03, 0.04, 1.5, 6, { s: 'wood', c: COL.barkB, at: [0, 0.74, -0.86] }); rod(k, [-0.5, 1.12, -0.86], [0.5, 1.17, -0.86], 0.026, COL.barkB); k.geo(new THREE.LatheGeometry([[0.24, -0.34], [0.17, -0.05], [0.19, 0.14], [0.1, 0.24], [0.04, 0.27]].map(([a, b]) => new THREE.Vector2(a, b)), 7).scale(1, 1, 0.72), { c: '#ffffff', tint: true, at: [0, 1.0, -0.86] }).pole(0.185, 0.185, 0.045, 7, { s: 'rope', c: COL.rope, at: [0, 0.96, -0.86] }); for (const s of SIDES) { k.geo(new THREE.CylinderGeometry(0.06, 0.1, 0.36, 6), { c: '#ffffff', tint: true, at: [s * 0.3, 1.14, -0.86], r: [0, 0, s * 1.62] }); for (let i = 0; i < 4; i++) rod(k, [s * 0.46, 1.15, -0.86], [s * (0.58 + 0.03 * hash(i, 2)), 1.08 + i * 0.05, -0.86 + (i % 2 ? 0.05 : -0.05)], 0.01, THATCH[2], 3); } k.ball(0.125, { c: '#d8c193', s: 'skin', at: [0, 1.4, -0.85] }, 1, 0.1).geo(new THREE.ConeGeometry(0.17, 0.2, 8), { s: 'thatch', c: THATCH[0], at: [0, 1.57, -0.86], r: [0.1, 0, 0.12] }).pole(0.26, 0.27, 0.025, 9, { s: 'thatch', c: THATCH[1], at: [0, 1.49, -0.86], r: [0.1, 0, 0.12] }).box(0.028, 0.028, 0.02, { c: COL.soot, at: [-0.045, 1.43, -0.735] }, 0.004).box(0.028, 0.028, 0.02, { c: COL.soot, at: [0.045, 1.43, -0.735] }, 0.004).box(0.09, 0.016, 0.02, { c: C.clayD, at: [0, 1.36, -0.735] }, 0.003); for (const [i, x] of [-0.12, 0.1].entries()) k.box(0.09, 0.09, 0.02, { c: i ? COL.ember : COL.chalk, at: [x, 0.9 + i * 0.1, -0.7], r: [0.1, 0, 0.2] }, 0.004);
    // harvest basket, fork and a water butt by the gate
    k.on(0.88); k.geo(new THREE.CylinderGeometry(0.16, 0.12, 0.17, 8, 1, true), { s: 'rope', c: '#b98f52', at: [0, 0.1, 0.72] }).geo(new THREE.TorusGeometry(0.16, 0.016, 4, 9), { s: 'rope', c: COL.rope, at: [0, 0.185, 0.72], r: [PI / 2, 0, 0] }).geo(new THREE.CircleGeometry(0.15, 8).rotateX(-PI / 2), { c: C.soil, at: [0, 0.14, 0.72] }); for (let i = 0; i < 7; i++) { const a = i * 0.9; k.ball(0.055, { c: ['#c8562f', C.leaf, COL.ochre][i % 3], at: [Math.cos(a) * 0.085, 0.19, 0.72 + Math.sin(a) * 0.085] }, 0); } tb(k, [0.02, 0.02, 0.16], [0.16, 1.0, 0.1], 0.03, COL.cutWood); for (let i = 0; i < 3; i++) rod(k, [0.16 + (i - 1) * 0.05, 1.0, 0.1], [0.18 + (i - 1) * 0.06, 1.2, 0.09], 0.01, COL.ironL, 4, 'iron'); bx(k, 0.15, 0.02, 0.02, 0.16, 1.0, 0.1, { s: 'iron', c: COL.ironL });
  },
  pile: k => { // paving inside a kerb, with a low frame the logs lean on. What lies on it comes from `live`
    k.on(0); yard(k, 2.7, 2.7, C.soil, 5); for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const q = i * 7 + j; k.on(0.1 + q * 0.015); bb(k, 0.43, 0.13 + 0.03 * hash(q, 1), 0.43, (i - 2) * 0.45, 0.07, (j - 2) * 0.45, { s: 'stone', c: pick(ROUGH, q), r: [0, (hash(q, 2) - 0.5) * 0.05, 0] }, 0.02); }
    for (let e = 0; e < 4; e++) k.group(0, 0, 0, e, () => { for (let i = 0; i < 5; i++) { k.on(0.5 + e * 0.06 + i * 0.01); bb(k, 0.44, 0.2, 0.14, (i - 2) * 0.46, 0.1, 1.14, { s: 'stone', c: pick(CUT, i, e) }, 0.02); } });
    k.on(0.85); for (const x of [-1.06, -0.02]) tb(k, [x, 0.1, -0.98], [x, 0.98, -0.98], 0.08, C.oak); tb(k, [-1.12, 0.62, -0.98], [0.04, 0.62, -0.98], 0.06, C.oakL);
  },
  barracks: k => { // a squat stone hall with battlements, and a yard in front where gear is put on
    const X = 1.36, zb = -1.22, zf = 0.5, H = 1.86, zc = (zb + zf) / 2, Z = (zf - zb) / 2, rows = 7, h = H / rows;
    k.on(0); yard(k, 3.5, 3.1, C.soil, 8); for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) { const q = i * 3 + j; k.on(0.04 + q * 0.004); bx(k, 0.42, 0.1 + 0.03 * hash(q, 3), 0.4, (i - 3) * 0.44, 0.04, 0.76 + j * 0.42, { s: 'stone', c: pick(ROUGH, q, 4), r: [0, (hash(q, 5) - 0.5) * 0.06, 0] }); }
    // the core goes up with the courses round it, and comes down with them
    for (let r = 0; r < rows; r++) { k.on(0.1 + (r / rows) * 0.45); bx(k, X * 2 - 0.2, h, Z * 2 - 0.2, 0, (r + 0.5) * h - 0.03, zc, { s: 'stone', c: COL.mortar }); }
    k.on(0.58); for (let i = 0; i < 8; i++) bx(k, (X * 2 - 0.24) / 8 - 0.01, 0.05, Z * 2 - 0.24, (i - 3.5) * ((X * 2 - 0.24) / 8), H - 0.01, zc, { c: i % 2 ? BOARD[2] : COL.sawnB, ax: 2 });
    // courses of squared stone on all four sides, with room for the door and the slits
    for (let e = 0; e < 4; e++) k.group(0, 0, zc, e, () => { const W = e % 2 ? Z : X, D = e % 2 ? X : Z, n = e % 2 ? 4 : 6; for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) { const w = (W * 2) / n, x = (i + 0.5 - n / 2) * w + (r % 2 ? w * 0.2 : -w * 0.2) * (i && i < n - 1 ? 1 : 0), key = e * 100 + r * 10 + i; if (!e && r < 5 && Math.abs(x) < 0.5) continue; k.on(0.12 + (r / rows) * 0.45 + i * 0.004, hash(key, 7) > 0.6 ? 2 + Math.floor(hash(key, 8) * 7) : 0); bx(k, w - 0.02, h - 0.02, 0.15, x, (r + 0.5) * h, D - 0.045 + 0.025 * hash(key, 9), { s: 'stone', c: pick(r % 3 ? ROUGH : CUT, key, 2) }); } });
    for (const x of SIDES) for (const z of [zb, zf]) { for (let r = 0; r < 5; r++) { k.on(0.12 + (r / 5) * 0.45); bb(k, 0.3, 0.4, 0.3, x * (X - 0.04), 0.2 + r * 0.42, z + (z > 0 ? -0.04 : 0.04), { s: 'stone', c: pick(CUT, r, x * 3 + z) }, 0.022); } }
    // a string course, then the battlements
    k.on(0.6); for (const z of [zb, zf]) bb(k, X * 2 + 0.2, 0.1, 0.22, 0, H + 0.02, z, { s: 'stone', c: CUT[1] }); for (const x of SIDES) bb(k, 0.22, 0.1, Z * 2 + 0.2, x * X, H + 0.02, zc, { s: 'stone', c: CUT[1] });
    for (let e = 0; e < 4; e++) k.group(0, 0, zc, e, () => { const W = e % 2 ? Z : X, D = e % 2 ? X : Z, n = e % 2 ? 3 : 5; for (let i = 0; i < n; i++) { k.on(0.64 + e * 0.03 + i * 0.01, hash(i + e * 9, 4) > 0.5 ? 1 + Math.floor(hash(i + e * 9, 5) * 6) : 0); const x = (i - (n - 1) / 2) * ((W * 2) / (n - 1 || 1)); bb(k, 0.32, 0.34, 0.2, x * 0.98, H + 0.23, D, { s: 'stone', c: pick(CUT, i, e) }, 0.025); } });
    // door under a lintel, slits, banners
    k.on(0.72); bb(k, 1.04, 0.2, 0.26, 0, 1.36, zf + 0.04, { s: 'stone', c: CUT[0] }, 0.03); for (const x of SIDES) bb(k, 0.14, 1.28, 0.24, x * 0.47, 0.64, zf + 0.04, { s: 'stone', c: CUT[2] ?? CUT[0] }, 0.02); door(k, 0, 0.04, zf + 0.06, 0.74, 1.2, 5);
    for (const x of SIDES) { k.on(0.8); bx(k, 0.09, 0.42, 0.04, x * 0.92, 1.08, zf + 0.07, { s: 'lamp', c: C.glow }); bb(k, 0.24, 0.07, 0.1, x * 0.92, 1.33, zf + 0.06, { s: 'stone', c: CUT[1] }, 0.01); k.on(0.88); rod(k, [x * 0.92, 1.8, zf + 0.02], [x * 0.92, 1.8, zf + 0.3], 0.018, COL.ironL, 5, 'iron'); k.cloth(0.46, 0.3, { c: '#ffffff', tint: true, at: [x * 0.92, 1.8, zf + 0.24], r: [0, 0, -PI / 2] }, 'tail', 0); }
    // the yard: a fire pit, a rack of spears and shields, a straw man to hit
    k.on(0.84); for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; bx(k, 0.15, 0.14, 0.12, Math.cos(a) * 0.25, 0.13, 1.06 + Math.sin(a) * 0.25, { s: 'stone', c: pick(ROUGH, i, 6), r: [0, -a, 0] }); } k.pole(0.2, 0.22, 0.06, 8, { s: 'iron', c: '#2a2422', at: [0, 0.12, 1.06] }); for (let i = 0; i < 3; i++) { const a = i * 2.1; rod(k, [Math.cos(a) * 0.17, 0.13, 1.06 + Math.sin(a) * 0.17], [-Math.cos(a) * 0.05, 0.3, 1.06 - Math.sin(a) * 0.05], 0.032, COL.bark, 5); }
    k.on(0.9); for (const x of [-1.42, -0.62]) tb(k, [x, 0.06, 1.12], [x, 0.92, 1.12], 0.07, C.oak); tb(k, [-1.5, 0.78, 1.12], [-0.54, 0.78, 1.12], 0.055, C.oakL); for (let i = 0; i < 4; i++) { const x = -1.32 + i * 0.2; rod(k, [x, 0.08, 1.24], [x + 0.03, 1.42, 1.06], 0.016, COL.cutWood, 5); k.geo(new THREE.ConeGeometry(0.035, 0.16, 4), { s: 'iron', c: COL.ironL, at: [x + 0.032, 1.5, 1.05] }); }
    k.on(0.93); for (const [x, c] of [[-1.18, true], [-0.84, false]] as const) k.geo(new THREE.CylinderGeometry(0.17, 0.17, 0.035, 10), { s: 'wood', c: c ? '#ffffff' : COL.sawnB, tint: c, at: [x, 0.4, 1.22], r: [PI / 2 - 0.12, 0, 0] }).geo(new THREE.SphereGeometry(0.05, 6, 4), { s: 'iron', c: COL.ironL, at: [x, 0.4, 1.24] });
    k.on(0.95); rod(k, [1.1, 0.04, 1.1], [1.1, 1.34, 1.1], 0.04, C.oak, 6); rod(k, [0.82, 1.0, 1.1], [1.38, 1.0, 1.1], 0.028, C.oakL, 5); k.geo(new THREE.CylinderGeometry(0.15, 0.19, 0.5, 8), { s: 'thatch', c: '#c9a65c', at: [1.1, 0.82, 1.1] }).ball(0.12, { s: 'thatch', c: '#b8944c', at: [1.1, 1.2, 1.1] }, 1, 0.1); for (const y of [0.68, 0.95]) k.pole(0.18, 0.18, 0.03, 8, { s: 'rope', c: COL.rope, at: [1.1, y, 1.1] });
  },
  store: k => {
    const X = 0.98, Z = 0.78, F = 0.34, H = 1.46, zc = -0.18; k.on(0); for (const x of [-0.86, 0, 0.86]) for (const z of [-0.94, -0.18, 0.52]) { k.pole(0.1, 0.15, 0.22, 7, { s: 'stone', c: pick(CUT, x * 7, z * 9), at: [x, 0.11, z] }).pole(0.2, 0.16, 0.07, 8, { s: 'stone', c: pick(CUT, x * 5, z * 4), at: [x, 0.25, z] }); }
    k.on(0.06); for (const x of [-0.86, 0, 0.86]) bb(k, 0.15, 0.1, Z * 2 + 0.1, x, F - 0.02, zc, { c: C.oak }); k.on(0.12); bx(k, X * 2 + 0.16, 0.07, Z * 2 + 0.16, 0, F + 0.05, zc, { c: COL.sawnB, ax: 0 });
    // boarded walls between stout posts
    const wall = (W: number, z: number, t: number, skip?: number) => { for (const x of [-W, W]) { k.on(t); bb(k, 0.16, H - F, 0.16, x, (H + F) / 2 + 0.06, z, { c: C.oak }, 0.022); } k.on(t + 0.06); bb(k, W * 2 + 0.2, 0.13, 0.15, 0, H + 0.02, z, { c: C.oak }, 0.018); bb(k, W * 2, 0.1, 0.13, 0, F + 0.13, z, { c: C.oak }, 0.014); const n = Math.round((W * 2) / 0.18); for (let i = 0; i < n; i++) { const x = (i + 0.5 - n / 2) * ((W * 2) / n); if (skip && Math.abs(x) < skip) continue; const key = Math.round(t * 900) + i * 3; k.on(0.4 + (i / n) * 0.12 + t * 0.2, hash(key, 1) > 0.6 ? 2 + Math.floor(hash(key, 2) * 7) : 0); bx(k, (W * 2) / n - 0.012, H - F - 0.1, 0.04, x, (H + F) / 2 + 0.06, z - 0.02 + 0.012 * hash(key, 3), { c: ['#8f6239', '#7f5632', '#9d6f43', '#75502f'][Math.floor(hash(key, 4) * 4)] }); } };
    k.group(0, 0, zc, 0, () => wall(X, Z, 0.14, 0.5)); k.group(0, 0, zc, 2, () => wall(X, Z, 0.16)); for (const t of [1, 3]) k.group(0, 0, zc, t, () => { wall(Z, X, 0.18); k.on(0.3); tb(k, [-Z, F + 0.2, X + 0.02], [Z, H - 0.06, X + 0.02], 0.085); }); k.on(0.42); bx(k, X * 2 - 0.14, H - F, 0.03, 0, (H + F) / 2 + 0.05, -0.2, { c: '#2a2019' });
    // barn roof: steep below, shallow above
    const y1 = 2.14, x1 = 0.74, R = 2.56, E = 1.22, z0 = -1.1, z1 = 0.78; for (let i = 0; i < 4; i++) { k.on(0.32 + i * 0.02); const z = z0 + 0.12 + i * 0.545; for (const s of SIDES) { tb(k, [s * (E - 0.04), H - 0.1, z], [s * x1, y1 - 0.05, z], 0.085, C.oakL); tb(k, [s * x1, y1 - 0.06, z], [0, R - 0.07, z], 0.085, C.oakL); } tb(k, [-x1, y1 - 0.1, z], [x1, y1 - 0.1, z], 0.075, C.oakL); }
    slope(k, { x0: E, y0: H - 0.08, x1, y1, z0, z1, rows: 4, cols: 8, t: 0.045, c: SHINGLE, s: 'wood', from: 0.62, to: 0.74, rag: 0.05, seed: 1 }); slope(k, { x0: x1 + 0.05, y0: y1 - 0.01, x1: 0, y1: R, z0, z1, rows: 4, cols: 8, t: 0.045, c: SHINGLE, s: 'wood', from: 0.74, to: 0.85, rag: 0.05, seed: 2 }); k.on(0.86); for (const s of SIDES) bb(k, 0.17, 0.045, z1 - z0 + 0.06, s * 0.07, R + 0.035, (z0 + z1) / 2, { c: C.oak, ax: 2, r: [0, 0, -s * 0.5] }, 0.01);
    // gables and the hoist
    for (const [z, d, t] of [[zc + Z, 1, 0.5], [zc - Z, -1, 0.52]]) { const o = [[-X - 0.1, H], [X + 0.1, H], [x1, y1 - 0.06], [0, R - 0.06], [-x1, y1 - 0.06]]; k.on(t); for (let i = 1; i < 4; i++) { const q = [o[0], o[i], o[i + 1]].map(p => [p[0], p[1], z]); k.raw(q, { s: 'wood', c: '#8f6239' }).raw([...q].reverse(), { s: 'wood', c: '#4d3722' }); } for (let i = -4; i <= 4; i++) { const x = i * 0.21, top = Math.abs(x) < x1 ? y1 + (R - y1) * (1 - Math.abs(x) / x1) : H + ((y1 - H) * (X + 0.16 - Math.abs(x))) / (X + 0.16 - x1); k.on(t + 0.02 + (i + 4) * 0.008); bx(k, 0.03, top - H - 0.1, 0.03, x + 0.105, (H + top) / 2 - 0.02, z + d * 0.015, { c: C.oak }); } k.on(0.87); for (const s of SIDES) { const b = d > 0 ? z1 + 0.02 : z0 - 0.02; tb(k, [s * (E + 0.04), H - 0.14, b], [s * (x1 - 0.01), y1 + 0.05, b], 0.075, C.oak); tb(k, [s * (x1 + 0.02), y1 + 0.05, b], [-s * 0.04, R + 0.06, b], 0.075, C.oak); } }
    const f = zc + Z; k.on(0.7); bb(k, 0.12, 0.13, 1.0, 0, 2.3, f + 0.1, { c: C.oak, ax: 2 }, 0.018); tb(k, [0, 1.98, f + 0.02], [0, 2.27, f + 0.34], 0.07, C.oak); k.pole(0.075, 0.075, 0.05, 9, { s: 'iron', c: COL.iron, at: [0, 2.17, f + 0.51], r: [0, 0, PI / 2] }).box(0.09, 0.12, 0.03, { s: 'iron', c: COL.ironL, at: [0, 2.22, f + 0.51] }, 0.008);
    k.on(0.88); bb(k, 0.46, 0.46, 0.05, 0, 1.78, f + 0.03, { c: '#ffffff', tint: true }, 0.01); for (const s of SIDES) tb(k, [s * 0.2, 1.6, f + 0.065], [-s * 0.2, 1.96, f + 0.065], 0.04); for (const s of SIDES) bx(k, 0.05, 0.54, 0.07, s * 0.25, 1.78, f + 0.03, { c: C.oak });
    // double doors, ramp, and goods waiting outside
    for (const s of SIDES) { k.on(0.89, s > 0 ? 8 : 0); for (let i = 0; i < 3; i++) bx(k, 0.148, 0.92, 0.05, s * (0.083 + i * 0.152), F + 0.6, f + 0.03 + 0.008 * (i % 2), { c: i % 2 ? '#ffffff' : '#e4dccf', tint: true }); tb(k, [s * 0.04, F + 0.26, f + 0.075], [s * 0.44, F + 0.94, f + 0.075], 0.05, C.oak); for (const y of [0.22, 0.98]) bx(k, 0.43, 0.055, 0.02, s * 0.235, F + y, f + 0.078, { s: 'iron', c: COL.iron }); for (const y of [0.22, 0.98]) for (const x of [0.12, 0.36]) k.geo(new THREE.OctahedronGeometry(0.024), { s: 'iron', c: COL.ironL, at: [s * x, F + y, f + 0.095] }); k.geo(new THREE.TorusGeometry(0.045, 0.012, 4, 8), { s: 'iron', c: COL.ironL, at: [s * 0.07, F + 0.58, f + 0.085] }); bb(k, 0.1, 1.06, 0.12, s * 0.52, F + 0.6, f + 0.02, { c: C.oak }, 0.014); }
    k.on(0.9); bb(k, 1.2, 0.11, 0.14, 0, H - 0.06, f + 0.03, { c: C.oak }, 0.014); for (let i = 0; i < 5; i++) bx(k, 0.19, 0.045, 0.58, (i - 2) * 0.2, 0.2, f + 0.27, { c: pick(BOARD, i, 5), ax: 2, r: [0.58, 0, 0] }); for (const z of [0.16, 0.36]) bx(k, 0.98, 0.03, 0.04, 0, 0.335 - z * 0.64 + 0.06, f + z, { c: C.oakL, r: [0.58, 0, 0] });
    k.on(0.91); barrel(k, 0.83, 0.86, 0.19, 0.5); k.on(0.92, 5); barrel(k, 1.1, 0.62, 0.15, 0.4); k.on(0.92); crate(k, -0.84, 0, 0.84, 0.4, 0.15); k.on(0.925, 4); crate(k, -0.82, 0.32, 0.82, 0.27, -0.3); k.on(0.93); sack(k, -0.5, 0, 0.94, 0.86, '#d3bd8c', 1); sack(k, -1.12, 0, 0.6, 0.95, '#c9b07c', 2); sack(k, 0.58, 0, 0.98, 0.78, '#dcc898', 3);
  },
  study: k => {
    const cx = -0.4, cz = -0.22, n = 8, H = 2.02, r = 0.74, v = (i: number, q: number): [number, number] => { const a = PI / 2 + ((i + 0.5) / n) * PI * 2; return [cx + Math.cos(a) * q, cz + Math.sin(a) * q]; };
    // an eight sided tower: stone below, timber and plaster above
    for (let i = 0; i < n; i++) { const [ax, az] = v(i - 1, r), [bx1, bz] = v(i, r), mx = (ax + bx1) / 2, mz = (az + bz) / 2, L = Math.hypot(bx1 - ax, bz - az), ry = Math.atan2(mx - cx, mz - cz), side = (w: number, h: number, d: number, y: number, out: number, p: Put, u = 0) => k.geo(new THREE.BoxGeometry(w, h, d), { s: 'stone', ax: 1, at: [mx + Math.sin(ry) * out + Math.cos(ry) * u, y, mz + Math.cos(ry) * out - Math.sin(ry) * u], r: [0, ry, 0], ...p });
      for (let c = 0; c < 4; c++) { k.on(0.02 + c * 0.03 + i * 0.002); if (i === 0 && c) continue; if (c % 2) side(L + 0.03, 0.2, 0.12, 0.1 + c * 0.205, 0, { c: pick(ROUGH, i, c) }); else for (const s of SIDES) side(L / 2 + 0.005, 0.2, 0.12, 0.1 + c * 0.205, 0.01 * s, { c: pick(CUT, i * 3 + s, c) }, (s * L) / 4); }
      k.on(0.16 + i * 0.008); const [px, pz] = v(i, r + 0.015); bb(k, 0.1, H - 0.8, 0.1, px, 0.8 + (H - 0.8) / 2, pz, { c: C.oak, r: [0, ry + PI / 8, 0] }, 0.014); k.on(0.28); for (const y of [0.86, 1.42, H - 0.03]) side(L + 0.02, 0.085, 0.1, y, 0.02, { s: 'wood', ax: Math.abs(Math.sin(ry)) > 0.7 ? 2 : 0, c: C.oak });
      k.on(0.42 + i * 0.01); side(L, H - 0.86, 0.02, (H + 0.86) / 2, -0.05, { s: 'plaster', c: C.daub }); for (const [j, y] of [1.14, 1.72].entries()) { k.on(0.52 + i * 0.01 + j * 0.02, hash(i, j + 2) > 0.5 ? 3 + Math.floor(hash(i, j + 6) * 6) : 0); side(L - 0.04, 0.52, 0.05, y, 0, { c: C.plaster }); }
      if (i === 1 || i === 7 || i === 5) { k.on(0.9); side(0.24, 0.34, 0.03, 1.72, 0.03, { s: 'lamp', c: C.glow }); side(0.02, 0.34, 0.03, 1.72, 0.045, { s: 'wood', c: C.oak }); for (const s of SIDES) side(0.04, 0.4, 0.05, 1.72, 0.04, { s: 'wood', c: C.oakL }, s * 0.135); side(0.34, 0.045, 0.08, 1.53, 0.05, { s: 'wood', c: C.oakL, ax: 0 }); }
    }
    const zf = cz + r * Math.cos(PI / 8); k.group(cx, 0, 0, 0, () => { k.on(0.9); door(k, 0, 0.1, zf + 0.03, 0.4, 0.96, 3); bb(k, 0.62, 0.1, 0.22, 0, 0.04, zf + 0.16, { s: 'stone', c: CUT[1] }, 0.025); });
    // copper dome with ribs, a slit and the telescope
    const D: [number, number][] = [[0.86, H], [0.86, H + 0.07], [0.8, H + 0.1], [0.78, H + 0.27], [0.67, H + 0.48], [0.46, H + 0.65], [0.2, H + 0.75], [0.0, H + 0.78]]; for (let i = 0; i < D.length - 1; i++) { k.on(0.64 + i * 0.03, i > 3 && i < 6 ? 8 : 0); k.geo(new THREE.LatheGeometry([new THREE.Vector2(...D[i]), new THREE.Vector2(...D[i + 1])], 12), { s: i < 2 ? 'wood' : 'iron', c: i < 2 ? C.oak : i % 2 ? C.copper : '#5aa48f', at: [cx, 0, cz] }); } k.on(0.6); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI, p = (q: number, y: number): V3 => [cx + Math.cos(a) * q, y, cz + Math.sin(a) * q]; tb(k, p(0.74, H), p(0.4, H + 0.6), 0.05, C.oakL); tb(k, p(-0.74, H), p(-0.4, H + 0.6), 0.05, C.oakL); }
    k.on(0.86); for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * PI * 2 + PI / 2; if (i === 0 || i === 11) continue; for (let j = 3; j < 6; j++) rod(k, [cx + Math.cos(a) * D[j][0], D[j][1] + 0.005, cz + Math.sin(a) * D[j][0]], [cx + Math.cos(a) * D[j + 1][0], D[j + 1][1] + 0.005, cz + Math.sin(a) * D[j + 1][0]], 0.014, C.copperD, 4, 'iron'); } k.ball(0.07, { s: 'bronze', c: COL.bronze, at: [cx, H + 0.84, cz] }, 1); rod(k, [cx, H + 0.86, cz], [cx, H + 1.14, cz], 0.012, COL.bronze, 5, 'bronze'); bx(k, 0.24, 0.02, 0.02, cx, H + 1.05, cz, { s: 'bronze', c: COL.bronze }); cone(k, 0.035, 0.1, 4, { s: 'bronze', c: COL.bronze, at: [cx + 0.16, H + 1.05, cz], r: [0, 0, -PI / 2] });
    for (let i = 2; i < 5; i++) { const [a, b] = [D[i], D[i + 1]], q = 0.016, u = (x: number, p: [number, number]) => [cx + x, p[1] + q, cz + p[0] + q]; k.raw([u(-0.14, a), u(0.14, a), u(0.14, b), u(-0.14, a), u(0.14, b), u(-0.14, b)], { c: '#1b1714' }); for (const s of SIDES) tb(k, u(s * 0.15, a) as V3, u(s * 0.15, b) as V3, 0.05, C.oakL); } bx(k, 0.34, 0.05, 0.06, cx, D[2][1] + 0.02, cz + D[2][0] + 0.02, { c: C.oakL }); bx(k, 0.34, 0.05, 0.06, cx, D[5][1] + 0.02, cz + D[5][0] + 0.02, { c: C.oakL }); const tp = (u: number): V3 => [cx, H + 0.26 + u * 0.62, cz + 0.4 + u * 0.78]; k.on(0.91); for (const [a, b, q, c] of [[0, 0.5, 0.06, COL.bronze], [0.48, 0.86, 0.075, COL.bronze], [0.84, 0.9, 0.095, COL.ochre], [0.46, 0.5, 0.085, COL.ochre]] as const) k.bar(tp(a), tp(b), q, { s: 'bronze', c }, 9); k.bar(tp(0.895), tp(0.905), 0.075, { s: 'iron', c: '#86b0b6' }, 9);
    // the drawing room: a lean-to with one great window
    const X0 = 0.26, X1 = 1.1, Zb = -0.96, Zf = 0.22, hi = 1.62, lo = 1.28; k.on(0.04); for (let i = 0; i < 3; i++) bb(k, 0.3, 0.2, 0.14, X0 + 0.12 + i * 0.3, 0.08, Zf, { s: 'stone', c: pick(ROUGH, i, 7) }); for (let i = 0; i < 4; i++) bb(k, 0.14, 0.2, 0.32, X1, 0.08, Zb + 0.12 + i * 0.32, { s: 'stone', c: pick(ROUGH, i, 8) }); k.on(0.2); for (const [x, z, h] of [[X0, Zf, hi], [X1, Zf, lo], [X1, Zb, lo], [X0, Zb, hi]]) bb(k, 0.11, h - 0.1, 0.11, x, h / 2 + 0.08, z, { c: C.oak }, 0.014); bb(k, 0.94, 0.1, 0.12, 0.68, 0.24, Zf, { c: C.oak }); tb(k, [X0, hi, Zf], [X1 + 0.02, lo, Zf], 0.1); tb(k, [X0, hi, Zb], [X1 + 0.02, lo, Zb], 0.1); bb(k, 0.12, 0.1, 1.3, X1, lo, (Zf + Zb) / 2, { c: C.oak }); bb(k, 0.1, 0.1, 1.2, X1, 0.24, (Zf + Zb) / 2, { c: C.oak });
    k.on(0.5, 6); bx(k, 0.05, 0.98, 1.1, X1 - 0.01, 0.76, (Zf + Zb) / 2, { s: 'plaster', c: C.plaster, ax: 1 }); k.on(0.52); bx(k, 0.8, 1.14, 0.05, 0.68, 0.8, Zb, { s: 'plaster', c: C.plaster, ax: 1 }); k.on(0.54); bx(k, 0.76, 0.26, 0.05, 0.68, 0.4, Zf - 0.01, { s: 'plaster', c: C.plaster }); bx(k, 0.76, 0.2, 0.05, 0.64, 1.3, Zf - 0.012, { s: 'plaster', c: C.plaster, r: [0, 0, -0.1] }); k.on(0.9); pane(k, 0.68, 0.87, Zf + 0.01, 0.66, 0.58, { v: 3, r: 2 }); k.group(X1, 0, -0.36, 1, () => pane(k, 0, 0.84, 0.01, 0.36, 0.36));
    const ra = Math.atan2(hi - lo, X1 - X0); for (let i = 0; i < 4; i++) for (let j = 0; j < 6; j++) { const u = (i + 0.5) / 4, key = i * 17 + j; k.on(0.74 + (i * 6 + j) * 0.005, hash(key, 1) > 0.5 ? 2 + Math.floor(hash(key, 2) * 7) : 0); k.geo(new THREE.BoxGeometry(0.34, 0.04, 0.226), { s: 'wood', ax: 0, c: pick(SHINGLE, key, 4), at: [X1 + 0.12 - u * 1.04, lo + 0.04 + u * 0.4, Zb - 0.02 + j * 0.226 + (i % 2) * 0.03], r: [0, 0, -ra + 0.07] }); }
    // out front: a sloping drawing board with a plan, and a model catapult on a stool
    k.on(0.92); for (const s of SIDES) { tb(k, [0.66 + s * 0.28, 0, 0.94], [0.66 + s * 0.26, 0.62, 0.86], 0.05, COL.sawnB); tb(k, [0.66 + s * 0.28, 0, 0.58], [0.66 + s * 0.26, 0.8, 0.62], 0.05, COL.sawnB); } tb(k, [0.4, 0.26, 0.76], [0.92, 0.26, 0.76], 0.035, COL.sawnB); k.box(0.74, 0.04, 0.5, { s: 'wood', ax: 0, c: COL.sawn, at: [0.66, 0.74, 0.74], r: [0.5, 0, 0] }, 0.01).box(0.56, 0.01, 0.38, { c: '#f3ecd9', at: [0.66, 0.768, 0.748], r: [0.5, 0.06, 0] }, 0.003); const on = (u: number, w: number): V3 => [0.66 + u, 0.782 - w * 0.48, 0.752 + w * 0.878]; for (const [a, b, c, d] of [[-0.2, 0.13, 0.2, 0.13], [-0.16, 0.13, 0, -0.1], [0.16, 0.13, 0, -0.1], [-0.18, -0.12, 0.14, -0.02], [-0.08, 0.02, 0.08, 0.02]]) k.bar(on(a, b), on(c, d), 0.007, { c: COL.verdD }, 3); rod(k, on(0.22, 0.1), on(0.27, -0.12), 0.011, COL.ember, 4, 'plain');
    k.pole(0.17, 0.17, 0.035, 9, { s: 'wood', c: COL.sawn, at: [-0.98, 0.37, 0.8] }); for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5; tb(k, [-0.98 + Math.cos(a) * 0.17, 0, 0.8 + Math.sin(a) * 0.17], [-0.98 + Math.cos(a) * 0.09, 0.36, 0.8 + Math.sin(a) * 0.09], 0.035, COL.sawnB); } for (const s of SIDES) { bx(k, 0.025, 0.03, 0.3, -0.98 + s * 0.07, 0.43, 0.8, { c: COL.cutWood }); tb(k, [-0.98 + s * 0.07, 0.43, 0.78], [-0.98 + s * 0.07, 0.58, 0.82], 0.022, COL.cutWood); for (const z of [-0.1, 0.1]) k.pole(0.04, 0.04, 0.018, 8, { s: 'wood', c: C.oak, at: [-0.98 + s * 0.095, 0.425, 0.8 + z], r: [0, 0, PI / 2] }); } bx(k, 0.17, 0.022, 0.022, -0.98, 0.575, 0.82, { c: C.oak }); tb(k, [-0.98, 0.43, 0.74], [-0.98, 0.66, 0.92], 0.022, COL.sawn); k.geo(new THREE.SphereGeometry(0.04, 6, 4), { s: 'bronze', c: COL.bronze, at: [-0.98, 0.67, 0.93] });
  },
  healer: k => {
    const cz = -0.2, n = 12, H = 1.28, r = 0.9, v = (i: number, q: number): [number, number] => { const a = PI / 2 + ((i + 0.5) / n) * PI * 2; return [Math.cos(a) * q, cz + Math.sin(a) * q]; }, side = (i: number) => { const [a, b] = v(i - 1, r), [c, d] = v(i, r), mx = (a + c) / 2, mz = (b + d) / 2, ry = Math.atan2(mx, mz - cz), L = Math.hypot(c - a, d - b); return { L, ry, mx, mz, put: (w: number, h: number, t: number, y: number, out: number, p: Put, u = 0) => k.geo(new THREE.BoxGeometry(w, h, t), { s: 'stone', at: [mx + Math.sin(ry) * out + Math.cos(ry) * u, y, mz + Math.cos(ry) * out - Math.sin(ry) * u], r: [0, ry, 0], ...p }) }; };
    // a round hut, whitewashed, on a ring of field stones
    for (let i = 0; i < n; i++) { const s = side(i); k.on(0.02 + i * 0.004); s.put(s.L * 0.98, 0.2, 0.2, 0.08, 0.02, { c: pick(ROUGH, i, 2) }); k.on(0.1 + i * 0.012); const [x, z] = v(i, r - 0.03); k.pole(0.04, 0.045, H, 6, { s: 'wood', c: C.oakL, at: [x, H / 2 + 0.05, z] }); k.on(0.36 + i * 0.008); s.put(s.L, H - 0.1, 0.02, H / 2 + 0.06, -0.05, { s: 'plaster', c: C.daub }); if (!i) continue; for (const [j, y] of [0.48, 1.0].entries()) { k.on(0.46 + i * 0.01 + j * 0.03, hash(i, j + 4) > 0.55 ? 3 + Math.floor(hash(i, j + 8) * 6) : 0); s.put(s.L + 0.025, j ? 0.6 : 0.5, 0.07, j ? 0.97 : 0.42, 0, { c: C.white }); } }
    for (const i of [2, 10]) { const s = side(i); k.on(0.9); s.put(0.26, 0.3, 0.03, 0.86, 0.04, { s: 'lamp', c: C.glow }); s.put(0.022, 0.3, 0.03, 0.86, 0.055, { s: 'wood', c: C.oak }); s.put(0.26, 0.022, 0.03, 0.86, 0.055, { s: 'wood', c: C.oak, ax: 0 }); for (const e of SIDES) s.put(0.045, 0.38, 0.06, 0.86, 0.05, { s: 'wood', c: C.oakL }, e * 0.15); for (const e of [0.68, 1.04]) s.put(0.38, 0.05, 0.08, e, 0.055, { s: 'wood', c: C.oakL, ax: 0 }); }
    const zf = cz + r * Math.cos(PI / n); k.on(0.5); bx(k, 0.5, 0.16, 0.07, 0, H - 0.06, zf, { s: 'stone', c: C.white }); k.on(0.9); door(k, 0, 0.12, zf - 0.02, 0.42, 1.0, 3); k.geo(new THREE.TorusGeometry(0.075, 0.018, 4, 10), { c: C.leafD, at: [0, 0.9, zf + 0.06] }); bb(k, 0.66, 0.1, 0.24, 0, 0.04, zf + 0.15, { s: 'stone', c: CUT[0] }, 0.025);
    // a steep round thatch gone green with moss, tied off at the top
    const A = 2.36, rows = 5, R0 = 1.13, y0 = 1.12; for (let i = 0; i < 6; i++) { k.on(0.28 + i * 0.015); const a = (i / 6) * PI * 2 + 0.3; rod(k, [Math.cos(a) * 1.04, y0 + 0.02, cz + Math.sin(a) * 1.04], [Math.cos(a) * 0.04, A - 0.1, cz + Math.sin(a) * 0.04], 0.04, C.oakL); }
    for (let q = 0; q < rows; q++) for (let i = 0; i < 14; i++) { const key = q * 20 + i, a = ((i + (q % 2) * 0.5) / 14) * PI * 2, b = a + (PI * 2) / 14 + 0.01, u0 = q / rows - 0.05 * hash(key, 1), u1 = Math.min(1, (q + 1.15) / rows), R = (u: number, e: number) => (R0 - 0.02) * (1 - u) + 0.05 + e, Y = (u: number) => y0 + (A - y0) * u; k.on(0.62 + (key / 100) * 0.2, hash(key, 2) > 0.55 ? 1 + Math.floor(hash(key, 3) * 8.9) : 0); const P = (t: number, u: number, e: number, dy = 0) => [Math.cos(t) * R(u, e), Y(u) + dy, cz + Math.sin(t) * R(u, e)], o1 = P(a, u0, 0.07), o2 = P(b, u0, 0.07), o3 = P(b, u1, 0.015), o4 = P(a, u1, 0.015), i1 = P(a, u0, -0.04, -0.07), i2 = P(b, u0, -0.04, -0.07), m = (a + b) / 2, c = ['#a3935c', '#8f8650', '#b09c64', '#7f7c48'][Math.floor(hash(key, 5) * 4)]; k.raw([o1, o4, o3, o1, o3, o2], { s: 'thatch', ax: Math.abs(Math.cos(m)) > 0.7 ? 2 : 0, c }).raw([i1, o1, o2, i1, o2, i2], { s: 'thatch', ax: Math.abs(Math.cos(m)) > 0.7 ? 2 : 0, c: '#8a7a48' }).raw([i1, i2, o3, i1, o3, o4], { s: 'thatch', c: '#5d4f33' }); }
    k.on(0.86); cone(k, 0.16, 0.3, 8, { s: 'thatch', c: THATCH[0], at: [0, A + 0.1, cz] }); k.pole(0.135, 0.15, 0.05, 8, { s: 'rope', c: COL.rope, at: [0, A + 0.0, cz] }).ball(0.05, { s: 'bronze', c: COL.ochre, at: [0, A + 0.27, cz] }, 0); for (const u of [0.22, 0.6]) { const q = (R0 + 0.05) * (1 - u) + 0.06; k.geo(new THREE.TorusGeometry(q, 0.016, 4, 14), { s: 'rope', c: COL.rope, at: [0, y0 + (A - y0) * u + 0.07, cz], r: [PI / 2, 0, 0] }); }
    // herbs drying under the eave
    k.on(0.91); for (const [j, i] of [-3, -1, 1, 3].entries()) for (const e of SIDES) { const a = PI / 2 + ((i + e * 0.26) / n) * PI * 2, x = Math.cos(a) * 1.05, z = cz + Math.sin(a) * 1.05, c = ['#7d9a52', '#8d78ad', '#c99a3e', '#5f7f45'][(j * 2 + (e > 0 ? 1 : 0)) % 4]; rod(k, [x, 1.2, z], [x, 1.04, z], 0.008, COL.rope, 3, 'rope'); cone(k, 0.07, 0.24, 6, { c, at: [x, 0.93, z] }); k.pole(0.022, 0.03, 0.08, 5, { c: '#8a8a4c', at: [x, 1.06, z] }).pole(0.034, 0.034, 0.02, 5, { c: COL.ember, at: [x, 1.035, z] }); }
    // a green cloth on a pole, with a sprig
    k.on(0.88); k.pole(0.03, 0.04, 2.2, 6, { s: 'wood', c: COL.dark, at: [-1.02, 1.1, 0.78] }).ball(0.055, { s: 'bronze', c: COL.ochre, at: [-1.02, 2.23, 0.78] }, 0); tb(k, [-1.1, 2.04, 0.79], [-0.5, 2.04, 0.79], 0.045, COL.dark); const bq = (i: number, j: number) => [-0.98 + i * 0.145, 2.0 - j * 0.19 - (j === 4 ? [0.02, 0.1, 0.02, 0.1][i] : 0), 0.8 + (i % 2) * 0.035 + j * 0.012]; k.on(0.89, 7); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const t = [bq(i, j), bq(i, j + 1), bq(i + 1, j + 1), bq(i, j), bq(i + 1, j + 1), bq(i + 1, j)]; k.raw(t, { c: j ? COL.verd : COL.chalk }).raw([...t].reverse(), { c: COL.verdD }); } const sx = -0.765, sz = 0.852; k.bar([sx, 1.34, sz], [sx, 1.74, sz - 0.01], 0.012, { c: COL.chalk }, 4); for (let i = 0; i < 5; i++) { const e = i === 4 ? 0 : i % 2 ? 1 : -1, y = i === 4 ? 1.78 : 1.45 + Math.floor(i / 2) * 0.14; k.geo(new THREE.OctahedronGeometry(0.055).scale(0.6, 1.2, 0.25), { c: COL.chalk, at: [sx + e * 0.055, y + 0.02, sz], r: [0, 0, -e * 0.85] }); }
    // bench with jars, and the herb bed
    k.on(0.92); bb(k, 0.62, 0.05, 0.24, -0.6, 0.34, 0.88, { c: COL.sawn }, 0.012); for (const x of [-0.84, -0.36]) bb(k, 0.05, 0.32, 0.2, x, 0.16, 0.88, { c: COL.sawnB }, 0.01); k.geo(new THREE.LatheGeometry([[0.05, 0], [0.075, 0.06], [0.06, 0.13], [0.035, 0.15], [0.05, 0.17]].map(([a, b]) => new THREE.Vector2(a, b)), 8), { c: C.clay, s: 'stone', at: [-0.76, 0.365, 0.87] }).geo(new THREE.LatheGeometry([[0.03, 0], [0.05, 0.02], [0.075, 0.08], [0.06, 0.08], [0.0, 0.03]].map(([a, b]) => new THREE.Vector2(a, b)), 8), { c: CUT[2], s: 'stone', at: [-0.54, 0.365, 0.9] }); rod(k, [-0.55, 0.4, 0.9], [-0.49, 0.5, 0.88], 0.013, CUT[0], 5, 'stone'); k.geo(new THREE.LatheGeometry([[0.035, 0], [0.04, 0.09], [0.02, 0.11], [0.022, 0.13]].map(([a, b]) => new THREE.Vector2(a, b)), 7), { c: COL.verd, s: 'iron', at: [-0.4, 0.365, 0.86] });
    const gx = 0.68, gz = 0.84; k.on(0.87); bx(k, 0.84, 0.1, 0.42, gx, 0.05, gz, { s: 'ground', c: C.soil }); for (const s of SIDES) { for (let i = 0; i < 8; i++) k.pole(0.02, 0.022, 0.2 + 0.03 * hash(i, s + 2), 5, { s: 'wood', c: COL.sawnB, at: [gx - 0.42 + i * 0.12, 0.09, gz + s * 0.22] }); for (const y of [0.07, 0.14]) bx(k, 0.9, 0.03, 0.035, gx, y, gz + s * 0.22, { c: COL.sawn }); bx(k, 0.035, 0.12, 0.44, gx + s * 0.43, 0.09, gz, { c: COL.sawn }); }
    for (let i = 0; i < 12; i++) { k.on(0.9 + i * 0.002, hash(i, 6) > 0.6 ? 5 : 0); const x = gx - 0.33 + (i % 6) * 0.132, z = gz - 0.1 + Math.floor(i / 6) * 0.2, t = (i + (i > 5 ? 1 : 0)) % 3; if (t === 0) for (let j = 0; j < 6; j++) { const a = j * 1.05; rod(k, [x, 0.1, z], [x + Math.cos(a) * 0.06, 0.27, z + Math.sin(a) * 0.06], 0.008, C.leafD, 3, 'plain'); k.ball(0.02, { c: '#8d78ad', at: [x + Math.cos(a) * 0.062, 0.29, z + Math.sin(a) * 0.062] }, 0); } else { k.ball(0.075, { c: t === 1 ? '#8fa374' : C.leaf, at: [x, 0.14, z] }, 0, 0.4, i); if (t === 2) for (let j = 0; j < 3; j++) k.ball(0.024, { c: j ? COL.ochre : COL.chalk, at: [x + (j - 1) * 0.045, 0.215 - 0.015 * j, z + 0.03 * (j % 2)] }, 0); } }
  },
};
/** Poles, boards and a ladder for a 2.4 x 2 x 2.2 building, stretched to fit. They come down when it is done. */
const scaffold = () => kit(k => {
  const X = 1.24, Z = 1.14; for (const [i, x] of [-X, 0, X].entries()) for (const z of [-Z, Z]) { if (!x && z > 0) continue; k.on(0.01 * i, 10); k.pole(0.032, 0.04, 2.5, 6, { s: 'wood', c: COL.barkB, at: [x, 1.2, z], r: [0, i, (hash(i, z * 9) - 0.5) * 0.04] }); } for (const [i, y] of [0.98, 2.02].entries()) { for (const z of [-Z, Z]) { k.on(0.05 + i * 0.1, 10); rod(k, [-X - 0.14, y, z], [X + 0.14, y + 0.02, z], 0.028, COL.sawnB); } for (const x of [-X, X]) rod(k, [x, y + 0.05, -Z - 0.12], [x, y + 0.04, Z + 0.12], 0.028, COL.sawnB); for (const x of [-X, X]) for (const z of [-Z, Z]) k.pole(0.05, 0.05, 0.1, 6, { s: 'rope', c: COL.rope, at: [x, y + 0.02, z] }); }
  for (const s of SIDES) { k.on(0.1, 10); rod(k, [s * X, 0.1, -Z], [s * X, 1.9, Z], 0.024, COL.sawnB); for (let i = 0; i < 2; i++) bx(k, 0.15, 0.035, 2.4, s * (X - 0.02) + (i - 0.5) * 0.16 + s * 0.04, 1.06, 0, { c: BOARD[(i + (s > 0 ? 2 : 0)) % 4] }); }
  k.on(0.06, 10); for (const x of [0.62, 0.94]) rod(k, [x, 0, Z + 0.3], [x, 2.2, Z - 0.02], 0.026, COL.sawn); for (let i = 0; i < 7; i++) rod(k, [0.6, 0.25 + i * 0.28, Z + 0.265 - i * 0.04], [0.96, 0.25 + i * 0.28, Z + 0.265 - i * 0.04], 0.017, COL.cutWood, 4);
  // what is still to be used
  for (let i = 0; i < 6; i++) { k.on(0, 10); const r = i < 4 ? 0 : 1; bx(k, 0.9, 0.06, 0.1, -0.62, 0.04 + r * 0.07, Z + 0.06 + (i - r * 3.5) * 0.11 - 0.05, { c: i % 2 ? COL.cutWood : COL.sawn, r: [0, (hash(i, 1) - 0.5) * 0.12, 0] }); }
});
/** Wheat, cabbages and carrots, drawn as one tuft of everything and grown by stretching it. */
const crops = () => kit(k => {
  for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) { const key = i * 20 + j, x = -0.83 + ((i + 0.5) / 6 - 0.5) * 1.18 + (hash(key, 1) - 0.5) * 0.07, z = -0.06 + ((j + 0.5) / 12 - 0.5) * 2.16 + (hash(key, 2) - 0.5) * 0.06; for (let b = 0; b < 4; b++) { const a = b * 1.57 + hash(key, 3) * 2, h = 0.46 + 0.16 * hash(key, b + 4), w = h * 1.4, dx = Math.cos(a) * h * 0.2, dz = Math.sin(a) * h * 0.2; blade(k, x, z, a, h, 0.2, 0.02, b % 2 ? '#c9a548' : '#a99a48', 0.1); const X = x + dx, Z = z + dz, t = (e: number, y: number, f: number) => [X + Math.cos(a + e) * f * 1.5, 0.1 + h + y, Z + Math.sin(a + e) * f, 0, 0, 0, w]; k.raw([t(0, -0.05, 0.02), t(2.1, -0.05, 0.02), [X + dx * 0.16, 0.1 + h + 0.16, Z + dz * 0.16, 0, 0, 0, w], t(2.1, -0.05, 0.02), t(4.2, -0.05, 0.02), [X + dx * 0.16, 0.1 + h + 0.16, Z + dz * 0.16, 0, 0, 0, w]], { s: 'grass', c: b % 2 ? '#e0b04c' : '#efca72' }); } }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const key = i * 9 + j, x = 0.82 + ((i + 0.5) / 4 - 0.5) * 1.18, z = -0.66 + ((j + 0.5) / 4 - 0.5) * 1.0, s = 0.85 + 0.35 * hash(key, 1); k.ball(0.085 * s, { c: '#a9c077', at: [x, 0.2, z] }, 0); for (let b = 0; b < 7; b++) { const a = b * 0.9 + hash(key, 2) * 3, r = (b < 4 ? 0.165 : 0.1) * s, w = 0.5, p = (e: number, q: number, y: number) => [x + Math.cos(a + e) * q, y, z + Math.sin(a + e) * q]; k.raw([p(0, 0.03, 0.12), p(-w, r * 0.85, 0.2), p(0, r * 1.15, 0.22 + (b < 4 ? 0 : 0.06)), p(0, 0.03, 0.12), p(0, r * 1.15, 0.22 + (b < 4 ? 0 : 0.06)), p(w, r * 0.85, 0.2)], { c: b % 2 ? '#7fa05a' : '#6a8f50' }); } }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) { const key = i * 9 + j + 70, x = 0.82 + ((i + 0.5) / 4 - 0.5) * 1.18, z = 0.63 + ((j + 0.5) / 5 - 0.5) * 0.82; cone(k, 0.03, 0.08, 5, { c: '#d8742f', at: [x, 0.145, z], r: [PI, 0, 0] }); for (let b = 0; b < 6; b++) blade(k, x, z, b * 1.05 + hash(key, 1), 0.17 + 0.09 * hash(key, b), 0.45, 0.022, b % 2 ? '#5f8a3d' : '#78a04b', 0.16); }
});
const live = {
  upperWindow: () => kit(k => {
    // A small shuttered opening under the existing gable. The house keeps
    // its original footprint, door and collision shape.
    bb(k, .47, .42, .19, 0, 2.08, .98, {c: C.oak});
    pane(k, 0, 2.08, 1.081, .335, .302);
    for (const sign of SIDES) {
      bb(k, .148, .325, .05, sign*.294, 2.08, 1.094, {c: C.copperD});
      for (const y of [1.98, 2.185]) bx(k,.142,.029,.018,sign*.294,y,1.122,{c:C.oak});
    }
  }),
  sawGrip: () => kit(k => {
    rod(k, [-.145,.146,-.4], [.145,.146,-.4], .021, COL.cutWood, 9);
    for (const x of [-.135, 0, .135])
      rod(k, [x-.008,.146,-.4], [x+.008,.146,-.4], .026, COL.iron, 8, 'iron');
  }),
  dressingBlock: () => kit(k => {
    for (const x of [-.21, .21]) for (const z of [.33,.58])
      tb(k, [x,0,z], [x*.87,.594,z], .081);
    bb(k,.54,.095,.38,0,.618,.455);
    bb(k,.454,.213,.31,0,.771,.455,{s:'stone',c:CUT[2]},.027);
    rod(k,[.066,.863,.38],[.066,1.073,.38],.018,COL.iron,6,'iron');
    rod(k,[.066,1.058,.38],[.066,1.082,.38],.03,COL.ironL,7,'iron');
    for (let i=0; i<8; i++) k.ball(.018 + .014*hash(i,3),{s:'stone',c:ROUGH[i%3],at:[.45*hash(i,4)-.2,.02,.18+.09*hash(i,8)]},0,.4,i);
  }),
  chasingHammer: () => kit(k => {
    rod(k,[-.08,0,0],[.234,0,0],.021,COL.sawn,8);
    bb(k,.078,.108,.069,.21,0,0,{s:'iron',c:COL.iron},.009);
    bb(k,.07,.017,.065,.21,-.046,0,{s:'iron',c:COL.ironL},.004);
  }),
  hoe: () => kit(k => {
    rod(k,[0,0,0],[0,1.34,0],.021,COL.sawn,9);
    rod(k,[0,.01,0],[0,.128,0],.03,COL.iron,8,'iron');
    bb(k,.187,.025,.127,0,-.019,-.04,{s:'iron',c:COL.iron,r:[-.56,0,0]},.008);
    bx(k,.19,.024,.02,0,-.053,-.095,{s:'iron',c:COL.ironL});
  }),
  crank: () => kit(k => {
    bb(k,.143,.027,.04,.06,0,-.056,{s:'iron',c:COL.iron},.006);
    rod(k,[.123,0,-.062],[.123,0,-.201],.02,COL.cutWood,8);
    rod(k,[.123,0,-.195],[.123,0,-.213],.023,COL.bronze,8,'bronze');
  }),
  brace: () => kit(k => {
    for (const x of [-.186,.167]) tb(k,[x,0,.51],[x,.853,.51],.08,C.oak);
    bb(k,.524,.083,.175,0,.817,.517,{c:COL.sawnB});
    bb(k,.113,.31,.091,-.094,.997,.589);
    rod(k,[-.094,1.054,.62],[-.094,1.054,.44],.03,COL.iron,8,'iron');
    rod(k,[.187,.834,.484],[.187,1.003,.484],.029);
    rod(k,[.187,1.003,.492],[.187,1.003,.326],.026,COL.cutWood,8);
  }),
  mortar: () => kit(k => {
    k.pole(.11,.063,.122,12,{s:'stone',c:CUT[1],at:[.024,.984,.347]});
    k.pole(.085,.078,.025,12,{s:'stone',c:ROUGH[1],at:[.024,.93,.347]});
    k.geo(new THREE.TorusGeometry(.101,.014,5,14),{s:'stone',c:CUT[2],at:[.024,1.045,.347],r:[PI/2,0,0]});
    k.pole(.094,.097,.01,12,{c:C.leafD,at:[.024,1.047,.347]});
    for(let i=0;i<5;i++) {
      const a = i*2.53;
      k.geo(new THREE.OctahedronGeometry(1).scale(.024,.051,.012),
        {c:i%2?C.leaf:'#abc25d',at:[.024+.076*Math.cos(a),1.062,.347+.076*Math.sin(a)],r:[.48,a,.47]});
    }
  }),
  pestle: () => kit(k => {
    rod(k,[0,.024,0],[0,.255,0],.022,COL.sawn,8);
    k.ball(.041,{s:'stone',c:ROUGH[1],at:[0,.044,0]},1);
    k.ball(.03,{s:'wood',c:COL.cutWood,at:[0,.25,0]},1);
  }),
  pulley: () => new THREE.BufferGeometry(), coil: () => new THREE.BufferGeometry(),
  barrel: () => new THREE.BufferGeometry(), crate: () => new THREE.BufferGeometry(),
  crops,
  // The two exposed wheels need a shaft and support at the open workshop.
  gearMount: () => kit(k => {
    k.box(.46, .34, .15, { c: C.oak, at: [-.79, .93, .96] }, .018);
    for (const [x, y] of [[-.88, .86], [-.68, .99]])
      k.bar([x, y, .92], [x, y, 1.11], .028, { s: 'iron', c: COL.iron }, 7);
  }),
  /** two hands on a long blade, cutting along z */
  sawbuck: () => kit(k => {
    for (const x of [-.77, -.17]) {
      for (const sign of SIDES) tb(k, [x, 0, .84 + sign * .22], [x, .68, .84 - sign * .14], .055);
      tb(k, [x, .3, .72], [x, .3, .96], .045);
    }
    tb(k, [-.77, .26, .84], [-.17, .26, .84], .05);
    logAt(k, .105, .86, -.47, .58, .84, 0, 9);
  }),
  saw: () => kit(k => { k.box(0.012, 0.1, 0.78, { s: 'iron', c: '#a9b6bd', at: [0, 0, 0] }, 0.003); for (let i = 0; i < 12; i++) k.geo(new THREE.TetrahedronGeometry(0.02), { s: 'iron', c: COL.ironL, at: [0, -0.055, -0.36 + i * 0.065] }); for (const z of [-0.4, 0.4]) k.pole(0.018, 0.018, 0.24, 6, { s: 'wood', c: COL.cutWood, at: [0, 0.08, z] }); }),
  /** rope 1 m long with its top at the origin */
  rope: () => kit(k => k.pole(0.013, 0.013, 1, 5, { s: 'rope', c: COL.rope, at: [0, -0.5, 0] })),
  block: () => kit(k => { k.box(0.4, 0.27, 0.3, { s: 'stone', c: CUT[0], at: [0, -0.34, 0] }, 0.024); for (const s of SIDES) k.bar([0, 0, 0], [s * 0.19, -0.2, 0], 0.011, { s: 'iron', c: COL.iron }, 4).box(0.025, 0.24, 0.06, { s: 'iron', c: COL.iron, at: [s * 0.208, -0.3, 0] }, 0.005); k.geo(new THREE.TorusGeometry(0.035, 0.01, 4, 7), { s: 'iron', c: COL.ironL }); }),
  sacks: () => kit(k => { sack(k, 0, -0.38, 0, 0.95, '#d3bd8c'); k.geo(new THREE.TorusGeometry(0.035, 0.01, 4, 7), { s: 'iron', c: COL.ironL }); }),
  gear: () => kit(k => { const n = 10; k.geo(new THREE.TorusGeometry(0.78, 0.13, 4, n * 2).scale(1, 1, 0.36), { s: 'bronze', c: COL.bronze }); for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2; k.box(0.2, 0.17, 0.1, { s: 'bronze', c: COL.ochre, at: [Math.cos(a) * 0.97, Math.sin(a) * 0.97, 0], r: [0, 0, a] }, 0.02); } for (let i = 0; i < 2; i++) k.box(1.5, 0.13, 0.06, { s: 'bronze', c: COL.bronze, r: [0, 0, (i * PI) / 2 + 0.3] }, 0.02); k.pole(0.2, 0.2, 0.16, 8, { s: 'iron', c: COL.iron, r: [PI / 2, 0, 0] }); }),
  /** a layer of each good on the stockpile */
  logs: () => kit(k => { for (let i = 0; i < 4; i++) logAt(k, 0.105, 0.98 + 0.08 * hash(i, 4), 0.02 * (hash(i, 8) - 0.5), 0.1, -0.33 + i * 0.22, 0); }),
  blocks: () => kit(k => { for (let i = 0; i < 4; i++) bb(k, 0.4, 0.22, 0.3, i % 2 ? 0.22 : -0.22, 0.11, i < 2 ? -0.17 : 0.17, { s: 'stone', c: pick(CUT, i, 2), r: [0, (hash(i, 6) - 0.5) * 0.12, 0] }, 0.02); }),
  bags: () => kit(k => { for (let i = 0; i < 3; i++) sack(k, (i - 1) * 0.32, 0, 0.05 * (i % 2), 0.82, ['#d3bd8c', '#c4ab78', '#ddc99c'][i], i * 1.3); }),
  scaffold,
  /** where new soldiers gather */
  flag: () => kit(k => { k.pole(0.028, 0.036, 2.1, 6, { s: 'wood', c: COL.cutWood, at: [0, 1.05, 0] }).ball(0.055, { s: 'bronze', c: COL.bronze, at: [0, 2.13, 0] }, 0); for (let i = 0; i < 5; i++) { const a = i * 1.26; k.ball(0.09, { s: 'stone', c: pick(ROUGH, i), at: [Math.cos(a) * 0.12, 0.04, Math.sin(a) * 0.12] }, 0, 0.2, i); } k.cloth(0.72, 0.46, { c: '#3f8f78', at: [0.03, 1.82, 0] }, 'tail', 0.6); }),
};
type Live = keyof typeof live;
/** Where fire takes hold, and where smoke leaves. */
const BURN: Record<BuildingKind, V3[]> = {
  house: [[0.5, 2.0, 0.55], [-0.55, 1.95, -0.35], [0, 2.55, 0.1], [0.47, 1.05, 0.95], [-0.3, 1.0, 0.95], [0.8, 1.65, -0.5]], lumber: [[-0.6, 1.75, -0.1], [0.5, 1.75, -0.4], [0.75, 0.6, -0.3], [-0.45, 0.7, -0.2], [0.5, 0.75, 0.68]], quarry: [[-0.75, 1.75, -0.6], [0.05, 1.75, -0.7], [-0.4, 0.65, -0.6], [0.5, 2.2, 0.42]],
  farm: [[-1.1, 0.35, 0.6], [-0.6, 0.35, -0.1], [-1.0, 0.35, -0.8], [-0.5, 0.35, 0.8], [0, 1.2, -0.86], [0.9, 0.25, -0.6], [0.7, 0.2, 0.7]], store: [[0.7, 2.1, 0.3], [-0.7, 2.1, -0.4], [0, 2.55, -0.2], [0.35, 1.1, 0.68], [-0.4, 1.8, 0.66], [0.95, 1.5, -0.6], [-0.84, 0.5, 0.84]], pile: [[-0.7, 0.6, -0.6], [-0.2, 0.5, -0.3], [-0.6, 0.35, 0.6], [0.3, 0.35, 0.7], [0.6, 0.3, -0.4]], barracks: [[0.9, 2.0, 0.3], [-0.9, 2.0, -0.6], [0, 1.2, 0.62], [0.2, 2.1, -0.9], [-0.9, 1.1, 0.6], [1.1, 0.9, 1.1]], study: [[-0.4, 2.7, -0.2], [0.75, 1.5, -0.3], [0.68, 0.9, 0.3], [-0.95, 1.6, 0.1], [0.1, 1.6, 0.3], [0.66, 0.75, 0.75]], healer: [[0.45, 1.9, 0.2], [-0.5, 1.8, -0.1], [0, 2.35, -0.2], [0.1, 1.15, 0.75], [0.6, 1.5, -0.7]],
};
const VENT: Partial<Record<BuildingKind, V3>> = { barracks: [0, 0.4, 1.06], house: [0.56, 3.16, -0.42], healer: [0.02, 2.62, -0.2], study: [0.1, 2.4, -0.5] };
const TRIM = ['#4f9c82', '#d6943c', '#e2d8bf', '#3d7f93', '#a8593a'].map(c => new THREE.Color(c));
type Spot = (x: number, y: number, z: number, k: number, r: number, seed: number) => void;

export class BuildingArt {
  // Keep the staged modular buildings available while the pack loads.
  private finished = Object.fromEntries(Object.keys(BUILD).map(key => [key, new Batch(new THREE.BufferGeometry(), { cap: 4 })])) as Record<BuildingKind,Batch>;
  private detailed = new Set<string>();
  /** the parts a broken building comes apart into, and what stands without them */
  readonly ruins = new RuinArt();
  group = new THREE.Group(); private b = {} as Record<BuildingKind, Batch>; private l = {} as Record<Live, Batch>; private m = new THREE.Matrix4(); private n = new THREE.Matrix4(); private v = new THREE.Vector3();
  constructor() { for (const k in BUILD) this.b[k as BuildingKind] = new Batch(kit(BUILD[k as BuildingKind]), { cap: 4 }); for (const k in live) this.l[k as Live] = new Batch(live[k as Live](), { cap: 8, mat: k === 'crops' || k === 'flag' ? fxCloth : undefined, cast: k !== 'rope' }); for (const b of this.all) b.bounded = true; this.group.add(...this.all.map(b => b.mesh)); }
  installKit(kit: import('./retinue.ts').Retinue) {
    fitKit(kit, 'live', this.l);
    fitKit(kit, 'town', this.finished);
    this.detailed = new Set(kit.keys());
    for (const k of Object.keys(CELLS) as CutKind[]) { const model = kit.get('town_' + k); if (model) this.ruins.install(k, model); }
  }
  get all() { return [...Object.values(this.b), ...Object.values(this.l), ...Object.values(this.finished), ...this.ruins.all]; }
  flag(p: V3) { pen.reset(); this.l.flag.put(this.m.makeTranslation(...p)); }
  work(job: WorkPose, base: THREE.Matrix4) {
    const { l, m, n, v } = this;
    m.multiplyMatrices(base, job.tool);
    switch (job.kind) {
      case 'lumber':
        // The same crosscut saw and trestle used by the idle building.
        l.sawbuck.put(joint(n, base, .47, 0, -.08).scale(v.set(1, 1.31, 1)));
        l.saw.put(m);
        l.sawGrip.put(m);
        break;
      case 'quarry':
        l.dressingBlock.put(base);
        l.chasingHammer.put(m);
        break;
      case 'study':
        l.brace.put(base);
        l.gear.put(n.copy(m).scale(v.setScalar(.152)));
        l.crank.put(m);
        break;
      case 'farm': l.hoe.put(m); break;
      case 'healer':
        l.mortar.put(base);
        l.pestle.put(m);
        break;
    }
  }
  /** base: on the ground, door at +z. p is how far it is built, busy how hard people work in it, t the clock of the recording. */
  draw(kind: BuildingKind, base: THREE.Matrix4, p: number, busy: number, t: number, seed: number, lit: number, ghost: boolean, fire: Spot, smoke: Spot, staffed = false) {
    const { m, n, v, l } = this, hue = TRIM[Math.floor(seed * 97) % (kind === 'healer' ? 1 : TRIM.length)], done = p > 0.995; pen.tint(hue, 0.92 + 0.16 * ((seed * 13) % 1));
    const standing = Math.min([1, 0.6, 0.32][stageOf(pen.wear)], p);
    pen.bite = standing - 200;
    const fitted = this.detailed.has('town_' + kind);
    const equipped = done && stageOf(pen.wear) === 0;
    const stage = stageOf(pen.wear);
    if (done && pen.wear > .04 && this.ruins.has(kind)) this.ruins.prepare(kind);
    if (done && stage && this.ruins.has(kind)) this.ruins.stump(kind, stage, base);
    else if (fitted) this.finished[kind].put(base);
    else this.b[kind].put(base);
    if (!done && kind !== 'farm') { const d = SPEC[kind].size; l.scaffold.put(joint(n, base, 0, 0, 0).scale(v.set(d[0] / 2.4, Math.max(0.86, d[1] / 2.2), d[2] / 2.2))); }
    pen.r = pen.g = pen.b = 1; pen.bite = -99; const slack = fitted ? Math.min(1, Math.max(0, (pen.wear - SAG.from) / (SAG.to - SAG.from))) : 0; const w = busy > 0.02 ? 0.35 + busy : 0, s = seed * 40;
    if (equipped && kind === 'house' && busy > .5) l.upperWindow.put(base);
    if (equipped && fitted && kind === 'store') {
      l.barrel.put(joint(n,base,-.91,0,.83));
      l.crate.put(joint(n,base,.89,0,.82));
      l.coil.put(joint(n,base,.89,.42,.82));
    }
    if (kind === 'farm') { const g = p < 0.6 ? 0 : Math.min(1, (p - 0.6) / 0.38); if (g > 0.02) { const k = (0.25 + 0.75 * g) * (1 - 0.55 * Math.max(0, pen.wear - 0.3)); if (pen.wear < 0.97) l.crops.put(joint(n, base, 0, 0.1 * (1 - k), 0).scale(v.set(1, k, 1))); } }
    else if (equipped && kind === 'lumber' && !staffed) {
      const x = fitted ? -.47 : .5, z = fitted ? .84 : .68;
      l.sawbuck.put(joint(n, base, x+.47, 0, z-.84));
      l.saw.put(joint(n, base, x, .703, z, .05));
    }
    else if (equipped && kind === 'quarry') { const L = 0.95 + (w ? 0.38 * Math.sin(t * 0.55 + s) : 0.42); joint(m, base, 0.5, 2.17 - sag(.5, 2.17, .88, slack), fitted ? .88 : .42, Math.sin(t * 1.7 + s) * (0.02 + 0.04 * w), 0, Math.cos(t * 1.3 + s) * (0.015 + 0.03 * w)); if (fitted) l.pulley.put(m); l.rope.put(n.copy(m).scale(v.set(1, L, 1))); l.block.put(joint(n, m, 0, -L, 0, 0, 0.4 + Math.sin(t * 0.5 + s) * 0.5 * (w ? 1 : 0.3))); }
    else if (equipped && kind === 'store') { const L = 0.5 + (w ? 0.34 * (1 + Math.sin(t * 0.7 + s)) : 0.2); joint(m, base, 0, 2.12 - sag(0, 2.12, 1.22, slack), fitted ? 1.22 : 1.11, Math.sin(t * 1.5 + s) * 0.03, 0, Math.cos(t * 1.2 + s) * (0.02 + 0.03 * w)); if (fitted) l.pulley.put(m); l.rope.put(n.copy(m).scale(v.set(1, L, 1))); l.sacks.put(joint(n, m, 0, -L, 0, 0, t * 0.2 + s)); }
    else if (done && kind === 'pile') { // busy carries how full each corner is, see earn() in realm.ts
      const f = Math.round(busy * 124); let i = 0; for (const [key, full, x, z, up] of [['logs', Math.floor(f / 25), -0.54, -0.5, 0.19], ['blocks', Math.floor(f / 5) % 5, 0.58, -0.46, 0.22], ['bags', f % 5, 0, 0.5, 0]] as const) for (let j = 0; j < full; j++, i++) {
        if (key === 'bags') l.bags.put(joint(n, base, j % 2 ? 0.5 : -0.5, 0.14, j < 2 ? 0.3 : 0.78, 0, j * 1.7)); else l[key].put(joint(n, base, x, 0.14 + j * up, z, 0, key === 'blocks' && j % 2 ? PI / 2 : (hash(j, 9) - 0.5) * 0.06)); }
    }
    else if (equipped && kind === 'study' && !staffed) {
      const a = w * t * .9 + s;
      if (fitted) l.gearMount.put(base);
      l.gear.put(joint(n, base, fitted ? -.88 : -.46, fitted ? .86 : 1.21, fitted ? 1.065 : .53, 0, 0, a, .15));
      l.gear.put(joint(n, base, fitted ? -.68 : -.245, fitted ? .99 : 1.365, fitted ? 1.065 : .53, 0, 0, -a * 1.5 + .2, .1));
    }
    const vent = VENT[kind]; if (equipped && vent && !ghost && !lit && pen.wear < 0.75) { v.set(...vent).applyMatrix4(base); smoke(v.x, v.y, v.z, Math.min(1, kind === 'house' ? 0.3 + busy * 0.7 : busy), 0.1, seed); }
    if (kind === 'barracks' && done && !ghost && pen.wear < 0.75) { v.set(0, 0.2, 1.06).applyMatrix4(base); fire(v.x, v.y, v.z, 0.1 + busy * 0.14, 0.1, seed); }
    if (lit) for (const [i, q] of BURN[kind].entries()) {
      v.set(...q);
      if (fitted) {
        const roof = this.finished[kind].mesh.geometry.boundingBox?.max.y ?? SPEC[kind].size[1];
        v.y = Math.min(v.y, roof * Math.max(.015, standing - .09));
      }
      v.applyMatrix4(base);
      fire(v.x, v.y, v.z, lit * (0.55 + 0.3 * hash(i, 3)), 0.22 + 0.14 * hash(i, 5), (seed + i * 0.237) % 1); }
  }
  dispose() { for (const b of this.all) b.dispose(); }
}
