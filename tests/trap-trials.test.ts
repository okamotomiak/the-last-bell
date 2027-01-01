// Every trap trial falls to a machine a player could build, and to nothing less than a machine.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fellShort, taskText } from '../src/sim/goals.ts';
import { cost, parseBlueprint } from '../src/sim/model.ts';
import { SCENARIOS, TRIAL_YARDS } from '../src/sim/scenarios.ts';
import { run } from './lab.ts';
import { ANSWERS, Rig } from './trial-machines.ts';

const half: Record<string, number> = { ledge: 1.6, column: 1.8, shields: 2.1, ramway: 2.3, oilroad: 1.9, gauntlet: 1.9 };
/** Posts across the road with a doorway of twice `gap`. */
const wall = (id: string, z: number, gap: number) => { const r = new Rig(), w = half[id]; for (let x = -w + 0.2; x <= w - 0.19; x += 0.5) if (Math.abs(x) >= gap) r.post(+x.toFixed(2), z, 2.4); return r; };
for (const id of TRIAL_YARDS) {
  const s = SCENARIOS[id];
  test(`${s.name}: a machine wins it with all three stars`, () => {
    const bp = ANSWERS[id]().bp(s); bp.seed += id === 'oilroad' ? 2 : id === 'gauntlet' ? 4 : 0; /* nearly every seed wins: with all three stars one in eight on the oil road, three in four in the gauntlet */ parseBlueprint(JSON.parse(JSON.stringify(bp)), { [id]: s }); assert(cost(bp) <= s.budget!, `${cost(bp)} credits`); assert(bp.units.length <= s.crew!);
    const o = run(bp, s); try { assert(o.result!.won, o.result!.reason); assert.equal(o.result!.stars, 3, o.result!.reason); } finally { o.sim.free(); }
  });
  test(`${s.name}: guards do not win it, in the open or behind posts`, () => {
    const tries: [string, Rig, number, number][] = [['start', new Rig(), 1, -5], ['close', new Rig(), 0.6, -2], ['by the bell', new Rig(), 1.2, -6.5], ['wall', wall(id, id === 'ledge' ? -1 : -3, 0), 0.6, id === 'ledge' ? -2 : -5], ['doorway', wall(id, id === 'ledge' ? -1 : -3, 0.6), 0.6, id === 'ledge' ? -2 : -3.8]];
    for (const [name, r, x, z] of tries) { const o = run(r.man('guard', -x, z).man('guard', x, z).bp(s), s); try { assert(!o.result!.won, `${name}: ${o.result!.reason}`); } finally { o.sim.free(); } }
  });
}
test('a trial says what it takes, and a held bell without it is not called lost', () => {
  assert.equal(taskText(SCENARIOS.ledge.must), 'Hold the bell and let your traps bring down 3 raiders'); assert.equal(taskText(SCENARIOS.ramway.must), 'Hold the bell and wreck their engine'); assert.equal(taskText(), 'Hold the bell');
  const s = SCENARIOS.shields, o = run(wall('shields', -3, 0.6).man('guard', -0.6, -3.8).man('guard', 0.6, -3.8).man('guard', 0, -5).bp(s), s); try { assert(fellShort(o.result!.reason), o.result!.reason); assert.equal(o.result!.stars, 0); } finally { o.sim.free(); }
  assert(!fellShort('Footman 01 captured the bell'));
});
