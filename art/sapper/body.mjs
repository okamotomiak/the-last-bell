// The sapper's body out of the game, for animate.py to put on its bones: node art/sapper/body.mjs <folder>. Writes body.json and body.jpg there.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
const buf = readFileSync('public/actors/sapper.glb'), n = buf.readUInt32LE(12), j = JSON.parse(buf.toString('utf8', 20, 20 + n)), bin = buf.subarray(28 + n), to = process.argv[2]; await MeshoptDecoder.ready;
const view = i => { const v = j.bufferViews[i], x = v.extensions?.EXT_meshopt_compression; if (!x) return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); const out = new Uint8Array(x.count * x.byteStride); MeshoptDecoder.decodeGltfBuffer(out, x.count, x.byteStride, bin.subarray(x.byteOffset ?? 0, (x.byteOffset ?? 0) + x.byteLength), x.mode, x.filter); return out; };
const read = i => { const a = j.accessors[i], w = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], K = { 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array, 5125: Uint32Array }[a.componentType], v = j.bufferViews[a.bufferView], raw = view(a.bufferView), size = w * K.BYTES_PER_ELEMENT, step = v.byteStride ?? v.extensions?.EXT_meshopt_compression?.byteStride ?? size, out = [];
  for (let k = 0; k < a.count; k++) out.push(...new K(raw.slice(k * step, k * step + size).buffer)); return a.normalized ? out.map(x => x / { 5121: 255, 5123: 65535 }[a.componentType]) : out; };
const p = j.meshes[0].primitives[0], a = p.attributes;
writeFileSync(`${to}/body.json`, JSON.stringify({ at: read(a.POSITION), uv: read(a.TEXCOORD_0), bones: read(a._BONES), blend: read(a._BLEND), tris: read(p.indices), binds: j.nodes[0].extras.inverseBind })); writeFileSync(`${to}/body.jpg`, view(j.images[0].bufferView));
