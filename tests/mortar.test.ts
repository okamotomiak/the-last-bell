// What holds the castles up: the load finds its way down through stones and mortar, and what it cannot carry comes off.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FORTS } from '../src/sim/challenges/castles.ts';
import { bays, type Bay } from '../src/sim/masonry.ts';
import { stones } from '../src/sim/ashlar.ts';
import { Mortar } from '../src/sim/mortar.ts';

const all = Object.values(FORTS).flatMap(s => bays(s)).filter(b => stones(b).length);
const tower = bays(FORTS.frost).find(b => b.id === 'masonry-15')!;
function load(b: Bay, out: (row: number, away: number) => boolean = () => false) {
  const L = stones(b), m = new Mortar(L), [x, , z] = b.boxes[0].c, off: number[] = [];
  for (const o of L) if (o.role === 'ring' && out(Math.floor((o.c[1] - b.base) / .62), Math.abs(Math.atan2(o.c[0] - x, o.c[2] - z)) / Math.PI)) m.remove(o.key);
  m.wake(); let n = 0; while (m.busy && n++ < 1200) off.push(...m.step()); return { m, L, off, n };
}
test('every wall, tower and hall of the castles stands by itself, with plenty to spare', () => {
  assert.ok(all.length > 40); for (const b of all) { const { m, off } = load(b); assert.equal(m.busy, false, b.id); assert.deepEqual(off, [], `${b.kind} ${b.id} came down`); assert.ok(m.worst() < .5, `${b.kind} ${b.id} carries ${m.worst().toFixed(2)} of what it can`); }
});
test('a tower lives with a hole in its foot, and falls as one great piece once too little of the foot is left', () => {
  const hole = load(tower, (row, away) => row < 2 && away < .25); assert.ok(hole.off.length < 5, `${hole.off.length} stones fell`); assert.equal(hole.m.busy, false);
  const cut = load(tower, (row, away) => row < 2 && away < .7); assert.ok(cut.off.length > 100, `only ${cut.off.length} fell`); assert.ok(Math.max(...cut.m.clumps(cut.off).map(c => c.length)) > 90, 'it fell to bits in the air');
});
test('stones with nothing under them and nothing beside them fall at once', () => {
  const { off, L } = load(tower, row => row === 4); assert.equal(off.length, L.filter(o => o.c[1] > tower.base + 5 * .62 - .2).length);
});
