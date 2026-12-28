// The hill at Highmeadow Hold: soldiers, riders, raiders, rams and siege towers all get up it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, Simulation } from './people.lab.ts';
import { FORTS } from '../src/sim/challenges/castles.ts';
import { SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { HZ } from '../src/sim/tune.ts';

const sc = FORTS.hilltop;
const run = (s: Simulation, seconds: number) => { for (let k = 0; k < seconds * HZ; k++) { s.step(); if (k % HZ === 0) s.drain(); } };

for (const kind of ['guard', 'knight'] as const) test(`a ${kind} walks up the hill`, () => {
  const units = [{ id: `${kind}-1`, kind, x: 0, y: 0, z: 15, yaw: 180 }];
  const s = new Simulation(RAPIER, { ...sc.starter, units }, { ...sc, groups: [], engines: [], march: true });
  try {
    run(s, 2); s.command({ type: 'move', ids: [units[0].id], x: 8, y: 3, z: 2 }); run(s, 40);
    const u = s.units.home[0]; assert.ok(s.units.feet(u) > 2.9 && Math.hypot(u.x - 8, u.z - 2) < 1.5, `${u.x.toFixed(1)} ${s.units.feet(u).toFixed(1)} ${u.z.toFixed(1)}`);
  } finally { s.free(); }
});

test('raiders climb to the wall, and the ram and the tower roll up after them', () => {
  const x = { ...SIEGE0, people: { ...SIEGE0.people, footman: 12 }, location: 'hilltop' as const, engines: [{ type: 'ram' as const, at: 0 as const }, { type: 'tower' as const, at: -1 as const }] };
  const siege = siegeScenario(x), s = new Simulation(RAPIER, { ...siege.starter, units: [] }, siege), done = new Set<string>(); let up = false;
  try {
    for (let k = 0; k < 110 * HZ && !(done.has('chop') && done.has('docked') && up); k++) { s.step(); if (k % HZ === 0) { for (const e of s.drain().events) if (/^(ram|tower)/.test(e.id)) done.add(e.type); up ||= s.units.list.some(u => u.side === 'raid' && u.hp > 0 && s.units.feet(u) > 2.4 && u.z < 3); } }
    assert.ok(up, 'on top'); assert.ok(done.has('chop'), 'the ram struck'); assert.ok(done.has('docked'), 'the tower docked');
  } finally { s.free(); }
});
