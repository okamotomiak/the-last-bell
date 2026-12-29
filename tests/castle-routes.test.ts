// The largest raiders at castles: a Dornak and a golem get in, up the stairs and under the gate arch, instead of giving up in the field.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER, Simulation } from './people.lab.ts';
import { SIEGE0, siegeScenario, type Siege } from '../src/game/siege.ts';
import { WALL, ghosts, place, spotFor, type Brush } from '../src/game/editing.ts';
import { STOREY, type Storey } from '../src/sim/storeys.ts';
import type { Blueprint, Fighter, Scenario, V3 } from '../src/sim/model.ts';

const siege = (type: Fighter, o: Partial<Siege>): Scenario => ({ ...siegeScenario({ ...SIEGE0, bell: true, duration: 160, engines: [], ...o }), groups: [{ type, count: 1, t: 0 }] });
const bare = (s: Scenario): Blueprint => ({ version: 2, scenario: s.id, scenarioVersion: s.version, seed: 1, pieces: [], fastenings: [], units: [], rubble: [] });
/** Plays until something is true, or time runs out. */
const until = (bp: Blueprint, s: Scenario, secs: number, done: (sim: Simulation) => boolean) => {
  const sim = new Simulation(RAPIER, bp, s);
  try { while (!sim.ended && sim.tick < secs * 60) { sim.step(); sim.drain(); if (done(sim)) return true; } return done(sim); } finally { sim.free(); }
};
const big = (sim: Simulation, type: Fighter) => sim.units.list.find(u => u.type === type);
/** It has knelt, and behind the line z. */
const landed = (z: number) => (sim: Simulation) => { const u = big(sim, 'dornak'); return !!u && u.deed?.kind === 'kneel' && u.z < z; };

for (const location of ['narrows', 'lantern', 'frost'] as const) test(`a Dornak lets its riders down inside the walls: ${location}`, () => {
  const s = siege('dornak', { location }); assert.ok(until({ ...s.starter, units: [] }, s, 130, landed(-0.8)));
});
for (const location of ['narrows', 'frost'] as const) test(`a golem climbs the stairs to the bell: ${location}`, () => {
  const s = siege('golem', { location }); assert.ok(until(s.starter, s, 130, sim => { const u = big(sim, 'golem'); return !!u && sim.units.feet(u) > s.bell[1] - 0.3; }));
});
for (const [name, of] of [['wood', { walled: true }], ['stone', { walled: true, stone: true }], ['wood on tall posts', { height: 3.6 }], ['stone on tall posts', { height: 3.6, stone: true }]] as [string, Partial<Storey>][]) test(`a Dornak breaks through a floor with battlements above its reach: ${name}`, () => {
  const s = siege('dornak', {}), storey = { ...STOREY, ...of }, fastenWith = storey.stone ? 'mortar' : 'rope', brush: Brush = { tool: 'platform', yaw: 0, roll: null, lift: 0, fastenWith, wall: { ...WALL, storey } };
  let bp = bare(s); const aim = (x: number, z: number) => ({ x, y: 0, z, n: [0, 1, 0] as V3, id: null });
  for (const [a, b] of [[-9.5, -1], [-1, 9.5]]) bp = place(ghosts(brush, spotFor(brush, aim(a, 4), bp, s), spotFor(brush, aim(b, 1), bp, s), bp, s), s, fastenWith)(bp);
  assert.ok(until(bp, s, 160, landed(1)));
});
