// The siege giant's own motion, out of orc-giant-animated.glb: node scripts/pack-giant.mjs <file.glb>. Writes src/game/view/giant-data.ts.
// He is drawn as a person, so that his wounds, lost limbs and the stone in his hands work as they do for the troll. The walk goes to the
// recorded strides of gait.ts, everything else to rows of joint angles as in fall-data.ts.
import { readFileSync, writeFileSync } from 'node:fs';
import * as T from 'three';

const buf = readFileSync(process.argv[2]), n0 = buf.readUInt32LE(12), j = JSON.parse(buf.toString('utf8', 20, 20 + n0)), bin = buf.subarray(28 + n0);
const read = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], K = { 5122: Int16Array, 5126: Float32Array }[a.componentType], o = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), x = new K(bin.buffer.slice(o, o + a.count * n * K.BYTES_PER_ELEMENT)); return K === Int16Array ? Float32Array.from(x, y => y / 32767) : x; };
const up = new Map(), id = {}; j.nodes.forEach((n, i) => { id[n.name] = i; n.children?.forEach(c => up.set(c, i)); });
/** Every bone in the world at one moment of a clip, or at rest. */
function at(clip, t) {
  const L = j.nodes.map(n => [new T.Vector3(...n.translation ?? [0, 0, 0]), new T.Quaternion(...n.rotation ?? [0, 0, 0, 1])]), a = clip && j.animations.find(x => x.name === clip);
  for (const c of a?.channels ?? []) {
    if (c.target.path === 'scale') continue; const s = a.samplers[c.sampler], x = read(s.input), y = read(s.output), w = c.target.path === 'rotation' ? 4 : 3; let i = 0; while (i < x.length - 2 && x[i + 1] < t) i++;
    const u = T.MathUtils.clamp((t - x[i]) / (x[i + 1] - x[i]), 0, 1), A = y.subarray(i * w, i * w + w), B = y.subarray(i * w + w, i * w + 2 * w);
    if (w === 4) L[c.target.node][1].set(...A).slerp(new T.Quaternion(...B), u); else L[c.target.node][0].set(...A).lerp(new T.Vector3(...B), u);
  }
  const M = new Map(), W = i => { if (!M.has(i)) { const m = new T.Matrix4().compose(...L[i], new T.Vector3(1, 1, 1)); if (up.has(i)) m.premultiply(W(up.get(i))); M.set(i, m); } return M.get(i); };
  return { p: n => new T.Vector3().setFromMatrixPosition(W(id[n])), q: n => new T.Quaternion().setFromRotationMatrix(W(id[n])) };
}
const rest = at(), DOWN = new T.Vector3(0, -1, 0), SIDES = [['R', -1], ['L', 1]];
/** How far a bone has turned from where it rests. A limb rests hanging straight down in the game. */
const turned = (m, n, to) => { const q = m.q(n).multiply(rest.q(n).invert()); return to ? q.multiply(new T.Quaternion().setFromUnitVectors(DOWN, rest.p(to).sub(rest.p(n)).normalize())) : q; };
const ANKLE = .107, THIGH = .41, SHIN = .333, floor = rest.p('foot_L').y, k = (THIGH + SHIN) / (rest.p('thigh_L').distanceTo(rest.p('shin_L')) + rest.p('shin_L').distanceTo(rest.p('foot_L')));
const hips = m => m.p('thigh_L').add(m.p('thigh_R')).multiplyScalar(.5), spread = rest.p('thigh_L').x * k - .105;

// ---- the walk: 32 steps of one stride, as gait.ts reads them ----
const STEPS = 32, secs = Math.max(...j.animations.find(a => a.name === 'Walk').samplers.map(s => read(s.input).at(-1))), walk = Array.from({ length: STEPS }, (_, i) => at('Walk', secs * ((i / STEPS + 0) % 1)));
const ball = (m, s) => m.p('toe_' + s).z, still = []; // what stands goes back under him as fast as he goes on
for (const [s] of SIDES) for (let i = 0; i < STEPS; i++) { const y = m => m.p('toe_' + s).y, low = Math.min(...walk.map(y)); if (y(walk[i]) < low + .02 && y(walk[(i + 1) % STEPS]) < low + .02) still.push((ball(walk[i], s) - ball(walk[(i + 1) % STEPS], s)) * STEPS); }
still.sort((a, b) => a - b); const stride = still[still.length >> 1] * k;
const rows = walk.map(m => {
  const h = hips(m), out = [h.x * k, (h.y - floor) * k + ANKLE - .01, h.z * k];
  for (const [s, x] of SIDES) { const a = m.p('foot_' + s); out.push(a.x * k - x * spread, (a.y - floor) * k + ANKLE, a.z * k); }
  const q = (n, to) => out.push(...turned(m, n, to)); q('pelvis'); q('spine'); q('chest'); q('chest'); q('neck'); q('head');
  for (const [s] of SIDES) q('clavicle_' + s); for (const [s] of SIDES) q('upperarm_' + s, 'forearm_' + s); for (const [s] of SIDES) q('forearm_' + s, 'hand_' + s); for (const [s] of SIDES) q('hand_' + s, 'fingers1_' + s);
  for (const [s] of SIDES) q('thigh_' + s, 'shin_' + s); for (const [s] of SIDES) q('foot_' + s); for (const [s] of SIDES) q('toe_' + s); return out;
});
const lead = rows.map((r, i) => [r[5] - r[8], i]).sort((a, b) => b[0] - a[0])[0][1], mid = (rows.reduce((a, r) => a + r[2], 0)) / STEPS, data = new Int16Array(STEPS * 89); // the right boot is furthest ahead when the stride begins
for (let i = 0; i < STEPS; i++) rows[(i + lead) % STEPS].forEach((v, c) => { data[i * 89 + c] = Math.round(c < 9 ? (c % 3 === 2 ? v - mid : v) * 8192 : v * 32767); });

