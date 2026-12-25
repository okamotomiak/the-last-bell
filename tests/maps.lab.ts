// How hard each survival ground is: the same money and people against the same raids, on every map.
// node --experimental-strip-types tests/maps.lab.ts [waves 2,4] [seeds 1,2] [maps] [plans]
import { run } from './lab.ts';
import { autoFasten, nextId, placementError, restY, surfaceAt, unitError, type Kind, type Piece, type Unit, type UnitKind } from '../src/sim/model.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { GROUNDS, type SurvivalMap } from '../src/sim/survivalMaps.ts';

type Plan = { posts?: number[]; people: [UnitKind, number, number][] };
const people = (archers: number, z: number, guards: number, spread = 9): Plan['people'] => [
  ...Array.from({ length: archers }, (_, i): [UnitKind, number, number] => ['archer', (i / (archers - 1) - .5) * spread, z]),
  ...Array.from({ length: guards }, (_, i): [UnitKind, number, number] => ['guard', (i - (guards - 1) / 2) * 1.2, -4.6])];
/** By wave, since a player has more every time. */
export const PLANS: Record<string, (n: number) => Plan> = {
  open: n => ({ people: people(4 + n, -2, 2 + n) }),
  wall: n => ({ posts: [2], people: people(3 + n, 0, 2 + n, 10) }),
};
/** On the tallest rock or shelf within bowshot of the bell, or on the ground where there is none. */
const PERCH: Record<SurvivalMap, [number, number][]> = {
  yard: [[-7.9, 1], [7.9, 1]], ford: [[-3, 0], [3, 0]], switchback: [[4.5, 4.2], [7, 4.2]], split: [[-3, 6], [3, 6]], shelf: [[-3, -.5], [3, -.5]],
  lake: [[-12, 4], [-11, 4]], ruins: [[-9.2, 2.6], [8.7, 4.6]], gorge: [[-7, 4.5], [7, 4.5]], orchard: [[-3, 0], [3, 0]],
};
PLANS.perch = n => ({ people: people(4 + n, 0, 2 + n) });
export function fight(map: SurvivalMap, name: string, wave: number, seed: number) {
  const sv = { ...newSurvival('normal', seed, 'classic', false, map), wave }, sc = survivalScenario(sv), plan = PLANS[name](wave), pieces: Piece[] = [], units: Unit[] = [];
  sc.crew = undefined;
  for (const z of plan.posts ?? []) for (let i = 0; i < 18; i++) {
    const p: Piece = { id: nextId('post', pieces), kind: 'post' as Kind, x: -6.59 + i * .775, y: 0, z, yaw: 0 }; p.y = restY(p, pieces, sc.terrain);
    if (p.y < 1.3 && !placementError(p, pieces, sc)) pieces.push(p);
  }
  plan.people.forEach(([kind, x, z], n) => {
    if (name === 'perch' && kind === 'archer') [x, z] = PERCH[map][n % 2];
    for (let i = 0; i < 60; i++) {
      const r = i && .35 + .09 * i, u: Unit = { id: nextId(kind, units), kind, x: x + r * Math.cos(i * 2.4), y: 0, z: z + r * Math.sin(i * 2.4), yaw: 0 };
      u.y = surfaceAt(u.x, u.z, pieces, sc.terrain);
      if (!unitError(u, pieces, units, sc)) { units.push(u); break; }
    }
  });
  const bp = { ...sv.blueprint, pieces, units, fastenings: autoFasten(pieces.map(p => p.id), pieces, [], sc.terrain).map((f, i) => ({ ...f, id: `f-${i}` })) };
  const r = run(bp, sc), left = r.sim.survey().units.length;
  return { map, name, wave, seed, won: r.result!.won, t: r.result!.tick / 60, men: units.length, left, down: r.events.filter(e => e.type === 'down' && /^(footman|axeman|shield|ladder|bowman|captain|crew)/.test(e.id)).length,
    drowned: r.events.filter(e => e.type === 'splash').length, blocked: r.events.filter(e => e.type === 'blocked').map(e => e.observed), reason: r.result!.reason, ms: r.ms };
}
if (process.argv[1]?.endsWith('maps.lab.ts')) {
  const [, , waves = '2,4', seeds = '1,2', maps = GROUNDS.map(g => g.id).join(), plans = 'open,wall,perch'] = process.argv;
  for (const seed of seeds.split(',').map(Number)) for (const w of waves.split(',')) for (const p of plans.split(',')) for (const m of maps.split(',')) console.log(JSON.stringify(fight(m as SurvivalMap, p, +w, seed * 101)));
}
