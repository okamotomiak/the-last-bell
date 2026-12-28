// What the zombie bear does, out of its animated model: node scripts/pack-zombear.mjs <zombear-clips.glb>
// The model is made by art/zombear/clips.py in Blender, on the skeleton of public/actors/zombear.glb. Writes src/game/view/zombear-data.ts: every clip as rows of the channels of
// beastRig.ts, as pack-beast-clips.mjs does for the living bear, so that the game plants the paws and blends them with everything else it does. Read by zombearClips.ts.
// All of it is told in the frame of the clip's `root`: that is what stands on end in the climb and rolls over in the death. How far it has rolled is the last column.
import { readFileSync, writeFileSync } from 'node:fs';
import * as T from 'three';
import { BeastRig, newPose } from '../src/game/view/beastRig.ts';

const V = T.Vector3, buf = readFileSync(process.argv[2]), n0 = buf.readUInt32LE(12), j = JSON.parse(buf.toString('utf8', 20, 20 + n0)), bin = buf.subarray(28 + n0);
const read = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], o = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0); if (a.componentType !== 5126) throw Error('floats only'); return new Float32Array(bin.buffer.slice(o, o + a.count * n * 4)); };
const up = new Map(), id = {}; j.nodes.forEach((n, i) => { id[n.name] = i; n.children?.forEach(c => up.set(c, i)); });
const clips = Object.fromEntries(j.animations.map(a => [a.name, a.channels.map(c => ({ node: c.target.node, path: c.target.path, x: read(a.samplers[c.sampler].input), y: read(a.samplers[c.sampler].output) }))]));
/** Where every joint is and how it is turned at a moment, against the root of the clip. */
function at(clip, t) {
  const L = j.nodes.map(n => [new V(...n.translation ?? [0, 0, 0]), new T.Quaternion(...n.rotation ?? [0, 0, 0, 1])]);
  for (const { node, path, x, y } of clip ? clips[clip] : []) { if (path === 'scale') continue; const w = path === 'rotation' ? 4 : 3; let i = 0; while (i < x.length - 2 && x[i + 1] < t) i++; const u = x.length < 2 ? 0 : T.MathUtils.clamp((t - x[i]) / (x[i + 1] - x[i]), 0, 1), A = y.subarray(i * w, i * w + w), B = x.length < 2 ? A : y.subarray(i * w + w, i * w + 2 * w); if (w === 4) L[node][1].set(...A).slerp(new T.Quaternion(...B), u); else L[node][0].set(...A).lerp(new V(...B), u); }
  const M = new Map(), W = i => { if (!M.has(i)) { const n = j.nodes[i], m = i === id.root ? new T.Matrix4().compose(new V(...n.translation ?? [0, 0, 0]), new T.Quaternion(...n.rotation ?? [0, 0, 0, 1]), new V(1, 1, 1)) : new T.Matrix4().compose(...L[i], new V(1, 1, 1)); if (up.has(i)) m.premultiply(W(up.get(i))); M.set(i, m); } return M.get(i); };
  return { p: k => new V().setFromMatrixPosition(W(id[k])), q: k => new T.Quaternion().setFromRotationMatrix(W(id[k])), root: L[id.root][1] };
}
const file = readFileSync('public/actors/zombear.glb'), model = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))).meshes[0].extras, rig = new BeastRig({ userData: model, geometry: { attributes: { position: new T.BufferAttribute(new Float32Array((model.muzzle + 1) * 3), 3) } } }, 'zombear');
const rest = at(), upright = j.nodes[id.root].rotation ? new T.Quaternion(...j.nodes[id.root].rotation) : new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), mix = (a, b, k) => a + (b - a) * k, LEGS = [['upperL', 'pawL', 'toesL', 1], ['upperR', 'pawR', 'toesR', -1], ['thighL', 'hockL', 'padL', 1], ['thighR', 'hockR', 'padR', -1]], SCALE = 1000;
model.joints.forEach((k, i) => { const d = rest.p(k).distanceTo(new V().fromArray(model.rest, i * 3)); if (d > .002) throw Error(`${k} is ${d.toFixed(3)} m from where the game has it`); });
function rows(clip, n) {
  const secs = Math.max(...clips[clip].map(c => c.x.at(-1))), off = [];
  const out = Array.from({ length: n }, (_, i) => {
    const m = at(clip, secs * i / (n - 1)), turn = k => { e.setFromQuaternion(m.q(k).multiply(rest.q(k).invert())); return [e.x, e.y, e.z]; };
    const h = turn('pelvis'), c = turn('chest'), H = turn('head'), N = turn('neck2'), t = turn('tail1'), pitch = (h[0] + c[0]) / 2, flex = c[0] - h[0], yaw = (h[1] + c[1]) / 2, o = m.p('spine2').sub(rest.p('spine2'));
    const q = m.q('head').multiply(rest.q('head').invert()).invert().multiply(m.q('jaw').multiply(rest.q('jaw').invert())), open = 2 * Math.atan2(q.x, q.w), roll = new T.Euler().setFromQuaternion(m.root.clone().multiply(upright.clone().invert()), 'YXZ');
    const r = [o.x, o.y - rig.hip * .12 * flex, o.z, pitch, yaw, (h[2] + c[2]) / 2, flex, c[1] - h[1], c[2] - h[2], (N[0] - mix(c[0], H[0], .68)) / .8, N[1] - mix(c[1], H[1], .68), H[0], H[1] - yaw, H[2] - (h[2] + c[2]) / 2, open / .5 + 1, -(t[0] - h[0] * .8) / .59, (t[1] - h[1] * .82) / .47];
    // of each paw: how far outward, up and forward of where it stands at rest, heel and toes
    LEGS.forEach(([, a, b, side], l) => { const v = m.p(b), y = m.p(b).y - rest.p(b).y; r.push((v.x - rig.home[l].x) * side, y, v.z - rig.home[l].z, turn(a)[0], turn(b)[0]); });
    r.push(roll.z);
    const p = newPose(); ['x', 'y', 'z', 'pitch', 'yaw', 'roll', 'flex', 'bend', 'twist', 'neck', 'neckYaw', 'head', 'headYaw', 'headRoll', 'jaw', 'tail', 'tailYaw'].forEach((k, x) => { p[k] = r[x]; });
    p.paw.forEach((w, l) => { const o = 17 + l * 5; w[0] = rig.home[l].x + r[o] * LEGS[l][3]; w[1] = r[o + 1]; w[2] = rig.home[l].z + r[o + 2]; w[3] = r[o + 3]; w[4] = r[o + 4]; w[5] = .5; });
    rig.solve(p); for (const k of ['pelvis', 'chest', 'head', 'upperL', 'thighL', 'toesL', 'toesR', 'padL', 'padR', 'foreR', 'shinR']) off.push([rig.at[rig.id[k]].distanceTo(m.p(k)), k, i]);
    return r.map(x => Math.round(x * SCALE) || 0);
  });
  off.sort((a, b) => b[0] - a[0]); console.log(clip.padEnd(11), secs.toFixed(2), 's, off by', (off.reduce((a, x) => a + x[0], 0) / off.length).toFixed(3), 'm, at most', off[0][0].toFixed(2), off[0][1], off[0][2]); return out;
}
const NAMES = { IDLE: ['Idle', 41], WALK: ['Walk', 34], CHARGE: ['Charge', 25], MAUL: ['Maul', 32], HOOK: ['Maul_Hook', 32], SHOVE: ['Maul_Shove', 32], BITE: ['Maul_Bite', 32], CLIMB: ['Climb', 45], DEATH: ['Death', 61] };
/** Rows as text, column by column in steps from row to row, which packs small. */
const text = r => { const a = new Int16Array(r.length * r[0].length); let o = 0; for (let c = 0; c < r[0].length; c++) for (let i = 0, was = 0; i < r.length; i++) { a[o++] = r[i][c] - was; was = r[i][c]; } return Buffer.from(a.buffer).toString('base64'); };
writeFileSync('src/game/view/zombear-data.ts', `// Generated by scripts/pack-zombear.mjs from the clips of the zombie bear, see art/zombear. For each clip how many rows it has, and column by column the steps from row to row as 16 bit numbers, in thousandths.\n// Columns: the channels of the body, then for each paw how far outward, up and forward of its place at rest, heel and toes, then how far the whole bear has rolled over. Read by zombearClips.ts.\nexport const COLUMNS = 38, SCALE = ${SCALE};\n${Object.entries(NAMES).map(([k, [c, n]]) => `export const ${k}: [rows: number, steps: string] = [${n}, '${text(rows(c, n))}'];`).join('\n')}\n`);
