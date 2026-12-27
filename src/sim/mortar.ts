// What holds a wall of cut stones up. Every stone is stiff, and it rests on its neighbours through mortar at a handful of
// points. A point pushes back as hard as it must, but the mortar in it can only be pulled or sheared so much. Once it has
// cracked the stones still bear on each other there and rub, and no longer hold together. Solved a little every tick, so
// cracks run through a wall over several of them.
import { taper, type Ashlar } from './ashlar.ts';
import type { V3 } from './model.ts';

/** Pull and shear the mortar takes, N per square metre, how much more shear it takes under weight, and what crushes the stone. */
export const MORTAR = { pull: 45_000, shear: 68_000, rub: 0.65, crush: 2_400_000 };
const WEIGHT = 2100 * 9.81;
/** How stiff a square metre of bed is, N/m. It only has to be stiff: nobody sees a wall give by a tenth of a millimetre. */
const STIFF = 4e9, SIDE = 0.45;
/** Something that sinks or leans this far, m, is not standing any more. */
const GIVES = 0.012;
const GROUND = -1;

/** 0 mortar, 1 cracked and bearing, 2 cracked and open. */
type State = 0 | 1 | 2;

export class Mortar {
  readonly n: number;
  private stones: Ashlar[];
  /** for each point: the stone over it, the one under it, where it is from the middle of each, and which way it pushes the first */
  private a: Int32Array; private b: Int32Array;
  private ra: Float64Array; private rb: Float64Array; private dir: Float64Array;
  private area: Float64Array; private state: Uint8Array;
  private x: Float64Array; private f: Float64Array;
  private r: Float64Array; private p: Float64Array; private z: Float64Array; private q: Float64Array;
  private inv: Float64Array;
  private rz = 0; private fresh = true; private size = 1; private spent = 0; private rounds = 0;
  gone: Uint8Array;
  busy = false;
  /** each point's own share of the strength */
  weak: Float64Array;

