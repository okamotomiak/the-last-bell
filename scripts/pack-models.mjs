// Compresses the 3D models in public/ where they stand. Safe to run again: packed files are skipped.
//   node scripts/pack-models.mjs [--dry] [--exact] [file.glb ...]
// Parts, names, vertex order and data types all stay the same, since faces, joints and wreck pieces
// are looked up by vertex. Positions are kept to 16 bits, normals to 12. Everything else is exact.
// With --exact those are too. The siege engines need it: they break up by the shape of their parts, and a quarter of a millimetre lets a roof fall another way.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const EXT = 'EXT_meshopt_compression', FLOAT = 5126;
const WIDTH = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const exact = process.argv.includes('--exact');
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;

/** The whole of a view as one compressed stream, or nothing if it is not worth it. */
function squeeze(bytes, accessor, use) {
  const size = WIDTH[accessor.componentType] * PARTS[accessor.type], count = bytes.length / size;
  if (count !== accessor.count || accessor.byteOffset || accessor.sparse) return;
  let mode = 'ATTRIBUTES', filter = 'NONE', data = bytes;
  if (use === 'index') mode = count % 3 ? 'INDICES' : 'TRIANGLES';
  else if (size % 4) return;
  else if (accessor.componentType === FLOAT && !exact) {
    // One exponent for the whole column, so corners that met still meet exactly.
    filter = 'EXPONENTIAL';
    data = MeshoptEncoder.encodeFilterExp(new Float32Array(Uint8Array.from(bytes).buffer), count, size, /NORMAL|TANGENT/.test(use) ? 12 : 16, 'SharedComponent');
  }
  const packed = MeshoptEncoder.encodeGltfBuffer(data, count, size, mode, 0);
  if (packed.length > bytes.length * 0.95) return;
  const back = new Uint8Array(bytes.length);
  MeshoptDecoder.decodeGltfBuffer(back, count, size, packed, mode, filter);
  return { packed, size, count, mode, filter, back };
}

function pack(file) {
  const at = 20 + file.readUInt32LE(12), doc = JSON.parse(file.toString('utf8', 20, at)), bin = file.subarray(at + 8);
  if (doc.extensionsUsed?.some((e) => e.endsWith('meshopt_compression')) || doc.buffers?.length !== 1) return;
  const uses = new Map();
  const note = (i, use) => uses.set(doc.accessors[i].bufferView, [...(uses.get(doc.accessors[i].bufferView) ?? []), [i, use]]);
  for (const mesh of doc.meshes ?? []) for (const p of mesh.primitives) {
    if (p.indices !== undefined && (p.mode ?? 4) === 4) note(p.indices, 'index');
    for (const [name, i] of [p.attributes, ...(p.targets ?? [])].flatMap((t) => Object.entries(t))) note(i, name);
  }
  const chunks = [];
  let end = 0, plain = 0;
  const put = (bytes) => {
    const from = end, gap = -bytes.length & 3;
    chunks.push(bytes, Buffer.alloc(gap));
    end += bytes.length + gap;
    return from;
  };
  const shared = doc.accessors.reduce((n, a) => n.set(a.bufferView, (n.get(a.bufferView) ?? 0) + 1), new Map());
  doc.bufferViews.forEach((view, v) => {
    const bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const [first] = uses.get(v) ?? [], accessor = first && doc.accessors[first[0]];
    const small = accessor && shared.get(v) === 1 && !view.byteStride && squeeze(bytes, accessor, first[1]);
    if (!small) { view.byteOffset = put(bytes); return; }
    if (accessor.min && accessor.componentType === FLOAT) {
      const n = PARTS[accessor.type], values = new Float32Array(small.back.buffer);
      accessor.min = accessor.min.map(() => Infinity);
      accessor.max = accessor.max.map(() => -Infinity);
      values.forEach((x, i) => { accessor.min[i % n] = Math.min(accessor.min[i % n], x); accessor.max[i % n] = Math.max(accessor.max[i % n], x); });
    }
    const { packed, size, count, mode, filter } = small;
    view.extensions = { ...view.extensions, [EXT]: { buffer: 0, byteOffset: put(packed), byteLength: packed.length, byteStride: size, count, mode, ...(filter !== 'NONE' && { filter }) } };
    view.buffer = 1;
    view.byteOffset = plain;
    if (first[1] !== 'index') view.byteStride = size;
    plain += (bytes.length + 3) & ~3;
  });
  if (!plain) return;
  doc.buffers = [{ byteLength: end }, { byteLength: plain, extensions: { [EXT]: { fallback: true } } }];
  for (const key of ['extensionsUsed', 'extensionsRequired']) doc[key] = [...(doc[key] ?? []), EXT];
  let json = Buffer.from(JSON.stringify(doc));
  json = Buffer.concat([json, Buffer.alloc(-json.length & 3, ' ')]);
  const head = Buffer.alloc(20), body = Buffer.alloc(8);
  head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + end, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16);
  body.writeUInt32LE(end); body.write('BIN\0', 4);
  return Buffer.concat([head, json, body, ...chunks]);
}

const named = process.argv.slice(2).filter((a) => a !== '--dry' && a !== '--exact'), dry = process.argv.includes('--dry');
let before = 0, after = 0;
for (const path of named.length ? named : readdirSync('public', { recursive: true }).filter((f) => f.endsWith('.glb')).sort().map((f) => 'public/' + f)) {
  const file = readFileSync(path), small = pack(file);
  before += file.length;
  after += (small ?? file).length;
  if (!small) continue;
  if (!dry) writeFileSync(path, small);
  console.log(path, (file.length / 1e6).toFixed(2), 'to', (small.length / 1e6).toFixed(2), 'MB');
}
console.log('All models:', (before / 1e6).toFixed(1), 'to', (after / 1e6).toFixed(1), 'MB');
