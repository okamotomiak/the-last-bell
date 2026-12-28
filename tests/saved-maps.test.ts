import assert from 'node:assert/strict';
import { test } from 'node:test';
import { useGame } from '../src/game/store.ts';
import { bareSiege, headcount, readSiege, SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { runError } from '../src/sim/model.ts';
import { Simulation } from '../src/sim/sim.ts';
import { HZ, SETTLE } from '../src/sim/tune.ts';
import { RAPIER } from './lab.ts';

const G = () => useGame.getState();
/** A sandbox with a castle in it, an army outside, a moat and rain. */
const yard = (sid = 'sandbox', location?: 'narrows') => {
  const siege = readSiege({ ...SIEGE0, location, people: { knight: 3, orc: 4 }, moat: true, waves: 2, stones: { count: 2, mass: 180, first: 4, gap: 5, aim: 0, height: .8, speed: 15 }, weather: { rain: .5, wind: [3, 0], sky: 'day' } });
  const post = { id: 'post-1', kind: 'post' as const, x: 1, y: 1.2, z: 0, yaw: 0, pitch: 0, roll: 0 }, start = siegeScenario(siege).starter;
  const bp = location ? start : { ...start, pieces: [post], fastenings: [], units: [{ id: 'guard-1', kind: 'guard' as const, x: -2, y: 0, z: 0, yaw: 0 }] };
  useGame.setState({ sid, siege, bp, phase: 'build', screen: 'play', ground: null, past: [], future: [], drafts: [] }); return { siege, bp };
};

for (const sid of ['sandbox', 'simulator']) test(`clearing the ${sid} leaves nothing on the map, and one undo brings it all back`, () => {
  const was = yard(sid); G().clearMap();
  assert.deepEqual([G().bp.pieces, G().bp.units, G().bp.fastenings, G().bp.rubble], [[], [], [], []]);
  assert.equal(headcount(G().siege), 0); assert.equal(G().siege.stones, null);
  const s = siegeScenario(G().siege); assert.deepEqual([s.groups, s.engines, s.impacts, s.terrain, s.moats], [[], [], [], [], []]);
  assert.deepEqual([G().siege.weather, G().siege.waves], [was.siege.weather, 2], 'weather and waves are settings, not things on the map');
  G().undo(); assert.deepEqual(G().bp, was.bp); assert.deepEqual(G().siege, was.siege);
  G().redo(); assert.equal(G().bp.pieces.length, 0);
});

test('an emptied map is still empty when it is read back, and can be built on', () => {
  yard(); G().clearMap(); assert.deepEqual(readSiege(JSON.parse(JSON.stringify(G().siege))), G().siege); assert.deepEqual(bareSiege(G().siege), G().siege);
  assert.equal(runError(G().bp, siegeScenario(G().siege)), null);
});

test('at a fortress the bought castle goes and the place stays', () => {
  yard('sandbox', 'narrows'); assert.ok(G().bp.pieces.length); G().clearMap();
  assert.equal(G().bp.pieces.length + G().bp.units.length, 0); assert.equal(G().siege.location, 'narrows'); assert.ok(siegeScenario(G().siege).terrain.length);
});

test('nothing outside the sandbox can be cleared this way', () => {
  const { bp } = yard('timber'); G().clearMap(); assert.equal(G().bp, bp);
  yard(); useGame.setState({ phase: 'run' }); const b = G().bp; G().clearMap(); assert.equal(G().bp, b); useGame.setState({ phase: 'build' });
});

test('a map saved by name comes back whole after the yard was cleared', () => {
  const was = yard(); G().keepDraft(0, '  River fort '); G().clearMap(); G().keepDraft(1, '');
  assert.deepEqual(G().drafts.map(d => d.name), ['River fort', 'Map 2']);
  G().openDraft(0); assert.deepEqual(G().bp.pieces.map(p => p.id), ['post-1']); assert.deepEqual(G().bp.units, was.bp.units); assert.deepEqual(G().siege, was.siege);
  G().openDraft(1); assert.equal(G().bp.pieces.length + headcount(G().siege), 0, 'an empty map can be saved too');
  G().undo(); assert.equal(G().bp.pieces.length, 1);
});

test('a saved map brings its own place with it', () => {
  const was = yard('sandbox', 'narrows'); G().keepDraft(0, 'Pass'); const saved = JSON.parse(JSON.stringify(G().drafts)); yard(); useGame.setState({ drafts: saved });
  G().openDraft(0); assert.equal(G().siege.location, 'narrows'); assert.equal(G().bp.pieces.length, was.bp.pieces.length); assert.equal(G().bp.units.length, was.bp.units.length);
});

test('a siege on an empty map starts and runs without trouble', t => {
  yard(); G().clearMap(); const sim = new Simulation(RAPIER, G().bp, siegeScenario(G().siege)); t.after(() => sim.free());
  for (let i = 0; i < SETTLE + HZ * 3; i++) sim.step(); assert.equal(sim.units.list.length, 0);
});
