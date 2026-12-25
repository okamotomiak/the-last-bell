import assert from 'node:assert/strict';
import test from 'node:test';
import { ghosts, place, spotFor, type Brush } from '../src/game/editing.ts';
import { readDesign, siegeScenario, SIEGE0 } from '../src/game/siege.ts';
import { plan } from '../src/sim/layout.ts';
import { aabbHalf, obb, placementError, unitError } from '../src/sim/model.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SETTLE } from '../src/sim/tune.ts';
import { RAPIER } from './lab.ts';

for (const large of [false, true]) {
  const siege = { ...SIEGE0, large, engines: [], bell: true };
  const sc = siegeScenario(siege);
  const empty = plan(sc, []);
  const post: Brush = { tool: 'post', yaw: 0, roll: null, lift: 0, fastenWith: 'rope' };
  const aim = (x: number, tool: Brush['tool'] = 'post') => spotFor({ ...post, tool }, { x, z: 0, y: 0, id: null, n: [0, 1, 0] }, empty, sc);
  const width = sc.yard.x1 - sc.yard.x0;

  // Stone rows stop at 24 pieces, so the 28 m yard takes two drags of those.
  for (const tool of ['post', 'stone', 'block', 'gate'] as const) if (!large || tool === 'post' || tool === 'gate')
    test(`A row of ${tool}s across the ${width} m Sandbox runs into the bank at both ends`, () => {
      const half = aabbHalf(obb({ kind: tool, x: 0, y: 0, z: 0, yaw: 0 }))[0];
      // aimed at the bank, at the yard's edge, and a little short of it
      for (const [from, to] of [[-1.05, 1.05], [1, -1], [-1, 1], ...(tool === 'gate' ? [] : [[-0.96, 0.96], [0.93, -0.95]])]) {
        const line = ghosts({ ...post, tool }, aim(from * sc.yard.x1, tool), aim(to * sc.yard.x1, tool), empty, sc);
        let built = place(line.filter(g => !g.error), sc)(empty);
        // people climb over a single course, so stone gets a second one straight on top
        if (tool === 'stone' || tool === 'block') built = { ...built, pieces: [...built.pieces, ...built.pieces.map((p, i) => ({ ...p, id: `${tool}-${built.pieces.length + i + 1}`, y: p.y * 3 }))] };
        const { bp } = readDesign({ ...built, siege }, SIEGE0), at = bp.pieces.map(p => p.x);
        const slit = tool === 'post' || tool === 'stone' ? 0.01 : 0.45; // wide pieces may leave less than anyone can pass
        assert.ok(Math.min(...at) - half <= sc.yard.x0 + slit && Math.max(...at) + half >= sc.yard.x1 - slit, `${tool} ${from} ${to}`);
        const sim = new Simulation(RAPIER, bp, sc);
        try {
          for (let t = 0; t < SETTLE; t++) sim.step();
          for (const r of [0.25, 0.35]) assert.equal(sim.nav.path(0, 5, 0, -4, r, 0, 4).ok, false, `${tool} ${from} ${to}`);
        } finally { sim.free(); }
      }
      assert.equal(placementError({ id: 'x', kind: tool, x: sc.build.x1, y: 1.2, z: 0, yaw: 0 }, [], sc), 'Outside the build area');
    });

  test(`Nobody stands or walks in the bank of the ${width} m Sandbox`, () => {
    assert.equal(unitError({ id: 'archer-1', kind: 'archer', x: sc.yard.x1 + 0.5, y: 0, z: 0, yaw: 0 }, [], [], sc), 'Outside the yard');
    const sim = new Simulation(RAPIER, empty, { ...sc, groups: [{ t: 0, count: 6 }] });
    try {
      for (let t = 0; t < SETTLE + 120; t++) sim.step();
      const men = sim.units.list.filter(u => u.side === 'raid'); assert.ok(men.length);
      for (const u of men) u.b.rb.setLinvel({ x: 40, y: 4, z: 0 }, true);
      for (let t = 0; t < 60; t++) { sim.step(); for (const u of men) if (!u.b.gone) assert.ok(u.x <= sc.yard.x1); }
    } finally { sim.free(); }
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
