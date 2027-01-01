// What people, their gear and siege engines feel like up close: mail, hammered plate, hide, weave, pores and grain, how wet or muddy they are, light through skin, and sky along the edges.
// The models bring only a painted picture. What a spot is made of follows from the finish channel (aS.y), the colour of the picture and the place on the body, and its relief comes from the field sheet the yard has loaded anyway (field.ts), so none of this is downloaded or kept twice.
// Everything here hangs on the model as it was made, before its bones move it, so it stays put on a turning man and is the same live, in a save and in a replay.
import * as THREE from 'three';
import { graphics } from '../graphics.ts';
import { field } from './field.ts';

/** Whose skin it is. Things that are nobody's have none. */
export const SORT = { thing: 0, folk: 1, orc: 2, hulk: 3, dead: 4, beast: 5 } as const;
const BEINGS: Record<string, number> = {};
for (const [sort, names] of [
  [SORT.folk, 'archer axeman bowman captain crew crossbow footman goodwife guard knight ladder mason shield torch villager pikeman mountedArcher reliefCavalry stealthGrappler vanguard demolitionist mountainMage griffinKnight sapper necromancer'],
  [SORT.orc, 'orc orcUngar orcKael powderGoblin'], [SORT.hulk, 'troll siegeGiant'], [SORT.dead, 'zombie'], [SORT.beast, 'warg'],
] as const) for (const n of names.split(' ')) BEINGS[n] = sort;
/** By the name of the model. */
export const sortOf = (name: string): number => BEINGS[name] ?? SORT.thing;

/** Settings and weather as every shader reads them: asked for at each picture, so a change needs no new program. */
export const surface = {
  uSkin: { get value() { return graphics.now.skin; } },
  /** how much relief close up: none, the material's own, and what the picture shows as well */
  uRelief: { get value() { return Math.min(2, graphics.now.textures); } },
  /** 1 where snow lies */
  uSnow: { get value() { return field.uSoil.value === 0 ? 1 : 0; } },
  fieldColor: field.fieldColor, fieldDetail: field.fieldDetail, fieldReady: field.fieldReady,
};

/** How thin somebody is at each corner, 0 to 1: ears, noses, fingers and the rims of hides bend sharply, a chest hardly at all. Corners that share a place count as one. */
export function thinness(g: THREE.BufferGeometry, from = 18, to = 60): Float32Array {
  const P = g.attributes.position, N = g.attributes.normal, n = P.count, at = new Map<number, number>(), own = new Int32Array(n), whole = (v: number) => Math.round(v * 8192) + 65536;
  for (let i = 0; i < n; i++) { const k = whole(P.getX(i)) + 131072 * (whole(P.getY(i)) + 131072 * whole(P.getZ(i))); let j = at.get(k); if (j === undefined) at.set(k, j = at.size); own[i] = j; }
  const m = at.size, pos = new Float32Array(m * 3), nor = new Float32Array(m * 3), of = new Float32Array(m), ix = g.index, count = ix ? ix.count : n, ends = new Int32Array(count * 2);
  for (let i = 0; i < n; i++) { const j = own[i] * 3; pos[j] = P.getX(i); pos[j + 1] = P.getY(i); pos[j + 2] = P.getZ(i); nor[j] += N.getX(i); nor[j + 1] += N.getY(i); nor[j + 2] += N.getZ(i); }
  for (let j = 0; j < m * 3; j += 3) { const l = Math.hypot(nor[j], nor[j + 1], nor[j + 2]) || 1; nor[j] /= l; nor[j + 1] /= l; nor[j + 2] /= l; }
  for (let t = 0; t < count; t++) { const u = t % 3 === 2 ? t - 2 : t + 1; ends[t * 2] = own[ix ? ix.getX(t) : t]; ends[t * 2 + 1] = own[ix ? ix.getX(u) : u]; }
  let bend = new Float32Array(m);
  for (let e = 0; e < ends.length; e += 2) {
    const a = ends[e], b = ends[e + 1]; let turn = 0, long = 0;
    for (let k = 0; k < 3; k++) { const d = pos[b * 3 + k] - pos[a * 3 + k]; turn += (nor[b * 3 + k] - nor[a * 3 + k]) * d; long += d * d; }
    if (long > 1e-10) { bend[a] += turn / long; bend[b] += turn / long; of[a]++; of[b]++; }
  }
  for (let j = 0; j < m; j++) if (of[j]) bend[j] /= of[j];
  // smoothed over the neighbours, or single creases would show as sparks
  for (let r = 0; r < 2; r++) { const s = bend.slice(), w = new Float32Array(m).fill(1); for (let e = 0; e < ends.length; e += 2) { const a = ends[e], b = ends[e + 1]; s[a] += bend[b]; w[a]++; s[b] += bend[a]; w[b]++; } for (let j = 0; j < m; j++) s[j] /= w[j]; bend = s; }
  // bend is one over the radius, in lengths of the model
  return Float32Array.from(own, j => THREE.MathUtils.smoothstep(bend[j], from, to));
}
/** Painted people are of no kind of their own (S.plain), which leaves the channel for it free up to a half: that is where the thinness goes, as sixteen channels are all some devices have. */
export function thin(g: THREE.BufferGeometry) { const at = thinness(g), what = g.attributes.aS; for (let i = 0; i < at.length; i++) what.setX(i, at[i] * .45); }

