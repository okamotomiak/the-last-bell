// Rock for the maps outside the campaign. The faces are built at their real size, so a tall cliff shows more rock
// instead of the same picture pulled longer. Tops stay level, because people stand on them.
import * as THREE from 'three';
import type { Box, V3 } from '../../sim/model.ts';
import { clamp, hash } from '../../sim/math.ts';
import { S } from './material.ts';

const CELL = 0.44, ROUND = 0.75;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const noise = (x: number, y: number, s: number) => {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), h = (a: number, b: number) => hash(i + a + s * 57, j + b);
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
};
export interface Tones { rock: string; warm: string; grass: string; soil: string }
export const GORGE: Tones = { rock: '#7f7d76', warm: '#96897a', grass: '#657b4b', soil: '#8d8262' };
export const SHORE: Tones = { rock: '#a3967e', warm: '#bba987', grass: '#968a6e', soil: '#8a7f6a' };

/**
 * How far the rock is cut back from its box, `u` metres along the side and at height y: 0 or less, never more. The box is what the
 * battle and the building rules know, so rock drawn past it would swallow whatever is built against it.
 */
function relief(t: Box, u: number, y: number, seed: number) {
  const tall = 2 * t.h[1], up = (y - t.c[1] + t.h[1]) / tall, size = Math.min(1, tall / 3.4, Math.min(t.h[0], t.h[2]) / 0.9);
  // blocks split by upright cracks and level beds, each cut back by its own amount, and least at the foot
  const column = Math.floor(u / 1.25 + 0.7 * noise(y * 0.5, u * 0.2, seed)), bed = Math.floor(y / 0.95 + 3 * hash(column, seed));
  const block = hash(column + seed * 13, bed) * 0.24, rough = noise(u * 1.4, y * 1.4, seed + 3) * 0.16;
  return -size * (block + rough) * (1 - 0.6 * clamp(1 - up, 0, 1) ** 2) * (1 - 0.75 * smooth(0.86, 1, up));
}
const seedOf = (t: Box) => Math.round(Math.abs(t.c[0] * 7 + t.c[2] * 3)) % 40;

/** Where the front of a crag is at (x, y), for plants that climb it. */
export const cragFront = (t: Box) => (x: number, y: number) => t.c[2] + t.h[2] + relief(t, x - t.c[0] + t.h[0], y, seedOf(t)) + 0.05;

