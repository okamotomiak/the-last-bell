// Where each campaign yard stands. The yard itself is the same strip of ground everywhere, so everything that tells one
// stop from the next is here: the shape and colour of the land around it, its light, its trees and what is built nearby.
// All of it lies outside the yard. Nothing here is solid, and nothing here reaches the simulation.
import * as THREE from 'three';
import { chapter } from '../../sim/campaign.ts';
import type { LongMap } from '../../sim/longMaps.ts';
import { inRect, type Box, type Rect, type Scenario, type V3 } from '../../sim/model.ts';
import { hash } from '../../sim/math.ts';
import { cone, courses, gable, glow, house, merlons, paved, pennant, slit } from './castle.ts';
import { FROSTHARBOR } from './glacier.ts';
import { LANTERN, NARROWS } from './oldcastles.ts';
import { COL, Kit } from './shapes.ts';

export interface Tones { grass: string; dry: string; dirt: string; path: string; rock: string; warm: string; mud: string }
export interface Light { top: string; mid: string; low: string; light: string; power: number; fill: string; amb: number; near: number; far: number; peak: string; snow: string }
export interface Place {
  /** How much of the usual cliff stands behind the bell and along the sides, 0 for open country. */
  back: number; side: number;
  /** How high the country rolls further out, in metres. */
  roll: number;
  tones?: Partial<Tones>;
  light?: Partial<Light>;
  /** A flat grey sky in the place's own colours instead of the picture of clouds. */
  overcast?: boolean;
  /** A river that crosses the yard goes on past both sides of it, between these depths. */
  river?: [z0: number, z1: number];
  /** The river runs shallow over stones wherever people can cross it, and winds once it is out of the yard. */
  ford?: true;
  /** Ground inside the yard that lies under a hand of water. */
  wade?: Rect[];
  /** Earth banks with stones along them, where there is no mason to cut a kerb. */
  wild?: boolean;
  trees?: { only?: 'broadleaf' | 'fir' | 'spruce'; tint?: 'autumn'; frost?: number; share?: number; near?: number };
  /** The colour of the high rocks in the yard, and whether turf grows on them. */
  crag?: { tint: string; turf?: boolean };
  /** Buildings: how high the camera has to stay over them, and where no tree or stone may stand. */
  solids: (Rect & { top: number })[];
  /** No raiders have pitched their tents in front of the yard: the dead do not. */
  quiet?: boolean;
  /** Which plants grow along the edges, how thickly, and in what colour. Tiles of verges.webp. */
  plants?: { mix: number[]; share?: number; tint?: number };
  /** Tall grass by the sea, where otherwise only sand would be. */
  meadow?: boolean;
  /** High cliffs in beds of darker and paler rock, wet where water runs down and mossy where it stays. */
  strata?: boolean;
  /** The colour of the tall grass. */
  blade?: number;
  /** Fires that burn out there. */
  fires?: [x: number, y: number, z: number, size: number][];
  /** Drawn with the detailed cottage model as soon as it has loaded. */
  homes?: Box[];
  build?: (k: Kit, s: Scenario) => void;
}

const SIDES = [-1, 1] as const, PI = Math.PI;
const GREY = ['#8b877c', '#7d7a71', '#979286', '#6f6c65'], WARM = ['#c2a67a', '#b3966b', '#cdb48b', '#a68a62'], OLD = ['#6d6a64', '#5d5b57', '#7b7770', '#524f4b'];
const SLATE = '#3d4c5e';
const pick = <A,>(a: readonly A[], i: number, j = 0) => a[Math.floor(hash(i, j + 3) * a.length)];
const box = (x: number, z: number, w: number, d: number, h: number, y = 0, roof?: string): Box => ({ c: [x, y + h / 2, z], h: [w / 2, h / 2, d / 2], ...(roof && { roof }) });
const foot = (b: Box, over = 0) => ({ x0: b.c[0] - b.h[0], x1: b.c[0] + b.h[0], z0: b.c[2] - b.h[2], z1: b.c[2] + b.h[2], top: b.c[1] + b.h[1] + over });

