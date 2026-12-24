import assert from 'node:assert/strict';
import test from 'node:test';
import { deathSounds } from '../src/game/view/deaths.ts';
import { drawn, killed } from './wings.lab.ts';

test('a dying wyvern stands a moment, goes over on its side with nothing under the ground, and its neck comes down last', async () => {
  for (const y of [0, 3]) {
    const d = await drawn(killed('wyvern', y), 'wyvern-1'), low = (t: number) => { let l = 9; d.draw(t); d.skin(v => { l = Math.min(l, v.y); }, 3); return l; };
    for (let t = 60; t <= 240; t += 6) assert.ok(low(t) > -.12, `${y} m up, ${(t - 60) / 60} s: ${low(t)}`);
    d.draw(240); let top = 0; d.skin((v, j) => { if (/^(hips|spine|chest)/.test(j)) top = Math.max(top, v.y); }, 3); assert.ok(top > .35, `flat: ${top}`); const still = d.joint('head'); d.draw(280); assert.ok(still.distanceTo(d.joint('head')) < .01);
    if (y) continue; d.draw(60 + 18); assert.ok(d.joint('hips').y > .55 && d.joint('head').y > 1.4, `down at once: ${d.joint('hips').y} ${d.joint('head').y}`); d.draw(60 + 54); assert.ok(d.joint('hips').y < .4 && d.joint('head').y > .3, 'the chest is down, the head on its way'); d.draw(130); assert.ok(d.joint('head').y < .25);
  }
  const r = killed('wyvern'); r.events.push({ tick: 60, type: 'down', id: 'wyvern-1', pos: [0, 1, 0], observed: '' } as never); const heard = deathSounds(r, 59, 200).map(s => s.name); assert.deepEqual(heard, ['screech', 'topple']);
});
