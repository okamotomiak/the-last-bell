// Siege towers in several heights: who pushes them, what they cost, which one the commander sends, and that each gets people over a wall of its size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER, show } from './lab.ts';
import { D } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import { autoFasten, GARRISON, KINDS, SPEC, type EngineSpec, type Piece, type Scenario } from '../src/sim/model.ts';
import { Simulation } from '../src/sim/sim.ts';
import { HZ } from '../src/sim/tune.ts';
import { comingWith, LOWEST, TALLEST, storeysFor, tallFor, towerBuild, type TowerType } from '../src/sim/belfry.ts';
import { engineCost, MACHINE_COST, TROOP_COST, waveBudget, type Army } from '../src/sim/armies.ts';
import { scout, type Castle } from '../src/sim/commander.ts';
import { newSurvival, parseSurvival, survivalScenario } from '../src/sim/survival.ts';
import { attackCost, enginePrice, headcount, readSiege, siegeScenario, SIEGE0 } from '../src/game/siege.ts';
import { coming } from '../src/game/story.ts';

const all = (['tower', 'bastion'] as TowerType[]).flatMap(t => Array.from({ length: TALLEST[t] - LOWEST[t] + 1 }, (_, i) => [t, LOWEST[t] + i] as const));
const [W, H] = SPEC.stone.size, TERRAIN = [...(SCENARIOS.sandbox.terrain ?? []), ...[-1, 1].map(k => ({ c: [k * 17.6, 6, -2.4] as [number, number, number], h: [12.4, 6, .6] as [number, number, number] }))];
const stones = (rows: number): Piece[] => Array.from({ length: rows * 11 }, (_, i) => { const j = Math.floor(i / 11); return { id: `stone-${i + 1}`, kind: 'stone', x: (i % 11 - 5) * W + (j % 2 ? .225 : -.225), y: H / 2 + j * H, z: -2.4, yaw: 0 }; });
const rowsFor = (t: TowerType, n: number) => Math.round((towerBuild(t, n).deck - .25) / H);
const start = (t: TowerType, n: number, more: Partial<Scenario> = {}, e: Partial<EngineSpec> = {}) => {
  const pieces = stones(rowsFor(t, n));
  return new Simulation(RAPIER, { ...D('sandbox', []), pieces, units: [], fastenings: autoFasten(pieces.map(p => p.id), pieces, [], TERRAIN, 'mortar').map((f, i) => ({ ...f, id: `f-${i}` })) } as never, { ...SCENARIOS.sandbox, terrain: TERRAIN, impacts: [], duration: 90, allowed: KINDS, groups: [], engines: [{ id: 'e-1', type: t, x: .3, z: 10, storeys: n, ...e }], ...more });
};

