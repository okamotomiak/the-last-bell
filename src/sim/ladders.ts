// Ladders: carried, raised, climbed, pushed away.
import type { Blow, Body, Simulation } from './sim.ts';
export class Ladders {
  sim: Simulation;
  constructor(sim: Simulation) { this.sim = sim; }
  before() {}
  struck(_b: Body, _f: Blow) {}
}
