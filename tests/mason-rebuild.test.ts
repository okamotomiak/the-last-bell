// Masons who were there for the wave rebuild for less.
import assert from 'node:assert/strict';
import test from 'node:test';
import { pieceCost, type Piece, type Unit } from '../src/sim/model.ts';
import { applyResult, buy, helping, newSurvival, parseSurvival, planRebuild, rebuild, rebuildBill, type SurvivalState } from '../src/sim/survival.ts';

const block = (n: number, x: number): Piece => ({ kind: 'block', id: 'block-' + n, x, y: .35, z: 0, yaw: 0 });
const mason = (n: number): Unit => ({ id: 'mason-' + n, kind: 'mason', x: -2 + n * .8, y: 0, z: -3, yaw: 0 });
const WALL = [-4.2, -2.8, -1.4, 0, 1.4].map((x, i) => block(i + 1, x)), COST = WALL.reduce((n, p) => n + pieceCost(p), 0);
/** A wave is over and the wall is down. `n` masons stood behind it and `lived` of them are left. */
function after(n: number, lived = n, won = true): SurvivalState {
  const s0 = newSurvival('normal', 5), s = { ...s0, credits: 500, blueprint: { ...s0.blueprint, pieces: WALL, units: Array.from({ length: n }, (_, i) => mason(i + 1)) } };
  return applyResult(s, { won, reason: 'The bell still stands', tick: 4500, events: [], survey: { ...s.blueprint, pieces: [], units: s.blueprint.units.slice(0, lived) } });
}
const ok = <T,>(x: T | string): T => { if (typeof x === 'string') assert.fail(x); return x; };

test('each mason takes a tenth off, three at the most, and the bill says so', () => {
  for (const [n, share] of [[0, 0], [1, .1], [2, .2], [3, .3], [5, .3]]) {
    const s = after(n), b = rebuildBill(s), off = Math.floor(COST * share + 1e-9); assert.equal(b.total, COST - off); assert.equal(b.left, 0); assert.equal(b.lines.reduce((k, l) => k + l.credits, 0), b.total); assert.equal(Math.round(s.credits - rebuild(s).credits), b.total);
    assert.deepEqual(b.lines.filter(l => l.what === 'masons').map(l => [l.n, l.credits]), off ? [[Math.min(3, n), -off]] : []);
  }
});
test('only those who lived through it count, not one hired since', () => {
  assert.equal(helping(after(3, 1)), 1); const s = after(0), hired = ok(buy(s, { ...s.blueprint, units: [mason(1)] })); assert.equal(helping(hired), 0); assert.equal(rebuildBill(hired).total, COST);
  const gone = after(1), sent = ok(buy(gone, { ...gone.blueprint, units: [] })); assert.equal(helping(sent), 0);
});
test('a few pieces at a time cost about what all of them do', () => {
  let s = after(3); const from = s.credits; for (const p of WALL) s = planRebuild(s, { ids: new Set([p.id]), supports: true }).after; const paid = from - s.credits, all = rebuildBill(after(3)).total; assert.ok(paid >= all && paid <= all + WALL.length, `${paid} against ${all}`);
});
test('nobody makes money by rebuilding and selling, saved and loaded in between or not', () => {
  for (const load of [false, true]) { const s = after(3); let r = rebuild(s); if (load) r = parseSurvival(JSON.stringify(r)); assert.equal(r.blueprint.pieces.length, WALL.length);
    const one = ok(buy(r, { ...r.blueprint, pieces: r.blueprint.pieces.slice(1) })); const none = ok(buy(one, { ...one.blueprint, pieces: [] })); assert.ok(Math.abs(none.credits - s.credits) < 1e-6, `${none.credits} from ${s.credits}`); }
});
test('the help is kept in a save, a broken save grants none, and the next wave starts over', () => {
  const s = after(2), r = parseSurvival(JSON.stringify(rebuild(s))); assert.equal(helping(r), 2); assert.ok(Object.keys(r.eased ?? {}).length);
  const bad = parseSurvival(JSON.stringify({ ...r, menders: -4, eased: { 'block-1': 9999, nobody: 3 } })); assert.equal(helping(bad), 0); assert.equal(bad.eased, undefined);
  const next = applyResult(r, { won: true, reason: 'The bell still stands', tick: 4500, events: [], survey: { ...r.blueprint, units: [] } }); assert.equal(next.menders, undefined); assert.equal(next.eased, undefined);
});
