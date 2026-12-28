// node scripts/pack-lance.mjs <lance texture sheet, 1024 x 1024>
// Builds the war lance of the relief knights with the pieces it breaks into, and the long spear of the griffin knights, and writes public/lance.glb. The shaft lies along z, the
// point ahead, the hand at the origin. Every surface is a piece of the sheet: ash, forged point, guard and butt cap, leather and splintered wood.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import * as T from 'three';

const { data: sheet, info } = await sharp(process.argv[2]).removeAlpha().raw().toBuffer({ resolveWithObject: true });
if (info.width !== 1024 || info.height !== 1024) throw Error('The places below are for the sheet at 1024 x 1024');
const SIZE = 1024, atlas = Buffer.alloc(SIZE * SIZE * 3, 70), mix = (a, b, t) => a + (b - a) * t, ease = t => (t = Math.min(1, Math.max(0, t)), t * t * (3 - 2 * t));
/** A colour from between the pixels of the sheet, or of any other picture. */
const from = (data, w, h) => (x, y) => { x = Math.min(w - 1.001, Math.max(0, x)); y = Math.min(h - 1.001, Math.max(0, y)); const i = x | 0, j = y | 0, u = x - i, v = y - j; return [0, 1, 2].map(c => mix(mix(data[(j * w + i) * 3 + c], data[(j * w + i + 1) * 3 + c], u), mix(data[((j + 1) * w + i) * 3 + c], data[((j + 1) * w + i + 1) * 3 + c], u), v)); };
/** Fills a rectangle of the atlas and gives the way from 0..1 across it to texture coordinates. Its edge is drawn a little beyond, so that nothing bleeds in from next door. */
function paint(x0, y0, w, h, color) {
  for (let y = -4; y < h + 4; y++) for (let x = -4; x < w + 4; x++) { const X = x0 + x, Y = y0 + y; if (X < 0 || Y < 0 || X >= SIZE || Y >= SIZE) continue; const c = color(Math.min(w - 1, Math.max(0, x)) / (w - 1), Math.min(h - 1, Math.max(0, y)) / (h - 1)); for (let k = 0; k < 3; k++) atlas[(Y * SIZE + X) * 3 + k] = Math.min(255, Math.max(0, c[k])); }
  return (u, v) => [(x0 + .5 + u * (w - 1)) / SIZE, (y0 + .5 + v * (h - 1)) / SIZE];
}
const raw = from(sheet, 1024, 1024), blend = (a, b, t) => a.map((v, k) => mix(v, b[k], t));
/** Goes round without a seam: the last part of it fades over into what lies before the start. */
const round = (f, over = .16) => (u, v) => { const x = u * (1 - over) + over, k = ease((u - 1 + over) / over); return k > 0 ? blend(f(x, v), f(x - 1 + over, v), k) : f(x, v); };
/** Boards of the sheet laid end to end along u, each one turned or shifted another way and faded into the next. */
const planks = (x0, y0, w, h, n, tone = [1, 1, 1]) => round2((u, v) => {
  const board = i => { const flip = i % 2, s = (u * n - i + .15) / 1.3, t = (v + i * .37) % 1; return raw(x0 + (flip ? 1 - s : s) * w, y0 + (i % 3 === 1 ? 1 - t : t) * h); };
  const i = Math.min(n - 1, Math.floor(u * n)), f = u * n - i; let c = board(i); if (f > .85 && i < n - 1) c = blend(c, board(i + 1), ease((f - .85) / .3)); if (f < .15 && i) c = blend(board(i - 1), c, ease((f + .15) / .3)); return c.map((q, k) => q * tone[k]);
});
/** The same as round, across v, and also where a shifted board meets its own other edge. */
const round2 = f => (u, v) => { const o = .08; let c = f(u, v); if (v > 1 - o) c = blend(c, f(u, Math.max(0, v - 1 + o) * .5), ease((v - 1 + o) / o) * .5); if (v < o) c = blend(c, f(u, 1 - (o - v) * .5), ease((o - v) / o) * .5); return c; };
/** A thing that stands before the pale ground of the sheet: the ground takes the colour of the nearest metal. */
function cutout(x0, y0, w, h, hole = () => false) {
  const px = Buffer.alloc(w * h * 3), own = new Uint8Array(w * h).fill(1), pale = i => Math.min(px[i * 3], px[i * 3 + 2]); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) px[(y * w + x) * 3 + k] = sheet[((y0 + y) * 1024 + x0 + x) * 3 + k];
  // the ground is what is pale all the way in from the edge, and the white in the rivet holes
  const todo = []; for (let i = 0; i < w * h; i++) if (pale(i) > 214 && (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1 || hole(i % w, i / w | 0) && pale(i) > 215)) { own[i] = 0; todo.push(i); }
  while (todo.length) { const i = todo.pop(), x = i % w; for (const n of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (n >= 0 && n < w * h && own[n] && pale(n) > 226) { own[n] = 0; todo.push(n); } }
  // the soft rim is half ground, half metal
  const rim = own.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h && !own[Y * w + X]) rim[y * w + x] = 0; }
  const out = Buffer.from(px); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!rim[y * w + x]) { let best = 1e9, at = 0; for (let b = -26; b <= 26; b++) for (let a = -40; a <= 40; a++) { const X = x + a, Y = y + b, d = a * a + b * b; if (d < best && X >= 0 && Y >= 0 && X < w && Y < h && rim[Y * w + X]) { best = d; at = Y * w + X; } } for (let k = 0; k < 3; k++) out[(y * w + x) * 3 + k] = px[at * 3 + k]; }
  return (g => (u, v) => g(u * (w - 1), v * (h - 1)))(from(out, w, h));
}
/** Oiled by years of use: deeper than the sheet, and the grain strong enough to be seen from the saddle beside. */
const grain = f => (u, v) => { const c = f(u, v), g = (c[0] * .5 + c[1] * .4 + c[2] * .1 - 176) * 1.0; return [138 + g * 1.75, 97 + g * 1.5, 58 + g * 1.15]; };
const lift = (f, k) => (u, v) => f(u, v).map(c => 255 * (c / 255) ** k);
const ASH = paint(6, 6, 1012, 200, grain(planks(14, 73, 228, 202, 5))), TORN = paint(6, 218, 500, 120, planks(782, 74, 228, 50, 2, [1.25, 1.2, 1.1])),
  WRAP = paint(6, 350, 300, 250, round((u, v) => raw(13 + u * 230, 559 + v * 198))), STUDS = paint(318, 350, 380, 190, (u, v) => raw(543.5 + ((u * 2) % 1) * 191.3, 562 + v * 190)),
  GUARD = paint(518, 552, 400, 400, lift(cutout(544, 321, 192, 192, (x, y) => Math.abs(Math.hypot(x - 96, y - 96) - 80) < 6), .82)), POINT = paint(6, 612, 130, 400, lift(cutout(95, 319, 66, 196), .78)), CAP = paint(150, 612, 180, 400, lift(cutout(857, 568, 85, 182), .8)),
  /** cord, seen from the front only: the back is the same the other way round */ CORD = paint(342, 612, 160, 390, (u, v) => raw(357 + (u < .5 ? u * 2 : 2 - u * 2) * 55, 584 + v * 142)),
  IRON = paint(518, 218, 300, 60, round((u, v) => raw(816 + u * 60, 398 + v * 46).map(c => 255 * (c / 255) ** .8)));

