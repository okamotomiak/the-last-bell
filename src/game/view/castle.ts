// Draws the castles that come already built: courses of cut stone, round towers, roofs and battlements. Each solid keeps the outline people bump into.
import * as THREE from 'three';
import type { Box, Scenario, V3 } from '../../sim/model.ts';
import { hash } from '../../sim/math.ts';
import { bays, permanent, remaining, type Bay } from '../../sim/masonry.ts';
import type { SimEvent } from '../../sim/tune.ts';
import { stones, joint, stoneColor, type Ashlar } from '../../sim/ashlar.ts';
import type { Stonewatch } from './stonewatch.ts';
import { Batch, pen } from './batch.ts';
import { COL, Kit, stoneGeo, ringStoneGeo } from './shapes.ts';

const STONE = { gorge: ['#8e8d88', '#9a9890', '#84847f', '#a19d92'], sea: ['#c9b48f', '#bda782', '#d3c09c', '#b49e7b'] }, MORTAR = { gorge: '#5c5b57', sea: '#8b7757' };
type P = number[];
/** A wall of cut stones from corner o along u (w metres) and up h, facing the way u cross up points. */
export function courses(k: Kit, o: V3, u: [number, number], w: number, h: number, cols: string[], seed: number, size = 1) {
  const H = 0.62 * size, rows = Math.max(1, Math.round(h / H)), rh = h / rows, n: V3 = [-u[1], 0, u[0]], at = (a: number, b: number, d = 0.03): P => [o[0] + u[0] * a + n[0] * d, o[1] + b, o[2] + u[1] * a + n[2] * d];
  for (let j = 0; j < rows; j++) for (let a = 0, i = 0; a < w - 0.01; i++) {
    const full = (i === 0 && j % 2 ? 0.6 : 1) * (0.95 + hash(i + seed * 31, j) * 0.55) * size, b = w - a - full < 0.4 * size ? w : a + full, g = 0.022, y0 = j * rh + g, y1 = (j + 1) * rh - g, d = 0.015 + hash(i + seed, j + 70) * 0.045;
    k.raw([at(a + g, y0, d), at(b - g, y0, d), at(b - g, y1, d), at(a + g, y0, d), at(b - g, y1, d), at(a + g, y1, d)], { s: 'stone', c: cols[Math.floor(hash(i * 7 + seed, j * 3 + 1) * cols.length)] }); a = b;
  }
}
const shell = (k: Kit, t: Box, cols: string[], core: string, seed: number, back = true) => {
  const [x, y, z] = t.c, [a, b, c] = t.h, y0 = y - b; k.box(a * 2, b * 2, c * 2, { s: 'stone', c: core, at: [x, y, z] }, 0.01);
  courses(k, [x - a, y0, z + c], [1, 0], a * 2, b * 2, cols, seed); courses(k, [x + a, y0, z + c], [0, -1], c * 2, b * 2, cols, seed + 1); courses(k, [x - a, y0, z - c], [0, 1], c * 2, b * 2, cols, seed + 2); if (back) courses(k, [x + a, y0, z - c], [-1, 0], a * 2, b * 2, cols, seed + 3);
};
/** Flat stones on top, for people to walk on. */
export const paved = (k: Kit, t: Box, cols: string[], seed: number, size = 1.1) => {
  const y = t.c[1] + t.h[1] + 0.006, n = Math.max(1, Math.round((t.h[0] * 2) / size)), m = Math.max(1, Math.round((t.h[2] * 2) / size)), w = (t.h[0] * 2) / n, d = (t.h[2] * 2) / m, g = 0.02;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const x0 = t.c[0] - t.h[0] + i * w + g, z0 = t.c[2] - t.h[2] + j * d + g, x1 = x0 + w - 2 * g, z1 = z0 + d - 2 * g; k.raw([[x0, y, z0], [x0, y, z1], [x1, y, z1], [x0, y, z0], [x1, y, z1], [x1, y, z0]], { s: 'stone', c: cols[Math.floor(hash(i + seed * 5, j + seed) * cols.length)] }); }
};
export const merlons = (k: Kit, x0: number, x1: number, z0: number, z1: number, y: number, cols: string[], h = 0.6) => {
  const along = x1 - x0 > z1 - z0, L = along ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(L / 1.5)), p = L / n; for (let i = 0; i < n; i++) { const c = (i + 0.5) * p, at: V3 = along ? [x0 + c, y + h / 2, (z0 + z1) / 2] : [(x0 + x1) / 2, y + h / 2, z0 + c]; k.box(along ? p * 0.56 : x1 - x0, h, along ? z1 - z0 : p * 0.56, { s: 'stone', c: cols[i % cols.length], at }, 0.05); k.box((along ? p * 0.56 : x1 - x0) + 0.08, 0.09, (along ? z1 - z0 : p * 0.56) + 0.08, { s: 'stone', c: cols[0], at: [at[0], y + h + 0.04, at[2]] }, 0.02); }
};
export const slit = (k: Kit, x: number, y: number, z: number, yaw: number, h = 0.9) => k.box(0.16, h, 0.12, { c: '#191613', at: [x, y, z], r: [0, yaw, 0] }, 0.01);
export const glow = (k: Kit, x: number, y: number, z: number, w: number, h: number, d: number) => k.box(w, h, d, { s: 'lamp', c: '#ffb04a', at: [x, y, z] }, 0.01);
export const cone = (k: Kit, x: number, y: number, z: number, r: number, h: number, c: string, n = 12) => {
  const tiers = 6; for (let j = 0; j < tiers; j++) { const f = 1 - j / tiers, e = 1 - (j + 1) / tiers; k.geo(new THREE.CylinderGeometry(r * e + (e ? 0.02 : 0), r * f + 0.07, h / tiers, n, 1, true), { c: new THREE.Color(c).multiplyScalar(0.88 + (j % 2) * 0.16).getStyle(), at: [x, y + (h * (j + 0.5)) / tiers, z], r: [0, j * 0.26, 0] }); }
  k.geo(new THREE.CircleGeometry(r, n).rotateX(Math.PI / 2), { c: '#2c2620', at: [x, y, z] }).ball(0.09, { s: 'bronze', c: COL.bronze, at: [x, y + h + 0.06, z] }, 0);
};
export const pennant = (k: Kit, x: number, y: number, z: number, h: number, c = COL.verd) => { k.pole(0.035, 0.05, h, 6, { s: 'wood', c: COL.dark, at: [x, y + h / 2, z] }); for (const s of [1, -1]) { const p: P[] = [[x, y + h - 0.1, z], [x, y + h - 0.95, z], [x + 1.5, y + h - 0.5, z + 0.25]]; k.raw(s > 0 ? p : p.reverse(), { c }); } };

