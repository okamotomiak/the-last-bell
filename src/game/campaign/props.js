// Campaign-only set dressing. No meshes from these packs enter the siege simulation.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { ford } from './land.js';
import { plantBeds } from './foliage.ts';
import { stonework, vergeBeds } from './verges.js';
import { wildflowers } from './wildflowers.js';

export async function loadProps(groups = ['road', 'court', 'mill', 'ford', 'abbey', 'flora', 'crossing']) {
  const props = {};
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  await Promise.all(
    groups.map(async (group) => {
      try {
        const { scene, animations } = await loader.loadAsync('/campaign/' + group + '.glb');
        for (const root of scene.children) {
          const key = root.userData.prop;
          if (!key) continue;
          root.traverse((o) => {
            if (!o.isMesh) return;
            o.castShadow = o.receiveShadow = true;
            if (o.isSkinnedMesh) o.frustumCulled = false;
            if (o.material.map) o.material.map.anisotropy = 4;
          });
          props[key] = root;
        }
        if (group === 'road') props.walk = animations[0];
      } catch {
        // Each location has its own fallback, including interrupted downloads.
      }
    }),
  );
  return props;
}

// Load only on the road to the later chapters. Each finish can fall back independently.
let furnishings;
export function lateProps() {
  async function finish(key) {
    const loader = new T.TextureLoader();
    const [map, normalMap] = await Promise.all(['Diffuse', 'nor_gl'].map(async (kind) => {
      const texture = await loader.loadAsync('/campaign/' + key + '_' + kind + '.webp').catch(() => null);
      if (texture) {
        texture.wrapS = texture.wrapT = T.RepeatWrapping;
        texture.anisotropy = 4;
        if (kind === 'Diffuse') texture.colorSpace = T.SRGBColorSpace;
      }
      return texture;
    }));
    return map ? { map, normalMap } : null;
  }
  return furnishings ??= Promise.all([
    loadProps(['furnishings']), finish('castle_wall_slates'), finish('mossy_cobblestone'),
  ]).then(([pieces, wallMaps, pavingMaps]) => ({ ...pieces, wallMaps, pavingMaps }));
}

// Origins for static pieces are centred on the floor in the offline pack.
// Preserve the source transforms inside the wrapper, including quantization.
export function prop(parent, props, key, x, y, z, scale = 1, yaw = 0) {
  const source = props?.[key];
  if (!source) return null;
  const root = new T.Group();
  root.name = key;
  root.position.set(x, y, z);
  root.rotation.y = yaw;
  root.scale.setScalar(scale);
  root.add(key === 'team' || key === 'stallion' ? clone(source) : source.clone());
  parent.add(root);
  return root;
}

export function palace(scene, props, vase) {
  const place = (...args) => prop(scene, props, ...args);
  const seat = place('throne', 0, -0.92, -2.02, 1.08);
  const oak = place('oak', -2.62, -0.92, -2.18, 0.75, -1.21);
  const order = place('order', -1.23, 0.009, -0.27, 0.014, -0.18);
  const instrument = place('instrument', 1.81, 0.006, 0.43, 0.00178, 1.14);
  for (const s of [-1, 1]) {
    place('chandelier', s * 2.51, 1.24, -1.89, 0.029);
    place('sconce', s * 0.95, 0.82, -2.63, 0.011);
  }
  // The live backup uses a shorter high table and its own cup path. Keep
  // the coronation dressing together so nothing survives the cut to wine.
  const feast = new T.Group();
  feast.name = 'coronation';
  feast.visible = false;
  scene.add(feast);
  const set = (...args) => prop(feast, props, ...args);
  set('oak', 0, -0.92, -1.95, 0.845, -Math.PI / 2);
  set('instrument', -2.13, 0.003, 0.68, 0.00145, 1.23);
  set('order', 1.08, 0.003, -0.392, 0.0116, 0.13);
  for (const side of [-1, 1]) {
    set('throne', side * 1.334, -0.92, -1.788, 0.755, -side * 0.14);
    if (vase && (props?.daisy || props?.foxglove)) {
      const vessel = vase.clone();
      vessel.position.set(side * 2.31, 0, -0.345);
      feast.add(vessel);
    }
    set('foxglove', side * 2.31, 0.122, -0.345, 0.606, side * 0.88);
    set('daisy', side * 2.31, 0.127, -0.345, 0.222);
  }
  for (let i = -8; i <= 8; i++) {
    if (i === 0) continue; // Leave the embroidered bell on the runner visible.
    const x = 0.28 * i,
      y = -0.09 - 0.043 * (1 - Math.cos(x * 3.85));
    const fern = set('fern', x, y, 1.28, 0.029);
    if (fern) fern.rotation.set(1.51, 0.18 * Math.sin(i), 0);
    if (i % 3 === 0) {
      const flowers = set('daisy', x, y, 1.332, 0.139);
      if (flowers) flowers.rotation.x = 1.08;
    }
  }
  return (throne, family) => {
    feast.visible = family;
    if (seat) seat.visible = throne;
    if (oak) oak.visible = !family;
    if (instrument) instrument.visible = !family;
    if (order) order.visible = throne;
  };
}

