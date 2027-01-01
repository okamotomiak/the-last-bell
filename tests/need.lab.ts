// How much castle each survival ground asks for: fights one wave with castles of several fixed sums, and `even` finds the sum that holds half of the raids.
// node --experimental-strip-types tests/need.lab.ts <part> <of> <out.jsonl> [wave:sum/sum,...] [seeds 1,2,3,4] [difficulty] [army] [maps]
// Start one process per core, each with its own part and file. Battles that are already in the file are skipped.
// Every castle is fresh, so there are no veterans, scars or scouts in it: compare the grounds with each other, and do not read the sums as what a person needs.
// @ts-nocheck
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { run } from './lab.ts';
import { line, shop } from './purse.lab.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { GROUNDS } from '../src/sim/survivalMaps.ts';

/** People beside each other behind the line, the middle first, in ranks of eight. */
const ranks = (z, step) => { let n = 0; return kind => { const i = n++, at = i % 8; return [kind, (at % 2 ? 1 : -1) * Math.ceil(at / 2) * step + (i >> 3) * .4, Math.max(-9, z - (i >> 3) * .8)]; }; };
/** Great stones side by side across every opening, the middle first. They never overlap, or `shop` would pile them into towers that fall on the bell. */
export function stones(xs) {
  const spans = []; for (const x of [...xs].sort((a, b) => a - b)) { const s = spans.at(-1); if (s && x - s[1] < 1) s[1] = x; else spans.push([x, x]); }
  return spans.flatMap(([a, b]) => { const n = Math.floor((b - a + .42) / 1.42), from = (a + b) / 2 - (n - 1) * .71; return Array.from({ length: n }, (_, i) => +(from + i * 1.42).toFixed(3)); }).sort((a, b) => Math.abs(a) - Math.abs(b));
}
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
    add(bell, 'knight', strike >> 1 || 1); out.push(['caltrops', mid[(2 * i) % mid.length], z + 4]); add(bow, 'crossbow', shoot >> 1 || 1); add(hold, 'pikeman', strike >> 1);
    // stones for the same reason once the posts are all there: a course in front, one on top of it, then the same again further out
    if (i > 2) out.push(...stones(xs).map(x => ['block', x, Math.max(-.5, z + .78 + .75 * (i - 3 >> 1))]));
    if (i < 4) out.push([i % 2 ? 'mangonel' : 'ballista', [0, 3.6, -3.6, 6.4][i], back - 1.9]);
  }
  // a line far out is short and soon full, so what is left buys a second one right across the yard, and the people it makes room for
  if (z > 5) for (let i = 0; i < 4; i++) { out.push(...Array.from({ length: 30 }, (_, j) => ['post', (j % 2 ? 1 : -1) * (.39 + (j >> 1) * .775), 1.2 - .9 * i])); add(bell, 'knight', 3); add(bow, 'archer', 4); add(bell, 'guard', 3); }
  return out;
}
/** One wave against a castle that cost no more than `credits`. */
export function stand(map, wave, seed, credits, { army = 'classic', style = 'even', difficulty = 'normal' } = {}) {
  const s = shop({ ...newSurvival(difficulty, seed * 101, army, false, map), wave, credits }, endlessPlan(map, style), true), r = run(s.blueprint, survivalScenario(s));
  const out = { won: r.result.won, reason: r.result.reason, spent: Math.round(credits - s.credits), men: s.blueprint.units.length, left: r.sim.survey().units.length, t: Math.round(r.result.tick / 60) }; r.sim.free?.(); return out;
}
/** The sum that holds half of the raids, for every ground. More money does not always win, because a single stone can bring the bell down, so this fits one
 * curve through all the wins and losses of a wave. The steepness is shared, so a ground with few battles still gets a fair place. `off` is the error of each sum. */
export function even(rows) {
  const maps = [...new Set(rows.map(r => r.map))], n = maps.length + 1, w = Array(n).fill(0), mid = Math.log(rows.reduce((s, r) => s + r.credits, 0) / rows.length); w[n - 1] = 2; let H;
  const solve = (A, b) => { A = A.map((r, i) => [...r, ...b[i]]); for (let i = 0; i < n; i++) { const d = A[i][i]; A[i] = A[i].map(v => v / d); for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i]; A[j] = A[j].map((v, k) => v - f * A[i][k]); } } return A.map(r => r.slice(n)); };
  for (let t = 0; t < 60; t++) {
    // a light pull to the middle keeps a ground that was always held, or never, at a finite sum
    const g = w.map((v, i) => i < n - 1 ? -.15 * v : -.05 * (v - 2)); H = w.map((_, i) => w.map((_, j) => i === j ? i < n - 1 ? .15 : .05 : 0));
    for (const r of rows) { const m = maps.indexOf(r.map), x = Math.log(r.credits) - mid, p = 1 / (1 + Math.exp(-(w[m] + w[n - 1] * x))), v = p * (1 - p); g[m] += +r.won - p; g[n - 1] += (+r.won - p) * x; H[m][m] += v; H[m][n - 1] += v * x; H[n - 1][m] += v * x; H[n - 1][n - 1] += v * x * x; }
    const d = solve(H, g.map(v => [v])); d.forEach((v, i) => { w[i] += Math.max(-1, Math.min(1, v[0])); });
  }
  const C = solve(H, H.map((_, i) => H.map((_, j) => +(i === j)))), b = w[n - 1];
  return Object.fromEntries(maps.map((m, i) => { const all = rows.filter(r => r.map === m); return [m, { need: Math.round(Math.exp(mid - w[i] / b)), off: +(Math.sqrt(C[i][i]) / b).toFixed(2), held: all.filter(r => r.won).length, of: all.length }]; }));
}
const STYLES = ['even', 'bows', 'blades'];
if (process.argv[1]?.endsWith('need.lab.ts')) {
  const [, , part, of, out, spends = '4:400/550/700,8:900/1200/1500', seeds = '1,2,3,4', difficulty = 'normal', army = 'classic', maps = ''] = process.argv, rows = existsSync(out ?? '') ? readFileSync(out, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [], key = j => [j.map, j.wave, j.credits, j.seed, j.army, j.difficulty].join(), done = new Set(rows.map(key)), jobs = [];
  for (const seed of seeds.split(',')) for (const s of spends.split(',')) for (const c of s.split(':')[1].split('/')) for (const map of maps ? maps.split(',') : GROUNDS.map(g => g.id)) jobs.push({ map, wave: +s.split(':')[0], credits: +c, seed: +seed, army, difficulty, style: STYLES[seed % 3] });
  for (let i = +part; i < jobs.length; i += +of) { const j = jobs[i]; if (done.has(key(j))) continue; const t = performance.now(); appendFileSync(out, JSON.stringify({ ...j, ...stand(j.map, j.wave, j.seed, j.credits, j), ms: Math.round(performance.now() - t) }) + '\n'); }
  process.exit();
}
