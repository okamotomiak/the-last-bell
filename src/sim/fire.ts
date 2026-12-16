// Flames: catching, spreading, burning through, and being put out.
import type { V3 } from './model.ts';
import type { Body, Simulation } from './sim.ts';
export class Fire {
  sim: Simulation;
  constructor(sim: Simulation) { this.sim = sim; }
  step() {}
  /** A fire arrow landed at p, on body b if it hit wood. */
  spark(_p: V3, _b: Body | null, _by: string) {}
  ignite(_b: Body, _by: string) {}
  /** Water or a blanket. amount 1 puts out a full blaze. */
  douse(_b: Body, _amount: number, _by: string) {}
  /** Places too hot to walk, for both sides. */
  spots(): { p: V3; r: number; heat: number }[] { return []; }
}
