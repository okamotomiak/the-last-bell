// Orc archers get the same help on the way in as bowmen: a place of their own to shoot from, and a shield in front of them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { UnitKind } from '../src/sim/model.ts';
import { Simulation } from '../src/sim/sim.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { RAPIER, run } from './lab.ts';
import { PLANS, shop } from './survival.lab.ts';

test('two orc archers do not walk to the same spot to shoot from', () => {
  const { bp, scenario } = JSON.parse(readFileSync(new URL('./duel-yard.json', import.meta.url), 'utf8')), seed = 3;
  const units = [-6, -3, 0, 3, 6].map((x, i) => ({ id: `archer-${i + 1}`, kind: 'archer', x, y: 0, z: -2, yaw: 0 }));
  const sim = new Simulation(RAPIER, { ...bp, seed, units }, { ...scenario, seed, groups: [{ t: 0, count: 5, type: 'orcbow' }, { t: 0, count: 4, type: 'footman' }, { t: 0, count: 3, type: 'shield' }] }, {});
  let looking = 0, shared = 0;
  for (let t = 0; t < 1500; t++) {
    sim.step(); const bows = sim.units.list.filter(u => u.type === 'orcbow' && u.goal);
    for (const u of bows) if (u.mem.job === 'stalk') { looking++; if (bows.some(o => o !== u && Math.hypot(o.goal!.x - u.goal!.x, o.goal!.z - u.goal!.z) < 1.2)) shared++; }
  }
  assert.ok(looking, 'somebody looks for a place'); assert.equal(shared, 0);
});

test('shield bearers cover orc archers before others who are as near', () => {
  let s = { ...newSurvival('normal', 37, 'fantasy'), wave: 5 }; s.credits = 2200; s = shop(s, PLANS.mixed);
  for (let i = 0; i < 20; i++) { const kind: UnitKind = i < 12 ? 'guard' : 'archer'; s.blueprint.units!.push({ id: `${kind}-${50 + i}`, kind, x: -6 + i % 13, y: 0, z: i < 12 ? -.2 : -3.6, yaw: 0 }); }
  let covering = 0, bows = 0;
  run(s.blueprint, { ...survivalScenario(s), crew: undefined }, {}, sim => {
    for (const u of sim.units.list) if (u.type === 'shield' && u.mem.job === 'screen') { covering++; if (sim.units.list.find(o => o.id === u.mem.ward)?.type === 'orcbow') bows++; }
  }, 2400);
  assert.ok(covering > 300, `${covering} ticks of cover`); assert.ok(bows / covering > .4, `${(100 * bows / covering).toFixed()}% of it for the archers`);
});
