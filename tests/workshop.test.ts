import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { RAPIER } from './lab.ts';
import {
  bench,
  benchArch,
  workLimit,
  blank,
  designPlan,
  groupAt,
  half,
  join,
  joints,
  linkWire,
  locate,
  openDesign,
  setPart,
  stock,
  type Stock,
} from '../src/game/designer.ts';
import { connect, drawWire, setLine } from '../src/game/ropeEditor.ts';
import { previewTrap, validTrapPlan } from '../src/game/trapPlans.ts';
import { DesignTest, applyTest } from '../src/game/designerTest.ts';
import { drawingSpace, viewpoint } from '../src/game/ui/designerSpace.ts';
import { wirePoints, type Blueprint, type V3 } from '../src/sim/model.ts';
import { addBuilt, indexOf, newRecording, ropeReleased, ropeVersions } from '../src/game/recording.ts';
import { SETTLE } from '../src/sim/tune.ts';

function check(value: Blueprint | string) {
  if (typeof value === 'string') assert.fail(value);
  return value;
}
function copy(bp: Blueprint, turn = 90) {
  const plan = JSON.parse(JSON.stringify(designPlan(bp, 'My wooden invention')));
  const reopened = check(openDesign(plan));
  const saved = previewTrap(designPlan(reopened, plan.name), { x: 0, z: 0, yaw: turn }, blank(), bench);
  assert.equal(saved.error, null);
  return saved.next;
}
function run(t: TestContext, bp: Blueprint, scout?: V3) {
  const d = new DesignTest(RAPIER, bp, scout);
  t.after(() => d.free());
  return d;
}
test('a designer arch saves, turns in the yard and holds after settling', t => {
  const bp = check(benchArch(blank(), 2, 1, 0).bp);
  assert.equal(bp.pieces.length, 7);
  assert.ok(bp.pieces.every(p => p.kind === 'wedge'));
  assert.ok(bp.fastenings.length >= 6 && bp.fastenings.every(f => f.kind === 'mortar'));
  assert.ok(validTrapPlan(designPlan(bp, 'Arch')));
  const turned = copy(bp);
  assert.ok(turned.pieces.every(p => p.yaw === 90));
  const d = run(t, turned);
  d.advance(SETTLE + 120);
  assert.ok(d.sim.pos(d.sim.body(turned.pieces[3].id)!)[1] > 1.4);
});

test('a designer arch needs level feet and space for every stone', () => {
  const bp = blank();
  const stone = stock(bp, 'stone');
  const left = check(setPart(bp, { ...stone, x: -1.5, y: half(stone)[1] }));
  assert.match(String(benchArch(left, 0, 0, 0).bp), /same height/);
  const both = check(setPart(left, { ...left.pieces[0], id: 'stone-2', x: 1.5 }));
  const raised = check(benchArch(both, 0, 0, 0).bp);
  assert.equal(raised.pieces.length, 9);
  assert.ok(raised.pieces[5].y > 1.5 + 2 * half(stone)[1]);
  const full = { ...bp, pieces: Array.from({ length: workLimit - 6 }, (_, i) => ({ ...stone, id: 'stone-' + (i + 1), z: 6 })) };
  assert.match(String(benchArch(full, 0, 0, 0).bp), /bench holds/);
  assert.equal(full.pieces.length, workLimit - 6);
});

function deck() {
  let bp = blank();
  function part(k: Stock, x: number, y: number) {
    const p = locate(bp, stock(bp, k), [x, y, 0], true, k === 'post');
    bp = check(setPart(bp, p));
    return p;
  }
  const a = part('post', -1.5, 1),
    b = part('post', 1.5, 1),
    load = part('plank', 0, 2.25);
  part('stone', -0.5, 2.65);
  part('stone', 0.5, 2.65);
  const space = drawingSpace(1111, 768, viewpoint('Front'));
  for (const post of [a, b]) {
    const eye = space.knot(space.screen([post.x, 3.45, 0]), bp.pieces, true)!;
    const end = space.knot(space.screen([post.x * 0.75, load.y, 0]), bp.pieces, true)!;
    assert.equal(end.id, load.id);
    assert.equal(end.point[2], 0, 'a side elevation should not silently choose a far edge');
    bp = check(setLine(bp, bench, connect(bp, eye, end)));
  }
  return bp;
}

