// Dresses the title tower in the campaign's own art: scanned walls, its trees, planting, crags and fire. Each part takes over from the plain one once its picture has loaded.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from '../../sim/math.ts';
import { volumeMaterial } from '../campaign/blaze.js';
import { canopyMap, foliageMap, plantBeds, turfMap, type Planting } from '../campaign/foliage.ts';
import { meadow, type Tuft } from '../campaign/meadow.ts';
import { outcropMap, reliefMesh, stoneFinish } from '../campaign/outcrops.ts';
import { woodland } from '../campaign/woodland.ts';

export type Block = [x: number, y: number, z: number, w: number, h: number, d: number];
/** A place that answers a press: where it is, how big, and what it does. */
export type Secret = [x: number, y: number, z: number, w: number, h: number, d: number, tap: () => void];
export interface Dressing { tick(t: number, eye: T.Vector3): void; night(on: boolean): void; dark: () => number; secrets(say: (text: string) => void): Secret[]; dispose(): void }
interface Plain { walls: T.Object3D; pines: T.Object3D; ground: T.Object3D; hills: T.Object3D }
const ss = T.MathUtils.smoothstep;
/** The clearing is level under the tower and rises into the woods. */
export const lie = (x: number, z: number) => { const out = Math.max(Math.abs(x) * 0.8, -z), n = Math.sin(x * 0.31 + 1) * Math.cos(z * 0.23) * 0.5 + 0.5; return ss(out, 7, 30) * (1.2 + 2.6 * n) + ss(out, 6, 12) * 0.25 * Math.sin(x * 1.3) * Math.sin(z * 1.1); };

function picture(path: string, colour: boolean, repeat = true) {
  return new T.TextureLoader().loadAsync(path).then(t => { if (colour) t.colorSpace = T.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; }).catch(() => null);
}
/** Boxes that share one run of masonry, so the joints carry on from wall to wall. */
function masonry(blocks: Block[]) {
  const parts = blocks.map(([x, y, z, w, h, d]) => {
    const g = new T.BoxGeometry(w, h, d).translate(x, y, z), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const side = Math.abs(n.getX(i)) > 0.5, flat = Math.abs(n.getY(i)) > 0.5; uv.setXY(i, (side ? p.getZ(i) + 1.7 : p.getX(i)) / 3.1, (flat ? p.getZ(i) : p.getY(i)) / 3.1); }
    return g;
  });
  const all = mergeGeometries(parts)!; for (const g of parts) g.dispose(); return all;
}

