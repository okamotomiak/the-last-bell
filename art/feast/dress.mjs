// Blender reads quantized glTF but needs the web packs' meshopt views decoded.
// Reuse the game's decoder and embed the original maps without transcoding.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

await MeshoptDecoder.ready;
mkdirSync('data', { recursive: true });
for (const pack of ['court', 'flora']) {
  const file = readFileSync(new URL('../../public/campaign/' + pack + '.glb', import.meta.url));
  const len = file.readUInt32LE(12);
  const gltf = JSON.parse(file.subarray(20, 20 + len));
  const src = file.subarray(28 + len);
  const chunks = [];
  let offset = 0;
  for (const view of gltf.bufferViews) {
    const ext = view.extensions?.EXT_meshopt_compression;
    let data;
    if (ext) {
      data = Buffer.alloc(view.byteLength);
      const start = ext.byteOffset ?? 0;
      MeshoptDecoder.decodeGltfBuffer(
        data,
        ext.count,
        ext.byteStride,
        src.subarray(start, start + ext.byteLength),
        ext.mode,
        ext.filter,
      );
      delete view.extensions.EXT_meshopt_compression;
    } else {
      const start = view.byteOffset ?? 0;
      data = src.subarray(start, start + view.byteLength);
    }
    view.buffer = 0;
    view.byteOffset = offset;
    chunks.push(data, Buffer.alloc(-data.length & 3));
    offset += (data.length + 3) & ~3;
  }
  for (const key of ['extensionsUsed', 'extensionsRequired'])
    gltf[key] = gltf[key].filter((e) => e !== 'EXT_meshopt_compression');
  gltf.buffers = [{ byteLength: offset, uri: pack + '.bin' }];
  writeFileSync('data/' + pack + '.bin', Buffer.concat(chunks));
  writeFileSync('data/' + pack + '.gltf', JSON.stringify(gltf));
}
