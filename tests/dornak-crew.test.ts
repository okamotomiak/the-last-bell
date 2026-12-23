import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { dornakStage } from './dornakStage.ts';
import { RAIL, sway } from '../src/game/view/dornakCrew.ts';
import { DECK, DEED, DORNAK_POSE, LANDS, POSTS } from '../src/sim/dornak.ts';

test('at the ram each rider holds on in his own way and his own time, with a hand on the rail', async () => {
  const s = await dornakStage(300, t => [0, Math.min(t, 90) / 60, 0, t >= 120 && t < 120 + DEED.ram ? DORNAK_POSE.ram + (t - 120) / DEED.ram : 0]), feet = new T.Matrix4(), v = new T.Vector3();
  const crew = (u: number) => { const m = s.draw(Math.round(120 + u * DEED.ram)), i = s.rig().id.spine2, back = m.matrix.clone().multiply(m.skeleton.bones[i].matrixWorld).invert(), rest = s.rig().rest[i];
    return POSTS.map(([x, z], n) => { s.view.ride('r' + n, s.a[0] + x, DECK, s.a[2] + z); feet.makeTranslation(s.a[0] + x + s.view.moved.x, DECK + s.view.moved.y, s.a[2] + z + s.view.moved.z); const c = s.view.brace(feet);
      return { pose: [c.lean, c.twist, c.knee, c.step[0], c.step[1], c.look], off: Math.min(...[c.left, c.right].map(h => { v.copy(h).applyMatrix4(feet).applyMatrix4(back).add(rest); return Math.hypot(Math.max(Math.abs(v.x) - .75, 0), v.y - RAIL[1]); })) }; }); };
  const hit = crew(LANDS), apart = (a: number[], b: number[]) => Math.hypot(...a.map((n, i) => n - b[i]));
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) assert.ok(apart(hit[a].pose, hit[b].pose) > .4, `${a} and ${b} stand alike`);
  for (const c of hit) assert.ok(c.off < .03, `nearest hand ${c.off.toFixed(2)} m off the rail`);
  const early = crew(.38).map(c => c.pose[2]); assert.ok(early[0] - early[1] > .5, `they drop together: ${early.map(n => n.toFixed(2))}`);
});

test('as it surges the riders hang back, and when it stops against the wall they are flung forward', async () => {
  const s = await dornakStage(300, t => [0, 1.5, 0, t >= 120 && t < 120 + DEED.ram ? DORNAK_POSE.ram + (t - 120) / DEED.ram : 0]), feet = new T.Matrix4(), hit = Math.round(120 + LANDS * DEED.ram);
  const lean = (t: number) => { s.draw(t); return POSTS.map(([x, z], n) => { s.view.ride('r' + n, s.a[0] + x, DECK, s.a[2] + z); feet.makeTranslation(s.a[0] + x + s.view.moved.x, DECK + s.view.moved.y, s.a[2] + z + s.view.moved.z); return s.view.brace(feet).lean; }); };
  const before = lean(hit - 3), most = [-9, -9, -9]; for (let t = hit; t < hit + 24; t++) lean(t).forEach((v, i) => most[i] = Math.max(most[i], v));
  most.forEach((v, i) => assert.ok(v - before[i] > .5, `rider ${i} pitches ${(v - before[i]).toFixed(2)}`));
});

test('riding, no two of the three stand alike, and the rail comes above their knees', () => {
  const at = POSTS.map(([x, z]) => [...sway({ id: 'd', u: 0, dead: -1, phase: .3, going: 1 }, x, z, new Float32Array(3))]);
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) assert.ok(Math.hypot(...at[a].map((n, i) => n - at[b][i])) > .08, `${a} and ${b} stand alike`);
  assert.ok(Math.min(...at.map(p => p[2])) < .15, 'all three squat'); assert.ok(RAIL[1] - DECK > .5);
});
