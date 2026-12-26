// A sand bed under a weight: what it saves, what it does not, and what it costs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { plan, type Put } from '../src/sim/layout.ts';
import { cost, pieceCost, SPEC, type Blueprint, type Kind, type Piece } from '../src/sim/model.ts';
import { sandDepth, SAND } from '../src/sim/sand.ts';
import { scout } from '../src/sim/commander.ts';
import { Simulation } from '../src/sim/sim.ts';
import { applyResult, newSurvival, parseSurvival, repair, repairCost, survivalScenario } from '../src/sim/survival.ts';
import { IDEAS, longScenario, newVillage, readLong } from '../src/sim/village.ts';
import { bench, blank, designPlan, openDesign } from '../src/game/designer.ts';
import { validTrapPlan } from '../src/game/trapPlans.ts';

const still = { ...bench, groups: [], engines: [], repel: false } as typeof bench;
const steps = (s: Simulation, n: number) => { for (let i = 0; i < n; i++) s.step(); };
/** Drops one thing with its lowest point this high above the ground, and says what became of it. */
function drop(kind: Kind, high: number, { sand = true, wear = 0, roll = 0, x = 0 }: { sand?: boolean; wear?: number; roll?: number; x?: number } = {}) {
  const bp: Blueprint = blank(), a = (roll * Math.PI) / 180, [w, h] = SPEC[kind].size;
  if (sand) bp.pieces.push({ id: 'sand-1', kind: 'sand', x: 0, y: 0.15, z: 0, yaw: 0, ...(wear && { wear }) });
  bp.pieces.push({ id: `${kind}-1`, kind, x, y: high + (Math.abs(Math.sin(a)) * w + Math.cos(a) * h) / 2, z: 0, yaw: 0, ...(roll && { roll }) } as Piece);
  const s = new Simulation(RAPIER, bp, still), b = s.body(`${kind}-1`)!;
  let up = 0, low = Infinity;
  for (let i = 0; i < 360; i++) { s.step(); if (b.gone) break; const y = s.pos(b)[1]; low = Math.min(low, y); up = Math.max(up, y - low); }
  const out = { whole: !b.gone, up, wear: s.body('sand-1')?.wear ?? 0, resting: !b.gone && (b.rb.isSleeping() || Math.abs(b.rb.linvel().y) < 0.02), events: s.drain().events };
  s.free();
  return out;
}

