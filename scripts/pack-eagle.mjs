// node scripts/pack-eagle.mjs <eagle-animated.glb>
// Writes public/actors/giantEagle.glb from the rigged, animated eagle: one lighter skinned mesh in metres, facing +z, with its joints
// and its clips in the mesh's extras. A clip holds, frame by frame, how far every joint has turned from the bind pose (four 16-bit
// parts, base64), how high the hips ride, and where the neck and head sit on their parents, which stretch a little. src/game/view/clipRig.ts plays them.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as T from 'three';

const SCALE = 3.3, TRIS = 12000, PX = 1024, TURN = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -Math.PI / 2);
/** Clips kept, and how many frames of each. The game loops, stops and mixes them itself. */
const CLIPS = { Flap: 24, Carry: 24, Soar: 12, Dive: 4, Snatch: 30, Land: 42 };
await MeshoptSimplifier.ready;
const buf = readFileSync(process.argv[2]), n0 = buf.readUInt32LE(12), j = JSON.parse(buf.toString('utf8', 20, 20 + n0)), bin = buf.subarray(28 + n0);
const kept = new Map(), get = i => { if (!kept.has(i)) kept.set(i, fetch(i)); return kept.get(i); }, fetch = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], K = { 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type], from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? n * K.BYTES_PER_ELEMENT, out = new K(a.count * n);
  for (let k = 0; k < a.count; k++) out.set(new K(bin.buffer.slice(bin.byteOffset + from + k * step, bin.byteOffset + from + k * step + n * K.BYTES_PER_ELEMENT)), k * n); return a.normalized && K !== Float32Array ? Float32Array.from(out, x => x / { 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType]) : out; };

// ---- the skeleton, parents first ----
const skin = j.skins[0], up = new Map(); j.nodes.forEach((n, i) => n.children?.forEach(c => up.set(c, i)));
const depth = i => up.has(i) ? 1 + depth(up.get(i)) : 0, order = skin.joints.map((n, i) => [n, i]).sort((a, b) => depth(a[0]) - depth(b[0])), slot = new Map(order.map(([n], k) => [n, k])), old = new Map(order.map(([, i], k) => [i, k]));
const joints = order.map(([n]) => j.nodes[n].name), parents = order.map(([n]) => { let p = up.get(n); while (p !== undefined && !slot.has(p)) p = up.get(p); return p === undefined ? -1 : slot.get(p); });
const ibm = get(skin.inverseBindMatrices), bind = order.map(([, i]) => new T.Matrix4().fromArray(ibm, i * 16).invert()), pos = m => new T.Vector3().setFromMatrixPosition(m), rot = m => { const q = new T.Quaternion(); m.decompose(new T.Vector3(), q, new T.Vector3()); return q; };
const rest = bind.map(m => pos(m).applyQuaternion(TURN).multiplyScalar(SCALE)), B = bind.map(rot);

// ---- the clips ----
const sample = (s, t, quat) => { const x = get(s.input), y = get(s.output), w = quat ? 4 : 3; let i = 0; while (i < x.length - 2 && x[i + 1] < t) i++; const u = T.MathUtils.clamp((t - x[i]) / (x[i + 1] - x[i]), 0, 1), a = y.subarray(i * w, i * w + w), b = y.subarray(i * w + w, i * w + 2 * w); return quat ? new T.Quaternion(...a).slerp(new T.Quaternion(...b), u) : new T.Vector3(...a).lerp(new T.Vector3(...b), u); };
const clips = {}; let worst = 0;
for (const [name, frames] of Object.entries(CLIPS)) {
  const a = j.animations.find(a => a.name === name), len = Math.max(...a.samplers.map(s => j.accessors[s.input].max[0])), loop = name !== 'Snatch' && name !== 'Land', q = new Int16Array(frames * joints.length * 4), rise = [], neck = ['neck2', 'head'].map(() => new T.Vector3());
  for (let f = 0; f < frames; f++) {
    const t = len * f / (loop ? frames : frames - 1), local = j.nodes.map(n => ({ t: new T.Vector3(...n.translation ?? [0, 0, 0]), r: new T.Quaternion(...n.rotation ?? [0, 0, 0, 1]), s: new T.Vector3(...n.scale ?? [1, 1, 1]) }));
    for (const c of a.channels) { const s = a.samplers[c.sampler], p = c.target.path; if (p === 'rotation') local[c.target.node].r = sample(s, t, true); else local[c.target.node][p[0]] = sample(s, t, false); }
    const world = new Map(), W = i => { if (!world.has(i)) { const m = new T.Matrix4().compose(local[i].t, local[i].r, local[i].s); if (up.has(i)) m.premultiply(W(up.get(i))); world.set(i, m); } return world.get(i); };
    const d = order.map(([n], k) => TURN.clone().multiply(rot(W(n)).multiply(B[k].clone().invert())).multiply(TURN.clone().invert())), hips = joints.indexOf('hips'), at = [];
    d.forEach((x, k) => { x.toArray().forEach((v, i) => { q[(f * joints.length + k) * 4 + i] = Math.round(v * 32767); }); const real = pos(W(order[k][0])).applyQuaternion(TURN).multiplyScalar(SCALE), p = parents[k]; at[k] = p < 0 || k === hips ? real : rest[k].clone().sub(rest[p]).applyQuaternion(d[p]).add(at[p]); const s = ['neck2', 'head'].indexOf(joints[k]); if (s >= 0) neck[s].add(real.clone().sub(pos(W(order[p][0])).applyQuaternion(TURN).multiplyScalar(SCALE)).applyQuaternion(d[p].clone().invert()).multiplyScalar(1 / frames)); else worst = Math.max(worst, at[k].distanceTo(real)); });
    rise.push(+at[hips].y.toFixed(4));
  }
  clips[name] = { frames, seconds: +len.toFixed(3), loop, rise, neck: neck.flatMap(v => v.toArray().map(x => +x.toFixed(4))), turn: Buffer.from(q.buffer).toString('base64') };
}

