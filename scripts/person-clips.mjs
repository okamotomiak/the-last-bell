// How a person's animated model becomes motion the game can play on its own people: a stride for gait.ts, and rows of joint angles as in fall-data.ts.
import { readFileSync } from 'node:fs';
import * as T from 'three';

export function open(file, finger = 'fingers1_') {
const buf = readFileSync(file), n0 = buf.readUInt32LE(12), j = JSON.parse(buf.toString('utf8', 20, 20 + n0)), bin = buf.subarray(28 + n0);
const read = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type], K = { 5122: Int16Array, 5126: Float32Array }[a.componentType], o = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), x = new K(bin.buffer.slice(o, o + a.count * n * K.BYTES_PER_ELEMENT)); return K === Int16Array ? Float32Array.from(x, y => y / 32767) : x; };
const up = new Map(), id = {}; j.nodes.forEach((n, i) => { id[n.name] = i; n.children?.forEach(c => up.set(c, i)); });
/** Every bone in the world at one moment of a clip, or at rest. */
function at(clip, t) {
  const L = j.nodes.map(n => [new T.Vector3(...n.translation ?? [0, 0, 0]), new T.Quaternion(...n.rotation ?? [0, 0, 0, 1])]), a = clip && j.animations.find(x => x.name === clip);
  for (const c of a?.channels ?? []) {
    if (c.target.path === 'scale' || c.target.path === 'weights') continue; const s = a.samplers[c.sampler], x = read(s.input), y = read(s.output), w = c.target.path === 'rotation' ? 4 : 3; let i = 0; while (i < x.length - 2 && x[i + 1] < t) i++;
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
function stride(clip) {
const STEPS = 32, secs = Math.max(...j.animations.find(a => a.name === clip).samplers.map(s => read(s.input).at(-1))), walk = Array.from({ length: STEPS }, (_, i) => at(clip, secs * ((i / STEPS + 0) % 1)));
const ball = (m, s) => m.p('toe_' + s).z, still = []; // what stands goes back under him as fast as he goes on
for (const [s] of SIDES) for (let i = 0; i < STEPS; i++) { const y = m => m.p('toe_' + s).y, low = Math.min(...walk.map(y)); if (y(walk[i]) < low + .02 && y(walk[(i + 1) % STEPS]) < low + .02) still.push((ball(walk[i], s) - ball(walk[(i + 1) % STEPS], s)) * STEPS); }
still.sort((a, b) => a - b); const stride = still[still.length >> 1] * k;
const rows = walk.map(m => {
  const h = hips(m), out = [h.x * k, (h.y - floor) * k + ANKLE - .01, h.z * k];
  for (const [s, x] of SIDES) { const a = m.p('foot_' + s); out.push(a.x * k - x * spread, (a.y - floor) * k + ANKLE, a.z * k); }
  const q = (n, to) => out.push(...turned(m, n, to)); q('pelvis'); q('spine'); q('chest'); q('chest'); q('neck'); q('head');
  for (const [s] of SIDES) q('clavicle_' + s); for (const [s] of SIDES) q('upperarm_' + s, 'forearm_' + s); for (const [s] of SIDES) q('forearm_' + s, 'hand_' + s); for (const [s] of SIDES) q('hand_' + s, finger + s);
  for (const [s] of SIDES) q('thigh_' + s, 'shin_' + s); for (const [s] of SIDES) q('foot_' + s); for (const [s] of SIDES) q('toe_' + s); return out;
});
const lead = rows.map((r, i) => [r[5] - r[8], i]).sort((a, b) => b[0] - a[0])[0][1], mid = (rows.reduce((a, r) => a + r[2], 0)) / STEPS, data = new Int16Array(STEPS * 89); // the right boot is furthest ahead when the stride begins
for (let i = 0; i < STEPS; i++) rows[(i + lead) % STEPS].forEach((v, c) => { data[i * 89 + c] = Math.round(c < 9 ? (c % 3 === 2 ? v - mid : v) * 8192 : v * 32767); });
return { stride, secs, data, steps: still.map(x => +(x * k).toFixed(2)).join(' '), lead };
}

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
/** more: changes a row or adds to it. n rows; when(u) says which moment of the clip belongs to u, from 0 to 1. */
const take = (clip, n, when, more) => { let was = new Array(19).fill(0); return Array.from({ length: n }, (_, i) => { const m = at(clip, when(i / (n - 1))), r = row(m); near(r, 5, was); near(r, 9, was); was = r; if (more) more(r, m); return r.map(v => Math.round(v * 100) || 0); }); };
return { j, at, k, hips, floor, row, near, take, stride };
}
export const written = (name, s) => `export const ${name} = { stride: ${s.stride.toFixed(4)}, speed: ${(s.stride / s.secs).toFixed(3)}, data: '${Buffer.from(s.data.buffer).toString('base64')}' };`;
export const listed = takes => Object.entries(takes).map(([n, r]) => `export const ${n} = [\n${r.map(x => `  [${x.join(', ')}],`).join('\n')}\n];`).join('\n');
