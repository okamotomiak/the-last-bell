// What a dog and a bear do, out of their animated models: node scripts/pack-beast-clips.mjs dog <hunting-dog-animated.glb> | bear <brown-bear-animated.glb> | duel <brown-bear-animated.glb> <zombear-animated.glb>
// Writes src/game/view/<kind>-data.ts: every clip as rows of the channels of beastRig.ts, so that the game can plant the paws, bring the teeth to their mark and
// blend it with everything else a beast does. Prints how far the joints of the game's rig then are from the clip's own.
import { readFileSync, writeFileSync } from 'node:fs';
import * as T from 'three';
import { BeastRig, newPose } from '../src/game/view/beastRig.ts';

const [, , kind, ...files] = process.argv, dog = kind === 'dog', V = T.Vector3;
const DOG = { pelvis: 'hips', spine1: 'loin', spine2: 'ribs', paw: 'wrist', toes: 'paw', hock: 'hock', pad: 'hindpaw', upper: 'shoulder', thigh: 'hip' };
const name = n => { if (!dog) return n; const s = /[LR]$/.exec(n)?.[0], k = s ? n.slice(0, -1) : n; return s ? DOG[k] + '_' + s : DOG[n] ?? n; };
function open(file) {
  const buf = readFileSync(file), n0 = buf.readUInt32LE(12), j = JSON.parse(buf.toString('utf8', 20, 20 + n0)), bin = buf.subarray(28 + n0), kept = new Map();
  const read = i => { if (!kept.has(i)) { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], K = { 5122: Int16Array, 5126: Float32Array }[a.componentType], o = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), x = new K(bin.buffer.slice(o, o + a.count * n * K.BYTES_PER_ELEMENT)); kept.set(i, K === Int16Array ? Float32Array.from(x, y => Math.max(-1, y / 32767)) : x); } return kept.get(i); };
  const up = new Map(), id = {}; j.nodes.forEach((n, i) => { id[n.name] = i; n.children?.forEach(c => up.set(c, i)); });
  const at = (clip, t) => {
    const L = j.nodes.map(n => [new V(...n.translation ?? [0, 0, 0]), new T.Quaternion(...n.rotation ?? [0, 0, 0, 1])]), a = clip && j.animations.find(x => x.name === clip);
    for (const c of a?.channels ?? []) { if (c.target.path === 'scale') continue; const s = a.samplers[c.sampler], x = read(s.input), y = read(s.output), w = c.target.path === 'rotation' ? 4 : 3; let i = 0; while (i < x.length - 2 && x[i + 1] < t) i++; const u = T.MathUtils.clamp((t - x[i]) / (x[i + 1] - x[i]), 0, 1), A = y.subarray(i * w, i * w + w), B = y.subarray(i * w + w, i * w + 2 * w);
      if (w === 4) L[c.target.node][1].set(...A).slerp(new T.Quaternion(...B), u); else L[c.target.node][0].set(...A).lerp(new V(...B), u); }
    const M = new Map(), W = i => { if (!M.has(i)) { const m = new T.Matrix4().compose(...L[i], new V(1, 1, 1)); if (up.has(i)) m.premultiply(W(up.get(i))); M.set(i, m); } return M.get(i); };
    return { p: n => new V().setFromMatrixPosition(W(id[name(n)])), q: n => new T.Quaternion().setFromRotationMatrix(W(id[name(n)])) };
  };
  return { at, secs: c => Math.max(...j.animations.find(a => a.name === c).samplers.map(s => read(s.input).at(-1))) };
}
let model, rig;
const use = kind => { const b = readFileSync(`public/actors/${kind}.glb`), j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))); model = j.meshes[0].extras; rig = new BeastRig({ userData: model, geometry: { attributes: { position: new T.BufferAttribute(new Float32Array((model.muzzle + 1) * 3), 3) } } }, kind); };
if (kind !== 'duel') use(kind);
const e = new T.Euler(0, 0, 0, 'YXZ'), LEGS = [['upper', 'paw', 'toes', 'L'], ['upper', 'paw', 'toes', 'R'], ['thigh', 'hock', 'pad', 'L'], ['thigh', 'hock', 'pad', 'R']], CH = ['x', 'y', 'z', 'pitch', 'yaw', 'roll', 'flex', 'bend', 'twist', 'neck', 'neckYaw', 'head', 'headYaw', 'headRoll', 'jaw', 'tail', 'tailYaw'];
const near = (x, was) => x - 2 * Math.PI * Math.round((x - was) / 2 / Math.PI), mix = (a, b, k) => a + (b - a) * k;
/** One clip of one file as rows. turn: a file in which the animal faces another way than +z. from: what its middle stands on when the clip begins. */
function rows(f, clip, n, when, { turn = 0, from = new V() } = {}) {
  const rest = f.at(), S = rig.hip / rest.p('thighL').y, spin = new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), turn); let was; const off = [];
  const out = Array.from({ length: n }, (_, i) => {
    const m = f.at(clip, when(i / (n - 1))), P = k => m.p(k).sub(from).applyQuaternion(spin).multiplyScalar(S), R = k => rest.p(k).multiplyScalar(S);
    const D = {}, d = k => { e.setFromQuaternion(spin.clone().multiply(m.q(k)).multiply(rest.q(k).invert())); let a = [e.x, e.y, e.z]; const w = was?.D[k] ?? D.pelvis ?? [0, 0, 0], one = a.map((x, c) => near(x, w[c])), two = [Math.PI - a[0], a[1] + Math.PI, a[2] + Math.PI].map((x, c) => near(x, w[c])), far = v => v.reduce((s, x, c) => s + Math.abs(x - w[c]), 0); return D[k] = far(one) <= far(two) ? one : two; };
    const h = d('pelvis'), c = d('chest'), H = d('head'), N = d('neck2'), J = d('jaw'), t3 = d('tail1'), pitch = (h[0] + c[0]) / 2, flex = c[0] - h[0], yaw = (h[1] + c[1]) / 2, bend = c[1] - h[1], roll = (h[2] + c[2]) / 2, twist = c[2] - h[2], o = P('spine2').sub(R('spine2'));
    const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4()).copy(m.q('head').multiply(rest.q('head').invert())).invert().multiply(m.q('jaw').multiply(rest.q('jaw').invert())), open = near(2 * Math.atan2(q.x, q.w), 0);
    const r = [o.x, o.y - rig.hip * .12 * flex, o.z, pitch, yaw, roll, flex, bend, twist, (N[0] - mix(c[0], H[0], .68)) / .8, N[1] - mix(c[1], H[1], .68), H[0], H[1] - yaw, H[2] - roll, dog ? open / .62 + .62 : open / .5, -(t3[0] - h[0] * .8) / .59, (t3[1] - h[1] * .82) / .47];
    LEGS.forEach(([, a, b, s], l) => { const v = P(b + s).sub(R(b + s)), u = d(a + s), w = d(b + s); const at = r.length; r.push(v.x, v.y, v.z, near(u[0], was?.r[at + 3] ?? 0), near(w[0], was?.r[at + 4] ?? 0)); });
    // Which way each elbow and knee points, square to the line from the shoulder or the hip to the paw.
    const told = kind === 'duel' ? [['upperL', 'foreL', 'pawL'], ['upperR', 'foreR', 'pawR'], ['thighL', 'shinL', 'hockL'], ['thighR', 'shinR', 'hockR']].flatMap(([a, b, c]) => { const l = P(c).sub(P(a)).normalize(), v = P(b).sub(P(a)); return v.addScaledVector(l, -v.dot(l)).normalize().toArray(); }) : []; if (told.length) LEGS.forEach(([, a, , s], l) => { const x = spin.clone().multiply(m.q(a + s)).multiply(rest.q(a + s).invert()).toArray(), o = r.length + 12 + l * 4, w = was?.r; told.push(...(w && x.reduce((k, v, c) => k + v * w[o + c], 0) < 0 ? x.map(v => -v) : x)); }); r.push(...told); rig.bends = told.length ? { w: 1, to: told } : undefined;
    was = { D, r }; const p = newPose(); CH.forEach((k, i) => { p[k] = r[i]; }); p.paw.forEach((w, l) => { const o = 17 + l * 5, h = rig.home[l], b = model.joints.indexOf(LEGS[l][2] + LEGS[l][3]); w[0] = r[o] + model.rest[b * 3]; w[1] = r[o + 1]; w[2] = r[o + 2] + model.rest[b * 3 + 2]; w[3] = r[o + 3]; w[4] = r[o + 4]; w[5] = .5; });
    rig.solve(p); for (const k of ['pelvis', 'chest', 'head', 'upperL', 'thighL', 'toesL', 'padL']) off.push([rig.at[rig.id[k]].distanceTo(P(k).sub(R(k)).add(new V().fromArray(model.rest, rig.id[k] * 3))), k, i]);
    return r.map(x => Math.round(x * 100) || 0);
  });
  off.sort((a, b) => b[0] - a[0]); console.log(clip, 'off by', (off.reduce((a, x) => a + x[0], 0) / off.length).toFixed(3), 'm, at most', off[0][0].toFixed(2), off[0][1], off[0][2]); return out;
}
const listed = o => Object.entries(o).map(([n, r]) => `export const ${n} = [\n${r.map(x => `  [${x.join(', ')}],`).join('\n')}\n];`).join('\n');
/** A gait whose clip runs through `n` strides, as one: their mean. The last row is the first. */
const stride = (clip, n, steps) => { const all = rows(f, clip, n * steps + 1, u => u * f.secs(clip)); const one = Array.from({ length: steps }, (_, i) => all[0].map((_, c) => { let s = 0; for (let k = 0; k < n; k++) s += all[k * steps + i][c]; return Math.round(s / n) || 0; })); return [...one, one[0]]; };
const f = open(files[0]), whole = (clip, n, more) => rows(f, clip, n, u => u * f.secs(clip), more);
/** The fight of two bears, both from the same middle and each facing the other: how they meet and trade blows, how the first throws the second on its back and bites, and how they part. */
function duel() {
  const out = {}, A = [files[0], 'bear', -Math.PI / 2], B = [files[1], 'zombear', Math.PI / 2], cut = (n, [file, kind, turn], from, to) => { use(kind); out[n] = rows(open(file), 'Fight', Math.round((to - from) * 15) + 1, u => from + (to - from) * u, { turn }); };
  for (const [who, of] of [['A', A], ['B', B]]) { cut('CLINCH_' + who, of, 6.2, 14.2); cut('THROW_' + who, of, 21.75, 29.95); }
  // The one on its back comes up facing the other way, so its rows are told from there once it is on its side.
  cut('LEAVE_A', A, 30.4, 33.2); cut('ROLL_B', B, 30.4, 32.4); cut('RISE_B', [B[0], B[1], -B[2]], 32.4, 34.6); return out;
}
const out = kind === 'duel' ? duel() : dog
  ? { STAND: whole('Stand', 25), SIT: whole('Sit_Pant', 25), WALK: stride('Walk_Sniff', 2, 20), TROT: stride('Trot', 4, 16), GALLOP: stride('Gallop', 4, 16), LEAP: whole('Leap_Bite', 49), TUG: whole('Tug', 37) }
  : { IDLE: whole('Idle', 33), WALK: stride('Walk', 1, 24), CHARGE: stride('Charge', 1, 18), SWIPE: whole('Swipe', 103), HIT: whole('Hit', 19) };
writeFileSync(`src/game/view/${kind}-data.ts`, `// Generated by scripts/pack-beast-clips.mjs from the animated ${kind === 'duel' ? 'bears' : kind}. Rows in hundredths: ${CH.join(', ')}, and for each paw how far it is from where it rests
// (left, up, ahead), heel and toes${kind === 'duel' ? ', then which way each elbow and knee points and how each paw is turned' : ''}. Channels of beastRig.ts.\n${listed(out)}\n`);
for (const [n, r] of Object.entries(out)) { let jump = 0, w; for (let i = 1; i < r.length; i++) r[i].forEach((v, c) => { const d = Math.abs(v - r[i - 1][c]); if (d > jump) { jump = d; w = `${i}:${c}`; } }); console.log(n, 'largest step', jump, w, '|', r[0].join(' ')); }
