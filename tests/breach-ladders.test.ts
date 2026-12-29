// Ladders after a breach: one hole is soon crowded, so theirs is one more way in.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { timeOf, Simulation } from '../src/sim/sim.ts';
import { open } from './breach-ladders.lab.ts';
import { RAPIER, run } from './lab.ts';

/** Whoever is through is taken away, so that nobody rings the bell before the ladders are up. */
const siege = (wall: string, carriers: number, men: number, each: (s: Simulation) => void = () => {}) => {
  const { bp, sc } = open(wall, carriers, 1, men), over = new Set<string>(); let near = 9;
  const r = run(bp, { ...sc, duration: 40 }, { tune: { capture: 999 } }, s => {
    for (const u of s.units.raiders) { if (u.climb) over.add(u.id); if (!u.b.gone && !u.climb && u.z < -4.2) s.later(() => s.remove(u.b)); }
    for (const l of s.units.ladders.list) if (l.state === 'raising') near = Math.min(near, Math.abs(l.spot!.via[1][0])); each(s);
  });
  return { r, over: [...over], near, up: r.events.filter(e => e.type === 'ladder-up'), dropped: r.events.filter(e => /was dropped/.test(e.observed)) };
};

for (const wall of ['posts', 'stone']) test(`${wall}: a hole in the wall does not stop them from putting their ladders up`, () => {
  const a = siege(wall, 4, 40); assert.equal(a.up.length, 2); assert.equal(a.dropped.length, 0); assert.ok(a.near > 1.4, `clear of the hole, ${a.near.toFixed(1)} m`);
  assert.ok(a.over.some(id => id.startsWith('ladderman')), 'they go up themselves'); assert.ok(a.over.some(id => id.startsWith('footman')), 'and so do some of the crowd');
});
test('where the wall is gone they let go and run in with the rest', () => {
  const { bp, sc } = open('posts', 2, 1, 4), r = run({ ...bp, pieces: [] }, sc); assert.ok(!r.events.some(e => e.type === 'ladder-up')); assert.ok(r.events.some(e => /was dropped/.test(e.observed))); assert.equal(r.result?.won, false);
});
test('pushed off, it goes up again', () => {
  let pushed = 0; const a = siege('posts', 2, 12, s => { const l = s.units.ladders.list[0]; if (l?.state === 'up' && !pushed) pushed = timeOf(s.tick); if (pushed && l?.state === 'up' && timeOf(s.tick) < pushed + 2) s.units.ladders.shove(l, 'guard-1'); });
  assert.ok(pushed); assert.equal(a.up.length, 2, a.r.events.filter(e => /ladder/.test(e.type)).map(e => `${timeOf(e.tick).toFixed(1)} ${e.observed}`).join('\n'));
});

test('a team changes its approach when an engine moves in after the wall was chosen', t => {
  const { bp, sc } = open('posts', 2, 1, 0);
  const sim = new Simulation(RAPIER, bp, sc);
  t.after(() => sim.free());
  const ladders = sim.units.ladders;
  for (let i = 0; i < 600 && !ladders.list.some(l => l.spot); i++) sim.step();
  const ladder = ladders.list.find(l => l.spot);
  assert.ok(ladder?.spot && ladder.state === 'held');
  const chosen = ladder.spot;
  sim.engines.bring('catapult', chosen.foot[0], chosen.foot[2] + .95, false, 0);
  for (let i = 0; i < 18; i++) sim.step();
  assert.notEqual(ladder.spot, chosen);
  assert.ok(!ladder.link);
});
