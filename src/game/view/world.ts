// The yard around the fight: light, sky, land, water, weather and scenery. Built once per challenge, animated by uniforms.
import { turfOf, type Turf } from './heave.ts';
import { graphics } from '../graphics.ts';
import { forecast, SCAR_LIMIT } from '../../sim/village.ts';
import type { SimEvent } from '../../sim/tune.ts';
import * as THREE from 'three';
import { Cells } from './cull.ts';
import { keepShadows } from './shadowCache.ts';
import { MOAT, aabbHalf, inRect, obb, type Box, type Piece, type Rect, type Scenario, type V3, type Weather } from '../../sim/model.ts';
import { clamp, hash } from '../../sim/math.ts';
import { waterline } from '../coast.ts';
import { banksOf, sheets, waterSurface, type WaterQuality } from './water.ts';
import { Shore, bankMesh, dressing, fordStones, type Look } from './shore.ts';
import { Batch, pen } from './batch.ts';
import { fx, fxCloth, uniforms } from './material.ts';
import { field as soilField, SOILS } from './field.ts';
import { air, snowbound } from './particles.ts';
import { Clods, earth, Patches } from './earth.ts';
import { pitted } from './pitfall.ts';
import { COL, Kit, grassGeo, rockGeo } from './shapes.ts';
import { woodland } from '../campaign/woodland.ts';
import { canopyMap, cliffMap, foliageMap, plantBeds, turfMap } from '../campaign/foliage.ts';
import { meadow } from '../campaign/meadow.ts';
import { ledgeIvy, roadsides, wolfTrees, yardEdges, yardGrass } from './roadsides.ts';
import { GroundContacts, cragged, outcropMap, reliefMesh, snowed, stoneFinish, turfed } from '../campaign/outcrops.ts';
import { chapter } from '../../sim/campaign.ts';
import { Column } from './column.ts';
import { CastleView } from './castle.ts';
import { Landscape, hasLandscape, landscapeAir, landscapeHeight } from './landscapes/index.ts';
import { STONE } from '../../sim/ashlar.ts';
import { GLACIER, iceHeight } from './glacier.ts';
import { rise } from '../../sim/hills.ts';
import { GORGE, SHORE, cragFront, crags, shoreline } from './crags.ts';
import { airOf, LEDGE, niche, OldCastle } from './oldcastles.ts';
import { beyond, crossings, WINDS, dressTrees, placeOf, roofAt, surroundings, taken, wheatField } from './places.ts';
import type { Flame } from './painter.ts';

export interface Sky { top: string; mid: string; low: string; sun: V3; light: string; power: number; fill: string; under: string; amb: number; near: number; far: number; lamp: number; exp: number; peak: string; snow: string; disc: string }
export const SKY: Record<Weather['sky'], Sky> = {
  dawn: { top: '#4f6f95', mid: '#e0b49a', low: '#f6d3a6', sun: [-16, 9, 4], light: '#ffc58a', power: 3.3, fill: '#b9c4dc', under: '#7d6650', amb: 1.35, near: 34, far: 190, lamp: 1.1, exp: 1, peak: '#8b8798', snow: '#f6d9c4', disc: '#fff0cf' },
  day: { top: '#4d86b4', mid: '#a9c9d6', low: '#dfe6dc', sun: [-11, 16, 8], light: '#ffedcf', power: 3.5, fill: '#cfe2ee', under: '#7c7256', amb: 1.5, near: 42, far: 230, lamp: 0.25, exp: 1, peak: '#7c909c', snow: '#f1f4f2', disc: '#fffbe6' },
  dusk: { top: '#2e3f63', mid: '#b86f5c', low: '#f0a25e', sun: [15, 8, 5], light: '#ff9d5c', power: 3.1, fill: '#93a0c8', under: '#6b4c3c', amb: 1.15, near: 34, far: 180, lamp: 2.2, exp: 1.04, peak: '#5d5870', snow: '#e8ae92', disc: '#ffd9a0' },
  night: { top: '#0b1424', mid: '#1c2c44', low: '#33475c', sun: [9, 15, 7], light: '#9dbcf0', power: 1.5, fill: '#5f7fae', under: '#2a2c30', amb: 1.0, near: 30, far: 150, lamp: 4, exp: 1.18, peak: '#24334a', snow: '#6f88a8', disc: '#e8f0ff' },
  storm: { top: '#2b363e', mid: '#56656b', low: '#7c8885', sun: [-8, 17, 9], light: '#cfdbdf', power: 1.7, fill: '#a3b4bb', under: '#4f4d42', amb: 1.5, near: 24, far: 120, lamp: 2.4, exp: 1.05, peak: '#4c5a62', snow: '#9aa8ab', disc: '#aab8bb' },
};
const C = (h: string) => new THREE.Color(h), sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const vn = (x: number, z: number, s: number) => { const i = Math.floor(x), j = Math.floor(z), u = sm(0, 1, x - i), v = sm(0, 1, z - j), h = (a: number, b: number) => hash(i + a + s * 57, j + b); return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v; };

const DOME_F = /* glsl */ `
uniform vec3 top, mid, low, disc, sun; uniform float stars, uTime, cloud; varying vec3 vD;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.0), f.x), f.y); }
void main() {
  vec3 d = normalize(vD); float y = max(d.y, 0.0); vec3 c = mix(low, mid, smoothstep(0.0, 0.16, y)); c = mix(c, top, smoothstep(0.1, 0.65, y));
  float a = max(dot(d, normalize(sun)), 0.0); c += disc * (smoothstep(0.9987, 0.9992, a) * 1.6 + pow(a, 26.0) * 0.22 + pow(a, 5.0) * 0.07);
  vec2 q = d.xz / (d.y + 0.18) * 1.6 + uTime * 0.006; float n = ns(q) * 0.5 + ns(q * 2.1 + 3.0) * 0.28 + ns(q * 4.3) * 0.16 + ns(q * 9.0) * 0.06;
  float k = smoothstep(0.62 - cloud * 0.4, 0.82 - cloud * 0.25, n) * smoothstep(0.02, 0.22, d.y); c = mix(c, mix(low, mid, 0.45) * (1.06 + 0.25 * (n - 0.5)) * mix(1.0, 0.72, cloud), k * 0.75);
  vec2 g = vec2(atan(d.x, d.z) * 90.0, d.y * 130.0); float s = h2(floor(g)); c += stars * step(0.986, s) * smoothstep(0.2, 0.05, length(fract(g) - 0.5)) * (0.4 + 0.6 * sin(uTime * 2.0 + s * 400.0)) * smoothstep(0.08, 0.4, d.y) * (1.0 - k);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const SNOW_V = /* glsl */ `
