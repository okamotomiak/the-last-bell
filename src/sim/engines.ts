// Siege engines on both sides.
import type { EngineType, V3 } from './model.ts';
import type { Blow, Body, Simulation } from './sim.ts';

/** Ground a loaded engine is about to hit. `eta` is the landing tick. People keep `r` clear of `to`, and of the line for flat shots. */
export interface Lane { id: string; side: 'raid' | 'home'; from: V3; to: V3; r: number; flat: boolean; eta: number }
export interface Engine {
  id: string; b: Body; type: EngineType; side: 'raid' | 'home'; hp: number; maxHp: number; alive: boolean;
  /** hands needed to work it, and who has the job. People fill `crew`; engines.ts reads who is actually at a seat. */
  need: number; crew: string[];
}
export class Engines {
  sim: Simulation; list: Engine[] = [];
  constructor(sim: Simulation) { this.sim = sim; }
  before() {}
  after() {}
  struck(_b: Body, _f: Blow) {}
  find(id: string | null) { return this.list.find(e => e.id === id); }
  /** Where hand number i stands, in world space, following the engine as it rolls. */
  seat(_e: Engine, _i: number): V3 { return [0, 0, 0]; }
  lanes(): Lane[] { return []; }
  /** Nearest live engine of that side short of hands within `range` of p. */
  vacancy(_side: 'raid' | 'home', _p: V3, _range: number): Engine | null { return null; }
  /** Axes, torches and fire. Returns true when it was wrecked. */
  damage(_e: Engine, _amount: number, _by: string, _how: string): boolean { return false; }
  /** A guard tips a rock from a pile onto a point below. Returns false when the pile is empty or the point is out of reach. */
  tip(_e: Engine, _at: V3, _by: string): boolean { return false; }
  threat() { return false; }
}
