import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { plan } from '../src/sim/layout.ts';
import { Simulation } from '../src/sim/sim.ts';

const yard = siegeScenario({ ...SIEGE0, people: { ...SIEGE0.people, footman: 3 }, bell: true, engines: [], duration: 10 });

// Hit a raider with a given load and report how far they travel in half a second.
function hit(v: [number, number, number], mass: number) {
  const sim = new Simulation(RAPIER, plan({ ...yard, seed: 5 }, []), yard) as any;
  const up0 = () => sim.units.list.find((r: any) => r.side === 'raid' && r.state === 'seek' && !r.b.gone);
  while (!up0() && sim.tick < 600) sim.step();
  const u = up0(), a = { ...u.b.rb.translation() };
  sim.units.fling(u, v, mass); sim.units.topple(u, 'Test blow', null);
  let up = 0; for (let i = 0; i < 30; i++) { sim.step(); up = Math.max(up, u.b.rb.translation().y - a.y); }
  const b = u.b.rb.translation(); return { far: Math.hypot(b.x - a.x, b.z - a.z), up };
}

test('a heavy load swinging sideways throws a raider clear', () => {
  const { far, up } = hit([6, 0, 0], 400);
  assert.ok(far > 1.2, 'travelled ' + far.toFixed(2));
  assert.ok(up > 0.1, 'lifted ' + up.toFixed(2));
});

test('a light load or a straight drop leaves them where they fall', () => {
  assert.ok(hit([6, 0, 0], 60).far < 0.8);
  assert.ok(hit([0, -6, 0], 400).far < 0.8);
});
