import assert from 'node:assert/strict';
import test from 'node:test';
import { D, stage } from './reinforce.lab.ts';

for (const stairs of [true, false]) {
  test('raiding bowman fires from ' + (stairs ? 'a reachable deck' : 'the ground below an inaccessible deck'), () => {
    const b = D('timber', [
      ['post', -1, 3], ['post', 1, 3], ['post', -1, 3.92], ['post', 1, 3.92],
      ['plank', 0, 3], ['plank', 0, 3.92],
    ]);
    if (stairs) b.pieces.push({ id: 'stairs-1', kind: 'stairs', x: 0, y: 1.2, z: 1.34, yaw: 0 });
    const g = stage(b, [['guard', 7, 5]]);
    try {
      const u = g.us.recruit('bowman', -3, 0);
      assert.ok(g.step(600, () => [...g.shots.values()].some(s => s.by === u.id)), g.told());
      assert.equal(g.us.feet(u) > 2.4, stairs, g.told());
    } finally { g.free(); }
  });
}

for (const raid of [true, false]) {
  test((raid ? 'bowman' : 'defending archer') + ' fires at a lone plated opponent', () => {
    const g = stage(null, [[raid ? 'knight' : 'archer', 0, -3]]);
    try {
      const other = g.us.recruit(raid ? 'bowman' : 'captain', 0, 9);
      const [shooter, target] = raid ? [other, g.us.home[0]] : [g.us.home[0], other];
      assert.ok(g.step(300, () => shooter.mem.mark === target.id &&
        [...g.shots.values()].some(s => s.by === shooter.id)), g.told());
    } finally { g.free(); }
  });
}

test('only occasional arrow hits find gaps in plate', () => {
  const g = stage(null, [['knight', 0, -3]]);
  try {
    const k = g.us.home[0], bow = g.us.recruit('bowman', 0, 9);
    const roll = g.s.rand;
    for (const [chance, damage] of [[.08, 0], [.079, 1]]) {
      g.s.rand = () => chance;
      g.us.arrow(k.b, [0,0,-1], bow.id, 'Hit by an arrow');
      assert.equal(k.maxHp - k.hp, damage);
    }
    g.s.rand = roll;
  } finally { g.free(); }
});
