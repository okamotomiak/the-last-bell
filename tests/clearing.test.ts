// Rubble in the only way in: dragged aside, hacked loose, or climbed over if it is no more than one stone high.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { band, heap, mouth, siege, sprung } from './clearing.lab.ts';
import { D, stones, yard, run } from './people.lab.ts';
import type { Group } from '../src/sim/model.ts';

test('a heap in the only way in is dragged aside, by a band or by one man alone', () => {
  for (const [type, n] of [['footman', 5], ['footman', 1], ['shield', 3]] as const) {
    const r = siege(mouth(heap()), [band(type, n)]), told = r.events.some(e => e.type === 'muster' && e.observed === 'Raiders are clearing the rubble');
    const moved = r.sim.bodies.filter(b => /^rubble-/.test(b.id) && !b.gone && Math.hypot(r.sim.pos(b)[0] - b.home[0], r.sim.pos(b)[2] - b.home[2]) > 0.4); r.sim.free();
    assert.ok(told, type); assert.ok(moved.length >= 1, `${type}: ${moved.length} moved`); assert.ok(r.events.some(e => e.type === 'captured'), `${n} ${type}: ${r.result?.reason}`);
  }
});

test('archers leave rubble where it lies', () => {
  const r = siege(mouth(heap()), [band('bowman', 4)], 25); r.sim.free();
  assert.ok(!r.events.some(e => e.type === 'captured' || e.observed === 'Raiders are clearing the rubble'));
});

test('a sprung trap that still hangs in the way is hacked loose', () => {
  let hacked = false;
  const r = siege(sprung(), [band('footman', 4)], 60, s => {
    const l = s.tick === 30 && s.links.find(l => l.id === 'f-chute'); if (l) s.release(l, null, 0);
    hacked ||= s.units.list.some(u => /^Hacking /.test(u.reason));
  }); r.sim.free();
  assert.ok(hacked); assert.ok(r.events.some(e => e.type === 'captured'), r.result?.reason);
});

test('people get over a wall one stone high and not over one of two', () => {
  for (const type of ['footman', 'shield', 'orc', 'zombie'] as Group['type'][]) for (const high of type === 'zombie' ? [1] : [1, 2]) { // the dead climb on one another, and always could
    let over = 0; const r = run(D('timber', stones(high), 'mortar'), yard([{ t: 0, type, count: 3 }], { duration: 22 }), {}, s => { if (s.units.list.some(u => u.vault?.end !== undefined)) over++; }); r.sim.free();
    assert.equal(r.events.some(e => e.type === 'captured'), high === 1, `${type}, ${high} high: ${r.result?.reason}`); assert.equal(over > 0, high === 1, `${type}, ${high} high`);
  }
});

test('a pole in a giant\'s hands is not rubble', () => {
  let seen = 0; const r = siege(mouth(heap()), [band('footman', 1)], 1, s => {
    if (s.tick !== 20) return; const b = s.bodies.find(b => /^rubble-/.test(b.id))!, c = s.units.war.clearing, free = c.loose(b);
    b.held = true; const held = c.loose(b); b.held = undefined; assert.deepEqual([free, held], [true, false]); seen++;
  }); r.sim.free(); assert.equal(seen, 1);
});
