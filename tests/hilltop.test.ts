// The hill at Highcrag Hold: soldiers and riders get up it, raiders reach the wall, and engines that cannot climb stay away.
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
    run(s, 2); s.command({ type: 'move', ids: [units[0].id], x: 8, y: 3, z: 1.6 }); run(s, 40);
    const u = s.units.home[0]; assert.ok(s.units.feet(u) > 2.9 && Math.hypot(u.x - 8, u.z - 1.6) < 1.5, `${u.x.toFixed(1)} ${s.units.feet(u).toFixed(1)} ${u.z.toFixed(1)}`);
  } finally { s.free(); }
});

test('raiders climb to the wall, and no ram or tower is left waiting below', () => {
  const x = { ...SIEGE0, people: { ...SIEGE0.people, footman: 20 }, location: 'hilltop' as const, engines: [{ type: 'ram' as const, at: 0 as const }, { type: 'tower' as const, at: -1 as const }, { type: 'catapult' as const, at: 1 as const }] };
  const siege = siegeScenario(x); assert.deepEqual(siege.engines!.map(e => e.type), ['catapult']);
  const s = new Simulation(RAPIER, { ...siege.starter, units: [] }, siege);
  try { run(s, 45); assert.ok(s.units.list.some(u => u.side === 'raid' && u.hp > 0 && s.units.feet(u) > 2.4 && u.z < 3)); } finally { s.free(); }
});
