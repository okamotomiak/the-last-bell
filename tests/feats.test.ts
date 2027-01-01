// Achievements pay points once in a siege and touch nothing else. Run: npm test
import assert from 'node:assert/strict';
import test from 'node:test';
import { earned, fresh } from '../src/game/feats.ts';
import { newRecording } from '../src/game/recording.ts';
import { FEATS, featPoints, featsFor, type FeatId } from '../src/sim/feats.ts';
import type { Blueprint } from '../src/sim/model.ts';
import { award, newSurvival, parseSurvival, survivalScenario, type SurvivalState } from '../src/sim/survival.ts';
import type { SimEvent } from '../src/sim/tune.ts';

const start = newSurvival('normal', 823), held = (wave: number, more = {}) => ({ wave, won: true, reason: 'The bell was held', t: 60, earned: 0, lost: 0, down: 12, wrecked: 0, fell: 0, ...more });
const at = (kind: string, id: string) => ({ id, kind, x: 0, y: 0, z: 5, yaw: 0 });
/** A wave in which `downs` names what stopped each raider, one every `gap` ticks. */
function wave(n: number, downs: string[], { gap = 200, types = [] as string[], events = [] as object[], units = ['archer-1'], won = true } = {}) {
  const bp = { ...start.blueprint, pieces: [at('oil', 'oil-1'), at('ballista', 'ballista-1')], units: units.map(id => at(id.split('-')[0], id)) } as unknown as Blueprint;
  const r = newRecording(1, bp, { ...survivalScenario({ ...start, wave: n }) }), type = (i: number) => types[i] ?? 'footman';
  r.bodies.push(...downs.map((_, i) => ({ slot: i, id: `${type(i)}-${i + 1}`, side: 'raid', kind: type(i) === 'ram' ? 'engine' : 'unit', type: type(i), parent: null })) as never[]);
  r.events.push(...downs.map((other, i) => ({ tick: 200 + i * gap, type: type(i) === 'ram' ? 'wrecked' : 'down', id: `${type(i)}-${i + 1}`, other, observed: '', pos: [0, 0, 0], contacts: [] })) as never[], ...events as SimEvent[]);
  r.events.sort((a, b) => a.tick - b.tick); r.result = { won, tick: 200 + downs.length * gap + 500 } as never; return r;
}
const ids = (m: Map<FeatId, number>) => [...m.keys()].sort(), many = (n: number, by: string) => Array.from({ length: n }, () => by);

