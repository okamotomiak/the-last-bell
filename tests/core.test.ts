// The physical parts added for the full game. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER, run } from './lab.ts';
import { D, row } from './designs.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { KINDS, archPieces, autoFasten, parseBlueprint, placementError, restY, type Blueprint, type Piece, type Scenario } from '../src/sim/model.ts';
import { Simulation, isPiece } from '../src/sim/sim.ts';

const box = SCENARIOS.sandbox, open: Scenario = { ...box, impacts: [], groups: [], duration: 8, allowed: KINDS };
const moved = (sim: Simulation, id: string) => { const b = sim.body(id); return b ? Math.hypot(...sim.pos(b).map((x, i) => x - b.home[i])) : 99; };
const design = (pieces: Piece[], kind: 'rope' | 'mortar' = 'rope'): Blueprint => ({ ...D('sandbox', []), pieces, fastenings: autoFasten(pieces.map(p => p.id), pieces, [], open.terrain, kind) });
const legal = (pieces: Piece[], s = open) => pieces.forEach(p => assert.equal(placementError(p, pieces, s), null, p.id));

test('arch: seven stones carry a wall, and fall when the middle one goes', () => {
  const arch = archPieces(0, 0, 0, 0, 1), jamb: Piece[] = [-1, 1].flatMap(s => [0, 1, 2].map((j): Piece => ({ id: `stone-${s < 0 ? j + 1 : j + 4}`, kind: 'stone', x: s * 2.28, y: 0.25 + j * 0.5, z: 0, yaw: 0 })));
  legal([...arch, ...jamb]); const bp = design([...arch, ...jamb]); assert.equal(bp.fastenings.length, 8, 'six joints and two feet');
  const still = run(bp, open); for (const p of arch) assert.ok(moved(still.sim, p.id) < 0.06, `${p.id} moved ${moved(still.sim, p.id)}`);
  const shot = run(bp, { ...open, impacts: [{ t: 1.5, from: [0, 3, 12], target: [0, 1.5, 0], mass: 300, flight: 0.8 }] }); assert.ok(arch.filter(p => moved(shot.sim, p.id) > 0.5).length >= 3, 'loses its shape');
});
test('mortar: holds a wall together better than dry stone, and cracks under a hard blow', () => {
  const puts = [...row('stone', 5, -2, 0.92, 0), ...row('stone', 4, -1.54, 0.92, 0), ...row('stone', 5, -2, 0.92, 0)], dry = D('sandbox', puts), wet = { ...dry, fastenings: autoFasten(dry.pieces.map(p => p.id), dry.pieces, [], [], 'mortar') };
  const hit = (bp: Blueprint, m: number) => { const r = run(bp, { ...open, impacts: [{ t: 1.5, from: [0, 2, 10], target: [0, 1.2, 0], mass: m, flight: 0.7 }] }); return { gone: bp.pieces.filter(p => moved(r.sim, p.id) > 0.3).length, cracks: r.events.filter(e => e.type === 'release').length }; };
  assert.ok(hit(wet, 60).gone < hit(dry, 60).gone, 'mortar helps'); assert.ok(hit(wet, 320).cracks > 0, 'mortar cracks');
});
test('brace: a propped post survives a push that fells a bare one', () => {
  const post: Piece = { id: 'post-1', kind: 'post', x: 0, y: 1.2, z: 0, yaw: 0 }, brace: Piece = { id: 'brace-1', kind: 'brace', x: 0, y: 0, z: -1.19, yaw: -90, roll: 45 }; brace.y = restY(brace, [post], []);
  legal([post, brace]); const bp = design([post, brace]); assert.ok(bp.fastenings.some(f => (f.a === 'brace-1') !== (f.b === 'brace-1') && f.b !== 'ground'), 'brace ties to the post'); assert.equal(bp.fastenings.length, 3);
  const s: Scenario = { ...open, impacts: [{ t: 1.5, from: [0, 2.6, 9], target: [0, 2.1, 0], mass: 75, flight: 0.6 }] };
  assert.ok(moved(run(design([post]), s).sim, 'post-1') > moved(run(bp, s).sim, 'post-1'));
});
test('gate: shut blocks the way, opens on order, breaks under boulders', () => {
  const s = { ...SCENARIOS.timber, impacts: [], groups: [{ t: 0, count: 3 }], allowed: KINDS, duration: 25 }, wall = row('post', 9, -3.1, 0.775, -2.4).filter((_, i) => i < 3 || i > 5), bp = D('timber', wall), gate: Piece = { id: 'gate-1', kind: 'gate', x: 0, y: 1.1, z: -2.4, yaw: 0 };
  bp.pieces.push(gate); legal(bp.pieces, s); assert.equal(run(bp, s).result!.won, true, 'shut gate holds');
  assert.equal(run(bp, s, { script: [{ tick: 300, cmd: { type: 'gate', id: 'gate-1', open: true } }] }).result!.won, false, 'open gate lets them in');
  const hit = run(bp, { ...s, impacts: [1, 2, 3, 4, 5, 6].map(t => ({ t: t * 2, from: [0, 3, 16] as [number, number, number], target: [0, 1.2, -2.4] as [number, number, number], mass: 260, flight: 1 })) }); assert.ok(hit.events.some(e => e.id === 'gate-1' && e.type === 'split'));
});
test('moat: keeps raiders out, a lowered drawbridge lets them across, wood floats and stone sinks', () => {
  const s: Scenario = { ...SCENARIOS.timber, impacts: [], groups: [{ t: 0, count: 3 }], allowed: KINDS, duration: 25, build: { x0: -10, x1: 10, z0: -4.3, z1: 4 }, moats: [{ x0: -10, x1: 10, z0: 0, z1: 2.6 }] };
  const bp = D('timber', []); bp.pieces.push({ id: 'bridge-1', kind: 'bridge', x: 0, y: 0.1, z: 1.3, yaw: 0 }); legal(bp.pieces, s);
  const up = run(bp, s); assert.equal(up.result!.won, true); assert.ok(!up.events.some(e => e.type === 'splash'), 'nobody walks into the water');
  assert.equal(run(bp, s, { script: [{ tick: 200, cmd: { type: 'gate', id: null, open: true } }] }).result!.won, false);
  const sim = new Simulation(RAPIER, D('timber', []), s), log = sim.make('post-9', null, 'log', [0.2, 2.4, 0.2], [3, 0.5, 1.3], [0, 0, Math.SQRT1_2, Math.SQRT1_2], false), rock = sim.make('stone-9', null, 'stone', [0.9, 0.5, 0.5], [-3, 0.5, 1.3], [0, 0, 0, 1], false); for (let i = 0; i < 400; i++) sim.step();
  assert.ok(Math.abs(sim.pos(log)[1] + 0.35) < 0.3, `log at ${sim.pos(log)[1]}`); assert.ok(sim.pos(rock)[1] < -1.1);
});
test('carry over: what survives a siege starts the next one exactly where it lay', () => {
  const a = run(SCENARIOS.bell.starter, SCENARIOS.bell), left = a.sim.survey(); assert.ok(left.pieces.length && left.rubble.length);
  const b = new Simulation(RAPIER, { ...SCENARIOS.bell.starter, ...left }, { ...SCENARIOS.bell, impacts: [], groups: [] }); for (let i = 0; i < 180; i++) b.step();
  let worst = 0; for (const x of b.bodies) if (isPiece(x) && !x.gone) worst = Math.max(worst, Math.hypot(...b.pos(x).map((v, i) => v - x.home[i]))); assert.ok(worst < 0.35, `settled ${worst}`);
});
test('old version 1 designs still load', () => {
  const old = JSON.parse(JSON.stringify(SCENARIOS.bell.starter)); old.version = 1; delete old.units; delete old.rubble; const b = parseBlueprint(old, SCENARIOS); assert.equal(b.version, 2); assert.deepEqual(b.units, []);
});