export function dress(scene: T.Scene, plain: Plain, blocks: Block[], floor: { base: number; h: number }, high: boolean): Dressing {
  const junk: { dispose(): void }[] = [], ticks: ((t: number, eye: T.Vector3) => void)[] = []; let live = true, want = 0, dark = 0, last = 0, snore = -9; const green = [-99, -99], hush: T.Object3D[] = [];
  const own = <X extends { dispose(): void }>(x: X) => { junk.push(x); return x; };
  const show = (g: T.BufferGeometry, m: T.Material | T.Material[], shade = true) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = shade; scene.add(o); own(g); for (const x of [m].flat()) own(x); return o; };
  const use = <X>(from: Promise<X | null>, then: (x: X) => void) => void from.then(x => { if (x && live) then(x); });

  const night = { value: 0 }, clock = { value: 0 };
  use(picture('/ui/dusk.webp', false, false), map => {
    own(map); map.wrapS = T.MirroredRepeatWrapping;
    const m = new T.ShaderMaterial({ depthWrite: false, uniforms: { map: { value: map }, dark: night, t: clock, haze: { value: scene.fog!.color } }, vertexShader: 'varying vec2 w;void main(){w=vec2(uv.x,position.y/84.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D map;uniform float dark,t;uniform vec3 haze;varying vec2 w;void main(){vec2 v=vec2(w.x,max(w.y,0.));
        float l=dot(texture2D(map,vec2(v.x*4.-.42,v.y)).rgb,vec3(.3,.6,.1)),h=smoothstep(.0,.72,v.y);
        vec3 lo=mix(vec3(.60,.40,.38),vec3(.12,.16,.29),h),hi=mix(vec3(1.,.71,.47),vec3(.56,.50,.62),h);
        float cloud=smoothstep(.13,.86,l);vec3 day=mix(lo,hi,cloud),deep=mix(vec3(.10,.13,.24),vec3(.015,.025,.07),h)+vec3(.07,.08,.12)*cloud;
        vec2 g=v*vec2(420.,62.),c=floor(g);float r=fract(sin(dot(c,vec2(12.99,78.23)))*43758.5),s=smoothstep(.22,.0,length(fract(g)-.5))*step(.93,r)*(1.-cloud)*(.6+.4*sin(t*2.+r*400.));
        gl_FragColor=vec4(mix(haze,mix(day,deep+s*vec3(.95,.93,.8),dark),smoothstep(-.02,.14,w.y)),1.);}` });
    m.side = T.BackSide; const o = show(new T.CylinderGeometry(150, 150, 154, 72, 1, true).translate(0, 7, 0), m, false); o.position.y = 1; o.renderOrder = -10;
  });

  use(Promise.all([picture('/campaign/castle_wall_slates_Diffuse.webp', true), picture('/campaign/castle_wall_slates_nor_gl.webp', false)]).then(([map, normalMap]) => map && { map, normalMap }), ({ map, normalMap }) => {
    own(map); if (normalMap) own(normalMap);
    const m = new T.MeshStandardMaterial({ map, normalMap, normalScale: new T.Vector2(1.5, 1.5), color: '#e6d9c4', roughness: 0.93 });
    // soot and shelter gather under each floor's ledge
    m.onBeforeCompile = s => {
      s.vertexShader = 'varying float rise;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrise=position.y;');
      s.fragmentShader = 'varying float rise;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\nfloat up=mod(rise-${floor.base.toFixed(2)},${floor.h.toFixed(2)});diffuseColor.rgb*=mix(.5,1.,smoothstep(.0,.42,${floor.h.toFixed(2)}-up))*mix(.72,1.,smoothstep(.0,.3,up));`);
    };
    show(masonry(blocks), m); plain.walls.visible = false;
  });

  use(Promise.all([turfMap(), picture('/campaign/mossy_cobblestone_Diffuse.webp', true), picture('/campaign/mossy_cobblestone_nor_gl.webp', false)]).then(([turf, map, normalMap]) => turf && map && { turf, map, normalMap }), ({ turf, map, normalMap }) => {
    own(map); if (normalMap) own(normalMap);
    const g = new T.PlaneGeometry(150, 90, high ? 150 : 75, high ? 90 : 45).rotateX(-Math.PI / 2).translate(0, 0, -21), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, lie(x, z)); uv.setXY(i, x / 3.4, z / 3.4); } g.computeVertexNormals();
    const m = new T.MeshStandardMaterial({ map, normalMap, roughness: 0.95 });
    m.onBeforeCompile = s => {
      s.uniforms.turf = { value: turf };
      s.vertexShader = 'varying vec2 at;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nat=position.xz;');
      s.fragmentShader = 'varying vec2 at;uniform sampler2D turf;float paved;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float blade=texture2D(turf,at/1.9).r, cover=texture2D(turf,at.yx/6.7).r, patch_=texture2D(turf,at/23.).r;
        float edge=(cover-.3)*2.6;
        paved=max(1.-smoothstep(6.1,8.,length((at-vec2(0.,1.2))*vec2(1.,1.18))+edge),smoothstep(3.,5.,at.y)*(1.-smoothstep(2.,3.6,abs(at.x-.6*sin(at.y*.3))+edge)));
        vec3 grass=mix(vec3(.060,.085,.026),vec3(.155,.165,.050),clamp(patch_*1.5,0.,1.))*(.34+1.9*blade+.8*cover);
        diffuseColor.rgb=mix(grass,diffuseColor.rgb*vec3(.80,.74,.67),paved);
        vec2 foot=max(abs(at)-vec2(4.,3.3),0.); diffuseColor.rgb*=mix(.38,1.,smoothstep(.0,1.5,length(foot)));`)
        .replace('#include <normal_fragment_maps>', 'vec3 level=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(level,normal,paved));');
    };
    show(g, m).castShadow = false; plain.ground.visible = false;
  });

  use(canopyMap(), map => {
    const near: T.Matrix4[] = [], far: T.Matrix4[] = [], q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
    for (let i = 0; i < (high ? 120 : 56); i++) { // thickest at the sides, with sky left behind the bell
      const x = (i % 2 ? 1 : -1) * (7.5 + hash(i, 1) * 38), z = 1 - hash(i, 2) * 36 - (Math.abs(x) < 11 ? 6 : 0), s = 0.72 + hash(i, 3) * 0.66;
      (high && z > -13 && Math.abs(x) < 26 ? near : far).push(new T.Matrix4().compose(new T.Vector3(x, lie(x, z) - 0.1, z), q.setFromAxisAngle(up, i * 2.4), new T.Vector3(s, s * (0.95 + hash(i, 4) * 0.35), s)));
    }
    for (const [at, fine] of [[near, true], [far, false]] as const) if (at.length) { const wood = own(woodland(scene, at, map, fine)); ticks.push(t => wood.tick(t)); } plain.pines.visible = false; if (!high) plain.hills.visible = false;
  });

  use(foliageMap(), map => {
    const beds: Planting[] = [], put = (tile: number, x: number, z: number, w: number, h: number) => beds.push({ tile, x, y: lie(x, z) + 0.02, z, w, h, yaw: hash(x * 9, z * 7) * 6.28, tint: 0xe2d8c0 });
    for (const s of [-1, 1]) { // ivy climbs the outer corners and turns onto the sides, clear of every sign
      beds.push({ tile: 2, x: s * 3.32, y: 0.2, z: 2.86, w: s * 1.05, h: 3.6, yaw: 0, tint: 0xbfd09a }, { tile: 0, x: s * 3.47, y: 0.2, z: 1.5, w: 2.5, h: 4.1, yaw: s * Math.PI / 2, tint: 0xb4c88f });
      for (let i = 0; i < 5; i++) put([4, 5, 9, 11, 15][i], s * (4.3 + i * 0.62), 3.5 + hash(i, s + 3) * 0.7, 0.95, 0.62 + 0.2 * hash(i, 8));
      for (let i = 0; i < 6; i++) put([8, 12, 15, 10, 6, 14][i], s * (1.1 + i * 0.52), 3.72, 0.58, 0.34);
    }
    beds.push({ tile: 1, x: -3.1, y: floor.base + floor.h * 5 - 0.2, z: 2.95, w: 1.15, h: 1.5, yaw: 0, tint: 0xbfd09a });
    for (let i = 0; i < (high ? 150 : 60); i++) { const x = (i % 2 ? 1 : -1) * (6.6 + hash(i, 21) * 27), z = 7 - hash(i, 22) * 26, w = 0.9 + hash(i, 23) * 1.2; put([8, 12, 14, 15, 11, 7, 5, 13][i % 8], x, z, w, w * 0.72); }
    const g = new T.Group(); scene.add(g); const grown = own(plantBeds(g, beds, map, high)); ticks.push(t => grown.tick(t));
  });

  if (high) {
    const tufts: Tuft[] = [];
    for (let i = 0; i < 1500; i++) { const x = (hash(i, 31) - 0.5) * 62, z = 11 - hash(i, 32) * 26; if (Math.hypot(x, (z - 1.2) * 1.18) < 8.2 || (z > 3 && Math.abs(x) < 4.4)) continue; tufts.push({ x, y: lie(x, z), z, dx: 0, dz: 0, height: 2.4 + hash(i, 33) * 2, tint: i % 4 ? 0x64712f : 0x9a8748, kind: i % 5 ? 'bank' : 'dry' }); }
    const grass = own(meadow(scene, tufts, false, 90)); ticks.push((t, eye) => grass.tick(t, eye));
  }

  // The rock scan is over a megabyte, so phones get woods on the skyline instead.
  if (high) use(outcropMap(), map => {
    const rock = own(stoneFinish(map)), snow = own(stoneFinish(map, true)), ridge = own(reliefMesh('ridge')), boulder = own(reliefMesh('boulder'));
    const stamp = (g: T.BufferGeometry, m: T.Material, at: T.Matrix4[], shade: boolean) => { const o = own(new T.InstancedMesh(g, m, at.length)); at.forEach((a, i) => o.setMatrixAt(i, a)); o.castShadow = o.receiveShadow = shade; o.frustumCulled = false; scene.add(o); };
    const pose = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, tip = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(tip * 0.62, yaw, tip * 0.8, 'YZX')), new T.Vector3(w, h, d));
    stamp(ridge, snow, Array.from({ length: 19 }, (_, i) => { const k = 17 + hash(i, 6) * 13; return pose(-99 + i * 11, -1, -64 - hash(i, 7) * 18, k * 1.25, k, k * 1.1, i * 1.9, 0.8 + 0.4 * hash(i, 5)); }), false);
    stamp(boulder, rock, Array.from({ length: 22 }, (_, i) => { const s = 0.5 + hash(i, 41) * 1.5, x = (i % 2 ? 1 : -1) * (6.8 + hash(i, 42) * 20), z = 6 - hash(i, 43) * 18; return pose(x, lie(x, z) + s * 0.14, z, s * 1.3, s * 0.8, s, i * 2.4); }), true);
    plain.hills.visible = false;
  });

  const verd = new T.Color('#4dff9a'), witch = (i: number, t: number) => ss(t - green[i], 0, 0.25) * (1 - ss(t - green[i], 5, 7));
  if (high) use(Promise.all([import('../campaign/props.js').then(m => m.loadProps(['ford'])), ...['fire', 'smoke'].map(k => picture(`/campaign/cinema/${k}.webp`, false, false))]).then(([props, fire, smoke]) => ({ props: props as Record<string, T.Object3D>, fire: fire as T.Texture | null, smoke: smoke as T.Texture | null })), ({ props, fire, smoke }) => {
    /** Stands a prop on the ground at a height in metres, whatever units it was made in. */
    const stand = (key: string, x: number, z: number, tall: number, yaw: number) => {
      const from = props[key]; if (!from) return; const inner = from.clone(), box = new T.Box3().setFromObject(inner), k = tall / (box.max.y - box.min.y), mid = box.getCenter(new T.Vector3()), o = new T.Group();
      inner.position.sub(new T.Vector3(mid.x, box.min.y, mid.z)); o.add(inner); o.scale.setScalar(k); o.position.set(x, lie(x, z), z); o.rotation.y = yaw; scene.add(o); return o;
    };
    for (const o of Object.values(props)) o.traverse(n => { const m = n as T.Mesh; if (m.isMesh) { own(m.geometry); for (const x of [m.material].flat()) own(x); } });
    const tent = stand('tent', -11.5, -1.5, 3, 0.7); if (tent) hush.push(tent); stand('kettle', -8.8, 2.4, 1.2, 0.4); stand('bundle', 6.1, 2.2, 0.7, 0.5); stand('bundle', 6.8, 2.7, 0.62, 2.1); stand('lantern', 5.4, 3.3, 0.55, 0.3);
    const quad = own(new T.PlaneGeometry(1, 1, 3, 6)), puffs: { m: T.ShaderMaterial; phase: number; rate: number; o: T.Mesh; h: number }[] = [];
    const burn = (sheet: T.Texture, flame: boolean, x: number, y: number, z: number, w: number, h: number, phase: number) => {
      own(sheet); sheet.generateMipmaps = false; sheet.minFilter = T.LinearFilter;
      const u = Object.fromEntries(Object.entries({ sheet, a: 0, b: 0, blend: 0, wind: 0.4, time: 0, phase, rise: 0 }).map(([k, value]) => [k, { value }])), m = own(volumeMaterial(u, flame, true)), o = new T.Mesh(quad, m);
      o.position.set(x, y, z); o.scale.set(w, h, 1); o.renderOrder = flame ? 12 : 15; scene.add(o); puffs.push({ m, phase, rate: flame ? 24 : 9, o, h }); return m;
    };
    const lamps = [-1, 1].map(s => {
      stand('brazier', s * 5.5, 4.4, 1.35, s); if (fire) {
        const m = burn(fire, true, s * 5.5, 1.75, 4.4, 1, 1.25, s * 20 + 30); m.uniforms.witch = { value: 0 };
        m.fragmentShader = 'uniform float witch;\n' + m.fragmentShader.replace(/}\s*$/, 'gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.05,.85,.3)*min(gl_FragColor.r,1.3)+vec3(.45,.1,.3)*min(gl_FragColor.g,.9),witch);}');
      }
      const l = new T.PointLight('#ff8a3a', 0, 13, 1.7); l.position.set(s * 5.3, 1.9, 4.9); scene.add(l); return l;
    });
    if (smoke) burn(smoke, false, 3.9, floor.base + floor.h * 2 + 3.7, 0.8, 1.9, 2.3, 3);
    ticks.push(t => {
      lamps.forEach((l, i) => { const hot = witch(i, t); l.color.set('#ff8a3a').lerp(verd, hot); l.intensity = fire ? 26 + 22 * hot + 5 * Math.sin(t * 9 + i * 3) + 3 * Math.sin(t * 17 + i * 8) : 0; });
      for (const { m, phase, rate, o, h } of puffs) { if (m.uniforms.witch) { const k = m.uniforms.witch.value = witch(phase < 20 ? 0 : 1, t); o.scale.y = h * (1 + 0.9 * k); o.position.y = 1.75 + 0.5 * k; } const f = (t * rate + phase * 5) % 88, u = m.uniforms; u.time.value = t; u.a.value = f + 8; u.b.value = Math.max(0, f - 80); u.blend.value = ss(f, 80, 88); }
    });
  });

  // night: the sun goes, the lanterns do the work, and fireflies come out of the grass
  const suns = scene.children.filter(o => (o as T.Light).isLight && !(o as T.PointLight).isPointLight).map(o => { const l = o as T.Light; return { l, was: l.intensity, tone: l.color.clone() }; }), haze = scene.fog!.color.clone(), dusk = haze.clone(), deep = new T.Color('#141c33'), moon = new T.Color('#8ea8ff');
  const motes = new T.Points(own(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(new Float32Array(180), 3))), own(new T.PointsMaterial({ color: '#d8ff7a', size: 0.34, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, fog: false }))); motes.frustumCulled = false; motes.visible = false; scene.add(motes);
  let now = 0, still = 0;
  return {
    tick: (t, eye) => {
      now = t; clock.value = t; const real = performance.now() / 1000, dt = last ? Math.min(0.3, real - last) : 0; last = real; dark += T.MathUtils.clamp(want - dark, -dt / 2.5, dt / 2.5); night.value = dark;
      if (dark !== still) { still = dark; for (const { l, was, tone } of suns) { l.intensity = was * (1 - 0.72 * dark); l.color.copy(tone).lerp(moon, dark); } scene.fog!.color.copy(haze.copy(dusk).lerp(deep, dark)); }
      motes.visible = dark > 0.3; if (motes.visible) { const p = motes.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = (i % 2 ? 1 : -1) * (4.6 + hash(i, 51) * 13) + Math.sin(t * 0.4 + i) * 0.8, z = 5 - hash(i, 52) * 9 + Math.cos(t * 0.33 + i * 2) * 0.8; p.setXYZ(i, x, lie(x, z) + 0.5 + hash(i, 53) * 2 + Math.sin(t * 0.9 + i * 3) * 0.3, z); } p.needsUpdate = true; (motes.material as T.PointsMaterial).opacity = (dark - 0.3) * (0.95 + 0.3 * Math.sin(t * 2.1)); }
      for (const o of hush) { const s = t - snore; o.rotation.z = s < 2.4 ? Math.sin(s * 13) * 0.035 * (1 - s / 2.4) : 0; }
      for (const f of ticks) f(t, eye);
    },
    night: on => { want = on ? 1 : 0; }, dark: () => dark,
    secrets: say => high ? [
      ...[-1, 1].map((s, i): Secret => [s * 5.5, 1.2, 4.4, 1.7, 2.5, 1.7, () => { green[i] = now; if (now - green[1 - i] < 5) say('Both fires burn green. The raiders think twice.'); }]),
      [-11.5, 1.5, -1.5, 6, 3, 4, () => { snore = now; say(dark > 0.5 ? 'The night watch is asleep in there.' : 'A voice from the tent: five more minutes.'); }],
    ] : [],
    dispose: () => { live = false; for (const x of junk) x.dispose(); },
  };
}
