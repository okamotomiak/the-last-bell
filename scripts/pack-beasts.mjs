// node scripts/pack-beasts.mjs dog|bear source.glb
// Fits the skeleton (rig-beasts.py, in Blender) and writes public/actors/<kind>.glb: one skinned
// mesh, its joints listed in the mesh's extras. No clips ship. src/game/view/beastRig.ts moves it.
// The bear's shipped file is also its own source: node scripts/pack-beasts.mjs bear public/actors/bear.glb
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [kind, source] = process.argv.slice(2), dog = kind === 'dog', dest = 'public/actors/' + kind + '.glb';
const BLENDER = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
const file = readFileSync(source), end = 20 + file.readUInt32LE(12), doc = JSON.parse(file.toString('utf8', 20, end));
// The pictures are copied as they are, so the loader need not decode them.
const raw = Buffer.from(file);
raw.write(JSON.stringify({ ...doc, materials: [{}] }).padEnd(end - 20), 20, end - 20);
await MeshoptSimplifier.ready;
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(raw).buffer, '');
let mesh;
scene.traverse(m => { if (m.isMesh) mesh = m; });
const g = mesh.geometry, position = g.attributes.position;
const work = mkdtempSync(join(tmpdir(), 'beast-')), still = join(work, 'still.json'), fitted = join(work, 'rig.json');
writeFileSync(still, JSON.stringify({ p: [...position.array], i: [...g.index.array] }));
execFileSync(BLENDER, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', 'scripts/rig-beasts.py', '--', kind, still, fitted], { stdio: ['ignore', 'ignore', 'inherit'] });
const rig = JSON.parse(readFileSync(fitted, 'utf8'));

let ids = g.index.array;
if (dog) [ids] = MeshoptSimplifier.simplify(Uint32Array.from(ids), position.array, 3, 14400 * 3, .004);
const verts = [...new Set(ids)], at = new Map(verts.map((v, i) => [v, i])), n = verts.length;
const pick = (a, size) => Float32Array.from({ length: n * size }, (_, i) => a[verts[i / size | 0] * size + i % size]);
const points = pick(position.array, 3).map((v, i) => v * rig.grid + (i % 3 === 2 ? rig.shift : 0));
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
  return accessors.push({ bufferView: view(a), componentType: a instanceof Float32Array ? 5126 : a instanceof Uint16Array ? 5123 : 5121, count: a.length / parts, type: parts === 1 ? 'SCALAR' : 'VEC' + parts, ...more }) - 1;
}
const box = new T.Box3().setFromArray(points);
const primitive = { material: 0, attributes: {
  POSITION: accessor(points, 3, { min: box.min.toArray(), max: box.max.toArray() }), NORMAL: accessor(pick(g.attributes.normal.array, 3), 3),
  TEXCOORD_0: accessor(pick(g.attributes.uv.array, 2), 2), JOINTS_0: accessor(skin, 4), WEIGHTS_0: accessor(weight, 4, { normalized: true }) },
  indices: accessor(Uint16Array.from(ids, v => at.get(v)), 1) };
const images = [];
for (const image of doc.images) {
  const v = doc.bufferViews[image.bufferView], from = end + 8 + (v.byteOffset ?? 0);
  let data = file.subarray(from, from + v.byteLength);
  if (dog) data = await sharp(data).resize(1536).jpeg({ quality: 88 }).toBuffer();
  images.push({ bufferView: view(data), mimeType: 'image/jpeg' });
}
const [material] = doc.materials;
if (dog) Object.assign(material, { name: 'Mastiff', pbrMetallicRoughness: { ...material.pbrMetallicRoughness, metallicFactor: 0, roughnessFactor: .86 } });
const { joints, parents, rest, tips } = rig;
const out = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [primitive], extras: { joints, parents, rest, tips, muzzle, support: support() } }],
  buffers: [{ byteLength: size }], bufferViews, accessors, images, textures: doc.textures.map(t => ({ source: t.source })), materials: [material] };
const json = Buffer.from(JSON.stringify(out)), pad = Buffer.alloc(-json.length & 3, 32), head = Buffer.alloc(20), bin = Buffer.alloc(8);
head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + pad.length + size, 8); head.writeUInt32LE(json.length + pad.length, 12); head.write('JSON', 16);
bin.writeUInt32LE(size); bin.write('BIN\0', 4);
writeFileSync(dest, Buffer.concat([head, json, pad, bin, ...chunks]));
execFileSync(process.execPath, ['scripts/pack-models.mjs', dest], { stdio: 'inherit' });
console.log(kind, n, 'corners,', ids.length / 3, 'triangles,', joints.length, 'joints,', support().length, 'ground points');
