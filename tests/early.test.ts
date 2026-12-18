// Challenges 1 to 6 can be won, can be won another way, and the obvious answers fail. tests/early.answers.ts holds the designs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EARLY } from '../src/sim/challenges/early.ts';
import { cost, placementError, runError, unitError, type Blueprint } from '../src/sim/model.ts';
import { DESIGNS, EARLY_ANSWERS, build } from './early.answers.ts';
import { first, run, show } from './lab.ts';
import type { SimEvent } from '../src/sim/tune.ts';

/** Why each starter falls, read from its events: the thing the lesson is about comes first, and then the loss. */
const LESSON: Record<string, (ev: SimEvent[]) => boolean> = {
  timber: ev => { const rope = first(ev, 'release', /^post/, /Boulder/); return rope < first(ev, 'split') && rope < first(ev, 'capture-start') && first(ev, 'captured') < Infinity; }, // the rope goes before the wood
  steps: ev => first(ev, 'shift', /^stone/) < first(ev, 'capture-start') && first(ev, 'split') === Infinity && first(ev, 'captured') < Infinity, // knocked aside whole
  lean: ev => { const hit = first(ev, 'split', /./, /Boulder/), ram = first(ev, 'breach', /^ram/); return hit < ram && ram < first(ev, 'capture-start') && first(ev, 'captured') < Infinity; }, // shaken by stone, finished by the ram
  high: ev => (n => n(/^axeman/) > 3 && n(/^shield/) * 3 <= n(/^axeman/))((who: RegExp) => ev.filter(e => e.type === 'hurt' && who.test(e.id) && /arrow/.test(e.observed) && e.tick < first(ev, 'split')).length) && first(ev, 'split', /^post/, /Chopped/) < first(ev, 'capture-start') && first(ev, 'captured') < Infinity, // from the ground hardly an arrow gets past a shield
  ladders: ev => first(ev, 'ladder-up') < first(ev, 'capture-start') && first(ev, 'breach') === Infinity && first(ev, 'split') === Infinity && first(ev, 'captured') < Infinity, // over the wall, not through it
  arch: ev => first(ev, 'split', /^beam/, /Boulder/) < first(ev, 'bell-fell') && first(ev, 'bell-fell') < Infinity && first(ev, 'capture-start') === Infinity, // straight through a flat roof
};

for (const [id, s] of Object.entries(EARLY)) test(`${id}: one good answer, a second one, and the tempting ones fail`, () => {
  const a = EARLY_ANSWERS[id], end = (bp: Blueprint) => {
    for (const p of bp.pieces) assert.equal(placementError(p, bp.pieces, s), null, p.id);
    for (const u of bp.units) assert.equal(unitError(u, bp.pieces, bp.units, s), null, u.id);
    assert.equal(runError(bp, s), null); const r = run(bp, s); r.sim.free(); assert.ok(r.result); return { ...r.result, events: r.events };
  };
  const starter = end(s.starter); assert.ok(!starter.won, 'the starter should lose'); assert.ok(LESSON[id](starter.events), `the starter lost for another reason\n${show(starter.events)}`); assert.ok(!end({ ...s.starter, pieces: [], fastenings: [], units: [] }).won, 'an empty yard should lose');
  if (id === 'lean') {
    assert.equal(first(starter.events, 'hurt', /^ram-1$/, /Trebuchet/), Infinity, 'the opening shot should clear the ram on the starter wall');
  }
  const best = end(a.best); assert.ok(best.won && best.stars === 3, `best: ${best.reason}, ${best.stars} stars`); assert.ok(cost(a.best) <= s.thrift); assert.ok(a.best.pieces.length + a.best.units.length <= 35);
  assert.ok(end(build(id, DESIGNS[id].best, s.seed + 7)).won, 'best, another seed'); assert.ok(end(a.other).won, 'other');
  assert.ok(a.wrong.length >= 2); for (const w of a.wrong) assert.ok(!end(w.bp).won, w.why);
});
