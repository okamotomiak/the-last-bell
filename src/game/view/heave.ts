// Turf that is heaved up from below: the ridge over a sapper's gallery, the sods that roll off it, the blades that still stand on it and the crack that runs
// ahead. It is all one mesh in the ground's own material, so the grass or snow of the yard runs up onto it without a seam, and bare earth shows where it tore.
import * as T from 'three';
import { hash } from '../../sim/math.ts';
import type { V3 } from '../../sim/model.ts';
import { Batch, pen } from './batch.ts';
import { torn } from './earth.ts';
import { fx, S } from './material.ts';

/** What the yard's ground is made of: its material (see torn()), its colour at a spot, and whether grass grows on it. */
export interface Turf { mat: T.Material; tone: (p: V3) => T.Color; grows: boolean }
/** The soil's own look for as long as no yard has told. */
export function turfOf(finish?: (m: T.MeshStandardMaterial) => void) {
  const m = fx.clone(); m.onBeforeCompile = fx.onBeforeCompile; m.customProgramCacheKey = fx.customProgramCacheKey; m.flatShading = false; m.shadowSide = T.FrontSide /* an open skin has no far side to throw a shadow */; finish?.(m); return torn(m);
}
const VERTS = 30000, BARE = new T.Color('#a08962'), C = new T.Color(), FRESH = new T.Color('#67752f'), STRAW = new T.Color('#a3924f'), A = new T.Vector3(), B = new T.Vector3(), E = new T.Euler(), Q = new T.Quaternion();
/** How torn a strip of the ridge is, by how far out it lies: bare along the top, whole turf at the foot. */
const TORN = (u: number) => 1.02 - 1.02 * Math.min(1, Math.abs(u) * 1.06) ** .8;
/** Smooth noise, 0 to 1. */
const vn = (x: number, z: number, s: number) => { const i = Math.floor(x), j = Math.floor(z), k = i * 57 + j * 131; let u = x - i, v = z - j; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); const p = hash(k, s), q = hash(k + 131, s), a = p + (hash(k + 57, s) - p) * u; return a + (q + (hash(k + 188, s) - q) * u - a) * v; };
/** Between b and c, on a smooth curve that also heeds the points before and after. */
const curve = (a: number, b: number, c: number, d: number, t: number) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

