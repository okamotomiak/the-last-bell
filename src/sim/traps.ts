// Traps the defender lays before a siege.
import type { V3 } from './model.ts';
import type { Simulation } from './sim.ts';
export class Traps {
  sim: Simulation;
  constructor(sim: Simulation) { this.sim = sim; }
  before() {}
  after() {}
  /** Sprung or spotted traps raiders now steer around. cost is added to walking cost per cell. */
  known(): { x: number; z: number; r: number; cost: number }[] { return []; }
  /** Sets light to oil at p. Returns true when there was some. */
  torch(_p: V3, _by: string): boolean { return false; }
  /** A trap still set at the end of a wave is kept. */
  survives(_id: string) { return false; }
}
