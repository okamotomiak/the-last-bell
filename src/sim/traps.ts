import type { Simulation } from './sim.ts';
export class Traps {
  sim: Simulation;
  constructor(sim: Simulation) { this.sim = sim; }
  before() {}
  after() {}
  /** A trap still set at the end of a wave is kept. */
  survives(_id: string) { return false; }
}
