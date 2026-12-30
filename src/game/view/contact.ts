import { inRect, type V3 } from '../../sim/model.ts';
import { alive, POSE, pose, terrainAt, type Recording } from '../recording.ts';

/** The capsule's lowest point follows its rotation, even during a knockdown. */
export function sole(p: Float32Array, dims: V3) {
  return p[1] - dims[0] - dims[1] * Math.abs(1 - 2 * (p[3] ** 2 + p[5] ** 2));
}

const surface = new Float32Array(POSE);
/** What lies level at a tick and can carry a stain: read once for all the stains of a picture, since a tower has hundreds of boards and a long fight hundreds of stains. Ten numbers for each. */
export interface Floors { n: number; at: Float64Array; ground: ReturnType<typeof terrainAt> }
export function floorsAt(r: Recording, tick: number, fi: number, out: Floors = { n: 0, at: new Float64Array(10 * 64), ground: [] }) {
  out.n = 0; out.ground = terrainAt(r, tick);
  for (const b of r.bodies) {
    if (!b || !(b.kind === 'board' || b.kind === 'stone' || b.kind === 'bridge') || !alive(b, tick)) continue;
    if (!pose(r, b.slot, tick, fi, surface)) continue;
    // Don't paint a horizontal disc on the side of falling rubble.
    if (1 - 2 * (surface[3] * surface[3] + surface[5] * surface[5]) < .999) continue;
    const o = 10 * out.n++; if (o === out.at.length) { const more = new Float64Array(2 * o); more.set(out.at); out.at = more; }
    for (let i = 0; i < 7; i++) out.at[o + i] = surface[i]; out.at[o + 7] = b.dims[0]; out.at[o + 8] = b.dims[2]; out.at[o + 9] = b.dims[1] / 2;
  }
  return out;
}
/** A horizontal decal needs support across its footprint. Check the displayed
 * frame so stains disappear with a broken bridge or a collapsed battlement. */
export const stainHeight = (r: Recording, tick: number, fi: number, x: number, base: number, z: number, radius: number) => heightOn(r, floorsAt(r, tick, fi), x, base, z, radius);
/** The same on floors that are read already. */
export function heightOn(r: Recording, floors: Floors, x: number, base: number, z: number, radius: number) {
  const pad = radius * .85, tolerance = .14;
  if (Math.abs(base) < tolerance && !r.scenario.moats?.some(m => inRect(m, x, z, pad))) return 0;
  if (base < -tolerance) return null;
  for (const { c, h } of floors.ground) {
    const top = c[1] + h[1];
    if (Math.abs(top - base) < tolerance && Math.abs(x - c[0]) + pad < h[0] && Math.abs(z - c[2]) + pad < h[2]) return top;
  }
  for (let i = 0, a = floors.at; i < floors.n; i++) {
    const o = 10 * i; if (Math.abs(a[o + 1] + a[o + 9] - base) > tolerance) continue;
    const qx = a[o + 3], qy = a[o + 4], qz = a[o + 5], qw = a[o + 6], dx = x - a[o], dz = z - a[o + 2], cos = 1 - 2 * qy * qy, sin = 2 * qw * qy;
    if (Math.abs(dx * cos - dz * sin) + pad > a[o + 7] / 2 || Math.abs(dx * sin + dz * cos) + pad > a[o + 8] / 2) continue;
    return a[o + 1] + (a[o + 9] - 2 * ((qx * qy - qw * qz) * dx + (qy * qz + qw * qx) * dz)) / (1 - 2 * (qx * qx + qz * qz));
  }
  return null;
}
