// A castle with one spiked gap, the way players build them: does a wary commander stay out of it, and get in elsewhere?
// node --experimental-strip-types tests/wary.lab.ts <learnt|fresh> <classic|fantasy> <wave> <seed> [ready]
// @ts-nocheck
const { shop } = await import('./survival.lab.ts'), S = await import('../src/sim/survival.ts'), C = await import('../src/sim/commander.ts'), L = await import('../src/sim/scouting.ts'), { run, first, show } = await import('./lab.ts');
const P = (...a) => a.map(put => ({ put })), U = (...a) => a.map(unit => ({ unit })), row = (k, n, x, dx, z) => Array.from({ length: n }, (_, i) => [k, x + i * dx, z]);
/** Rock walls leave two side passages. The front and the right one are shut, the left one is full of spikes. */
export const FUNNEL = [
  ...P(...row('post', 18, -6.59, 0.775, 1.5), ...row('post', 3, 9.2, 0.62, 2)),
  ...P(['caltrops', -9.8, 5.4], ['caltrops', -9.8, 4.1], ['caltrops', -8.2, 5.4], ['caltrops', -9.8, 6.7], ['caltrops', -8.2, 6.7], ['caltrops', -9.8, 2.8]),
  ...U(['archer', -7.9, 1], ['archer', -7.9, 2.1], ['archer', -7.9, 3.2], ['guard', -9.4, 0], ['guard', -10.2, 0], ['guard', -9.8, -0.9], ['archer', -7.9, 0], ['archer', -4.7, -3.5], ['knight', -8.6, -1.4]),
];
/** What a player might do about the warning: a stone wall before the posts, and people by the bell. */
export const READY = [...FUNNEL.slice(0, -9), ...P(...row('stone', 14, -6.5, .96, 2.6), ...row('stone', 13, -6.02, .96, 2.6), ...row('stone', 14, -6.5, .96, 2.6)), ...U(['archer', -7.9, 1], ['archer', 7.9, 1], ['archer', -7.9, 2.1], ['archer', 7.9, 2.1], ['guard', -1.2, -4.5], ['guard', 1.2, -4.5], ['knight', 0, -4], ['guard', -9.4, 0])];
export const seedOf = (style, k) => { for (let i = 1; ; i++) if (C.styleOf(i, 2) === style && --k === 0) return i; };
export function castle(army, wave, seed, graves, style = 'wary', plan = FUNNEL) {
  let s = { ...S.newSurvival('normal', seedOf(style, seed), army), wave, credits: 1500, stones: 90 }; s = shop(s, plan);
  return { ...s, scouted: C.scout(s.blueprint.pieces, s.blueprint.units), rival: { n: 2 }, intel: { returns: {}, best: 'footman', threat: 'traps', side: 'left', waves: 5, n: 2, ...(graves && { graves }) } };
}
if (process.argv[1].endsWith('wary.lab.ts')) {
  const [how, army, wave, seed, plan] = process.argv.slice(2), s = castle(army, +wave, +seed, how === 'learnt' ? [{ x: -9.4, z: 5, times: 2, quiet: 0 }] : undefined, 'wary', plan === 'ready' ? READY : FUNNEL), sc = S.survivalScenario(s), gap = new Set(), seen = new Set();
  const r = run(s.blueprint, sc, {}, sim => { for (const u of sim.units.list) if (u.side === 'raid' && !u.b.gone) { if (u.type !== 'batSwarm' && u.x < -8.6 && u.x > -11 && u.z < 3 && u.z > 1 && (u.vz < -.2)) gap.add(u.id + ' ' + Math.round(sim.tick / 60)); if (u.z < 0 && u.x > -8) seen.add(u.id); } });
  const o = r.sim.study;
  console.log(JSON.stringify({ how, army, wave, seed, built: s.blueprint.pieces.length, men: s.blueprint.units.length, refused: sc.refused, sent: Object.fromEntries(sc.groups.map(g => [g.type, g.count])), engines: sc.engines.map(e => e.type), won: r.result.won, t: Math.round(r.result.tick / 60), gap: [...new Map([...gap].map(g => g.split(' ')).reverse())].map(g => g.join('@')).join(', '), inside: seen.size, lost: 1 + s.blueprint.units.length - r.sim.survey().units.length - 1, relent: first(r.events, 'muster', /./, /feared/) / 60, plans: [...new Set(r.events.filter(e => e.type === 'muster').map(e => `${Math.round(e.tick / 60)} ${e.observed}`))], ladders: r.events.filter(e => e.type === 'ladder-up').length, graves: L.bury(s.intel.graves, o.falls), falls: o.falls.length, ms: Math.round(r.ms) }));
  process.exit();
}
