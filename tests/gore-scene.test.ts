// What the eye catches in the ways to die, on every tick of the staged ones and of real battles.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { indexOf, type Recording } from '../src/game/recording.ts';
import { fateAt } from '../src/game/view/gore.ts';
import { battle, depthIn, staged, studio } from './gore.lab.ts';

const WEAPON = /^(sword|longsword|axe|spear|bow|club|hammer|cleaver)$/;
const fallen = (r: Recording) => [...indexOf(r).down].filter(([id, t]) => r.bodies[indexOf(r).slot.get(id)!]?.kind === 'unit' && fateAt(r, id, t + 1));

for (const [name, make, step] of [...Array.from({ length: 10 }, (_, i) => [`staged ${i}`, () => staged(i), 1] as const), ['log-road', () => battle('log-road', 1500), 2] as const, ['deck-road', () => battle('deck-road', 1500), 2] as const])
  test(`${name}: a weapon that is let go flies clear of what hits its owner and comes to lie flat, pointing away`, async () => {
    const r = make(), s = await studio(r), downs = fallen(r), heavy = r.bodies.filter(b => b && (b.kind === 'boulder' || (name === 'deck-road' ? /plank-1/ : /beam/).test(b.id))); let seen = 0;
    for (let t = Math.min(...downs.map(d => d[1])); t <= Math.max(...downs.map(d => d[1])) + 150; t += step) {
      if (!downs.some(([, d]) => t >= d && t <= d + 150)) continue; const drawn = s.at(t), inside = heavy.map(b => [b.id, depthIn(r, b, t)] as const);
      for (const [id, d] of downs) for (const [k, m] of drawn) {
        const [who, shape] = k.split(' '); if (who !== id || !WEAPON.test(shape) || t < d || t > d + 150) continue;
        const pts = s.points(shape, m), f = fateAt(r, id, t)!, by = (t - d) / 60; seen++;
        for (const [what, deep] of inside) { const most = Math.max(...pts.map(deep)); if (most >= .03) assert.fail(`${id}'s ${shape} is ${most.toFixed(2)} m inside ${what} ${by.toFixed(2)} s after the hit`); }
        if (t - d <= 148 || f.hung) continue; const lo = Math.min(...pts.map(p => p.y)), hi = Math.max(...pts.map(p => p.y)), ax = new Vector3().setFromMatrixColumn(m, 2).normalize();
        assert.ok(hi - lo < .15 && Math.abs(ax.y) < .05, `${id}'s ${shape} lies ${(Math.asin(ax.y) * 57.3).toFixed(0)} degrees off flat, ${(hi - lo).toFixed(2)} m high`);
      }
    }
    assert.ok(seen > 60); s.painter.dispose();
  });
test('a rock that comes down on somebody stays on him all the way: no air between it and his head until he is under it', async () => {
  const r = staged(0), [id, d] = fallen(r)[0], s = await studio(r), rock = r.bodies.find(b => b?.kind === 'boulder')!;
  for (let t = d + 1; t <= d + 10; t++) { const deep = depthIn(r, rock, t)(new Vector3(0, .13, .02).applyMatrix4(s.at(t).get(`${id} #1`)!)) + .14; assert.ok(deep > -.2 && deep < .13, `${t - d} ticks after the hit the rock is ${(-deep).toFixed(2)} m off his head`); }
  s.painter.dispose();
});
