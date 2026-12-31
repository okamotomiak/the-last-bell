import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { bearAxes, bearMatchups, bearStats } from '../src/game/guide/bearStats.ts';
import { statIcons } from '../src/game/guide/statIcons.ts';
import { powerOf } from '../src/game/guide/power.ts';
import { combatAxes, combatProfiles } from '../src/game/guide/combatProfiles.ts';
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
  assert.equal(bearAxes.find(a => a.label === 'Attack rate')!.value, '0.83/s');
  assert.equal(bearAxes.find(a => a.label === 'Attack rate')!.ratio, HZ / BEAR.swipe / 2);
  assert.equal(bearAxes.length, 6);
  for (const axis of bearAxes) assert.ok(axis.ratio !== null && axis.ratio > 0 && axis.ratio <= 1, axis.label);
});

test('combat stats have distinct icons in guide order', () => {
  assert.deepEqual(Object.keys(statIcons), ['Speed', 'Range', 'Attack interval', 'Damage', 'Damage against a braced target']);
  const paths = Object.values(statIcons);
  assert.equal(new Set(paths).size, paths.length);
  for (const path of paths) assert.ok(existsSync('public' + path), path);
});

test('all comparison units use the same unclipped radar scales and axis order', () => {
  for (const [id, stats] of Object.entries(combatProfiles)) {
    assert.equal(entryOf(id).id, id);
    const axes = combatAxes(stats);
    assert.deepEqual(axes.map(a => a.label), ['Health', 'Speed', 'Range', 'Attack rate', 'Damage', 'Power']);
    const power = powerOf(id)?.power;
    assert.deepEqual(axes.map(a => a.ratio), [
      stats.hp / 30, stats.speed / 10, stats.range / 40, stats.interval === null ? null : 1 / stats.interval / 2,
      stats.damage / 5, power === undefined ? null : power / 1500,
    ], id);
    for (const { label, ratio } of axes) {
      if (id === 'griffin' && label === 'Power' || ['powderGoblin', 'cinderborn'].includes(id) && label === 'Attack rate') assert.equal(ratio, null, id);
      else assert.ok(ratio !== null && ratio > 0 && ratio <= 1, id + ' ' + label);
    }
  }
  assert.equal(combatAxes(combatProfiles.knight)[0].ratio, bearAxes[0].ratio);
  assert.ok(combatAxes(combatProfiles.longbow)[2].ratio! > combatAxes(combatProfiles.archer)[2].ratio!);
  assert.ok(combatAxes(combatProfiles.guard)[3].ratio! > combatAxes(combatProfiles.crossbow)[3].ratio!);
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
