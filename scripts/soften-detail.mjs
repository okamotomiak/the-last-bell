// The detailed people bend over as wide a stretch as the plain ones do.
// art/actors.mjs softens the joints from corner to corner, five times. Between the corners of a detailed model lies a third of the way, so a shoulder pulled all
// of its cloth and iron out of a narrow strip, which smeared. This goes on softening until it reaches as far as on the plain model. Pictures, corners and triangles stay as they are.
//   npm i --no-save meshoptimizer && node scripts/soften-detail.mjs [name …]      and then scripts/make-lods.ts with the same names
// A file says in extras.soft how often it was softened, so nothing is done twice. Run it after art/actors.mjs --cinematic, which starts again at five.
import fs from 'node:fs'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
/** The giant's barrel lies over the shoulder and the chest at once, and needs a longer way: at 47 the end of its strap still smeared. */
const MORE = { siegeGiant: 205 };
const at = n => new URL('../public/' + n + '.glb', import.meta.url), read = f => { const b = fs.readFileSync(f), n = b.readUInt32LE(12); return { json: JSON.parse(b.subarray(20, 20 + n)), bin: b.subarray(28 + n) }; };
const names = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(at('campaign/detail/x').pathname.replace(/x\.glb$/, '')).filter(f => f.endsWith('.glb')).map(f => f.slice(0, -4));
for (const name of names) {
  const { json, bin } = read(at('campaign/detail/' + name)), prim = json.meshes[0].primitives[0], node = json.nodes.find(n => n.mesh === 0); if (!('_BLEND' in prim.attributes) || node.extras?.soft || !fs.existsSync(at('actors/' + name))) continue;
  const plain = read(at('actors/' + name)).json, tris = j => j.accessors[j.meshes[0].primitives[0].indices].count, ratio = tris(json) / tris(plain); if (ratio < 3) continue; // cut from the plain model, or hardly finer
  const view = a => json.bufferViews[json.accessors[a].bufferView], raw = a => { const m = view(a).extensions.EXT_meshopt_compression, out = new Uint8Array(m.count * m.byteStride); MeshoptDecoder.decodeGltfBuffer(out, m.count, m.byteStride, bin.subarray(m.byteOffset ?? 0, (m.byteOffset ?? 0) + m.byteLength), m.mode, m.filter); return out; };
  const P = new Float32Array(raw(prim.attributes.POSITION).buffer), B = raw(prim.attributes._BONES), W = raw(prim.attributes._BLEND), I = raw(prim.indices), idx = json.accessors[prim.indices].componentType === 5125 ? new Uint32Array(I.buffer) : new Uint16Array(I.buffer), n = P.length / 3, J = 1 + B.reduce((m, x) => Math.max(m, x), 0);
  // corners in one place count as one, as the picture's seams must not open
  const ids = new Map(), of = new Uint32Array(n), first = []; for (let i = 0; i < n; i++) { const k = P[i * 3] + ',' + P[i * 3 + 1] + ',' + P[i * 3 + 2]; let q = ids.get(k); if (q === undefined) { ids.set(k, q = first.length); first.push(i); } of[i] = q; }
  const near = first.map(() => new Set()); for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = of[idx[t + k]], b = of[idx[t + (k + 1) % 3]]; if (a !== b) { near[a].add(b); near[b].add(a); } }
  let w = new Float32Array(first.length * J), next = new Float32Array(w.length); first.forEach((v, q) => { for (let k = 0; k < 4; k++) w[q * J + B[v * 4 + k]] += W[v * 4 + k] / 255; });
  const rounds = (MORE[name] ?? Math.round(5 * ratio)) - 5;
  for (let r = 0; r < rounds; r++) { near.forEach((s, q) => { for (let j = 0; j < J; j++) { let sum = 0; for (const o of s) sum += w[o * J + j]; next[q * J + j] = s.size ? w[q * J + j] * .62 + sum * .38 / s.size : w[q * J + j]; } }); [w, next] = [next, w]; }
  const b4 = first.map((_, q) => { const order = Array.from({ length: J }, (_, j) => j).sort((i, j) => w[q * J + j] - w[q * J + i]).slice(0, 4), f = order.map(j => w[q * J + j] > .006 ? w[q * J + j] : 0), sum = f.reduce((a, b) => a + b), by = f.map(x => Math.round(255 * x / sum)); by[0] += 255 - by.reduce((a, b) => a + b); return [order.map((j, k) => by[k] ? j : 0), by]; });
  for (let i = 0; i < n; i++) { B.set(b4[of[i]][0], i * 4); W.set(b4[of[i]][1], i * 4); }
  node.extras.soft = rounds + 5; const parts = []; let size = 0;
  json.bufferViews.forEach((v, i) => { const m = v.extensions?.EXT_meshopt_compression ?? v, new_ = i === json.accessors[prim.attributes._BONES].bufferView ? B : i === json.accessors[prim.attributes._BLEND].bufferView ? W : null, o = m.byteOffset ?? 0, data = new_ ? MeshoptEncoder.encodeGltfBuffer(new_, n, 4, 'ATTRIBUTES') : bin.subarray(o, o + m.byteLength); m.byteOffset = size; m.byteLength = data.length; parts.push(Buffer.from(data), Buffer.alloc(-data.length & 3)); size += data.length + (-data.length & 3); });
  json.buffers[0].byteLength = size; const text = Buffer.from(JSON.stringify(json)), head = Buffer.concat([text, Buffer.alloc(-text.length & 3, 32)]), out = Buffer.alloc(20); out.write('glTF'); out.writeUInt32LE(2, 4); out.writeUInt32LE(28 + head.length + size, 8); out.writeUInt32LE(head.length, 12); out.write('JSON', 16); const mid = Buffer.alloc(8); mid.writeUInt32LE(size); mid.write('BIN\0', 4);
  const was = fs.statSync(at('campaign/detail/' + name)).size; fs.writeFileSync(at('campaign/detail/' + name), Buffer.concat([out, head, mid, ...parts])); console.log(name.padEnd(16), `${rounds + 5} times instead of 5, ${(was / 1024).toFixed(0)} KB -> ${((28 + head.length + size) / 1024).toFixed(0)} KB`);
}
