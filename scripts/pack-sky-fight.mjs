// node scripts/pack-sky-fight.mjs <eagle-against-wyvern.glb>, or --pair <two-eagles-against-wyvern.glb>
// The fight of the giant eagle and the wyvern, or a harpy in its stead, clip by clip, from the file both are animated in. Writes src/game/view/sky-data.ts (how every joint is turned on its parent, from the bind pose the light
// models share) and src/sim/sky-beats.ts (what the battle needs to know: from which hold each clip leads to which, and where the hips of the two are).
// With --pair it writes the same for two eagles against one wyvern: src/game/view/pair-data.ts and src/sim/pair-beats.ts. There is no harpy's part in those.
import { readFileSync, writeFileSync } from 'node:fs';
import * as T from 'three';
import { MountRig } from '../src/game/view/mountRig.ts';
const PAIR = process.argv[2] === '--pair', RATE = 15, K = .315, UNIT = 300, KEEP = PAIR ? ['Air_Idle', 'Chase_Idle', 'Clinch_Idle', 'Double_Idle', 'Ground_Idle', 'Circle', 'FeintAndStrike', 'OneTwo', 'TailSwat', 'DecoyAndDive', 'ToChase', 'ToAir', 'TailGrab', 'BreakTheChase', 'Rescue', 'TearTogether', 'ShakeAndTwist', 'ThrownOff',
  'CrashAndGuard', 'Shield', 'ToGround', 'TakeOff', 'FinishTogether', 'WyvernBeatsBoth'].map(k => 'Duo_' + k) : ['Air_Idle', 'Chase_Idle', 'Clinch_Idle', 'Ground_Idle', 'Air_Circle', 'Air_RoarAndScream', 'Air_TalonStrike', 'Air_WyvernLunge', 'Air_ToClinch', 'Air_DiveStrike', 'Air_ToChase', 'Chase_ToAir', 'Chase_SnapAndRoll', 'Chase_TailSnap', 'Chase_Weave', 'Chase_Climb',
  'Clinch_ClimbAndDuck', 'Clinch_BiteAndShake', 'Clinch_BeakStrikes', 'Clinch_BreakAway', 'Clinch_Spiral', 'Clinch_Crash', 'Ground_WyvernBite', 'Ground_LeapStrike', 'Ground_OverTheEdge', 'Air_ToGround', 'Ground_TakeOff', 'Finish_EagleFalls'];
/** Where the pair fly off over a cliff once it is dead, they go over into their ordinary flight. */
const CUT = { Duo_FinishTogether: 3.8 };
const buf = readFileSync(process.argv.at(-1)), n0 = buf.readUInt32LE(12), j = JSON.parse(buf.toString('utf8', 20, 20 + n0)), bin = buf.subarray(28 + n0), kept = new Map(), up = new Map(), id = {};
j.nodes.forEach((n, i) => { id[n.name] = i; n.children?.forEach(c => up.set(c, i)); });
const read = i => { if (!kept.has(i)) { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type], Kind = { 5120: Int8Array, 5122: Int16Array, 5126: Float32Array }[a.componentType], z = Kind.BYTES_PER_ELEMENT, o = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), step = v.byteStride ?? n * z, out = new Float32Array(a.count * n), by = a.normalized ? { 5120: 127, 5122: 32767 }[a.componentType] : 1;
  for (let k = 0; k < a.count; k++) out.set(Float32Array.from(new Kind(bin.buffer.slice(o + k * step, o + k * step + n * z)), x => x / by), k * n); kept.set(i, out); } return kept.get(i); };
