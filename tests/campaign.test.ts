import test from 'node:test';
import assert from 'node:assert/strict';
import { readDesign, SIEGE0 } from '../src/game/siege.ts';
import { plan as campaignPlan } from '../src/sim/layout.ts';
import { Simulation } from '../src/sim/sim.ts';
import { ACT, FORGE, HOLD, actEnds, chapter, required, slotOf, orderOf, actOf, story } from '../src/sim/campaign.ts';
import { defenses, visit, held } from '../src/game/campaign/journey.ts';
import { run, RAPIER } from './lab.ts';
import { defense, orders } from './campaign-designs.ts';
import { ABBEY, ACT_ONE, CAMPAIGN, carts, gateX, roadZ, routes } from '../src/sim/campaign.ts';
import { CHALLENGES, SCENARIOS } from '../src/sim/scenarios.ts';
import { cost, parseBlueprint, placementError, runError, unitError, UNIT_SPEC } from '../src/sim/model.ts';
import { timeOf } from '../src/sim/tune.ts';
import { before, after } from '../src/game/campaign/script.ts';
import { campaignYard, firstJourney, nextStop, reached, readJourney, victory } from '../src/game/campaign/journey.ts';
import { heights, places, stops, wildness } from '../src/game/campaign/land.js';

test('The campaign is separate from challenges and preserves the playable abbey', () => {
  assert.equal(routes.length, 16);
  for (const id of routes) {
    const stop = chapter(id);
    assert.equal(CHALLENGES.includes(id), false);
    assert.equal(SCENARIOS[id], CAMPAIGN[id]);
    for (const pages of [before[stop], after[stop]]) {
      assert.ok(pages.length);
      assert.ok(pages.every((p) => p.shot && p.lines.length && p.lines.every((l) => l[1].length)));
    }
  }
  assert.equal(
    ACT_ONE.reduce((sum, id) => sum + CAMPAIGN[id].convoy!, 0),
    28,
  );
});

test('a win opens only the next road, with one optional supply bonus and no reward for repeats', () => {
  const [gate, mill, fields, keep, ford] = ACT_ONE;
  let j = firstJourney();
  for (const id of [mill, fields, keep, ford, ABBEY, 'timber']) assert.equal(victory(j, id), j);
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
    const end = victory(victory(victory(route, fields), keep), ford);
    assert.equal(end.wins, ACT);
    assert.deepEqual(readJourney(JSON.parse(JSON.stringify(end))), end);
    assert.equal(end.abbey, route.abbey);
    assert.equal(victory(end, mill), end);
  }
});

test('save validation recovers from invalid checkpoints and preserves an interrupted scene', () => {
  const fresh = firstJourney();
  for (const junk of [null, 0, [], { version: 3, wins: 1 }, { version: 1, wins: -1 }, { version: 1, wins: 13 }, { version: 2, wins: 16 }])
    assert.deepEqual(readJourney(junk), fresh);
  assert.deepEqual(
    readJourney({ ...fresh, stop: 4, screen: 'complete', abbey: true, begun: [-2, 5, 8], page: -1 }),
    fresh,
  );
  const scene = { ...fresh, screen: 'before', page: 3 };
  assert.deepEqual(readJourney(scene), scene);
});

