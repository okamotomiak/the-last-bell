// Keeping clear of water, and getting back to the bank after a fall.
import assert from 'node:assert/strict';
import test from 'node:test';
import { D, stage } from './reinforce.lab.ts';
import { HZ } from '../src/sim/tune.ts';
import { SPEC, type UnitKind } from '../src/sim/model.ts';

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
test('ordinary troops thrown in are still lost, raider or not', () => {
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

for (const kind of ['siegeGiant', 'troll', 'golem'] as const) test(`a ${kind} struck into deep water gets out on the bank it left, even past halfway`, () => {
  for (const back of [-1, 1]) {
    const g = stage(null, [], yard);
    try {
      // A raider may already have crossed before the shove.
      const u = g.us.recruit(kind, 0, 9), hp = u.hp, bank = back > 0 ? river.z1 : river.z0;
      const put = (z: number, feet: number) => u.b.rb.setTranslation({ x: 0, y: u.hh + u.r + feet, z }, true);
      put(bank + back * 1.2, 0); g.step(10);
      put(bank - back * 3.5, -1);
      const out = g.step(8 * HZ, () => (u.z - bank) * back > .3 && g.us.feet(u) > -.05 && !u.wadingBack);
      assert.ok(out, g.told());
      assert.equal(u.hp, hp);
      assert.deepEqual(splashes(g), [u.id]);
      assert.ok(!g.log.some(e => e.type === 'down' && e.id === u.id));
    } finally { g.free(); }
  }
});

function dugMoat(filled: number[]) {
  const bp = D('timber', []);
  for (let i = -3; i <= 3; i++) bp.pieces.push({
    id: 'moat-' + (4 + i), kind: 'moat', x: i * 2, y: SPEC.moat.size[1] / 2, z: 3, yaw: 0, wear: filled.includes(i) ? .5 : 0,
  });
  return stage(bp, [], { terrain: [], march: true });
}

test('a siege giant shoved off the bank beside a fascine crossing stands up, climbs back and rejoins the attack', () => {
  const g = dugMoat([1]);
  try {
    const u = g.us.recruit('siegeGiant', 0, 5.5); g.step(15);
    u.b.rb.setTranslation({ x: 0, y: u.hh + u.r, z: 4.35 }, true);
    u.b.rb.setLinvel({ x: 0, y: .5, z: -4 }, true);
    assert.ok(g.step(2 * HZ, () => u.state === 'fallen'), g.told());
    assert.ok(g.step(5 * HZ, () => u.z > 4.25 && g.us.feet(u) > -.05 && !u.wadingBack), g.told());
    assert.equal(u.hp, u.maxHp);
    assert.deepEqual(splashes(g), [u.id]);
    assert.equal(g.s.moats.bed('moat-4')!.aux, 0, 'a fall does not fill the water');
    assert.ok(g.step(12 * HZ, () => u.z < 1.5 && u.hp > 0), g.told());
  } finally { g.free(); }
});

test('a golem can get out of a single open section between two filled ones', () => {
  const g = dugMoat([-1, 1]);
  try {
    const u = g.us.recruit('golem', .75, 5.55); g.step(10);
    u.b.rb.setTranslation({ x: .75, y: u.hh + u.r - 1, z: 3 }, true);
    assert.ok(g.step(5 * HZ, () => u.z > 4.25 && g.us.feet(u) > -.05 && !u.wadingBack), g.told());
    assert.deepEqual(splashes(g), [u.id]);
    assert.equal(u.hp, u.maxHp);
  } finally { g.free(); }
});

test('a golem steps along its own bank to get round a blocked exit', () => {
  const g = stage(null, [], { ...yard, terrain: [{ c: [0, 1.5, 7.6], h: [.6, 1.5, .5] }] });
  try {
    const u = g.us.recruit('golem', 0, 9); g.step(10);
    u.b.rb.setTranslation({ x: 0, y: u.hh + u.r - 1, z: 3.5 }, true);
    assert.ok(g.step(7 * HZ, () => u.z > 7.25 && g.us.feet(u) > -.05 && !u.wadingBack), g.told());
    assert.ok(Math.abs(u.x) > 1.2, g.told());
    assert.equal(u.hp, u.maxHp);
  } finally { g.free(); }
});

test('an oblique fall into a lengthwise moat still leaves a troll vulnerable to attack', () => {
  const g = stage(null, [], { terrain: [], march: true, moats: [{ x0: -1, x1: 1, z0: -9, z1: 10 }] });
  try {
    const u = g.us.recruit('troll', -2.2, 3.1); g.step(6);
    u.b.rb.setTranslation({ x: .36, y: u.hh + u.r - 1, z: .005 }, true);
    assert.ok(g.step(HZ, () => u.wadingBack), g.told());
    g.us.hurt(u, 1, 'archer-1', 'Shot from the bank');
    const hp = u.hp; assert.ok(hp > 0 && hp < u.maxHp);
    assert.ok(g.step(5 * HZ, () => u.x < -1.25 && g.us.feet(u) > -.05 && !u.wadingBack), g.told());
    assert.equal(u.hp, hp);
  } finally { g.free(); }
});