/** How much redder than green the hide of something big is: from the first to the second it begins to count as skin, and from the third to the fourth it is red cloth, which is matt and has no pores. */
export const HULK_SKIN = ['1.05', '1.3', '1.9', '2.5'] as const;
export const SURFACE_HEAD = /* glsl */ `
uniform int uSort; uniform float uSkin, uSnow, uRelief; uniform highp sampler2DArray fieldDetail; uniform bool fieldReady;
/** 1 close to the eye, 0 where a man is a hundred pixels tall or less */
float lbNear = 0.;
/** How much of this spot is bare skin and hair. variety.ts says so where it paints somebody, below 0 it is guessed. */
float lbSkin = -1., lbHair = 0., lbEdge = 0.;
/** How far the surface rises from this pixel to the next one across and down, in metres. */
vec2 lbRise = vec2(0.);
/** Which size of a picture the relief is read from. Read by its size alone it costs a fraction of what the colour does, which is filtered along the slant as well, and nobody sees the difference in a bump. */
float lbLevel(vec2 x, vec2 y, vec2 size) { x *= size; y *= size; return .5 * log2(max(max(dot(x, x), dot(y, y)), 1e-8)); }
`;
/** What it is, how rough, and which way its relief leans. After the roughness and metalness maps. */
export const SURFACE_FINISH = /* glsl */ `
if (vS.x < .5) {
  vec3 pigment = diffuseColor.rgb, P = vLocal; float seed = vA.z;
  float high = max(pigment.r,max(pigment.g,pigment.b)), low = min(pigment.r,min(pigment.g,pigment.b));
  float neutral = 1.-smoothstep(.22,.49,(high-low)/max(.02,high));
  float steel = max(0.,-vS.y)*neutral*smoothstep(.021,.12,high);
  float leather = clamp(vS.y,0.,1.)*(1.-step(1.5,vS.y))*smoothstep(.009,.07,pigment.r-pigment.b);
  float wood = step(1.5,vS.y);
  if (uSort == 3) leather *= 1.-smoothstep(${HULK_SKIN[2]},${HULK_SKIN[3]},pigment.r/(pigment.g+.003)); // his model calls the red wool leather in patches, which made it look wet
  if (lbSkin < 0.) lbSkin = uSort == 0 ? 0. : uSort == 3 ? .8 * smoothstep(${HULK_SKIN[0]},${HULK_SKIN[1]},pigment.r/(pigment.g+.003)) * (1.-smoothstep(${HULK_SKIN[2]},${HULK_SKIN[3]},pigment.r/(pigment.g+.003))) : smoothstep(1.05,1.42,pigment.r/(pigment.g+.003)) * (1.-smoothstep(2.1,2.9,pigment.r/(pigment.g+.002))) * max(smoothstep(.8,.86,P.y)*smoothstep(-.013,.02,P.z), smoothstep(.17,.237,abs(P.x)));
  lbSkin *= 1. - max(steel, leather); lbHair *= 1. - lbSkin;
  metalnessFactor = mix(metalnessFactor,.78,steel);
  #ifndef USE_ROUGHNESSMAP
    float cloth = uSort > 0 ? max(0., 1. - steel - leather - wood - lbSkin - lbHair) : 0.;
    roughnessFactor = mix(roughnessFactor,.94,cloth);
    roughnessFactor = mix(roughnessFactor,uSort == 1 ? .56 : uSort == 4 ? .8 : .63,lbSkin);
    roughnessFactor = mix(roughnessFactor,.72,lbHair);
    roughnessFactor = mix(roughnessFactor,(vS.y > -.8 ? .45 : .33)+.12*low,steel);
    roughnessFactor = mix(roughnessFactor,.58+.1*low,leather);
    lbEdge = max(max(steel*.5, lbHair*.75), max(cloth*(uSort == 3 ? .1 : .42) /* on cloth as wide as a giant's it lay over whole folds and looked wet */, lbSkin*.24)) + .2*leather + .16*wood;
  #else
    float cloth = 0.;
  #endif
  if (wood>.5) {
    float grain = texture(uN,P*vec3(.64,.045,.64)).r;
    diffuseColor.rgb *= .94 + .12*grain;
    roughnessFactor = .71+.12*grain;
  }
  vec3 lbX = dFdx(P), lbY = dFdy(P);
  lbNear = 1. - smoothstep(.006, .0135, length(abs(lbX) + abs(lbY)));
  #if !defined(USE_NORMALMAP) && !defined(LB_GRAIN)
  if (uRelief > .5 && lbNear > .01 && fieldReady && (uSort > 0 || abs(vS.y) > .5)) {
    vec3 way = abs(vLN); int side = way.y > max(way.x, way.z) ? 1 : way.x > way.z ? 0 : 2;
    vec2 q = side == 0 ? P.zy : side == 1 ? P.xz : P.xy, qx = side == 0 ? lbX.zy : side == 1 ? lbX.xz : lbX.xy, qy = side == 0 ? lbY.zy : side == 1 ? lbY.xz : lbY.xy;
    float layer = 11., per = 5.5, strong = .85;
    if (wood > .5) { layer = 0.; per = 2.6; strong = .8; }
    else if (steel > .3 || uSort == 0 && vS.y < -.5 /* a dark blade or the paint on a shield: nothing woven */) { layer = 2.; per = 4.2; strong = .24; }
    else if (leather > .3) { layer = 3.; per = 7.; strong = .95; }
    else if (lbSkin > .5) { layer = 3.; per = uSort == 1 ? 13. : uSort == 3 ? 3.4 : 8.; strong = uSort == 1 ? .2 : uSort == 3 ? .34 : .3; }
    else if (lbHair > .4) { layer = 10.; per = 6.5; strong = .8; }
    vec2 to = vec2(per, -per); vec3 r = textureLod(fieldDetail, vec3(q * to + fract(seed * vec2(7.31, 13.7)), layer), lbLevel(qx * to, qy * to, vec2(textureSize(fieldDetail, 0).xy))).rgb;
    vec2 l = (r.rg - .502) * 1.7 * strong; float tone = 1. + (r.b - .65) * -.5 * strong;
    roughnessFactor = clamp(roughnessFactor + (r.b - .65) * .4 * strong * lbNear, .2, 1.);
    lbRise = -vec2(dot(l, qx), dot(l, qy)) * lbNear;
    #ifdef USE_MAP
      // folds, seams, scales and rivets are painted light on dark, so the picture says how high they stand
      vec2 mx = dFdx(vMapUv), my = dFdy(vMapUv); const vec3 luma = vec3(.3, .59, .11); // the .04 keeps the grain of nearly black fur and mail from standing up as peaks
      if (uRelief > 1.5) {
      float at = lbLevel(mx, my, vec2(textureSize(map, 0))), h = sqrt(dot(textureLod(map, vMapUv, at).rgb, luma) + .04), deep = (lbSkin > .5 ? uSort == 3 ? .014 : .008 : wood > .5 ? .008 : uSort == 3 ? .011 : mix(.02, .005, min(1., steel * 1.6)) /* brush strokes on polished plate are no dents */) * lbNear;
      lbRise += clamp(vec2(sqrt(dot(textureLod(map, vMapUv + mx, at).rgb, luma) + .04), sqrt(dot(textureLod(map, vMapUv + my, at).rgb, luma) + .04)) - h, -.12, .12) * deep;
      }
    #endif
    diffuseColor.rgb *= mix(1., tone, lbNear);
    float patchy = texture(uN, P * .55 + seed).r, own = fract(seed * 23.7);
    if (steel > .05) { // rust gathers in blots, more on some than on others and most on raiders
      float rust = steel * lbNear * smoothstep(.74 - .3 * own * (uSort == 1 ? .45 : 1.) - .12 * vA.x, .86, patchy + .25 * (r.b - .65));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .068, .026) * (.6 + r.b), rust * .8); roughnessFactor = mix(roughnessFactor, .88, rust); metalnessFactor *= 1. - .85 * rust;
    }
    if (uSort > 0 && P.y < .34) { // what the yard leaves on boots and hems
      float reach = .07 + .2 * own + .12 * uWet, mud = lbNear * smoothstep(.03, -.05, P.y - reach - (patchy - .5) * .3) * .6 * (1. - .62 * uSnow);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.115, .078, .048), vec3(.62, .66, .7), uSnow) * (.65 + .5 * r.b) * (1. - .3 * uWet), mud); roughnessFactor = mix(roughnessFactor, .93 - .4 * uWet, mud); metalnessFactor *= 1. - mud;
    }
  }
  #endif
  // cloth drinks the rain and stays dull, steel sheds it, hide and leather shine
  roughnessFactor *= 1. - uWet * mix(mix(.39, .1, cloth), .2, steel);
  diffuseColor.rgb /= 1. - .28 * uWet * steel;
} else {
  if (abs(vS.x-1.) < .5) roughnessFactor = min(roughnessFactor,.81);
  if (uIce > .5 && abs(vS.x-2.) < .5) roughnessFactor = fRough;
  roughnessFactor *= 1.0-uWet*.39;
}
#if defined(LB_CUT) || defined(LB_WOOD) || defined(LB_GRAIN)
#ifdef LB_CUT
if (uIce < .5 && vS.z < .5) {
#else
#ifdef LB_WOOD
if (uIce < .5 && uSort == 0 && vS.x < 2.5 && vWood.x < 5.5) { // what was inside until now has seen no weather
#else
if (uIce < .5 && uSort == 0 && vS.x < 2.5) {
#endif
#endif
  // what a season outdoors does: earth splashed up from the ground, rain that has run down the sides, tops bleached and undersides damp
  // rain runs along whichever way of the piece stands upright now, and leaves no mark on one that leans
  vec3 ups = abs(vUp), along = ups.y >= max(ups.x, ups.z) ? vLocal : ups.x > ups.z ? vLocal.yxz : vLocal.xzy, faces = abs(ups.y >= max(ups.x, ups.z) ? vLN : ups.x > ups.z ? vLN.yxz : vLN.xzy);
  float side = faces.x > faces.z ? along.z : along.x, own = fract(vA.z * 31.7), up = vWN.y, wall = 1. - abs(up);
  float blot = texture(uN, vLocal * .33 + vA.z).r, run = texture(uN, vec3(side * .62, along.y * .035, vA.z)).r;
  float splash = smoothstep(.05, -.12, vWY - .1 - .22 * own - .7 * (blot - .5)) * (.35 + .65 * wall), streak = smoothstep(.55, .78, run) * wall * smoothstep(.72, .92, max(ups.y, max(ups.x, ups.z)));
  diffuseColor.rgb *= 1. - .34 * streak - .16 * smoothstep(-.3, -.9, up);
  #ifdef LB_WOOD
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11))) * vec3(1.2, 1.2, 1.16), smoothstep(.2, .8, up) * (.3 + .5 * own) * smoothstep(.3, .6, blot));
  #elif defined(LB_CUT)
    diffuseColor.rgb *= 1. + .16 * (blot - .5) + .1 * smoothstep(.4, .9, up);
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.115, .082, .052), vec3(.62, .66, .7), uSnow) * (.7 + .6 * blot), splash * .7);
  roughnessFactor = mix(roughnessFactor, .95 - .35 * uWet, splash);
}
#endif
`;
/** Leans the normal by what the relief says, on a body in any pose: how the place on the model runs across the screen is all it takes. After the normal maps. */
export const SURFACE_NORMAL = /* glsl */ `
if (lbNear > .01 && dot(lbRise, lbRise) > 0.) {
  // no steeper than a fold is, and what is finer than a pixel makes the surface duller instead of making single pixels flash
  lbRise *= .6 / max(.6, length(lbRise / max(vec2(1e-6), vec2(length(dFdx(vViewPosition)), length(dFdy(vViewPosition))))));
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (lbRise.x * r1 + lbRise.y * r2));
  vec3 leans = normal - nonPerturbedNormal, nx = dFdx(leans), ny = dFdy(leans); roughnessFactor = min(1., sqrt(roughnessFactor * roughnessFactor + min(.35, .5 * (dot(nx, nx) + dot(ny, ny)))));
}
if (uSnow > .5 && uSort > 0) {
  float lies = smoothstep(.55, .9, dot(normal, viewMatrix[1].xyz) + .5 * (texture(uN, vLocal * .5 + vA.z).r - .5)) * .24 * (1. - max(lbSkin, 0.));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .77, .82), lies); roughnessFactor = mix(roughnessFactor, .95, lies); metalnessFactor *= 1. - lies;
}
`;
/** Light that goes into skin and comes out beside or behind: further for red than for blue, and right through where it is thin. After the lights. */
export const SURFACE_SKIN = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
if (lbSkin > .05 && uSkin > .5 && (uSkin > 2.5 || lbNear > .01)) {
  float nl = dot(geometryNormal, directLight.direction), amount = lbSkin * (uSkin > 2.5 ? 1. : lbNear * (uSkin > 1.5 ? .85 : .6));
  vec3 deep = uSort == 1 ? vec3(.42, .16, .09) : vec3(.3, .2, .12); vec3 sun = directionalLights[0].color * min(1., dot(directLight.color, vec3(1.)) / max(1e-4, dot(directionalLights[0].color, vec3(1.))));
  vec3 inside = clamp((nl + deep) / (1. + deep), 0., 1.) - clamp(nl, 0., 1.);
  float thinner = clamp(vS.x / .45, 0., 1.);
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  if (uSkin > 1.5 && nl < .35 && receiveShadow) {
    // past the edge of the light a body shades itself, so ask again for whatever stands a hand's breadth further off
    DirectionalLightShadow far = directionalLightShadows[0];
    sun = directionalLights[0].color * getShadow(directionalShadowMap[0], far.shadowMapSize, far.shadowIntensity, far.shadowBias - .0032, far.shadowRadius, vDirectionalShadowCoord[0]);
    inside += thinner * clamp(.35 - nl, 0., 1.) * vec3(.62, .17, .07) * (uSkin > 2.5 ? 1.3 : 1.);
  }
  #endif
  reflectedLight.directDiffuse += amount * inside * sun * BRDF_Lambert(material.diffuseContribution);
}
#endif
`;
/** Leaves and blades of grass let the sun through. The sun's own light is what the loop over the lights leaves behind, shadow and all. */
export const SURFACE_LEAF = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
if (abs(vS.x - 9.) < .5 && uSkin > .5) reflectedLight.directDiffuse += directLight.color * max(0., -dot(geometryNormal, directLight.direction)) * vec3(.52, .6, .16) * BRDF_Lambert(material.diffuseContribution);
#endif
`;
/** (It goes by the shape of the body and not by the relief, or every pore would have an edge.) The sky along the edges of cloth, hair and steel, where one looks across them: as bright as the sky itself there, so nothing glows in the dark. After all light is in. */
export const SURFACE_EDGE = /* glsl */ `
if (lbEdge > .01 && dot(nonPerturbedNormal, geometryViewDir) < .7) {
  float across = 1. - saturate(dot(nonPerturbedNormal, geometryViewDir)); across *= across;
  reflectedLight.indirectSpecular += (irradiance + iblIrradiance) * RECIPROCAL_PI * lbEdge * across * across * smoothstep(-.7, .5, dot(geometryNormal, viewMatrix[1].xyz)) * mix(vec3(1.), sqrt(diffuseColor.rgb), .5 + .4 * max(max(lbHair, 0.), uSort == 3 ? 1. - lbSkin : 0.));
}
`;
