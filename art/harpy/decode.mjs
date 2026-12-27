// The harpy's light model as plain arrays, for Blender: node decode.mjs <harpy.glb> <out folder>
import fs from 'node:fs'; import { createRequire } from 'node:module'; import { join } from 'node:path';
const need = createRequire(join(process.cwd(), 'package.json')), { MeshoptDecoder } = await import(need.resolve('three/addons/libs/meshopt_decoder.module.js')); await MeshoptDecoder.ready;
const [file, out] = process.argv.slice(2), b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = b.subarray(28 + n);
const view = i => { const v = j.bufferViews[i], e = v.extensions?.EXT_meshopt_compression; if (!e) return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); const t = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(t, e.count, e.byteStride, bin.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength), e.mode, e.filter); return t; };
const p = j.meshes[0].primitives[0]; fs.mkdirSync(out, { recursive: true });
for (const [k, i] of [...Object.entries(p.attributes), ['INDEX', p.indices]]) { const a = j.accessors[i], v = view(a.bufferView), s = j.bufferViews[a.bufferView].extensions?.EXT_meshopt_compression?.byteStride ?? 0; console.log(k, a.componentType, a.count, s); fs.writeFileSync(join(out, k + '.bin'), v); }
fs.writeFileSync(join(out, 'image.jpg'), view(j.images[0].bufferView)); fs.writeFileSync(join(out, 'extras.json'), JSON.stringify(j.meshes[0].extras));
