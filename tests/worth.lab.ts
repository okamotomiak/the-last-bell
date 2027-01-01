// How much each raider and engine hurts five castles for the same money. The commander's WORTH table is set from this.
// for i in 0 1 2; do node --experimental-strip-types tests/worth.lab.ts $i out$i.jsonl & done (about 5 minutes; harm runs from 0 to 2.7)
// @ts-nocheck
import { appendFileSync } from 'node:fs';
const { PLANS, shop } = await import('./survival.lab.ts'), S = await import('../src/sim/survival.ts'), A = await import('../src/sim/armies.ts'), { run } = await import('./lab.ts');
const part = +process.argv[2], out = process.argv[3];
const guards = Array.from({ length: 9 }, (_, i) => ({ unit: ['guard', -3 + i * .8, -3 - (i % 2)] }));
const plans = { timber: PLANS.timber, stone: PLANS.stone, mixed: PLANS.mixed, field: PLANS.field, guards }, K = process.env.KINDS?.split(',') ?? ['footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'batSwarm', 'sapper', 'stealthGrappler', 'mountedArcher', 'orc', 'warg', 'troll', 'powderGoblin', 'harpy', 'necromancer', 'siegeGiant', 'wyvern', 'ram', 'tower', 'trebuchet', 'catapult', 'ballista', 'volley', 'imp', 'hellhound', 'cinderborn', 'chainFiend', 'gargoyle', 'succubus', 'hellsmith', 'infernalGolem', 'soulReaper', 'pitLord'];
const jobs = []; for (const seed of (process.env.SEEDS ?? '1,2').split(',').map(Number)) for (const plan in plans) for (const k of K) jobs.push([seed, plan, k]);
const base = {};
for (let j = part; j < jobs.length; j += +(process.argv[4] ?? 3)) {
  const [seed, plan, k] = jobs[j], [BASE, EXTRA] = { field: [16, 26], guards: [28, 40] }[plan] ?? [100, 140]; let s = base[plan + seed]; if (!s) { s = shop({ ...S.newSurvival('normal', seed), wave: 6, credits: 620 }, plans[plan]); base[plan + seed] = s; }
  const machine = Object.hasOwn(A.MACHINE_COST, k), each = machine ? A.engineCost(k, false) : A.TROOP_COST[k], n = Math.max(1, Math.round(EXTRA / each)), foot = Math.max(3, Math.round((BASE + EXTRA - n * each) / 4)), sc = S.survivalScenario(s);
  sc.groups = [{ type: 'footman', count: foot, t: 1 }, ...(machine ? [] : [{ type: k, count: n, t: 0 }])]; sc.engines = machine ? S.deployment(Array(n).fill(k), s) : []; sc.weather = { sky: 'day', rain: 0, wind: [0, 0] };
  let r; try { r = run(s.blueprint, sc); } catch (e) { appendFileSync(out, JSON.stringify({ seed, plan, k, err: String(e).slice(0, 80) }) + '\n'); continue; }
  const left = r.sim.survey(), t = r.result.tick / 60, lost = !r.result.won, men = 1 - left.units.length / s.blueprint.units.length, bits = 1 - left.pieces.length / Math.max(1, s.blueprint.pieces.length);
  appendFileSync(out, JSON.stringify({ seed, plan, k, n, lost, t: Math.round(t), men: +men.toFixed(2), bits: +bits.toFixed(2), harm: +((lost ? 1 + (1 - t / 120) * .5 : 0) + men * .7 + bits * .5).toFixed(2) }) + '\n'); r.sim.free?.();
}
process.exit();
