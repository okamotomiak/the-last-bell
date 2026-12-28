import RAPIER from '@dimforge/rapier3d-compat';
import type { Blueprint, Scenario } from './model.ts';
import { raidPaths } from './raidPaths.ts';
import { Simulation } from './sim.ts';

const ready = RAPIER.init();
self.onmessage = async ({ data }: MessageEvent<{ bp: Blueprint; scenario: Scenario; id: number }>) => {
  const { bp, scenario, id } = data;
  try {
    await ready;
    // Only the worker's copy moves. Two opening ticks survey the ground
    // and populate danger costs before anyone marches into the yard.
    const sim = new Simulation(RAPIER, bp, scenario);
    try {
      sim.step();
      sim.step();
      self.postMessage({ id, paths: raidPaths(sim) });
    } finally {
      sim.free();
    }
  } catch {
    self.postMessage({ id, paths: null });
  }
};
