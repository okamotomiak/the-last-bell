// Repack the four credited Sketchfab GLBs once, outside the game.
// node art/feast/tableware.mjs /path/to/downloads
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { regalia } from '../../src/game/campaign/regalia.js';

const root = process.argv[2];
const out = new URL('../../public/campaign/tableware.glb', import.meta.url);
const doc = {
  asset: {
    version: '2.0',
    copyright: 'CC BY 4.0 • Aparicio Silva 3D, GameWorldStudio, GetDeadEntertainment • See TABLEWARE-CREDITS.txt',
  },
  scene: 0,
  scenes: [{ nodes: [] }],
  nodes: [],
  meshes: [],
  materials: [],
  textures: [],
  images: [],
  bufferViews: [],
  accessors: [],
  buffers: [{ byteLength: 0 }],
};
const chunks = [];
function append(data) {
  const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const index = doc.bufferViews.push({ buffer: 0, byteOffset: doc.buffers[0].byteLength, byteLength: b.length }) - 1;
  const padding = Buffer.alloc(-b.length & 3);
  chunks.push(b, padding);
  doc.buffers[0].byteLength += b.length + padding.length;
  return index;
}
function access(attr, type, bounds = {}) {
  return (
    doc.accessors.push({
      bufferView: append(attr.array),
      type,
      componentType: attr.array instanceof Float32Array ? 5126 : 5123,
      count: attr.count,
      ...bounds,
    }) - 1
  );
}
function piece(name, parts, extras = {}) {
  const primitives = parts.map(([g, material]) => {
    g.computeBoundingBox();
    const { position, normal, uv } = g.attributes;
    const { min, max } = g.boundingBox;
    if (position.count >= 65536 || !position.array.every(Number.isFinite)) throw Error(name);
    const attributes = {
      POSITION: access(position, 'VEC3', { min: min.toArray(), max: max.toArray() }),
      NORMAL: access(normal, 'VEC3'),
      TEXCOORD_0: access(uv, 'VEC2'),
    };
    const indices = access(new T.Uint16BufferAttribute(g.index.array, 1), 'SCALAR');
    return { attributes, material, indices };
  });
  const mesh = doc.meshes.push({ name, primitives }) - 1;
  doc.scenes[0].nodes.push(doc.nodes.push({ name, mesh, extras }) - 1);
}

async function source(id) {
  const raw = fs.readFileSync(path.join(root, id + '.glb'));
  const size = raw.readUInt32LE(12),
    bin = raw.subarray(28 + size);
  // Let Three resolve axes and transforms. Decode the embedded images with
  // sharp, without requiring a DOM or writing full source textures to disk.
  const loader = new GLTFLoader().register(() => ({ name: 'OfflineMaps', loadTexture: async () => new T.Texture() }));
  const { scene, parser } = await loader.parseAsync(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), '');
  const { json } = parser;
  const models = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (!node.isMesh) return;
    const mat = json.materials[parser.associations.get(node.material).materials];
    if (!models.has(mat.name))
      models.set(mat.name, { geometry: node.geometry.clone().applyMatrix4(node.matrixWorld), mat });
  });
  return async function select(name, width, tuning = {}) {
    const { geometry, mat } = models.get(name);
    if (!width) return [geometry];
    const pbr = { ...mat.pbrMetallicRoughness, ...tuning };
    const converted = { name, pbrMetallicRoughness: pbr, doubleSided: true };
    const maps = new Map();
    async function map(ref) {
      if (maps.has(ref.index)) return maps.get(ref.index);
      const image = json.images[json.textures[ref.index].source];
      const view = json.bufferViews[image.bufferView];
      let pixels = sharp(bin.subarray(view.byteOffset, view.byteOffset + view.byteLength)).resize({
        width,
        withoutEnlargement: true,
      });
      const jpg = await pixels.jpeg({ quality: 90, chromaSubsampling: '4:4:4' }).toBuffer();
      const source = doc.images.push({ bufferView: append(jpg), mimeType: 'image/jpeg' }) - 1;
      const link = { index: doc.textures.push({ source }) - 1 };
      maps.set(ref.index, link);
      return link;
    }
    for (let key of ['baseColorTexture', 'metallicRoughnessTexture']) if (pbr[key]) pbr[key] = await map(pbr[key]);
    for (let key of ['normalTexture', 'occlusionTexture']) if (mat[key]) converted[key] = await map(mat[key]);
    const material = doc.materials.push(converted) - 1;
    geometry.deleteAttribute('tangent');
    return [geometry, material];
  };
}
const bounds = (g) => new T.Box3().setFromBufferAttribute(g.attributes.position);
const size = (g) => bounds(g).getSize(new T.Vector3());
function seat(g) {
  const box = bounds(g),
    c = box.getCenter(new T.Vector3());
  return g.translate(-c.x, -box.min.y, -c.z);
}
// Keep the original UV islands and split normals when separating metalwork.
function section(g, include) {
  const old = g.index.array,
    points = g.attributes.position,
    vertex = new T.Vector3();
  const used = new Map(),
    idx = [];
  for (let i = 0; i < old.length; i += 3) {
    const face = old.subarray(i, i + 3);
    if (!face.every((j) => include(vertex.fromBufferAttribute(points, j)))) continue;
    for (const j of face) {
      if (!used.has(j)) used.set(j, used.size);
      idx.push(used.get(j));
    }
  }
  const out = new T.BufferGeometry().setIndex(idx);
  for (const [key, a] of Object.entries(g.attributes)) {
    const data = new Float32Array(used.size * a.itemSize);
    for (const [i, j] of used) data.set(a.array.subarray(i * a.itemSize, (i + 1) * a.itemSize), j * a.itemSize);
    out.setAttribute(key, new T.BufferAttribute(data, a.itemSize));
  }
  return out;
}

