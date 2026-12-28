import assert from 'node:assert/strict';
import test from 'node:test';
import { ANIM, HZ } from '../src/sim/tune.ts';
import { stage } from './reinforce.lab.ts';

for (const [kind, ammo] of [['archer', 'arrows'], ['crossbow', 'bolts'], ['archer', 'fire']] as const) {
  test(`Hold fire interrupts a drawn shot and preserves ${ammo} until firing resumes`, t => {
    const supply = { credits: 5, spent: 0, rounds: {} };
    const g = stage(null, [[kind, 0, -3]], { supply });
    t.after(g.free);
    const archer = g.us.home[0], enemy = g.us.recruit('bowman', 0, 9);
    g.s.command({ type: 'target', id: enemy.id });
    if (ammo === 'fire') g.s.command({ type: 'fire', on: true });
    assert.ok(g.step(2 * HZ, () => archer.pose === ANIM.shoot && archer.poseT > .2), g.told());
    g.s.command({ type: 'holdFire', on: true });
    g.step(4 * HZ);
    assert.equal(archer.mem.mark, null);
    assert.deepEqual(g.s.supply, supply);
    assert.ok([...g.shots.values()].some(s => s.by === enemy.id), g.told());
    const fired = () => [...g.shots.values()].some(s => s.by === archer.id);
    assert.ok(!fired());
    g.s.command({ type: 'holdFire', on: false });
    assert.equal(g.s.orders.target, enemy.id);
    assert.ok(g.step(4 * HZ, fired), g.told());
    assert.ok(g.s.supply!.rounds[ammo]);
    assert.equal(g.s.supply!.spent, ammo === 'fire' ? 2 : 1);
  });
}

test('Archers still obey movement orders and fight at close quarters while conserving ammo', t => {
  const g = stage(null, [['archer', 0, -3]], { id: 'sandbox', supply: { credits: 5, spent: 0, rounds: { arrows: 3 } } });
  t.after(g.free);
  const archer = g.us.home[0];
  g.s.command({ type: 'holdFire', on: true });
  g.s.command({ type: 'move', ids: [archer.id], x: 0, y: 0, z: 1 });
  assert.ok(g.step(5 * HZ, () => archer.z > .6), g.told());
  g.us.recruit('footman', 0, 10);
  assert.ok(g.step(8 * HZ, () => archer.state === 'fight'), g.told());
  assert.equal(g.s.supply!.rounds.arrows, 3);
  assert.equal(g.shots.size, 0);
});
