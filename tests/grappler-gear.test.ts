import assert from 'node:assert/strict';
import test from 'node:test';
import { stage } from './reinforce.lab.ts';
import { gearAt } from '../src/sim/grapplerGear.ts';
import type { Shot } from '../src/sim/tune.ts';

test('a pressured grappler escapes in smoke once and uses three knives before closing', () => {
  const g = stage(null, [['guard', 0, 2]]);
  try {
    const u = g.us.recruit('stealthGrappler', 0, 3.1), guard = g.us.home[0];
    guard.hp = 50;
    assert.ok(g.step(30, () => u.mem.inSmoke), g.told());
    const cloud = g.s.shots.clouds[0];
    assert.ok(cloud);
    const [x,y,z] = cloud.origin;
    assert.ok(g.step(40, () => g.s.shots.shrouded([x-4,y+.6,z], [x+4,y+.6,z])));
    assert.ok(g.step(120, () => u.z > 5.6 && !u.mem.inSmoke), g.told());
    assert.ok(g.step(1300, () => u.state === 'fight'), g.told());
    assert.equal(u.mem.thrown, 3);
    assert.equal([...g.shots.values()].filter(s => s.by === u.id && s.what === 'knife').length, 3);
    assert.equal(g.log.filter(e => e.smokeBomb).length, 1);
    const shot: Shot = { id: 1, by: u.id, side: 'raid', born: 40, end: 50, from: [0,0,0], vel: [1,0,0], acc: [0,0,0], fire: false, hit: null, what: 'knife' };
    const shots: Shot[] = [shot, { ...shot, hit: guard.id }, { ...shot, id: 2, what: 'hook', born: 70 }];
    assert.deepEqual(gearAt(shots, g.log, u.id, g.s.tick), { knives: 2, hook: 0, smoke: 0 });
    assert.deepEqual(gearAt(shots, g.log, u.id, 60), { knives: 2, hook: 1, smoke: 1 });
    assert.deepEqual(gearAt(shots, g.log, u.id, 10), { knives: 3, hook: 1, smoke: 1 });
  } finally { g.free(); }
});
