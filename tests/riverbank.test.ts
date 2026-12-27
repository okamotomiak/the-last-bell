// The castle's own people at the edge of water that belongs to the yard: they keep their feet on the bank, and whoever does get in is lost as ever.
import assert from 'node:assert/strict';
import test from 'node:test';
import { stage } from './reinforce.lab.ts';
import { HZ } from '../src/sim/tune.ts';
import type { UnitKind } from '../src/sim/model.ts';

const river = { x0: -8, x1: 8, z0: 2, z1: 7 }, yard = { march: true as const, moats: [river] };
const splashes = (g: ReturnType<typeof stage>) => g.log.filter(e => e.type === 'splash').map(e => e.id);

test('sent as a group to places along the edge of a river, nobody slides in', () => {
  const g = stage(null, (['vanguard', 'guard', 'bowman'] as UnitKind[]).map((k, i) => [k, i * 1.5 - 1.5, -2]), yard); try {
    for (const [x, off] of [[-6, .1], [5, .2], [-2, .05], [3, .15], [-5, .24], [0, .1]]) {
      g.s.command({ type: 'move', ids: g.us.home.map(u => u.id), x, y: 0, z: river.z0 - off }); g.step(14 * HZ);
      assert.deepEqual(splashes(g), [], g.told()); for (const u of g.us.home) assert.ok(u.hp === u.maxHp && g.us.feet(u) > -.1 && u.z < river.z0 + .1, `${u.id} at ${u.x.toFixed(2)}, ${g.us.feet(u).toFixed(2)}, ${u.z.toFixed(2)}`);
    }
    assert.ok(g.us.home.some(u => u.z > river.z0 - 1), 'they do go to the water');
  } finally { g.free(); }
});
test('somebody already half over the edge steps back', () => {
  const g = stage(null, [['guard' as UnitKind, 0, -2]], yard); try {
    const u = g.us.home[0]; u.b.rb.setTranslation({ x: 0, y: u.hh + u.r + .01, z: river.z0 + .1 }, true); g.step(6 * HZ); assert.deepEqual(splashes(g), []); assert.ok(u.z < river.z0 && g.us.feet(u) > -.05, `${u.z}`);
  } finally { g.free(); }
});
test('whoever is thrown in is still lost, raider or not', () => {
  const g = stage(null, [['guard' as UnitKind, 0, -2]], yard); try {
    const all = [g.us.home[0], g.us.recruit('orc', 4, 12)]; g.step(20); for (const u of all) u.b.rb.setTranslation({ x: u.x, y: u.hh + u.r, z: 4.5 }, true); g.step(4 * HZ);
    for (const u of all) assert.ok(u.hp <= 0 && splashes(g).includes(u.id), `${u.id} got out`);
  } finally { g.free(); }
});
test('a raider shoved at the bank goes over it as before', () => {
  const g = stage(null, [], yard); try {
    const u = g.us.recruit('orc', 0, 9); g.step(20); u.b.rb.setTranslation({ x: 0, y: u.hh + u.r, z: 7.35 }, true); u.b.rb.setLinvel({ x: 0, y: .5, z: -4 }, true); g.step(4 * HZ); assert.ok(u.hp <= 0 && splashes(g).includes(u.id));
  } finally { g.free(); }
});
