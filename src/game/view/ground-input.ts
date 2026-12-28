// Pointer and keys while the player shapes the ground. A press on a rock picks it and drags it; the castle can't be touched.
import * as THREE from 'three';
import { moveRock, sizeRock } from '../ground.ts';
import { useGame } from '../store.ts';
import type { Box, OBB } from '../../sim/model.ts';
import { live } from './live.ts';
import { rayBox, rayFrom } from './pick.ts';

const AX: OBB['ax'] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], v = new THREE.Vector3();
let cam: THREE.Camera | null = null, drag: { i: number; y: number; dx: number; dz: number } | null = null;
export const bindGround = (c: THREE.Camera) => { cam = c; };
const floor = (r: THREE.Ray, y: number): [number, number] | null => { if (Math.abs(r.direction.y) < 1e-4) return null; const t = (y - r.origin.y) / r.direction.y; return t > 0 ? [r.origin.x + r.direction.x * t, r.origin.z + r.direction.z * t] : null; };
const swap = (rocks: Box[], i: number, b: Box | null) => (b ? rocks.map((r, k) => (k === i ? b : r)) : rocks.filter((_, k) => k !== i));
/** Where the middle of the screen meets the floor, for a new rock. */
export function aimedFloor(): [number, number] { if (!cam) return [0, 0]; cam.getWorldDirection(v); return floor(new THREE.Ray(cam.position.clone(), v.clone()), 0) ?? [cam.position.x, cam.position.z]; }

/** true when ground editing took the press (always, while editing) */
export function groundDown(e: PointerEvent, el: HTMLElement, camera: THREE.Camera): boolean {
  const g = useGame.getState(); if (!g.ground) return false; cam = camera; if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return true;
  const r = rayFrom(e, el, camera), rocks = g.siege.rocks; let best = -1, t = 1e9;
  rocks.forEach((b, i) => { const h = rayBox(r, { c: b.c, h: b.h, ax: AX }); if (h && h.t < t) { t = h.t; best = i; } });
  g.setRocks(rocks, best < 0 ? null : best); if (best < 0) return true;
  const b = rocks[best], y = b.c[1] + b.h[1], f = floor(r, y); if (!f) return true;
  drag = { i: best, y, dx: b.c[0] - f[0], dz: b.c[2] - f[1] }; live.busy = true; el.setPointerCapture(e.pointerId); return true;
}
export function groundMove(e: PointerEvent, el: HTMLElement, camera: THREE.Camera): boolean {
  const g = useGame.getState(); if (!g.ground) return false; if (!drag) return true;
  const f = floor(rayFrom(e, el, camera), drag.y), b = g.siege.rocks[drag.i]; if (!f || !b) return true;
  const nb = moveRock(b, f[0] + drag.dx, f[1] + drag.dz, g.scenario()); if (nb.c[0] !== b.c[0] || nb.c[2] !== b.c[2]) g.setRocks(swap(g.siege.rocks, drag.i, nb));
  return true;
}
export function groundUp(e: PointerEvent, el: HTMLElement): boolean {
  if (!useGame.getState().ground && !drag) return false; drag = null; live.busy = false; if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId); return true;
}
const ARROW: Record<string, [number, number]> = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
/** A step as seen on screen, turned into the nearest yard axis. */
function screenStep(right: number, ahead: number): [number, number] {
  if (!cam) return [right, -ahead]; cam.getWorldDirection(v); const wx = right * -v.z + ahead * v.x, wz = right * v.x + ahead * v.z;
  return Math.abs(wx) > Math.abs(wz) ? [Math.sign(wx), 0] : [0, Math.sign(wz)];
}
/** Keys while editing: arrows move the picked rock, raise and lower change its height, remove takes it away. true if used. */
export function groundKey(e: KeyboardEvent, id?: string | null): boolean {
  const g = useGame.getState(), gr = g.ground; if (!gr) return false; const a = ARROW[e.key], i = gr.pick, rocks = g.siege.rocks, b = i === null ? undefined : rocks[i];
  if (!b || i === null) return !!a; const room = g.scenario(), put = (nb: Box | null) => g.setRocks(swap(rocks, i, nb), nb ? i : null);
  if (a) { const [dx, dz] = screenStep(a[0], a[1]); put(moveRock(b, b.c[0] + dx * 0.25, b.c[2] + dz * 0.25, room)); return true; }
  if (id === 'raise' || id === 'lower') { put(sizeRock(b, 1, id === 'raise' ? 0.25 : -0.25, room)); return true; }
  if (id === 'remove') { put(null); return true; }
  return false;
}
/** A rock is in hand. Every step of its way makes a new yard, so this has to outlive the listeners. */
export const rockHeld = () => !!drag;