test('a taller one is heavier, stands more, takes more hands and costs more', () => {
  for (const [t, n] of all) if (n > LOWEST[t]) {
    const a = towerBuild(t, n - 1), b = towerBuild(t, n);
    assert.ok(b.mass > a.mass && b.tough > a.tough && b.dims[1] > a.dims[1] && b.hands >= a.hands && b.rise[1] > a.rise[1]);
    for (const village of [false, true]) assert.ok(engineCost(t, village, n) > engineCost(t, village, n - 1));
  }
  assert.deepEqual(all.map(([t, n]) => towerBuild(t, n).hands), [4, 6, 8, 1, 1, 2, 2]);
  assert.deepEqual(all.map(([t, n]) => engineCost(t, false, n)), [40, 53, 66, 104, 116, 152, 164], 'DESIGN.md has this table');
  for (const t of ['tower', 'bastion'] as const) assert.equal(engineCost(t, false), engineCost(t, false, LOWEST[t]), 'the first size costs what it always did');
  assert.equal(engineCost('bastion', false, 5), MACHINE_COST.bastion + 24 + 2 * TROOP_COST.siegeGiant + GARRISON * TROOP_COST.orcbow);
});
test('the commander brings the lowest that reaches the wall his scouts saw, and the first size before that', () => {
  assert.deepEqual([undefined, 3, 4.6, 5.5, 7, 9].map(w => storeysFor('tower', w)), [2, 2, 3, 3, 4, 4]); assert.deepEqual([undefined, 4, 6, 8, 10, 12].map(w => storeysFor('bastion', w)), [3, 3, 4, 5, 6, 6]);
  assert.deepEqual(tallFor('ram', 9), {}); assert.deepEqual(tallFor('tower'), {});
  const seen = (rows: number): Castle => scout(stones(rows), []); assert.ok(Math.abs(seen(12).wall! - 12 * H) < .3, `${seen(12).wall}`);
  const sent = (army: Army, type: TowerType, castle?: Castle) => { const out = new Set<number>(); for (let seed = 1; seed < 12; seed++) for (const wave of [14, 16, 19]) {
    const s = survivalScenario({ ...newSurvival('normal', seed, army), wave, ...(castle && { scouted: castle }) }); for (const e of s.engines!) if (e.type === type) { out.add(e.storeys ?? LOWEST[type]); assert.equal(e.crew, towerBuild(type, e.storeys).hands); }
    if (castle) { const paid = s.groups.reduce((n, g) => n + g.count * TROOP_COST[g.type!], 0) + s.engines!.reduce((n, e) => n + engineCost(e.type as 'ram', false, e.storeys), 0); assert.ok(paid <= waveBudget(wave, 'normal', false), `wave ${wave} pays ${paid}`); }
  } return [...out]; };
  assert.deepEqual(sent('classic', 'tower'), [2]); assert.deepEqual(sent('classic', 'tower', seen(11)), [3]); assert.deepEqual(sent('fantasy', 'bastion'), [3]); assert.deepEqual(sent('fantasy', 'bastion', seen(15)), [5]);
  const kept = parseSurvival(JSON.stringify({ ...newSurvival('normal', 3), scouted: seen(11) })); assert.equal(kept.scouted!.wall, seen(11).wall, 'a save keeps the height of the wall');
});
for (const [t, n] of all) test(`${t} of ${n} storeys: it is pushed to a wall of its size and people come down behind it`, () => {
  const s = start(t, n, { groups: [{ type: t === 'tower' ? 'footman' : 'orc', count: 3, t: 14 }] }), e = s.engines.find('e-1')!, over = new Set<string>(); let docked = false;
  while (s.tick < 75 * HZ && !over.size) { s.step(); docked ||= e.course?.phase === 'done'; if (s.tick === 5 * HZ) { assert.equal(e.crew.length, towerBuild(t, n).hands); assert.equal(s.units.list.length, comingWith(t, n)); }
    for (const u of s.units.list) if (u.z < -2.9 && u.state !== 'down' && s.units.feet(u) < .6) over.add(u.id); }
  assert.ok(docked, 'it reaches the wall'); assert.ok(over.size, show(s.drain().events));
});
test('one giant alone pushes the tall one at half the pace, and another takes the empty place', () => {
  const s = start('bastion', 5, { groups: [{ type: 'siegeGiant', count: 1, t: 9 }] }), e = s.engines.find('e-1')!; while (s.tick < 4 * HZ) s.step(); assert.equal(e.rate, 1);
  s.units.hurt(s.units.find(e.crew[0])!, 99, 'test', 'Test', 'blow'); while (s.tick < 7 * HZ) s.step(); assert.equal(e.rate, .5);
  let full = false; while (s.tick < 60 * HZ && !full && e.course?.phase !== 'done') { s.step(); full = e.rate === 1; } assert.ok(full, 'the newcomer helps');
});
test('the Sandbox offers the heights, asks their price and keeps them', () => {
  for (const [t, n] of all) {
    const x = readSiege(JSON.parse(JSON.stringify({ ...SIEGE0, people: {}, engines: [{ type: t, at: 0, storeys: n }] }))), sc = siegeScenario(x); assert.equal(x.engines[0].storeys, n > LOWEST[t] ? n : undefined);
    assert.equal(headcount(x), comingWith(t, n)); assert.equal(sc.engines![0].crew, towerBuild(t, n).hands); assert.equal(attackCost(sc).total, enginePrice(t, n)); if (n > LOWEST[t]) assert.ok(enginePrice(t, n) > enginePrice(t, n - 1));
  }
  assert.equal(readSiege({ ...SIEGE0, engines: [{ type: 'tower', at: 0, storeys: 40 }] }).engines[0].storeys, 4); assert.equal('storeys' in readSiege({ ...SIEGE0, engines: [{ type: 'ram', at: 0, storeys: 4 }] }).engines[0], false);
  assert.match(coming(siegeScenario(readSiege({ ...SIEGE0, engines: [{ type: 'bastion', at: 0, storeys: 6 }] }))).map(c => c.text).join(), /Six-storey stone siege tower starts to roll, pushed by two siege giants/);
});
