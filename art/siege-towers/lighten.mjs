// node art/siege-towers/lighten.mjs packed.glb public/siege/name.glb [triangles]: at most that many, part by part, and packed for the web.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';
await Promise.all([MeshoptEncoder.ready, S.ready]);
const [, , from, to, most = '32000'] = process.argv, src = readFileSync(from), size = src.readUInt32LE(12), doc = JSON.parse(src.subarray(20, 20 + size)), bin = src.subarray(28 + size), prim = doc.meshes[0].primitives[0];
const bytes = a => { const v = doc.bufferViews[doc.accessors[a].bufferView], o = v.byteOffset ?? 0; return Uint8Array.from(bin.subarray(o, o + v.byteLength)); };
const names = Object.keys(prim.attributes), raw = Object.fromEntries(names.map(n => [n, bytes(prim.attributes[n])])), count = doc.accessors[prim.attributes.POSITION].count, stride = Object.fromEntries(names.map(n => [n, raw[n].length / count]));
const pos = new Float32Array(raw.POSITION.buffer), normal = new Int8Array(raw.NORMAL.buffer), uv = new Uint16Array(raw.TEXCOORD_0.buffer); let index = new Uint32Array(bytes(prim.indices).buffer);
const bone = i => raw._BONES[i * 4], look = new Float32Array(count * 5);
for (let i = 0; i < count; i++) { for (let k = 0; k < 3; k++) look[i * 5 + k] = normal[i * 4 + k] / 127; look[i * 5 + 3] = uv[i * 2] / 65535; look[i * 5 + 4] = uv[i * 2 + 1] / 65535; }
const full = index.length / 3;
if (full > +most) {
  // One allowance of error for the whole tower, in metres: small things far up lose as much as big ones low down.
  const parts = doc.nodes[0].extras.groups.map((_, g) => { const t = []; for (let i = 0; i < index.length; i += 3) if (bone(index[i]) === g) t.push(index[i], index[i + 1], index[i + 2]); return Uint32Array.from(t); });
  const at = error => parts.map(p => S.simplifyWithAttributes(p, pos, 3, look, 5, [.012, .012, .012, .25, .25], null, 0, error, ['ErrorAbsolute', 'Permissive', 'Prune'])[0]);
  let low = 0, high = .2; for (let i = 0; i < 11; i++) { const e = (low + high) / 2; if (at(e).reduce((n, p) => n + p.length / 3, 0) > +most) low = e; else high = e; }
  const less = at(high); console.log('error', high.toFixed(4), 'm;', doc.nodes[0].extras.groups.map((g, i) => `${g.label} ${parts[i].length / 3}>${less[i].length / 3}`).join(' ')); index = Uint32Array.from(less.flatMap(p => [...p]));
}
// the points nobody uses go, and the rest come in the order they are drawn
const next = new Map(), order = []; index = index.map(i => { let n = next.get(i); if (n === undefined) { next.set(i, n = order.length); order.push(i); } return n; });
if (order.length > 65535) throw Error(order.length + ' points');
const chunks = [], views = []; let length = 0, plain = 0;
const put = (data, n, step, mode) => { const packed = n ? Buffer.from(MeshoptEncoder.encodeGltfBuffer(data, n, step, mode)) : Buffer.from(data), pad = Buffer.alloc(-packed.length & 3);
  views.push(n ? { buffer: 1, byteOffset: plain, byteLength: data.length, ...(mode === 'ATTRIBUTES' && { byteStride: step }), extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: length, byteLength: packed.length, byteStride: step, count: n, mode } } } : { buffer: 0, byteOffset: length, byteLength: packed.length });
  chunks.push(packed, pad); length += packed.length + pad.length; if (n) plain += data.length + 3 & ~3; return views.length - 1; };
const accessors = [], attributes = {};
for (const n of names) { const s = stride[n], out = new Uint8Array(order.length * s); order.forEach((o, i) => out.set(raw[n].subarray(o * s, o * s + s), i * s));
  const old = doc.accessors[prim.attributes[n]], a = { ...old, bufferView: 0, count: order.length };
  if (n === 'POSITION') { const f = new Float32Array(out.buffer); for (let i = 0; i < f.length; i++) f[i] = Math.round(f[i] * 4096) / 4096; for (const [k, op] of [['min', Math.min], ['max', Math.max]]) a[k] = [0, 1, 2].map(c => { let v = f[c]; for (let i = c; i < f.length; i += 3) v = op(v, f[i]); return v; }); }
  a.bufferView = put(out, order.length, s, 'ATTRIBUTES'); attributes[n] = accessors.push(a) - 1; }
const indices = accessors.push({ bufferView: put(new Uint8Array(Uint16Array.from(index).buffer), index.length, 2, 'TRIANGLES'), componentType: 5123, type: 'SCALAR', count: index.length }) - 1;
const pic = doc.bufferViews[doc.images[0].bufferView], picture = put(bin.subarray(pic.byteOffset, pic.byteOffset + pic.byteLength)), need = ['KHR_mesh_quantization', 'EXT_meshopt_compression'];
Object.assign(doc, { extensionsUsed: need, extensionsRequired: need, accessors, bufferViews: views, images: [{ bufferView: picture, mimeType: 'image/jpeg' }], buffers: [{ byteLength: length }, { byteLength: plain, extensions: { EXT_meshopt_compression: { fallback: true } } }] }); doc.meshes[0].primitives = [{ attributes, indices, material: 0 }];
let json = Buffer.from(JSON.stringify(doc)); json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]); const words = (...v) => Buffer.from(new Uint32Array(v).buffer);
writeFileSync(to, Buffer.concat([words(0x46546c67, 2, 28 + json.length + length, json.length, 0x4e4f534a), json, words(length, 0x4e4942), ...chunks])); console.log(to, full, 'triangles to', index.length / 3, 'with', order.length, 'points,', (28 + json.length + length) / 1000 | 0, 'KB');