/** A plain block faced with cut stone. */
function block(k: Kit, b: Box, cols: readonly string[], seed: number, size = 1.15) {
  const [x, y, z] = b.c, [a, h, d] = b.h, y0 = y - h, c = [...cols];
  k.box(a * 2, h * 2, d * 2, { s: 'stone', c: '#4c4a45', at: b.c }, 0.01);
  courses(k, [x - a, y0, z + d], [1, 0], a * 2, h * 2, c, seed, size); courses(k, [x + a, y0, z - d], [-1, 0], a * 2, h * 2, c, seed + 1, size);
  courses(k, [x + a, y0, z + d], [0, -1], d * 2, h * 2, c, seed + 2, size); courses(k, [x - a, y0, z - d], [0, 1], d * 2, h * 2, c, seed + 3, size);
}
/** A round tower in courses, with battlements and a roof if it has one. */
function round(k: Kit, x: number, z: number, r: number, h: number, cols: readonly string[], seed: number, roof?: string, y = 0) {
  const n = 14, rows = Math.max(3, Math.round(h / 0.75)), p = (i: number, v: number, out = 0): number[] => { const a = (i / n) * PI * 2; return [x + Math.cos(a) * (r + out), y + v, z + Math.sin(a) * (r + out)]; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const a = i + (j % 2) * 0.5, u = (j * h) / rows, v = ((j + 1) * h) / rows, out = 0.05 * hash(i + seed, j), t = [p(a, u, out), p(a, v, out), p(a + 1, v, out), p(a, u, out), p(a + 1, v, out), p(a + 1, u, out)];
    k.raw(t, { s: 'stone', c: pick(cols, i + seed * 7, j) });
  }
  k.pole(r + 0.22, r + 0.22, 0.24, n, { s: 'stone', c: cols[0], at: [x, y + h, z] });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; k.box(0.62, 0.8, 0.36, { s: 'stone', c: pick(cols, i, seed), at: [x + Math.cos(a) * (r + 0.05), y + h + 0.5, z + Math.sin(a) * (r + 0.05)], r: [0, PI / 2 - a, 0] }, 0.03); }
  if (roof) cone(k, x, y + h + 0.75, z, r + 0.25, r * 2.3, roof, 14);
}
function windows(k: Kit, b: Box, seed: number, lit: number, w = 0.34, h = 0.8) {
  const n = Math.max(1, Math.round(b.h[0] / 1.1)), m = Math.max(1, Math.floor(b.h[1] / 1.5)), y0 = b.c[1] - b.h[1];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const x = b.c[0] - b.h[0] + ((i + 0.5) * 2 * b.h[0]) / n, y = y0 + ((j + 0.62) * 2 * b.h[1]) / m, z = b.c[2] + b.h[2] + 0.07;
    if (hash(seed + i * 3, j) < lit) glow(k, x, y, z, w, h, 0.07); else slit(k, x, y, z, 0, h);
  }
}
const cottage = (k: Kit, x: number, z: number, w: number, d: number, h: number, seed: number, lit: boolean, roof: string, y = 0) => house(k, box(x, z, w, d, h, y, roof), GREY, seed, lit);
/** A bare tree: a leaning trunk that forks and forks again. */
function bare(k: Kit, x: number, z: number, h: number, seed: number, c = '#2f2925', y = 0) {
  const limb = (a: V3, dir: V3, len: number, r: number, depth: number, id: number) => {
    const b: V3 = [a[0] + dir[0] * len, a[1] + dir[1] * len, a[2] + dir[2] * len]; k.bar(a, b, r, { s: 'bark', c }, depth > 1 ? 6 : 4);
    if (!depth) return;
    const n = depth > 1 ? 3 : 2; for (let i = 0; i < n; i++) { const t = (i / n) * PI * 2 + hash(id, i) * 2.2, s = 0.5 + 0.4 * hash(id, i + 5), d = new THREE.Vector3(dir[0] + Math.cos(t) * s, dir[1] * 0.9 + 0.25 * hash(id, i + 9), dir[2] + Math.sin(t) * s).normalize(); limb(b, [d.x, d.y, d.z], len * (0.62 + 0.2 * hash(id, i + 2)), r * 0.58, depth - 1, id * 3 + i + 1); }
  };
  limb([x, y - 0.1, z], [0.16 * (hash(seed, 1) - 0.5), 1, 0.16 * (hash(seed, 2) - 0.5)], h * 0.42, h * 0.032, 3, seed);
}
function fence(k: Kit, a: [number, number], b: [number, number], broken = 0, seed = 0) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.7)), at = (i: number): [number, number] => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
  for (let i = 0; i <= n; i++) { const [x, z] = at(i); if (hash(seed + i, 5) < broken * 0.5) continue; k.box(0.13, 1.15, 0.13, { s: 'wood', c: COL.dark, at: [x, 0.5, z], r: [0.12 * (hash(i, seed) - 0.5), 0, 0.16 * (hash(i, seed + 1) - 0.5)] }, 0.02); if (i < n) for (const y of [0.42, 0.84]) { const [u, v] = at(i + 1); if (hash(seed + i, y * 90) < broken) k.timber([x, y, z], [x + (u - x) * 0.7, 0.05, z + (v - z) * 0.7], 0.07, { s: 'wood', c: COL.dark }); else k.timber([x, y, z], [u, y, v], 0.07, { s: 'wood', c: COL.dark }); } }
}
/** Sharpened logs side by side. */
function stakes(k: Kit, a: [number, number], b: [number, number], h: number, seed: number) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 0.36);
  for (let i = 0; i <= n; i++) { const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n, t = h * (0.92 + 0.16 * hash(i, seed)), c = pick([COL.bark, COL.barkB, '#5f452f', '#6d5038'], i, seed); k.pole(0.16, 0.18, t, 6, { s: 'bark', c, at: [x, t / 2, z] }).geo(new THREE.ConeGeometry(0.16, 0.42, 6), { s: 'wood', c: COL.sawnB, at: [x, t + 0.2, z] }); }
}
/** A watchtower on four legs with a tent roof and the red banner over it. */
function watch(k: Kit, x: number, z: number, h: number, flag: string) {
  for (const i of SIDES) for (const j of SIDES) { k.timber([x + i * 1.05, 0, z + j * 1.05], [x + i * 0.9, h + 2, z + j * 0.9], 0.19, { s: 'wood', c: COL.dark }); k.timber([x + i, h * 0.15, z - j], [x + i * 0.95, h * 0.9, z + j], 0.1, { s: 'wood', c: COL.frame }); k.timber([x - j, h * 0.15, z + i], [x + j, h * 0.9, z + i * 0.95], 0.1, { s: 'wood', c: COL.frame }); }
  k.box(2.4, 0.16, 2.4, { s: 'wood', c: COL.sawnB, at: [x, h, z] }, 0.03); for (const i of SIDES) { k.box(2.4, 0.75, 0.09, { s: 'wood', c: COL.frame, at: [x, h + 0.5, z + i * 1.15] }, 0.02); k.box(0.09, 0.75, 2.4, { s: 'wood', c: COL.frame, at: [x + i * 1.15, h + 0.5, z] }, 0.02); }
  cone(k, x, h + 2, z, 1.7, 1.5, '#4a3a2d', 4); pennant(k, x, h + 3.2, z, 2.6, flag);
}
function tent(k: Kit, x: number, z: number, r: number, h: number, c: string, d: string) {
  for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2, b = ((i + 1) / 12) * PI * 2, p = (t: number, q: number, y: number) => [x + Math.cos(t) * r * q, y, z + Math.sin(t) * r * q], col = i % 2 ? c : d; k.raw([p(a, 1, 0), p(a, 0.94, h * 0.55), p(b, 0.94, h * 0.55), p(a, 1, 0), p(b, 0.94, h * 0.55), p(b, 1, 0)], { c: col }); k.raw([p(a, 1.06, h * 0.52), p(a, 0, h), p(b, 1.06, h * 0.52)], { c: col }); }
  k.pole(0.04, 0.05, 1.3, 5, { s: 'wood', c: COL.dark, at: [x, h + 0.5, z] });
}
/** What a fire leaves of a house: the chimney, a low wall and charred frames. */
function burnt(k: Kit, x: number, z: number, w: number, d: number, seed: number) {
  const soot = ['#4b4641', '#3d3935', '#59534c'], c = '#26211e'; block(k, box(x + w * 0.3, z - d * 0.3, 0.95, 0.85, 3.3 + hash(seed, 1)), soot, seed, 0.6);
  block(k, box(x, z - d / 2, w, 0.3, 0.55), soot, seed + 1, 0.6); block(k, box(x - w / 2, z, 0.3, d, 0.4), soot, seed + 2, 0.6);
  for (const i of SIDES) for (const j of SIDES) { const h = 1 + 2.1 * hash(seed + i, j + 4); k.box(0.2, h, 0.2, { s: 'wood', c, at: [x + (i * w) / 2, h / 2, z + (j * d) / 2], r: [0.05 * i, 0, 0.09 * (hash(seed, i + j + 8) - 0.5)] }, 0.03); }
  k.timber([x - w / 2, 2.1, z + d / 2], [x + w / 2, 1.4, z + d / 2], 0.17, { s: 'wood', c }).timber([x - w * 0.4, 0.1, z + d * 0.2], [x + w * 0.2, 1.9, z - d * 0.5], 0.17, { s: 'wood', c }).timber([x + w * 0.1, 0.1, z + d * 0.7], [x + w / 2, 1.6, z - d * 0.1], 0.14, { s: 'wood', c });
}
/** A long wall with battlements, looking towards +z. */
function rampart(k: Kit, b: Box, cols: readonly string[], seed: number) {
  block(k, b, cols, seed); paved(k, b, [...cols], seed); const top = b.c[1] + b.h[1], [x0, x1, z0, z1] = [b.c[0] - b.h[0], b.c[0] + b.h[0], b.c[2] - b.h[2], b.c[2] + b.h[2]], along = b.h[0] > b.h[2];
  if (along) merlons(k, x0, x1, z1 - 0.38, z1, top, [...cols], 0.72); else { const inner = b.c[0] < 0 ? x1 : x0; merlons(k, Math.min(inner, inner + Math.sign(b.c[0]) * 0.38), Math.max(inner, inner + Math.sign(b.c[0]) * 0.38), z0, z1, top, [...cols], 0.72); }
}
/** The bell tower of Kingsbell. Its hook has been empty for three hundred years. */
function belfry(k: Kit, x: number, z: number, w: number, h: number, cols: readonly string[], roof: string) {
  const b = box(x, z, w, w, h), y = h, o = w * 0.74, up = w * 0.95; block(k, b, cols, 31, 1.3); windows(k, box(x, z, w * 0.5, w, h * 0.9), 5, 0, 0.3, 1.4);
  for (const i of SIDES) for (const j of SIDES) { block(k, box(x + (i * w) / 2, z + (j * w) / 2, 1, 1, h * 0.72), cols, 40 + i + j * 3); block(k, box(x + i * o * 0.52, z + j * o * 0.52, w * 0.2, w * 0.2, up, y), cols, 50 + i + j * 3); }
  k.box(w + 0.7, 0.4, w + 0.7, { s: 'stone', c: cols[2], at: [x, y, z] }, 0.05).box(w + 0.3, 0.5, w + 0.3, { s: 'stone', c: cols[1], at: [x, y + up, z] }, 0.05);
  for (const i of SIDES) for (let j = 0; j < 6; j++) { const a = (PI * (j + 0.5)) / 6, r = o * 0.4; for (const q of [0, 1]) { const u = Math.cos(a) * r, at: V3 = q ? [x + i * o * 0.52, y + up - 0.95 + Math.sin(a) * 0.55, z + u] : [x + u, y + up - 0.95 + Math.sin(a) * 0.55, z + i * o * 0.52]; k.box(q ? 0.5 : 0.62, 0.62, q ? 0.62 : 0.5, { s: 'stone', c: pick(cols, j, i + 2), at }, 0.03); } }
  k.timber([x - o * 0.5, y + up - 0.35, z], [x + o * 0.5, y + up - 0.35, z], 0.3, { s: 'wood', c: COL.dark }).pole(0.05, 0.05, 0.7, 6, { s: 'iron', c: COL.iron, at: [x, y + up - 0.8, z] }).geo(new THREE.TorusGeometry(0.24, 0.06, 6, 12, PI * 1.45), { s: 'iron', c: COL.iron, at: [x, y + up - 1.35, z], r: [0, 0, PI * 0.95] });
  cone(k, x, y + up + 0.2, z, w * 0.74, w * 1.25, roof, 8);
}

