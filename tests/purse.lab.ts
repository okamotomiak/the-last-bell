// Whole sieges on every survival ground, from the first purchase to the wave that breaks the castle. Shows which grounds need more money to get going.
// node --experimental-strip-types tests/purse.lab.ts <part> <of> <out.jsonl> [seeds 1,2] [purses 280] [maps] [plans] [difficulty] [army] [last wave]
// Plans: shut, mouth and high run out at about wave 6; even, bows and blades, from need.lab.ts, go on for as long as there is money.
// Start one process per core, each with its own part. Runs that are already in the file are skipped.
// @ts-nocheck
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { run } from './lab.ts';
import { SPEC, autoFasten, boxObb, inRect, isStone, nextId, placementError, restY, surfaceAt, unitError } from '../src/sim/model.ts';
import { applyResult, buy, heal, newSurvival, rebuild, repairAll, salvageAll, survivalScenario } from '../src/sim/survival.ts';
import { GROUNDS, groundOf } from '../src/sim/survivalMaps.ts';
import { endlessPlan } from './need.lab.ts';

const PITCH = .775;
/** Where a wall across the ground needs the fewest posts: the player reads the map before building. */
export function line(map) {
  const g = groundOf(map), rocks = g.terrain().filter(t => !t.as && t.h[1] * 2 > 1.5), wet = g.moats?.() ?? [];
  // posts from edge to edge of every opening, so nobody squeezes past the last one
  const at = z => {
    const shut = [...rocks.filter(t => Math.abs(t.c[2] - z) < t.h[2] + .1).map(t => [t.c[0] - t.h[0], t.c[0] + t.h[0]]), ...wet.filter(m => z > m.z0 - .25 && z < m.z1 + .25).map(m => [m.x0 - .25, m.x1 + .25])].sort((a, b) => a[0] - b[0]);
    const xs = []; let from = g.build.x0;
    for (const [a, b] of [...shut, [g.build.x1, 99]]) {
      const w = a - from; if (w > .45) { const n = Math.max(1, Math.ceil((w - .42) / PITCH) + 1); for (let i = 0; i < n; i++) xs.push(+(n === 1 ? from + w / 2 : from + .21 + i * (w - .42) / (n - 1)).toFixed(3)); }
      from = Math.max(from, b);
    }
    return xs;
  };
  let best = { z: 2, xs: at(2) };
  for (let z = 1; z <= 11; z += .5) { const xs = at(z); if (xs.length < best.xs.length) best = { z, xs }; }
  return best;
}
const guardsAt = (z, n) => Array.from({ length: n }, (_, i) => ['guard', (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.3, z]);
/** A shopping list: the first people, the wall, and then the things a player adds as money comes in. */
export function plan(map, name) {
  const { z, xs } = line(map), back = Math.max(-2, z - 2.6), men = [], wall = [], late = [], g = groundOf(map);
  const mouth = xs.reduce((a, b) => Math.abs(b) < Math.abs(a) ? b : a), left = name === 'mouth' ? xs.filter(x => Math.abs(x - mouth) > 1.3) : xs;
  const order = [...left].sort((a, b) => Math.abs(a) - Math.abs(b)), spots = Array.from({ length: 14 }, (_, i) => left[Math.floor((i + .5) / 14 * left.length)]);
  // spread along the wall, the middle first
  let archers = [6, 8, 4, 10, 2, 12, 7, 5, 9, 3, 11, 1, 13, 0].map(i => ['archer', spots[i] ?? 0, back]);
  if (name === 'high') {
    const rocks = g.terrain().filter(t => !t.as && t.h[1] > .5 && t.h[0] > .6 && Math.abs(t.c[0]) - t.h[0] < g.build.x1 && t.c[2] < 13), near = rocks.sort((a, b) => Math.hypot(a.c[0], a.c[2] - 2) - Math.hypot(b.c[0], b.c[2] - 2)).slice(0, 2);
    const top = near.flatMap(t => Array.from({ length: 5 }, (_, i) => ['archer', Math.max(-13.5, Math.min(13.5, t.c[0])) + (i % 2 ? .5 : -.3), Math.max(-5.5, t.c[2] - t.h[2] + .5 + i * .7)]));
    if (top.length) archers = Array.from({ length: 10 }, (_, i) => top[(i >> 1) + (i % near.length) * 5]).filter(Boolean).concat(archers);
    else { // no rock to stand on: two decks behind the wall
      const deck = x => [['post', x - 1.05, back - .3], ['post', x + 1.05, back - .3], ['post', x - 1.05, back + .3], ['post', x + 1.05, back + .3], ['plank', x, back]];
      wall.push(...deck(-3), ...deck(3)); archers = [-3.6, 3.6, -2.4, 2.4, -3, 3].map(x => ['archer', x, back]).concat(archers);
    }
  }
  const guards = name === 'mouth' ? [0, 1, -1, 2, -2, 0, 1].map((o, i) => ['guard', mouth + o * .8, z - 1.6 - (i > 4 ? 1 : 0)]) : guardsAt(Math.min(-3.6, z - 3), 8);
  men.push(archers[0], archers[1], guards[0], archers[2], guards[1]);
  wall.push(...order.map(x => ['post', x, z]));
  if (name === 'mouth') wall.push(['caltrops', mouth, z + 1.6]);
  const second = order.map(x => ['post', x, z - .9]), beams = []; for (let i = 0; i + 3 < left.length; i += 3) if (left[i + 3] - left[i] < 2.5) beams.push(['beam', (left[i] + left[i + 3]) / 2, z]);
  // a line far out needs few posts, so the money goes into a second one nearer the bell
  const inner = z > 7 ? Array.from({ length: 16 }, (_, i) => ['post', (i - 7.5) * PITCH, z - 5.5]) : [];
  late.push(archers[3], guards[2], archers[4], ['mason', 1.5, Math.min(-3.5, back - 1)], archers[5], ...beams, ['ballista', 0, back - 1.2], guards[3], ['caltrops', order[0], z + 1.8], ['caltrops', order[3] ?? 0, z + 1.8], ...second, ...inner, archers[6], guards[4],
    ['ballista', -4, back - 1.2], archers[7], guards[5], ['oil', order[1], z + 3.4], ['pit', order[5] ?? 0, z + 1.8], ['mangonel', 3.4, back - 1.6], archers[8], guards[6], ['knight', 0, -4.4], ['knight', 1.4, -4.4], ['knight', -1.4, -4.4], archers[9], ...order.map(x => ['post', x, z - 1.8]), ['knight', 2.6, -4.6], ['pikeman', 0, -3.6], ['pikeman', .8, -3.6]);
  return [...men, ...wall, ...late].filter(i => i && i.every(v => typeof v === 'string' || Number.isFinite(v)));
}
const PEOPLE = new Set(['archer', 'guard', 'mason', 'knight', 'pikeman', 'crossbow']);
/** Buys down the list. Skips what is locked, blocked or has no room yet, and saves up for the first thing that is only too dear. `flat` keeps people off posts and stones and out from under the bell, and piles nothing higher than one on one. */
export function shop(s, list, flat = false) {
  const want = {}; let planned = [];
  for (const [kind, x, z] of list) {
    const bp = s.blueprint, sc = survivalScenario(s); let after;
    if (PEOPLE.has(kind)) {
      want[kind] = (want[kind] ?? 0) + 1; if (bp.units.filter(u => u.kind === kind).length >= want[kind]) continue;
      const u = { id: nextId(kind, bp.units), kind, x, y: 0, z, yaw: 0 }; let ok = false;
      for (let i = 0; i < 40 && !ok; i++) { const r = i && .3 + i * .07; u.x = x + r * Math.cos(i * 2.4); u.z = z + r * Math.sin(i * 2.4); u.y = surfaceAt(u.x, u.z, bp.pieces, sc.terrain); ok = !unitError(u, bp.pieces, bp.units, sc) && !(flat && (u.y > surfaceAt(u.x, u.z, [], sc.terrain) + .1 || Math.hypot(u.x - sc.bell[0], u.z - sc.bell[2]) < .7)); }
      if (!ok) continue; after = { ...bp, units: [...bp.units, u] };
    } else {
      const ghost = { id: `plan-${planned.length}`, kind, x, y: 0, z, yaw: 0 }; ghost.y = restY(ghost, planned, sc.terrain); const high = surfaceAt(x, z, [], sc.terrain) + SPEC[kind].size[1] / 2 + .75; if (flat && ghost.y > high) continue; planned.push(ghost);
      if (bp.pieces.some(p => p.kind === kind && Math.hypot(p.x - x, p.z - z) < .35 && Math.abs(p.y - ghost.y) < .45)) continue;
      const p = { ...ghost, id: nextId(kind, bp.pieces) }; p.y = restY(p, bp.pieces, sc.terrain); if (Math.abs(p.y - ghost.y) > .3 || (flat && p.y > high) || placementError(p, bp.pieces, sc, bp.rubble)) continue;
      const pieces = [...bp.pieces, p]; after = { ...bp, pieces, fastenings: [...bp.fastenings, ...autoFasten([p.id], pieces, bp.fastenings, sc.terrain, 'rope').map((f, i) => ({ ...f, id: `w${s.wave}-${p.id}-${i}` }))] };
    }
    const r = buy(s, after); if (typeof r !== 'string') s = r; else if (r.startsWith('You need')) break;
  }
  return s;
}
export function siege(map, name, seed, purse, difficulty = 'normal', army = 'classic', last = 15) {
  let s = { ...newSurvival(difficulty, seed, army, false, map), ...(purse && { credits: purse }) }; const endless = ['even', 'bows', 'blades'].includes(name), list = endless ? endlessPlan(map, name) : plan(map, name), waves = [], t0 = performance.now(); purse = s.credits;
  while (!s.over && s.wave <= last) {
    s = shop(rebuild(heal(repairAll(salvageAll(s)))), list, endless); const sc = survivalScenario(s), bp = s.blueprint, spare = s.credits;
    const r = run(bp, sc), survey = r.sim.survey();
    s = applyResult(s, { won: r.result.won, reason: r.result.reason, tick: r.result.tick, events: r.events, survey, frameIntact: r.result.frameIntact }); r.sim.free?.();
    const h = s.history.at(-1); waves.push({ w: h.wave, won: h.won, t: Math.round(h.t), built: bp.pieces.length, men: bp.units.length, fell: h.fell, lost: h.lost, down: h.down, spare: Math.round(spare), earned: h.earned, ...(!h.won && { reason: h.reason }) });
  }
  return { map, plan: name, seed, purse, difficulty, army, held: s.wave - 1, ms: Math.round(performance.now() - t0), waves };
}
if (process.argv[1]?.endsWith('purse.lab.ts')) {
  const [, , part, of, out, seeds = '1,2', purses = '0', maps = GROUNDS.map(g => g.id).join(), plans = 'shut,mouth,high', difficulty = 'normal', army = 'classic', last = '15'] = process.argv;
  const key = j => [j.map, j.plan, j.seed, j.want, j.difficulty, j.army].join(), done = new Set(existsSync(out) ? readFileSync(out, 'utf8').trim().split('\n').filter(Boolean).map(l => key(JSON.parse(l))) : []), jobs = [];
  for (const seed of seeds.split(',').map(Number)) for (const want of purses.split(',').map(Number)) for (const p of plans.split(',')) for (const map of maps.split(',')) jobs.push({ map, plan: p, seed, want, difficulty, army });
  for (let i = +part; i < jobs.length; i += +of) { const j = jobs[i]; if (done.has(key(j))) continue; appendFileSync(out, JSON.stringify({ ...siege(j.map, j.plan, j.seed * 101, j.want, difficulty, army, +last), seed: j.seed, want: j.want }) + '\n'); }
  process.exit();
}
