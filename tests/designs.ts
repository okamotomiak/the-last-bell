import type { Kind, Blueprint, FastenKind } from '../src/sim/model.ts';
import { SCENARIOS, layout } from './yards.ts';
export type Put = [Kind, number, number, number?];
export const row = (k: Kind, n: number, x0: number, dx: number, z: number, yaw = 0): Put[] =>
  Array.from({ length: n }, (_, i) => [k, x0 + dx * i, z, yaw]);
export const D = (id: string, puts: Put[], f: FastenKind | null = 'rope'): Blueprint =>
  layout(id, 1, SCENARIOS[id].seed, puts, SCENARIOS[id].terrain, f);
