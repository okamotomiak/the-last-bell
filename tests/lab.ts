import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation, timeOf, type SimEvent, type SimOptions } from '../src/sim/sim.ts';
import type { Blueprint, Scenario } from '../src/sim/model.ts';
export { RAPIER };
await RAPIER.init();
export function run(bp: Blueprint, s: Scenario, opt: SimOptions = {}, each?: (sim: Simulation) => void, maxT = Infinity) {
  const sim = new Simulation(RAPIER, bp, s, opt),
    events: SimEvent[] = [],
    t0 = performance.now();
  let frames = 0,
    notes = 0;
  while (!sim.ended && timeOf(sim.tick) < maxT) {
    sim.step();
    each?.(sim);
    const d = sim.drain();
    events.push(...d.events);
    frames += d.frames.length;
    notes += d.notes.length;
  }
  const r = { result: sim.result, events, frames, notes, ms: performance.now() - t0, stats: sim.stats(), sim };
  return r;
}
/** Ticks of the first event of a type whose id and words match, or Infinity. */
export const first = (ev: SimEvent[], type: string, id = /./, words = /./) => ev.find(e => e.type === type && id.test(e.id) && words.test(`${e.observed} ${e.inferred ?? ''}`))?.tick ?? Infinity;
export const show = (e: SimEvent[]) =>
  e
    .map(
      (x) =>
        `${timeOf(x.tick).toFixed(2).padStart(6)} ${x.type.padEnd(13)} ${x.observed}${x.inferred ? ` (${x.inferred})` : ''}${x.power ? ' ' + Math.round(x.power) : ''}`,
    )
    .join('\n');
