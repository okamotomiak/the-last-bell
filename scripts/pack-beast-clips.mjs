// What a dog and a bear do, out of their animated models: node scripts/pack-beast-clips.mjs dog <hunting-dog-animated.glb> | bear <brown-bear-animated.glb> | fight <brown-bear.glb> <zombear.glb>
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
  return { at, clips: () => j.animations.map(a => a.name), secs: c => Math.max(...j.animations.find(a => a.name === c).samplers.map(s => read(s.input).at(-1))) };
}
let model, rig;
const use = kind => { const b = readFileSync(`public/actors/${kind}.glb`), j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))); model = j.meshes[0].extras; rig = new BeastRig({ userData: model, geometry: { attributes: { position: new T.BufferAttribute(new Float32Array((model.muzzle + 1) * 3), 3) } } }, kind); };
if (kind !== 'fight') use(kind);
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
/** All of a fight, joint by joint, for a rig that has the very bones of the clip: where the loins are, how hips, chest, neck and head are turned (quaternions), the jaw, for each paw how far it is from where it rests,
 * heel and toes, which way each elbow and knee points, how each paw is turned, and the two shoulder blades. The scale of each column is SCALE. */
const TURNS = ['pelvis', 'chest', 'neck2', 'head'], SCALE = [...Array(3).fill(200), ...Array(16).fill(400), 100, ...Array(4).fill([200, 200, 200, 100, 100]).flat(), ...Array(12).fill(100), ...Array(16).fill(200), ...Array(8).fill(200)];
function whole15(f, n, turn) {
  const rest = f.at(), spin = new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), turn), off = [], bent = new Float64Array(52); let was;
  const out = Array.from({ length: n }, (_, i) => {
    const m = f.at('Fight', i / 15), P = k => m.p(k).applyQuaternion(spin), Q = k => spin.clone().multiply(m.q(k)).multiply(rest.q(k).invert()), r = P('spine2').sub(rest.p('spine2')).toArray();
    /** The same turn has two signs: the one nearer the row before. */
    const turned = k => { const q = Q(k).toArray(), o = r.length; r.push(...(was && q.reduce((s, v, c) => s + v * was[o + c], 0) < 0 ? q.map(v => -v) : q)); }; TURNS.forEach(turned);
    const q = Q('head').invert().multiply(Q('jaw')); r.push(near(2 * Math.atan2(q.x, q.w), 0) / .5);
    LEGS.forEach(([, a, b, s]) => { const v = P(b + s).sub(rest.p(b + s)), pitch = k => { const o = r.length; e.setFromQuaternion(Q(k)); r.push(near(e.x, was?.[o] ?? 0)); }; r.push(...v.toArray()); pitch(a + s); pitch(b + s); });
    for (const [a, b] of [['upperL', 'foreL'], ['upperR', 'foreR'], ['thighL', 'shinL'], ['thighR', 'shinR']]) r.push(...P(b).sub(P(a)).normalize().toArray());
    LEGS.forEach(([, a, , s]) => turned(a + s)); ['bladeL', 'bladeR'].forEach(turned); was = r; const x = r.map((v, c) => Math.round(v * SCALE[c]));
    const y = x.map((v, c) => v / SCALE[c]), p = newPose(); [p.x, p.y, p.z] = y; p.jaw = y[19]; p.paw.forEach((w, l) => { const o = 20 + l * 5, b = rig.rest[rig.limbs[l].ids[rig.limbs[l].front ? 4 : 3]]; w[0] = y[o] + b.x; w[1] = y[o + 1]; w[2] = y[o + 2] + b.z; w[3] = y[o + 3]; w[4] = y[o + 4]; w[5] = .5; });
    bent.set(y.slice(40, 68)); bent.set(y.slice(3, 19), 28); bent.set(y.slice(68), 44); rig.bends = { w: 1, to: bent }; rig.solve(p); for (const k of [...TURNS, 'spine1', 'jaw', 'neck1', 'upperL', 'foreL', 'thighL', 'shinR', 'toesL', 'padL']) off.push([rig.at[rig.id[k]].distanceTo(P(k)), k, i]);
    return x;
  });
  off.sort((a, b) => b[0] - a[0]); console.log('off by', (off.reduce((a, x) => a + x[0], 0) / off.length).toFixed(3), 'm, at most', off.slice(0, 5).map(x => x[0].toFixed(2) + ' ' + x[1] + ' ' + x[2]).join(', ')); return out;
}
/** The long fight of two bears, whole: rows of both from one origin, where each of its beats begins and ends, and which moments of it look so much alike that the fight can go from one to the other.
 * The beats are the clips Fight_01 to Fight_33 the long one was cut from. Rows go to the view, everything else to the simulation. */
