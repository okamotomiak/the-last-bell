// Challenges 7 to 12 can be won, can be won another way, and the obvious answers fail for the reason they teach. tests/late.answers.ts holds the designs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LATE } from '../src/sim/challenges/late.ts';
import { cost, placementError, runError, unitError, type Blueprint } from '../src/sim/model.ts';
import { LATE_ANSWERS } from './late.answers.ts';
import { run } from './lab.ts';

/** What the log of the failed starter has to say. Fire teaches its lesson once the order is given, below. */
const TELLS: Record<string, RegExp> = { traps: /captured|held the bell/, sally: /Trebuchet 01 loosed/, moat: /captured|held the bell/, duel: /Mangonel 01 was wrecked/, last: /Trebuchet 01 loosed/ };

for (const [id, s] of Object.entries(LATE)) test(`${id}: one good answer, a second one, and the tempting ones fail`, () => {
  const a = LATE_ANSWERS[id], end = (bp: Blueprint, script?: typeof a.script) => {
    for (const p of bp.pieces) assert.equal(placementError(p, bp.pieces, s), null, p.id);
    for (const u of bp.units) assert.equal(unitError(u, bp.pieces, bp.units, s), null, u.id);
    assert.equal(runError(bp, s), null); const r = run(bp, s, { script }); r.sim.free(); assert.ok(r.result); return { ...r.result, log: r.events.map(e => `${e.observed} ${e.inferred ?? ''}`).join('\n') };
  };
  const starter = end(s.starter); assert.ok(!starter.won, 'the starter should lose'); if (TELLS[id]) assert.match(starter.log, TELLS[id]);
  assert.ok(!end({ ...s.starter, pieces: [], fastenings: [], units: [] }).won, 'an empty yard should lose');
  const best = end(a.best, a.script); assert.ok(best.won && best.stars === 3, `best: ${best.reason}, ${best.stars} stars`); assert.ok(cost(a.best) <= s.thrift); assert.ok(a.best.pieces.length <= (id === 'last' ? 60 : 45));
  assert.ok(end({ ...a.best, seed: a.best.seed + 1 }, a.script).won, 'best, another seed'); const other = end(a.other, a.otherScript); assert.ok(other.won, `other: ${other.reason}`);
  assert.ok(a.wrong.length >= 2); for (const w of a.wrong) assert.ok(!end(w.bp, w.script).won, w.why);
});

test('fire arrows light oil under a crowd, and a burnt post does not stay standing', () => {
  const a = LATE_ANSWERS.fire.wrong[0], r = run(a.bp, LATE.fire, { script: a.script }), log = r.events.map(e => `${e.observed} ${e.inferred ?? ''}`).join('\n');
  assert.match(log, /set Oil \d+ alight/); assert.match(log, /Post \d+ caught fire Caught from Oil/); assert.match(log, /Post \d+ split Burnt/);
  const tops = r.sim.bodies.filter(b => /^post-\d+b$/.test(b.id) && !b.gone), down = tops.filter(b => r.sim.pos(b)[1] < 0.5); r.sim.free();
  assert.ok(tops.length > 5 && down.length > tops.length / 2, `${down.length} of ${tops.length} burnt posts fell`);
});
