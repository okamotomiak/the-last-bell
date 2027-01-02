// A closed wall with bowmen behind it: does a mason who holds it for longer win the raid? The same castle and the same raid with other people added.
// node --experimental-strip-types tests/bow.lab.ts <part> <of> <out.jsonl> <map> <wave> <archers 4,6> <seeds 1,2> [ways none,mason1,archer2] [tries]
// One raid says little, because a few centimetres change a whole battle. So each is fought `tries` times with one archer standing a little elsewhere.
// @ts-nocheck
import { appendFileSync } from 'node:fs';
import { fight, join } from './mason.lab.ts';
import { line, shop } from './purse.lab.ts';
import { newSurvival } from '../src/sim/survival.ts';

/** One line of posts from edge to edge, `n` archers behind it and two guards at the bell. */
export function bows(map, wave, n, seed) {
  const { z, xs } = line(map), mid = [...xs].sort((a, b) => Math.abs(a) - Math.abs(b)), w = Math.min(5, Math.max(...xs));
  const list = [...mid.map(x => ['post', x, z]), ...Array.from({ length: n }, (_, i) => ['archer', ((i + .5) / n * 2 - 1) * w, Math.max(-5.2, z - 2.4 - (i % 2) * .9)]), ['guard', -1.2, -4.6], ['guard', 1.2, -4.6]];
  return { ...shop({ ...newSurvival('normal', seed * 101, 'classic', false, map), wave, credits: 5000 }, list, true), credits: 50 };
}
if (process.argv[1]?.endsWith('bow.lab.ts')) {
  const [, , part, of, out, map, wave, archers, seeds, ways = 'none,mason1,archer2', tries = '8'] = process.argv, jobs = [];
  for (const seed of seeds.split(',')) for (const n of archers.split(',')) for (let t = 0; t < +tries; t++) for (const who of ways.split(',')) jobs.push({ map, wave: +wave, archers: +n, seed: +seed, who, try: t });
  for (let i = +part; i < jobs.length; i += +of) {
    const j = jobs[i], [, kind, k] = /^([a-zA-Z]+)(\d*)$/.exec(j.who), base = bows(map, +wave, j.archers, j.seed), s = kind === 'none' ? base : join(base, kind, +k || 1, line(map).z - 3.4), us = s.blueprint.units, a = us.findIndex(u => u.kind === 'archer');
    us[a] = { ...us[a], x: us[a].x + .04 * j.try * (j.try % 2 ? 1 : -1) }; const { events, ...r } = fight(s); appendFileSync(out, JSON.stringify({ ...j, ...r }) + '\n');
  }
  process.exit();
}
