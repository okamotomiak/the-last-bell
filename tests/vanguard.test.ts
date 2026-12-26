// The dwarven vanguard: his cables, his blow, his empty boiler, and that what is drawn keeps time with what happens.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { stage, D } from './reinforce.lab.ts';
import { yard } from './people.lab.ts';
import { battle, drawn, model } from './wings.lab.ts';
import { hooks, reach } from '../src/game/view/cables.ts';
import { frameAt, pose, POSE } from '../src/game/recording.ts';
import { CABLE, HIT, REEL, REELS } from '../src/sim/vanguard.ts';
import { HZ, type SimEvent } from '../src/sim/tune.ts';
import type { Blueprint, UnitKind } from '../src/sim/model.ts';
import type { Put } from './designs.ts';

const own = (log: SimEvent[], type: string) => log.filter(e => e.type === type && e.id.startsWith('vanguard'));
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** A wall two metres high across the yard, half a metre thick. */
const WALL = (z: number) => D('timber', Array.from({ length: 4 }, (_, k) => [-2.2, -1.1, 0, 1.1, 2.2].map(x => ['stone', x, z, k] as Put)).flat()) as Blueprint;

test('he swings into a golem on his cables and cracks an arm, then lands clear of it', () => {
  const g = stage(null, [['vanguard' as UnitKind, 0, -4]]); try {
    const u = g.of('vanguard')[0], o = g.us.recruit('golem', 0, 8); u.hp = u.maxHp = 90;
    assert.ok(g.step(30 * HZ, () => own(g.log, 'slam').length), g.told());
    const shot = own(g.log, 'cable')[0], hit = own(g.log, 'slam')[0]; assert.equal(shot.other, o.id); assert.ok(shot.tick < hit.tick && hit.tick - shot.tick < 3 * HZ);
    assert.ok(Number(o.mem.armL ?? 0) + Number(o.mem.armR ?? 0) > 0 || o.wounds.length, 'no arm of it is cracked');
    assert.ok(u.y > 2, `he strikes from ${u.y.toFixed(1)} m`); assert.ok(g.step(5 * HZ, () => u.mem.step === 'alight'), g.told()); assert.ok(flat(u, o) > o.r + 1.2, `he lands ${flat(u, o).toFixed(1)} m from it`); assert.ok(g.us.feet(u) < .3);
  } finally { g.free(); }
});
test('with an empty boiler he stays out of its reach, and jumps again when it is full', () => {
  const g = stage(null, [['vanguard' as UnitKind, 0, -4]]); try {
    const u = g.of('vanguard')[0]; const o = g.us.recruit('troll', 0, 8); u.hp = u.maxHp = o.hp = o.maxHp = 90; let near = 9;
    assert.ok(g.step(40 * HZ, () => own(g.log, 'slam').length && !u.mem.step), g.told()); const from = g.s.tick, done = own(g.log, 'cable').length;
    g.step(HZ); assert.ok(g.step(20 * HZ, () => { if (!u.mem.step) near = Math.min(near, flat(u, o)); return own(g.log, 'cable').length > done; }), g.told());
    assert.ok(g.s.tick - from > 2.5 * HZ, 'there was no wait'); assert.ok(near > 2, `the troll came within ${near.toFixed(1)} m`);
  } finally { g.free(); }
});
test('his cables do not go through a wall', () => {
  const g = stage(D('timber', Array.from({ length: 12 }, (_, k) => [-4.4, -3.3, -2.2, -1.1, 0, 1.1, 2.2, 3.3, 4.4].map(x => ['stone', x, 0, k] as Put)).flat()) as Blueprint, [['vanguard' as UnitKind, 0, -2]]); try {
    const o = g.us.recruit('troll', 0, 6); g.step(3 * HZ, () => { o.b.rb.setTranslation({ x: 0, y: o.y, z: 6 }, true); return false; }); assert.equal(own(g.log, 'cable').length, 0, g.told());
  } finally { g.free(); }
});
test('small raiders he fights on foot', () => {
  const g = stage(null, [['vanguard' as UnitKind, 0, -2]]); try {
    g.of('vanguard')[0].hp = 90; const f = g.us.recruit('footman', 0, 3); assert.ok(g.step(30 * HZ, () => f.hp <= 0), g.told()); assert.equal(own(g.log, 'cable').length, 0);
  } finally { g.free(); }
});
test('sent to the top of a wall without stairs he goes up by cable, and says so when it is too far', () => {
  const g = stage(WALL(2), [['vanguard' as UnitKind, 0, -4]], { march: true }); try {
    const u = g.of('vanguard')[0]; g.s.command({ type: 'move', ids: [u.id], x: 0, y: 2, z: 2 }); assert.ok(g.step(8 * HZ, () => own(g.log, 'moved').length), g.told()); g.step(2 * HZ);
    assert.ok(Math.abs(g.us.feet(u) - 2) < .15 && Math.abs(u.z - 2) < .4, g.told());
  } finally { g.free(); }
  const far = stage(WALL(2), [['vanguard' as UnitKind, 0, -16.5]], { march: true }); try {
    far.s.command({ type: 'move', ids: ['vanguard-1'], x: 0, y: 2, z: 2 }); far.step(12 * HZ); assert.equal(own(far.log, 'moved').length, 0, far.told()); assert.ok(18.5 > CABLE.hop && own(far.log, 'noway').length, far.told());
  } finally { far.free(); }
});
test('his clips are as long as the moves they are drawn for', async () => {
  const { clips } = (await model('vanguard')).userData as unknown as { clips: Record<string, { seconds: number }> };
  for (const [move, clip] of [['aim', 'Aim'], ['smash', 'Smash'], ['flip', 'Flip'], ['alight', 'Land']] as const) assert.ok(Math.abs(clips[clip].seconds * HZ - REELS[move]) <= 2, `${clip} takes ${clips[clip].seconds} s`);
});
test('both cables are drawn from the shot to the blow, and lead to whom they went into', async () => {
  assert.equal(reach(REEL.aim, .2), 0); assert.equal(reach(REEL.fly, .5), 1); assert.equal(reach(REEL.smash, HIT), 1); assert.equal(reach(REEL.flip, .5), 0); assert.equal(reach(0, 0), 0);
  const r = battle({ ...D('timber', []), units: [{ id: 'vanguard-1', kind: 'vanguard' as UnitKind, x: 0, y: 0, z: -4, yaw: 0 }] } as Blueprint, yard([], { duration: 60, units: ['guard'], groups: [{ type: 'troll', count: 1, t: 0 }] }), 20 * HZ), shot = own(r.events, 'cable')[0], d = await drawn(r, 'vanguard-1'), left = new Vector3(), right = new Vector3();
  assert.ok(shot, 'he never fired'); const foe = r.bodies.find(b => b.id === shot.other)!, a = new Float32Array(POSE), t = shot.tick + 30; d.draw(t); assert.ok(hooks(r, 'vanguard-1', t, left, right)); pose(r, foe.slot, t, frameAt(r, t), a);
  for (const h of [left, right]) assert.ok(Math.hypot(h.x - a[0], h.z - a[2]) < 1.2, `the hook is ${Math.hypot(h.x - a[0], h.z - a[2]).toFixed(1)} m from the troll`);
  const feet = (tick: number) => { let low = 99; d.draw(tick); d.skin(v => { low = Math.min(low, v.y); }, 5); return low; }; assert.ok(Math.abs(feet(60)) < .06, `he stands at ${feet(60).toFixed(2)} m`); assert.ok(feet(shot.tick + 60) > .5, 'he is not drawn in the air');
});
