import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { cost, parseBlueprint, type Blueprint, type Scenario } from '../src/sim/model.ts';
import { WALL, ghosts, place, type Spot } from '../src/game/editing.ts';
import { handles, moveTrigger, type Handle } from '../src/game/triggers.ts';
import { starterPlans } from '../src/game/starterPlans.ts';
import { groupAt } from '../src/game/designer.ts';

const sc: Scenario = { ...SCENARIOS.sandbox, terrain: [], impacts: [], groups: [], engines: [] };
const empty: Blueprint = { ...SCENARIOS.sandbox.starter, pieces: [], fastenings: [], units: [] };
const at: Spot = { x: 0, z: 0, yaw: 0, roll: 0 };
const saved = (b: Blueprint) => parseBlueprint(JSON.parse(JSON.stringify(b)), SCENARIOS);
/** Every ready-made plan that fits an open yard. */
const yards = starterPlans().flatMap(({ plan }) => { const g = ghosts({ tool: 'logroll', yaw: 0, roll: null, lift: 0, fastenWith: 'rope', wall: { ...WALL, plan } }, at, at, empty, sc); return g.length && !g.some(q => q.error) ? [{ name: plan.name, bp: place(g, sc)(empty) }] : []; });
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.002, `${a} != ${b}`);
const rest = (b: Blueprint, h: Handle) => b.pieces.filter(p => h.f || p.id !== h.p);

test('every trigger moves alone: the trap stays, nothing is charged, and it saves', () => {
  const kinds = new Set<string>();
  for (const { name, bp } of yards) for (const h of handles(bp, sc)) {
    const m = moveTrigger(h, h.at[0] + 0.5, h.at[2] - 0.25, bp, sc, true); if (m.error) continue;
    const b = m.next(bp); kinds.add(h.f ? (h.end === undefined ? (h.line ? 'wire' : 'release') : 'end') : bp.pieces.find(p => p.id === h.p)!.gear!.kind);
    assert.notDeepEqual(b, bp, name); assert.deepEqual(rest(b, h), rest(bp, h), name); assert.equal(cost(b), cost(bp), name);
    const now = handles(b, sc).find(q => q.key === h.key)!; near(now.at[0], h.at[0] + 0.5); near(now.at[2], h.at[2] - 0.25);
    assert.deepEqual(handles(saved(b), sc), handles(b, sc), name);
    assert.deepEqual(b.pieces.map(p => p.gear?.cords), bp.pieces.map(p => p.gear?.cords), 'cords stay connected');
  }
  for (const k of ['wire', 'end', 'lever']) assert.ok(kinds.has(k), `${k} in ${[...kinds]}`);
});

test('ropes on one wire keep sharing it, whichever end is dragged', () => {
  let shared = 0;
  for (const { bp } of yards) for (const h of handles(bp, sc)) {
    const f = bp.fastenings.find(q => q.id === h.f); if (!f?.rig?.wire) continue; const n = groupAt(bp, f).length; if (n < 2) continue; shared++;
    const m = moveTrigger(h, h.at[0] + 0.25, h.at[2] + 0.25, bp, sc, true); if (m.error) continue;
    const b = m.next(bp); assert.equal(groupAt(b, b.fastenings.find(q => q.id === h.f)!).length, n);
  }
  assert.ok(shared, 'a plan with a shared wire');
});

test('a trigger cannot leave the yard or fold up, and says why', () => {
  for (const { bp } of yards) for (const h of handles(bp, sc)) { const m = moveTrigger(h, 500, 500, bp, sc); assert.ok(m.error); assert.equal(m.next(bp), bp); }
  const { bp } = yards.find(y => handles(y.bp, sc).some(h => h.end === 0))!, a = handles(bp, sc).find(h => h.end === 0)!, b = handles(bp, sc).find(h => h.end === 1 && h.f === a.f)!;
  assert.equal(moveTrigger(a, b.at[0], b.at[2], bp, sc, true).error, 'Move the two ends farther apart');
});
