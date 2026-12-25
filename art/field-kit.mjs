// Run from the game root with node art/field-kit.mjs /path/to/originals.
// With --detail <socket ...> it writes those pieces for the field guide's full view instead, each to
// public/campaign/detail/kit/<socket>.glb: the whole sculpt, up to 24,000 triangles, with a 1024 px picture.
// Export only fitted pieces. Complete siege engines, castles and traps cannot
// replace the moving or individually destructible parts of an assembly.
import { expansion } from './expansion.mjs';
import { read } from './tripo-source.mjs';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import * as T from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

const src = process.argv[2],
  detail = process.argv[3] === '--detail' ? process.argv.slice(4) : null;
if (!src) throw Error('Expected Tripo source folder');
await MeshoptSimplifier.ready;
const V = (...xyz) => new T.Vector3(...xyz);
const empty = () => ({
  asset: { version: '2.0', generator: 'The Last Bell / field equipment' },
  scene: 0,
  scenes: [{ nodes: [] }],
  nodes: [],
  meshes: [],
  materials: [],
  images: [],
  textures: [],
  accessors: [],
  bufferViews: [],
  buffers: [{ byteLength: 0 }],
});
let glb = empty(),
  bytes = [];
function append(a) {
  const b = Buffer.isBuffer(a) ? a : Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  const offset = glb.buffers[0].byteLength,
    pad = (4 - (b.length % 4)) % 4;
  bytes.push(b, Buffer.alloc(pad));
  glb.buffers[0].byteLength += b.length + pad;
  return glb.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: b.length }) - 1;
}
function attribute(a, n, extra = {}) {
  return (
    glb.accessors.push({
      bufferView: append(a),
      componentType: a instanceof Float32Array ? 5126 : 5123,
      count: a.length / n,
      type: ['', 'SCALAR', 'VEC2', 'VEC3'][n],
      ...extra,
    }) - 1
  );
}
function fit(points, size, center) {
  const box = new T.Box3().setFromPoints(points),
    origin = box.getCenter(V()),
    scale = V(...size).divide(box.getSize(V()));
  for (const v of points) v.sub(origin).multiply(scale).add(center);
}
// Axis of a handle, excluding the head and pommel. Set the palm on the
// centerline even when the blade makes the bounding box asymmetric.
function shaft(points, dir, lo, hi, width, roll = 0) {
  const axis = V(...dir).normalize(),
    turn = new T.Quaternion().setFromUnitVectors(axis, V(0, 0, 1));
  for (const p of points) p.applyQuaternion(turn).applyAxisAngle(V(0, 0, 1), roll);
  let bounds = new T.Box3().setFromPoints(points);
  const mid = (t) => {
    const z = T.MathUtils.lerp(bounds.min.z, bounds.max.z, t),
      section = points.filter((v) => Math.abs(v.z - z) < 0.032);
    if (!section.length) throw Error('Missing cross section');
    return new T.Box3().setFromPoints(section).getCenter(V());
  };
  const start = mid(0.14),
    end = mid(0.64),
    a = end.clone().sub(start);
  for (const p of points) {
    let t = (p.z - start.z) / a.z;
    p.x -= start.x + a.x * t;
    p.y -= start.y + a.y * t;
  }
  // Scale to the old handle diameter at the actual grip.
  const z0 = bounds.min.z - (lo / (hi - lo)) * (bounds.max.z - bounds.min.z);
  const h = points
    .filter((v) => Math.abs(v.z - z0) < 0.035)
    .map((v) => Math.hypot(v.x, v.y))
    .sort((a, b) => a - b);
  const k = width / h[Math.floor(h.length * 0.78)];
  for (const p of points)
    p.set(p.x * k, p.y * k, lo + ((hi - lo) * (p.z - bounds.min.z)) / (bounds.max.z - bounds.min.z));
}
const textures = new Map();
async function part(
  socket,
  file,
  size,
  center = [0, 0, 0],
  adjust = null,
  faces = 850,
  res = 384,
  keep = null,
  shape = null,
) {
  if (detail) {
    if (!detail.includes(socket)) return;
    [faces, res] = [24000, 1024];
  }
  const source = read(path.join(src, file + '.glb'));
  if (source.length !== 1) throw Error(file + ' has multiple meshes');
  const { p, uv, tex } = source[0];
  let { idx } = source[0];
  const full = Array.from({ length: p.length / 3 }, (_, i) => V(-p[i * 3 + 2], p[i * 3 + 1], p[i * 3]));
  if (keep) {
    // Select triangles by their centroid while the mesh is in source space.
    const mid = V(),
      kept = [];
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i],
        b = idx[i + 1],
        c = idx[i + 2];
      if (
        keep(
          mid
            .copy(full[a])
            .add(full[b])
            .add(full[c])
            .multiplyScalar(1 / 3),
        )
      )
        kept.push(a, b, c);
    }
    if (!kept.length) throw Error('Empty crop ' + socket);
    idx = Uint32Array.from(kept);
  }
  adjust?.(full);
  if (size) fit(full, size, V(...center));
  if (socket === 'person_quiver') for (const v of full) v.applyAxisAngle(Z, -0.45).add(V(0.104, 0.38, -0.2));
  faces = Math.min(faces, Math.floor(idx.length / 3));
  let [simple] = MeshoptSimplifier.simplifyWithAttributes(
    idx,
    p,
    3,
    uv,
    2,
    [0.035, 0.035],
    null,
    faces * 3,
    0.075,
    ['Prune'],
  );
  // Some small pieces have many UV islands. Permit slightly more UV
  // distortion on those pieces to avoid a costly high-poly crowd.
  if (simple.length > faces * 4.2) [simple] = MeshoptSimplifier.simplify(idx, p, 3, faces * 3, 0.12, ['Prune']);
  // Narrow detached blades have a triangle-count floor with edge collapse.
  // Cluster foliage vertices to cap the cost of thousands of instanced tufts.
  if (['grass', 'pine', 'sheaf', 'pit', 'pithole'].includes(file) && simple.length > faces * 5) {
    [simple] = MeshoptSimplifier.simplifySloppy(idx, p, 3, null, faces * 3, 1);
  }
  const pos = [],
    coords = [],
    ids = new Map(),
    indices = [];
  for (const i of simple) {
    if (!ids.has(i)) {
      ids.set(i, ids.size);
      pos.push(...full[i].toArray());
      coords.push(uv[2 * i], uv[2 * i + 1]);
    }
    indices.push(ids.get(i));
  }
  // Decimation can drop end vertices. Restore the footprint so that
  // stacked blocks, axles, hinges and the ends of braces meet exactly.
  if (size && socket !== 'person_quiver') {
    const kept = [...ids.keys()].map((i) => full[i]);
    fit(kept, size, V(...center));
    kept.forEach((v, i) => {
      shape?.(v);
      v.toArray(pos, i * 3);
    });
  }
  // All shield rigs grasp a vertical bar. Add that exact handle on the
  // undecorated side, with a single UV sample for the grip.
  if (['person_round', 'person_heater', 'person_tower'].includes(socket)) {
    const depth = socket === 'person_tower' ? 0.155 : 0.115;
    function bar(g) {
      const base = pos.length / 3;
      pos.push(...g.attributes.position.array);
      for (let i = 0; i < g.attributes.position.count; i++) coords.push(0.48, 0.48);
      for (let i of g.index.array) indices.push(base + i);
    }
    bar(new T.CylinderGeometry(0.019, 0.019, 0.206, 10).translate(0, 0, -depth));
    for (const y of [-0.1, 0.1]) bar(new T.BoxGeometry(0.032, 0.034, depth + 0.02).translate(0, y, -depth / 2));
  }
  if (!pos.every(Number.isFinite) || pos.length > 65535 * 3 || indices.length < 3)
    throw Error('Bad geometry ' + file);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingBox();
  const box = g.boundingBox;
  let material = textures.get(file);
  if (material === undefined) {
    material = glb.materials.length;
    textures.set(file, material);
    const jpg = await sharp(tex).resize(res, res).jpeg({ quality: 87 }).toBuffer();
    glb.images.push({ bufferView: append(jpg), mimeType: 'image/jpeg' });
    glb.textures.push({ source: material });
    glb.materials.push({
      name: file,
      pbrMetallicRoughness: { baseColorTexture: { index: material }, metallicFactor: 0, roughnessFactor: 0.76 },
      doubleSided: true,
    });
  }
  const attributes = {
    POSITION: attribute(g.attributes.position.array, 3, { min: box.min.toArray(), max: box.max.toArray() }),
    NORMAL: attribute(g.attributes.normal.array, 3),
    TEXCOORD_0: attribute(
      Uint16Array.from(coords, (v) => Math.round(T.MathUtils.clamp(v, 0, 1) * 65535)),
      2,
      { normalized: true },
    ),
  };
  glb.scenes[0].nodes.push(glb.nodes.length);
  glb.nodes.push({ name: socket, mesh: glb.meshes.length });
  glb.meshes.push({ primitives: [{ attributes, indices: attribute(new Uint16Array(indices), 1), material }] });
  console.log(
    socket,
    indices.length / 3,
    ...box
      .getSize(V())
      .toArray()
      .map((x) => x.toFixed(3)),
  );
  if (detail) {
    fs.mkdirSync('public/campaign/detail/kit', { recursive: true });
    write('public/campaign/detail/kit/' + socket + '.glb');
    glb = empty();
    bytes = [];
    textures.clear();
  }
}
function write(file) {
  let json = Buffer.from(JSON.stringify(glb));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const words = (...v) => Buffer.from(new Uint32Array(v).buffer),
    len = glb.buffers[0].byteLength;
  fs.writeFileSync(
    file,
    Buffer.concat([
      words(0x46546c67, 2, 28 + len + json.length, json.length, 0x4e4f534a),
      json,
      words(len, 0x004e4942),
      ...bytes,
    ]),
  );
}
const rotate = (axis, r) => (pts) => {
  for (const p of pts) p.applyAxisAngle(axis, r);
};
const X = V(1, 0, 0),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1),
  q = Math.PI / 2;