attribute vec3 seed; uniform float uTime; uniform vec3 uWind, at; varying float vA;
void main() { vec3 B = vec3(34.0, 16.0, 34.0), vel = vec3(uWind.x * 3.0, -1.5 - seed.x, uWind.z * 3.0), o = at - B * 0.5; vec3 p = mod(seed * B + vel * uTime + 0.35 * sin(uTime * (0.6 + seed.y) + seed.zxy * 40.0) - o, B) + o; vec4 m = viewMatrix * vec4(p, 1.0); vA = smoothstep(1.5, 5.0, -m.z) * step(0.0, p.y); gl_Position = projectionMatrix * m; gl_PointSize = clamp((26.0 + 30.0 * seed.z) / -m.z, 1.0, 7.0); }`;
const RAIN_V = /* glsl */ `
attribute vec3 seed; uniform float uTime; uniform vec3 uWind, at; varying float vA;
void main() { vec3 B = vec3(34.0, 18.0, 34.0), vel = vec3(uWind.x * 5.0, -17.0, uWind.z * 5.0); vec3 o = at - B * 0.5; vec3 p = mod(seed * B + vel * uTime - o, B) + o; p -= normalize(vel) * position.y * 0.55; vA = 1.0 - position.y; vec4 m = viewMatrix * vec4(p, 1.0); vA *= smoothstep(1.0, 4.0, -m.z) * step(-0.4, p.y); gl_Position = projectionMatrix * m; }`;

/** How low the camera may go: the land, or the roof of a building that stands on it. */
export const landHeight = (s: Scenario, x: number, z: number) =>
  landscapeHeight(s)?.(x, z) ?? Math.max(groundHeight(s, x, z), roofAt(s, x, z));
/** Height of the land outside the flat yard. Open towards the raiders' end. */
export const groundHeight = (s: Scenario, x: number, z: number) => s.hills ? Math.max(rise(s, x, z), rolling(s, x, z)) : landAt(s, x, z);
/** Open country round a yard with hills of its own: no banks, only long low swells that grow with the distance. */
function rolling({ yard: y }: Scenario, x: number, z: number) {
  const out = Math.hypot(Math.max(y.x0 - x, x - y.x1, 0), Math.max(y.z0 - z, z - y.z1, 0));
  return sm(0, 12, out) * vn(x * 0.08, z * 0.08, 7) * 1.4 + sm(10, 80, out) * (2 + 13 * vn(x * 0.03, z * 0.03, 8));
}
function landAt(s: Scenario, x: number, z: number) {
  if (s.land === 'ice') return iceHeight(s, x, z);
  if (s.land === 'sea') { const y = s.yard, edge = Math.max(y.x0 - x, x - y.x1, y.z0 - z, (z - y.z1) * (Math.abs(x) < 11 ? 0 : 1)), far = z - y.z1 - 60, out = edge > 0 ? edge + sm(0, 1.2, edge) * 3.4 * (vn(x * 0.21, z * 0.21, 12) - 0.5) : edge; return out > 0 && far < 0 ? -sm(0, 5, out) * 2.6 + (vn(x * 0.3, z * 0.3, 1) - 0.5) * 0.3 * sm(0, 3, out) : sm(0, 40, far) * vn(x * 0.06, z * 0.06, 3) * 12; }
  const tall = s.land === 'gorge' ? 3.2 : 1, place = placeOf(s), cliffs = place?.side ?? 1, behind = place?.back ?? 1;
  const y = s.yard, bank = s.build.x0 < y.x0, toe = bank ? 0.15 : 0.7, side = Math.max(y.x0 - toe - x - niche(s, x, z), x - y.x1 - toe), back = y.z0 - 0.5 - z, front = z - y.z1, n = vn(x * 0.16, z * 0.16, 1), r = vn(x * 0.45, z * 0.45, 2), rise = bank ? 1.8 : 2.6; let h = 0; // where walls build into it the ledge starts at the yard's edge
  if (side > 0) { const open = sm(26, -2, front); h = Math.max(h, cliffs * (sm(0, rise, side) * (1.3 + n * 2.4) * (0.3 + 0.7 * open) + sm(4, 34, side) * (2 + n * 7))); }
  if (back > 0) h = Math.max(h, behind * (sm(0, 1.1, back) * (2.6 + n * 1.6) + sm(1.3, 2.6, back) * (1.2 + n * 2.6) + sm(4, 34, back) * (2 + n * 8)));
  if (front > 0) h = Math.max(h, sm(16, 60, front) * n * 3 + (side > -2 ? sm(-2, 5, side) * n * 1.2 : 0) + 0.12 * r * sm(0, 3, front));
  h *= tall;
  if (!place) return h + (h > 0.4 ? (r - 0.5) * Math.min(1.9, h * 0.55) : 0);
  // open country lies almost flat round the yard and rolls up into hills further out
  const wide = Math.max(side, back, front - 26, 0), swell = sm(0.5, 9, wide) * vn(x * 0.09, z * 0.09, 7) * 0.9 + sm(16, 80, wide) * place.roll * (0.35 + 1.3 * vn(x * 0.035, z * 0.035, 8));
  const river = place.river && (x < y.x0 || x > y.x1) ? sm(0.4, 7, Math.max(place.river[0] - z, z - place.river[1], 0) - (place.ford ? WINDS : 0)) : 1;
  return river * (h + (h > 0.4 ? (r - 0.5) * Math.min(1.9, h * 0.55) : 0) * Math.min(1, cliffs + behind) + swell);
}
const pathX = (s: Scenario, z: number) => s.land === 'ice' ? 0 : s.hills ? s.bell[0] + 4.5 * Math.sin((z - 3) * 0.3) * sm(3, 9, z) * sm(34, 24, z) : s.bell[0] + Math.sin((z - s.bell[2]) * 0.22) * 0.9 * sm(0, 6, z - s.bell[2]);

/** The canals of the ice city run between cut quays. All other water lies between natural banks. */
const quays = (s: Scenario) => s.land === 'ice' && s.id !== 'long' && !s.longMap;
function land(s: Scenario) {
  const y = s.yard, moats = quays(s) ? s.moats ?? [] : [], lines = (a: number, b: number, extra: number[]) => { const o = new Set<number>(extra); for (let v = a; v <= b + 0.01; v += 1) o.add(v); for (let v = a, d = 1; v > a - 130; v -= d, d *= 1.13) o.add(v); for (let v = b, d = 1; v < b + 130; v += d, d *= 1.13) o.add(v); const l = [...o].sort((p, q) => p - q); return l.filter((v, i) => extra.includes(v) || !((i && v - l[i - 1] < 0.25 && extra.includes(l[i - 1])) || (l[i + 1] - v < 0.25 && extra.includes(l[i + 1])))); };
  const cliff = [0.5, 0.95, 1.4, 1.85, 2.3, 2.8, 3.4], X = lines(y.x0 - 2, y.x1 + 2, [...moats.flatMap(m => [m.x0, m.x1]), ...cliff.flatMap(d => [y.x0 - d - 0.2, y.x1 + d + 0.2])]), Z = lines(y.z0 - 2, y.z1 + 6, [...moats.flatMap(m => [m.z0, m.z1]), ...cliff.map(d => y.z0 - d)]), k = new Kit(), pos: number[] = [], col: number[] = [], surf: number[] = [];
  const sea = s.land === 'sea', snow = !!s.snow, grass = C(snow ? '#dfe6ec' : sea ? '#aa966c' : '#657b4b'), dry = C(snow ? '#c9d3dc' : sea ? '#b69b73' : '#858451'), dirt = C(snow ? '#b7bcc0' : '#a08962'), path = C(snow ? '#a39c93' : '#b39a72'), rock = C(snow ? '#737a83' : sea ? SHORE.rock : '#7f7d76'), warm = C(snow ? '#8b9098' : sea ? SHORE.warm : '#96897a'), mud = C(snow ? '#8d9196' : '#5d4c38'), c = new THREE.Color(), b = s.build, place = placeOf(s), gravel = C('#5c5a50');
  for (const [k, v] of Object.entries(place?.tones ?? {})) ({ grass, dry, dirt, path, rock, warm, mud })[k as 'grass'].set(v!);
  const jit = (x: number, z: number): V3 => { const inY = (place?.river && z > place.river[0] - (place.ford ? 0.9 + WINDS : 0.9) && z < place.river[1] + (place.ford ? 0.9 + WINDS : 0.9)) || x > y.x0 - 0.4 && x < y.x1 + 0.4 && z > y.z0 - 0.4 && z < y.z1 + 1; const jx = inY ? 0 : (hash(Math.round(x * 10), Math.round(z * 10)) - 0.5) * 0.55, jz = inY ? 0 : (hash(Math.round(z * 10), Math.round(x * 10) + 5) - 0.5) * 0.5; return [x + jx, groundHeight(s, x + jx, z + jz), z + jz]; };
  const tone = (p: V3) => { const [x, , z] = p, n = vn(x * 0.4, z * 0.4, 4), m = vn(x * 0.13, z * 0.13, 6), d = Math.abs(x - pathX(s, z)) + (n - 0.5) * 1.4, worn = s.hills ? (inRect({ x0: -11, x1: 11, z0: -28, z1: -1 }, x, z) ? 0.7 : 0) : inRect(b, x, z, 0.6) ? 0.75 : inRect(y, x, z, -1) ? 0.3 : 0; c.copy(grass).lerp(dry, sm(0.35, 0.75, m)); c.lerp(dirt, clamp(worn + (n - 0.5) * 0.9, 0, 1) * 0.9); if (z > s.bell[2] - 1) c.lerp(path, 1 - (s.land === 'ice' ? sm(1.3, 3.1, d) : sm(0.7, 2.2, d))); for (const r of place?.wade ?? []) c.lerp(gravel, sm(-0.5, 0.4, -Math.max(r.x0 - x, x - r.x1, r.z0 - z, z - r.z1)) * 0.85); return c; };
  const a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), n3 = new THREE.Vector3();
  const steep = (p: V3, q: V3, r: V3) => { a3.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); b3.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]); return n3.crossVectors(a3, b3).normalize().y; };
  const ledges = s.terrain.filter(t => t.h[1] >= 1.1 && !t.as && t.c[1] - t.h[1] < .1);
  function toeShadow(p: V3, color: THREE.Color) {
    let gap = 2;
    for (const {c,h} of ledges) gap = Math.min(gap, Math.max(0, Math.abs(p[0]-c[0])-h[0], Math.abs(p[2]-c[2])-h[2]));
    const soil = (1 - sm(.06, 1.05, gap)) * (.76 + .24 * vn(p[0]*2, p[2]*2, 24));
    return color.lerp(dirt, soil * .62).multiplyScalar(1 - soil * .54);
  }
  // Beds of rock that dip a little, dark streaks where water runs down, moss low on the wall and on whatever juts out.
  const moss = C('#4a5a36'), wet = C('#34393a');
  const strata = ([x, h, z]: V3, f: number) => { const along = x * 0.35 + z, bed = h * 0.62 + 2.2 * vn(x * 0.05, z * 0.05, 31) + 0.06 * along, n = vn(Math.floor(bed) * 7.3, along * 0.09, 32), run = vn(along * 0.42, h * 0.05, 33), low = sm(7, 0.4, h); return c.copy(rock).lerp(warm, n).multiplyScalar(f * (0.84 + 0.5 * vn(bed * 2, along * 0.12, 34) + 0.012 * Math.min(18, h))).lerp(wet, sm(0.6, 0.86, run) * 0.55).lerp(moss, clamp(0.75 * low * vn(along * 0.3, h * 0.6, 35) + 0.55 * sm(0.62, 0.8, vn(along * 0.16, h * 0.22, 36)), 0, 0.8)); };
  // Rock or grass is decided for the whole square to avoid a sawtooth edge.
  const tri = (p: V3, q: V3, r: V3, cliff: boolean) => { const f = 0.925 + 0.15 * hash(Math.round(p[0] * 31 + r[0] * 17), Math.round(p[2] * 23 + r[1] * 41)); for (const v of [p, q, r]) { pos.push(...v); const t = cliff ? place?.strata ? strata(v, f) : c.copy(rock).lerp(warm, 0.5 + 0.5 * Math.sin(v[1] * 2.6 + v[0] * 0.3)).multiplyScalar(f) : toeShadow(v, tone(v)); col.push(t.r, t.g, t.b); surf.push(cliff ? (sea ? 2 : 7) : 10, 1, 0, 0); } };
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) { if (moats.some(m => inRect(m, (X[i] + X[i + 1]) / 2, (Z[j] + Z[j + 1]) / 2))) continue; const p = jit(X[i], Z[j]), q = jit(X[i], Z[j + 1]), r = jit(X[i + 1], Z[j + 1]), t = jit(X[i + 1], Z[j]); const cut = (steep(p, q, r) + steep(p, r, t)) / 2 < (place && snow ? 0.6 : 0.74); if ((i + j) % 2) { tri(p, q, r, cut); tri(p, r, t, cut); } else { tri(p, q, t, cut); tri(q, r, t, cut); } }
  const D = MOAT.depth;
  for (const { horizontal, start, end, line, side } of banksOf(moats)) {
    const n = Math.max(1, Math.round((end - start) / .9)), size = (end - start) / n;
    for (let i = 0; i < n; i++) {
      const at = start + (i + .5) * size, edge = line + side * .14;
      const c = STONE.ice[(i + (side > 0 ? 1 : 0)) % 3];
      k.box(horizontal ? size - .02 : .3, D, horizontal ? .3 : size - .02,
        { s: 'stone', c, at: [horizontal ? at : edge, -D / 2 - .005, horizontal ? edge : at] }, .04);
    }
  }
  for (const m of moats) k.box(m.x1 - m.x0, .1, m.z1 - m.z0,
    { c: '#174a5c', at: [(m.x0 + m.x1) / 2, -D, (m.z0 + m.z1) / 2] }, .01);
  const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute('position', f(pos, 3)); g.setAttribute('aCol', f(col, 3)); g.setAttribute('aS', f(surf, 4)); g.setAttribute('aOff', f(pos.map(() => 0), 3)); g.computeVertexNormals();
  return { ground: g, edges: banksOf(s.moats ?? []), banks: moats.length ? k.done() : null, look: { tone: (p: V3) => toeShadow(p, tone(p)), mud: `#${mud.getHexString()}`, silt: s.land === 'ice' ? '#1d6f8c' : sea ? '#8a7f5c' : snow ? '#39403c' : place?.ford ? '#5f5842' : '#2f3320', stones: s.land === 'ice' ? ['#dfeaf2', '#b9d3e2', '#9cc3d8'] : snow ? ['#8d9196', '#767b81', '#a3a7ab'] : place?.ford ? ['#8b8778', '#77756c', '#9b9482', '#696861', '#8f7f69', '#a39d8c'] : ['#7d7a70', '#8d8676', '#6b6a63', '#978f7d'], reeds: !snow && !sea } satisfies Look };
}
/** Height of the ground as it is drawn. Between its corners it can lie well off `groundHeight`. */
export function drawnHeight(ground: THREE.BufferGeometry) {
  const p = ground.attributes.position.array, cells = new Map<string, number[]>();
  for (let t = 0; t < p.length; t += 9) {
    if (Math.max(p[t + 1], p[t + 4], p[t + 7]) < 1e-3) continue; // level, like everything that is not in here
    const x0 = Math.floor(Math.min(p[t], p[t + 3], p[t + 6])), x1 = Math.floor(Math.max(p[t], p[t + 3], p[t + 6])), z0 = Math.floor(Math.min(p[t + 2], p[t + 5], p[t + 8])), z1 = Math.floor(Math.max(p[t + 2], p[t + 5], p[t + 8]));
    if (x1 - x0 > 6 || z1 - z0 > 6) continue; // far out in the country, where nobody digs
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i + ',' + j, had = cells.get(k); if (had) had.push(t); else cells.set(k, [t]); }
  }
  return (x: number, z: number) => {
    let top = 0;
    for (const t of cells.get(Math.floor(x) + ',' + Math.floor(z)) ?? []) {
      const ax = p[t], az = p[t + 2], bx = p[t + 3] - ax, bz = p[t + 5] - az, cx = p[t + 6] - ax, cz = p[t + 8] - az, d = bx * cz - cx * bz; if (!d) continue;
      const u = ((x - ax) * cz - cx * (z - az)) / d, v = (bx * (z - az) - (x - ax) * bz) / d;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) top = Math.max(top, p[t + 1] + u * (p[t + 4] - p[t + 1]) + v * (p[t + 7] - p[t + 1]));
    }
    return top;
  };
}
/** Rings of green slabs round a middle stone, worn a little uneven. In the royal city they are white and black marble. */
function paving(k: Kit, [x, y, z]: V3, radius: number, royal: boolean) {
  const rings = Math.max(2, Math.round(radius / .55)), wide = radius / (rings + .15), gap = .012, edge = .018;
  for (let ring = 0; ring <= rings; ring++) {
    const r0 = ring ? (ring - .35) * wide : 0, r1 = Math.min(radius, (ring + .65) * wide), n = ring ? Math.round(2 * Math.PI * (r0 + r1) / 2 / .72) : 1;
    if (r1 - r0 < .1) continue;
    for (let i = 0; i < n; i++) {
      const id = ring * 31 + i, top = .03 + .012 * hash(id, 3), turn = ring * .37, steps = ring ? 4 : 18, pts: number[][] = [];
      const a0 = turn + i / n * 2 * Math.PI, a1 = turn + (i + 1) / n * 2 * Math.PI;
      const at = (s: number, out: boolean, inset: number, h: number) => { const r = out ? r1 - gap - inset : ring ? r0 + gap + inset : 0, d = ring ? (gap + inset) / Math.max(r, .1) : 0, a = a0 + d + (a1 - a0 - 2 * d) * s / steps; return [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r]; };
      const quad = (p: number[], q: number[], r: number[], t: number[]) => pts.push(p, q, r, p, r, t);
      for (let s = 0; s < steps; s++) {
        quad(at(s, false, edge, top), at(s + 1, false, edge, top), at(s + 1, true, edge, top), at(s, true, edge, top));
        quad(at(s, true, edge, top), at(s + 1, true, edge, top), at(s + 1, true, 0, -.04), at(s, true, 0, -.04));
        if (ring) quad(at(s + 1, false, edge, top), at(s, false, edge, top), at(s, false, 0, -.04), at(s + 1, false, 0, -.04));
      }
      if (ring) for (const [s, flip] of [[0, false], [steps, true]] as const) { const f = [at(s, false, edge, top), at(s, true, edge, top), at(s, true, 0, -.04), at(s, false, 0, -.04)]; if (flip) f.reverse(); quad(f[0], f[1], f[2], f[3]); }
      k.raw(pts, { s: 'stone', slab: !royal ? 'green' : ring % 2 ? 'black' : 'marble', c: royal ? '#d5d2cb' : '#ffffff' });
    }
  }
}
/** Tall boxes become crags, low ones cut stone steps. Both keep the true outline people bump into. */
function rocks(boxes: Box[]) {
  const k = new Kit(); for (const [bi, t] of boxes.entries()) {
    const [cx, cy, cz] = t.c, [hx, hy, hz] = t.h, top = cy + hy;
    if (hy < 1.1) { const n = Math.max(1, Math.round((hx * 2) / 1.25)), m = Math.max(1, Math.round((hz * 2) / 1.1)); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { if (j < m - 2 && boxes.some(o => o !== t && o.h[1] < 1.1 && o.c[1] + o.h[1] > top && Math.abs(o.c[2] - (cz - hz + ((j + 0.5) * hz * 2) / m)) < o.h[2] - 0.6)) continue; k.box((hx * 2) / n - 0.012, hy * 2, (hz * 2) / m - 0.012, { s: 'stone', slab: 'cream', c: ['#d3c8b2', '#cabfa9', '#d8ceba', '#cdc4b0'][Math.floor(hash(i + bi * 9, j) * 4)], at: [cx - hx + ((i + 0.5) * hx * 2) / n, cy - 0.001 * ((i + j) % 2), cz - hz + ((j + 0.5) * hz * 2) / m] }, 0.03); } continue; }
    const cell = 0.62, R = (a: number, b: number) => hash(Math.round(a * 40) + bi * 7, Math.round(b * 40)), P = (x: number, y: number, z: number): V3 => { // x y z in -1..1
      const wx = cx + x * hx, wy = cy + y * hy, wz = cz + z * hz, up = (y + 1) / 2, e = Math.max(Math.abs(x), Math.abs(z)), r = R(wx + wy * 3.1, wz - wy * 2.3), s = R(wz * 1.7 + wy, wx - wy); const lip = y > 0.99 ? (e > 0.98 ? -0.16 - r * 0.3 : -0.02 + (e < 0.8 ? r * 0.05 : -r * 0.1)) : 0, out = Math.abs(x) > 0.99 || Math.abs(z) > 0.99 ? 0.02 + (1 - up) * 0.16 + (r - 0.4) * 0.26 : 0, strata = Math.sin(wy * 5.5 + r) * 0.05;
      return [wx + (Math.abs(x) > 0.99 ? Math.sign(x) * (out + strata) : (s - 0.5) * 0.3), wy + lip + (Math.abs(y) < 0.99 ? (s - 0.5) * 0.3 : 0), wz + (Math.abs(z) > 0.99 ? Math.sign(z) * (out + strata) : (r - 0.5) * 0.3)]; };
    const face = (u: number, v: number, f: (a: number, b: number) => V3, flip: boolean) => { for (let i = 0; i < u; i++) for (let j = 0; j < v; j++) { const q = (a: number, b: number) => f((a / u) * 2 - 1, (b / v) * 2 - 1), p = [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)], c = ['#797873', '#727371', '#858477', '#817c72'][Math.floor(R(p[0][0] + p[0][1], p[0][2] + 3) * 4)]; const t1 = [p[0], p[1], p[2]], t2 = [p[0], p[2], p[3]]; k.raw((flip ? [...t1.reverse(), ...t2.reverse()] : [...t1, ...t2]) as number[][], { s: 'rock', c }); } };
    const nx = Math.max(2, Math.round((hx * 2) / cell)), ny = Math.max(2, Math.round((hy * 2) / cell)), nz = Math.max(2, Math.round((hz * 2) / cell));
    face(nx, ny, (a, b) => P(a, b, 1), false); face(nx, ny, (a, b) => P(a, b, -1), true); face(nz, ny, (a, b) => P(1, b, a), true); face(nz, ny, (a, b) => P(-1, b, a), false); face(nx, nz, (a, b) => P(a, 1, b), true);
  }
  return boxes.length ? k.done() : null;
}
const camp = (k: Kit, x: number, z: number, i: number) => {
  const a = hash(i, 4) * 0.8 - 0.4, L = 1.5, W = 1.35, H = 2.0, cols = i % 2 ? ['#8f3526', '#d8c9a8'] : ['#2f3438', '#b8452e'], R = (p: number[]): number[] => [x + p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], z - p[0] * Math.sin(a) + p[2] * Math.cos(a)];
  for (const s of [-1, 1]) for (let j = 0; j < 6; j++) { const z0 = -L + (j * L) / 3, z1 = z0 + L / 3, o = [0, H, z0], p = [0, H, z1], q = [s * W, 0.1, z1], r = [s * W, 0.1, z0], mid = (u: number[], v: number[]) => [(u[0] + v[0]) / 2 - s * 0.09, (u[1] + v[1]) / 2 - 0.1, (u[2] + v[2]) / 2], m0 = mid(o, r), m1 = mid(p, q), t = [o, p, m1, o, m1, m0, m0, m1, q, m0, q, r].map(R); k.raw(s > 0 ? t : t.reverse(), { c: cols[j % 2] }); }
  for (const e of [-1, 1]) { const t = [[0, H, e * L], [-W, 0.1, e * L], [-0.3 * (e > 0 ? 1 : 0), 0.05, e * L]].map(R), u = [[0, H, e * L], [0.3 * (e > 0 ? 1 : 0), 0.05, e * L], [W, 0.1, e * L]].map(R); k.raw(e > 0 ? [...t, ...u] : [...t, ...u].reverse(), { c: cols[0] }); const pt = R([0, 0, e * (L + 0.05)]); k.pole(0.04, 0.05, 2.5, 6, { c: COL.dark, s: 'wood', at: [pt[0], 1.2, pt[2]] }); }
};

