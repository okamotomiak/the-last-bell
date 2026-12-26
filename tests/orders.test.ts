// Moving soldiers, and stairs. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../src/sim/sim.ts';
import { SPEC, placementError, surfaceAt, type Piece, type Unit, type UnitKind } from '../src/sim/model.ts';
import { HZ, type Command } from '../src/sim/tune.ts';
import { longScenario, newVillage, readLong } from '../src/sim/village.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { spotFor } from '../src/game/editing.ts';
import { layout } from './yards.ts';

await RAPIER.init();
const run = (s: Simulation, secs: number) => { for (let i = 0; i < secs * HZ; i++) s.step(); };
const unit = (id: string, x: number, z: number, y = 0): Unit => ({ id, kind: id.split('-')[0] as UnitKind, x, y, z, yaw: 0 });
const said = (s: Simulation) => s.drains().flatMap(o => o.events).filter(e => e.type === 'noway' || e.type === 'moved').map(e => e.observed);
/** A deck 2.5 by 1.8 m on posts, with a way to walk under it. */
const DECK = layout('long', 1, 5, [['post', -1, 3], ['post', 1, 3], ['post', -1, 3.92], ['post', 1, 3.92], ['plank', 0, 3], ['plank', 0, 3.92]], []);
const STAIRS: Piece = { id: 'stairs-1', kind: 'stairs', x: 0, y: 1.2, z: 1.34, yaw: 0 }, TOP = 2.54;
const yard = (pieces: Piece[], units: Unit[], script?: { tick: number; cmd: Command }[]) => { const n = newVillage('normal', 5); n.blueprint.pieces.push(...DECK.pieces, ...pieces); n.blueprint.fastenings.push(...DECK.fastenings); n.blueprint.units.push(...units); return new Simulation(RAPIER, n.blueprint, longScenario(n.village), { script }); };
const at = (s: Simulation, id: string) => { const u = s.units.find(id)!; return [u.x, s.units.feet(u), u.z]; };
const near = (a: number[], b: number[], d: number) => Math.hypot(a[0] - b[0], a[2] - b[2]) < d && Math.abs(a[1] - b[1]) < 0.3;