/** Kingsbell from outside its wall, the way the films show it: towers with slate roofs, the town climbing behind and the keep over it all. */
function city(line: number, high: number, o: { lit: boolean; keep?: boolean; belfry?: boolean; flag: string }): Pick<Place, 'solids' | 'homes' | 'build'> {
  const walls = SIDES.map((i) => box(i * 24, line, 28, 1.9, high)), solids = walls.map((b) => foot(b, 1)), towers: [number, number][] = [];
  for (const i of SIDES) for (const x of [12.4, 20.4, 30.4]) { towers.push([i * x, line]); solids.push({ x0: i * x - 2.2, x1: i * x + 2.2, z0: line - 2.2, z1: line + 2.2, top: high + 7 }); }
  const homes: Box[] = []; for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { const n = r * 9 + i, x = (i - 4) * 6.6 + (r % 2) * 3.1 + (hash(n, 1) - 0.5) * 1.4, z = -14.6 - r * 5.6 - hash(n, 2) * 1.2; if (r > 1 && ((o.keep && Math.abs(x - 7) < 8) || (o.belfry && Math.abs(x + 6) < 6))) continue; homes.push(box(x, z, 3.3 + hash(n, 3) * 1.3, 3 + hash(n, 4), 2.9 + hash(n, 5) * 1.5 + r * 0.9, 0, pick([SLATE, '#5b4038', '#6f4a3a', '#4b5561'], n))); }
  solids.push(...homes.map((b) => foot(b, 2.6)));
  if (o.keep) solids.push({ x0: 1, x1: 13, z0: -40, z1: -28, top: 24 }); if (o.belfry) solids.push({ x0: -9.4, x1: -2.6, z0: -33.4, z1: -26.6, top: 26 });
  // the first row stands close enough to want the detailed model
  const front = homes.filter((b) => b.c[2] > -16.4), rest = homes.filter((b) => b.c[2] <= -16.4);
  return { solids, homes: front, build: (k) => {
    walls.forEach((b, i) => rampart(k, b, GREY, 60 + i * 9)); towers.forEach(([x, z], i) => { round(k, x, z, 2, high + 1.9, GREY, 80 + i, SLATE); if (i % 3 === 1) pennant(k, x, high + 6.6, z, 1.8, o.flag); if (o.lit) glow(k, x, high * 0.75, z + 2.06, 0.3, 0.8, 0.08); });
    rest.forEach((b, i) => house(k, b, GREY, 11 + i, o.lit)); if (o.lit) front.forEach((b, i) => hash(i, 44) > 0.25 && glow(k, b.c[0] + (hash(i, 45) - 0.5) * b.h[0], b.h[1] * 1.35, b.c[2] + b.h[2] + 0.09, 0.4, 0.55, 0.05));
    if (o.belfry) belfry(k, -6, -30, 5.4, 17, GREY, SLATE);
    if (o.keep) {
      const main = box(7, -34, 9, 8, 14); block(k, main, OLD, 21, 1.5); windows(k, box(7, -34, 8, 8, 8), 3, o.lit ? 0.35 : 0); merlons(k, 2.5, 11.5, -30.3, -30, 14, OLD, 0.9);
      for (const u of [-1.7, 0, 1.7]) { glow(k, 7 + u, 10.4, -29.9, 1.1, 2.4, 0.1); k.box(1.4, 0.16, 0.2, { s: 'stone', c: OLD[0], at: [7 + u, 9.1, -29.9] }, 0.02); }
      for (const i of SIDES) for (const z of [-30.4, -37.6]) round(k, 7 + i * 4.4, z, 1.5, 15.5 + (z < -33 ? 2.6 : 0), OLD, 90 + i, SLATE); const top = box(7, -35, 4.6, 4.6, 7, 14); block(k, top, OLD, 25, 1.4); cone(k, 7, 21, -35, 3.4, 6.2, SLATE, 8); windows(k, top, 8, o.lit ? 0.6 : 0);
    }
  } };
}

const scattered = (n: number, seed: number, x: [number, number], z: [number, number]) => Array.from({ length: n }, (_, i): [number, number] => [x[0] + hash(seed, i) * (x[1] - x[0]), z[0] + hash(seed + 1, i) * (z[1] - z[0])]);
/** The same points on both sides of the yard. */
const flanks = (n: number, seed: number, out: [number, number], z: [number, number]) => scattered(n, seed, out, z).map(([x, y], i): [number, number] => [i % 2 ? x : -x, y]);
const SNOW: Partial<Tones> = {};
const HAZE: Partial<Light> = { top: '#7f8b92', mid: '#aab2b4', low: '#c3c8c6', light: '#e3e1d6', power: 1.9, fill: '#c2c9cc', amb: 1.75, near: 20, far: 92, peak: '#8d9698', snow: '#aab1b1' };

