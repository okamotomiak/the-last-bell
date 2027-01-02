import { test } from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { blank, stock, designPlan, openDesign } from '../src/game/designer.ts';
import { starterPlans } from '../src/game/starterPlans.ts';
import { SETTLE } from '../src/sim/tune.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { extractTrap, previewTrap } from '../src/game/trapPlans.ts';
import { Simulation } from '../src/sim/sim.ts';
import { assessTraps, captureTraps, resetTotal } from '../src/sim/trapRestoration.ts';
import { type Fitting } from '../src/sim/fittings.ts';
import { cost, pieceCost, fasteningCost, sizeOf, type Fastening, type Piece, type Blueprint } from '../src/sim/model.ts';
import { IDEAS, newVillage, readLong, longScenario, materialPrice } from '../src/sim/village.ts';
import { waveNet, applyResult, buy, parseSurvival, newSurvival, fundTrap, rebuild, type SurvivalState } from '../src/sim/survival.ts';
await R.init();
function part(bp: Blueprint, k: Exclude<Fitting, 'ring'>, x: number, z: number, key = 1) {
  const p = stock(bp, k);
  p.x = x;
  p.z = z;
  p.y = sizeOf(p)[1] / 2;
  p.assembly = 'rig-' + key;
  p.designName = 'Test ' + key;
  bp.pieces.push(p);
  return p;
}
test('Loose casks need motion, impact or damage. Severed stands and blocked tips cannot spill', () => {
  for (const action of ['cut', 'blocked', 'drop', 'shatter', 'broken']) {
    const bp = blank(),
      p = part(bp, 'pitch', 0, 0),
      trigger = part(bp, 'lever', 2, 0);
    trigger.gear!.cords = [{ to: p.id }];
    if (action === 'drop' || action === 'shatter') p.y += action === 'drop' ? 0.9 : 4;
    const t = new DesignTest(R, bp),
      s = t.sim;
    try {
      const b = s.body(p.id)!;
      if (action === 'cut') s.machines.sever(trigger.id, 'part:' + p.id);
      if (action === 'blocked') b.rb.lockRotations(true, true);
      if (action === 'broken') s.damage(b, 1, 'test', 'Struck');
      if (action === 'cut' || action === 'blocked') s.machines.tryPart(trigger.id);
      assert.equal(s.traps.spills().length, action === 'broken' ? 1 : 0);
      next(s, 110);
      assert.equal(s.traps.spills().length, ['cut', 'blocked'].includes(action) ? 0 : 1, action);
      assert.equal(b.gone, ['shatter', 'broken'].includes(action), action);
      for (const spill of s.traps.spills()) assert.ok(Math.abs(spill.point[1] - 0.03) < 0.01);
    } finally {
      t.free();
    }
  }
});
test('A low fire bolt lights spilled oil at impact only, a regular bolt or a blocked shot cannot', () => {
  for (const action of ['fire', 'regular', 'blocked']) {
    const bp = blank(),
      bow = part(bp, 'bow', 0, -3),
      cask = part(bp, 'pitch', 0, 2.45);
    bow.gear!.fireBolt = action !== 'regular';
    bow.gear!.lowAim = true;
    if (action === 'blocked') bp.pieces.push({ id: 'post-1', kind: 'post', x: 0, y: 1.2, z: -1, yaw: 0 });
    const t = new DesignTest(R, bp),
      s = t.sim;
    try {
      next(s, 35);
      s.damage(s.body(cask.id)!, 1, 'test', 'Struck');
      next(s, 70);
      const slick = s.body('slick-' + cask.id)!;
      s.machines.tryPart(bow.id);
      assert.equal(slick.fire, 0);
      next(s, 25);
      assert.equal(!!slick.fire, action === 'fire', action);
      const flight = s.drain().shots.find((q) => q.by === bow.id && Number.isFinite(q.end))!;
      assert.equal(flight.fire, action !== 'regular');
      if (action === 'blocked') assert.equal(flight.hit, 'post-1');
    } finally {
      t.free();
    }
  }
});
test('Fire bolts use the existing ignition check on wood, ordinary bolts leave it dry', () => {
  for (const flaming of [false, true]) {
    const bp = blank(),
      bow = part(bp, 'bow', 0, -3);
    bow.gear!.fireBolt = flaming;
    bp.pieces.push({ id: 'post-1', kind: 'post', x: 0, y: 1.2, z: 0, yaw: 0 });
    const trial = new DesignTest(R, bp),
      s = trial.sim;
    try {
      next(s, 40);
      s.machines.tryPart(bow.id);
      next(s, 12);
      assert.equal(!!s.body('post-1')?.fire, flaming);
    } finally {
      trial.free();
    }
  }
});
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
    sim.body(oil.id)!.rb.setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }, true);
    next(sim);
    const saved = sim.traps.spills();
    assert.equal(saved.length, 1);
    assert.equal(saved[0].remaining, 0);
    const reload = () => {
      const loaded = carry(sim);
      sim.free();
      sim = loaded;
    };
    const shell = sim.body(oil.id)!;
    const at = sim.pos(shell),
      pose = sim.rotation(shell);
    reload();
    const recovered = sim.body(oil.id)!;
    assert.deepEqual(sim.pos(recovered), at);
    assert.ok(sim.rotation(recovered).every((x, i) => Math.abs(x - pose[i]) < 0.0001));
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
    const trip = part(bp, 'trip', 0, -2);
    trip.gear!.cords = [{ to: cask.id }];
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
      assert.equal(b.rb.mass(), mass);
      s.machines.tryPart(trip.id);
      assert.equal(b.rb.mass(), mass);
      assert.equal(s.machines.state(cask.id)?.tipped, true);
      for (let i = 0; i < 90 && !s.machines.state(cask.id)?.used; i++) next(s);
      assert.ok(!b.gone);
      assert.ok(b.rb.mass() < mass - 100, k);
      assert.ok(Math.abs(b.rb.mass() - 24) < 0.001);
      if (k === 'water') assert.equal(other.fire, 0);
      else {
        const slick = s.body('slick-' + cask.id)!;
        assert.ok(slick);
        assert.equal(slick.fire, 0);
        assert.ok(s.traps.torch(s.pos(slick), log.id));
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
    assert.equal('stones' in result, false);
    assert.equal(result.credits, game.credits + result.history[0].earned - bills[0].credits);
    assert.equal(result.blueprint.rubble.length, 0);
    assert.deepEqual(result.blueprint.pieces, game.blueprint.pieces);
    assert.equal(result.blueprint.fastenings.length, 1);
    assert.equal(parseSurvival(JSON.stringify(result)).credits, result.credits);
  } finally {
    t.free();
  }
});
test('Insufficient credit leaves a real choice, free reloads still happen and the choice survives another wave', () => {
  const game = newSurvival('normal', 19);
  game.credits = 0;
  const a = weighted(game.blueprint, -3, 1),
    b = weighted(game.blueprint, 3, 2);
  // The first wave pays enough to replace either stone but not both.
  for (const p of [a, b]) {
    p.cut = [2, 1.3, 1.2];
    p.y = 0.65;
  }
  const bow = part(game.blueprint, 'bow', 0, 1, 3);
  const result = win(game, { pieces: [{ ...bow, motion: { used: true } }], fastenings: [], units: [], rubble: [] });
  assert.equal(result.pending?.length, 2, JSON.stringify(result.lastReset));
  assert.equal(result.lastReset!.count, 1);
  assert.equal(result.lastReset!.credits, 0);
  assert.equal(result.lastReset!.lines, undefined, 'pending work is not on the paid receipt');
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
    assert.equal(kept.credits, paid.credits);
    const again = win(kept, { pieces: kept.blueprint.pieces, fastenings: [], units: [], rubble: [] });
    assert.equal(again.pending?.length, 1);
    assert.equal(fundTrap(again, a.assembly!).pending?.length, 0);
  } finally {
    t.free();
  }
});
test('detonated powder barrels are itemized and deducted once, intact barrels cost nothing', () => {
  const game = newSurvival('normal', 19), bp = game.blueprint;
  const kegs = [-5, 0, 5].map((x, i) => part(bp, 'powderKeg', x, 3, i + 1));
  const t = new DesignTest(R, bp), s = t.sim;
  try {
    for (const keg of kegs.slice(0, 2)) {
      const body = s.body(keg.id)!;
      s.fire.spark(s.pos(body), body, 'arrow');
    }
    next(s, 250);
    assert.equal(s.drains().flatMap(d => d.events).filter(e => e.type === 'blast').length, 2);
    const after = s.survey();
    const result = win(game, after), earned = result.history.at(-1)!.earned;
    assert.equal(result.credits, game.credits + earned - 30);
    assert.deepEqual(result.lastReset?.lines, [{ name: 'Powder barrel', n: 2, credits: 30 }]);
    assert.equal(result.blueprint.pieces.length, 3);
    const loaded = parseSurvival(JSON.stringify(result));
    assert.deepEqual(loaded.lastReset, result.lastReset);
    assert.equal(loaded.credits, result.credits);
    assert.equal(waveNet({ ...loaded, ammoSpent: 29 }, earned), earned - 59);
    assert.equal(waveNet(loaded, 10), -20);
    const old = parseSurvival(JSON.stringify({ ...result, lastReset: { count: 3, credits: 30 } }));
    assert.equal(waveNet(old, earned), earned - 30);
    const damaged = parseSurvival(JSON.stringify({ ...result, lastReset: { ...result.lastReset, credits: 16 } }));
    assert.equal(damaged.lastReset?.lines, undefined);
    assert.equal(damaged.credits, result.credits);
  } finally { t.free(); }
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
    next(s, 80);
    const result = win(game, s.survey());
    assert.equal(result.lastReset?.credits, 6);
    assert.equal(result.lastReset.lines?.reduce((sum, l) => sum + l.credits, 0), 6);
    assert.equal('stones' in result, false);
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
    for (const p of [a, b]) s.body(p.id)!.rb.setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }, true);
    next(s);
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
test('Survival puts a broken smoke pot, brazier and powder barrel back between waves', () => {
  const game = newSurvival('easy', 18);
  const props = (['smokePot', 'brazier', 'powderKeg'] as const).map((k, i) => part(game.blueprint, k, (i - 1) * 2, 0, i + 1));
  const result = win(game, { pieces: [], fastenings: [], units: [], rubble: [] });
  assert.deepEqual(result.blueprint.pieces.filter((p) => !p.inactive).map((p) => p.id).sort(), props.map((p) => p.id).sort());
});