const chalice = await source('f6eb9d3174064b88a28b660b991cb0c1');
const [cup, gold] = await chalice('Chalice', 1536, { roughnessFactor: 0.74, metallicFactor: 0.78 });
const scale = 0.25 / size(cup).y;
seat(cup).scale(scale, scale, scale);
const radius = (p) => Math.hypot(p.x, p.z);
function reshape(g, fn) {
  const a = g.attributes.position,
    p = new T.Vector3();
  for (let i = 0; i < a.count; i++) {
    p.fromBufferAttribute(a, i);
    const [y, r] = fn(p);
    const f = r / Math.max(radius(p), 1e-8);
    a.setXYZ(i, p.x * f, y, p.z * f);
  }
}

// The ewer keeps its working handle, open lip and centre of rotation. Wrap
// the actual geometric settings, border and foot of the cup around its body.
const frieze = section(cup, (p) => p.y > 0.214 && p.y < 0.246 && radius(p) > 0.081);
reshape(frieze, (p) => [0.145 + (p.y - 0.214) * 2.35, 0.12 + (radius(p) - 0.085) * 1.42 - (p.y - 0.223) * 0.15]);
const foot = section(cup, (p) => p.y < 0.033);
foot.scale(1.23, 1, 1.23);
const { bronze: body, gilt: trim, chased: scroll } = regalia(true, { fitChalice: true }).jug;
// Project the burnished bowl and the fluting of the original gold onto the
// continuous body, avoiding the jewel and stone islands on the right.
const uv = body.attributes.uv;
for (let i = 0; i < uv.count; i++) {
  const v = uv.getY(i);
  uv.setXY(i, 0.72 * uv.getX(i), v > 0.63 ? 0.81 + (v - 0.63) * 0.46 : 0.16 + v * 0.72);
}
const rim =
  doc.materials.push({
    name: 'Burnished edges',
    pbrMetallicRoughness: { baseColorFactor: [0.86, 0.58, 0.24, 1], metallicFactor: 0.73, roughnessFactor: 0.29 },
  }) - 1;
piece('jug', [
  [mergeGeometries([body, frieze, foot]), gold],
  [mergeGeometries([trim, scroll]), rim],
]);

