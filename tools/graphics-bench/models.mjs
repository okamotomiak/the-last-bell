// What the models in public/ hold, and what two versions of one differ by.
//   node tools/graphics-bench/models.mjs                 every model: KB raw, gzip, brotli, meshopt or not, vertices, doubled vertices, vertices worked out per triangle (ACMR)
//   node tools/graphics-bench/models.mjs old.glb new.glb  the largest difference of every attribute, and whether the triangles are the same
import fs from 'node:fs'; import zlib from 'node:zlib'; import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const TYPE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
export function open(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), json = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n), views = new Map();
  const view = i => { if (views.has(i)) return views.get(i); const v = json.bufferViews[i], m = v.extensions?.EXT_meshopt_compression; let out;
    if (m) { out = new Uint8Array(m.count * m.byteStride); MeshoptDecoder.decodeGltfBuffer(out, m.count, m.byteStride, bin.subarray(m.byteOffset ?? 0, (m.byteOffset ?? 0) + m.byteLength), m.mode, m.filter); } else out = Uint8Array.from(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
    views.set(i, out); return out; };
  /** the numbers of one accessor, packed tight and with -1..1 or 0..1 where it says so */
  const read = i => { const a = json.accessors[i], T = TYPE[a.componentType], n = N[a.type], size = T.BYTES_PER_ELEMENT, v = view(a.bufferView), step = json.bufferViews[a.bufferView].byteStride || size * n, out = new Float64Array(a.count * n), dv = new DataView(v.buffer);
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType], top = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 1;
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[get]((a.byteOffset ?? 0) + k * step + c * size, true) / top; return { n, count: a.count, out }; };
  return { json, read, bytes: b };
}
const prims = d => (d.json.meshes ?? []).flatMap(m => m.primitives), files = process.argv.slice(2);
if (files.length === 2) {
  const [A, B] = files.map(open), P = prims(A), Q = prims(B); if (P.length !== Q.length) throw new Error('another number of parts');
  for (const [k, p] of P.entries()) {
    const q = Q[k], line = [];
    for (const name in p.attributes) { const a = A.read(p.attributes[name]), b = B.read(q.attributes[name]); let most = 0, span = 0; if (a.count !== b.count) throw new Error(name); a.out.forEach((v, i) => { most = Math.max(most, Math.abs(v - b.out[i])); span = Math.max(span, Math.abs(v)); }); line.push(`${name} ${most ? most.toExponential(2) + ' of ' + span.toFixed(2) : 'same'}`); }
    const turn = t => { const m = t.indexOf(Math.min(...t)); return [t[m], t[(m + 1) % 3], t[(m + 2) % 3]].join(); }, tris = (d, i) => { const { out } = d.read(i); return Array.from({ length: out.length / 3 }, (_, k) => turn([...out.subarray(k * 3, k * 3 + 3)])).join(' '); }, loose = t => t.split(' ').sort().join(' ');
    console.log(line.join(', '), '| triangles', p.indices === undefined || tris(A, p.indices) === tris(B, q.indices) ? 'same, in the same order' : loose(tris(A, p.indices)) === loose(tris(B, q.indices)) ? 'same, in another order' : 'DIFFERENT');
  }
  const own = d => (d.json.images ?? []).map(i => { const v = d.json.bufferViews[i.bufferView], at = 28 + d.bytes.readUInt32LE(12) + (v.byteOffset ?? 0); return d.bytes.subarray(at, at + v.byteLength).toString('base64'); }).join();
  console.log('pictures', own(A) === own(B) ? 'same' : 'DIFFERENT');
}
for (const f of files.length ? files : fs.readdirSync('public', { recursive: true }).filter(f => f.endsWith('.glb')).map(f => 'public/' + f).sort()) {
  const d = open(f); let verts = 0, twice = 0, runs = 0, tris = 0; const seen = new Set();
  for (const p of prims(d)) {
    const key = Object.values(p.attributes).join(); if (!seen.has(key)) { seen.add(key); const cols = Object.values(p.attributes).map(d.read), all = new Set(); for (let i = 0; i < cols[0].count; i++) all.add(cols.map(c => c.out.subarray(i * c.n, i * c.n + c.n).join()).join('|')); verts += cols[0].count; twice += cols[0].count - all.size; }
    if (p.indices !== undefined) { const cache = []; for (const v of d.read(p.indices).out) if (!cache.includes(v)) { runs++; cache.push(v); if (cache.length > 16) cache.shift(); } tris += d.json.accessors[p.indices].count / 3; }
  }
  console.log(f, [d.bytes, zlib.gzipSync(d.bytes), files.length ? zlib.brotliCompressSync(d.bytes) : ''].map(b => b.length >> 10).join('/'), 'KB', d.json.extensionsUsed?.includes('EXT_meshopt_compression') ? 'meshopt' : 'PLAIN', verts, 'vertices', twice, 'doubled, ACMR', (runs / Math.max(1, tris)).toFixed(2));
}
