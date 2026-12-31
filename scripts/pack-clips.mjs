// node scripts/pack-clips.mjs giantEagle <eagle-animated (1).glb> <eagle-animated.glb>   the second one for its Dive, which the newer has not
// node scripts/pack-clips.mjs warhorse <warhorse-animated.glb> <mounted-knight-animated.glb>
// node scripts/pack-clips.mjs bayHorse <raider-horse-animated.glb> <mounted-knight-animated.glb>
// node scripts/pack-clips.mjs wyvern <wyvern-animated.glb>
// node scripts/pack-clips.mjs harpy art/harpy/harpy-animated.glb   her fight with the eagle counts on the order of her first 16 joints
// node scripts/pack-clips.mjs warg <warg-animated.glb>   drawn with the people (actors.ts, wargRig.ts), so its mesh is kept in the small frame the coats are painted in
// node scripts/pack-clips.mjs vanguard <dwarven-vanguard-animated.glb>
// node scripts/pack-clips.mjs demolitionist <dwarven-demolitionist-animated.glb>   the game puts the barrel into his hands itself (view/demolitionRig.ts)
// node scripts/pack-clips.mjs mountainMage <Dwarven_Mountain_Mage.glb>
// node scripts/pack-clips.mjs batSwarm <bat-animated.glb>   its mesh is the packed one already, so it is kept as it is
// Writes public/actors/<name>.glb from a rigged, animated animal: one lighter skinned mesh in metres, facing +z, with its joints
// and its clips in the mesh's extras. A clip holds, frame by frame, how far every joint has turned from the bind pose (four 16-bit
// parts, base64), and how the middle of the body and the four shoulders and hips move; for the eagle also where the neck and head sit on their parents, which stretch
// a little. With --detail at the end it writes the model for the field guide's full view instead, public/campaign/detail/<name>.glb: some 90,000 triangles, a 2048 px picture and no clips.
// src/game/view/clipRig.ts plays them. The raiders' bay horse has no fall of its own: it borrows the warhorse's, each bone measured from where it stands in its own file.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as T from 'three';