/** A roof with its ridge along x or z. */
export function gable(k: Kit, x: number, y: number, z: number, w: number, d: number, h: number, c: string, along: boolean, seed: number) {
  const L = (along ? w : d) / 2 + 0.22, W = (along ? d : w) / 2 + 0.28, at = (l: number, s: number, v: number): P => (along ? [x + l, y + v, z + s] : [x + s, y + v, z - l]), N = 5, M = Math.max(3, Math.round(L * 2.2)), lift = 0.1;
  for (const s of [-1, 1]) for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = -L + (i * 2 * L) / M, b = a + (2 * L) / M, u = j / N, v = (j + 1) / N, p = at(a, s * W * (1 - u), u * h + lift), q = at(b, s * W * (1 - u), u * h + lift), e = at(b, s * W * (1 - v), v * h), f = at(a, s * W * (1 - v), v * h), t = [p, q, e, p, e, f]; k.raw(s > 0 ? t : t.reverse(), { c: new THREE.Color(c).multiplyScalar(0.82 + hash(i + seed * 3, j + (s > 0 ? 9 : 0)) * 0.34).getStyle() }); }
  for (const s of [-1, 1]) { const t = [at(-L + 0.05, s * W, -0.03), at(L - 0.05, s * W, -0.03), at(L - 0.05, 0, h - 0.03), at(-L + 0.05, s * W, -0.03), at(L - 0.05, 0, h - 0.03), at(-L + 0.05, 0, h - 0.03)]; k.raw(s > 0 ? t : t.slice().reverse(), { c: '#3a3028' }); k.raw(s > 0 ? t.slice().reverse() : t, { c: '#3a3028' }); }
  for (const e of [-1, 1]) { const g = [at(e * (L - 0.2), -W + 0.26, 0), at(e * (L - 0.2), W - 0.26, 0), at(e * (L - 0.2), 0, h - 0.06)]; k.raw(e > 0 ? g.reverse() : g, { c: '#cbbb97' }); k.raw(e > 0 ? g.slice().reverse() : g.slice().reverse(), { c: '#cbbb97' }); }
}
export function house(k: Kit, t: Box, cols: string[], seed: number, lit: boolean) {
  const [x, y, z] = t.c, [a, b, c] = t.h, y0 = y - b, along = hash(seed, 3) > 0.5, wall = ['#d9c8a0', '#e0d3b3', '#cdb88e', '#d6bfa0'][seed % 4], base = b * 0.7, tim = { s: 'wood' as const, c: COL.dark };
  k.box(a * 2, base, c * 2, { s: 'stone', c: cols[seed % cols.length], at: [x, y0 + base / 2, z] }, 0.04).box(a * 2 + 0.16, b * 2 - base, c * 2 + 0.16, { c: wall, at: [x, y0 + base + (b * 2 - base) / 2, z] }, 0.03);
  for (const s of [-1, 1]) for (const e of [-1, 1]) k.box(0.17, b * 2 - base, 0.17, { ...tim, at: [x + s * (a + 0.04), y0 + base + b - base / 2, z + e * (c + 0.04)] }, 0.02);
  for (const v of [base + 0.06, b * 2 - 0.08]) k.box(a * 2 + 0.28, 0.14, c * 2 + 0.28, { ...tim, at: [x, y0 + v, z] }, 0.02);
  const n = Math.max(1, Math.round(a)); for (let i = 0; i < n; i++) { const u = x - a + ((i + 0.5) * 2 * a) / n, v = y0 + base + (b * 2 - base) * 0.5; k.box(0.62, 0.74, 0.08, { ...tim, at: [u, v, z + c + 0.09] }, 0.02); if (lit && hash(seed, i + 4) > 0.3) glow(k, u, v, z + c + 0.12, 0.42, 0.54, 0.06); else k.box(0.42, 0.54, 0.06, { c: '#2c3338', at: [u, v, z + c + 0.12] }, 0.01); if (lit && hash(seed, i + 14) > 0.4) glow(k, x + Math.sign(-x || 1) * (a + 0.1), v, z - c + ((i + 0.5) * 2 * c) / n, 0.06, 0.5, 0.4); }
  k.box(0.7, Math.min(1.5, base + 0.3), 0.1, { ...tim, at: [x + (n > 1 ? 0 : a * 0.5), y0 + Math.min(1.5, base + 0.3) / 2, z + c + 0.1] }, 0.02);
  const h = (along ? c : a) * 1.25; gable(k, x, y0 + b * 2, z, a * 2 + 0.16, c * 2 + 0.16, h, t.roof ?? '#4f6473', along, seed); k.box(0.5, 1.2, 0.5, { s: 'stone', c: cols[(seed + 1) % cols.length], at: [x + a * 0.5, y0 + b * 2 + h * 0.75, z - c * 0.4] }, 0.04);
}
function arch(k: Kit, t: Box, cols: string[], seed: number) { // a gatehouse front: an arch between two towers, with a fighting gallery on top. The gate slides behind it
  const [x, , z] = t.c, a = t.h[0], top = t.c[1] + t.h[1], r = a - 0.1, spring = 2.5, d = t.h[2] * 2, n = 12;
  for (let i = 0; i < n; i++) { const p = (Math.PI * i) / n, q = (Math.PI * (i + 1)) / n, m = (p + q) / 2, R = r * 0.96 + 0.25; k.box(0.5, (R * Math.PI) / n - 0.03, d + 0.1, { s: 'stone', c: cols[(i + seed) % cols.length], at: [x + Math.cos(m) * R, Math.min(top - 0.3, spring + Math.sin(m) * R * 0.75), z], r: [0, 0, m] }, 0.03); const u0 = x + Math.cos(p) * R, u1 = x + Math.cos(q) * R, v = spring + Math.sin(m) * R * 0.75, w = Math.abs(u0 - u1); if (top - v > 0.2) k.box(w + 0.02, top - v, d, { s: 'stone', c: cols[(i * 3 + 1) % cols.length], at: [(u0 + u1) / 2, (v + top) / 2, z] }, 0.02); }
  k.box(a * 2 + 0.2, 0.22, d + 0.5, { s: 'stone', c: cols[2], at: [x, top, z] }, 0.04); merlons(k, x - a, x + a, z + d / 2 - 0.05, z + d / 2 + 0.22, top + 0.1, cols, 0.62); for (const s of [-1, 1]) { const u = x + s * 0.55, P: P[] = [[u - 0.4, top - 0.1, z + d / 2 + 0.3], [u + 0.4, top - 0.1, z + d / 2 + 0.3], [u, top - 1.5, z + d / 2 + 0.34]]; k.raw(P.slice().reverse(), { c: COL.verd }); }
}
function spire(k: Kit, t: Box, cols: string[], core: string, lit: boolean) { // a bell tower that a lamp burns in, under a very tall roof
  const [x, y, z] = t.c, [a, b, c] = t.h, y0 = y - b, H = b * 0.62, body: Box = { c: [x, y0 + H / 2, z], h: [a, H / 2, c] }; shell(k, body, cols, core, 13);
  for (const s of [-1, 1]) for (const e of [-1, 1]) { k.box(0.6, H + 0.8, 0.6, { s: 'stone', c: cols[1], at: [x + s * a, y0 + H / 2, z + e * c] }, 0.05); cone(k, x + s * a, y0 + H + 0.4, z + e * c, 0.5, 2.6, t.roof!, 6); }
  for (const s of [-1, 1]) { const q = (lit ? glow : (g: Kit, ...v: [number, number, number, number, number, number]) => g.box(v[3], v[4], v[5], { c: '#191613', at: [v[0], v[1], v[2]] }, 0.01)); q(k, x + s * a * 0.45, y0 + H * 0.6, z + c + 0.04, 0.6, H * 0.5, 0.1); q(k, x + s * (a + 0.04), y0 + H * 0.6, z, 0.1, H * 0.5, 0.8); }
  cone(k, x, y0 + H, z, a * 1.12, b * 2 - H, t.roof!, 8);
}
/** Original surface detail, with ragged edges where courses broke away. */
function draw(k: Kit, s: Scenario, t: Box, i: number, broken = false) {
    const land = s.land ?? 'gorge', cols = STONE[land], core = MORTAR[land], lit = (s.weather?.sky ?? 'day') !== 'day';
    const x0 = t.c[0] - t.h[0], x1 = t.c[0] + t.h[0], z0 = t.c[2] - t.h[2], z1 = t.c[2] + t.h[2], top = t.c[1] + t.h[1];
    if (broken && t.as !== 'tower') {
      shell(k, t, cols, core, i); paved(k, t, cols, i);
      const n = Math.ceil(2 * t.h[0] / 0.85), w = (x1 - x0) / n;
      for (let j = 0; j < n; j++) {
        const h = hash(i, j) * 0.44;
        if (h > 0.1) k.box(w - 0.04, h, Math.min(0.6, t.h[2] * 1.8), { s: 'stone', c: cols[j % cols.length], at: [x0 + (j + 0.5) * w, top + h / 2, z1 - 0.3] }, 0.04);
      }
    }
    else if (t.as === 'house') house(k, t, cols, i, lit); else if (t.as === 'arch') arch(k, t, cols, i); else if (t.as === 'spire') spire(k, t, cols, core, lit);
    else { if (t.as === 'court' || t.as === 'wall') { k.box(t.h[0] * 2, t.h[1] * 2, t.h[2] * 2, { s: 'stone', c: core, at: t.c }, 0.01); courses(k, [x0, t.c[1] - t.h[1], z1], [1, 0], x1 - x0, t.h[1] * 2, cols, i); courses(k, [x1, t.c[1] - t.h[1], z1], [0, -1], z1 - z0, t.h[1] * 2, cols, i + 1); courses(k, [x0, t.c[1] - t.h[1], z0], [0, 1], z1 - z0, t.h[1] * 2, cols, i + 2); if (t.as === 'wall') courses(k, [x1, t.c[1] - t.h[1], z0], [-1, 0], x1 - x0, t.h[1] * 2, cols, i + 3); } else shell(k, t, cols, core, i); paved(k, t, cols, i, t.as === 'court' ? 1.5 : 1); if (t.as === 'parapet') merlons(k, x0, x1, z0, z1, top, cols, t.h[1] > 1 ? 0.62 : 0.3); }
}

