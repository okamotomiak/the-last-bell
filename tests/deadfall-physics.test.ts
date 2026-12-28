import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { WALL, ghosts, place } from '../src/game/editing.ts';
import { SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { plan } from '../src/sim/layout.ts';
import type { Deadfall } from '../src/sim/model.ts';
import { Simulation } from '../src/sim/sim.ts';

const yard = siegeScenario({ ...SIEGE0, people: { ...SIEGE0.people, footman: 11 }, bell: true, engines: [], duration: 23 });

// Keep this close-range trap demonstration timed to the same first volley of arrows.
yard.entry = SCENARIOS.sandbox.entry;

// Recreate the sandbox demonstration through the same brush a player uses.
function setup(deadfall: Deadfall) {
  const line = [2.15, -2.15, 3.17, -3.17, 4.19, -4.19];
  const bp = plan(
    { ...yard, seed: 5 },
    [],
    null,
    line.map((x) => ['archer', x, -4.1]),
  );
  const spot = { x: 0, z: 1.5, yaw: 0, roll: 0 };
  const g = ghosts(
    {
      tool: 'logroll',
      wall: { ...WALL, deadfall, stones: 3 },
      yaw: 0,
      roll: null,
      lift: 0,
      fastenWith: 'iron',
    },
    spot,
    spot,
    bp,
    yard,
  );
  assert.equal(g[0].error, null);
  return place(g, yard, 'iron')(bp);
}

for (const kind of ['grate', 'chute'] as const) {
  test(kind + ' trips once and its own moving load takes down a raider', () => {
    const bp = setup(kind),
      deck = bp.pieces.find((p) => p.sling)!;
    const sources = kind === 'grate' ? [deck.id] : bp.pieces.filter((p) => p.cargo === deck.id).map((p) => p.id);
    const sim = new Simulation(RAPIER, bp, yard);
    try {
      while (!sim.ended && sim.tick < 510) sim.step();
      const { events } = sim.drain();
      const releases = events.filter((e) => e.type === 'release' && e.id === deck.id);
      assert.equal(releases.length, 1);
      assert.match(releases[0].inferred ?? '', /tripped the wire/i);
      assert.ok(
        events.some(
          (e) =>
            e.tick > releases[0].tick &&
            (e.type === 'down' || e.type === 'fall') &&
            e.id.startsWith('footman-') &&
            sources.includes(e.other ?? ''),
        ),
      );
    } finally {
      sim.free();
    }
  });

  test(kind + ' loses its catch with a broken support and falls free when both posts are gone', () => {
    const bp = setup(kind),
      [left, right, deck] = bp.pieces;
    const sim = new Simulation(RAPIER, bp, { ...yard, groups: [], objective: false, repel: false });
    try {
      for (let i = 0; i < 25; i++) sim.step();
      assert.ok(sim.survey().pieces.some((p) => p.id === deck.id));
      sim.damage(sim.body(left.id)!, 2, 'test', 'Split');
      assert.equal(sim.drain().events.filter((e) => e.type === 'release' && e.id === deck.id).length, 1);
      sim.discard(sim.body(right.id)!);
      for (let i = 0; i < 180; i++) sim.step();
      const boards = sim.bodies.filter((b) => !b.gone && b.id.startsWith(deck.id));
      assert.ok(boards.some((b) => sim.pos(b)[1] < 1));
      assert.ok(!sim.survey().pieces.some((p) => p.sling || p.cargo));
    } finally {
      sim.free();
    }
  });
}
