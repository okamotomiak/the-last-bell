import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { plan, row, type PutUnit } from '../src/sim/layout.ts';
import { parseBlueprint, placementError, runError, type Blueprint, type Scenario } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { Simulation } from '../src/sim/sim.ts';
import { ANIM, HZ } from '../src/sim/tune.ts';
import { longScenario, newVillage, readLong } from '../src/sim/village.ts';
import { fit } from '../src/game/siege.ts';
import { spotFor, ghosts, place, type Aim } from '../src/game/editing.ts';

const yard = SCENARIOS.sandbox, wall = row('post', 5, -1.55, .775, 0);
const order = { type: 'releaseLogs', id: 'logroll-1' } as const;
const aim: Aim = { x: 0, z: .2, y: 1, id: 'post-3', n: [0, 0, 1] };
const brush = { tool: 'logroll', yaw: 0, lift: 0, roll: null, fastenWith: 'rope' } as const;
function build(bp: Blueprint, s = yard, a = aim) {
  const at = spotFor(brush, a, bp, s);
  const list = ghosts(brush, at, at, bp, s);
  assert.equal(list[0].error, null);
  assert.ok(list[0].piece?.mounted);
  return place(list, s)(bp);
}
function start(t: TestContext, bp: Blueprint, s: Scenario = yard) {
  const sim = new Simulation(RAPIER, bp, { ...s, groups: [], engines: [], impacts: [], repel: false, objective: false });
  t.after(() => sim.free());
  return sim;
}
const siege = (t: TestContext, units: PutUnit[]) => start(t, build(plan(yard, wall, 'rope', units)));
const advance = (s: Simulation, n: number) => { for (let i = 0; i < n; i++) s.step(); };

test('wood and stone edges snap to the face and retain valid hooks across a save', () => {
  const bp = build(plan(yard, wall));
  const rack = bp.pieces.at(-1)!;
  assert.deepEqual(fit(bp, yard).pieces.at(-1), rack);
  assert.equal(rack.y, 2.95); assert.equal(rack.z, .72);
  assert.deepEqual(parseBlueprint(JSON.parse(JSON.stringify(bp)), SCENARIOS).pieces.at(-1), rack);
  assert.ok(runError({ ...bp, pieces: bp.pieces.filter(p => p.id !== 'post-2') }, yard));
  assert.ok(placementError({ ...rack, y: 5 }, bp.pieces, yard));
  const rotated = build(plan(yard, [-.91, 0, .91].map(z => ['stone', 0, z, 90])), yard,
    { x: .25, y: .4, z: 0, n: [1, 0, 0], id: 'stone-2' });
  assert.equal(rotated.pieces.at(-1)!.yaw, 90);
});

test('rolling logs remember the operator of their own rack, even after the rack disappears', t => {
  const s = siege(t, [['guard', 0, -1], ['guard', 4, -2]]);
  advance(s, HZ);
  const puller = s.units.find('guard-1')!, other = s.units.find('guard-2')!;
  s.command(order);
  for (let i = 0; i < HZ * 6 && !s.body(order.id + 'a'); i++) s.step();
  const log = s.body(order.id + 'a')!;
  assert.ok(log);
  s.traps.lift(order.id);
  // Isolate contact with one of the three, while the other guard is busy at a different rope.
  const [x, y, z] = s.pos(log);
  for (const u of [puller, other]) u.b.rb.setTranslation({ x, y: y - log.dims[0] + u.hh + u.r, z }, true);
  other.mem.job = 'logs';
  const hp = [puller.hp, other.hp];
  s.traps.after();
  assert.equal(puller.hp, hp[0]);
  assert.ok(other.hp < hp[1]);
});

