// Sappers and the people over them: the point of the pick goes into the post and not through it, and nobody stands upright on a deck that is coming down.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3, type Matrix4 } from 'three';
import { RAPIER } from './lab.ts';
import { D, yard, Simulation } from './people.lab.ts';
import { footingOf, type Footing } from '../src/game/view/footing.ts';
import { frameAt, newRecording, pose, type Recording } from '../src/game/recording.ts';

const { watch } = await import('./over-wall.lab.ts');
type Put = { put(n: string, m: Matrix4, ...a: unknown[]): void };
const plan = D('timber', [['post', -1, 0], ['post', 1, 0], ['beam', 0, 0, 0], ['plank', -.5, 0, 90], ['plank', .5, 0, 90]], 'iron');
plan.units = [{ id: 'archer-1', kind: 'archer', x: 0, y: 2.84, z: 0, yaw: Math.PI / 2 }]; const sc = yard([], { duration: 200, units: ['archer'] }), s = new Simulation(RAPIER, plan, sc);
for (let i = 0; i < 100; i++) s.step(); const u = s.units.recruit('sapper', 1, 5); u.hp = u.maxHp = 90; for (let i = 0; i < 800; i++) s.step(); const r = Object.assign(newRecording(1, plan, sc), s.drain()) as Recording;
const A = new Float32Array(16), slotOf = (id: string) => r.bodies.find(b => b?.id === id)!.slot, first = (type: string, id: RegExp) => r.events.find(e => e.type === type && id.test(e.id))!.tick;

test('the point of the pick goes into the face of the post and stays there', async () => {
  const chop = first('chop', /sapper/), { see, painter } = await watch(r, u.id), people = painter.people as unknown as Put, put = people.put; let pick: Matrix4 | undefined; people.put = function (n, m, ...a) { if (n === 'pick') pick = m.clone(); put.call(this, n, m, ...a); }; let seen = 0;
  for (let t = chop; t < chop + 120; t++) {
    see(t); pose(r, u.b.slot, t, frameAt(r, t), A); if (Math.floor(A[8]) !== 1 || A[8] % 1 < .63 || A[8] % 1 > .74) continue; const [x, , z] = A; pose(r, slotOf('post-2'), t, frameAt(r, t), A);
    const d = Math.hypot(A[0] - x, A[2] - z), at = Math.max(...[-.25, .25].map(y => { const v = new Vector3(0, y, .67).applyMatrix4(pick!); return ((v.x - x) * (A[0] - x) + (v.z - z) * (A[2] - z)) / d; })); seen++;
    assert.ok(at > d - .24 && at < d + .08, `the point is ${(at - d).toFixed(2)} m past the middle of the post`);
  }
  assert.ok(seen > 4, `${seen} seen`);
});
test('he stands on the whole of his lead boot while the pick is in the wood', async () => {
  const chop = first('chop', /sapper/), { see, skin } = await watch(r, u.id); let seen = 0; for (let t = chop - 50; t < chop + 120; t++) {
    const d = see(t)!; pose(r, u.b.slot, t, frameAt(r, t), A); if (Math.floor(A[8]) !== 1 || A[8] % 1 < .6 || A[8] % 1 > .8) continue; const f = 2 * Math.atan2(A[4], A[6]), boot: { y: number; z: number }[] = [];
    skin(d, (v, bone) => { if (bone === 15 || bone === 27) boot.push({ y: v.y, z: v.x * Math.sin(f) + v.z * Math.cos(f) }); }); boot.sort((a, b) => a.z - b.z); const n = boot.length >> 3, low = (l: typeof boot) => Math.min(...l.map(v => v.y)), up = low(boot.slice(0, n)) - low(boot.slice(-n)); seen++;
    assert.ok(Math.abs(up) < .05, `the heel is ${up.toFixed(2)} m over the toe`);
  }
  assert.ok(seen > 4, `${seen} seen`);
});
test('an archer on a deck that tips goes down into his knees with his arms out', async () => {
  const tips = first('shift', /plank-1/), { see } = await watch(r, 'archer-1'), slot = slotOf('archer-1'); let seen = 0, last = 0;
  const stood = (t: number, d = see(t)!) => { pose(r, slot, t, frameAt(r, t), A); return { d, up: d.head.y - (A[1] - .87), wide: Math.hypot(d.hands[0].x - d.hands[1].x, d.hands[0].z - d.hands[1].z), upright: 1 - 2 * (A[3] ** 2 + A[5] ** 2) > .97 }; };
  const before = stood(tips - 20); for (let t = tips - 19; t < tips + 70; t++) { const now = stood(t); pose(r, slotOf('plank-1'), t, frameAt(r, t), A); if (1 - 2 * (A[3] ** 2 + A[5] ** 2) > .7 || !now.upright) continue; seen++; last = t; assert.ok(now.up < before.up - .1, `head ${now.up.toFixed(2)} m over his soles, ${before.up.toFixed(2)} before`); assert.ok(now.wide > .6, `hands ${now.wide.toFixed(2)} m apart`); }
  assert.ok(seen > 4, `${seen} seen`); const cold = (await watch(r, 'archer-1')).see(last)!, warm = see(last)!; assert.ok(cold.head.distanceTo(warm.head) < .05, 'the same from cold');
});
test('nobody loses his footing, ducks or finds his feet again from one tick to the next', () => {
  let seen = 0; for (const b of r.bodies) {
    if (b?.kind !== 'unit') continue; let was: Footing | undefined, live = false; for (let t = 90; t < 890; t++) {
      if (t < b.born || !pose(r, b.slot, t, frameAt(r, t), A) || Math.floor(A[8] + 1e-3) === 9) { live = false; continue; } const f = footingOf(r, b, t, Math.floor(A[8] + 1e-3)); if (f) seen++;
      if (live) for (const k of ['slip', 'duck'] as const) { const by = Math.abs((f?.[k] ?? 0) - (was?.[k] ?? 0)); assert.ok(by < .21, `${b.id}: ${k} changes by ${by.toFixed(2)} at ${t}`); }
      if (live && f && was && Math.min(f.slip, was.slip) > .3) for (const k of ['ahead', 'side'] as const) assert.ok(Math.abs(f[k] - was[k]) < .3, `${b.id}: the slope turns under him at ${t}`); was = f; live = true;
    }
  }
  assert.ok(seen > 20, `${seen} seen`);
});
