// The battles the graphics benchmark plays, made by the simulation from fixed seeds, so they are the same on every machine and branch.
// node --experimental-strip-types tools/graphics-bench/battles.ts [name…]   writes them to $BENCH_CACHE (default tools/graphics-bench/cache, not in git)
import fs from 'node:fs';
import { RAPIER } from '../../tests/lab.ts';
import { CASTLE_PLANS } from '../../tests/castle.answers.ts';
import { play } from '../../tests/long.lab.ts';
import { newRecording, type Recording } from '../../src/game/recording.ts';
import { autoFasten, KINDS, restY, SPEC, type Blueprint, type Fighter, type Piece, type Scenario, type Unit } from '../../src/sim/model.ts';
import { SCENARIOS } from '../../src/sim/scenarios.ts';
import { CASTLES, FORTS } from '../../src/sim/challenges/castles.ts';
import { defense } from '../../tests/campaign-designs.ts';
import { newSurvival, survivalScenario } from '../../src/sim/survival.ts';
import { longScenario } from '../../src/sim/village.ts';
import { Simulation, type SimOptions } from '../../src/sim/sim.ts';
import { HZ, type Command } from '../../src/sim/tune.ts';

export const CACHE = process.env.BENCH_CACHE ?? new URL('./cache/', import.meta.url).pathname;
const S = SCENARIOS.sandbox, [W, H] = SPEC.stone.size, CREST: Scenario['terrain'] = [-1, 1].map(k => ({ c: [k * 17.6, 6, -2.4] as [number, number, number], h: [12.4, 6, .6] as [number, number, number] }));
const yard = (more: Partial<Scenario>): Scenario => ({ ...S, impacts: [], groups: [], allowed: KINDS, duration: 90, ...more });
const bp = (s: Scenario, pieces: Piece[], units: Unit[], tie: 'mortar' | 'rope' = 'mortar'): Blueprint => ({ ...S.starter, scenario: s.id, seed: s.seed, pieces, units, fastenings: autoFasten(pieces.map(p => p.id), pieces, [], s.terrain, tie).map((f, i) => ({ ...f, id: `f-${i}` })) } as Blueprint);
const wall = (rows: number, cols: number, z: number): Piece[] => Array.from({ length: rows * cols }, (_, i) => { const j = Math.floor(i / cols); return { id: `stone-${i + 1}-${Math.round(z * 10)}`, kind: 'stone', x: (i % cols - (cols - 1) / 2) * W + (j % 2 ? W / 4 : -W / 4), y: H / 2 + j * H, z, yaw: 0 }; });
const men = (kinds: Unit['kind'][], n: number, z: number, wide = 16, gap = 1.1): Unit[] => { const per = Math.floor(wide / gap); return Array.from({ length: n }, (_, i) => ({ id: `${kinds[i % kinds.length]}-${String(i + 1).padStart(2, '0')}`, kind: kinds[i % kinds.length], x: (i % per - (per - 1) / 2) * gap, y: 0, z: z - Math.floor(i / per) * 1.2, yaw: 0 })); };
const big = { yard: { x0: -15, x1: 15, z0: -14, z1: 24 }, build: { x0: -15, x1: 15, z0: -9, z1: 8 }, entry: { x0: -13, x1: 13, z0: 14, z1: 23 }, bell: [0, 0, -12] as [number, number, number] };
/** Half of them defend, half attack, in the open. */
function open(total: number): { s: Scenario; b: Blueprint } {
  const half = Math.round(total / 2), raid: Fighter[] = ['footman', 'orc', 'axeman', 'shield', 'blackKnight', 'bowman', 'troll', 'captain'], each = Math.ceil(half / raid.length);
  const s = yard({ ...big, seed: 700 + total, groups: raid.map((type, i) => ({ t: .2 * i, type: type as 'orc', count: Math.min(each, Math.max(0, half - each * i)) })).filter(g => g.count > 0) });
  return { s, b: bp(s, [], men(['guard', 'knight', 'archer', 'pikeman', 'crossbow'], half, 1, 26)) };
}
type Made = { s: Scenario; b: Blueprint; /** seconds to record */ t: number; o?: SimOptions; script?: { tick: number; cmd: Command }[] };
export const MAKE: Record<string, () => Made> = {
  empty: () => { const s = yard({ groups: [{ t: 60, count: 1 }], duration: 5 }); return { s, b: bp(s, [], []), t: 2 }; },
  castle: () => { const s = CASTLES.lantern, p = Object.entries(CASTLE_PLANS.lantern).find(([k]) => k !== 'none')![1]; return { s, b: p.bp, t: 26, script: p.script }; },
  men50: () => ({ ...open(50), t: 14 }), men100: () => ({ ...open(100), t: 14 }), men200: () => ({ ...open(200), t: 14 }),
  towers: () => {
    const s = yard({ ...big, seed: 41, terrain: CREST, groups: [{ t: 1, count: 16, type: 'footman' }, { t: 2, count: 10, type: 'bowman' }],
      engines: [{ type: 'tower', t: 0, x: -8, storeys: 2 }, { type: 'tower', t: 0, x: -3, storeys: 3 }, { type: 'tower', t: 0, x: 3, storeys: 4 }, { type: 'bastion', t: 0, x: 9, storeys: 4 }].map((e, i) => ({ id: `e-${i + 1}`, z: 17, hp: 900, crew: 6, ...e })) as unknown as Scenario['engines'] });
    return { s, b: bp(s, wall(8, 13, -2.4), men(['archer', 'guard', 'crossbow'], 20, -5)), t: 20 };
  },
  giants: () => { const s = yard({ ...big, seed: 77, groups: [{ t: 0, count: 3, type: 'siegeGiant' }, { t: 0, count: 1, type: 'troll' }] }); return { s, b: bp(s, [], men(['vanguard'], 12, 2, 14, 1.8)), t: 18 }; },
  beasts: () => { const raid: Fighter[] = ['warg', 'wyvern', 'zombear', 'zombie', 'dornak', 'mountedArcher', 'stealthGrappler', 'sapper', 'powderGoblin', 'torch', 'necromancer', 'harpy', 'captain', 'troll', 'siegeGiant', 'ladder', 'crew', 'orcbow'], s = yard({ ...big, seed: 5, groups: raid.map((type, i) => ({ t: .1 * i, type: type as 'orc', count: i < 14 ? 2 : 1 })) });
    return { s, b: bp(s, [], men(['griffinKnight', 'demolitionist', 'vanguard', 'mason', 'villager', 'longbow'], 18, 1, 22, 1.8)), t: 14 }; },
  collapse: () => { const s = yard({ ...big, seed: 9, terrain: CREST, groups: [{ t: 2, count: 14, type: 'footman' }], impacts: [2, 3.2, 4.4, 5.6, 6.8].map((t, i) => ({ t, from: [i * 2 - 4, 4, 22], target: [i * 1.6 - 3.2, 1.6, -2], mass: 520, flight: 1 })) as Scenario['impacts'] }); return { s, b: bp(s, [...wall(9, 13, -2.4), ...wall(6, 11, .4)], men(['archer', 'guard'], 12, -5)), t: 12 }; },
  fire: () => { const s = yard({ ...big, seed: 23, weather: { sky: 'night', rain: 0, wind: [2.5, 1] }, groups: [{ t: 0, count: 12, type: 'torch' }, { t: 0, count: 6, type: 'powderGoblin' }, { t: 1, count: 12, type: 'footman' }] });
    const posts: Piece[] = [-1, 1.5].flatMap((z, k) => Array.from({ length: 22 }, (_, i): Piece => ({ id: `post-${k * 22 + i + 1}`, kind: 'post', x: (i - 10.5) * .8, y: SPEC.post.size[1] / 2, z, yaw: 0 }))); return { s, b: bp(s, posts, men(['archer', 'guard'], 12, -4), 'rope'), t: 26 }; },
  water: () => { const s = SCENARIOS.moat ?? CASTLES.narrows; const b = s.starter; return { s: { ...s, duration: 60 }, b, t: 16 }; },
  frost: () => ({ s: FORTS.frost, b: FORTS.frost.starter, t: 16 }),
  narrows: () => { const p = CASTLE_PLANS.narrows.best; return { s: CASTLES.narrows, b: p.bp, t: 20, script: p.script }; },
  keep: () => campaign('edrun-keep'), eyrie: () => campaign('edrun-eyrie'), harl: () => campaign('edrun-harl'),
};
const campaign = (id: string): Made => { const s = SCENARIOS[id]; return { s, b: defense(s), t: 16 }; };
/** Weather, water and fire that the first battles leave out. Each is a plain fight on a known map, long enough to have something going on. */
const under = (id: string, weather: Partial<Scenario['weather'] & object>, t: number, more: Partial<Scenario> = {}): (() => Made) => () => { const s = { ...SCENARIOS[id], ...more, duration: 90 } as Scenario; s.weather = { rain: 0, wind: [2, .6], sky: 'day', ...s.weather, ...weather }; return { s, b: { ...s.starter, scenario: s.id, seed: s.seed }, t }; };
const sky = (weather: Scenario['weather'], more: Partial<Scenario> = {}): (() => Made) => () => { const { s, b } = open(50), y = { ...s, ...more, weather }; return { s: y, b, t: 10 }; };
Object.assign(MAKE, {
  river: () => { const v = newSurvival('normal', 5, 'classic', false, 'ford'), s = { ...survivalScenario(v), weather: { sky: 'day', rain: 0, wind: [1.5, .5] }, duration: 90 } as Scenario; return { s, b: bp(s, [], men(['guard', 'archer', 'knight'], 12, 6, 14)), t: 20 }; }, mill: under('edrun-mill', {}, 16), sea: under('lantern', { sky: 'day' }, 16), dawn: sky({ sky: 'dawn', rain: 0, wind: [1.4, .5] }), dusk: sky({ sky: 'dusk', rain: 0, wind: [2, .4] }),
  rain: sky({ sky: 'storm', rain: .8, wind: [2.5, 1] }), snow: sky({ sky: 'day', rain: 0, wind: [1.6, .4] }, { snow: true }), night: sky({ sky: 'night', rain: 0, wind: [1.2, .4] }),
  golem: () => { const s = yard({ ...big, seed: 77, weather: { sky: 'night', rain: 0, wind: [1.2, .4] }, groups: [{ t: 0, count: 2, type: 'golem' }] }); return { s, b: bp(s, [], men(['vanguard'], 10, 2, 14, 1.8)), t: 14 }; },
  blaze: () => { const m = MAKE.fire(); return { ...m, s: { ...m.s, weather: { sky: 'day', rain: 0, wind: [2.5, 1] } } }; },
});
MAKE.long = () => { throw new Error('made apart'); };
const settled = () => { // some minutes of a plain player's Long Siege with full stores, and then the raid that comes
  const { save, reason, wave } = play('easy', +(process.env.SEED ?? 3), 'timber', +(process.env.MINUTES ?? 9), false, undefined, { wood: 2500, stone: 1500, food: 2500 }); console.log(`  settled: ${reason}, wave ${wave}`); const { village, blueprint } = save as unknown as { village: Parameters<typeof longScenario>[0]; blueprint: Blueprint };
  const s = longScenario(village); return { s, b: blueprint, t: 30 };
};
/** Infinity and typed arrays do not survive JSON. The runner turns them back. */
export const pack = (r: Recording) => JSON.stringify(r, (_, v) => v === Infinity ? '@inf' : ArrayBuffer.isView(v) ? { '@a': v.constructor.name, v: Array.from(v as unknown as number[]) } : v);
export function record(name: string) {
  const { s, b, t, o, script = [] }: Made = name === 'long' ? settled() : MAKE[name]();
  const sim = new Simulation(RAPIER, b, s, o ?? {}), r = newRecording(1, structuredClone(b), s), due = [...script];
  for (let i = 0; i < t * HZ && !sim.ended; i++) { while (due.length && due[0].tick <= sim.tick) { const c = due.shift()!; sim.command(c.cmd); r.commands.push(c); } sim.step(); }
  const parts = sim.drains(), d = parts.reduce((a, b) => b.frames.length > a.frames.length ? b : a); if (parts.length > 1) console.log('  in parts of', parts.map(p => p.frames.length).join(' ')); for (const k of ['bodies', 'frames', 'events', 'notes', 'aims', 'shots', 'wounds', 'moods', 'winds'] as const) if (d[k as 'frames']) (r[k] as unknown) = d[k as 'frames'];
  r.ended = true; sim.free(); return r;
}
if (process.argv[1]?.endsWith('battles.ts')) {
  fs.mkdirSync(CACHE, { recursive: true });
  for (const n of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(MAKE)) {
    const t0 = performance.now(), r = record(n), text = pack(r); fs.writeFileSync(`${CACHE}/${n}.json`, text);
    console.log(n.padEnd(9), `${r.bodies.filter(b => b.kind === 'unit').length} people, ${r.blueprint.pieces.length} pieces, ${r.bodies.length} bodies, ${(r.frames.at(-1)?.tick ?? 0)} ticks, ${r.events.length} events, ${(text.length / 1e6).toFixed(1)} MB, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  }
}
