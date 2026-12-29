import { filmStones } from './stoneKit.js';
import { valleyStones, millContact } from './stonePlaces.js';
import { GroundContacts, outcropMap, reliefMesh, stoneFinish } from './outcrops.ts';
import { waterMesh } from '../view/water.ts';
import { atlasGrove, flyway } from './atlas.ts';
import { woodland } from './woodland.ts';
import { meadow } from './meadow.ts';
import { pasture } from './pasture.js';
import { canopyMap, cliffMap, foliageMap, snowMap, turfMap } from './foliage.ts';
import { lateProps, loadProps, countryside, skiff, millWheel } from './props.js';
import { loadLeads, roadCast } from './leads.js';
import { visitors } from './laterScenes.js';
import { hall } from './hall.js';
import * as T from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ACT, story } from '../../sim/campaign.ts';
import { places, V, C, clamp, lerp, ss, rng, noise, road, ford, waterWidth, creek, rift, heights, landscape } from './land.js';
const { sin, cos, PI, abs, hypot, sqrt, floor, min, max } = Math,
  TAU = PI * 2;
const kit = {},
  cast = {},
  actors = ['warg', 'troll', 'captain', 'villager', 'archer', 'orc'],
  loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const ticks = { value: 0 };
let surface;
const make = (geometry, color) => new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: 0.94 }));
export const custom = {
  beam: new T.BoxGeometry(1, 1, 1),
  rod: new T.CylinderGeometry(0.5, 0.5, 1, 9),
  disc: new T.CylinderGeometry(0.5, 0.5, 1, 18),
  leaf: new T.IcosahedronGeometry(0.5, 0),
};
for (const [key, geo] of Object.entries(custom)) kit[key] = make(geo, 0xffffff);
function calmArms(part) {
  let g = part.geometry,
    m = part.userData.inverseBind.map((a) => new T.Matrix4().fromArray(a).invert());
  const { position: p, _bones: ids, _blend: w } = g.attributes;
  const v = V(),
    q = V(),
    target = V();
  for (let side of [-1, 1]) {
    const i = side < 0 ? 2 : 6,
      origin = V().setFromMatrixPosition(m[i]),
      elbow = V().setFromMatrixPosition(m[i + 1]);
    const orient = new T.Quaternion().setFromUnitVectors(elbow.sub(origin).normalize(), V(side * 0.24, -0.91, 0.11).normalize());
    for (let k = 0; k < p.count; k++) {
      let f = 0;
      for (let j = 0; j < 4; j++) {
        let id = ids.getComponent(k, j);
        if (id === i || id === i + 1 || id === (side < 0 ? 10 : 11) || id === (side < 0 ? 12 : 13)) f += w.getComponent(k, j);
      }
      if (f < 0.001) continue;
      v.fromBufferAttribute(p, k);
      q.copy(v).sub(origin).applyQuaternion(orient).add(origin);
      target.lerpVectors(v, q, f);
      p.setXYZ(k, target.x, target.y, target.z);
    }
  }
  // Slivers in the light models have no direction of their own. Keep the one they came with.
  const before = g.attributes.normal.clone();
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let k = 0; k < n.count; k++)
    if (!(v.fromBufferAttribute(n, k).lengthSq() > 0.01)) n.setXYZ(k, before.getX(k), before.getY(k), before.getZ(k));
  g.computeBoundingSphere();
}
// Keep the unposed meshes apart from the flattened miniatures on the map.
export function playerModels(){ return cast; }
let loading;
export function prepare() {
  if (!loading)
    loading = loadMapModels().catch((err) => {
      loading = null;
      throw err;
    });
  return loading;
}
const pendingCast = new Map();
export async function dress(stop) {
  if (stop < 6) return;
  const actors = (roadCast[stop] ?? []).map((name) => {
    if (cast[name]) return;
    if (!pendingCast.has(name)) {
      pendingCast.set(name, loadLeads(loader, [name])
        .then((ready) => Object.assign(cast, ready))
        .finally(() => pendingCast.delete(name)));
    }
    return pendingCast.get(name);
  });
  const [, extra] = await Promise.all([prepare(), stop >= 7 ? lateProps() : null, visitors(stop, cast), ...actors]);
  if (extra) Object.assign(kit.props, extra);
}
async function loadMapModels() {
  const data = Object.fromEntries(actors.map((key) => [key, '/actors/' + key + '.glb']));
  data['field-kit'] = '/campaign/edrun.glb';
  data.sheet = '/field-colors.jpg';
  const get = async (name) => {
    const url = data[name] ?? '/actors/' + name + '.glb';
    const file = await fetch(url);
    if (!file.ok) throw Error('Missing ' + name);
    const raw = await file.arrayBuffer();
    const gltf = await loader.parseAsync(raw, '');
    for (const m of gltf.scene.children) {
      if (name !== 'field-kit' && !['troll', 'warg'].includes(name)) {
        cast[name]=m.clone();
        if(actors.includes(name)){m.geometry=m.geometry.clone();calmArms(m)}
      }
      m.material.map.anisotropy = 4;
      m.material.roughness = 0.94;
      m.material.metalness = 0;
      if (m.name.startsWith('land_') || m.name.startsWith('castle_')) m.material.side = T.DoubleSide;
      if (['land_flag', 'land_raider'].includes(m.name)) {
        m.material.onBeforeCompile = (s) => {
          s.uniforms.ticks = ticks;
          s.vertexShader =
            'uniform float ticks;\n' +
            s.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\ntransformed.z+=.119*position.x*sin(ticks*2.6-position.x*7.+instanceMatrix[3].x); transformed.y+=.04*position.x*cos(ticks*3.-position.x*7.);',
            );
        };
      }
      kit[m.name] = m;
    }
  };
  await Promise.all([
    get('field-kit'),
    filmStones(loader).then(parts => { kit.filmStones = parts; }),
    outcropMap().then(map => { kit.outcrops = map; }),
    turfMap().then((map) => { kit.turf = map; }),
    cliffMap().then((map) => { kit.cliff = map; }),
    snowMap().then((map) => { kit.snow = map; }),
    canopyMap().then((map) => { kit.canopy = map; }),
    foliageMap().then((map) => { kit.verges = map; }),
    loadProps().then((props) => { kit.props = props; }),
    // The pack is independent of the map and cast. A missing or older
    // export keeps the original table on screen for the whole sequence.
    loader.loadAsync('/campaign/tableware.glb').then(({ scene }) => {
      kit.tableware = scene;
    }).catch(() => {}),
    ...actors.map(get),
    ...['goodwife', 'footman', 'guard', 'zombie'].map((name) => get(name).catch(() => {})),
    loadLeads(loader).then(async (leads) => {
      Object.assign(cast, leads);
      // All other fallback models are already needed by extras or the map.
      const backups = { Varen: 'ladder', Aldwyn: 'axeman' };
      await Promise.all(Object.entries(backups).filter(([role]) => !leads[role]).map(([, name]) => get(name).catch(() => {})));
    }),
    new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 512 * 12;
        const ctx = c.getContext('2d');
        ctx.drawImage(im, 0, 0);
        surface = new T.DataArrayTexture(new Uint8Array(ctx.getImageData(0, 0, 512, 512 * 12).data.buffer), 512, 512, 12);
        const woodImg = document.createElement('canvas');
        woodImg.width = woodImg.height = 512;
        woodImg.getContext('2d').drawImage(im, 0, 0, 512, 512, 0, 0, 512, 512);
        const lumber = new T.CanvasTexture(woodImg);
        lumber.wrapS = lumber.wrapT = T.RepeatWrapping;
        for (let key of ['beam', 'rod']) {
          kit[key].material.map = lumber;
          kit[key].material.color.setScalar(2.23);
        }
        surface.wrapS = surface.wrapT = T.RepeatWrapping;
        surface.generateMipmaps = true;
        surface.minFilter = T.LinearMipmapLinearFilter;
        surface.magFilter = T.LinearFilter;
        surface.needsUpdate = true;
        resolve();
      };
      im.onerror = reject;
      im.src = data.sheet;
    }),
  ]);
  if (kit.filmStones && !kit.outcrops) throw Error('Missing contact atlas in stone master');
}
// Keep the ground's exact diagonal and sample points at every bank. Compact
// the wet triangles instead of submitting the entire 513 by 513 terrain grid.
function water(hm, quality, stones) {
  const size = Math.sqrt(hm.values.length), step = 208 / (size - 1);
  const remap = new Int32Array(hm.values.length).fill(-1);
  const positions = [], depths = [], channels = [], indices = [];
  const tiles = new Map();
  const point = new T.Vector3();
  function vertex(i) {
    if (remap[i] >= 0) return remap[i];
    const x = (i % size) * step - 104, z = floor(i / size) * step - 104;
    // A world-sized bounding sphere would also reflect every dry close-up.
    const tile = floor(i % size / 16) + floor(floor(i / size) / 16) * 64;
    if (!tiles.has(tile)) tiles.set(tile, new T.Box3());
    tiles.get(tile).expandByPoint(point.set(x, 0, z));
    const channel = clamp((abs(z - ford(x)) - waterWidth(x)) * .7);
    const axis = z > ford(x) ? creek(z) : rift(z);
    // Thin surface disturbance where the current meets the wheel, bridge
    // abutments, ford stones and hull. No animation of the moored boat.
    let contact = min(
      kit.props.boat ? hypot((x - skiff.x) / 1.18, (z - skiff.z) / .57) : Infinity,
      hypot((x - millWheel.x) / .60, (z - millWheel.z) / .9),
      hypot((abs(x+22)-2.85)/.62,(z-15)/1.2),
    );
    if (abs(x+35) < 1.6 && abs(z-ford(-35)) < 3.3) {
      for (const stone of stones) contact = min(contact, hypot(x-stone.x, z-stone.z)/.38);
    }
    if (kit.outcrops) contact = millContact(x,z,contact);
    channels.push(channel, x - axis, 1 - ss(.4,1.35,contact));
    positions.push(x,-z,0);
    depths.push(-hm.values[i]);
    return (remap[i] = depths.length - 1);
  }
  function triangle(a,b,c) {
    if (min(hm.values[a],hm.values[b],hm.values[c]) < .03)
      indices.push(vertex(a),vertex(b),vertex(c));
  }
  for (let j=0; j<size-1; j++) for (let i=0; i<size-1; i++) {
    const a = j*size+i;
    triangle(a,a+size,a+1);
    triangle(a+size,a+size+1,a+1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('bank',new T.Float32BufferAttribute(depths,1));
  geometry.setAttribute('channel',new T.Float32BufferAttribute(channels,3));
  geometry.computeVertexNormals();
  const rivers = waterMesh(geometry,'atlas',{
    mid: '#a1bccb', low: '#f2dabb', light: '#ffebc7', power: 2.85, sun: [-41,51,33],
  }, quality, ticks);
  const bounds = [...tiles.values()].map(box => box.expandByScalar(step));
  const frustum = new T.Frustum(), matrix = new T.Matrix4();
  const wet = box => frustum.intersectsBox(box);
  rivers.cull = camera => {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    rivers.mesh.visible = bounds.some(wet);
  };
  return rivers;
}
function sky() {
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 ray;void main(){vec3 d=normalize(ray);float f=smoothstep(-.10,.27,d.y); vec3 sun=normalize(vec3(-.7,.34,.2));float k=max(0.,dot(d,sun));vec3 shade=mix(vec3(.91,.778,.556),vec3(.133,.331,.591),f)+vec3(1.,.79,.5)*(.52*pow(k,8.)+1.4*pow(k,480.));gl_FragColor=vec4(shade,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(245, 32, 18), mat);
  sky.renderOrder = -10;
  return sky;
}
export const feast = (high = true) => hall(kit, high);
export function world(low, wins = 0, quality = low ? 'low' : 'high') {
  const scene = new T.Scene(),
    random = rng(47281),
    hm = heights(),
    groundDetail = {value:0},
    atlas = { value: 0 },
    ground = landscape(hm, surface, groundDetail, kit.turf, atlas, ticks);
  const h = hm.h,
    B = {},
    marks = [],
    contacts = new GroundContacts(128, low ? 512 : 1024),
    minerals = new Map(),
    cropRows = [],
    burned = [],
    wheels = [],
    cursor = new T.Object3D();
  const sun = new T.DirectionalLight('#ffebc7', 2.85);
  scene.background = new T.Color('#f2dabb');
  scene.fog = new T.FogExp2('#b3c7ce', 0.0078);
  sun.position.set(-41, 51, 31);
  sun.target.position.set(0, 0, -2);
  sun.castShadow = true;
  const extent = 54;
  Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: 172 });
  sun.shadow.camera.updateProjectionMatrix();
  const resolution = low ? 1024 : 2048;
  sun.shadow.mapSize.set(resolution, resolution);
  sun.shadow.bias = -0.00021;
  sun.shadow.normalBias = 0.039;
  sun.shadow.radius = 2.0;
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  const vault = sky(), fordStones = [];
  scene.add(vault, sun, sun.target, new T.HemisphereLight(0xd8e8ff, 0x92897c, 1.53), ground);
  let tracking = false;
  const pursuit = new T.Group();
  scene.add(pursuit);
  function put(key, x, y, z, sx, sy = sx, sz = sx, rot = 0, color = 0xffffff, tilt = 0, pitch = 0) {
    if (!kit[key]) throw Error(key);
    cursor.position.set(x, y, z);
    cursor.rotation.set(pitch, rot, tilt, 'YXZ');
    cursor.scale.set(sx, sy, sz);
    cursor.updateMatrix();
    (B[key] ??= []).push([cursor.matrix.clone(), C(color), tracking]);
  }
  function outcrop(kind, x, y, z, w, height, d, rot) {
    if (!kit.outcrops) return put('land_rock', x, y, z, w, height, d, rot);
    if (!minerals.has(kind))
      minerals.set(kind, {
        geometry: reliefMesh(kind, true),
        material: stoneFinish(kit.outcrops),
      });
    cursor.rotation.set(0, rot, 0);
    cursor.scale.set(w, height, d);
    cursor.position.set(x, y, z);
    cursor.updateMatrix();
    (B[kind] ??= []).push([cursor.matrix.clone(), C(y > 10 ? 0xebe8e1 : 0xffffff), false]);
    contacts.stamp(x, z, w * 0.88, d * 0.85, rot, 0.44);
  }
  const stone = (x, y, z, w, d, l, r = 0, t = 0xffffff) => put('body_crenel', x, y, z, w, d, l, r, t);
  const wood = (x, y, z, w, d, l, r = 0, c = 0x67422b, t = 0, p = 0) => put('beam', x, y, z, w, d, l, r, c, t, p);
  const base = (x, z, s = 1) => marks.push([x, z, s]);
  const flags = (x, y, z, w, red = false) => {
    put('rod', x, y + 1.08 * w, z, 0.057 * w, 2.18 * w, 0.057 * w, 0, 0x523a26);
    put(red ? 'land_raider' : 'land_flag', x, y + 1.8 * w, z, 1.21 * w, 1.12 * w, w, -0.22, 0xffffff);
    put('leaf', x, y + 2.2 * w, z, 0.12 * w, 0.18 * w, 0.12 * w, 0, 0xd8a347);
  };
  const actor = (key, x, y, z, w, angle = 0) => {
    put(key, x, y - 0.008, z, w, w, w, angle);
    base(x, z, w * 0.41);
  };
  function home(x, z, w, rot = 0, key = 'town_house', floorHeight = h(x, z)) {
    if (key === 'castle_house') put(key, x, floorHeight + 0.87 * w, z, 1.97 * w, 1.87 * w, 1.78 * w, rot);
    else put(key, x, floorHeight - 0.055 * w, z, 0.68 * w, 0.68 * w, 0.68 * w, rot);
    stone(x, floorHeight - 0.29 * w, z, 1.61 * w, 0.57 * w, 1.31 * w, rot, 0xb3a897);
    base(x, z, 1.55 * w);
  }
  function tower(x, y, z, r, height, cap = true) {
    const levels = Math.ceil(height / 0.39),
      rows = 10,
      d = height / levels;
    put('disc', x, y + height * 0.46, z, 1.88 * r, height * 1.068, 1.88 * r, 0, 0x817761);
    for (let j = 0; j < levels; j++) {
      for (let k = 0; k < rows; k++) {
        const a = (TAU * (k + 0.5 * (j % 2))) / rows;
        put(
          'body_ringStone',
          x + 0.86 * r * sin(a),
          y + (j + 0.5) * d,
          z + 0.86 * r * cos(a),
          0.68 * r,
          d * 0.99,
          0.32 * r,
          a,
          (j + k) % 5 === 0 ? 0xc6bdab : 0xf6eada,
        );
      }
    }
    put('disc', x, y + height, z, 2.2 * r, 0.16, 2.2 * r, 0, 0x9b907b);
    if (cap) {
      put('castle_roof', x, y + height + r * 0.98, z, 2.48 * r, 2.1 * r, 2.48 * r);
    } else
      for (let k = 0; k < 10; k++) {
        let a = (TAU * k) / 10;
        stone(x + 0.91 * r * sin(a), y + height + 0.21, z + 0.91 * r * cos(a), 0.34, 0.35, 0.28, a);
      }
    for (let i = 0; i < 4; i++)
      wood(
        x + 1.01 * r * sin((i * PI) / 2),
        y + height * 0.68,
        z + 1.01 * r * cos((i * PI) / 2),
        0.095,
        0.48,
        0.07,
        (PI * i) / 2,
        0x251d12,
      );
    base(x, z, 1.5 * r);
  }
  function wall(x, z, x2, z2, y, H, cols) {
    const d = hypot(x2 - x, z2 - z),
      a = Math.atan2(z2 - z, x2 - x),
      at = (s, depth = 0) => [lerp(x, x2, s / d) - sin(a) * depth, lerp(z, z2, s / d) + cos(a) * depth];
    const [xx, zz] = at(d / 2);
    wood(xx, y + H * 0.42, zz, d, H * 1.11, 0.64, -a, 0x80766b);
    let rows = Math.ceil(H / 0.39);
    for (let i = 0; i < rows; i++) {
      let l = 0;
      while (l < d - 0.01) {
        const len = min(d - l, l === 0 && i % 2 ? 0.44 : 0.81 + sin(2 * i + 5 * l) * 0.17),
          [u, v] = at(l + len / 2);
        put(
          'body_ashlar',
          u,
          y + ((i + 0.5) * H) / rows,
          v,
          len + 0.022,
          H / rows + 0.008,
          0.71,
          -a,
          (i + floor(3 * l)) % 3 ? 0xf4dfc6 : 0xe6d5bb,
        );
        l += len;
      }
    }
    for (let l = 0.28; l < d; l += 0.87) {
      let [u, v] = at(l);
      stone(u, y + H + 0.165, v, 0.44, 0.38, 0.55, -a);
    }
  }
  function gate(x, z, y, royal) {
    put('castle_arch', x, y + 1.54, z, 3.1, 3.14, 1.17);
    put('body_gate', x, y + 1.01, z, 0.94, 1.04, 1.32);
    wood(x, y + 1.04, z, 1.87, 2.19, 0.055, 0, 0x342719);
    for (let k of [-1, 0, 1]) stone(x + k * 0.98, y + 3.21, z, 0.39, 0.34, 0.67);
    flags(x - 0.79, y + 3.2, z, 0.65, royal);
    base(x, z, 2);
  }
  function bell(x, z, y, w = 1) {
    for (let i of [-1, 1]) {
      wood(x + 0.85 * i * w, y + 1.18 * w, z, 0.19 * w, 2.36 * w, 0.22 * w);
      stone(x + 0.85 * i * w, y + 0.16 * w, z, 0.38 * w, 0.3 * w, 0.38 * w);
      wood(x + i * w * 0.715, y + w * 2.04, z, 0.094 * w, 0.446 * w, 0.13 * w, 0, 0x563a21, i * 0.72);
      put('rod', x + i * 0.594 * w, y + w * 1.269, z + 0.064 * w, 0.034 * w, 2.09 * w, 0.034 * w, 0, 0xc89957);
      put('rod', x + i * 0.594 * w, y + w * 0.35, z + 0.064 * w, 0.058 * w, 0.17 * w, 0.058 * w, 0, 0x7b4630);
      put('live_pulley', x + i * 0.594 * w, y + w * 2.27, z + 0.064 * w, 0.84 * w, 0.84 * w, 0.84 * w, PI / 2);
    }
    wood(x, y + 2.34 * w, z, 2.24 * w, 0.23 * w, 0.26 * w);
    wood(x, y + 2.18 * w, z, 0.25 * w, 0.16 * w, 0.21 * w);
    put('body_bell', x, y + w * 1.66, z, 1.47 * w, 1.47 * w, 1.47 * w);
    put('body_clapper', x, y + w * 1.32, z, w, w, w);
    base(x, z, 1.25 * w);
  }
  function wagon(x, z, y, angle) {
    const c = cos(angle),
      sn = sin(angle);
    const local = (dx, dy, dz) => [x + c * dx + sn * dz, y + dy, z + c * dz - sn * dx];
    for (let i of [-1, 1]) {
      put('engine_ramWheels', ...local(i * 0.54, 0.35, 0.08), 0.93, 0.93, 0.93, angle);
      wood(...local(i * 0.36, 0.38, 0.62), 0.078, 0.083, 2.91, angle, 0xa47750);
      for (let j of [0, 1]) wood(...local(i * 0.43, 0.59 + 0.19 * j, 0.01), 0.069, 0.168, 1.36, angle, 0x97683e);
    }
    wood(...local(0, 0.43, 0), 0.89, 0.136, 1.34, angle);
    wood(...local(0, 0.69, -0.64), 0.86, 0.38, 0.09, angle);
    put('live_crate', ...local(-0.13, 0.496, -0.3), 1.09, 1.06, 1.06, angle);
    put('live_coil', ...local(-0.13, 0.94, -0.31), 1.04);
    put('live_barrel', ...local(0.1, 0.49, 0.26), 0.9);
    base(x, z, 1);
  }
  function capital() {
    const y = 3.1;
    wall(-8.05, 21, -6.38, 21, y, 2.51);
    wall(-3.64, 21, 3.64, 21, y, 2.51);
    wall(6.38, 21, 8.05, 21, y, 2.51);
    wall(-8, 21, -8, 10, y, 2.42);
    wall(8, 10, 8, 21, y, 2.42);
    wall(-8, 10, 8, 10, y, 2.6);
    for (let i of [-1, 1]) {
      gate(5 * i, 21, y, i > 0);
      tower(i * 8, y, 21, 1.05, 3.75, true);
      tower(i * 8, y, 10, 1, 4.1, true);
      tower(i * 2.95, y, 21, 0.84, 3.23, false);
      tower(i * 8, y, 15, 0.91, 3, false);
      for (let k = 0; k < 3; k++)
        home(i * 5.61, 11.96 + k * 2.56, 1.03, -i * 0.5 * PI, k === 1 ? 'town_store' : 'castle_house', y);
      for (let k = 0; k < 2; k++) home(i * (2.51 + k * 1.87), 12.6, 1.03, 0, 'town_house', y);
      base(4 * i, 19, 1.6);
    }
    for (let i of [-1, 1]) {
      tower(i * 2.04, y, 14.15, 0.84, 4.62, true);
      flags(i * 2.04, y + 6.2, 14.15, 0.58, i > 0);
    }
    stone(0, y + 1.6, 13.74, 3.94, 3.4, 3.47);
    for (let k = 0; k < 7; k++)
      for (let j = 0; j < 5; j++) put('body_ashlar', (j - 2) * 0.75, y + 0.27 + k * 0.45, 15.42, 0.769, 0.47, 0.26, 0, 0xdac5ad);
    put('castle_portal', 0, y + 0.98, 15.51, 1.23, 1.95, 0.36);
    put('castle_spire', 0, y + 5.85, 13.52, 3.64, 5.6, 3.58);
    flags(0, y + 8.6, 13.52, 1.07);
    for (let j = 0; j < 3; j++) stone(0, y + 0.07 + j * 0.125, 16.41 - j * 0.27, 1.97 - j * 0.12, 0.17 + j * 0.17, 0.37);
    bell(0.02, 18.01, y + 0.06, 1.03);
    actor('captain', -1.6, y + 0.1, 18.44, 0.85, 0.97);
    actor('archer', 1.46, y + 0.1, 18.46, 0.79, -0.73);
    wood(0.04, 5.49, 20.48, 5.78, 0.18, 0.57);
    for (let x of [-1.91, -0.93, 1.47]) actor('archer', x, 5.6, 20.54, 0.76, 0.14 * sin(x));
    for (let i = 0; i < 3; i++) put('live_crate', 4.02 + 0.57 * i, 3.16, 18.15, 1, 1, 1, i * 0.1);
    put('live_barrel', 4.05, 3.14, 17.56, 1);
    put('live_coil', 3.58, 3.14, 18.47, 1.2);
    wagon(-4.44, 19.06, 3.17, 0);
  }
  capital();
  // Varen's pursuit halts on the near bank of the Greywater.
  if(wins===story.length)flags(1.1,h(1.1,15)+8.6,13.52,1.07,true);
  if (wins && wins<=ACT) {
    tracking = true;
    const [x, z] = [[], [-6.65, 23.9], [-25.27, 15.2], [-32.86, 6.25], [-31, 6.6], [-33.26, ford(-35) + 6.72]][wins];
    flags(x, h(x, z), z, 1.8, true);
    for (const side of [-1, 1]) actor('captain', x + side * 0.59, h(x + side * 0.59, z + 0.3), z + 0.3, 0.72, Math.PI);
    tracking = false;
  }

  // Set both ends of each bridge on the hand-shaped banks.
  function crossing(x, z, y, length, width, archRise) {
    const n = Math.ceil(length / 0.74),
      w = length / n;
    for (let j = 0; j < n; j++) {
      const u = (j + 0.5) * w - length / 2,
        dy = archRise * (1 - sqrt(max(0, 1 - ((2 * u) / length) ** 2)));
      put('body_ashlar', x + u, y - 0.22 - dy / 2, z, w + 0.008, 0.56 + dy, width, 0, 0xe5d6c2);
      for (let i of [-1, 1]) {
        stone(x + u, y + 0.23, z + i * (width - 0.17) * 0.5, w - 0.017, 0.39, 0.24, 0, 0xe4d7bd);
        stone(x + u, y + 0.45, z + i * (width - 0.17) * 0.5, w + 0.005, 0.11, 0.32);
      }
    }
    for (let j = 0; j < 21; j++) {
      const t = ((j + 0.5) * PI) / 21,
        dx = length * 0.5 * cos(t),
        dy = archRise * (1 - sin(t));
      for (let side of [1, -1])
        put(
          'body_great',
          x + dx,
          y - 0.42 - dy,
          z + width * 0.5 * side,
          0.156 * hypot(length * 0.5 * sin(t), archRise * cos(t)),
          0.46,
          0.15,
          0,
          0xcdc6af,
          Math.atan2(-archRise * cos(t), length * 0.5 * sin(t)),
        );
    }
  }
  crossing(-22, 15, 2.31, 6.15, 1.88, 1.81);
  // Mill race and wheel
  const mill = new T.Group();
  function piece(geometry, x, y, z, a, c) {
    const m = make(geometry, c);
    m.position.set(x, y, z);
    m.rotation.z = a;
    m.castShadow = true;
    m.receiveShadow = true;
    mill.add(m);
  }
  if (!kit.props.mill) {
    for (const j of [-1, 1]) piece(new T.TorusGeometry(1.36, 0.081, 6, 32), 0, 0, j * 0.26, 0, 0x644126);
    for (let i = 0; i < 16; i++) {
      const t = (i * TAU) / 16;
      piece(new T.BoxGeometry(0.13, 0.36, 0.7), 1.32 * cos(t), 1.32 * sin(t), 0, t, 0x96633c);
      if (i % 2 === 0) piece(new T.BoxGeometry(1.34, 0.095, 0.43), 0.66 * cos(t), 0.66 * sin(t), 0, t, 0x7e502a);
    }
    piece(new T.BoxGeometry(0.36, 0.36, 1.44), 0, 0, 0, 0, 0x483222);
    mill.rotation.y = PI / 2;
    mill.position.set(millWheel.x, 1.38, millWheel.z);
    scene.add(mill);
    wheels.push(mill);
  }
  home(-20.01, 12.28, 1.42, 0.08, 'castle_house', 2.25);
  stone(-20.51, 1.13, 12.28, 2.31, 2.16, 1.86);
  wood(-21.6, 1.37, 12.44, 1.93, 0.21, 0.21);
  for (const [x, z, k, yaw] of [
    [-16, 11, 'town_lumber', 0.26],
    [-14, 14, 'town_study', -0.92],
    [-28.14, 18.56, 'town_house', 1.8],
    [-25.84, 10.53, 'town_store', 0.13],
    [-26.75, 12.74, 'town_house', 0.4],
    [-16.72, 22.04, 'town_house', -0.6],
    [-12.15, 16.8, 'town_healer', -1.4],
  ])
    home(x, z, 1, yaw, k);
  actor('villager', -18.92, 2.26, 14.3, 0.72, -0.58);
  for (const [x, z] of [
    [-29.88, 6.48],
    [-27, 6.79],
    [-34.55, 10],
    [-35.2, 7.15],
    [-33.8, 13.08],
    [-16.36, 8.42],
    [-12.8, 9.66],
    [-13.8, 11.7],
    [-36.55, 13.9],
    [-7.1, 26.3],
    [-8, 29],
    [11, 13.4],
  ]) {
    const y = h(x, z),
      angle = sin(x * 0.86) * 0.32;
    if (abs(h(x + 1.2, z) - y) < 0.31 && abs(h(x, z + 1) - y) < 0.31) {
      // Leave Mardek's burn scar when the column moves on to the ford.
      const ash = wins >= 3 && x < -26;
      put('town_farm', x, y - 0.066, z, 1, ash ? 0.51 : 0.97, 0.84, angle, ash ? 0x483a35 : 0xffffff);
      cropRows.push([x,y,z,angle]);
      if (ash) burned.push([x, y, z]);
      for (let k = 0; k < 5; k++)
        put('rod', x + (k - 2) * 0.73, y + 0.15, z + 1.25 - (k - 2) * 0.73 * sin(angle), 0.052, 0.48, 0.052, 0, 0x704f2a);
      wood(x, y + 0.25, z + 1.25, 2.96, 0.052, 0.052, angle);
    }
  }
  if (!kit.props.team || !kit.props.cart || !kit.props.walk) wagon(-23.31, 15, 2.365, PI / 2);
  if (!kit.props.team) actor('villager', -21.48, 2.365, 15.13, 0.84, 1.8);
  put('live_barrel', -18.87, 2.25, 12.51, 1.12);
  put('live_crate', -19.67, 2.25, 13.71, 0.94);
  if (!kit.props.cart) wagon(-31, 8.03, 1.15, PI);
  if (!kit.props.cart) actor('villager', -31.83, 1.15, 7.52, 0.91, -0.3);
  for (let i = 0; i < 21; i++) {
    const x = -35 + (random() - 0.5) * 1.54,
      z = ford(-35) + (random() - 0.5) * 5.18;
    const top = Math.max(-0.28, h(x, z) + 0.073);
    if (abs(top) < .16) fordStones.push({x, z});
    outcrop('shale',x,top,z,.46,.263,.38,random()*TAU);
  }
  for (let j = 0; j < 70; j++) {
    const sign = j % 2 ? 1 : -1,
      x = -35 + sign * (1.64 + 0.78 * sin(j * 1.77)),
      z = ford(-35) + 3.35 * sin(j * 4.7),
      y = h(x, z);
    if (y < -0.18 || y > 0.71) continue;
    const size = 0.24 + 0.155 * cos(j * 2.32);
    put('rod', x, y + size * 0.38, z, 0.027, size, 0.027, 0, 0x8e9a50, ((j * 0.09) % 0.35) - 0.18);
  }
  for (const [x, z] of [
    [-33.62, ford(-35) + 4.3],
    [-35.5, ford(-35) - 4.74],
    [-31, -16],
  ]) {
    flags(x, h(x, z), z, 0.86, z >= -5);
    base(x, z, 0.5);
  }
  if (kit.outcrops) {
    // Small groups on the banks, leaving the ford and its foam mask intact.
    for (const side of [-1, 1])
      for (let j = 0; j < 8; j++) {
        const x = -35 + side * (2.24 + 0.48 * sin(j * 1.92)),
          z = ford(-35) + (j % 2 ? 1 : -1) * (2.93 + j * 0.18);
        const w = 0.35 + 0.39 * cos(j * 2.28) ** 2;
        if (h(x, z) < -0.11 || road(x, z) < 1.25) continue;
        outcrop(j % 3 ? 'moss' : 'boulder', x, h(x, z) + 0.04 * w, z, w * 1.24, w * 0.76, w, j * 0.78);
      }
  }
  // Crossing the wilds
  for (const [x, z, a] of [
    [-30.6, -13, 3.6],
    [-33.2, -17.5, 0.18],
    [-30.83, -15.22, 4.2],
  ])
    actor('warg', x, h(x, z), z, 1.47, a);
  for (let i = 0; i < 6; i++) {
    let x = -24 + i * 1.98,
      z = -30.51 + 0.31 * sin(i);
    const size = [0.76, 0.91, 0.77, 0.95, 0.78, 0.85][i];
    home(
      x,
      z,
      size,
      -0.145 * sin(2.42 * i),
      ['town_lumber', 'town_house', 'town_store', 'town_study', 'town_house', 'town_healer'][i],
      h(x, z),
    );
    for (let k = 0; k < 3; k++) wood(x - 0.73 + 0.73 * k, 4.47, z + 0.94, 0.13, 3.52, 0.13);
    wood(x, h(x, z) - 0.13, z, 2.03, 0.27, 3.2);
    for (let j of [-1, 1]) wood(x + 0.85 * j, h(x, z) - 0.57, z + 1.28, 0.107, 1.88, 0.107, 0, 0x5d442e);
  }
  actor('villager', -17.94, h(-18.06, -30.44), -29.39, 0.91, -0.81);
  for (let s = 0; s < 23; s++) {
    const z = -26.12 - 0.142 * s;
    wood(-19, 3.1 + s * 0.132, z, 1.35, 0.15, 0.18, 0, 0xa1704b);
    if (s % 4 === 0) for (let j of [-1, 1]) wood(-19 + j * 0.61, 3.33 + s * 0.132, z, 0.058, 0.52, 0.058);
  }
  for (let j of [-1, 1]) wood(-19 + j * 0.61, 5.045, -27.68, 0.078, 0.075, 4.36, 0, 0x634629, 0, 0.748);
  wood(-19, 5.897, -29.78, 1.37, 0.32, 1.21);
  for (const [x, z] of [
    [-22, -26.5],
    [-16, -27.1],
  ])
    home(x, z, 0.87, 0, 'town_lumber');
  for (let j = -5; j <= 5; j++) {
    let x = 1 + j * 1.16;
    put('body_bridge', x, 0.29, -29, 0.62, 0.8, 0.402, PI / 2);
    for (let k of [-1, 1]) put('body_post', x, 0.03, -29 + k * 0.683, 0.074, 1.29, 0.074);
  }
  for (const [x, z] of [
    [-2, -25.3],
    [1, -25.7],
    [3, -33.1],
  ])
    put('land_camp', x, h(x, z) - 0.12, z, 0.63, 0.64, 0.63, 0.55);
  crossing(22, -26, 8.38, 12.4, 2.42, 5.2);
  for (let i of [-1, 1]) {
    for (let j of [-1, 1]) {
      tower(22 + 6.56 * i, 8.28, -26 + j * 1.43, 0.55, 1.2, false);
      if (j > 0) flags(22 + 6.56 * i, 9.6, -26 + j * 1.43, 0.75, i === 1);
    }
  }
  for (const [x, z] of [
    [24, -25.57],
    [25.8, -26.46],
  ])
    actor('troll', x, 8.45, z, 1.72, -1.48);
  actor('orc', 27.55, 8.45, -25.85, 0.88, -PI / 2);
  actor('archer', 17.3, 8.45, -25.96, 0.82, PI / 2);
  for (let i = -1; i < 6; i++) {
    const x = 32.8 + (i % 2),
      z = ford(33) + (i - 2) * 1.52;
    put('body_bridge', x - (i % 2), 1.88, z, 0.9, 1, 0.524);
    for (let q of [-1, 1]) {
      put('rod', 32.8 + q, 1.11, z, 0.16, 2.54, 0.16, 0, 0x463624);
      wood(32.8 + q, 2.22, z, 0.088, 0.09, 1.6);
    }
  }
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 3; j++)
      home(
        32.8 + j * 2.66 + 0.17 * i,
        4.46 + i * 3.78 + 0.35 * cos(j * 2),
        0.86 + 0.09 * cos(i + j),
        PI * i + 0.17 * sin(j + i),
        ['town_house', 'town_healer', 'town_store', 'town_study', 'town_house', 'town_lumber'][j + i * 3],
      );
  put('live_crate', 34.71, 1.55, 5.49, 0.91);
  put('live_barrel', 34.33, 1.55, 5.42, 0.74);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU,
      x = 24 + cos(a) * 3.1,
      z = 16 + sin(a) * 2.77;
    if (i % 4 === 0) continue;
    put('land_camp', x, h(x, z) - 0.036, z, 0.54, 0.56, 0.54, -a - PI / 2);
    base(x, z, 1.64);
  }
  for (let i = 0; i < 68; i++) {
    const a = (TAU * i) / 68;
    if (abs(sin(a)) < 0.21) continue;
    const x = 24 + cos(a) * 4.42,
      z = 16 + sin(a) * 3.95;
    put('body_post', x, h(x, z) + 0.34, z, 0.1, 0.98, 0.1, a);
  }
  flags(24, 3.77, 15.2, 1.22, true);
  put('land_firepit', 24, 3.8, 16.1, 1.2);
  actor('captain', 23, 3.8, 16.03, 0.82, 0.92);
  stone(-39, 2.44, 19, 3.92, 1.81, 2.02);
  put('castle_abbey', -39, 3.92, 19, 4.28, 1.62, 2.44, PI / 2);
  put('castle_portal', -39, 2.29, 20.03, 0.87, 1.41, 0.28);
  tower(-40.64, 1.65, 19.65, 0.76, 3.12);
  flags(-40.64, 6.35, 19.65, 0.63);
  home(-45, -20, 1.11, 0.76, 'town_store');
  home(45, 12, 1.17, -1.43, 'town_lumber');
  put('land_brazier', 44, 1.93, 13.56, 1);
  put('body_bell', 43.17, 2.47, 12.23, 1.4);
  put('live_crate', 43.45, 1.95, 11.19, 1.1);
  put('live_coil', 43.43, 2.39, 11.19, 1.05);
  actor('villager', 43.87, 1.95, 12.21, 1, -1.34);
  put('land_rack', 45.66, 1.93, 13.42, 0.75, 0.73, 0.76, -0.68);
  put('live_barrel', -43.99, h(-43.99, -20.01), -20.01, 1);
  // Rook Keep: a burned castle that nobody has roofed for forty years.
  {
    const [x, z] = places[15],
      y = 2.7;
    tower(x - 1.7, y, z - 1.25, 0.62, 2.7, false);
    tower(x + 1.7, y, z - 1.25, 0.62, 1.3, false);
    tower(x + 1.7, y, z + 1.25, 0.55, 2.05, false);
    wall(x - 1.2, z - 1.35, x + 1.2, z - 1.35, y, 1.15);
    wall(x + 1.8, z - 0.8, x + 1.8, z + 0.8, y, 0.78);
    wall(x - 1.8, z - 0.8, x - 1.8, z + 0.4, y, 1.15);
    for (let i = 0; i < 7; i++)
      stone(x - 1.5 + i * 0.37, y + 0.08, z + 1.35 + 0.2 * sin(i * 3), 0.32, 0.24, 0.28, i * 1.3, 0x5e564f);
    for (const [u, tilt] of [[-0.35, 0.7], [0.45, -0.5]]) wood(x + u, y + 0.55, z - 0.5, 0.11, 1.5, 0.11, 0, 0x231b16, tilt);
    put('body_bell', x - 1.05, y + 0.72, z + 0.15, 0.8);
    flags(x - 1.7, y + 2.75, z - 1.25, 0.6);
    base(x, z, 2.4);
  }
  // The Eyrie: a crag over the shelf, with a nest of branches on its crown.
  {
    const [x, z] = places[16],
      y = h(x, z);
    for (const [u, v, w, tall, turn] of [[-0.5, -1.7, 2.7, 4.8, 0.4], [1.2, -1.4, 1.7, 2.4, 1.9], [-1.9, -0.9, 1.4, 1.7, 2.8]])
      outcrop('ridge', x + u, h(x + u, z + v) - 0.4, z + v, w, tall, w * 0.86, turn);
    const crown = y + 1.72;
    for (let i = 0; i < 18; i++) {
      const a = (i * TAU) / 18;
      wood(x - 0.45 + 0.62 * cos(a), crown + 0.09 * (i % 3), z - 1.5 + 0.62 * sin(a), 0.075, 0.66, 0.075, -a, 0x6b5238, 0.2, 1.38);
    }
    flags(x + 1.3, h(x + 1.3, z + 0.8), z + 0.8, 0.6);
    base(x, z, 1.5);
  }
  // Harl's Ford: the camp of a captain who has changed sides.
  {
    const [x, z] = places[17];
    for (const [u, v, turn] of [[0.9, -0.9, 0.7], [1.5, 0.5, 2.1], [-0.5, 1.2, 3.4]])
      put('land_camp', x + u, h(x + u, z + v) - 0.04, z + v, 0.46, 0.48, 0.46, turn);
    put('land_firepit', x + 0.2, h(x + 0.2, z), z, 0.72);
    flags(x - 0.9, h(x - 0.9, z - 1), z - 1, 0.95, true);
    flags(x - 0.3, h(x - 0.3, z - 1.3), z - 1.3, 0.7);
    actor('captain', x - 0.55, h(x - 0.55, z - 0.35), z - 0.35, 0.72, -0.7);
  }
  const zones = [
    [-28, 3.5, 3.1],
    [-8.2, -33.4, 2.8],
    [36, -10.6, 2.9],
    [41.6, 14.85, 3.33],
    [43.21, 11.5, 1.81],
    [-42.5, -17.03, 1.91],
    [27.49, -23.3, 1.31],
    [-36.18, ford(-35) + 4.46, 3.12],
    [-43, -16.5, 2.13],
    [1.48, -22.44, 3.58],
    [-18, -21.7, 2.95],
    [-19, -23, 2.52],
    [1, -29, 6.5],
    [-16.72, 22.04, 2.5],
    [-18, 19, 2.2],
    [-26, 10, 3.8],
    [-28, 18, 2.4],
    [-14, 14, 4],
    [-16, 11, 3],
    [-9, 26, 3.8],
    [-12, 9, 4],
    [-35, 13, 3],
    [-20, 20, 3],
    [-39, 19, 3.8],
    [-45, -20, 2],
    [45, 12, 2],
    [0, 15, 11],
    [-22, 15, 9],
    [-19, -28, 6],
    [24, 16, 5],
    [36, 6, 6.7],
    [22, -26, 7.5],
    [-32, 9, 6],
  ];
  const safe = (x, z) => zones.every(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 > r * r);
  const pineCandidates = [];
  for (let i = 0; i < 9300; i++) {
    const x = random() * 129 - 64,
      z = random() * 90 - 51,
      y = h(x, z),
      side = random(),
      angle = random() * TAU,
      scale = random();
    const density = ss(-3, -19, z) * 0.25 + 0.19 + noise(x * 0.127 + 1.2, z * 0.151) * 0.33 + noise(x * 0.31, z * 0.29) * 0.095;
    if (
      (x > -36 && x < -30 && z > -16 && z < -9) ||
      !safe(x, z) ||
      road(x, z) < 1.22 ||
      side > density ||
      (abs(x + 33) < 1.8 && abs(z + 15) < 2.4)
    )
      continue;
    if (y < 0.38 || y > 10.2 || abs(y - h(x - 0.71, z)) > 0.83 || abs(y - h(x, z + 0.58)) > 1.06) continue;
    let w = 0.25 + 0.285 * scale + 0.074 * noise(x * 0.21, z * 0.24);
    if (pineCandidates.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < 0.54)) continue;
    pineCandidates.push([x, z]);
    put('land_pine', x, y - 0.17, z, w * 1.13, w, w * 1.13, angle, [0xe6efcb, 0xaac1ab, 0x93b2a5, 0xcbd0a3][i % 4]);
    base(x, z, w * 2.27);
  }
  for (let i = 0; i < 1720; i++) {
    let x = random() * 116 - 58,
      z = random() * 86 - 47,
      angle = TAU * random(),
      w = 0.24 + random() * 0.77,
      y = h(x, z);
    const dh = abs(y - h(x - 0.48, z + 0.31)),
      bank = abs(y) < 0.41;
    if (road(x, z) < 1.06 || (!safe(x, z) && !(bank || dh > 0.68)) || y < -0.46 || dh > 1.05) continue;
    if ((dh > 0.38 && dh < 0.66 && y < 7.8) || bank || (noise(x * 0.21, z * 0.21) > 0.51 && y < 6.2)) {
      w *= bank ? 0.6 : y > 8 ? 2.54 : dh > 0.44 ? 1.7 : 0.85;
      const kind = y > 7 || dh > 0.44 ? 'ridge' : bank ? 'moss' : x > 0 ? 'shale' : 'boulder';
      outcrop(kind, x, y + (0.034 - 0.16 * dh) * w, z, w * 1.2, w * (0.61 + dh * 0.66), w, angle);
      base(x, z, w * 0.83);
    }
  }
  // Pair outcrops on the high shoulders only. Use the same height sampler
  // as the canopy and keep clear of route lines, settlements and crossings.
  if (kit.outcrops)
    for (let i = 0; i < 152; i++) {
      const x = 55 * Math.sin(68.19 * i),
        z = 41 * Math.sin(19.07 * i) - 4;
      const y = h(x, z);
      if (y < 8.6 || road(x, z) < 2.4 || !safe(x, z)) continue;
      const w = 1.52 + 0.74 * Math.cos(i * 0.86);
      outcrop('ridge', x, y - 0.33 * w, z, w * 2.3, 2.5 * w, w * 1.37, i * 0.67);
    }
  if (burned.length) {
    for (const [x, , z] of burned) base(x, z, 2.6);
    scene.add(smokeOverFields(burned));
  }
  const tinted = ground.geometry.attributes.color;
  for (const [x, z, w] of marks) {
    const a = (x / 208 + 0.5) * 512,
      b = (z / 208 + 0.5) * 512,
      rad = max(1.15, (w * 512) / 208);
    for (let j = floor(b - rad); j <= b + rad; j++)
      for (let i = floor(a - rad); i <= a + rad; i++) {
        const t = i + j * 513,
          l = (i - a) ** 2 + (j - b) ** 2,
          ao = 1 - 0.52 * ss(rad * rad, 0, l);
        for (let k = 3 * t; k < 3 * t + 3; k++) tinted.array[k] *= ao;
      }
  }

  for (const [x, z, w] of marks) if (w > 0.65) contacts.stamp(x, z, w, w, 0, 0.23);
  const riverBanks = valleyStones(kit,scene,contacts,h,low);
  const contactMap = contacts.bind(ground.material);
  const farms = (B.town_farm ?? []).map(([m]) => [m.elements[12], m.elements[14]]);
  const birds = low ? null : flyway();
  if (birds) scene.add(birds.flock);
  const groves = atlasGrove(scene, ground.geometry, h, pineCandidates, kit.canopy, low, wins, atlas);
  const grass = meadow(scene, pasture(h, low, farms, burned), !low, low ? 12 : 19, true);
  const forest = kit.canopy && B.land_pine
    ? woodland(scene, B.land_pine.map(([matrix]) => matrix), kit.canopy, !low)
    : null;
  for (const [name, items] of Object.entries(B)) {
    if (forest && name === 'land_pine') continue;
    const m = minerals.get(name) ?? kit[name],
      groups = {};
    for (const v of items) {
      let e = v[0].elements,
        sector = v[2] ? "pursuit" : items.length > 70 ? Math.floor(e[12] / 19) + ',' + Math.floor(e[14] / 19) : 'all';
      (groups[sector] ??= []).push(v);
    }
    for (const items of Object.values(groups)) {
      const inst = new T.InstancedMesh(m.geometry, m.material, items.length);
      inst.name = name;
      inst.castShadow = true;
      inst.receiveShadow = true;
      items.forEach(([tr, tint], i) => {
        inst.setMatrixAt(i, tr);
        inst.setColorAt(i, tint);
      });
      (items[0][2] ? pursuit : scene).add(inst);
    }
  }
  const rivers = water(hm, quality, fordStones);
  rivers.mesh.material.uniforms.atlasView = atlas;
  rivers.mesh.material.uniforms.riseOffset = { value: new T.Vector2() };
  rivers.mesh.material.uniforms.rise = { value: -10 };
  scene.add(rivers.mesh);
  const sets = countryside(scene, kit.props, h, low, wins, wheels, kit.verges);
  return {
    scene,
    sets,
    low,
    kit,
    pursuit,
    cropRows,
    forest,
    atlas,
    groves,
    birds,
    grass,
    props: kit.props,
    sun,
    groundDetail,
    rivers,
    hm,
    vault,
    wheels,
    dispose() {
      riverBanks?.dispose();
      contactMap.dispose();
      for (const m of minerals.values()) { m.geometry.dispose(); m.material.dispose(); }
      grass.dispose();
      forest?.dispose();
      groves?.dispose();
      birds?.dispose();
      sets.dispose();
      scene.remove(rivers.mesh);
      rivers.dispose();
      sun.dispose();
      scene.traverse((node) => {
        if (node.isInstancedMesh) node.dispose();
        else if (node.isMesh) {
          node.geometry.dispose();
          node.material.dispose();
        }
      });
    },
  };
}