// ---- the mesh ----
const prim = j.meshes[0].primitives[0], A = prim.attributes, P = get(A.POSITION), N = get(A.NORMAL), UV = get(A.TEXCOORD_0), J = get(A.JOINTS_0), WT = get(A.WEIGHTS_0), idx = Uint32Array.from(get(prim.indices));
const extra = new Float32Array(P.length / 3 * 5); for (let i = 0; i < P.length / 3; i++) extra.set([UV[i * 2], UV[i * 2 + 1], N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], i * 5);
const [ids] = MeshoptSimplifier.simplifyWithAttributes(idx, P, 3, extra, 5, [.05, .05, .02, .02, .02], null, TRIS * 3, .05, []), verts = [...new Set(ids)], index = new Map(verts.map((v, i) => [v, i])), n = verts.length, v = new T.Vector3();
const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), uv = new Float32Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
verts.forEach((o, i) => { v.fromArray(P, o * 3).applyQuaternion(TURN).multiplyScalar(SCALE).toArray(position, i * 3); v.fromArray(N, o * 3).applyQuaternion(TURN).normalize().toArray(normal, i * 3); uv.set([UV[o * 2], UV[o * 2 + 1]], i * 2); let left = 255; for (let k = 3; k >= 0; k--) { const w = k ? Math.round(WT[o * 4 + k] * 255) : left; si[i * 4 + k] = old.get(J[o * 4 + k]); sw[i * 4 + k] = w; left -= w; } });

const chunks = [], bufferViews = [], accessors = []; let size = 0;
const view = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = Buffer.alloc(-b.length & 3); chunks.push(b, pad); bufferViews.push({ buffer: 0, byteOffset: size, byteLength: b.length }); size += b.length + pad.length; return bufferViews.length - 1; };
const accessor = (a, parts, more) => accessors.push({ bufferView: view(a), componentType: a instanceof Float32Array ? 5126 : a instanceof Uint16Array ? 5123 : 5121, count: a.length / parts, type: parts === 1 ? 'SCALAR' : 'VEC' + parts, ...more }) - 1, box = new T.Box3().setFromArray(position), flat = l => l.flatMap(x => x.toArray().map(y => +y.toFixed(4)));
const primitive = { material: 0, attributes: { POSITION: accessor(position, 3, { min: box.min.toArray(), max: box.max.toArray() }), NORMAL: accessor(normal, 3), TEXCOORD_0: accessor(uv, 2), JOINTS_0: accessor(si, 4), WEIGHTS_0: accessor(sw, 4, { normalized: true }) }, indices: accessor(Uint16Array.from(ids, x => index.get(x)), 1) };
const pic = j.bufferViews[j.images[0].bufferView], image = view(await sharp(bin.subarray(pic.byteOffset ?? 0, (pic.byteOffset ?? 0) + pic.byteLength)).resize(PX).jpeg({ quality: 87 }).toBuffer());
const out = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [primitive], extras: { joints, parents, rest: flat(rest), clips } }], buffers: [{ byteLength: size }], bufferViews, accessors,
  images: [{ bufferView: image, mimeType: 'image/jpeg' }], textures: [{ source: 0 }], materials: [{ name: 'giantEagle', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: .84 }, doubleSided: true }] };
const json = Buffer.from(JSON.stringify(out)), pad = Buffer.alloc(-json.length & 3, 32), head = Buffer.alloc(20), tail = Buffer.alloc(8), dest = 'public/actors/giantEagle.glb';
head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + pad.length + size, 8); head.writeUInt32LE(json.length + pad.length, 12); head.write('JSON', 16); tail.writeUInt32LE(size); tail.write('BIN\0', 4);
writeFileSync(dest, Buffer.concat([head, json, pad, tail, ...chunks])); execFileSync(process.execPath, ['scripts/pack-models.mjs', dest], { stdio: 'inherit' });
console.log(n, 'corners', ids.length / 3, 'triangles', joints.length, 'joints; worst joint', (worst * 1000).toFixed(1), 'mm off'); console.log(joints.map((x, i) => x + ':' + rest[i].toArray().map(y => y.toFixed(2))).join(' ')); console.log(box.min, box.max);