test('a stone that breaks on bare ground lands whole in sand', () => {
  for (const high of [0.6, 1.5, 3, 5]) {
    assert.ok(!drop('stone', high, { sand: false }).whole, `bare ground from ${high} m`);
    const soft = drop('stone', high);
    assert.ok(soft.whole && soft.resting, `sand from ${high} m`);
    assert.ok(soft.up < 0.05, `it does not bounce, but it rose ${soft.up.toFixed(2)} m`);
  }
  assert.ok(drop('block', 3).whole && !drop('block', 3, { sand: false }).whole);
});
test('it helps a tilted stone from lower down, and it has a limit', () => {
  assert.ok(drop('stone', 2.5, { roll: 40 }).whole);
  const high = drop('stone', 8);
  assert.ok(!high.whole && high.events.some((e) => /even for the sand|right through the sand/.test(`${e.observed} ${e.inferred}`)));
  assert.ok(!drop('stone', 3, { x: 1.6 }).whole, 'a stone that misses the bed gets no help');
});
test('every landing scatters some sand, a gentle one does not, and a thin bed saves less', () => {
  assert.ok(Math.abs(drop('stone', 2).wear - 1 / 12) < 1e-6);
  assert.ok(Math.abs(drop('stone', 5.5).wear - 2 / 12) < 1e-6);
  assert.equal(drop('stone', 0.32).wear, 0);
  assert.equal(drop('stone', 2, { wear: 0.5 }).wear, 0.5);
  assert.ok(Math.abs(sandDepth(1) - SAND.deep * 0.35) < 1e-9);
  assert.ok(drop('stone', 5).whole && !drop('stone', 5, { wear: 0.5 }).whole);
});
test('a stone that lands on somebody hurts them and is not broken by them', () => {
  for (const sand of [true, false]) {
    const bp = blank();
    if (sand) bp.pieces.push({ id: 'sand-1', kind: 'sand', x: 0, y: 0.15, z: 0, yaw: 0 });
    bp.pieces.push({ id: 'stone-1', kind: 'stone', x: 0, y: 3, z: 0, yaw: 0 });
    const s = new Simulation(RAPIER, bp, still), u = s.units.recruit('footman', 0, 0.6), hp = u.hp;
    steps(s, 150);
    assert.ok(u.hp < hp || u.b.gone || u.state === 'down', 'hurt as before');
    const broke = s.drain().events.filter((e) => e.type === 'fracture');
    assert.ok(!broke.some((e) => /Footman/.test(e.inferred ?? '')));
    if (sand) assert.equal(broke.length, 0);
    s.free();
  }
});
test('people walk through it, and commanders do not count it as a trap', () => {
  const walk = (puts: Put[]) => {
    const s = new Simulation(RAPIER, plan(still, puts), still), u = s.units.recruit('footman', 0, 6);
    steps(s, 480); const at = [u.x, u.z]; s.free(); return at;
  };
  const free = walk([]), sand = walk([['sand', 0, 3]]);
  assert.ok(free[1] < 3 && Math.hypot(free[0] - sand[0], free[1] - sand[1]) < 0.3, `${free} and ${sand}`);
  assert.equal(scout(plan(still, [['sand', 0, 3]]).pieces, []).traps, 0);
});
test('it is cheaper than the stone it saves, new and topped up', () => {
  const bed: Piece = { id: 'sand-1', kind: 'sand', x: 0, y: 0.15, z: 0, yaw: 0 };
  assert.ok(pieceCost(bed) < SPEC.stone.cost);
  const s = newSurvival('normal', 17); s.blueprint = plan(survivalScenario(s), [['sand', 0, 5]]);
  const sim = new Simulation(RAPIER, s.blueprint, { ...survivalScenario(s), groups: [], engines: [], repel: false });
  const over = (used: number) => { sim.body('sand-1')!.wear = used / 12; sim.traps.sand.level(sim.body('sand-1')!); return parseSurvival(JSON.parse(JSON.stringify(applyResult(s, { won: true, reason: 'The bell still stands', tick: sim.tick, events: [], survey: sim.survey() })))); };
  const one = over(1), all = over(6);
  assert.equal(repairCost(one, 'sand-1'), 1);
  assert.equal(repairCost(all, 'sand-1'), 2);
  const mended = repair(all, 'sand-1');
  assert.equal(mended.credits, all.credits - 2);
  assert.ok(!mended.blueprint.pieces.find((p) => p.kind === 'sand')!.wear);
  sim.free();
});
test('in the Long Siege it is topped up by the villagers, and stays worn through a save and a trap reset', () => {
  const { village, blueprint } = newVillage('normal', 5);
  village.next = village.grow = 999; village.known = IDEAS.map((i) => i.id); village.stock.stone = 50;
  blueprint.pieces.push({ id: 'sand-1', kind: 'sand', x: -2, y: 0.15, z: -2, yaw: 0, wear: 0.5 });
  let s = new Simulation(RAPIER, blueprint, longScenario(village));
  steps(s, 5);
  const save = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } })));
  s.free(); s = new Simulation(RAPIER, save.blueprint, longScenario(save.village));
  assert.equal(s.body('sand-1')!.wear, 0.5);
  const had = s.realm!.s.stock.stone;
  s.command({ type: 'mend', id: 'sand-1' }); steps(s, 1200);
  assert.equal(s.body('sand-1')!.wear, 0); assert.equal(s.body('sand-1')!.aux, 0);
  assert.ok(s.realm!.s.stock.stone < had && s.realm!.s.stock.stone > had - 2);
  s.free();
});
test('a raid does not refill the sand of a saved trap', () => {
  const { village, blueprint } = newVillage('normal', 888);
  village.next = 0.01; village.known = IDEAS.map((i) => i.id);
  blueprint.pieces.push({ id: 'sand-1', kind: 'sand', x: 2, y: 0.15, z: 4, yaw: 0, assembly: 'rig-1', designName: 'Drop' }, { id: 'stone-1', kind: 'stone', x: 2, y: 0.5, z: 6.5, yaw: 0, assembly: 'rig-1', designName: 'Drop' });
  const s = new Simulation(RAPIER, blueprint, longScenario(village));
  steps(s, 12); assert.ok(s.realm!.s.raidPattern?.pieces.length);
  s.body('sand-1')!.wear = 0.25;
  for (const u of [...s.units.list]) if (u.side === 'raid') s.remove(u.b);
  for (let i = 0; i < 3000 && s.realm!.s.raidPattern; i++) { s.step(); for (const u of [...s.units.list]) if (u.side === 'raid' && !u.b.gone) s.remove(u.b); }
  assert.ok(!s.realm!.s.raidPattern);
  assert.equal(s.body('sand-1')!.wear, 0.25);
  assert.equal(s.body('stone-1')!.gone, false);
  s.free();
});
test('a design with sand in it can be saved and opened again', () => {
  const bp = blank();
  bp.pieces.push({ id: 'sand-1', kind: 'sand', x: 0, y: 0.15, z: 0, yaw: 90 }, { id: 'stone-1', kind: 'stone', x: 0, y: 2, z: 0, yaw: 0 }, { id: 'post-1', kind: 'post', x: 1.6, y: 1.2, z: 0, yaw: 0 });
  bp.fastenings.push({ id: 'line-1', a: 'post-1', b: 'stone-1', kind: 'rope', cable: { a: [0, 1, 0], b: [0, 0.25, 0] } } as Blueprint['fastenings'][number]);
  const saved = designPlan(bp, 'Drop'), again = openDesign(saved);
  assert.ok(validTrapPlan(saved) && typeof again !== 'string');
  assert.equal(cost(again as Blueprint), cost(bp));
});
