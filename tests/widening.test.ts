// Once a wall is open: the ram goes on beside the hole, and axes widen it when too many want through. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { run, show } from './lab.ts';
import { crowded, standing } from './widening.lab.ts';
import { timeOf } from '../src/sim/sim.ts';

test('a ram that broke one of two gates goes on to the other while its side is still fighting', () => {
  const { bp, sc } = crowded('gates', 'ram', 1, 12); let hands = 4, open = 0;
  const r = run(bp, sc, { tune: { capture: 999 } }, s => { const e = s.engines.list[0]; if (e.course?.gap) { open ||= s.tick; hands = Math.min(hands, e.crew.length); } }, 85);
  assert.ok(open, show(r.events)); assert.equal(hands, 4, 'nobody let go of it');
  assert.equal(r.events.filter(e => e.type === 'breach' && e.id === 'ram-1').length, 1, 'told once');
  assert.deepEqual(standing(r.sim).filter(id => id.startsWith('gate')), []); r.sim.free();
});
test('a crew with nobody left beside it lets go and goes in', () => {
  const { bp, sc } = crowded('posts', 'ram', 1, 0), r = run(bp, { ...sc, groups: [] }, {}, undefined, 60);
  assert.equal(r.result?.won, false, show(r.events)); assert.equal(r.sim.engines.list[0].course?.phase, 'done'); r.sim.free();
});
test('axemen caught in a crush at a narrow hole cut the gate beside it, and everybody gets in', () => {
  const { bp, sc } = crowded('gates', 'axes', 1, 60); let wide = 0;
  const r = run(bp, sc, { tune: { capture: 999 } }, s => { if (s.units.raiders.some(u => u.mem.wide && u.mem.job === 'chop' && /^gate/.test(u.mem.piece as string))) wide ||= s.tick; }, 75);
  assert.ok(wide, show(r.events)); assert.ok(r.events.some(e => e.type === 'muster' && /widening the gap/.test(e.observed)));
  const out = r.sim.units.raiders.filter(u => !u.b.gone && u.state !== 'down' && u.z > -2.2); console.log(`# widening since ${timeOf(wide).toFixed(0)} s, ${out.length} still outside`);
  assert.ok(standing(r.sim).filter(id => id.startsWith('gate')).length < 2); assert.ok(out.length <= 6, `${out.length} still outside`); r.sim.free();
});
test('with room to spare nobody stops to cut', () => {
  const { bp, sc } = crowded('posts', 'axes', 1, 4); bp.pieces = bp.pieces.filter(p => !/^post-[3-7]$/.test(p.id)); bp.fastenings = bp.fastenings.filter(f => bp.pieces.some(p => p.id === f.a) && (!f.b || bp.pieces.some(p => p.id === f.b)));
  const r = run(bp, sc, {}, s => assert.ok(!s.units.raiders.some(u => u.mem.wide)), 40); assert.ok(r.events.some(e => e.type === 'capture-start')); r.sim.free();
});
