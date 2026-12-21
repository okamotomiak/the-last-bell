import { test } from 'node:test';
import assert from 'node:assert/strict';
import R from '@dimforge/rapier3d-compat';
import { blank, bench, locate, stock, setPart, designPlan, openDesign } from '../src/game/designer.ts';
import { configureGear } from '../src/game/workshopEdits.ts';
import { previewTrap } from '../src/game/trapPlans.ts';
import { cost, runError, type Blueprint } from '../src/sim/model.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { editRails, railProfile, railPoint, railRun } from '../src/sim/rail.ts';
import { gearIssue } from '../src/sim/fittings.ts';
import { SETTLE } from '../src/sim/tune.ts';
await R.init();
function checked(result: Blueprint | string) {
  if (typeof result === 'string') assert.fail(result);
  return result;
}
const cart = (bp: Blueprint) => bp.pieces.find((p) => p.gear?.kind === 'cart')!;
const sections = (rise: number) => [
  { run: 2, rise: 0 },
  { run: 3, rise },
];
function route(rise: number, stop = 8) {
  const bp = blank(),
    c = stock(bp, 'cart');
  c.gear = { ...editRails({ ...c.gear!, drop: 1.75 }, 3, sections(rise)), stop };
  return checked(setPart(bp, locate(bp, c, [0, 0, -4], true, true)));
}
test('An approaching cart stops short of a missing section on a joined route',()=>{
  const bp=route(1), p=cart(bp);
  p.motion={brokenRails:[1]};
  const testRun=new DesignTest(R,bp);
  try {
    testRun.advance(SETTLE+240);
    const state=testRun.sim.machines.state(p.id)!;
    assert.equal(state.jam,'Broken track');
    assert.ok(state.at! > 2 && state.at! < 3);
    assert.ok(gearIssue({...p,motion:{brokenRails:[3]}}));
  } finally {testRun.free();}
});

test('A joined rail has a level middle, continuous distance and valid support pairs', () => {
  const bp = route(1),
    c = cart(bp),
    { points, legs } = railProfile(c.gear!);
  assert.equal(legs.length, 4);
  assert.equal(railPoint(points, 4).slope, 0);
  for (let i = 0; i <= 80; i++) assert.ok(Math.abs(railRun(points, railPoint(points, i / 10).distance) - i / 10) < 1e-6);
  assert.equal(runError(bp, bench), null);
  assert.ok(runError({ ...bp, pieces: bp.pieces.filter((p) => p !== bp.pieces.find((q) => q.kind === 'post')) }, bench));
  for (const rise of [-1, 2.5, NaN]) assert.ok(gearIssue({ ...c, gear: editRails(c.gear!, 3, sections(rise)) }));
});
test('Extending a placed track reuses supports, updates the stop and survives save and rotation', () => {
  const bp = route(1),
    c = cart(bp);
  const short = checked(configureGear(bp, c, editRails(c.gear!, 3, [])));
  assert.equal(cart(short).gear?.stop, 3);
  assert.ok(cost(short) < cost(bp));
  const again = checked(configureGear(short, cart(short), editRails(cart(short).gear!, 3, sections(1))));
  assert.equal(cost(again), cost(bp));
  assert.equal(cart(again).gear?.stop, 8);
  const copy = checked(openDesign(designPlan(again, 'Valley')));
  assert.deepEqual(cart(copy).gear?.sections, sections(1));
  const rotated = previewTrap(designPlan(copy, 'Valley'), { x: 0, z: 0, yaw: 90 }, blank(), bench);
  assert.equal(rotated.error, null);
  assert.equal(runError(rotated.next, bench), null);
});
function coast(bp: Blueprint, loaded = false) {
  const c = cart(bp);
  const stone = locate(bp, stock(bp, 'stone'), [0, 0, -4], true, true);
  if (loaded) bp = checked(setPart(bp, stone));
  const t = new DesignTest(R, bp),
    s = t.sim;
  try {
    t.advance(SETTLE);
    const body = s.body(c.id)!;
    const distances: number[] = [],
      offset: number[] = [],
      events: string[] = [];
    for (let i = 0; i < 24; i++) {
      const f = t.advance(15);
      assert.ok(!body.gone);
      const z = s.pos(body)[2];
      distances.push(z - c.z);
      if (loaded && s.body(stone.id)) offset.push(s.pos(s.body(stone.id)!)[2] - z);
      for (const e of f.data.events) events.push(e.observed);
    }
    return { distances, offset, events: events.join(' ') };
  } finally {
    t.free();
  }
}
test('The same drop clears a low rise but rolls back across the valley on a steep rise', () => {
  const low = coast(route(1)),
    high = coast(route(2.25));
  assert.match(low.events, /reached the stop/);
  assert.ok(Math.abs(low.distances.at(-1)! - 8) < 0.02);
  assert.ok(Math.max(...high.distances) > 6.5 && Math.max(...high.distances) < 7.6);
  assert.match(high.events, /rolling back/);
  assert.doesNotMatch(high.events, /reached the stop/);
  assert.ok(high.distances[17] < 2);
  assert.deepEqual(coast(route(2.25)), high);
});
test('Intermediate stops hold and loose cargo follows the curved guide until braking', () => {
  const early = coast(route(1, 4));
  assert.ok(Math.abs(early.distances.at(-1)! - 4) < 0.02);
  const cargo = coast(route(1), true);
  assert.ok(Math.abs(cargo.offset[6]) < 0.2);
  assert.ok(cargo.offset.some((x) => x > 0.7));
});