for (const name of ['War dog pen', 'War dog kennel', 'Bear pen']) {
  test(`Survival feeds live and escaped animals in the ${name}`, t => {
    const game = newSurvival('normal', 19);
    const bp = openDesign(starterPlans().find(p => p.plan.name === name)!.plan);
    if (typeof bp === 'string') assert.fail(bp);
    for (const p of bp.pieces) p.assembly = 'rig-1';
    const animals = bp.pieces.filter(p => p.gear?.kind === 'dog' || p.gear?.kind === 'bear');
    assert.equal(animals.length, name === 'War dog kennel' ? 3 : 1);
    Object.assign(game.blueprint, { pieces: bp.pieces, fastenings: bp.fastenings });
    const d = new DesignTest(R, bp);
    t.after(() => d.free());
    d.advance(SETTLE + 120);
    assert.equal(win(game, d.sim.survey()).lastReset?.credits, 0);
    d.advance(200, { kind: 'open', id: bp.pieces[0].id });
    const price = name === 'Bear pen' ? 8 : 3 * animals.length;
    assert.equal(pieceCost(animals[0]), name === 'Bear pen' ? 32 : 13);
    for (const p of animals) {
      assert.ok(d.sim.survey('live').pieces.some(o => o.id === p.id));
      assert.equal(d.sim.units.find(p.id)?.state, 'retreat');
    }
    const reset = win(game, d.sim.survey());
    assert.equal(reset.lastReset?.credits, price);
    assert.equal(reset.credits, game.credits + reset.history[0].earned - price);
    d.advance(1250);
    assert.ok(animals.every(p => d.sim.units.escaped.has(p.id)));
    assert.equal(win(game, d.sim.survey()).lastReset?.credits, price);
  });
}