const V = (x, y, z) => new T.Vector3(x, y, z);
class Piece {
  pos = []; nor = []; uv = []; idx = [];
  /** Smooth where rows and columns meet; `closed` when the last column lies on the first. at: the place for u, v from 0 to 1; map: its texture coordinates. */
  sheet(cols, rows, at, map, closed = true, flat = false) {
    const g = new T.BufferGeometry(), p = [], t = [], tri = [], n = cols + 1; for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { p.push(...at(i / cols, j / rows).toArray()); t.push(...map(i / cols, j / rows)); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * n + i; for (const f of [[a, a + 1, a + n], [a + 1, a + n + 1, a + n]]) { const [A, B, C] = f.map(q => V(...p.slice(q * 3, q * 3 + 3))); if (B.sub(A).cross(C.sub(A)).length() > 1e-9) tri.push(...f); } }
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(t, 2)); g.setIndex(tri); const G = flat ? g.toNonIndexed() : g; G.computeVertexNormals();
    if (closed && !flat) for (let j = 0; j <= rows; j++) { const N = G.attributes.normal, a = j * n, b = a + cols, s = V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, s.x, s.y, s.z); N.setXYZ(b, s.x, s.y, s.z); }
    return this.add(G);
  }
  add(g) { const o = this.last = this.pos.length / 3; this.pos.push(...g.attributes.position.array); this.nor.push(...g.attributes.normal.array); this.uv.push(...g.attributes.uv.array); const n = g.attributes.position.count; this.idx.push(...(g.index ? g.index.array : Array.from({ length: n }, (_, i) => i)).map?.(i => i + o) ?? []); return this; }
  /** Turned on a lathe: [z, radius] from the butt on. */
  turned(line, map, cols = 10, flat = false) { return this.sheet(cols, line.length - 1, (u, v) => { const [z, r] = line[Math.round(v * (line.length - 1))], a = u * Math.PI * 2; return V(Math.cos(a) * r, Math.sin(a) * r, z); }, (u, v) => map(u, v, line[Math.round(v * (line.length - 1))]), true, flat); }
  /** The last thing turned, laid across the shaft at z, to one side or the other. */
  tilt(s, z) { for (let i = this.last * 3; i < this.pos.length; i += 3) for (const a of [this.pos, this.nor]) { const [x, y, d] = a.slice(i, i + 3); a[i] = s * d + (a === this.pos ? s * .012 : 0); a[i + 1] = y; a[i + 2] = -s * x + (a === this.pos ? z + Math.max(0, d) * .35 : 0); } return this; }
  shift(z) { for (let i = 2; i < this.pos.length; i += 3) this.pos[i] += z; return this; }
}
/** The shaft from the guard to the socket: thickest just ahead of the hand. */
const TIP = 2.66, NECK = 2.38, thick = z => z < .14 ? .035 : mix(.036, .0175, ((z - .14) / (NECK - .14)) ** .85);
const wood = (u, v, [z]) => ASH((z + .5) / 2.96, u), steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(a, b, i / n); return [z, thick(z)]; });
/** Behind the hand: butt cap, tail, studded collar, wrapped grip; then the guard. */
function hilt(k) {
  // the cap has eight faces, and both sides of it show the picture
  k.turned([[-.62, .001], [-.505, .037], [-.465, .0235], [-.435, .0225], [-.434, .029], [-.415, .029], [-.414, .02]], (u, v, [z, r]) => CAP(.5 + Math.cos(u * Math.PI * 2) * r / .078, (-.415 - z) / .205), 8, true);
  k.turned([[-.42, .0225], [-.33, .0265], [-.24, .0315]], wood);
  k.turned([[-.252, .030], [-.25, .0375], [-.158, .0375], [-.156, .028]], (u, v, [z]) => STUDS(u, (z + .252) / .096));
  k.turned([[-.158, .028], [-.12, .0225], [-.02, .0205], [.08, .0225], [.12, .031], [.134, .042]], (u, v, [z]) => WRAP(u, (z + .158) / .292));
  // the guard: a shallow cone with twelve ribs and a rolled rim, dark on the side of the hand
  const plate = back => { const R = [[.03, .155], [.036, .152], [.052, .141], [.072, .126], [.092, .112], [.104, .104], [.112, .103], [.115, .097]]; k.sheet(24, R.length - 1, (u, v) => { const j = Math.round(v * (R.length - 1)), i = Math.round(u * 24), [r, z] = R[back ? j : R.length - 1 - j], a = u * Math.PI * 2, rib = i % 2 === 0 && r > .04 && r < .1 ? .0035 : 0; return V(Math.cos(a) * r, Math.sin(a) * r, z + rib - (back ? .004 : 0)); }, (u, v) => { const j = Math.round(v * (R.length - 1)), [r] = R[back ? j : R.length - 1 - j], a = u * Math.PI * 2, q = r / .115 * .485; return GUARD(.5 + Math.cos(a) * q, .5 - Math.sin(a) * q); }); }; plate(false); plate(true);
  return k.turned([[.13, .037], [.131, .0415], [.158, .0415], [.17, .0375], [.171, .034]], (u, v) => IRON(u, v));
}
/** The forged point: a socket that the shaft goes into, a blade with a ridge, and two iron straps back along the shaft, held by a ring. */
function point(k, tip = TIP, L = .3, thick_ = thick) {
  const z0 = tip - L, half = v => { const w = [[0, .0165], [.3, .0165], [.4, .019], [.62, .0385], [.66, .0385], [.8, .029], [.92, .0145], [1, .0005]]; for (let i = 1; i < w.length; i++) if (v <= w[i][0]) return mix(w[i - 1][1], w[i][1], (v - w[i - 1][0]) / (w[i][0] - w[i - 1][0])); return 0; };
  const deep = v => v < .3 ? .0195 : v < .62 ? mix(.0195, .012, (v - .3) / .32) : mix(.012, .0004, (v - .62) / .38), at = [0, .15, .3, .4, .5, .62, .66, .73, .8, .92, 1];
  k.sheet(8, at.length - 1, (u, w) => { const v = at[Math.round(w * (at.length - 1))], a = u * Math.PI * 2, sharp = ease((v - .3) / .32), c = Math.cos(a), s = Math.sin(a), q = 1 / (Math.abs(c) + Math.abs(s)), h = half(v) * (v < .3 ? 1.18 : mix(1.18, 1, sharp)); return V(mix(c, c * q, sharp) * h, mix(s, s * q, sharp) * deep(v), z0 + v * L); },
    (u, w) => { const v = at[Math.round(w * (at.length - 1))], a = u * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), sharp = ease((v - .3) / .32), q = mix(1, 1 / (Math.abs(c) + Math.abs(s)), sharp); return POINT(.5 + c * q * half(v) / .0385 * .44, 1 - v * .985); });
  k.turned([[z0 - .004, .017], [z0 - .003, .0225], [z0 + .016, .0225], [z0 + .017, .019]], (u, v) => IRON(u, v)); const ring = z0 - .235; k.turned([[ring, .018], [ring + .001, .0238], [ring + .02, .0238], [ring + .021, .018]], (u, v) => IRON(u, v));
  for (const s of [1, -1]) k.sheet(3, 3, (u, v) => { const z = mix(ring + .01, z0 + .008, v), a = (.5 - u) * 1.1, r = thick_(z) + (u === 0 || u === 1 ? -.001 : .0035); return V(Math.sin(a) * r * s, Math.cos(a) * r * s, z); }, (u, v) => IRON(u * .25 + (s > 0 ? 0 : .5), v), false);
  return k;
}
/** Where it broke: long slivers of torn ash round a hollow, from z on in the direction d. */
function torn(k, z, r, d, seed) {
  let n = seed; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + rnd() * .5, out = i < 7 ? r * .72 : r * .15, l = (.07 + .23 * rnd() ** 1.6) * (i === 3 ? 1.35 : 1), w = r * (.42 + .25 * rnd()), lean = (rnd() - .35) * .12, X = Math.cos(a) * out, Y = Math.sin(a) * out, u0 = rnd() * .5;
    k.sheet(4, 3, (u, v) => { const t = d > 0 ? v : 1 - v, q = u * Math.PI * 2 + a, wide = w * (1 - t) ** .8 * (t < .2 ? 1 : .92); return V(X * (1 + t * lean * 8) + Math.cos(q) * wide, Y * (1 + t * lean * 8) + Math.sin(q) * wide * .6, z + d * (t * l - .03 * (1 - t))); }, (u, v) => TORN(u0 + v * .5, u)); }
  return k;
}
/** As long as a pike and no guard on it, for it runs back and forth through the hand: from .5 m behind the origin to 1.75 m ahead. Cord where it is carried, leather further on, and two lugs that keep it from going in too deep. */
function spear(k) {
  const END = 2.94, L = .32, slim = z => z < 0 ? mix(.0215, .019, -z / .9) : mix(.0215, .0168, (z / (END - L)) ** 1.2), ash = (u, v, [z]) => ASH((z + .96) / 3.7, u), band = (z, r) => k.turned([[z - .011, r - .003], [z - .01, r + .003], [z + .01, r + .003], [z + .011, r - .003]], (u, v) => IRON(u, v), 8);
  k.turned([[-.99, .001], [-.93, .0265], [-.905, .019], [-.875, .0185], [-.874, .0235], [-.86, .0235], [-.859, .017]], (u, v, [z, r]) => CAP(.5 + Math.cos(u * Math.PI * 2) * r / .06, (-.86 - z) / .13), 8, true);
  k.turned(Array.from({ length: 19 }, (_, i) => { const z = mix(-.87, END - L + .01, i / 18); return [z, slim(z)]; }), ash, 9);
  const wrap = (a, b, map) => { const at = [a, a + .008, (a + b) / 2, b - .008, b]; k.turned(at.map((z, i) => [z, slim(z) + (i % 4 ? .0032 : -.001)]), (u, v, [z]) => map(u, (z - a) / (b - a)), 9); };
  wrap(-.22, .22, (u, v) => CORD(u, v)); wrap(.95, 1.25, (u, v) => WRAP(u, v)); band(.94, slim(.94)); band(1.26, slim(1.26)); wrap(2.27, 2.36, (u, v) => STUDS(u, v));
  for (const s of [1, -1]) k.turned([[0, .0105], [.03, .0085], [.055, .0095], [.066, .001]], (u, v) => IRON(u * .3, v), 6).tilt(s, END - L + .045);
  return point(k, END, L, slim);
}
const parts = {
  longSpear: spear(new Piece()),
  lance: point(hilt(new Piece()).turned(steps(.13, NECK, 14), wood)),
  /** The end that stays in the hand, */
  lanceButt: torn(hilt(new Piece()).turned(steps(.13, .5, 3), wood), .5, thick(.5), 1, 11),
  /** the one that flies off, from its point back, */
  lanceHead: torn(point(new Piece()).turned(steps(TIP - 1.24, NECK, 6), wood), TIP - 1.24, thick(TIP - 1.24), -1, 5).shift(-TIP),
  /** and a chip, one long: torn at both ends. */
  lanceChip: new Piece().sheet(5, 5, (u, v) => { const a = u * Math.PI * 2, w = [.002, .02, .034, .03, .014, .001][Math.round(v * 5)]; return V(Math.cos(a) * w + (v - .5) ** 2 * .05, Math.sin(a) * w * .55, v - .5); }, (u, v) => TORN(v, u)),
};

