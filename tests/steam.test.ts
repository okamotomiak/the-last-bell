// Steam belongs to a dwarf and follows the recording's cursor, including on replay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stage } from './reinforce.lab.ts';
import { battle, drawn } from './wings.lab.ts';
import { D, yard } from './people.lab.ts';
import { hooks } from '../src/game/view/cables.ts';
import { Vector3 } from 'three';
import { BOILER, canPull, spendSteam, steamAt, steamCost, steamLeft } from '../src/sim/steam.ts';
import { G, hookOf, WINCH } from '../src/sim/flight.ts';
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

// A clear street under high lintels. No invisible waypoints or scripted boosts.
const street = {
  march: true as const, yard: { x0: -12, x1: 12, z0: -10, z1: 36 },
  terrain: [[7.2, 5], [7.5, 9], [8, 14], [7, 21]].map(([y, z]) => ({ c: [0, y - .24, z] as [number, number, number], h: [2, .24, .25] as [number, number, number] })),
};
test('a long order links three swings on one jump, then brakes on the actual road', () => {
  const g = stage(null, [['vanguard', 0, 0]], street);
  try {
    const u = g.us.home[0];
    g.s.command({ type: 'move', ids: [u.id], x: 0, y: 0, z: 32 });
    let last = u.b.rb.linvel(), wasUp = false, high = 0, free = 0, powered = 0;
    assert.ok(g.step(6 * HZ, () => {
      const h = g.us.feet(u), v = u.b.rb.linvel(), up = h > .1;
      high = Math.max(high, h);
      if (wasUp && up) {
        const ax = (v.x - last.x) * HZ, ay = (v.y - last.y) * HZ + G, az = (v.z - last.z) * HZ;
        const force = Math.hypot(ax, ay, az), hook = hookOf(u);
        assert.ok(force < WINCH.most + .1, 'no second kick in midair, even crossing under the anchor');
        if (hook) {
          powered++;
          const x = hook[0] - u.x, y = hook[1] - u.y, z = hook[2] - u.z;
          assert.ok((ax * x + ay * y + az * z) / Math.hypot(x, y, z) > force - .2);
        } else { free++; assert.ok(force < .1); }
      }
      wasUp = up; last = v;
      assert.ok(Math.abs(steamAt(g.log, u.id, g.s.tick) - steamLeft(u, g.s.tick)) < .001);
      return u.mem.step === 'scud';
    }), g.told());
    assert.ok(free > 30 && powered > 40 && high > 3 && g.us.feet(u) < .1, g.told());
    const spends = g.log.filter(e => e.steam).map(e => e.steam!);
    assert.deepEqual(spends.map(e => e.swing?.linked), [false, true, true]);
    assert.deepEqual(spends.map(e => e.swing?.move), ['tuck', 'roll', 'bank']);
    assert.ok(spends.every(e => e.cost === steamCost(e.metres) && e.remaining >= 0));
    assert.equal(g.log.filter(e => e.type === 'unhook').length, 3);
    assert.ok(g.step(10 * HZ, () => !u.mem.step && Math.hypot(u.x, u.z - 32) < 1), g.told());
    assert.ok(!g.log.some(e => e.type === 'hurt' || e.type === 'fall'));
  } finally { g.free(); }
});

test('Stop during an airborne cast keeps the paid landing and cancels the next pull', () => {
  const g = stage(null, [['vanguard', 0, 0]], street);
  try {
    const u = g.us.home[0], ids = [u.id];
    g.s.command({ type: 'move', ids, x: 0, y: 0, z: 32 });
    assert.ok(g.step(3 * HZ, () => g.log.some(e => e.castTicks)), g.told());
    const goal = Number(u.mem.gz);
    g.s.command({ type: 'stay', ids }); g.step(5 * HZ);
    assert.equal(g.log.filter(e => e.steam).length, 1);
    assert.equal(g.log.filter(e => e.type === 'unhook').length, 2);
    assert.ok(Math.abs(u.z - goal) < 1 && g.us.feet(u) < .05 && u.hp === u.maxHp, g.told());
  } finally { g.free(); }
});

