// Puts the triangles of a model in the order a graphics card likes, so that a corner shared by several is worked out once.
//   node scripts/order-triangles.mjs [--dry] file.glb ...
// Only the list of triangles changes. The corners keep their numbers, since faces, joints and wreck pieces are looked up by them.
// Only for packed files (scripts/pack-models.mjs), and only written where the file does not grow by it. Safe to run again.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const EXT = 'EXT_meshopt_compression';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const misses = ids => { const cache = []; let n = 0; for (const v of ids) if (!cache.includes(v)) { n++; cache.push(v); if (cache.length > 16) cache.shift(); } return n; };
for (const path of process.argv.slice(2).filter(a => a !== '--dry')) {
  const file = readFileSync(path), at = 20 + file.readUInt32LE(12), doc = JSON.parse(file.toString('utf8', 20, at)), bin = file.subarray(at + 8), fresh = new Map(); let before = 0, after = 0;
  for (const p of doc.meshes.flatMap(m => m.primitives)) {
    const a = doc.accessors[p.indices], e = doc.bufferViews[a?.bufferView]?.extensions?.[EXT]; if (e?.mode !== 'TRIANGLES' || fresh.has(e)) continue;
    const raw = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(raw, e.count, e.byteStride, bin.subarray(e.byteOffset, e.byteOffset + e.byteLength), e.mode);
    const T = e.byteStride === 4 ? Uint32Array : Uint16Array, ids = Uint32Array.from(new T(raw.buffer)), was = misses(ids), next = ids.slice(), [remap] = MeshoptEncoder.reorderMesh(next, true, false), back = new Uint32Array(remap.length);
    remap.forEach((to, from) => { if (to !== 0xffffffff) back[to] = from; }); next.forEach((v, i) => { next[i] = back[v]; });
    const now = misses(next), better = now < was * .97; before += was; after += better ? now : was;
    if (better) fresh.set(e, MeshoptEncoder.encodeGltfBuffer(new Uint8Array(T.from(next).buffer), e.count, e.byteStride, 'TRIANGLES', 0));
  }
  const chunks = []; let end = 0; const put = b => { const from = end, gap = -b.length & 3; chunks.push(b, Buffer.alloc(gap)); end += b.length + gap; return from; };
  for (const v of doc.bufferViews) { const e = v.extensions?.[EXT], w = e ?? v, b = fresh.get(e) ?? bin.subarray(w.byteOffset ?? 0, (w.byteOffset ?? 0) + w.byteLength); w.byteOffset = put(b); w.byteLength = b.length; }
  doc.buffers[0].byteLength = end; let json = Buffer.from(JSON.stringify(doc)); json = Buffer.concat([json, Buffer.alloc(-json.length & 3, ' ')]);
  const head = Buffer.alloc(20), body = Buffer.alloc(8); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + end, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16); body.writeUInt32LE(end); body.write('BIN\0', 4);
  const out = Buffer.concat([head, json, body, ...chunks]), keep = fresh.size && out.length <= file.length; if (keep && !process.argv.includes('--dry')) writeFileSync(path, out);
  console.log(path, 'corners worked out', before, 'to', after, '|', file.length, 'to', out.length, 'bytes', keep ? '' : '(left as it is)');
}