// Staggered fans of boughs with a heavier, shaded underside. Thin outer
// tips take the gusts while inner branches stay anchored to the trunk.
function fir(high: boolean) {
  const k = new Kit(), rows = high ? 11 : 8;
  k.pole(.036, .153, 4.35, 9, { s: 'bark', c: '#674734', at: [0, 2, 0] });
  for (let j = 0; j < rows; j++) {
    const t = j / rows, n = Math.round(9 - 4*t), y = 1.18 + t*3.31;
    for (let i = 0; i < n; i++) {
      const a = i*2*Math.PI/n + j*2.4, c = Math.cos(a), s = Math.sin(a);
      const l = (1.32 - t*1.1)*(.72 + hash(i,j+41)*.42);
      const point = (r: number, w: number, up: number) =>
        [l*(c*r - s*w), y + up + .24*t*r, l*(s*r + c*w), 0, 0, 0, r*.25];
      const base = point(0,0,.18), left = point(.49,-.27,-.15), right = point(.49,.27,-.15);
      const spine = point(.53,0,.033), tip = point(1,0,-.23-.19*hash(i,j));
      const color = ['#243a31','#304735','#394f38','#415b40','#596c42'][Math.floor(t*3.6+hash(j,i))];
      k.raw([base,left,spine, base,spine,right, left,tip,spine, spine,tip,right], { s: 'grass', c: color });
      if (high) for (const e of [-1,1]) {
        const out = point(.78,e*.31,-.34), side = e < 0 ? left : right;
        k.raw([spine,side,out, spine,out,point(.89,e*.12,-.25)], { s: 'grass', c: color });
      }
    }
  }
  k.pole(.008,.159,.57,7,{ c:'#53663f', at:[0,4.32,0] });
  return k.done();
}

