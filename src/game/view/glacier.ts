// The country around Frostharbor: a bowl in the glacier with the city in it, a palace over the yard, and a frozen shore in front.
// All of it lies outside the yard. Nothing here is solid, and nothing here reaches the simulation.
import * as THREE from 'three';
import { inRect, type Box, type Rect, type Scenario, type V3 } from '../../sim/model.ts';
import { clamp, hash } from '../../sim/math.ts';
import { iceFront } from '../coast.ts';
import { AZURE, GOLD, SNOW, crystal, facet, frostHouse, frostRoof, frostTree } from './frost.ts';
import type { Tones } from './crags.ts';
import type { Place } from './places.ts';
import type { Kit } from './shapes.ts';

/** The high blocks at both ends of the wall. */
export const GLACIER: Tones = { rock: '#5aa9cf', warm: '#9fd6ec', grass: '#e9f1f6', soil: '#d3e2ec' };
const PI = Math.PI, SIDES = [-1, 1] as const, WALLS = ['#a9cfe2', '#93bfd8', '#c3dfeb', '#83b2cf'];
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const vn = (x: number, z: number, s: number) => { const i = Math.floor(x), j = Math.floor(z), u = sm(0, 1, x - i), v = sm(0, 1, z - j), h = (a: number, b: number) => hash(i + a + s * 57, j + b); return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v; };

type P2 = [number, number];
/** The foot of the cliffs, from the left shore round behind the palace to the right shore. */
const foot = (() => {
  const half: P2[] = [[0, -84], [1.6, -76], [3.4, -67]];
  for (let i = 1; i <= 14; i++) { const a = PI * (0.5 - (i / 14) * 0.62); half.push([49 * Math.cos(a), -29 - 38 * Math.sin(a)]); }
  half.push([38, -10.5], [31, -9], [25.4, -8], [24.4, -3], [24.6, 2], [27, 5.5], [31, 9], [38, 12.5], [45, 18], [53, 21], [58, 28], [68, 32], [76, 40], [92, 46], [130, 52]);
  const shake = (s: number) => half.slice(1).map(([x, z], i): P2 => { const free = i > 2 && Math.abs(z + 1) > 12 ? 1 : 0; return [s * (x + free * 5 * (hash(i, s + 3) - 0.35)), z + free * 4 * (hash(i, s + 7) - 0.5)]; });
  const line = [...shake(-1).reverse(), half[0], ...shake(1)], out: P2[] = [];
  for (let i = 0; i < line.length - 1; i++) { const [a, b] = [line[i], line[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.15)); for (let j = 0; j < n; j++) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]); }
  return out;
})();
const coarse = foot.filter((_, i) => i % 3 === 0 || i === foot.length - 1);
/** Metres into the glacier from the foot of its cliffs. Negative down in the bowl and on the shore. */
function into(x: number, z: number) {
  let d = 1e9, inside = false;
  for (let i = 0; i < coarse.length; i++) {
    const [ax, az] = coarse[i], [bx, bz] = coarse[(i + 1) % coarse.length], shore = i === coarse.length - 1;
    if (!shore) { const ux = bx - ax, uz = bz - az, t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz), 0, 1); d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t)); }
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) inside = !inside;
  }
  return inside || z > 52 ? -d : d;
}
const crown = (x: number, z: number) => (17.5 - 11 * sm(2, 44, z)) + (vn(x * 0.06, z * 0.06, 3) - 0.4) * 8 * (1 - 0.6 * sm(0, 30, z));
/** The streets of the city climb towards the cliffs. */
const street = (s: Scenario, x: number, z: number) => {
  const y = s.yard, side = Math.max(y.x0 - x, x - y.x1), back = y.z0 - z;
  if (back > 0 && Math.abs(x) < 20) return 4.2 * sm(0, 0.8, back) + 2.4 * sm(9, 10.5, back);
  if (z > 2) return 0;
  return 1.7 * sm(3.4, 4.3, side) + 1.9 * sm(11.5, 12.5, side) + 1.9 * sm(18, 19, side) + (Math.abs(x) >= 20 ? 1.7 * sm(6, 7, back) : 0);
};
export function iceHeight(s: Scenario, x: number, z: number) {
  const y = s.yard, out = Math.max(y.x0 - x, x - y.x1, y.z0 - z, z - y.z1);
  if (out <= 0) return 0;
  const sea = z - iceFront(x), far = sm(98, 108, z);
  if (sea > 0) return -2.8 * sm(0, 0.8, sea) * (1 - far) + far * (2 + 9 * vn(x * 0.05, z * 0.05, 4));
  const drift = sm(0.5, 5, out) * (z > 0 ? 1 : 0) * (0.75 * vn(x * 0.16, z * 0.16, 1) ** 2 * (Math.abs(x) < 5 ? 0.25 : 1) + 0.12 * vn(x * 0.6, z * 0.6, 2));
  const d = into(x, z); // the ground rises a little behind the face of the cliff, which has a mesh of its own
  return d > 2.2 ? crown(x, z) + (vn(x * 0.2, z * 0.2, 6) - 0.5) * 0.5 - 0.3 - 1.4 * (1 - sm(7.5, 10.5, d)) : drift + street(s, x, z);
}

