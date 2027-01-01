import assert from 'node:assert/strict';
import test from 'node:test';
import { bowFan, engineFan, fansBuilt, fewer, type Fan } from '../src/game/view/ranges.ts';
import { SIGHT, bowReach } from '../src/sim/ranges.ts';
import { HOME_BALLISTA, KIT } from '../src/sim/engine-throw.ts';
import { fresh, XP } from '../src/sim/veterans.ts';
import type { Blueprint } from '../src/sim/model.ts';

test('an archer reaches further from high up and with training, and less in rain', () => {
  assert.equal(bowReach('archer', 0, 0), 24);
  assert.equal(bowReach('archer', 2.5, 0), 26.5);
  assert.equal(bowReach('archer', 30, 0), 28);
  assert.ok(Math.abs(bowReach('archer', 0, 1) - 24 * 0.65) < 1e-9);
  const career = { ...fresh(), xp: XP[2] };
  assert.equal(bowReach('archer', 0, 0, career), 25);
  assert.equal(bowReach('longbow', 0, 0, { ...career, xp: XP[5], spec: 0 }) - bowReach('longbow', 0, 0), 4, 'one metre from training and three as a Long shot');
  assert.equal(bowReach('crossbow', 0, 0, career), 24, 'a crossbowman trains other things');
});
test('the shape drawn is the one they shoot by', () => {
  assert.equal(bowFan('archer', false, [1, 0, 2], 0.05, 0)!.hi, 24);
  assert.equal(bowFan('bowman', true, [1, 0, 2], 3, 0)!.hi, SIGHT);
  assert.equal(bowFan('mountedArcher', false, [1, 0, 2], 1, 0)!.hi, SIGHT);
  assert.equal(bowFan('guard', false, [0, 0, 0], 0, 0), null);
  const home = engineFan('ballista', false, 0, 0, 0)!, raid = engineFan('ballista', true, 0, 0, 0)!;
  assert.deepEqual([home.lo, home.hi, home.half, raid.hi], [2, 30, Math.PI / 2, 40]);
  assert.deepEqual([home.lo, home.hi], [HOME_BALLISTA.min, HOME_BALLISTA.max]);
  assert.ok(Math.abs(home.half - HOME_BALLISTA.arc * Math.PI / 180) < 1e-9);
  assert.equal(raid.hi, KIT.ballista!.max); assert.equal(raid.half, Math.PI / 2);
  for (const type of ['ram', 'tower', 'bastion', 'rocks', 'stone']) assert.equal(engineFan(type, true, 0, 0, 0), null);
});
test('every shot strays more the further it goes', () => {
  for (const f of [bowFan('archer', false, [0, 0, 0], 0, 0), bowFan('bowman', true, [0, 0, 0], 0, 0), engineFan('mangonel', false, 0, 0, 0), engineFan('ballista', false, 0, 0, 0), engineFan('volley', false, 0, 0, 0)]) assert.ok(f!.miss[1] > f!.miss[0] && f!.miss[0] > 0);
});
test('only who is selected shows, and a crowd is thinned out but none is lost far away', () => {
  const bp = { pieces: [{ id: 'mangonel-1', kind: 'mangonel', x: 0, y: 0, z: 0, yaw: 90 }], units: [{ id: 'archer-1', kind: 'archer', x: 0, y: 0, z: 0, yaw: 0 }, { id: 'archer-2', kind: 'archer', x: 3, y: 0, z: 0, yaw: 0 }] } as unknown as Blueprint;
  assert.equal(fansBuilt(bp, new Set(), 0).length, 0); assert.equal(fansBuilt(bp, new Set(['archer-2']), 0)[0].x, 3); assert.equal(fansBuilt(bp, new Set(['mangonel-1']), 0)[0].yaw, Math.PI / 2);
  const f = bowFan('archer', false, [0, 0, 0], 0, 0)!, all: Fan[] = Array.from({ length: 90 }, (_, i) => ({ ...f, x: (i % 10) * 0.6, z: Math.floor(i / 10) * 0.6 })), lone = { ...f, x: 40 }, out = fewer([...all, lone]);
  assert.ok(out.length <= 32); assert.ok(out.includes(lone));
});