// Move the lower knop beneath the little finger and broaden the narrow
// stem, without changing the engraved bowl, rim or flat base.
reshape(cup, (p) => {
  const y = p.y,
    r = radius(p);
  if (y >= 0.119) return [y, r];
  if (y <= 0.061) return [y * 0.635, r];
  const k = T.MathUtils.smoothstep(y, 0.061, 0.076) * (1 - T.MathUtils.smoothstep(y, 0.092, 0.107));
  return [0.061 * 0.635 + (y - 0.061) * 1.384, r + 0.006 * k];
});
// Sample the actual inside wall on several meridians. The wine surface
// should meet the widest facet but never protrude through the outside.
const probe = new T.Mesh(cup, new T.MeshBasicMaterial({ side: T.DoubleSide }));
const profile = [];
for (let i = 0; i <= 60; i++) {
  const y = 0.159 + 0.001 * i;
  let r = 0;
  for (let j = 0; j < 32; j++) {
    const a = (j * Math.PI) / 16;
    const ray = new T.Raycaster(new T.Vector3(0, y, 0), new T.Vector3(Math.sin(a), 0, Math.cos(a)));
    r = Math.max(r, ray.intersectObject(probe)[0].distance);
  }
  profile.push([+y.toFixed(3), +r.toFixed(6)]);
}
piece('cup', [[cup, gold]], { profile });

const metal = await source('0b2006f872cf42fe9d0c0a1471575b0e');
const [plate, tin] = await metal('lambert3', 512, { metallicFactor: 0.68 });
const ratio = 0.446 / size(plate).x;
seat(plate).scale(ratio, ratio, ratio);
piece('platter', [[plate, tin]]);
const cutlery = await source('7e13b5f7aca0417db192309b9b66ba30');
const [tools, steel] = await cutlery('lambert1', 512);
const settings = [(p) => p.x > 5, (p) => p.x < -3, (p) => p.x >= -3 && p.x <= 5].map((keep, i) => {
  const g = seat(section(tools, keep)).rotateY(Math.PI),
    s = [0.292, 0.246, 0.26][i] / size(g).z;
  return g.scale(s, s, s).translate(0.045 * i, 0, 0.009 * i);
});
piece('knife', [[mergeGeometries(settings), steel]]);

const meal = await source('08dd395a346a440ba85e8b3b46ab3672');
const [apple, red] = await meal('Apple', 384),
  [pear, green] = await meal('pear', 384);
seat(apple).scale(0.75, 0.83, 0.75);
seat(pear).scale(0.9, 0.9, 0.9);
piece('fruit', [
  [
    mergeGeometries([
      apple.clone().translate(-0.074, 0, 0.03),
      apple.clone().rotateY(2).scale(0.95, 0.95, 0.95).translate(0.067, 0, 0.04),
    ]),
    red,
  ],
  [seat(pear.rotateZ(-0.24)).translate(0.008, 0, -0.078), green],
]);
const [crust, brown] = await meal('bread_crust', 512),
  [crumb, white] = await meal('under_the_bread', 256);
const base = bounds(crumb),
  mid = base.getCenter(new T.Vector3());
for (const g of [crust, crumb]) g.translate(-mid.x, -base.min.y, -mid.z).scale(0.695, 0.9, 0.695);
piece('loaf', [
  [crust, brown],
  [crumb, white],
]);
const [wax] = await meal('candle', 0);
const beeswax =
  doc.materials.push({
    name: 'Beeswax',
    pbrMetallicRoughness: { baseColorFactor: [0.93, 0.688, 0.408, 1], metallicFactor: 0, roughnessFactor: 0.65 },
  }) - 1;
seat(wax).scale(0.59, 1 / size(wax).y, 0.59);
piece('wax', [[wax, beeswax]]);

let json = Buffer.from(JSON.stringify(doc));
json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]);
const words = (...n) => Buffer.from(new Uint32Array(n).buffer);
const bytes = doc.buffers[0].byteLength;
fs.writeFileSync(
  out,
  Buffer.concat([
    words(0x46546c67, 2, 28 + json.length + bytes, json.length, 0x4e4f534a),
    json,
    words(bytes, 0x004e4942),
    ...chunks,
  ]),
);