const pose = (a, t) => { const L = j.nodes.map(n => [new T.Vector3(...n.translation ?? [0, 0, 0]), new T.Quaternion(...n.rotation ?? [0, 0, 0, 1]), new T.Vector3(...n.scale ?? [1, 1, 1])]), M = new Map();
  for (const c of a.channels) { const s = a.samplers[c.sampler], x = read(s.input), y = read(s.output), w = c.target.path === 'rotation' ? 4 : 3; let i = 0; while (i < x.length - 2 && x[i + 1] < t) i++; const u = x.length < 2 ? 0 : T.MathUtils.clamp((t - x[i]) / (x[i + 1] - x[i]), 0, 1), k = x.length < 2 ? 0 : i + 1, A = y.subarray(i * w, i * w + w), B = y.subarray(k * w, k * w + w); if (w === 4) L[c.target.node][1].set(...A).slerp(new T.Quaternion(...B), u); else L[c.target.node][c.target.path === 'scale' ? 2 : 0].set(...A).lerp(new T.Vector3(...B), u); }
  const W = i => { if (!M.has(i)) { const m = new T.Matrix4().compose(...L[i]); if (up.has(i)) m.premultiply(W(up.get(i))); M.set(i, m); } return M.get(i); }; return W; };
const rot = m => { const q = new T.Quaternion(); m.decompose(new T.Vector3(), q, new T.Vector3()); return q; }, pos = m => new T.Vector3().setFromMatrixPosition(m), Y = new T.Vector3(0, 1, 0), turned = a => new T.Quaternion().setFromAxisAngle(Y, a), s = T.MathUtils.smoothstep;
/** Each looks at the other: the eagle along x, the wyvern against it, and the second eagle, who waits behind the wyvern, for the most part flies the same way as the wyvern does. In its own light model it looks along z. */
const BIRD = (P, face = -Math.PI / 2) => ['giantEagle', P, .33, 3.3, face], BEASTS = [BIRD(PAIR ? 'EagleA_' : 'Eagle_'), ['wyvern', 'Wyvern_', .30, 4.8, Math.PI / 2], ...PAIR ? [BIRD('EagleB_', Math.PI / 2)] : []].map(([kind, P, own, size, face]) => {
  const glb = readFileSync(`public/actors/${kind}.glb`), m = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))).meshes[0].extras, node = m.joints.map(x => id[P + x]), skin = j.skins.find(k => k.joints.includes(node[0])), ibm = read(skin.inverseBindMatrices), bind = node.map(n => new T.Matrix4().fromArray(ibm, skin.joints.indexOf(n) * 16).invert()), B = bind.map(rot), TURN = turned(-Math.PI / 2);
  let off = 0; bind.forEach((b, i) => { if (m.joints[i] !== 'root') off = Math.max(off, pos(b).applyQuaternion(TURN).multiplyScalar(size).distanceTo(new T.Vector3().fromArray(m.rest, i * 3))); }); console.log(kind, 'bind pose differs by', off.toFixed(4)); if (off > .02) throw Error('another bind pose');
  return { P, own, m, node, B, TURN, face: turned(face), hips: m.joints.indexOf('hips'), jaw: id[P + 'jaw'], shut: rot(new T.Matrix4().fromArray(ibm, skin.joints.indexOf(id[P + 'jaw']) * 16).invert()) };
});
// The harpy has no clips of her own: she takes the wyvern's part, every bone of hers pointed the way the ones of it that match are. She is no good on the ground, where it goes on its wings.
const glb = readFileSync('public/actors/harpy.glb'), H = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))).meshes[0].extras, harpy = new MountRig(H, 'harpy'), hips = 0;
function asHarpy(b, d, W) {
  const at = x => pos(W(b.node[b.m.joints.indexOf(x)])).applyQuaternion(b.face), to = (p, q) => at(q).sub(at(p)).normalize(), of = (x, v) => new T.Vector3(...v).applyQuaternion(d[b.m.joints.indexOf(x)]), aim = (j, v, u) => harpy.aim(j, v.toArray(), u.toArray());
  const spine = to('hips', 'chest'), breast = to('chest', 'neck1').lerp(spine, .6).normalize(), back = of('hips', [0, 1, 0]), upper = of('chest', [0, 1, 0]); aim('pelvis', spine, back); aim('chest', breast, upper);
  // She looks where it looks, as far as her short neck lets her.
  const front = breast.clone().sub(upper).normalize(), face = of('head', [0, 0, 1]), far = front.angleTo(face), look = far > 1.1 ? front.clone().lerp(face, 1.1 / far).normalize() : face, crown = breast.clone().add(upper).normalize(); crown.addScaledVector(look, -crown.dot(look)).normalize();
  aim('neck1', crown.clone().multiplyScalar(.75).add(look.clone().multiplyScalar(.45)), look.clone().negate()); aim('head', crown.clone().multiplyScalar(.95).add(look.clone().multiplyScalar(.3)), look.clone().negate());
  for (const S of ['L', 'R']) {
    const hand = to('fore' + S, 'f3c' + S), rear = spine.clone().negate();
    aim('wingA' + S, to('arm' + S, 'fore' + S), rear); aim('wingB' + S, to('fore' + S, 'f1a' + S), hand); aim('wingC' + S, to('f1a' + S, 'f1d' + S), hand);
    aim('thigh' + S, to('thigh' + S, 'shin' + S), back.clone().negate()); aim('shin' + S, to('shin' + S, 'foot' + S), back.clone().negate()); aim('pad' + S, to('foot' + S, 'toe2' + S), new T.Vector3(0, 1, 0).addScaledVector(back, -1));
  }
  harpy.solve(); return harpy.q.map(q => q.clone());
}
const turns = (d, parents, h) => d.flatMap((q, i) => { const up = parents[i], l = i === h ? q.clone() : up < 0 ? new T.Quaternion() : d[up].clone().invert().multiply(q); if (l.w < 0 && i !== h) l.set(-l.x, -l.y, -l.z, -l.w); return [l.x, l.y, l.z, l.w]; });
const clips = {}, rows = [[], [], []], TWO = PAIR ? 3 : 2, track = [], names = [...new Set(j.nodes.map(n => n.name))]; let from = 0, low = {};
for (const name of KEEP) {
  const a = j.animations.find(a => a.name === name), len = Math.min(CUT[name] ?? 99, Math.max(...a.samplers.map(s => read(s.input).at(-1)))), n = Math.round(len * RATE); clips[name] = [from, from + n, a.extras.from, /Finish|BeatsBoth/.test(name) ? 'AIR' : a.extras.to]; from += n + 1; low[name] = Array(TWO).fill(9);
  for (let i = 0; i <= n; i++) {
    const t = len * i / n, W = pose(a, t), spot = [];
    // Where the clip goes over a cliff the yard has none: there the two go up instead.
    const rise = name === 'Ground_OverTheEdge' ? 4.1 * s(t, 2.2, 4.4) * (1 - s(t, 5.6, 8.6)) : 0;
    BEASTS.forEach((b, k) => {
      const d = b.node.map((x, i) => b.face.clone().multiply(rot(W(x))).multiply(b.B[i].clone().invert()).multiply(b.TURN.clone().invert())), h = b.hips; if (b.m.parents[h] >= 0) d[b.m.parents[h]] = d[h];
      const p = pos(W(b.node[h])), y = p.y * (K + (b.own - K) * (1 - s(p.y * K, .9, 2.5))) + rise; spot.push(p.x * K, y, p.z * K); low[name][k] = Math.min(low[name][k], ...b.node.filter((_, i) => !/root/.test(b.m.joints[i])).map(x => pos(W(x)).y * K + rise));
      const head = d[b.m.joints.indexOf('head')], mouth = b.face.clone().multiply(rot(W(b.jaw))).multiply(b.shut.clone().invert()).multiply(b.TURN.clone().invert()), open = 2 * Math.acos(Math.min(1, Math.abs(head.clone().invert().multiply(mouth).w)));
      rows[k].push([...turns(d, b.m.parents, h), open]); if (k && !PAIR) rows[2].push([...turns(asHarpy(b, d, W), H.parents, hips), 0]);
    }); track.push(spot);
  }
}
// Only what moves is written, column by column in steps from the row before. The fourth part of a turn follows from the other three; the hips go right round and need it.
const packs = rows.map((R, k) => { const b = BEASTS[k] ?? { m: H, hips }, end = b.m.joints.length * 4, cols = [], still = []; for (let i = 1; i < R.length; i++) { let d = 0; for (let c = 0; c < 4; c++) d += R[i][b.hips * 4 + c] * R[i - 1][b.hips * 4 + c]; if (d < 0) for (let c = 0; c < 4; c++) R[i][b.hips * 4 + c] *= -1; }
  for (let c = 0; c <= end; c++) { if (c % 4 === 3 && c < end && (c >> 2) !== b.hips) continue; const v = R.map(r => r[c]), lo = Math.min(...v), hi = Math.max(...v), mean = (lo + hi) / 2; if (hi - lo < .02 && c < end /* the last one says how wide a row is */) { if (Math.abs(mean) > .003) still.push([c, +mean.toFixed(3)]); } else cols.push(c); }
  const raw = new Int16Array(cols.length * R.length); let o = 0; for (const c of cols) for (let i = 0, was = 0; i < R.length; i++) { const v = Math.round(R[i][c] * UNIT); raw[o++] = v - was; was = v; } return { cols, still, turn: Buffer.from(raw.buffer).toString('base64') }; });
