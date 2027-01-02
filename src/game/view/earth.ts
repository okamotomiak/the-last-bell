// Broken ground: clods and heaps of dug earth, holes in it, and the craters that stones leave. The pictures are packed by scripts/pack-earth.mjs.
// The ground itself is flat and stays whole. What lies below it is worked out for each pixel, by following the line of sight down into the hole.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import { swap } from './field.ts';
import { Sheets, sheet } from './sheet.ts';
import { uniforms } from './material.ts';
import { pitted } from './pitfall.ts';

const LAYERS = 5;
/** snow is 1 on maps where snow lies: it settles on whatever faces up. */
export const earth = { earthColor: { value: null as T.DataArrayTexture | null }, earthRelief: { value: null as T.DataArrayTexture | null }, earthReady: { value: false }, earthSnow: { value: 0 }, uN: uniforms.uN };
const ground = new Sheets(async () => {
  const [color, relief] = await Promise.all([sheet('/fx/earth.jpg', LAYERS, 512, true), sheet('/fx/earth-relief.jpg', LAYERS)]);
  color.anisotropy = 4; const old = swap([earth.earthColor, color], [earth.earthRelief, relief]); earth.earthReady.value = true; return old;
});
let asked = false;
/** Fetched when the first clod is drawn, or once the yard has nothing else to do. */
export function loadEarth() { asked = true; return ground.load().catch(error => { setTimeout(() => { asked = false; }, 10000); console.warn('Broken ground stays plain', error); }); }
const HEAD = /* glsl */ `
uniform highp sampler2DArray earthColor, earthRelief; uniform highp sampler3D uN; uniform bool earthReady; uniform float earthSnow;
vec3 soilColor(vec2 uv, float layer) { return earthReady ? texture(earthColor, vec3(uv, layer)).rgb : layer < .5 ? vec3(.052, .032, .02) : layer > 3.5 ? vec3(.03, .025, .022) : vec3(.2, .14, .085); }
vec3 soilRelief(vec2 uv, float layer) { return earthReady ? texture(earthRelief, vec3(uv, layer)).rgb : vec3(.5); }
vec2 soilLean(vec3 relief) { return (relief.rg - .5) * 2.; }
`;

