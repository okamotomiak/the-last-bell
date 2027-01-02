// One patched standard material draws almost everything. Geometry says what a surface is made of, instances say how worn, burnt, selected or faded it is.
import { lanterns } from './airGlow.ts';
import { SAG } from '../../sim/ruinCells.ts';
import * as THREE from 'three';
import { BEND } from './shooting.ts';
import { cut, CUT_COLOR, CUT_HEAD, CUT_LEAN, CUT_NORMAL, CUT_VERT_HEAD } from './cutStone.ts';
import { wood, WOOD_COLOR, WOOD_HEAD, WOOD_LEAN, WOOD_NORMAL, WOOD_VERT_HEAD } from './timberSkin.ts';
import { sortOf, surface as surfaces, SURFACE_HEAD, SURFACE_FINISH, SURFACE_NORMAL, SURFACE_SKIN, SURFACE_LEAF, SURFACE_EDGE } from './surface.ts';
import { field, FIELD_HEAD, FIELD_COLOR, FIELD_NORMAL, GRAINED, GRAIN_HEAD, GRAIN_COLOR, GRAIN_NORMAL } from './field.ts';

/** What a triangle is made of. */
export const S = { plain: 0, wood: 1, stone: 2, iron: 3, skin: 4, bronze: 5, rope: 6, rock: 7, lamp: 8, grass: 9, ground: 10, thatch: 11, plaster: 12, bark: 13, hide: 14, wool: 15, face: 16, mail: 17, cliff: 18, lime: 19, brush: 20, mud: 21, forged: 22 } as const;
export type Surf = keyof typeof S;
/** Centres of the hemp lashings and their contact shadows, in metres. */
export const MAT_TIE = .73;

