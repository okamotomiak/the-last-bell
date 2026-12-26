// Gives the golem hands: the lump at the end of each arm is pressed into a palm, and three fingers and a thumb of split stone go on it.
//   node scripts/golem-hands.mjs in.glb out.glb
// `in` is public/actors/golem.glb as it was before it had hands (git show 3c1f786a:public/actors/golem.glb). Everything but the body's mesh and its bones stays as it is.
// The new bones have no keys in any clip. src/game/view/golemHands.ts bends them, and holds the same rest pose and joints (a test compares them).
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const EXT = 'EXT_meshopt_compression', [from, to] = process.argv.slice(2), b = readFileSync(from), n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)), bin = b.subarray(28 + n);
if (j.nodes.some(x => x.name === 'RThumb1')) throw new Error('It has hands already');
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const raw = v => { const e = v.extensions?.[EXT], s = e ?? v, d = bin.subarray(s.byteOffset ?? 0, (s.byteOffset ?? 0) + s.byteLength); if (!e) return Uint8Array.from(d); const out = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, d, e.mode, e.filter); return out; };
const read = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], d = raw(v), A = TYPES[a.componentType], w = PARTS[a.type], step = v.byteStride ?? v.extensions?.[EXT]?.byteStride ?? w * A.BYTES_PER_ELEMENT, out = []; for (let k = 0; k < a.count; k++) out.push(...new A(d.buffer.slice((a.byteOffset ?? 0) + k * step, (a.byteOffset ?? 0) + k * step + w * A.BYTES_PER_ELEMENT))); return out; };
const skin = j.skins[0], body = j.meshes[j.nodes.find(x => x.skin === 0).mesh].primitives[0], at = body.attributes, joint = name => skin.joints.findIndex(i => j.nodes[i].name === name);
const P = read(at.POSITION), N = read(at.NORMAL), TA = read(at.TANGENT), UV = read(at.TEXCOORD_0), J = read(at.JOINTS_0), W = read(at.WEIGHTS_0), I = read(body.indices), IBM = read(skin.inverseBindMatrices);

// ---- vectors ----
const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
const spin = (v, k, t) => add(add(v.map(x => x * Math.cos(t)), cross(k, v), Math.sin(t)), k, dot(k, v) * (1 - Math.cos(t)));
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let seed = 7; const rnd = () => { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; let t = seed; t = Math.imul(t ^ t >>> 13, 0x297a2d39); return ((t ^ t >>> 16) >>> 0) / 2 ** 32; };

