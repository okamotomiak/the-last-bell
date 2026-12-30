// The sheets are data, not display images. Keep the channels linear and
// generate mipmaps per tile, so the bark never bleeds onto the plaster.
import * as THREE from 'three';

/** A picture with square tiles one below the other, as one texture with a layer for each. Small screens get large tiles at half the size. */
export async function sheet(src: string | string[], layers: number, full = 512, colour = false) {
  const images = await Promise.all([src].flat().map(async src => { const image = new Image(); image.src = src; await image.decode(); return image; })), heights = images.map(image => image.naturalHeight / full);
  if (images.some(image => image.naturalWidth !== full) || heights.reduce((a, b) => a + b) !== layers)
    throw new Error('Unexpected field sheet dimensions');
  const side = full > 512 && matchMedia('(pointer: coarse)').matches ? full / 2 : full;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const stride = side * side * 4;
  const pixels = new Uint8Array(stride * layers);
  let layer = 0;
  for (const [i, image] of images.entries()) for (let j = 0; j < heights[i]; j++, layer++) {
    ctx.drawImage(image, 0, j * full, full, full, 0, 0, side, side);
    pixels.set(ctx.getImageData(0, 0, side, side).data, layer * stride);
  }
  const map = new THREE.DataArrayTexture(pixels, side, side, layers);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipMapLinearFilter;
  if (colour) map.colorSpace = THREE.SRGBColorSpace;
  if (full > 512) map.anisotropy = 4;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

export const field = {
  fieldColor: { value: null as THREE.DataArrayTexture | null },
  fieldDetail: { value: null as THREE.DataArrayTexture | null },
  fieldReady: { value: false },
  /** Four squares of soil, see scripts/make-surfaces.py: short grass, trodden earth, mud and gravel. All have the same mean, as the ground brings its own colour. Then the four sorts of stone in SLAB, and limestone, granite, snow, sand and ice from scripts/make-scenery.py. */
  soilColor: { value: null as THREE.DataArrayTexture | null },
  soilRelief: { value: null as THREE.DataArrayTexture | null },
  soilReady: { value: false },
  /** 1 where the ground is soil, 0 where it is snow or ice, -1 where it is sand */
  uSoil: { value: 1 },
};
let pending: Promise<void> | undefined;
export function loadField() {
  return pending ??= Promise.all([sheet('/field-colors.jpg', 12), sheet('/field-detail.jpg', 12)]).then(([color, detail]) => {
    field.fieldColor.value = color;
    field.fieldDetail.value = detail;
    field.fieldReady.value = true;
  }).catch(error => {
    pending = undefined;
    throw error;
  });
}

let soil: Promise<void> | undefined;
/** Never fails: without its maps the ground is drawn from the field sheet. */
export const loadSoil = () => soil ??= Promise.all([sheet(['/surfaces/ground.webp', '/surfaces/paving.webp', '/surfaces/crags.webp'], 13, 1024, true), sheet(['/surfaces/ground-relief.webp', '/surfaces/paving-relief.webp', '/surfaces/crags-relief.webp'], 13, 1024)]).then(([color, relief]) => {
  field.soilColor.value = color; field.soilRelief.value = relief; field.soilReady.value = true;
}).catch(error => { soil = undefined; console.warn('Using plain ground', error); });

/** In the y channel of aS: from here on a stone's own number, 0 to 1 above this. */
export const OWN = 10;
/** Sorts of stone with a picture of their own, as so many times OWN. In the order of public/surfaces/paving.webp. */
export const SLAB = { marble: 2, cream: 3, black: 4, green: 5 } as const;

export const FIELD_HEAD = /* glsl */ `
uniform highp sampler2DArray fieldColor, fieldDetail;
uniform bool fieldReady, soilReady, cutReady; uniform float uSoil;
uniform highp sampler2DArray soilColor, soilRelief; uniform sampler2D cutColor, cutRelief;
vec2 grainUV, bump;
/** How light the picture of snow is here, for the ground of ice, which mixes its own colours. */
float drift = 1.;
/** Slope of the surface along x, y and z of the world, for ground and cliffs. */
vec3 lean = vec3(0.);
/** Two layouts of a square of soil, one a quarter turned, run into each other so that no repeat shows from above. */
void soil(float layer, vec2 q, vec2 qx, vec2 qy, float which, inout vec3 color, inout vec3 relief) {
  color = relief = vec3(0.);
  if (which < .99) { vec2 at = q; color += (1. - which) * textureGrad(soilColor, vec3(at, layer), qx, qy).rgb; vec3 r = textureGrad(soilRelief, vec3(at, layer), qx, qy).rgb; relief += (1. - which) * vec3(r.x * 2. - 1., 1. - r.y * 2., r.z); }
  if (which > .01) { vec2 at = vec2(q.y, -q.x) * .87 + .37; color += which * textureGrad(soilColor, vec3(at, layer), vec2(qx.y, -qx.x), vec2(qy.y, -qy.x)).rgb; vec3 r = textureGrad(soilRelief, vec3(at, layer), vec2(qx.y, -qx.x), vec2(qy.y, -qy.x)).rgb; relief += which * vec3(r.y * 2. - 1., r.x * 2. - 1., r.z); }
}
/** Rock or ice from three sides, upright on walls. Two pictures run into each other, the second mirrored and a little smaller, so that no repeat shows from afar. Leans the surface, and says in w how open the spot lies. */
vec4 crag(vec2 layers, float which, vec3 P, vec3 n, float metres, float deep) {
  vec3 k = pow(abs(n), vec3(5.)); k /= k.x + k.y + k.z;
  vec3 dx = dFdx(P), dy = dFdy(P); vec4 sum = vec4(0.); vec2 per = vec2(1., -1.) / metres;
  for (int i = 0; i < 3; i++) {
    if (k[i] < .03) continue;
    vec2 at = i == 0 ? P.zy : i == 1 ? P.xz : P.xy, ax = i == 0 ? dx.zy : i == 1 ? dx.xz : dx.xy, ay = i == 0 ? dy.zy : i == 1 ? dy.xz : dy.xy, l = vec2(0.);
    for (int j = 0; j < 2; j++) {
      float w = j == 0 ? 1. - which : which; if (w < .01) continue;
      vec2 to = j == 0 ? per : per * vec2(-1.27, 1.27), by = j == 0 ? vec2(0.) : vec2(.43, .19); float layer = j == 0 ? layers.x : layers.y;
      vec3 r = textureGrad(soilRelief, vec3(at * to + by, layer), ax * to, ay * to).rgb;
      sum += k[i] * w * vec4(textureGrad(soilColor, vec3(at * to + by, layer), ax * to, ay * to).rgb, r.z); l += w * (r.xy * 2. - 1.) * vec2(sign(to.x), 1.);
    }
    lean += deep * k[i] * (i == 0 ? vec3(0., l.y, l.x) : i == 1 ? vec3(l.x, 0., l.y) : vec3(l, 0.));
  }
  return sum;
}
vec2 planar(vec3 p, vec3 n) {
  n = abs(n);
  return n.y > max(n.x,n.z) ? p.xz : n.x > n.z ? p.zy : p.xy;
}
`;

// Coordinates travel with each moving part, including the individual
// limbs and loose timber. Project along the grain on long structural pieces.
export const FIELD_COLOR = /* glsl */ `
  float layer = 4., scale = 2.4, strength = .48;
  grainUV = planar(P, vLN);
  if (s == 1. || s == 13. || s == 20.) {
    layer = s == 1. ? 0. : 10.;
    vec3 q = vS.y < .5 ? P.yzx : vS.y < 1.5 ? P.zxy : P;
    vec3 axis = abs(vS.y < .5 ? vLN.yzx : vS.y < 1.5 ? vLN.zxy : vLN);
    grainUV = axis.z > .8 ? q.xy : vec2(axis.x > axis.y ? q.y : q.x,q.z);
    scale = s == 20. ? 3.2 : .88; strength = s == 20. ? 1.25 : .95;
  } else if (s == 2.) { layer = 1.; scale = .76; strength = .88; }
  else if (s == 3. || s == 5.) { layer = 2.; scale = 1.23; strength = .52; }
  else if (s == 4. || s == 14.) { layer = 3.; scale = 3.; strength = s == 4. ? .26 : 1.13; }
  else if (s == 19.) { layer = 9.; scale = 1.9; strength = .5; }
  else if (s == 7.) { layer = 5.; scale = .205; strength = .88; }
  else if (s == 21.) { layer = 6.; scale = .85; strength = .94; grainUV = P.xz; }
  else if (s == 10.) { layer = 6.; scale = .24; strength = .9; grainUV = P.xz; }
  else if (s == 11.) {
    layer = 8.; strength = .95; scale = .85;
    grainUV = vS.y < .5 ? vec2(P.x,P.z+P.y*.35) : vec2(P.z,P.x+P.y*.35);
  }
  else if (s == 12.) { layer = 9.; scale = .85; strength = .88; }
  else if (s == 15.) { layer = 11.; scale = 1.5; strength = .7; }
  else if (s == 16.) {
    // Sculpt the brow shadow, warm the cheeks, and vary the beard shadow
    // per actor. Local metres keep those marks fixed to a turning head.
    layer = 3.; scale = 2.2; strength = .24;
    vec2 cheek = (vec2(abs(P.x),P.y) - vec2(.056,.094)) * vec2(34.,43.);
    float flush = exp(-dot(cheek,cheek)) * smoothstep(.04,.095,P.z);
    c *= mix(vec3(1.),vec3(1.09,.67,.62),flush);
    c *= .86 + .21 * seed;
    c *= 1. - .27 * smoothstep(.125,.174,P.y);
    float jaw = 1. - smoothstep(.049,.094,P.y-.024*abs(P.x)*9.+.011*(n-.5));
    c = mix(c, c * vec3(.36,.49,.55), jaw * (.26 + .73*fract(seed*23.)));
    fRough = .77;
  } else if (s == 17.) {
    layer = 2.; strength = .5; fMetal = .68; fRough = .47;
    vec2 rings = vec2(atan(P.x,P.z)*9., P.y*91.);
    float fade = 1. - smoothstep(.33,1.15,length(fwidth(rings)));
    rings.x += .5*mod(floor(rings.y),2.);
    float r = length((fract(rings)-.5)*vec2(1.,1.17));
    c *= mix(.7,.21+1.54*(1.-smoothstep(.045,.19,abs(r-.34))),fade);
  }
  grainUV = grainUV * vec2(scale,-scale) + vec2(seed,seed*3.45);
  if (s == 15.) {
    float fold = texture(uN, P*vec3(.6,.21,.63) + seed).r;
    c *= .78+.31*fold;
  }
  bump = vec2(0.);
  if (s == 21. && soilReady && uSoil > .5) {
    vec2 q = P.xz * .69 + seed;
    vec3 pigment, relief;
    soil(2., q, dFdx(q), dFdy(q), .5, pigment, relief);
    c *= .32 + pigment * 3.6;
    lean = vec3(relief.x, 0., relief.y);
  } else if (s == 10. && soilReady && uSoil > .5) {
    vec2 q = P.xz / 2.3, qx = dFdx(q), qy = dFdy(q);
    float which = smoothstep(.42, .58, texture(uN, vec3(P.xz * .017, .55)).r + .12 * (texture(uN, vec3(P.xz * .11, .2)).r - .5));
    float road = smoothstep(-.03, .09, vCol.r - vCol.g + (n - .5) * .07);
    vec3 pigment = vec3(0.), relief = vec3(0.), other, rough;
    soil(0., q, qx, qy, which, pigment, relief);
    if (road > .01) {
      soil(1., q * .93 + .21, qx, qy, which, other, rough);
      // stones and blades stand out of whatever they are in
      float over = smoothstep(.3, .7, road + (rough.z - relief.z) * .22);
      pigment = mix(pigment, other, over); relief = mix(relief, rough, over);
      float wear = texture(uN, vec3(P.xz * .061, .8)).r;
      float stony = smoothstep(.37, .44, vCol.r) * smoothstep(.45, .62, wear) * over, muddy = over * max(smoothstep(.2, .7, uWet) * .85, smoothstep(.56, .7, texture(uN, vec3(P.xz * .035, .3)).r) * .7);
      if (muddy > .01) { soil(2., q * .8, qx, qy, which, other, rough); pigment = mix(pigment, other, muddy); relief = mix(relief, rough, muddy); }
      if (stony > .01) { soil(3., q * 1.1, qx, qy, which, other, rough); stony = smoothstep(.35, .65, stony * .8 + (rough.z - .6) * .5); pigment = mix(pigment, mix(vec3(dot(other, vec3(.333))), other, .6), stony); relief = mix(relief, rough, stony); }
      c *= mix(vec3(.74,.84,.71), vec3(.94,.85,.73), road);
    } else c *= vec3(.74,.84,.71);
    c *= pigment * 4.7;
    lean = vec3(relief.x, 0., relief.y) * .9;
    fRough = clamp(1.06 - .16 * relief.z, .7, 1.);
  } else if (s == 10. && soilReady) {
    // sand and snow: the same picture twice, at two sizes, and only where the foot has not smoothed it
    vec2 q = P.xz / 3.4, qx = dFdx(q), qy = dFdy(q); vec3 pigment, relief, wide, far; float layer = uSoil < -.5 ? 11. : 10.;
    float which = smoothstep(.42, .58, texture(uN, vec3(P.xz * .017, .55)).r + .12 * (texture(uN, vec3(P.xz * .11, .2)).r - .5));
    soil(layer, q, qx, qy, which, pigment, relief); soil(layer, q * .23 + .4, qx * .23, qy * .23, 1. - which, wide, far);
    pigment *= 4.67; wide *= 4.67; c *= pigment * mix(vec3(1.), wide, .6); drift = dot(pigment * wide, vec3(.333));
    lean = vec3(relief.x, 0., relief.y) * .8 + vec3(far.x, 0., far.y) * .55;
    fRough = uSoil < -.5 ? 1. : .82;
  } else if (s == 7. && soilReady) {
    float which = smoothstep(.45, .55, texture(uN, P * .019 + .6).r + .16 * (texture(uN, P * .16).r - .5));
    vec4 rock = crag(uIce > .5 ? vec2(12.) : vec2(8., 9.), which, P, normalize(vLN), uIce > .5 ? 9. : 7.5, uIce > .5 ? .7 : 1.);
    c *= rock.rgb * 4.67;
    if (uIce < .5) {
      // beds of lighter and darker stone, and dark streaks where the rain runs down
      float bed = texture(uN, vec3(P.xz * .008, P.y * .11 + .02 * P.x)).r, streak = texture(uN, vec3(P.x * .19, P.y * .012, P.z * .19)).r;
      c *= (.66 + .68 * bed) * (.72 + .32 * rock.w) * (1. - .34 * smoothstep(.56, .74, streak) * (1. - abs(vWN.y)));
      // snow lies wherever the rock leans back, and in its hollows
      if (uSoil < .5 && uSoil > -.5) c = mix(c, vec3(.60, .67, .74), smoothstep(.5, .72, vWN.y + .5 * (.5 - rock.w)));
      fRough = .97 - .12 * rock.w;
    }
  } else if (s == 2. && vS.y >= ${2 * OWN}. && soilReady && uIce < .5 && (floor(vS.y / ${OWN}.) != ${SLAB.cream}. || abs(normalize(vLN).y) > .8)) {
    // slabs of marble and other fine stone, each from another part of the picture, some of them turned
    float sort = floor(vS.y / ${OWN}.), own = fract(vS.y) + seed; vec3 nn = abs(normalize(vLN)), h = fract(own * vec3(17.31, 41.77, 93.13));
    vec2 q = planar(P, vLN) / 2.2; if (h.x > .5) q = vec2(q.y, -q.x);
    vec2 qx = dFdx(planar(P, vLN)) / 2.2, qy = dFdy(planar(P, vLN)) / 2.2; if (h.x > .5) { qx = vec2(qx.y, -qx.x); qy = vec2(qy.y, -qy.x); }
    grainUV = q + h.yz;
    vec3 pigment = textureGrad(soilColor, vec3(grainUV, sort + 2.), qx, qy).rgb, relief = textureGrad(soilRelief, vec3(grainUV, sort + 2.), qx, qy).rgb;
    if (sort == ${SLAB.cream}.) pigment = vec3(.70, .67, .60) * pow(pigment / vec3(.70, .67, .60), vec3(2.3)); // years of feet have dirtied the cracks
    c *= pigment * (.86 + .28 * fract(own * 57.19)); bump = (relief.rg * 2. - 1.) * .9;
    fRough = (sort == ${SLAB.marble}. || sort == ${SLAB.black}. ? .42 : .82) + .16 * n;
  } else if (s == 2. && cutReady && uIce < .5) {
    // built stone: the maps of cut stone in metres, each block from another piece of the slab. Steps are cream where people tread and hewn at the sides
    if (vS.y >= ${2 * OWN}.) c *= .56;
    vec3 nn = normalize(vLN), k = pow(abs(nn), vec3(8.)); k /= k.x + k.y + k.z;
    float own = vS.y >= ${OWN}. ? fract(vS.y) + seed + .001 : 0.;
    vec3 h = own > 0. ? fract(own * vec3(17.31, 41.77, 93.13) + sign(nn) * vec3(.21, .37, .13)) : vec3(0.);
    vec2 per = vec2(h.x > .5 ? -.4 : .4, .5);
    vec3 dx = dFdx(P), dy = dFdy(P), pigment = vec3(0.); vec4 most = vec4(0.);
    for (int i = 0; i < 3; i++) {
      if (k[i] < .03) continue;
      vec2 q = i == 0 ? P.zy : i == 1 ? P.xz : P.xy, qx = i == 0 ? dx.zy : i == 1 ? dx.xz : dx.xy, qy = i == 0 ? dy.zy : i == 1 ? dy.xz : dy.xy;
      vec2 at = q * per + (i == 0 ? h.yz : i == 1 ? h.zx : h.xy);
      pigment += k[i] * textureGrad(cutColor, at, qx * per, qy * per).rgb;
      if (k[i] > most.w) { most = vec4(textureGrad(cutRelief, at, qx * per, qy * per).rgb, k[i]); grainUV = at; }
    }
    const vec3 mean = vec3(.389, .338, .282); float trodden = smoothstep(.6, .9, nn.y);
    c *= mix(pigment / mean, vec3(1.), .35 * trodden) * (own > 0. ? .84 + .32 * fract(own * 57.19) : 1.);
    bump = (most.rg * 2. - 1.) * (.88 - .4 * trodden); // worn flat by feet
    fRough = .97 - .16 * most.b;
  } else if (fieldReady && s != 8. && s != 9.) {
    vec3 uv = vec3(grainUV,layer);
    vec3 pigment = texture(fieldColor,uv).rgb;
    vec3 relief = texture(fieldDetail,uv).rgb;
    if (s == 10.) {
      float road = smoothstep(-.025,.097,vCol.r - vCol.g + (n-.5)*.09);
      vec3 lane = vec3(grainUV*1.31,7.);
      pigment = mix(pigment,texture(fieldColor,lane).rgb,road);
      relief = mix(relief,texture(fieldDetail,lane).rgb,road);
      c *= mix(vec3(.74,.84,.71),vec3(.94,.85,.73),road);
    }
    c *= clamp(1. + (pigment - .502) * (1.8 * strength),.23,1.88);
    bump = (relief.rg - .502) * vec2(1.68,-1.68) * strength;
    fRough = clamp(fRough + (relief.b-.65)*.32*strength,.22,1.);
  }
`;

const TANGENT = /* glsl */ `
  vec3 across = cross(dFdy(-vViewPosition), normal);
  vec3 along = cross(normal, dFdx(-vViewPosition));
  vec2 dx = dFdx(grainUV), dy = dFdy(grainUV);
  vec3 tangent = across * dx.x + along * dy.x;
  vec3 bitangent = across * dx.y + along * dy.y;
  float norm = max(dot(tangent,tangent), dot(bitangent,bitangent));
  normal = normalize(normal + (tangent*bump.x + bitangent*bump.y) * inversesqrt(max(1e-18,norm)));
`;
export const FIELD_NORMAL = TANGENT + /* glsl */ `
  normal = normalize(normal + (viewMatrix * vec4(lean, 0.)).xyz);
`;

/** Models whose own picture covers a whole house or engine, so that it is soft up close: 768 pixels for all four walls and the roof. */
export const GRAINED = new Set(['house', 'healer', 'study', 'store', 'lumber', 'quarry', 'farm', 'village-town', 'camp', 'gate', 'gate-leaf', 'bridge', 'bridge-leaf', 'ram', 'tower', 'trebuchet', 'catapult', 'mangonel', 'ballista', 'barrel', 'crate']);
export const GRAIN_HEAD = /* glsl */ `
uniform int uGrain; uniform highp sampler2DArray fieldColor, fieldDetail; uniform bool fieldReady; vec2 grainUV = vec2(0.), bump = vec2(0.);
`;
/** The field sheet over the picture of a model. The colour there says what it is: pale is plaster or canvas, grey is stone, brown is wood, and all of a field is soil. */
export const GRAIN_COLOR = /* glsl */ `
if (fieldReady) {
  vec3 p = vLocal, nn = normalize(vLN), way = abs(nn), a = diffuseColor.rgb;
  float high = max(a.r, max(a.g, a.b)), sat = (high - min(a.r, min(a.g, a.b))) / max(.02, high), scale = .9, strong = .6, layer = 0.;
  float roof = step(.3, nn.y) * step(nn.y, .93) * step(1.1, p.y);
  bool farm = uGrain == 2;
  if (farm && sat > .72 && high > .16) { layer = 5.; strong = 1.; diffuseColor.rgb = vec3(dot(a, vec3(.3, .59, .11))) * vec3(.86, .6, .4); }
  else if (farm) { layer = 5.; scale = .8; strong = 1.; diffuseColor.rgb *= vec3(.62, .56, .5); }
  else if (uGrain == 3 && high > .3) { layer = 4.; scale = 2.4; strong = .5; }
  else if (roof > .5 && sat > .3 && uGrain == 4) { layer = 8.; scale = 1.25; strong = .85; }
  else if (high > .36 && sat < .55) { layer = 9.; scale = .8; strong = .85; }
  else if (sat < .22) { layer = 1.; scale = .9; strong = .7; }
  // upright on walls, down the slope on roofs
  grainUV = way.y > .93 ? p.xz : way.x > way.z ? p.zy : p.xy; if (roof > .5) grainUV.y *= 1.3;
  grainUV = grainUV * vec2(scale, -scale) + vA.z;
  vec3 uv = vec3(grainUV, layer), pigment = texture(fieldColor, uv).rgb, relief = texture(fieldDetail, uv).rgb;
  diffuseColor.rgb *= clamp(1. + (pigment - .502) * 1.7 * strong, .3, 1.8);
  bump = (relief.rg - .502) * vec2(1.6, -1.6) * strong;
}
`;
export const GRAIN_NORMAL = TANGENT;