const turned = a => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), a), KIND = {
  /* clips: how many frames of each are kept. The game loops, stops and mixes them itself. */
  giantEagle: { SCALE: 3.3, TURN: turned(-Math.PI / 2), once: ['Grab'], hub: 'hips', long: ['neck2', 'head'], CLIPS: { Flap: 64, FlapSlow: 48, Carry: 64, Soar: 18, Dive: 4, Grab: 72 } },
  warhorse: { SCALE: 1.05, TURN: turned(0), once: ['Horse_Falls'], hub: 'body', long: [], slide: ['shoulder_FL', 'shoulder_FR', 'hip_HL', 'hip_HR'], CLIPS: { Idle: 30, Walk: 24, Trot: 20, Canter: 20, Gallop: 20, Horse_Falls: 34 } },
  bayHorse: { SCALE: 1, TURN: turned(0), once: ['Horse_Falls'], hub: 'body', long: [], slide: ['shoulder_FL', 'shoulder_FR', 'hip_HL', 'hip_HR'], CLIPS: { Idle: 30, Walk: 24, Trot: 20, Canter: 20, Gallop: 20, Horse_Falls: 34 } },
  wyvern: { SCALE: 4.8, TURN: turned(-Math.PI / 2), once: ['Land', 'TakeOff', 'Threat', 'Strike'], hub: 'hips', long: [], TRIS: 14000, CLIPS: { Flap: 24, Glide: 16, Hover: 24, Dive: 8, Strike: 18, Land: 40, Stand: 32, Threat: 40, TakeOff: 32 } },
  batSwarm: { SCALE: 1, TURN: turned(0), once: ['Swoop', 'Death'], hub: 'pelvis', long: [], TRIS: 3200, SIDE: 512, CLIPS: { Flap: 16, Swoop: 20, Death: 56 } },
  harpy: { SCALE: 1, TURN: turned(0), once: ['Dive', 'Grab', 'Rake', 'Robbed', 'Death_Land'], hub: 'pelvis', long: [], TRIS: 13000, order: ['pelvis', 'chest', 'neck1', 'head', 'thighL', 'shinL', 'padL', 'thighR', 'shinR', 'padR', 'wingAL', 'wingBL', 'wingCL', 'wingAR', 'wingBR', 'wingCR', 'wingDL', 'wingDR', 'toe1L', 'toe3L', 'toe1R', 'toe3R', 'skirt'],
    CLIPS: { Flap: 26, Hover: 26, Glide: 30, Dive: 19, Grab: 25, Carry: 34, Rake: 22, Robbed: 31, Death_Fall: 30, Death_Land: 37 } },
  vanguard: { SCALE: 1, TURN: turned(0), once: ['Cut_R', 'Cut_L', 'Cross', 'Hit', 'Aim', 'Launch', 'Latch', 'Board', 'Brace', 'Smash', 'Flip', 'Land', 'Death', 'Cheer'], hub: 'pelvis', long: [], TRIS: 18000, light: 1.25,
    CLIPS: { Idle: 36, Walk: 20, Run: 18, Cut_R: 16, Cut_L: 16, Cross: 20, Hit: 12, Aim: 12, Launch: 10, Swing: 16, Latch: 14, Hack: 48, Board: 28, Brace: 24, Smash: 24, Flip: 24, Land: 20, Fall: 16, Death: 30, Cheer: 24 } },
  demolitionist: { SCALE: 1, TURN: turned(0), once: ['Haul_Hit', 'Haul_Aim', 'Haul_Launch', 'Plant', 'Haul_Land', 'Cut_R', 'Back', 'Hit', 'Aim', 'Launch', 'Flip', 'Land', 'Death', 'Cheer'], hub: 'pelvis', long: [], TRIS: 18000, light: 1.25,
    CLIPS: { Haul: 36, Haul_Walk: 20, Haul_Run: 18, Haul_Hit: 12, Haul_Aim: 12, Haul_Launch: 10, Haul_Swing: 16, Plant: 24, Haul_Land: 20, Haul_Fall: 16, Idle: 36, Walk: 20, Run: 18, Cut_R: 16, Back: 18, Hit: 12, Aim: 12, Launch: 10, Swing: 16, Flip: 24, Land: 20, Fall: 16, Death: 30, Cheer: 24 } },
  mountainMage: { SCALE: 1, TURN: turned(0), once: ['Heave', 'Shove', 'Kick', 'Catch', 'Hurl', 'Lower', 'Aside', 'Cut_R', 'Back', 'Hit', 'Land', 'Death', 'Cheer'], hub: 'pelvis', long: [], TRIS: 18000, light: 1.12,
    CLIPS: { Idle: 36, Ready: 32, Walk: 20, Run: 18, Heave: 54, Shove: 54, Kick: 54, Catch: 22, Hold: 24, Hurl: 40, Lower: 30, Tired: 32, Aside: 30, Cut_R: 24, Back: 24, Hit: 12, Land: 20, Fall: 16, Death: 30, Cheer: 24 } },
  /* light: how much its darks are lifted, for steel that has no shine of its own here; what is bright stays as it is. across: how far the sculpt stands off its middle, metres. shrink: metres in one unit of the mesh. */
  warg: { SCALE: .8, TURN: turned(0), once: ['Leap_Bite'], hub: 'body', long: [], slide: ['scapula_L', 'scapula_R', 'hips'], TRIS: 22000, across: -.085, shrink: 2.09, CLIPS: { Stand: 24, Howl: 36, Bark: 26, Stalk: 32, Walk: 28, Trot: 48, Gallop: 40, Leap_Bite: 46 } } };
