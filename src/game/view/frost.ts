// Houses, roofs and spires for the ice city. Walls and roofs of ice take the 'stone' finish, which the material turns into ice there.
import * as THREE from 'three';
import type { Box, V3 } from '../../sim/model.ts';
import { hash } from '../../sim/math.ts';
import { COL, type Kit, type Put } from './shapes.ts';

export const SNOW = '#e6eff5', AZURE = '#2f8fc9', GOLD = '#d9a94c';
const WALLS = ['#a9cfe2', '#93bfd8', '#c3dfeb', '#83b2cf'], PI = Math.PI;

/** A flat polygon, turned so that it faces `out`. */
export function facet(k: Kit, p: V3[], out: V3, put: Put) {
  const [a, b, c] = p, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], q = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? p.slice().reverse() : p;
  k.raw(q.slice(2).flatMap((_, i) => [q[0], q[i + 1], q[i + 2]]), put);
}
/** A steep faceted roof of clear ice with gold at its foot and tip. */
export function frostRoof(k: Kit, x: number, y: number, z: number, r: number, h: number, c = AZURE, n = 8) {
  k.geo(new THREE.CylinderGeometry(r * 0.42, r + 0.08, h * 0.42, n, 1, true), { s: 'stone', c, at: [x, y + h * 0.21, z] });
  k.geo(new THREE.CylinderGeometry(0.02, r * 0.42, h * 0.58, n, 1, true), { s: 'stone', c: '#4fb0e0', at: [x, y + h * 0.71, z] });
  k.geo(new THREE.CircleGeometry(r + 0.06, n).rotateX(PI / 2), { c: '#4d6f86', at: [x, y, z] });
  k.geo(new THREE.CylinderGeometry(r + 0.13, r + 0.13, 0.13, n, 1, true), { s: 'bronze', c: GOLD, at: [x, y + 0.04, z] });
  k.geo(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.09, n, 1, true), { s: 'bronze', c: GOLD, at: [x, y + h * 0.42, z] });
  k.ball(0.1, { s: 'bronze', c: GOLD, at: [x, y + h + 0.05, z] }, 0);
}
/** A shaft of ice that ends in a point. It may lean. */
export function crystal(k: Kit, x: number, y: number, z: number, r: number, h: number, lean: [number, number], c: string, turn = 0) {
  const n = 6, at = (i: number, v: number, q: number): V3 => { const a = (i / n) * 2 * PI + turn; return [x + Math.cos(a) * r * q + lean[0] * v, y + h * v, z + Math.sin(a) * r * q + lean[1] * v]; };
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * 2 * PI + turn, out: V3 = [Math.cos(a), 0.1, Math.sin(a)], shade = new THREE.Color(c).multiplyScalar(0.8 + 0.4 * hash(i, Math.round(x * 7 + h * 3))).getStyle();
    facet(k, [at(i, 0, 1), at(i + 1, 0, 1), at(i + 1, 0.68, 0.72), at(i, 0.68, 0.72)], out, { s: 'stone', c: shade });
    facet(k, [at(i, 0.68, 0.72), at(i + 1, 0.68, 0.72), at(i, 1, 0)], out, { s: 'stone', c: shade });
  }
}
/** A house of ice blocks under a steep roof, white with snow or blue. Its windows are always lit: it is cold out. */
export function frostHouse(k: Kit, t: Box, seed: number) {
  const [x, y, z] = t.c, [a, b, d] = t.h, y0 = y - b, top = y + b, along = a >= d, L = (along ? a : d) + 0.22, W = (along ? d : a) + 0.26, h = (along ? d : a) * 1.25;
  const rows = Math.max(2, Math.round((2 * b) / 0.6)), rh = (2 * b) / rows;
  for (let j = 0; j < rows; j++) k.box(2 * a - (j % 2) * 0.05, rh - 0.03, 2 * d - (j % 2) * 0.05, { s: 'stone', c: WALLS[Math.floor(hash(seed, j) * 4)], at: [x, y0 + (j + 0.5) * rh, z] }, 0.035);
  k.box(2 * a + 0.12, 0.16, 2 * d + 0.12, { s: 'stone', c: WALLS[2], at: [x, top - 0.06, z] }, 0.03);
  const at = (l: number, s: number, v: number): V3 => (along ? [x + l, top + v, z + s] : [x + s, top + v, z + l]), blue = t.roof === AZURE;
  for (const s of [-1, 1]) {
    const out: V3 = along ? [0, 1, s] : [s, 1, 0], roof: Put = { s: blue ? 'stone' : 'plain', c: blue ? AZURE : SNOW };
    facet(k, [at(-L, s * W, 0), at(L, s * W, 0), at(L, 0, h), at(-L, 0, h)], out, roof);
    facet(k, [at(-L, s * W, -0.14), at(L, s * W, -0.14), at(L, s * W, 0), at(-L, s * W, 0)], along ? [0, 0, s] : [s, 0, 0], { c: blue ? '#2f7199' : '#c9d9e4' });
    facet(k, [at(s * L, -W, -0.14), at(s * L, W, -0.14), at(s * L, W, 0), at(s * L, 0, h), at(s * L, -W, 0)], along ? [s, 0, 0] : [0, 0, s], { s: 'stone', c: WALLS[(seed + 1) % 4] });
    if (blue) k.box(along ? 2 * L : 0.7, 0.12, along ? 0.7 : 2 * L, { c: SNOW, at: [x, top + h - 0.02, z] }, 0.05); // what snow still lies on the ridge
  }
  k.box(0.46, 1.1, 0.46, { s: 'stone', c: WALLS[seed % 4], at: at(L * 0.45, -W * 0.35, h * 0.75) }, 0.04).box(0.54, 0.12, 0.54, { c: SNOW, at: at(L * 0.45, -W * 0.35, h * 0.75 + 0.6) }, 0.04);
  const n = Math.max(1, Math.round(a)), mid = y0 + b * 1.15;
  for (let i = 0; i < n; i++) {
    const u = x - a + ((i + 0.5) * 2 * a) / n;
    k.box(0.52, 0.78, 0.08, { s: 'stone', c: '#d5e8f1', at: [u, mid, z + d + 0.02] }, 0.02).box(0.34, 0.56, 0.06, hash(seed, i + 4) > 0.25 ? { s: 'lamp', c: '#ffb95e', at: [u, mid, z + d + 0.05] } : { c: '#1f4258', at: [u, mid, z + d + 0.05] }, 0.01);
  }
  k.box(0.72, Math.min(1.5, b), 0.1, { s: 'wood', c: COL.dark, at: [x + a * 0.5 * (hash(seed, 9) > 0.5 ? 1 : -1), y0 + Math.min(1.5, b) / 2, z + d + 0.03] }, 0.02);
}
/** A tree with snow and rime on every branch. */
export function frostTree(k: Kit, x: number, y: number, z: number, h: number, seed: number) {
  k.pole(0.05 * h, 0.075 * h, h * 0.5, 5, { s: 'bark', c: '#5d5148', at: [x, y + h * 0.22, z] });
  for (let i = 0; i < 4; i++) { const a = i * 2.3 + seed, r = i ? 0.2 * h : 0; k.ball(h * (i ? 0.2 : 0.27), { c: i % 2 ? '#d3e2ea' : '#e9f1f5', at: [x + Math.cos(a) * r, y + h * (i ? 0.58 : 0.76), z + Math.sin(a) * r] }, 1, 0.45, seed + i); }
}
