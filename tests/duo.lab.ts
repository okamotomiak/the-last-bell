// How hard the pairs hit five castles, against what the other commanders send for the same money. The fit of each pair in commander.ts is set from this.
// for i in 0 1 2; do node --experimental-strip-types tests/duo.lab.ts $i out$i.jsonl & done (also WAVE, CREDITS, SEEDS, PLANS, ARMY, WHO, PARTS; a battle takes about 35 s)
// @ts-nocheck
import { appendFileSync } from 'node:fs';
const { PLANS, shop } = await import('./survival.lab.ts'), S = await import('../src/sim/survival.ts'), C = await import('../src/sim/commander.ts'), { run } = await import('./lab.ts');
const part = +process.argv[2], out = process.argv[3], wave = +(process.env.WAVE ?? 8), credits = +(process.env.CREDITS ?? 1000);
const plans = { timber: PLANS.timber, stone: PLANS.stone, mixed: PLANS.mixed, field: PLANS.field, crag: PLANS.crag };
const seedOf = (style, seed) => { for (let k = 0, i = 1; ; i++) if (C.styleOf(i, 2) === style && ++k === seed) return i; };
const jobs = []; for (const seed of (process.env.SEEDS ?? '1,2').split(',').map(Number)) for (const plan of (process.env.PLANS ?? Object.keys(plans).join()).split(',')) for (const army of (process.env.ARMY ?? 'classic,fantasy').split(',')) for (const who of (process.env.WHO ?? 'pair0,pair1,engineer,rider,butcher').split(',')) jobs.push([seed, plan, army, who]);
const both = { classic: [...C.DUOS.classic], fantasy: [...C.DUOS.fantasy] };
for (let j = part; j < jobs.length; j += +(process.env.PARTS ?? 3)) {
  const [seed, plan, army, who] = jobs[j], pair = who.startsWith('pair'), at = seedOf(pair ? 'pair' : who, seed);
  C.DUOS[army].splice(0, 9, ...(pair ? [both[army][+who[4]]] : both[army]));
  let s = { ...S.newSurvival('normal', at, army), wave, credits, stones: 160 }; s = shop(s, plans[plan]);
  s = { ...s, scouted: C.scout(s.blueprint.pieces, s.blueprint.units), rival: { n: 2 }, intel: { returns: {}, best: 'footman', threat: 'arrows', side: 'left', waves: 5, n: 2, fresh: true } };
  const sc = S.survivalScenario(s), r = run(s.blueprint, sc), left = r.sim.survey(), t = r.result.tick / 60, lost = !r.result.won, men = 1 - left.units.length / s.blueprint.units.length, bits = 1 - left.pieces.length / Math.max(1, s.blueprint.pieces.length), next = S.applyResult(s, { won: true, reason: '', tick: r.result.tick, events: r.events, survey: left });
  appendFileSync(out, JSON.stringify({ seed, plan, army, who, sent: Object.fromEntries(sc.groups.map(g => [g.type, g.count])), engines: sc.engines.length, lost, t: Math.round(t), men: +men.toFixed(2), bits: +bits.toFixed(2), study: next.intel?.sent, harm: +((lost ? 1 + (1 - t / 120) * .5 : 0) + men * .7 + bits * .5).toFixed(2), ms: Math.round(r.ms) }) + '\n'); r.sim.free?.();
}
process.exit();
