import { MOAT, type Rect, type Scenario } from '../sim/model.ts';
import { hash } from '../sim/math.ts';

/** Rivers that run shallow over stones where people cross. */
export const fords = (s: Pick<Scenario, 'id' | 'ground' | 'village'>) => s.ground === 'ford' || s.id === 'long' && s.village?.map === 'ford';
/** Height of the drawn water. A river with fords is full to just under its banks. */
export const waterline = (s: Pick<Scenario, 'id' | 'ground' | 'village'>) => fords(s) ? -0.12 : MOAT.water;

/** Where the ice shelf before Frostharbor breaks off into the bay. */
export function iceFront(x: number) {
  const at = (w: number, s: number) => { const i = Math.floor(x / w), t = x / w - i, u = t * t * (3 - 2 * t); return hash(i, s) * (1 - u) + hash(i + 1, s) * u; };
  return 47.5 + 7 * at(13, 5) + 2 * at(3.1, 6) + 0.05 * Math.abs(x);
}

/** Visual surf line, in metres from the rocky shelves. The raised approach
 * through the bay and the far headland interrupt the open coast. */
export function offshore(yard: Rect, x: number, z: number) {
  const front = z - yard.z1;
  const headland = Math.min(front - 1.15, Math.abs(x) - 11);
  return Math.min(60 - front, Math.max(yard.x0 - x - 2.78, x - yard.x1 - 2.78, yard.z0 - z - 1.15, headland));
}
