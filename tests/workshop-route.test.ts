import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RAPIER } from './lab.ts';
import { bench, blank, stock } from '../src/game/designer.ts';
import { DesignTest, trialRun } from '../src/game/designerTest.ts';
import { pathFits, testEntry, testSite } from '../src/game/designYard.ts';
import { sizeOf, type V3 } from '../src/sim/model.ts';
import { SETTLE, HZ } from '../src/sim/tune.ts';

const start: V3 = [0, 0, 4.5];
const bends: V3[] = [[3, 0, 3], [3, 0, -3]];

function lane() {
  const bp = blank();
  for (const [kind, z] of [['trip', 1.5], ['plate', -1.5]] as const) {
    const p = stock(bp, kind);
    bp.pieces.push({ ...p, x: 3, z, y: sizeOf(p)[1] / 2 });
  }
  return bp;
}

test('a drawn detour trips the line then presses the plate, repeatably, before normal movement resumes', () => {
  const bp = lane(), before = structuredClone({ bp, bends });
  function run(path?: V3[]) {
    const trial = new DesignTest(RAPIER, bp, start, 'scout', bench, true, path);
    try {
      const { data } = trial.advance(SETTLE + 6 * HZ);
      const u = trial.sim.units.list[0];
      assert.equal(u.testRoute, undefined);
      assert.ok(u.z < -4, 'continues to the bell after the final turn');
      return data.events.filter(e => e.device === 'trip').map(e => [e.id, e.other, e.tick]);
    } finally { trial.free(); }
  }
  assert.deepEqual(run(), []);
  const hits = run(bends);
  assert.deepEqual(hits.map(([id, who]) => [id, who]), bp.pieces.map(p => [p.id, 'footman-1']));
  assert.deepEqual(run(bends), hits);
  assert.deepEqual({ bp, bends }, before);
});

test('the whole squad gets independent progress along a path translated with the yard', t => {
  const draft = lane();
  const site = testSite(draft, { bp: blank(), sc: bench, centre: { x: -6, z: -3 }, floor: 0 });
  assert.ok(pathFits(bends, site.yard));
  assert.equal(pathFits([[-9, 0, 0]], site.yard), false);
  const { bp, sc } = trialRun(draft, [0, 0], site);
  const { scout, route } = testEntry(start, bends, site);
  assert.deepEqual(scout, [-6, 0, 1.5]);
  assert.deepEqual(route, [[-3, 0, 0], [-3, 0, -6]]);
  assert.deepEqual(testEntry(undefined, bends, site), {}, 'gravity alone has no raiders or route');
  const trial = new DesignTest(RAPIER, bp, scout, 'squad', sc, false, route);
  t.after(() => trial.free());
  trial.advance(SETTLE + 1);
  const squad = trial.sim.units.list;
  assert.equal(squad.length, 8);
  assert.equal(new Set(squad.map(u => u.testRoute)).size, 8);
  const { data } = trial.advance(8 * HZ);
  assert.deepEqual(data.events.filter(e => e.device === 'trip').map(e => e.id), draft.pieces.map(p => p.id));
  assert.ok(squad.every(u => u.z < -1), 'everyone cleared the first turn despite crowding');
});

test('a path cannot push a raider through a wall or fire a trigger behind it', t => {
  const bp = lane();
  const stone = stock(bp, 'stone');
  bp.pieces.push({ ...stone, x: 3, y: 1, z: 2.4, cut: [4, 2, .6] });
  const trial = new DesignTest(RAPIER, bp, start, 'scout', bench, true, bends);
  t.after(() => trial.free());
  const { data } = trial.advance(SETTLE + 5 * HZ);
  assert.equal(data.events.some(e => e.device === 'trip'), false);
  assert.ok(trial.sim.units.list[0].z > 2.4);
});