// ---- the rest: trunk, head, arms, legs and how far the hips have moved over the boots ----
const e = new T.Euler(0, 0, 0, 'YXZ') /* as joint() in engines.ts turns */, seg = (x, a, b) => { const u = T.MathUtils.clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, mix = (a, b, t) => a + (b - a) * t;
const basis = (X, Y) => { const y = Y.clone().normalize(), x = X.clone().addScaledVector(y, -X.dot(y)).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, new T.Vector3().crossVectors(x, y))); };
function row(m) {
  const h = hips(m), trunk = basis(new T.Vector3(1, 0, 0).applyQuaternion(turned(m, 'chest')), m.p('neck').sub(h)), t = e.setFromQuaternion(trunk).toArray().slice(0, 3), inv = trunk.clone().invert(), head = e.setFromQuaternion(inv.clone().multiply(turned(m, 'head'))).toArray();
  const out = [t[0], t[1], t[2], head[0] + t[0] / 2, head[1]];
  for (const [s, side] of SIDES) {
    const a = m.p('forearm_' + s).sub(m.p('upperarm_' + s)).normalize().applyQuaternion(inv), b = m.p('hand_' + s).sub(m.p('forearm_' + s)).normalize().applyQuaternion(inv), Z = b.clone().addScaledVector(a, -a.dot(b)), bend = a.angleTo(b), Y = a.clone().negate();
    // an elbow that is nearly straight says nothing about which way it folds
    const plain = new T.Vector3(1, 0, 0).applyQuaternion(new T.Quaternion().setFromUnitVectors(DOWN, a)), X = new T.Vector3().crossVectors(Y, Z).normalize().lerp(plain, 1 - seg(bend, .1, .4)), r = e.setFromQuaternion(basis(X, Y)).toArray(); out.push(r[0], r[1], r[2], -bend);
  }
  for (const [s] of SIDES) { const a = m.p('thigh_' + s), b = m.p('shin_' + s), c = m.p('foot_' + s), p = Math.atan2(a.z - b.z, a.y - b.y); out.push(p, Math.atan2(b.z - c.z, b.y - c.y) - p); }
  out.push(h.x * k, h.z * k); return out;
}
/** The same turn can be written in several ways. The one nearest the row before, or the plainest, or a joint would spin between two rows. */
const near = (r, c, was) => { const all = [[r[c], r[c + 1], r[c + 2]], [Math.PI - r[c], r[c + 1] + Math.PI, r[c + 2] + Math.PI]].map(v => v.map((x, i) => x - 2 * Math.PI * Math.round((x - was[c + i]) / 2 / Math.PI))), far = v => v.reduce((a, x, i) => a + Math.abs(x - was[c + i]), 0); (far(all[0]) <= far(all[1]) ? all[0] : all[1]).forEach((x, i) => r[c + i] = x); };
/** n rows; when(u) says which moment of the clip belongs to u, from 0 to 1. */
const take = (clip, n, when) => { let was = new Array(19).fill(0); return Array.from({ length: n }, (_, i) => { const r = row(at(clip, when(i / (n - 1)))); near(r, 5, was); near(r, 9, was); was = r; return r.map(v => Math.round(v * 100) || 0); }); };
// The stone's way up is the battle's (carry in irregulars.ts): he is where the clip has his hands as high as that.
const palms = Array.from({ length: 63 }, (_, i) => { const m = at('Raise_Post', i / 62 * 2.15); return (m.p('hand_L').y + m.p('hand_R').y) / 2; }), when = h => { let i = 0; while (i < 61 && palms[i + 1] < h) i++; return (i + T.MathUtils.clamp((h - palms[i]) / (palms[i + 1] - palms[i]), 0, 1)) / 62 * 2.15; };
const TOP = when(2.35), lift = p => p < .26 ? mix(TOP, 0, seg(p, 0, .26)) : when(.45 + .7 * seg(p, .3, .6) + 1.2 * seg(p, .62, .92)), hurl = p => p < .42 ? when(2.35 + 1.75 * seg(p, 0, .42)) : p < .55 ? mix(when(4.1), 2.75, seg(p, .42, .55)) : mix(2.75, 3.6, (p - .55) / .45);
const TAKES = { IDLE: take('Idle', 17, u => u * 4), LIFT: take('Raise_Post', 33, lift), HURL: take('Raise_Post', 33, hurl), /* the fist lands at .93 s, and in the battle at .55 of the blow, which his arm reaches a few ticks late */ SWAT: take('Hammer_Post', 33, u => u < .51 ? .93 * u / .51 : mix(.93, 1.867, (u - .51) / .49)), REEL: take('Struck_Down', 31, u => u * 2.6) };
writeFileSync('src/game/view/giant-data.ts', `// Generated by scripts/pack-giant.mjs from the animated giant: Walk, Idle, Raise_Post, Gate_Pound and Struck_Down.
// A stride as in gait-data.ts, then rows in hundredths: trunk pitch, turn and roll, head pitch and turn, right and left arm (three turns and the elbow), right and left leg (hip, knee), hips aside and ahead.
export const STRIDE = { stride: ${stride.toFixed(4)}, speed: ${(stride / secs).toFixed(3)}, data: '${Buffer.from(data.buffer).toString('base64')}' };
${Object.entries(TAKES).map(([n, r]) => `export const ${n} = [\n${r.map(x => `  [${x.join(', ')}],`).join('\n')}\n];`).join('\n')}\n`);
console.log({ stride, speed: stride / secs, k, lead, TOP, throwAt: when(4.1), steps: still.map(x => +(x * k).toFixed(2)).join(' ') });
