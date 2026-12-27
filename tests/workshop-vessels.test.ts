import assert from 'node:assert/strict';
import test from 'node:test';
import { D, stage } from './reinforce.lab.ts';
import { withGear, fittings, type Fitting } from '../src/sim/fittings.ts';
import { obscured, LIFE, plume, type Cloud } from '../src/sim/smoke.ts';
import { HZ } from '../src/sim/tune.ts';
import { FUSE } from '../src/sim/fuse.ts';
import type { V3 } from '../src/sim/model.ts';

function prop(kind: Fitting, id = 'plank-1', y = fittings[kind].size[1] / 2) {
  return withGear({ id, kind: 'plank', x: 0, y, z: 3, yaw: 0 }, kind);
}

test('a pot survives placement and breaks once when dropped', () => {
  const bp = D('timber', []);
  bp.pieces.push(prop('smokePot'));
  const g = stage(bp);
  try {
    const pot = g.s.body('plank-1')!;
    assert.ok(pot);
    assert.equal(g.s.shots.clouds.length, 0);
    pot.rb.setTranslation({ x:0, y:2, z:3 }, true);
    g.step(2 * HZ);
    assert.ok(pot.gone);
    assert.equal(g.log.filter(e => e.cloud).length, 1);
  } finally { g.free(); }
});

test('a falling cask breaks a stationary pot', () => {
  const bp = D('timber', []);
  bp.pieces.push(prop('smokePot'), prop('water', 'plank-2', 2.4));
  const g = stage(bp);
  try {
    assert.equal(g.log.filter(e => e.cloud && e.id === 'plank-1').length, 1);
  } finally { g.free(); }
});

test('smoke interrupts sight in both directions, with close and high sight lines clear', () => {
  const c: Cloud = {start:0, origin:[0,0,0], wind:[0,0], limits:Array(32).fill(6)};
  const a: V3 = [-5,1,0], b: V3 = [5,1,0];
  assert.ok(obscured([c], HZ, a, b));
  assert.ok(obscured([c], HZ, b, a));
  assert.ok(!obscured([c], HZ, [0,1,0], [1,1,0]));
  assert.ok(!obscured([c], HZ, [-5,4,0], [5,4,0]));
  assert.ok(!obscured([c], HZ * LIFE, a, b));
  assert.ok(!obscured([{...c, limits:Array(32).fill(.2)}], HZ, a, b));
  assert.ok(plume({...c, wind:[3,0]}, 2).dx > 0);
});

test('lighting the workshop powder barrel uses the dwarf fuse and a single blast', () => {
  const bp = D('timber', []);
  bp.pieces.push(prop('powderKeg'));
  const g = stage(bp);
  try {
    const keg = g.s.body('plank-1')!;
    g.s.fire.spark(g.s.pos(keg), keg, 'arrow');
    g.step(FUSE * HZ - 1);
    assert.ok(!keg.gone);
    g.step(5);
    assert.ok(keg.gone);
    assert.equal(g.log.filter(e => e.type === 'blast').length, 1);
  } finally { g.free(); }
});