for (const [name, dir, lo, hi, r, roll] of [
  ['spear', [-0.92, 0.38, 0], -0.8, 1.44, 0.019, 0],
  ['sword', [0.9, -0.43, 0], -0.128, 0.71, 0.022, q],
  ['longsword', [0.89, -0.46, -0.01], -0.25, 1.17, 0.023, q],
  ['axe', [-0.92, 0.39, -0.01], -0.23, 0.87, 0.026, 0.4],
  ['hammer', [-1, 0.02, 0.07], -0.112, 0.418, 0.022, -q],
  ['mallet', [-1, 0.06, 0.01], -0.112, 0.378, 0.022, -q],
  ['mattock', [-0.86, 0.52, 0], -0.415, 0.535, 0.023, 0.54],
  ['brand', [-0.91, 0.41, 0], -0.112, 0.56, 0.024, 0],
  ['club', [-0.94, 0.35, 0.01], -0.21, 0.772, 0.045, 0],
])
  await part(
    'person_' + name,
    name,
    null,
    null,
    (pts) => shaft(pts, dir, lo, hi, r, roll),
    name === 'spear' ? 430 : 850,
  );
await part('person_heater', 'heater', [0.525, 0.74, 0.095], [0, -0.025, 0.022]);
await part('person_round', 'round', [0.648, 0.648, 0.114], [0, 0, 0.03]);
await part('person_tower', 'pavise', [0.73, 1.25, 0.15], [0, 0, 0.017]);
await part('person_bucket', 'bucket', [0.39, 0.27, 0.33]);
await part('person_load', 'load', [0.21, 0.21, 1.11], undefined, rotate(Y, q));
await part('person_bag', 'bag', [0.39, 0.35, 0.66], [0, 0, 0.02], rotate(X, q));
await part('person_quiver', 'quiver', [0.173, 0.657, 0.16], [0, 0, 0], (pts) => {
  rotate(Z, 1.08)(pts);
});
await part('person_boltCase', 'boltcase', [0.173, 0.342, 0.143], [-0.233, -0.069, 0.037], rotate(Z, q));
await part('person_oilGear', 'flask', [0.17, 0.25, 0.14], [0.09, -0.015, -0.15]);
await part('part_rock', 'throw-stone', [2, 1.9, 2], undefined, null, 230, 256);
await part('body_boulder', 'boulder', [2, 2, 2], undefined, null, 350);
await part('body_bell', 'cathedral-bell', [0.744, 0.83, 0.744], [0, 0.045, 0], null, 2400, 768);
await part('body_clapper', 'clapper', [0.116, 0.65, 0.116], [0, -0.125, 0], rotate(Z, -1.35), 420);
await part('part_ramLog', 'ram-log', [0.46, 0.55, 3.93], [0, 0.045, 0.215], rotate(Y, q), 1100);
await part('part_tray', 'rocks', [0.81, 0.165, 0.81], [0, 0.0825, 0]);
await part('part_pouch', 'sling', [0.68, 0.32, 0.68], [0, -0.16, 0]);
await part(
  'part_ramp',
  'ramp',
  [1.92, 2.05, 0.15],
  [0, 1.025, 0],
  (pts) => {
    rotate(Y, q)(pts);
    rotate(X, -q)(pts);
  },
  1200,
);
await part(
  'part_arm',
  'arm',
  [0.5, 2.19, 0.31],
  [0, 1.04, 0],
  (pts) => {
    rotate(Z, q)(pts);
    rotate(Y, q)(pts);
  },
  1100,
);
await part('part_limb', 'ballista-limb', [0.63, 0.11, 0.1], [0.295, 0, 0], rotate(X, q));
// Align the hub with the local axle before scaling its thickness. Leaving
// the source's three-quarter view baked in makes every revolution wobble.
const axle = new T.Quaternion().setFromUnitVectors(V(-.331, .069, .941).normalize(), X);
for (const [kind, r, d] of [
  ['catapult', 0.379, 0.276],
  ['tower', 0.409, 0.345],
  ['ram', 0.369, 0.276],
])
  await part('engine_' + kind + 'Wheels', 'wheel', [d, 2 * r, 2 * r], undefined, (pts) => {
    for (const p of pts) p.applyQuaternion(axle);
  }, 1100);