// ---- clods and heaps ----
const LUMP_V = /* glsl */ `
#include <begin_vertex>
vec3 eScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
eP = position * eScale; eN = normal / eScale; eAt = (instanceMatrix * vec4(position, 1.)).xyz; eLow = position.y; eRock = iRock; eSize = eScale.x;
eTurn = mat3(viewMatrix * modelMatrix * instanceMatrix) * mat3(1. / eScale.x, 0., 0., 0., 1. / eScale.y, 0., 0., 0., 1. / eScale.z);`;
const LUMP_F = /* glsl */ `
vec3 eTilt = vec3(0.);
{
  vec3 n = normalize(eN), a = abs(n); float grain = texture(uN, eAt * .23).r; vec3 c;
  #ifdef HEAP
    // one skin over all the heaps that lie side by side, so they read as one bank of earth
    vec3 w = pow(a, vec3(4.)); w /= w.x + w.y + w.z; vec3 q = eAt * .95;
    float chunky = smoothstep(.42, .62, grain);
    vec3 r = vec3(.5); c = vec3(0.);
    c = mix(soilColor(q.xz, 0.), soilColor(q.xz * .8, 2.) * .62, chunky * .8) * w.y + soilColor(q.zy, 0.) * w.x + soilColor(q.xy, 0.) * w.z;
    vec2 u = soilLean(mix(soilRelief(q.xz, 0.), soilRelief(q.xz * .8, 2.), chunky)) * w.y; eTilt = vec3(u.x, 0., u.y) * 1.5;
    c *= 1.75 * (.55 + .45 * smoothstep(.0, .35, eLow));
  #else
    // every face is flat, so it takes the picture from the side it looks to
    vec3 q = eP * min(1.5, .1 / eSize) + eRock * 37.; vec2 uv = a.y > max(a.x, a.z) ? q.xz : a.x > a.z ? q.zy : q.xy;
    float rock = step(.35, fract(eRock * 7.13)); vec2 u;
    if (rock > .5) { c = mix(vec3(.21, .148, .096), soilColor(uv, 1.) * .8, .6); u = soilLean(soilRelief(uv, 1.)) * .3; }
    else { c = mix(vec3(.1, .066, .043), soilColor(uv * .8, 0.) * 2., .6); u = soilLean(soilRelief(uv * .8, 0.)) * .5; }
    eTilt = a.y > max(a.x, a.z) ? vec3(u.x, 0., u.y) : a.x > a.z ? vec3(0., u.y, u.x) : vec3(u.x, u.y, 0.);
    c = mix(c, soilColor(uv + .3, 0.) * 1.5, .7 * (1. - smoothstep(-.2, .3, eLow + (grain - .5) * .7))); // soil still clings to the foot of it
    c *= .6 + .4 * smoothstep(-.1, .45, eLow);
  #endif
  diffuseColor.rgb *= c;
}`;
const LUMP_N = /* glsl */ `
#include <normal_fragment_maps>
normal = normalize(normal + eTurn * eTilt);
if (earthSnow > .5) {
  float up = inverseTransformDirection(normal, viewMatrix).y, fleck = texture(uN, eAt * .6).r;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .85, .92), .85 * smoothstep(.80, .93, up * .86 + (fleck - .5) * .75));
}`;
function lumpMaterial(heap: boolean) {
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }); if (heap) m.defines = { ...m.defines, HEAP: 1 };
  m.customProgramCacheKey = () => heap ? 'earth-heap' : 'earth-clod';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, earth); const v = 'varying vec3 eP, eN, eAt; varying float eLow, eRock, eSize; varying mat3 eTurn;\n';
    s.vertexShader = 'attribute float iRock;\n' + v + s.vertexShader.replace('#include <begin_vertex>', LUMP_V);
    s.fragmentShader = v + s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <color_fragment>', '#include <color_fragment>\n' + LUMP_F).replace('#include <normal_fragment_maps>', LUMP_N);
  };
  return m;
}
/** The sides and the bottom of an open hole: the same soil as the heaps round it, darker the farther down. */
export function hollowMaterial() {
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.customProgramCacheKey = () => 'earth-hollow';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, earth); const v = 'varying vec3 hAt, hN; varying float hDown;\n';
    s.vertexShader = v + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 hScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
