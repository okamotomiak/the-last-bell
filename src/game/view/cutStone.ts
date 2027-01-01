// The surface of every cut stone. It is laid on in metres, as if each block were sawn out of one big slab, so grain, tool marks and worn edges keep their size on a brick and on a lintel alike. public/stone holds the maps: colour, and relief (normal in red and green, hollows dark in blue), and growth (pale lichen, orange lichen, moss), which only the ready-made castles have: what the player cuts is new.
import * as THREE from 'three';

/** Metres that the maps cover, across and up. METRES in scripts/make-stone.py has to agree. */
const TILE = [2.5, 2];
/** How far the edges of a new block are rounded off, m. The shader varies it from corner to corner. */
const EDGE = 0.04;
/** In the y channel of aS: a block whose edges stay the same size however it is scaled. */
export const BLOCK = 2;

export const cut = { cutColor: { value: null as THREE.Texture | null }, cutRelief: { value: null as THREE.Texture | null }, cutGrowth: { value: null as THREE.Texture | null }, cutReady: { value: false } };
let pending: Promise<void> | undefined;
/** Never fails: without its maps a stone is drawn in one plain colour. */
export function loadCut(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  const get = async (name: string, colour: boolean) => { const t = await new THREE.TextureLoader().loadAsync(`/stone/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (colour) { t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; } return t; };
  return pending ??= Promise.all([get('cut', true), get('cut-relief', false), get('cut-growth', false)]).then(([color, relief, growth]) => { cut.cutGrowth.value = growth; cut.cutColor.value = color; cut.cutRelief.value = relief; cut.cutReady.value = true; })
    .catch(error => { pending = undefined; console.warn('Using plain stone', error); });
}

/** A block of one by one by one. Its corners sit at the very edge and aOff, in metres, pulls them in to the rounding. */
export function blockGeo() {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], off: number[] = [], index: number[] = [];
  for (let axis = 0; axis < 3; axis++) for (const side of [-1, 1]) {
    const first = pos.length / 3, u = (axis + 1) % 3, v = (axis + 2) % 3;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const at = [0, 0, 0], n = [0, 0, 0], o = [0, 0, 0]; at[axis] = side; at[u] = i < 2 ? -1 : 1; at[v] = j < 2 ? -1 : 1;
      n[axis] = side; if (i === 0 || i === 3) n[u] = at[u]; if (j === 0 || j === 3) n[v] = at[v];
      const l = Math.hypot(...n); for (let k = 0; k < 3; k++) { n[k] /= l; o[k] = EDGE * (n[k] - at[k]); }
      pos.push(...at.map(x => x / 2)); nor.push(...n); off.push(...o); uv.push(i / 3, j / 3);
    }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const a = first + j * 4 + i, b = a + 1, c = a + 4, d = a + 5; index.push(...(side > 0 ? [a, b, d, a, d, c] : [a, d, b, a, c, d])); }
  }
  const g = new THREE.BufferGeometry(), put = (k: string, a: number[], size: number) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), size));
  put('position', pos, 3); put('normal', nor, 3); put('uv', uv, 2); put('aOff', off, 3); g.setIndex(index); return g;
}

export const CUT_VERT_HEAD = /* glsl */ `
varying vec3 vHalf, vAx, vAy;
uniform highp sampler3D uN;
/** Bigger on some corners than on others, and all of them bigger on a worn stone. */
vec3 rounded(vec3 off, vec3 size) {
  float rag = textureLod(uN, position * size * .31 + iA.z * 5.3, 0.).r;
  return off * min(vec3(1.), size / .16) * (.45 + 1.5 * rag * rag + 1.2 * iA.x);
}
`;
/** Goes in ahead of everything that reads the normal. The normals of a block are those of the real one, at any size. */
export const CUT_NORMAL = /* glsl */ `
vec3 cutSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
bool block = aS.y == ${BLOCK.toFixed(1)};
if (block) objectNormal *= cutSize;
vHalf = block ? cutSize * .5 : vec3(0.);
vAx = normalize(normalMatrix * instanceMatrix[0].xyz); vAy = normalize(normalMatrix * instanceMatrix[1].xyz);
`;
export const CUT_HEAD = /* glsl */ `
uniform sampler2D cutColor, cutRelief, cutGrowth; uniform bool cutReady;
varying vec3 vHalf, vAx, vAy; vec3 cutLean; float cutRough;
`;
// Each side of a stone is a different piece of the slab. The bed of the rock runs level on all four upright sides.
export const CUT_COLOR = /* glsl */ `
{
  vec3 n = normalize(vLN), k = pow(abs(n), vec3(8.)); k /= k.x + k.y + k.z;
  vec3 dx = dFdx(vLocal), dy = dFdy(vLocal), h = fract(vA.z * vec3(17.31, 41.77, 93.13) + sign(n) * vec3(.21, .37, .13));
  vec2 t = vec2(h.x > .5 ? -1. : 1., 1.), per = t / vec2(${TILE.map(m => m.toFixed(1)).join()});
  bool old = vS.z > .5 && uIce < .5; vec3 color = vec3(0.), grown = vec3(0.); cutLean = vec3(0.); cutRough = 0.;
  if (cutReady) {
    if (k.x > .02) { vec2 at = vLocal.zy * per + h.yz; color += k.x * textureGrad(cutColor, at, dx.zy * per, dy.zy * per).rgb; vec3 r = textureGrad(cutRelief, at, dx.zy * per, dy.zy * per).rgb; r.xy = (r.xy * 2. - 1.) * t; cutLean += k.x * vec3(0., r.y, r.x); cutRough += k.x * r.z; if (old) grown += k.x * textureGrad(cutGrowth, at, dx.zy * per, dy.zy * per).rgb; }
    if (k.y > .02) { vec2 at = vLocal.xz * per + h.zx; color += k.y * textureGrad(cutColor, at, dx.xz * per, dy.xz * per).rgb; vec3 r = textureGrad(cutRelief, at, dx.xz * per, dy.xz * per).rgb; r.xy = (r.xy * 2. - 1.) * t; cutLean += k.y * .65 * vec3(r.x, 0., r.y); /* worn flat by feet */ cutRough += k.y * r.z; if (old) grown += k.y * textureGrad(cutGrowth, at, dx.xz * per, dy.xz * per).rgb; }
    if (k.z > .02) { vec2 at = vLocal.xy * per + h.xy; color += k.z * textureGrad(cutColor, at, dx.xy * per, dy.xy * per).rgb; vec3 r = textureGrad(cutRelief, at, dx.xy * per, dy.xy * per).rgb; r.xy = (r.xy * 2. - 1.) * t; cutLean += k.z * vec3(r.x, r.y, 0.); cutRough += k.z * r.z; if (old) grown += k.z * textureGrad(cutGrowth, at, dx.xy * per, dy.xy * per).rgb; }
  } else { color = vec3(.389, .338, .282); cutRough = .6; }
  cutRough = .97 - .16 * cutRough;
  // no two blocks come from quite the same bed
  vec2 own = fract(vA.z * vec2(57.19, 83.71));
  color *= (.8 + .4 * own.x) * mix(vec3(1.07, 1., .9), vec3(.95, 1., 1.07), own.y);
  if (vHalf.x > 0.) {
    // edges get knocked: fresh pale stone in uneven chips, all within centimetres of the edge
    vec3 d = vHalf - abs(vLocal); float e = d.x + d.y + d.z - min(d.x, min(d.y, d.z)) - max(d.x, max(d.y, d.z));
    float a = texture(uN, vLocal * .37 + vA.z).r, b = texture(uN, vLocal * 1.6 + vA.z).r, reach = .004 + .05 * a * a * a + .05 * vA.x * a;
    float chip = 1. - smoothstep(reach * .55, reach, e + (b - .5) * .016);
    color = mix(color, color * .6 + vec3(.21, .19, .16), chip * .62); cutLean *= 1. - .4 * chip;
    // the mason leaves the middle a little proud, and dirt and shade gather in the joints
    vec3 slope = sign(vLocal) * (1. - smoothstep(vec3(0.), min(vec3(.13), vHalf), d)) * (1. - k);
    cutLean += slope * (.12 + .3 * a); color *= 1. - .5 * (1. - smoothstep(.0, .022 + .02 * a, e));
  }
  diffuseColor.rgb *= color;
  if (old) {
    // years of weather: moss in the hollows, on ledges and near the ground, lichen where it is dry, dark green runs of water
    float some = texture(uN, vLocal * .045 + vA.z * 3.1).r, across = abs(n.x) > abs(n.z) ? vLocal.z : vLocal.x, up = clamp(vWN.y, 0., 1.), foot = 1. - smoothstep(.1, 1.7, vWY);
    float lum = dot(diffuseColor.rgb, vec3(.3, .59, .11));
    float run = smoothstep(.5, .72, texture(uN, vec3(across * .23, vLocal.y * .012, vA.z)).r) * (1. - up) * smoothstep(.35, .6, some);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .56, .3) * lum, .55 * run);
    float lichen = smoothstep(.42, .6, texture(uN, vLocal * .03 + vA.z * 7.7).r) * (1. - .8 * foot) * (1. - run);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.4, 1.45, 1.3) * (lum * .6 + .05), .75 * grown.r * lichen);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.9, 1.05, .35) * (lum * .8 + .02), .7 * grown.g * lichen);
    float moss = grown.b * smoothstep(.34, .6, some * .7 + .25 * up + .4 * foot);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .74, .2) * (.05 + 1.1 * lum) * (.35 + .9 * grown.b), .85 * moss); cutRough = mix(cutRough, 1., moss);
  }
}
`;
export const CUT_LEAN = /* glsl */ `
normal = normalize(normal + (vAx * cutLean.x + vAy * cutLean.y + cross(vAx, vAy) * cutLean.z) * .88);
`;