test('snap holds two loose stones on a deck, then a single shared wire releases both ropes and the scout is struck', (t) => {
  const p = deck(),
    lines = p.fastenings.filter((f) => f.cable);
  const bp = check(linkWire(p, lines, [-1, 0, 1], [1, 0, 1]));
  assert.equal(
    groupAt(
      bp,
      bp.fastenings.find((f) => f.cable)!,
    ).length,
    2,
  );
  assert.ok(bp.pieces.every((p) => !p.sling && !p.cargo));
  const d = run(t, bp, [0, 0, 4.5]),
    rec = newRecording(1, bp, bench);
  applyTest(rec, d.advance(SETTLE + 60));
  assert.ok(d.sim.pos(d.sim.body('plank-1')!)[1] > 2.12);
  assert.ok(d.sim.pos(d.sim.body('stone-1')!)[1] > 2.43);
  applyTest(rec, d.advance(110));
  const paid = rec.events.filter((e) => e.rope === 'paid');
  assert.equal(paid.length, 2);
  assert.equal(paid[0].tick, paid[1].tick);
  assert.ok(d.sim.pos(d.sim.body('plank-1')!)[1] < 1);
  assert.ok(d.sim.units.list.some((u) => u.side === 'raid' && u.hp < 3));
  assert.equal(ropeVersions(rec.blueprint, rec.cableEdits).filter((f) => f.until === paid[0].tick).length, 2);
  assert.deepEqual(
    bp.fastenings.filter((f) => f.cable),
    lines.map((f) => bp.fastenings.find((q) => q.id === f.id)),
  );
  assert.ok(
    bp.fastenings.every((f) => !f.cable || f.rig?.payout === 3),
    'rewind and editor keep original reserves',
  );
});

test('a drawn path crossing a shared tripwire releases both suspended ropes', t => {
  const p = deck(), ropes = p.fastenings.filter(f => f.cable);
  const bp = check(linkWire(p, ropes, [-1, 0, 1], [1, 0, 1]));
  const trial = new DesignTest(RAPIER, bp, [4, 0, 4.5], 'scout', bench, true, [[0, 0, 3], [0, 0, -2]]);
  t.after(() => trial.free());
  const { data } = trial.advance(SETTLE + 300);
  const releases = data.events.filter(e => e.rope === 'paid');
  assert.equal(releases.length, 2);
  assert.equal(releases[0].tick, releases[1].tick);
  assert.ok(releases.every(e => e.other === 'footman-1'));
});

test('a quarter-turned blueprint still trips on crossing, including both loose stones and the opposite suspension', (t) => {
  const bp = deck(),
    lines = bp.fastenings.filter((f) => f.cable);
  const rig = copy(check(linkWire(bp, [lines[1]], [-1, 0, 1], [1, 0, 1])));
  const wired = rig.fastenings.find((f) => f.rig)!;
  const [a, b] = wirePoints(
    rig.pieces.find((p) => p.id === wired.a)!,
    bench,
    wired.rig!,
  );
  assert.equal(a[0], b[0]);
  assert.ok(Math.abs(a[2] - b[2]) > 1.99);
  const d = run(t, rig);
  d.advance(SETTLE + 3);
  d.sim.units.recruit('footman', a[0], (a[2] + b[2]) / 2);
  const paid = d.advance(40).data.events.filter((e) => e.rope === 'paid');
  assert.equal(paid.length, 1);
  assert.equal(paid[0].tie, wired.id);
  const board = d.sim.body('plank-1')!;
  assert.ok(d.sim.pos(board)[1] < 1.9);
  assert.ok(Math.abs(d.sim.rotation(board)[0]) > 0.1);
  assert.equal(d.sim.links.filter((l) => l.cable).length, 2);
});

test('a swivel pin rotates freely, keeps the floor solid and can pull apart under strain', (t) => {
  let bp = blank();
  const plank = stock(bp, 'plank');
  bp = check(setPart(bp, { ...plank, y: half(plank)[1] }));
  bp = copy(check(join(bp, joints(bp)[0], 'pin')));
  assert.equal(bp.fastenings[0].pivot, true);
  const d = run(t, bp);
  d.advance(40);
  const sim = d.sim,
    p = sim.body(plank.id)!,
    pin = sim.links.find((l) => l.pivot)!;
  assert.ok(pin);
  p.rb.applyTorqueImpulse({ x: 0, y: 42, z: 0 }, true);
  d.advance(26);
  assert.ok(Math.abs(sim.rotation(p)[1]) > 0.015);
  assert.ok(sim.pos(p)[1] > 0.035);
  assert.ok(sim.links.includes(pin));
  sim.boulder([0, 3, 0], [0, -10, 0], 400, 'raid');
  const release = d.advance(60).data.events.find((e) => e.tie === pin.id);
  assert.ok(release && release.power! > pin.limit, 'an actual impact can shear the pin');
  assert.ok(!sim.links.includes(pin));
});

