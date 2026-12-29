// Rubble in the only way in: dragged aside, hacked loose, or climbed over if it is no more than one stone high.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { band, chunk, heap, mouth, siege, sprung } from './clearing.lab.ts';
import { D, stones, yard, run } from './people.lab.ts';
import type { Group } from '../src/sim/model.ts';
import { dragged, HEAVE, strength } from '../src/sim/clearing.ts';
import type { Person } from '../src/sim/units.ts';

/** What was hauled in one battle: how heavy it was, by how many, how far and for how long, and whether one man had it in his arms. */
function hauled(type: Group['type'], n: number, loose = heap(), seconds = 45) {
  const seen = new Map<string, { kg: number; hands: number; far: number; ticks: number; held: boolean; from: number[] }>();
  const r = siege(mouth(loose), [band(type, n)], seconds, s => {
    for (const b of s.bodies) {
      if (b.gone || !s.units.war.clearing.has(b)) continue; const p = s.pos(b), on = s.units.list.filter(u => u.mem.hauls && u.mem.piece === b.id).length; let e = seen.get(b.id); if (!e) seen.set(b.id, e = { kg: b.rb.mass(), hands: 0, far: 0, ticks: 0, held: false, from: p });
      const far = Math.hypot(p[0] - e.from[0], p[2] - e.from[2]); if (far > e.far + 1e-4) e.ticks++; e.far = Math.max(e.far, far); e.hands = Math.max(e.hands, on); e.held ||= !!b.held;
    }
  }); r.sim.free(); return { seen: [...seen.values()], in: r.events.some(e => e.type === 'captured'), told: r.events.some(e => e.type === 'muster' && e.observed === 'Raiders are clearing the rubble') };
}
/** Beams of one size on top of one another, right across the way in. */
const beams = (n: number, thick: number) => Array.from({ length: n }, (_, i) => chunk(i + 1, 0.26, thick / 2 + 0.015 + i * (thick + 0.01), -2.4 + (i % 2) * 0.02, [1.9, thick, thick], 'post', 'board'));

test('a great stone takes three men or two orcs, and stays where it is for fewer', () => {
  for (const [type, n] of [['footman', 3], ['shield', 3], ['orc', 2]] as const) { const r = hauled(type, n), most = r.seen.reduce((a, b) => b.far > a.far ? b : a); assert.ok(r.told && r.in, `${n} ${type}`); assert.ok(most.kg > 400 && most.hands >= n && most.far > 0.8, `${n} ${type}: ${JSON.stringify(most)}`); }
  for (const [type, n] of [['footman', 1], ['footman', 2], ['orc', 1]] as const) { const r = hauled(type, n, heap(), 25); assert.ok(!r.in && r.seen.every(e => e.far < 0.1), `${n} ${type}`); }
});

test('one man carries off what is light and drags what is not', () => {
  const light = hauled('footman', 1, beams(7, 0.19)), heavy = hauled('footman', 1, beams(5, 0.28)); assert.ok(light.in && heavy.in);
  assert.ok(light.seen.length > 1 && light.seen.every(e => e.kg < 50 && e.held && e.hands === 1)); assert.ok(heavy.seen.length > 1 && heavy.seen.every(e => e.kg > 50 && !e.held));
});

test('the heavier it is for those at it, the slower it goes, down to a halt', () => {
  const man = strength({ type: 'footman' } as Person)[1], orc = strength({ type: 'orc' } as Person)[1]; assert.ok(orc > man);
  assert.equal(dragged(473, man * 2), 0); assert.ok(dragged(473, man * 3) > 0); assert.ok(dragged(473, orc * 2) > 0);
  for (const kg of [100, 181, 300, 473]) for (let n = 1; n < 6; n++) { const s = dragged(kg, man * n); assert.ok(dragged(kg, man * (n + 1)) >= s); assert.ok(dragged(kg * 1.2, man * n) <= s); }
  // at the limit it comes in heaves, and over a whole one it is as fast as told
  const beat = Array.from({ length: HEAVE }, (_, t) => dragged(473, man * 3, t)); assert.ok(Math.max(...beat) > 1.6 * Math.min(...beat)); assert.ok(Math.abs(beat.reduce((a, b) => a + b) / HEAVE - dragged(473, man * 3)) < 0.01);
});

test('archers leave rubble where it lies', () => {
  const r = siege(mouth(heap()), [band('bowman', 4)], 25); r.sim.free();
  assert.ok(!r.events.some(e => e.type === 'captured' || e.observed === 'Raiders are clearing the rubble'));
});

test('a sprung trap that still hangs in the way is crawled under, and hacked loose by those who cannot crawl', () => {
  for (const type of ['footman', 'shield'] as const) {
    let hacked = false, crawled = false;
    const r = siege(sprung(), [band(type, 4)], 60, s => {
      const l = s.tick === 30 && s.links.find(l => l.id === 'f-chute'); if (l) s.release(l, null, 0);
      hacked ||= s.units.list.some(u => /^Hacking /.test(u.reason)); crawled ||= s.units.list.some(u => !!u.crawl);
    }); r.sim.free();
    assert.deepEqual({ hacked, crawled }, type === 'footman' ? { hacked: false, crawled: true } : { hacked: true, crawled: false }, type); assert.ok(r.events.some(e => e.type === 'captured'), `${type}: ${r.result?.reason}`);
  }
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

test('a stone that breaks up in their hands leaves them free to go on', () => {
  let broke = 0; const r = siege(mouth(heap()), [band('footman', 3)], 60, s => {
    if (broke || s.tick % 7) return; const u = s.units.list.find(u => u.mem.hauls && /^Dragging /.test(u.reason)), b = u && s.body(u.mem.piece as string);
    if (u && b) { broke = s.tick; assert.ok(s.units.war.clearing.busy(u)); s.discard(b); assert.ok(!s.units.war.clearing.busy(u)); }
  }); r.sim.free();
  assert.ok(broke, 'they had hold of one'); assert.ok(r.events.some(e => e.type === 'captured'), r.result?.reason);
});