test('a soldier climbs the stairs to a deck, shoots from it, and comes down when called', () => {
  const s = yard([STAIRS], [unit('archer-1', 3, -2)]); run(s, 0.5); s.command({ type: 'move', ids: ['archer-1'], x: 0, y: TOP, z: 3.4 }); assert.match(said(s)[0], /Archer 01 to a new post/);
  run(s, 10); assert.ok(near(at(s, 'archer-1'), [0, TOP, 3.4], 0.6), `${at(s, 'archer-1')}`); const f = s.units.recruit('footman', 0, 14); run(s, 6); assert.ok(s.units.find('archer-1')!.state === 'shoot' || f.wounds.length); s.units.hurt(f, 99, 'archer-1', 'Shot');
  s.command({ type: 'stance', stance: 'back' }); run(s, 9); assert.ok(near(at(s, 'archer-1'), [0, 0, -7], 2), `${at(s, 'archer-1')}`);
  // an order to move takes them off the bell again, and they walk under the deck
  s.command({ type: 'move', ids: ['archer-1'], x: 0, y: 0, z: 3.45 }); run(s, 9); assert.ok(near(at(s, 'archer-1'), [0, 0, 3.45], 0.6), `${at(s, 'archer-1')}`); s.free();
});
test('without stairs there is no way up', () => { const s = yard([], [unit('archer-1', 3, -2)]); run(s, 0.5); s.command({ type: 'move', ids: ['archer-1'], x: 0, y: TOP, z: 3.4 }); assert.match(said(s)[0], /No way up. Build stairs/); run(s, 3); assert.ok(near(at(s, 'archer-1'), [3, 0, -2], 0.5)); s.free(); });
test('soldiers on a deck of their own can still change places on it', () => { const s = yard([], [unit('archer-1', -0.9, 3, TOP)]); run(s, 0.5); s.command({ type: 'move', ids: ['archer-1'], x: 0.9, y: TOP, z: 3.9 }); run(s, 4); assert.ok(near(at(s, 'archer-1'), [0.9, TOP, 3.9], 0.5), `${at(s, 'archer-1')}`); s.free(); });
test('a group spreads out, villagers stay at work, and the new posts are saved', () => {
  const s = yard([STAIRS], [1, 2, 3, 4].map(i => unit(`archer-${i}`, 3 + i, -2))), v = s.realm!.villagers[0]; run(s, 0.5); s.command({ type: 'move', ids: ['archer-1', 'archer-2', 'archer-3', 'archer-4', v.id], x: -4, y: 0, z: 2 }); run(s, 9); const p = [1, 2, 3, 4].map(i => at(s, `archer-${i}`));
  for (const [i, a] of p.entries()) { assert.ok(near(a, [-4, 0, 2], 2), `${a}`); for (const b of p.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.45, `${a} ${b}`); } assert.ok(!v.mem.moved);
  const r = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } }))); assert.ok(Math.hypot(r.blueprint.units.find(u => u.id === 'archer-1')!.x + 4, r.blueprint.units.find(u => u.id === 'archer-1')!.z - 2) < 2); assert.ok(r.blueprint.pieces.some(q => q.id === 'stairs-1')); s.free();
});
test('a guard leaves an engine when moved and works the one at the new post', () => {
  const b = (id: string, x: number): Piece => ({ id, kind: 'ballista', x, y: 0.45, z: 8, yaw: 0 }), s = yard([b('ballista-1', -3), b('ballista-2', 3)], [unit('guard-9', -3, 6.6)]); run(s, 4); assert.equal(s.units.find('guard-9')!.engine, 'ballista-1');
  s.command({ type: 'move', ids: ['guard-9'], x: 3, y: 0, z: 6.6 }); run(s, 14); assert.equal(s.units.find('guard-9')!.engine, 'ballista-2'); s.free();
});
test('raiders use stairs too', () => {
  const wall: Piece[] = []; for (let x = -17.3; x < 18; x += 1.41) for (const y of [0.35, 1.06]) wall.push({ id: `block-${wall.length + 1}`, kind: 'block', x, y, z: -1, yaw: 0 });
  const go = (stairs: Piece[]) => { const n = newVillage('normal', 5); n.blueprint.pieces.push(...wall, ...stairs); n.blueprint.units = []; const s = new Simulation(RAPIER, n.blueprint, longScenario(n.village)); run(s, 1); const u = s.units.recruit('footman', 0, 8); run(s, 0.5); const open = s.units.war.reach(u); if (open) for (let i = 0; i < 25 && u.z > -2.5; i++) run(s, 1); const z = u.z; s.free(); return [open, z] as const; };
  const st = (id: string, z: number, yaw: number): Piece => ({ id, kind: 'steps', x: 0.5, y: 0.6, z, yaw }); assert.equal(go([])[0], false); const [open, z] = go([st('steps-1', 0.0, 180), st('steps-2', -2.0, 0)]); assert.ok(open); assert.ok(z < -2, `${z}`);
});
test('the Long Siege, Survival and the Sandbox take orders to move, a challenge does not', () => {
  const v = newSurvival('normal', 5), b = { ...v.blueprint, units: [unit('archer-1', 2, 0)] }, sc = survivalScenario({ ...v, blueprint: b }), go = (id: string) => { const s = new Simulation(RAPIER, b, { ...sc, id }); run(s, 0.2); s.command({ type: 'move', ids: ['archer-1'], x: -3, y: 0, z: 0 }); run(s, 4); const x = s.units.find('archer-1')!.x, u = s.survey().units[0].x; s.free(); return [x, u]; };
  const [x, u] = go('survival'); assert.ok(x < -2 && u < -2, `${x} ${u}`); assert.ok(go('sandbox')[0] < -2); assert.ok(go('timber')[0] > 1);
});
test('replaying recorded orders gives the same fight', () => {
  const units = [unit('archer-1', 3, -2), unit('guard-2', 4, -2)], s = yard([STAIRS], units); run(s, 1); s.command({ type: 'move', ids: ['archer-1', 'guard-2'], x: 0, y: TOP, z: 3.4 }); run(s, 6); const script = s.drains().flatMap(o => o.commands); assert.equal(script.length, 1);
  const t = yard([STAIRS], units, script); run(t, 7); for (const u of units) assert.deepEqual(at(t, u.id), at(s, u.id)); s.free(); t.free();
});
test('stairs find the edge of a deck, stand on the ground and have steps', () => {
  const sc = longScenario(newVillage('normal', 5).village), spot = spotFor({ tool: 'stairs', yaw: 0, roll: null, lift: 0, fastenWith: 'rope' }, { x: 0, y: TOP, z: 2.7, n: [0, 1, 0], id: 'plank-1' }, DECK, sc);
  assert.ok(Math.abs(spot.z - 1.34) < 0.05 && Math.abs(spot.x) < 0.1 && spot.yaw === 0, JSON.stringify(spot)); assert.equal(placementError(STAIRS, DECK.pieces, sc), null); assert.match(placementError({ ...STAIRS, y: TOP + 1.2, z: 3.4 }, DECK.pieces, sc)!, /ground/);
  assert.ok(Math.abs(surfaceAt(0, 0.3, [STAIRS], []) - 0.4) < 0.01); assert.ok(Math.abs(surfaceAt(0, 2.4, [STAIRS], []) - SPEC.stairs.size[1]) < 0.01);
});
test('in the Sandbox raiders who fight for the castle take orders too, a zombie bear among them', () => {
  const sc = { ...SCENARIOS.sandbox, groups: [], engines: [], impacts: [] };
  for (const kind of ['guard', 'orcbow', 'troll', 'warg', 'zombear'] as UnitKind[]) {
    const s = new Simulation(RAPIER, { ...sc.starter, pieces: [], fastenings: [], units: [unit(`${kind}-1`, 5, -2)] }, sc); run(s, 0.5); s.command({ type: 'move', ids: [`${kind}-1`], x: -3, y: 0, z: 2 }); run(s, 11);
    const at = s.units.find(`${kind}-1`)!; assert.ok(Math.hypot(at.x + 3, at.z - 2) < 1, `${kind} stands at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`); s.free();
  }
});
