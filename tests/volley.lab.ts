// What a volley cart is worth next to archers and crossbowmen of the same price. node --experimental-strip-types --no-warnings tests/volley.lab.ts [foe] [n]
import { RAPIER, run } from './lab.ts';
import { D } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import { KINDS, type Blueprint, type Scenario } from '../src/sim/model.ts';
const [foe = 'footman', n = '14'] = process.argv.slice(2), empty = D('sandbox', []);
const guard = (id: number, x: number, z: number, kind = 'guard') => ({ id: `${kind}-${id}`, kind, x, y: 0, z, yaw: 0 });
const sides: Record<string, Partial<Blueprint>> = {
  volley: { pieces: [{ id: 'volley-1', kind: 'volley', x: 0, y: 0.65, z: -2, yaw: 0 }] as never, units: [guard(1, 0, -3.6)] as never },
  crossbows: { units: [guard(1, 0, -3.6), ...[-1.5, 0, 1.5].map((x, i) => guard(i + 1, x, -2, 'crossbow'))] as never },
  archers: { units: [guard(1, 0, -3.6), ...[-2, -1, 0, 1, 2].map((x, i) => guard(i + 1, x, -2, 'archer'))] as never },
};
for (const [name, bp] of Object.entries(sides)) {
  const out: string[] = []; for (let seed = 1; seed <= 4; seed++) {
    const s = { ...SCENARIOS.sandbox, seed, impacts: [], duration: 60, yard: { ...SCENARIOS.sandbox.yard, z1: 27 }, entry: { x0: -5, x1: 5, z0: 20, z1: 24 }, allowed: KINDS, groups: [{ type: foe, count: +n, t: seed * .1 }] } as unknown as Scenario; let shots = 0, hit = 0; const left: number[] = [];
    const r = run({ ...empty, ...bp } as Blueprint, s, { seed } as never, sim => { if (sim.tick % 300 === 0 && sim.tick < 2500) left.push(sim.units.list.filter(u => u.side === 'raid' && u.hp > 0 && !u.b.gone).length); }, 60);
    const v = r.events.filter(e => e.type === 'fired' && /^volley/.test(e.id)); shots = v.length; hit = r.events.filter(e => /volley/.test(e.other ?? '') && e.type === 'hurt').length;
    out.push(`${r.result?.won ? 'won' : r.result ? 'lost' : 'open'} ${left.join('/')} v${shots} h${hit}`);
  } console.log(name.padEnd(10), out.join(' | '));
}
