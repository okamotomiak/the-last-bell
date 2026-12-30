// Where water meets the land. The simulation cuts square holes; this draws an uneven earth bank inside them, wet soil round
// them, and tells the water how deep it is. The set of holes may change while the yard is open, so everything here is rebuilt
// from a list of rectangles and nothing is baked into the ground.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import { MOAT, inRect, type Rect, type V3 } from '../../sim/model.ts';
import { S } from './material.ts';
import { Kit } from './shapes.ts';

const CELL = 0.125, ROOM = 2.5, LAND = -3;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const ease = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const noise = (x: number, z: number, s: number) => {
  const i = Math.floor(x), j = Math.floor(z), u = ease(0, 1, x - i), v = ease(0, 1, z - j), h = (a: number, b: number) => hash(i + a + s * 57, j + b);
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v;
};

/** Squared distance to the nearest marked cell, in cells (Felzenszwalb and Huttenlocher). */
export function nearest(marked: Uint8Array, w: number, h: number) {
  const far = 1e9, d = Float64Array.from(marked, (m) => (m ? 0 : far)), n = Math.max(w, h), f = new Float64Array(n), at = new Int32Array(n), z = new Float64Array(n + 1);
  const pass = (count: number, o: number, step: number) => {
    let k = 0; at[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 0; q < count; q++) f[q] = d[o + q * step];
    for (let q = 1; q < count; q++) {
      let s = 0;
      for (;;) { const p = at[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)); if (s > z[k] || !k) break; k--; }
      at[++k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0; for (let q = 0; q < count; q++) { while (z[k + 1] < q) k++; const p = at[k]; d[o + q * step] = (q - p) * (q - p) + f[p]; }
  };
  for (let x = 0; x < w; x++) pass(h, x, w);
  for (let y = 0; y < h; y++) pass(w, y * w, 1);
  return d;
}

/** Height of the drawn ground and distance to the water's edge, on a grid over all the holes and a little land round them. */
export interface Field { x: number; z: number; w: number; h: number; cell: number; /** distance to the cut, positive over water; then height */ data: Float32Array }
/** An open coast: the ground slopes into the sea by itself, and holes may be dug besides. */
export interface Coast { area: Rect; height: (x: number, z: number) => number }
/** A river full to just under its banks, which runs shallow over stones where people cross, and winds outside the yard. */
export interface Ford { level: number; yard: Rect; river: [z0: number, z1: number]; crossings: Rect[] }
/** The middle of the river and half its width. Inside the yard it is as straight as the simulation has it. */
function course(f: Ford, x: number): [middle: number, half: number] {
  const out = Math.max(f.yard.x0 - x, x - f.yard.x1, 0), k = ease(0, 7, out), side = x < 0 ? 1 : -1, mid = (f.river[0] + f.river[1]) / 2, half = (f.river[1] - f.river[0]) / 2;
  return [mid + side * k * (0.95 * Math.sin(out * 0.21) + 0.35 * Math.sin(out * 0.53)), half + k * 0.45 * (noise(x * 0.25, 3, 71) - 0.3)];
}
/** The stony bed people cross on, and how it falls away into the deep water beside it. */
function bed(f: Ford, x: number, z: number) {
  let h = -Infinity;
  for (const c of f.crossings) {
    const d = Math.hypot(Math.max(c.x0 - x, x - c.x1, 0), Math.max(c.z0 - z, z - c.z1, 0));
    if (d < 2.5) h = Math.max(h, f.level - 0.1 - 0.1 * noise(x * 1.9, z * 1.9, 67) - 1.3 * ease(0.15 + 0.7 * noise(x * 0.9, z * 0.9, 68), 2.1, d));
  }
  return h;
}
/** The drawn ground under holes that were dug, where it rises towards a cliff. */
export type Rise = (x: number, z: number) => number;
/** Where the ground is higher than this, a hole ends, however far it was dug. */
const HILL = 0.45;
export function shoreField(rects: Rect[], coast?: Coast, ford?: Ford, rise?: Rise): Field {
  const all = coast ? [...rects, coast.area] : rects;
  const x = Math.floor(Math.min(...all.map((r) => r.x0)) - ROOM), z = Math.floor(Math.min(...all.map((r) => r.z0)) - ROOM);
  const wide = Math.max(...all.map((r) => r.x1)) + ROOM - x, deep = Math.max(...all.map((r) => r.z1)) + ROOM - z;
  const cell = CELL * Math.max(1, Math.ceil(Math.max(wide, deep) / (2000 * CELL))), w = Math.ceil(wide / cell) + 1, h = Math.ceil(deep / cell) + 1, n = w * h;
  const wet = new Uint8Array(n), dry = new Uint8Array(n);
  for (const r of rects) {
    // a cell counts when its middle is in the hole, with a hair of slack so that sections side by side leave no seam
    const i0 = Math.ceil((r.x0 - x) / cell - 1e-6), i1 = Math.floor((r.x1 - x) / cell + 1e-6), j0 = Math.ceil((r.z0 - z) / cell - 1e-6), j1 = Math.floor((r.z1 - z) / cell + 1e-6);
    for (let j = j0; j <= j1; j++) wet.fill(1, j * w + i0, j * w + i1 + 1);
  }
  for (let i = 0; i < n; i++) dry[i] = 1 - wet[i];
  const toLand = nearest(dry, w, h), toWater = nearest(wet, w, h), data = new Float32Array(n * 2), inside = new Float32Array(n);
  let toHill: Float64Array | undefined, toOpen: Float64Array | undefined;
  if (rise) {
    const up = new Uint8Array(n); let any = false;
    for (let i = 0; i < n; i++) if (wet[i] && rise(x + (i % w) * cell, z + Math.floor(i / w) * cell) > HILL) up[i] = +(any = true);
    if (any) { toHill = nearest(up, w, h); toOpen = nearest(wet.map((m, i) => +(m && !up[i])), w, h); }
  }
  // everything but the river and its two arms
  const dug = ford ? rects.filter((r) => r.z0 > ford.river[0] || r.z1 < ford.river[1]) : [];
  // the edge itself runs through the outermost wet cells
  for (let i = 0; i < n; i++) inside[i] = wet[i] ? (Math.sqrt(toLand[i]) - 1) * cell : -Math.sqrt(toWater[i]) * cell;
  // Square corners fill up with earth: keep only what a round spade of this size could reach.
  const R = 0.55, core = new Uint8Array(n);
  for (let i = 0; i < n; i++) core[i] = +(inside[i] >= R - 1e-6);
  const toCore = nearest(core, w, h);
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) {
    const X = x + k * cell, Z = z + j * cell; let cut = inside[i], round = Math.min(cut, cut >= R ? cut : R - Math.sqrt(toCore[i]) * cell);
    // Inside the yard the wet grid already joins the straight river and all
    // adjoining cuts. Only the wider arms outside need trimming to the bends.
    if (ford && (X < ford.yard.x0 || X > ford.yard.x1)) {
      const [mid, half] = course(ford, X);
      let own = half - Math.abs(Z - mid);
      for (const r of dug) own = Math.max(own, Math.min(X - r.x0, r.x1 - X, Z - r.z0, r.z1 - Z));
      cut = Math.min(cut, own); round = Math.min(round, own);
    }
    if (toHill) { const own = toOpen![i] ? -Math.sqrt(toOpen![i]) * cell : Math.sqrt(toHill[i]) * cell; cut = Math.min(cut, own); round = Math.min(round, own + 0.12); } // steeper against rock
    // a coast is water as far as the grid goes, so nothing there counts as out of reach
    data[i * 2] = Math.max(coast ? LAND + 0.1 : LAND, cut);
    if (cut <= 0) { data[i * 2 + 1] = coast ? coast.height(X, Z) : rise ? rise(X, Z) : 0; continue; }
    data[i * 2 + 1] = bank(round, cut, X, Z);
    if (rise) data[i * 2 + 1] += rise(X, Z) * (1 - ease(0, 0.4, cut));
    if (ford) data[i * 2 + 1] = Math.max(data[i * 2 + 1], Math.min(0, bed(ford, X, Z)));
  }
  return { x, z, w, h, cell, data };
}
/** The bank from its lip to the bottom: turf that ends in a wandering line, a wet shelf about at the waterline, then down. */
function bank(round: number, cut: number, x: number, z: number) {
  const bay = noise(x * 0.7, z * 0.7, 61), nick = noise(x * 2.3, z * 2.3, 62), lumps = (noise(x * 4.3, z * 4.3, 63) - 0.5) * 0.09;
  // land only ever reaches into the hole, never past its edge, where people stand on level ground
  const u = round - 0.06 - 0.22 * ease(0.25, 0.8, bay) - 0.09 * nick, shelf = 0.26 + 0.5 * noise(x * 0.5, z * 0.5, 66) ** 2;
  if (u <= 0) return 0;
  const h = -0.16 * ease(0, 0.13, u) - 0.28 * ease(0.03, shelf, u) - (MOAT.depth - 0.42) * ease(shelf * 0.8, shelf + 0.75, u);
  return Math.min(0, h + lumps * ease(0.04, 0.22, u));
}
/** Reads the field between its grid points. */
export function sample(f: Field, x: number, z: number, channel: 0 | 1) {
  const u = clamp((x - f.x) / f.cell, 0, f.w - 1.001), v = clamp((z - f.z) / f.cell, 0, f.h - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  const at = (k: number, l: number) => f.data[((j + l) * f.w + i + k) * 2 + channel];
  return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
}

export interface Look {
  /** Colour of the open ground at a spot, the same the yard is painted with. */
  tone: (p: V3) => T.Color;
  /** Wet soil at the edge, the bottom, and the stones. */
  mud: string; silt: string; stones: string[];
  /** Reeds stand in the shallows. */
  reeds: boolean;
}

/** The ground inside the holes. */
export function bankMesh(rects: Rect[], f: Field, look: Look, rise?: Rise) {
  const lines = (a: 'x0' | 'z0', b: 'x1' | 'z1') => {
    const hard = [...new Set(rects.flatMap((r) => [r[a], r[b]]))], lo = Math.min(...hard), hi = Math.max(...hard), step = 0.2, o = [...hard];
    for (let v = Math.ceil(lo / step) * step; v < hi; v += step) if (hard.every((e) => Math.abs(e - v) > 0.06)) o.push(v);
    return o.sort((p, q) => p - q);
  };
  const X = lines('x0', 'x1'), Z = lines('z0', 'z1'), index = new Map<number, number>(), pos: number[] = [], nor: number[] = [], col: number[] = [], tri: number[] = [];
  const over = (x: number, z: number) => rects.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1), e0 = 1e-3;
  // level with the ground wherever dry land touches, and one surface across sections that meet
  const open = (x: number, z: number) => over(x - e0, z - e0) && over(x + e0, z - e0) && over(x - e0, z + e0) && over(x + e0, z + e0);
  // on a slope the two surfaces overlap at an angle, so there the bank stays a little under the ground until the ground ends, and deeper further in
  const edge = (x: number, z: number) => { const up = rise?.(x, z) ?? 0, d = up ? sample(f, x, z, 0) : 0; return (open(x, z) ? sample(f, x, z, 1) : up) - (up ? ease(0, 0.1, up) * (0.035 * (1 - ease(0.05, 0.2, d)) + 0.2 * ease(0, 0.4, -d)) : 0); };
  const corner = (i: number, j: number) => {
    const id = i * Z.length + j; let k = index.get(id); if (k !== undefined) return k;
    const x = X[i], z = Z[j], y = edge(x, z), e = open(x, z) ? 0.1 : 0, dx = e && (edge(x + e, z) - edge(x - e, z)) / (2 * e), dz = e && (edge(x, z + e) - edge(x, z - e)) / (2 * e), // lit like the ground where it joins it
      l = Math.hypot(dx, 1, dz), c = look.tone([x, 0, z]);
    k = pos.length / 3; index.set(id, k); pos.push(x, y, z); nor.push(-dx / l, 1 / l, -dz / l); col.push(c.r, c.g, c.b); return k;
  };
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) {
    const mx = (X[i] + X[i + 1]) / 2, mz = (Z[j] + Z[j + 1]) / 2; if (!rects.some((r) => inRect(r, mx, mz))) continue;
    const a = corner(i, j), b = corner(i, j + 1), c = corner(i + 1, j + 1), d = corner(i + 1, j);
    if ((i + j) % 2) tri.push(a, b, c, a, c, d); else tri.push(a, b, d, b, c, d);
  }
  const g = new T.BufferGeometry(), n = pos.length / 3;
  g.setIndex(tri); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('aCol', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('aS', new T.Float32BufferAttribute(Array.from({ length: n }, () => [S.ground, 0, 0, 0]).flat(), 4)); g.setAttribute('aOff', new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
  return g;
}
/** Pebbles along the waterline and reeds in the shallows. Each depends only on its own spot, so digging elsewhere moves none of them. */
export function dressing(rects: Rect[], f: Field, look: Look, ford?: Ford) {
  const k = new Kit(), grid = 0.34, seen = new Set<string>(), level = ford?.level ?? MOAT.water, near = (x: number, z: number, pad: number) => !!ford?.crossings.some((r) => inRect(r, x, z, pad));
  for (const r of rects) for (let i = Math.floor(r.x0 / grid); i <= r.x1 / grid; i++) for (let j = Math.floor(r.z0 / grid); j <= r.z1 / grid; j++) {
    const id = i + ',' + j; if (seen.has(id)) continue; seen.add(id);
    const x = (i + hash(i, j + 11)) * grid, z = (j + hash(i + 7, j)) * grid; if (!inRect(r, x, z, -0.02)) continue;
    const y = sample(f, x, z, 1), roll = hash(i + 31, j + 5), clump = noise(x * 0.55, z * 0.55, 64);
    if (y < -0.07 && y > level - 0.17 && !near(x, z, 0) && roll < 0.1 + 0.42 * ease(0.45, 0.75, clump)) {
      const size = 0.035 + 0.1 * hash(i, j + 3) ** 3 + 0.03 * clump;
      k.ball(size, { s: 'stone', c: look.stones[Math.floor(hash(i + 2, j) * look.stones.length)], at: [x, y + size * 0.12, z], r: [hash(i, 4) * 6, hash(j, 5) * 6, 0], k: [1.25, 0.62, 0.95] }, 1, 0.5, i * 7 + j);
    }
    const bed = noise(x * 0.42 + 9, z * 0.42, 65);
    if (look.reeds && bed > 0.56 && y < level + 0.07 && y > level - 0.27 && !near(x, z, 0.9) && roll > 0.35) for (let b = 0, n = 7 + Math.floor(6 * hash(i, j + 9)); b < n; b++) {
      const a = hash(i * 13 + b, j) * 6.283, q = hash(j * 13 + b, i), out = 0.13 * Math.sqrt(hash(i + b * 3, j + 2)), tall = (0.16 + 0.42 * q) * (0.7 + 1.3 * (bed - 0.56)), lean = tall * (0.12 + 0.5 * hash(i + b, j * 3));
      const c = Math.cos(a), s = Math.sin(a), bx = x + Math.cos(a * 3) * out, bz = z + Math.sin(a * 3) * out, w = 0.011;
      const p = (t: number, u: number): number[] => [bx + c * lean * t * t - s * w * u, y + (level - y + tall) * t, bz + s * lean * t * t + c * w * u, 0, 0, 0, 0.16 * t * t];
      k.raw([p(0, -1), p(0, 1), p(0.6, 0.9), p(0, -1), p(0.6, 0.9), p(0.6, -0.9), p(0.6, -0.9), p(0.6, 0.9), p(1, 0)], { s: 'grass', c: ['#4f5f2c', '#66753a', '#7d7f45', '#465827'][Math.floor(q * 4)] });
    }
  }
  return k.vertices ? k.done() : null;
}
/** The ford itself: flat stones worn by the water, close enough to walk on, gravel between them, and boulders in the current. */
export function fordStones(f: Field, look: Look, ford: Ford) {
  const k = new Kit();
  const put = (x: number, z: number, r: number, top: number, i: number, j: number, flat: number, detail: number, rough: number) => {
    const long = 1 + 0.45 * hash(i, j + 21);
    k.ball(r, { s: 'stone', c: look.stones[Math.floor(hash(i + 3, j + 22) * look.stones.length)], at: [x, top - r * flat * 0.93, z], r: [0.16 * (hash(i, j + 23) - 0.5), hash(i, j + 24) * 6.283, 0.16 * (hash(i, j + 25) - 0.5)], k: [long, flat, 1] }, detail, rough, i * 13 + j);
  };
  for (const c of ford.crossings) {
    const over = 1.1, big = 0.6, small = 0.2;
    for (let i = Math.floor((c.x0 - over) / big); i <= (c.x1 + over) / big; i++) for (let j = Math.floor((c.z0 - 0.1) / big); j <= (c.z1 + 0.1) / big; j++) {
      const x = (i + (j % 2) / 2 + 0.2 + 0.5 * hash(i, j + 41)) * big, z = (j + 0.2 + 0.5 * hash(i + 9, j + 42)) * big, off = Math.max(c.x0 - x, x - c.x1, 0), high = hash(i + 5, j);
      if (off > over * hash(i + 6, j + 44) + 0.15 || z < c.z0 + 0.05 || z > c.z1 - 0.05 || !inRect(ford.yard, x, z)) continue;
      put(x, z, 0.17 + 0.19 * hash(i, j + 43), (high > 0.3 ? 0.02 - 0.09 * hash(i + 8, j) : ford.level + 0.01 - 0.09 * hash(i + 8, j)) - 0.3 * off * off, i, j, 0.5, 2, 0.13); // some dry, some with the water running over them
    }
    for (let i = Math.floor((c.x0 - 1) / small); i <= (c.x1 + 1) / small; i++) for (let j = Math.floor(c.z0 / small); j <= c.z1 / small; j++) {
      const x = (i + hash(i, j + 51)) * small, z = (j + hash(i + 4, j + 52)) * small; if (!inRect(c, x, z, 0.9) || z < c.z0 + 0.1 || z > c.z1 - 0.1 || Math.min(z - c.z0, c.z1 - z) < 0.5 && hash(i + 2, j + 54) > 0.4) continue;
      const r = 0.05 + 0.07 * hash(i, j + 53); put(x, z, r, sample(f, x, z, 1) + r * 0.7, i, j + 900, 0.7, r > 0.09 ? 1 : 0, 0.3);
    }
    // boulders where the bed falls away, never higher than a foot is set down
    for (const side of [-1, 1]) for (let n = 0; n < 5; n++) {
      const x = (side < 0 ? c.x0 : c.x1) + side * (0.45 + 0.75 * hash(n, side + 61 + c.x0)), z = c.z0 + 0.45 + (c.z1 - c.z0 - 0.9) * (n + 0.8 * hash(n + 3, side + 62 + c.x0)) / 5;
      if (inRect(ford.yard, x, z, -0.3)) put(x, z, 0.26 + 0.24 * hash(n, side + 63 + c.x0), 0.03 - 0.1 * hash(n + 7, side + 64), n + Math.round(c.x0 * 7), side + 65, 0.8, 2, 0.28);
    }
  }
  // out of everyone's way they may stand out of the water
  for (const side of [-1, 1]) for (let n = 0; n < 26; n++) {
    const x = (side < 0 ? ford.yard.x0 : ford.yard.x1) + side * (0.8 + 1.5 * n + hash(n, side + 71)), [mid, half] = course(ford, x), z = mid + half * (hash(n, side + 72) * 2 - 1) * 0.95, r = 0.2 + 0.55 * hash(n, side + 73) ** 2;
    put(x, z, r, ford.level + r * (0.1 + 0.7 * hash(n, side + 74)), n, side + 75, 0.85, 2, 0.3);
  }
  return k.done();
}

/** Shared by the ground, the banks and the water of one yard. */
export class Shore {
  field?: Field;
  readonly uniforms = { shoreMap: { value: null as T.DataTexture | null }, shoreAt: { value: new T.Vector4() }, shoreLevel: { value: MOAT.water }, shoreFords: { value: Array.from({ length: 4 }, () => new T.Vector4()) }, shoreMud: { value: new T.Color() }, shoreSilt: { value: new T.Color() }, /** how strongly the sun draws moving lines on the bottom: see waterMesh */ shoreSun: { value: 0 } };
  private blank = new T.DataTexture(new Uint16Array([T.DataUtils.toHalfFloat(LAND), 0]), 1, 1, T.RGFormat, T.HalfFloatType);
  private readonly coast?: Coast;
  readonly ford?: Ford;
  readonly level: number;
  constructor(mud: string, silt: string, coast?: Coast, ford?: Ford) { this.coast = coast; this.ford = ford; this.level = this.uniforms.shoreLevel.value = ford?.level ?? MOAT.water; ford?.crossings.slice(0, 4).forEach((c, i) => this.uniforms.shoreFords.value[i].set(c.x0, c.x1, c.z0, c.z1)); this.uniforms.shoreMud.value.set(mud); this.uniforms.shoreSilt.value.set(silt); this.blank.needsUpdate = true; this.set([]); }
  set(rects: Rect[], rise?: Rise) {
    const u = this.uniforms, old = u.shoreMap.value;
    if (rects.length || this.coast) {
      const f = this.field = shoreField(rects, this.coast, this.ford, rise), tex = new T.DataTexture(Uint16Array.from(f.data, T.DataUtils.toHalfFloat), f.w, f.h, T.RGFormat, T.HalfFloatType);
      tex.minFilter = tex.magFilter = T.LinearFilter; tex.needsUpdate = true; u.shoreMap.value = tex;
      // grid points are texel middles
      u.shoreAt.value.set(f.x - f.cell / 2, f.z - f.cell / 2, 1 / (f.w * f.cell), 1 / (f.h * f.cell));
    } else { this.field = undefined; u.shoreMap.value = this.blank; u.shoreAt.value.set(0, 0, 1, 1); }
    if (old && old !== this.blank) old.dispose();
  }
  /** Teaches a copy of the ground material where the water is: mud, damp and silt, and no turf over a hole. */
  bind(material: T.MeshStandardMaterial) {
    const previous = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + '-shore';
    material.onBeforeCompile = (shader, renderer) => {
      previous.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = 'varying vec2 shoreXZ;\n' + shader.vertexShader.replace('#include <project_vertex>', `shoreXZ = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xz;
        #include <project_vertex>`);
      shader.fragmentShader = SHORE_HEAD + 'varying vec2 shoreXZ; uniform vec3 shoreMud, shoreSilt; float shoreBare = 0.;\n#define BARE_SOIL shoreBare\n' + shader.fragmentShader.replace('float roughnessFactor = fRough;', SHORE_GROUND + 'float roughnessFactor = fRough;');
    };
    material.needsUpdate = true;
  }
  dispose() { const t = this.uniforms.shoreMap.value; if (t !== this.blank) t?.dispose(); this.blank.dispose(); }
}
export const SHORE_HEAD = /* glsl */ `
uniform highp sampler2D shoreMap; uniform vec4 shoreAt; uniform float shoreLevel;
#ifdef FORD
  uniform vec4 shoreFords[4]; // x0, x1, z0, z1
#endif
// x: metres in from the edge of the hole, y: height of the ground
vec2 shoreline(vec2 p) {
  vec2 uv = (p - shoreAt.xy) * shoreAt.zw;
  return max(abs(uv.x - .5), abs(uv.y - .5)) > .5 ? vec2(${LAND}., 0.) : texture2D(shoreMap, uv).xy;
}
// The net of light that the sun draws under moving water, on the bed and on whatever lies there: sharp in a hand's depth, wide and faint further down.
// p: where the eye meets the water, V: towards the eye. The bed is looked up where the bent line of sight comes down on it.
uniform float shoreSun;
float sunNet(vec2 p, vec3 V, float fathom, float wet, float time) {
  float k = shoreSun * (1. - wet) * smoothstep(.03, .16, fathom) * exp(-1.7 * fathom) * (1. - smoothstep(16., 36., length(cameraPosition.xz - p)));
  if (k < .01) return 0.;
  p -= V.xz / max(.35, V.y) * .7 * fathom; p = mod(p * mix(2.1, 1.1, min(1., fathom)), 6.2832) - 250.; vec2 i = p; float c = 1.;
  for (int n = 0; n < 3; n++) {
    float t = time * .62 * (1. - 3.5 / float(n + 1));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1. / length(vec2(p.x / (sin(i.x + t) / .005), p.y / (cos(i.y + t) / .005)));
  }
  c = 1.17 - pow(c / 3., 1.4); return k * min(1.2, pow(abs(c), 8.));
}
`;
const SHORE_GROUND = /* glsl */ `
{
  float inside = shoreline(shoreXZ).x;
  // aS.y tells the open ground from the banks
  if (vS.y > .5 && inside > .05) discard; // the turf hangs over the lip a little, so no gap can open between the two
  if (vS.y < .5 && inside < -.1 && vWY < .02) discard; // dry land beside a winding river belongs to the ground. Under a hill the bank goes on, so that nobody looks out below it
  if (inside > ${LAND + 0.5}) {
    vec3 at = vec3(shoreXZ.x, 0., shoreXZ.y);
    float broad = texture(uN, at.xzy * .045 + .3).r, fine = texture(uN, at.xzy * .31 + .6).r, grit = texture(uN, at.xzy * 1.3).r;
    float above = vWY - shoreLevel;
    // bare, trodden soil that frays out into the grass
    float worn = smoothstep(-.95, .02, inside + (broad - .5) * 1.5 + (fine - .5) * .5);
    float damp = 1. - smoothstep(.02, .27, above + (fine - .5) * .16 + (broad - .5) * .1);
    damp *= smoothstep(-.32, .04, inside + (fine - .5) * .3); // where the water stands high, the land beside it stays dry
    float drowned = 1. - smoothstep(-.42, .03, above);
    const vec3 luma = vec3(.3, .59, .11);
    // keeps the grain the ground already has
    float grain = clamp(dot(diffuseColor.rgb, luma) / max(.02, dot(vCol, luma)), .3, 1.6);
    if (soilReady && uSoil > .5) { vec3 mud = vec3(0.), relief; soil(2., at.xz / 2.7, dFdx(at.xz) / 2.7, dFdy(at.xz) / 2.7, smoothstep(.4, .6, broad), mud, relief); grain = mix(grain, 4.67 * dot(mud, luma), worn); lean = mix(lean, vec3(relief.x, 0., relief.y), worn); }
    vec3 soil = shoreMud * (.45 + .4 * fine + .75 * grain);
    diffuseColor.rgb = mix(diffuseColor.rgb, soil, worn * .93);
    diffuseColor.rgb *= mix(1., .4, damp);
    diffuseColor.rgb = mix(diffuseColor.rgb, shoreSilt * (.6 + .8 * fine), drowned);
    // no blades of grass on wet earth, neither painted nor in relief
    shoreBare = max(worn, damp);
    bump *= 1. - .7 * shoreBare;
    fRough = mix(fRough, .5 + .25 * grit, damp);
  }
}
`;
