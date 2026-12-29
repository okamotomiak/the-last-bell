import test from 'node:test';
import assert from 'node:assert/strict';
import { run } from './lab.ts';
import { blank, bench, benchArch, designPlan, openDesign } from '../src/game/designer.ts';
import { archAlone, listPrice, WALL } from '../src/game/editing.ts';
import { previewTrap } from '../src/game/trapPlans.ts';
import { cost, cutError, sizeOf, unitError, type Blueprint, type Scenario } from '../src/sim/model.ts';

test('a vault fits the same opening in both editors and keeps its dimensions through a saved plan', () => {
  const arch = { width: 3.5, pier: 1.5, depth: 2 };
  const wall = { ...WALL, arch };
  const bp = archAlone(wall);
  assert.equal(bp.pieces.length, 36);
  assert.equal(cost(bp), listPrice('arch', wall));
  const draft = benchArch(blank(), 0, 0, 0, 0, arch);
  assert.deepEqual(draft.stones, bp.pieces);
  const plan = designPlan(bp, 'Vault');
  const opened = openDesign(JSON.parse(JSON.stringify(plan)));
  if (typeof opened === 'string') assert.fail(opened);
  const placed = previewTrap(plan, { x: 0, z: 0, yaw: 90 }, blank(), bench);
  assert.equal(placed.error, null);
  assert.equal(cost(placed.next), cost(bp));
  const keys = placed.next.pieces.filter(p => p.kind === 'wedge' && !p.roll);
  assert.equal(keys.length, 4);
  for (const p of keys) {
    assert.ok(Math.abs(p.y - sizeOf(p)[1] / 2 - (arch.pier + arch.width / 2)) < .003);
    assert.equal(p.yaw, 90);
  }
  assert.equal(unitError({ id:'archer-1', kind:'archer', x:0, y:0, z:0, yaw:0 }, placed.next.pieces, [], bench), null);
  assert.ok(cutError({ kind: 'wedge', cut: [8, .5, .5] }));
});

test('a vault needs level supports across its full depth', () => {
  const bp = blank();
  bp.pieces.push({ id: 'stone-1', kind: 'stone', x: 1.5, y: .25, z: .75, yaw: 0 });
  const draft = benchArch(bp, 0, 0, 0, 0, { width: 2.5, pier: 1, depth: 2 });
  assert.match(String(draft.bp), /same height/);
  assert.equal(bp.pieces.length, 1);
});

test('a mortared vault intercepts a falling siege stone above the passage', () => {
  const sc: Scenario = { ...bench, duration: 2.5, impacts: [{ t: 1.8, from: [0, 10, 2], target: [0, 0, 0], mass: 120, flight: 1 }] };
  const shot = (bp: Blueprint) => {
    let lowest = Infinity;
    const { sim } = run(bp, sc, {}, s => {
      const rock = s.bodies.find(b => b.kind === 'boulder' && !b.gone);
      if (!rock) return;
      // A rock can roll off the end. Only measure it over the covered passage.
      const [x, y, z] = s.pos(rock);
      if (Math.abs(x) < 1.25 && Math.abs(z) < 1) lowest = Math.min(lowest, y);
    });
    sim.free();
    return lowest;
  };
  const roof = archAlone({ ...WALL, arch: { width: 2.5, pier: 1, depth: 2 } });
  assert.ok(shot(blank()) < 1);
  const hit = shot(roof);
  assert.ok(hit > 2.25 && hit < 3.5, 'lowest height over the passage ' + hit);
});
