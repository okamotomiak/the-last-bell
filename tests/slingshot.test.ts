import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { stage } from './reinforce.lab.ts';
import { battle } from './wings.lab.ts';
import { D, yard } from './people.lab.ts';
import { hooks } from '../src/game/view/cables.ts';
import { G, hookOf } from '../src/sim/flight.ts';
import { BURST_COST, steamCost } from '../src/sim/steam.ts';
import { HZ } from '../src/sim/tune.ts';

const lane = {
  march: true as const, yard: { x0: -12, x1: 12, z0: -10, z1: 48 },
  terrain: [-4, 4].map(x => ({
    c: [x, 3, 11] as [number, number, number], h: [.2, 3, .2] as [number, number, number], as: 'tree' as const,
  })),
};
const order = (id: string) => ({ type: 'move' as const, ids: [id], x: 0, y: 0, z: 42 });

for (const kind of ['vanguard', 'demolitionist'] as const) test(kind + ' releases at the fork and coasts without a second kick', () => {
  const g = stage(null, [[kind, 0, 0]], lane);
  try {
    const u = g.us.home[0];
    g.s.command(order(u.id));
    assert.ok(g.step(3 * HZ, () => g.log.some(e => e.type === 'unhook')), g.told());
    const shot = g.log.find(e => e.secondHook)!;
    assert.ok(shot && shot.pos[0] > 3 && shot.secondHook![0] < -3);
    assert.ok(Math.abs(u.z - shot.pos[2]) < .5 && Math.abs(u.x) < .3);
    assert.equal(hookOf(u), null);
    const release = u.z, v = u.b.rb.linvel();
    assert.ok(v.z > 15);
    g.step(12);
    const coast = u.b.rb.linvel();
    assert.ok(Math.abs(v.z - coast.z) < .05 && Math.abs(v.y - coast.y - 12 * G / HZ) < .05);
    assert.ok(g.step(2 * HZ, () => u.mem.step === 'scud'));
    assert.ok(u.z - release > 16 && u.z > 26 && u.z < 31);
    const uses = g.log.filter(e => e.steam);
    assert.equal(uses.length, 1);
    const use = uses[0].steam!;
    assert.ok(use.swing?.paired && use.cost === steamCost(use.metres) + BURST_COST);
    assert.ok(g.step(6 * HZ, () => !u.mem.step && Math.abs(u.z - 42) < 1), g.told());
    assert.equal(u.hp, u.maxHp);
  } finally { g.free(); }
});

for (const airborne of [false, true]) test('loss of one post releases both lines ' + (airborne ? 'during the pull' : 'before launch'), () => {
  const g = stage(null, [['vanguard', 0, 0]], lane);
  try {
    const u = g.us.home[0];
    g.s.command(order(u.id));
    assert.ok(g.step(2 * HZ, () => airborne ? u.mem.step === 'glide' && u.z > 2 : g.log.some(e => e.secondHook)));
    const shot = g.log.find(e => e.secondHook)!;
    const [x, y, z] = airborne ? shot.secondHook! : shot.pos;
    const post = g.s.w.intersectionWithShape({ x, y, z }, { x: 0, y: 0, z: 0, w: 1 }, new g.s.R.Ball(.075));
    assert.ok(post);
    g.s.w.removeCollider(post, true);
    assert.ok(g.step(12, () => g.log.some(e => e.type === 'unhook')));
    assert.equal(hookOf(u), null);
    assert.equal(g.log.filter(e => e.steam).length, airborne ? 1 : 0);
    if (airborne) {
      const v = u.b.rb.linvel();
      g.step(5);
      assert.ok(Math.abs(u.b.rb.linvel().x - v.x) < .01 && Math.abs(u.b.rb.linvel().z - v.z) < .01);
    }
  } finally { g.free(); }
});

test('replay shows separate barbs and both retract on release', () => {
  const id = 'vanguard-1', bp = D('timber', []);
  bp.units = [{ id, kind: 'vanguard', x: 0, y: 0, z: 0, yaw: 0 }];
  const r = battle(bp, yard([], lane), 300, {}, sim => { if (sim.tick === 100) sim.command(order(id)); });
  const cast = r.events.find(e => e.secondHook)!, release = r.events.find(e => e.type === 'unhook')!;
  const left = new Vector3(), right = new Vector3(), at = (t: number) => hooks(r, id, t, left, right);
  assert.ok(at(cast.tick + 12) && left.distanceTo(right) > 7);
  assert.ok(at(release.tick + 3) && left.distanceTo(right) < 5);
  assert.ok(!at(release.tick + 7));
  assert.ok(at(cast.tick + 12) && left.x > 3 && right.x < -3);
});