const DETAIL = process.argv.at(-1) === '--detail', NAME = process.argv[2], { SCALE, TURN, CLIPS, once, hub, long, order: wanted, slide = [], TRIS = 12000, across = 0, shrink = 1, light = 1, SIDE = 1024 } = KIND[NAME], PX = DETAIL ? 2048 : SIDE, MOST = DETAIL ? 90000 : TRIS;
await MeshoptSimplifier.ready;
function open(file) { const buf = readFileSync(file), n0 = buf.readUInt32LE(12), j = JSON.parse(buf.toString('utf8', 20, 20 + n0)), bin = buf.subarray(28 + n0);
const kept = new Map(), get = i => { if (!kept.has(i)) kept.set(i, fetch(i)); return kept.get(i); }, fetch = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], K = { 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type], from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? n * K.BYTES_PER_ELEMENT, out = new K(a.count * n);
  for (let k = 0; k < a.count; k++) out.set(new K(bin.buffer.slice(bin.byteOffset + from + k * step, bin.byteOffset + from + k * step + n * K.BYTES_PER_ELEMENT)), k * n); return a.normalized && K !== Float32Array ? Float32Array.from(out, x => x / { 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType]) : out; };
  const up = new Map(); j.nodes.forEach((n, i) => n.children?.forEach(c => up.set(c, i))); return { j, bin, get, up }; }
const files = process.argv.slice(3, DETAIL ? -1 : undefined).map(open), { j, bin, get, up } = files[0];

// ---- the skeleton, parents first ----
const skin = j.skins[0];
const depth = i => up.has(i) ? 1 + depth(up.get(i)) : 0, place = ([n]) => wanted ? wanted.indexOf(j.nodes[n].name) : depth(n), order = skin.joints.map((n, i) => [n, i]).sort((a, b) => place(a) - place(b)), slot = new Map(order.map(([n], k) => [n, k])), old = new Map(order.map(([, i], k) => [i, k]));
const joints = order.map(([n]) => j.nodes[n].name), parents = order.map(([n]) => { let p = up.get(n); while (p !== undefined && !slot.has(p)) p = up.get(p); return p === undefined ? -1 : slot.get(p); });
const ibm = get(skin.inverseBindMatrices), bind = order.map(([, i]) => new T.Matrix4().fromArray(ibm, i * 16).invert()), pos = m => new T.Vector3().setFromMatrixPosition(m), rot = m => { const q = new T.Quaternion(); m.decompose(new T.Vector3(), q, new T.Vector3()); return q; };
const rest = bind.map(m => pos(m).applyQuaternion(TURN).multiplyScalar(SCALE)), B = bind.map(rot);