// Ornament is attached to the stone that carries it, never to an invisible
// cylinder behind the blocks. Keep the flag and roof while their seats hold.
function details(k: Kit, s: Scenario, b: Bay, blocks: Ashlar[], roofLost: boolean, gone = new Set<number>()) {
  const t = b.boxes[0],
    [x, , z] = t.c,
    [a, , d] = t.h,
    cols = STONE[s.land ?? 'gorge'];
  const lit = (s.weather?.sky ?? 'day') !== 'day',
    first = b.source[0],
    sea = s.land === 'sea';
  if (t.roof && !roofLost) {
    if (b.kind === 'tower') cone(k, x, b.crown + 1.84, z, a + 0.24, a * 2.35 + 1, t.roof);
    if (b.kind === 'abbey') gable(k, x, b.crown, z, a * 2, d * 2, d * 1.3, t.roof, true, b.seed);
  }
  const roofEnd = k.vertices;
  const flag =
    !t.roof && (b.kind === 'tower' || (b.kind === 'keep' && b.index % 2 === 0))
      ? blocks.find((o) => o.role === 'merlon' && o.c[2] < z)
      : undefined;
  for (const o of blocks) {
    if (gone.has(o.key)) continue;
    const [u, y, v] = o.c,
      [w, h, depth] = o.dims;
    if (o.role === 'merlon') {
      if (o === flag) pennant(k, u, y + h / 2, v, 2.6);
      k.box(w + 0.06, 0.08, depth + 0.06, { s: 'stone', c: cols[0], at: [u, y + h / 2, v], r: [0, o.yaw, 0] }, 0.018);
    } else if (o.role === 'ring') {
      const r = Math.hypot(u - x, v - z) + depth / 2;
      if (Math.abs(y - b.crown + h / 2) < 0.01)
        k.box(
          w,
          0.2,
          0.26,
          { s: 'stone', c: cols[o.key % 4], at: [x + Math.sin(o.yaw) * r, y + 0.1, z + Math.cos(o.yaw) * r], r: [0, o.yaw, 0] },
          0.04,
        );
      const level = (y - b.base) / (b.crown - b.base);
      if (o.key % 3 === 0 && Math.abs(level - (o.key % 2 ? 0.63 : 0.37)) < (h * 0.49) / (b.crown - b.base))
        slit(k, x + Math.sin(o.yaw) * r, y, z + Math.cos(o.yaw) * r, o.yaw, 0.56);
    } else if ((b.kind === 'keep' || b.kind === 'abbey') && !o.yaw && v > z) {
      const front = v + depth / 2,
        level = Math.round((y - b.base) / h - 0.5);
      if (Math.abs(u - x) < 0.49 * w && (sea ? level >= 2 && level <= 6 : level % 4 === 2)) {
        const bright = lit && (sea || (b.index + Math.floor(level / 4)) % 2 === 0);
        if (bright) glow(k, u, y, front + 0.035, sea ? 0.58 : 0.28, h, 0.1);
        else slit(k, u, y, front + 0.02, 0, h);
      }
      if (u - w / 2 < x - a + 0.02 || u + w / 2 > first.c[0] + first.h[0] - 0.02)
        k.box(0.44, h - 0.01, 0.38, { s: 'stone', c: cols[level % 4], at: [u - w / 2 + 0.22, y, front + 0.15] }, 0.03);
    }
  }
  return roofEnd;
}