/** A village: houses at these spots, as [x, z, width, depth, height]. */
const village = (at: [number, number, number, number, number][]) => {
  const homes = at.map(([x, z, w, d, h]) => box(x, z, w, d, h)); return { homes, solids: homes.map((b) => foot(b, 1.6)) };
};
const millford = village([[-11.5, -13.8, 4, 3.4, 2.7], [-5.2, -14.6, 3.6, 3.2, 2.5], [1.6, -13.9, 4.2, 3.4, 2.6], [8.6, -14.8, 3.6, 3.3, 2.8], [14.8, -11, 3.6, 3.6, 2.6], [-2, -20.5, 3.8, 3.2, 2.6], [5.6, -20.8, 3.4, 3.4, 2.5], [-16.4, -8.2, 3.6, 3.4, 2.5], [15.6, -3.6, 3.6, 3.2, 2.6]]);
const farms = village([[-14.6, -14.6, 4, 3.4, 2.4], [13.6, -16.2, 4.4, 3.4, 2.5]]);
/** Three terraces up the cliff at Stair Village: [x, y, z, how long]. */
const DECKS = [[-9.5, 3.4, -11.6, 11], [5.6, 3.9, -11.6, 10], [-3.2, 7.3, -12.5, 12], [10.5, 7.9, -12.7, 9], [1.8, 11.2, -13.6, 10]] as const;
/** Strips of field on both sides of the road: x, z and a number that says how the fire has left it. */
const wheat = () => SIDES.flatMap((i) => Array.from({ length: 28 }, (_, n): [number, number, number] => [i * (13.8 + (n % 4) * 3.7), -12 + Math.floor(n / 4) * 3.6 + 1.2 * hash(n, i + 2), hash(n * 3, i + 6)]));
const CHIMNEYS: [number, number, number, number][] = [[-14.4, 1.2, 4, 3.6], [14.6, 0.4, 4, 3.8], [-8.4, -14, 4.2, 3.6], [3.4, -15.2, 4, 3.4], [13.4, -13.4, 3.8, 3.6], [-16.2, 9.4, 3.8, 3.4], [16.4, 10.2, 4, 3.6]];
const RUINS: Box[] = [box(-13.8, 1.8, 2.4, 1.3, 2.1), box(-15.9, 2, 1.5, 1.2, 1.1), box(13.4, 6.6, 1.7, 1.3, 2.6), box(15.4, 6.4, 2.2, 1.2, 1.2), box(-6.6, -14.4, 2.6, 1.3, 1.9), box(-4.2, -14.2, 1.8, 1.2, 0.9), box(9.8, -13.2, 1.5, 1.4, 2.4), box(14.4, -5.6, 2.6, 1.3, 1.3)];
const WATCH: [number, number, number][] = [[-12.6, -12.4, 5], [4.2, -14.2, 5.6], [13.2, -11.6, 5]];