// ---- the clips ----
const sample = (get, s, t, quat) => { const x = get(s.input), y = get(s.output), w = quat ? 4 : 3; let i = 0; while (i < x.length - 2 && x[i + 1] < t) i++; const u = T.MathUtils.clamp((t - x[i]) / (x[i + 1] - x[i]), 0, 1), a = y.subarray(i * w, i * w + w), b = y.subarray(i * w + w, i * w + 2 * w); return quat ? new T.Quaternion(...a).slerp(new T.Quaternion(...b), u) : new T.Vector3(...a).lerp(new T.Vector3(...b), u); };
// Where the bones of another file stand, for a clip that was made on a horse of another build.
const restOf = f => { const s = f.j.skins[0], m = f.get(s.inverseBindMatrices), at = new Map(s.joints.map((n, i) => [f.j.nodes[n].name, pos(new T.Matrix4().fromArray(m, i * 16).invert()).applyQuaternion(TURN).multiplyScalar(SCALE)])); return joints.map((x, k) => at.get(x) ?? rest[k]); };
const clips = {}; let worst = 0, worstAt = '';
for (const [name, frames] of DETAIL ? [] : Object.entries(CLIPS)) {
  const file = files.find(f => f.j.animations.some(a => a.name === name)), { j, get, up } = file, stood = restOf(file), a = j.animations.find(a => a.name === name), node = joints.map(x => j.nodes.findIndex(n => n.name === x)), len = Math.max(...a.samplers.map(s => j.accessors[s.input].max[0])), loop = !once.includes(name), q = new Int16Array(frames * joints.length * 4), rise = [], move = [], neck = long.map(() => new T.Vector3());
  for (let f = 0; f < frames; f++) {
    const t = len * f / (loop ? frames : frames - 1), local = j.nodes.map(n => ({ t: new T.Vector3(...n.translation ?? [0, 0, 0]), r: new T.Quaternion(...n.rotation ?? [0, 0, 0, 1]), s: new T.Vector3(...n.scale ?? [1, 1, 1]) }));
    for (const c of a.channels) { const s = a.samplers[c.sampler], p = c.target.path; if (p === 'rotation') local[c.target.node].r = sample(get, s, t, true); else local[c.target.node][p[0]] = sample(get, s, t, false); }
    const world = new Map(), W = i => { if (!world.has(i)) { const m = new T.Matrix4().compose(local[i].t, local[i].r, local[i].s); if (up.has(i)) m.premultiply(W(up.get(i))); world.set(i, m); } return world.get(i); };
    const d = []; order.forEach((_, k) => { d[k] = node[k] < 0 ? d[parents[k]].clone() : TURN.clone().multiply(rot(W(node[k])).multiply(B[k].clone().invert())).multiply(TURN.clone().invert()); }); const hips = joints.indexOf(hub), at = [], shift = []; if (!long.length && parents[hips] >= 0) d[parents[hips]] = d[hips]; // an empty root goes along
    d.forEach((x, k) => { x.toArray().forEach((v, i) => { q[(f * joints.length + k) * 4 + i] = Math.round(v * 32767); }); const p = parents[k]; if (node[k] < 0) { at[k] = rest[k].clone().sub(rest[p]).applyQuaternion(d[p]).add(at[p]); return; } const real = pos(W(node[k])).applyQuaternion(TURN).multiplyScalar(SCALE); at[k] = p < 0 || k === hips ? real : stood[k].clone().sub(stood[p]).applyQuaternion(d[p]).add(at[p]); const s = long.indexOf(joints[k]); if (s >= 0) neck[s].add(real.clone().sub(pos(W(node[p])).applyQuaternion(TURN).multiplyScalar(SCALE)).applyQuaternion(d[p].clone().invert()).multiplyScalar(1 / frames)); else { const own = real.clone().sub(p < 0 ? rest[k] : at[p]); if (slide.includes(joints[k])) { own.applyQuaternion(d[p].clone().invert()).sub(stood[k].clone().sub(stood[p])); shift[slide.indexOf(joints[k])] = own; at[k] = real; } if (at[k].distanceTo(real) > worst) { worst = at[k].distanceTo(real); worstAt = `${name} ${joints[k]}`; } } });
    rise.push(+at[hips].y.toFixed(4)); [at[hips].clone().sub(stood[hips]), ...shift].forEach(v => v.toArray().forEach(x => move.push(+x.toFixed(4))));
  }
  clips[name] = { frames, seconds: +len.toFixed(3), loop, ...(long.length ? { rise } : { move }), neck: neck.flatMap(v => v.toArray().map(x => +x.toFixed(4))), turn: Buffer.from(q.buffer).toString('base64') };
}

// ---- the mesh ----
const prim = j.meshes[0].primitives[0], A = prim.attributes, P = get(A.POSITION), N = get(A.NORMAL), UV = get(A.TEXCOORD_0), J = get(A.JOINTS_0), WT = get(A.WEIGHTS_0), idx = Uint32Array.from(get(prim.indices));
const extra = new Float32Array(P.length / 3 * 5); for (let i = 0; i < P.length / 3; i++) extra.set([UV[i * 2], UV[i * 2 + 1], N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], i * 5);
const [ids] = MeshoptSimplifier.simplifyWithAttributes(idx, P, 3, extra, 5, [.05, .05, .02, .02, .02], null, Math.min(MOST * 3, idx.length), .05, []), verts = [...new Set(ids)], index = new Map(verts.map((v, i) => [v, i])), n = verts.length, v = new T.Vector3();
const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), uv = new Float32Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
verts.forEach((o, i) => { v.fromArray(P, o * 3).applyQuaternion(TURN).multiplyScalar(SCALE).toArray(position, i * 3); v.fromArray(N, o * 3).applyQuaternion(TURN).normalize().toArray(normal, i * 3); uv.set([UV[o * 2], UV[o * 2 + 1]], i * 2); let left = 255; for (let k = 3; k >= 0; k--) { const w = k ? Math.round(WT[o * 4 + k] * 255) : left; si[i * 4 + k] = old.get(J[o * 4 + k]); sw[i * 4 + k] = w; left -= w; } });

