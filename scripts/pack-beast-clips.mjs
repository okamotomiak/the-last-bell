// What a dog and a bear do, out of their animated models: node scripts/pack-beast-clips.mjs dog <hunting-dog-animated.glb> | bear <brown-bear-animated.glb> | fight <brown-bear.glb> <zombear.glb> | wargfight <bear.glb> <warg.glb> | dogfight <warg-vs-dog-moves.glb>
// Writes src/game/view/<kind>-data.ts: every clip as rows of the channels of beastRig.ts, so that the game can plant the paws, bring the teeth to their mark and
// blend it with everything else a beast does. Prints how far the joints of the game's rig then are from the clip's own.
import { readFileSync, writeFileSync } from 'node:fs';
import * as T from 'three';
import { BeastRig, newPose } from '../src/game/view/beastRig.ts';

const [, , kind, ...files] = process.argv, dog = kind === 'dog', V = T.Vector3;
const DOG = { pelvis: 'hips', spine1: 'loin', spine2: 'ribs', paw: 'wrist', toes: 'paw', hock: 'hock', pad: 'hindpaw', upper: 'shoulder', thigh: 'hip' };
const name = n => { if (!dog) return n; const s = /[LR]$/.exec(n)?.[0], k = s ? n.slice(0, -1) : n; return s ? DOG[k] + '_' + s : DOG[n] ?? n; };
/** own: of two animals in one file, what the names of this one begin with; its other names are then the plain ones. to: what the joints of the game are called there. world: how far everything is turned. */
function open(file, { own = '', to = name, world = 0 } = {}) {
  const buf = readFileSync(file), n0 = buf.readUInt32LE(12), j = JSON.parse(buf.toString('utf8', 20, 20 + n0)), bin = buf.subarray(28 + n0), kept = new Map();
  const read = i => { if (!kept.has(i)) { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], K = { 5122: Int16Array, 5126: Float32Array }[a.componentType], o = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), x = new K(bin.buffer.slice(o, o + a.count * n * K.BYTES_PER_ELEMENT)); kept.set(i, K === Int16Array ? Float32Array.from(x, y => Math.max(-1, y / 32767)) : x); } return kept.get(i); };
  const up = new Map(), id = {}; j.nodes.forEach((n, i) => { if (n.name.startsWith(own)) id[n.name.slice(own.length)] = i; n.children?.forEach(c => up.set(c, i)); }); const plain = i => j.nodes[i].name.slice(own.length), mine = i => j.nodes[i].name.startsWith(own), about = new T.Matrix4().makeRotationY(world);
  const at = (clip, t) => {
    const L = j.nodes.map(n => [new V(...n.translation ?? [0, 0, 0]), new T.Quaternion(...n.rotation ?? [0, 0, 0, 1])]), a = clip && j.animations.find(x => x.name === clip);
    for (const c of a?.channels ?? []) { if (c.target.path === 'scale') continue; const s = a.samplers[c.sampler], x = read(s.input), y = read(s.output), w = c.target.path === 'rotation' ? 4 : 3; let i = 0; while (i < x.length - 2 && x[i + 1] < t) i++; const u = T.MathUtils.clamp((t - x[i]) / (x[i + 1] - x[i]), 0, 1), A = y.subarray(i * w, i * w + w), B = y.subarray(i * w + w, i * w + 2 * w);
      if (w === 4) L[c.target.node][1].set(...A).slerp(new T.Quaternion(...B), u); else L[c.target.node][0].set(...A).lerp(new V(...B), u); }
    const M = new Map(), W = i => { if (!M.has(i)) { const m = new T.Matrix4().compose(...L[i], new V(1, 1, 1)); if (up.has(i)) m.premultiply(W(up.get(i))); else if (clip) m.premultiply(about); M.set(i, m); } return M.get(i); };
    return { p: n => new V().setFromMatrixPosition(W(id[to(n)])), q: n => new T.Quaternion().setFromRotationMatrix(W(id[to(n)])) };
  };
  const mesh = k => { const { attributes: g } = j.meshes[k].primitives[0], of = (i, n, K) => { const v = j.bufferViews[j.accessors[i].bufferView], o = bin.byteOffset + (v.byteOffset ?? 0) + (j.accessors[i].byteOffset ?? 0); return new K(bin.buffer.slice(o, o + j.accessors[i].count * n * K.BYTES_PER_ELEMENT)); }; return { p: of(g.POSITION, 3, Float32Array), j: of(g.JOINTS_0, 4, Uint8Array), w: of(g.WEIGHTS_0, 4, Uint8Array) }; };
  return { at, id, mesh, first: own ? j.meshes.findIndex(m => m.name === own + 'Mesh') : 0, names: Object.keys(id), up: Object.fromEntries([...up].filter(([c]) => mine(c)).map(([c, p]) => [plain(c), plain(p)])), skin: j.skins?.find(k => mine(k.joints[0])).joints.map(plain), clips: () => j.animations.map(a => a.name), secs: c => Math.max(...j.animations.find(a => a.name === c).samplers.map(s => read(s.input).at(-1))) };
}
let model, rig;
const use = kind => { const b = readFileSync(`public/actors/${kind}.glb`), j = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))); model = j.meshes[0].extras; rig = new BeastRig({ userData: model, geometry: { attributes: { position: new T.BufferAttribute(new Float32Array((model.muzzle + 1) * 3), 3) } } }, kind); };
if (!kind.endsWith('fight')) use(kind);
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
function whole15(f, n, turn, look = i => f.at('Fight', i / 15), S = 1, cuts) {
  const rest = S === 1 ? f.at() : { p: k => rig.rest[rig.id[k]].clone(), q: f.at().q }, spin = new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), turn), off = [], bent = new Float64Array(52); let was;
  // In a quick turn of the body the clips now and then spin a paw right round on its leg within a few rows. There it goes from how it sat before to how it sits after. Each: how the paw is turned, and where its ball is.
  const sat = cuts && LEGS.map(([, a, b, s], l) => {
    const low = (l < 2 ? 'fore' : 'shin') + s, bone = rest.p(a + s).sub(rest.p(low)).normalize(), foot = rest.p(b + s).sub(rest.p(a + s)), g = (i, k) => look(i).q(k).multiply(rest.q(k).invert()), on = Array.from({ length: n }, (_, i) => g(i, low).invert().multiply(g(i, a + s)));
    const wild = on.map(q => Math.abs(near(2 * Math.atan2(new V(q.x, q.y, q.z).dot(bone), q.w), 0)) > 1.2), out = Array(n);
    for (let e = 0; e < cuts.length - 1; e++) for (let i = cuts[e]; i < cuts[e + 1]; i++) { if (!wild[i]) continue; let j = i; while (j + 1 < cuts[e + 1] && (wild[j + 1] || wild[j + 2] && j + 2 < cuts[e + 1])) j++; const u = i - 1, v = j + 1, A = u >= cuts[e] ? on[u] : v < cuts[e + 1] ? on[v] : new T.Quaternion(), B = v < cuts[e + 1] ? on[v] : A; for (let x = i; x <= j; x++) { const q = g(x, low).multiply(A.clone().slerp(B, (x - u) / (v - u))); out[x] = [q, foot.clone().applyQuaternion(q).divideScalar(S).add(look(x).p(a + s))]; } i = j; }
    console.log(a + s, 'sits still on its leg in', out.filter(Boolean).length, 'rows'); return out; });
  const out = Array.from({ length: n }, (_, i) => {
    const m0 = look(i), fix = Object.fromEntries((sat ?? []).flatMap((l, k) => l[i] ? [[LEGS[k][1] + LEGS[k][3], l[i]]] : [])), ball = Object.fromEntries((sat ?? []).flatMap((l, k) => l[i] ? [[LEGS[k][2] + LEGS[k][3], [l[i], LEGS[k][1] + LEGS[k][3]]]] : [])), m = { p: k => ball[k] ? ball[k][0][1].clone() : m0.p(k), q: k => fix[k] ? fix[k][0].clone().multiply(rest.q(k)) : ball[k] ? ball[k][0][0].clone().multiply(rest.q(ball[k][1])).multiply(m0.q(ball[k][1]).invert()).multiply(m0.q(k)) : m0.q(k) }, foot = m.p('spine2').setY(0), P = k => m.p(k).sub(foot).multiplyScalar(S).add(foot).applyQuaternion(spin), Q = k => spin.clone().multiply(m.q(k)).multiply(rest.q(k).invert()), r = P('spine2').sub(rest.p('spine2')).toArray();
    /** The same turn has two signs: the one nearer the row before. */
    const turned = k => { const q = Q(k).toArray(), o = r.length; r.push(...(was && q.reduce((s, v, c) => s + v * was[o + c], 0) < 0 ? q.map(v => -v) : q)); }; TURNS.forEach(turned);
    const q = Q('head').invert().multiply(Q('jaw')); r.push(rig.dog ? near(2 * Math.atan2(q.x, q.w), 0) / .62 + .62 : near(2 * Math.atan2(q.x, q.w), 0) / .5);
    LEGS.forEach(([, a, b, s]) => { const v = P(b + s).sub(rest.p(b + s)), pitch = k => { const o = r.length; e.setFromQuaternion(Q(k)); r.push(near(e.x, was?.[o] ?? 0)); }; r.push(...v.toArray()); pitch(a + s); pitch(b + s); });
    for (const [a, b] of [['upperL', 'foreL'], ['upperR', 'foreR'], ['thighL', 'shinL'], ['thighR', 'shinR']]) r.push(...P(b).sub(P(a)).normalize().toArray());
    LEGS.forEach(([, a, , s]) => turned(a + s)); ['bladeL', 'bladeR'].forEach(turned); was = r; const x = r.map((v, c) => Math.round(v * SCALE[c]));
    const y = x.map((v, c) => v / SCALE[c]), p = newPose(); [p.x, p.y, p.z] = y; p.jaw = y[19]; p.paw.forEach((w, l) => { const o = 20 + l * 5, b = rig.rest[rig.limbs[l].ids[rig.limbs[l].front ? 4 : 3]]; w[0] = y[o] + b.x; w[1] = y[o + 1]; w[2] = y[o + 2] + b.z; w[3] = y[o + 3]; w[4] = y[o + 4]; w[5] = .5; });
    bent.set(y.slice(40, 68)); bent.set(y.slice(3, 19), 28); bent.set(y.slice(68), 44); rig.bends = { w: 1, to: bent }; rig.solve(p); for (const k of [...TURNS, 'spine1', 'jaw', 'neck1', 'upperL', 'foreL', 'thighL', 'shinR', 'toesL', 'padL']) off.push([rig.at[rig.id[k]].distanceTo(P(k)), k, i]);
    return x;
  });
  off.sort((a, b) => b[0] - a[0]); console.log('off by', (off.reduce((a, x) => a + x[0], 0) / off.length).toFixed(3), 'm, at most', off.slice(0, 5).map(x => x[0].toFixed(2) + ' ' + x[1] + ' ' + x[2]).join(', ')); return out;
}
const SEEN = ['pelvis', 'chest', 'head', 'foreL', 'foreR', 'toesL', 'toesR', 'shinL', 'shinR', 'padL', 'padR'], K = 2 * SEEN.length;
/** Which moments of a fight look so much alike that it can go from one to the other. at: where the joints of both are, row by row. two: they are of a kind, may change places, and the beats follow on from each other in the clip. */
function joined(names, cuts, n, at, two) {
  /** Lays moment b over moment a, turned and shifted as well as it goes: how far off the joints then are and how unlike they move, in metres. */
  const match = (a, b, swap) => {
    const P = at[a], Q = k => at[b][swap ? (k + SEEN.length) % K : k], v = (i, k) => at[Math.min(n - 1, i + 1)][k].clone().sub(at[Math.max(0, i - 1)][k]).multiplyScalar(7.5), c = new V(), d = new V(); P.forEach((p, k) => { c.addScaledVector(p, 1 / K); d.addScaledVector(Q(k), 1 / K); });
    let s = 0, o = 0; P.forEach((p, k) => { const x = Q(k).clone().sub(d), y = p.clone().sub(c); o += x.x * y.x + x.z * y.z; s += x.z * y.x - x.x * y.z; }); const yaw = Math.atan2(s, o), up = new V(0, 1, 0), D = d.clone().applyAxisAngle(up, yaw); let sum = 0, worst = 0, pace = 0;
    P.forEach((p, k) => { const e = Q(k).clone().applyAxisAngle(up, yaw).sub(D).add(c); e.y = Q(k).y; const l = e.distanceTo(p); sum += l / K; worst = Math.max(worst, l); pace += v(b, swap ? (k + SEEN.length) % K : k).applyAxisAngle(up, yaw).distanceTo(v(a, k)) / K; });
    return { off: sum, worst, cost: sum + .05 * pace, x: c.x - D.x, z: c.z - D.z, yaw };
  };
  const joins = [], ends = two ? 0 : 1; // where every beat has a ground of its own, its first and last rows have no neighbours
  names.forEach((_, i) => names.forEach((_, j) => { for (const swap of two ? [0, 1] : [0]) {
    if (two && j === i + 1 && !swap) { const t = Math.round(cuts[j] * 15); joins.push([i, j, 0, t, t, 0, 0, 0, 0]); continue; } if (j === i && !swap) continue; let best;
    // Any moment of the second half of one, any of the first third of the other: every third row first, then those around the best.
    const [i0, i1, j0, j1] = [cuts[i], cuts[i + 1], cuts[j], cuts[j + 1]].map(c => Math.round(c * 15)), look = (as, bs) => { for (const a of as) for (const b of bs) { if (a < 1 || b < 1 || a > n - 3 || b > n - 3) continue; const m = match(a, b, swap); if (!best || m.cost < best.cost) best = { ...m, a, b }; } }, span = (x, y, k) => Array.from({ length: Math.floor((y - x) / k) + 1 }, (_, o) => x + o * k);
    look(span(Math.round(i0 + (i1 - i0) * .5), i1 - 1 - ends, 3), span(j0 + ends, Math.round(j0 + (j1 - j0) * .33), 3)); look(span(best.a - 2, Math.min(i1 - 1 - ends, best.a + 2), 1), span(Math.max(j0 + ends, best.b - 2), best.b + 2, 1));
    if (best.off < .27 && best.worst < .65) joins.push([i, j, swap, best.a, best.b, ...[best.x, best.z, best.yaw, best.cost].map(x => +x.toFixed(3))]);
  } }));
  return joins;
}
/** The long fight of two bears, whole: rows of both from one origin, where each of its beats begins and ends, and which moments of it look so much alike that the fight can go from one to the other.
 * The beats are the clips Fight_01 to Fight_33 the long one was cut from. Rows go to the view, everything else to the simulation. */
