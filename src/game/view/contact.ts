import { inRect, type V3 } from '../../sim/model.ts';
import { alive, POSE, pose, terrainAt, type Recording } from '../recording.ts';

/** The capsule's lowest point follows its rotation, even during a knockdown. */
export function sole(p: Float32Array, dims: V3) {
  return p[1] - dims[0] - dims[1] * Math.abs(1 - 2 * (p[3] ** 2 + p[5] ** 2));
}

const surface = new Float32Array(POSE);
/** A horizontal decal needs support across its footprint. Check the displayed
 * frame so stains disappear with a broken bridge or a collapsed battlement. */
export function stainHeight(r: Recording, tick: number, fi: number, x: number, base: number, z: number, radius: number) {
  const pad = radius * .85, tolerance = .14;
  if (Math.abs(base) < tolerance && !r.scenario.moats?.some(m => inRect(m, x, z, pad))) return 0;
  if (base < -tolerance) return null;
  for (const { c, h } of terrainAt(r, tick)) {
    const top = c[1] + h[1];
    if (Math.abs(top - base) < tolerance && Math.abs(x - c[0]) + pad < h[0] && Math.abs(z - c[2]) + pad < h[2]) return top;
  }
  for (const b of r.bodies) {
    if (!b || !(b.kind === 'board' || b.kind === 'stone' || b.kind === 'bridge') || !alive(b, tick)) continue;
    if (!pose(r, b.slot, tick, fi, surface)) continue;
    const [cx, cy, cz, qx, qy, qz, qw] = surface, [w, h, d] = b.dims;
    // Don't paint a horizontal disc on the side of falling rubble.
    const up = 1 - 2 * (qx * qx + qz * qz);
    if (up < .999 || Math.abs(cy + h / 2 - base) > tolerance) continue;
    const dx = x - cx, dz = z - cz, cos = 1 - 2 * qy * qy, sin = 2 * qw * qy;
    if (Math.abs(dx * cos - dz * sin) + pad > w / 2 || Math.abs(dx * sin + dz * cos) + pad > d / 2) continue;
    return cy + (h / 2 - 2 * ((qx * qy - qw * qz) * dx + (qy * qz + qw * qx) * dz)) / up;
  }
  return null;
}
