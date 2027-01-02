// The hill at Highmeadow Hold: soldiers, riders, raiders, rams and siege towers all get up it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, Simulation } from './people.lab.ts';
import { FORTS } from '../src/sim/challenges/castles.ts';
import { SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { HZ } from '../src/sim/tune.ts';
import { bays, bottom } from '../src/sim/masonry.ts';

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

/** A raid of these at the shut gate, with nobody to stop it, for so many seconds or until `done`. */
function raid(location: keyof typeof FORTS, type: 'axeman' | 'troll' | 'sapper', count: number, seconds: number, done: (s: Simulation) => boolean) {
  const at = FORTS[location], s = new Simulation(RAPIER, { ...at.starter, units: [] }, { ...at, groups: [{ t: 0, type, count }], engines: [], duration: seconds + 10 });
  try { for (let k = 0; k < seconds * HZ; k++) { s.step(); if (k % 30 === 0) { s.drain(); if (done(s)) return true; } } return false; } finally { s.free(); }
}
for (const type of ['axeman', 'troll'] as const) test(`the gate on the hill keeps no ${type} waiting: they break it and go in`, () => {
  assert.ok(raid('hilltop', type, 4, 75, s => s.units.list.some(u => u.side === 'raid' && s.units.war.reach(u))));
});
test('sappers dig under the walls on the hill as they do on flat ground', () => {
  assert.ok(raid('hilltop', 'sapper', 2, 80, s => s.units.saps.list.some(h => h.fell !== undefined && /^masonry/.test(h.what))));
});
test('a gate arch is as high on the hill as on flat ground', () => {
  const under = (id: keyof typeof FORTS) => { const b = bays(FORTS[id]).find(k => k.kind === 'arch')!, t = FORTS[id].scenery!.find(k => k.as === 'arch')!; return bottom(b.boxes[0]) - bottom(t); };
  assert.ok(Math.abs(under('hilltop') - under('frost')) < .01);
});