// ---- the right hand. The left one is its mirror ----
/** The wrist, which way the fingers point, which way the palm looks, and where the thumb is. */
const WRIST = [-1.294, 1.376, .09], F = unit([-.03, -.86, .5]), PALM = unit(add([1, 0, 0], F, -F[0])), SIDE = cross(F, PALM), spot = (f, n, s) => add(add(add(WRIST, F, f), PALM, n), SIDE, s);
/** Presses the lump into a palm: half as long, flatter, a little wider at the knuckles. */
function press(p) {
  const d = add(p, WRIST, -1); let f = dot(d, F), n = dot(d, PALM), s = dot(d, SIDE); const k = smooth(f, .0, .2);
  if (f > .1) f = .1 + (f - .1) * .46; n = n * (1 - .33 * k); s = -.12 + (s + .12) * (1 + .06 * k); return spot(f, n, s);
}
/** One finger: its name, where it leaves the palm, how far it leans to the thumb's side, its lengths, half its width and half its depth, and which stretch of the picture each piece wears. */
const REST = [.42, .5, .4], THUMB_REST = [.25, .3];
const FINGERS = [
  ['Index', [.215, .0, .045], .09, [.205, .165, .135], .092, .096, ['moss', 'b', 'a']],
  ['Middle', [.235, .0, -.12], 0, [.225, .18, .145], .096, .1, ['c', 'e', 'b']],
  ['Ring', [.215, .0, -.28], -.1, [.195, .155, .13], .09, .094, ['d', 'moss', 'e']],
];
const THUMB = ['Thumb', [.03, .06, .06], unit(add(add(F.map(x => x * .62), SIDE, .72), PALM, .3)), [.2, .175], .1, .098, ['b', 'c']];
/** Plain and mossy stretches of the golem's own picture, in its pixels of 1024. */
const LOOK = { a: [435, 697, 491, 763], b: [264, 770, 320, 836], c: [622, 508, 678, 574], d: [550, 934, 606, 1000], e: [902, 279, 958, 345], moss: [622, 462, 678, 528] };
/** A piece of split stone from 0 to `len` along `f`: a rounded block with corners struck off it. */
function chunk(len, half, deep, tip, look) {
  const G = 4, pts = [], tri = [], id = new Map(), cuts = Array.from({ length: 12 }, () => { const n = unit([rnd() - .5, rnd() - .5, rnd() - .5]); return [n, .7 + rnd() * .17]; });
  const put = c => { const k = c.join(); if (!id.has(k)) { id.set(k, pts.length); let p = c.map(x => x / G * 2 - 1); const r = (p.reduce((a, x) => a + Math.abs(x) ** 6, 0)) ** (-1 / 6); p = p.map(x => x * r); for (const [n, d] of cuts) { const o = dot(p, n) - d * (Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2])) * .74; if (o > 0) p = add(p, n, -o); } pts.push(p); } return id.get(k); };
  for (let ax = 0; ax < 3; ax++) for (const side of [0, G]) for (let u = 0; u < G; u++) for (let v = 0; v < G; v++) { const q = (a, b) => { const c = [0, 0, 0]; c[ax] = side; c[(ax + 1) % 3] = a; c[(ax + 2) % 3] = b; return put(c); }, a = q(u, v), b = q(u + 1, v), c = q(u + 1, v + 1), d = q(u, v + 1); tri.push(...side ? [a, b, c, a, c, d] : [a, c, b, a, d, c]); }
  const [x0, y0, x1, y1] = LOOK[look], shift = rnd() * .25;
  return { tri, pts: pts.map(p => { const k = (p[0] + 1) / 2, thin = tip ? 1 - .32 * k * k : 1 - .07 * k, over = .034; return [-over + (len + 2 * over * (tip ? .6 : 1)) * k, p[1] * deep * thin, p[2] * half * thin]; }), // round it the picture goes there and back, so it has no seam
    uv: pts.map(p => { const turn = Math.abs(Math.atan2(p[2], -p[1])) / Math.PI; return [(x0 + (x1 - x0) * (shift + turn * .72)) / 1024, (y0 + (y1 - y0) * (.04 + (p[0] + 1) * .46)) / 1024]; }) };
}
const bones = [], pieces = [];
function digit([name, root, lean, lens, half, deep, looks]) {
  const thumb = Array.isArray(lean), dir = thumb ? lean : unit(add(F, SIDE, lean)), axis = thumb ? unit(cross(dir, unit(add(PALM, SIDE, -.55)))) : SIDE, rest = thumb ? THUMB_REST : REST, up = unit(add(PALM, dir, -dot(PALM, dir)));
  let p = spot(...root), turn = 0;
  lens.forEach((len, i) => {
    turn += rest[i]; const f = spin(dir, axis, turn), d = spin(up, axis, turn), s = cross(f, d), c = chunk(len, half * (1 - .05 * i), deep * (1 - .05 * i), i === lens.length - 1, looks[i]);
    bones.push({ name: name + (i + 1), parent: i ? name + i : 'Fist', at: p, axis }); pieces.push({ bone: name + (i + 1), tri: c.tri, uv: c.uv, pts: c.pts.map(q => add(add(add(p, f, q[0]), d, q[1]), s, q[2])) }); p = add(p, f, len);
  });
}
FINGERS.forEach(digit); digit(THUMB);