const up = new THREE.Vector3(0, 1, 0);
export class CastleView {
  group = new THREE.Group();
  private s: Scenario;
  private high: boolean;
  private intact: Batch;
  private spans: { start: number; end: number; roofEnd: number; bay: Bay; blocks: Ashlar[] }[] = [];
  private pieces = new Map<number, Batch>();
  private applied = new Map<number, SimEvent>();
  private last?: SimEvent;
  private skins = new Map<string, Batch>();
  private coat?: THREE.Material;
  private rectangular = new Batch(stoneGeo(), { cap: 1024 });
  private radial = new Batch(ringStoneGeo(), { cap: 1024 });

  constructor(s: Scenario, high: boolean) {
    this.s = s;
    this.high = high;
    const k = new Kit(),
      all = [...s.terrain, ...(s.scenery ?? [])].filter((t) => t.as);
    for (const [i, t] of all.entries()) if (permanent(t)) draw(k, s, t, i);
    for (const bay of bays(s)) {
      const start = k.vertices,
        blocks = stones(bay);
      let roofEnd = start;
      if (blocks.length) roofEnd = details(k, s, bay, blocks, false);
      else bay.boxes.forEach((t, i) => draw(k, s, t, bay.seed + i));
      this.spans.push({ start, roofEnd, end: k.vertices, bay, blocks });
    }
    const geo = k.done();
    geo.setIndex(
      new THREE.BufferAttribute(
        Uint32Array.from({ length: k.vertices }, (_, i) => i),
        1,
      ),
    );
    this.intact = Batch.still(geo, { cast: high });
    this.radial.mesh.castShadow = this.rectangular.mesh.castShadow = high;
    this.group.add(this.intact.mesh, this.rectangular.mesh, this.radial.mesh);
    this.stamp();
  }

