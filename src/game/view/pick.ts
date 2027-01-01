// What is under the cursor, worked out from boxes instead of meshes so instancing costs nothing.
import * as THREE from 'three';
import { SPEC, inRect, obb, rubbleObb, type OBB, type Scenario, type V3 } from '../../sim/model.ts';
import type { Blueprint } from '../../sim/model.ts';
import type { Aim } from '../editing.ts';
import { POSE, alive, frameAt, pose, type Recording } from '../recording.ts';

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
export function rayFrom(e: { clientX: number; clientY: number }, el: HTMLElement, cam: THREE.Camera) { const r = el.getBoundingClientRect(); ray.setFromCamera(ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam); return ray.ray; }
const D = (a: V3, x: number, y: number, z: number) => a[0] * x + a[1] * y + a[2] * z;
/** Distance to a box along a ray and the face it enters through. */
export function rayBox(r: THREE.Ray, b: OBB, pad = 0): { t: number; n: V3 } | null {
  const o = r.origin, d = r.direction, x = o.x - b.c[0], y = o.y - b.c[1], z = o.z - b.c[2]; let t0 = -1e9, t1 = 1e9, n: V3 = [0, 1, 0];
  for (let k = 0; k < 3; k++) { const a = b.ax[k], h = b.h[k] + pad, p = D(a, x, y, z), v = D(a, d.x, d.y, d.z); if (Math.abs(v) < 1e-7) { if (Math.abs(p) > h) return null; continue; } const s = Math.sign(v), a0 = (-s * h - p) / v, a1 = (s * h - p) / v; if (a0 > t0) { t0 = a0; n = [-a[0] * s, -a[1] * s, -a[2] * s]; } if (a1 < t1) t1 = a1; if (t0 > t1) return null; }
  return t0 > 0 ? { t: t0, n } : null;
}
const AX: OBB['ax'] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const upright = (x: number, y: number, z: number, r: number, h: number): OBB => ({ c: [x, y, z], h: [r, h, r], ax: AX });
/** What a press does with a roof. Whoever is under it comes first, person or engine, then the roof itself. `through` looks past it at the floor, for whatever is put
 *  down or sent there. `solid` takes it like any other piece, so that removing a roof never removes somebody under it. */
export type Roofs = 'under' | 'through' | 'solid';
const housed = (id: string | null, bp: Blueprint) => !!id && ((bp.units ?? []).some(u => u.id === id) || bp.pieces.some(p => p.id === id && SPEC[p.kind].shape === 'engine'));
/** Build mode: pieces, defenders, rock and ground. */
export function pickBuild(r: THREE.Ray, bp: Blueprint, s: Scenario, skip?: string, roofs: Roofs = 'under', /** how far past the edge of the yard it still counts */ past = 4): Aim | null {
  const open = () => ({ ...bp, pieces: bp.pieces.filter(p => p.kind !== 'roof') });
  if (roofs !== 'solid' && bp.pieces.some(p => p.kind === 'roof')) { if (roofs === 'through') return pickBuild(r, open(), s, skip, 'solid', past); const on = pickBuild(r, bp, s, skip, 'solid', past); if (!on?.id || !bp.pieces.some(p => p.id === on.id && p.kind === 'roof')) return on; const in_ = pickBuild(r, open(), s, skip, 'solid', past); return in_ && housed(in_.id, bp) ? in_ : on; }
  let t = 1e9, n: V3 = [0, 1, 0], id: string | null = null; const see = (b: OBB, i: string | null, pad = 0) => { const h = rayBox(r, b, pad); if (h && h.t < t) { t = h.t; n = h.n; id = i; } };
  for (const p of bp.pieces) if (p.id !== skip) see(obb(p), p.id); for (const u of bp.units ?? []) if (u.id !== skip) see(upright(u.x, u.y + 0.9, u.z, 0.3, 0.9), u.id); for (const q of bp.rubble) see(rubbleObb(q), q.id); for (const b of s.terrain) see({ c: b.c, h: b.h, ax: AX }, null);
  if (r.direction.y < -1e-4) { const g = -r.origin.y / r.direction.y; if (g < t) { t = g; n = [0, 1, 0]; id = null; } } if (t > 400) return null;
  const a = { x: r.origin.x + r.direction.x * t, y: r.origin.y + r.direction.y * t, z: r.origin.z + r.direction.z * t, n, id }; return inRect(s.yard, a.x, a.z, past) ? a : null;
}
const buf = new Float32Array(POSE), q = new THREE.Quaternion(), v = new THREE.Vector3();
const roofed = (b: { type?: string; kind: string; parent: string | null }) => b.type === 'roof' && b.kind === 'board' && !b.parent;
/** Run and replay: any body, people first because they are small. */
export const pickBody = (r: THREE.Ray, rec: Recording, tick: number, roofs: Roofs = 'under', cut = Infinity): string | null => hitBody(r, rec, tick, roofs, cut)?.id ?? null;
/** The same, with the spot on top of it where somebody could stand. */
export function hitBody(r: THREE.Ray, rec: Recording, tick: number, roofs: Roofs = 'under', /** nothing over this is shown */ cut = Infinity): { id: string; kind: string; p: V3 } | null {
  if (roofs === 'under') { const on = hitBody(r, rec, tick, 'solid', cut); if (!on || !rec.bodies.some(b => b?.id === on.id && roofed(b))) return on; const in_ = hitBody(r, rec, tick, 'through', cut); return in_ && (in_.kind === 'unit' || in_.kind === 'engine') ? in_ : on; }
  let t = 1e9, hitOn: { id: string; kind: string; n: V3; top: number } | null = null; const fi = frameAt(rec, tick);
  for (const b of rec.bodies) {
    if (!b || (roofs === 'through' && roofed(b)) || b.kind === 'bell' || !alive(b, tick) || !pose(rec, b.slot, tick, fi, buf) || buf[1] > cut) continue; q.set(buf[3], buf[4], buf[5], buf[6]); const ax = AX.map(a => v.set(...a).applyQuaternion(q).toArray()) as OBB['ax'], d = b.dims, unit = b.kind === 'unit';
    const h: V3 = unit ? [d[0] + 0.12, d[1] + d[0], d[0] + 0.12] : b.kind === 'log' ? [d[0], d[1] / 2, d[0]] : b.kind === 'boulder' ? [d[0], d[0], d[0]] : b.kind === 'bolt' ? [0.12, d[1] / 2, 0.12] : [d[0] / 2, d[1] / 2, d[2] / 2], hit = rayBox(r, { c: [buf[0], buf[1], buf[2]], h, ax }, unit ? 0.06 : 0.02); if (hit && hit.t - (unit ? 0.6 : 0) < t) { t = hit.t - (unit ? 0.6 : 0); hitOn = { id: b.id, kind: b.kind, n: hit.n, top: buf[1] + h[0] * Math.abs(ax[0][1]) + h[1] * Math.abs(ax[1][1]) + h[2] * Math.abs(ax[2][1]) }; }
  }
  if (!hitOn) return null; const { n, top } = hitOn, up = n[1] > 0.7, o = r.origin, d = r.direction, k = up ? 0 : 0.1;
  return { id: hitOn.id, kind: hitOn.kind, p: [o.x + d.x * t - n[0] * k, up ? o.y + d.y * t : top, o.z + d.z * t - n[2] * k] };
}