/** The face of the glacier: upright flutes and blocks, sharp at the top, with fallen ice along the foot. */
function cliffs(k: Kit, s: Scenario) {
  const n = foot.length, rows = 11, cols = ['#4f9fc8', '#6fb8d9', '#8ccbe4', '#aadcef'];
  const normal = foot.map((_, i): P2 => { const a = foot[Math.max(0, i - 1)], b = foot[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }); // points into the ice
  const at = (i: number, j: number): V3 => {
    const [x, z] = foot[i], [nx, nz] = normal[i], u = j / rows, H = crown(x, z), y0 = -0.4 + street(s, x, z);
    const pillar = Math.floor(i / 3 + 1.2 * hash(Math.floor(i / 5), 2)), shelf = Math.floor(u * 3 + 2 * hash(pillar, 4));
    const out = 1.5 * hash(pillar, 6) + 0.7 * hash(pillar, shelf + 9) + 0.5 * hash(i, j) - (j === rows ? 0.5 : 0) + 1.5 * (1 - u) ** 3;
    return [x - nx * (out - 1.8 * u), y0 + (H - y0) * u + (j && j < rows ? (hash(i, j + 40) - 0.5) * 0.8 : j ? (hash(pillar, 21) - 0.5) * 1.1 : 0), z - nz * (out - 1.8 * u)];
  };
  // the snow on top runs back along a smoothed direction, or it would fold over itself where the cliff turns
  const inward = foot.map((_, i): P2 => { let u = 0, v = 0; for (let j = Math.max(0, i - 9); j <= Math.min(n - 1, i + 9); j++) { u += normal[j][0]; v += normal[j][1]; } const l = Math.hypot(u, v) || 1; return [u / l, v / l]; });
  const back = (i: number): V3 => { const [x, z] = foot[i], [nx, nz] = inward[i], X = x + nx * 10, Z = z + nz * 10; return [X, crown(X, Z) + 0.4, Z]; };
  for (let i = 0; i < n - 1; i++) {
    const m = normal[i], out: V3 = [-m[0], 0.12, -m[1]];
    if (foot[i][1] > 51) continue;
    for (let j = 0; j < rows; j++) {
      const p = at(i, j), q = at(i + 1, j), r = at(i + 1, j + 1), t = at(i, j + 1), put = { s: 'rock' as const, c: cols[Math.floor(clamp(hash(Math.floor(i / 2), j) * 2.6 + (j / rows) * 1.6, 0, 3.99))] };
      if ((i + j) % 2) { facet(k, [p, q, r], out, put); facet(k, [p, r, t], out, put); } else { facet(k, [p, q, t], out, put); facet(k, [q, r, t], out, put); }
    }
    facet(k, [at(i, rows), at(i + 1, rows), back(i + 1), back(i)], [0, 1, 0], { s: 'rock', c: SNOW });
    if (i % 3 === 0 && hash(i, 60) > 0.45) { const [x, z] = foot[i], r = 0.5 + 1.5 * hash(i, 61) ** 2, o = 1.8 + 1.6 * hash(i, 62); const px = x - m[0] * o, pz = z - m[1] * o; if (!homes(s).some((b) => Math.abs(b.c[0] - px) < b.h[0] + r && Math.abs(b.c[2] - pz) < b.h[2] + r)) k.ball(r, { s: 'rock', c: cols[i % 4], at: [px, street(s, px, pz) + r * 0.25, pz] }, 1, 0.5, i); }
  }
}
const towns = new Map<string, Box[]>();
/** The quarters on both sides of the yard, in rows that follow the terraces. */
function homes(s: Scenario) {
  const built = towns.get(s.id); if (built) return built;
  const out: Box[] = [];
  for (const i of SIDES) for (let row = 0; row < 7; row++) for (let j = 0; j < 14; j++) {
    const key = row * 20 + j + (i > 0 ? 300 : 0), x = i * (26 + row * 3.7 + 0.7 * hash(key, 1)), z = -2.5 - j * 4.3 - (row % 2) * 1.8 - 1.1 * hash(key, 2), w = 2.3 + 1.1 * hash(key, 3), d = 2.2 + 0.9 * hash(key, 4), h = 2 + 1.5 * hash(key, 5);
    if (hash(key, 6) < 0.09 || into(x, z) > -4.6 || (Math.abs(x) < 24 && z > -44)) continue;
    // keep to one step of the hill
    const at = [-1, 1].flatMap((a) => [-1, 1].map((b) => street(s, x + (a * w) / 2, z + (b * d) / 2))), low = Math.min(...at), high = Math.max(...at);
    out.push({ c: [x, (low + high + h) / 2, z], h: [w / 2, (high - low + h) / 2, d / 2], roof: hash(key, 7) > 0.52 ? AZURE : SNOW });
  }
  towns.set(s.id, out); return out;
}
/** A round tower of ice blocks with a gold band and a tall roof. */
function turret(k: Kit, x: number, y: number, z: number, r: number, h: number, seed: number, roof = r * 3.4 + 1) {
  const n = 10, rows = Math.max(3, Math.round(h / 0.95)), p = (i: number, v: number, o: number): V3 => { const a = (i / n) * 2 * PI; return [x + Math.cos(a) * (r + o), y + v, z + Math.sin(a) * (r + o)]; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = i + (j % 2) * 0.5, m = ((a + 0.5) / n) * 2 * PI, o = 0.07 * hash(i + seed, j); facet(k, [p(a, (j * h) / rows, o), p(a + 1, (j * h) / rows, o), p(a + 1, ((j + 1) * h) / rows, o), p(a, ((j + 1) * h) / rows, o)], [Math.cos(m), 0, Math.sin(m)], { s: 'stone', c: WALLS[Math.floor(hash(i + seed * 7, j) * 4)] }); }
  k.pole(r + 0.32, r + 0.1, 0.5, n, { s: 'stone', c: WALLS[2], at: [x, y + h, z] }).geo(new THREE.CylinderGeometry(r + 0.36, r + 0.36, 0.14, n, 1, true), { s: 'bronze', c: GOLD, at: [x, y + h + 0.1, z] });
  for (const v of [0.45, 0.78]) k.box(0.26, 0.95, 0.1, { s: 'lamp', c: '#ffc77a', at: [x, y + h * v, z + r + 0.04] }, 0.01);
  frostRoof(k, x, y + h + 0.25, z, r + 0.2, roof, AZURE, 8);
}
function block(k: Kit, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, seed: number) {
  const rows = Math.max(1, Math.round((y1 - y0) / 0.95)), h = (y1 - y0) / rows, run = (a: number, b: number, put: (u: number, w: number, c: string, o: number, j: number) => void) => { for (let j = 0; j < rows; j++) { const n = Math.max(1, Math.round((b - a) / 1.7)), w = (b - a) / n; for (let i = 0; i < n + (j % 2); i++) { const l = Math.max(a, a + (i - (j % 2) / 2) * w), r = Math.min(b, a + (i + 1 - (j % 2) / 2) * w); put((l + r) / 2, r - l, WALLS[Math.floor(hash(i + seed * 5, j) * 4)], 0.06 * hash(i, j + seed), j); } } };
  run(x0, x1, (u, w, c, o, j) => k.box(w - 0.03, h - 0.03, 0.5, { s: 'stone', c, at: [u, y0 + (j + 0.5) * h, z1 - 0.25 + o] }, 0.04));
  for (const [x, i] of [[x0, 1], [x1, -1]]) run(z0, z1 - 0.5, (u, w, c, o, j) => k.box(0.5, h - 0.03, w - 0.03, { s: 'stone', c, at: [x + i * (0.25 - o), y0 + (j + 0.5) * h, u] }, 0.04));
  k.box(x1 - x0 + 0.3, 0.3, z1 - z0 + 0.3, { s: 'stone', c: WALLS[2], at: [(x0 + x1) / 2, y1, (z0 + z1) / 2] }, 0.05).box(x1 - x0 + 0.36, 0.1, 0.1, { s: 'bronze', c: GOLD, at: [(x0 + x1) / 2, y1 - 0.12, z1 + 0.18] }, 0.02);
}
/** The palace over the bell: three storeys with towers round them, and a crown of ice above. */
function palace(k: Kit) {
  const y = 4.1;
  block(k, -13, 13, y, y + 5.5, -56, -43, 1); block(k, -9, 9, y + 5.5, y + 10.5, -55, -45, 2); block(k, -5.4, 5.4, y + 10.5, y + 16, -54, -46.4, 3);
  for (const s of SIDES) {
    turret(k, s * 13, y, -43.4, 1.7, 8.2, 5 + s); turret(k, s * 13, y, -56, 1.7, 9.6, 8 + s); turret(k, s * 9, y + 5.5, -45, 1.35, 8, 11 + s); turret(k, s * 5.4, y + 10.5, -46.6, 1.1, 8.2, 14 + s); turret(k, s * 3, y, -42.6, 0.95, 7.4, 17 + s);
    for (let i = 0; i < 3; i++) { const x = s * (5.2 + i * 2.6); k.box(0.62, 2.3, 0.1, { s: 'lamp', c: '#ffc77a', at: [x, y + 2.8, -42.93] }, 0.02).box(0.9, 0.16, 0.24, { s: 'bronze', c: GOLD, at: [x, y + 4.1, -42.9] }, 0.03); }
    for (let i = 0; i < 2; i++) k.box(0.5, 2, 0.1, { s: 'lamp', c: '#ffc77a', at: [s * (3 + i * 2.6), y + 8, -44.9] }, 0.02);
    k.box(0.55, 2.4, 0.1, { s: 'lamp', c: '#ffc77a', at: [s * 1.7, y + 13.2, -46.3] }, 0.02);
  }
  // the doors
  k.box(3.4, 4.4, 0.3, { s: 'stone', c: '#d5e8f1', at: [0, y + 2.2, -42.95] }, 0.05).box(2.3, 3.5, 0.16, { s: 'wood', c: '#2c5f80', at: [0, y + 1.75, -42.76] }, 0.03).box(0.08, 3.5, 0.2, { s: 'bronze', c: GOLD, at: [0, y + 1.75, -42.74] }, 0.01);
  facet(k, [[-2, y + 4.4, -42.7], [2, y + 4.4, -42.7], [0, y + 6.8, -42.7]], [0, 0, 1], { s: 'stone', c: AZURE });
  // the crown
  crystal(k, 0, y + 15.5, -50.4, 2.5, 21, [0, 0], '#3f9fd6');
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 2 * PI + 0.3, r = 2.7 + 0.5 * hash(i, 1); crystal(k, Math.cos(a) * r, y + 15, -50.4 + Math.sin(a) * r * 0.85, 0.75 + 0.5 * hash(i, 2), 7 + 6.5 * hash(i, 3), [Math.cos(a) * 1.5, Math.sin(a) * 1.3], ['#4aa8da', '#7cc4e6', '#3a97cf'][i % 3], i); }
}
/** Loose floes in the bay, and a few bergs between them. */
function floes(k: Kit) {
  const y = -0.35;
  for (let i = 0; i < 230; i++) {
    const x = (hash(i, 1) - 0.5) * 200, far = hash(i, 2), z = iceFront(x) + 1 + 40 * far ** 1.3, r = 0.35 + 2.5 * hash(i, 3) ** 3 * (0.6 + far), n = 6 + Math.floor(hash(i, 4) * 4), h = 0.12 + 0.12 * r;
    const p = (j: number, v: number, q = 1): V3 => { const a = (j / n) * 2 * PI + i, w = r * (0.72 + 0.4 * hash(i * 11 + (j % n), 5)) * q; return [x + Math.cos(a) * w * 1.25, y + v, z + Math.sin(a) * w]; };
    facet(k, Array.from({ length: n }, (_, j) => p(j, h)), [0, 1, 0], { c: SNOW });
    for (let j = 0; j < n; j++) { const a = ((j + 0.5) / n) * 2 * PI + i; facet(k, [p(j, -0.5, 1.12), p(j + 1, -0.5, 1.12), p(j + 1, h), p(j, h)], [Math.cos(a), 0.1, Math.sin(a)], { s: 'rock', c: '#8ccbe4' }); }
  }
  for (const [x, z, r, i] of [[-42, 78, 4, 1], [27, 84, 5, 2], [62, 72, 3.4, 3], [-74, 88, 6, 4], [-14, 92, 3, 5]] as const) for (let j = 0; j < 4; j++) k.geo(new THREE.CylinderGeometry(r * 0.12, r * (0.9 - j * 0.12), r * (1.5 - j * 0.26), 6, 2), { s: 'rock', c: '#8ccbe4', at: [x + (j ? Math.cos(j * 2.1 + i) * r * 0.75 : 0), y + r * 0.4, z + (j ? Math.sin(j * 2.1 + i) * r * 0.7 : 0)], r: [0.08 * i - 0.2, i + j, 0.12 * (j - 1)] });
}
/** Broken ice along the edge of the shore. */
function edge(k: Kit) {
  for (let x = -96, i = 0; x < 96; i++) {
    const w = 0.9 + 1.7 * hash(i, 1), z = iceFront(x + w / 2), h = 0.1 + 0.8 * hash(i, 2) ** 2 * (Math.abs(x) < 4 ? 0.1 : 1), d = 1.2 + 1.4 * hash(i, 3);
    k.box(w + 0.1, h + 1.6, d, { s: 'rock', c: ['#6fb8d9', '#8ccbe4', '#aadcef'][i % 3], at: [x + w / 2, (h - 1.6) / 2, z - d * 0.35], r: [0.05 * (hash(i, 4) - 0.5), 0.5 * (hash(i, 5) - 0.5), 0.05 * (hash(i, 6) - 0.5)] }, 0.1); x += w;
  }
  // drifts and low ridges on the shore, off the road and clear of the camp
  for (let i = 0; i < 46; i++) { const s = i % 2 ? 1 : -1, x = s * (27 + 34 * hash(i, 11)), z = 6 + 40 * hash(i, 12), r = 0.5 + 1.5 * hash(i, 13) ** 2; if (into(x, z) > -3 || z > iceFront(x) - 3) continue; for (let j = 0; j < 3; j++) k.ball(r * (1 - j * 0.24), { s: 'rock', c: '#8ccbe4', at: [x + j * r * 0.95, r * 0.12, z + (hash(i, j) - 0.5) * r] }, 1, 0.55, i * 3 + j); }
}
/** The crossings: a kerb of ice on both sides and a lantern at every corner. */
function bridges(k: Kit) {
  const z0 = -14, z1 = -9.6;
  for (const [x0, x1] of [[-10.6, -8], [-2.6, 2.6], [8, 10.6]]) for (const x of [x0 + 0.16, x1 - 0.16]) {
    for (let i = 0; i < 4; i++) k.box(0.3, 0.42, (z1 - z0) / 4 - 0.03, { s: 'stone', c: WALLS[i % 4], at: [x, 0.2, z0 + ((i + 0.5) * (z1 - z0)) / 4] }, 0.05);
    for (const z of [z0, z1]) k.box(0.36, 1.15, 0.36, { s: 'stone', c: WALLS[2], at: [x, 0.57, z] }, 0.05).box(0.2, 0.28, 0.2, { s: 'lamp', c: '#ffc06a', at: [x, 1.3, z] }, 0.03).geo(new THREE.ConeGeometry(0.2, 0.24, 4), { s: 'bronze', c: GOLD, at: [x, 1.56, z] });
  }
}
function build(k: Kit, s: Scenario) {
  cliffs(k, s); palace(k); floes(k); edge(k); if (s.id === 'frost') bridges(k);
  homes(s).forEach((b, i) => frostHouse(k, b, i + 3));
  for (const i of SIDES) for (const [x, z, h] of [[29, -34, 9], [36, -14, 8]]) turret(k, i * x, street(s, i * x, z), z, 1.3, h, x + i);
  for (let i = 0; i < 90; i++) {
    const x = (hash(i, 21) - 0.5) * 88, z = -1 - 62 * hash(i, 22), h = 1.5 + 1.1 * hash(i, 23), y = s.yard;
    if (inRect(y, x, z, 0.8) || into(x, z) > -2.4 || solids.some((b) => inRect(b, x, z, 0.8)) || homes(s).some((b) => Math.abs(b.c[0] - x) < b.h[0] + 0.7 && Math.abs(b.c[2] - z) < b.h[2] + 0.7)) continue;
    frostTree(k, x, street(s, x, z), z, h, i);
  }
}
const solids: (Rect & { top: number })[] = [{ x0: -14.8, x1: 14.8, z0: -57.8, z1: -41.6, top: 12 }, { x0: -10.5, x1: 10.5, z0: -56, z1: -43.6, top: 20 }, { x0: -6.5, x1: 6.5, z0: -55, z1: -45, top: 34 }];
export const FROSTHARBOR: Place = {
  back: 0, side: 0, roll: 0, trees: { share: 0 }, solids, build,
  tones: { grass: '#e6eef4', dry: '#d5e2ec', dirt: '#cbdae5', path: '#5d7a94', rock: '#6fb8d9', warm: '#aadcef', mud: '#9ecbe0' },
};
