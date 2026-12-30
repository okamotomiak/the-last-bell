import test from 'node:test';
import assert from 'node:assert/strict';
import { bearAxes, bearMatchups, bearStats } from '../src/game/guide/bearStats.ts';
import { entryOf } from '../src/game/guide/entries.ts';
import { guidePicture } from '../src/game/portraits.ts';
import { BEAR } from '../src/sim/bearCombat.ts';
import { HZ } from '../src/sim/tune.ts';

test('the bear guide keeps the stat order and plots swipes per second', () => {
  const facts = entryOf('bear').facts;
  assert.deepEqual(facts.slice(0, 7).map(([key]) => key),
    ['Cost', 'Weight', 'Health', 'Speed', 'Range', 'Attack interval', 'Damage']);
  assert.equal(bearStats.Health, `${BEAR.hp} HP`);
  assert.equal(bearStats['Attack interval'], `${BEAR.swipe / HZ} s`);
  assert.equal(bearAxes.find(a => a.label === 'Attack rate')!.ratio, HZ / BEAR.swipe / 2);
  assert.equal(bearAxes.length, 5);
  for (const axis of bearAxes) assert.ok(axis.ratio > 0 && axis.ratio <= 1, axis.label);
});

test('bear matchups have distinct illustrated guide pages and explanations', () => {
  const ids = new Set<string>();
  assert.deepEqual(bearMatchups.map(g => g.title), ['Vulnerable to', 'Strong against']);
  for (const group of bearMatchups) {
    assert.ok(group.units.length);
    for (const { id, reason } of group.units) {
      assert.equal(entryOf(id).id, id);
      assert.ok(guidePicture(id) && reason && !ids.has(id), id);
      ids.add(id);
    }
  }
});