  install(models: Stonewatch) {
    this.rectangular.install(models.Ashlar);
    this.radial.install(models.Wedge);
    this.clad(this.coat);
  }

  /** The bays that have lost stones, by index. A new map with every change. */
  get states(): ReadonlyMap<number, SimEvent> { return this.applied; }
  /** Another stone for all cut blocks. */
  clad(coat?: THREE.Material) { this.coat = coat; if (coat) this.rectangular.mesh.material = coat; }

  installKit(kit: import('./retinue.ts').Retinue) {
    if (this.skins.size) return;
    const radial = kit.get('body_ringStone');
    if (radial) this.radial.install(radial);
    for (const key of ['portal', 'arch', 'spire', 'step', 'house', 'abbey', 'roof', 'crenel']) {
      const model = kit.get((key === 'crenel' ? 'body_' : 'castle_') + key);
      if (!model) continue;
      const batch = new Batch(new THREE.BufferGeometry(), { cast: this.high });
      batch.install(model);
      this.group.add(batch.mesh);
      this.skins.set(key, batch);
    }
    // A save or replay can be partway through a collapse when assets arrive.
    const active = [...this.applied.values()],
      last = this.last;
    this.applied.clear();
    for (const part of this.pieces.values()) {
      this.group.remove(part.mesh);
      part.dispose();
    }
    this.pieces.clear();
    this.refresh(active, active.length);
    this.last = last;
  }

