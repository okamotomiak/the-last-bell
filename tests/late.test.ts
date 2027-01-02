// Challenges 7 to 12 can be won, can be won another way, and the obvious answers fail for the reason they teach. tests/late.answers.ts holds the designs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LATE } from '../src/sim/challenges/late.ts';
import { cost, placementError, runError, unitError, type Blueprint } from '../src/sim/model.ts';
import { LATE_ANSWERS } from './late.answers.ts';
import { first, run, show } from './lab.ts';
import type { SimEvent } from '../src/sim/tune.ts';

/** Why each starter falls, read from its events: the thing the lesson is about comes first, and then the loss. */
const LESSON: Record<string, (ev: SimEvent[]) => boolean> = {
  traps: ev => first(ev, 'trap', /^pit/) < first(ev, 'capture-start') && first(ev, 'captured') < Infinity && first(ev, 'impact') === Infinity, // some fall in, the rest walk round
  sally: ev => first(ev, 'impact', /^trebuchet/) < Math.min(first(ev, 'bell-fell'), first(ev, 'bell-detached')) && Math.min(first(ev, 'bell-fell'), first(ev, 'bell-detached', /./, /Boulder/)) < Infinity && first(ev, 'wrecked') === Infinity && first(ev, 'capture-start') === Infinity, // nobody stopped the trebuchet
  moat: ev => first(ev, 'ladder-up', /./, /across the water/) < first(ev, 'capture-start') && first(ev, 'captured') < Infinity, // they made their own road
  fire: ev => first(ev, 'trap', /^oil/) < first(ev, 'captured') && first(ev, 'ignite', /^oil/) === Infinity && first(ev, 'captured') < Infinity, // the oil only ever tripped them
  duel: ev => { const shot = first(ev, 'fired', /^mangonel/), tip = first(ev, 'wrecked', /^mangonel/, /footing/); return shot < tip && tip - shot < 120 && tip < first(ev, 'impact') && first(ev, 'wrecked', /^catapult/) === Infinity && Math.min(first(ev, 'bell-fell'), first(ev, 'bell-detached'), first(ev, 'captured')) < Infinity; }, // its own kick threw it down (its one stone may still wreck the trebuchet: hits on engines are hard)
  last: ev => {
    // The road held. A stone over the wall can drop the frame or knock the bell off its hook.
    const loss = Math.min(first(ev, 'bell-fell'), first(ev, 'bell-detached', /^bell$/, /Boulder/));
    return first(ev, 'impact', /^trebuchet/) < loss && loss < Infinity && first(ev, 'captured') === Infinity && first(ev, 'wrecked', /^trebuchet/) === Infinity;
  },
};

/** Now and then a starter holds by luck: about one seed in six for the last bell. None needs another day at the moment: each is played as the player gets it. */
const LUCKY: Record<string, number> = {};

for (const [id, s] of Object.entries(LATE)) test(`${id}: one good answer, a second one, and the tempting ones fail`, () => {
  const a = LATE_ANSWERS[id], end = (bp: Blueprint, script?: typeof a.script) => {
    for (const p of bp.pieces) assert.equal(placementError(p, bp.pieces, s), null, p.id);
    for (const u of bp.units) assert.equal(unitError(u, bp.pieces, bp.units, s), null, u.id);
    assert.equal(runError(bp, s), null); const r = run(bp, s, { script }); r.sim.free(); assert.ok(r.result); return { ...r.result, events: r.events };
  };
  const starter = end({ ...s.starter, seed: s.starter.seed + (LUCKY[id] ?? 0) }); assert.ok(!starter.won, 'the starter should lose'); assert.ok(LESSON[id](starter.events), `the starter lost for another reason\n${show(starter.events)}`);
  assert.ok(!end({ ...s.starter, pieces: [], fastenings: [], units: [] }).won, 'an empty yard should lose');
  const best = end(a.best, a.script); assert.ok(best.won && best.stars === 3, `best: ${best.reason}, ${best.stars} stars`); assert.ok(cost(a.best) <= s.thrift); assert.ok(a.best.pieces.length <= (id === 'last' ? 60 : 45));
  const luck = [1, 2, 3, 4, 5].filter(k => end({ ...a.best, seed: a.best.seed + k }, a.script).won).length; assert.ok(luck >= 3, `best wins ${luck} of 5 other seeds`); const other = end(a.other, a.otherScript); assert.ok(other.won, `other: ${other.reason}`);
  assert.ok(a.wrong.length >= 2); for (const w of a.wrong) assert.ok(!end(w.bp, w.script).won, w.why);
});

test('fire arrows light oil under a crowd, and a burnt post does not stay standing', () => {
  const a = LATE_ANSWERS.fire.wrong[0], r = run(a.bp, LATE.fire, { script: a.script }), log = r.events.map(e => `${e.observed} ${e.inferred ?? ''}`).join('\n');
  assert.match(log, /set Oil \d+ alight/); assert.match(log, /Post \d+ caught fire Caught from Oil/); assert.match(log, /Post \d+ split Burnt/);
  const tops = r.sim.bodies.filter(b => /^post-\d+b$/.test(b.id) && !b.gone), down = tops.filter(b => r.sim.pos(b)[1] < 0.5); r.sim.free();
  assert.ok(tops.length > 5 && down.length > tops.length / 2, `${down.length} of ${tops.length} burnt posts fell`);
});
