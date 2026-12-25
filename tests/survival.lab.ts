// A plain, sensible player for balancing survival: keeps a shopping list, repairs, clears rubble, rebuilds what fell, buys the next thing on the list.
// node --experimental-strip-types tests/survival.lab.ts normal 1 [seeds] [plan]
import { run } from './lab.ts';
import { autoFasten, isStone, nextId, placementError, restY, surfaceAt, unitError, type Blueprint, type FastenKind, type Piece, type Unit } from '../src/sim/model.ts';
import { row, range, type Put, type PutUnit } from '../src/sim/layout.ts';
import type { Army } from '../src/sim/armies.ts';
import type { Command } from '../src/sim/tune.ts';
import { applyResult, buy, heal, newSurvival, repairAll, salvageAll, survivalScenario, type Difficulty, type SurvivalState } from '../src/sim/survival.ts';

type Item = { put?: Put; unit?: PutUnit; tie?: FastenKind };
const P = (puts: Put[], tie: FastenKind = 'rope'): Item[] => puts.map(put => ({ put, tie })), U = (...u: PutUnit[]): Item[] => u.map(unit => ({ unit }));
const each = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
const sides = (z: number, kind: 'post' | 'stone' = 'post'): Put[] => [-1, 1].flatMap(s => kind === 'post' ? range(3, i => ['post', s * (9.15 + i * 0.64), z]) : range(2, i => ['stone', s * (9.3 + i * 0.95), z]));
const decks = (xs: number[], z: number): Put[] => xs.flatMap((x): Put[] => [['post', x - 1.05, z - 0.3], ['post', x + 1.05, z - 0.3], ['post', x - 1.05, z + 0.3], ['post', x + 1.05, z + 0.3], ['plank', x, z]]);
/** What a player with money left over adds: more people near the bell. */
const MORE: Item[] = U(['guard', -2.4, -4.5], ['guard', 2.4, -4.5], ['archer', -4.5, -3], ['archer', 4.5, -3], ['guard', -1, -6], ['guard', 1, -6], ['mason', -3, -5.5], ['archer', -2.6, -6], ['archer', 2.6, -6], ['guard', -3.6, -4], ['guard', 3.6, -4]);
export const PLANS: Record<string, Item[]> = {
  timber: [
    ...P(row('post', 18, -6.59, 0.775, 2)), ...P(sides(2)), ...U(['archer', -2, -1], ['archer', 2, -1], ['guard', 0, -4]), ...P(row('beam', 5, -5.2, 2.6, 2)),
    ...P(decks([-3, 3], 0)), ...U(['archer', -3.5, 0], ['archer', -2.5, 0], ['archer', 2.5, 0], ['archer', 3.5, 0], ['guard', -1.2, -4], ['mason', 1.5, -3.5]),
    ...P([['mangonel', 0, -1.5]]), ...U(['mason', 1.2, -1.2], ['guard', 1.4, -5]), ...P(row('post', 18, -6.59, 0.775, 3.2), 'iron'), ...P([['ballista', -5.5, -1], ['ballista', 5.5, -1]]), ...U(['guard', -5.5, -2.2], ['guard', 5.5, -2.2], ['archer', -1, 0], ['archer', 1, 0], ['guard', 0, -5.2]),
    ...P([['oil', -2, 5.5], ['oil', 2, 5.5], ['caltrops', 0, 5.5], ['pit', -4, 5.5], ['pit', 4, 5.5]]), ...MORE,
  ],
  stone: [
    ...P(range(14, i => ['stone', -6.5 + i * 0.96, 2]), 'mortar'), ...P(sides(2)), ...U(['archer', -2, -1], ['archer', 2, -1], ['guard', 0, -4]), ...P(range(13, i => ['stone', -6.02 + i * 0.96, 2]), 'mortar'),
    ...U(['archer', 0, -1], ['guard', -1.4, -4], ['archer', -3, -1], ['archer', 3, -1], ['guard', 1.4, -4]), ...P(range(14, i => ['stone', -6.5 + i * 0.96, 2]), 'mortar'), ...U(['archer', -1, -2], ['archer', 1, -2], ['guard', 0, -5], ['mason', 1.5, -3]),
    ...P([['mangonel', 0, -2.4]]), ...U(['mason', 1.2, -2]), ...P(range(13, i => ['stone', -6.02 + i * 0.96, 2]), 'mortar'), ...P([['ballista', -5.5, -1], ['ballista', 5.5, -1]]), ...U(['guard', -5.5, -2.2], ['guard', 5.5, -2.2]),
    ...P([['caltrops', 0, 5.5], ['pit', -4, 5.5], ['pit', 4, 5.5], ['oil', -2, 5.5], ['oil', 2, 5.5]]), ...MORE,
  ],
  // what the game is asking for: a wall across the middle, archers up high behind it, guards at the bell, then engines, iron and a second wall
  mixed: [
    ...P(row('post', 18, -6.59, 0.775, 2)), ...U(['archer', -7.9, 1], ['archer', 7.9, 1], ['archer', -7.9, 2.1], ['archer', 7.9, 2.1]), ...P(sides(2)), ...U(['guard', 0, -4.5], ['archer', -7.9, 3.2], ['archer', 7.9, 3.2]), ...P(row('beam', 5, -5.2, 2.6, 2)),
    ...U(['guard', -1.2, -4.5], ['mason', 1.5, -3.5]), ...P([['ballista', 0, -2]]), ...P(row('post', 18, -6.59, 0.775, 3.2), 'iron'), ...U(['guard', 1.2, -4.5]), ...P([['oil', -2, 5.5], ['oil', 2, 5.5], ['caltrops', 0, 5.5]]), ...P(row('post', 18, -6.59, 0.775, -1), 'iron'), ...P([['mangonel', 3, -2.5]]), ...U(['mason', -1.5, -3.5], ['guard', 0, -5.2], ['guard', 2, -5.5]),
    ...P(row('beam', 5, -5.2, 2.6, 3.2)), ...P(row('beam', 5, -5.2, 2.6, -1)), ...P([['pit', -4, 5.5], ['pit', 4, 5.5]]), ...MORE,
  ],
  // the cheap ways a reviewer found or might find: people only, on the crags, in the open or on decks
  crag: [...U(...each(6, (i): PutUnit => ['archer', (i % 2 ? 1 : -1) * 7.9, 1 + (i >> 1) * 1.1])), ...U(['guard', -1.2, -4.5], ['guard', 1.2, -4.5], ['guard', 0, -4]), ...U(...each(12, (i): PutUnit => ['archer', (i % 2 ? 1 : -1) * (i < 6 ? 7.5 : 8.3), 0.5 + ((i % 6) >> 1) * 1.1])), ...MORE, ...MORE],
  field: [...U(...each(6, (i): PutUnit => ['archer', -2.5 + i, -2])), ...U(['guard', -1.2, 0], ['guard', 1.2, 0], ['guard', 0, 0.5]), ...U(...each(18, (i): PutUnit => ['archer', -6 + (i % 9) * 1.4, i < 9 ? -3 : -1])), ...MORE],
  decks: [...P(decks([-1.3], 0)), ...U(...each(4, (i): PutUnit => ['archer', -2.2 + i * 0.62, 0]), ['guard', 0, -4.5]), ...P(decks([1.5], 0)), ...U(...each(4, (i): PutUnit => ['archer', 0.6 + i * 0.62, 0]), ['guard', 1, -5], ['guard', -1, -5]), ...P(decks([-4.2, 4.3], 0)), ...U(...each(8, (i): PutUnit => ['archer', (i % 2 ? 1 : -1) * (3.3 + (i >> 1) * 0.62), 0])), ...MORE],
};
const near = (a: Piece | Unit, x: number, z: number, y: number) => Math.hypot(a.x - x, a.z - z) < 0.35 && Math.abs(a.y - y) < 0.45;
/** Goes down the list and buys whatever is missing until something is too dear. */
export function shop(s: SurvivalState, list: Item[]): SurvivalState {
  let planned: Piece[] = [];
  for (const it of list) {
    const bp = s.blueprint, sc = survivalScenario(s); let after: Blueprint;
    if (it.put) {
      const [kind, x, z, yaw = 0] = it.put, k = kind as Piece['kind'], ghost: Piece = { id: 'plan', kind: k, x, y: 0, z, yaw }; ghost.y = restY(ghost, planned, sc.terrain); planned = [...planned, { ...ghost, id: `plan-${planned.length}` }];
      if (bp.pieces.some(p => p.kind === k && near(p, x, z, ghost.y))) continue;
      const p: Piece = { id: nextId(k, bp.pieces), kind: k, x, y: 0, z, yaw }; p.y = restY(p, bp.pieces, sc.terrain); if (Math.abs(p.y - ghost.y) > 0.3 || placementError(p, bp.pieces, sc, bp.rubble)) continue;
      if (isStone(k) && s.stones < 1) continue; const pieces = [...bp.pieces, p];
      after = { ...bp, pieces, fastenings: [...bp.fastenings, ...autoFasten([p.id], pieces, bp.fastenings, sc.terrain, it.tie).map((f, i) => ({ ...f, id: `w${s.wave}-${p.id}-${i}` }))] };
    } else {
      const [kind, x, z] = it.unit!, y = surfaceAt(x, z, bp.pieces, sc.terrain); if (bp.units.filter(u => u.kind === kind).length >= list.slice(0, list.indexOf(it) + 1).filter(o => o.unit?.[0] === kind).length) continue;
      const u: Unit = { id: nextId(kind, bp.units), kind, x, y, z, yaw: 0 }; for (let i = 0; i < 12 && unitError(u, bp.pieces, bp.units, sc); i++) { u.x = x + Math.cos(i * 2.4) * (0.4 + i * 0.1); u.z = z + Math.sin(i * 2.4) * (0.4 + i * 0.1); u.y = surfaceAt(u.x, u.z, bp.pieces, sc.terrain); }
      if (unitError(u, bp.pieces, bp.units, sc)) continue; after = { ...bp, units: [...bp.units, u] };
    }
    const r = buy(s, after); if (typeof r === 'string') break; s = r;
  }
  return s;
}
export function play(d: Difficulty, seed: number, list: Item[], stop = 11, script?: { tick: number; cmd: Command }[], army: Army = 'classic', merciless = false) {
  let s = newSurvival(d, seed, army, merciless); const log: string[] = [];
  while (!s.over && s.wave < stop) {
    s = shop(heal(repairAll(salvageAll(s))), list); const sc = survivalScenario(s), bp = s.blueprint, r = run(bp, sc, { script }), survey = r.sim.survey(), wave = s.wave, left = s.credits;
    s = applyResult(s, { won: r.result!.won, reason: r.result!.reason, tick: r.result!.tick, events: r.events, survey, frameIntact: r.result!.frameIntact }); const h = s.history[s.history.length - 1];
    log.push(`  w${String(wave).padEnd(2)} ${h.won ? 'won ' : 'LOST'} ${h.t.toFixed(0).padStart(3)}s pieces ${bp.pieces.length} units ${bp.units.length}>${survey.units.length} spare ${left.toFixed(0)} earned ${h.earned} lost ${h.lost} down ${h.down} wrecked ${h.wrecked} ms ${(r.ms / r.result!.tick).toFixed(2)} ${h.won ? '' : h.reason}`);
  }
  return { s, log };
}
if (process.argv[1]?.endsWith('survival.lab.ts')) {
  const [, , d = 'normal', from = '1', n = '2', which = 'timber,stone', stop = '11'] = process.argv;
  for (const w of which.split(',')) for (let i = 0; i < +n; i++) { const { s, log } = play(d as Difficulty, +from + i, PLANS[w], +stop); console.log(`${w} ${d} seed ${+from + i}: ${s.over ? `fell at wave ${s.wave}` : 'WON'} score ${s.score.toFixed(0)}`); console.log(log.join('\n')); }
}
