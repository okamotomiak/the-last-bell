// How many of one kind it takes, beside fifteen footmen, before a castle falls. Fewer for the money means the price is too low.
// for i in 0 1 2 3; do node --experimental-strip-types tests/break-even.lab.ts $i 4 out$i.jsonl imp,orc,troll 1,2 & done
// The army is doubled until the castle falls, then the gap is halved. `need` is the least that won, null if CAP points (prices of roster.ts) were not enough.
// @ts-nocheck
import { appendFileSync } from 'node:fs';
const { PLANS, shop } = await import('./survival.lab.ts'), S = await import('../src/sim/survival.ts'), A = await import('../src/sim/armies.ts'), { run } = await import('./lab.ts');
const [, , part, of, out, kinds, seeds = '1,2', yards = 'timber,stone,mixed,guards'] = process.argv, CAP = 420;
const guards = Array.from({ length: 9 }, (_, i) => ({ unit: ['guard', -3 + i * .8, -3 - (i % 2)] })), plans = { ...PLANS, guards };
const jobs = []; for (const seed of seeds.split(',')) for (const y of yards.split(',')) for (const k of kinds.split(',')) jobs.push([+seed, y, k]);
for (let j = +part; j < jobs.length; j += +of) {
  const [seed, y, k] = jobs[j], s = shop({ ...S.newSurvival('normal', seed), wave: 6, credits: 620 }, plans[y]), most = Math.floor(CAP / A.TROOP_COST[k]);
  const falls = n => {
    const sc = S.survivalScenario(s); sc.groups = [{ type: 'footman', count: y === 'guards' ? 3 : 15, t: 1 }, { type: k, count: n, t: 0 }]; sc.engines = []; sc.weather = { sky: 'day', rain: 0, wind: [0, 0] };
    const r = run(s.blueprint, sc), lost = !r.result.won; r.sim.free?.(); return lost;
  };
  let lo = 0, hi = 1, need = null; for (;;) { if (falls(hi)) { need = hi; break; } lo = hi; if (hi >= most) break; hi = Math.min(most, hi * 2); }
  while (need && need - lo > Math.max(1, need * .1)) { const m = (need + lo) >> 1; if (falls(m)) need = m; else lo = m; }
  appendFileSync(out, JSON.stringify({ seed, yard: y, k, price: A.TROOP_COST[k], need, most }) + '\n');
}
process.exit();
