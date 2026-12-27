// Steam belongs to a dwarf and follows the recording's cursor, including on replay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stage } from './reinforce.lab.ts';
import { BOILER, canPull, spendSteam, steamAt, steamCost, steamLeft } from '../src/sim/steam.ts';
import { HZ } from '../src/sim/tune.ts';
import { POWDER } from '../src/sim/fuse.ts';

test('a charge pays for one pull, with no shared cooldown, debt or future knowledge', () => {
  const g = stage(null, [['vanguard', -2, -4], ['demolitionist', 2, -4]]);
  try {
    const [a, b] = g.us.home, t = g.s.tick;
    assert.equal(steamLeft(a, t), 100);
    assert.equal(steamCost(4), 18);
    assert.equal(steamCost(10), 36);
    assert.ok(spendSteam(g.us, a, 4, 'travel'));
    g.step(1);
    assert.ok(spendSteam(g.us, a, 10, 'attack'));
    g.step(1);
    assert.ok(spendSteam(g.us, a, 9, 'climb'));
    g.step(1);
    assert.equal(steamLeft(a, t + 3), 13);
    assert.ok(!canPull(g.us, a, 3));
    assert.ok(!spendSteam(g.us, a, 3, 'travel'));
    assert.equal(steamLeft(b, t + 3), 100);
    assert.equal(steamLeft(a, t + 3), 13);
    assert.equal(steamLeft(a, t + 2 + HZ * BOILER.pause), 13);
    assert.equal(steamLeft(a, t + 2 + HZ * (BOILER.pause + 1)), 21);
    g.step(1);
    assert.equal(g.log.filter(e => e.steam).length, 3);
    for (const [tick, value] of [[t + 30 * HZ, 100], [t + 2, 13], [t, 82], [t + 1, 46], [t - 1, 100], [t + 2 + 2.5 * HZ, 21]]) {
      assert.equal(steamAt(g.log, a.id, tick), value);
      assert.equal(steamAt(g.log, b.id, tick), 100);
    }
  } finally { g.free(); }
});

for (const kind of ['vanguard', 'demolitionist'] as const) {
  test(kind + ' can climb on a partial refill and pays for one cable even across the mantle', () => {
    const g = stage(null, [[kind, 0, -4]], { march: true, terrain: [{ c: [0, 2.5, 1], h: [2, 2.5, 1] }] });
    try {
      const u = g.us.home[0], t = g.s.tick;
      u.mem.steam = 0; u.mem.steamTick = t;
      g.s.command({ type: 'move', ids: [u.id], x: 0, y: 5, z: 1 });
      g.step(4 * HZ);
      assert.equal(g.log.filter(e => e.type === 'cable').length, 0, g.told());
      assert.ok(g.step(7 * HZ, () => !u.mem.step && g.us.feet(u) > 4.85), g.told());
      const uses = g.log.filter(e => e.steam);
      assert.equal(uses.length, 1);
      assert.equal(uses[0].steam!.action, 'climb');
      assert.equal(uses[0].steam!.cost, steamCost(Math.hypot(5, 5)));
      assert.equal(steamAt(g.log, u.id, g.s.tick), steamLeft(u, g.s.tick));
      assert.ok(!g.log.some(e => e.type === 'noway'));
    } finally { g.free(); }
  });
}

test('a demolitionist on foot waits for escape steam before he lights the fuse', () => {
  const g = stage(null, [['demolitionist', 0, -4]]);
  try {
    const u = g.us.home[0], t = g.s.tick;
    u.mem.steam = 0; u.mem.steamTick = t;
    g.s.command({ type: 'blast', ids: [u.id], id: null, at: [1, 0, -2.4] });
    g.step(5 * HZ);
    assert.ok(!g.log.some(e => e.type === 'plant'));
    assert.ok(g.step(8 * HZ, () => g.log.some(e => e.type === 'blast')), g.told());
    const blast = g.log.find(e => e.type === 'blast')!;
    const escape = g.log.find(e => e.steam?.action === 'escape')!;
    assert.ok(escape && escape.tick < blast.tick && escape.steam!.remaining >= 0);
    assert.ok(Math.hypot(u.x - blast.pos[0], u.z - blast.pos[2]) > POWDER.reach);
    assert.equal(u.hp, u.maxHp);
  } finally { g.free(); }
});

for (const climb of [true, false]) test('a stop during ' + (climb ? 'climb' : 'travel') + ' windup returns the hooks without spending steam', () => {
  const g = stage(null, [['vanguard', 0, -4]], { march: true, terrain: climb ? [{ c: [0, 2.5, 1], h: [2, 2.5, 1] }] : [] });
  try {
    const u = g.us.home[0], ids = [u.id];
    g.s.command({ type: 'move', ids, x: 0, y: climb ? 5 : 0, z: climb ? 1 : 9 });
    assert.ok(g.step(2 * HZ, () => g.log.some(e => e.type === 'cable')));
    g.s.command({ type: 'stay', ids });
    g.step(3 * HZ);
    assert.ok(g.log.some(e => e.type === 'unhook'));
    assert.ok(!g.log.some(e => e.steam));
    assert.equal(steamLeft(u, g.s.tick), 100);
    assert.ok(Math.abs(u.z + 4) < 1 && g.us.feet(u) < .1, g.told());
  } finally { g.free(); }
});