function caravan(parent, props) {
  if (!props.team || !props.cart || !props.walk) return;
  const train = new T.Group();
  parent.add(train);
  const pair = prop(train, props, 'team', 0, 0.042, 0, 0.403, -Math.PI / 2);
  const mixer = new T.AnimationMixer(pair);
  mixer.clipAction(props.walk).play();
  const wagon = prop(train, props, 'cart', 0.86, 0, 0, 0.319, -Math.PI / 2);
  prop(train, props, 'grain', 1.56, 0.371, 0, 0.49, -0.35);
  prop(train, props, 'bundle', 1.37, 0.371, 0.045, 0.63, -0.13);
  prop(train, props, 'bundle', 1.72, 0.371, -0.096, 0.55, 0.74);
  // The wheel faces and iron hoops share an axle. Do not spin the bed.
  const axle = new T.Group();
  axle.position.set(0, 0.976, -1.91);
  wagon.add(axle);
  wagon.updateWorldMatrix(true, true);
  const wheelParts = [];
  wagon.traverse((n) => {
    if (n.isMesh && /Object_(7|8|10|11)(_|$)/.test(n.name)) wheelParts.push(n);
  });
  for (const mesh of wheelParts) axle.attach(mesh);
  return {
    lead: pair,
    pose(cue, elapsed) {
      const abbey = cue === '5e0-0';
      const travel = abbey ? elapsed * 0.372 : cue === '2b0-0' ? elapsed * 0.425 - 1.69 : 0;
      if (abbey) {
        train.position.set(-39.28 + travel, 1.633, 21.9);
        train.rotation.y = Math.PI;
      } else {
        train.position.set(-23.67 - travel, 2.37, 15);
        train.rotation.y = 0;
      }
      axle.rotation.x = travel / 0.304;
      mixer.setTime(travel / 0.64);
      pair.position.y = 0.042 + 0.025 * Math.cos((4 * Math.PI * travel) / (0.64 * props.walk.duration));
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(pair);
      pair.traverse((o) => o.skeleton?.dispose());
    },
  };
}

// The water pass needs the same contact points as the set dressing.
export const skiff = { x: -37.95, z: ford(-37.95) + 2.21 };
export const millWheel = { x: -22.28, z: 12.44 };

export function countryside(scene, props, h, low, wins, wheels, verges) {
  const root = new T.Group();
  scene.add(root);
  const place = (...args) => prop(root, props, ...args);
  const ground = (key, x, z, scale, yaw = 0, raise = 0) => place(key, x, h(x, z) + raise, z, scale, yaw);
  const cart = place('cart', -32.24, 1.15, 8.51, 0.373, Math.PI / 2);
  if (cart) place('grain', -32.99, 1.57, 8.54, 0.53, -0.32);
  const team = caravan(root, props);
  team?.pose('', 0);
  const mill = place('mill', millWheel.x, -0.329, millWheel.z, 1.22);
  if (mill) {
    const drum = mill.getObjectByName('WheelPart');
    const pivot = new T.Group();
    pivot.position.set(0, 1.4, 0);
    pivot.rotation.y = Math.PI / 2;
    mill.add(pivot);
    if (drum) pivot.attach(drum);
    wheels.push(pivot);
  }
  ground('stall', -18.15, 13.22, 0.43, -Math.PI / 2);
  ground('barrel', -17.67, 14.03, 0.074);
  ground('barrel', -18.19, 14.03, 0.068);
  const river = ford(-35);
  ground('tent', -30.68, river - 7.17, 0.033, -0.34, -0.09);
  ground('kettle', -34.94, river - 6.6, 0.0034, -0.5, -0.039);
  ground('bundle', -30.89, river - 6.28, 0.68);
  ground('lantern', -31.38, river - 6.28, 0.00185);
  ground('brazier', -36.4, river - 6.37, 0.0074);
  // Float the hull at water level, just off the sloped bank.
  place('boat', skiff.x, -0.092, skiff.z, 2.67, -0.22);

  // A sheltered school desk on the east side of the chapel.
  place('arches', -36.49, 1.64, 19.55, 0.057);
  place('window', -39, 3.18, 20.285, 0.312);
  place('pew', -36.45, 1.65, 19.45, 0.225, Math.PI);
  place('supplies', -41.7, 1.65, 20.66, 0.75, 0.22);
  const desktop = new T.Group();
  desktop.position.set(-36.5, 1.65, 19.97);
  root.add(desktop);
  const box = new T.BoxGeometry();
  let oak;
  props.pew?.traverse((o) => {
    if (o.isMesh) oak = o.material.map;
  });
  const timber = new T.MeshStandardMaterial({ color: oak ? 0xf9d6ab : 0x704227, map: oak || null, roughness: 0.8 });
  function board(x, y, z, w, t, d) {
    const o = new T.Mesh(box, timber);
    o.position.set(x, y, z);
    o.scale.set(w, t, d);
    o.castShadow = o.receiveShadow = true;
    desktop.add(o);
  }
  if (props.lesson) {
    board(0, 0.418, 0, 1.21, 0.053, 0.49);
    for (const x of [-0.48, 0.48]) for (const z of [-0.18, 0.18]) board(x, 0.2, z, 0.06, 0.4, 0.06);
    const book = prop(desktop, props, 'lesson', 0, 0.446, 0, 0.19);
    book.rotation.x = -Math.PI / 2;
    book.position.set(0, 0.469, 0.14);
    prop(desktop, props, 'quill', 0.283, 0.445, -0.072, 1.21, -0.07);
    prop(desktop, props, 'books', -0.365, 0.444, 0.007, 0.008, -0.13);
  }
  const borders = verges
    ? [stonework(!!props.arches), ...vergeBeds(h, low, wins)].map((beds) => plantBeds(root, beds, verges, !low))
    : [];
  const growth = wildflowers(root, props, h, low, wins);
  return {
    lead: team?.lead,
    cue(id, elapsed) {
      team?.pose(id, elapsed);
    },
    tick(t, camera, atlas = false) {
      const near = camera.position.y < 36 || (atlas && !low && camera.position.y < 99);
      for (const border of borders) border.tick(t, near);
      growth.tick(t, camera);
    },
    dispose() {
      root.removeFromParent();
      team?.dispose();
      for (const border of borders) border.dispose();
      growth.dispose();
      box.dispose();
      timber.dispose();
    },
  };
}