import { Simulation } from '../src/sim/sim.ts';
import { newVillage, IDEAS, readLong, longScenario } from '../src/sim/village.ts';
import { newSurvival, applyResult, rebuild, parseSurvival, survivalScenario } from '../src/sim/survival.ts';

function shortDrop(payout = 0.3) {
  const bp = deck();
  const wired = check(
    linkWire(
      bp,
      bp.fastenings.filter((f) => f.cable),
      [-1, 0, 1],
      [1, 0, 1],
    ),
  );
  return { ...wired, fastenings: wired.fastenings.map((f) => (f.rig ? { ...f, rig: { ...f.rig, payout } } : f)) };
}
function loaded(t: TestContext, payout = 0.3) {
  const { blueprint, village } = newVillage('easy', 17);
  village.known = IDEAS.map((i) => i.id);
  village.stock = { wood: 400, stone: 400, food: 400 };
  const site = longScenario(village);
  const batch = previewTrap(designPlan(shortDrop(payout), 'Dipper'), { x: 2, z: 4, yaw: 0 }, blueprint, site);
  assert.equal(batch.error, null);
  const sim = new Simulation(RAPIER, batch.next, site);
  t.after(() => sim.free());
  for (let i = 0; i < 120; i++) sim.step();
  (sim.realm as unknown as { wave: () => void }).wave();
  const id = batch.next.fastenings.find((f) => f.rig)!.id;
  assert.equal(sim.rigging.cutWire(id), true);
  // Save after both lines extend but before the overloaded timber breaks.
  for (let i = 0; i < 24; i++) sim.step();
  return { sim, id };
}
test('Long Siege autosave keeps the dipped deck under the stones with actual open lines and no free reset', (t) => {
  const { sim, id } = loaded(t);
  const position = sim.pos(sim.body('plank-1')!);
  assert.ok(position[1] < 2.05 && position[1] > 1.8, JSON.stringify(position));
  const saved = readLong(
    JSON.parse(JSON.stringify({ village: sim.realm!.save(), blueprint: { ...sim.bp, ...sim.survey() } })),
  );
  assert.ok(saved.blueprint.rigMotion?.poses.find((p) => p.id === 'plank-1'));
  assert.equal(saved.blueprint.pieces.filter((p) => p.kind === 'stone').length, 2);
  assert.equal(saved.blueprint.rigMotion?.poses.filter((p) => p.id.startsWith('stone-')).length, 2);
  assert.equal(saved.blueprint.fastenings.find((f) => f.id === id)?.cable?.slack, 0.3);
  const resumed = new Simulation(RAPIER, saved.blueprint, longScenario(saved.village));
  t.after(() => resumed.free());
  assert.deepEqual(resumed.pos(resumed.body('plank-1')!), position);
  assert.equal(resumed.rigging.cutWire(id), false);
  const stones = resumed.bodies.filter((b) => b.type === 'stone' && !b.gone);
  assert.equal(stones.length, 2);
  for (const s of stones) assert.ok(resumed.pos(s)[1] > position[1] + 0.3);
  for (let i = 0; i < 12; i++) resumed.step();
  assert.ok(Math.abs(resumed.pos(resumed.body('plank-1')!)[1] - position[1]) < 0.11);
  assert.equal(resumed.drain().events.filter((e) => e.rope === 'paid').length, 0);
});
test('rebuilding shows both wires again, preserves earlier poses and still allows an immediate cut', (t) => {
  const { sim, id } = loaded(t);
  const rec = newRecording(1, structuredClone(sim.bp), sim.s);
  const before = sim.drain();
  for (const b of before.bodies) rec.bodies[b.slot] = b;
  const previous = indexOf(rec).liveSlot('plank-1', sim.tick - 1);
  assert.notEqual(previous, undefined);
  sim.command({ type: 'rebuild' });
  const changes = sim.drain();
  for (const b of changes.bodies) rec.bodies[b.slot] = b;
  rec.events.push(...changes.events);
  addBuilt(rec, changes.built);
  const idx = indexOf(rec);
  const now = idx.liveSlot('plank-1', sim.tick);
  assert.notEqual(now, undefined);
  assert.notEqual(previous, now);
  assert.equal(idx.liveSlot('plank-1', sim.tick - 1), previous);
  const routes = ropeVersions(rec.blueprint, rec.cableEdits).filter((v) => v.until > sim.tick && v.f.rig?.wire);
  assert.equal(routes.length, 2);
  for (const { f, from } of routes) {
    assert.equal(from, sim.tick);
    assert.ok(idx.ties.get(f.id)?.some((e) => e.type === 'release'));
    assert.equal(ropeReleased(idx.ties.get(f.id), from, sim.tick), false);
  }
  sim.release(
    sim.links.find((l) => l.id === id)!,
    null,
    0,
  );
  rec.events.push(...sim.drain().events);
  assert.equal(ropeReleased(indexOf(rec).ties.get(id), sim.tick, sim.tick), true);
  assert.equal(ropeReleased(indexOf(rec).ties.get(id), -Infinity, sim.tick - 1), false);
  const other = routes.find((v) => v.f.id !== id)!;
  assert.equal(ropeReleased(idx.ties.get(other.f.id), sim.tick, sim.tick), false);
});
for (const payout of [0.05, 0.1, 0.3])
  test('Long Siege Rebuild replaces the spent assembly at ' + payout + ' m', (t) => {
    const { sim, id } = loaded(t, payout);
    sim.drain();
    const before = sim.realm!.s.stock.wood;
    sim.command({ type: 'rebuild' });
    const events = sim.drain().events;
    assert.ok(!events.some((e) => e.type === 'refused'), JSON.stringify(events.filter((e) => e.type === 'refused')));
    assert.ok(sim.realm!.s.stock.wood < before);
    assert.equal(sim.pos(sim.body('plank-1')!)[1], 2.25);
    assert.equal(sim.bp.fastenings.find((f) => f.id === id)?.rig?.payout, payout);
    assert.equal(sim.rigging.cutWire(id), true);
  });
