import assert from 'node:assert/strict';
import test from 'node:test';
import { readSiege, siegeScenario, SIEGE0 } from '../src/game/siege.ts';
import { plan } from '../src/sim/layout.ts';
import { Simulation } from '../src/sim/sim.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { HZ, SETTLE } from '../src/sim/tune.ts';
import { RAPIER } from './lab.ts';

const survival = survivalScenario(newSurvival('normal', 5));
for (const large of [false, true]) {
  const size = large ? 'large' : 'standard';
  test('The ' + size + ' Sandbox keeps Survival’s approach clear of the build area', () => {
    for (const shape of ['open', 'mouth', 'stair', 'custom'] as const) {
      const s = siegeScenario(readSiege({ ...SIEGE0, large, shape, moat: true }));
      assert.equal(s.entry.z0 - s.build.z1, survival.entry.z0 - survival.build.z1);
      assert.equal(s.entry.z1, s.yard.z1);
      assert.equal(s.build.z1, large ? 7 : 6);
      assert.equal(s.moats![0].z1, s.build.z1 - .5);
      assert.deepEqual(s.groups, [{ type: 'footman', t: 0, count: 8 }]);
    }
  });

  test('The ' + size + ' Sandbox spawns at the marked camp and advances with the engines', t => {
    const s = siegeScenario({ ...SIEGE0, large, bell: true });
    const sim = new Simulation(RAPIER, plan(s, []), s);
    t.after(() => sim.free());
    const cart = sim.engines.find('catapult-1')!;
    const start = sim.pos(cart.b)[2];
    assert.equal(start, s.engines![0].from);
    assert.ok(start > s.build.z1 + 12 && start < s.entry.z0);
    for (let i = 0; i < SETTLE + 2; i++) sim.step();
    const first = sim.units.raiders.filter(u => u.type === 'footman');
    assert.equal(first.length, 3);
    assert.ok(first.every(u => u.z >= s.entry.z0 && u.z <= s.entry.z1));
    for (let i = 0; i < 3 * HZ; i++) sim.step();
    assert.ok(sim.pos(cart.b)[2] < start - 2);
    assert.ok(first.every(u => u.z > s.build.z1 && u.z < s.entry.z0));
    while (!sim.ended && sim.tick < SETTLE + 22 * HZ && !first.some(u => u.z < s.build.z1)) sim.step();
    assert.ok(first.some(u => u.z < s.build.z1));
  });
}

test('Mobile engines march from camp while trebuchets stay behind it', () => {
  const s = siegeScenario({ ...SIEGE0, engines: [{ type: 'ram', at: -1 }, { type: 'trebuchet', at: 0 }] });
  const [ram, trebuchet] = s.engines!;
  assert.ok(ram.from! > ram.z && ram.from! < s.entry.z0);
  assert.equal(trebuchet.from, undefined);
  assert.ok(trebuchet.z > s.entry.z1);
});