const PLACES: Record<number, Place> = {
  // Kingsbell at nightfall: the wall road runs along the foot of the city.
  1: { plants: { mix: [12, 15, 8, 14] }, back: 0, side: 0, roll: 3, ...city(-1.4, 5, { lit: true, keep: true, flag: COL.verd }), tones: { grass: '#5d6c48', dry: '#77734b' }, light: { top: '#141d38', mid: '#4a4a6c', low: '#a86f55', light: '#e08d62', power: 2.2, fill: '#7f8fc0', amb: 1.2, near: 30, far: 170 }, crag: { tint: '#c2b9a6', turf: true } },
  // Millford in the morning mist, with the river running on past both towers.
  2: { back: 0, side: 0, roll: 6, river: [0.4, 4.6], wild: true, ...millford, build: (k) => { fence(k, [11.4, -7], [11.4, -1.6]); fence(k, [-12, -5.6], [-12, -1.4]); for (const [x, z] of flanks(8, 5, [12, 30], [7, 20])) k.pole(0.42, 0.7, 1.5, 9, { s: 'thatch', c: '#b8974f', at: [x, 0.7, z] }).geo(new THREE.ConeGeometry(0.72, 0.8, 9), { s: 'thatch', c: '#a58542', at: [x, 1.8, z] }); }, tones: { grass: '#6c7f4c', dry: '#8d8f59' }, light: { near: 22, far: 120, mid: '#d8c6b4', low: '#efdcbd', top: '#7f97b0' }, crag: { tint: '#cfc5b2', turf: true } },
  // The wheat is on fire as far as anybody can see.
  3: {
    overcast: true, back: 0, side: 0, roll: 5, ...farms, trees: { only: 'broadleaf', share: 0.35 }, tones: { grass: '#a08a45', dry: '#b99b4c', dirt: '#7c5b3a', path: '#96724a' },
    light: { top: '#4a3a3c', mid: '#a2653f', low: '#e39a52', light: '#ff9a55', power: 2.9, fill: '#b89a86', amb: 1.25, near: 24, far: 125, peak: '#6a4a3f', snow: '#8a5b45' }, crag: { tint: '#b8a184' },
    fires: [...flanks(14, 31, [13, 30], [-14, 16]), ...scattered(8, 41, [-26, 26], [-30, -15])].map(([x, z], i) => [x, 0.2, z, 1.6 + 1.5 * hash(i, 77)]),
    build: (k) => {
      fence(k, [-12, -8], [-12, 7], 0.2, 3); fence(k, [12.2, -6], [12.2, 9], 0.3, 9);
      // black stretches where the fire has already been; the standing wheat is planted by wheatField()
      for (const [x, z, c] of wheat()) if (c < 0.36) k.geo(new THREE.CircleGeometry(1.9, 11).rotateX(-PI / 2), { c: '#2a1d15', at: [x, 0.03, z], r: [0, c * 9, 0], k: [1, 1, 0.8] });
    },
  },
  // Grey water, a shallow place to cross, and the far bank red with banners.
  4: { overcast: true, plants: { mix: [7, 11, 15, 12, 14] }, back: 0, side: 0, roll: 7, river: [1.6, 4.6], wild: true, wade: [{ x0: -3, x1: 3, z0: 1.6, z1: 4.6 }, { x0: -10, x1: -6.5, z0: 1.6, z1: 4.6 }], solids: [], trees: { tint: 'autumn', share: 0.9 }, tones: { grass: '#66724a', dry: '#83794b', dirt: '#7d7058' }, light: { top: '#5f6d76', mid: '#96a1a2', low: '#b9bdb4', light: '#dfe0d6', power: 2, amb: 1.6, near: 22, far: 105, peak: '#75838a', snow: '#a3aeb1' }, crag: { tint: '#bfbaac', turf: true }, build: (k) => { for (const [x, z] of flanks(10, 61, [11.5, 24], [5.2, 7])) k.ball(0.35 + 0.4 * hash(x, 1), { s: 'rock', c: '#77756d', at: [x, 0.1, z] }, 1, 0.4, x); } },
  // Hearth Abbey among its autumn trees.
  5: {
    back: 0, side: 0, roll: 6, trees: { only: 'broadleaf', tint: 'autumn', share: 1 }, tones: { grass: '#7d8a4f', dry: '#a59a5c' }, crag: { tint: '#dccba6', turf: true }, light: { near: 34, far: 190, light: '#ffe0b0' },
    solids: [{ x0: -13, x1: 1, z0: -21, z1: -14, top: 8.6 }, { x0: 1, x1: 5.4, z0: -19.8, z1: -15.2, top: 15 }, { x0: -24, x1: 24, z0: -12.6, z1: -12, top: 1.6 }, { x0: 9, x1: 14, z0: -20, z1: -16, top: 5 }],
    build: (k) => {
      // the chapel on the rock, under the roofs that column.ts puts on it
      block(k, box(7.24, -3.42, 3.37, 4.46, 2.3, 1.09), WARM, 3, 0.8); block(k, box(5.62, -1.61, 1.28, 1.36, 3.78, 1.04), WARM, 7, 0.7);
      const nave = box(-6, -17.6, 14, 6, 5.4); block(k, nave, WARM, 5, 0.8); gable(k, -6, 5.4, -17.6, 14, 6, 3.6, SLATE, true, 5); for (let i = 0; i < 5; i++) { const x = -11.4 + i * 2.7; slit(k, x, 3, -14.5, 0, 2); k.box(0.55, 4.6, 0.7, { s: 'stone', c: WARM[1], at: [x + 1.35, 2.3, -14.4] }, 0.05); }
      const t = box(3.2, -17.5, 4, 4, 10); block(k, t, WARM, 9, 0.8); for (const u of [-0.8, 0.8]) slit(k, 3.2 + u, 8.6, -15.45, 0, 1.6); merlons(k, 1.2, 5.2, -15.8, -15.45, 10, WARM, 0.4); cone(k, 3.2, 10.3, -17.5, 2.9, 5.2, SLATE, 4);
      cottage(k, 11.4, -18, 4.4, 3.6, 2.6, 4, false, '#6f4a3a'); for (const i of SIDES) { block(k, box(i * 14.6, -12.3, 17, 0.55, 1.4), WARM, 13 + i, 0.8); round(k, i * 5.6, -12.3, 0.6, 2, WARM, 15 + i); }
    },
  },
  // Dark forest under snow, and the stones of the old kings beside the road.
  6: {
    plants: { mix: [11, 11, 14, 8], share: 0.3, tint: 0xc9d2da }, blade: 0x9a8f6c, back: 0.22, side: 0.3, roll: 7, tones: SNOW, trees: { only: 'fir', frost: 0.35, share: 2, near: 1 }, crag: { tint: '#b4bac4' }, light: { near: 20, far: 84, top: '#0a1326', mid: '#1a2b49', low: '#2b4163', light: '#a5bdf0', power: 1.7, fill: '#6684ba' }, solids: [{ x0: -5, x1: 5, z0: -14, z1: -10.4, top: 2.2 }],
    fires: [[-3.6, 1.9, -11.4, 0.5], [3.6, 1.9, -11.4, 0.5], [-11.4, 1.9, 5, 0.5], [11.4, 1.9, 6.4, 0.5]],
    build: (k) => { for (const [x, z] of [[-3.6, -11.4], [3.6, -11.4], [-11.4, 5], [11.4, 6.4]]) k.pole(0.045, 0.06, 1.8, 6, { s: 'wood', c: COL.dark, at: [x, 0.9, z] }).pole(0.13, 0.07, 0.22, 7, { s: 'iron', c: COL.iron, at: [x, 1.8, z] }); for (const [i, [x, z]] of ([[-1.6, -12.2], [1.4, -12.6], [-12.6, 7.4], [12.8, 3.6], [-12.4, 2.2]] as const).entries()) k.ball(1, { s: 'rock', c: '#676a70', at: [x, 0.75, z], r: [0, i * 1.3, 0.05 * (i % 3)], k: [0.55, 1.15 + 0.2 * (i % 2), 0.26] }, 2, 0.12, i); },
  },
  // Terraces, stairs and bells, all the way up the cliff.
  7: {
    plants: { mix: [11, 11, 14, 8], share: 0.3, tint: 0xc9d2da }, blade: 0x9a8f6c, back: 2, side: 0.8, roll: 9, trees: { only: 'spruce', frost: 0.85, share: 1 }, crag: { tint: '#aeb3bb' }, light: { top: '#5f86b2', mid: '#a9bccb', low: '#d9dcdc', light: '#ffe9cf', power: 3, near: 36, far: 200 },
    solids: DECKS.map(([x, y, z, w]) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - 2, z1: z + 1.6, top: y + 4 })),
    build: (k) => {
      for (const [n, [x, y, z, w]] of DECKS.entries()) {
        k.box(w, 0.2, 3, { s: 'wood', c: COL.sawnB, at: [x, y, z] }, 0.03).box(w + 0.1, 0.1, 0.5, { c: '#e6edf2', at: [x, y + 0.14, z - 1.1] }, 0.05);
        for (let i = 0; i <= 4; i++) { const u = x - w / 2 + 0.25 + (i * (w - 0.5)) / 4; k.timber([u, y - 0.1, z + 1.3], [u, y - 2.6, z - 1.6], 0.17, { s: 'wood', c: COL.dark }); if (n < 2) k.timber([u, 0, z + 1.35], [u, y, z + 1.35], 0.2, { s: 'wood', c: COL.dark }); }
        for (let i = 0; i <= w / 1.25; i++) k.box(0.09, 0.8, 0.09, { s: 'wood', c: COL.dark, at: [x - w / 2 + 0.05 + (i * (w - 0.1)) / Math.floor(w / 1.25), y + 0.45, z + 1.42] }, 0.01); k.timber([x - w / 2, y + 0.85, z + 1.42], [x + w / 2, y + 0.85, z + 1.42], 0.08, { s: 'wood', c: COL.dark });
        for (const [i, u] of [-0.3, 0.12].entries()) { const hx = x + u * w, h = 1.9; cottage(k, hx, z - 0.35, 2.5, 1.9, h, 3 + n * 2 + i, true, '#e4eaee', y + 0.1); }
        const p = x + w * 0.38; if (n !== 3) { for (const s of SIDES) k.timber([p + s * 0.5, y, z + 0.7], [p + s * 0.42, y + 2, z + 0.7], 0.12, { s: 'wood', c: COL.dark }); k.timber([p - 0.6, y + 2, z + 0.7], [p + 0.6, y + 2, z + 0.7], 0.13, { s: 'wood', c: COL.dark }).pole(0.12, 0.3, 0.46, 9, { s: 'bronze', c: COL.bronze, at: [p, y + 1.62, z + 0.7] }); }
      }
      const flight = (a: V3, b: V3) => { const n = Math.round(Math.abs(b[1] - a[1]) / 0.3); for (const o of [-0.5, 0.5]) k.timber([a[0], a[1], a[2] + o], [b[0], b[1], b[2] + o], 0.13, { s: 'wood', c: COL.dark }); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.box(0.34, 0.07, 1, { s: 'wood', c: COL.sawn, at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] }, 0.01); } };
      flight([1.2, 0, -10.6], [-4.2, 3.4, -10.6]); flight([-10.4, 3.5, -10.7], [-7.4, 7.3, -11.1]); flight([9.4, 3.9, -10.7], [7, 7.9, -11.3]); flight([0.4, 7.3, -11.4], [-2.8, 11.2, -12.2]);
    },
  },
  // Rain on a moor that swallowed a city: a few cut blocks, bare trees and black pools.
  8: {
    overcast: true, plants: { mix: [7, 11, 12, 11, 15], tint: 0xa8ab92 }, blade: 0x6d6a42, back: 0, side: 0, roll: 2.4, wild: true, trees: { share: 0.16 }, tones: { grass: '#59603f', dry: '#7a724e', dirt: '#61554a', path: '#6e6150', mud: '#3a332a' }, light: { amb: 1.95, fill: '#b4c0be', top: '#4f5b62', mid: '#7c8886', low: '#939c97', near: 16, far: 70, light: '#cfd6d4', peak: '#6a7679', snow: '#7f8b8b' }, crag: { tint: '#aaa79b' },
    solids: RUINS.map((b) => foot(b)),
    build: (k) => {
      RUINS.forEach((b, i) => k.box(b.h[0] * 2, b.h[1] * 2, b.h[2] * 2, { s: 'stone', c: pick(OLD, i), at: [b.c[0], b.c[1] - 0.25, b.c[2]], r: [0.07 * (i % 3), hash(i, 8) - 0.5, 0.16 * (hash(i, 9) - 0.5)] }, 0.07));
      for (const [i, [x, z]] of [...flanks(12, 21, [11.6, 27], [-9, 14]), ...scattered(6, 23, [-20, 20], [-26, -14])].entries()) bare(k, x, z, 3.6 + 2 * hash(i, 5), 100 + i, '#3a322b');
      // the log road the column came in on, sinking behind the bell
      for (let i = 0; i < 26; i++) k.pole(0.14, 0.15, 2.5, 7, { s: 'bark', c: pick([COL.bark, '#4a392a', '#5b4633'], i), at: [11.2 + i * 0.5, 0.05, -8.8 + 0.05 * i], r: [PI / 2 + 0.05 * (hash(i, 2) - 0.5), 0, 0.12 * (hash(i, 3) - 0.5)] });
    },
  },
  // The gorge under the bridge, white on both sides.
  9: { plants: { mix: [11, 11, 14, 8], share: 0.3, tint: 0xc9d2da }, blade: 0x9a8f6c, back: 0.9, side: 1.2, roll: 10, river: [3.15, 6.9], trees: { frost: 0.3, share: 1.3 }, crag: { tint: '#b6bcc4' }, light: { top: '#6b7f92', mid: '#a3aeb6', low: '#c6c8c6', light: '#f3dcc4', power: 2.3, fill: '#b4c3d4', amb: 1.4, near: 26, far: 120, peak: '#8694a0', snow: '#dfe6ea' }, solids: [], fires: SIDES.flatMap((i) => [3.1, 6.9].map((z): [number, number, number, number] => [i * 2.62, 1.75, z, 0.7])), build: (k) => { for (const i of SIDES) { block(k, box(i * 2.62, 5, 0.42, 3.6, 0.72, 0.02), OLD, 20 + i, 0.8); k.box(0.52, 0.09, 3.7, { c: '#e6edf2', at: [i * 2.62, 0.78, 5] }, 0.04); for (const z of [3.1, 6.9]) { block(k, box(i * 2.62, z, 0.8, 0.8, 1.35), OLD, 30 + i, 0.8); k.box(0.95, 0.12, 0.95, { s: 'stone', c: OLD[2], at: [i * 2.62, 1.4, z] }, 0.03).pole(0.4, 0.2, 0.26, 10, { s: 'iron', c: COL.iron, at: [i * 2.62, 1.58, z] }); } } for (const i of SIDES) for (const z of [2.2, 7.9]) { /* the ends of the parapets carry on along the edge of the gorge */ block(k, box(i * 15.6, z, 10.6, 0.6, 0.9), OLD, 4 + i + Math.round(z)); k.box(10.8, 0.1, 0.7, { c: '#e6edf2', at: [i * 15.6, 0.95, z] }, 0.04); } } },
  // Everything here has already burnt.
  10: {
    quiet: true, overcast: true, plants: { mix: [11, 11, 14], share: 0.55, tint: 0x99907f }, blade: 0x6f675a, back: 0, side: 0, roll: 3, trees: { share: 0 }, tones: { grass: '#5f5c52', dry: '#6f6959', dirt: '#4a443d', path: '#5f574c', mud: '#3d3833' }, light: HAZE, crag: { tint: '#8f8a80' },
    solids: CHIMNEYS.map(([x, z, w, d]) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, top: 4.4 })), fires: [[-14, 0.1, 1.6, 0.35], [3.8, 0.1, -15, 0.35]],
    build: (k) => { CHIMNEYS.forEach(([x, z, w, d], i) => burnt(k, x, z, w, d, 40 + i * 5)); for (const [i, [x, z]] of [...flanks(12, 71, [11.8, 28], [-10, 16]), ...scattered(6, 73, [-22, 22], [-28, -18])].entries()) bare(k, x, z, 4 + 2 * hash(i, 5), 200 + i, '#241f1c'); fence(k, [-11.6, 3.6], [-11.6, 11], 0.4, 2); fence(k, [11.6, 4], [11.6, 12], 0.4, 7); fence(k, [-6, -11.6], [9, -11.6], 0.35, 5); },
  },
  // Varen's camp: his palisade runs all the way round behind you.
  11: {
    quiet: true, plants: { mix: [8, 12, 14, 11] }, back: 0, side: 0, roll: 4, trees: { share: 0.5 }, tones: { grass: '#5f6141', dry: '#77694a', dirt: '#7b5d43', path: '#8b6a4c' }, light: { top: '#2a3157', mid: '#8a5563', low: '#f0a464', power: 2.8, near: 28, far: 150 }, crag: { tint: '#bba587', turf: true },
    solids: [...WATCH.map(([x, z, h]) => ({ x0: x - 1.4, x1: x + 1.4, z0: z - 1.4, z1: z + 1.4, top: h + 4 })), { x0: -18, x1: 18, z0: -17.4, z1: -16.8, top: 3 }, { x0: -11.8, x1: -11.2, z0: -6.4, z1: 1.4, top: 3 }, { x0: 11.2, x1: 11.8, z0: -6.4, z1: 1.4, top: 3 }, { x0: -8, x1: -2, z0: -15.6, z1: -11, top: 4 }, { x0: 7, x1: 11, z0: -15.6, z1: -12, top: 4 }],
    fires: [[-0.6, 0.15, -12.4, 0.8], [-11.5, 2.7, 1.3, 0.4], [11.5, 2.7, 1.3, 0.4]],
    build: (k) => { stakes(k, [-18, -17], [18, -17], 2.5, 3); for (const i of SIDES) { stakes(k, [i * 11.5, -6.2], [i * 11.5, 1.2], 2.3, 5 + i); stakes(k, [i * 11.5, 1.2], [i * 21, 3.4], 2.3, 8 + i); } WATCH.forEach(([x, z, h]) => watch(k, x, z, h, '#a02a22')); tent(k, -5, -13.4, 2.1, 3.5, '#8f2f28', '#6d221e'); tent(k, 9, -13.8, 1.6, 2.8, '#d3c4a2', '#a9322a'); tent(k, 17, -8, 1.7, 2.8, '#8f2f28', '#cdbd9b'); tent(k, -17, -9, 1.7, 2.8, '#d3c4a2', '#8f2f28'); },
  },
  // Kingsbell again, by a grey dawn and with no bell in its tower.
  12: { quiet: true, plants: { mix: [12, 15, 11, 14], share: 0.7 }, back: 0, side: 0, roll: 3, ...city(-1.5, 5.4, { lit: false, belfry: true, flag: '#8b2a24' }), trees: { share: 0.3 }, tones: { grass: '#606849', dry: '#77724f', dirt: '#6e6353', path: '#837663' }, light: { ...HAZE, top: '#8291a0', mid: '#b7bdbf', low: '#dcd6c6', light: '#f0e2c6', power: 2.4, near: 26, far: 120 }, crag: { tint: '#b3aea4' } },
  // The court at the foot of the old bell tower.
  13: {
    quiet: true, plants: { mix: [12, 11, 14], share: 0.35, tint: 0x9aa392 }, blade: 0x565c45, back: 0, side: 0, roll: 3, trees: { share: 0 }, tones: { grass: '#4f5348', dry: '#5c5a4e', dirt: '#5d584f', path: '#6b655a', mud: '#3f3b35' }, crag: { tint: '#9c9a94' }, light: { fill: '#6c8cb8', amb: 1.25, near: 26, far: 110 },
    solids: [{ x0: -5, x1: 5, z0: -24, z1: -12.6, top: 30 }, ...SIDES.flatMap((i) => [{ x0: i * 12.6 - 1, x1: i * 12.6 + 1, z0: -14, z1: 12, top: 6.4 }, { x0: i * 13 - 7, x1: i * 13 + 7, z0: -15, z1: -13, top: 6.4 }, { x0: i * 12.6 - 2.3, x1: i * 12.6 + 2.3, z0: 9.8, z1: 14.4, top: 13 }, { x0: i * 19 - 3, x1: i * 19 + 3, z0: -8, z1: 12, top: 8 }])],
    fires: [[-3.4, 2.7, -12.3, 0.5], [3.4, 2.7, -12.3, 0.5], [-11.4, 2.7, -5, 0.45], [11.4, 2.7, -5, 0.45], [-11.4, 2.7, 5, 0.45], [11.4, 2.7, 5, 0.45]],
    build: (k) => {
      belfry(k, 0, -18.4, 9, 20, OLD, '#2b3542');
      // the door to the stair, open on the dark
      k.box(2.6, 3.4, 0.2, { c: '#0b0d10', at: [0, 1.7, -13.78] }, 0.01); for (let i = 0; i < 9; i++) { const a = (PI * (i + 0.5)) / 9; k.box(0.66, 0.5, 0.5, { s: 'stone', c: pick(OLD, i, 4), at: [Math.cos(a) * 1.6, 3.1 + Math.sin(a) * 1.35, -13.7], r: [0, 0, a - PI / 2] }, 0.04); } for (let i = 0; i < 4; i++) k.box(4.6 - i * 0.3, 0.24, 0.5, { s: 'stone', c: pick(OLD, i, 7), at: [0, 0.1 + i * 0.22, -11.9 - i * 0.44] }, 0.03);
      for (const i of SIDES) {
        block(k, box(i * 8.1, -1.72, 3.55, 3.34, 4.56), OLD, 64 + i);
        rampart(k, box(i * 12.6, -1, 1.8, 26, 5.4), OLD, 70 + i); rampart(k, box(i * 13, -14, 14, 1.8, 5.4), OLD, 75 + i); round(k, i * 12.6, 12, 2.1, 7.4, OLD, 85 + i, '#2b3542');
        for (const [n, z] of [-6, 0, 6].entries()) house(k, box(i * 19, z, 4.2, 4, 4 + hash(n, i + 2), 0, pick(['#39424d', '#4a3834'], n, i)), OLD, 30 + n + i, true);
        for (const z of [-5, 5]) k.pole(0.12, 0.06, 0.26, 7, { s: 'iron', c: COL.iron, at: [i * 11.45, 2.5, z] });
      }
    },
  },
};

