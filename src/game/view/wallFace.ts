// The stones that stand over a sapper's gallery, as a crack finds them: where a spot on the face of the wall really is, whichever way each stone has been
// turned, and where the wall ends. The stones are the blocks the painter draws, so nothing runs on through the air beside or over them.
import type { V3 } from '../../sim/model.ts';
import { stones } from '../../sim/ashlar.ts';
import { bays, type MasonryState } from '../../sim/masonry.ts';
import { frameAt, indexOf, pose, POSE, since, type Recording } from '../recording.ts';

interface Block { c: V3; h: V3; /** its own three axes */ u: [V3, V3, V3] }
export interface Spot { p: V3; n: V3 }
const B = new Float32Array(POSE), NEAR = 3.4, /** how far before the middle of the wall one looks at it from, and how far past it */ FROM = 3, PAST = 1;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const axes = (x: number, y: number, z: number, w: number): [V3, V3, V3] => [[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]];
/** The stones of a castle near `at` that are still in their places. They only change when one falls. */
const castles = new WeakMap<Recording, Map<string, { count: number; blocks: Block[] }>>();
function laid(r: Recording, at: V3, tick: number): Block[] {
  if (!r.scenario.fixed) return []; let all = castles.get(r); if (!all) castles.set(r, all = new Map());
  const events = indexOf(r).masonry, count = since(events, Math.floor(tick) + 1), key = at.join(), had = all.get(key); if (had?.count === count) return had.blocks;
  const states = new Map<number, MasonryState>(); for (let i = 0; i < count; i++) states.set(events[i].masonry!.index, events[i].masonry!);
  const blocks = bays(r.scenario).flatMap(b => {
    if (b.boxes.every(t => Math.abs(t.c[0] - at[0]) > t.h[0] + NEAR || Math.abs(t.c[2] - at[2]) > t.h[2] + NEAR)) return []; const m = states.get(b.index), loose = new Set(m?.loose);
    return stones(b).filter(o => !loose.has(o.key) && (!m || m.loose || o.c[1] < m.height) && Math.hypot(o.c[0] - at[0], o.c[2] - at[2]) < NEAR).map((o): Block => ({ c: o.c, h: [o.dims[0] / 2, o.dims[1] / 2, o.dims[2] / 2], u: axes(0, Math.sin(o.yaw / 2), 0, Math.cos(o.yaw / 2)) }));
  });
  all.set(key, { count, blocks }); return blocks;
}

export class WallFace {
  private blocks: Block[]; private at: V3; private sx: number; private sz: number;
  /** The wall at `at` as one sees it looking along sx, sz. */
  constructor(r: Recording, at: V3, sx: number, sz: number, tick: number) {
    this.at = at; this.sx = sx; this.sz = sz; this.blocks = [...laid(r, at, tick)]; const fi = frameAt(r, tick);
    for (const b of r.bodies) { if (!b || b.slot < 0 || b.kind !== 'stone' && b.kind !== 'wedge' || b.round || b.parent /* what broke off lies about */ || b.id.startsWith('roof-') || tick < b.born || tick >= b.died || !pose(r, b.slot, tick, fi, B)) continue;
      if (Math.hypot(B[0] - at[0], B[2] - at[2]) < NEAR + Math.max(...b.dims) / 2) this.blocks.push({ c: [B[0], B[1], B[2]], h: [b.dims[0] / 2, b.dims[1] / 2, b.dims[2] / 2], u: axes(B[3], B[4], B[5], B[6]) }); }
  }
  private ray(o: V3, d: V3, far: number) {
    let best = far, n: V3 | undefined;
    for (const b of this.blocks) { const q: V3 = [o[0] - b.c[0], o[1] - b.c[1], o[2] - b.c[2]]; let a = -Infinity, z = Infinity, m = 0, s = 1;
      for (let k = 0; k < 3; k++) { const p = dot(q, b.u[k]), v = dot(d, b.u[k]); if (Math.abs(v) < 1e-6) { if (Math.abs(p) > b.h[k]) a = Infinity; continue; } const t0 = (-Math.sign(v) * b.h[k] - p) / v, t1 = (Math.sign(v) * b.h[k] - p) / v; if (t0 > a) { a = t0; m = k; s = -Math.sign(v); } z = Math.min(z, t1); }
      if (a <= z && a >= 0 && a < best) { best = a; n = [b.u[m][0] * s, b.u[m][1] * s, b.u[m][2] * s]; } }
    return n && { t: best, n };
  }
  /** Whether there is stone just under a spot on the surface. */
  under(p: V3, n: V3) { return this.blocks.some(b => [0, 1, 2].every(k => Math.abs(dot([p[0] - n[0] * .03 - b.c[0], p[1] - n[1] * .03 - b.c[1], p[2] - n[2] * .03 - b.c[2]], b.u[k])) <= b.h[k] + .008)); }
  private front(side: number, up: number) { return this.ray([this.at[0] + this.sz * side - this.sx * FROM, this.at[1] + up, this.at[2] - this.sx * side - this.sz * FROM], [this.sx, 0, this.sz], FROM + PAST); }
  private spot(side: number, up: number, t: number, n: V3): Spot { const k = t - FROM; return { p: [this.at[0] + this.sz * side + this.sx * k, this.at[1] + up, this.at[2] - this.sx * side + this.sz * k], n }; }
  /** The spot so many metres aside and up the face. A crack that gets to the top of the wall goes on over it: then `up` counts on along the top. None where there is no stone. */
  on(side: number, up: number): Spot | undefined {
    // joints are not holes
    for (const [a, h] of [[0, 0], [.03, 0], [-.03, 0], [0, -.03]]) { const f = this.front(side + a, up + h); if (f) return this.spot(side, up, f.t, f.n); }
    let lo = up, f: ReturnType<WallFace['front']>; while (!(f = this.front(side, lo -= .06))) if (lo < 0 || up - lo > 1) return;
    let hi = lo + .06; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2, g = this.front(side, m); if (g) { lo = m; f = g; } else hi = m; }
    const over = this.spot(side, hi, f.t + Math.max(.004, up - hi), f.n).p, d = this.ray([over[0], over[1] + .15, over[2]], [0, -1, 0], .3); return d && { p: [over[0], over[1] + .15 - d.t, over[2]], n: d.n };
  }
}
