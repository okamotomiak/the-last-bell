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

export function dress(scene: T.Scene, plain: Plain, blocks: Block[], floor: { base: number; h: number }, high: boolean) {
  const junk: { dispose(): void }[] = [], ticks: ((t: number, eye: T.Vector3) => void)[] = []; let live = true;
  const own = <X extends { dispose(): void }>(x: X) => { junk.push(x); return x; };
  const show = (g: T.BufferGeometry, m: T.Material | T.Material[], shade = true) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = shade; scene.add(o); own(g); for (const x of [m].flat()) own(x); return o; };
  const use = <X>(from: Promise<X | null>, then: (x: X) => void) => void from.then(x => { if (x && live) then(x); });

  use(picture('/ui/dusk.webp', false, false), map => {
    own(map); map.wrapS = T.MirroredRepeatWrapping;
    const m = new T.ShaderMaterial({ depthWrite: false, uniforms: { map: { value: map } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;uniform sampler2D map;void main(){
        float l=dot(texture2D(map,vec2(v.x*2.+.5,v.y)).rgb,vec3(.3,.6,.1)),h=smoothstep(.0,.72,v.y);
        vec3 lo=mix(vec3(.60,.40,.38),vec3(.12,.16,.29),h),hi=mix(vec3(1.,.71,.47),vec3(.56,.50,.62),h);
        gl_FragColor=vec4(mix(lo,hi,smoothstep(.13,.86,l)),1.);}` });
    const o = show(new T.PlaneGeometry(420, 84).translate(0, 42, 0), m, false); o.position.set(0, 1, -118); o.renderOrder = -10;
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

  if (high) use(Promise.all([import('../campaign/props.js').then(m => m.loadProps(['ford'])), ...['fire', 'smoke'].map(k => picture(`/campaign/cinema/${k}.webp`, false, false))]).then(([props, fire, smoke]) => ({ props: props as Record<string, T.Object3D>, fire: fire as T.Texture | null, smoke: smoke as T.Texture | null })), ({ props, fire, smoke }) => {
    /** Stands a prop on the ground at a height in metres, whatever units it was made in. */
    const stand = (key: string, x: number, z: number, tall: number, yaw: number) => {
      const from = props[key]; if (!from) return; const inner = from.clone(), box = new T.Box3().setFromObject(inner), k = tall / (box.max.y - box.min.y), mid = box.getCenter(new T.Vector3()), o = new T.Group();
      inner.position.sub(new T.Vector3(mid.x, box.min.y, mid.z)); o.add(inner); o.scale.setScalar(k); o.position.set(x, lie(x, z), z); o.rotation.y = yaw; scene.add(o);
    };
    for (const o of Object.values(props)) o.traverse(n => { const m = n as T.Mesh; if (m.isMesh) { own(m.geometry); for (const x of [m.material].flat()) own(x); } });
    stand('tent', -11.5, -1.5, 3, 0.7); stand('kettle', -8.8, 2.4, 1.2, 0.4); stand('bundle', 6.1, 2.2, 0.7, 0.5); stand('bundle', 6.8, 2.7, 0.62, 2.1); stand('lantern', 5.4, 3.3, 0.55, 0.3);
    const quad = own(new T.PlaneGeometry(1, 1, 3, 6)), puffs: { m: T.ShaderMaterial; phase: number; rate: number }[] = [];
    const burn = (sheet: T.Texture, flame: boolean, x: number, y: number, z: number, w: number, h: number, phase: number) => {
      own(sheet); sheet.generateMipmaps = false; sheet.minFilter = T.LinearFilter;
      const u = Object.fromEntries(Object.entries({ sheet, a: 0, b: 0, blend: 0, wind: 0.4, time: 0, phase, rise: 0 }).map(([k, value]) => [k, { value }])), m = own(volumeMaterial(u, flame, true)), o = new T.Mesh(quad, m);
      o.position.set(x, y, z); o.scale.set(w, h, 1); o.renderOrder = flame ? 12 : 15; scene.add(o); puffs.push({ m, phase, rate: flame ? 24 : 9 });
    };
    const lamps = [-1, 1].map(s => {
      stand('brazier', s * 5.5, 4.4, 1.35, s); if (fire) burn(fire, true, s * 5.5, 1.75, 4.4, 1, 1.25, s * 20 + 30);
      const l = new T.PointLight('#ff8a3a', 0, 13, 1.7); l.position.set(s * 5.3, 1.9, 4.9); scene.add(l); return l;
    });
    if (smoke) burn(smoke, false, 3.9, floor.base + floor.h * 2 + 3.7, 0.8, 1.9, 2.3, 3);
    ticks.push(t => {
      lamps.forEach((l, i) => { l.intensity = fire ? 26 + 5 * Math.sin(t * 9 + i * 3) + 3 * Math.sin(t * 17 + i * 8) : 0; });
      for (const { m, phase, rate } of puffs) { const f = (t * rate + phase * 5) % 88, u = m.uniforms; u.time.value = t; u.a.value = f + 8; u.b.value = Math.max(0, f - 80); u.blend.value = ss(f, 80, 88); }
    });
  });

  return {
    tick: (t: number, eye: T.Vector3) => { for (const f of ticks) f(t, eye); },
    dispose: () => { live = false; for (const x of junk) x.dispose(); },
  };
}
