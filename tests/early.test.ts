// Challenges 1 to 6 can be won, can be won another way, and the obvious answers fail. tests/early.answers.ts holds the designs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARLY } from '../src/sim/challenges/early.ts';
import { cost, placementError, runError, unitError, type Blueprint } from '../src/sim/model.ts';
import { DESIGNS, EARLY_ANSWERS, build } from './early.answers.ts';
import { run } from './lab.ts';

for (const [id, s] of Object.entries(EARLY)) test(`${id}: one good answer, a second one, and the tempting ones fail`, () => {
  const a = EARLY_ANSWERS[id], end = (bp: Blueprint) => {
    for (const p of bp.pieces) assert.equal(placementError(p, bp.pieces, s), null, p.id);
    for (const u of bp.units) assert.equal(unitError(u, bp.pieces, bp.units, s), null, u.id);
    assert.equal(runError(bp, s), null); const r = run(bp, s); r.sim.free(); assert.ok(r.result); return r.result;
  };
  assert.ok(!end(s.starter).won, 'the starter should lose'); assert.ok(!end({ ...s.starter, pieces: [], fastenings: [], units: [] }).won, 'an empty yard should lose');
  const best = end(a.best); assert.ok(best.won && best.stars === 3, `best: ${best.reason}, ${best.stars} stars`); assert.ok(cost(a.best) <= s.thrift); assert.ok(a.best.pieces.length + a.best.units.length <= 35);
  assert.ok(end(build(id, DESIGNS[id].best, s.seed + 7)).won, 'best, another seed'); assert.ok(end(a.other).won, 'other');
  assert.ok(a.wrong.length >= 2); for (const w of a.wrong) assert.ok(!end(w.bp).won, w.why);
});