function fight() {
  const A = open(files[0]), B = open(files[1]), n = Math.round(A.secs('Fight') * 15) + 1, both = [[A, 'bear', -Math.PI / 2], [B, 'zombear', Math.PI / 2]].map(([f, kind, turn]) => { use(kind); return whole15(f, n, turn); });
  const names = A.clips().filter(c => /^Fight_/.test(c)), cuts = [0]; for (const c of names) cuts.push(cuts.at(-1) + A.secs(c));
  const SEEN = ['pelvis', 'chest', 'head', 'foreL', 'foreR', 'toesL', 'toesR', 'shinL', 'shinR', 'padL', 'padR'], K = 2 * SEEN.length, at = Array.from({ length: n }, (_, i) => [A, B].flatMap(f => { const m = f.at('Fight', i / 15); return SEEN.map(j => m.p(j)); }));
  const trunk = Array.from({ length: n }, (_, i) => [A, B].flatMap(f => { const v = f.at('Fight', i / 15).p('spine2'); return [v.x * 100, v.z * 100]; }));
  /** Lays moment b over moment a, turned and shifted as well as it goes: how far off the joints then are and how unlike they move, in metres. */
  const match = (a, b, swap) => {
    const P = at[a], Q = k => at[b][swap ? (k + SEEN.length) % K : k], v = (i, k) => at[Math.min(n - 1, i + 1)][k].clone().sub(at[Math.max(0, i - 1)][k]).multiplyScalar(7.5), c = new V(), d = new V(); P.forEach((p, k) => { c.addScaledVector(p, 1 / K); d.addScaledVector(Q(k), 1 / K); });
    let s = 0, o = 0; P.forEach((p, k) => { const x = Q(k).clone().sub(d), y = p.clone().sub(c); o += x.x * y.x + x.z * y.z; s += x.z * y.x - x.x * y.z; }); const yaw = Math.atan2(s, o), up = new V(0, 1, 0), D = d.clone().applyAxisAngle(up, yaw); let sum = 0, worst = 0, pace = 0;
    P.forEach((p, k) => { const e = Q(k).clone().applyAxisAngle(up, yaw).sub(D).add(c); e.y = Q(k).y; const l = e.distanceTo(p); sum += l / K; worst = Math.max(worst, l); pace += v(b, swap ? (k + SEEN.length) % K : k).applyAxisAngle(up, yaw).distanceTo(v(a, k)) / K; });
    return { off: sum, worst, cost: sum + .05 * pace, x: c.x - D.x, z: c.z - D.z, yaw };
  };
  const joins = [];
  names.forEach((_, i) => names.forEach((_, j) => { for (const swap of [0, 1]) {
    if (j === i + 1 && !swap) { const t = Math.round(cuts[j] * 15); joins.push([i, j, 0, t, t, 0, 0, 0, 0]); continue; } if (j === i && !swap) continue; let best;
    // Any moment of the second half of one, any of the first third of the other: every third row first, then those around the best.
    const [i0, i1, j0, j1] = [cuts[i], cuts[i + 1], cuts[j], cuts[j + 1]].map(c => Math.round(c * 15)), look = (as, bs) => { for (const a of as) for (const b of bs) { if (a < 1 || b < 1 || a > n - 3 || b > n - 3) continue; const m = match(a, b, swap); if (!best || m.cost < best.cost) best = { ...m, a, b }; } }, span = (x, y, k) => Array.from({ length: Math.floor((y - x) / k) + 1 }, (_, o) => x + o * k);
    look(span(Math.round(i0 + (i1 - i0) * .5), i1 - 1, 3), span(j0, Math.round(j0 + (j1 - j0) * .33), 3)); look(span(best.a - 2, Math.min(i1 - 1, best.a + 2), 1), span(Math.max(j0, best.b - 2), best.b + 2, 1));
    if (best.off < .27 && best.worst < .65) joins.push([i, j, swap, best.a, best.b, ...[best.x, best.z, best.yaw, best.cost].map(x => +x.toFixed(3))]);
  } }));
  names.forEach((c, i) => console.log(String(i).padStart(2), c, cuts[i].toFixed(1), '->', joins.filter(x => x[0] === i).map(x => `${x[2] ? 's' : ''}${x[1]}(${x[8]})`).join(' ')));
  // Column by column as steps from the row before, which packs small.
  const raw = new Int16Array(both.length * n * both[0][0].length); let o = 0; for (const r of both) for (let c = 0; c < r[0].length; c++) for (let i = 0, was = 0; i < n; i++) { raw[o++] = r[i][c] - was; was = r[i][c]; }
  writeFileSync('src/game/view/fight-data.ts', `// Generated by scripts/pack-beast-clips.mjs fight: both bears' rows, 15 to a second. For each bear and column the steps from row to row as 16 bit numbers, in parts of SCALE. Read by duel.ts.\nexport const ROWS = ${n}, SCALE = [${SCALE.join(', ')}], FIGHT = '${Buffer.from(raw.buffer).toString('base64')}';\n`);
  /** The rows between which one of them is off its feet, its belly to the sky or to the side. */
  const lying = [A, B].map(f => { const l = [], rest = f.at(); for (let i = 0, from = -1; i <= n; i++) { const low = i < n && new V(0, 1, 0).applyQuaternion(f.at('Fight', i / 15).q('pelvis').multiply(rest.q('pelvis').invert())).y < .1 && f.at('Fight', i / 15).p('pelvis').y < .75; if (low && from < 0) from = i; if (!low && from >= 0) { l.push([from, i]); from = -1; } } return l; });
  writeFileSync('src/sim/bear-beats.ts', `// Generated by scripts/pack-beast-clips.mjs fight, from the long fight of two bears.
/** Where each beat begins, in rows, 15 to a second. */
export const CUTS = [${cuts.map(c => Math.round(c * 15)).join(', ')}];
/** From beat, to beat, whether the two then change places, the row it leaves at and the one it comes in at, how the ground of the second lies on that of the first (x, z, yaw), and how far apart the two look. */
export const JOINS: number[][] = [\n${joins.map(j => `  [${j.join(', ')}],`).join('\n')}\n];
/** The rows between which the first, and the second, is off its feet. */
export const LYING = ${JSON.stringify(lying)};
/** Where the backs of the two are, every fifth row, in centimetres: x and z of the first, x and z of the second. */
export const TRACK = [\n${Array.from({ length: Math.ceil(n / 5) }, (_, i) => trunk[Math.min(n - 1, i * 5)].map(x => Math.round(x)).join(', ')).join(',\n')}\n];\n`);
}
if (kind === 'fight') { fight(); process.exit(); }
const out = dog
  ? { STAND: whole('Stand', 25), SIT: whole('Sit_Pant', 25), WALK: stride('Walk_Sniff', 2, 20), TROT: stride('Trot', 4, 16), GALLOP: stride('Gallop', 4, 16), LEAP: whole('Leap_Bite', 49), TUG: whole('Tug', 37) }
  : { IDLE: whole('Idle', 33), WALK: stride('Walk', 1, 24), CHARGE: stride('Charge', 1, 18), SWIPE: whole('Swipe', 103), HIT: whole('Hit', 19) };
writeFileSync(`src/game/view/${kind}-data.ts`, `// Generated by scripts/pack-beast-clips.mjs from the animated ${kind}. Rows in hundredths: ${CH.join(', ')}, and for each paw how far it is from where it rests
// (left, up, ahead), heel and toes. Channels of beastRig.ts.\n${listed(out)}\n`);
for (const [n, r] of Object.entries(out)) { let jump = 0, w; for (let i = 1; i < r.length; i++) r[i].forEach((v, c) => { const d = Math.abs(v - r[i - 1][c]); if (d > jump) { jump = d; w = `${i}:${c}`; } }); console.log(n, 'largest step', jump, w, '|', r[0].join(' ')); }