const image = await sharp(atlas, { raw: { width: SIZE, height: SIZE, channels: 3 } }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
if (process.argv[3]) writeFileSync(process.argv[3], image);
const chunks = [], out = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], bufferViews: [], accessors: [], images: [{ bufferView: 0, mimeType: 'image/jpeg' }], textures: [{ source: 0 }], materials: [{ name: 'lance', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: .7 } }] }; let size = 0;
const view = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = Buffer.alloc(-b.length & 3); chunks.push(b, pad); out.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: b.length }); size += b.length + pad.length; return out.bufferViews.length - 1; };
const accessor = (a, n, more) => out.accessors.push({ bufferView: view(a), componentType: a instanceof Float32Array ? 5126 : 5123, count: a.length / n, type: n === 1 ? 'SCALAR' : 'VEC' + n, ...more }) - 1;
view(image);
for (const [name, k] of Object.entries(parts)) {
  const box = new T.Box3().setFromArray(k.pos); out.meshes.push({ primitives: [{ material: 0, attributes: { POSITION: accessor(Float32Array.from(k.pos), 3, { min: box.min.toArray(), max: box.max.toArray() }), NORMAL: accessor(Float32Array.from(k.nor), 3), TEXCOORD_0: accessor(Float32Array.from(k.uv), 2) }, indices: accessor(Uint16Array.from(k.idx), 1) }] });
  out.scenes[0].nodes.push(out.nodes.push({ name: 'person_' + name, mesh: out.meshes.length - 1 }) - 1); console.log(name, k.idx.length / 3, 'triangles', box.min.toArray().map(v => v.toFixed(3)).join(), box.max.toArray().map(v => v.toFixed(3)).join());
}
out.buffers = [{ byteLength: size }];
const json = Buffer.from(JSON.stringify(out)), pad = Buffer.alloc(-json.length & 3, 32), head = Buffer.alloc(20), bin = Buffer.alloc(8), dest = 'public/lance.glb';
head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + pad.length + size, 8); head.writeUInt32LE(json.length + pad.length, 12); head.write('JSON', 16); bin.writeUInt32LE(size); bin.write('BIN\0', 4);
writeFileSync(dest, Buffer.concat([head, json, pad, bin, ...chunks])); execFileSync(process.execPath, ['scripts/pack-models.mjs', dest], { stdio: 'inherit' });
