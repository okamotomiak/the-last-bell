// node scripts/pack-beasts.mjs dog|bear|dornak|zombear source.glb
// Fits the skeleton (rig-beasts.py in Blender, or fit-beasts.py for the two that were modelled in mid step) and writes public/actors/<kind>.glb: one skinned
// mesh, its joints listed in the mesh's extras. No clips ship. src/game/view/beastRig.ts moves it.
// With --detail at the end it writes the model for the field guide's full view instead, public/campaign/detail/<kind>.glb: every triangle of the source and a 2048 px picture.
// The bear's shipped file is also its own source: node scripts/pack-beasts.mjs bear public/actors/bear.glb
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [kind, source, more] = process.argv.slice(2), detail = more === '--detail', dog = kind === 'dog', fit = kind === 'dornak' || kind === 'zombear', dest = (detail ? 'public/campaign/detail/' : 'public/actors/') + kind + '.glb';
const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
const file = readFileSync(source), end = 20 + file.readUInt32LE(12), doc = JSON.parse(file.toString('utf8', 20, end));
// The pictures are copied as they are, so the loader need not decode them.
const raw = Buffer.from(file);
raw.write(JSON.stringify({ ...doc, materials: [{}] }).padEnd(end - 20), 20, end - 20);
await MeshoptSimplifier.ready;
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(raw).buffer, '');
let mesh;
scene.traverse(m => { if (m.isMesh) mesh = m; });
mesh.updateWorldMatrix(true, false);
const g = fit ? mesh.geometry.applyMatrix4(mesh.matrixWorld) : mesh.geometry, position = g.attributes.position;
const work = mkdtempSync(join(tmpdir(), 'beast-')), still = join(work, 'still.json'), fitted = join(work, 'rig.json');
writeFileSync(still, JSON.stringify({ p: [...position.array], i: [...g.index.array], ...(fit && { n: [...g.attributes.normal.array], uv: [...g.attributes.uv.array] }) }));
execFileSync(BLENDER, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', fit ? 'scripts/fit-beasts.py' : 'scripts/rig-beasts.py', '--', kind, still, fitted], { stdio: ['ignore', process.env.SHOW ? 'inherit' : 'ignore', 'inherit'] });
const rig = JSON.parse(readFileSync(fitted, 'utf8'));

const shape = fit ? { p: rig.p, n: rig.n, uv: rig.uv } : { p: position.array, n: g.attributes.normal.array, uv: g.attributes.uv.array };
let ids = fit ? rig.i : g.index.array;
if (dog && !detail) [ids] = MeshoptSimplifier.simplify(Uint32Array.from(ids), position.array, 3, 14400 * 3, .004);
const verts = [...new Set(ids)], at = new Map(verts.map((v, i) => [v, i])), n = verts.length;
const pick = (a, size) => Float32Array.from({ length: n * size }, (_, i) => a[verts[i / size | 0] * size + i % size]);
const points = pick(shape.p, 3).map((v, i) => fit ? v : v * rig.grid + (i % 3 === 2 ? rig.shift : 0));
const skin = Uint8Array.from({ length: n * 4 }, (_, i) => rig.skin[verts[i >> 2] * 4 + i % 4]), weight = new Uint8Array(n * 4);
for (let i = 0; i < n; i++) {
  let left = 255;
  for (let k = 3; k >= 0; k--) { const w = k ? Math.round(rig.weight[verts[i] * 4 + k] * 255) : left; weight[i * 4 + k] = w; left -= w; }
}
/** Corners that find the lowest point of a body lying at any angle. */
function support() {
  const found = new Set();
  for (let j = 0; j < rig.joints.length; j++) for (let k = 0; k < 6; k++) {
    let far = -Infinity, best = -1;
    for (let i = 0; i < n; i++) {
      if (skin[i * 4] !== j || weight[i * 4] < 140) continue;
      const v = points[i * 3 + (k >> 1)] * (k % 2 ? -1 : 1);
      if (v > far) { far = v; best = i; }
    }
    if (best >= 0) found.add(best);
  }
  return [...found];
}
let muzzle = 0;
for (let i = 0; i < n; i++) if (points[i * 3 + 2] > points[muzzle * 3 + 2]) muzzle = i;

const chunks = [], bufferViews = [], accessors = [];
let size = 0;
function view(a) {
  const buf = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = Buffer.alloc(-buf.length & 3);
  chunks.push(buf, pad);
  bufferViews.push({ buffer: 0, byteOffset: size, byteLength: buf.length });
  size += buf.length + pad.length;
  return bufferViews.length - 1;
}
function accessor(a, parts, more) {
  return accessors.push({ bufferView: view(a), componentType: a instanceof Float32Array ? 5126 : a instanceof Uint16Array ? 5123 : a instanceof Uint32Array ? 5125 : 5121, count: a.length / parts, type: parts === 1 ? 'SCALAR' : 'VEC' + parts, ...more }) - 1;
}
const box = new T.Box3().setFromArray(points);
const primitive = { material: 0, attributes: {
  POSITION: accessor(points, 3, { min: box.min.toArray(), max: box.max.toArray() }), NORMAL: accessor(pick(shape.n, 3), 3),
  TEXCOORD_0: accessor(pick(shape.uv, 2), 2), JOINTS_0: accessor(skin, 4), WEIGHTS_0: accessor(weight, 4, { normalized: true }) },
  indices: accessor((n > 65535 ? Uint32Array : Uint16Array).from(ids, v => at.get(v)), 1) };
const [material] = doc.materials;
if (fit) {
  // Colour and relief only. Neither animal is made of metal.
  const picture = t => { const { source, extensions } = doc.textures[t.index]; return doc.images[source ?? extensions.EXT_texture_webp.source]; };
  doc.images = [picture(material.pbrMetallicRoughness.baseColorTexture), picture(material.normalTexture)];
  doc.textures = [{ source: 0 }, { source: 1 }];
  delete material.extensions; delete material.emissiveTexture; delete material.occlusionTexture;
  Object.assign(material, { name: kind, alphaMode: 'OPAQUE', doubleSided: false, normalTexture: { index: 1 }, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: .84 } });
}
const images = [];
for (const image of doc.images) {
  const v = doc.bufferViews[image.bufferView], from = end + 8 + (v.byteOffset ?? 0);
  let data = file.subarray(from, from + v.byteLength);
  if (dog) data = await sharp(data).resize(detail ? 2048 : 1536).jpeg({ quality: 88 }).toBuffer();
  if (fit) data = await sharp(data).resize(detail ? 2048 : 1024).jpeg({ quality: 86 }).toBuffer();
  images.push({ bufferView: view(data), mimeType: 'image/jpeg' });
}
if (dog) Object.assign(material, { name: 'Mastiff', pbrMetallicRoughness: { ...material.pbrMetallicRoughness, metallicFactor: 0, roughnessFactor: .86 } });
const { joints, parents, rest, tips } = rig;
const out = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [primitive], extras: { joints, parents, rest, tips, muzzle, support: support(), ...rig.extra } }],
  buffers: [{ byteLength: size }], bufferViews, accessors, images, textures: doc.textures.map(t => ({ source: t.source })), materials: [material] };
const json = Buffer.from(JSON.stringify(out)), pad = Buffer.alloc(-json.length & 3, 32), head = Buffer.alloc(20), bin = Buffer.alloc(8);
head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + pad.length + size, 8); head.writeUInt32LE(json.length + pad.length, 12); head.write('JSON', 16);
bin.writeUInt32LE(size); bin.write('BIN\0', 4);
writeFileSync(dest, Buffer.concat([head, json, pad, bin, ...chunks]));
execFileSync(process.execPath, ['scripts/pack-models.mjs', dest], { stdio: 'inherit' });
console.log(kind, n, 'corners,', ids.length / 3, 'triangles,', joints.length, 'joints,', support().length, 'ground points');
