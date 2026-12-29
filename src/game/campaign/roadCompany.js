import { arrived, humbled, laterCast, laterSet, laterShots, laterView, nightfall, snowbound } from './laterScenes.js';
import { stageObjects } from './stageObjects.js';
import { perform } from './facialActing.js';
import { hangings, standards } from './standards.js';
import { layers, retained } from './living/cues.js';
import { snowTrail, fallenCloak } from './aftermath.ts';
import { bloodMaps, loadBlood } from '../view/blood.ts';
import { stoneKit } from './stoneKit.js';
import { roadStones } from './stonePlaces.js';
// Later chapters share the campaign actors, hand constraints, weather clock and cinematic lens.
// Sets live only while their scene is active. All dimensions here are in metres.
import * as T from 'three';
import { GroundContacts, cragged, reliefMesh, stoneFinish } from './outcrops.ts';
import { leadHorse } from './horse.js';
import { company } from './company.js';
import { prop } from './props.js';
import { fitting, hearth, practiceBell } from './crossing.js';
import { roadside } from './roadside.js';
import { woodland } from './woodland.ts';
import { sample } from './wind.js';
const V = (...args) => new T.Vector3(...args),
  { sin, cos, PI } = Math;
const ease = (t, a = 0, b = 1) => T.MathUtils.smoothstep(t, a, b);
const layouts = {
  wolf: ['Mary Tam Fenn', 'Brannoc Teodor'],
  stair: ['Wenna', 'Teodor Brannoc'],
  tomb2: ['Mardek', 'Varen'],
  orders: ['Mardek', 'Guard'],
  hut: ['Wenna', 'Hedda'],
  hutEnd: ['Hedda', 'Brannoc'],
  moor: ['Brannoc', 'Hedda'],
  moorEnd: ['Brannoc', 'Teodor'],
  bridge: ['Ungar', 'Teodor Brannoc'],
  bridgeEnd: ['Kael Ungar', 'Teodor Brannoc'],
  ropes: ['Brannoc', 'Teodor'],
  ash: ['Tam Mary Hedda', 'Brannoc Teodor'],
  ashEnd: ['Lene', 'Teodor Brannoc'],
  forge: ['Osk', 'Teodor'],
  camp: ['Brannoc Hedda', 'Teodor'],
  council: ['Mardek', 'Varen'],
  campEnd: ['Varen Brannoc', 'Teodor Hedda'],
  tomb3: ['Ilse', 'Varen'],
  gates: ['Brannoc', 'Teodor'],
  gatesEnd: ['Ilse', 'Teodor'],
  tower: ['Varen', 'Teodor Brannoc'],
  towerEnd: ['Varen', 'Teodor'],
  crown: ['Varen', 'Teodor Ilse'],
  spring: ['Mary', 'Hedda'],
};
function setFor(map, key, ending, models) {
  const scene = new T.Scene(),
    kit = map.kit;
  const posts = [];
  let banners, drapes, bannerClock = 0;
  const owned = new Set(),
    own = (x) => (owned.add(x), x);
  const contacts = new GroundContacts(36, map.low ? 512 : 1024);
  const natural = new Map();
  function mineral(name) {
    if (!natural.has(name)) {
      const finish = own(stoneFinish(kit.outcrops, snow));
      // The cliff of the stair village is far taller than the scan.
      if (name === 'slab' && kit.cliff) cragged(finish, kit.cliff, 3.4);
      natural.set(name, {
        geometry: own(reliefMesh(name, name === 'moss' || name === 'shale', name === 'slab')),
        material: finish,
      });
    }
    return natural.get(name);
  }
  const paints = new Map();
  function paint(color) {
    if (!paints.has(color)) paints.set(color, own(new T.MeshStandardMaterial({ color, roughness: 0.88 })));
    return paints.get(color);
  }
  const box = own(new T.BoxGeometry()),
    peg = own(new T.CylinderGeometry(0.5, 0.5, 1, 16));
  function put(what, x, y, z, w = 1, h = w, d = w, a = 0) {
    const rock = what === 'land_rock';
    const kind = key === 'stair' && h > 6 ? 'slab' : h > 2.6 ? 'ridge' : w > 0.52 ? 'boulder' : x > 0 ? 'moss' : 'shale';
    const source = rock && kit.outcrops ? mineral(kind) : kit[what],
      geo = source?.geometry ?? (what === 'peg' ? peg : box);
    const ob = new T.Mesh(geo, source?.material ?? paint(typeof what === 'number' ? what : 0x6b4329));
    ob.userData.model = what;
    ob.scale.set(w, h, d);
    ob.position.set(x, y, z);
    ob.rotation.y = a;
    ob.receiveShadow = ob.castShadow = true;
    if (rock && y - h * 0.5 < 0.04) contacts.stamp(x, z, w, d, a);
    if (what === 'body_post' || what === 'peg' || what === 'beam') {
      if (Math.abs(y - h * 0.5) < 0.06 && w < 1.1 && d < 1.1) contacts.stamp(x, z, w + 0.09, d + 0.09, a, 0.56, true);
    }
    scene.add(ob);
    return ob;
  }
  const place = (name, x, z, w = 1, yaw = 0, y = 0) => prop(scene, map.props, name, x, y, z, w, yaw);
  let seed = 346;
  function rand() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const dark =
      (['forge', 'council', 'tower', 'camp'].includes(key) && !ending) ||
      key === 'tomb3' ||
      (key === 'wolf' && !ending) ||
      key.startsWith('tomb') ||
      key === 'orders' ||
      (key === 'moor' && ending) ||
      nightfall(key, ending),
    snow = ['wolf', 'hut', 'stair'].includes(key) || snowbound(key);
  const sky = dark ? 0x354965 : 0xa39c91;
  scene.background = new T.Color(sky);
  scene.fog = new T.FogExp2(sky, dark ? 0.095 : 0.062);
  const sun = new T.DirectionalLight(dark ? 0xc0dcff : 0xffdfb3, dark ? 1.7 : 3);
  sun.position.set(-4, 7, -4);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(map.low ? 512 : 1536);
  Object.assign(sun.shadow.camera, { near: 0.3, far: 30, left: -5, right: 5, top: 5, bottom: -5 });
  sun.shadow.normalBias = 0.015;
  sun.shadow.bias = -0.00015;
  sun.shadow.camera.updateProjectionMatrix();
  const keyLight = new T.DirectionalLight(0xffd6b3, dark ? 1.12 : 1.44);
  keyLight.position.set(3, 4, 4);
  scene.add(sun, keyLight, new T.HemisphereLight(dark ? 0xb9c7eb : 0xe5ecff, 0x99806d, dark ? 1.18 : 1.47));
  const update = [];
  const props = {};
  const floor = put(snow ? 0xc1cbcd : 0x594a37, 0, -0.15, 0, 46, 0.3, 34);
  floor.userData.ground = true;
  if (kit.turf?.isTexture && !snow && key !== 'moor') {
    floor.material.map = own(kit.turf.clone());
    floor.material.map.wrapS = floor.material.map.wrapT = T.RepeatWrapping;
    floor.material.map.repeat.set(10, 9);
    floor.material.map.needsUpdate = true;
  }
  if (snow && kit.snow?.isTexture) {
    // The picture is mid grey, so the paint makes up for it.
    floor.material = own(floor.material.clone());
    floor.material.map = own(kit.snow.clone());
    floor.material.map.repeat.set(12, 9);
    floor.material.map.needsUpdate = true;
    floor.material.color.multiplyScalar(4.4);
  }
  // Keep the floor separate from any props of the same paint colour.
  floor.material = own(floor.material.clone());
  own(contacts.bind(floor.material));
  const fit = (name, ...args) => fitting(scene, map.props?.[name], ...args);
  // Tile in metres on each face. UVs belong to this set, the textures are shared.
  function masonry(x, y, z, w, h, d, color = 0xb9aaa0, paving = false) {
    const maps = paving ? map.props?.pavingMaps : map.props?.wallMaps;
    if (!maps) return put('body_ashlar', x, y, z, w, h, d);
    const block = put(color, x, y, z, w, h, d);
    block.geometry = own(box.clone());
    const { uv, normal } = block.geometry.attributes;
    const tile = paving ? 2.25 : 3.2;
    for (let i = 0; i < uv.count; i++) {
      const u = normal.getX(i) ? d : w, v = normal.getY(i) ? d : h;
      uv.setXY(i, (uv.getX(i) * u + x - u / 2) / tile, (uv.getY(i) * v + y - v / 2) / tile);
    }
    block.material = own(new T.MeshStandardMaterial({ ...maps, color, roughness: 0.94 }));
    return block;
  }
  function light(x, z, y, scale = 1) {
    hearth(scene, map.weather?.assets, own, update, x, y, z, map.low, scale);
  }
  function torch(x, z, h = 1.57) {
    const shaft = Math.min(0.94, h);
    if (fit('torch', x, h - shaft, z, 0.177, shaft, 0.177)) {
      if (h > shaft) {
        put('body_post', x, (h - shaft) / 2, z, 0.061, h - shaft + 0.065, 0.061);
        const socket = put('peg', x, h - shaft + 0.032, z, 0.082, 0.129, 0.082);
        socket.material = paint(0x302822);
      }
    } else put('body_post', x, h / 2, z, 0.09, h, 0.09);
    light(x, z, h);
  }
  const stones = stoneKit(kit, own, contacts, map.low);
  function stone(x, z, variant = 0, yaw = 0, lean = 0) {
    const group = new T.Group();
    scene.add(group);
    group.name = ['Thorn', 'Split tip', 'Double cut'][variant];
    const size = variant === 2 ? 1.42 : variant === 1 ? 1.17 : 1.24;
    stones.place(group, 'rune', snow ? 'snow' : 'lichen', x, -.05, z, .81, size, .44, yaw, lean, variant, false);
    // This smaller contact field follows the marker when it is dragged.
    const foot = new T.Mesh(
      own(new T.PlaneGeometry(1.26, 0.77)),
      own(
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          vertexShader: 'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader:
            'varying vec2 p;void main(){float d=length(max(abs(p)-vec2(.46,.31),0.));gl_FragColor=vec4(.036,.022,.018,.71*(1.-smoothstep(.03,.47,d)));}',
        }),
      ),
    );
    foot.rotation.x = -PI / 2;
    foot.position.set(x, span ? 0.031 : 0.005, z);
    group.add(foot);
    group.userData.foot = foot;
    return group;
  }
  if (snow) {
    for (let i = 0; i < 110; i++) {
      const x = rand() * 16 - 8,
        z = rand() * 8 - 6;
      put('land_rock', x, -0.023, z, 0.07 + rand() * 0.48, 0.054 + rand() * 0.035, 0.14 + rand() * 0.5, rand() * 6);
    }
  }
  if (key === 'moor') {
    scene.fog.density = 0.095;
    floor.material.color.setHex(0x38281d);
    floor.material.roughness = 0.26;
    const mud = own(new T.IcosahedronGeometry(.5, 2));
    for (let i = 0; i < 50; i++) {
      const clod = put(
        0x353234,
        rand() * 10 - 5,
        0.012,
        rand() * 5 - 2.5,
        rand() * 0.66 + 0.22,
        0.012,
        rand() * 0.33 + 0.22,
        rand() * 6,
      );
      clod.material.roughness = .44;
      clod.geometry = mud;
    }
    if (!ending) {
      const pool = own(new T.CircleGeometry(1, 64));
      const rim = pool.attributes.position;
      for (let i = 1; i < rim.count; i++) {
        const a = (i - 1) * PI / 32;
        const r = .87 + .12*sin(5*a) + .084*sin(9*a+1.2) + .05*sin(18*a);
        rim.setXY(i, r*cos(a), r*sin(a));
      }
      const wet = own(
        new T.MeshPhongMaterial({ color: 0x302e27, emissive: 0x26282a, shininess: 94, specular: 0x82868b, transparent: true, opacity: .75 }),
      );
      // The same paused/scrubbed clock as the rain. Small ringlets break up
      // the sky reflection without creating extra decal layers.
      const rainTime = { value: 0 };
      update.push(t => { rainTime.value = t; });
      wet.onBeforeCompile = shader => {
        shader.uniforms.rainTime = rainTime;
        shader.vertexShader = 'varying vec2 mudP;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\nmudP=(modelMatrix*vec4(position,1.)).xz;');
        shader.fragmentShader = 'uniform float rainTime;varying vec2 mudP;\n' + shader.fragmentShader.replace(
          '#include <color_fragment>', `
          #include <color_fragment>
          vec2 cell=mudP*5.;
          float age=fract(rainTime*1.4+fract(sin(dot(floor(cell),vec2(13.1,37.1)))*401.));
          float edge=abs(length(fract(cell)-.5)-age*.46);
          diffuseColor.rgb+=vec3(.17,.2,.21)*(1.-smoothstep(0.,.041,edge))*(1.-age);
          diffuseColor.a*=.83+.13*sin(mudP.y*67.+sin(25.*mudP.x+rainTime));
        `);
      };
      for (let i = 0; i < 43; i++) {
        const x = rand() * 7 - 3.5,
          z = rand() * 4 - 2;
        const m = new T.Mesh(pool, wet);
        m.userData.pool = true;
        m.position.set(x, 0.031 + rand() * 0.005, z);
        m.rotation.x = -PI / 2;
        m.scale.set(0.17 + rand() * 0.48, 0.08 + rand() * 0.14, 1);
        scene.add(m);
        m.rotation.z = rand() * PI;
      }
    }
    if (!ending && !kit.outcrops)
      for (const x of [-0.82, 0.82]) {
        const mound = put(0x483222, x, 0.081, 0.11, 0.97, 0.29, 0.69);
        mound.geometry = own(new T.IcosahedronGeometry(0.5, 1));
      }
    const wall = new T.Group();
    scene.add(wall);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++) wall.add(put('body_ashlar', i * 0.8 - 1.2, 0.26 + j * 0.54, -2, 0.8, 0.55, 0.64));
    update.push((t, f) => {
      const k = ending ? 1 : f.cue.saying ? 0 : f.cue.line > 0 ? 1 : ease(f.progress);
      wall.position.y = -0.91 * k;
      wall.rotation.z = -0.22 * k;
    });
    const rain = own(new T.BufferGeometry()),
      verts = [];
    for (let i = 0; i < 2500; i++) {
      const x = rand() * 18 - 9,
        y = rand() * 13 - 3,
        z = rand() * 10 - 7;
      verts.push(x, y, z, x + 0.053, y - 0.247, z);
    }
    rain.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    const drops = new T.LineSegments(
      rain,
      own(new T.LineBasicMaterial({ color: 0xcccff1, transparent: true, opacity: 0.86 })),
    );
    drops.userData.streaks = true;
    scene.add(drops);
    update.push((t) => {
      drops.position.y = -((t * 5) % 2.9);
      drops.position.x = sample(0, t) * 0.4;
    });
    place('cart', 2.8, -3.1, 0.74, 1.6);
    if (ending) {
      place('kettle', -0.36, -0.53, 0.005);
      light(-0.51, -0.93, 0.38);
      props.bowl = new T.Group();
      scene.add(props.bowl);
      if (!fitting(props.bowl, map.props?.bowl, 0, -0.054, 0, 0.292, 0.114, 0.292)) {
        const wood = put(0xb67b41, 0, 0, 0, 0.292, 0.114, 0.292);
        wood.geometry = own(new T.CylinderGeometry(0.5, 0.29, 1, 24));
        props.bowl.add(wood);
      }
      const broth = put('peg', 0, 0.031, 0, 0.225, 0.004, 0.225);
      broth.material = paint(0xa96c26);
      props.bowl.add(broth);
      put('land_rock', -1.17, 0.21, -0.19, 0.69, 0.68, 0.51);
      props.pack = place('bundle', -1.1, -0.31, 0.62);
    }
  }
  const span = key === 'bridge' || key === 'ropes';
  // Keep a level foundation beneath both flanking towers. The road and
  // woodland descend outside the apron, away from the two entrances.
  const hill = (x, z) => -4.35 * ease(z, 1, 11) - 3.2 * ease(Math.abs(x), 9.8, 14);
  const bank = (x, z) => -6.55 + 6.56 * Math.max(ease(-z, 6.7, 11.12), ease(Math.abs(x), 5, 13));
  if (span) {
    for (const i of [-1, 1]) {
      for (let j = 0; j < 12; j++) {
        put('body_ashlar', i * 2.76, 0.28, 2 - j * 0.92, 0.58, 0.56, 0.92);
        if (j % 3 === 0) masonry(i * 2.76, 0.85, 2 - j * 0.92, 0.61, 0.62, 0.82);
      }
      // Stagger the fractured parapet and cap the piers with overhanging stone.
      for (let j = 0; j < 4; j++) {
        const z = 2 - j * 2.76;
        if (!map.low) fit('block', i * 2.76, 0.024, z - 0.92, 0.642, 0.556, 2.105, j % 2 ? PI : 0);
        put('body_ashlar', i * 2.76, 1.226, z, 0.745, 0.148, 0.917, i * 0.018);
        if (j !== 1) {
          const snow = put(0xc7d2d2, i * 2.81, 1.289, z - 0.033, 0.31, 0.041, 0.401);
          snow.geometry = own(new T.IcosahedronGeometry(1, 1));
        }
      }
      if (fit('firebowl', i * 2.76, 1.30, -0.76, 0.52, 0.44, 0.52)) {
        const coals = put(0x401d12, i * 2.76, 1.665, -0.76, 0.194, 0.063, 0.194);
        coals.geometry = own(new T.IcosahedronGeometry(1, 1));
        light(i * 2.76, -0.76, 1.699, 1.86);
      } else torch(i * 2.76, -0.76, 2.25);
      const troll = put('troll', i * 1.45, 0, -6, 3.06, 3.06, 3.06, -i * 0.25);
      update.push((t, f) => {
        troll.visible = !f.cue.speaker && !f.cue.saying && key === 'bridge';
        troll.position.x =
          i * (1.45 + (ending ? (f.cue.line > 7 ? 3.5 : f.cue.line === 7 ? 3.5 * ease(f.progress, 0, 0.7) : 0) : 0));
        troll.rotation.y = -i * (0.3 + sin(0.62 * t) * 0.08);
      });
    }
    for (const i of [-1, 1])
      for (let j = 0; j < 4; j++) put('land_rock', i * (6 + j * 2), -3, -8 - j * 1.6, 4, 7 + j, 5);
    const gorge = own(new T.PlaneGeometry(46, 34, 46, 42)).rotateX(-PI / 2);
    const points = gorge.attributes.position;
    for (let i = 0; i < points.count; ++i) points.setY(i, bank(points.getX(i), points.getZ(i)));
    gorge.computeVertexNormals();
    floor.geometry = gorge;
    floor.position.y = 0;
    floor.scale.setScalar(1);
    // Stagger joints across the span while preserving the original walking surface.
    if (map.props?.pavingMaps) {
      masonry(0, -0.19, -3.825, 5.4, 0.43, 14.7, 0xbfb9ae, true);
    } else for (let i = 0; i < 14; i++) {
      const z = 3 - i * 1.05;
      const widths = map.low ? [5.4] : i % 2 ? [1.84, 1.65, 1.91] : [0.92, 1.71, 1.8, 0.97];
      let edge = -2.7;
      for (const w of widths) {
        put('body_ashlar', edge + w / 2, -0.19, z, w, 0.43, 1.05, i % 3 ? 0 : PI);
        edge += w;
      }
    }
    stone(-2.2, -1.58);
    if (key === 'bridge' && ending) {
      props.cord = new T.Group();
      scene.add(props.cord);
      const loop = own(new T.TorusGeometry(1, 0.082, 6, 36));
      for (let i = -1; i <= 1; i++) {
        const wrap = new T.Mesh(loop, paint(i ? 0x765235 : 0x97734b));
        wrap.position.z = i * 0.153;
        wrap.rotation.x = i * 0.035;
        props.cord.add(wrap);
      }
    }
  }
  function bell(x, y, z) {
    const gong = put('body_bell', x, y, z, 1.55);
    put(0x513523, x, y + 0.74, z, 3.54, 0.25, 0.35);
    for (const i of [-1, 1]) {
      put('body_post', x + i * 1.64, (y + 0.7) / 2, z, 0.115, y + 0.7, 0.115);
      const cord = put('peg', x + i * 0.55, 0.47 + y * 0.5, z + 0.27, 0.072, y - 0.05, 0.072);
      cord.userData.hang = cord.position.clone();
      cord.material = paint(0xe9b359);
      cord.material.emissive.setHex(0x674012);
      props[i === -1 ? 'left' : 'right'] = cord;
    }
    props.gong = gong;
  }
  if (key === 'ropes') bell(0, 2.36, -1.24);
  const trees = [];
  for (let i = 0; i < 90; i++) {
    const a = rand() * 3.75 - 1.875,
      r = 6 + rand() * 11,
      x = sin(a) * r,
      z = -cos(a) * r;
    if (key === 'camp' && !ending && Math.abs(x) < 8) continue;
    if (key === 'gates' && Math.abs(x) < 11 && z > -9) continue;
    // Leave these open to the wall, the crag and the far bank.
    if (laterShots.includes(key) && Math.abs(x) < 9 && z > (key === 'harl' ? -17 : -10)) continue;
    if (span && Math.abs(x) < 4.6 && z > -12.5) continue;
    const base = span ? bank(x, z) : 0;
    if (i % 3 === 0) {
      const scale = 1.03 + rand() * 0.9;
      if (kit.canopy) {
        const y = key === 'gates' ? hill(x, z) : base;
        trees.push(new T.Matrix4().makeRotationY(a).scale(V(scale, scale, scale)).setPosition(x, y - 0.37, z));
      } else put('land_pine', x, base - 0.4, z, scale);
    } else put('land_rock', x, base - 0.23, z, 1 + rand() * 2, rand() * 2 + 1, 1 + rand(), a);
  }
  // Frame the end of the crossing with a break in the treeline for the road.
  if (span && kit.canopy) {
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
      const x = side * (2.15 + i * 1.92), z = -14.1 - 1.31 * sin(i * 5 + side);
      const w = 0.8 + 0.55 * sin(i * 3.9 + side) ** 2;
      trees.push(new T.Matrix4().makeRotationY(i * 2.4).scale(V(w, w, w)).setPosition(x, bank(x, z) - 0.25, z));
    }
  }
  if (key === 'spring') {
    for (const [x, z, w] of [[1.86, -3.76, 1.13], [3.74, -3.61, 1.34]]) {
      if (kit.canopy) trees.push(new T.Matrix4().makeScale(w, w, w).setPosition(x, -0.18, z));
      else put('land_pine', x, -0.18, z, w);
    }
  }
  for (const m of trees) {
    const e = m.elements;
    const w = Math.hypot(e[0], e[2]) * 0.53;
    contacts.stamp(e[12], e[14], w, w, 0, 0.54);
  }
  if (trees.length) {
    const grove = own(woodland(scene, trees, kit.canopy, !map.low));
    update.push(grove.tick);
  }
  for (let i = 0; i < 70; i++) {
    const x = rand() * 13 - 6.5,
      z = -1.4 - rand() * 7;
    if (span && Math.abs(x) > 2.6) continue;
    put('land_rock', x, 0.006, z, 0.06 + rand() * 0.31, 0.05 + rand() * 0.09, 0.27, rand() * 6);
  }
  if (kit.outcrops && ['wolf', 'moor', 'ash', 'spring', 'camp', 'hut'].includes(key)) {
    for (const [x, z, w] of [
      [-3.36, -3.23, 1.21],
      [3.72, -2.87, 1.08],
      [-4.23, -3.51, 1.91],
      [4.4, -3.81, 1.45],
    ]) {
      const base = key === 'moor' ? -0.22 : 0;
      put('land_rock', x, base + 0.09 * w, z, w, 0.72 * w, w * 1.18, x);
      for (let j = 0; j < 4; j++)
        put('land_rock', x + 0.48 * sin(j * 3.97), base + 0.04, z + 0.55 + 0.29 * sin(j * 2), 0.37, 0.26, 0.43, x + j);
    }
  }
  if (laterShots.includes(key))
    laterSet({ key, ending, scene, models, own, put, masonry, light, torch, bell, place, update, posts });
  if (key === 'wolf') {
    props.stone = stone(-0.34, -1.45);
    if (!ending) {
      stone(-1.37, -2.16, 1, -.19, -.1);
      stone(-2.5, -2.62, 2, .33, -.05);
    }
    if (ending) {
      for (let i = 0; i < 34; i++) {
        const z = -2 - i * 0.124;
        for (const j of [-1, 1]) put(0x858889, 0.2 + j * 0.21 + sin(i * 0.3) * 0.06, 0.007, z, 0.095, 0.01, 0.175);
      }
      props.stains = snowTrail(scene, own, rand);
    }
    place('cart', 5.7, -4, 0.69, 1.5);
    torch(-3.55, -1.4);
    torch(3.8, -1.84, 1.85);
    if (ending) for (let i = -4; i <= 4; i++) if (i) put('body_ashlar', -0.34 + i * 0.71, 0.46, -1.5, 0.7, 0.97, 0.37);
    const wolf = put('warg', -4, 0, -4, 1.28, 1.28, 1.28, 1.6);
    update.push((t, f) => {
      wolf.visible = f.cue.words.includes('howling');
      wolf.position.x = -3 + 5 * f.progress;
    });
  }
  if (key === 'stair') {
    for (let i = 0; i < 7; i++) {
      const x = i * 2.5 - 7.5;
      if (kit.outcrops) {
        // An unbroken shelf seats the houses. Buttresses overlap the shelf
        // below the walkway and leave a gap for the swinging stair.
        put('land_rock', x, -0.115, -5.16, 2.98, 6.4, 4.3, 0.04 * sin(i * 4));
        if (i !== 2) put('land_rock', x + 0.23, 0.9, -3.53, 2.96, 3.79 + 0.36 * sin(i), 1.88, 0.22 * i);
      } else put('land_rock', x, 0.1, -5, 3.8, 6.8, 4, 0.24 * i);
      if (i % 2) put('town_house', x, 3.1, -5, 1.39);
      put('beam', x, 2.98, -3, 2.54, 0.21, 1.35);
    }
    const flight = new T.Group();
    scene.add(flight);
    flight.position.set(-2.5, 3, -2.3);
    for (let i = 0; i < 13; i++) flight.add(put('beam', 0, -0.23 * i, 0.24 * i, 1.4, 0.18, 0.31));
    update.push(
      (t, f) => (flight.rotation.x = ending ? 0 : -1.31 * (f.cue.line === 0 && !f.cue.saying ? ease(f.progress) : 1)),
    );
    for (const x of [-4.5, 3.8, 4.58]) {
      torch(x, -2, 3.5);
      const start=scene.children.length;
      put('land_rock', x, 3.08, -1.86, 0.42, 0.5, 0.37);
      for (let side of [-1, 1]) {
        put(0x221614, x + side * 0.08, 3.12, -1.677, 0.067, 0.09, 0.06);
        const bone = put('peg', x, 2.63, -1.77, 0.048, 0.73, 0.048);
        bone.rotation.z = side * 1.01;
        bone.material = paint(0xe6d1a3);
      }
      (props.markers ??= []).push(...scene.children.slice(start));
    }
  }
  if (key.startsWith('tomb') || key === 'orders') {
    const curtain = key === 'orders';
    for (let i = 0; i < 11; i++)
      for (let j = -7; j <= 7; j++) {
        if (Math.abs(j) < 2 && i < 7) continue;
        put('body_ashlar', j * 1.07, 0.255 + i * 0.51, -3.76, 1.069, 0.505, 0.6);
      }
    for (const x of [-3.4, -1.56, 1.56, 3.4]) {
      put('body_ashlar', x, 1.89, -3.19, 0.52, 3.78, 0.6);
      torch(x, -2.73);
    }
    const door = put('body_ashlar', 0, 1.77, -3.56, 3.19, 3.51, 0.36);
    for (let i = 0; i < 4; i++) put('body_ashlar', -3 + i * 0.42, 0.1 * (4 - i), -1.97, 0.52, 0.2 * (4 - i), 1.1);
    props.lamp = place('lantern', 0, 0, 0.0022);
    // Carry the same service used in the hall. The plate is the hand anchor.
    props.plate = new T.Group();
    scene.add(props.plate);
    const dishes = kit.tableware;
    if (!fitting(props.plate, dishes?.getObjectByName('platter'), 0, 0, 0, 0.38, 0.034, 0.38)) {
      const plate = put(0xd6ab73, 0, 0.017, 0, 0.38, 0.034, 0.38);
      plate.geometry = own(new T.CylinderGeometry(0.5, 0.45, 1, 20));
      props.plate.add(plate);
    }
    if (!fitting(props.plate, dishes?.getObjectByName('loaf'), 0, 0.005, 0, 0.24, 0.1, 0.24, 0.43)) {
      const bread = put(0xb26527, 0, 0.049, 0, 0.115, 0.058, 0.109);
      bread.geometry = own(new T.SphereGeometry(1, 16, 8));
      props.plate.add(bread);
    }
    put(0x131017, 0, 1.75, -4.08, 3.9, 3.5, 0.4);
    if (curtain) {
      place('throne', 0, -2, 1);
      place('order', -1.8, -2, 0.014);
    } else {
      put('body_ashlar', 0, 0.45, -1.57, 2.26, 0.9, 0.92);
      put('body_ashlar', 0, 0.98, -1.57, 2.43, 0.15, 1.06);
      update.push((t, f) => {
        door.position.x =
          key === 'tomb3'
            ? 2.8
            : f.cue.line === 0
              ? 0.96 * (1 - ease(f.progress))
              : f.cue.line >= 5
                ? 1.12 * (f.cue.line === 5 ? ease(f.progress) : 1)
                : 0;
      });
    }
  }
  if (key === 'hut') {
    put('town_house', -1.43, -0.2, -3.02, 1.6);
    put('body_ashlar', -0.51, 4.55, -2.75, 0.51, 1.58, 0.51);
    if (!ending) {
      put(0x110d0b, -1.42, 1.11, -1.12, 2.53, 2.38, .12);
      for (const x of [-2.78,-.1]) masonry(x,1.13,-1.03,.34,2.35,.45,0xaba39b);
      masonry(-1.44,2.33,-1.035,3.21,.35,.54,0xb9aca0);
      masonry(-2.01,.096,-.78,1.57,.192,.83,0xaca397);
      for (let j = 0; j < 3; j++) {
        const x = -2.4 + .4*j;
        const kid = place(j === 1 ? 'olderChild' : 'youngerChild', x, -.79, 1.01 + .105*j, -PI/2+.16*j, .19)
          ?? put('goodwife', x, .19, -.79, 1.01 + .105*j);
        contacts.stamp(x,-.79,.31,.31);
        kid.traverse(m => {
          if (m.morphTargetInfluences?.length) update.push(t => { m.morphTargetInfluences[0] = .5+.36*sin(t*1.34+j*2.1); });
        });
      }
      props.spear = put('peg', 0, 1, 0, 0.051, 2.39, 0.051);
      props.head = put(0x999fa3, 0, 2, 0, 0.14, 0.34, 0.14);
      props.head.geometry = own(new T.ConeGeometry(0.5, 1, 6));
    } else {
      for (let i = 0; i < 9; i++) {
        const puff = put(0x544e47, 0, 0, 0, 0.4);
        puff.geometry = own(new T.IcosahedronGeometry(0.5, 1));
        puff.material.transparent = true;
        puff.material.opacity = 0.32;
        update.push((t) => {
          const k = (i / 9 + t * 0.18) % 1;
          puff.position.set(-0.51 + 1.37 * k * k, 5.18 + 2.39 * k, -2.75);
          puff.scale.setScalar(0.37 + 0.91 * k);
        });
      }
    }
    const snowbank = own(new T.IcosahedronGeometry(.5, 3));
    for (let j = 0; j < 14; j++) {
      const side = j % 2 ? -1 : 1;
      const drift = put(0xdbe3ed, -1.33 + side*(1.52+j*.136), -.17, -1.15+.52*cos(j*2.3),
        1.61+.3*cos(j), .84+.27*sin(j*1.92), 1.2+.38*sin(j*2.7));
      drift.geometry = snowbank;
    }
    if (ending) props.mark = stone(-1.4, -1.18);
    stone(-3.26, -0.47, 1, 0.32, -0.1);
    stone(0.33, -0.94, 2, -0.19, -0.04);
    place('bundle', 2, -1);
    if (ending) torch(3.4, -1.73);
  }
  if (['ash', 'camp', 'gates', 'tower', 'crown', 'spring', 'council', 'forge'].includes(key)) {
    const ashen = key === 'ash' || key === 'gates';
    if (ashen) {
      scene.fog.density = 0.078;
      scene.fog.color.setHex(0x929599);
      sun.intensity = 1.2;
      floor.material.color.setHex(0x7e7a76);
    }
    if (key === 'ash') {
      // Broken flue behind the cart. Stagger the surviving courses and
      // carry the scorched stone back down to the exposed hearth.
      for (let j=0; j<7; j++) {
        const x = 2.89 + .037 * sin(j*3.1);
        masonry(x, .19 + .321*j, -3.99, j===6 ? .47 : .79, .327, .76, j<4 ? 0x504441 : 0x857267);
      }
      masonry(3.19,1.996,-3.98,.33,.22,.67,0x584740).rotation.z = -.24;
    }
    if (key === 'ash' || key === 'spring') {
      const villageStart = scene.children.length;
      put('town_house', ending && key === 'ash' ? -4.1 : -0.83, 0, -3.1, 1.72);
      if (!ending || key === 'spring') {
        // A dark arched recess follows the top of the gate, leaving no square
        // patch behind the rounded shoulders of the door when it is shut.
        const recess = put(0x170f0b, -0.74, 1.13, -1.08, 1.96, 2.26, 0.08);
        if (map.props?.door) {
          const rim = new T.Shape();
          rim.moveTo(-0.5,-0.5);
          rim.lineTo(0.5,-0.5);
          rim.lineTo(0.5,0.18);
          rim.bezierCurveTo(0.5,0.61,-0.5,0.61,-0.5,0.18);
          rim.closePath();
          recess.geometry = own(new T.ShapeGeometry(rim));
          for (const x of [-1.78,0.334]) put('body_post', x, 1.064, -0.624, 0.168, 2.128, 0.19);
          put('body_post', -0.72, 2.29, -0.65, 0.213, 2.43, 0.223).rotation.z = PI / 2;
        }
        const pivot = new T.Group();
        scene.add(pivot);
        pivot.position.set(-1.69, 0, -0.51);
        // The planks, hardware and handle all follow the original hinge.
        const door = fitting(pivot, map.props?.door, 0.967, 0.002, 0, 1.966, 2.312, 0.134);
        if (!door) {
          for (let i = 0; i < 9; i++)
            pivot.add(put(i % 2 ? 0x704228 : 0x77492a, 0.108 + i * 0.217, 1.124, 0, 0.214, 2.248, 0.086));
          for (const y of [0.36, 1.88]) pivot.add(put(0x312b27, 0.93, y, 0.058, 1.92, 0.1, 0.042));
        }
        if (!fitting(pivot, map.props?.latch, 1.692, 0.896, 0.113, 0.157, 0.33, 0.172)) {
          pivot.add(put(0x392f28, 1.76, 1.07, 0.07, 0.15, 0.29, 0.06));
          pivot.add(put(0x906844, 1.69, 1.06, 0.14, 0.23, 0.055, 0.10));
        }
        fit('basket', -2.085, 0, -0.305, 0.47, 0.43, 0.46, 0.36);
        fit('jug', 0.592, 0, -0.36, 0.31, 0.50, 0.36, PI / 2);
        fit('pail', 0.915, 0, -0.637, 0.46, 0.36, 0.32, -0.23);
        const kids = [-1.044, -0.046].map((x, i) => {
          const child = place(i ? 'youngerChild' : 'olderChild', x, -0.823, i ? 1.12 : 1.34, -PI / 2 + 0.23);
          if (child) {
            child.traverse((mesh) => {
              if (!mesh.morphTargetInfluences?.length) return;
              update.push((t, f) => {
                const glance = f.cue.line === 6 ? ease(f.progress, 0.49 + i * 0.14, 0.95) : 1;
                mesh.morphTargetInfluences[0] = glance * (0.64 + 0.29 * sin(t * 1.61 + 3 * i));
              });
            });
            return child;
          }
          // Wool hoods in the dark opening, with the smaller child just behind Lene.
          const kid = new T.Group();
          scene.add(kid);
          kid.position.set(x, 0, -0.855);
          const hood = put(i ? 0x58737a : 0x985537, 0, 1.045, 0, 0.33, 0.38, 0.34);
          hood.geometry = own(new T.IcosahedronGeometry(0.55, 1));
          const face = put(0xe3ae7a, 0, 1.024, 0.112, 0.249, 0.25, 0.19);
          face.geometry = own(new T.IcosahedronGeometry(0.57, 1));
          const coat = put(i ? 0x3e575e : 0x834322, 0, 0.62, 0.02, 0.42, 0.71, 0.36);
          coat.geometry = own(new T.CylinderGeometry(0.24, 0.53, 1, 10));
          kid.add(hood, face, coat);
          for (const dx of [-1, 1]) {
            kid.add(put(0x2b1812, 0.051 * dx, 1.046, 0.214, 0.031, 0.032, 0.02));
            kid.add(put(0x40291b, 0.076 * dx, 0.153, 0, 0.112, 0.31, 0.121));
          }
          kid.scale.setScalar(i ? 0.83 : 1);
          kid.rotation.y = 0.38;
          return kid;
        });
        update.push((t, f) => {
          const k = key === 'spring' || f.cue.line > 6 ? 1 : f.cue.line === 6 ? ease(f.progress, 0.32, 0.67) : 0;
          pivot.rotation.y = -(key === 'spring' ? 1.4 : 1.21) * k;
          kids.forEach((kid) => (kid.visible = k > 0 && key !== 'spring'));
        });
        place('cart', key === 'spring' ? 5.83 : 3.86, -3.44, 0.62, 1.57);
      } else {
        place('cart', 3.16, -3.14, 0.62, 1.57);
        for (const i of [-1, 1]) put('body_ashlar', i * 1.33, 0.25, 0.03, 1.33, 0.48, 0.47);
      }
      if (ending || key === 'spring') {
        light(-0.52, -0.73, 0.36);
        place('brazier', -0.52, -0.73, 0.007);
      }
      if (ending && key === 'ash') bell(0, 2.18, -1.12);
      if (key === 'spring') {
        props.supper = put(0xb56f3f, 0, 0, 0, 0.27, 0.089, 0.27);
        props.supper.geometry = own(new T.CylinderGeometry(0.5, 0.33, 1, 20));
        const bounce = new T.PointLight(0xffdfa2, 3.2, 3.6);
        bounce.position.set(0.38, 1.71, 1.72);
        scene.add(bounce);
        // The opening is back on Wolf Road. Reveal Lene's house only
        // when the montage cuts to the village, even when scrubbing.
        const village = new T.Group();
        village.add(...scene.children.slice(villageStart));
        scene.add(village);
        update.push((t, f) => { village.visible = f.cue.line !== 0; });
        props.marker = new T.Group();
        scene.add(props.marker);
        props.marker.add(stone(-.31, -.78, 0, .09), stone(.68, -1.11, 1, -.13), stone(-2.13, -1.16, 2, .27));
        for (let i = 0; i < 12; i++) put('town_farm', ((i % 4) - 2) * 3.63, 0, -6 - Math.floor(i / 4) * 2.8);
      }
    }
    if (key === 'forge') {
      for (let i = -4; i <= 4; i++)
        for (let j = 0; j < 5; j++)
          if (Math.abs(i) > 1 || j >= 3) masonry(i * 1.21, 0.32 + j * 0.64, -2.51, 1.218, 0.64, 0.75);
      put(0x19191c, 0, 1, -2.76, 3.9, 2.1, 0.34);
      if (!fit('forge', 0.14, 0, -1.61, 1.17, 3.22, 2.32, -PI / 2))
        place('brazier', 0, -1.73, 0.013);
      place('barrel', -2.33, -1.82, 0.12);
      fit('anvil', -1.21, 0, -1.25, 0.79, 0.955, 0.58, -0.32);
      for (const i of [-1, 1]) masonry(i * 4.73, 2.51, 0.05, 0.6, 5.03, 6);
      if (!fit('bench', 0.07, 0, -0.18, 1.055, 0.775, 0.87)) {
        put(0x724936, 0, 0.71, -0.19, 1.01, 0.13, 0.86);
        for (const x of [-0.41, 0.41]) put('body_post', x, 0.35, -0.3, 0.059, 0.71, 0.059);
      }
      fit('tools', 0.467, 0.776, -0.153, 0.214, 0.047, 0.54);
      fit('stool', -0.70, 0, -0.23, 0.445, 0.43, 0.43, 0.51);
      fit('bellows', 1.53, 0, -1.16, 1.38, 1.22, 0.57, -0.25);
      fit('coal', 0.966, 0, -0.55, 0.47, 0.45, 0.48, -0.12);
      fit('striker', -1.21, 0.955, -1.25, 0.178, 0.05, 0.45, 1.05);
      props.gong = fit('bronze', 0, 0.775, -0.16, 0.676, 0.636, 0.68);
      if (!props.gong) {
        props.gong = practiceBell(own);
        props.gong.position.set(0, 0.775, -0.16);
        scene.add(props.gong);
      }
      torch(-2.65, -1.35);
    }
    if (key === 'camp' || key === 'council') {
      const ridge = !ending && key === 'camp';
      if (ridge) {
        scene.fog.density = 0.041;
        scene.background.setHex(0x647793);
        sun.intensity = 2.31;
        for (let i = 0; i < 22; i++) {
          const x = Math.cos(i * 2.39) * 6.3,
            z = -8 + Math.sin(i * 2.39) * 1.7;
          const enemy = put(kit.zombie ? 'zombie' : 'villager', x, 0, z, 1.64);
          update.push((t) => {
            enemy.rotation.y = PI + 0.42 * sin(i + t);
            enemy.position.z = z + 0.25 * sin(i + 0.6 * t);
          });
        }
      }
      const back = ridge ? -11 : 0;
      for (let i = -9; i <= 9; i++) {
        const height = ending && Math.abs(i) < 3 ? 0.38 : 2.42;
        put('body_post', i * 0.42, height * 0.5, -3.8 + back, 0.21, height, 0.21);
      }
      for (const x of [-2.7, 2.7]) {
        torch(x, -3 + back, 4.22);
        posts.push(put(0xb7231c, x + 0.6, 3.5, -3 + back, 1.63, 1.08, 0.06));
        place('tent', x * 1.7, -2 + back, 0.056, -x * 0.26);
      }
      if (ending) {
        props.cloak = put(0x781d11, -0.58, 0.048, -1.01, 1.34, 0.061, 0.81, 0.41);
        props.stains = fallenCloak(props.cloak, own);
        if (map.props?.stallion) props.steed = leadHorse(map.props, scene, map.weather?.assets.locks);
      }
      if (ending || key === 'council') {
        const mark = scene.children.length;
        bell(0, 2.33, -1.61);
        if (!ending) {
          const cart = new T.Group();
          cart.add(...scene.children.slice(mark));
          scene.add(cart);
          const base = put(0x684225, 0, 0.21, -1.61, 3.67, 0.15, 1.14);
          cart.add(base);
          for (const i of [-1, 1]) {
            const wheel = put(0x412a1b, 1.23 * i, 0.25, -1.05, 0.55, 0.55, 0.12);
            wheel.geometry = own(new T.CylinderGeometry(0.5, 0.5, 0.22, 14));
            wheel.rotation.x = PI / 2;
            cart.add(wheel);
          }
          update.push((t, f) => {
            cart.position.x = -3.61 * (f.cue.line ? 0 : 1 - ease(f.progress));
          });
        }
      }
    }
    if (key === 'gates' || key === 'tower' || key === 'crown') {
      const gates = key === 'gates';
      if (gates) {
        scene.fog.density = 0.031;
        // The road drops away from the level gate apron. Lower the landscape
        // beyond it as well so the far skyline sits below the battlements.
        const hillside = own(new T.PlaneGeometry(46, 34, 34, 40)).rotateX(-PI / 2);
        const points = hillside.attributes.position;
        for (let i = 0; i < points.count; i++) points.setY(i, hill(points.getX(i), points.getZ(i)));
        hillside.computeVertexNormals();
        floor.geometry = hillside;
        floor.position.y = 0;
        floor.scale.setScalar(1);
        for (const item of scene.children) {
          if (item.isMesh && item !== floor) item.position.y += hill(item.position.x, item.position.z);
        }
        for (let i = 0; i < 8; i++) {
          const z = 2 + i, y = hill(0, z);
          for (const side of [-1, 1]) put('land_rock', side * (2.3 + i * 0.19), y - 0.33, z, 1.5, 1.26, 1.38, i);
        }
        if (map.props?.wallMaps) masonry(0, 5.43, -5.64, 3.62, 10.86, 2.7, 0x70646a);
        else put(0x26242b, 0, 5.43, -5.64, 3.62, 10.86, 2.7);
        for (let j = -1; j <= 1; j++) {
          put(0x110e15, 0.82 * j, 9.19, -4.21, 0.53, 1.53, 0.21);
          for (let n = -2; n <= 2; n++) {
            const a = n * PI / 5;
            const voussoir = put('body_ashlar', 0.82 * j + 0.317 * sin(a), 9.93 + 0.317 * cos(a), -4.165,
              0.20, 0.15, 0.26);
            voussoir.rotation.z = -a;
          }
        }
        for (const y of [8.31, 10.69]) masonry(0, y, -5.64, 3.98, 0.22, 3.03);
        for (const side of [-1, 1]) masonry(side * 1.72, 7.14, -4.28, 0.32, 6.96, 0.32);
        const cap = put(0x222029, 0, 12.06, -5.64, 4.69, 2.53, 4.16);
        cap.geometry = own(new T.ConeGeometry(0.71, 1, 4, 1, false, PI / 4));
        if (fit('torch', 3.43, 5.52, -3.71, 0.21, 1.12, 0.21)) light(3.43, -3.71, 6.64);
        else torch(3.43, -3.71, 6.64);
        if (ending) {
          put(0x291512, 0, 1.05, -3.24, 1.42, 2.1, 0.28);
          for (let i = -2; i <= 2; i++) put(0x71422d, i * 0.24, 0.96, -3.07, 0.213, 1.92, 0.16);
          for (let i = 0; i < 2; i++) put(0x201b16, 0, 0.48 + i, -2.97, 1.29, 0.081, 0.073);
        }
      }
      for (const side of [-1, 1])
        fit('turret', side * 6.87, -0.22, -3.83, 4.12, 8.56, 4.86, side * 0.49);
      if (map.props?.wallMaps) {
        // Leave the twin passages or the single central passage unobstructed.
        const end = 6.5 * 1.37, edge = (gates ? 2.5 : 0.5) * 1.37;
        for (const side of [-1, 1]) masonry(side * (end + edge) / 2, 1.35, -3.73, end - edge, 2.7, 0.66);
        if (gates) masonry(0, 1.35, -3.73, 3 * 1.37, 2.7, 0.66);
        masonry(0, 4.05, -3.73, 2 * end, 2.7, 0.66);
      } else for (let i = -6; i <= 6; i++) {
        const opening = gates ? Math.abs(Math.abs(i) - 2) < 1 : Math.abs(i) < 1;
        for (let j = 0; j < 10; j++)
          if (!opening || j > 4)
            put('body_ashlar', i * 1.37 + (j % 2 ? 0.1 : 0), 0.27 + j * 0.54, -3.73, 1.37, 0.541, 0.66);
      }
      for (let i = -6; i <= 6; i++) {
        put('body_ashlar', 1.37 * i, 5.44, -3.73, 1.37, 0.19, 0.91);
        put('body_ashlar', 1.37 * i, 5.811, -3.73, 0.72, 0.59, 0.73);
      }
      for (const x of [-4.27, -1.46, 1.46, 4.27]) {
        if (!map.low) fit('block', x, 0, -3.09, 0.925, 1.07, 1.036, x < 0 ? PI : 0);
        for (const y of [1.1, 3.84, 5.21])
          put('body_ashlar', x, y, -3.06, 0.87, 0.177, 0.82);
        masonry(x, 2.63, -3.06, 0.69, 5.26, 0.63, 0xb3a399);
        if (fit('gateSconce', x, 1.53, -2.563, 0.394, 0.759, 0.21, -PI / 2)) light(x, -2.42, 2.25);
        else torch(x, -2.55, 2.18);
      }
      if (gates) for (const x of [-2.74, 2.74]) {
        put('body_gate', x, 1.25, -3.41, 0.87, 1.12, 0.81);
        for (let j = -3; j <= 3; j++) {
          const a = j * PI / 8;
          const block = put('body_ashlar', x + 0.815 * sin(a), 2.172 + 0.815 * cos(a), -3.287,
            0.315, j ? 0.355 : 0.48, j ? 0.328 : 0.415);
          block.rotation.z = -a;
        }
      }
      if (key === 'tower') {
        if (ending) bell(0, 2.61, -0.63);
        else {
          for (let i = 0; i < 6; i++) put('body_ashlar', 0, 0.118 * i, -1.53 - i * 0.28, 2.64, 0.238, 0.31);
          put(0x44291d, 0, 3.1, -0.6, 3.46, 0.24, 0.4);
          put(0x14121c, 0, 1.71, -4.16, 2.51, 3.34, 0.13);
          const door = put('body_gate', -0.81, 1.64, -2.89, 0.5, 1.1, 0.37);
          door.rotation.y = -1.33;
          const hook = put(0x574330, 0, 2.76, -0.6, 0.47, 0.48, 0.49);
          hook.geometry = own(new T.TorusGeometry(0.43, 0.06, 8, 24));
        }
      }
      if (key === 'crown') {
        place('throne', 0, -2.35, 1.09);
        put(0x832620, 0, 0.023, -0.48, 2.42, 0.046, 4.62);
        const crown = new T.Group();
        crown.name = 'coronation-circlet';
        scene.add(crown);
        const gold = paint(0xecba56);
        gold.side = T.DoubleSide;
        gold.metalness = 0.34;
        gold.roughness = 0.31;
        const band = new T.Mesh(own(new T.CylinderGeometry(0.119, 0.112, 0.042, 40, 1, true)), gold);
        crown.add(band);
        const peak = own(new T.ConeGeometry(0.031, 0.055, 5));
        const gem = own(new T.OctahedronGeometry(0.012));
        for (let i = 0; i < 10; i++) {
          const a = (PI * i) / 5;
          const tip = new T.Mesh(peak, gold);
          tip.position.set(0.112 * sin(a), i % 2 ? 0.027 : 0.038, 0.112 * cos(a));
          crown.add(tip);
          const jewel = new T.Mesh(gem, i % 2 ? gold : paint(0x0d887c));
          jewel.position.set(0.119 * sin(a), 0, 0.119 * cos(a));
          crown.add(jewel);
        }
        props.crown = crown;
      }
    }
  }
  if (kit.outcrops) roadStones({ scene, key, ending, stones, own, map, bank, hill, light });
  else stones.flush();
  const verge = roadside(scene, key, span ? bank : key === 'gates' ? hill : () => 0, kit.verges, map.low);
  if (verge) own(verge);
  if (key === 'tomb3' || (key === 'gates' && ending)) {
    props.handLight = new T.PointLight(0xffaa39, 1.8, 2.4);
    scene.add(props.handLight);
    props.lamp ??= place('lantern', 0, 0, 0.003);
    props.lightGlass = put(0xffcc62, 0, 0, 0, 0.097, 0.132, 0.09);
    props.lightGlass.material.emissive.set(0xffaa21);
  }
  if (key === 'tomb3') props.cup = put('peg', 0, 1.21, -1.21, 0.119, 0.26, 0.119);
  // Project only static, floor-mounted props. Held objects, hanging
  // dressings and moving actors must never leave permanent silhouettes.
  for (const m of scene.children) {
    if (!m.isMesh || m === floor || m.geometry !== box || m.rotation.x || m.rotation.z) continue;
    const { x, y, z } = m.position,
      w = m.scale.x,
      d = m.scale.z;
    if (Math.abs(y - 0.5 * m.scale.y) < 0.04 && w < 6 && d < 6 && m.scale.y > 0.18)
      contacts.stamp(x, z, w + 0.06, d + 0.06, m.rotation.y, 0.46, true);
  }
  if (props.stains) {
    let requested = false;
    update.push(() => {
      const enabled = !!map.bloodEnabled?.();
      if (enabled && !requested && !bloodMaps.tLarge.value) {
        requested = true;
        loadBlood()?.then(ok => { if (ok) map.refreshBlood?.(); });
      }
      props.stains(enabled && !!bloodMaps.tLarge.value);
    });
  }
  return {
    scene,
    own,
    // Keep the established night, interior and tomb lighting intact.
    sun: !dark && ['wolf', 'stair', 'hut', 'moor', 'bridge', 'ropes', 'ash', 'camp', 'gates', 'spring', ...laterShots].includes(key) ? sun : null,
    props,
    verge,
    cloth(t) {
      const kit = map.weather?.assets;
      if (!kit) return;
      if (posts.length) {
        banners ??= standards(scene, posts, kit, own);
        bannerClock = t;
        if (banners && !Object.hasOwn(scene, 'onBeforeRender')) scene.onBeforeRender = (_, __, lens) => banners(bannerClock, lens);
      }
      if (key === 'crown') {
        drapes ??= hangings(scene, [], kit, own, true);
        drapes?.(t);
      }
    },
    tick: (t, f) => update.forEach((run) => run(t, f)),
    dispose() {
      props.steed?.dispose();
      sun.shadow.dispose();
      for (const o of owned) o.dispose();
      scene.clear();
    },
  };
}
export function roadCompany(map, models, detail) {
  let current, set, actors;
  function dispose() {
    actors?.dispose();
    set?.dispose();
    current = actors = set = null;
  }
  function film(camera, frame, calm, clock) {
    const { cue } = frame,
      { speaker, shot } = cue,
      ending = cue.id.includes('e');
    const u = calm ? 0.5 : ease(frame.progress),
      t = calm ? 0 : clock,
      sceneId = shot + ending + (laterShots.includes(shot) ? arrived(models) : '');
    if (current !== sceneId) {
      dispose();
      current = sceneId;
      set = setFor(map, shot, ending, models);
      actors = company(models, { ...detail }, map.weather?.assets);
    }
    const pieces = stageObjects(set,map,shot,ending);
    actors.hide();
    set.tick(t, calm ? { ...frame, progress: 0.5 } : frame);
    const move = shot === 'wolf' && cue.id === '6b1-8',
      trail = cue.id === '6e0-0';
    const insert = shot === 'wolf' && cue.id === '6b1-0';
    const stair = cue.id === '7e0-3',
      shut = cue.id === '7e1-0',
      exit = cue.id === '7e1-5',
      arrival = cue.id === '7e1-6';
    const touch = cue.id === '14e0-1',
      hut = shot === 'hut' && !ending;
    const flee = cue.id === '9e0-7',
      bowl = cue.id === '8e0-3';
    const ridge = cue.id === '7b1-8',
      debate = cue.id === '7b1-6';
    const doorScene = shot === 'ash' && !ending && cue.line >= 6,
      unbolt = cue.line > 6 ? 1 : ease(calm ? 0.5 : frame.progress, 0.32, 0.67);
    const signal = cue.id === '12b1-4',
      mounted = cue.id === '11e0-12' && !!set.props.steed;
    const roster = signal
      ? ['Varen', 'Teodor']
      : mounted
        ? ['Varen', '']
        : doorScene
          ? ['Lene', 'Teodor Mary Tam Brannoc Hedda']
          : shot === 'spring'
            ? ([
                ['Kael', 'Guard'],
                ['Lene', ''],
                ['Mary', 'Brannoc'],
              ][cue.line] ?? layouts.spring)
            : touch
              ? ['Wenna', '']
              : cue.saying
                ? ['Aldwyn', '']
                : laterShots.includes(shot)
                  ? laterCast(cue, ending)
                : shot === 'tomb2' && cue.line >= 6
                  ? ['Ilse', 'Varen']
                  : (layouts[shot + (ending ? 'End' : '')] ?? layouts[shot] ?? ['Brannoc', 'Teodor']);
    const cast = {};
    roster.forEach((line, i) =>
      line
        .split(' ')
        .filter(Boolean)
        .forEach((name, j) => {
          if (
            (shot === 'tomb3' && name === 'Ilse' && cue.line < 2) ||
            (shot === 'camp' && ending && name === 'Varen' && cue.line > 12)
          )
            return;
          if (
            (doorScene && name === 'Lene' && unbolt === 0) ||
            (shot === 'forge' && !ending && name === 'Teodor' && cue.line === 0)
          )
            return;
          if ((ending && name === 'Fenn') || insert || trail || (move && name !== 'Teodor')) return;
          if (
            shot !== 'crown' &&
            speaker &&
            speaker !== 'Aldwyn' &&
            name !== speaker &&
            line.split(' ').includes(speaker)
          )
            return;
          if (((shut || (exit && u > 0.74)) && name === 'Mardek') || (stair && name !== 'Teodor')) return;
          const side = i === 0 ? 1 : -1,
            talk = name === speaker;
          const freeing = shot === 'bridge' && name === 'Kael' && ending;
          const bound = freeing ? 1 - (flee ? ease(u, 0, 0.23) : 0) : 0;
          if (freeing && cue.line > 7) return;
          let x = move ? 0.3 + u * 1.57 : -side * ((bowl ? 0.55 : 0.82) + j * 0.68),
            z = move ? -1.48 : freeing && flee ? -5 * u : -0.05 * j;
          const atDoor = shut && name === 'Varen',
            bow = exit && name === 'Mardek';
          if (doorScene) {
            if (name === 'Lene') {
              x = -0.46;
              z = -0.794 + 0.674 * ease(unbolt, 0.19, 1);
            } else if (j) {
              x = 1.95 + 0.61 * (j - 1);
              z = -1.72 + 0.22 * (j % 2);
            } else {
              x = 1.07;
              z = 0.31;
            }
          }
          if (shot === 'tower' && ending) {
            x = side * -0.87;
            z = 0.06;
          }
          if (shot === 'crown' && name === 'Ilse') {
            x = 1.3;
            z = -0.13;
          }
          if (shot === 'crown' && name === 'Varen') {
            x = -0.52;
            z = 0;
          }
          if (stair) {
            x = -2.5;
            z = -0.86;
          }
          if (atDoor) {
            x = -0.48 + 0.85 * (1 - u);
            z = -3.04;
          }
          if (bow) x -= 4 * ease(u, 0.27, 0.76);
          if (hut && name === 'Wenna') {
            x = -1.23;
            z = -0.22;
          }
          if (hut && name === 'Hedda') {
            x = 0.72;
            z = 0.69;
          }
          if (touch) {
            x = -0.99;
            z = -0.77;
          }
          if ((arrival || cue.id === '11e1-2') && name === 'Ilse') {
            x = -2.96 + 2.14 * u;
            z = -1.73 + 1.73 * u;
          }
          const sit = mounted
            ? 0.66
            : (shot === 'forge' && name === 'Osk') || (shot === 'ash' && ending && name !== 'Teodor')
              ? 1
              : shot === 'moor' && ending && name === 'Brannoc' && cue.line >= 6
                ? cue.line > 6
                  ? 1
                  : ease(u, 0, 0.64)
                : 0;
          const kneel =
            cue.id === '13e0-7'
              ? 0.24 * ease(u, 0.19, 0.71)
              : shot === 'spring' && name === 'Hedda' && cue.line >= 4
                ? 1
                : shot === 'crown' && name === 'Varen' && cue.line === 0
                  ? 1 - ease(u, 0.46, 0.93)
                  : humbled(cue, ending, name, u);
          const p = actors.place(
            name,
            x,
            z,
            hut && name === 'Hedda'
              ? -1.69
              : atDoor
                ? PI
                : touch
                  ? -1.67
                  : stair
                    ? 1.35
                    : move
                      ? -PI / 2
                      : freeing && flee
                        ? PI * u * 1.5
                        : debate && name === 'Teodor'
                          ? 0.72
                          : side * 0.8,
            t,
            {
              walk:
                doorScene && name === 'Lene' && unbolt < 1
                  ? 0.48 * sin(2 * PI * ease(unbolt, 0.19, 1))
                  : cue.id === '13b1-4' && name === 'Varen'
                  ? 0.76
                  : (cue.id === '11e0-3' && name === 'Varen') || (cue.id === '11e1-2' && name === 'Ilse')
                    ? 0.52 * sin(PI * 6 * u)
                    : arrival || bow
                      ? 0.52 * sin(5 * PI * u)
                      : move
                        ? 0.55 * sin(u * PI * 4)
                        : flee && freeing
                          ? 0.91 * sin(u * PI * 8)
                          : 0,
              lean: bow ? 0.62 * (1 - ease(u, 0.24, 0.49)) : move ? 0.32 : bowl ? 0.17 : 0,
              sit,
              kneel: bound || kneel,
              saddle: mounted ? 0.41 : 0,
              calm,
              cue,
              // Sayings play at 720 ms. Lip curves include the usual 260 ms lead.
              elapsed: frame.time - (cue.saying ? 0.46 : 0),
              mouth: frame.mouth,
              talk,
              look:
                cue.id === '10b1-4'
                  ? -0.39
                  : shot === 'council' && name === 'Mardek' && cue.line === 0
                    ? 0.71 - 1.44 * u
                    : cue.id === '10b1-3'
                      ? -0.24 * ease(u, 0.1, 0.7)
                      : stair
                        ? 0.71
                        : ridge
                          ? 0.7 - 1.45 * u
                          : debate && name === 'Teodor'
                            ? 0.46
                            : side * 0.42,
              down:
                shot === 'forge' && name === 'Osk' && !speaker
                  ? 0.04 + u * 0.46
                  : shot === 'ash' && name === 'Lene'
                    ? 0.19
                    : touch || (shot === 'hut' && ending)
                      ? 0.19
                      : ridge
                        ? -0.43
                        : name === 'Mary'
                          ? -0.31
                          : shot === 'wolf' && name !== 'Teodor'
                            ? 0.17
                            : 0.035,
              gesture: talk && !calm ? 0.5 * sin(PI * u) : 0,
            },
          );
          if (shot === 'moor' && !ending) {
            p.position.y = -0.3;
            if (!speaker && !cue.saying) p.rotation.y = side * 2.49;
          }
          if (ridge) p.rotation.y = side * (1.76 + 1.03 * ease(u, 0.05, 0.68));
          if (shot === 'bridge' && !ending && !cue.saying) {
            if (name === 'Ungar') {
              p.position.set(-0.45, 0, -4.3);
              p.rotation.y = -0.23;
            } else {
              p.position.z = 0.54;
              p.rotation.y = 2.83;
            }
          }
          if (stair) p.position.y = 1.71;
          if ((arrival || cue.id === '11e1-2') && name === 'Ilse') p.position.y = (1 - u) * 0.68;
          if (shot === 'crown' && name === 'Varen') p.position.y = -0.46 * kneel;
          if (shot === 'tower' && ending) {
            p.position.x = -side * 0.68;
            p.rotation.y = side * (0.93 + 0.58 * (cue.line >= 5 ? 1 : 0));
            if (cue.line >= 7) {
              const bend = cue.line === 7 ? ease(u,.19,.71) : cue.line === 8 ? 1-ease(u,0,.62) : 0;
              // Transfer weight through bent legs, keeping the boots on the floor.
              for (const j of [4,8]) {
                p.performanceRig.b[j].rotation.x -= .38*bend;
                p.performanceRig.b[j+1].rotation.x += .76*bend;
              }
              p.position.y = -.062*bend;
            }
          }
          if (cue.id === '13b1-4' && name === 'Varen') p.position.z = 0.47;
          if (shot === 'spring') {
            if (name === 'Kael') {
              p.position.set(2.21, 0, -1.96);
              p.rotation.y = -1.19;
            }
            if (name === 'Guard') p.position.set(-1.1, 0, -0.06);
            if (name === 'Mary' || name === 'Hedda' || name === 'Brannoc') p.position.set(0.53 - side * 0.39, 0, 0.52);
            if (cue.line >= 4) {
              p.rotation.y = 0.48 * side;
              p.position.y = -0.44 * kneel;
              p.position.x = 0.53 - side * 0.29;
            }
          }
          if (shot === 'camp' && !ending && !cue.saying) {
            p.rotation.y = side * (cue.line === 0 ? 2.68 : 1.62);
            if (name === 'Hedda') p.position.z = 0.82;
          }
          if (shot === 'council' && name === 'Mardek' && cue.line === 0) p.rotation.y = -2.04 - u * 1.66;
          if (shot === 'camp' && ending && name === 'Varen') {
            const k = cue.line < 3 ? 0 : cue.line === 3 ? u : 1;
            p.position.set(-2.82 + 2.05 * k, 0, 1.28 - 1.29 * k);
            p.rotation.y = cue.line === 10 ? 0.89 + u * 2.1 : cue.line === 11 ? 2.99 : 1.02;
          }
          if (shot === 'forge' && name === 'Osk') {
            p.position.x = -0.61;
            p.position.z = -0.21;
            p.rotation.y = 1.17;
          }
          if (shot === 'ash' && !cue.saying) {
            p.rotation.y = side * (doorScene && name === 'Lene' ? 0.69 : 1.14);
            if (cue.id === '10b1-3' || cue.id === '10b1-4')
              p.rotation.y += (-1.37 - side * 1.14) * (cue.line === 4 ? 1 : ease(u, 0.1, 0.72));
            if (ending && name === 'Teodor') p.position.z = -0.32 * (cue.line === 4 ? u : cue.line > 4 ? 1 : 0);
          }
          if (name === 'Lieutenant') p.position.y = -0.46 * kneel;
          if (!p.parent) set.scene.add(p);
          if (freeing) {
            p.position.y = -0.447 * bound;
            p.position.z = z;
          }
          if (sit) p.position.y = -0.37 * sit;
          if (sit && shot === 'moor') p.position.x -= 0.19 * sit;
          if (mounted) p.rotation.y = PI / 2;
          if (shot === 'gates' && ending) p.rotation.y = side * 0.99;
          if (signal) {
            p.position.set(
              name === 'Varen' ? 2.42 : -0.65,
              name === 'Varen' ? 5.4 : 0,
              name === 'Varen' ? -3.51 : 0.51,
            );
            p.rotation.y = name === 'Varen' ? -0.52 : 2.64;
          }
          cast[name] = p;
        }),
    );
    set.scene.updateMatrixWorld(true);
    if (set.props.stone) {
      const dx = move ? u * 1.57 : cue.id === '6b1-9' || cue.id === '6b1-10' || cue.id === '6b1-11' ? 1.57 : 0;
      set.props.stone.position.x = dx;
      if (move) {
        for (const side of [-1, 1]) actors.grasp('Teodor', V(dx - 0.28, 1.148, -1.45 + side * 0.135), 1, side);
        set.props.stone.position.x = actors.palm('Teodor', -1).x + 0.29;
      }
    }
    if (shut) actors.grasp('Varen', V(-1.24 + 0.96 * (1 - u), 1.5, -3.36), 1, 1);
    if (set.props.plate) {
      const visible = !!cast.Ilse && shot !== 'tomb3';
      for (const part of ['plate', 'lamp']) if (set.props[part]) set.props[part].visible = visible;
      if (visible) {
        const c = cast.Ilse.position;
        actors.grasp('Ilse', V(c.x + 0.54, c.y + 1.15, c.z + 0.13), 1, 1);
        set.props.plate.position.copy(actors.palm('Ilse', 1));
        if (set.props.lamp) set.props.lamp.position.copy(actors.palm('Ilse', -1)).y -= 0.24;
      }
    }
    if (hut && !pieces.tools) {
      actors.grasp('Wenna', V(-0.77, 1, -0.08), 1, 1);
      const hand = actors.palm('Wenna', 1);
      set.props.spear.position.copy(hand);
      set.props.spear.position.y = 1.19;
      set.props.head.position.copy(set.props.spear.position);
      set.props.head.position.y += 1.26;
    }
    if (touch) {
      actors.grasp('Wenna', V(-1.36, 1.03, -0.976), 1, 1);
      const hand = actors.palm('Wenna', 1);
      set.props.mark.position.set(hand.x + 1.4, hand.y - 0.78, hand.z + 0.966);
    } else if (set.props.mark) set.props.mark.position.set(0, 0, 0);
    const memorial = set.props.mark;
    if (memorial?.userData.foot) memorial.userData.foot.visible = Math.abs(memorial.position.y)<.01;
    if (shot === 'ropes' && cast.Teodor) {
      const rope = set.props.right;
      set.props.left.position.x = -0.3;
      set.props.left.position.z = -0.26;
      actors.grasp('Teodor', V(0.55, 1.47, -0.46), 1, -1);
      const palm = actors.palm('Teodor', -1);
      rope.position.x = palm.x;
      rope.position.z = palm.z;
    }
    if (set.props.bowl) {
      set.props.bowl.visible = cue.line >= 3;
      const pass = cue.line < 3 ? 0 : cue.line > 3 ? 1 : u;
      const seated = cue.line < 6 ? 0 : cue.line === 6 ? u : 1;
      const target = V(0.31 - pass * 0.62, 1.15 + 0.09 * sin(pass * PI) - 0.23 * seated, 0.28);
      for (const [n, side, k] of [
        ['Teodor', -1, 1 - ease(pass, 0.6, 1)],
        ['Brannoc', 1, ease(pass, 0, 0.4)],
      ]) {
        actors.grasp(n, target.clone().add(V(0.076, 0, 0.095)), k, 1);
        actors.grasp(n, target.clone().add(V(-0.076, 0, -0.095)), k, -1);
      }
      const middle = (name) => actors.palm(name, 1).lerp(actors.palm(name, -1), 0.5);
      set.props.bowl.position.copy(middle('Teodor')).lerp(middle('Brannoc'), ease(pass, 0.33, 0.67));
      if (set.props.pack)
        set.props.pack.position.set(-0.98 - 0.36 * ease(seated, 0, 0.6), 1.14 * (1 - ease(seated, 0.24, 0.82)), -0.16 + 0.73 * ease(seated, 0, 0.55));
    }
    if (set.props.cord) {
      const tied = cue.line < 6;
      set.props.cord.visible = tied;
      if (tied && cast.Kael) {
        actors.grasp('Kael', V(-0.443, 0.756, 0.25), 1);
        actors.grasp('Kael', V(-0.546, 0.756, 0.352), 1, -1);
        const left = actors.palm('Kael', -1), right = actors.palm('Kael', 1);
        const across = right.clone().sub(left);
        const forward = across.clone().normalize().cross(V(0, 1, 0));
        set.props.cord.position.copy(left).lerp(right, 0.5).addScaledVector(forward, -0.086);
        set.props.cord.rotation.y = Math.atan2(forward.x, forward.z);
        set.props.cord.scale.set(0.067 + across.length() * 0.5, 0.072, 0.10);
      }
    }
    if (shot === 'forge' && cast.Osk)
      for (const side of [-1, 1]) actors.grasp('Osk', V(-0.196, 1.014, -0.13 - side * 0.14), 1, side);
    if (shot === 'ash' && ending && cast.Teodor) {
      set.props.right.position.copy(set.props.right.userData.hang);
      const k = cue.line === 4 ? ease(u, 0.11, 0.79) : cue.line > 4 ? 1 : 0;
      actors.grasp('Teodor', V(0.54, 1.26, -0.59), k, -1);
      const rope = set.props.right,
        h = actors.palm('Teodor', -1);
      rope.position.x += k * (h.x - rope.position.x);
      rope.position.z += k * (h.z - rope.position.z);
    }
    if (set.props.steed) {
      set.props.steed.root.visible = mounted;
      if (mounted) set.props.steed.ride(cast.Varen, actors, 5.42 * u, t, calm ? 0 : sample(0, t));
    }
    if (set.props.cup && !pieces.cup) {
      const down = cue.line < 6 ? 0 : cue.line === 6 ? u : 1;
      actors.grasp('Varen', V(0.56, 1.29, -0.26), 1 - down, -1);
      set.props.cup.position.copy(actors.palm('Varen', -1)).lerp(V(0.62, 1.19, -1.32), down);
    }
    if (set.props.crown && cue.line === 0) {
      const hand = V(0.16, 1.07 + u * 0.22, 0.14);
      actors.grasp('Teodor', hand, ease(u, 0.39, 0.58), -1);
      actors.grasp('Varen', hand, ease(u, 0.39, 0.58), 1);
    }
    if (shot === 'tower' && ending) {
      const ring =
        cue.line === 7
          ? sin(frame.progress * PI * 3.2) * ease(u, 0.01, 0.23)
          : cue.line === 8
            ? -sin(u * PI * 3.1 + 0.63) * (1 - u)
            : cue.line === 9
              ? 0.42 * sin(u * PI * 2)
              : 0;
      const pull = cue.line === 7 ? ease(u, 0.14, 0.81) : cue.line >= 8 ? 1 : 0;
      set.props.gong.rotation.z = 0.41 * ring;
      if(!pieces.ropes) for (const [n, side, rope] of [
        ['Varen', 1, set.props.left],
        ['Teodor', -1, set.props.right],
      ]) {
        const reach = side < 0 || cue.line > 5 ? 1 : cue.line === 5 ? ease(u) : 0;
        const hand = V(-side * 0.29, 1.83 - 0.99 * pull + 0.045 * ring, 0.15);
        actors.grasp(n, hand, reach, side);
        rope.position.x = T.MathUtils.lerp(hand.x, actors.palm(n, side).x, reach);
        rope.position.y = 1.67 - 0.11 * pull;
        rope.position.z = T.MathUtils.lerp(hand.z, actors.palm(n, side).z, reach);
      }
    }
    if (hut && !pieces.tools && cast.Hedda)
      for (const side of [-1, 1]) actors.grasp('Hedda', V(0.61, 0.83, 0.69 + side * 0.21), 0.87, side);
    if (set.props.handLight) {
      const { lamp, handLight, lightGlass } = set.props;
      handLight.visible = lightGlass.visible = !!cast.Ilse;
      if (lamp) lamp.visible = !!cast.Ilse;
      if (cast.Ilse) {
        const c = cast.Ilse.position;
        actors.grasp('Ilse', V(c.x + 0.45, c.y + 1.23, c.z + 0.21), 1, 1);
        lightGlass.position.copy(actors.palm('Ilse', 1)).y -= 0.167;
        handLight.position.copy(lightGlass.position);
        if (lamp) lamp.position.copy(lightGlass.position).y -= 0.123;
      }
    }
    if (signal) {
      actors.grasp('Teodor', V(-1.14, 2.21, 0.28), ease(u, 0.4, 0.76), 1);
      actors.grasp('Varen', V(3.13, 7.63, -3.51), ease(u, 0, 0.43), 1);
    }
    if (shot === 'spring') {
      set.props.supper.visible = cue.line === 2;
      set.props.marker.visible = cue.line === 0;
      if (cue.line === 2 && !pieces.bowl) {
        const grip = V(0.74 - 0.38 * u, 0.98, 0.61);
        actors.grasp('Brannoc', grip, 1, -1);
        actors.grasp('Mary', grip, ease(u, 0.38, 0.79));
        set.props.supper.position.copy(actors.palm('Brannoc', -1)).lerp(actors.palm('Mary', 1), ease(u, 0.56, 0.96));
      }
    }
    const sheltered = shot.startsWith('tomb') || ['crown','orders','hut','forge'].includes(shot);
    const rain = layers(cue.id).weather;
    const wet = !!rain && !retained[rain] && !sheltered;
    // Resolve facial landmarks and head turns before sampling hair and beard roots.
    if (map.weather?.assets.iris0) perform(cast, map.weather.assets, frame, clock, calm, sheltered);
    // Pose props after head turns, but before the cloth and beard sample the skin.
    pieces.pose({actors,cast,t,cue,u:calm?.5:frame.progress});
    actors.dress(sheltered ? t * .36 : t, sheltered ? .14 : 1, wet, shot);
    const target = cast[speaker],
      portrait = camera.aspect < 1.02;
    let at = V(-0.51 + u, 2.32, portrait ? 8 : 5.35),
      aim = V(0, 1.13, -0.46),
      fov = 39;
    if (target) {
      const { x, z } = target.position,
        sign = x > 0 ? -1 : 1;
      const eye = target.position.y + target.scale.y * (target.userData.eyeHeight ?? 0.914);
      const close = cue.line % 3 !== 1;
      const distance = (close ? 1.84 : 2.66) * (portrait ? 1.26 : 1);
      aim = V(x + sign * (portrait ? 0.07 : 0.17), eye - (close ? 0.14 : 0.25), z);
      at = V(x + sign * distance * 0.63, eye + 0.09 * (0.5 - u), z + distance * (0.78 - 0.09 * u));
      fov = close ? 34 : 40;
      if (debate) {
        at = V(1.64, 1.63, 1.74);
        aim = V(0.95, 1.49, 0);
      }
      if (cue.id === '6e0-4') {
        at = V(-0.1, 1.52, 3.8);
        aim = V(0.5, 1.12, -0.2);
        fov = 38;
      }
    } else if (trail) {
      aim = V(0.2, 0, -3.85);
      at = V(1.92, 3.71, -2.21 - u * 0.47);
      fov = 49;
    } else if (move) {
      aim = V(-0.19 + u * 1.57, 1, -1.4);
      at = V(-0.93 + u * 0.55, 1.48, 1.03);
      fov = 39;
    } else if (bowl) {
      aim = V(0, 1.15, 0.03);
      at = V(0, 1.46, 2.08);
      fov = 42;
    } else if (cue.id === '7b1-1') {
      at = V(3.29 + 0.4 * u, 2.57, -0.51);
      aim = V(3.86, 3.04, -1.8);
      fov = 43;
    } else if (cue.id === '7b1-0') {
      at = V(-2, 2.01, 6.8);
      aim = V(-1, 2, -2);
      fov = 44;
    } else if (shot === 'bridge' || shot === 'ropes') {
      at = V(-1 + u, 2.22, 6.7);
      aim = V(0, 1.47, -1.75);
      fov = 39;
    } else if (cue.id === '8b1-0') {
      at = V(-0.37 + u, 1.35, 0.08);
      aim = V(0.54, 0.45, -2);
      fov = 42;
    } else if (insert) {
      aim = V(-0.34, 0.69, -1.45);
      at = V(0.24 - 0.46 * u, 1.07, 1.03 - 0.3 * u);
    }
    if (stair) {
      at = V(-0.7, 3.3, 2.48);
      aim = V(-2.5, 2.5, -0.89);
      fov = 38;
    }
    if (shut) {
      at = V(-3.4, 2.19, -1.68);
      aim = V(-0.56, 1.56, -3.27);
      fov = 48;
    }
    if (exit || arrival) {
      at = V(-0.19, 2.15, 4.75);
      aim = V(-0.36, 1.27, -1.42);
      fov = 41;
    }
    if (touch) {
      at = V(-1.83, 1.36, 0.58);
      aim = V(-1.39, 1.03, -0.97);
      fov = 40;
    }
    if (hut) {
      at = speaker ? V(-2.19, 1.83, 0.036) : V(-0.94, 1.72, 5.31);
      aim = speaker ? V(0.12, 1.53, 0.67) : V(-1.16, 1.21, -0.83);
      fov = speaker ? 62 : 36;
    }
    if (cue.id === '14e0-0') {
      at = V(1.41 - u, 2.91, 9.93);
      aim = V(-1.04, 3.32, -2.24);
      fov = 39;
    }
    if (ending && shot === 'hut' && speaker === 'Hedda') {
      at = V(-2.33, 1.71, 2.75);
      aim = V(-1.12, 1.08, -0.47);
      fov = 41;
    }
    if (cue.id === '6b1-1') {
      at = V(-0.04, 1.03, 1.38);
      aim = V(-0.75, 1, 0);
      fov = 36;
    }
    if (ridge) {
      at = V(0.22, 1.93, 3.04);
      aim = V(0.31, 1.37, 0);
      fov = 41;
    }
    if (shot === 'moor' && !ending && !cue.saying) {
      at = V(-0.33 + u * 0.34, 1.97, 3.66);
      aim = V(0, 0.8, -0.46);
      fov = 39;
    }
    if (shot === 'moor' && ending && cue.line >= 3) {
      at = V(-0.5 + u * 0.33, 1.54, 3.13);
      aim = V(0, 0.89, 0);
      fov = 39;
    }
    if (shot === 'bridge' && !ending && !cue.saying) {
      if (!speaker) {
        at = V(4.78, 3.21, 4.65 - u);
        aim = V(0.21, 1.29, -2.21);
        fov = 46;
      } else {
        const far = speaker === 'Ungar',
          wide = cue.line === 1;
        const x = target.position.x;
        at = far ? V(x + 0.71, 1.79, -2.46 - (wide ? -0.61 : 0.19) * u) : V(x - 0.85, 1.57, -1.14);
        aim = V(x, far ? 1.71 : 1.51, target.position.z);
        fov = wide ? 43 : 34;
      }
    }
    if (shot === 'stair' && speaker === 'Wenna' && !ending) {
      at = V(0.24, 1.50, 1.14 - 0.13 * u);
      aim = V(-0.75, 1.42, 0);
      fov = 33;
    }
    if (shot === 'bridge' && ending && cue.line === 5) {
      at = V(0.26, 1.31, 1.06 - 0.08 * u);
      aim = V(-0.77, 1.12, 0);
      fov = 33;
    }
    if (shot === 'bridge' && ending && cue.line === 0) {
      at = V(0, 1.39, 3.4);
      aim = V(-0.21, 1, 0);
      fov = 38;
    }
    if (shot === 'ropes') {
      at = V(-0.31, 1.78, 3.97);
      aim = V(0, 1.51, -0.51);
      fov = 42;
    }
    if (shot === 'gates' && !speaker) {
      at = V(0.6, 2.22, 7.2);
      aim = V(0, 1.93, -2.1);
      fov = 44;
    }
    if (shot === 'forge' && !speaker) {
      at = V(0.45, 1.84, 2.84);
      aim = V(-0.12, 1.13, 0);
      fov = 41;
    }
    if (shot === 'tower' && !speaker) {
      at = V(-0.38 + 0.7 * u, 1.73, 4.87);
      aim = V(0, 1.66, -0.31);
      fov = 43;
    }
    if (shot === 'crown') {
      at = V(0.44, 1.88, 3.18);
      aim = V(0.25, 1.29, 0);
      fov = 43;
    }
    if (shot === 'spring') {
      at = V(-0.15, 2.08, 4.4);
      aim = V(0, 1.11, -0.54);
      fov = 41;
    }
    if (shot === 'ash' && !cue.saying) {
      if (!speaker) {
        if (doorScene) {
          at = V(0.49 - u * 0.52, 1.42, 4.35 - u * 0.34);
          aim = V(1.21 - u * 0.12, 1.14, -0.84);
          fov = 41;
        } else if (ending) {
          at = V(1.54 - u * 1.72, 1.42, 4.25 - u * 0.38);
          aim = V(0.06, 1.33, -0.46);
          fov = 43;
        } else {
          at = V(0.31 - u, 1.6, 4.8);
          aim = V(0.11, 1.17, -0.13);
          fov = 38;
        }
      } else if (speaker === 'Mary') {
        at = V(-1.83, 1.18, 0.77);
        aim = V(-1.52, 1.07, -0.05);
        fov = 36;
      } else if (speaker === 'Lene' && doorScene) {
        at = V(-0.32, 1.40, 1.785 - 0.10 * u);
        aim = V(-0.46, 1.31, -0.49);
        fov = 36;
      } else if (ending || doorScene) {
        const { x, y, z } = target.position;
        aim = V(x - Math.sign(x) * 0.12, 1.43 + y, z);
        at = V(x - Math.sign(x) * 0.39, 1.58 + y, z + 1.29 - 0.11 * u);
        fov = 33;
      }
    }
    if (shot === 'forge') {
      if ((ending && speaker) || cue.line === 1) {
        at = V(0.03, 1.54, 2.21);
        aim = V(0.07, 1.14, -0.08);
        fov = 38;
      } else if (speaker === 'Osk' && cue.line === 3) {
        at = V(0.27, 1.51, 0.91 - 0.08 * u);
        aim = V(-0.56, 1.16, -0.21);
        fov = 32;
      } else if (speaker === 'Teodor') {
        at = V(0.22, 1.54, 1.16);
        aim = V(0.78, 1.44, 0);
        fov = 31;
      } else {
        const dist = ending ? 2.53 - u * 1.21 : cue.line === 5 ? 1.53 - u * 0.44 : cue.line === 3 ? 1.23 : 1.25;
        at = V(-0.14, cue.line === 0 && !ending ? 1.95 : 1.56, dist);
        aim = V(-0.34, 1.09, -0.21);
        fov = 38;
      }
    }
    if (shot === 'camp' && !ending && !cue.saying) {
      if (!speaker) {
        at = V(0.16 + u * 0.82, 3.39, 4.19);
        aim = V(-0.18, 1.11, -5.26);
        fov = 44;
      } else {
        const { x, z } = target.position;
        at = V(x - Math.sign(x) * 0.64, 1.59, z + 1.39);
        aim = V(x, 1.44, z);
        fov = 33;
      }
    }
    if (shot === 'council' && !speaker) {
      at = V(-0.44, 1.63, 3.91 - u);
      aim = V(-2.03 + u * 1.83, 1.73, -1.13);
      fov = 34;
    }
    if (cue.id === '11e0-3') {
      at = V(-0.21, 1.82, 6.16 - u);
      aim = V(-0.31, 1.14, 0.41);
      fov = 39;
    }
    if (cue.id === '11e0-10') {
      at = V(-0.57, 1.68, 2.18);
      aim = V(-0.48, 1.22, -0.08);
      fov = 36;
    }
    if (mounted) {
      at = V(-0.42 + u, 1.55, 6.14);
      aim = V(0, 1.42, 1.59);
      fov = 38;
    }
    if (shot === 'tomb3' && speaker) {
      const { x, z } = target.position;
      at = V(x * 0.58, 1.5, z + 1.39);
      aim = V(x * 0.91, 1.4, z);
      fov = 35;
    }
    if (shot === 'gates' && !cue.saying) {
      if (signal) {
        at = V(-0.52, 1.13, 2.47);
        aim = V(0.67, 3.18, -0.37);
        fov = 48;
      } else if (!ending && !speaker) {
        at = V(5.2 - u * 4, -0.82 + 2.7 * u, 18.2 - 3.6 * u);
        aim = V(0, 4.12 + 0.61 * u, -3);
        fov = 54;
      } else if (speaker || cue.id === '12e0-6') {
        const person = target ?? cast.Ilse;
        const { x, z } = person.position;
        at = V(x * 0.71, 1.54, z + (speaker ? 1.24 : 0.82));
        aim = V(x * 0.93, 1.51, z);
        fov = 31;
      } else {
        at = V(0.51 - u, 1.53, 3.62);
        aim = V(0, 1.23, -0.48);
        fov = 39;
      }
    }
    if (cue.id === '13b1-0') {
      const d = ease(u, 0.21, 0.84);
      at = V(-0.09 - 0.55 * d, 2.78 - 0.99 * d, 0.49 + 4.18 * d);
      aim = V(0.22 * d, 2.73 - 1.48 * d, -0.62 - d);
      fov = 36 + 6 * d;
    }
    if (cue.id === '13b1-1') {
      at = V(-0.51, 1.55, 1.28);
      aim = V(-0.81, 1.42, 0);
      fov = 35;
    }
    if (cue.id === '13b1-4') {
      at = V(-1.14, 0.56, 3.36);
      aim = V(0.04, 0.85, -0.04);
      fov = 41;
    }
    if (shot === 'tower' && ending && !speaker) {
      at = V(-0.18 + u * 0.42, 1.51, 4.02);
      aim = V(0, 1.58, 0);
      fov = 46;
    }
    if (shot === 'crown') {
      at = V(0.17, 1.52, 3.11);
      aim = V(0.31, 1.12, -0.13);
      fov = 42;
    }
    if (shot === 'spring') {
      if (cue.line === 0) {
        at = V(0.47, 1.77, 3.92);
        aim = V(0.29, 1.13, -1.42);
        fov = 42;
      }
      if (cue.line === 2) {
        at = V(0.46, 1.48, 2.96);
        aim = V(0.47, 1.14, 0.52);
        fov = 42;
      }
      if (cue.line === 3) {
        at = V(1.62, 4.45 + u, -5.3);
        aim = V(-0.23, 0.38, -9.42);
        fov = 47;
      }
      if (cue.line >= 4) {
        at = V(0.49, 1.18, 1.72);
        aim = V(0.51, 1.086, 0.51);
        fov = 34;
      }
    }
    // Keep the hands and the object in the same frame during silent actions.
    // Portrait framing keeps the original wider views.
    if (!portrait) {
      if (cue.id === '7b1-1' && pieces.markers) {
        at = V(4.37 + .32*u, 2.76 + .41*u, -.17 - .36*u);
        aim = V(4.22 + .21*u, 2.835 + .125*u, -1.68);
        fov = 39 - 6*u;
      }
      if (cue.id === '14b0-1' && pieces.tools) {
        at = V(-1.15 + .16*u, 1.31 + .03*u, 1.66 + .17*u);
        aim = V(.509, 1.155 + .07*u, .726);
        fov = 50 - 5*u;
      }
      if (cue.id === '11e0-0' && pieces.cloak) {
        at = V(.022 - .715*u, 1.44 - .587*u, .54 - .369*u);
        aim = V(-.53 - .045*u, .081, -1);
        fov = 38 + 4*u;
      }
      if (cue.id === '11e1-6' && pieces.cup) {
        at = V(-.64, 1.58 + .15*u, .68 - .45*u);
        aim = V(.635, 1.314 - .117*u, -.32 - .696*u);
        fov = 31 - 6*u;
      }
      if (cue.id === '13e0-5' && pieces.ropes) {
        at = V(.63 - .85*u, 1.56 + .14*u, 2.56 - .37*u);
        aim = V(0, 1.49 + .093*u, .06);
        fov = 42 - 6*u;
      }
      if (cue.id === '13e0-7' && pieces.ropes) {
        at = V(-.325 + .56*u, 1.65 + .12*u, 2.42 + 1.29*u);
        aim = V(0, 1.534 + .22*u, -.177);
        fov = 53 + 2*u;
      }
      if (cue.id === '13e1-0') {
        const close = ease(frame.progress,0,.47), wide = ease(frame.progress,.28,.64);
        at.lerp(V(.439-.354*close,1.875-.136*close,1.64+.137*close),1-wide);
        aim.lerp(V(.868-.126*close,1.716-.126*close,.01),1-wide);
        fov = T.MathUtils.lerp(29+4*close,42,wide);
      }
      if (cue.id === '13e2-2' && pieces.bowl) {
        at = V(.52+.24*u,1.31+.028*u,2.49-.31*u);
        aim = V(.598-.128*u,1.058-.076*u,.676);
        fov = 53-13*u;
      }
    }
    const later = laterShots.includes(shot) && laterView(cue, ending, u);
    if (later) [at, aim, fov] = later;
    camera.position.copy(at);
    set.cloth(t);
    set.verge?.tick(t, camera);
    camera.lookAt(aim);
    camera.fov = fov;
    camera.near = 0.04;
    camera.updateProjectionMatrix();
    return { ensemble: { cast, actors, steed: set.props.steed, lantern: set.props.lightGlass ?? set.props.lamp }, scene: set.scene, sky: set.sun ? set : null, distance: at.distanceTo(aim) };
  }
  return { film, dispose };
}
