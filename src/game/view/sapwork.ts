// What a sapper has in front of him: his pick goes into the face of the post and stays there, not through it.
import type { BodyMeta } from '../../sim/tune.ts';
import { frameAt, pose, POSE, type Recording } from '../recording.ts';

const A = new Float32Array(POSE), B = new Float32Array(POSE);
/** How far ahead of him the point is to end up, as if he were 1.74 m tall. */
const OPEN = 1; let point = OPEN; export const pointAt = () => point;
export function takesPost(r?: Recording | null, b?: BodyMeta, tick = 0) {
  point = OPEN; if (!r || !b || b.slot < 0) return; const fi = frameAt(r, tick); if (!pose(r, b.slot, tick, fi, A)) return;
  const f = Math.atan2(2 * (A[3] * A[5] + A[4] * A[6]), 1 - 2 * (A[3] * A[3] + A[4] * A[4])), s = Math.sin(f), c = Math.cos(f), K = (b.dims[0] + b.dims[1]) * 2 / 1.74; let near = 1.5;
  for (const o of r.bodies) {
    if (o?.kind !== 'log' || tick < o.born || tick >= o.died || !pose(r, o.slot, tick, fi, B)) continue; const x = B[0] - A[0], z = B[2] - A[2], up = 1 - 2 * (B[3] * B[3] + B[5] * B[5]); if (Math.abs(up) < .7 || Math.abs(x) + Math.abs(z) > 3 || Math.abs(B[1] - A[1]) > o.dims[1] / 2 + .3) continue;
    // where its middle line is at the height of his chest
    const t = (A[1] - B[1]) / up, px = x + 2 * (B[3] * B[4] - B[5] * B[6]) * t, pz = z + 2 * (B[4] * B[5] + B[3] * B[6]) * t, ahead = px * s + pz * c; if (ahead > .3 && Math.abs(px * c - pz * s) < .35) near = Math.min(near, ahead - o.dims[0] + .03);
  }
  if (near < 1.5) point = Math.max(.5, Math.min(1.15, near / K));
}
