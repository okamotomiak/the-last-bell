import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { starterPlans } from '../src/game/starterPlans.ts';
import { blank, bench, designPlan, openDesign } from '../src/game/designer.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { previewTrap, validTrapPlan, type TrapPlan } from '../src/game/trapPlans.ts';
import { cost, parseBlueprint, SPEC } from '../src/sim/model.ts';
import { buildLock, priceOf, PRICE } from '../src/sim/village.ts';

function read(plan: TrapPlan) {
  const bp = openDesign(JSON.parse(JSON.stringify(plan)));
  if (typeof bp === 'string') assert.fail(bp);
  return bp;
}

for (const { plan } of starterPlans()) {
  test(plan.name + ' can be edited, saved, reopened and rotated in another yard', () => {
    assert.ok(validTrapPlan(plan));
    const bp = read(plan);
    const saved = designPlan(bp, 'My copy');
    assert.ok(validTrapPlan(saved));
    const copy = read(saved);
    assert.equal(cost(copy), cost(plan));
    assert.equal(copy.fastenings.length, plan.fastenings.length);
    for (const yaw of [0,90,180,270]) {
      const result = previewTrap(saved, { x:0, z:0, yaw }, blank(), bench);
      assert.equal(result.error, null);
      assert.equal(result.next.pieces.length, plan.pieces.length);
      parseBlueprint(result.next, { [bench.id]: bench });
    }
    bp.pieces[0].x = 8;
    assert.deepEqual(starterPlans().find(s => s.plan.name === plan.name)!.plan, plan);
  });
}

test('the standard gate and log rack retain yard costs, locks and permissions', () => {
  for (const kind of ['gate','logroll'] as const) {
    const plan = starterPlans().find(s => s.plan.pieces[0].kind === kind)!.plan;
    assert.equal(cost(plan), SPEC[kind].cost);
    assert.deepEqual(priceOf(plan), PRICE[kind]);
    assert.equal(buildLock(plan, [])?.id, kind === 'gate' ? 'gates' : 'logs');
    const restricted = { ...bench, allowed: bench.allowed.filter(k => k !== kind) };
    assert.ok(previewTrap(plan, {x:0,z:0,yaw:0}, blank(), restricted).error);
  }
});

test('a gatehouse and a single gate respond independently and together after a save', t => {
  const gate = starterPlans().find(s => s.plan.name === 'Gate')!.plan;
  const house = starterPlans().find(s => s.plan.name === 'Timber gatehouse')!.plan;
  const left = previewTrap(house, {x:-3,z:0,yaw:0}, blank(), bench);
  assert.equal(left.error, null);
  const both = previewTrap(gate, {x:3,z:0,yaw:90}, left.next, bench);
  assert.equal(both.error, null);
  const bp = parseBlueprint(JSON.parse(JSON.stringify(both.next)), { [bench.id]: bench });
  const d = new DesignTest(RAPIER, bp);
  t.after(() => d.free());
  d.advance(100);
  const positions = () => bp.pieces.filter(p => p.kind === 'gate').map(p => d.sim.gateOpen(p.id));
  assert.deepEqual(positions(), [0,0]);
  for (const kind of ['open','close'] as const) {
    d.advance(150,{kind,id:'gate-1'});
    assert.deepEqual(positions(), [kind === 'open' ? 1 : 0,0]);
  }
  for (const open of [true,false,true,false]) {
    d.sim.driveGate({id:null,open});
    d.advance(150);
    assert.deepEqual(positions(), open ? [1,1] : [0,0]);
  }
});

for (const [name, releases] of Object.entries({'Swinging log':1, 'Boulder deadfall':1, 'Dropping platform':2, 'Log ramp':1})) {
  test(name + ' holds until the raider trips the release, including after editing and saving', t => {
    const starter = starterPlans().find(s => s.plan.name === name)!.plan;
    const copy = designPlan(read(starter), 'My trap');
    const d = new DesignTest(RAPIER, read(copy), [0,0,4.5]);
    t.after(() => d.free());
    const before = d.advance(120);
    assert.ok(!before.data.events.some(e => e.rope === 'paid' || e.type === 'release'));
    const load = d.sim.body(name === 'Log ramp' || name === 'Swinging log' ? 'beam-1' : 'plank-1')!;
    const initial = d.sim.pos(load);
    assert.ok(initial[1] > 1);
    const after = d.advance(310);
    assert.equal(after.data.events.filter(e => e.rope === 'paid').length, releases);
    assert.ok(Math.hypot(...d.sim.pos(load).map((n,i) => n - initial[i])) > .45);
  });
}