test('the shipped rig flips feet over head, then rolls around its direction of flight, including on rewind', async () => {
  const bp = D('timber', []), id = 'vanguard-1';
  bp.units = [{ id, kind: 'vanguard', x: 0, y: 0, z: 0, yaw: 0 }];
  const r = battle(bp, yard([], street), 350, {}, s => {
    if (s.tick === 100) s.command({ type: 'move', ids: [id], x: 0, y: 0, z: 32 });
  });
  const [launch, catchLine, bank] = r.events.filter(e => e.steam);
  assert.ok(launch.steam?.swing && catchLine.steam?.swing?.linked);
  const d = await drawn(r, id), pose = (at: number) => {
    d.draw(at);
    const head = d.joint('head').sub(d.joint('pelvis')).normalize();
    const shoulders = d.joint('upperL').sub(d.joint('upperR')).normalize();
    return { head, shoulders, foot: d.joint('footL'), arm: d.joint('handL') };
  };
  const upside = launch.tick + launch.steam.swing.ticks * .3;
  const flipped = pose(upside);
  assert.ok(flipped.head.y < -.8 && flipped.foot.y > d.joint('head').y);
  const spin = (p: number) => pose(catchLine.tick + catchLine.steam!.swing!.ticks * p);
  const roll = Array.from({ length: 33 }, (_, i) => spin(.04 + .5 * i / 32));
  let turn = 0;
  for (let i = 1; i < roll.length; i++) {
    const a = roll[i - 1].shoulders, b = roll[i].shoulders;
    turn += Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
  }
  assert.ok(Math.abs(turn) > 1.8 * Math.PI, 'the shoulder line makes a full roll');
  assert.ok(roll.every(s => s.head.z > .85), 'he stays pitched forward throughout the roll');
  assert.ok(pose(bank.tick - .01).shoulders.angleTo(pose(bank.tick).shoulders) < .18, 'the bank eases in at the catch');
  const cast = r.events.find(e => e.castTicks)!;
  const left = new Vector3(), right = new Vector3();
  assert.ok(hooks(r, id, cast.tick + 1, left, right));
  const start = left.y;
  assert.ok(hooks(r, id, cast.tick + cast.castTicks!, left, right) && left.y > start + 2);
  for (let t = launch.tick; t <= 310; t += 3) {
    d.draw(t); let low = Infinity;
    d.skin(p => { low = Math.min(p.y, low); }, 9);
    assert.ok(low > -.11, 'a boot or an axe clips the street at tick ' + t);
  }
  assert.deepEqual(pose(upside), flipped);
});

test('a long rappel opens into a feet-first landing without swivelling back towards the discarded hook', async () => {
  const bp = D('timber', []), id = 'vanguard-1';
  bp.units = [{ id, kind: 'vanguard', x: 0, y: 6, z: 0, yaw: 0 }];
  const r = battle(bp, yard([], {
    march: true, yard: { x0: -12, x1: 12, z0: -10, z1: 36 },
    terrain: [{ c: [0, 3, -1], h: [2, 3, 2] }],
  }), 340, {}, sim => {
    if (sim.tick === 100) sim.command({ type: 'move', ids: [id], x: 0, y: 0, z: 25 });
  });
  const start = r.events.find(e => e.steam?.action === 'drop');
  assert.ok(start);
  const d = await drawn(r, id);
  let previous: Vector3 | undefined, landed = 0;
  for (let tick = start.tick + 20; tick < 330; tick++) {
    d.draw(tick);
    const hips = d.joint('pelvis'), head = d.joint('head').sub(hips).normalize();
    if (previous) assert.ok(head.angleTo(previous) < .35, 'the torso snaps at ' + tick);
    previous = head;
    if (hips.y < .84) {
      assert.ok(head.y > .48, 'he dives into the ground');
      landed++;
    }
    if (landed && d.joint('upperL').sub(d.joint('upperR')).x < 0) assert.fail('he turned back towards the wall');
    if (landed >= 22) break;
  }
  assert.equal(landed, 22);
});