/** Stumps of the keep's other towers, outside the yard. */
const KEEP = [[-21.6, 6.4, 3.4, 3.4, 5.4], [21.6, 6.4, 3.4, 3.4, 3.2], [-9.5, -18.6, 8, 2.2, 3.4], [6, -18.6, 6, 2.2, 2.4], [13, -18.4, 3, 3, 6.2]].map(([x, z, w, d, h]) => box(x, z, w, d, h));
/** A piece of wall that came down from the top, step by step, with its stones round the foot. */
function stump(k: Kit, b: Box, seed: number) {
  const n = Math.max(3, Math.round((2 * b.h[0]) / 1.2)), w = (2 * b.h[0]) / n, x0 = b.c[0] - b.h[0], cols = ['#a39b86', '#928b79', '#b0a892', '#857f70'];
  for (let i = 0; i < n; i++) block(k, box(x0 + (i + 0.5) * w, b.c[2], w, 2 * b.h[2], 2 * b.h[1] * (0.42 + 0.58 * hash(i, seed))), cols, seed + i * 5, 0.8);
  for (let i = 0; i < 9; i++) { const s = 0.3 + 0.35 * hash(i, seed + 1); k.box(s * 1.5, s, s, { s: 'stone', c: pick(cols, i, seed), at: [x0 + 2 * b.h[0] * hash(i, seed + 2), s * 0.35, b.c[2] + b.h[2] + 0.3 + 1.1 * hash(i, seed + 3)], r: [0.3 * hash(i, 4), 3 * hash(i, 5), 0.3 * hash(i, 6)] }, 0.04); }
}
/** The grounds of the Long Siege that do not look like the usual gorge. */
const LONG_PLACES: Partial<Record<LongMap, Place>> = {
  ford: { back: 0.25, side: 0.15, roll: 7, river: [9.5, 12.5], ford: true, wild: true, trees: { only: 'broadleaf', tint: 'autumn', share: 1.3 }, blade: 0xb8a04e, plants: { mix: [7, 12, 15, 11] },
    tones: { grass: '#8a8347', dry: '#b09a52', dirt: '#96794f', path: '#b89a6a' }, light: { low: '#ecdcb8', light: '#ffdfae', power: 3.6 }, solids: [] },
  keep: { back: 0.5, side: 0.35, roll: 9, blade: 0x6f7a48, tones: { grass: '#5f6f48', dry: '#7b7650', dirt: '#857762', path: '#998a74' }, light: { mid: '#b3c1c9', low: '#d8d9d2', light: '#fff0dc', power: 3 }, solids: KEEP.map((b) => foot(b, 1)),
    build: (k) => { for (const [i, b] of KEEP.entries()) stump(k, b, 90 + i); } },
};
/** The Ford of Survival: the usual yard between its rocks, which open where the river comes through. */
const FORD: Place = { back: 1, side: 0.8, roll: 5, river: [9, 12], ford: true, wild: true, solids: [] };
export function placeOf(s: Scenario): Place | undefined {
  if (s.land === 'ice') return FROSTHARBOR;
  if (s.land === 'gorge') return NARROWS;
  if (s.longMap || s.id === 'long') return LONG_PLACES[s.longMap ?? s.village?.map ?? 'pass'];
  if (s.land === 'sea') return LANTERN;
  return s.ground === 'ford' ? FORD : PLACES[chapter(s.campaignSite ?? s.id)];
}
/** How far a river with fords strays to either side of its straight bed outside the yard. */
export const WINDS = 1.8;
/** The dry stretches of the river bed inside the yard, where people cross. */
export function crossings(s: Scenario): Rect[] {
  const p = placeOf(s), y = s.yard, out: Rect[] = []; if (!p?.ford) return out;
  let x = y.x0; for (const m of [...s.moats!].sort((a, b) => a.x0 - b.x0)) { if (m.x0 > x) out.push({ x0: x, x1: m.x0, z0: p.river![0], z1: p.river![1] }); x = Math.max(x, m.x1); }
  if (x < y.x1) out.push({ x0: x, x1: y.x1, z0: p.river![0], z1: p.river![1] });
  return out;
}
/** The yard with its river running on past both edges. Only for drawing. */
export function beyond(s: Scenario): Scenario {
  const r = placeOf(s)?.river, y = s.yard; if (!r) return s;
  if (placeOf(s)!.ford) return { ...s, moats: [{ x0: y.x0 - 52, x1: y.x0, z0: r[0] - WINDS, z1: r[1] + WINDS }, { x0: y.x0, x1: y.x1, z0: r[0], z1: r[1] }, { x0: y.x1, x1: y.x1 + 52, z0: r[0] - WINDS, z1: r[1] + WINDS }] };
  const moats = s.moats!.map((m) => ({ ...m })); for (const i of SIDES) { const at = i < 0 ? y.x0 : y.x1, end = at + i * 52, m = moats.find((q) => (i < 0 ? q.x0 : q.x1) === at && q.z0 === r[0] && q.z1 === r[1]); if (m) { if (i < 0) m.x0 = end; else m.x1 = end; } else moats.push({ x0: Math.min(at, end), x1: Math.max(at, end), z0: r[0], z1: r[1] }); }
  return { ...s, moats };
}
/** Nothing may grow here: a building, or the river. */
export function taken(s: Scenario, x: number, z: number, pad = 0) {
  const p = placeOf(s); if (p?.ford && (x < s.yard.x0 || x > s.yard.x1)) pad += WINDS; return !!p && (p.solids.some((r) => inRect(r, x, z, pad)) || (!!p.river && z > p.river[0] - pad && z < p.river[1] + pad));
}
/** The top of whatever building stands here, for the camera. */
export function roofAt(s: Scenario, x: number, z: number) { let top = 0; for (const r of placeOf(s)?.solids ?? []) if (r.top > top && inRect(r, x, z, 0.4)) top = r.top; return top; }