function noiseTexture() {
  const n = 32, d = new Uint8Array(n * n * n);
  let h = 1234567;
  for (let i = 0; i < d.length; i++) { h = Math.imul(h ^ (h >>> 15), 2246822519) + 374761393; d[i] = (h >>> 11) & 255; }
  const t = new THREE.Data3DTexture(d, n, n, n);
  t.format = THREE.RedFormat; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
export const uniforms = {
  uN: { value: noiseTexture() }, uTime: { value: 0 }, uWind: { value: new THREE.Vector3(0.3, 0, 0.1) }, uWet: { value: 0 }, /** 1 where every stone is a block of ice */ uIce: { value: 0 }, uLamp: { value: 1 }, /** how far the grid has moved in which new models are mixed in */ uMix: { value: new THREE.Vector2() },
};
/** Parts of a building carry -(stage + 2 * loss) in aS.w, and the building says how far along it is as bite = progress - 200.
 * A part drops into place at its stage. Loss 1 to 9 means it falls off past that many tenths of wear, 10 means it only stands while work goes on. */
const RISE = /* glsl */ `
vBuild = 1.;
if (aS.w <= -32.) {
  // Cut the actual building into courses. Keep its profile through fire,
  // losing the upper courses on the same two structural damage thresholds.
  float h = -aS.w - 32.;
  float p = iB.z + 200.;
  float edge = sin(position.x * 5. + iA.z * 13.) * cos(position.z * 4.2 - position.x * 2.);
  float rough = iA.x >= .55 ? .13 : .018;
  vBuild = p >= .995 ? 1. : max(.035, p) - h + edge * rough;
  // The middle of a worn roof gives in before it goes, see sag() in ruinCells.ts.
  transformed.y -= clamp((iA.x - ${SAG.from.toFixed(2)}) / ${(SAG.to - SAG.from).toFixed(2)}, 0., 1.) * ${SAG.deep.toFixed(2)} * smoothstep(1.25, 2.35, position.y) * exp(-1.1 * dot(position.xz, position.xz));
} else if (aS.w < 0.0) {
  float q = -aS.w, loss = floor(q * 0.5), from = q - loss * 2.0, p = iB.z < -100.0 ? iB.z + 200.0 : 1.0;
  transformed.y += 0.3 * (1.0 - smoothstep(0.0, 0.02, p - from));
  if (p < from || (loss > 0.5 && loss < 9.5 && iA.x > loss * 0.1) || (loss > 9.5 && p > 0.995)) transformed = vec3(0.0);
}`;
// Coats use the spare wood-damage channel for front and back hip angles.
// Bend around the belt, preserving the length of each panel in the shadow pass too.
const HEM = /* glsl */ `
if (aS.y == 3. && position.y < 0. && iB.z > 0.) {
  float angle = (position.z > 0. ? mod(iB.z, 256.) : floor(iB.z / 256.)) * .01;
  float fold = smoothstep(.0, .14, abs(position.z));
  transformed.z += sign(position.z) * sin(angle) * -position.y * fold;
  transformed.y *= mix(1., cos(angle), fold);
}`;
const WIND = /* glsl */ `
if (aS.w > 0.0) {
  float w = aS.w, gust = length(uWind), ph = iA.z * 40.0 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5;
  if (aS.x > 8.5) {
    float g = sin(uTime * (1.6 + gust * 2.0) + ph) * (0.06 + 0.12 * gust) + gust * 0.22;
    vec2 d = gust > 0.01 ? uWind.xz / gust : vec2(1.0, 0.0);
    transformed.xz += (d * g + vec2(sin(uTime * 2.3 + ph * 1.7), cos(uTime * 1.9 + ph)) * 0.02) * w / iSc.xz;
  } else {
    float fly = clamp(gust * 1.3 + 0.22, 0.0, 1.0);
    transformed.z += sin(w * 5.5 - uTime * (3.5 + gust * 6.0) + ph) * w * (0.10 + 0.16 * gust);
    transformed.y += sin(w * 4.0 - uTime * 3.1 + ph) * w * 0.05 - w * w * (1.0 - fly) * 0.35;
  }
}
`;
const VERT_HEAD = /* glsl */ `
attribute vec3 aCol; attribute vec4 aS; attribute vec3 aOff; attribute vec3 iCol; attribute vec4 iA; attribute vec4 iB;
uniform float uTime; uniform vec3 uWind;
varying float vBuild; varying vec3 vCol; varying vec4 vS; varying vec4 vA; varying vec4 vB; varying vec3 vLocal; varying vec3 vLN; varying vec3 vWN; varying vec3 vUp; varying float vWY;
#include <common>`;
// aOff is in metres and ignores the instance scale, so bevels, knots and rope keep their size on a piece of any length.
const VERT = /* glsl */ `
#include <begin_vertex>
vec3 iSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
#ifdef LB_CUT
  vec3 off = aS.y == 2. ? rounded(aOff, iSc) : aOff;
#else
  vec3 off = aOff;
#endif
transformed += off / iSc;
vLocal = position * iSc + off;
#ifdef LB_WOOD
  if (aWood.x > 4.5) vLocal.x += (iB.z + 300.) * .1;
#endif
${RISE}${HEM}${BEND}
${WIND}
vCol = aCol * mix(vec3(1.0), iCol, aS.z); vS = aS;
if (aS.x == 19.) {
  // Signed distance across the bed, even for rotated radial joints.
  vS.y = iSc.x < min(iSc.y, iSc.z) ? vLocal.x : (iSc.y < iSc.z ? vLocal.y : vLocal.z);
}
vA = iA; vB = iB; vLN = normal;
#if defined(LB_CUT) || defined(LB_WOOD)
  vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (objectNormal / (iSc * iSc)));
#else
  vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (normal / (iSc * iSc)));
#endif
{ mat3 to = mat3(modelMatrix) * mat3(instanceMatrix); vUp = normalize(vec3(to[0].y, to[1].y, to[2].y) / iSc); } // which way of its own is up, as a gate may have been made lying down
vWY = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;`;
/** Alpha over 1 tells the last pass what shines, see grade.js. */
const LIT = '#include <opaque_fragment>\n#ifdef OPAQUE\n  gl_FragColor.a += .1 * min(1., fLit);\n#endif';
const FRAG_HEAD = /* glsl */ `
uniform highp sampler3D uN; uniform float uTime, uWet, uLamp, uIce; uniform vec2 uMix;
varying float vBuild; varying vec3 vCol; varying vec4 vS; varying vec4 vA; varying vec4 vB; varying vec3 vLocal; varying vec3 vLN; varying vec3 vWN; varying vec3 vUp; varying float vWY;
float fRough, fMetal; vec3 fGlow; /* light of its own, which the last pass spreads */ float fLit;
float bayer(vec2 p) { vec2 q = floor(mod(p, 4.0)); vec2 a = mod(q, 2.0), b = floor(q * 0.5); return (4.0 * (2.0 * abs(a.x - a.y) + a.y) + 2.0 * abs(b.x - b.y) + b.y + 0.5) / 16.0; }
#include <common>`;
// Clear blue ice with milky clouds and white cracks inside, and snow on whatever faces up. s is 2 for cut blocks, 7 for the glacier.
const ICE = /* glsl */ `
    float value = dot(c, vec3(.3, .59, .11)), up = vWN.y;
    float fine = texture(uN, P * .75 + seed).r, cloud = texture(uN, P * .042 + seed * 2.).r;
    float seam = texture(uN, P * vec3(.09, .06, .09) + seed + .5).r + (fine - .5) * .035;
    float crack = 1. - smoothstep(.0, .012 + .05 * wear, abs(seam - .5));
    #ifdef FLAT_SHADED
      vec3 facing = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    #else
      vec3 facing = normalize(vNormal);
    #endif
    float rim = pow(1. - abs(dot(facing, normalize(vViewPosition))), 3.);
    float hue = clamp(2.2 * (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) - .75, 0., 1.);
    vec3 dye = c;
    if (s == 7.) {
      // melt water runs down a cliff, so its bands are upright
      float flute = texture(uN, vec3(P.x * .17, P.y * .012, P.z * .17)).r, band = texture(uN, vec3(P.xz * .012, P.y * .075)).r;
      c = mix(vec3(.012, .19, .40), vec3(.27, .68, .88), clamp(1.25 * flute * (.5 + .8 * band) + .7 * (value - .45), 0., 1.));
      c = mix(c, vec3(.74, .90, .97), .42 * smoothstep(.68, .86, flute + .16 * fine));
    } else {
      c = mix(vec3(.05, .25, .43), vec3(.47, .70, .84), clamp(1.15 * value + .42 * (cloud - .5) + .3 * (n - .5), 0., 1.));
      c = mix(c, vec3(.86, .94, .98), .35 * smoothstep(.58, .82, n));
      c = mix(c, dye * (.8 + .5 * cloud + .3 * n), hue);
    }
    c = mix(c, vec3(.88, .96, 1.), crack * (.3 + .55 * min(1., wear * 2.)));
    c += vec3(.10, .20, .25) * rim;
    float laid = smoothstep(.62, .86, up + (n - .5) * .3);
    c = mix(c, vec3(.80, .87, .93) * (.93 + .12 * fine), laid * (s == 7. ? .96 : .72));
    fRough = mix(.2 + .32 * n, .95, laid);`;
const FRAG = /* glsl */ `
if (vBuild < 0.) discard;
{ // with a minus it is the other half of a mixed level, and with two more a model that has only just come, see lod.ts: its grid moves on with every picture
  float part = abs(vB.x), y = bayer(gl_FragCoord.xy + (part > 1.5 ? uMix : vec2(0.0))); if (part > 1.5) part -= 2.0;
  if (part > 0.01 && (vB.x > 0.0 ? y < part : y >= part)) discard;
}
{
  vec3 c = vCol;
  #ifdef LB_MODEL
    c *= diffuseColor.rgb;
  #endif
  vec3 P = vLocal; float s = floor(vS.x + .5), seed = vA.z, wear = vA.x; fRough = 0.92; fMetal = 0.0; fGlow = vec3(0.0); fLit = 0.;
  float n = texture(uN, P * 0.11 + seed).r;
  bool ice = uIce > .5 && (s == 2. || s == 7. || s == 19.);
  if (ice) {${ICE}
  } else
  if (s == 22.) {
    // Scratches follow the workpiece as the weapon turns. The mipmapped
    // noise volume fades file marks and pits out at battlefield distance.
    float scale = texture(uN, P * 1.65 + seed).r;
    float grit = texture(uN, P * 9. + seed).r;
    float file = texture(uN, vec3(P.x + .32 * P.y, P.y * 18., P.z * 4.) + seed).r;
    float pits = smoothstep(.68, .88, grit + .25 * (scale - .5));
    c *= (.46 + .63 * scale + .28 * grit + .17 * file) * (1. - .48 * pits);
    c = mix(c, vec3(.087,.048,.022), .32 * smoothstep(.69,.86,scale));
    fRough = .31 + .25 * scale + .19 * pits;
    fMetal = .68 - .18 * pits;
  } else if (s == 20.) { // Long strips of cambium showing through the bark of small branches.
    vec3 along = vS.y < .5 ? P.yxz : P;
    float fibre = texture(uN, along * vec3(2.7, .23, 2.7) + seed).r;
    c *= .63 + .6 * fibre;
    c = mix(c, vec3(.51, .29, .12), .65 * smoothstep(.67, .8, fibre));
    if (vS.y < .5) { // Shade the packed sides of the rods and the wood under each lashing.
      float tie = abs(abs(P.x) - ${MAT_TIE});
      float fleck = texture(uN, P * vec3(1.1, 4., 4.) + seed).r;
      c *= .55 + .88 * fleck;
      c = mix(c, vec3(.48, .36, .25), .55 * smoothstep(.68, .83, fleck));
      c *= (.4 + .6 * smoothstep(.0, .067, P.y)) * (.53 + .47 * smoothstep(.02, .072, tie));
    }
    float wet = 1. - smoothstep(-.38, -.17, vWY + .05 * n);
    c *= 1. - .32 * wet;
    fRough = .93 - .46 * wet;
  } else if (s == 1. || s == 13.) {
    vec3 Q = vS.y < 0.5 ? P.yzx : vS.y < 1.5 ? P.zxy : P.xyz, N = vS.y < 0.5 ? vLN.yzx : vS.y < 1.5 ? vLN.zxy : vLN.xyz;
    float g = texture(uN, vec3(Q.xy * 0.8, Q.z * 0.045) + seed).r, h = texture(uN, vec3(Q.xy * 0.3, Q.z * 0.03) + seed * 1.7).r;
    float end = smoothstep(0.75, 0.95, abs(N.z)), ring = 0.5 + 0.5 * sin(length(Q.xy + (h - 0.5) * 0.03) * 190.0);
    #ifdef LB_WOOD
      // cracks run along the grain: across it these would be worms, and the picture of a sawn end has its own
      float k = texture(uN, vec3(Q.xy * 0.62, Q.z * 0.035) + seed + 0.3).r + end + (vWood.x > 5.5 ? 1. : 0.);
    #else
      c = mix(c * (0.62 + 0.5 * g + 0.34 * h), c * (0.9 + 0.22 * ring), end);
      float k = texture(uN, vec3(Q.xy * 0.45, Q.z * 0.07) + seed + 0.3).r;
    #endif
    // a crack thinner than a pixel grows fainter, where it would come apart into dots
    float gape = 0.02 + 0.06 * wear, blur = min(.2, fwidth(k)); c *= 1.0 - 0.8 * smoothstep(0.1, 0.55, wear) * (1.0 - smoothstep(0.0, gape + blur, abs(k - 0.5))) * gape / (gape + blur);
    if (vB.z > -90.0) {
      float face = smoothstep(0.15, 0.6, vWN.z + (h - 0.5) * 0.3), w = (0.03 + 0.11 * wear) * face, deep = Q.z - vB.z + (g - 0.5) * 0.045, d = abs(deep);
      // hewn like a V: the lower side of the cut lies in the light and the upper one in the shade
      float bite = face * step(d, w); c = mix(c, vec3(0.66, 0.43, 0.2) * (deep < 0.0 ? 0.55 + 0.5 * d / max(w, 0.01) : 0.16 + 0.22 * d / max(w, 0.01)) * (0.75 + 0.5 * h), bite);
    }
    fRough = 0.9;
  } else if (s > 1.5 && s < 2.5) {
    float b = texture(uN, P * 0.75 + seed).r, m = texture(uN, P * 0.035 + seed * 2.0).r;
    c *= 0.78 + 0.26 * n + 0.2 * b; c = mix(c, c * vec3(1.1, 1.0, 0.84), m);
    c = mix(c, vec3(0.2, 0.23, 0.13), 0.4 * smoothstep(0.62, 0.8, n) * smoothstep(0.3, 0.9, vWN.y));
    // a crack is as wide as it is anywhere, also where the noise it follows is flat: there it would spread into a smudge
    float k0 = texture(uN, P * 0.085 + seed + 0.5).r, steep = length(vec2(dFdx(k0), dFdy(k0))) / max(1e-5, max(length(dFdx(P)), length(dFdy(P)))), px = max(length(dFdx(P)), length(dFdy(P)));
    float off = abs(k0 + (b - 0.5) * 0.05 - 0.5) / max(steep, 0.12), gape = (0.004 + 0.026 * wear) * smoothstep(0.28, 0.58, texture(uN, P * 0.21 + seed).r + (b - 0.5) * 0.3); // and it opens and closes along its way
    c *= 1.0 - 0.85 * smoothstep(0.06, 0.4, wear) * (1.0 - smoothstep(0.0, gape + px, off)) * min(1.0, 2.0 * gape / px) * smoothstep(0.03, 0.12, steep);
    #ifdef LB_SHOT
      // Fracture planes and exposed grains rotate with the projectile.
      vec3 bed = vec3(P.x, P.y + .34 * P.x - .2 * P.z, P.z);
      float seam = texture(uN, bed * vec3(.14, .53, .14)).r;
      float grit = texture(uN, bed * 3.3).r;
      float chip = abs(seam + .11 * (b - .5) + .05 * (grit - .5) - .36);
      float fissure = (1. - smoothstep(.004, .039, chip)) * smoothstep(.35, .65, n);
      c *= .75 + .48 * smoothstep(.24, .75, seam) + .43 * (b - .5) + .53 * (grit - .5);
      c *= 1. - .56 * fissure;
      c = mix(c, vec3(.49,.44,.35), .42 * smoothstep(.65,.89,grit));
    #endif
    fRough = 0.95;
  } else if (s > 2.5 && s < 3.5) { float b = texture(uN, P * 0.9 + seed).r; c *= 0.7 + 0.6 * b; fRough = 0.42 + 0.3 * n; fMetal = 0.55; }
  else if (s > 4.5 && s < 5.5) { float b = texture(uN, P * 0.5).r; float pat = smoothstep(0.5, 0.75, n) * smoothstep(0.2, -0.6, vLN.y); c = mix(c * (0.85 + 0.3 * b), vec3(0.16, 0.36, 0.27), pat * 0.55); fRough = 0.3 + pat * 0.4; fMetal = 0.85 - pat * 0.6; }
  else if (s > 5.5 && s < 6.5) c *= 0.62 + 0.45 * smoothstep(-0.6, 0.7, sin((P.x + P.y * 1.7 + P.z) * 150.0));
  else if (s > 6.5 && s < 7.5) {
    float st = texture(uN, vec3(P.xz * 0.012, P.y * 0.07) + 0.2).r, b = texture(uN, P * 0.35).r, big = texture(uN, P * 0.02 + 0.4).r;
    c *= 0.6 + 0.45 * st + 0.2 * b + 0.25 * big;
    float top = smoothstep(0.62, 0.86, vWN.y + (n - 0.5) * 0.35); c = mix(c, vec3(0.16, 0.175, 0.075) * (0.75 + 0.6 * b), top * 0.85);
  } else if (s > 7.5 && s < 8.5) { fGlow = c * uLamp; fLit = .3 - dot(fGlow, vec3(1.)); /* a lamp, not a fire: a third of the lift, once its light is added below, see grade.js */ }
  else if (s == 11.) { // straw laid down the slope: vS.y says which way the ridge runs
    float a = vS.y < 0.5 ? P.x : P.z, g = texture(uN, vec3(a * 1.5, P.y * 0.07, seed)).r, h = texture(uN, vec3(a * 0.42, P.y * 0.05, seed + 0.4)).r, b = texture(uN, P * 0.09 + seed).r;
    c *= 0.5 + 0.6 * g + 0.34 * h; c = mix(c, c * vec3(0.78, 0.92, 0.6), 0.75 * smoothstep(0.52, 0.72, b)); c *= 1.0 - 0.75 * smoothstep(0.1, 0.8, wear) * smoothstep(0.5, 0.36, n); fRough = 1.0;
  }
  else if (s == 19.) { // lime and sharp sand, struck off with a trowel and weathered: pits, grit and grey patches
    float lime = texture(uN, P * .56 + seed).r;
    float sand = texture(uN, P * 2.8 + seed).r;
    float grit = texture(uN, P * 5.9 + seed).r;
    // Irregular shadow where the recessed pointing meets the dressed stone.
    float across = vS.y + .009 * (lime - .5) + .003 * (sand - .5);
    float edge = smoothstep(.002, .014, abs(across));
    vec3 binder = mix(vec3(.21, .175, .131), c, smoothstep(.2, .8, lime));
    c = binder * (.46 + .42 * n + .5 * sand) * (1. - .56 * edge);
    c *= 1. - .62 * smoothstep(.66, .83, sand) + .48 * smoothstep(.62, .86, grit);
    fRough = 1.;
  }
  else if (s == 21.) { // The damp, trampled dirt between the logs.
    float grit = texture(uN, P * 3.5 + seed).r;
    c *= (.54 + .92 * grit) * (.6 + .4 * smoothstep(.02, .1, P.y));
    fRough = .92 - .32 * uWet;
  }
  else if (s == 10. && soilReady && uSoil > .5) {
    float a = texture(uN, vec3(P.xz * 0.02, 0.1)).r, b = texture(uN, vec3(P.xz * 0.09, 0.4)).r; c *= .78 + .28 * a + .24 * b;
  }
  else if (s == 10.) {
    float a = texture(uN, vec3(P.xz * 0.02, 0.1)).r, b = texture(uN, vec3(P.xz * 0.09, 0.4)).r, d = texture(uN, vec3(P.xz * 0.6, 0.7)).r, e = texture(uN, vec3(P.xz * 0.28, 0.23)).r;
    c *= 0.66 + 0.28 * a + 0.26 * b + 0.18 * d; c = mix(c, c * 1.55 + 0.02, smoothstep(0.8, 0.86, e) * 0.5);
    fRough = 1.0;
  } else if (s < 0.5) c *= 0.86 + 0.2 * n;
  #ifndef LB_MODEL
  vec3 bare = c;
  ${FIELD_COLOR}
  if (uIce > .5) {
    // the pictures of rock and turf only lend their relief here, not their brown and green
    const vec3 luma = vec3(.3, .59, .11);
    if (ice) c = bare * clamp(mix(1., dot(c, luma) / max(.02, dot(bare, luma)), s == 7. ? .8 : .55), .6, 1.25);
    if (s == 10.) {
      // blue shade in the hollows, and crevasses in the open ice
      float open = max(smoothstep(20., 30., abs(P.x)), smoothstep(-40., -62., P.z)), veil = texture(uN, vec3(P.xz * .09, .4)).r, fine = texture(uN, vec3(P.xz * .6, .7)).r;
      float way = texture(uN, vec3(P.xz * .0031, .3)).r + .035 * (texture(uN, vec3(P.xz * .03, .6)).r - .5) + .008 * (fine - .5);
      float gap = (1. - smoothstep(.002, .0085, abs(way - .5))) * smoothstep(.44, .54, texture(uN, vec3(P.xz * .006, .85)).r) * open;
      c = mix(vec3(.50, .69, .86), vec3(.84, .92, .985), clamp(1.5 * dot(bare, luma) - .32 + .3 * (veil - .5) + .12 * (fine - .5), 0., 1.));
      c *= mix(vec3(1.), vec3(drift * .9, drift * .96, drift) + .04, .7);
      c = mix(c, vec3(.02, .27, .47), .92 * gap);
    }
  }
  #endif
  c *= 0.74 + 0.26 * smoothstep(-0.05, 0.5, vWY);
  if (!ice && (s == 18. || s == 7.)) {
    float ledge = smoothstep(.04,.78, vWN.y);
    float seam = texture(uN, P * vec3(.54,.62,.54)).r;
    float lichen = texture(uN, P * 2.61).r;
    float toe = 1. - smoothstep(.0, .51 + seam * .61, vWY);
    float patchy = smoothstep(.37,.78, .57 * seam + .43 * lichen + .13 * ledge);
    float moss = patchy * (.21 + .56 * ledge + .48 * toe);
    float value = dot(c,vec3(.23,.59,.18));
    c = mix(c, vec3(.48,.59,.24) * (value + .055), min(.81,moss));
    c *= (1. - .34 * toe) * (.93 + .22 * lichen);
  }
  if (vB.z < -109. && vB.z > -112.) {
    float rim = 1. - smoothstep(.003, .038, abs(P.y + .342));
    float cord = (1. - smoothstep(.023, .049, length(P.xz))) * step(P.y, -.36);
    fGlow += vec3(1., .33, .052) * (-110. - vB.z) * (rim * .74 + cord * .5);
  } else if (vB.z <= -101. && vB.z >= -102.) {
    float fracture = -101. - vB.z;
    // Splinter lines in the frame's local coordinates follow rotating posts.
    vec2 uv = vec2(P.x + P.z, P.y);
    float jag = texture(uN, vec3(uv * vec2(.75, 2.7), seed)).r - .5;
    float fissure = abs(fract(uv.x * 5. + jag * .55 + seed) - .5);
    float cut = (1. - smoothstep(.01,.018 + .09 * fracture, fissure)) * smoothstep(.06,.55,fracture + jag);
    c *= 1. - .92 * cut;
  }
  if (vA.y > .001) {
    float ash = texture(uN, P * vec3(2.8,.46,2.8) + seed).r;
    float ch = smoothstep(.0, .92, vA.y * 1.38 - (1. - n) * .52 + (ash - .5) * .47);
    vec3 coal = vec3(.014,.011,.01) * (.42 + 1.45 * ash);
    #ifdef LB_WOOD
      if (woodCoal.x >= 0.) coal = woodCoal * vec3(.92, 1., 1.1) * (.1 + .52 * ash);
    #endif
    c = mix(c, coal, ch * .95);
    fRough = mix(fRough, .98, ch);
  }
  if (vB.y > 0.01) { float e = texture(uN, P * 0.3 + vec3(0.0, -uTime * 0.03, 0.0) + seed).r; fGlow += vec3(1.0, 0.2, 0.03) * vB.y * (0.16 + 3.2 * pow(max(0.0, e - 0.35) * 1.5, 3.0)) * (0.8 + 0.2 * sin(uTime * 9.0 + P.y * 4.0 + seed * 50.0)); }
  fLit += dot(fGlow, vec3(1.));
  float ht = vB.w < -5. ? 0. : abs(vB.w);
  if (vB.w < -10.) {
    // Dithered yard models. Retain surface detail so courses of stone stay legible.
    vec3 tint = vB.w < -12.5 ? vec3(1., .055, .025) : vB.w < -11.5 ? vec3(.005, .89, .32) : vec3(.86, .95, 1.);
    float stripe = vB.w < -12.5 ? step(.65, fract((gl_FragCoord.x + gl_FragCoord.y) / 12.)) : 0.;
    c = mix(c, tint, .8) * (1. - .7 * stripe);
    fGlow += tint * (.53 - .4 * stripe);
  } else if (vB.w < -5.) {
    #ifdef FLAT_SHADED
      vec3 rn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    #else
      vec3 rn = normalize(vNormal);
    #endif
    float edge = 1. - abs(dot(rn, normalize(vViewPosition)));
    // brighter cloth, never brighter steel or skin
    float dye = smoothstep(.12, .4, (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))) / max(.02, max(c.r, max(c.g, c.b))));
    c *= 1.15 + .55 * dye;
    fGlow += (c * .1 + vec3(.72, .78, .62) * .36 * edge * edge * edge) * smoothstep(-.3, .5, vWN.y + .3);
  }
  if (ht > 0.001) {
    vec3 tone = vB.w > 0.0 ? vec3(0.76, 0.06, 0.025) : vec3(0.13, 0.5, 0.34);
    // stripes back the colour up: the closer together, the nearer to breaking
    float stripe = vB.w > 0.0 ? step(0.62, fract((gl_FragCoord.x + gl_FragCoord.y) / 11.0)) * smoothstep(0.55, 0.8, ht) : 0.0;
    c = mix(c, tone, min(1.0, ht) * 0.85); c *= 1.0 - 0.45 * stripe;
    // Retain contrast on valid placement ghosts in deep shade and at dusk.
    fGlow += tone * ht * (vB.x > 0. && vB.x < .4 ? (vB.w > 0. ? .78 : .56) : .12);
  }
  if (vA.w > 0.001) { c = mix(c, vec3(0.95, 0.62, 0.16), vA.w * 0.42); fGlow += vec3(0.9, 0.55, 0.12) * vA.w * 0.16; }
  c *= 1.0 - 0.28 * uWet; fRough = mix(fRough, fRough * 0.55, uWet);
  diffuseColor.rgb = c;
}`;
// The y channel of *plain* painted meshes is a finish mask. Negative values permit metal, positive values mark leather or sawn wood, see surface.ts.
// Textured meshes use the same shader effects as procedural pieces. Keep the
// PBR maps and apply damage, wetness and placement feedback over the albedo.
export function modelMaterial(m: THREE.MeshStandardMaterial) {
  m.defines = { ...m.defines, LB_MODEL: 1 };
  const shot = m.name === 'boulder' || m.name === 'throw-stone';
  if (shot) {
    m.defines.LB_SHOT = 1;
    m.flatShading = true;
    m.roughness = .98;
    m.metalness = 0;
  }
  const grain = !GRAINED.has(m.name) ? 0 : m.name === 'farm' ? 2 : m.name === 'camp' ? 3 : m.name === 'house' || m.name === 'store' || m.name === 'lumber' ? 4 : 1;
  if (grain) m.defines.LB_GRAIN = 1;
  m.customProgramCacheKey = () => shot ? 'lb-shot' : grain ? 'lb-grain' : 'lb-stonewatch';
  // The game uses lower sky fill than the asset viewer, especially in rain.
  // Lift the albedo before the wear and selection passes, never the whole scene.
  if (m.name === 'Smoked oak' || m.name === 'Heartwood') m.color.multiplyScalar(3.15);
  if (m.name === 'Blackened iron' || m.name === 'Burnished steel') m.color.multiplyScalar(1.85);
  if (m.name === 'Cast bronze') m.color.multiplyScalar(1.35);
  for (const tex of [m.map, m.normalMap, m.roughnessMap]) if (tex) tex.anisotropy = 4;
  patch(m, true);
  if (grain) {
    const surface = m.onBeforeCompile;
    m.onBeforeCompile = (s, gl) => {
      surface.call(m, s, gl); s.uniforms.uGrain = { value: grain };
      s.fragmentShader = s.fragmentShader.replace('#include <common>', GRAIN_HEAD + '#include <common>').replace('#include <map_fragment>', '#include <map_fragment>' + GRAIN_COLOR)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + GRAIN_NORMAL);
    };
  }
  return m;
}
/** Cut stone of any size, see cutStone.ts. The colour goes over the maps. */
export function cutMaterial(name: string, color: THREE.Color) {
  const m = new THREE.MeshStandardMaterial({ name, color, metalness: 0 });
  m.defines = { ...m.defines, LB_MODEL: 1, LB_CUT: 1 };
  m.customProgramCacheKey = () => 'lb-cut';
  patch(m, true);
  const surface = m.onBeforeCompile;
  m.onBeforeCompile = (s, gl) => {
    surface.call(m, s, gl);
    Object.assign(s.uniforms, cut);
    s.vertexShader = s.vertexShader.replace('#include <common>', CUT_VERT_HEAD + '#include <common>').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>' + CUT_NORMAL);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', CUT_HEAD + '#include <common>')
      .replace('#include <map_fragment>', CUT_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cutRough;')
      .replace('#include <normal_fragment_maps>', CUT_LEAN);
  };
  return m;
}
/** Cut stone in many shapes that share one mesh: each corner says whose it is, and `shards` says where that one lies. See shardArt.ts. */
export function shardMaterials(shards: { value: THREE.Texture }) {
  const HEAD = /* glsl */ `attribute float aId; uniform highp sampler2D shards; mat4 instanceMatrix; vec4 iA, iB; vec3 iCol = vec3(1.);
vec4 shardAt(int k) { return texelFetch(shards, ivec2(k, int(aId + .5)), 0); }
`, READ = 'void main() {\n  instanceMatrix = mat4(shardAt(0), shardAt(1), shardAt(2), shardAt(3)); iA = shardAt(4); iB = shardAt(5);\n', PLACE = '\ntransformed = (instanceMatrix * vec4(transformed, 1.)).xyz;\n';
  const own = (s: string) => HEAD + s.replace('attribute vec3 aOff;', 'const vec3 aOff = vec3(0.);').replace('attribute vec3 iCol;', '').replace('attribute vec4 iA;', '').replace('attribute vec4 iB;', '').replace('void main() {', READ);
  const surface = cutMaterial('Broken stone', new THREE.Color(1, 1, 1)), cut = surface.onBeforeCompile;
  surface.customProgramCacheKey = () => 'lb-shards';
  surface.onBeforeCompile = (s, gl) => {
    cut.call(surface, s, gl); s.uniforms.shards = shards;
    s.vertexShader = 'attribute vec3 aHalf;\n' + own(s.vertexShader)
      .replace('vHalf = block ? cutSize * .5 : vec3(0.);', 'vHalf = aHalf; vec3 ownNormal = objectNormal; objectNormal = mat3(instanceMatrix) * objectNormal;')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nobjectNormal = ownNormal;')
      .replace('#include <project_vertex>', PLACE + '#include <project_vertex>');
  };
  const shadow = new THREE.MeshDepthMaterial(); shadow.customProgramCacheKey = () => 'lb-shards-depth';
  shadow.onBeforeCompile = (s, gl) => { depth.onBeforeCompile(s, gl); s.uniforms.shards = shards; s.vertexShader = own(s.vertexShader).replace('#include <project_vertex>', PLACE + '#include <project_vertex>'); };
  return { surface, shadow };
}
/** Whatever the player builds from wood, see timberSkin.ts. */
export function woodMaterial(name: string) {
  const m = new THREE.MeshStandardMaterial({ name, metalness: 0 });
  m.defines = { ...m.defines, LB_MODEL: 1, LB_WOOD: 1 };
  m.customProgramCacheKey = () => 'lb-wood';
  patch(m, true);
  const surface = m.onBeforeCompile;
  m.onBeforeCompile = (s, gl) => {
    surface.call(m, s, gl);
    Object.assign(s.uniforms, wood);
    s.vertexShader = s.vertexShader.replace('#include <common>', WOOD_VERT_HEAD + '#include <common>').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>' + WOOD_NORMAL);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', WOOD_HEAD + '#include <common>')
      .replace('#include <map_fragment>', WOOD_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = woodRough;')
      .replace('#include <normal_fragment_maps>', WOOD_LEAN);
  };
  return m;
}
function patch(m: THREE.MeshStandardMaterial, textured = false) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, field, textured ? surfaces : cut, textured ? { uSort: { value: sortOf(m.name) } } : { uSkin: surfaces.uSkin });
    s.vertexShader = s.vertexShader.replace('#include <common>', VERT_HEAD).replace('#include <begin_vertex>', VERT);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', (textured ? 'const bool soilReady = false; const float uSoil = 0.;\n' + SURFACE_HEAD : 'uniform float uSkin;\n' + FIELD_HEAD) + FRAG_HEAD)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (textured ? SURFACE_NORMAL : FIELD_NORMAL))
      .replace('#include <color_fragment>', FRAG)
      .replace('#include <roughnessmap_fragment>', textured ? '#include <roughnessmap_fragment>' : 'float roughnessFactor = fRough;')
      .replace('#include <metalnessmap_fragment>', textured ? '#include <metalnessmap_fragment>\n' + SURFACE_FINISH : 'float metalnessFactor = fMetal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += fGlow;')
      .replace('#include <opaque_fragment>', LIT);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>' + SURFACE_LEAF + (textured ? SURFACE_SKIN : ''));
    if (textured) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + SURFACE_EDGE);
  };
  m.onBeforeRender = (_gl, _s, _c, g, o) => lanterns(g, o, uniforms.uLamp.value);
  return m;
}
export const fx = patch(new THREE.MeshStandardMaterial({ flatShading: true }));
export const fxSmooth = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }));
export const fxCloth = patch(new THREE.MeshStandardMaterial({ flatShading: true, side: THREE.DoubleSide }));
for (const [i, m] of [fx, fxSmooth, fxCloth].entries()) m.customProgramCacheKey = () => `lb${i}`;

/** Shadows skip anything faded out, so a ghost casts nothing. */
export const depth = new THREE.MeshDepthMaterial();
depth.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, { uTime: uniforms.uTime, uWind: uniforms.uWind });
  s.vertexShader = s.vertexShader.replace('#include <common>', 'attribute vec4 aS; attribute vec4 iA; attribute vec4 iB; uniform float uTime; uniform vec3 uWind; varying float vBuild; varying float vG;\n#include <common>').replace('#include <begin_vertex>', `#include <begin_vertex>\nvG = iB.x;
    vec3 iSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    ${RISE}${HEM}${BEND}${WIND}`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', 'varying float vBuild; varying float vG;\n#include <common>').replace('#include <clipping_planes_fragment>', 'if (vG > 0.3 || vBuild < 0.) discard;\n#include <clipping_planes_fragment>');
};
