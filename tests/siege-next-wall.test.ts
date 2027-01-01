// A wall behind the wall: what rams, siege towers and the Dornak do about it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER, D, yard, posts, stones, Simulation } from './people.lab.ts';
import { shoulders } from '../src/sim/layout.ts';
import type { EngineSpec } from '../src/sim/model.ts';

const told = (s: Simulation) => s.units.list.map(u => `${u.id} ${u.state} ${u.reason} ${u.x.toFixed(1)},${u.z.toFixed(1)}`).join('\n');
const stage = (walls: ReturnType<typeof stones>, engines: EngineSpec[] = [], bond: 'mortar' | 'iron' = 'mortar') => new Simulation(RAPIER, D('timber', walls, bond), yard([], { terrain: shoulders(3.45, 5, -8, 3.5), duration: 400, engines }));
/** Runs until somebody of theirs is past z. */
const past = (s: Simulation, z: number, seconds: number) => { const end = s.tick + seconds * 60; while (s.tick < end && !s.ended) { s.step(); if (s.units.list.some(u => u.side === 'raid' && !u.b.gone && u.z < z)) return s.tick / 60; } assert.fail(`nobody past ${z} after ${seconds} s\n${told(s)}`); };

test('a ram rolls through its own hole and opens the wall behind it too', () => {
  const s = stage([...posts(3), ...posts(-1)], [{ id: 'ram-1', type: 'ram', x: 0, z: 9 }], 'iron'), nose = () => s.pos(s.engines.find('ram-1')!.b)[2] - 1.7;
  past(s, -2, 240); assert.ok(nose() < 2.5, `its nose is at ${nose()}`);
  assert.ok(!s.bodies.some(b => !b.gone && !b.shifted && b.id.startsWith('post-') && Math.abs(s.pos(b)[2] - 3) < .3 && Math.abs(s.pos(b)[0] - s.pos(s.engines.find('ram-1')!.b)[0]) < .7), 'it went through a post');
});
test('a tower\'s crew climb over and cut through the timber behind, and the first wall stays whole', () => {
  const s = stage([...stones(5, 3), ...posts(-2)], [{ id: 'tower-1', type: 'tower', x: 0, z: 8 }], 'iron'), first = () => s.bodies.filter(b => !b.gone && !b.shifted && b.id.startsWith('stone-')).length, n = first();
  const at = past(s, -2.8, 150); console.log(`# through the timber at ${at.toFixed(0)} s`); assert.equal(first(), n);
});
test('a tower\'s crew bring down a low stone wall behind the first, but it holds them a good while', () => {
  const s = stage([...stones(5, 3), ...stones(3, -2)], [{ id: 'tower-1', type: 'tower', x: 0, z: 7 }]); const at = past(s, -2.8, 200); assert.ok(at > 45, `through at ${at.toFixed(0)} s`);
});
test('before they have been over a wall a crew has nothing against stone', () => {
  const s = stage(stones(4, 3)), worn = () => s.bodies.filter(b => b.id.startsWith('stone-')).reduce((n, b) => n + (b.gone ? 1 : b.wear), 0); for (let i = 0; i < 95; i++) s.step(); const was = worn(); for (let i = 0; i < 3; i++) s.units.recruit('crew', i - 1, 8); for (let i = 0; i < 40 * 60; i++) s.step();
  assert.equal(worn(), was); assert.ok(s.units.list.every(u => u.mem.job !== 'chop'), told(s));
});
test('the Dornak rams one wall after another until its riders can get down at the bell', () => {
  const s = stage([...stones(4, 3), ...stones(4, 0)]); for (let i = 0; i < 95; i++) s.step(); const u = s.units.recruit('dornak', 0, 10), end = s.tick + 120 * 60;
  while (s.tick < end && !s.ended && u.deed?.kind !== 'kneel') s.step(); assert.equal(u.deed?.kind, 'kneel', told(s)); assert.ok(u.z < -1, `it knelt at ${u.z.toFixed(1)}`);
});