/** Autumn on the leaves, snow on the boughs. Works on what woodland() has just added to the group. */
export function dressTrees(parent: THREE.Object3D, trees: NonNullable<Place['trees']>) {
  const c = new THREE.Color(), m = new THREE.Matrix4(), done = new Set<THREE.Material>(), autumn = trees.tint === 'autumn';
  for (const o of parent.children) if (o instanceof THREE.InstancedMesh && /^Edrun (fir|spruce|broadleaf)$/.test(o.name)) {
    if (autumn && o.name.endsWith('leaf')) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); const f = hash(Math.round(m.elements[12] * 3), Math.round(m.elements[14] * 3)); o.setColorAt(i, c.setRGB(1.7 + 2.1 * f * f, 1.2 - 0.42 * f, 0.55 - 0.3 * f)); } o.instanceColor!.needsUpdate = true; }
    const mat = o.material as THREE.Material; if (!done.has(mat) && (autumn || trees.frost)) { done.add(mat); finish(mat, trees.frost ?? 0, autumn); }
  }
}
function finish(mat: THREE.Material, frost: number, autumn: boolean) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey(); mat.customProgramCacheKey = () => `${key}-dressed-${frost}-${autumn}`;
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer);
    // the bark is the fourth tile of the atlas
    if (autumn) shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nif (uv.x > .5 && uv.y < .5) vColor.rgb = color.rgb * .8;');
    if (frost) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    float lies=dot(diffuseColor.rgb,vec3(.29,.58,.13));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.81,.88),${frost.toFixed(2)}*smoothstep(.03,.17,lies));`);
  };
  mat.needsUpdate = true;
}
/** One mesh with everything that is built around the yard. */
export function surroundings(s: Scenario) { const p = placeOf(s); if (!p?.build) return null; const k = new Kit(); p.build(k, s); return k.vertices ? k.done() : null; }

/** Ripe wheat at the Burning Fields: tufts of single stalks with heavy ears, on the two shelves, beside the road and in the strips beyond. */
export function wheatField(s: Scenario, high: boolean, time: { value: number }) {
  if (chapter(s.id) !== 3) return null;
  const strips: [number, number, number, number, number][] = []; // the middle, half the size, and the ground they stand on
  for (const { c, h, as } of s.terrain) if (!as && h[0] > 2) strips.push([c[0] + Math.sign(c[0]) * 0.1, c[2], h[0] - 0.35, h[2] - 0.35, c[1] + h[1]]);
  for (const i of SIDES) for (const z of [3.7, 6.8]) strips.push([i * 8, z, 2.05, 1.3, 0]);
  for (const [x, z, c] of wheat()) if (c >= 0.36) strips.push([x, z, 1.75, 1.45, 0]);
  const spots: V3[] = [], step = high ? 0.36 : 0.52;
  for (const [x, z, w, d, y] of strips) for (let u = -w; u <= w; u += step) for (let v = -d; v <= d; v += step) { const n = spots.length; spots.push([x + u + (hash(n, 91) - 0.5) * step, y - 0.02, z + v + (hash(n, 92) - 0.5) * step]); }
  const pos: number[] = [], col: number[] = [], nor: number[] = [], tri = (a: V3, b: V3, c: V3, dark: number, light: number, lean: number) => { for (const [i, p] of [a, b, c].entries()) { pos.push(...p); const l = i === 2 ? light : dark; col.push(l * 0.8, l * 0.54, l * 0.2); nor.push(lean, 0.85, 0.4); } };
  for (let i = 0, count = high ? 13 : 9; i < count; i++) {
    const a = hash(i, 93) * PI * 2, r = 0.27 * Math.sqrt(hash(i, 94)), b = hash(i, 95) * PI * 2, h = 0.62 + 0.2 * hash(i, 96), lean = 0.05 + 0.12 * hash(i, 97), x = Math.cos(a) * r, z = Math.sin(a) * r, dx = Math.cos(b), dz = Math.sin(b), at = (t: number, w: number): V3 => [x + dx * lean * t * t - dz * w, h * t, z + dz * lean * t * t + dx * w], w = high ? 0.011 : 0.016, l = 0.75 + 0.35 * hash(i, 98);
    tri(at(0, -w), at(0, w), at(0.84, 0), 0.2 * l, 0.62 * l, dx * 0.3);
    // the ear hangs over a little and is the brightest part
    const e = 0.021; tri(at(0.78, -e * 0.5), at(0.9, e), at(1.16, 0), 0.72 * l, 1.05 * l, dx * 0.4); tri(at(0.78, e * 0.5), at(0.9, -e), at(1.16, 0), 0.66 * l, 0.98 * l, -dx * 0.4);
    // one dry leaf, bent away from the stalk
    const f = at(0.45, 0); tri(at(0.3, 0), at(0.36, 0.006), [f[0] - dz * 0.13, f[1] - 0.02, f[2] + dx * 0.13], 0.4 * l, 0.6 * l, dz * 0.3);
  }
  const geo = new THREE.BufferGeometry(); for (const [k, v] of Object.entries({ position: pos, color: col, normal: nor })) geo.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.wheatTime = time;
    shader.vertexShader = 'uniform float wheatTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 stood = instanceMatrix[3].xyz;
      float gust = sin(dot(stood.xz, vec2(.7, .4)) - wheatTime * 1.6) + .4 * sin(stood.x * 2.3 + wheatTime * 3.1);
      transformed.xz += vec2(.05, .02) * gust * position.y * position.y;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  mat.customProgramCacheKey = () => 'wheat';
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), k = new THREE.Vector3(), tint = new THREE.Color();
  for (const [i, p] of spots.entries()) { const f = 0.85 + 0.3 * hash(i, 99); mesh.setMatrixAt(i, m.compose(new THREE.Vector3(...p), q.setFromEuler(e.set(0, hash(i, 90) * 6.3, 0)), k.set(1, f, 1))); mesh.setColorAt(i, tint.setScalar(0.85 + 0.25 * hash(i, 89))); }
  mesh.name = 'Wheat'; mesh.receiveShadow = true; mesh.raycast = () => {}; mesh.frustumCulled = false;
  return { mesh, dispose() { geo.dispose(); mat.dispose(); mesh.dispose(); } };
}
