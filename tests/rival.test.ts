import assert from 'node:assert/strict';
import test from 'node:test';
import { applyResult, newSurvival, parseSurvival, survivalScenario, type SurvivalState } from '../src/sim/survival.ts';
import { TROOP_COST, engineCost, waveBudget } from '../src/sim/armies.ts';
import { DRILL, rankOf, readHeld } from '../src/sim/veterans.ts';
import { commandSays } from '../src/game/story.ts';
import type { SimEvent } from '../src/sim/tune.ts';

const guard = { id: 'guard-1', kind: 'guard' as const, x: 0, y: 0, z: 0, yaw: 0 };
const hold = (s: SurvivalState, downs: [id: string, x: number, by: string][] = []) => applyResult(s, { won: true, reason: 'held', tick: 600, survey: { pieces: s.blueprint.pieces, units: s.blueprint.units, fastenings: [], rubble: [] },
  events: downs.map(([id, x, other]): SimEvent => ({ tick: 300, type: 'down', id, other, observed: '', contacts: [], pos: [x, 0, 5] })) });
const start = () => { const s = newSurvival('normal', 7); s.blueprint.units = [guard]; return hold(s); };
const left = (n: number, by: string) => Array.from({ length: n }, (_, i): [string, number, string] => [`footman-${i + 1}`, -6, by]);
const price = (s: SurvivalState) => { const sc = survivalScenario(s); return sc.groups.reduce((n, g) => n + g.count * TROOP_COST[g.type as 'footman'], 0) + sc.engines!.reduce((n, e) => n + engineCost(e.type, false), 0); };

test('the captain answers what beat them, from the other side, with a wave no larger', () => {
  const s = { ...hold(start(), left(6, 'archer-1')), wave: 8, scouted: { stone: 41, wood: 8, high: 3.4, gates: 1, traps: 0, bows: 6, blades: 3, engines: 0, crowd: 5 } }; assert.deepEqual(s.rival, { n: 1, side: 'left', by: 'arrows' });
  const plain = { ...s, rival: undefined }, of = (x: SurvivalState, t: string) => survivalScenario(x).groups.find(g => g.type === t);
  assert.ok((of(s, 'shield')?.count ?? 0) > (of(plain, 'shield')?.count ?? 0)); assert.equal(of(s, 'shield')?.from, 'right'); assert.ok(price(s) <= waveBudget(8, 'normal', false), 'the captain and extra shields are paid for');
  assert.equal(of(s, 'captain')?.nameId, 'captain-1'); assert.match(commandSays(s).join(' '), /remember what your arrows did to them, and that your left side held/); assert.doesNotMatch(commandSays(s).join(' '), /shield/, 'a hint, never the answer');
});
test('a captain who falls takes it along', () => {
  const s = hold(hold(start(), left(6, 'pit-1')), [...left(5, 'guard-1'), ['captain-1', 0, 'archer-1']]); assert.deepEqual(s.rival, { n: 2 });
  assert.ok(!survivalScenario(s).groups.some(g => g.from)); assert.match(commandSays(s).join(' '), /last captain fell/);
});
test('the first wave teaches nothing, and zombies never learn', () => {
  assert.equal(start().rival, undefined); const z = { ...start(), army: 'zombies' as const }; assert.equal(hold(z, left(6, 'archer-1')).rival, undefined);
});
test('defenders remember the waves they held, and a save keeps it', () => {
  let s = start(); assert.equal(s.blueprint.units[0].held, 1); s = hold(s, left(6, 'archer-1')); assert.equal(rankOf(s.blueprint.units[0].held), 1);
  const back = parseSurvival(JSON.stringify(s)); assert.equal(back.blueprint.units[0].held, 2); assert.deepEqual(back.rival, s.rival);
});
test('a tampered save cannot invent veterans or a captain', () => {
  const s = JSON.parse(JSON.stringify(hold(start(), left(6, 'archer-1')))); s.blueprint.units[0].held = 900; s.rival = { n: 2, side: 'up', by: 'toString' };
  const back = parseSurvival(s); assert.equal(back.blueprint.units[0].held, 2); assert.deepEqual(back.rival, { n: 2 });
  assert.equal(readHeld('5', 9), undefined); assert.equal(readHeld(-1, 9), undefined);
});
test('each rank fights better than the last', () => { for (const i of [1, 2]) { assert.ok(DRILL[i].time < DRILL[i - 1].time && DRILL[i].spread < DRILL[i - 1].spread && DRILL[i].hit > DRILL[i - 1].hit); } });