// Billboarded wisps rise from the burned plots. Phase is tied to the
// same clock as the flags, so reduced motion also freezes the smoke.
function smokeOverFields(plots) {
  const geometry = new T.InstancedBufferGeometry();
  const plane = new T.PlaneGeometry(1, 1);
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  const positions = [];
  for (const [x, y, z] of plots) {
    for (let i = 0; i < 13; i++) positions.push(x + Math.sin(i * 13.9) * 0.74, y + 0.15, z + Math.cos(i * 18) * 0.52, i / 13);
  }
  geometry.setAttribute('origin', new T.InstancedBufferAttribute(new Float32Array(positions), 4));
  const material = new T.ShaderMaterial({
    uniforms: { ticks },
    depthWrite: false,
    transparent: true,
    vertexShader: `
    attribute vec4 origin;
    uniform float ticks;
    varying float opacity;
    varying vec2 disk;
    void main(){
      float age=fract(origin.w+ticks*.11+origin.x*.38);
      vec3 p=origin.xyz+vec3(age*age*4.,age*3.9,age*.6);
      vec4 eye=modelViewMatrix*vec4(p,1.);
      disk=position.xy*2.;
      eye.xy+=position.xy*(.5+age*2.7);
      opacity=sin(age*3.14159)*.265;
      gl_Position=projectionMatrix*eye;
    }`,
    fragmentShader: `
    varying float opacity;
    varying vec2 disk;
    void main(){
      float edge=1.-smoothstep(.14,1.,dot(disk,disk));
      gl_FragColor=vec4(.031,.024,.019,edge*opacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const smoke = new T.Mesh(geometry, material);
  smoke.frustumCulled = false;
  smoke.renderOrder = 9;
  return smoke;
}
export function update(world, time, camera, atlasView = false) {
  const aerial = atlasView ? ss(14, 34, camera.position.y) : 0;
  world.atlas.value = aerial;
  world.groves?.tick(time);
  world.birds?.tick(time, aerial);
  ticks.value = time;
  world.rivers.cull(camera);
  world.grass.tick(time, camera.position);
  world.forest?.tick(time);
  world.sets.tick(time, camera, atlasView);
  world.vault.position.copy(camera.position);
  world.scene.fog.density = lerp(0.0078, 0.0041, aerial) / Math.max(1, camera.position.y / 35);
  world.weather?.update(camera);
  world.wheels.forEach((g) => (g.rotation.z = time * 0.28));
}