export class Heave {
  private geo = new T.BufferGeometry(); private batch: Batch; private own = turfOf(); private n = 0; private m = 0; private pos: Float32Array; private nor: Float32Array; private col: Float32Array; private surf: Float32Array; private bare: Float32Array; private tri: Uint32Array;
  private line = new Float64Array(64); private tones = new Map<number, readonly [number, number, number]>(); private land?: Turf;
  private most: number;
  constructor(most = VERTS) {
    this.most = most; this.pos = new Float32Array(most * 3); this.nor = new Float32Array(most * 3); this.col = new Float32Array(most * 3); this.surf = new Float32Array(most * 4); this.bare = new Float32Array(most); this.tri = new Uint32Array(most * 6);
    for (const [name, a, size] of [['position', this.pos, 3], ['normal', this.nor, 3], ['aCol', this.col, 3], ['aS', this.surf, 4], ['aTorn', this.bare, 1], ['aOff', new Float32Array(this.most * 3), 3]] as const) this.geo.setAttribute(name, new T.BufferAttribute(a, size).setUsage(T.DynamicDrawUsage));
    this.geo.setIndex(new T.BufferAttribute(this.tri, 1).setUsage(T.DynamicDrawUsage)); this.batch = new Batch(this.geo, { cap: 1, mat: this.own });
  }
  get mesh() { return this.batch.mesh; }
  /** The yard is built anew now and then. True if it is another one than before, when everything has to be drawn again. */
  on(land: Turf | undefined) { if (land === this.land) return false; this.land = land; this.tones.clear(); this.mesh.material = land?.mat ?? this.own; return true; }
  begin() { this.n = this.m = 0; if (this.tones.size > 4000) this.tones.clear(); }
  private tone(x: number, z: number) {
    const i = Math.round(x * 5), j = Math.round(z * 5), k = i * 65536 + j; let c = this.tones.get(k); if (!c) { const t = this.land?.tone([i / 5, 0, j / 5]) ?? BARE; this.tones.set(k, c = [t.r, t.g, t.b]); } return c;
  }
  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: readonly number[], bare: number, surf: number = S.ground, sway = 0) {
    const n = this.n++, i = n * 3; this.pos[i] = x; this.pos[i + 1] = y; this.pos[i + 2] = z; this.nor[i] = nx; this.nor[i + 1] = ny; this.nor[i + 2] = nz; this.col[i] = c[0]; this.col[i + 1] = c[1]; this.col[i + 2] = c[2];
    this.surf[n * 4] = surf; this.surf[n * 4 + 1] = 1; this.surf[n * 4 + 2] = 0; this.surf[n * 4 + 3] = sway; this.bare[n] = bare; return n;
  }
  private face(a: number, b: number, c: number) { this.tri[this.m++] = a; this.tri[this.m++] = b; this.tri[this.m++] = c; }
  /** A skin over rows of points, each row running across the ridge from one foot to the other. Twice as fine as the rows, and lumpy. */
  ridge(rows: V3[][], key: number) {
    const wide = rows[0].length, W = wide * 2 - 1, L = rows.length * 2 - 1, first = this.n; if (this.n + W * L > this.most) return;
    // along the middle of each gap between two rows first, then across
    const last = rows.length - 1, line = this.line, p = [0, 0, 0];
    for (let i = 0; i < L; i++) { const r = i >> 1, b = rows[r]; if (i & 1) { const a = rows[Math.max(0, r - 1)], c = rows[r + 1], d = rows[Math.min(last, r + 2)]; for (let j = 0; j < wide; j++) for (let k = 0; k < 3; k++) line[j * 3 + k] = curve(a[j][k], b[j][k], c[j][k], d[j][k], .5); } else for (let j = 0; j < wide; j++) for (let k = 0; k < 3; k++) line[j * 3 + k] = b[j][k];
     for (let j = 0; j < W; j++) { const c = (j >> 1) * 3; for (let k = 0; k < 3; k++) p[k] = j & 1 ? curve(line[Math.max(0, c - 3) + k], line[c + k], line[c + 3 + k], line[Math.min(wide * 3 - 3, c + 6) + k], .5) : line[c + k];
      const foot = Math.min(line[1], line[wide * 3 - 2]), up = Math.max(0, p[1] - foot), side = j / (W - 1) * 2 - 1, [x, , z] = p;
      // broken lumps, most of them along the top, where it also gapes. They are where they are, so that nothing crawls while it grows
      const lump = up < .002 ? 0 : .6 * (vn(x * 7, z * 7, 61) - .5) + .4 * (vn(x * 16, z * 16, 62) - .5), gape = Math.max(0, 1 - Math.abs(side + .3 * (vn(x * 3, z * 3, 63) - .5)) / .2);
      p[1] += Math.min(up, .2) * (lump * (1.05 - .5 * Math.abs(side)) - .42 * gape * vn(x * 4, z * 4, 64));
      this.vertex(x, p[1], z, 0, 1, 0, this.tone(x, z), TORN(side) + .25 * gape + .1 * (hash(key + (i >> 3), 65) - .5));
    } }
    const P = this.pos, N = this.nor;
    for (let i = 0; i < L; i++) for (let j = 0; j < W; j++) { const o = first + i * W, n = (o + j) * 3, e = (o + Math.min(W - 1, j + 1)) * 3, w = (o + Math.max(0, j - 1)) * 3, f = (first + Math.min(L - 1, i + 1) * W + j) * 3, b = (first + Math.max(0, i - 1) * W + j) * 3;
      const ax = P[e] - P[w], ay = P[e + 1] - P[w + 1], az = P[e + 2] - P[w + 2], bx = P[f] - P[b], by = P[f + 1] - P[b + 1], bz = P[f + 2] - P[b + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const long = (Math.hypot(x, y, z) || 1) * (y < 0 ? -1 : 1); x /= long; y /= long; z /= long; N[n] = x; N[n + 1] = y || 1; N[n + 2] = z; }
    const down = (a: number, b: number, c: number) => { const p = this.pos, up = (p[b * 3 + 2] - p[a * 3 + 2]) * (p[c * 3] - p[a * 3]) - (p[b * 3] - p[a * 3]) * (p[c * 3 + 2] - p[a * 3 + 2]); if (up >= 0) this.face(a, b, c); else this.face(a, c, b); };
    for (let i = 0; i + 1 < L; i++) for (let j = 0; j + 1 < W; j++) { const a = first + i * W + j, b = a + 1, c = a + W, d = c + 1; if ((i + j) % 2) { down(a, b, c); down(b, d, c); } else { down(a, b, d); down(a, d, c); } }
    // grass still stands where the turf rode up whole
    for (let i = 1; i + 1 < L; i++) for (const j of [1, 2, 3, W - 4, W - 3, W - 2]) { const n = first + i * W + j, k = key + i * 13 + j; if (hash(k, 66) < .5) this.tuft(this.pos[n * 3], this.pos[n * 3 + 1] - .01, this.pos[n * 3 + 2], .05 + .07 * hash(k, 67), k); }
  }
  /** A few blades of grass. On dry ground there are fewer, and they are straw. */
  tuft(x: number, y: number, z: number, high: number, key: number, count = 5) {
    if (!this.land?.grows) return; const c = this.tone(x, z), lush = Math.max(0, Math.min(1, (c[1] - c[0]) * 9 + .55)); if (hash(key, 68) > .25 + .75 * lush) return;
    for (let i = 0; i < count; i++) { if (this.n + 6 > this.most) return; const a = hash(key + i, 69) * 6.283, h = high * (.6 + .7 * hash(key + i, 70)), o = .025 * hash(key + i, 71), lean = h * (.25 + .6 * hash(key + i, 72)), dx = Math.sin(a), dz = Math.cos(a), w = .0045, bx = x + dx * o, bz = z + dz * o;
      C.copy(FRESH).lerp(STRAW, (1 - lush) * .8 + .3 * hash(key + i, 73)).multiplyScalar(.65 + .4 * hash(key + i, 74)); const low = [C.r * .55, C.g * .55, C.b * .5], top = [C.r, C.g, C.b];
      const s = [this.vertex(bx - dz * w, y, bz + dx * w, 0, 1, 0, low, 0, S.grass), this.vertex(bx + dz * w, y, bz - dx * w, 0, 1, 0, low, 0, S.grass), this.vertex(bx + dx * lean * .4 - dz * w * .8, y + h * .62, bz + dz * lean * .4 + dx * w * .8, 0, 1, 0, top, 0, S.grass, .02), this.vertex(bx + dx * lean * .4 + dz * w * .8, y + h * .62, bz + dz * lean * .4 - dx * w * .8, 0, 1, 0, top, 0, S.grass, .02), this.vertex(bx + dx * lean, y + h, bz + dz * lean, 0, 1, 0, top, 0, S.grass, .05)];
      for (const [p, q, r] of [[0, 1, 2], [1, 3, 2], [2, 3, 4]]) { this.face(s[p], s[q], s[r]); this.face(s[p], s[r], s[q]); } }
  }
  /** A piece of turf w across to either side, torn out with the earth it grew in and tipped. */
  sod(x: number, y: number, z: number, w: number, yaw: number, tip: number, key: number) {
    const N = 9; if (w < .015 || this.n + N * 3 + 2 > this.most) return; Q.setFromEuler(E.set(.35 * (hash(key, 75) - .5), yaw, tip, 'YXZ')); const c = this.tone(x, z), deep = w * (.5 + .25 * hash(key, 76));
    const put = (px: number, py: number, pz: number, nx: number, ny: number, nz: number, bare: number) => { A.set(px, py, pz).applyQuaternion(Q); B.set(nx, ny, nz).normalize().applyQuaternion(Q); return this.vertex(x + A.x, y + A.y, z + A.z, B.x, B.y, B.z, c, bare); };
    const rim = (i: number) => { const a = i / N * 6.283, r = w * (.72 + .5 * hash(key + i % N, 77)); return [Math.sin(a) * r, .05 * w * (hash(key + i % N, 78) - .8), Math.cos(a) * r, Math.sin(a), Math.cos(a)]; };
    const top = put(0, .1 * w, 0, 0, 1, 0, -1), first = this.n; for (let i = 0; i < N; i++) { const [a, b, d, sx, sz] = rim(i); put(a, b, d, sx * .35, 1, sz * .35, -.2); } for (let i = 0; i < N; i++) { const [a, b, d, sx, sz] = rim(i); put(a, b, d, sx, .25, sz, 1.4); } for (let i = 0; i < N; i++) { const [a, , d, sx, sz] = rim(i), k = .5 + .35 * hash(key + i, 79); put(a * k, -deep * (.7 + .5 * hash(key + i, 80)), d * k, sx, -.6, sz, 1.6); }
    const under = put(0, -deep, 0, 0, -1, 0, 1.6);
    for (let i = 0; i < N; i++) { const k = (i + 1) % N; this.face(top, first + i, first + k); this.face(first + N + i, first + 2 * N + i, first + N + k); this.face(first + N + k, first + 2 * N + i, first + 2 * N + k); this.face(under, first + 2 * N + k, first + 2 * N + i); }
    if (Math.abs(tip) < 1) for (let i = 0; i < 4; i++) { const a = hash(key + i, 81) * 6.283, o = w * .55 * hash(key + i, 82); A.set(Math.sin(a) * o, .04 * w, Math.cos(a) * o).applyQuaternion(Q); this.tuft(x + A.x, y + A.y, z + A.z, .05 + .05 * hash(key + i, 83), key + i * 7, 4); }
  }
  /** A plate of the top crust with this outline, thick metres deep, moved by `at`. `near` says how bare it is at a spot. */
  slab(rim: readonly (readonly [number, number])[], y: number, thick: number, at: T.Matrix4, near: (x: number, z: number) => number, key: number) {
    const N = rim.length; if (this.n + N * 3 + 2 > this.most) return; let mx = 0, mz = 0; for (const [x, z] of rim) { mx += x / N; mz += z / N; }
    const put = (x: number, h: number, z: number, nx: number, ny: number, nz: number, bare: number) => { A.set(x, y + h, z).applyMatrix4(at); B.set(nx, ny, nz).transformDirection(at); return this.vertex(A.x, A.y, A.z, B.x, B.y, B.z, this.tone(x, z), bare); };
    const top = put(mx, .1 * thick, mz, 0, 1, 0, near(mx, mz)), first = this.n;
    for (const [x, z] of rim) { const o = Math.hypot(x - mx, z - mz) || 1; put(x, 0, z, .3 * (x - mx) / o, 1, .3 * (z - mz) / o, near(x, z)); }
    for (const [x, z] of rim) { const o = Math.hypot(x - mx, z - mz) || 1; put(x, 0, z, (x - mx) / o, .2, (z - mz) / o, 1.5); }
    rim.forEach(([x, z], i) => { const o = Math.hypot(x - mx, z - mz) || 1, k = .7 + .25 * hash(key + i, 86); put(mx + (x - mx) * k, -thick * (.7 + .5 * hash(key + i, 87)), mz + (z - mz) * k, (x - mx) / o, -.5, (z - mz) / o, 1.6); });
    const under = put(mx, -thick, mz, 0, -1, 0, 1.6);
    for (let i = 0; i < N; i++) { const k = (i + 1) % N; this.face(top, first + i, first + k); this.face(first + N + i, first + 2 * N + i, first + N + k); this.face(first + N + k, first + 2 * N + i, first + 2 * N + k); this.face(under, first + 2 * N + k, first + 2 * N + i); }
  }
  /** The ground gaping along these points, each so many metres wide to either side. Between them it runs crooked, now narrow and now wide. */
  rift(points: readonly V3[], wide: readonly number[]) {
    const K = 5, L = (points.length - 1) * K + 1, first = this.n; if (points.length < 2 || this.n + L * 2 > this.most) return;
    const at = (i: number, k: number) => points[Math.max(0, Math.min(points.length - 1, i))][k], on = (q: number, k: number) => { const i = Math.floor(q / K), u = (q - i * K) / K; return curve(at(i - 1, k), at(i, k), at(i + 1, k), at(i + 2, k), u); };
    for (let q = 0; q < L; q++) { const i = Math.min(points.length - 2, Math.floor(q / K)), u = q / K - i, w = wide[i] + (wide[i + 1] - wide[i]) * u, x = on(q, 0), y = on(q, 1), z = on(q, 2), dx = on(Math.min(L - 1, q + 1), 0) - on(Math.max(0, q - 1), 0), dz = on(Math.min(L - 1, q + 1), 2) - on(Math.max(0, q - 1), 2), long = Math.hypot(dx, dz) || 1, n = Math.round(x * 200) * 7 + Math.round(z * 200), c = this.tone(x, z);
      for (const s of [-1, 1]) { const o = w * (s * (.25 + .95 * hash(n + s, 84)) + .9 * (hash(n, 85) - .5)); this.vertex(x - dz / long * o, y, z + dx / long * o, 0, 1, 0, c, 3); } }
    for (let i = 0; i + 1 < L; i++) { const a = first + i * 2; this.face(a, a + 2, a + 1); this.face(a + 1, a + 2, a + 3); this.face(a, a + 1, a + 2); this.face(a + 1, a + 3, a + 2); }
  }
  end() {
    this.batch.begin(); if (!this.m) return this.batch.end(); pen.reset(); this.batch.put(new T.Matrix4()); this.batch.end();
    for (const [name, a] of Object.entries(this.geo.attributes) as [string, T.BufferAttribute][]) if (name !== 'aOff' && !(a instanceof T.InstancedBufferAttribute)) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
    const index = this.geo.index!; index.clearUpdateRanges(); index.addUpdateRange(0, this.m); index.needsUpdate = true; this.geo.setDrawRange(0, this.m);
  }
  dispose() { this.batch.dispose(); this.own.dispose(); }
}
