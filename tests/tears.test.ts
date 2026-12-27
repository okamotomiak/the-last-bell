import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, D, yard, posts, Simulation } from './people.lab.ts';
import { cutAt, howOf, readEnds, sideOf, HOWS } from '../src/sim/tears.ts';
import type { SimEvent } from '../src/sim/tune.ts';

const stage = (kinds: string[], f: (s: InstanceType<typeof Simulation>) => void) => {
  const s = new Simulation(RAPIER, D('timber', kinds.length ? kinds.map((k, i) => [k, i * 3 - 3, -2.4] as never) : posts()), yard([]));
  try { for (let i = 0; i < 30; i++) s.step(); f(s); } finally { s.free(); }
};
const broken = (e: SimEvent[]) => e.filter(x => x.type === 'split');

test('what broke a timber is told from the blow', () => {
  assert.equal(howOf('Chopped by Axeman 01', 'axeman-1', false, true), 'axe');
  assert.equal(howOf('Undermined by Sapper 01', 'sapper-1', false, true), 'axe');
  assert.equal(howOf('Burnt through', 'fire', false, true), 'fire');
  assert.equal(howOf('Struck by Boulder 02', 'boulder-2', false, true), 'crush');
  assert.equal(howOf('Smashed by Troll 01', 'troll-1', false, true), 'crush');
  assert.equal(howOf('Split by a bolt from Ballista 01', 'ballista-1', false, true), 'bend');
  assert.equal(howOf('Bent past its limit, the fastening held', 'bending', false, false), 'bend');
  assert.equal(howOf('The tall post buckled under its load', 'bending', true, true), 'bend');
  assert.equal(howOf('Crushed under sustained load (Stone 01 in contact)', 'stone-1', false, false), 'bend');
  assert.equal(howOf('Crushed under sustained load (Stone 01 in contact)', 'stone-1', false, true), 'crush');
});

test('it parts where it was hit, and leaves no mere chip at an end', () => {
  for (const at of [-0.7, -0.31, 0, 0.22, 0.6]) assert.equal(cutAt(2.4, at, 'axe', 0.9), at);
  assert.ok(Math.abs(cutAt(2.4, -1.2, 'fire', 0.5)! + 0.38 * 2.4) < 1e-9);
  assert.ok(Math.abs(cutAt(1.5, 0.7, 'crush', 0.5)!) <= 0.15 * 1.5);
  assert.equal(cutAt(0.9, 0, 'axe', 0.5), null);
  assert.notEqual(cutAt(2.4, 0, 'bend', 0.1), cutAt(2.4, 0, 'bend', 0.9));
});

test('both halves carry the same tear, and a second break keeps the first one', () => stage([], s => {
  const b = s.body('post-1')!, p = s.pos(b);
  s.damage(b, 1, 'axeman-1', 'Chopped', [p[0], p[1] - 0.5, p[2] + b.dims[0]]);
  const lo = s.body('post-1a')!, hi = s.body('post-1b')!, side = sideOf([0, 0, b.dims[0]], 1)!;
  assert.ok(Math.abs(lo.dims[1] - (b.dims[1] / 2 - 0.5)) < 0.03);
  assert.deepEqual(lo.ends, [null, hi.ends![0]]);
  assert.equal(hi.ends![0]!.how, 'axe'); assert.ok(Math.abs(hi.ends![0]!.side - side) < 0.05); assert.equal(hi.ends![1], null);
  s.damage(hi, 1, 'fire', 'Burnt', s.pos(hi));
  const [a, c] = ['post-1ba', 'post-1bb'].map(id => s.body(id)!);
  assert.deepEqual([a.ends![0]!.how, a.ends![1]!.how], ['axe', 'fire']); assert.equal(c.ends![0]!.how, 'fire'); assert.equal(c.ends![1], null);
  const out = s.drain(); assert.deepEqual(broken(out.events).map(e => e.how), ['axe', 'fire']);
  assert.deepEqual(out.bodies.find(x => x.id === 'post-1b')!.ends, hi.ends);
}));

test('stone breaks without a tear', () => stage(['stone'], s => {
  const b = s.bodies.find(x => x.kind === 'stone' && !x.frame)!; s.damage(b, 1, 'axeman-1', 'Chopped');
  assert.ok(s.bodies.filter(x => x.parent === b.id).every(x => !x.ends));
}));

test('saved ends are read back, and nonsense is not', () => {
  for (const how of HOWS) assert.deepEqual(readEnds([null, { how, side: 1.2 }]), [null, { how, side: 1.2 }]);
  for (const bad of [undefined, 'x', [], [null, null], [{ how: 'melt', side: 1 }, null], [{ how: 'axe', side: Infinity }, null]]) assert.equal(readEnds(bad), undefined);
});
