import test from 'node:test';
import assert from 'node:assert/strict';
import { run } from './lab.ts';
import { defense } from './campaign-designs.ts';
import { ABBEY, ACT_ONE, CAMPAIGN, carts, gateX, roadZ, routes } from '../src/sim/campaign.ts';
import { CHALLENGES, SCENARIOS } from '../src/sim/scenarios.ts';
import { cost, parseBlueprint, runError, unitError, UNIT_SPEC } from '../src/sim/model.ts';
import { timeOf } from '../src/sim/tune.ts';
import { before, after } from '../src/game/campaign/script.ts';
import { campaignYard, firstJourney, nextStop, reached, readJourney, victory } from '../src/game/campaign/journey.ts';
import { heights, stops, wildness } from '../src/game/campaign/land.js';

test('Act I is a separate story with a playable optional stop', () => {
  assert.equal(routes.length, 5);
  for (const [i, id] of routes.entries()) {
    assert.equal(CHALLENGES.includes(id), false);
    assert.equal(SCENARIOS[id], CAMPAIGN[id]);
    for (const pages of [before[i + 1], after[i + 1]]) {
      assert.ok(pages.length);
      assert.ok(pages.every((p) => p.shot && p.lines.length && p.lines.every((l) => l[1].length)));
    }
  }
  assert.equal(
    ACT_ONE.reduce((sum, id) => sum + CAMPAIGN[id].convoy!, 0),
    22,
  );
});

test('a win opens only the next road, with one optional supply bonus and no reward for repeats', () => {
  const [gate, mill, fields, ford] = ACT_ONE;
  let j = firstJourney();
  for (const id of [mill, fields, ford, ABBEY, 'timber']) assert.equal(victory(j, id), j);
  j = victory(j, gate);
  assert.equal(victory(j, gate), j);
  assert.equal(reached(j, 5), false);
  j = victory(j, mill);
  assert.equal(reached(j, 5), true);
  assert.equal(nextStop(j), 3);
  const helped = victory(j, ABBEY);
  assert.equal(victory(helped, ABBEY), helped);
  assert.equal(nextStop(helped), 3);
  for (const id of routes) {
    assert.equal(campaignYard(id, j), CAMPAIGN[id]);
    assert.equal(
      campaignYard(id, helped).budget,
      CAMPAIGN[id].budget! + (id === fields || id === ford ? UNIT_SPEC.archer.cost : 0),
    );
  }
  for (const route of [j, helped]) {
    const end = victory(victory(route, fields), ford);
    assert.equal(end.wins, 4);
    assert.deepEqual(readJourney(JSON.parse(JSON.stringify(end))), end);
    assert.equal(end.abbey, route.abbey);
    assert.equal(victory(end, mill), end);
  }
});

test('save validation recovers from invalid checkpoints and preserves an interrupted scene', () => {
  const fresh = firstJourney();
  for (const junk of [null, 0, [], { version: 2, wins: 1 }, { version: 1, wins: -1 }, { version: 1, wins: 99 }])
    assert.deepEqual(readJourney(junk), fresh);
  assert.deepEqual(readJourney({ ...fresh, stop: 4, screen: 'complete', abbey: true, begun: [-2, 5, 8], page: -1 }), fresh);
  const scene = { ...fresh, screen: 'before', page: 3 };
  assert.deepEqual(readJourney(scene), scene);
});

test('wilderness is repeatable and excludes settlement footprints and roads', () => {
  for (const i of [0, 1, 2, 12]) assert.equal(wildness(stops[i][0], stops[i][1], 10), 0);
  assert.equal(wildness(48, -28, 0), 0);
  assert.equal(wildness(48, -28, 12), 1);
  const a = heights(),
    b = heights();
  assert.ok(a.values.every(Number.isFinite));
  assert.deepEqual(a.values, b.values);
});

for (const s of Object.values(CAMPAIGN)) {
  test(s.name + ' has a beatable defense without abbey supplies, and an unreinforced loss', () => {
    for (const [plan, won] of [
      [s.starter, false],
      [defense(s), true],
    ] as const) {
      const bp = parseBlueprint(JSON.parse(JSON.stringify(plan)), SCENARIOS);
      assert.equal(runError(bp, s), null);
      assert.ok(cost(bp) <= s.budget!);
      const { result, sim } = run(bp, s);
      try {
        assert.ok(result);
        assert.equal(result.won, won);
        assert.equal(result.stars, 0);
        assert.equal(carts(s, timeOf(result.tick)).cleared === s.convoy, won);
      } finally {
        sim.w.free();
      }
    }
  });
  test(s.name + ' carts stay in sync with the gate, including after a rewind', () => {
    assert.equal(
      unitError({ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: roadZ, yaw: 0 }, [], [], s),
      'Keep the cart road clear',
    );
    for (const sec of [-1, 0, s.duration / 2, s.duration, s.duration + 1, 3]) {
      const c = carts(s, sec);
      assert.equal(c.wagons.filter((w) => w.x <= gateX - 1.12 + 0.00001).length, c.cleared);
    }
  });
}