  // Keep the header over the actual gate clearance. Fit a separate tread to
  // each physics box. Only the original roofed towers receive a slate cap.
  private dress(b: Bay) {
    const state = this.applied.get(b.index)?.masonry;
    const shell = state ? undefined : this.skins.get(b.kind);
    const m = new THREE.Matrix4();
    if (shell && !['abbey', 'keep'].includes(b.kind)) {
      for (const t of b.boxes) {
        const [x, y, z] = t.c,
          [a, h, d] = t.h;
        const extra = b.kind === 'house' ? Math.min(1.55, a) : 0;
        shell.put(m.makeScale(2 * a, 2 * h + extra, 2 * d).setPosition(x, y + extra / 2, z));
      }
    }
    const t = b.boxes[0],
      [x, , z] = t.c,
      [a, , d] = t.h;
    if (t.roof && !state?.roofLost && (!state || state.height >= b.crown)) {
      if (b.kind === 'tower') {
        const height = a * 2.35 + 1;
        this.skins
          .get('roof')
          ?.put(m.makeScale(2 * a + 0.48, height, 2 * a + 0.48).setPosition(x, b.crown + 1.84 + height / 2, z));
      } else if (b.kind === 'abbey') {
        const height = d * 1.3;
        this.skins.get('abbey')?.put(m.makeScale(2 * a, height, 2 * d + 0.24).setPosition(x, b.crown + height / 2, z));
      }
    }
    // The doorway is decorative relief on the two central bays. Remove it
    // immediately if either supporting wall starts coming apart.
    if (b.kind === 'keep' && x > b.source[0].c[0] && x - a === b.source[0].c[0] && !state && !this.applied.has(b.index - 1)) {
      this.skins.get('portal')?.put(m.makeScale(1.76, 2.52, 0.21).setPosition(x - a, b.base + 1.26, z + d + 0.06));
    }
  }