for (const payout of [0.05, 0.1, 0.3])
  test('Survival prices salvage and Rebuild at ' + payout + ' m', (t) => {
    const game = newSurvival('normal', 17);
    const site = survivalScenario(game);
    const placed = previewTrap(designPlan(shortDrop(payout), 'Dipper'), { x: 1, z: 2, yaw: 0 }, game.blueprint, site);
    assert.equal(placed.error, null);
    game.blueprint = placed.next;
    const d = run(t, placed.next);
    d.advance(SETTLE + 20);
    assert.ok(d.sim.rigging.cutWire(placed.next.fastenings.find((f) => f.rig)!.id));
    d.advance(24);
    const survey = d.sim.survey();
    const next = applyResult(game, { won: true, reason: 'held', tick: d.sim.tick, events: [], survey });
    const save = parseSurvival(JSON.stringify(next));
    assert.equal(save.blueprint.pieces.length, 2);
    assert.equal(save.blueprint.rubble?.length, 3);
    const again = rebuild(save);
    assert.equal(again.blueprint.pieces.length, 5);
    assert.equal(again.blueprint.fastenings.filter((f) => f.rig?.payout === payout).length, 2);
    assert.ok(again.credits < save.credits);
  });

test('redrawing a legacy wire preserves a lift, counterweight or plain severing release', () => {
  const bp = deck(),
    f = bp.fastenings.find((t) => t.cable)!,
    p = bp.pieces.find((q) => q.id === f.a)!;
  for (const old of [{ lift: 'post-1', weight: 'stone-1' }, {}]) {
    const next = drawWire(
      p,
      { ...f, rig: { ...old, mode: 'wire', dx: 0, dz: 0, threshold: 150, wire: [0, 0, 1, 0] } },
      [-1, 0, 1],
      [1, 0, 1],
    );
    assert.equal(next.rig?.payout, undefined);
    assert.equal(next.rig?.lift, old.lift);
    assert.equal(next.rig?.weight, old.weight);
  }
});

test('cut hints distinguish an unused rope from a spent one', (t) => {
  for (const wired of [false, true]) {
    const bp = wired ? shortDrop() : deck();
    const d = run(t, bp),
      id = bp.fastenings.find((f) => f.cable)!.id;
    const cut = { kind: 'cord' as const, id };
    if (wired) assert.equal(d.advance(0, cut).message, undefined);
    assert.match(d.advance(0, cut).message ?? '', wired ? /already open/ : /No tripwire/);
  }
});