hAt = (instanceMatrix * vec4(position, 1.)).xyz; hN = normal / hScale; hDown = max(0., -position.y) * hScale.y;`);
    s.fragmentShader = v + s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 w = pow(abs(normalize(hN)), vec3(4.)); w /= w.x + w.y + w.z; vec3 q = hAt * .95; float chunky = smoothstep(.42, .62, texture(uN, hAt * .23).r);
  vec3 c = mix(soilColor(q.xz, 0.), soilColor(q.xz * .8, 2.) * .62, chunky * .8) * w.y + mix(soilColor(q.zy, 0.), soilColor(q.zy, 2.) * .5, chunky) * w.x + mix(soilColor(q.xy, 0.), soilColor(q.xy, 2.) * .5, chunky) * w.z;
  diffuseColor.rgb *= c * 1.7 * exp(-1.7 * hDown); // little of the sky is seen from down there
}`);
  };
  return m;
}
/** A broken stone or clod about 1 in radius: a ball with flat pieces knocked off it. */
function clod(seed: number, detail: number, cuts: number) {
  const g = new T.IcosahedronGeometry(1, detail), p = g.attributes.position as T.BufferAttribute, v = new T.Vector3(), n: T.Vector3[] = [], d: number[] = [];
  for (let i = 0; i < cuts; i++) { const a = i * 2.4 + hash(seed, i), y = 1 - 2 * (i + .5) / cuts, r = Math.sqrt(1 - y * y); n.push(new T.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); d.push(.54 + .24 * hash(seed, i + 20)); }
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (let k = 0; k < cuts; k++) { const over = v.dot(n[k]) - d[k]; if (over > 0) v.addScaledVector(n[k], -over); } p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
/** A low heap 1 in radius and 1 high, uneven all round. Its foot reaches a little below the ground. */
function heap() {
  const R = [0, .3, .55, .78, 1], N = 12, pos: number[] = [0, .92, 0], tri: number[] = [];
  for (let i = 1; i < R.length; i++) for (let j = 0; j < N; j++) { const a = j / N * 2 * Math.PI, r = R[i] * (1 + .22 * (hash(j, i + 60) - .5) * R[i]); pos.push(Math.cos(a) * r, i === R.length - 1 ? -.15 : (1 - R[i] ** 2.1) * (.72 + .5 * hash(j, i + 70)), Math.sin(a) * r); }
  for (let j = 0; j < N; j++) { const k = (j + 1) % N; tri.push(0, 1 + k, 1 + j); for (let i = 0; i < R.length - 2; i++) { const a = 1 + i * N; tri.push(a + j, a + k, a + N + j, a + k, a + N + k, a + N + j); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(tri); g.computeVertexNormals(); return g;
}
const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new T.Vector3(), S = new T.Vector3(), C = new T.Color(), STILL = new T.Quaternion();
/** Clods and stones in four shapes, the last two with fewer faces for small ones, crumbs, and heaps of loose earth. begin(), put what is there, end(). */
export class Clods {
  group = new T.Group(); private kinds: { mesh: T.InstancedMesh; rock: T.InstancedBufferAttribute; n: number }[];
  constructor(cap: { heaps: number; clods: number; crumbs: number }) {
    const hard = lumpMaterial(false), soft = lumpMaterial(true);
    const make = (g: T.BufferGeometry, m: T.Material, n: number) => { const rock = new T.InstancedBufferAttribute(new Float32Array(n), 1); g.setAttribute('iRock', rock); const mesh = new T.InstancedMesh(g, m, n); mesh.setColorAt(0, C.set('#fff')); mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.raycast = () => {}; mesh.castShadow = mesh.receiveShadow = true; this.group.add(mesh); return { mesh, rock, n: 0 }; };
    this.kinds = [...[1, 2, 3, 4].map(i => make(clod(i, i > 2 ? 1 : 2, 11 + i), hard, Math.ceil(cap.clods * .3))), make(clod(5, 0, 6), hard, cap.crumbs), make(heap(), soft, cap.heaps)];
    this.kinds[4].mesh.castShadow = false; // crumbs are too small for one to be seen
  }
  begin() { for (const k of this.kinds) k.n = 0; }
  private add(kind: number, x: number, y: number, z: number, w: number, h: number, key: number, lean: number, turn?: T.Quaternion) {
    const k = this.kinds[kind]; if (k.n >= k.rock.count || w < .008 || h < .006) return;
    k.mesh.setMatrixAt(k.n, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(lean * (hash(key, 13) - .5), hash(key, 3) * 6.28, lean * (hash(key, 14) - .5))).premultiply(turn ?? STILL), S.set(w * (.85 + .4 * hash(key, 5)), h, w)));
    k.mesh.setColorAt(k.n, C.setScalar(.8 + .4 * hash(key, 7))); k.rock.array[k.n++] = hash(key, 9);
  }
  /** One clod, w across to either side. It sinks in by a third. */
  clod(x: number, y: number, z: number, w: number, key: number, turn?: T.Quaternion) { this.add(w < .045 ? 4 : (w < .09 ? 2 : 0) + Math.floor(hash(key, 11) * 2), x, y + w * .22, z, w, w * (.6 + .3 * hash(key, 8)), key, 1, turn); }
  heap(x: number, y: number, z: number, w: number, h: number, key: number) { this.add(5, x, y, z, w, h, key, 0); }
  end() { for (const { mesh, rock, n } of this.kinds) { mesh.count = n; mesh.visible = n > 0; if (n && !asked) void loadEarth(); if (n) mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = rock.needsUpdate = true; } }
  dispose() { for (const { mesh } of this.kinds) { mesh.geometry.dispose(); (mesh.material as T.Material).dispose(); mesh.dispose(); } }
}

// ---- turf that tore, and the sides of a shaft ----
/** The same under other names, for materials that bring soil and noise of their own (field.ts). */
const DUG_HEAD = HEAD.replace('uniform highp sampler3D uN; ', '').replace(/\bsoil(Color|Relief|Lean)\b/g, 'dug$1');
/** Teaches a material of the ground to show dug earth where aTorn says so: 0 is whole turf, 1 bare earth, 3 a gap one sees no bottom of. The line between them is ragged. */
export function torn<M extends T.MeshStandardMaterial>(m: M) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + '-torn';
  m.onBeforeCompile = (s, gl) => {
    before.call(m, s, gl); const { uN: _, ...mine } = earth; Object.assign(s.uniforms, mine);
    s.vertexShader = 'attribute float aTorn; varying float eBare; varying vec3 eSpot;\n' + s.vertexShader.replace('#include <project_vertex>', 'eBare = aTorn; eSpot = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying float eBare; varying vec3 eSpot; float eTorn = 0.;\n#define BARE_SOIL eTorn\n${DUG_HEAD}\nvoid main() {`).replace('#include <lights_physical_fragment>', /* glsl */ `
    if (eBare > -.5) {
      vec3 w = pow(abs(inverseTransformDirection(normal, viewMatrix)), vec3(6.)); w /= w.x + w.y + w.z; vec3 q = eSpot * .95;
      float wide = texture(uN, eSpot * .31).r - .5, fine = texture(uN, eSpot * 1.3).r - .5, chunky = smoothstep(.45, .62, texture(uN, eSpot * .23 + .4).r);
      vec3 relief = mix(dugRelief(q.xz, 0.), dugRelief(q.xz * .8, 2.), chunky); float open = eBare + 1.5 * wide + .5 * fine + .22 * (relief.b - .5);
      eTorn = smoothstep(.40, .47, open);
      // thin cracks run through the turf before it parts
      float vein = abs(texture(uN, eSpot * .52 + .7).r - .5), crack = (1. - smoothstep(.004, .022, vein)) * smoothstep(.1, .3, open) * (1. - eTorn);
      vec3 c = mix(dugColor(q.xz, 0.) * 1.5, dugColor(q.xz * .8, 2.) * .8, chunky * .8) * w.y + dugColor(q.zy, 0.) * 1.5 * w.x + dugColor(q.xy, 0.) * 1.5 * w.z;
      c *= mix(.42, 1., smoothstep(.43, .66, open)) * mix(1., .12, smoothstep(1.9, 2.6, eBare)) * (1. - .28 * uWet); // in the shade of the torn edge
      vec2 u = dugLean(relief) * w.y; vec3 rough = normalize(normal + (viewMatrix * vec4(u.x, 0., u.y, 0.)).xyz * 1.1);
      if (earthSnow > .5) c = mix(c, vec3(.78, .85, .92), .8 * smoothstep(.62, .72, w.y * .6 + fine * .8));
      diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .35 * smoothstep(.25, .42, open) - .55 * crack), c, eTorn);
      normal = normalize(mix(normal, rough, eTorn)); roughnessFactor = mix(roughnessFactor, mix(1., .62, uWet), eTorn);
    }
    #include <lights_physical_fragment>`);
  };
  return m;
}
/** A shaft 1 in radius and 1 deep, seen from inside, cut with a pick: no stretch of it is smooth. */
function shaftGeo() {
  const N = 30, L = [0, .03, .08, .16, .26, .38, .52, .68, .84, 1], pos: number[] = [], tri: number[] = [];
  for (const [i, y] of L.entries()) for (let j = 0; j < N; j++) { const a = j / N * 2 * Math.PI; const bite = .09 * (hash(j % N + i * 40, 57) - .5) + .05 * Math.sin(a * 3 + i) ; const r = (i ? 1.1 - .2 * Math.min(1, y * 3) ** .6 - .06 * y : 1.17) + (i ? bite : 0); pos.push(Math.sin(a) * r, -y, Math.cos(a) * r); }
  for (let i = 0; i + 1 < L.length; i++) for (let j = 0; j < N; j++) { const k = (j + 1) % N, a = i * N + j, b = i * N + k, c = a + N, d = b + N; tri.push(a, b, c, b, d, c); }
  const low = (L.length - 1) * N, mid = pos.length / 3; pos.push(0, -1, 0); for (let j = 0; j < N; j++) tri.push(mid, low + j, low + (j + 1) % N);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(tri); g.computeVertexNormals(); return g;
}
/** The sides of open holes: dark topsoil under the turf, paler ground with stones in it below, and less and less light. */
export function shafts(cap: number) {
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, side: T.DoubleSide }); m.customProgramCacheKey = () => 'earth-shaft';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, earth); const v = 'varying vec3 eAt, eRound; varying float eDeep;\n';
    s.vertexShader = v + s.vertexShader.replace('#include <project_vertex>', 'eRound = position; eAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz; eDeep = -position.y * length(instanceMatrix[1].xyz);\n#include <project_vertex>');
    s.fragmentShader = v + s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <normal_fragment_maps>', /* glsl */ `
    {
      vec3 n = abs(inverseTransformDirection(normal, viewMatrix)), w = pow(n, vec3(4.)); w /= w.x + w.y + w.z; vec3 q = eAt * .95;
      float wide = texture(uN, eAt * .27).r - .5, fine = texture(uN, eAt * 1.1).r - .5, below = smoothstep(.22, .36, eDeep + .5 * wide + .1 * fine);
      vec3 top = soilColor(q.zy, 0.) * w.x + soilColor(q.xy, 0.) * w.z + soilColor(q.xz, 0.) * w.y, under = soilColor(q.zy * .9, 2.) * w.x + soilColor(q.xy * .9, 2.) * w.z + soilColor(q.xz * .9, 0.) * w.y;
      vec3 a = mix(soilRelief(q.zy, 0.), soilRelief(q.zy * .9, 2.), below), b = mix(soilRelief(q.xy, 0.), soilRelief(q.xy * .9, 2.), below); vec2 l = soilLean(a) * w.x, k = soilLean(b) * w.z;
      vec3 c = mix(top * 1.35, under * .85, below);
      c = mix(vec3(.05, .042, .018), c, smoothstep(.02, .06, eDeep + .05 * fine)); // the mat of roots
      c *= .1 + .9 * exp(-1.5 * max(0., eDeep - .05)); if (earthSnow > .5) c = mix(vec3(.7, .78, .86), c, smoothstep(.03, .09, eDeep + .08 * fine));
      diffuseColor.rgb = c; normal = normalize(normal + (viewMatrix * vec4(k.x, l.y + k.y, l.x, 0.)).xyz * 1.1);
    }`);
  };
  const mesh = new T.InstancedMesh(shaftGeo(), m, cap); mesh.onBeforeRender = () => { if (!asked) void loadEarth(); }; return mesh;
}

// ---- what lies in the ground ----
/** Loose earth strewn about, a hole with steep sides, a crater, one with everything in it burnt, and ground that is only scorched. */
export const LIES = { strewn: 0, pit: 1, crater: 2, burst: 3, scorch: 4 } as const;
/** How far the picture reaches, against the radius of the hole itself. */
const REACH = 2;
const PATCH_SHAPE = /* glsl */ `
float gRim(float r) { return smoothstep(.72, 1.04, r) * (1. - smoothstep(1.04, 1.62, r)); }
`;
const PATCH_V = /* glsl */ `
#include <begin_vertex>
gHow = iHow; gFade = iFade; gP = position.xz * iHow.y; 
if (iHow.x > 1.5 && iHow.x < 3.5) transformed.y += gRim(length(position.xz)) * iHow.z * .34 * (.7 + .6 * sin(atan(position.z, position.x) * 3. + iHow.w * 40.) * .5);
gW = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;`;
const PATCH_F = /* glsl */ `
vec3 gN = vec3(0., 1., 0.);
{
  float kind = gHow.x, R = gHow.y, deep = gHow.z, seed = gHow.w, turn = seed * 6.283, cs = cos(turn), sn = sin(turn);
  vec3 ray = normalize(gW - cameraPosition); vec2 slide = ray.xz / max(.16, -ray.y);
  float r = length(gP) / R, ragged = texture(uN, vec3(gW.xz * .11, seed)).r - .5, fine = texture(uN, vec3(gW.xz * .52, seed + .4)).r - .5;
  vec3 c; float a = 1.; vec2 q = gP; float d = 0.;
  if (kind > .5 && kind < 3.5 && r < 1.25) {
    // follow the line of sight down until it meets the side or the bottom
    float was = 0., gap = 0.; const int STEPS = 18;
    for (int i = 1; i <= STEPS; i++) {
      d = deep * float(i) / float(STEPS); q = gP + slide * d; float here = gFloor(q, R, deep, kind, seed); gap = here - d;
      if (gap <= 0.) { // close in on where it meets
        float far = d; for (int k = 0; k < 5; k++) { d = .5 * (was + far); if (gFloor(gP + slide * d, R, deep, kind, seed) > d) was = d; else far = d; }
        d = far; q = gP + slide * d; break;
      }
      was = d;
    }
    if (gFloor(gP, R, deep, kind, seed) <= .001) { d = 0.; q = gP; }
    float e = .03; gN = normalize(vec3(gFloor(q + vec2(e, 0.), R, deep, kind, seed) - gFloor(q - vec2(e, 0.), R, deep, kind, seed), 2. * e, gFloor(q + vec2(0., e), R, deep, kind, seed) - gFloor(q - vec2(0., e), R, deep, kind, seed)));
  }
  if (kind < .5) {
    vec2 uv = gW.xz * .95; float bits = soilRelief(uv * 1.3, 2.).b; c = mix(soilColor(uv, 0.) * 1.5, soilColor(uv * .8, 2.) * .7, .35);
    a = 1. - smoothstep(-.12, .16, r - 1.3 + ragged * 1.5 + fine * .7 - (bits - .5) * .9); vec2 u = soilLean(soilRelief(uv, 0.)); gN = normalize(vec3(u.x, 1., u.y));
  } else if (kind < 1.5) {
    vec3 side = vec3(q.x, -d * 1.0, q.y) + seed * 9.; float steep = 1. - smoothstep(.45, .8, gN.y); vec2 way = abs(q) / max(.001, length(q)); float chunky = smoothstep(.45, .6, texture(uN, side * .2).r);
    vec3 wall = mix(mix(soilColor(side.xy, 0.) * 1.6, soilColor(side.xy, 2.) * .75, chunky), mix(soilColor(side.zy, 0.) * 1.6, soilColor(side.zy, 2.) * .75, chunky), smoothstep(-.2, .2, way.x - way.y));
    c = mix(mix(soilColor(side.xz, 0.) * 1.6, soilColor(side.xz, 2.) * .75, chunky), wall, steep);
    c *= exp(-3.1 * d) * 1.05; // hardly any of the sky is seen from down there
    a = 1. - smoothstep(.93, 1.01, length(gP) / gEdge(gP, R, seed));
  } else {
    float burnt = step(2.5, kind); vec2 p = q / (R * ${(2 * REACH).toFixed(1)}), uv = mat2(cs, sn, -sn, cs) * p + .5; float layer = 3. + burnt;
    c = soilColor(uv, layer); vec3 relief = soilRelief(uv, layer); vec2 u = mat2(cs, -sn, sn, cs) * soilLean(relief);
    // the picture gives the shape of it, and stones and soil in their real size the detail
    vec2 close = (q - gP + gW.xz) * 1.05 + seed; vec3 bits = soilRelief(close, 2.);
    c = mix(soilColor(close, 2.) * mix(vec3(1.), vec3(.26, .25, .25), burnt), c, burnt > .5 ? .55 : .42) * 1.1; relief = mix(bits, relief, .25); u = mix(soilLean(bits), u, .3);
    if (kind < 3.5) {
      float e = .05, h = gRim(r + e) - gRim(r - e); gN = normalize(gN + vec3(gP.x, 0., gP.y) / max(.01, length(gP)) * -h * deep * .34 / (2. * e * R));
      c *= mix(1., .5, smoothstep(.0, 1., d / max(.01, deep))) * (burnt > .5 ? 1. : .8);
      // earth was thrown out in rays
      float way = atan(gP.y, gP.x), rays = texture(uN, vec3(cos(way) * .3, sin(way) * .3, seed)).r - .5;
      a = 1. - smoothstep(-.2, .26, r - 1.42 - rays * 1.5 + ragged * .8 + fine * .5 - (relief.b - .5) * .8);
    } else a = .88 * (1. - smoothstep(-.35, .3, r - 1.25 + ragged * 1.8 + fine * .5));
    gN = normalize(gN + vec3(u.x, 0., u.y) * .9);
  }
  a *= 1. - smoothstep(1.8, 1.98, r); a *= gFade; if (a < .01) discard;
  diffuseColor = vec4(c, a);
}`;
const FLOOR = /* glsl */ `
float gEdge(vec2 p, float R, float seed) { vec2 w = p / max(.001, length(p)); return R * (.9 + .28 * (texture(uN, vec3(w * .16, seed)).r - .35)); }
float gFloor(vec2 p, float R, float deep, float kind, float seed) {
  if (kind < 1.5) return deep * (1. - smoothstep(.74, 1., length(p) / gEdge(p, R, seed)));
  float r = length(p) / R; return deep * (1. - smoothstep(.12, 1.02, r));
}`;
function patchMaterial() {
  const m = new T.MeshStandardMaterial({ roughness: 1, metalness: 0, transparent: true, depthWrite: false });
  m.customProgramCacheKey = () => 'earth-patch';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, earth); const v = 'varying vec4 gHow; varying float gFade; varying vec2 gP; varying vec3 gW;\n';
    s.vertexShader = 'attribute vec4 iHow; attribute float iFade;\n' + v + PATCH_SHAPE + s.vertexShader.replace('#include <begin_vertex>', PATCH_V);
    s.fragmentShader = v + s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD + PATCH_SHAPE + FLOOR).replace('#include <color_fragment>', PATCH_F).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(gN, 0.)).xyz);');
  };
  pitted(m); return m;
}
/** Everything that lies in the ground itself, drawn as one flat mesh each. */
export class Patches {
  mesh: T.InstancedMesh; private how: T.InstancedBufferAttribute; private fade: T.InstancedBufferAttribute; private n = 0; readonly cap: number;
  constructor(cap: number) {
    this.cap = cap; const rings = [.4, .72, .88, 1.04, 1.25, 1.62, REACH], N = 28, pos: number[] = [0, 0, 0], tri: number[] = [];
    for (const r of rings) for (let j = 0; j < N; j++) { const a = j / N * 2 * Math.PI; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
    for (let j = 0; j < N; j++) { const k = (j + 1) % N; tri.push(0, 1 + k, 1 + j); for (let i = 0; i < rings.length - 1; i++) { const a = 1 + i * N; tri.push(a + j, a + k, a + N + j, a + k, a + N + k, a + N + j); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(pos.map((_, i) => +(i % 3 === 1)), 3)); g.setIndex(tri);
    g.setAttribute('iHow', this.how = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4)); g.setAttribute('iFade', this.fade = new T.InstancedBufferAttribute(new Float32Array(cap), 1));
    this.mesh = new T.InstancedMesh(g, patchMaterial(), cap); this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.raycast = () => {};
    this.mesh.renderOrder = 1; // over the mud people tread
  }
  begin() { this.n = 0; }
  put(what: keyof typeof LIES, x: number, y: number, z: number, radius: number, deep: number, seed: number, fade = 1) {
    if (this.n >= this.cap || radius < .03 || fade <= 0) return; this.mesh.setMatrixAt(this.n, M.makeScale(radius, 1, radius).setPosition(x, y, z)); this.how.setXYZW(this.n, LIES[what], radius, deep, seed); this.fade.array[this.n++] = fade;
  }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n && !asked) void loadEarth(); if (this.n) this.mesh.instanceMatrix.needsUpdate = this.how.needsUpdate = this.fade.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as T.Material).dispose(); this.mesh.dispose(); }
}
