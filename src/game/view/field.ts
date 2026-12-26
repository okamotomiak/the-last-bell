// The sheets are data, not display images. Keep the channels linear and
// generate mipmaps per tile, so the bark never bleeds onto the plaster.
import * as THREE from 'three';

const side = 512;
/** A picture with square tiles one below the other, as one texture with a layer for each. */
export async function sheet(src: string, layers: number) {
  const image = new Image();
  image.src = src;
  await image.decode();
  if (image.naturalWidth !== side || image.naturalHeight !== layers * side)
    throw new Error('Unexpected field sheet dimensions');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const stride = side * side * 4;
  const pixels = new Uint8Array(stride * layers);
  for (let i = 0; i < layers; i++) {
    ctx.drawImage(image, 0, i * side, side, side, 0, 0, side, side);
    pixels.set(ctx.getImageData(0, 0, side, side).data, i * stride);
  }
  const map = new THREE.DataArrayTexture(pixels, side, side, layers);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipMapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

export const field = {
  fieldColor: { value: null as THREE.DataArrayTexture | null },
  fieldDetail: { value: null as THREE.DataArrayTexture | null },
  fieldReady: { value: false },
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

export const FIELD_HEAD = /* glsl */ `
uniform highp sampler2DArray fieldColor, fieldDetail;
uniform bool fieldReady;
vec2 grainUV, bump;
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
  if (s == 1. || s == 13.) {
    layer = s == 13. ? 10. : 0.;
    vec3 q = vS.y < .5 ? P.yzx : vS.y < 1.5 ? P.zxy : P;
    vec3 axis = abs(vS.y < .5 ? vLN.yzx : vS.y < 1.5 ? vLN.zxy : vLN);
    grainUV = axis.z > .8 ? q.xy : vec2(axis.x > axis.y ? q.y : q.x,q.z);
    scale = .88; strength = .95;
  } else if (s == 2.) { layer = 1.; scale = .76; strength = .88; }
  else if (s == 3. || s == 5.) { layer = 2.; scale = 1.23; strength = .52; }
  else if (s == 4. || s == 14.) { layer = 3.; scale = 3.; strength = s == 4. ? .26 : 1.13; }
  else if (s == 7.) { layer = 5.; scale = .205; strength = .88; }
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
  if (fieldReady && s != 8. && s != 9.) {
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

export const FIELD_NORMAL = /* glsl */ `
  vec3 across = cross(dFdy(-vViewPosition), normal);
  vec3 along = cross(normal, dFdx(-vViewPosition));
  vec2 dx = dFdx(grainUV), dy = dFdy(grainUV);
  vec3 tangent = across * dx.x + along * dy.x;
  vec3 bitangent = across * dx.y + along * dy.y;
  float norm = max(dot(tangent,tangent), dot(bitangent,bitangent));
  normal = normalize(normal + (tangent*bump.x + bitangent*bump.y) * inversesqrt(max(1e-18,norm)));
`;