test('Long Siege charges a chasing dog and bear once, even after a mid-raid save and delayed payment', () => {
  const { village, blueprint } = newVillage('normal', 99);
  village.next = .01;
  village.stock.food = 0;
  const dog = part(blueprint, 'dog', -4, 8);
  const bear = part(blueprint, 'bear', 4, 8);
  assert.equal(materialPrice(dog).food, 13);
  assert.equal(materialPrice(bear).food, 32);
  const price = 3 + 8;
  let s = new Simulation(R, blueprint, longScenario(village));
  try {
    next(s, SETTLE);
    for (const p of [dog, bear]) s.units.recruit('footman', p.x, p.z + 4);
    next(s, 15);
    for (const p of [dog, bear]) {
      assert.equal(s.units.find(p.id)?.state, 'seek');
      assert.ok(!s.survey().pieces.some(o => o.id === p.id));
    }
    let loaded = carry(s);
    s.free();
    s = loaded;
    clear(s);
    assert.deepEqual(s.realm!.s.pending?.[0].stock, { food: price });
    loaded = carry(s);
    s.free();
    s = loaded;
    s.realm!.s.stock.food = price - 1;
    const fund = () => s.command({ type: 'fundTrap', id: dog.assembly! });
    fund();
    assert.ok(!s.body(dog.id) && !s.body(bear.id));
    s.realm!.s.stock.food = price;
    fund();
    fund();
    assert.equal(s.realm!.s.stock.food, 0);
    assert.ok(s.body(dog.id) && s.body(bear.id));
    assert.equal(s.realm!.s.pending?.length, 0);
  } finally { s.free(); }
});

