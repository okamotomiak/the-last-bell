import test from 'node:test';
import assert from 'node:assert/strict';
import { Quaternion, Vector3 } from 'three';
import type { Wound } from '../src/sim/wounds.ts';
import { ANIM, HZ } from '../src/sim/tune.ts';
import { ablaze } from '../src/game/view/ablaze.ts';
import { frets, KICKS, panics, thrashes } from '../src/game/view/beastFire.ts';
import { newPose } from '../src/game/view/beastRig.ts';

const burn = (tick: number, more: Partial<Wound> = {}) => ({ tick, id: 'u', part: 'legL', how: 'burn', by: 'log-1', yaw: 0, pitch: 0, ...more }) as Wound;
const at = (ws: Wound[], t: number, kind = 'warg', code: number = ANIM.move) => panics(ablaze(ws, t), kind, code, t / HZ, .4);

test('a beast in burning oil throws its head both ways, and stops when the fire is out', () => {
  const ws = [burn(100, { by: 'oil-1' }), burn(250, { by: 'oil-1' }), burn(400, { by: 'oil-1' })], looks = Array.from({ length: 400 }, (_, i) => at(ws, 130 + i)?.look ?? 0);
  assert.ok(Math.max(...looks) > .6 && Math.min(...looks) < -.6); assert.equal(at(ws, 99), undefined); assert.equal(at(ws, 400 + 10 * HZ), undefined);
});
test('burnt once, it turns to the side where it hurts', () => {
  for (const [part, side] of [['legL', 1], ['armR', -1]] as const) assert.ok(at([burn(100, { part })], 140)!.look * side > .6);
});
test('the undead, stone and a swarm of bats do not panic, and a bite is still a bite', () => {
  const ws = [burn(100, { by: 'oil-1' })]; for (const kind of ['zombear', 'golem', 'batSwarm']) assert.equal(at(ws, 150, kind), undefined);
  assert.ok(at(ws, 150, 'warg', ANIM.strike)!.by < .4 * at(ws, 150)!.by);
});
test('what dies of it kicks and then lies still; what died of something else does not move', () => {
  const ws = [burn(100, { last: true })]; assert.ok(at(ws, 100 + HZ, 'warg', ANIM.down)!.kicks); assert.equal(at(ws, 100 + Math.ceil(KICKS * HZ) + 1, 'warg', ANIM.down), undefined);
  assert.equal(at([burn(100)], 130, 'warg', ANIM.down), undefined);
});
test('nothing jumps from one tick to the next', () => {
  for (const ws of [[burn(100), burn(200), burn(330)], [burn(100, { by: 'oil-1' }), burn(200, { last: true })]]) { const dies = ws.at(-1)!.last ? 200 : Infinity; let was = at(ws, 90);
    for (let t = 91; t < 900; t++) { const o = at(ws, t, 'warg', t >= dies ? ANIM.down : ANIM.move); if (t !== dies) for (const k of ['look', 'nod', 'tilt', 'gape', 'roll', 'pitch', 'yaw', 'sink', 'lash', 'wing'] as const) assert.ok(Math.abs((o?.[k] ?? 0) - (was?.[k] ?? 0)) < .36, `${k} at ${t}: ${was?.[k]} ${o?.[k]}`); was = o; } }
});
test('whatever carries people keeps its back still', () => {
  const o = at([burn(100, { by: 'oil-1' })], 170, 'dornak')!, p = newPose(); frets(p, o, 2, 1, true); assert.equal(p.roll, 0); assert.equal(p.pitch, 0); assert.equal(p.y, 0); assert.ok(Math.abs(p.headYaw + p.neckYaw) > 0);
});
test('bones keep their length, and a joint that only the model has is let be', () => {
  const body = { joints: ['hips', 'chest', 'neck1', 'neck2', 'head', 'wingAL', 'wingAR', 'jaw'], parents: [-1, 0, 1, 2, 3, 1, 1, 4] }, rest = [[0, 1, 0], [0, 1, .5], [0, 1.2, .7], [0, 1.4, .9], [0, 1.5, 1], [.3, 1, .5], [-.3, 1, .5]];
  const rig = { at: rest.map(v => new Vector3(...v)), q: rest.map(() => new Quaternion()) }; thrashes(rig, body, at([burn(100, { by: 'oil-1' })], 170, 'griffin')!, 1);
  assert.notDeepEqual(rig.at[4].toArray(), rest[4]); for (let i = 1; i < 7; i++) assert.ok(Math.abs(rig.at[i].distanceTo(rig.at[body.parents[i]]) - new Vector3(...rest[i]).distanceTo(new Vector3(...rest[body.parents[i]]))) < 1e-9);
});
