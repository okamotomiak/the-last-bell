// The files of everybody who is going to come in this siege, so that they are in the browser's cache before the first of them is in sight.
import type { Scenario } from '../../sim/model.ts';
import { isTower } from '../../sim/belfry.ts';
import { actorName } from './cast.ts';
import { towerLook } from './towers.ts';

const SIEGE = new Set(['catapult', 'trebuchet', 'ram', 'volley']);
/** Who sits on whom, or brings whom along. */
const WITH: Record<string, string[]> = { griffinKnight: ['griffin'], reliefCavalry: ['warhorse'], mountedArcher: ['bayHorse'], horseArcher: ['bayHorse'] };
/** Units without a model of their own. */
const NONE = new Set(['rocks', 'ballista', 'mangonel', 'horseArcher', 'dwarf']);

export function expectedFiles(s: Pick<Scenario, 'groups' | 'engines'>): string[] {
  const out = new Set<string>(), actor = (n: string) => { if (!NONE.has(n)) out.add(`/actors/${n}.glb`); };
  for (const g of s.groups) { const type = g.type ?? 'axeman'; for (let i = 0; i < 12; i++) actor(actorName(type as Parameters<typeof actorName>[0], (i * .618) % 1)); for (const n of WITH[type] ?? []) actor(n); }
  if (s.engines?.length) actor('crew');
  for (const e of s.engines ?? []) { if (isTower(e.type)) out.add(`/siege/${towerLook(e.type, (e as { storeys?: number }).storeys).model}.glb`); else if (SIEGE.has(e.type)) out.add(`/siege/${e.type}.glb`); }
  return [...out];
}

/** What the first yard asks for whichever it is, besides its ground and equipment, which the title unpacks. */
export const YARD = ['/kit/engines.glb', '/kit/people.glb', '/siege/catapult.glb', '/fx/fire.webp', '/fx/smoke.webp'];
