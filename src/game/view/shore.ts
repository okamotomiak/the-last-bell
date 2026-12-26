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
export function shoreField(rects: Rect[], coast?: Coast): Field {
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
  // the edge itself runs through the outermost wet cells
  for (let i = 0; i < n; i++) inside[i] = wet[i] ? (Math.sqrt(toLand[i]) - 1) * cell : -Math.sqrt(toWater[i]) * cell;
  // Square corners fill up with earth: keep only what a round spade of this size could reach.
  const R = 0.55, core = new Uint8Array(n);
  for (let i = 0; i < n; i++) core[i] = +(inside[i] >= R - 1e-6);
  const toCore = nearest(core, w, h);
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) {
    const X = x + k * cell, Z = z + j * cell, cut = inside[i], round = Math.min(cut, cut >= R ? cut : R - Math.sqrt(toCore[i]) * cell);
    // a coast is water as far as the grid goes, so nothing there counts as out of reach
    data[i * 2] = Math.max(coast ? LAND + 0.1 : LAND, cut);
    if (cut <= 0) { if (coast) data[i * 2 + 1] = coast.height(X, Z); continue; }
    data[i * 2 + 1] = bank(round, cut, X, Z);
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
export function bankMesh(rects: Rect[], f: Field, look: Look) {
  const lines = (a: 'x0' | 'z0', b: 'x1' | 'z1') => {
    const hard = [...new Set(rects.flatMap((r) => [r[a], r[b]]))], lo = Math.min(...hard), hi = Math.max(...hard), step = 0.2, o = [...hard];
    for (let v = Math.ceil(lo / step) * step; v < hi; v += step) if (hard.every((e) => Math.abs(e - v) > 0.06)) o.push(v);
    return o.sort((p, q) => p - q);
  };
  const X = lines('x0', 'x1'), Z = lines('z0', 'z1'), index = new Map<number, number>(), pos: number[] = [], nor: number[] = [], col: number[] = [], tri: number[] = [];
  const over = (x: number, z: number) => rects.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1), e0 = 1e-3;
  // level with the ground wherever dry land touches, and one surface across sections that meet
  const open = (x: number, z: number) => over(x - e0, z - e0) && over(x + e0, z - e0) && over(x - e0, z + e0) && over(x + e0, z + e0);
  const edge = (x: number, z: number) => open(x, z) ? sample(f, x, z, 1) : 0;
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
export function dressing(rects: Rect[], f: Field, look: Look) {
  const k = new Kit(), grid = 0.34, seen = new Set<string>();
  for (const r of rects) for (let i = Math.floor(r.x0 / grid); i <= r.x1 / grid; i++) for (let j = Math.floor(r.z0 / grid); j <= r.z1 / grid; j++) {
    const id = i + ',' + j; if (seen.has(id)) continue; seen.add(id);
    const x = (i + hash(i, j + 11)) * grid, z = (j + hash(i + 7, j)) * grid; if (!inRect(r, x, z, -0.02)) continue;
    const y = sample(f, x, z, 1), roll = hash(i + 31, j + 5), clump = noise(x * 0.55, z * 0.55, 64);
    if (y < -0.07 && y > -0.52 && roll < 0.1 + 0.42 * ease(0.45, 0.75, clump)) {
      const size = 0.035 + 0.1 * hash(i, j + 3) ** 3 + 0.03 * clump;
      k.ball(size, { s: 'stone', c: look.stones[Math.floor(hash(i + 2, j) * look.stones.length)], at: [x, y + size * 0.12, z], r: [hash(i, 4) * 6, hash(j, 5) * 6, 0], k: [1.25, 0.62, 0.95] }, 1, 0.5, i * 7 + j);
    }
    const bed = noise(x * 0.42 + 9, z * 0.42, 65);
    if (look.reeds && bed > 0.56 && y < -0.28 && y > -0.62 && roll > 0.35) for (let b = 0, n = 7 + Math.floor(6 * hash(i, j + 9)); b < n; b++) {
      const a = hash(i * 13 + b, j) * 6.283, q = hash(j * 13 + b, i), out = 0.13 * Math.sqrt(hash(i + b * 3, j + 2)), tall = (0.16 + 0.42 * q) * (0.7 + 1.3 * (bed - 0.56)), lean = tall * (0.12 + 0.5 * hash(i + b, j * 3));
      const c = Math.cos(a), s = Math.sin(a), bx = x + Math.cos(a * 3) * out, bz = z + Math.sin(a * 3) * out, w = 0.011;
      const p = (t: number, u: number): number[] => [bx + c * lean * t * t - s * w * u, y + (MOAT.water - y + tall) * t, bz + s * lean * t * t + c * w * u, 0, 0, 0, 0.16 * t * t];
      k.raw([p(0, -1), p(0, 1), p(0.6, 0.9), p(0, -1), p(0.6, 0.9), p(0.6, -0.9), p(0.6, -0.9), p(0.6, 0.9), p(1, 0)], { s: 'grass', c: ['#4f5f2c', '#66753a', '#7d7f45', '#465827'][Math.floor(q * 4)] });
    }
  }
  return k.vertices ? k.done() : null;
}

/** Shared by the ground, the banks and the water of one yard. */
export class Shore {
  field?: Field;
  readonly uniforms = { shoreMap: { value: null as T.DataTexture | null }, shoreAt: { value: new T.Vector4() }, shoreMud: { value: new T.Color() }, shoreSilt: { value: new T.Color() } };
  private blank = new T.DataTexture(new Uint16Array([T.DataUtils.toHalfFloat(LAND), 0]), 1, 1, T.RGFormat, T.HalfFloatType);
  private readonly coast?: Coast;
  constructor(mud: string, silt: string, coast?: Coast) { this.coast = coast; this.uniforms.shoreMud.value.set(mud); this.uniforms.shoreSilt.value.set(silt); this.blank.needsUpdate = true; this.set([]); }
  set(rects: Rect[]) {
    const u = this.uniforms, old = u.shoreMap.value;
    if (rects.length || this.coast) {
      const f = this.field = shoreField(rects, this.coast), tex = new T.DataTexture(Uint16Array.from(f.data, T.DataUtils.toHalfFloat), f.w, f.h, T.RGFormat, T.HalfFloatType);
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
uniform highp sampler2D shoreMap; uniform vec4 shoreAt;
// x: metres in from the edge of the hole, y: height of the ground
vec2 shoreline(vec2 p) {
  vec2 uv = (p - shoreAt.xy) * shoreAt.zw;
  return max(abs(uv.x - .5), abs(uv.y - .5)) > .5 ? vec2(${LAND}., 0.) : texture2D(shoreMap, uv).xy;
}
`;
const SHORE_GROUND = /* glsl */ `
{
  float inside = shoreline(shoreXZ).x;
  // aS.y tells the open ground from the banks
  if (vS.y > .5 && inside > .05) discard; // the turf hangs over the lip a little, so no gap can open between the two
  if (inside > ${LAND + 0.5}) {
    vec3 at = vec3(shoreXZ.x, 0., shoreXZ.y);
    float broad = texture(uN, at.xzy * .045 + .3).r, fine = texture(uN, at.xzy * .31 + .6).r, grit = texture(uN, at.xzy * 1.3).r;
    float above = vWY - (${MOAT.water});
    // bare, trodden soil that frays out into the grass
    float worn = smoothstep(-.95, .02, inside + (broad - .5) * 1.5 + (fine - .5) * .5);
    float damp = 1. - smoothstep(.02, .27, above + (fine - .5) * .16 + (broad - .5) * .1);
    float drowned = 1. - smoothstep(-.42, .03, above);
    const vec3 luma = vec3(.3, .59, .11);
    // keeps the grain the ground already has
    float grain = clamp(dot(diffuseColor.rgb, luma) / max(.02, dot(vCol, luma)), .3, 1.6);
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
