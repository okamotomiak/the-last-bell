// After next build, shrink only the web copies of the cast. The face and
// clothing bakes address individual vertices. Never reorder or resample them.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const extension = 'EXT_meshopt_compression';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);

async function pack(source) {
  const jsonSize = source.readUInt32LE(12);
  const doc = JSON.parse(source.subarray(20, 20 + jsonSize));
  const bin = source.subarray(28 + jsonSize);
  assert.equal(doc.buffers.length, 1);
  const parts = [];
  let length = 0;
  for (const [id, view] of doc.bufferViews.entries()) {
    const start = view.byteOffset ?? 0;
    const bytes = bin.subarray(start, start + view.byteLength);
    const accessors = doc.accessors.filter(a => a.bufferView === id);
    let data = bytes;
    if (accessors.length) {
      assert.equal(accessors.length, 1);
      const { count, type } = accessors[0];
      const byteStride = bytes.length / count;
      // INDICES preserves even the first vertex of every triangle.
      const mode = type === 'SCALAR' ? 'INDICES' : 'ATTRIBUTES';
      const encoded = MeshoptEncoder.encodeGltfBuffer(bytes, count, byteStride, mode);
      const decoded = await MeshoptDecoder.decodeGltfBufferAsync(count, byteStride, encoded, mode);
      assert.ok(bytes.equals(decoded), 'Cast buffer did not round-trip');
      if (encoded.length < bytes.length) {
        data = encoded;
        view.buffer = 1;
        view.extensions = { [extension]: { buffer: 0, byteOffset: length, byteLength: data.length, byteStride, count, mode } };
      }
    }
    if (view.buffer === 0) view.byteOffset = length;
    const padding = Buffer.alloc((-data.length) & 3);
    parts.push(data, padding);
    length += data.length + padding.length;
  }
  doc.buffers = [{ byteLength: length }, { ...doc.buffers[0], extensions: { [extension]: { fallback: true } } }];
  doc.extensionsUsed = [...(doc.extensionsUsed ?? []), extension];
  doc.extensionsRequired = [...(doc.extensionsRequired ?? []), extension];
  const json = Buffer.from(JSON.stringify(doc));
  const padded = Buffer.concat([json, Buffer.alloc((-json.length) & 3, 32)]);
  const header = Buffer.from(source.subarray(0, 20));
  header.writeUInt32LE(28 + padded.length + length, 8);
  header.writeUInt32LE(padded.length, 12);
  const body = Buffer.alloc(8);
  body.writeUInt32LE(length);
  body.write('BIN', 4);
  return Buffer.concat([header, padded, body, ...parts]);
}

for (const folder of ['detail', 'cast']) {
  const root = 'campaign/' + folder + '/';
  for (const file of readdirSync('public/' + root).filter(name => name.endsWith('.glb'))) {
    const source = readFileSync('public/' + root + file);
    const output = await pack(source);
    writeFileSync('out/' + root + file, output);
    console.log(file, source.length, output.length);
  }
}
