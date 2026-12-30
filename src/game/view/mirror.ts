// The picture that lies in the yard's water: how much of the view is water, and so whether to draw the yard a second time from below, how large, and which part of it.
//
// For whoever draws the yard: while the reflection is drawn, `mirror.now` is true and the camera's userData.mirror is true. Something put on layer DRAWN (see marks.ts) is never
// reflected; something put on layer REFLECTED is drawn in the reflection and nowhere else, not even in shadows. So a costly model goes on DRAWN and its cheap stand-in on REFLECTED.
// Anything with userData.unmirrored is left out as well, however it is drawn otherwise.
import * as T from 'three';
import { graphics } from '../graphics.ts';

export const REFLECTED = 2;
export const mirror = { now: false };
/** What part of the picture is water: its share of it, and the box around it, from -1 to 1. */
export interface Seen { share: number; x0: number; y0: number; x1: number; y1: number }

/** The surface in a few flat boxes, so that a sea of a hundred thousand waves is looked at as quickly as a moat. */
const TILES = new WeakMap<T.BufferGeometry, Float32Array>(), GRID = 14;
export function tiles(g: T.BufferGeometry) {
  let out = TILES.get(g); if (out) return out;
  const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, box = new T.Box3().setFromBufferAttribute(p as T.BufferAttribute), w = Math.max(1e-6, box.max.x - box.min.x), d = Math.max(1e-6, box.max.y - box.min.y), cells = new Map<number, number[]>();
  for (let i = 0; i < n; i += 3) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < 3; k++) { const v = ix ? ix.getX(i + k) : i + k, x = p.getX(v), y = p.getY(v); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const key = Math.min(GRID - 1, Math.floor(((x0 + x1) / 2 - box.min.x) / w * GRID)) * GRID + Math.min(GRID - 1, Math.floor(((y0 + y1) / 2 - box.min.y) / d * GRID)), c = cells.get(key);
    if (c) { c[0] = Math.min(c[0], x0); c[1] = Math.min(c[1], y0); c[2] = Math.max(c[2], x1); c[3] = Math.max(c[3], y1); } else cells.set(key, [x0, y0, x1, y1]);
  }
  TILES.set(g, out = new Float32Array([...cells.values()].flat())); return out;
}
const M = new T.Matrix4(), A = new Float32Array(64), B = new Float32Array(64), seen: Seen = { share: 0, x0: 1, y0: 1, x1: -1, y1: -1 };
/** Cuts a flat shape in clip space at the near plane and the four sides of the picture. */
function cut(n: number) {
  let from = A, to = B;
  for (let side = 0; side < 5 && n > 2; side++) {
    const far = (i: number) => side === 4 ? from[i + 2] - .05 : from[i + 2] + (side < 2 ? from[i] : from[i + 1]) * (side % 2 ? -1 : 1); let m = 0;
    for (let i = 0; i < n; i++) {
      const a = i * 3, b = (i + 1) % n * 3, p = far(a), q = far(b); if (p >= 0) { to[m++] = from[a]; to[m++] = from[a + 1]; to[m++] = from[a + 2]; }
      if (p >= 0 !== q >= 0) { const u = p / (p - q); for (let k = 0; k < 3; k++) to[m++] = from[a + k] + (from[b + k] - from[a + k]) * u; }
    }
    n = m / 3; [from, to] = [to, from];
  }
  return { n, at: from };
}
export function waterSeen(camera: T.Camera, mesh: T.Mesh): Seen {
  seen.share = 0; seen.x0 = seen.y0 = 1; seen.x1 = seen.y1 = -1; const e = M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld).elements, t = tiles(mesh.geometry);
  for (let i = 0; i < t.length; i += 4) {
    for (let k = 0; k < 4; k++) { const x = t[i + (k === 1 || k === 2 ? 2 : 0)], y = t[i + (k > 1 ? 3 : 1)]; for (const [c, r] of [0, 1, 3].entries()) A[k * 3 + c] = e[r] * x + e[r + 4] * y + e[r + 12]; }
    const { n, at } = cut(4); if (n < 3) continue; let area = 0;
    for (let k = 0; k < n; k++) { const a = k * 3, b = (k + 1) % n * 3, x = at[a] / at[a + 2], y = at[a + 1] / at[a + 2], X = at[b] / at[b + 2], Y = at[b + 1] / at[b + 2]; area += x * Y - X * y; seen.x0 = Math.min(seen.x0, x); seen.x1 = Math.max(seen.x1, x); seen.y0 = Math.min(seen.y0, y); seen.y1 = Math.max(seen.y1, y); }
    seen.share += Math.abs(area) / 8;
  }
  seen.share = Math.min(1, seen.share); return seen;
}
/** Less water than the first share of the picture shows only the sky, more than the second all that stands around it. */
const LEAST = .003, PLAIN = .012;
export const shown = (share: number) => T.MathUtils.smoothstep(share, LEAST, PLAIN);
/** How fine the reflection is beside the picture, for each step of graphics.now.reflections. */
const FINE = [0, .4, .62, .85];
/** Ripples bend the reflection, so a little more than the water itself is drawn. */
const PAD_X = .14, PAD_Y = .34;
/** Fills `eye` with the part of the camera's view that has water in it, and says how many pixels it is worth. */
export function crop(camera: T.Camera, s: Seen, eye: T.PerspectiveCamera, wide: number, tall: number, most: { width: number; height: number }) {
  const x0 = Math.max(-1, s.x0 - PAD_X), x1 = Math.min(1, s.x1 + PAD_X), y0 = Math.max(-1, s.y0 - PAD_Y), y1 = Math.min(1, s.y1 + PAD_Y), sx = 2 / (x1 - x0), sy = 2 / (y1 - y0), e = eye.projectionMatrix.copy(camera.projectionMatrix).elements;
  for (const [row, by, off] of [[0, sx, -(x0 + x1) / 2 * sx], [1, sy, -(y0 + y1) / 2 * sy]]) for (let c = 0; c < 4; c++) e[row + c * 4] = e[row + c * 4] * by + e[3 + c * 4] * off;
  eye.near = (camera as T.PerspectiveCamera).near; eye.far = (camera as T.PerspectiveCamera).far; eye.matrixAutoUpdate = false; eye.matrix.copy(camera.matrixWorld); eye.matrixWorld.copy(camera.matrixWorld); eye.matrixWorldInverse.copy(camera.matrixWorldInverse);
  const f = FINE[graphics.now.reflections], even = (v: number, top: number) => Math.min(top, Math.max(32, Math.ceil(v / 16) * 16)); // in steps, so it does not shimmer as the camera goes
  return { width: even(wide * f / sx, most.width), height: even(tall * f / sy, most.height), sx, sy };
}
/** A little water may do with last picture's reflection, but never after a jump, a turn of the head or a stop: then it is drawn again, so a still picture is always the true one. */
export class Pace {
  private at = NaN; private rested = true; private from = new T.Matrix4();
  rests(share: number, time: number, camera: T.Camera) {
    const d = time - this.at, near = this.from.elements.every((v, i) => Math.abs(v - camera.matrixWorld.elements[i]) < (i > 11 ? .12 : .006));
    if (!this.rested && share < .08 && graphics.now.reflections < 3 && d > 0 && d < .034 && near) { this.rested = true; return true; }
    this.at = time; this.rested = false; this.from.copy(camera.matrixWorld); return false;
  }
}
/** Tufts of grass and strewn pebbles: half of all that is drawn, and nothing but noise between ripples. */
const LITTER = new WeakMap<T.Object3D, boolean>();
export function litter(o: T.Object3D) {
  let is = LITTER.get(o); if (is !== undefined) return is; const m = o as T.InstancedMesh;
  is = !!o.userData.unmirrored || /^grass/i.test(o.name) || o.parent?.name === 'grass';
  if (!is && m.isInstancedMesh && m.instanceMatrix.count > 400) { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); is = m.geometry.boundingSphere!.radius < .5; }
  LITTER.set(o, is); return is;
}
/** Hides what cannot be made out in moving water while `draw` runs. */
export function without(scene: T.Object3D, draw: () => void) {
  const gone: T.Object3D[] = []; scene.traverseVisible(o => { if (litter(o)) gone.push(o); }); for (const o of gone) o.visible = false;
  mirror.now = true; try { draw(); } finally { mirror.now = false; for (const o of gone) o.visible = true; }
}