/** One mesh for all boxes. `bare` leaves the grass off the tops. */
export function crags(boxes: Box[], tones: Tones = GORGE, bare = false) {
  const pos: number[] = [], col: number[] = [], surf: number[] = [];
  const C = (c: string) => new THREE.Color(c), rock = C(tones.rock), warm = C(tones.warm), grass = C(tones.grass), soil = C(tones.soil), c = new THREE.Color(), skin = bare ? S.stone : S.rock; // the rock finish grows moss, which salt water does not allow
  for (const t of boxes) {
    const [cx, cy, cz] = t.c, [a, b, d] = t.h, base = cy - b, top = cy + b, seed = seedOf(t);
    const nx = Math.max(3, Math.round((2 * a) / CELL)), nz = Math.max(3, Math.round((2 * d) / CELL)), ny = Math.max(3, Math.round((2 * b) / CELL));
    // high cliffs that nobody walks along may be rounder and have a rougher edge
    const cliff = smooth(4.5, 7, 2 * b), round = Math.min(ROUND + 0.8 * cliff, a * 0.5, d * 0.5), W = 2 * a, D = 2 * d;
    // Walk around the box. Both sides of a corner use the same point, so no gap opens there.
    const ring: { x: number; z: number; nx: number; nz: number; u: number }[] = [];
    const add = (x: number, z: number, u: number) => {
      const ex = clamp((Math.abs(x) - a + round) / round, 0, 1), ez = clamp((Math.abs(z) - d + round) / round, 0, 1), l = Math.hypot(ex, ez) || 1;
      ring.push({ x, z, nx: (Math.sign(x) * ex) / l, nz: (Math.sign(z) * ez) / l, u });
    };
    for (let i = 0; i < nx; i++) add(-a + (W * i) / nx, d, (W * i) / nx);
    for (let i = 0; i < nz; i++) add(a, d - (D * i) / nz, W + (D * i) / nz);
    for (let i = 0; i < nx; i++) add(a - (W * i) / nx, -d, W + D + (W * i) / nx);
    for (let i = 0; i < nz; i++) add(-a, -d + (D * i) / nz, 2 * W + D + (D * i) / nz);
    const n = ring.length;
    const side = (i: number, j: number): V3 => {
      const p = ring[i % n], lip = j === ny, y = lip ? top : base - 0.12 + ((2 * b + 0.12) * j) / ny + (j ? (hash(i % n + seed, j) - 0.5) * 0.16 : 0);
      const corner = Math.max(0, Math.abs(p.nx) + Math.abs(p.nz) - 1) / 0.42, out = relief(t, p.u, Math.max(base, y), seed) - corner * corner * (0.2 + 0.4 * cliff) * Math.min(1, round / ROUND);
      return [cx + p.x + p.nx * out, y - (lip ? 0.03 + (0.05 + 0.4 * cliff) * hash(i % n, seed) : 0), cz + p.z + p.nz * out];
    };
    const put = (p: V3[], what: number, paint: (v: V3) => void) => { for (const v of p) { pos.push(...v); paint(v); col.push(c.r, c.g, c.b); surf.push(what, 1, 0, 0); } };
    for (let j = 0; j < ny; j++) for (let i = 0; i < n; i++) {
      const p = side(i, j), q = side(i + 1, j), r = side(i + 1, j + 1), s = side(i, j + 1), f = 0.9 + 0.2 * hash(i * 3 + seed, j * 7);
      const paint = (v: V3) => { c.copy(rock).lerp(warm, 0.5 + 0.5 * Math.sin(v[1] * 2.6 + v[0] * 0.3)).multiplyScalar(f * (0.8 + 0.2 * smooth(0, 0.9, v[1] - base))); };
      if ((i + j) % 2) { put([p, q, r], skin, paint); put([p, r, s], skin, paint); } else { put([p, q, s], skin, paint); put([q, r, s], skin, paint); }
    }
    // The top: its outer points are the last points of the sides.
    const rim = (i: number, k: number) => (k === nz ? i : i === nx ? nx + nz - k : k === 0 ? nx + nz + nx - i : i === 0 ? 2 * nx + nz + k : -1);
    const flat = (i: number, k: number): V3 => { const e = rim(i, k); return e >= 0 ? side(e, ny) : [cx - a + (W * i) / nx, top + (bare ? 0.45 * Math.min(a, d) * Math.sin((Math.PI * i) / nx) * Math.sin((Math.PI * k) / nz) * (0.6 + 0.6 * hash(i, k + seed)) : 0), cz - d + (D * k) / nz]; };
    const turf = (v: V3) => {
      if (bare) return void c.copy(rock).lerp(warm, noise(v[0], v[2], seed));
      const edge = Math.min(a - Math.abs(v[0] - cx), d - Math.abs(v[2] - cz));
      c.copy(soil).lerp(grass, smooth(-0.1, 0.5, edge - 0.5 * noise(v[0] * 0.9, v[2] * 0.9, seed))).multiplyScalar(0.92 + 0.16 * noise(v[0] * 0.7, v[2] * 0.7, seed + 1));
    };
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const p = flat(i, k), q = flat(i, k + 1), r = flat(i + 1, k + 1), s = flat(i + 1, k), what = bare ? skin : S.ground;
      if ((i + k) % 2) { put([p, q, r], what, turf); put([p, r, s], what, turf); } else { put([p, q, s], what, turf); put([q, r, s], what, turf); }
    }
  }
  const g = new THREE.BufferGeometry(), f = (v: number[], size: number) => new THREE.BufferAttribute(new Float32Array(v), size);
  g.setAttribute('position', f(pos, 3)); g.setAttribute('aCol', f(col, 3)); g.setAttribute('aS', f(surf, 4)); g.setAttribute('aOff', f(pos.map(() => 0), 3)); g.computeVertexNormals();
  return g;
}