  // Live bodies take over loose stones from the same recorded transform.
  private stamp() {
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      p = new THREE.Vector3(),
      d = new THREE.Vector3(),
      tint = new THREE.Color();
    for (const part of this.skins.values()) part.begin();
    this.rectangular.begin();
    this.radial.begin();
    pen.reset();
    for (const { bay, blocks } of this.spans) {
      pen.reset();
      this.dress(bay);
      const state = this.applied.get(bay.index)?.masonry;
      const loose = new Set(state?.loose),
        wear = new Map(state?.cracked);
      for (const o of blocks) {
        if (loose.has(o.key) || (state && !state.loose && o.c[1] > state.height && state.height < bay.crown)) continue;
        pen.seed = hash(bay.index, o.key);
        pen.wear = wear.get(o.key) ?? 0;
        pen.tint(tint.set(stoneColor(this.s.land === 'sea', bay.index, o.key)), 1 - pen.wear * 0.56);
        m.compose(p.set(...o.c), q.setFromAxisAngle(up, o.yaw), d.set(...o.dims).addScalar(-joint));
        (o.role === 'ring'
          ? this.radial
          : o.role === 'merlon'
            ? (this.skins.get('crenel') ?? this.rectangular)
            : this.rectangular
        ).put(m);
      }
    }
    for (const part of this.skins.values()) part.end();
    this.rectangular.end();
    this.radial.end();
    pen.reset();
  }

  update(events: SimEvent[], tick: number) {
    let n = events.length;
    while (n && events[n - 1].tick > tick) n--;
    if (this.last === events[n - 1]) return;
    this.last = events[n - 1];
    this.refresh(events, n);
  }
  private refresh(events: SimEvent[], n: number) {
    const states = new Map<number, SimEvent>();
    for (let i = 0; i < n; i++) states.set(events[i].masonry!.index, events[i]);
    const geo = this.intact.mesh.geometry,
      index = geo.index!;
    let count = this.spans[0]?.start ?? index.count;
    for (const { start, end, roofEnd, bay: b, blocks } of this.spans) {
      const roof = this.skins.has(b.kind === 'tower' ? 'roof' : 'abbey') && (b.kind === 'tower' || b.kind === 'abbey');
      const from = blocks.length ? (roof ? roofEnd : start) : this.skins.has(b.kind) ? end : start;
      const event = states.get(b.index),
        state = event?.masonry;
      if (!state) for (let i = from; i < end; i++) index.array[count++] = i;
      if (this.applied.get(b.index) === event) continue;
      const prev = this.pieces.get(b.index);
      if (prev) {
        this.group.remove(prev.mesh);
        prev.dispose();
        this.pieces.delete(b.index);
      }
      if (!state || state.height <= b.base) continue;
      const k = new Kit();
      if (blocks.length) {
        const gone = new Set(state.loose);
        if (!state.loose && state.height < b.crown) for (const o of blocks) if (o.c[1] > state.height) gone.add(o.key);
        details(k, this.s, b, blocks, roof || !!state.roofLost, gone);
      } else remaining(b, state.height).forEach((t, i) => draw(k, this.s, t, b.seed + i, state.height < b.crown));
      if (!k.vertices) continue;
      const part = Batch.still(k.done(), { cast: this.high });
      this.group.add(part.mesh);
      this.pieces.set(b.index, part);
    }
    index.needsUpdate = true;
    geo.setDrawRange(0, count);
    this.applied = states;
    this.stamp();
  }
  dispose() {
    for (const part of this.skins.values()) part.dispose();
    this.intact.dispose();
    this.radial.dispose();
    this.rectangular.dispose();
    for (const part of this.pieces.values()) part.dispose();
  }
}
