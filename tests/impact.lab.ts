// Run with node --experimental-strip-types tests/impact.lab.ts. The extra
// masses isolate weight from shape. They aren't different inventory items.
import { RAPIER } from './lab.ts';
import { Simulation } from '../src/sim/sim.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { SPEC } from '../src/sim/model.ts';
import { plan } from '../src/sim/layout.ts';
import { SETTLE } from '../src/sim/tune.ts';
import { pathToFileURL } from 'node:url';

const yard = {
  ...SCENARIOS.sandbox,
  groups: [],
  engines: [],
  impacts: [],
  moats: [],
  terrain: [],
  objective: false,
  repel: false,
  duration: 12,
};
type Mode = 'deck' | 'stone' | 'rackDrop' | 'roll';

// Trigger a real rack, then isolate the front log for controlled trials.
function rackLog(s: Simulation) {
  const walker = s.units.recruit('footman', 0, -2.2);
  s.traps.before();
  walker.b.rb.setTranslation({ x: 0, y: walker.y, z: -2.6 }, true);
  s.traps.after();
  s.remove(walker.b);
  for (const suffix of ['b', 'c']) s.remove(s.body('logroll-1' + suffix)!);
  return s.body('logroll-1a')!;
}

export function measure(mode: Mode, value: number, mass?: number, offset = 0) {
  const rack = mode === 'roll' || mode === 'rackDrop';
  const s = new Simulation(RAPIER, plan(yard, rack ? [['logroll', 0, -4]] : [], null, [['guard', 0, 0]]), yard);
  try {
    for (let i = 0; i < SETTLE + 10; i++) s.step();
    const u = s.units.find('guard-1')!,
      [x, y, z] = s.pos(u.b),
      head = y + u.hh + u.r;
    const k = mode === 'stone' ? 'stone' : 'plank',
      spec = SPEC[k],
      d = spec.size;
    const obj = rack
      ? rackLog(s)
      : s.make(k + '-1', null, spec.shape, d, [x + offset, head + value + d[1] / 2, z], [0, 0, 0, 1], false, { type: k });
    if (rack) {
      const speed = mode === 'roll' ? value : 0;
      obj.rb.setTranslation({ x: x + offset, y: obj.dims[0] + (speed ? 0.005 : head + value), z: speed ? z - 1.7 : z }, true);
      obj.rb.setLinvel({ x: 0, y: 0, z: speed }, true);
      obj.rb.setAngvel({ x: speed / obj.dims[0], y: 0, z: 0 }, true);
    }
    if (mass) {
      obj.col.setMass(mass);
      obj.rb.recomputeMassPropertiesFromColliders();
    }
    const kg = Math.round(obj.rb.mass()),
      before = u.hp;
    let first = -1,
      state = u.state,
      damage = 0;
    for (let i = 0; i < 145; i++) {
      s.step();
      if (first === -1 && (u.hp < before || u.state === 'fallen' || u.state === 'down')) {
        first = s.tick;
        state = u.state;
        damage = before - u.hp;
      }
    }
    return { mode, value, kg, damage, first, state, total: before - u.hp };
  } finally {
    s.free();
  }
}

export function impactTrials() {
  const results = [];
  for (const mode of ['deck', 'stone', 'rackDrop', 'roll'] as const)
    for (const value of mode === 'roll' ? [1.5, 2.6, 5, 7, 9] : [0.5, 1, 2, 3, 4, 5])
      for (const mass of mode === 'stone' ? [undefined] : [90, undefined, 360]) results.push(measure(mode, value, mass));
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(impactTrials(), null, 2));
}
