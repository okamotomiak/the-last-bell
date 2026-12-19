import type { Rect } from '../sim/model.ts';

/** Visual surf line, in metres from the rocky shelves. The raised approach
 * through the bay and the far headland interrupt the open coast. */
export function offshore(yard: Rect, x: number, z: number) {
  const front = z - yard.z1;
  const headland = Math.min(front - 1.15, Math.abs(x) - 11);
  return Math.min(60 - front, Math.max(yard.x0 - x - 2.78, x - yard.x1 - 2.78, yard.z0 - z - 1.15, headland));
}
