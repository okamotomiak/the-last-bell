// The moat is drawn as one surface, even when several rectangles define it.
// One reflection pass is shared by every reach. Low detail uses only the sky.
import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MOAT, type Rect, type Scenario } from '../../sim/model.ts';
import { uniforms } from './material.ts';
import type { World } from './world.ts';

interface Bank { horizontal: boolean; start: number; end: number; line: number; side: number }

/** Trim the parts of a bank that open directly into adjoining water. */
export function banksOf(moats: Rect[]) {
  const banks: Bank[] = [];
  for (const m of moats) for (const horizontal of [true, false]) for (const side of [-1, 1]) {
    const line = horizontal ? (side < 0 ? m.z0 : m.z1) : (side < 0 ? m.x0 : m.x1);
    const end = horizontal ? m.x1 : m.z1;
    let start = horizontal ? m.x0 : m.z0;
    const joins = moats.filter(n => (horizontal ? (side < 0 ? n.z1 : n.z0) : (side < 0 ? n.x1 : n.x0)) === line)
      .map(n => horizontal ? [n.x0, n.x1] : [n.z0, n.z1]).sort((a, b) => a[0] - b[0]);
    for (const [lo, hi] of joins) {
      if (lo >= end) break;
      if (lo > start) banks.push({ horizontal, line, start, end: lo, side });
      start = Math.max(start, hi);
    }
    if (start < end) banks.push({ horizontal, line, start, end, side });
  }
  return banks;
}

function surface(s: Scenario, banks: Bank[]) {
  const sea = s.land === 'sea';
  const parts = (sea ? [{ x0: -260, x1: 260, z0: -260, z1: 110 }] : s.moats!).map(m => {
    const w = m.x1 - m.x0, d = m.z1 - m.z0;
    const g = new T.PlaneGeometry(w, d, sea ? 1 : Math.ceil(w * 7), sea ? 1 : Math.ceil(d * 7));
    g.translate(m.x0 + w / 2, -m.z0 - d / 2, 0);
    const p = g.attributes.position, edge = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = -p.getY(i);
      let distance = 4;
      for (const b of banks) {
        const u = b.horizontal ? x : z, v = b.horizontal ? z : x;
        distance = Math.min(distance, Math.hypot(v - b.line, Math.max(0, b.start - u, u - b.end)));
      }
      edge[i] = distance;
    }
    g.setAttribute('bank', new T.BufferAttribute(edge, 1));
    return g;
  });
  if (parts.length === 1) return parts[0];
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

