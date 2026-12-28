// What the clips of the zombie bear bring that its written poses did not have.
import assert from 'node:assert/strict';
import test from 'node:test';
import { path, killed } from './beasts.ts';
import { ANIM } from '../src/sim/tune.ts';

const joints = (v: Awaited<ReturnType<typeof killed>>) => (n: string) => v.joint(v.mesh.skeleton.bones.findIndex(b => b.name === n));

test('walking it is lame on its bare foreleg: its head goes up as that leg takes its weight and comes down with the good one', async () => {
  const v = await killed('zombear', path('zombear', 700, t => [0, t * 1.2 / 60, 0, ANIM.move]), 690), at = joints(v), over = { padL: [0, 0], padR: [0, 0] };
  for (let t = 200; t < 460; t++) { v.draw(t); const l = at('pawL'), r = at('pawR'), head = at('head').y; for (const [k, a, b] of [['padL', l, r], ['padR', r, l]] as const) if (b.y > a.y + .05) { over[k][0] += head; over[k][1]++; } }
  const [bad, good] = [over.padL, over.padR].map(([sum, n]) => { assert.ok(n > 20); return sum / n; }); assert.ok(bad > good + .04, `over the bad leg its head is at ${bad.toFixed(2)} m, over the good one at ${good.toFixed(2)}`);
});

test('walking, running and dying it looks the same from cold as when it is watched', async () => {
  for (const speed of [1.2, 4.8]) {
    const at = 260, way = () => killed('zombear', path('zombear', 700, t => [0, t * speed / 60, 0, ANIM.move]), at), a = await way(), b = await way(), names = ['head', 'chest', 'pelvis', 'pawL', 'pawR', 'padL', 'padR'];
    for (let t = 200; t <= 330; t++) { a.draw(t); if (t % 26) continue; b.draw(t); for (const n of names) assert.ok(joints(a)(n).distanceTo(joints(b)(n)) < 1e-3, `${n} at ${t}, ${speed} m a second`); }
  }
});
