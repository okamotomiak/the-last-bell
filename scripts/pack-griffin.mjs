// node scripts/pack-griffin.mjs <griffin-animated.glb>             puts its clips into public/actors/griffin.glb
// node scripts/pack-griffin.mjs --unpack <mesh.json> <hide.jpeg>   writes the model in there for art/griffin/build.py, which animates it in Blender
// The model itself stays as pack-flyers.mjs made it, joints and all: only the clips in its extras are new. A clip holds, frame by frame, how far every
// joint has turned from the sculpt (four 16-bit parts, base64), and in `move` where the hips have gone, how far the wings are shut, and where the tips of its
// four feet are. src/game/view/griffinRig.ts plays them.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder } from 'meshoptimizer';
import * as T from 'three';

const FILE = 'public/actors/griffin.glb', open = file => { const b = readFileSync(file), n = b.readUInt32LE(12); return { b, n, j: JSON.parse(b.toString('utf8', 20, 20 + n)), bin: b.subarray(28 + n) }; }, game = open(FILE), extras = game.j.meshes[0].extras;
if (process.argv[2] === '--unpack') {
  await MeshoptDecoder.ready; const { j, bin } = game, A = j.meshes[0].primitives[0].attributes, read = i => { const a = j.accessors[i], m = j.bufferViews[a.bufferView].extensions.EXT_meshopt_compression, out = new Uint8Array(m.count * m.byteStride); MeshoptDecoder.decodeGltfBuffer(out, m.count, m.byteStride, bin.subarray(m.byteOffset, m.byteOffset + m.byteLength), m.mode, m.filter); return Array.from(new { 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array }[a.componentType](out.buffer)); };
  const { clips: _, ...bones } = extras, pic = j.bufferViews[j.images[0].bufferView]; writeFileSync(process.argv[3], JSON.stringify({ extras: bones, position: read(A.POSITION), normal: read(A.NORMAL), uv: read(A.TEXCOORD_0), skinIndex: read(A.JOINTS_0), skinWeight: read(A.WEIGHTS_0), index: read(j.meshes[0].primitives[0].indices) })); writeFileSync(process.argv[4], bin.subarray(pic.byteOffset, pic.byteOffset + pic.byteLength)); process.exit();
}
/** How many frames of each are kept. */
const KEEP = { Idle: 96, Walk: 30, Run: 18, TakeOff: 39, Flap: 30, Glide: 24, Hover: 24, Dive: 12, Land: 60, Death: 38, Death_R: 38, Fall: 14 }, LOOPS = ['Idle', 'Walk', 'Run', 'Flap', 'Glide', 'Hover', 'Fall'], FEET = ['footL', 'footR', 'padL', 'padR'], SHUT = .62;
const { j, bin } = open(process.argv[2]), { joints, parents, rest, tips } = extras, up = new Map(); j.nodes.forEach((n, i) => n.children?.forEach(c => up.set(c, i)));
const get = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type], o = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return new Float32Array(bin.buffer.slice(o, o + a.count * n * 4)); }, R = i => new T.Vector3().fromArray(rest, i * 3), ibm = get(j.skins[0].inverseBindMatrices);
const node = joints.map(x => j.nodes.findIndex(n => n.name === x)), bare = new T.Vector3(), one = new T.Vector3(), turnOf = m => { const q = new T.Quaternion(); m.decompose(bare, q, one); return q; }, bind = node.map(n => turnOf(new T.Matrix4().fromArray(ibm, j.skins[0].joints.indexOf(n) * 16).invert()));
const clips = {}; let worst = 0;
for (const [name, frames] of Object.entries(KEEP)) {
  const a = j.animations.find(a => a.name === name), seconds = Math.max(...a.samplers.map(s => j.accessors[s.input].max[0])), loop = LOOPS.includes(name), q = new Int16Array(frames * joints.length * 4), move = [], tracks = a.channels.map(c => ({ n: c.target.node, p: c.target.path, x: get(a.samplers[c.sampler].input), y: get(a.samplers[c.sampler].output) }));
  for (let f = 0; f < frames; f++) {
    const t = seconds * f / (loop ? frames : frames - 1), local = j.nodes.map(n => ({ t: new T.Vector3(...n.translation ?? [0, 0, 0]), r: new T.Quaternion(...n.rotation ?? [0, 0, 0, 1]), s: new T.Vector3(...n.scale ?? [1, 1, 1]) }));
    for (const { n, p, x, y } of tracks) { let i = 0; while (i < x.length - 2 && x[i + 1] < t) i++; const u = x.length < 2 ? 0 : T.MathUtils.clamp((t - x[i]) / (x[i + 1] - x[i]), 0, 1), k = Math.min(i + 1, x.length - 1); if (p === 'rotation') local[n].r.fromArray(y, i * 4).slerp(new T.Quaternion().fromArray(y, k * 4), u); else local[n][p[0]].fromArray(y, i * 3).lerp(new T.Vector3().fromArray(y, k * 3), u); }
    const world = new Map(), W = i => { if (!world.has(i)) { const m = new T.Matrix4().compose(local[i].t, local[i].r, local[i].s); if (up.has(i)) m.premultiply(W(up.get(i))); world.set(i, m); } return world.get(i); }, d = node.map((n, i) => turnOf(W(n)).multiply(bind[i].clone().invert()).normalize()), at = [];
    joints.forEach((_, i) => { const p = parents[i], real = new T.Vector3().setFromMatrixPosition(W(node[i])); at[i] = p < 0 ? real : R(i).sub(R(p)).applyQuaternion(d[p]).add(at[p]); worst = Math.max(worst, at[i].distanceTo(real)); d[i].toArray().forEach((v, k) => { q[(f * joints.length + i) * 4 + k] = Math.round(v * 32767); }); });
    const vane = local[j.nodes.findIndex(n => n.name === 'wingCL_vane')].s, feet = FEET.flatMap(n => { const i = joints.indexOf(n); return new T.Vector3().fromArray(tips, i * 3).sub(R(i)).applyQuaternion(d[i]).add(at[i]).toArray(); }); move.push(...[...at[0].clone().sub(R(0)).toArray(), (1 - Math.min(vane.x, vane.y, vane.z)) / SHUT, ...feet].map(x => +x.toFixed(3)));
  }
  clips[name] = { frames, seconds: +seconds.toFixed(3), loop, move, neck: [], turn: Buffer.from(q.buffer).toString('base64') };
}
extras.clips = clips; const text = Buffer.from(JSON.stringify(game.j)), json = Buffer.concat([text, Buffer.alloc(-text.length & 3, 32)]), out = Buffer.concat([game.b.subarray(0, 20), json, game.b.subarray(20 + game.n)]); out.writeUInt32LE(out.length, 8); out.writeUInt32LE(json.length, 12); writeFileSync(FILE, out); console.log(FILE, out.length, 'bytes; worst joint', (worst * 1000).toFixed(1), 'mm off');