// ---- on to both arms ----
const count = P.length / 3, flip = p => [-p[0], p[1], p[2]];
const normals = (idx, pos) => { const sum = new Map(), key = i => pos(i).map(x => Math.round(x * 2e4)).join(); for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => pos(idx[i + k])), m = cross(add(b, a, -1), add(c, a, -1)); for (let k = 0; k < 3; k++) { const q = key(idx[i + k]); sum.set(q, add(sum.get(q) ?? [0, 0, 0], m)); } } return i => unit(sum.get(key(i))); };
/** The points of a piece of stone, each given once for every way the stone looks there: an edge sharper than 30 degrees stays an edge. */
function edges(tri, pts) {
  const face = [], on = pts.map(() => []), corner = [], f = [], remap = [], id = new Map(); for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => pts[tri[i + k]]); face.push(cross(add(b, a, -1), add(c, a, -1))); for (let k = 0; k < 3; k++) on[tri[i + k]].push(i / 3); }
  tri.forEach((p, i) => { const me = unit(face[i / 3 | 0]), near = on[p].filter(q => dot(unit(face[q]), me) > .87), m = unit(near.reduce((s, q) => add(s, face[q]), [0, 0, 0])), key = [p, ...m.map(x => Math.round(x * 50))].join(); if (!id.has(key)) { id.set(key, corner.length); corner.push(p); f.push(m); } remap.push(id.get(key)); });
  return { corner, f, remap };
}
const V = i => P.slice(i * 3, i * 3 + 3), pressed = new Set();
for (const s of ['R', 'L']) { const fist = joint(`${s}Fist`); for (let i = 0; i < count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (J[i * 4 + k] === fist) w += W[i * 4 + k]; if (w < .02) continue; const p = V(i), q = s === 'R' ? press(p) : flip(press(flip(p))); q.forEach((x, k) => P[i * 3 + k] = p[k] + (x - p[k]) * w); pressed.add(i); } }
{ const f = normals(I, V); for (const i of pressed) f(i).forEach((x, k) => N[i * 3 + k] = x); }
const nodes = new Map(j.nodes.map((x, i) => [x.name, i])), world = new Map();
{ const put = (i, m) => { const o = j.nodes[i], [x, y, z, w] = o.rotation ?? [0, 0, 0, 1], t = o.translation ?? [0, 0, 0], R = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]], r = m.r.map(a => [0, 1, 2].map(c => a[0] * R[0][c] + a[1] * R[1][c] + a[2] * R[2][c])), p = m.r.map((a, k) => dot(a, t) + m.t[k]); world.set(o.name, { r, t: p }); for (const c of o.children ?? []) put(c, { r, t: p }); }; put(0, { r: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: [0, 0, 0] }); }
const lift = j.nodes[0].translation[1], tuck = (r, v) => [0, 1, 2].map(c => r[0][c] * v[0] + r[1][c] * v[1] + r[2][c] * v[2]);
for (const s of ['R', 'L']) {
  const side = s === 'R' ? p => p : flip, { r } = world.get(`${s}Fist`);
  for (const o of bones) {
    // each hangs from its parent without a turn of its own, so its axis is the same all down the finger
    const at = side(o.at), up = world.get(s + o.parent), T = o.parent === 'Fist' ? up.t : up.t, i = j.nodes.push({ name: s + o.name, translation: tuck(r, add([at[0], at[1] + lift, at[2]], T, -1)) }) - 1; (j.nodes[nodes.get(s + o.parent)].children ??= []).push(i); nodes.set(s + o.name, i); world.set(s + o.name, { r, t: [at[0], at[1] + lift, at[2]] }); skin.joints.push(i);
    const t = tuck(r, at).map(x => -x); IBM.push(r[0][0], r[0][1], r[0][2], 0, r[1][0], r[1][1], r[1][2], 0, r[2][0], r[2][1], r[2][2], 0, ...t, 1);
  }
  for (const c of pieces) {
    const base = P.length / 3, tri = s === 'R' ? c.tri : c.tri.flatMap((_, i) => i % 3 ? [] : [c.tri[i], c.tri[i + 2], c.tri[i + 1]]), pts = c.pts.map(side), { corner, f, remap } = edges(tri, pts), k = skin.joints.indexOf(nodes.get(s + c.bone));
    corner.forEach((i, c0) => { const p = pts[i], m = f[c0]; P.push(...p); N.push(...m); TA.push(...unit(cross(Math.abs(m[1]) < .9 ? [0, 1, 0] : [1, 0, 0], m)), 1); UV.push(...c.uv[i]); J.push(k, 0, 0, 0); W.push(1, 0, 0, 0); }); I.push(...tri.map((_, i) => remap[i] + base));
  }
}