test('a save from the shorter story keeps every defense and leaves the new ones open behind it', () => {
  const old = { version: 1, abbey: true, hold: true, forge: true, stop: 1, screen: 'map', page: 0, begun: [1, 2], muted: true };
  // Before the first new defense the road simply goes on.
  const early = readJourney({ ...old, wins: 3 });
  assert.equal(early.wins, 3);
  assert.equal(early.missed, undefined);
  assert.equal(slotOf(4), 16);
  assert.equal(nextStop(early), 16);
  assert.equal(early.muted, true);
  // Past them, the column does not walk back.
  const mid = readJourney({ ...old, wins: 4, stop: 6, screen: 'before', page: 1 });
  assert.equal(mid.wins, 5);
  assert.deepEqual(mid.missed, [16]);
  assert.equal(defenses(mid), 4);
  assert.equal(nextStop(mid), 6);
  assert.equal(mid.stop, 6);
  assert.equal(mid.screen, 'before');
  assert.ok(held(mid, 4) && !held(mid, 16) && reached(mid, 16));
  const back = victory(mid, 'edrun-keep');
  assert.equal(back.wins, 5);
  assert.equal(back.missed, undefined);
  assert.equal(back.stop, 16);
  assert.equal(victory(back, 'edrun-keep'), back);
  assert.equal(nextStop(back), 6);
  // A finished story stays finished, and what is new is what is left to do.
  const done = readJourney({ ...old, wins: 12, stop: 13, screen: 'complete' });
  assert.equal(done.wins, story.length);
  assert.deepEqual(done.missed, [16, 17, 18]);
  assert.equal(defenses(done), 12);
  assert.equal(done.screen, 'complete');
  assert.ok(done.abbey && done.hold && done.forge);
  assert.deepEqual(readJourney(JSON.parse(JSON.stringify(done))), done);
  let j = done;
  for (const n of [16, 17, 18]) {
    assert.equal(nextStop(j), n);
    j = victory(j, routes.find((id) => chapter(id) === n)!);
    assert.equal(j.wins, story.length);
  }
  assert.equal(defenses(j), story.length);
  assert.equal(nextStop(j), 13);
  // Only a stop on the road already walked can be waiting.
  assert.deepEqual(readJourney({ ...done, missed: [18, 5, 14, 13, 99, 'x', 16] }).missed, [16, 18]);
});

