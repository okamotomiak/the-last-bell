import type RAPIER from '@dimforge/rapier3d-compat';
import { add, dist, rot } from './math.ts';
import type { Blueprint, Scenario } from './model.ts';
import { Simulation } from './sim.ts';
import { linesFor } from './suspension.ts';
import { HZ, SETTLE } from './tune.ts';

type Swing = { state: 'held' | 'strained' | 'failed'; drift: number };

export interface Stress {
  pieces: Map<string, number>;
  ties: Map<string, number>;
  slipped: Set<string>;
  /** Peak travel in metres at either suspension point, keyed by the hanging piece. */
  swings?: Map<string, Swing>;
}
export function testBuild(R: typeof RAPIER, b: Blueprint, s: Scenario): Stress {
  const loads = b.pieces.filter((p) => p.sling);
  // The trial yard has no raid or economy. Leave defenders out of the swing
  // path so they can't absorb a hit or re-tie a broken support during the test.
  const sim = new Simulation(R, loads.length ? { ...b, units: [] } : b, {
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
    const lines = loads.map((load) => ({ load, stays: linesFor(load, b.pieces) }));
    const travel = new Map<string, number>(), released = new Set<string>();
    // A load saved without its catch swings immediately. Otherwise keep the
    // usual settling window, then cut just the catches, leaving both stays live.
    const unlatched = loads.some((p) => !b.fastenings.some((f) => f.a === p.id && f.b === 'ground'));
    const ticks = SETTLE + (loads.length ? 3 * HZ : 0);
    for (let i = 0; i < ticks; i++) {
      if (i === SETTLE) {
        for (const { load } of lines) {
          const latch = sim.links.find((l) => !l.a && l.b.id === load.id && l.kind === 'rope');
          if (latch) {
            released.add(latch.id);
            sim.release(latch, null, 0, 'Test swing');
          }
        }
      }
      sim.step();
      if (i < SETTLE - 15 && !unlatched) continue;
      for (const { stays } of lines)
        for (const { anchor, pivot, local } of stays) {
          const post = sim.body(anchor.id);
          if (!post) continue;
          const tip = add(sim.pos(post), rot(sim.rotation(post), local));
          travel.set(anchor.id, Math.max(travel.get(anchor.id) ?? 0, dist(tip, pivot)));
        }
      for (const l of sim.links)
        if (!l.b.frame && l.kind !== 'hook') ties.set(l.id, Math.max(ties.get(l.id) ?? 0, sim.flex(l) / l.limit));
      for (const body of sim.bodies)
        if (!body.gone && !body.frame) pieces.set(body.id, Math.max(pieces.get(body.id) ?? 0, body.load));
    }
    for (const p of b.pieces) {
      const body = sim.body(p.id);
      if (!body || body.gone || (body.shifted && !p.sling && !['gate', 'bridge'].includes(body.kind))) {
        slipped.add(p.id);
        pieces.set(p.id, 1);
      }
    }
    const broken = new Set<string>();
    for (const f of b.fastenings)
      if (!released.has(f.id) && !sim.links.some((l) => l.id === f.id)) {
        ties.set(f.id, 1);
        pieces.set(f.a, 1);
        pieces.set(f.b, 1);
        broken.add(f.a);
        broken.add(f.b);
      }
    if (!loads.length) return { pieces, ties, slipped };
    const swings = new Map<string, Swing>();
    for (const { load, stays } of lines) {
      const failed = stays.length !== 2 || slipped.has(load.id) ||
        stays.some(({ anchor }) => slipped.has(anchor.id) || broken.has(anchor.id));
      const drift = Math.max(0, ...stays.map(({ anchor }) => travel.get(anchor.id) ?? 0));
      // A tall post can sway at the tip while its centre stays put. Use the
      // same 18 cm displacement warning as the solver and the overlay's 60% band.
      const strained = drift >= 0.18 || stays.some(({ anchor }) => (pieces.get(anchor.id) ?? 0) >= 0.6);
      swings.set(load.id, { state: failed ? 'failed' : strained ? 'strained' : 'held', drift });
    }
    return { pieces, ties, slipped, swings };
  } finally {
    sim.free();
  }
}
