// How much castle each survival ground asks for: the least that has to be spent before a wave for it to be held, next to what a player can have had by then.
// node --experimental-strip-types tests/need.lab.ts <part> <of> <out.jsonl> [maps] [waves 3,5,8,12] [seeds 1,2] [army] [styles even] [difficulty]
// Start one process per core, each with its own part. Measurements that are already in the file are skipped.
// Every castle is fresh, so there are no veterans, scars or scouts in it: compare the grounds with each other, and do not read the sums as what a person needs.
// @ts-nocheck
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { run } from './lab.ts';
import { line, shop } from './purse.lab.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { GROUNDS, groundOf } from '../src/sim/survivalMaps.ts';

/** People beside each other behind the line, the middle first, in ranks of eight. */
const ranks = (z, step) => { let n = 0; return kind => { const i = n++, at = i % 8; return [kind, (at % 2 ? 1 : -1) * Math.ceil(at / 2) * step + (i >> 3) * .4, Math.max(-9, z - (i >> 3) * .8)]; }; };
/** A list that never runs out: the wall and its first people, then rounds of everything that the wave allows. Styles lean to one side. */
export function endlessPlan(map, style = 'even') {
  const { z, xs } = line(map), mid = [...xs].sort((a, b) => Math.abs(a) - Math.abs(b)), back = Math.max(-2, z - 2.2), bow = ranks(back, 1.3), hold = ranks(Math.max(-4, z - 3.6), 1), bell = ranks(-4.6, 1), out = [];
  const add = (from, kind, n) => { for (let i = 0; i < n; i++) out.push(from(kind)); }, wall = (kind, dz) => out.push(...mid.map(x => [kind, x, z + dz]));
  add(bow, 'archer', 2); add(bell, 'guard', 2); wall('post', 0); add(bow, 'archer', 2); add(bell, 'guard', 2); out.push(['mason', 1.6, -4]);
  for (let i = 0; i < 9; i++) {
    const shoot = style === 'bows' ? 4 : style === 'blades' ? 1 : 2, strike = style === 'blades' ? 4 : style === 'bows' ? 1 : 2;
    add(bow, 'archer', shoot); add(bell, 'guard', strike); if (i < 3) wall('post', -.9 * (i + 1));
    // walls are what gives people room, so a short front goes on with a second line nearer the bell, or money buys nobody
    else if (mid.length * (i + 1) < 100 && z - 4.5 - .9 * (i - 3) > -.5) wall('post', -4.5 - .9 * (i - 3));
    add(bell, 'knight', strike >> 1 || 1); out.push(['caltrops', mid[(2 * i) % mid.length], z + 1.8]); add(bow, 'crossbow', shoot >> 1 || 1); add(hold, 'pikeman', strike >> 1);
    // blocks in front, one course on the other, for the same reason once the posts are all there
    if (i > 2) { const n = Math.ceil(mid.length * .775 / 1.5), far = i > 5 ? -.9 * 4 - 1.2 : .78; out.push(...Array.from({ length: n }, (_, j) => mid[Math.floor((j + .5) * mid.length / n)]).map(x => ['block', x, Math.max(-.5, z + far)])); }
    if (i < 4) out.push([i % 2 ? 'mangonel' : 'ballista', [0, 3.6, -3.6, 6.4][i], back - 1.9]);
  }
  return out;
}
/** One wave against a castle that cost no more than `credits`. */
export function stand(map, wave, seed, credits, { army = 'classic', style = 'even', difficulty = 'normal' } = {}) {
  const s = shop({ ...newSurvival(difficulty, seed * 101, army, false, map), wave, credits }, endlessPlan(map, style)), r = run(s.blueprint, survivalScenario(s));
  const won = r.result.won, out = { won, spent: Math.round(credits - s.credits), men: s.blueprint.units.length, left: r.sim.survey().units.length, t: Math.round(r.result.tick / 60) }; r.sim.free?.(); return out;
}
/** Halves the gap between what was too little and what was enough. Luck plays a part, so both ends are only near the truth: take several seeds. */
export function need(map, wave, seed, opt, lo = 100, hi = 3200) {
  const tries = []; let at = 250 + 130 * (wave - 1), top = null;
  for (let i = 0; i < 6 && (top === null || top - lo > .12 * top); i++) { const r = stand(map, wave, seed, at, opt); tries.push([at, +r.won, r.men, r.left]); if (r.won) top = at; else lo = at; if (top === null && at >= hi) break; at = Math.round(top === null ? Math.min(hi, at * 1.5) : lo <= 100 ? top * .67 : (lo + top) / 2); }
  return { need: top === null ? null : Math.round(top === lo ? top : (lo + top) / 2), tries };
}
if (process.argv[1]?.endsWith('need.lab.ts')) {
  const [, , part, of, out, maps = '', waves = '3,5,8,12', seeds = '1,2', army = 'classic', styles = 'even', difficulty = 'normal'] = process.argv, jobs = [], key = j => [j.map, j.wave, j.seed, j.army, j.style, j.difficulty].join();
  const done = new Set(existsSync(out) ? readFileSync(out, 'utf8').trim().split('\n').filter(Boolean).map(l => key(JSON.parse(l))) : []);
  for (const seed of seeds.split(',')) for (const wave of waves.split(',')) for (const style of styles.split(',')) for (const map of maps ? maps.split(',') : GROUNDS.map(g => groundOf(g.id).id)) jobs.push({ map, wave: +wave, seed: +seed, army, style, difficulty });
  for (let i = +part; i < jobs.length; i += +of) { const j = jobs[i]; if (done.has(key(j))) continue; const t = performance.now(); appendFileSync(out, JSON.stringify({ ...j, ...need(j.map, j.wave, j.seed, j), ms: Math.round(performance.now() - t) }) + '\n'); }
  process.exit();
}
