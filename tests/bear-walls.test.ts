// Zombie bears get over real castle walls and are never left hanging there. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { readSiege, siegeScenario, type Location } from '../src/game/siege.ts';
import { Simulation } from '../src/sim/sim.ts';

const siege = (location: Location, zombear: number, seed: number) => {
  const base = readSiege({}), none = Object.fromEntries(Object.keys(base.people).map(k => [k, 0])) as typeof base.people;
  const s = siegeScenario({ ...base, location, people: { ...none, zombear }, engines: [], waves: 1, duration: 100 });
  return { s, sim: new Simulation(RAPIER, { ...s.starter, seed }, s) };
};
const bears = (sim: Simulation) => sim.units.list.filter(u => u.type === 'zombear' && u.hp > 0);
for (const [place, count, seed] of [['frost', 6, 1], ['narrows', 6, 1], ['lantern', 12, 2]] as [Location, number, number][])
  test(`${place}: ${count} bears all get past the wall, and none stays in one place`, () => {
    const { s, sim } = siege(place, count, seed), last = new Map<string, number[]>(), still = new Map<string, number>();
    for (let t = 0; t < 75 * 60; t++) {
      sim.step(); if (t % 60) continue;
      for (const u of bears(sim)) {
        const p = last.get(u.id), busy = u.state === 'fight' || u.state === 'capture' || Math.hypot(u.x - s.bell[0], u.z - s.bell[2]) < 6;
        if (!p || busy || Math.hypot(u.x - p[0], u.z - p[1], u.y - p[2]) > .6) { last.set(u.id, [u.x, u.z, u.y]); still.set(u.id, 0); } else still.set(u.id, still.get(u.id)! + 1);
        assert.ok(still.get(u.id)! < 16, `${u.id} sat for 16 s at ${[u.x, u.y, u.z].map(v => v.toFixed(1))}, ${u.state}`);
      }
    }
    assert.ok(bears(sim).length > 0 && bears(sim).every(u => Math.hypot(u.x - s.bell[0], u.z - s.bell[2]) < 8), 'whoever lives is at the bell');
  });
test('a bear wedged between two teeth of a battlement gets out, though the foot of its next wall is within arm\'s reach', () => {
  const { sim } = siege('frost', 1, 1); try {
    while (!bears(sim).length) sim.step(); const u = bears(sim)[0], at = [-15.7, -1.85];
    // nobody left to hunt: its way goes up the high wall just behind the teeth
    for (const o of sim.units.list) if (o.side === 'home') sim.units.hurt(o, 99, u.id, 'Mauled', 'cut');
    u.climb = null; u.route = undefined; u.path = []; u.mem.scan = 0; u.b.rb.setTranslation({ x: at[0], y: 4.93 + u.hh + u.r, z: at[1] }, true); u.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
    let t = 0; do { sim.step(); t++; } while (t < 14 * 60 && Math.hypot(u.x - at[0], u.z - at[1]) < 1.5);
    assert.ok(t < 14 * 60, `still there after 14 s, ${u.state}: ${u.reason}`); assert.ok(u.hp > 0);
  } finally { sim.free(); }
});
