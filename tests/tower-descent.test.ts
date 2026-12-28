// Dwarves on a castle tower, whose battlements stand closer together than a dwarf is wide: sent down, they climb over them and go.
import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, Simulation } from './people.lab.ts';
import { FORTS } from '../src/sim/challenges/castles.ts';
import { HZ } from '../src/sim/tune.ts';

// The last two are sent sideways, where rubble lies right below the edge: they come down beside it.
for (const [i, side, way] of [[0, 0, 1], [0, 0, -1], [3, 0, -1], [1, 1, 0], [4, -1, 0]] as const) test(`dwarves get down off tower ${i} of the Narrows, ${way > 0 ? 'forward' : way ? 'back' : 'sideways'}`, () => {
  const sc = FORTS.narrows, b = sc.terrain!.filter(t => t.as === 'tower')[i], [x, , z] = b.c, top = b.c[1] + b.h[1];
  const units = [[-.45, -.45], [.45, -.45], [-.45, .45], [.45, .45]].map(([dx, dz], n) => ({ id: `vanguard-${n + 1}`, kind: 'vanguard' as const, x: x + dx, y: top, z: z + dz, yaw: 0 }));
  const s = new Simulation(RAPIER, { ...sc.starter, units }, { ...sc, groups: [], engines: [], march: true });
  try {
    const step = (n: number) => { for (let k = 0; k < n; k++) { s.step(); s.drain(); } }; step(100);
    const up = () => s.units.home.filter(u => s.units.feet(u) > top - .6), X = x + side * (b.h[0] + 5), Z = z + way * (way > 0 ? b.h[2] + 6 : b.h[2] + 5);
    assert.equal(up().length, 4);
    s.command({ type: 'move', ids: units.map(u => u.id), x: X, y: s.floor(X, Z, 30), z: Z }); step(25 * HZ);
    assert.equal(up().length, 0); for (const u of s.units.home) assert.equal(u.hp, u.maxHp);
  } finally { s.free(); }
});
