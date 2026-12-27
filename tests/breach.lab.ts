// A gate is gone and a crowd runs for the gap, with three guards and two archers behind it: what holds it best for the same money again? Held means that no three raiders got through. node --experimental-strip-types --no-warnings tests/breach.lab.ts <arm> [foe, or two as shield+axeman] [n] [seeds]
import { run } from './lab.ts';
import { D } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import { KINDS, UNIT_SPEC, SPEC, type Blueprint, type Scenario } from '../src/sim/model.ts';
const [arm = 'volley', foe = 'footman', n = '20', seeds = '6'] = process.argv.slice(2), wall = [-1, 1].flatMap(s => Array.from({ length: 7 }, (_, i) => [0, 1].map(k => ['stone', s * (1.9 + i * 1.1), 0, k] as const)).flat());
const man = (kind: string, id: number, x: number, z: number) => ({ id: `${kind}-${id}`, kind, x, y: 0, z, yaw: 0 }), cart = (kind: string) => [{ id: `${kind}-1`, kind, x: 0, y: SPEC[kind as 'volley'].size[1] / 2, z: kind === 'mangonel' ? -9 : -6, yaw: 0 }];
const line = [...[-1, 0, 1].map((x, i) => man('guard', i + 1, x * 1.1, -2.2)), man('archer', 21, -2.6, -4.6), man('archer', 22, 2.6, -4.6)];
const arms: Record<string, [object[], object[]]> = {
  none: [[], []], volley: [cart('volley'), [man('guard', 9, 0, -7.6)]], mangonel: [cart('mangonel'), [man('guard', 9, 0, -10.2), man('archer', 1, 2, -6)]],
  crossbows: [[], [-1.8, -.6, .6, 1.8].map((x, i) => man('crossbow', i + 1, x, -6))], archers: [[], [-2.5, -1.5, -.5, .5, 1.5, 2.5].map((x, i) => man('archer', i + 1, x, -6))], guards: [[], [-1.5, -.5, .5, 1.5].map((x, i) => man('guard', i + 11, x, -3.6))],
};
const base = D('sandbox', wall.map(w => [w[0], w[1], w[2]]) as never), [pieces, units] = arms[arm], price = [...pieces.map(p => SPEC[(p as { kind: 'volley' }).kind].cost), ...units.map(u => UNIT_SPEC[(u as { kind: 'guard' }).kind].cost)].reduce((a, b) => a + b, 0), out: string[] = []; let foes = 0, men = 0, first = 0, held = 0;
for (let seed = 1; seed <= +seeds; seed++) {
  const s = { ...SCENARIOS.sandbox, seed, impacts: [], duration: 75, yard: { ...SCENARIOS.sandbox.yard, z0: -16, z1: 30 }, entry: { x0: -3, x1: 3, z0: 18, z1: 24 }, allowed: KINDS, groups: foe.split('+').map((type, _, all) => ({ type, count: Math.round(+n / all.length), t: 0 })) } as unknown as Scenario; let through = Infinity;
  const r = run({ ...base, seed, pieces: [...base.pieces, ...pieces], units: [...line, ...units] } as Blueprint, s, { seed } as never, sim => { if (through === Infinity && sim.units.list.filter(u => u.side === 'raid' && u.z < -1 && u.hp > 0).length >= 3) through = sim.tick / 60; }, 75);
  const L = r.sim.units.list, up = (side: string) => L.filter(u => u.side === side && u.hp > 0 && !u.b.gone && u.state !== 'retreat').length, v = r.events.filter(e => e.type === 'fired' && /^volley/.test(e.id)).length, h = r.events.filter(e => e.type === 'fall' && /volley/.test(e.other ?? '')).length;
  foes += up('raid'); men += up('home'); if (through === Infinity) held++; first += Math.min(75, through); out.push(`${up('home')}v${up('raid')} at ${r.sim.tick / 60 | 0}s in ${Math.min(99, through).toFixed(0)}${v ? ` f${v}/${h}` : ''}`);
}
console.log(arm.padEnd(9), foe, String(price).padStart(3), `held ${held}/${seeds} home ${(men / +seeds).toFixed(1)}/${line.length + units.length} raid ${(foes / +seeds).toFixed(1)} through ${(first / +seeds).toFixed(0)}s |`, out.join(' | '));