await part('live_saw', 'saw', [0.031, 0.267, 0.836], [0, 0.067, 0], rotate(Y, q));
await part('live_gear', 'gear', [2.14, 2.076, 0.16], undefined, null, 1050);
await part('body_merlon', 'merlon', [0.99, 1, 1], [0, 0, 0], null, 470);
await part('body_deck', 'plank', [1, 1, 1], undefined, null, 450);
await part('body_gate', 'gate-leaf', [2.26, 2.25, 0.26], [0, 0.015, 0], null, 1350, 512);
await part('body_bridge', 'bridge-leaf', [2.42, 0.3, 3], [0, 0.05, 0], rotate(Y, q), 1000, 512);
await part('body_ladder', 'ladder-long', [0.58, 1, 0.084], undefined, (pts) => {
  // The photographed rails run diagonally in the YZ plane. Square them
  // before normalising the length or the entire ladder collapses edge-on.
  rotate(X, .738)(pts);
  rotate(Z, .013)(pts);
}, 1200);
await part('body_rack', 'logroll', [2, 0.18, 1.05], [0, 0.005, 0], rotate(Y, Math.PI), 950);
// Retain the jointed wall hooks and pull cord. A fixed rack would obscure the release.
await part('person_arrow', 'arrow', [0.064, 0.885, 0.059], [0, -0.3575, 0], rotate(Z, -1.85), 250, 256);
await part('person_quarrel', 'quarrel', [0.056, 0.046, 0.431], [0, 0, 0.2155], rotate(Y, 1.06), 250, 256);
await part(
  'body_bolt',
  'bolt',
  [4.7, 1, 4.7],
  [0, 0.02, 0],
  (pts) => {
    rotate(Y, -0.83)(pts);
    rotate(Z, -q)(pts);
  },
  380,
  256,
);
await part('town_house', 'house', [2.7, 3.17, 2.23], [0, 1.585, 0], null, 4800, 768);
await part('town_healer', 'healer', [2.52, 2.67, 2.51], [0, 1.335, -0.17], null, 5200, 768);
// Normalized timber uses the radius along X and Z, length along Y.
await part('body_post', 'post', [2, 1, 2], undefined, null, 240, 256);
await part('body_beam', 'beam', [2, 1, 2], undefined, rotate(Z, q), 240, 256);
await part('body_brace', 'brace', [2, 1, 2], undefined, rotate(Z, 1.002), 250, 256);
await part('body_roller', 'roller', [2, 1, 2], undefined, (pts) => {
  rotate(Y, -.175)(pts);
  rotate(Z, q)(pts);
}, 500, 256);
await part('body_ashlar', 'stone', [1, 1, 1], undefined, null, 270, 384);
await part('body_great', 'block', [1, 1, 1], undefined, null, 300, 384);
await part('body_wedge', 'wedge', [0.799, 0.5, 0.5], undefined, null, 360, 384);
await expansion(part);
if (!detail) write('public/field-kit.glb');