// ---- and back into the file, every list in its old place ----
const fresh = new Map(), set = (i, list) => { const a = j.accessors[i], A = TYPES[a.componentType], w = PARTS[a.type], d = A.from(list); a.count = d.length / w; delete a.byteOffset; if (a.min) for (const [k, f] of [['min', Math.min], ['max', Math.max]]) a[k] = Array.from({ length: w }, (_, c) => { let m = d[c]; for (let q = c; q < d.length; q += w) m = f(m, d[q]); return m; }); fresh.set(a.bufferView, { d: new Uint8Array(d.buffer), size: w * A.BYTES_PER_ELEMENT, index: i === body.indices }); };
for (const [k, l] of [['POSITION', P], ['NORMAL', N], ['TANGENT', TA], ['TEXCOORD_0', UV], ['JOINTS_0', J], ['WEIGHTS_0', W]]) set(at[k], l);
if (P.length / 3 > 65535 && j.accessors[body.indices].componentType === 5123) throw new Error('Too many points'); set(body.indices, I); set(skin.inverseBindMatrices, IBM);
const out = []; let end = 0, plain = 0; const put = d => { const o = end, gap = (4 - d.length % 4) % 4; out.push(d, Buffer.alloc(gap)); end += d.length + gap; return o; };
j.bufferViews.forEach((v, i) => {
  if (i === j.extras.moves.bufferViews) j.extras.moves.bytes = end;
  const e = v.extensions?.[EXT], f = fresh.get(i);
  if (f) {
    const n = f.d.length / f.size, target = v.target; for (const k of Object.keys(v)) delete v[k]; if (target) v.target = target;
    if (f.size % 4 && !f.index) throw new Error('Odd list'); v.byteLength = f.d.length;
    if (f.size > 16) { v.buffer = 0; v.byteOffset = put(f.d); return; }
    const mode = f.index ? 'TRIANGLES' : 'ATTRIBUTES', small = MeshoptEncoder.encodeGltfBuffer(f.d, n, f.size, mode, 0); v.buffer = 1; v.byteOffset = plain; plain += f.d.length + 3 & ~3; if (!f.index) v.byteStride = f.size; v.extensions = { [EXT]: { buffer: 0, byteOffset: put(small), byteLength: small.length, byteStride: f.size, count: n, mode } };
  } else if (e) { e.byteOffset = put(bin.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength)); v.byteOffset = plain; plain += v.byteLength + 3 & ~3; }
  else v.byteOffset = put(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
});
j.buffers[0].byteLength = end; j.buffers[1].byteLength = plain; let s = Buffer.from(JSON.stringify(j)); s = Buffer.concat([s, Buffer.alloc((4 - s.length % 4) % 4, 32)]);
const head = Buffer.alloc(20), next = Buffer.alloc(8); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + s.length + end, 8); head.writeUInt32LE(s.length, 12); head.write('JSON', 16); next.writeUInt32LE(end, 0); next.write('BIN\0', 4);
writeFileSync(to, Buffer.concat([head, s, next, ...out])); console.log(`${I.length / 3 | 0} triangles, ${28 + s.length + end} bytes`); for (const o of bones) if (!/[23]$/.test(o.name)) console.log(o.name, 'axis', o.axis.map(x => +x.toFixed(4)).join());
