import { LEAD, groan, slowAt } from '../src/game/view/response.ts';
// Each yard has its own third star. That the reference answers earn all three is checked in early, late and castles.
import assert from 'node:assert/strict';
import test from 'node:test';
import { goalOf, goalText, type Goal } from '../src/sim/goals.ts';
import { CHALLENGES, SCENARIOS } from '../src/sim/scenarios.ts';
import { tickOf, type SimEvent } from '../src/sim/tune.ts';

const bp = { ...SCENARIOS.timber.starter, units: [{ id: 'guard-1', kind: 'guard' as const, x: 0, y: 0, z: 0, yaw: 0 }] }, end = tickOf(20);
const ev = (type: SimEvent['type'], id: string, other?: string, tick = 200): SimEvent => ({ type, id, other, tick, contacts: [], observed: '', pos: [0, 0, 0] });
const got = (g: Goal | undefined, list: SimEvent[], frame = true) => goalOf(g, bp, list, end, frame).got;
test('goals count each thing once, only our own losses, and only until the end', () => {
  const broke = [ev('split', 'post-1'), ev('split', 'post-1'), ev('split', 'ladder-4'), ev('burnt', 'post-2', undefined, end + 5)];
  assert.ok(got({ type: 'whole', n: 1 }, broke)); assert.ok(!got({ type: 'whole', n: 0 }, broke));
  const down = [ev('down', 'footman-1'), ev('down', 'footman-2'), ev('down', 'guard-1')];
  assert.ok(got({ type: 'down', n: 2 }, down)); assert.ok(!got({ type: 'down', n: 3 }, down)); assert.ok(!got({ type: 'lost', n: 0 }, down)); assert.ok(got({ type: 'lost', n: 1 }, down));
  const trap = [ev('trap', 'pit-1', 'footman-1'), ev('trap', 'pit-2', 'footman-1'), ev('trap', 'oil-1', 'guard-1')];
  assert.ok(got({ type: 'trapped', n: 1 }, trap)); assert.ok(!got({ type: 'trapped', n: 2 }, trap));
  const burns = [ev('hurt', 'footman-1', 'oil-1'), ev('hurt', 'footman-2', 'oil-1'), ev('hurt', 'footman-2', 'oil-2'), ev('down', 'footman-3', 'slick-plank-1'), ev('hurt', 'guard-1', 'oil-1'), ev('hurt', 'footman-4', 'archer-1')];
  assert.ok(got({ type: 'trapped', n: 3 }, [...trap, ...burns]), 'burning in oil is being caught'); assert.ok(!got({ type: 'trapped', n: 4 }, [...trap, ...burns]), 'an arrow is not');
  assert.ok(got({ type: 'within', s: 20 }, [])); assert.ok(!got({ type: 'within', s: 19 }, []));
  assert.ok(!got({ type: 'without', kind: 'guard', many: 'guards' }, [])); assert.ok(got({ type: 'without', kind: 'beam', many: 'beams' }, []));
  assert.ok(got(undefined, [], true)); assert.ok(!got(undefined, [], false));
});
test('the yards ask for different things, in plain words', () => {
  const all = CHALLENGES.map(id => goalText(SCENARIOS[id].goal)); assert.ok(new Set(all).size >= 11, all.join(' | ')); for (const t of all) assert.ok(!/undefined|NaN|[—–]/.test(t), t);
});

test('playback slows only around a big fall, and is back to full speed after', () => {
  const at = (d: number) => slowAt([600], 600 + d);
  assert.equal(at(-LEAD - 1), 1); assert.ok(at(-5) < 0.35); assert.ok(at(10) < 0.35); assert.ok(at(47) > 0.9); assert.equal(at(48), 1);
  assert.equal(slowAt([], 10), 1); assert.equal(groan(0), 0); assert.equal(groan(LEAD + 1), 0); assert.ok(groan(1) > groan(9));
});
