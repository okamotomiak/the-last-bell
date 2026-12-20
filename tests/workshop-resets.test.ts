import { test } from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { blank, stock, designPlan } from '../src/game/designer.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { extractTrap, previewTrap } from '../src/game/trapPlans.ts';
import { Simulation } from '../src/sim/sim.ts';
import { assessTraps, captureTraps, resetTotal } from '../src/sim/trapRestoration.ts';
import { type Fitting } from '../src/sim/fittings.ts';
import { cost, pieceCost, fasteningCost, sizeOf, type Fastening, type Piece, type Blueprint } from '../src/sim/model.ts';
import { IDEAS, newVillage, readLong, longScenario, materialPrice } from '../src/sim/village.ts';
import { applyResult, buy, parseSurvival, newSurvival, fundTrap, rebuild, type SurvivalState } from '../src/sim/survival.ts';
await R.init();
function part(bp: Blueprint, k: Fitting, x: number, z: number, key = 1) {
  const p = stock(bp, k);
  p.x = x;
  p.z = z;
  p.y = sizeOf(p)[1] / 2;
  p.assembly = 'rig-' + key;
  p.designName = 'Test ' + key;
  bp.pieces.push(p);
  return p;
}
function weighted(bp: Blueprint, x: number, i: number) {
  const p: Piece = {
    id: 'stone-' + i,
    kind: 'stone',
    x,
    y: 0.25,
    z: 4,
    yaw: 0,
    cut: [1, 0.5, 0.5],
    assembly: 'rig-' + i,
    designName: 'Stone ' + i,
  };
  bp.pieces.push(p);
  return p;
}
function win(s: SurvivalState, after: ReturnType<Simulation['survey']>) {
  return applyResult(s, { won: true, tick: 500, reason: 'held', events: [], survey: after });
}
function carry(sim: Simulation) {
  const raw = { village: sim.realm!.save(), blueprint: { ...sim.bp, ...sim.survey() } };
  const { village, blueprint } = readLong(JSON.parse(JSON.stringify(raw)));
  return new Simulation(R, blueprint, longScenario(village));
}
function next(sim: Simulation, n = 1) {
  for (let i = 0; i < n; i++) sim.step();
}
function clear(sim: Simulation) {
  for (let i = 0; i < 30; i++) {
    for (const u of sim.units.list) if (u.side === 'raid' && !u.b.gone) sim.remove(u.b);
    next(sim, 6);
    if (!sim.realm!.s.raidPattern) return;
  }
  assert.fail('Raid has not cleared');
}
test('A saved workbench keeps unattached signal targets and plain sawn stock, never neighbouring traps', () => {
  const bp = blank(),
    trip = part(bp, 'trip', -2, 0),
    bow = part(bp, 'bow', 2, 0);
  const beam: Piece = {
    id: 'beam-1',
    kind: 'beam',
    cut: [1.5, 0.25, 0.3],
    x: 0,
    y: 0.125,
    z: 2,
    yaw: 0,
    sawn: true,
    assembly: 'rig-1',
  };
  bp.pieces.push(beam);
  trip.gear!.cords = [{ to: bow.id }];
  part(bp, 'alarm', 4, 0, 2);
  for (const p of [trip, bow, beam]) {
    const plan = extractTrap(bp, p.id, 'Lookout');
    assert.ok(plan?.workshop && plan.resetAfterRaid);
    assert.deepEqual(
      plan.pieces.map((q) => q.id),
      [trip.id, bow.id, beam.id],
    );
    assert.equal(plan.pieces[0].gear?.cords?.[0].to, bow.id);
  }
  beam.assembly = 'rig-3';
  assert.equal(extractTrap(bp, beam.id, 'Drawbar')?.pieces.length, 1);
});
test('Long Siege reload keeps slick position and remaining fire without replaying the spill', () => {
  const { village, blueprint } = newVillage('normal', 99);
  village.next = 0.01;
  const oil = part(blueprint, 'pitch', 2, 4);
  let sim = new Simulation(R, blueprint, longScenario(village));
  try {
    next(sim);
    sim.machines.tryPart(oil.id);
    const saved = sim.traps.spills();
    assert.equal(saved.length, 1);
    assert.equal(saved[0].remaining, 0);
    const reload = () => {
      const loaded = carry(sim);
      sim.free();
      sim = loaded;
    };
    reload();
    assert.deepEqual(sim.traps.spills(), saved);
    assert.ok(sim.traps.torch(saved[0].point, 'test'));
    next(sim, 16);
    const burning = sim.traps.spills()[0];
    assert.ok(burning.remaining > 0);
    reload();
    assert.deepEqual(sim.traps.spills(), [burning]);
    assert.equal(sim.body('slick-' + oil.id)?.fire, 1);
    next(sim, 3);
    assert.equal(sim.traps.spills()[0].remaining, burning.remaining - 3);
    assert.equal(sim.drain().events.filter((e) => e.device === 'slick').length, 0);
    clear(sim);
    assert.deepEqual(sim.traps.spills(), []);
  } finally {
    sim.free();
  }
});
test('A trip line fires a single physical bolt. Crossbow can hit, miss or hit a wall', () => {
  for (const what of ['hit', 'miss', 'wall']) {
    const bp = blank(),
      trip = part(bp, 'trip', 0, 1),
      bow = part(bp, 'bow', -3, 1);
    trip.gear!.cords = [{ to: bow.id }];
    bow.yaw = what === 'miss' ? 0 : 90;
    if (what === 'wall') part(bp, 'slide', -1.6, 1).yaw = 90;
    const t = new DesignTest(R, bp, [0, 0, 4.5]);
    try {
      const out = t.advance(245).data;
      const shots = out.shots.filter((q) => q.by === bow.id && Number.isFinite(q.end));
      assert.ok(t.sim.machines.state(trip.id)?.used, what);
      assert.equal(out.events.filter((e) => e.device === 'bolt').length, 1);
      assert.equal(shots.length, 1);
      if (what === 'hit') assert.match(shots[0].hit ?? '', /footman/);
      if (what === 'miss') assert.doesNotMatch(shots[0].hit ?? '', /footman/);
      if (what === 'wall') assert.equal(shots[0].hit, bp.pieces[2].id);
      assert.equal(t.advance(5, { id: bow.id, kind: 'test' }).data.shots.length, 0);
    } finally {
      t.free();
    }
  }
});
test('Casks shed physical mass, douse fire or leave oil that an existing fire can ignite', () => {
  for (const k of ['water', 'pitch'] as const) {
    const bp = blank(),
      cask = part(bp, k, 0, 0);
    const t = new DesignTest(R, bp);
    try {
      const s = t.sim;
      t.advance(80);
      const b = s.body(cask.id)!;
      const mass = b.rb.mass();
      const log: Piece = { id: 'post-1', kind: 'post', x: 1.5, y: 1.2, z: 0, yaw: 0 };
      s.raise(log);
      const other = s.body(log.id)!;
      if (k === 'water') other.fire = 0.9;
      s.machines.tryPart(cask.id);
      assert.ok(b.rb.mass() < mass - 100, k);
      assert.ok(Math.abs(b.rb.mass() - 24) < 0.001);
      if (k === 'water') assert.equal(other.fire, 0);
      else {
        const slick = s.body('slick-' + cask.id)!;
        assert.ok(slick);
        assert.equal(slick.fire, 0);
        assert.ok(s.traps.torch([0, 0, 0], log.id));
        assert.equal(slick.fire, 1);
      }
      assert.equal(s.machines.state(cask.id)?.used, true);
    } finally {
      t.free();
    }
  }
});
test('Two connected designs pay for a broken line once, recover loose stone and replace only the shattered one', () => {
  const bp = blank(),
    stone = weighted(bp, -1, 1),
    broken = weighted(bp, 1, 2);
  const f: Fastening = {
    id: 'rope-1',
    a: stone.id,
    b: broken.id,
    kind: 'rope',
    cable: { a: [0, 0, 0], b: [0, 0, 0], material: 'rope' },
  };
  bp.fastenings.push(f);
  const t = new DesignTest(R, bp);
  try {
    const s = t.sim,
      line = s.links.find((l) => l.id === f.id)!;
    s.release(line, null, line.limit * 2, 'Snapped');
    s.body(stone.id)!.rb.setTranslation({ x: -4, y: 0.3, z: 4 }, true);
    const q = s.body(broken.id)!;
    assert.ok(s.split(q, s.pos(q), 'ram-1', 12000, 'Impact'));
    const after = s.survey(),
      plan = captureTraps(bp);
    const bills = assessTraps(plan, after);
    assert.equal(bills.length, 1);
    assert.deepEqual(bills[0].lost, [broken.id]);
    assert.deepEqual(bills[0].ties, [f.id]);
    assert.equal(bills[0].credits, pieceCost(broken) + fasteningCost(f, bp.pieces));
    assert.ok(after.rubble.some((r) => r.recovered === stone.id));
    const game = newSurvival('normal', 8);
    Object.assign(game.blueprint, plan);
    const result = win(game, after);
    assert.equal(result.stones, game.stones + 14 - bills[0].stones);
    assert.equal(result.credits, game.credits + result.history[0].earned - bills[0].credits);
    assert.equal(result.blueprint.rubble.length, 0);
    assert.deepEqual(result.blueprint.pieces, game.blueprint.pieces);
    assert.equal(result.blueprint.fastenings.length, 1);
    assert.equal(parseSurvival(JSON.stringify(result)).credits, result.credits);
  } finally {
    t.free();
  }
});
test('Insufficient stone leaves a real choice, free reloads still happen and the choice survives another wave', () => {
  const game = newSurvival('normal', 19);
  game.stones = 0;
  game.credits = 1000;
  const a = weighted(game.blueprint, -3, 1),
    b = weighted(game.blueprint, 3, 2);
  // Each loss costs more than half of the 14 stones earned between waves.
  for (const p of [a, b]) {
    p.cut = [2, 1.3, 0.8];
    p.y = 0.65;
  }
  const bow = part(game.blueprint, 'bow', 0, 1, 3);
  const result = win(game, { pieces: [{ ...bow, motion: { used: true } }], fastenings: [], units: [], rubble: [] });
  assert.equal(result.pending?.length, 2, JSON.stringify(result.lastReset));
  assert.equal(result.lastReset!.count, 1);
  const copy = parseSurvival(JSON.stringify(result));
  assert.ok(!copy.blueprint.pieces.find((p) => p.id === bow.id)?.motion);
  assert.ok(!copy.broken?.pieces.length);
  assert.equal(rebuild(copy).credits, copy.credits);
  assert.equal(typeof buy(copy, { ...copy.blueprint, pieces: [] }), 'string');
  const t = new DesignTest(R, copy.blueprint);
  try {
    const s = t.sim;
    assert.equal(s.body(a.id), undefined);
    assert.equal(s.body(b.id), undefined);
    assert.ok(s.body(bow.id));
    const paid = fundTrap(copy, b.assembly!);
    assert.equal(paid.pending?.length, 1);
    assert.ok(paid.blueprint.pieces[0].inactive);
    assert.ok(!paid.blueprint.pieces[1].inactive);
    assert.equal(fundTrap(paid, b.assembly!), paid);
    assert.equal(fundTrap(paid, a.assembly!), paid);
    const kept = parseSurvival(JSON.stringify(paid));
    assert.equal(kept.stones, paid.stones);
    const again = win(kept, { pieces: kept.blueprint.pieces, fastenings: [], units: [], rubble: [] });
    assert.equal(again.pending?.length, 1);
    assert.equal(fundTrap(again, a.assembly!).pending?.length, 0);
  } finally {
    t.free();
  }
});
test('Survival charges contents and a damaged cord but a bolt and intact trigger are free', () => {
  const game = newSurvival('easy', 18),
    bp = game.blueprint;
  const cask = part(bp, 'water', -3, 3),
    oil = part(bp, 'pitch', 3, 3),
    bow = part(bp, 'bow', 1, 2),
    trip = part(bp, 'trip', 0, 5);
  trip.gear!.cords = [{ to: bow.id }, { to: cask.id }, { to: oil.id }];
  const t = new DesignTest(R, bp);
  try {
    const s = t.sim;
    s.machines.sever(trip.id, 'part:' + bow.id);
    s.machines.tryPart(trip.id);
    s.machines.tryPart(bow.id);
    const result = win(game, s.survey());
    assert.equal(result.lastReset?.credits, 6);
    assert.equal(result.stones, game.stones + 14);
    assert.equal(result.blueprint.pieces.length, 4);
    assert.equal(
      parseSurvival(JSON.stringify(result)).blueprint.pieces.some((p) => p.motion),
      false,
    );
  } finally {
    t.free();
  }
});
test('Long Siege preserves a spent latch through a mid-raid save, queued troops and two overlapping waves', () => {
  const { village, blueprint } = newVillage('normal', 888);
  village.next = 0.01;
  village.known = IDEAS.map((i) => i.id);
  const bp = blank(),
    lever = part(bp, 'lever', -1, 1),
    bow = part(bp, 'bow', 1, 1);
  lever.gear!.cords = [{ to: bow.id }];
  const plan = previewTrap(designPlan(bp, 'Outer lane'), { x: 2, z: 4, yaw: 90 }, blueprint, longScenario(village), village);
  assert.equal(plan.error, null);
  const [a, b] = plan.next.pieces.slice(-2);
  let s = new Simulation(R, plan.next, longScenario(village));
  try {
    next(s);
    assert.ok(s.realm!.s.raidPattern?.pieces.length);
    s.machines.tryPart(a.id);
    assert.ok(s.machines.state(b.id)?.used);
    const loaded = carry(s);
    s.free();
    s = loaded;
    assert.equal(s.machines.state(b.id)?.used, true);
    assert.ok(s.realm!.save().waiting?.length);
    s.realm!.s.next = 0.01;
    next(s, 6);
    assert.equal(s.realm!.s.wave, 2);
    s.command({ type: 'rebuild' });
    s.machines.tryPart(a.id);
    assert.equal(s.drain().events.filter((e) => e.device === 'bolt').length, 0);
    clear(s);
    assert.ok(!s.machines.state(b.id)?.used);
    s.machines.tryPart(a.id);
    assert.equal(s.drain().events.filter((e) => e.device === 'bolt').length, 1);
  } finally {
    s.free();
  }
});
test('Long Siege cannot recharge an empty cask or sell spent hardware during a raid. Funding is atomic after reload', () => {
  const { village, blueprint } = newVillage('normal', 99);
  village.next = 0.01;
  village.stock.wood = 0;
  village.stock.food = 0;
  const a = part(blueprint, 'water', -3, 4, 1),
    b = part(blueprint, 'pitch', 2, 4, 2);
  let s = new Simulation(R, blueprint, longScenario(village));
  try {
    next(s);
    s.machines.tryPart(a.id);
    s.machines.tryPart(b.id);
    s.command({ type: 'sell', id: b.id });
    assert.ok(s.body(b.id));
    assert.ok(s.machines.state(b.id)?.used);
    clear(s);
    assert.equal(s.realm!.s.pending?.length, 2);
    assert.ok(!s.body(a.id) && !s.body(b.id) && !s.body('slick-' + b.id));
    let loaded = carry(s);
    s.free();
    s = loaded;
    const state = s.realm!.s;
    assert.equal(state.pending!.length, 2);
    state.stock.wood = 3;
    state.stock.food = 2;
    const u = s.units.recruit('footman', 0, 15);
    s.command({ type: 'fundTrap', id: a.assembly! });
    assert.equal(state.stock.wood, 3);
    s.remove(u.b);
    s.command({ type: 'fundTrap', id: a.assembly! });
    assert.equal(state.stock.wood, 2);
    s.command({ type: 'fundTrap', id: a.assembly! });
    assert.equal(state.stock.wood, 2);
    assert.ok(s.body(a.id));
    assert.ok(!s.body(b.id));
    loaded = carry(s);
    s.free();
    s = loaded;
    assert.equal(s.realm!.s.pending?.length, 1);
    assert.equal(s.realm!.s.stock.wood, 2);
    s.command({ type: 'fundTrap', id: b.assembly! });
    assert.ok(s.body(b.id));
    assert.equal(s.realm!.s.stock.wood, 0);
    assert.equal(s.realm!.s.stock.food, 0);
    assert.equal(s.realm!.s.pending?.length, 0);
  } finally {
    s.free();
  }
});
