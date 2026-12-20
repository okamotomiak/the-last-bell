import type RAPIER from '@dimforge/rapier3d-compat';
import type { Blueprint, Scenario } from './model.ts';
import { Simulation } from './sim.ts';
import { SETTLE } from './tune.ts';

export interface Stress {
  pieces: Map<string, number>;
  ties: Map<string, number>;
  slipped: Set<string>;
}
export function testBuild(R: typeof RAPIER, b: Blueprint, s: Scenario): Stress {
  // Only gravity, contact and self-weight. Never advance the real raid or village.
  const sim = new Simulation(R, b, {
    ...s,
    village: undefined,
    convoy: undefined,
    groups: [],
    impacts: [],
    engines: [],
    repel: false,
    objective: false,
  });
  const pieces = new Map<string, number>(),
    ties = new Map<string, number>(),
    slipped = new Set<string>();
  try {
    for (let i = 0; i < SETTLE; i++) {
      sim.step();
      if (i < SETTLE - 15) continue;
      for (const l of sim.links)
        if (!l.b.frame && l.kind !== 'hook') ties.set(l.id, Math.max(ties.get(l.id) ?? 0, sim.flex(l) / l.limit));
      for (const body of sim.bodies)
        if (!body.gone && !body.frame) pieces.set(body.id, Math.max(pieces.get(body.id) ?? 0, body.load));
    }
    for (const p of b.pieces) {
      const body = sim.body(p.id);
      if (!body || body.gone || (body.shifted && !['gate', 'bridge'].includes(body.kind))) {
        slipped.add(p.id);
        pieces.set(p.id, 1);
      }
    }
    for (const f of b.fastenings)
      if (!sim.links.some((l) => l.id === f.id)) {
        ties.set(f.id, 1);
        pieces.set(f.a, 1);
        pieces.set(f.b, 1);
      }
    return { pieces, ties, slipped };
  } finally {
    sim.free();
  }
}
