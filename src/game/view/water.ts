// One plane and reflection pass per world. All movement here is visual.
import { clouds } from './skylight.js';
import { riverShader } from './river.ts';
import { SHORE_HEAD, type Shore } from './shore.ts';
import { iceFront, offshore } from '../coast.ts';
import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mirrored } from './lod.ts';
import { DRAWN } from './marks.ts';
import { Pace, REFLECTED, crop, shown, waterSeen, without } from './mirror.ts';
import { graphics } from '../graphics.ts';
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

export type WaterQuality = 'low' | 'medium' | 'high';

function surface(s: Scenario, banks: Bank[], quality: WaterQuality) {
  const ice = s.land === 'ice', sea = s.land === 'sea' || ice;
  const parts = (sea ? [{ x0: -260, x1: 260, z0: -260, z1: 110 }] : s.moats!).map(m => {
    const w = m.x1 - m.x0, d = m.z1 - m.z0;
    const level = quality === 'high' ? 1 : quality === 'medium' ? .6 : .25;
    const g = new T.PlaneGeometry(w, d, Math.ceil((sea ? 288 : w * 7) * level), Math.ceil((sea ? 264 : d * 7) * level));
    g.translate(m.x0 + w / 2, -m.z0 - d / 2, 0);
    const p = g.attributes.position, edge = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      if (sea) {
        // Spend subdivisions around the castle, stretch the grid at the horizon.
        const u = p.getX(i) / 260, v = (75 - p.getY(i)) / 185;
        const x = u * (76 + 184 * u ** 6), z = -11 + v * (78 + (v < 0 ? 171 : 43) * v ** 6);
        p.setXY(i, x, -z);
        if (ice) {
          // The canals and the bay share one plane. Between the quays the water is always deep and never breaks.
          const canal = Math.max(...s.moats!.map(m => Math.min(x - m.x0, m.x1 - x, z - m.z0, m.z1 - z)));
          edge[i] = canal > -.6 ? 2.4 + Math.max(0, canal) : z - iceFront(x);
          continue;
        }
        edge[i] = offshore(s.yard, x, z);
        continue;
      }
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

// Analytic derivatives keep the broad reflection bands on the moving crests.
// The small change of phase across the bay breaks up long parallel wave fronts.
const seaWaves = /* glsl */ `
  vec3 seaWaves(vec2 p, float t) {
    vec2 bend = vec2(.64*sin(.21*p.y+.08*t), .48*sin(.17*p.x-.11*t));
    vec3 phase = vec3(dot(p,vec2(.94,.41))+1.84*t+bend.x,
                      dot(p,vec2(-.65,1.43))-2.06*t+bend.y,
                      dot(p,vec2(2.75,.6))+2.54*t);
    vec3 amplitude = vec3(.117,.062,.038);
    vec3 slope = amplitude*cos(phase);
    return vec3(dot(sin(phase),amplitude),
      dot(slope,vec3(.94,-.65,2.75)) + slope.y*.0816*cos(.17*p.x-.11*t),
      dot(slope,vec3(.41,1.43,.6)) + slope.x*.1344*cos(.21*p.y+.08*t));
  }
`;

const vertexShader = /* glsl */ `
  #include <common>
  #include <fog_pars_vertex>
  #include <shadowmap_pars_vertex>
  attribute float bank;
  uniform float uTime, uWet;
  uniform vec3 uWind;
  uniform mat4 textureMatrix;
  varying vec4 projected;
  varying vec3 at;
  varying float shore;
  #ifdef SEA
    varying vec3 wave;
    ${seaWaves}
  #endif
  void main() {
    vec2 p = vec2(position.x,-position.y);
    vec4 wp = vec4(position,1.);
    shore = bank;
    #ifdef SEA
      // Slow and flatten the swell over the shelf and behind the headland.
      float chop = .92 + .25*min(1.,length(uWind.xz)) + .18*uWet;
      wave = seaWaves(p,uTime) * chop * mix(.40,1.,smoothstep(-.6,3.2,bank));
      wp.z += wave.x * (1.-smoothstep(45.,95.,length(cameraPosition.xz-p)));
    #endif
    vec4 worldPosition = modelMatrix * wp;
    vec4 mvPosition = viewMatrix * worldPosition;
    projected = textureMatrix * wp;
    at = worldPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
    #include <beginnormal_vertex>
    #include <defaultnormal_vertex>
    #include <fog_vertex>
    #include <shadowmap_vertex>
  }
`;

const impactRipples = /* glsl */ `
      // Use the same clock, centre and propagation speed as the spray rings.
      for (int i=0; i<hitCount; ++i) {
        vec4 hit = hits[i];
        vec2 delta = p-hit.xy;
        float radius = length(delta);
        float front = radius-(.14+1.65*hit.z)*hit.w;
        float fade = (1.-smoothstep(0.,1.3,hit.z))*(1.-smoothstep(.06,.44,abs(front)));
        sn += delta/max(.06,radius) * sin(29.*front) * (.26*hit.w*fade);
        foam += .37*fade;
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
  uniform sampler2D tDiffuse, surfMap;
  uniform vec4 pane; // the reflection may be of a part of the picture and fill a part of its own: how much ripples bend it, and where it ends
  uniform float uTime, uWet, light, mirror, baked;
    uniform int hitCount;
    uniform vec4 hits[4];
  uniform vec3 sky, horizon, sunC, sunD, uWind;
  varying vec4 projected;
  varying vec3 at;
  varying float shore;
  #ifdef SEA
    varying vec3 wave;
  #endif
  #ifdef SHORE
    ${SHORE_HEAD}
  #endif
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
    float distanceToEye = length(cameraPosition - at);
    float closeUp = 1. - smoothstep(14.,52.,distanceToEye);
    float fine = 1. - smoothstep(28.,115.,distanceToEye);
    float wind = min(length(uWind.xz),1.5);
    float strength = .86+.25*wind+.22*uWet;
    float t = uTime;
    vec2 drift = vec2(.38,.13) + .22*uWind.xz;
    float scale = 1.;
    #ifndef SEA
      drift = vec2(.09,-.04)+.15*uWind.xz;
      scale = 2.8;
    #endif
    vec2 q = p*scale;
    vec2 scroll = drift*t;
    float swell = noise2(q*.29+scroll*.15);
    vec2 uv = (q+scroll)/32.;
    vec2 turn = (vec2(-q.y,q.x)-scroll*.61)/12.;
    // R and G hold signed slopes, B holds the seamless Cycles height bake.
    vec3 layer = texture2D(surfMap,uv).rgb;
    #ifdef SIMPLE
      vec3 detail = layer;
    #else
      vec3 detail = texture2D(surfMap,turn).rgb;
    #endif
    if (baked < .5) {
      layer = vec3(swell, noise2(q*.67-scroll*.45), .65);
      detail = vec3(noise2(q*1.34+scroll),swell,.55);
    }
    vec2 slope = (layer.rg*2.-1.)*.3762;
    #ifndef SIMPLE
      slope += (vec2(detail.g,-detail.r)*2.+vec2(-1.,1.))*.225*closeUp;
    #endif
    float micro = mix(layer.b,detail.b,.4);
    float rough = clamp((micro-.58006)/.41994,0.,1.)*.30056;
    vec2 sn = slope * strength * (.18+.56*fine);
    float depth, band, peak, foam;
    #ifdef SHORE
      // The water really gets shallower towards the bank, and laps at it.
      vec2 bank = shoreline(p);
      float fathom = bank.x > -2.99 ? shoreLevel - bank.y : 9.;
      #ifdef SEA
        fathom += wave.x*(1.-smoothstep(45.,95.,length(cameraPosition.xz-p)));
      #endif
      fathom += .014*sin(1.7*t+5.*swell+p.x*.9) + .010*sin(2.6*t+p.y*1.7+3.*micro);
    #endif
    #ifdef SEA
      sn += wave.yz * .62 * (1.-smoothstep(22.,72.,distanceToEye));
      peak = clamp(.5+wave.x*2.75,0.,1.);
      band = shore+.24*(swell-.5)+.2*sin(p.y*1.2+p.x*.51+t*1.7)+.2*(micro-.6);
      depth = smoothstep(-.35,5.,band+.68*wave.x);
      float retreat = band+.26*sin(p.y*.93+p.x*.56+t*1.86+micro);
      float cap = 1.-smoothstep(.01,.83,abs(retreat-.19));
      float roll = 1.-smoothstep(.045,.34,abs(band-1.1-.39*sin(t*1.8+p.y*.69+swell)));
      foam = cap*.7+roll*.32+.025*pow(peak,8.)*smoothstep(.58,.94,swell);
      #ifdef SHORE
        // the last of every wave runs up the sand and breaks into lace
        float swash = .055+.05*sin(1.3*t+.7*p.x+.9*p.y+4.*swell);
        foam = max(foam,.75*(1.-smoothstep(.02,.15,abs(fathom-swash))));
      #endif
    #elif defined(SHORE)
      sn *= .62;
      peak = micro;
      band = fathom;
      depth = 1.-exp(-3.4*max(0.,fathom));
      // a broken line of scum, only here and there
      foam = .34*(1.-smoothstep(.0,.075,abs(fathom-.03)))*smoothstep(.42,.72,noise2(p*.8+vec2(.02*t,0.)));
    #else
      sn *= .49;
      peak = micro;
      band = shore+.048*sin(2.3*t+9.*swell)+.069*(micro-.6);
      depth = smoothstep(.012,1.2,band+.13*(swell-.5));
      foam = .5*(1.-smoothstep(.013,.218,abs(band-.04)));
    #endif
      ${impactRipples}
    vec3 n = normalize(vec3(-sn.x,1.,-sn.y));
    float grazing = 1.-clamp(dot(view,n),0.,1.);
    float fres = .02006+.98*pow(grazing,5.);
    vec3 reflected = mix(sky,horizon,.24+.76*pow(grazing,3.));
    #ifdef SKY_REFLECTION
      reflected = mix(reflected, daySky(reflect(-view,n)), skyMix);
    #endif
    #ifdef MIRROR
      if (mirror > .0) {
        vec2 base = projected.xy/max(.001,projected.w);
        vec2 offset = n.xz*vec2(.049,.119)*(.45+.55*closeUp)*pane.xy;
        vec2 sampleAt = clamp(base+offset,vec2(.003),pane.zw-.003);
        vec2 blur = vec2(.0014,.0023)*(1.+.5*uWet);
        vec3 image = .5*texture2D(tDiffuse,sampleAt).rgb +
          .25*(texture2D(tDiffuse,sampleAt+blur).rgb+texture2D(tDiffuse,sampleAt-blur).rgb);
        #ifdef SKY_REFLECTION
          reflected = mix(reflected,image,(.88+.05*skyMix)*mirror);
        #else
          reflected = mix(reflected,image,.88*mirror);
        #endif
      }
    #endif
    float sun = max(dot(reflect(-normalize(sunD),n),view),0.);
    float shade = getShadowMask();
    vec3 tint = vec3(.26054,.72182,.65370);
    vec3 scatter = vec3(.007005,.021472,.023103);
    vec3 bed = mix(tint*vec3(.24,.215,.24),scatter*vec3(1.04,2.1,3.1),depth);
    #ifndef SEA
      bed = mix(vec3(.126,.211,.139),vec3(.018,.067,.078),depth);
      bed *= mix(.58,1.,smoothstep(.0,.17,shore));
      #ifdef SHORE
        // still water between earth banks is murky, olive where the bottom shows through
        bed = mix(vec3(.092,.090,.042),vec3(.011,.032,.028),depth);
      #endif
    #endif
    #ifdef ICE
      // milky green in the canals and along the ice, deep blue out in the bay
      bed = mix(vec3(.022,.24,.27),vec3(.006,.035,.085),smoothstep(3.,13.,shore));
    #endif
    bed *= light*(.9+.16*peak+.18*swell)*mix(.55,1.,shade);
    #ifndef SIMPLE
      float caustic = 1.-smoothstep(.0,.06,abs(layer.b+detail.b-1.21));
      bed += sunC*.043*caustic*(1.-depth)*closeUp*shade*(1.-uWet);
    #endif
    float reflectivity = clamp(.115+.88*fres+.13*pow(grazing,3.),0.,.95);
    #ifdef SKY_REFLECTION
      reflectivity=mix(reflectivity, clamp(.16+.86*fres+.23*pow(grazing,2.8),0.,.93),skyMix);
    #endif
    vec3 water = mix(bed,reflected,reflectivity);
    water += sunC*(pow(sun,88.)*.23+pow(sun,360.-rough*660.)*2.3)*shade*(.33+.67*fine);
    float churning = noise2(p*vec2(4.,3.)+sn+vec2(.2,.3)*t);
    float froth = noise2(p*13.+vec2(.4*t,-.6*t)+sn);
    float broken = smoothstep(.53,.86,.33*froth+.27*churning+.38*micro+.14*peak);
    float lace = clamp(foam*mix(.38,broken,fine),0.,.90);
    water = mix(water,mix(vec3(.66,.87,.84)*light,horizon,.33)*(.48+.35*shade),lace);
    if (uWet > 0.) {
      vec2 cell = p * 2.3;
      float key = rand2(floor(cell)), age = fract(uTime * 1.65 + key);
      vec2 center = vec2(.32 + .36 * key, .32 + .36 * fract(76. * key));
      float ring = abs(length(fract(cell) - center) - age * .32);
      water += horizon * (.25 * uWet * (1.-age) * (1.-smoothstep(.01,.052,ring)) * closeUp);
    }
    float cover = 1.;
    #ifdef SHORE
      // Clear at the very edge, so that the wet bank shows through and no line is drawn where they meet.
      {
        float clear = exp(-SHORE_MURK*max(0.,fathom)), seen = (1.-reflectivity)*clear;
        cover = max(lace,1.-seen)*smoothstep(.0,.035,fathom);
        water = max(vec3(0.),water-bed*seen*(1.-lace))/max(.05,1.-seen*(1.-lace));
        water += sunC*sunNet(p,view,fathom,uWet,t)*(.4+.6*shade)*(1.-reflectivity)*(1.-lace)*.3;
        if (cover < .004) discard;
      }
    #endif
    gl_FragColor = vec4(water, cover);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

type Lighting = Pick<World['sky'], 'mid' | 'low' | 'power' | 'light' | 'sun'>;

/** Both render paths use local XY with Z up, the plane expected by Reflector.
 * Only the shared shoreline attribute changes units (atlas bed depth vs bank distance). */
export function waterMesh(geometry: T.BufferGeometry, kind: 'sea' | 'river' | 'moat' | 'atlas',
  sky: Lighting, quality: WaterQuality, time = { value: 0 }, mill = false, ice = false, shore?: Shore) {
  const atlas = kind === 'atlas', high = quality === 'high', river = kind === 'river' || atlas;
  const program = river ? riverShader(impactRipples) : { vertexShader, fragmentShader };
  const shader = { name: river ? 'LakeRiverWater' : 'KingsbellWater', ...program, uniforms: {
    tDiffuse: { value: null }, textureMatrix: { value: new T.Matrix4() }, color: { value: new T.Color() }
  }};
  const mesh = atlas || quality === 'low' ? new T.Mesh(geometry, new T.ShaderMaterial(shader))
    : new Reflector(geometry, { shader, textureWidth: high ? 640 : 320, textureHeight: high ? 384 : 192, multisample: 0 });
  mesh.name = 'Water • ' + kind;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = atlas ? 0 : shore?.level ?? MOAT.water;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  const mat = mesh.material as T.ShaderMaterial;
  mat.lights = mat.fog = true;
  if (quality === 'low') mat.defines.SIMPLE = 1;
  else if (!atlas) mat.defines.MIRROR = 1;
  if (kind === 'sea') mat.defines.SEA = 1;
  if (ice) mat.defines.ICE = 1;
  if (shore) {
    mat.defines.SHORE = 1;
    if (shore.ford) mat.defines.FORD = 1;
    mat.defines.SHORE_MURK = ice ? '3.' : '5.5';
    mat.transparent = true;
    // before the spray, the blood and everything else that lies on the water
    mesh.renderOrder = -1;
    // a clear river shows the sun's net on its bed, the sea a softer one, a muddy moat hardly any; the moon none
    shore.uniforms.shoreSun.value = quality === 'low' ? 0 : T.MathUtils.smoothstep(sky.power, 1.6, 2.6) * (shore.ford ? 1 : kind === 'sea' ? .7 : .22);
  }
  if (river) {
    Object.assign(mat.uniforms, T.UniformsUtils.clone(T.ShaderLib.standard.uniforms));
    // The Millford defence faces upstream on the west road. Greywater
    // follows the slower eastbound current from the crossing in the film.
    mat.uniforms.reach = { value: mill ? new T.Vector2(-.28, 1.05) : new T.Vector2(shore?.ford ? .42 : .11, .60) };
  }
  if (atlas) mat.defines.ATLAS = 1;
  const light = .14 + .86 * sky.power / 3.5;
  const mirror = { value: 1 }, pane = { value: new T.Vector4(1, 1, 1, 1) };
  const hitCount = { value: 0 }, hits: { value: Float32Array } = { value: new Float32Array(16) };
  Object.assign(mat.uniforms, T.UniformsUtils.clone(T.UniformsLib.fog), T.UniformsUtils.clone(T.UniformsLib.lights), {
    hitCount, hits, mirror, pane, uTime: time, uWet: atlas ? { value: 0 } : uniforms.uWet,
    uWind: atlas ? { value: new T.Vector3(.16,0,.05) } : uniforms.uWind,
    sky: { value: new T.Color(sky.mid) }, horizon: { value: new T.Color(sky.low) },
    sunC: { value: new T.Color(sky.light).multiplyScalar(light) }, sunD: { value: new T.Vector3(...sky.sun) },
    light: { value: light }, surfMap: { value: null }, baked: { value: 0 },
  }, shore?.uniforms);
  // The yard already has a plane. Only the atlas needs a new reflector,
  // allocated on the first river close-up, never for a distant map view.
  let projected: Reflector | undefined;
  let tier = 2;
  let boundSky: Record<string,T.IUniform> | null = null;
  function reflectSky(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, skyUniforms: Record<string,T.IUniform>, level: number) {
    if (disposed || !mesh.visible || mesh.material !== mat) return;
    tier = level;
    if (!mat.defines.SKY_REFLECTION) {
      if (atlas) {
        mat.uniforms.tDiffuse = { value: null };
        mat.uniforms.textureMatrix = { value: new T.Matrix4() };
      }
      mat.defines.SKY_REFLECTION = 1;
      mat.fragmentShader = clouds + mat.fragmentShader;
      mat.needsUpdate = true;
    }
    // The sky of the map before draws new water once. Bound to that one for good, its clouds would stand still and its picture would never be let go.
    if (boundSky !== skyUniforms) { boundSky = skyUniforms; Object.assign(mat.uniforms, skyUniforms); }
    if (!atlas) return;
    const h = camera.position.y;
    mirror.value = tier ? T.MathUtils.smoothstep(h,.02,.45)*(1-T.MathUtils.smoothstep(h,5,13)) : 0;
    if (!mirror.value) return;
    if (!projected) {
      const width = high ? 768 : 384;
      projected = new Reflector(new T.PlaneGeometry(1,1), {
        textureWidth:width, textureHeight:Math.round(width*9/16), multisample:0, clipBias:.0002
      });
      projected.rotation.x = -Math.PI/2;
      projected.updateMatrixWorld();
      const m = (projected.material as T.ShaderMaterial).uniforms;
      mat.uniforms.tDiffuse.value = m.tDiffuse.value;
      mat.uniforms.textureMatrix.value = m.textureMatrix.value;
    }
    // This reflection runs before renderer.render updates the main camera.
    camera.updateMatrixWorld();
    mirrored(projected.getReflectionCamera(camera));
    mesh.visible = false;
    try {
      projected.onBeforeRender(renderer,scene,camera,projected.geometry,projected.material as T.Material,null!);
    } finally {
      mesh.visible = true;
    }
  }
  if (mesh instanceof Reflector) {
    const reflect = mesh.onBeforeRender, eye = new T.PerspectiveCamera(), pace = new Pace(), fit = new T.Matrix4(), size = new T.Vector2(), target = mesh.getRenderTarget(), matrix = mat.uniforms.textureMatrix.value as T.Matrix4;
    mesh.onBeforeRender = function (renderer, scene, camera, geo, material, group) {
      // Never project a stale reflection from below the plane.
      const height = camera.position.y - mesh.position.y;
      const seen = tier && graphics.now.reflections && height > .02 ? waterSeen(camera, mesh) : null;
      mirror.value = seen ? T.MathUtils.smoothstep(height, .02, .45) * shown(seen.share) : 0;
      if (!seen || mirror.value <= 0 || pace.rests(seen.share, time.value, camera)) return;
      // Only as much of the view as has water in it, and no larger than it is seen.
      renderer.getDrawingBufferSize(size); const { width, height: tall, sx, sy } = crop(camera, seen, eye, size.x, size.y, target);
      target.viewport.set(0, 0, width, tall); target.scissor.copy(target.viewport); target.scissorTest = true;
      const below = mesh.getReflectionCamera(eye); below.layers.mask = camera.layers.mask; below.layers.disable(DRAWN); below.layers.enable(REFLECTED); below.userData.mirror = below.matrixAutoUpdate = true;
      without(scene, () => reflect.call(mesh, renderer, scene, eye, geo, material, group));
      const u = width / target.width, v = tall / target.height; matrix.premultiply(fit.makeScale(u, v, 1)); pane.value.set(sx * u, sy * v, u, v);
    };
  }

  // Start with analytic ripples. A failed download leaves them in place.
  let disposed = false;
  const url = river ? '/fx/lake-river.webp' : '/fx/ocean-waves.webp';
  const texture = typeof Image === 'undefined' ? null : new T.TextureLoader().load(url, map => {
    if (disposed) return;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.flipY = false;
    map.anisotropy = high ? 4 : 1;
    mat.uniforms.surfMap.value = map;
    mat.uniforms.baked.value = 1;
  }, undefined, () => console.warn('Water is using procedural ripples'));
  // Three reports link errors on the material program. Check each new variant
  // once without replacing the renderer-wide error callback or touching other draws.
  let checked: WebGLProgram | undefined;
  mesh.onAfterRender = renderer => {
    const props = renderer.properties.get(mat) as { currentProgram?: { program?: WebGLProgram } };
    const linked = props.currentProgram?.program;
    if (linked && linked !== checked) {
      checked = linked;
      const gl = renderer.getContext();
      if (!gl.isContextLost() && !gl.getProgramParameter(linked, gl.LINK_STATUS)) {
        (mesh as T.Mesh).material = new T.MeshBasicMaterial({ color: new T.Color('#376466').multiplyScalar(light) });
        mesh.onBeforeRender = mesh.onAfterRender = () => {};
        mat.dispose();
      }
    }
  };
  function update(seconds: number, effects: { ripples: Float32Array; rippleCount: number }) {
    time.value = seconds;
    hitCount.value = effects.rippleCount;
    hits.value = effects.ripples;
  }
  return { mesh, time, update, reflectSky, dispose() {
    projected?.geometry.dispose();
    projected?.dispose();
    disposed = true;
    texture?.dispose();
    mesh.geometry.dispose();
    if (mesh instanceof Reflector) mesh.dispose();
    else mesh.material.dispose();
  } };
}

export function waterSurface(s: Scenario, banks: Bank[], sky: Lighting, quality: WaterQuality, shore?: Shore) {
  return waterMesh(surface(s, banks, quality), s.land === 'sea' || s.land === 'ice' ? 'sea' : s.convoy || shore?.ford ? 'river' : 'moat',
    sky, quality, undefined, s.id === 'edrun-mill', s.land === 'ice', shore);
}

/** Plain sheets over holes dug during play. Their shape at the bank comes from the shore, not from the corners. */
export function sheets(rects: Rect[]) {
  const pos: number[] = [], index: number[] = [];
  for (const { x0, x1, z0, z1 } of rects) {
    const n = pos.length / 3;
    pos.push(x0, -z1, 0, x1, -z1, 0, x1, -z0, 0, x0, -z0, 0);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new T.BufferGeometry(), count = pos.length / 3;
  g.setIndex(index);
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(Array.from({ length: count }, () => [0, 0, 1]).flat(), 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(count * 2), 2));
  g.setAttribute('bank', new T.Float32BufferAttribute(new Float32Array(count).fill(1), 1));
  return g;
}