if (shrink !== 1) for (let i = 0; i < position.length; i++) position[i] = (position[i] - (i % 3 ? 0 : across)) / shrink;
const chunks = [], bufferViews = [], accessors = []; let size = 0;
const view = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = Buffer.alloc(-b.length & 3); chunks.push(b, pad); bufferViews.push({ buffer: 0, byteOffset: size, byteLength: b.length }); size += b.length + pad.length; return bufferViews.length - 1; };
const accessor = (a, parts, more) => accessors.push({ bufferView: view(a), componentType: a instanceof Float32Array ? 5126 : a instanceof Uint16Array ? 5123 : a instanceof Uint32Array ? 5125 : 5121, count: a.length / parts, type: parts === 1 ? 'SCALAR' : 'VEC' + parts, ...more }) - 1, box = new T.Box3().setFromArray(position), flat = l => l.flatMap(x => x.toArray().map(y => +y.toFixed(4)));
const primitive = { material: 0, attributes: { POSITION: accessor(position, 3, { min: box.min.toArray(), max: box.max.toArray() }), NORMAL: accessor(normal, 3), TEXCOORD_0: accessor(uv, 2), [shrink === 1 ? 'JOINTS_0' : '_BONES']: accessor(si, 4), [shrink === 1 ? 'WEIGHTS_0' : '_BLEND']: accessor(sw, 4, { normalized: true }) }, indices: accessor((n > 65535 ? Uint32Array : Uint16Array).from(ids, x => index.get(x)), 1) };
const lifted = async p => { if (light === 1) return p; const { data, info } = await p.removeAlpha().raw().toBuffer({ resolveWithObject: true }); for (let i = 0; i < data.length; i++) data[i] = Math.round(255 * (data[i] / 255) ** (1 / light)); return sharp(data, { raw: info }); };
const pic = j.bufferViews[j.images[0].bufferView], image = view(await (await lifted(sharp(bin.subarray(pic.byteOffset ?? 0, (pic.byteOffset ?? 0) + pic.byteLength)).resize(PX))).jpeg({ quality: 87 }).toBuffer());
const extras = { joints, parents, rest: flat(rest), ...(DETAIL ? {} : { clips }), ...(shrink === 1 ? {} : { inverseBind: rest.map(p => [shrink, 0, 0, 0, 0, shrink, 0, 0, 0, 0, shrink, 0, ...new T.Vector3(across, 0, 0).sub(p).toArray().map(x => +x.toFixed(4)), 1]) }) };
const out = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [shrink === 1 ? { mesh: 0 } : { mesh: 0, name: NAME, extras }], meshes: [{ primitives: [primitive], ...(shrink === 1 ? { extras } : {}) }], buffers: [{ byteLength: size }], bufferViews, accessors,
  images: [{ bufferView: image, mimeType: 'image/jpeg' }], textures: [{ source: 0 }], materials: [{ name: NAME, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: .84 }, doubleSided: true }] };
const json = Buffer.from(JSON.stringify(out)), pad = Buffer.alloc(-json.length & 3, 32), head = Buffer.alloc(20), tail = Buffer.alloc(8), dest = `public/${DETAIL ? 'campaign/detail' : 'actors'}/${NAME}.glb`;
head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + pad.length + size, 8); head.writeUInt32LE(json.length + pad.length, 12); head.write('JSON', 16); tail.writeUInt32LE(size); tail.write('BIN\0', 4);
writeFileSync(dest, Buffer.concat([head, json, pad, tail, ...chunks])); execFileSync(process.execPath, ['scripts/pack-models.mjs', dest], { stdio: 'inherit' });
console.log(n, 'corners', ids.length / 3, 'triangles', joints.length, 'joints; worst joint', (worst * 1000).toFixed(1), 'mm off:', worstAt); console.log(joints.map((x, i) => x + ':' + rest[i].toArray().map(y => y.toFixed(2))).join(' ')); console.log(box.min, box.max);
