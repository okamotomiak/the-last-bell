// The commander who attacks twice, against a castle with one spiked gap and one with a gap on each side.
// node --experimental-strip-types tests/trickster.lab.ts <trickster|butcher> <classic|fantasy> <wave> <seed> [gap|both]
// @ts-nocheck
const { castle, FUNNEL } = await import('./wary.lab.ts'), S = await import('../src/sim/survival.ts'), { run, first } = await import('./lab.ts');
/** The same without the posts that shut the right passage. */
export const BOTH = FUNNEL.filter(i => !(i.put && i.put[0] === 'post' && i.put[1] > 9));
if (process.argv[1].endsWith('trickster.lab.ts')) {
  const [style, army, wave, seed, plan] = process.argv.slice(2), s = castle(army, +wave, +seed, undefined, style, plan === 'both' ? BOTH : FUNNEL), sc = S.survivalScenario(s), ways = { left: new Set(), right: new Set(), front: new Set() };
  const late = [], r = run(s.blueprint, sc, {}, sim => { for (const u of sim.units.list) if (u.side === 'raid' && !u.b.gone && able(u) && u.z < 1 && u.z > 0 && u.vz < -.2) { const w = u.x < -8.6 ? 'left' : u.x > 8.6 ? 'right' : 'front'; if (!ways.left.has(u.id) && !ways.right.has(u.id) && !ways.front.has(u.id)) { ways[w].add(u.id); late.push(`${u.id} ${w} ${Math.round(sim.tick / 60)}`); } } });
  console.log(JSON.stringify({ style, army, wave, seed, plan, feint: sc.feint, groups: sc.groups.map(g => `${g.count} ${g.type} ${g.from ?? ''} ${Math.round(g.t)}`), engines: sc.engines.map(e => e.type), won: r.result.won, t: Math.round(r.result.tick / 60), told: first(r.events, 'muster', /./, /a feint/) / 60, relent: first(r.events, 'muster', /./, /they feared/) / 60, late, ms: Math.round(r.ms) }));
  process.exit();
}
function able(u) { return u.state !== 'down' && u.state !== 'retreat' && u.type !== 'batSwarm'; }
