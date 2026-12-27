// A load that drops from a beam. While it passes head height the floor under it counts as the top of the beam,
// and a raider beside it must not take that for a stone to climb over.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { openDesign } from '../src/game/designer.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { EXAMPLES } from '../src/game/mechanismPlans.ts';

/** The highest a raider's feet get when the trip line lies this much further out than in the example. */
function highest(id: 'pulley' | 'chain', out: number, x: number) {
  const plan = structuredClone(EXAMPLES[id].plan);
  for (const p of plan.pieces) if (p.gear?.kind === 'trip') p.z += out;
  const bp = openDesign(plan);
  if (typeof bp === 'string') return assert.fail(bp);
  const run = new DesignTest(RAPIER, bp, [x, 0, 4.5], 'scout');
  let top = 0, fell = false;
  for (let i = 0; i < 360; i++) {
    const { events } = run.advance(1).data;
    fell ||= events.some((e) => e.type === 'release');
    const u = run.sim.units.list.find((q) => q.side === 'raid');
    if (u) top = Math.max(top, u.y - u.hh - u.r);
  }
  run.free();
  assert.ok(fell);
  return top;
}

test('a raider beside a falling stone stays down, and is not carried up to the beam it hung from', () => {
  for (const [id, out, x] of [['pulley', 0, -0.8], ['pulley', 0.4, 0], ['pulley', 0.8, 0], ['pulley', 0.8, 0.8], ['chain', 0.4, -0.8]] as const) {
    const top = highest(id, out, x);
    assert.ok(top < 0.9, `${id}, line ${out} m out, from ${x}: feet at ${top.toFixed(2)} m`);
  }
});