  constructor(stones: Ashlar[], extra: (o: Ashlar) => number = () => 0) {
    this.stones = stones; const n = (this.n = stones.length);
    const pts: { a: number; b: number; at: V3; d: V3; area: number }[] = [];
    const inside = (o: Ashlar, x: number, z: number, slack: number) => {
      const s = Math.sin(o.yaw), c = Math.cos(o.yaw), dx = x - o.c[0], dz = z - o.c[2], u = dx * c - dz * s, w = dx * s + dz * c;
      if (Math.abs(w) > o.dims[2] / 2 + slack) return false;
      const half = (o.dims[0] / 2) * (o.role === 'ring' ? 0.5 + taper / 2 + ((1 - taper) * w) / o.dims[2] : 1);
      return Math.abs(u) <= half + slack;
    };
    const out = (o: Ashlar, u: number, w: number): [number, number] => {
      const s = Math.sin(o.yaw), c = Math.cos(o.yaw); return [o.c[0] + u * c + w * s, o.c[2] - u * s + w * c];
    };
    const wide = (o: Ashlar, w: number) => (o.role === 'ring' ? 0.5 + taper / 2 + (1 - taper) * w : 1);
    const near = stones.map((o) => stones.filter((q) => q !== o && Math.abs(q.c[0] - o.c[0]) < (q.dims[0] + o.dims[0]) / 2 + (q.dims[2] + o.dims[2]) / 2 && Math.abs(q.c[2] - o.c[2]) < (q.dims[0] + o.dims[0]) / 2 + (q.dims[2] + o.dims[2]) / 2 && Math.abs(q.c[1] - o.c[1]) < (q.dims[1] + o.dims[1]) / 2 + 0.05));
    stones.forEach((o, i) => {
      const [w, h, d] = o.dims, lo = o.c[1] - h / 2, flat = w * d * (o.role === 'ring' ? 0.5 + taper / 2 : 1);
      if (o.role === 'deck') { // it lies in the ring at both its ends
        o.bearing.forEach(([k], e) => { for (const v of [-0.4, 0.4]) { const [x, z] = out(o, (e ? 0.5 : -0.5) * w, v * d); pts.push({ a: i, b: k, at: [x, lo + 0.1, z], d: [0, 1, 0], area: 0.12 }); } });
        return;
      }
      const under = near[i].filter((q) => q.role !== 'deck' && Math.abs(q.c[1] + q.dims[1] / 2 - lo) < 0.06);
      for (const u of [-0.45, -0.15, 0.15, 0.45]) for (const v of [-0.42, 0.42]) {
        const [x, z] = out(o, u * w * wide(o, v), v * d), k = under.find((q) => inside(q, x, z, 0.03));
        if (k || !o.bearing.length) pts.push({ a: i, b: k ? k.key : GROUND, at: [x, lo, z], d: [0, 1, 0], area: flat / 8 });
      }
      const beside = near[i].filter((q) => q.role !== 'deck' && Math.abs(q.c[1] - o.c[1]) < 0.12);
      for (const [nx, nz, half, len] of [[1, 0, w / 2, d], [-1, 0, w / 2, d], [0, 1, d / 2, w], [0, -1, d / 2, w]]) for (const t of [-0.3, 0.3]) {
        const at = nx ? out(o, nx * half * wide(o, t), t * d) : out(o, t * w, nz * half), over = nx ? out(o, nx * (half * wide(o, t) + 0.06), t * d) : out(o, t * w, nz * (half + 0.06));
        const k = beside.find((q) => inside(q, over[0], over[1], 0.02)); if (!k) continue;
        const l = Math.hypot(over[0] - at[0], over[1] - at[1]);
        for (const y of [-0.3, 0.3]) pts.push({ a: i, b: k.key, at: [at[0], o.c[1] + y * h, at[1]], d: [(at[0] - over[0]) / l, 0, (at[1] - over[1]) / l], area: (h * len) / 8 });
      }
    });
    const m = pts.length; this.a = new Int32Array(m); this.b = new Int32Array(m); this.ra = new Float64Array(3 * m); this.rb = new Float64Array(3 * m); this.dir = new Float64Array(3 * m);
    this.area = new Float64Array(m); this.state = new Uint8Array(m); this.weak = new Float64Array(m).fill(1);
    pts.forEach((o, k) => { this.a[k] = o.a; this.b[k] = o.b; this.area[k] = o.area; for (let j = 0; j < 3; j++) { this.ra[3 * k + j] = o.at[j] - stones[o.a].c[j]; this.rb[3 * k + j] = o.b < 0 ? 0 : o.at[j] - stones[o.b].c[j]; this.dir[3 * k + j] = o.d[j]; } });
    const v = () => new Float64Array(6 * n); this.x = v(); this.f = v(); this.r = v(); this.p = v(); this.z = v(); this.q = v(); this.inv = new Float64Array(36 * n); this.gone = new Uint8Array(n);
    stones.forEach((o, i) => { this.f[6 * i + 1] = -WEIGHT * o.dims[0] * o.dims[1] * o.dims[2] * (o.role === 'ring' ? 0.5 + taper / 2 : 1) - extra(o); });
  }
  get points() { return this.a.length; }

  /** A stone is out of the wall. */
  remove(i: number) { if (!this.gone[i]) { this.gone[i] = 1; this.wake(); } }
  /** Something has changed: work it out again. */
  wake() { this.busy = true; this.fresh = true; this.spent = 0; this.rounds = 0; }