writeFileSync(`src/game/view/${PAIR ? 'pair' : 'sky'}-data.ts`, `// Generated by scripts/pack-sky-fight.mjs${PAIR ? ' --pair' : ''}. Column by column, ${RATE} rows to a second, the steps from row to row in 1/${UNIT}: x, y, z (and w for the hips) of how each joint is turned on its parent, last how far the jaw is open. Read by skyDuel.ts.\nexport const ROWS = ${from}, UNIT = ${UNIT}, SKY: { cols: number[]; still: number[][]; turn: string }[] = ${JSON.stringify(packs)};\n`);
const cm = new Int16Array(track.flat().map(x => Math.round(x * 100)));
if (PAIR) writeFileSync('src/sim/pair-beats.ts', `// Generated by scripts/pack-sky-fight.mjs --pair from the clips of two giant eagles against the wyvern.
import type { Hold } from './sky-beats.ts';
/** By clip: its first and its last row, ${RATE} to a second, and the holds it begins and ends in. */
export const PAIR_CLIPS = {\n${Object.entries(clips).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join('\n')}\n} as Record<string, [number, number, Hold, Hold]>;
/** The hips of the first eagle, of the wyvern and of the second eagle in every row, in centimetres, as in sky-beats.ts. */
export const PAIR_TRACK = '${Buffer.from(cm.buffer).toString('base64')}';\n`);
else writeFileSync('src/sim/sky-beats.ts', `// Generated by scripts/pack-sky-fight.mjs from the clips of the giant eagle against the wyvern.
export type Hold = 'AIR' | 'CHASE' | 'CLINCH' | 'GROUND' | /** only with two eagles: both have hold of it */ 'DOUBLE';
/** By clip: its first and its last row, ${RATE} to a second, and the holds it begins and ends in. */
export const CLIPS = {\n${Object.entries(clips).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join('\n')}\n} as Record<string, [number, number, Hold, Hold]>;
/** The hips of the eagle and of the wyvern in every row, in centimetres (x, y, z each): the ground lies at 0. The eagle looks along x. */
export const TRACK = '${Buffer.from(cm.buffer).toString('base64')}';\n`);
console.log(from, 'rows', packs.map(p => p.cols.length + ' columns')); for (const k in low) console.log(k.padEnd(22), clips[k].join(' ').padEnd(26), 'lowest', low[k].map(x => x.toFixed(2)).join(' '));
