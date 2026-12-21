import { crushing } from '../src/sim/units.ts';
import { TUNE } from '../src/sim/tune.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { siegeScenario, SIEGE0 } from '../src/game/siege.ts';
import { plan } from '../src/sim/layout.ts';
import { run } from './lab.ts';
import { impactTrials, measure } from './impact.lab.ts';

test('centred hits never weaken as only drop, roll speed or mass increases', () => {
  const trials = impactTrials();
  for (const hit of trials) {
    const { mode, value, kg, damage } = hit;
    const detail = JSON.stringify(hit);
    assert.equal(damage, hit.total, 'a single hit must not repeat ' + detail);
    for (const prev of trials) {
      if (prev.mode !== mode || prev.value > value || prev.kg > kg) continue;
      assert.ok(damage >= prev.damage, JSON.stringify(prev) + ' exceeded ' + detail);
    }
  }
  for (const mode of ['deck', 'stone', 'rackDrop', 'roll']) {
    const rows = trials.filter((t) => t.mode === mode);
    for (const kg of new Set(rows.map((t) => t.kg))) {
      const points = rows.filter((t) => t.kg === kg);
      assert.ok(points.at(-1)!.damage > points[0].damage, mode + ' must respond to speed or drop');
    }
    if (mode !== 'stone') {
      const points = rows.filter((t) => t.value === 5);
      assert.ok(points[0].damage < points[1].damage && points[1].damage < points[2].damage, mode + ' must respond to mass');
    }
  }
});

test('the floor cannot mask an overhead hit or turn resting weight into damage', () => {
  assert.equal(measure('deck', 0).first, -1);
  assert.equal(measure('deck', 0.5, 90).state, 'fallen');
  assert.ok(measure('deck', 2).damage >= 5);
  assert.equal(measure('deck', 3, 360).state, 'down');
  assert.equal(measure('stone', 2).state, 'down');
  assert.equal(measure('deck', 3, 360, 5).first, -1);
});

test('rack logs distinguish the ordinary hit, a glancing end, a miss and a slow roll', () => {
  // A rack log at running speed crushes whoever it meets.
  const direct = measure('roll', 5);
  assert.ok(direct.damage >= 3);
  assert.equal(direct.state, 'down');
  const graze = measure('roll', 7, undefined, 1.6);
  assert.ok(graze.damage > 0 && graze.damage < measure('roll', 7).damage);
  assert.equal(measure('roll', 7, undefined, 1.8).first, -1);
  assert.equal(measure('roll', 1.5, 90).first, -1);
  assert.deepEqual(measure('roll', 5), direct);
});

test('the full Sandbox rack can hit a crowd but never counts its three logs as three hits on one person', () => {
  const yard = siegeScenario(SIEGE0);
  const bp = plan(yard, [['logroll', 0, -1.5]], null, []);
  const { events, sim } = run(bp, yard, {}, undefined, 10);
  try {
    assert.equal(sim.bodies.filter((b) => b.parent === 'logroll-1').length, 3);
    const hits = events.filter((e) => e.other === 'logroll-1' && (e.type === 'hurt' || e.type === 'down'));
    assert.ok(hits.length >= 3);
    assert.equal(new Set(hits.map((e) => e.id)).size, hits.length);
    const damage = hits.map((e) => {
      const u = sim.units.find(e.id)!;
      return u.maxHp - u.hp;
    });
    assert.ok(new Set(damage).size > 1, 'the rack should no longer deal a flat two HP');
  } finally {
    sim.free();
  }
});

test('a heavy load at speed puts a footman out, a light knock does not', () => {
  assert.ok(crushing(300, 2, TUNE.crush) >= 3, 'a swinging log');
  assert.ok(crushing(120, Math.sqrt(2 * 9.8 * 2), TUNE.crush) >= 3, 'a grate dropped two metres');
  assert.ok(crushing(20, 1, TUNE.crush) < 1, 'a plank brushing past');
});