  /** How far point k has come apart, along its push and then across it. */
  private gap(x: Float64Array, k: number, out: Float64Array) {
    const a = 6 * this.a[k], b = 6 * this.b[k], R = this.ra, Q = this.rb, o = 3 * k;
    let ux = x[a] + x[a + 4] * R[o + 2] - x[a + 5] * R[o + 1], uy = x[a + 1] + x[a + 5] * R[o] - x[a + 3] * R[o + 2], uz = x[a + 2] + x[a + 3] * R[o + 1] - x[a + 4] * R[o];
    if (b >= 0) { ux -= x[b] + x[b + 4] * Q[o + 2] - x[b + 5] * Q[o + 1]; uy -= x[b + 1] + x[b + 5] * Q[o] - x[b + 3] * Q[o + 2]; uz -= x[b + 2] + x[b + 3] * Q[o + 1] - x[b + 4] * Q[o]; }
    const D = this.dir, n = ux * D[o] + uy * D[o + 1] + uz * D[o + 2];
    out[0] = n; out[1] = ux - n * D[o]; out[2] = uy - n * D[o + 1]; out[3] = uz - n * D[o + 2];
  }
  private live(k: number) { return this.state[k] !== 2 && !this.gone[this.a[k]] && (this.b[k] < 0 || !this.gone[this.b[k]]); }
  /** y = K x */
  private times(x: Float64Array, y: Float64Array) {
    y.fill(0); const g = G, R = this.ra, Q = this.rb, D = this.dir;
    for (let i = 0; i < x.length; i++) y[i] = SOFT * x[i];
    for (let k = 0; k < this.a.length; k++) {
      if (!this.live(k)) continue;
      this.gap(x, k, g); const s = STIFF * this.area[k], t = s * SIDE * (this.state[k] ? 0.3 : 1), o = 3 * k, a = 6 * this.a[k], b = 6 * this.b[k];
      const fx = s * g[0] * D[o] + t * g[1], fy = s * g[0] * D[o + 1] + t * g[2], fz = s * g[0] * D[o + 2] + t * g[3];
      y[a] += fx; y[a + 1] += fy; y[a + 2] += fz;
      y[a + 3] += R[o + 1] * fz - R[o + 2] * fy; y[a + 4] += R[o + 2] * fx - R[o] * fz; y[a + 5] += R[o] * fy - R[o + 1] * fx;
      if (b >= 0) { y[b] -= fx; y[b + 1] -= fy; y[b + 2] -= fz; y[b + 3] -= Q[o + 1] * fz - Q[o + 2] * fy; y[b + 4] -= Q[o + 2] * fx - Q[o] * fz; y[b + 5] -= Q[o] * fy - Q[o + 1] * fx; }
    }
  }
  /** The stiffness every stone feels by itself, turned round, to get to the answer in fewer steps. */
  private prepare() {
    const n = this.n, M = this.inv; M.fill(0);
    for (let i = 0; i < 6 * n; i++) M[6 * i + (i % 6)] = SOFT;
    const add = (i: number, R: Float64Array, o: number, s: number, t: number) => {
      const D = this.dir, J = [[1, 0, 0, 0, R[o + 2], -R[o + 1]], [0, 1, 0, -R[o + 2], 0, R[o]], [0, 0, 1, R[o + 1], -R[o], 0]];
      const nn = [0, 1, 2, 3, 4, 5].map((c) => J[0][c] * D[o] + J[1][c] * D[o + 1] + J[2][c] * D[o + 2]);
      for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) M[36 * i + 6 * r + c] += (s - t) * nn[r] * nn[c] + t * (J[0][r] * J[0][c] + J[1][r] * J[1][c] + J[2][r] * J[2][c]);
    };
    for (let k = 0; k < this.a.length; k++) if (this.live(k)) {
      const s = STIFF * this.area[k], t = s * SIDE * (this.state[k] ? 0.3 : 1); add(this.a[k], this.ra, 3 * k, s, t); if (this.b[k] >= 0) add(this.b[k], this.rb, 3 * k, s, t);
    }
    for (let i = 0; i < n; i++) invert6(M, 36 * i);
  }
  private smooth(r: Float64Array, z: Float64Array) {
    const M = this.inv;
    for (let i = 0; i < this.n; i++) for (let j = 0; j < 6; j++) { const o = 36 * i + 6 * j, c = 6 * i; z[c + j] = M[o] * r[c] + M[o + 1] * r[c + 1] + M[o + 2] * r[c + 2] + M[o + 3] * r[c + 3] + M[o + 4] * r[c + 4] + M[o + 5] * r[c + 5]; }
  }
  /** Goes on with the sum for this many steps. True once it has come out. */
  private solve(steps: number): boolean {
    const { x, r, p, z, q, f, gone } = this, dot = (u: Float64Array, w: Float64Array) => { let t = 0; for (let i = 0; i < u.length; i++) t += u[i] * w[i]; return t; };
    if (this.fresh) {
      this.fresh = false; this.spent = 0; this.prepare(); for (let i = 0; i < this.n; i++) if (gone[i]) x.fill(0, 6 * i, 6 * i + 6);
      this.times(x, q); this.size = 0; for (let i = 0; i < x.length; i++) { const w = gone[(i / 6) | 0] ? 0 : f[i]; r[i] = w - (gone[(i / 6) | 0] ? 0 : q[i]); this.size += w * w; }
      this.smooth(r, z); p.set(z); this.rz = dot(r, z);
    }
    for (let s = 0; s < steps; s++) {
      if (dot(r, r) <= this.size * 4e-6) return true;
      this.times(p, q); const al = this.rz / dot(p, q); for (let i = 0; i < x.length; i++) { x[i] += al * p[i]; r[i] -= al * q[i]; }
      this.smooth(r, z); const was = this.rz; this.rz = dot(r, z); const be = this.rz / was; for (let i = 0; i < x.length; i++) p[i] = z[i] + be * p[i];
      this.spent++;
    }
    return false;
  }
  /** One tick of it. Returns the stones that nothing holds up any more, if there are any. */
  step(steps = 40): number[] {
    if (!this.busy) return [];
    const cut = this.adrift(); if (cut.length) { for (const i of cut) this.gone[i] = 1; this.wake(); return cut; }
    const done = this.solve(steps);
    if (!done && this.spent < 900) return [];
    const loose = this.falling(); if (loose.length) { for (const i of loose) this.gone[i] = 1; this.wake(); return loose; }
    if (this.crack() && this.rounds++ < 160) { this.fresh = true; } else this.busy = false;
    return [];
  }
  /** The stones with no way to the ground through stones that touch. */
  private adrift(): number[] {
    const on = new Uint8Array(this.n), next: number[][] = Array.from({ length: this.n }, () => []), go: number[] = [];
    for (let k = 0; k < this.a.length; k++) if (this.live(k)) { const a = this.a[k], b = this.b[k]; if (b < 0) { if (!on[a]) { on[a] = 1; go.push(a); } } else { next[a].push(b); next[b].push(a); } }
    while (go.length) for (const j of next[go.pop()!]) if (!on[j]) { on[j] = 1; go.push(j); }
    const out: number[] = []; for (let i = 0; i < this.n; i++) if (!on[i] && !this.gone[i]) out.push(i); return out;
  }
  private falling(): number[] {
    const out: number[] = [], x = this.x; for (let i = 0; i < this.n; i++) if (!this.gone[i] && Math.hypot(x[6 * i], x[6 * i + 1], x[6 * i + 2]) > GIVES) out.push(i); return out;
  }
  /** Load over strength at a point, and what it does then. */
  private strain(k: number): number {
    this.gap(this.x, k, G); const A = this.area[k], s = STIFF * A, push = -s * G[0], w = this.weak[k], slide = s * SIDE * Math.hypot(G[1], G[2]);
    return Math.max(-push / (MORTAR.pull * A * w), slide / (MORTAR.shear * A * w + MORTAR.rub * Math.max(0, push)));
  }
  worst() { let m = 0; for (let k = 0; k < this.a.length; k++) if (this.live(k) && !this.state[k]) m = Math.max(m, this.strain(k)); return m; }
  sag() { let m = 0; for (let i = 0; i < this.n; i++) if (!this.gone[i]) m = Math.max(m, Math.hypot(this.x[6 * i], this.x[6 * i + 1], this.x[6 * i + 2])); return m; }
  get steps() { return this.spent; }
  /** Breaks the mortar that carries too much, the worst of it first. True if anything changed. */
  private crack(): boolean {
    let top = 1; const over: [number, number][] = []; let changed = false;
    for (let k = 0; k < this.a.length; k++) {
      if (this.gone[this.a[k]] || (this.b[k] >= 0 && this.gone[this.b[k]])) continue;
      if (!this.state[k]) { const u = this.strain(k); if (u > 1) { over.push([k, u]); top = Math.max(top, u); } continue; }
      this.gap(this.x, k, G); const open = G[0] > 1e-7;
      if (this.state[k] === 1 && open) { this.state[k] = 2; changed = true; } else if (this.state[k] === 2 && G[0] < -1e-7) { this.state[k] = 1; changed = true; }
    }
    for (const [k, u] of over) if (u >= 1 + (top - 1) * 0.5) { this.gap(this.x, k, G); this.state[k] = G[0] > 0 ? 2 : 1; changed = true; }
    return changed;
  }
  /** The part of a stone's mortar that has cracked. */
  cracked(): Float64Array {
    const c = new Float64Array(this.n), all = new Float64Array(this.n);
    for (let k = 0; k < this.a.length; k++) for (const i of [this.a[k], this.b[k]]) if (i >= 0) { all[i]++; if (this.state[k]) c[i]++; }
    return c.map((v, i) => (all[i] ? v / all[i] : 0));
  }
  /** Pieces the stones make up that are still mortared to each other. */
  clumps(of: number[]): number[][] {
    const set = new Set(of), next = new Map<number, number[]>(of.map((i) => [i, []]));
    for (let k = 0; k < this.a.length; k++) if (!this.state[k] && this.b[k] >= 0 && set.has(this.a[k]) && set.has(this.b[k])) { next.get(this.a[k])!.push(this.b[k]); next.get(this.b[k])!.push(this.a[k]); }
    const seen = new Set<number>(), out: number[][] = [];
    for (const i of of) { if (seen.has(i)) continue; const go = [i], part: number[] = []; seen.add(i); while (go.length) { const j = go.pop()!; part.push(j); for (const q of next.get(j)!) if (!seen.has(q)) { seen.add(q); go.push(q); } } out.push(part.sort((p, q) => p - q)); }
    return out;
  }
  /** Cracks the mortar between these stones where `at` says so, by the two stones. */
  part(of: number[], at: (a: number, b: number) => boolean) {
    const set = new Set(of), told = new Map<number, boolean>();
    for (let k = 0; k < this.a.length; k++) { const a = this.a[k], b = this.b[k]; if (this.state[k] || b < 0 || !set.has(a) || !set.has(b)) continue; const id = Math.min(a, b) * 4096 + Math.max(a, b); let go = told.get(id); if (go === undefined) told.set(id, (go = at(a, b))); if (go) this.state[k] = 1; }
  }
  /** Mortar round a stone gives way by this much, 0 to 1. */
  shake(i: number, left: number) { for (let k = 0; k < this.a.length; k++) if (this.a[k] === i || this.b[k] === i) this.weak[k] = Math.min(this.weak[k], left); }
}
/** Keeps the sum finite for stones that nothing holds. It is far too weak to hold them up. */
const SOFT = 2e3;
const G = new Float64Array(4), W = new Float64Array(72);
function invert6(M: Float64Array, o: number) {
  W.fill(0); for (let r = 0; r < 6; r++) { for (let c = 0; c < 6; c++) W[12 * r + c] = M[o + 6 * r + c]; W[12 * r + 6 + r] = 1; }
  for (let i = 0; i < 6; i++) { // it is symmetric and positive, so no row has to change places
    const d = 1 / W[12 * i + i]; for (let c = 0; c < 12; c++) W[12 * i + c] *= d;
    for (let r = 0; r < 6; r++) if (r !== i) { const g = W[12 * r + i]; if (g) for (let c = 0; c < 12; c++) W[12 * r + c] -= g * W[12 * i + c]; }
  }
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) M[o + 6 * r + c] = W[12 * r + 6 + c];
}