test('one trap has to do it alone, and the points come at the raider that made it', () => {
  const m = earned(wave(3, many(10, 'oil-1'))); assert.deepEqual(ids(m), ['trap10', 'trap5']); assert.equal(m.get('trap5'), 200 + 4 * 200); assert.equal(m.get('trap10'), 200 + 9 * 200);
  assert.deepEqual(ids(earned(wave(3, [...many(4, 'oil-1'), ...many(4, 'ballista-1'), ...many(4, 'archer-1')]))), []);
  assert.deepEqual(ids(earned(wave(3, many(5, 'ballista-1')))), ['engine5']); assert.deepEqual(ids(earned(wave(3, many(10, 'archer-1')))), ['hero10', 'hero5']);
  assert.deepEqual(ids(earned(wave(3, many(12, 'orc-9')))), [], 'raiders who fell to their own side are nobody\'s deed');
});
test('the same raider counts once', () => { const r = wave(3, many(4, 'oil-1')); r.events.push({ ...r.events[0], tick: 1500 }); assert.deepEqual(ids(earned(r)), []); });
test('giants, engines, water, captains and three at once', () => {
  assert.deepEqual(ids(earned(wave(3, ['oil-1', 'oil-1'], { types: ['troll', 'ram'] }))), ['trapBig', 'trapEngine']);
  assert.deepEqual(ids(earned(wave(3, many(5, 'water')))), ['drown']); assert.deepEqual(ids(earned(wave(3, ['archer-1'], { types: ['captain'] }))), ['captain']);
  assert.deepEqual(ids(earned(wave(3, ['archer-1'], { types: ['pitLord'] }))), ['pitLord']); const host = (infernal: string, observed: string) => ids(earned(wave(3, [], { events: [{ tick: 50, type: 'infernal', id: 'x-1', infernal, observed, pos: [0, 0, 0], contacts: [] }] })));
  assert.deepEqual(host('cut', ''), ['chain']); assert.deepEqual(host('spill', 'The belfry broke and the Imps spilled out'), ['belfry']); assert.deepEqual(host('spill', 'The empty belfry broke'), []);
  assert.deepEqual(ids(earned(wave(3, many(3, 'ballista-1'), { gap: 60 }))), ['blow']); assert.deepEqual(ids(earned(wave(3, many(3, 'ballista-1'), { gap: 61 }))), []); assert.deepEqual(ids(earned(wave(3, many(3, 'archer-1'), { gap: 10 }))), []);
});
test('holding is what counts for the rest, and only once the wave is booked', () => {
  const five = [1, 2, 3, 4, 5].map(n => held(n)), r = wave(5, ['guard-1'], { units: ['guard-1'] });
  assert.deepEqual(ids(earned(r)), []); assert.deepEqual(ids(earned(r, five)), ['company', 'noBow', 'unhurt']);
  assert.deepEqual(ids(earned(r, five.slice(0, 4))), [], 'the wave before says nothing about this one');
  assert.deepEqual(ids(earned(r, [held(1, { fell: 1 }), ...five.slice(1)])), ['noBow', 'unhurt']); assert.deepEqual(ids(earned(wave(5, [], { won: false }), [...five.slice(0, 4), held(5, { won: false })])), []);
  const eight = [...five, held(6), held(7)]; assert.deepEqual(ids(earned(wave(8, []), [...eight, held(8)])), ['unhurt', 'untouched']); assert.deepEqual(ids(earned(wave(8, []), [...eight, held(8, { lost: 1 })])), ['unhurt']);
  assert.deepEqual(ids(earned(wave(3, [], { events: [{ tick: 300, type: 'capture-start', id: 'footman-9', pos: [0, 0, 0] }] }), five.slice(0, 3))), ['thread']);
  assert(earned(wave(5, many(10, 'oil-1')), [...five.slice(0, 4), held(5, { down: 20 })]).has('trapHalf')); assert(!earned(wave(5, many(10, 'oil-1')), [...five.slice(0, 4), held(5, { down: 21 })]).has('trapHalf'));
});
test('an achievement adds its points once and nothing but points', () => {
  const s: SurvivalState = { ...start, wave: 2, credits: 77, history: [held(1, { down: 3, earned: 0 })] }, a = award(s, ['trap5']); assert.equal(a.score, 100 + 15 + 50); assert.equal(a.best, a.score); assert.deepEqual(a.feats, { trap5: 1 });
  const again = award({ ...a, wave: 3, history: [...a.history, held(2, { down: 0 })] }, ['trap5', 'hero5']); assert.deepEqual(again.feats, { trap5: 1, hero5: 2 }); assert.equal(again.score, 200 + 15 + 50 + 25);
  const strip = ({ feats: _, score: _s, best: _b, ...rest }: SurvivalState) => rest; assert.deepEqual(strip(a), strip(s)); assert.equal(award(s, []), s);
  assert.deepEqual(fresh(wave(2, many(5, 'oil-1')), again).map(f => f.feat.id), [], 'an old one is not told again'); assert.deepEqual(fresh(wave(1, many(5, 'oil-1')), a).map(f => f.feat.id), ['trap5']);
});
test('a save keeps them, and throws out what cannot be', () => {
  const s = JSON.parse(JSON.stringify(start)); assert.equal('feats' in parseSurvival(s), false);
  assert.equal(parseSurvival({ ...s, feats: { trap5: 1, nonsense: 1 } }).feats, undefined, 'no wave has been fought');
  const over = { ...s, over: true, history: [{ wave: 1, won: false, reason: 'Lost', t: 50, earned: 0, lost: 0, down: 5, wrecked: 0 }], feats: { trap5: 1, trap10: 2, hero5: 'x', nonsense: 1 } }; assert.deepEqual(parseSurvival(over).feats, { trap5: 1 });
});
test('the list is sound', () => {
  assert.equal(new Set(FEATS.map(f => f.id)).size, FEATS.length); assert.equal(new Set(FEATS.map(f => f.name)).size, FEATS.length);
  for (const f of FEATS) assert(f.points > 0 && !/[–—]/.test(f.name + f.text)); assert.deepEqual((['classic', 'fantasy', 'zombies', 'infernal'] as const).map(a => FEATS.length - featsFor(a).length), [3, 4, 5, 2]); assert.equal(featPoints({ trap5: 1, trap10: 4 }), 150);
});