/** The yard that last said what stone looks like. An older one that is cleared away later must not change it. */
let iceOf: World | undefined;
/** Trodden, churned and dug snow. */
const SLUSH = ['#b9cad5', '#a3b8c6', '#8ea6b6'];
/** The side of a patch of loose grass that is drawn or left out as one. */
const GROVE = 20;
/** On Low the grass is one mesh: what the squares save there is less than their calls cost. */
const grove = () => graphics.now.detail ? GROVE : Infinity;
export class World {
  water?: ReturnType<typeof waterSurface>;
  /** Everything that turns a square hole into a bank with water in it. */
  private shore!: Shore;
  private look!: Look;
  private fixedWater: Rect[] = [];
  private dug: Rect[] = [];
  private rise: (x: number, z: number) => number = () => 0;
  private fords: Rect[] = [];
  private bankParts: Batch[] = [];
  /** For whatever heaves the ground up, see holes.ts. */ turf?: Turf;
  private bankSoil!: THREE.MeshStandardMaterial;
  private quality: WaterQuality;
  column?: Column;
  castle?: CastleView;
  /** A landscape made for this stop alone. It stands in for everything in `common`. */
  country?: Landscape;
  private readonly common = new THREE.Group();
  /** A place is on its way or here. */
  private own = false;
  private spare?: import('./retinue.ts').Retinue;
  private seen?: unknown;
  /** What hangs on the two old castles, and what moves round them. */
  private old?: OldCastle;
  private lit: Flame[] = [];
  get hearths() { return this.old?.hearths ?? []; }
  group = new THREE.Group(); sun = new THREE.DirectionalLight(); hemi = new THREE.HemisphereLight(); points: THREE.PointLight[] = []; fog: THREE.Fog; sky: Sky; torches: Flame[] = []; env: THREE.Texture | null = null; private rain: THREE.LineSegments | THREE.Points | null = null; private dome: THREE.Mesh; private junk: { dispose(): void }[] = []; private flash = 0; private grassB: Cells | null = null; private tufts: THREE.Matrix4[] = []; private cloth: Batch; private clothAt: { m: THREE.Matrix4; c: THREE.Color; turn: boolean; k: number; h?: number; p: V3 }[] = []; private w: Weather; s: Scenario;
  // Fitted scenery reuses the exact placement transforms of its fallback.
  private scenery = new Map<string, THREE.Matrix4[]>();
  private fallback: Batch[] = [];
  private groundCover = new Map<string, Batch>();
  private raiderCloth?: Batch;
  private sceneryReady = false;
  private shelves: Batch[] = [];
  private stones: THREE.Matrix4[] = [];
  private detailedGrass?: Cells;
  private readonly fullFoliage: boolean;
  private meadow?: ReturnType<typeof meadow>;
  private forest?: ReturnType<typeof woodland>;
  private orchard?: ReturnType<typeof woodland>;
  private border?: ReturnType<typeof plantBeds>;
  private occupied: Piece[] = [];
  private place(name: string, x: number, y: number, z: number, yaw = 0, sx = 1, sy = 1, sz = 1) {
    if (!this.scenery.has(name)) this.scenery.set(name, []);
    this.scenery.get(name)!.push(
      new THREE.Matrix4()
        .makeRotationY(yaw)
        .scale(new THREE.Vector3(sx, sy, sz))
        .setPosition(x, y, z),
    );
  }
  private get scanned() { return this.s.land !== 'ice' && !!(this.column || this.fullFoliage); }
  /** Gets the plants and rock on their way together with the kit, though they are only put up after it. */
  hurry() { if (typeof Image === 'undefined') return; void foliageMap(); if (this.scanned) void outcropMap(); }
  /** The parts of the kit that stand about here. */
  get parts(): import('./field-kit.ts').Part[] { return ['yard', 'land', ...(this.column?.parts ?? (this.castle ? ['castle' as const] : []))]; }
  /** How much of the ground's pictures this country shows. */
  get soils() { const { s } = this, low = chapter(s.id) ? 1.1 : .5; return s.id === 'edrun-tower' ? SOILS.marble : s.terrain.some(t => t.h[1] < low) ? SOILS.steps : s.snow || s.land === 'ice' || s.land === 'sea' ? SOILS.far : SOILS.hills; }
  installKit(kit: import('./retinue.ts').Retinue) {
    if (this.sceneryReady) return;
    this.castle?.installKit(kit);
    this.column?.installKit(kit);
    this.spare = kit;
    if (this.own) return this.fly(kit);
    if (this.s.land !== 'ice') for (const [key, b] of this.groundCover) {
      const model = kit.get('land_' + key);
      if (model) b.install(model);
    }
    // The objective and camps share one fallback draw. Replace it atomically.
    if (![...this.scenery.keys(), 'flag', 'raider'].every((key) => kit.has('land_' + key))) return;
    const add = (b: Batch) => {
      this.common.add(b.mesh);
      this.junk.push(b);
      return b;
    };
    for (const [key, at] of this.scenery) {
      const b = add(Batch.still(new THREE.BufferGeometry(), {}, at));
      b.install(kit.get('land_' + key)!);
      if (key === 'crag') this.shelves.push(b);
    }
    if (kit.has('land_grass')) {
      // Preserve the thin blades between rich clumps. Use the same grooming
      // pass for both so late loads never grow through already placed pieces.
      this.detailedGrass = this.spread(new Cells(new THREE.BufferGeometry(), grove(), { cast: false }));
      this.detailedGrass.install(kit.get('land_grass')!);
      this.groom(this.occupied);
    }
    this.fly(kit);
    for (const b of this.fallback) b.mesh.visible = false;
    this.sceneryReady = true;
    if (typeof Image !== 'undefined') {
      let active = true;
      this.junk.push({ dispose: () => { active = false; this.border?.dispose(); } });
      const ledge = kit.get('land_crag')?.geometry;
      // The rock scan is over a megabyte, so phones only fetch it for the campaign.
      const stone = (this.scanned ? outcropMap() : Promise.resolve(null)).then((atlas) => {
        if (!active || !atlas) return ledge;
        return this.dressRocks(atlas) ?? ledge;
      });
      void Promise.all([foliageMap(),stone]).then(([map,face]) => {
        if (!active || !map) return;
        const beds = [...roadsides(this.s, this.fullFoliage, face), ...(chapter(this.s.id) || this.s.land === 'ice' ? [] : ledgeIvy(this.s, cragFront)), ...yardEdges(this.s, this.fullFoliage)];
        if (!beds.length) return;
        this.border = plantBeds(this.common, beds, map, this.fullFoliage);
      });
    }
  }
  private spread(c: Cells) { this.common.add(c.mesh); this.junk.push(c); return c; }
  private fly(kit: import('./retinue.ts').Retinue) {
    const ours = kit.get('land_flag'), theirs = kit.get('land_raider');
    if (!ours || !theirs || this.raiderCloth) return;
    this.cloth.install(ours);
    this.raiderCloth = new Batch(new THREE.BufferGeometry());
    this.raiderCloth.install(theirs);
    this.group.add(this.raiderCloth.mesh);
    this.junk.push(this.raiderCloth);
  }
  /** Swaps in the landscape made for this stop. Without its files the usual hillside takes over. */
  private async settle(high: boolean) {
    let gone = false;
    this.own = true;
    this.common.visible = false;
    this.column?.open(true);
    this.junk.push({ dispose: () => { gone = true; this.country?.dispose(); } });
    try {
      const place = await Landscape.open(this.s, high);
      if (gone) return place.dispose();
      this.country = place;
      this.group.add(place.group);
      this.castle?.clad(place.cladding);
      this.furnish(place);
      place.groom(this.occupied);
    } catch (error) {
      if (gone) return;
      console.warn('Using the usual hillside', error);
      this.own = false;
      this.common.visible = true;
      this.column?.open(false);
      if (this.spare) this.installKit(this.spare);
    }
  }
  /** The fires and flags that still stand. */
  private furnish(place: Landscape) {
    this.torches = place.fires;
    this.clothAt = place.flags.map(({ p, size, raid }) => ({ m: new THREE.Matrix4(), c: C(raid ? COL.ember : COL.verd), turn: raid, k: size, h: size, p }));
  }
  // Keep the authored mill towers and all collision boxes. Switch the
  // original scenery off only after the replacement texture is available.
  private dressRocks(atlas: THREE.Texture) {
    const mat = stoneFinish(atlas);
    this.junk.push(mat);
    const stamp = (shape: THREE.BufferGeometry, at: THREE.Matrix4[], surface = mat) => {
      const group = new THREE.InstancedMesh(shape, surface, at.length);
      at.forEach((m,i) => group.setMatrixAt(i,m));
      group.name = shape.name;
      group.raycast = () => {};
      group.castShadow = group.receiveShadow = true;
      this.common.add(group);
      this.junk.push(shape, group);
    };
    const forms = new Map<'ridge'|'moss'|'shale'|'boulder',THREE.Matrix4[]>();
    this.stones.forEach((matrix,i) => {
      const p = new THREE.Vector3(), size = new THREE.Vector3();
      matrix.decompose(p,new THREE.Quaternion(),size);
      const kind = size.x > 1.1 ? 'ridge' : size.x > .52 ? 'boulder' : i%2 ? 'moss' : 'shale';
      if (!forms.has(kind)) forms.set(kind,[]);
      // The moss scans have a definite upper surface. Retain the sampled
      // elevation and footprint but turn around the vertical axis only.
      forms.get(kind)!.push(new THREE.Matrix4().makeRotationY(i*2.4).scale(size).setPosition(p));
    });
    for (const [kind,at] of forms) stamp(reliefMesh(kind,true),at);
    const small = this.groundCover.get('rock');
    if (small && forms.size) small.mesh.visible = false;
    if (this.column?.millTowers || this.s.land === 'sea' || !chapter(this.s.id)) return;
    const carved = chapter(this.s.id) === 6 ? this.s.terrain.filter(t => t.h[0] <= .5) : [];
    const platforms = this.s.terrain.filter(t => !t.as && !carved.includes(t));
    if (!platforms.length) return;
    const face = reliefMesh('slab',false,true);
    const { yard } = this.s, top = new GroundContacts(Math.max(28, yard.x1 - yard.x0, yard.z1 - yard.z0), this.fullFoliage ? 512 : 256);
    for (const matrix of this.stones) {
      const p = new THREE.Vector3().setFromMatrixPosition(matrix);
      const size = new THREE.Vector3().setFromMatrixScale(matrix);
      if (platforms.some(({c,h}) => Math.abs(p.x-c[0])<h[0] && Math.abs(p.z-c[2])<h[2] && Math.abs(p.y-c[1]-h[1])<.25))
        top.stamp(p.x,p.z,size.x,size.z);
    }
    if (chapter(this.s.id) === 6) {
      // Memorials sit between the pines and braziers beyond the build strip.
      const markers = platforms.map(({c,h}) => {
        const side = Math.sign(c[0]);
        const x = c[0] - side*.96, z = c[2]+.89;
        top.stamp(x,z,.92,.53,-side*.53,.71);
        top.stamp(side*6.21,1.68,.72,.72);
        return new THREE.Matrix4().makeRotationY(-side*.53)
          .scale(new THREE.Vector3(.85,side>0 ? 1.32 : 1.12,.46))
          .setPosition(x,c[1]+h[1]+(side>0?.59:.49),z);
      });
      markers.push(...carved.map(({c,h}) => new THREE.Matrix4().makeScale(h[0]*2,h[1]*2.05,h[2]*2).setPosition(...c)));
      stamp(reliefMesh('rune'),markers);
      for(const m of wolfTrees(this.s)) top.stamp(m.elements[12],m.elements[14],.89,.89,0,.45);
    }
    const ledge = stoneFinish(atlas);
    const crag = placeOf(this.s)?.crag;
    if (crag) { ledge.color.set(crag.tint); mat.color.set(crag.tint).lerp(C('#ffffff'), .35); }
    void cliffMap().then(cliff => { if (cliff) cragged(ledge, cliff); });
    if (this.s.snow) snowed(ledge);
    if (crag ? crag.turf : !chapter(this.s.id)) void turfMap().then((turf) => { if (turf) turfed(ledge, turf, true); });
    this.junk.push(ledge,top.bind(ledge));
    stamp(face, platforms.map(({c,h},i) =>
      new THREE.Matrix4().makeRotationY(i%2 ? Math.PI : 0).scale(new THREE.Vector3(2*h[0],2*h[1],2*h[2])).setPosition(...c)),ledge);
    for (const batch of this.shelves) batch.mesh.visible = false;
    return face;
  }
  private scars?: THREE.InstancedMesh;
  private lastMark?: SimEvent | null;
  /** Craters and burnt ground, and the clods thrown out of them. The middle and the radius of each crater are kept for the grass. */
  private craters?: Patches; private thrown?: Clods; private hollows: V3[] = []; private mouths: readonly V3[] = []; private pits: readonly V3[] = [];
  private get maxScars() { return this.s.id === 'long' ? SCAR_LIMIT : !this.fullFoliage ? 90 : 280; }
  private palette = new THREE.Color();
  constructor(s: Scenario, high: boolean, quality: WaterQuality = high ? 'high' : 'low') {
    this.fullFoliage = high; this.quality = quality;
    // Only the renderer uses the original chapter for its landscapes and buildings.
    if (s.campaignSite) s = { ...s, id: s.campaignSite };
    if (s.convoy || s.campaignSite) {
      this.column = new Column(s);
      this.group.add(this.column.group);
      this.junk.push(this.column);
    }
    this.s = s; const w = (this.w = s.weather ?? { rain: 0, wind: [1.5, 0.5], sky: 'day' }), place = placeOf(s), K = (this.sky = { ...SKY[w.sky], ...place?.light, ...airOf(s, w.sky), ...landscapeAir(s) }), icy = s.land === 'ice', y = s.yard, g = this.group, cx = (y.x0 + y.x1) / 2, cz = (y.z0 + y.z1) / 2; this.fog = new THREE.Fog(C(K.low).lerp(C(K.mid), 0.45), s.view ? K.near * 2 : K.near, s.view ? K.far * 1.8 : K.far);
    if (icy) { K.peak = `#${C(K.peak).lerp(C(K.snow), 0.5).getHexString()}`; K.under = `#${C(K.under).lerp(C(K.fill), 0.55).getHexString()}`; }
    soilField.uSoil.value = icy || s.snow ? 0 : s.land === 'sea' ? -1 : 1; uniforms.uIce.value = Number(icy); snowbound(icy); iceOf = this;
    const dm = new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }', fragmentShader: DOME_F, side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: C(K.top) }, mid: { value: C(K.mid) }, low: { value: C(K.low) }, disc: { value: C(K.disc) }, sun: { value: new THREE.Vector3(...K.sun).multiply(new THREE.Vector3(1, 0.62, -1)) }, stars: { value: w.sky === 'night' ? 0.9 : w.sky === 'dusk' ? 0.25 : 0 }, cloud: { value: w.sky === 'storm' ? 1 : Math.min(0.9, w.rain) }, uTime: uniforms.uTime } });
    // The picture of clouds is left out where a flat, smoky sky of the place's own is wanted; the renderer keeps the plain dome for 'night'.
    if (place?.overcast) this.w = { ...w, sky: 'night' };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), dm); this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.dome.raycast = () => {}; g.add(this.dome); this.junk.push(dm, this.dome.geometry);
    const span = Math.max(y.x1 - y.x0, y.z1 - y.z0) / 2 + (hasLandscape(s) ? 6 : 3.5); this.sun.position.set(cx + K.sun[0] * (s.view ? 3.6 : 1.5), K.sun[1] * (s.view ? 3.6 : 1.5), cz + K.sun[2] * (s.view ? 3.6 : 1.5)); this.sun.target.position.set(cx, 0, cz); this.sun.color.set(K.light); this.sun.intensity = K.power; this.sun.castShadow = true; const sc = this.sun.shadow; Object.assign(sc.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: s.view ? 170 : 80 }); sc.camera.updateProjectionMatrix(); sc.bias = -0.0005; sc.normalBias = 0.035; this.finest = high ? 4096 : 1024; g.add(this.sun, this.sun.target);
    this.hemi.color.set(K.fill); this.hemi.groundColor.set(K.under); this.hemi.intensity = K.amb; g.add(this.hemi); for (let i = 0; i < 4; i++) { const p = new THREE.PointLight('#ff9a4a', 0, 11, 1.7); this.points.push(p); g.add(p); }
    uniforms.uLamp.value = K.lamp; uniforms.uWet.value = icy ? 0 : Math.min(1, w.rain * 1.1); uniforms.uWind.value.set(w.wind[0], 0, w.wind[1]).multiplyScalar(1 / 9); if (uniforms.uWind.value.length() < 0.16) uniforms.uWind.value.set(0.15, 0, 0.06); air.uLight.value.set(K.light).lerp(C('#ffffff'), 0.55).multiplyScalar(K.power * 0.1).add(C(K.fill).multiplyScalar(K.amb * 0.16));
    g.add(this.common);
    const add = (b: Batch) => { this.common.add(b.mesh); this.junk.push(b); return b; }, seen = beyond(s), l = land(seen); const terrain = add(Batch.still(l.ground, { cast: high })); if (l.banks) add(Batch.still(l.banks)); if (s.fixed || (!this.column?.millTowers && s.terrain.some(t => t.as && t.as !== 'tree'))) { this.castle = new CastleView(s, high); g.add(this.castle.group); this.junk.push(this.castle); } const stone = s.terrain.filter(t=>!t.as);
    // Outside the campaign tall rock is built at its real size, and only steps are cut stone.
    const plain = !chapter(s.id), step = plain ? 0.5 : 1.1;
    const low = rocks(stone.filter(t=>t.h[1]<step)), ledges = stone.filter(t=>t.h[1]>=step);
    if(plain && ledges.length) {
      const rock = fx.clone();
      rock.onBeforeCompile = fx.onBeforeCompile;
      rock.customProgramCacheKey = fx.customProgramCacheKey;
      this.junk.push(rock);
      add(Batch.still(crags(ledges, s.land === 'sea' ? SHORE : s.land === 'ice' ? GLACIER : place?.strata ? LEDGE : GORGE), { cast: high, mat: rock }));
      if (typeof Image !== 'undefined' && !s.snow) void turfMap().then((turf) => { if (turf) turfed(rock, turf); });
    }
    if(low) this.shelves.push(add(Batch.still(low)));
    const r=plain ? null : rocks(ledges);
    if(r) this.fallback.push(add(Batch.still(r)));
    if (!plain && !this.column?.millTowers) for(const {c,h} of ledges) this.place(s.land==='sea'?'coast':'crag', ...c, 0, h[0]*2,h[1]*2,h[2]*2);
    // Coastal shelves sit below the court and outside the playable bounds.
    if (s.land === 'sea') add(Batch.still(crags(shoreline(y), SHORE, true), { cast: high }));
    this.scatter(add, high, l.ground);
    {
      const field = new GroundContacts(Math.max(58, y.x1 - y.x0 + 20, y.z1 - y.z0 + 20), high ? 1024 : 512, cx, cz);
      for (const { c, h } of stone) if (c[1] - h[1] < 0.1) field.stamp(c[0], c[2], 2 * h[0], 2 * h[2], 0, 0.58, true);
      const size = new THREE.Vector3();
      for (const m of this.stones) {
        const [x, top, z] = m.elements.slice(12);
        size.setFromMatrixScale(m);
        if (Math.abs(top - groundHeight(s, x, z)) < size.y * 0.5) field.stamp(x, z, size.x, size.z, 0, 0.56);
      }
      const soil = fx.clone();
      soil.onBeforeCompile = fx.onBeforeCompile;
      soil.customProgramCacheKey = fx.customProgramCacheKey;
      this.rise = drawnHeight(l.ground); this.look = l.look; this.shore = new Shore(l.look.mud, l.look.silt, s.land === 'sea' ? { area: { x0: y.x0 - 9, x1: y.x1 + 9, z0: y.z0 - 9, z1: y.z1 + 12 }, height: (x, z) => groundHeight(s, x, z) } : undefined, place?.ford ? { level: waterline(s), yard: y, river: place.river!, crossings: crossings(s) } : undefined);
      this.fords = this.shore.ford?.crossings ?? [];
      // the banks carry on the ground's own colours and grass, but round off smoothly
      const bank = this.bankSoil = fx.clone();
      bank.onBeforeCompile = fx.onBeforeCompile;
      bank.customProgramCacheKey = fx.customProgramCacheKey;
      bank.flatShading = false;
      const heaved = turfOf(); this.turf = { mat: heaved, tone: l.look.tone, grows: l.look.reeds && !icy }; this.junk.push(heaved);
      this.shore.bind(soil); this.shore.bind(bank);
      this.junk.push(soil, bank, field.bind(soil), field.bind(bank), this.shore);
      pitted(soil); terrain.mesh.material = soil;
      if (typeof Image !== 'undefined' && !s.snow) void turfMap().then((turf) => { if (turf) { turfed(soil, turf); turfed(bank, turf); turfed(heaved, turf); } });
      this.fixedWater = quays(s) ? [] : seen.moats ?? [];
      this.flood();
      if (this.shore.ford) add(Batch.still(fordStones(this.shore.field!, this.look, this.shore.ford), { mat: fxCloth, cast: high })); // digging moves none of them
    }
    this.peaks();
    if (s.moats?.length || s.land === 'sea') { // the ice city has canals, and its bay shares their plane
      const water = this.water = waterSurface(seen, l.edges, K, quality, quays(s) ? undefined : this.shore);
      this.common.add(water.mesh);
      this.junk.push(water);
    }
    this.cloth = this.scene(add);
    g.add(this.cloth.mesh);
    const around = surroundings(s);
    if (around) add(Batch.still(around, { cast: high }));
    if (this.castle && (place?.strata || place?.meadow)) { this.old = new OldCastle(s, high, K, this.fog, this.rise); this.common.add(this.old.group); this.junk.push(this.old); this.lit = this.torches; this.torches = [...this.lit, ...this.old.torches]; }
    const field = wheatField(s, high, uniforms.uTime);
    if (field) { this.common.add(field.mesh); this.junk.push(field); }
    for (const [i, [x, y, z, size]] of (place?.fires ?? []).entries()) this.torches.push({ x, y, z, k: Math.min(1, size), r: size * 0.8, seed: hash(i, 19) });
    if (hasLandscape(s) && typeof Image !== 'undefined') void this.settle(high);
    {
      const geo = new THREE.CircleGeometry(1, 13), pos = geo.attributes.position;
      for (let i = 1; i < pos.count; i++) { const k = 0.76 + hash(i % 13, 31) * 0.38; pos.setXY(i, pos.getX(i)*k, pos.getY(i)*k); }
      geo.rotateX(-Math.PI / 2);
      // soft, ragged edges, so overlapping marks run together
      const px = new Uint8Array(64 * 64 * 4); for (let i = 0; i < 4096; i++) { const u = (i % 64 + .5) / 32 - 1, v = (Math.floor(i / 64) + .5) / 32 - 1, d = Math.hypot(u, v) + (vn(u * 5 + 9, v * 5 + 9, 51) - .5) * .7; px[i * 4 + 1] = 255 * (1 - sm(.35, .92, d)) * (1 - sm(.85, 1, Math.hypot(u, v))); }
      const soft = new THREE.DataTexture(px, 64, 64); soft.magFilter = soft.minFilter = THREE.LinearFilter; soft.needsUpdate = true; this.junk.push(soft);
      const mat = new THREE.MeshStandardMaterial({ alphaMap: soft, transparent:true, opacity: s.id === 'long' ? 0.72 : 0.6, depthWrite:false, roughness: 1 - 0.6 * Math.min(1, w.rain * 1.2) }); pitted(mat);
      this.scars = new THREE.InstancedMesh(geo, mat, this.maxScars * 3);
      this.scars.frustumCulled = false; this.scars.count = 0; this.scars.receiveShadow = true; this.scars.raycast = () => {};
      const n = Math.min(this.maxScars, high ? 140 : 60); this.craters = new Patches(n); this.thrown = new Clods({ heaps: 1, clods: n * 9, crumbs: n * 16 }); earth.earthSnow.value = Number(!!s.snow || icy);
      g.add(this.scars, this.craters.mesh, this.thrown.group); this.junk.push(this.scars, geo, mat, this.craters, this.thrown);
    }
    if (s.snow) {
      const n = Math.round((high ? 1500 : 600) * (icy ? 0.4 + 2.2 * w.rain : 1)), geometry = new THREE.BufferGeometry(), seeds = Float32Array.from({ length: n * 3 }, (_, i) => hash(i, 47));
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 3));
      const material = new THREE.ShaderMaterial({ vertexShader: SNOW_V, fragmentShader: 'varying float vA; uniform vec3 tint; void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(tint, vA * 0.75 * (1.0 - smoothstep(0.2, 0.5, d))); }', transparent: true, depthWrite: false, uniforms: { uTime: uniforms.uTime, uWind: uniforms.uWind, at: { value: new THREE.Vector3() }, tint: { value: C(K.low).lerp(C('#ffffff'), 0.7) } } });
      this.rain = new THREE.Points(geometry, material); this.rain.frustumCulled = false; this.rain.renderOrder = 8; this.rain.raycast = () => {}; g.add(this.rain); this.junk.push(geometry, material);
    }
    if ((w.rain > 0 && !icy) || s.id === 'long') { const n = Math.round((high ? 2600 : 1100) * (s.id === 'long' ? 1 : Math.min(1, 0.35 + w.rain))), q = new Float32Array(n * 6), p = new Float32Array(n * 6); for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { for (let e = 0; e < 3; e++) q[(i * 2 + j) * 3 + e] = hash(i, e + 40); p[(i * 2 + j) * 3 + 1] = j; } const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(p, 3)); rg.setAttribute('seed', new THREE.BufferAttribute(q, 3)); const rm = new THREE.ShaderMaterial({ vertexShader: RAIN_V, fragmentShader: 'varying float vA; uniform vec3 tint; void main() { gl_FragColor = vec4(tint, vA * 0.4); }', transparent: true, depthWrite: false, uniforms: { uTime: uniforms.uTime, uWind: uniforms.uWind, at: { value: new THREE.Vector3() }, tint: { value: C(K.low).lerp(C('#ffffff'), 0.3) } } }); this.rain = new THREE.LineSegments(rg, rm); this.rain.frustumCulled = false; this.rain.renderOrder = 8; this.rain.raycast = () => {}; g.add(this.rain); this.junk.push(rg, rm); }
  }
  /** Shows the moat sections that are open at this moment: the whole list every time, an empty one when there are none. Nothing happens while it stays the same. */
  dig(rects: readonly Rect[]) {
    if (rects.length === this.dug.length && rects.every((r, i) => { const o = this.dug[i]; return r.x0 === o.x0 && r.x1 === o.x1 && r.z0 === o.z0 && r.z1 === o.z1; })) return;
    this.dug = rects.map((r) => ({ ...r }));
    this.flood();
    const s = this.s, all = [...this.fixedWater, ...this.dug];
    if (!this.pool) {
      if (!all.length) return;
      // Water that is already on the map is the same sheet, only larger. Quays and the open sea keep their own.
      const own = this.water && !quays(s) && s.land !== 'sea' ? this.water : undefined;
      this.pool = own ?? waterSurface({ ...s, land: undefined, moats: all }, banksOf(all), this.sky, this.quality, this.shore);
      if (!own) { this.common.add(this.pool.mesh); this.junk.push(this.pool); this.water ??= this.pool; }
    }
    const mesh = this.pool.mesh;
    mesh.geometry.dispose(); mesh.geometry = sheets(all); mesh.visible = all.length > 0;
    this.lastMark = null; // nothing drawn so far counts
    this.groom(this.occupied);
  }
  private pool?: ReturnType<typeof waterSurface>;
  /** Cuts the banks anew. */
  private flood() {
    for (const b of this.bankParts) { this.common.remove(b.mesh); b.dispose(); }
    this.bankParts = [];
    const all = [...this.fixedWater, ...this.dug]; const rise = this.dug.length ? (x: number, z: number) => this.fixedWater.some((r) => inRect(r, x, z)) ? 0 : this.rise(x, z) : undefined; this.shore.set(all, rise);
    const f = this.shore.field; if (!f || !all.length) return;
    const put = (b: Batch) => { this.common.add(b.mesh); this.bankParts.push(b); };
    put(Batch.still(bankMesh(all, f, this.look, rise), { mat: this.bankSoil, cast: false }));
    const stones = dressing(all, f, this.look, this.shore.ford); if (stones) put(Batch.still(stones, { mat: fxCloth, cast: this.fullFoliage }));
  }
  /** A tiny copy of the sky that metal can mirror. */
  private shade?: () => void;
  /** The most texels the sun's shadow map may have to a side. */
  private finest = 4096;
  bake(gl: THREE.WebGLRenderer) { this.shade?.(); this.shade = keepShadows(gl, this.sun, this.finest); const p = new THREE.PMREMGenerator(gl), s = new THREE.Scene(), d = new THREE.Mesh(this.dome.geometry, (this.dome.material as THREE.ShaderMaterial).clone()), f = new THREE.Mesh(new THREE.CircleGeometry(9, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.sky.under })); (d.material as THREE.ShaderMaterial).vertexShader = 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'; f.position.y = -0.5; s.add(d, f); const t = p.fromScene(s, 0.03); this.env = t.texture; this.junk.push(t); p.dispose(); f.geometry.dispose(); for (const m of [d, f]) (m.material as THREE.Material).dispose(); return t.texture; }
  private clear(x: number, z: number, pad: number) { const s = this.s; return !taken(s, x, z, pad) && !s.terrain.some(t => t.as !== 'hill' && Math.abs(x - t.c[0]) < t.h[0] + pad && Math.abs(z - t.c[2]) < t.h[2] + pad) && !(s.moats ?? []).some(m => inRect(m, x, z, pad)) && Math.hypot(x - s.bell[0], z - s.bell[2]) > s.ring + 0.5; }
  private scatter(add: (b: Batch) => Batch, high: boolean, ground: THREE.BufferGeometry) {
    const s = this.s, y = s.yard, M: THREE.Matrix4[] = [], q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), k = new THREE.Vector3(), n = s.snow ? 0 : high ? 3400 : 900;
    for (let i = 0; M.length < n && i < n * 5; i++) { const x = y.x0 - 7 + hash(i, 1) * (y.x1 - y.x0 + 14), z = y.z0 - 5 + hash(i, 2) * (y.z1 - y.z0 + 20), inside = inRect(y, x, z), h = groundHeight(s, x, z), tuft = vn(x * 0.5, z * 0.5, 9); if (!this.clear(x, z, 0.15) || Math.abs(x - pathX(s, z)) < 1.1 + hash(i, 5) || tuft < (inRect(s.build, x, z, 0.4) ? 0.68 : inside ? 0.46 : 0.3)) continue; const hh = groundHeight(s, x + 0.4, z), hz = groundHeight(s, x, z + 0.4); if (Math.abs(hh - h) + Math.abs(hz - h) > 0.4) continue; const sc = 0.6 + hash(i, 3) * 0.8; M.push(new THREE.Matrix4().compose(v.set(x, h - 0.01, z), q.setFromEuler(e.set(0, hash(i, 4) * 6.28, 0)), k.set(sc, sc * (inside ? 0.75 : 1.15), sc))); }

    // Sample the triangulated hillside once at placement. Its jittered vertices
    // can be well below the continuous height function on a steep slope.
    // A Raycaster would test every triangle in full for each tree and stone.
    const shape = ground.index ? ground.toNonIndexed() : ground, P = shape.attributes.position.array;
    const hillAt = (x: number, z: number) => {
      let y = -Infinity, up = 0;
      for (let i = 0; i < P.length; i += 9) {
        const ax = P[i] - x, bx = P[i + 3] - x, cx = P[i + 6] - x;
        if ((ax > 0 && bx > 0 && cx > 0) || (ax < 0 && bx < 0 && cx < 0)) continue;
        const az = P[i + 2] - z, bz = P[i + 5] - z, cz = P[i + 8] - z;
        if ((az > 0 && bz > 0 && cz > 0) || (az < 0 && bz < 0 && cz < 0)) continue;
        const u = bz * cx - bx * cz, v = cz * ax - cx * az, w = az * bx - ax * bz, area = u + v + w;
        if (area <= 0 || u < 0 || v < 0 || w < 0) continue; // facing down, or beside the point
        const h = (u * P[i + 1] + v * P[i + 4] + w * P[i + 7]) / area;
        if (h <= y) continue;
        const ey = P[i + 4] - P[i + 1], fy = P[i + 7] - P[i + 1];
        y = h; up = area / Math.hypot(area, ey * (cz - az) - (bz - az) * fy, (bx - ax) * fy - ey * (cx - ax));
      }
      return y === -Infinity ? null : { y, up };
    };
    const R: THREE.Matrix4[] = [], put = (x: number, z: number, r: number, i: number, sink = 0.35) => {
      if (taken(s, x, z, r * .6)) return;
      const hit = hillAt(x, z);
      if (!hit || hit.up < .62) return;
      R.push(new THREE.Matrix4().compose(v.set(x, hit.y + r * (0.5 - sink), z),
        q.setFromEuler(e.set(hash(i, 1) * 6, hash(i, 2) * 6, hash(i, 3) * 6)),
        k.set(r, r * (0.7 + hash(i, 4) * 0.5), r * (0.8 + hash(i, 5) * 0.4))));
    };
    // Small clusters along the foot of a ledge. Both kit and fallback
    // grass are groomed under player pieces. Pebbles stay out of the grid.
    for (const [j, {c,h,as}] of s.terrain.entries()) {
      if (as || h[1] < 1.1 || c[1] - h[1] > .1) continue;
      const count = Math.min(56, Math.ceil((h[0]+h[2]) * (high ? 6 : 3)));
      for (let i=0; i<count; i++) {
        const id = i + j * 73, side = i % 2 ? 1 : -1;
        const offset = .12 + .56 * hash(id, 32), along = 2 * hash(id, 33) - 1;
        const x = c[0] + (i % 4 < 2 ? side * (h[0] + offset) : h[0] * along);
        const z = c[2] + (i % 4 < 2 ? h[2] * along : side * (h[2] + offset));
        if (!inRect(y, x, z) || !this.clear(x,z,.09)) continue;
        const size = .54 + hash(id, 37) * .73;
        if (hash(id,43) > .2 && !s.snow)
          M.push(new THREE.Matrix4().compose(v.set(x, groundHeight(s,x,z) - .018, z),
            q.setFromEuler(e.set(0, id * 2.4, 0)), k.set(size, size * .88, size)));
        if (!inRect(s.build, x, z, .23)) put(x,z,.08 + .21 * hash(id, 41),id,.47);
      }
    }
    {
      this.meadow = meadow(this.common, yardGrass(s, high, (z) => pathX(s, z)), high, high ? 37 : 30);
      this.junk.push(this.meadow);
    }
    this.tufts = M;
    this.grassB = this.spread(new Cells(grassGeo(), grove(), { cast: false, mat: fxCloth }));
    this.groom([]);
    // Both the kit and the fallback crag have bevelled lips. Keep the whole
    // footprint on the plateau and leave player-built positions unobstructed.
    for (const [j, t] of s.terrain.entries()) if (t.h[1] > 1.1 && !t.as) {
      const [cx, cy, cz] = t.c, [hx, hy, hz] = t.h;
      for (let i = 0; i < 9; i++) {
        const r = .5 + hash(i, j + 9) * .8, inset = r * .6 + .22;
        if (Math.min(hx, hz) <= inset) continue;
        const x = cx + (Math.sign(cx) || 1) * (hx - inset) * (.2 + .8 * hash(i, j + 20));
        const z = cz + (hz - inset) * (2 * hash(i, j + 30) - 1);
        if (inRect(s.build, x, z, r) || R.some(m => Math.hypot(m.elements[12] - x, m.elements[14] - z) < .8 * r)) continue;
        R.push(new THREE.Matrix4().compose(v.set(x, cy + hy + .09 * r, z), q.setFromEuler(e.set(i, i * 2, j)), k.set(r, r * .9, r)));
      }
    }
    for (let i = 0; i < 150; i++) { const x = y.x0 - 9 + hash(i, 61) * (y.x1 - y.x0 + 18), z = y.z0 - 7 + hash(i, 62) * (y.z1 - y.z0 + 26); if (inRect(y, x, z, 0.9) || Math.abs(groundHeight(s, x + 0.5, z) - groundHeight(s, x - 0.5, z)) + Math.abs(groundHeight(s, x, z + 0.5) - groundHeight(s, x, z - 0.5)) > 1.1 || (Math.abs(x - s.bell[0]) < 6 && z > y.z1)) continue; put(x, z, 0.16 + hash(i, 63) ** 3 * 1.5, i); } for (let i = 0; i < 46; i++) { const x = y.x0 + hash(i, 71) * (y.x1 - y.x0), z = y.z0 + hash(i, 72) * (y.z1 - y.z0); if (this.clear(x, z, 0.2) && !inRect(s.build, x, z)) put(x, z, 0.05 + hash(i, 73) * 0.09, i, 0.3); }
    {
      this.stones = R.slice();
      // Dress the margins below the lip, never the deployment grid or
      // approach lane. Retain the sampled terrain height beneath each chip.
      if (!this.column?.millTowers)
        for (const { c, h, as } of s.terrain) {
          if (as) continue;
          for (let i = 0; i < (high ? 28 : 14); i++) {
            const id = 81 * i + s.seed;
            const size = 0.11 + 0.51 * hash(id, 44) ** 2;
            const side = i % 2 ? 1 : -1;
            const x = c[0] + (i % 4 < 2 ? side * (h[0] + 0.05) : (hash(id, 17) * 2 - 1) * h[0]);
            const z = c[2] + (i % 4 < 2 ? (hash(id, 18) * 2 - 1) * h[2] : side * (h[2] + 0.06));
            if (
              inRect(s.build, x, z, size * 0.55) ||
              !inRect(y, x, z) ||
              Math.abs(x) < 2.7 ||
              s.moats?.some((m) => inRect(m, x, z, size * 0.55))
            )
              continue;
            const hit = hillAt(x, z);
            if (!hit || hit.up < 0.83) continue;
            this.stones.push(
              new THREE.Matrix4().makeScale(size, 0.78 * size, size * 1.09).setPosition(x, hit.y + 0.14 * size, z),
            );
          }
        }
    }
    const rb = new Batch(rockGeo(), { cap: Math.max(1, R.length) }); pen.reset(); const tint = C('#8b877c'); R.forEach((m, i) => { pen.tint(tint, 0.82 + hash(i, 12) * 0.35); pen.seed = hash(i, 13); rb.put(m); }); rb.end(); this.groundCover.set('rock',add(rb));
    // Keep the same planting and scale in both the kit and the detailed forest.
    const trees: THREE.Matrix4[] = [];
    const wood = placeOf(s)?.trees, share = wood?.share ?? 1;
    for (let i = 0; i < 420 * share && trees.length < (high ? 150 : 60) * share; i++) {
      const a = hash(i, 81) * 6.283, r = (wood?.near ?? 4) + hash(i, 82) * 42;
      const x = (y.x0 + y.x1) / 2 + Math.cos(a) * ((y.x1 - y.x0) / 2 + r);
      const z = (y.z0 + y.z1) / 2 + Math.sin(a) * ((y.z1 - y.z0) / 2 + r);
      if (inRect(y, x, z, 3) || (z > y.z1 - 2 && Math.abs(x) < (y.x1 - y.x0) / 2 + 9) || vn(x * 0.12, z * 0.12, 5) < 0.42 || taken(s, x, z, 1.6)) continue;
      if (s.land === 'sea') continue;
      let h = groundHeight(s, x, z);
      if (Math.abs(groundHeight(s, x + 1, z) - h) + Math.abs(groundHeight(s, x, z + 1) - h) > 1.5) continue;
      // Seat the roots on the visible hillside, just like the rocks above.
      h = hillAt(x, z)?.y ?? h;
      const sc = 0.7 + hash(i, 83) * 0.9;
      trees.push(new THREE.Matrix4().compose(
        v.set(x, h - 0.15, z), q.setFromEuler(e.set(0, a * 9, 0)), k.set(sc, sc * (0.9 + hash(i, 84) * 0.5), sc),
      ));
    }
    trees.push(...wolfTrees(s));
    // Broad crowns over the trunks people bump into. The firs stand in for them until the canopy picture is here.
    const orchard = s.terrain.filter(t => t.as === 'tree').map(({ c }, i) => new THREE.Matrix4().makeRotationY(i * 2.4)
      .scale(v.set(1.3, .72 + .12 * hash(i, 85), 1.3)).setPosition(c[0], -.05, c[2]));
    const standIn = orchard.length ? add(Batch.still(fir(high), { cast: high, mat: fxCloth }, orchard)) : null;
    if (!trees.length) return;
    const near = trees.filter((_, i) => i % 4 === 0), far = trees.filter((_, i) => i % 4 !== 0);
    const distant = far.length ? add(Batch.still(fir(high), { cast: high, mat: fxCloth }, far)) : null;
    const close = add(Batch.still(fir(high), { cast: high, mat: fxCloth }, near));
    this.groundCover.set('pine', close);
    if (typeof Image !== 'undefined') {
      let active = true;
      this.junk.push({ dispose: () => { active = false; this.forest?.dispose(); this.orchard?.dispose(); } });
      void canopyMap().then((map) => {
        if (!map || !active) return;
        // Keep the outer ranks shorter as in the original hillside planting.
        const scale = new THREE.Vector3(0.86, 0.69, 0.86);
        const locations = trees.map((m, i) => i % 4 === 0 ? m : m.clone().scale(scale));
        this.forest = woodland(this.common, locations, map, high, undefined, wood?.only);
        if (standIn) { this.orchard = woodland(this.common, orchard, map, high, undefined, 'broadleaf', true); standIn.mesh.visible = false; }
        if (wood) dressTrees(this.common, wood);
        close.mesh.visible = false;
        if (distant) distant.mesh.visible = false;
      });
    }
  }
  private peaks() {
    const place = placeOf(this.s), tall = this.s.land === 'sea' ? 0.4 : place && place.back < 0.5 ? 0.42 : 1, K = this.sky, pos: number[] = [], col: number[] = [], a = C(K.peak), sn = C(K.snow), fg = this.fog.color, c = new THREE.Color();
    for (let ring = 1; ring >= 0; ring--) { const n = 72, R = ring ? 330 : 235, H = (i: number) => { const u = i % n, f = 1 - 0.45 * Math.max(0, Math.sin((i / n) * 6.283)); return (ring ? 52 : 26) * (0.5 + 1.1 * Math.abs(vn(u * 0.31 + ring * 9, 2, 3) - 0.5) * 2 + 0.5 * hash(u, ring)) * f * tall; }, P = (i: number, h: number, r: number): V3 => { const t = (i / n) * 6.283; return [Math.cos(t) * r, h - 14, Math.sin(t) * r]; };
      for (let i = 0; i < n; i++) { const h0 = H(i), h1 = H(i + 1), push = (p: V3, q: V3, r: V3, sh: number, hi: boolean) => { for (const v of [p, q, r]) { pos.push(...v); c.copy(hi ? sn : a).multiplyScalar(sh).lerp(fg, (ring ? 0.5 : 0.26) + 0.45 * clamp(1 - v[1] / 26, 0, 1)); col.push(c.r, c.g, c.b); } }; const b0 = P(i, 0, R - 34), b1 = P(i + 1, 0, R - 34), t0 = P(i, h0, R), t1 = P(i + 1, h1, R), L = ring ? 0.56 : 0.66, m0 = b0.map((v, k) => v + (t0[k] - v) * (L + 0.14 * hash(i % n, 5))) as V3, m1 = b1.map((v, k) => v + (t1[k] - v) * (L + 0.14 * hash((i + 1) % n, 5))) as V3, s1 = 0.86 + 0.2 * hash(i, 8), s2 = 0.95 + 0.2 * hash(i, 9); push(b0, m0, m1, s1, false); push(b0, m1, b1, s2, false); push(m0, t0, t1, s1, true); push(m0, t1, m1, s2, true); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3)); const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }), o = new THREE.Mesh(g, m); o.raycast = () => {}; o.frustumCulled = false; o.renderOrder = -9; this.common.add(o); this.junk.push(g, m);
  }
  private scene(add: (b: Batch) => Batch) {
    const s = this.s, y = s.yard, b = s.bell, k = new Kit(), fixed = new Kit(), W = (y.x1 - y.x0) / 2, cx = (y.x0 + y.x1) / 2, home = C(COL.verd), raid = C(COL.ember), chalk = C(COL.chalk);
    for (const b of s.watchBell ? [s.bell,s.watchBell] : [s.bell]) {
    // a round dais so the bell has a floor of its own
    paving(fixed, b, s.ring + .14, s.id === 'edrun-tower');
    }
    const torch = (x: number, z: number, h: number, floor: number) => { this.place('brazier',x,floor,z,0,1,h+.17,1); k.pole(0.035, 0.05, h, 6, { s: 'wood', c: COL.dark, at: [x, floor + h / 2, z] }).pole(0.11, 0.06, 0.2, 7, { s: 'iron', c: COL.iron, at: [x, floor + h + 0.06, z] }).ball(0.075, { s: 'lamp', c: '#ff9a3c', at: [x, floor + h + 0.17, z] }, 0); this.torches.push({ x, y: floor + h + 0.2, z, k: 0.4, r: 0.04, seed: hash(this.torches.length, 3) }); };
    const pole = (x: number, z: number, h: number, w: number, d: number, c: THREE.Color, floor = 0) => { fixed.pole(0.035, 0.05, h, 6, { s: 'wood', c: COL.dark, at: [x, floor + h / 2, z] }).ball(0.07, { s: 'bronze', c: COL.ochre, at: [x, floor + h + 0.04, z] }, 0); this.clothAt.push({ m: new THREE.Matrix4(), c, turn: c===raid, k: w, p: [x, floor + h - d / 2 - 0.08, z] }); };
    const lit = this.w.sky !== 'day'; for (const sx of [-1, 1]) { /* inside the capture ring, where nobody can build, except where carts pass behind the bell */ if (lit) torch(b[0] + sx * (s.convoy ? s.ring + 0.35 : 1.5), b[2] - (s.convoy ? s.ring * 0.62 : 0.55), 1.7, b[1]); pole(b[0] + sx * (s.convoy ? s.ring + 0.55 : 1.1), s.convoy ? -7.48 : b[2] - 1.15, 3.6, 0.95, 0.7, home, b[1]); }
    const place = placeOf(s), open = place && place.back < 0.5, raiders = !place?.quiet;
    const back = y.z0 - 0.05; for (const x of [-2.9, 2.9]) { if (open) for (const e of [-1, 1]) fixed.timber([b[0] + x + e * 0.66, 0, back + 0.1], [b[0] + x + e * 0.66, b[1] + 3.45, back + 0.1], 0.11, { s: 'wood', c: COL.dark }); fixed.timber([b[0] + x - 0.62, b[1] + 3.3, back + 0.1], [b[0] + x + 0.62, b[1] + 3.3, back + 0.1], 0.09, { c: COL.dark }); for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) { const X = (u: number) => b[0] + x + (u - 2) * 0.26, Y = (v: number) => b[1] + 3.26 - v * 0.46, Z = (u: number) => back + 0.14 + (u % 2) * 0.07, tail = (u: number, v: number) => (v === 5 ? (Math.abs(u - 2) === 2 ? 0 : Math.abs(u - 2) === 1 ? 0.16 : 0.34) : 0), P = (u: number, v: number) => [X(u), Y(v) + tail(u, v), Z(u)]; fixed.raw([P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i, j), P(i + 1, j + 1), P(i + 1, j)], { c: j === 0 || (j === 2 && (i === 1 || i === 2)) ? COL.chalk : i === 0 || i === 3 ? COL.verdD : COL.verd }); } }
    if (raiders) for (const [i, x, z] of [[0, -W * 0.82, 2.3], [1, W * 0.86, 3.2], [2, -W * 1.12, 5.9], [3, W * 1.2, 7.2], [4, -W * 0.62, 8.4]] as const) { camp(k, cx + x, y.z1 + z, i); this.place('camp',cx+x,0,y.z1+z,hash(i,4)*.8-.4); }
    for (const sx of [-1, 1]) { if (raiders) { pole(cx + sx * W * 0.62, y.z1 + 0.5, 3.4, 1.15, 0.75, raid); pole(cx + sx * W * 0.95, y.z1 - 1.2, 2.9, 0.95, 0.65, sx > 0 ? raid : chalk); } if (lit) { if (raiders) torch(cx + sx * W * 0.74, y.z1 - 0.1, 1.5, 0); torch(cx + sx * (W - 0.6), (y.z0 + y.z1) / 2 + 2.2, 1.6, 0); } }
    if (raiders) {
    const fx0 = cx - W * 0.5, fz = y.z1 + 4.6; this.place('firepit',fx0,0,fz); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; k.ball(0.13, { s: 'stone', c: COL.boulder, at: [fx0 + Math.cos(a) * 0.5, 0.06, fz + Math.sin(a) * 0.5] }, 0, 0.3, i).bar([fx0 + Math.cos(a) * 0.4, 0.05, fz + Math.sin(a) * 0.4], [fx0, 0.34, fz], 0.05, { s: 'wood', c: COL.soot }); } this.torches.push({ x: fx0, y: 0.2, z: fz, k: 0.9, r: 0.4, seed: 0.4 });
    for (const [x, z] of [[W * 0.5, 2.2], [-W * 0.4, 2.0]]) { this.place('rack',cx+x,0,y.z1+z); for (let i = 0; i < 5; i++) k.bar([cx + x - 0.5 + i * 0.25, 0, y.z1 + z + 0.25], [cx + x - 0.45 + i * 0.23, 1.9, y.z1 + z - 0.12], 0.02, { s: 'wood', c: COL.sawn }).geo(new THREE.ConeGeometry(0.045, 0.2, 4), { s: 'iron', c: COL.ironL, at: [cx + x - 0.45 + i * 0.23, 1.98, y.z1 + z - 0.14] }); k.timber([cx + x - 0.7, 1.1, y.z1 + z + 0.05], [cx + x + 0.7, 1.1, y.z1 + z + 0.05], 0.06, { c: COL.dark }); }
    }
    add(Batch.still(fixed.done(), { mat: fx })); this.fallback.push(add(Batch.still(k.done(), { mat: fx }))); const cl = new Kit(); cl.cloth(1, 0.72, { c: '#ffffff', tint: true }, 'tail'); const f = add(new Batch(cl.done(), { cap: 16, mat: fxCloth })); return f;
  }
  /** t is the view clock in seconds. Reduced motion keeps the sky from flashing. */
  /** The same forecast drives wind, wet surfaces, lighting and the simulation. */
  turn?: { rain: number; dusk: number };
  season(seed: number, seconds: number) {
    const { rain, wind, dusk } = this.turn = forecast(seed, seconds), D = SKY.day, K = rain ? SKY.storm : SKY.dusk, mix = rain + dusk;
    const sky = (this.dome.material as THREE.ShaderMaterial).uniforms;
    for (const key of ['top','mid','low','disc'] as const) sky[key].value.set(D[key]).lerp(this.palette.set(K[key]),mix);
    sky.cloud.value = rain; sky.stars.value = dusk * 0.25;
    this.sun.color.set(D.light).lerp(this.palette.set(K.light),mix);
    this.sun.intensity = D.power + (K.power-D.power)*mix;
    this.hemi.color.set(D.fill).lerp(this.palette.set(K.fill),mix);
    this.fog.color.copy(sky.low.value).lerp(sky.mid.value,0.45);
    this.fog.near = D.near - rain*26; this.fog.far = D.far - rain*158;
    uniforms.uWet.value = rain; uniforms.uWind.value.set(wind[0]/9,0,wind[1]/9);
    uniforms.uLamp.value = D.lamp + mix*(K.lamp-D.lamp);
    if (this.rain) {
      this.rain.visible = rain > 0;
      this.rain.geometry.setDrawRange(0, 2 * Math.floor(this.rain.geometry.attributes.position.count * rain / 2));
    }
    return rain;
  }
  tracks(marks: SimEvent[], tick: number) {
    const mesh = this.scars; if (!mesh) return;
    // an ordinary siege starts damp and is soaked after a minute of rain
    const wet = this.s.id === 'long' || this.s.land === 'ice' ? 0 : Math.min(1, (this.s.weather?.rain ?? 0) * 1.1); if (wet) uniforms.uWet.value = wet * (0.35 + 0.65 * Math.min(1, tick / 3600));
    let end = marks.length; while (end && marks[end-1].tick > tick) end--;
    if (this.lastMark === marks[end-1]) return;
    this.lastMark = marks[end-1]; mesh.count = 0; this.craters?.begin(); this.thrown?.begin(); const hollows: V3[] = [];
    const m = new THREE.Matrix4(), hole = (e: SimEvent) => e.observed === 'dent' || e.observed === 'ash';
    let old = marks.slice(Math.max(0, end - this.maxScars), end).filter(hole).length - (this.craters?.cap ?? 0); // the oldest give way
    for (let i = Math.max(0,end-this.maxScars); i < end; i++) {
      const { pos:[x,,z], observed } = marks[i]; if (this.dug.some(r => inRect(r, x, z, 0.3)) || this.fords.some(r => inRect(r, x, z, 0.3))) continue;
      if (hole(marks[i])) { if (old-- <= 0) this.crater(marks[i], hollows); continue; }
      const path = observed === 'path';
      const radius = observed === 'rut' ? 0.6 : path ? 0.42 : 1.25;
      for (let k = 0; k < 3; k++) {
        const angle = hash(x*17 + k,z*19)*6.28, size = radius * [1, 0.68, 0.33][k];
        m.makeScale(size, 1, size*0.77).premultiply(new THREE.Matrix4().makeRotationY(angle));
        m.setPosition(x+radius*k*0.34*Math.cos(angle),0.019+k*0.002,z+radius*k*0.34*Math.sin(angle));
        mesh.setMatrixAt(mesh.count, m);
        mesh.setColorAt(mesh.count++, this.palette.set(this.s.land === 'ice' ? SLUSH[path ? 0 : k ? 2 : 1] : path ? '#94724d' : k ? '#463c2f' : '#54483a'));
      }
    }
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.craters?.end(); this.thrown?.end();
    if (hollows.length !== this.hollows.length || hollows.some((h, i) => h.some((v, k) => v !== this.hollows[i][k]))) { this.hollows = hollows; this.mow(); }
  }
  /** Where a stone or a keg of powder struck, and where something burnt. */
  private crater({ pos: [x, , z], observed, power }: SimEvent, hollows: V3[]) {
    const key = Math.round(x * 171 + z * 1931), seed = hash(key, 71), burnt = observed === 'ash';
    if (burnt && !power) return this.craters?.put('scorch', x, .02, z, 1.05 + .25 * seed, 0, seed);
    const r = power ?? .6 + .25 * seed; this.craters?.put(burnt ? 'burst' : 'crater', x, .021 + .003 * seed, z, r, .24 * r, seed); hollows.push([x, r * 1.12, z]);
    for (let i = 0; i < 25; i++) { // most of what it threw out lies at the rim, the small bits fly farther
      const small = i > 8, a = hash(key + i, 72) * 6.283, out = r * (.86 + (small ? 1.1 : .5) * hash(key + i, 73) ** 1.6), on = Math.max(0, 1 - Math.abs(out / r - 1.05) / .4) * .07 * r;
      this.thrown?.clod(x + Math.cos(a) * out, .02 + on, z + Math.sin(a) * out, small ? .012 + .028 * hash(key + i, 74) : (.045 + .075 * hash(key + i, 74) ** 2) * (.6 + .5 * r), key + i);
    }
  }
  update(t: number, cam: THREE.Vector3, yaw: number, fires: Flame[], n: number, calm: boolean, glows?: Flame[], nGlows = 0) {
    if (this.country) {
      this.country.update(t, calm);
      const states = this.castle?.states;
      if (states && states !== this.seen) {
        this.seen = states;
        this.country.standing((bay) => states.has(bay));
        this.furnish(this.country);
      }
    }
    if (this.old) {
      const states = this.castle?.states;
      if (states && states !== this.seen) { this.seen = states; this.old.standing(states); this.torches = [...this.lit, ...this.old.torches]; }
      this.old.update(calm ? 0 : t);
    }
    this.meadow?.tick(calm ? 0 : t, cam);
    this.forest?.tick(calm ? 0 : t); this.orchard?.tick(calm ? 0 : t);
    this.border?.tick(calm ? 0 : t);
    const K = this.sky; if (this.rain) ((this.rain.material as THREE.ShaderMaterial).uniforms.at.value as THREE.Vector3).copy(cam);
    this.cloth.begin(); this.raiderCloth?.begin(); pen.reset(); for (const [i, c] of this.clothAt.entries()) { pen.seed = i * 0.19; pen.tint(c.c); c.m.makeRotationY(yaw + Math.sin(t * 0.7 + i) * 0.12).scale(V.set(c.k, c.h ?? 1, c.h ?? 1)).setPosition(c.p[0], c.p[1], c.p[2]); (c.turn && this.raiderCloth ? this.raiderCloth : this.cloth).put(c.m); } this.cloth.end(); this.raiderCloth?.end();
    if (this.s.weather?.sky === 'storm' && this.w.rain > .3) { const k = Math.floor(t / 7), a = t - k * 7 - hash(k, 2) * 5; this.flash = !calm && hash(k, 1) > 0.45 && a > 0 && a < 0.5 ? Math.max(0, Math.sin(a * 24)) * (1 - a * 2) : 0; this.hemi.intensity = K.amb + this.flash * 3.5; }
    // four lamps follow whatever burns brightest: live fires first, then torches
    for (let i = 0; i < 4; i++) { const p = this.points[i], live = n > 0 && i < Math.min(3, n), f = live ? fires[Math.floor((i * n) / Math.min(3, n))] : this.torches[i - Math.min(3, n)]; const g = glows?.[3 - i]; if (g && 3 - i < Math.min(2, nGlows)) { p.color.set('#53ffca'); p.position.set(g.x, g.y, g.z); p.intensity = 1.9 * g.k; continue; } p.color.set('#ff9a4a'); if (!f) { p.intensity = 0; continue; } p.position.set(f.x, f.y + 0.5, f.z); p.intensity = (live ? (4.8 + K.lamp * 3) * (.24 + .76 * (f.stage ?? 1)) : K.lamp * 5.5) * f.k * (0.86 + 0.14 * Math.sin(t * 11 + i * 2) * Math.sin(t * 7.3 + i)); }
  }
  /** The trees in the yard let you see what is in hand, or under the cursor. */
  part(spots: readonly { x: number; y: number; z: number }[], eye: THREE.Vector3, step: number) { this.orchard?.part(spots, eye, step); }
  /** Redraws the grass without the tufts under anything that stands on the ground. */
  groom(pieces: Piece[]) {
    this.occupied = pieces;
    this.country?.groom(pieces);
    this.mow();
  }
  /** Where sappers have dug, and where the pits are: middle, radius, middle. */
  bare(mouths: readonly V3[], pits: readonly V3[]) { if (mouths !== this.mouths || pits !== this.pits) { this.mouths = mouths; this.pits = pits; this.mow(); } }
  private mow() {
    const pieces = this.occupied, bare = [...this.hollows, ...this.mouths, ...this.pits];
    this.meadow?.clear(bare);
    this.detailedGrass?.begin();
    const g = this.grassB;
    if (!g) return;
    const low = pieces.map((p) => ({ p, h: aabbHalf(obb(p)) })).filter((x) => x.p.y - x.h[1] < 0.15);
    pen.reset();
    g.begin();
    this.tufts.forEach((m, i) => {
      const x = m.elements[12],
        z = m.elements[14];
      for (const { p, h } of low) if (Math.abs(x - p.x) < h[0] + 0.12 && Math.abs(z - p.z) < h[2] + 0.12) return;
      for (const r of this.dug) if (inRect(r, x, z, 0.1)) return;
      for (const [a, r, b] of bare) if ((x - a) ** 2 + (z - b) ** 2 < r * r) return;
      pen.tint(TONES[Math.floor(hash(i, 8) * 4)], 0.8 + hash(i, 9) * 0.4);
      pen.seed = hash(i, 6);
      if (this.detailedGrass && i % 40 === 0) this.detailedGrass.put(m);
      else g.put(m);
    });
    g.end();
    this.detailedGrass?.end();
  }
  dispose() { this.shade?.(); for (const b of this.bankParts) b.dispose(); if (iceOf === this) { uniforms.uIce.value = 0; snowbound(false); } for (const j of this.junk) j.dispose(); this.sun.dispose(); }
}
const V = new THREE.Vector3(), TONES = ['#748443', '#898745', '#667939', '#988453'].map(C);
