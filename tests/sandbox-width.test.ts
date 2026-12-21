import assert from 'node:assert/strict';
import test from 'node:test';
import { ghosts, place, spotFor, type Brush } from '../src/game/editing.ts';
import { readDesign, siegeScenario, SIEGE0 } from '../src/game/siege.ts';
import { plan } from '../src/sim/layout.ts';
import { placementError, SPEC } from '../src/sim/model.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SETTLE } from '../src/sim/tune.ts';
import { RAPIER } from './lab.ts';

for (const large of [false, true]) {
  const siege = { ...SIEGE0, large, engines: [], bell: true };
  const sc = siegeScenario(siege);
  const empty = plan(sc, []);
  const post: Brush = { tool: 'post', yaw: 0, roll: null, lift: 0, fastenWith: 'rope' };
  const aim = (x: number) => spotFor(post, { x, z: 0, y: 0, id: null, n: [0, 1, 0] }, empty, sc);
  const width = sc.yard.x1 - sc.yard.x0;

  test(`A snapped wall across the ${width} m Sandbox closes both flanks in either direction`, () => {
    for (const sign of [1, -1]) {
      const line = ghosts(post, aim(sign * sc.yard.x0), aim(sign * sc.yard.x1), empty, sc);
      assert.ok(line.every(g => !g.error));
      const built = place(line, sc)(empty);
      const { bp } = readDesign({ ...built, siege }, SIEGE0);
      assert.equal(bp.pieces.length, line.length);
      for (const end of [bp.pieces[0], bp.pieces.at(-1)!]) {
        assert.equal(Math.abs(end.x) + SPEC.post.size[0] / 2, sc.yard.x1);
        assert.equal(placementError({ ...end, x: Math.sign(end.x) * sc.yard.x1 }, [], sc), 'Outside the build area');
      }
      const sim = new Simulation(RAPIER, bp, sc);
      try {
        for (let t = 0; t < SETTLE; t++) sim.step();
        assert.equal(sim.nav.path(0, 5, 0, -4, .35, 0, 4).ok, false);
      } finally {
        sim.free();
      }
    }
  });

  test(`The ${width} m Sandbox still lets footmen flank a wall that stops short`, () => {
    const line = ghosts(post, aim(sc.yard.x0), aim(sc.yard.x1 - 2), empty, sc);
    const sim = new Simulation(RAPIER, place(line, sc)(empty), sc);
    try {
      for (let t = 0; t < SETTLE; t++) sim.step();
      const path = sim.nav.path(0, 5, 0, -4, .35, 0, 4);
      assert.ok(path.ok && path.cells.some(c => sim.nav.x(c) > sc.yard.x1 - 2));
    } finally {
      sim.free();
    }
  });
}