const vertexShader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  #include <shadowmap_pars_vertex>
  attribute float bank;
  uniform mat4 textureMatrix;
  varying vec4 projected;
  varying vec3 at;
  varying float shore;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.);
    vec4 mvPosition = viewMatrix * worldPosition;
    projected = textureMatrix * vec4(position, 1.);
    at = worldPosition.xyz;
    shore = bank;
    gl_Position = projectionMatrix * mvPosition;
    #include <beginnormal_vertex>
    #include <defaultnormal_vertex>
    #include <fog_vertex>
    #include <shadowmap_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  #include <common>
  #include <packing>
  #include <bsdfs>
  #include <fog_pars_fragment>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  uniform sampler2D tDiffuse;
  uniform float uTime, uWet;
  uniform vec3 sky, horizon, sunC, sunD, deep, shallow, uWind;
  uniform vec4 yard;
  varying vec4 projected;
  varying vec3 at;
  varying float shore;
  float rand2(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(rand2(i), rand2(i + vec2(1,0)), f.x),
               mix(rand2(i + vec2(0,1)), rand2(i + 1.), f.x), f.y);
  }
  void main() {
    vec2 p = at.xz;
    vec3 view = normalize(cameraPosition - at);
    float t = uTime * (.55 + .44 * length(uWind.xz));
    float closeUp = 1. - smoothstep(15., 48., vFogDepth);
    vec2 drift = t * (vec2(.21, -.09) + .7 * uWind.xz);
    float dist = shore;
    #ifdef SEA
      vec2 edge = max(yard.xy - p, p - yard.zw);
      if (abs(p.x) < 11. && p.y > yard.w) edge.y = 0.;
      dist = max(0., max(edge.x, edge.y) - 1.22);
    #endif
    // A slow swell bends two shorter trains of wind ripples. Scale the
    // high frequencies down as their projected size approaches one pixel.
    float swell = noise2(p * .78 - drift);
    vec2 q = p + vec2(.23, .13) * swell;
    float a = noise2(q * vec2(1.7, 5.1) - drift * 2.);
    float b = noise2(vec2(q.x + .37 * q.y, q.y - .4 * q.x) * vec2(3.1, 8.3) + drift * 2.8);
    float c = noise2(q * vec2(5.8, 15.) - drift * 4.);
    float amp = .58 + .48 * length(uWind.xz) + .45 * uWet;
    #ifdef SEA
      amp *= 1.45;
    #endif
    vec2 ripple = vec2(a + .5*b - .75, b + .45*swell - .725) + (c - .5) * .65 * closeUp;
    // Counter-running wavelets break up the reflected silhouette.
    vec2 crests = vec2(dot(p,vec2(4.3,11.4)), dot(p,vec2(-9.1,5.7)));
    ripple += .14 * closeUp * cos(crests + vec2(-3.1, 2.4)*t + vec2(a,b)*4.5);
    ripple *= .14 + .86 * (1. - smoothstep(22., 88., vFogDepth));
    vec3 n = normalize(vec3(ripple.x * .31 * amp, 1., ripple.y * .39 * amp));
    float grazing = pow(1. - clamp(dot(view, n), 0., 1.), 3.);
    vec3 reflected = mix(sky, horizon, .24 + .76 * grazing);
    #ifdef MIRROR
      vec2 uv = projected.xy / projected.w;
      vec2 offset = n.xz * vec2(.049, .119) * (.45 + .55 * closeUp);
      vec2 sampleAt = clamp(uv + offset, .003, .997);
      vec2 blur = vec2(.0014, .0023) * (1. + .5 * uWet);
      vec3 image = .5 * texture2D(tDiffuse, sampleAt).rgb +
        .25 * (texture2D(tDiffuse, sampleAt + blur).rgb + texture2D(tDiffuse, sampleAt - blur).rgb);
      reflected = mix(reflected, image, .88);
    #endif
    float sun = max(dot(reflect(-normalize(sunD), n), view), 0.);
    float shade = getShadowMask();
    float depth = smoothstep(.035, .98, dist + .25 * (swell - .5));
    vec3 bed = mix(shallow * vec3(1.18,1.15,.95), deep * vec3(.72,.85,.91), depth) * (.78 + .33 * swell + .15 * a);
    bed *= mix(.46, 1., shade) * mix(.48, 1., smoothstep(.0, .24, dist));
    vec3 water = mix(bed, reflected, .145 + .61 * grazing);
    water += sunC * (pow(sun, 68.) * .16 + pow(sun, 550.) * 2.3) * shade;
    // Broken flecks caught against the stone, never a solid white outline.
    float wash = dist + .064 * (b - .5) + .042 * sin(3.*t + 9.*swell);
    #ifdef SEA
      wash += .38 * sin(2.*dist - t + swell) - .43;
    #endif
    float foam = (1. - smoothstep(.008,.095,abs(wash - .045))) * smoothstep(.35,.78,.6*c+.4*a);
    float froth = noise2(p * 13. + vec2(.4*t, -.6*t) + ripple);
    float breakLine = abs(wash - .105 - .10 * sin(2.1*t + 9.*a));
    foam += (1. - smoothstep(.015, .145, breakLine)) * smoothstep(.32,.73,froth + .21*(a-b));
    foam += (1. - smoothstep(.01, .36, dist)) * smoothstep(.65,.9, froth) * .48;
    water += (horizon + .16) * (.56 * foam + .051 * closeUp * smoothstep(.72, .95, b*.6+c*.4)) * (.5+.5*shade);
    if (uWet > 0.) {
      vec2 cell = p * 2.3;
      float key = rand2(floor(cell)), age = fract(uTime * 1.65 + key);
      vec2 center = vec2(.32 + .36 * key, .32 + .36 * fract(76. * key));
      float ring = abs(length(fract(cell) - center) - age * .32);
      water += horizon * (.25 * uWet * (1.-age) * (1.-smoothstep(.01,.052,ring)) * closeUp);
    }
    gl_FragColor = vec4(water, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

export function waterSurface(s: Scenario, banks: Bank[], sky: World['sky'], high: boolean) {
  const geometry = surface(s, banks), y = s.yard;
  const shader = { vertexShader, fragmentShader, uniforms: {
    tDiffuse: { value: null }, textureMatrix: { value: new T.Matrix4() }, color: { value: new T.Color() }
  }};
  const mesh = high ? new Reflector(geometry, { shader, textureWidth: 640, textureHeight: 384, multisample: 0 })
    : new T.Mesh(geometry, new T.ShaderMaterial(shader));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = MOAT.water;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  const mat = mesh.material as T.ShaderMaterial;
  mat.lights = mat.fog = true;
  if (high) mat.defines.MIRROR = 1;
  if (s.land === 'sea') mat.defines.SEA = 1;
  const light = .14 + .86 * sky.power / 3.5;
  Object.assign(mat.uniforms, T.UniformsUtils.clone(T.UniformsLib.fog), T.UniformsUtils.clone(T.UniformsLib.lights), {
    uTime: uniforms.uTime, uWet: uniforms.uWet, uWind: uniforms.uWind,
    sky: { value: new T.Color(sky.mid) }, horizon: { value: new T.Color(sky.low) },
    deep: { value: new T.Color('#174351').multiplyScalar(light) },
    shallow: { value: new T.Color('#527769').multiplyScalar(light) },
    sunC: { value: new T.Color(sky.light).multiplyScalar(light) }, sunD: { value: new T.Vector3(...sky.sun) },
    yard: { value: new T.Vector4(y.x0, y.z0, y.x1, y.z1) },
  });
  return { mesh, dispose() {
    geometry.dispose();
    if (mesh instanceof Reflector) mesh.dispose();
    else mat.dispose();
  } };
}