test('a nearby mason walks over, pulls and returns. The nearer archer cannot operate it', t => {
  const s = siege(t, [['archer', 1, -1], ['guard', 5, -3], ['mason', -3, -3]]);
  advance(s, HZ);
  const mason = s.units.find('mason-1')!;
  s.command(order); s.command(order);
  advance(s, 32);
  assert.ok(!s.body(order.id + 'a')); assert.ok(Math.hypot(mason.x, mason.z + .83) < 3.45);
  let pulled = false;
  for (let i = 0; i < HZ * 6 && !s.body(order.id + 'a'); i++) {
    s.step(); pulled ||= mason.pose === ANIM.pull;
  }
  assert.ok(pulled); assert.ok(Math.hypot(mason.x, mason.z + .83) < .8);
  const logs = s.bodies.filter(b => b.parent === order.id);
  assert.equal(logs.length, 3); assert.ok(logs.every(b => s.pos(b)[1] > 2.4 && b.rb.linvel().z > 0));
  s.command(order); advance(s, HZ * 4);
  assert.ok(mason.x < -2.5);
  const events = s.drain().events.filter(e => e.rack);
  assert.deepEqual(events.map(e => e.rack), ['walking', 'pulling', 'spent']);
  assert.ok(events.every(e => e.other === mason.id));
  assert.ok(!s.survey().pieces.some(p => p.id === order.id));
});

test('an order can be cancelled and another defender can take over from a fallen operator', t => {
  const s = siege(t, [['guard', 3, -2], ['mason', -5, -2]]);
  s.command(order); advance(s, 20); s.command({ ...order, cancel: true });
  advance(s, 210); assert.ok(s.traps.survives(order.id));
  s.command(order); advance(s, 20);
  s.units.hurt(s.units.find('guard-1')!, 99, 'raid', 'Fell');
  advance(s, 340);
  assert.ok(s.drain().events.some(e => e.rack === 'spent' && e.other === 'mason-1'));
});

test('no worker, no release. Losing the support drops the load and removes the rack', t => {
  const s = siege(t, [['archer', 0, -1]]);
  s.command(order); advance(s, HZ);
  assert.ok(s.drain().events.some(e => e.type === 'refused'));
  assert.ok(!s.body(order.id + 'a'));
  s.discard(s.body('post-2')!); advance(s, 8);
  assert.ok(s.drain().events.some(e => e.rack === 'lost'));
  assert.ok(!s.body(order.id)); assert.ok(s.body(order.id + 'a'));
});

for (const [id, x, z, y] of [['narrows', -9, .6, 4.2], ['lantern', 13, 0, 3.7]] as const) {
  test(id + ' wall walk gives the guard access to the pull cord', t => {
    const sc = SCENARIOS[id], bp = build({ ...sc.starter, units: [
      { id: 'guard-1', kind: 'guard', x: x + 1.8, y, z: z - 1.6, yaw: 0 },
    ] }, sc, { x, z, y: 3, id: null, n: [0, 0, 1] });
    const s = start(t, bp, sc); advance(s, 45);
    s.command(order); advance(s, 180);
    assert.ok(s.drain().events.some(e => e.rack === 'spent' && e.other === 'guard-1'));
  });
}

test('The Long Siege can build a rack live, save its hooks and keep the same operator across recordings', t => {
  const { village, blueprint } = newVillage('normal', 32);
  village.known = ['logs']; village.stock.wood = 100;
  const sc = longScenario(village), s = start(t, blueprint, sc);
  const posts = plan(sc, wall);
  s.command({ type: 'build', pieces: posts.pieces, fastenings: posts.fastenings, units: [] });
  const rack = build(s.bp, sc).pieces.at(-1)!;
  s.command({ type: 'build', pieces: [rack], fastenings: [], units: [] });
  advance(s, HZ);
  assert.ok(readLong({ village, blueprint: s.survey() }).blueprint.pieces.find(p => p.id === rack.id)?.mounted);
  s.command(order); advance(s, 15); s.restart();
  advance(s, 230);
  const events = s.drains().at(-1)!.events;
  assert.ok(events.some(e => e.rack === 'walking'));
  assert.ok(events.some(e => e.rack === 'spent' && e.other === 'guard-1'));
  assert.ok(!s.survey().pieces.some(p => p.id === rack.id));
});