/** Broken rocks along the edge of land that ends in the sea. */
export function shoreline(y: { x0: number; x1: number; z0: number; z1: number }) {
  const rocks: Box[] = [];
  const run = (from: number, to: number, line: number, out: number, alongZ: boolean) => {
    for (let at = from, i = 0; at < to; i++) {
      const key = i + (alongZ ? 0 : 200) + (out > 0 ? 90 : 0), long = 1.7 + 2.6 * hash(key, 5), wide = 1.1 + 1.5 * hash(key, 6), top = -0.06 - 0.75 * hash(key, 7) ** 1.5, m = at + long / 2, off = line + out * (wide / 2 - 0.35);
      rocks.push({ c: alongZ ? [off, (top - 2.7) / 2, m] : [m, (top - 2.7) / 2, off], h: alongZ ? [wide / 2, (top + 2.7) / 2, long / 2 + 0.15] : [long / 2 + 0.15, (top + 2.7) / 2, wide / 2] });
      // a lower one further out, awash
      if (hash(key, 8) > 0.45) { const r = 0.5 + 0.7 * hash(key, 9), low = -1 - 0.7 * hash(key, 10), far = line + out * (wide + r + 0.1); rocks.push({ c: alongZ ? [far, (low - 3) / 2, m] : [m, (low - 3) / 2, far], h: [r, (low + 3) / 2, r * (0.8 + 0.5 * hash(key, 11))] }); }
      at += long;
    }
  };
  for (const s of [-1, 1]) run(y.z0 - 1, y.z1, s < 0 ? y.x0 : y.x1, s, true);
  run(y.x0, y.x1, y.z0, -1, false);
  return rocks;
}

/** The steps of a hill drawn as one grassy slope with a road winding up it. It lies just under the true steps, so boots never float. */
export function hillside(steps: Box[], tones: Tones = GORGE) {
  const lo = steps[0], hi = steps[steps.length - 1], n = steps.length, grown = n / (n - 1), top = hi.c[1] + hi.h[1], z0 = hi.c[2] - hi.h[2], front = hi.c[2] + hi.h[2];
  const wx = (lo.h[0] - hi.h[0]) * grown, wz = (lo.c[2] + lo.h[2] - front) * grown;
  const height = (x: number, z: number) => Math.max(0.01, top * (1 - Math.max((Math.abs(x - hi.c[0]) - hi.h[0]) / wx, (z - front) / wz, 0)) - 0.08);
  const g = new THREE.PlaneGeometry(2 * (hi.h[0] + wx), front + wz - z0, 112, 96).rotateX(-Math.PI / 2).translate(hi.c[0], 0, (z0 + front + wz) / 2);
  const p = g.getAttribute('position'), col: number[] = [], surf: number[] = [], grass = new THREE.Color(tones.grass), soil = new THREE.Color(tones.soil), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), road = z > front - 1 ? Math.abs(x - 4 * Math.sin((z - front) / 3.2)) : 9;
    p.setY(i, height(x, z)); c.copy(grass).multiplyScalar(0.85 + 0.3 * noise(x, z, 7)).lerp(soil, 1 - smooth(1, 2.2, road));
    col.push(c.r, c.g, c.b); surf.push(S.ground, 1, 0, 0);
  }
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(surf, 4)); g.setAttribute('aOff', new THREE.Float32BufferAttribute(new Float32Array(p.count * 3), 3)); g.computeVertexNormals();
  const flat = g.toNonIndexed(); g.dispose(); return flat;
}
