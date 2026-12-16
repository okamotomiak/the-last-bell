import type { V3 } from './model.ts';
import type { Body, Simulation } from './sim.ts';
export class Fire {
  sim: Simulation;
  constructor(sim: Simulation) { this.sim = sim; }
  step() {}
  /** A fire arrow landed at p, on body b if it hit wood. */
  spark(_p: V3, _b: Body | null, _by: string) {}
}