test('Long Siege feeds a dog let out before the raid and leaves a sold bear alone', t => {
  const { village, blueprint } = newVillage('normal', 99);
  village.next = 999;
  const dog = part(blueprint, 'dog', -4, 8);
  const bear = part(blueprint, 'bear', 4, 8);
  const s = new Simulation(R, blueprint, longScenario(village));
  t.after(() => s.free());
  s.command({ type: 'sell', id: bear.id });
  assert.ok(!s.body(bear.id));
  next(s, SETTLE + 90);
  assert.equal(s.units.find(dog.id)?.state, 'retreat');
  s.realm!.s.stock.food = 0;
  s.realm!.s.next = .01;
  next(s);
  clear(s);
  assert.deepEqual(s.realm!.s.pending?.[0].refill, [dog.id]);
  assert.deepEqual(s.realm!.s.pending?.[0].stock, {food: 3});
});

test('a kennel with one dead dog and two survivors charges for each separately', t => {
  const bp = openDesign(starterPlans().find(p => p.plan.name === 'War dog kennel')!.plan);
  if (typeof bp === 'string') assert.fail(bp);
  for (const p of bp.pieces) p.assembly = 'rig-1';
  const dogs = bp.pieces.filter(p => p.gear?.kind === 'dog');
  const d = new DesignTest(R, bp);
  t.after(() => d.free());
  d.advance(SETTLE + 120);
  d.advance(200, { kind: 'open', id: bp.pieces[0].id });
  d.sim.units.hurt(d.sim.units.find(dogs[0].id)!, 99, 'footman-1', 'Hit', 'cut');
  d.advance(3);
  const survey = d.sim.survey();
  const [bill] = assessTraps(captureTraps(bp), survey);
  assert.deepEqual(bill.lost, [dogs[0].id]);
  assert.deepEqual(bill.refill, dogs.slice(1).map(p => p.id));
  assert.equal(bill.credits, 19);
  assert.deepEqual(bill.stock, { food: 19 });
  const game = newSurvival('normal', 19);
  Object.assign(game.blueprint, { pieces: bp.pieces, fastenings: bp.fastenings });
  assert.equal(win(game, survey).lastReset?.credits, 19);
});

test('a dead bear still costs full price after saving mid-raid', t => {
  const { village, blueprint } = newVillage('normal', 99);
  village.next = .01;
  village.stock.food = 0;
  const bear = part(blueprint, 'bear', 4, 8);
  const s = new Simulation(R, blueprint, longScenario(village));
  t.after(() => s.free());
  next(s, SETTLE + 20);
  s.units.hurt(s.units.find(bear.id)!, 99, 'footman-1', 'Hit', 'cut');
  next(s, 3);
  const loaded = carry(s);
  t.after(() => loaded.free());
  clear(loaded);
  assert.deepEqual(loaded.realm!.s.pending?.[0].stock, { food: 32 });
});

test('unpaid Survival feed and replacements are repriced from animal IDs on load', () => {
  const s = newSurvival('normal', 19);
  s.credits = 0;
  const dog = part(s.blueprint, 'dog', 0, 1);
  for (const x of [-6, -3, 3, 6]) part(s.blueprint, 'bear', x, 1);
  const result = win(s, { pieces: [], fastenings: [], units: [], rubble: [], releasedAlive: [dog.id] });
  const bill = result.pending![0];
  assert.equal(bill.credits, 131);
  bill.credits = 1;
  const loaded = parseSurvival(JSON.stringify(result));
  assert.equal(loaded.pending![0].credits, 131);
  assert.equal(fundTrap({ ...loaded, credits: 131 }, dog.assembly!).credits, 0);
  bill.lost.push(dog.id);
  assert.throws(() => parseSurvival(JSON.stringify(result)), /Invalid trap restoration/);
});