function fight() {
  const A = open(files[0]), B = open(files[1]), n = Math.round(A.secs('Fight') * 15) + 1, both = [[A, 'bear', -Math.PI / 2], [B, 'zombear', Math.PI / 2]].map(([f, kind, turn]) => { use(kind); return whole15(f, n, turn); });
  const names = A.clips().filter(c => /^Fight_/.test(c)), cuts = [0]; for (const c of names) cuts.push(cuts.at(-1) + A.secs(c));
  const joins = joined(names, cuts, n, Array.from({ length: n }, (_, i) => [A, B].flatMap(f => { const m = f.at('Fight', i / 15); return SEEN.map(j => m.p(j)); })), true);
  const trunk = Array.from({ length: n }, (_, i) => [A, B].flatMap(f => { const v = f.at('Fight', i / 15).p('spine2'); return [v.x * 100, v.z * 100]; }));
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
/** The bear and the warg. Every beat of theirs is a clip with a ground of its own. The bear is written like those above; the warg has other bones, so it gets how each of them is turned on its parent, and the game's own light model
 * gets the skin of the animated one, corner by corner: the two are the same animal. Its joints get the names the bears' have, so that whatever cuts a bear apart cuts a warg. */
const WARG = { hips: 'pelvis', loin: 'spine1', ribs: 'spine2', scapula: 'blade', shoulder: 'upper', elbow: 'fore', wrist: 'paw', paw: 'toes', hip: 'thigh', stifle: 'shin', hock: 'hock', hindpaw: 'pad', ear: 'ear' }, called = n => { const [, a, b] = /^(.*?)(?:_([LR]))?$/.exec(n); return (WARG[a] ?? a) + (b ?? ''); };
const DROPPED = { root: 'body', muzzle: 'head', bite: 'head', tongue1: 'jaw', tongue2: 'jaw', tongue3: 'jaw', eartip_L: 'ear_L', eartip_R: 'ear_R', tuft_L: 'shoulder_L', tuft_R: 'shoulder_R' };
/** beats: name, how long, and where the first and the second are then. dead: what the packed files say of it. */
async function pair({ A, B, beats, kind, S = 1, belly, low, view, sim, who }) {
  const names = beats.map(b => b.name), cuts = [0]; for (const b of beats) cuts.push(cuts.at(-1) + Math.round(b.secs * 15)); const n = cuts.at(-1);
  const look = who => { const kept = new Map(); return i => { if (!kept.has(i)) { let k = 0; while (cuts[k + 1] <= i) k++; kept.set(i, beats[k][who]((i - cuts[k]) / 15)); } return kept.get(i); }; }, a = look('a'), b = look('b'), back = Object.fromEntries(Object.keys(B.id).map(k => [called(k), k])), idle = B.at();
  use(kind); const bear = whole15(A, n, -Math.PI / 2, a, S, cuts);
  const from = B.names.filter(k => !(k in DROPPED) && k in B.up), parent = k => { let p = B.up[k]; while (p in DROPPED && p !== 'root') p = B.up[p]; return from.indexOf(p); }, parents = from.map(parent), rest = from.map(k => idle.p(k)), turned = from.map(k => idle.q(k).invert()), spin = new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), Math.PI / 2), off = []; let was;
  // In the clips a paw or the tail now and then goes into the trunk of the bear. The whole leg turns at its root until it is out, and eases in and out of that. core: the middle of the trunk below each point of the spine, and how thick it is there.
  const spine = ['pelvis', 'spine2', 'chest'], limb = [...LEGS, ['tail', '', 'tail', 1, 5]].map(([u, , t, s, e = s]) => { const on = [from.findIndex(k => called(k) === u + s)]; for (let k; (k = parents.indexOf(on.at(-1))) >= 0; on.push(k)); return { on, tip: from.findIndex(k => called(k) === t + e) }; }), quiet = A.at(), hide = A.mesh(A.first), core = spine.map(k => { const z = quiet.p(k).z, l = []; for (let i = 0; i < hide.p.length; i += 3) if (Math.abs(hide.p[i + 2] - z) < .06 && hide.p[i + 1] > belly) l.push([hide.p[i], hide.p[i + 1]]); const y = (Math.max(...l.map(v => v[1])) + belly) / 2; return [new V(0, y, z).sub(quiet.p(k)).applyQuaternion(quiet.q(k).invert()), l.map(v => Math.hypot(v[0], v[1] - y)).sort((x, y) => x - y)[l.length >> 1] - .04]; }), girth = core.map(c => c[1]); console.log('girth', girth.map(x => x.toFixed(2)).join(' '));
  const inside = (i, k, more = new T.Quaternion()) => { const m = b(i), tip = m.p(from[limb[k].tip]), root = m.p(from[limb[k].on[0]]), arm = tip.clone().sub(root).applyQuaternion(more); tip.copy(root).add(arm); let deep = 0, c, R; const line = spine.map((x, j) => core[j][0].clone().applyQuaternion(a(i).q(x)).add(a(i).p(x))); for (let l = 0; l < 2; l++) for (let u = 0; u <= 1; u += .125) { const x = line[l].clone().lerp(line[l + 1], u), r = mix(girth[l], girth[l + 1], u), d = r - x.distanceTo(tip); if (d > deep) { deep = d; c = x; R = r; } } return { deep, c, R, root, arm, tip }; };
  // A paw that stands creeps in the clips. It stays where it stood on average, and what that shifts it by goes away again within a few rows after.
  const held = limb.map(({ on, tip }, leg) => { const out = Array.from({ length: n }, () => new T.Quaternion()), p = Array.from({ length: n }, (_, i) => b(i).p(from[tip])), high = rest[tip].y + .025; let range = 0;
    cuts.slice(0, -1).forEach((c, e) => { const end = cuts[e + 1], by = Array.from({ length: end - c }, () => new V()), stands = i => leg < 4 && p[i].y < high && [i - 1, i + 1].every(x => x < c || x >= end || Math.hypot(p[x].x - p[i].x, p[x].z - p[i].z) * 15 < .5);
      for (let i = c; i < end; i++) { if (!stands(i)) continue; let j = i; while (j + 1 < end && stands(j + 1) && Math.hypot(p[j + 1].x - p[i].x, p[j + 1].z - p[i].z) < .16) j++; if (j - i > 2) { const m = p.slice(i, j + 1).reduce((x, y) => x.add(y), new V()).divideScalar(j - i + 1); for (let x = Math.max(c, i - 4); x <= Math.min(end - 1, j + 4); x++) { const w = x < i ? 1 - (i - x) / 5 : x > j ? 1 - (x - j) / 5 : 1, o = m.clone().sub(p[x < i ? i : x > j ? j : x]).setY(0).multiplyScalar(w); if (x >= i && x <= j) { by[x - c].copy(o); range = Math.max(range, o.length()); } else if (o.lengthSq() > by[x - c].lengthSq()) by[x - c].copy(o); } } i = j; }
      by.forEach((o, x) => { const root = b(c + x).p(from[on[0]]), arm = p[c + x].clone().sub(root); out[c + x].setFromUnitVectors(arm.clone().normalize(), arm.add(o).normalize()); }); });
    console.log('a standing', called(from[tip]), 'is shifted by', range.toFixed(2), 'm at most'); return out; });
  const push = limb.map((_, k) => { const all = Array.from({ length: n }, (_, i) => { const t = held[k][i].clone(); for (let o = 0; o < 8; o++) { const { deep, c, R, root, arm, tip } = inside(i, k, t); if (deep < .01) break; const out = tip.sub(c).normalize().addScaledVector(root.clone().sub(c).normalize(), .5).normalize(); t.premultiply(new T.Quaternion().setFromUnitVectors(arm.clone().normalize(), out.multiplyScalar(R + .02).add(c).sub(root).normalize())); } t.multiply(held[k][i].clone().invert()); const w = 2 * Math.acos(Math.min(1, Math.abs(t.w))), v = new V(t.x, t.y, t.z).multiplyScalar(Math.sign(t.w) || 1); return v.setLength(w > 1e-4 ? Math.min(w, 1.1) : 0); });
    const near = (l, i, f) => { const e = cuts.findLastIndex(c => c <= i), o = []; for (let x = Math.max(cuts[e], i - 2); x <= Math.min(cuts[e + 1] - 1, i + 2); x++) o.push(l[x]); return f(o); }, wide = all.map((_, i) => near(all, i, o => o.reduce((x, y) => y.lengthSq() > x.lengthSq() ? y : x))); return wide.map((_, i) => near(wide, i, o => o.reduce((x, y) => x.add(y), new V()).divideScalar(o.length))).map((v, i) => new T.Quaternion().setFromAxisAngle(v.clone().normalize(), v.length()).multiply(held[k][i])); });
  console.log('paws in the other, rows and deepest, as made and now:', limb.map((_, k) => { const l = [undefined, push[k]].map(t => { const d = Array.from({ length: n }, (_, i) => inside(i, k, t?.[i]).deep); return `${d.filter(x => x > .05).length} ${Math.max(...d).toFixed(2)}`; }); return l.join(' -> '); }).join(', '));
  /** How far a bone is twisted about itself on the one it hangs from, going on from w. */
  const wrung = (q, j, w = 0) => { const k = parents.indexOf(j), t = q[parents[j]].clone().invert().multiply(q[j]); return near(2 * Math.atan2(new V(t.x, t.y, t.z).dot(rest[k].clone().sub(rest[j]).normalize()), t.w), w); }, eased = [[], []];
  const posed = Array.from({ length: n }, (_, i) => {
    const m = b(i), q = from.map((k, j) => { const l = limb.findIndex(l => l.on.includes(j)), t = spin.clone(); if (l >= 0) t.multiply(push[l][i]); return t.multiply(m.q(k)).multiply(turned[j]); }), at = m.p('body').applyQuaternion(spin), r = [at.x, at.y, at.z], p = [];
    // Of the legs it lies on, an elbow or a knee may be in the ground: the bone above it turns until it is not, and what is below comes along.
    const lay = () => from.forEach((_, j) => { const u = parents[j]; p[j] = u < 0 ? at.clone() : rest[j].clone().sub(rest[u]).applyQuaternion(q[u]).add(p[u]); }); lay();
    for (const { on: [j] } of limb.slice(0, 4)) { const k = parents.indexOf(j), top = p[j], arm = p[k].clone().sub(top); if (p[k].y < 0) { const up = arm.clone().setY(0).setLength(Math.sqrt(Math.max(0, arm.lengthSq() - top.y ** 2))).setY(-top.y); q[j].premultiply(new T.Quaternion().setFromUnitVectors(arm.normalize(), up.normalize())); } } lay();
    from.forEach((k, j) => { off.push([p[j].distanceTo(m.p(k).applyQuaternion(spin)), k, i]); });
    return { q, r };
  });
  // On its back the clips wring a foreleg half round at its root and back again at its wrist, which wrings the hide. Beyond a natural bit both bones between turn back about themselves, smoothly from row to row: no joint moves by that.
  for (const { on } of limb.slice(0, 2)) for (let e = 0; e < cuts.length - 1; e++) {
    let w = 0; const l = posed.slice(cuts[e], cuts[e + 1]), by = l.map(({ q }) => { w = wrung(q, on[0], w); return -Math.sign(w) * Math.max(0, Math.abs(w) - .7); });
    for (let o = 0; o < 3; o++) { const x = [...by]; by.forEach((_, i) => { const near = x.slice(Math.max(0, i - 2), i + 3); by[i] = near.reduce((a, b) => a + b) / near.length; }); }
    for (let i = 1; i < by.length; i++) by[i] = T.MathUtils.clamp(by[i], by[i - 1] - .45, by[i - 1] + .45);
    l.forEach(({ q }, i) => { const t = x => Math.abs(near(wrung(q, x), 0)), most = () => Math.max(t(on[0]), t(on[2])); eased[0].push(most()); for (const j of on.slice(0, 2)) q[j].multiply(new T.Quaternion().setFromAxisAngle(rest[parents.indexOf(j)].clone().sub(rest[j]).normalize(), by[i])); eased[1].push(most()); });
  }
  const warg = posed.map(({ q, r }) => {
    q.forEach((x, j) => { const l = parents[j] < 0 ? x.clone() : q[parents[j]].clone().invert().multiply(x), o = r.length, w = was ? l.x * was[o] + l.y * was[o + 1] + l.z * was[o + 2] + l.w * was[o + 3] : l.w; r.push(...(w < 0 ? [-l.x, -l.y, -l.z, -l.w] : [l.x, l.y, l.z, l.w])); }); return was = r;
  });
  console.log('forelegs wrung by more than 90 and 135 degrees, as made and now:', eased.map(l => `${l.filter(x => x > 1.57).length} ${l.filter(x => x > 2.36).length}`).join(' -> '));
  off.sort((x, y) => y[0] - x[0]); console.log('the warg off by', (off.reduce((s, x) => s + x[0], 0) / off.length).toFixed(3), 'm, at most', off.slice(0, 3).map(x => x[0].toFixed(3) + ' ' + x[1] + ' ' + x[2]).join(', '));
  const at = Array.from({ length: n }, (_, i) => [...SEEN.map(j => a(i).p(j)), ...SEEN.map(j => b(i).p(back[j]))]), joins = joined(names, cuts.map(c => c / 15), n, at, false);
  names.forEach((c, i) => console.log(String(i).padStart(2), c, cuts[i], '->', joins.filter(x => x[0] === i).map(x => `${x[1]}(${x[8]})`).join(' ')));
  // The skin: every corner of the light model gets the bones of the nearest one of the animated.
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), { MeshoptDecoder } = await import('meshoptimizer'), file = readFileSync('public/actors/warg.glb'), end = 20 + file.readUInt32LE(12), doc = JSON.parse(file.toString('utf8', 20, end)), plain = Buffer.from(file); plain.write(JSON.stringify({ ...doc, materials: [{}] }).padEnd(end - 20), 20, end - 20);
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(plain).buffer, ''), light = scene.children[0].geometry.attributes.position, P = B.mesh(B.first), size = 2.6, cell = .04, grid = new Map(), key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < P.p.length / 3; i++) { const k = key(P.p[i * 3], P.p[i * 3 + 1], P.p[i * 3 + 2]); (grid.get(k) ?? grid.set(k, []).get(k)).push(i); }
  const to = B.skin.map(k => { while (k in DROPPED) k = DROPPED[k]; return from.indexOf(k); }), N = light.count, skin = Buffer.alloc(N * 8); let far = 0, sum = 0;
  for (let i = 0; i < N; i++) {
    const [x, y, z] = [light.getX(i) * size, light.getY(i) * size, light.getZ(i) * size]; let best = -1, d = Infinity; for (const X of [-1, 0, 1]) for (const Y of [-1, 0, 1]) for (const Z of [-1, 0, 1]) for (const j of grid.get(key(x + X * cell, y + Y * cell, z + Z * cell)) ?? []) { const e = (P.p[j * 3] - x) ** 2 + (P.p[j * 3 + 1] - y) ** 2 + (P.p[j * 3 + 2] - z) ** 2; if (e < d) { d = e; best = j; } }
    // The animated one has lost a few tufts that are here still.
    if (best < 0) for (let j = 0; j < P.p.length / 3; j++) { const e = (P.p[j * 3] - x) ** 2 + (P.p[j * 3 + 1] - y) ** 2 + (P.p[j * 3 + 2] - z) ** 2; if (e < d) { d = e; best = j; } }
    if (d > .1) throw Error('another warg'); far = Math.max(far, Math.sqrt(d)); sum += Math.sqrt(d); const w = new Map(); for (let k = 0; k < 4; k++) { const v = P.w[best * 4 + k]; if (v) w.set(to[P.j[best * 4 + k]], (w.get(to[P.j[best * 4 + k]]) ?? 0) + v); }
    // One joint after the other for all corners, then the weights: that packs small.
    let left = 255; const l = [...w].sort((x, y) => y[1] - x[1]), all = l.reduce((s, x) => s + x[1], 0); l.forEach(([j, v], k) => { const by = k === l.length - 1 ? left : Math.min(left, Math.round(v / all * 255)); left -= by; skin[k * N + i] = j; skin[(4 + k) * N + i] = by; });
  }
  console.log('skin', N, 'corners, off by', (sum / N * 1000).toFixed(1), 'mm, at most', (far * 1000).toFixed(1));
  const pack = (R, unit) => { const cols = [], still = []; for (let c = 0; c < R[0].length; c++) { const v = R.map(r => r[c]), lo = Math.min(...v), hi = Math.max(...v); if (hi - lo < .012) still.push([c, +((lo + hi) / 2).toFixed(4)]); else cols.push(c); } const raw = new Int16Array(cols.length * R.length); let o = 0; for (const c of cols) for (let i = 0, was = 0; i < R.length; i++) { const v = Math.round(R[i][c] * unit); raw[o++] = v - was; was = v; } return { cols, still, data: Buffer.from(raw.buffer).toString('base64') }; };
  const raw = new Int16Array(n * bear[0].length); let o = 0; for (let c = 0; c < bear[0].length; c++) for (let i = 0, was = 0; i < n; i++) { raw[o++] = bear[i][c] - was; was = bear[i][c]; }
  writeFileSync(`src/game/view/${view}.ts`, `// Generated by scripts/pack-beast-clips.mjs: the rows of a ${kind} as in fight-data.ts, 15 to a second; those of the warg it fights as x, y, z of its middle and then how every joint is turned on its parent, in 1/1500, column by column in steps. Read by duel.ts and wargDuel.ts.
export const ROWS = ${n}, SCALE = [${SCALE.join(', ')}], FIGHT = '${Buffer.from(raw.buffer).toString('base64')}',\n  UNIT = 1500, WARG: { cols: number[]; still: number[][]; data: string } = ${JSON.stringify(pack(warg, 1500))};\n`);
  writeFileSync('src/game/view/warg-skin.ts', `// Generated by scripts/pack-beast-clips.mjs, the same from every fight of a warg: the joints of the animated one, and which of them move each corner of public/actors/warg.glb. Read by duel.ts.
export const JOINTS = ${JSON.stringify(from.map(called))}, PARENTS = ${JSON.stringify(parents)}, REST = ${JSON.stringify(rest.flatMap(v => v.toArray().map(x => +x.toFixed(4))))}, SIZE = ${size},\n  SKIN = '${skin.toString('base64')}';\n`);
  const lying = [[A, a, 'pelvis', low], [B, b, 'hips', .6]].map(([f, look, hip, high]) => { const l = [], r = f.at().q(hip).invert(); for (let i = 0, on = -1; i <= n; i++) { const m = i < n && look(i), low = m && new V(0, 1, 0).applyQuaternion(m.q(hip).multiply(r)).y < .1 && m.p(hip).y < high; if (low && on < 0) on = i; if (!low && on >= 0) { l.push([on, i]); on = -1; } } return l; });
  writeFileSync(`src/sim/${sim}.ts`, `// Generated by scripts/pack-beast-clips.mjs ${who}, from the fight of a ${kind} and a warg. As bear-beats.ts, but every beat has a ground of its own, with its last row in TRACK too, and the ${kind} is always the first.
export const CUTS = [${cuts.join(', ')}];
export const JOINS: number[][] = [\n${joins.map(j => `  [${j.join(', ')}],`).join('\n')}\n];
export const LYING = ${JSON.stringify(lying)};
export const TRACK = [\n${names.flatMap((_, b) => { const l = []; for (let k = cuts[b]; k < cuts[b + 1] + 4; k += 5) l.push(Math.min(k, cuts[b + 1] - 1)); return l; }).map(k => { const p = a(k).p('spine2'), q = b(k).p('ribs'); return [p.x, p.z, q.x, q.z].map(x => Math.round(x * 100)).join(', '); }).join(',\n')}\n];\n`);
}
if (kind === 'fight') { fight(); process.exit(); }
if (kind === 'wargfight') {
  const A = open(files[0]), B = open(files[1]), beats = A.clips().filter(c => /^Fight_/.test(c)).map(name => ({ name, secs: A.secs(name), a: t => A.at(name, t), b: t => B.at(name, t) }));
  await pair({ A, B, beats, kind: 'bear', belly: .6, low: .75, view: 'warg-fight-data', sim: 'warg-beats', who: kind }); process.exit();
}
if (kind === 'dogfight') {
  const DOGS = Object.fromEntries(Object.entries(WARG).map(([k, v]) => [v, k])), to = n => { const s = /[LR]$/.exec(n)?.[0], k = s ? n.slice(0, -1) : n; return (DOGS[k] ?? k) + (s ? '_' + s : ''); };
  // The game's dog is a little smaller, and its joints sit elsewhere in the same body: each goes with the bone of its name from where it is in the game.
  use('dog'); const file = readFileSync('public/actors/dog.glb'), { min, max } = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))).accessors[0], raw = open(files[0], { own: 'Dog_', to, world: -Math.PI / 2 }), hide = raw.mesh(raw.first).p, span = c => { let a = Infinity, b = -Infinity; for (let i = c; i < hide.length; i += 3) { a = Math.min(a, hide[i]); b = Math.max(b, hide[i]); } return [a, b]; }, S = (max[2] - min[2]) / (span(2)[1] - span(2)[0]), shift = (max[2] + min[2] - S * (span(2)[0] + span(2)[1])) / 2, idle = raw.at();
  console.log('the dog is', S.toFixed(4), 'as big and stands', shift.toFixed(3), 'm ahead'); const seat = k => { const j = rig.id[k]; return j === undefined ? new V() : rig.rest[j].clone().sub(new V(0, 0, shift)).divideScalar(S).sub(idle.p(k)); }, A = { ...raw, at: (clip, t) => { const m = raw.at(clip, t); return { q: m.q, p: k => m.p(k).add(seat(k).applyQuaternion(m.q(k).multiply(idle.q(k).invert()))) }; } }, B = open(files[0], { own: 'Warg_', to: n => n, world: -Math.PI / 2 }), beats = A.clips().filter(c => c !== 'Whole_fight').map(name => ({ name, secs: A.secs(name), a: t => A.at(name, t), b: t => B.at(name, t) }));
  // Nobody dies in the clips. The warg does as it is held down: it stays there and its legs sink to the ground, while the dog lets go of it. The dog does as it rolls over, and does not get up from there.
  const legs = ['L', 'R'].flatMap(s => [['shoulder', 'elbow', 'wrist', 'paw', 'tuft'], ['hip', 'stifle', 'hock', 'hindpaw']].map(l => l.map(k => k + '_' + s)));
  const slack = (m, w) => { const by = {}; if (w) for (const l of legs) { const root = m.p(l[0]), tip = m.p(l[3]); if (tip.y <= .1) continue; const arm = tip.clone().sub(root), y = Math.max(-arm.length() * .9, mix(tip.y, Math.min(tip.y, .1), w) - root.y), flat = arm.clone().setY(0).setLength(Math.sqrt(arm.lengthSq() - y * y)).setY(y), q = new T.Quaternion().setFromUnitVectors(arm.clone().normalize(), flat.normalize()); for (const k of l) by[k] = [root, q]; } return { p: k => by[k] ? m.p(k).sub(by[k][0]).applyQuaternion(by[k][1]).add(by[k][0]) : m.p(k), q: k => by[k] ? m.q(k).premultiply(by[k][1]) : m.q(k) }; };
  beats.push({ name: 'The_warg_dies', secs: 6, a: t => A.at('Pulled_down', t), b: t => slack(B.at('Pulled_down', Math.min(t, 3.4)), T.MathUtils.smoothstep(t, 3.3, 4.3)) }, { name: 'The_dog_dies', secs: 7, a: t => A.at('The_dog_gives_way', Math.min(t, 2)), b: t => B.at('The_dog_gives_way', t) });
  await pair({ A, B, beats, kind: 'dog', S, belly: .33, low: .4, view: 'dog-fight-data', sim: 'dog-beats', who: kind }); process.exit();
}
const out = dog
  ? { STAND: whole('Stand', 25), SIT: whole('Sit_Pant', 25), WALK: stride('Walk_Sniff', 2, 20), TROT: stride('Trot', 4, 16), GALLOP: stride('Gallop', 4, 16), LEAP: whole('Leap_Bite', 49), TUG: whole('Tug', 37) }
  : { IDLE: whole('Idle', 33), WALK: stride('Walk', 1, 24), CHARGE: stride('Charge', 1, 18), SWIPE: whole('Swipe', 103), HIT: whole('Hit', 19) };
writeFileSync(`src/game/view/${kind}-data.ts`, `// Generated by scripts/pack-beast-clips.mjs from the animated ${kind}. Rows in hundredths: ${CH.join(', ')}, and for each paw how far it is from where it rests
// (left, up, ahead), heel and toes. Channels of beastRig.ts.\n${listed(out)}\n`);
for (const [n, r] of Object.entries(out)) { let jump = 0, w; for (let i = 1; i < r.length; i++) r[i].forEach((v, c) => { const d = Math.abs(v - r[i - 1][c]); if (d > jump) { jump = d; w = `${i}:${c}`; } }); console.log(n, 'largest step', jump, w, '|', r[0].join(' ')); }