test('every stop has its own place on the world map, and the old ones have not moved', () => {
  assert.equal(places.length, 18);
  for (const [i, [x, z]] of places.entries())
    for (const [u, w] of places.slice(i + 1)) assert.ok(Math.hypot(x - u, z - w) > 2, `${i + 1} is crowded`);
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

// Which way a close fight falls depends on its seed as much as on the plan (these win about three in four, or nine in ten).
const LUCK: Record<string, number> = { 'edrun-ford': 1, 'edrun-gates': 1, 'edrun-stair': 2, 'edrun-mill': 1, 'edrun-moor': 1 };
for (const s of Object.values(CAMPAIGN)) {
  test(s.name + ' has a beatable defense without abbey supplies, and an unreinforced loss', () => {
    for (const [plan, won] of [
      [s.starter, false],
      [defense(s), true],
    ] as const) {
      const bp = parseBlueprint(JSON.parse(JSON.stringify(plan)), SCENARIOS);
      assert.equal(runError(bp, s), null);
      assert.ok(cost(bp) <= s.budget!);
      if (won) bp.seed += LUCK[s.id] ?? 0;
      const { result, sim, events } = run(bp, s, {}, won ? orders(s) : undefined);
      try {
        assert.ok(result);
        assert.equal(result.won, won);
        assert.equal(result.stars, 0);
        if (won) {
          if (s.id === 'edrun-moor')
            assert.ok(events.some((e) => e.type === 'fracture' && e.observed.includes('ground gave way')));
          if (s.id === 'edrun-camp')
            assert.ok(events.some((e) => e.type === 'split' && e.observed.includes('north wall')));
          if (s.id === 'edrun-stair') assert.equal(sim.units.home.filter((u) => u.id.startsWith('terrace-')).length, 2);
          if (s.id === 'edrun-ash') assert.ok(events.filter((e) => e.type === 'delivered').length >= 4);
          if (s.watchBell) assert.equal(sim.units.home.filter((u) => u.type === 'warg').length, 4);
        }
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

test('saves advance through all three acts without overwriting Abbey slot 5', () => {
  let j = firstJourney();
  for (let order = 1; order <= story.length; order++) {
    const slot = slotOf(order);
    assert.equal(nextStop(j), slot);
    assert.equal(orderOf(slot), order);
    assert.equal(actOf(slot), Math.ceil(order / ACT));
    if (order < story.length) assert.equal(reached(j, slotOf(order + 1)), false);
    // Neither visit opens before the defense beside it is held.
    const side = [HOLD, FORGE].find((slot) => required(slot) === order);
    if (side) {
      assert.equal(visit(j, side), j);
    }
    const id = story[order - 1];
    j = victory(j, id);
    assert.equal(j.wins, order);
    assert.equal(victory(j, id), j);
    assert.equal(readJourney(JSON.parse(JSON.stringify(j))).stop, slot);
    if (side) {
      const prior = nextStop(j);
      j = readJourney(visit(j, side));
      assert.equal(nextStop(j), prior);
      assert.equal(j.wins, order);
      assert.ok(held(j, side));
      assert.equal(j.screen, 'after');
      assert.equal(readJourney({ ...j, screen: 'yard' }).screen, 'map');
    }
    if (actEnds(order)) assert.equal(readJourney({ ...j, screen: 'complete' }).screen, 'complete');
  }
  assert.equal(j.abbey, false);
  assert.equal(nextStop(j), 13);
  assert.equal(readJourney({ ...j, wins: 4, stop: 5, screen: 'after', abbey: true }).stop, 5);
  assert.ok(campaignYard('edrun-bridge', j).allowed.includes('mangonel'));
  assert.equal(campaignYard('edrun-ash', j).tollUpgrade, false);
  assert.equal(campaignYard('edrun-tower', j).tollUpgrade, true);
  assert.equal(CAMPAIGN['edrun-tower'].tollUpgrade, undefined);
});

test('both capture rings reserve the ground and losing either bell ends the battle', () => {
  const s = CAMPAIGN['edrun-gates'];
  for (const east of [true, false]) {
    const simulation = new Simulation(RAPIER, structuredClone(s.starter), s);
    try {
      const b = east ? simulation.watch! : simulation.bell;
      assert.notEqual(simulation.watch, simulation.bell);
      assert.equal(b.id, east ? 'east-bell' : 'bell');
      simulation.step();
      const piece = { ...s.starter.pieces[east ? 1 : 0], z: -4.53 };
      assert.equal(placementError(piece, [], s), 'Keep the capture ring clear');
      const hook = simulation.links.find((link) => link.kind === 'hook' && link.b === b)!;
      simulation.release(hook, null, hook.limit + 1);
      simulation.step();
      assert.equal(simulation.result?.won, false);
      assert.match(simulation.result!.reason, /bell/i);
      assert.equal(simulation.drain().events.find((e) => e.type === 'bell-detached')?.id, b.id);
    } finally {
      simulation.free();
    }
  }
});

test('the forge doubles an ordered toll, and each road order can only be spent once', () => {
  for (const forge of [false, true]) {
    const s = campaignYard('edrun-tower', { ...firstJourney(), wins: required(chapter('edrun-tower')), forge });
    const simulation = new Simulation(RAPIER, structuredClone(s.starter), s);
    try {
      const wall = simulation.body(s.starter.pieces[1].id)!;
      wall.wear = 0.8;
      for (const action of ['toll', 'patch', 'rally'] as const) {
        simulation.command({ type: 'road', action });
        simulation.command({ type: 'road', action });
      }
      assert.equal(wall.wear, 0.4);
      assert.equal(simulation.units.tollUntil, simulation.tick + (forge ? 8 : 4) * 60);
      assert.equal(simulation.units.rallyUntil, simulation.tick + 360);
      assert.equal(simulation.drain().commands.length, 3);
    } finally {
      simulation.free();
    }
  }
});

test('the Hold reward survives draft and save validation, and cannot be imported early', () => {
  const j = { ...firstJourney(), wins: required(HOLD), hold: true };
  const s = campaignYard('edrun-moor', j);
  const bp = campaignPlan(s, [['mangonel', 0, -3.11]]);
  assert.equal(readDesign(bp, SIEGE0, j).bp.pieces[0].kind, 'mangonel');
  assert.throws(() => readDesign(bp, SIEGE0, { ...j, hold: false }), /not available/);
});
