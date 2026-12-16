// Siege engines on both sides.
import type { Blow, Body, Simulation } from './sim.ts';
export class Engines {
  sim: Simulation;
  constructor(sim: Simulation) { this.sim = sim; }
  before() {}
  after() {}
  struck(_b: Body, _f: Blow) {}
  threat() { return false; }
}
