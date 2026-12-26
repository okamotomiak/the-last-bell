// Adds the golem's moves without all its limbs to public/actors/golem.glb: Grab, Stamp, Barge, Crawl, Crawl_One and Arm_Torn.
//   node scripts/pack-golem.mjs golem-moves.json [in.glb] [out.glb]
// The mesh, the pictures and the older clips stay as they are, number for number: the first time, the big lists of the mesh are written
// tighter without losing a bit (a third off the download), and new data goes behind them. Packing again replaces what was added last time.
// The JSON comes out of Blender: per clip its seconds, its frames (30 a second), where the pelvis is and each bone's turn against its parent.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const FILE = new URL('../public/actors/golem.glb', import.meta.url), [moves, from = FILE, to = from] = process.argv.slice(2);
const b = readFileSync(from), n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)); let bin = b.subarray(28 + n, 28 + n + b.readUInt32LE(20 + n));
if (!j.extras?.moves) bin = tighten(bin);
const was = j.extras?.moves ?? { animations: j.animations.length, accessors: j.accessors.length, bufferViews: j.bufferViews.length, bytes: j.buffers[0].byteLength };
for (const k of ['animations', 'accessors', 'bufferViews']) j[k].length = was[k]; bin = bin.subarray(0, was.bytes); j.extras = { ...j.extras, moves: was };
const parts = [bin]; let at = bin.length; const pad = () => { const k = (4 - at % 4) % 4; if (k) { parts.push(Buffer.alloc(k)); at += k; } }; pad();
const put = (data, type, more) => { const d = Buffer.from(data.buffer, data.byteOffset, data.byteLength); j.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: d.length }); parts.push(d); at += d.length; pad(); j.accessors.push({ bufferView: j.bufferViews.length - 1, type, ...more }); return j.accessors.length - 1; };
const node = name => j.nodes.findIndex(x => x.name === name);
for (const [name, c] of Object.entries(JSON.parse(readFileSync(moves, 'utf8')))) {
  const input = put(Float32Array.from({ length: c.n }, (_, i) => i / 30), 'SCALAR', { componentType: 5126, count: c.n, min: [0], max: [Math.fround((c.n - 1) / 30)] }), samplers = [], channels = [];
  const track = (bone, path, output) => { samplers.push({ input, output, interpolation: 'LINEAR' }); channels.push({ sampler: samplers.length - 1, target: { node: node(bone), path } }); };
  for (const [bone, keys] of Object.entries(c.q)) {
    const all = keys.flat(); if (bone === 'pelvis') track('Pelvis', 'translation', put(Float32Array.from(all), 'VEC3', { componentType: 5126, count: c.n }));
    else track(bone, 'rotation', put(Int16Array.from(all, x => Math.round(x * 32767)), 'VEC4', { componentType: 5122, normalized: true, count: c.n }));
  }
  j.animations.push({ name, samplers, channels }); console.log(name.padEnd(10), `${c.length} s, ${c.n} frames`);
}
j.buffers[0].byteLength = at; let s = Buffer.from(JSON.stringify(j)); s = Buffer.concat([s, Buffer.alloc((4 - s.length % 4) % 4, 32)]);
const head = Buffer.alloc(20), next = Buffer.alloc(8); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + s.length + at, 8); head.writeUInt32LE(s.length, 12); head.write('JSON', 16); next.writeUInt32LE(at, 0); next.write('BIN\0', 4);
writeFileSync(to, Buffer.concat([head, s, next, ...parts])); console.log(`${(at - was.bytes) / 1000 | 0} kB added`);

/** The same numbers in less room: every list of the mesh that is still written out plain is packed whole, and read back to be sure. */
function tighten(bin) {
  const EXT = 'EXT_meshopt_compression', WIDTH = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, chunks = []; let at = 0, plain = j.buffers[1].byteLength;
  const put = d => { const from = at, gap = (4 - d.length % 4) % 4; chunks.push(d, Buffer.alloc(gap)); at += d.length + gap; return from; };
  j.bufferViews.forEach((v, i) => {
    const e = v.extensions?.[EXT], from = (e ?? v).byteOffset ?? 0, d = bin.subarray(from, from + (e ?? v).byteLength); if (e) { e.byteOffset = put(d); return; }
    const a = j.accessors.filter(a => a.bufferView === i), size = a.length === 1 && !a[0].byteOffset && !a[0].sparse ? WIDTH[a[0].componentType] * PARTS[a[0].type] : 0, count = d.length / size;
    if (!size || size % 4 || count !== a[0].count || d.length < 4096) { v.byteOffset = put(d); return; }
    const small = MeshoptEncoder.encodeGltfBuffer(d, count, size, 'ATTRIBUTES', 0), back = new Uint8Array(d.length); MeshoptDecoder.decodeGltfBuffer(back, count, size, small, 'ATTRIBUTES', 'NONE');
    if (small.length > d.length * .95 || !d.equals(back)) { v.byteOffset = put(d); return; }
    v.extensions = { ...v.extensions, [EXT]: { buffer: 0, byteOffset: put(small), byteLength: small.length, byteStride: size, count, mode: 'ATTRIBUTES' } }; v.buffer = 1; v.byteOffset = plain; if (v.target === 34962) v.byteStride = size; plain += d.length + 3 & ~3;
  });
  j.buffers[0].byteLength = at; j.buffers[1].byteLength = plain; return Buffer.concat(chunks);
}