test('a swivel carries sustained weight and resting contacts still count once Rapier sleeps', (t) => {
  const samples: number[] = [];
  for (const rocks of [0, 1, 2]) {
    let bp = blank();
    for (const x of [-1.45, 1.45]) bp = check(setPart(bp, locate(bp, stock(bp, 'post'), [x, 1, 0], false, true)));
    bp = check(setPart(bp, locate(bp, stock(bp, 'plank'), [0, 2, 0], false)));
    for (const j of joints(bp)) if (j.b !== 'ground') bp = check(join(bp, j, 'pin'));
    for (let i = 0; i < rocks; i++)
      bp = check(setPart(bp, locate(bp, stock(bp, 'stone'), [rocks === 1 ? 0 : i - 0.5, 2.32, 0], false)));
    const trial = run(t, bp),
      s = trial.sim;
    trial.advance(90);
    const pins = s.links.filter((l) => l.pivot);
    assert.equal(pins.length, 2);
    const pull = pins.map((l) => s.flex(l));
    assert.ok(pull[0] > 700 && Math.abs(pull[0] - pull[1]) < 40);
    samples.push(pull[0]);
    if (rocks === 1) {
      // A deliberately weak pin isolates the sustained-load rule without
      // changing game defaults or moving a rigid body in the test.
      for (const pin of pins) pin.limit = 4700;
      assert.ok(pull.every((q) => q < 4700 && q > 4700 * s.T.sustained));
      assert.equal(trial.advance(30).data.events.filter((e) => pins.some((l) => e.tie === l.id)).length, 0);
      const slips = trial.advance(30).data.events.filter((e) => pins.some((l) => e.tie === l.id));
      assert.equal(slips.length, 2);
    }
  }
  assert.ok(samples[0] + 1000 < samples[1] && samples[1] + 1000 < samples[2], JSON.stringify(samples));
});

test('a new design placed and tripped during a Long Siege wave can be rebuilt before the next bell', (t) => {
  const { blueprint, village } = newVillage('easy', 17);
  village.known = IDEAS.map((i) => i.id);
  village.stock = { wood: 400, stone: 400, food: 400 };
  const site = longScenario(village),
    s = new Simulation(RAPIER, blueprint, site);
  t.after(() => s.free());
  (s.realm as unknown as { wave: () => void }).wave();
  const plan = previewTrap(designPlan(shortDrop(0.05), 'Pocket drop'), { x: 2, z: 4, yaw: 0 }, blueprint, site);
  assert.equal(plan.error, null);
  const pieces = plan.next.pieces.slice(blueprint.pieces.length);
  const fastenings = plan.next.fastenings.slice(blueprint.fastenings.length);
  s.command({ type: 'build', pieces, fastenings, units: [] });
  const id = fastenings.find((f) => f.rig)!.id;
  assert.ok(s.realm!.s.castle!.pieces.find((q) => q.id === 'plank-1'));
  for (let i = 0; i < 50; i++) s.step();
  assert.ok(s.rigging.cutWire(id));
  for (let i = 0; i < 14; i++) s.step();
  const wood = s.realm!.s.stock.wood;
  s.command({ type: 'rebuild' });
  const events = s.drain().events.filter((e) => e.type === 'refused');
  assert.deepEqual(
    events.map((e) => e.observed),
    [],
  );
  assert.equal(s.pos(s.body('plank-1')!)[1], 2.25);
  assert.equal(s.bp.fastenings.find((f) => f.id === id)?.rig?.payout, 0.05);
  assert.equal(s.rigging.cutWire(id), true);
  assert.ok(s.realm!.s.stock.wood < wood);
});

