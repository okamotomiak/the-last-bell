// Up on a wall the body is wider than the stone. Its paws are not: each one comes down on the nearest bit of stone top.
import { MathUtils } from 'three';
import { frameAt, pose, POSE, type Recording } from '../recording.ts';

const { clamp, smoothstep: s } = MathUtils;
/** How far a paw stays in from an edge, how far off a top may be, and how often the stones are looked at again (ticks). */
const RIM = .09, NEAR = 1.9, EVERY = 6, MOST = 48, a = new Float32Array(POSE);
/** The tops near one bear: x, z, cos and sin of its turn, half lengths. */
interface Tops { n: number; key: number; v: Float64Array }
export class Ground {
  private of?: Recording; private by = new Map<number, Tops>();
  /** Finds the stones it stands on, as they lay at the last whole step of the clock, so that any tick is the same from cold. */
  private tops(r: Recording, slot: number, tick: number, x: number, z: number, floor: number) {
    if (this.of !== r) { this.of = r; this.by.clear(); }
    let t = this.by.get(slot); if (!t) this.by.set(slot, t = { n: 0, key: -1, v: new Float64Array(MOST * 6) });
    const key = Math.floor(tick / EVERY); if (t.key === key) return t; t.key = key; t.n = 0;
    const at = key * EVERY, fi = frameAt(r, at); if (pose(r, slot, at, fi, a)) { x = a[0]; z = a[2]; }
    for (const b of r.bodies) {
      if (!b || b.kind === 'unit' || b.slot < 0 || at < b.born || at >= b.died || !pose(r, b.slot, at, fi, a)) continue;
      if (Math.abs(a[1] + b.dims[1] / 2 - floor) > .14 || Math.abs(a[0] - x) > NEAR + b.dims[0] / 2 || Math.abs(a[2] - z) > NEAR + b.dims[0] / 2 || 1 - 2 * (a[3] ** 2 + a[5] ** 2) < .97) continue;
      const o = t.n++ * 6, y = 2 * Math.atan2(a[4], a[6]); t.v[o] = a[0]; t.v[o + 1] = a[2]; t.v[o + 2] = Math.cos(y); t.v[o + 3] = Math.sin(y); t.v[o + 4] = b.dims[0] / 2; t.v[o + 5] = b.dims[2] / 2; if (t.n === MOST) break;
    }
    return t;
  }
  /** Moves paws in the yard, x at `o` and z two places on, onto stone. Further than a step away there is nothing to stand on. */
  settle(r: Recording, slot: number, tick: number, x: number, z: number, floor: number, v: Float64Array, first: number, each: number) {
    if (floor < .6) return; const t = this.tops(r, slot, tick, x, z, floor); if (!t.n) return;
    for (let i = 0; i < 4; i++) {
      const o = first + i * each, px = v[o], pz = v[o + 2]; let best = Infinity, bx = px, bz = pz;
      for (let k = 0; k < t.n && best > 0; k++) {
        const q = k * 6, dx = px - t.v[q], dz = pz - t.v[q + 1], c = t.v[q + 2], n = t.v[q + 3], u = dx * c - dz * n, w = dx * n + dz * c, U = Math.max(0, t.v[q + 4] - RIM), V = Math.max(0, t.v[q + 5] - RIM), cu = clamp(u, -U, U), cw = clamp(w, -V, V);
        // the joint between two stones is no edge
        const far = Math.hypot(u - cu, w - cw), d = Math.abs(u) <= t.v[q + 4] && Math.abs(w) <= V || Math.abs(w) <= t.v[q + 5] && Math.abs(u) <= U ? 0 : far;
        if (d < best) { best = d; bx = d ? t.v[q] + cu * c + cw * n : px; bz = d ? t.v[q + 1] - cu * n + cw * c : pz; }
      }
      const w = 1 - s(best, .9, 1.3); v[o] += (bx - px) * w; v[o + 2] += (bz - pz) * w;
    }
  }
}