test('a raider crossing in a Long Siege wave expends both ordinary reserves and Rebuild restores both loose stones', (t) => {
  const { blueprint, village } = newVillage('easy', 17);
  village.known = IDEAS.map((i) => i.id);
  village.stock = { wood: 400, stone: 400, food: 400 };
  const site = longScenario(village),
    s = new Simulation(RAPIER, blueprint, site);
  t.after(() => s.free());
  for (let i = 0; i < SETTLE + 10; i++) s.step();
  (s.realm as unknown as { wave: () => void }).wave();
  const plan = previewTrap(designPlan(shortDrop(3), 'Stone basket'), { x: 2, z: 4, yaw: 0 }, blueprint, site);
  assert.equal(plan.error, null);
  const pieces = plan.next.pieces.slice(blueprint.pieces.length);
  const fastenings = plan.next.fastenings.slice(blueprint.fastenings.length);
  s.command({ type: 'build', pieces, fastenings, units: [] });
  const lines = fastenings.filter((f) => f.rig);
  assert.equal(lines.length, 2);
  const [a, b] = wirePoints(
    pieces.find((p) => p.id === lines[0].a)!,
    site,
    lines[0].rig!,
  );
  s.units.recruit('footman', (a[0] + b[0]) / 2, (a[2] + b[2]) / 2 + 0.45);
  for (let i = 0; i < 100; i++) s.step();
  const paid = s.drain().events.filter((e) => e.rope === 'paid');
  assert.equal(paid.length, 2);
  assert.equal(paid[0].tick, paid[1].tick);
  assert.ok(s.pos(s.body('plank-1')!)[1] < 1);
  s.command({ type: 'rebuild' });
  assert.deepEqual(
    s
      .drain()
      .events.filter((e) => e.type === 'refused')
      .map((e) => e.observed),
    [],
  );
  for (const p of pieces.filter((p) => p.kind === 'stone' || p.kind === 'plank')) {
    const body = s.body(p.id)!;
    assert.ok(body && !body.gone, p.id);
    assert.ok(Math.abs(s.pos(body)[1] - p.y) < 0.005, p.id);
  }
  assert.equal(s.bp.fastenings.filter((f) => f.rig?.payout === 3).length, 2);
});

test('a swivel supports a suspended stone only while the line is taut', (t) => {
  let bp = blank();
  for (const x of [-1.45, 1.45]) bp = check(setPart(bp, locate(bp, stock(bp, 'post'), [x, 1, 0], false, true)));
  bp = check(setPart(bp, locate(bp, stock(bp, 'plank'), [0, 2, 0], false)));
  for (const j of joints(bp)) if (j.b !== 'ground') bp = check(join(bp, j, 'pin'));
  const stone = locate(bp, stock(bp, 'stone'), [0, 0.9, 0], false);
  bp = check(setPart(bp, stone));
  const rope = connect(bp, { id: 'plank-1', point: [0, 0, 0] }, { id: stone.id, point: [0, 0, 0] });
  const forces = [0, 1.5].map((slack) => {
    const test = run(t, check(setLine(bp, bench, { ...rope, cable: { ...rope.cable!, slack } })));
    test.advance(100);
    const s = test.sim;
    return s.links.filter((l) => l.pivot).map((l) => s.flex(l));
  });
  assert.equal(forces[0].length, 2);
  assert.equal(forces[1].length, 2);
  assert.ok(
    forces[0].every((n, i) => n > forces[1][i] + 1000),
    JSON.stringify(forces),
  );
});

test('the live village preview refuses locked or unaffordable plans before moving any parts', () => {
  const { blueprint, village } = newVillage('easy', 17);
  const sc = longScenario(village);
  const at = { x: 2, z: 4, yaw: 0 },
    plan = designPlan(shortDrop(3), 'Two ropes');
  const locked = previewTrap(plan, at, blueprint, sc, village);
  assert.equal(locked.error, 'Needs Stonecutting');
  assert.equal(locked.next, blueprint);
  assert.ok(locked.ghosts.every((x) => x.error === locked.error));
  const known = IDEAS.map((i) => i.id);
  const tiesLocked = previewTrap(plan, at, blueprint, sc, {
    known: known.filter((id) => id !== 'iron'),
    stock: village.stock,
  });
  assert.equal(tiesLocked.error, 'Needs Iron bands');
  assert.equal(tiesLocked.next, blueprint);
  const poor = previewTrap(plan, at, blueprint, sc, { known, stock: { wood: 0, stone: 0, food: 0 } });
  assert.equal(poor.error, 'Not enough wood');
  assert.equal(poor.next, blueprint);
  const valid = previewTrap(plan, at, blueprint, sc, { known, stock: { wood: 400, stone: 400, food: 0 } });
  assert.equal(valid.error, null);
  assert.equal(valid.next.pieces.length - blueprint.pieces.length, 5);
});

test('a loose blueprint on a raised plateau starts at drawn height relative to the surface', () => {
  const bp = blank();
  const p = locate(bp, stock(bp, 'stone'), [0, 1.25, 0], false);
  const plan = designPlan(check(setPart(bp, p)), 'Free stone');
  const result = previewTrap(plan, { x: 1, z: 0, yaw: 0 }, blank(), { ...bench, terrain: [{ c: [1, 1, 0], h: [2, 1, 2] }] });
  assert.equal(result.error, null);
  assert.equal(result.next.pieces[0].y, 3.25);
});
