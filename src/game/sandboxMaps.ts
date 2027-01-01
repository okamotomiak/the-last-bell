// Share the actual battlefields without carrying over missions, research, or wave economies.
import { CAMPAIGN } from '../sim/campaign.ts';
import { FORTS } from '../sim/challenges/castles.ts';
import { LONG_GROUNDS, type LongMap } from '../sim/longMaps.ts';
import { plan, row } from '../sim/layout.ts';
import type { Scenario } from '../sim/model.ts';
import { CHALLENGES, SCENARIOS, TRIAL_YARDS } from '../sim/scenarios.ts';
import { survivalField } from '../sim/survival.ts';
import { GROUNDS, groundOf, type SurvivalMap } from '../sim/survivalMaps.ts';
import { landOf } from '../sim/village.ts';

// Keep existing save keys. Several modes have a yard, a ford or a frost map.
export type Location = 'yard' | 'infernal' | keyof typeof FORTS | `survival-${SurvivalMap}` | `long-${LongMap}` | `challenge-${string}` | `campaign-${string}`;
type Field = Pick<Scenario, 'terrain' | 'moats' | 'yard' | 'build' | 'entry' | 'bell' | 'ring' | 'markY'
  | 'land' | 'scenery' | 'view' | 'fixed' | 'hills' | 'steep' | 'snow' | 'ground' | 'longMap' | 'campaignSite'>;
interface Site {
  id: Location;
  name: string;
  field: Field;
  starter?: Scenario['starter'];
  weather?: Scenario['weather'];
}
function site(id: Location, source: Scenario, name = source.name): Site {
  const { terrain, moats, yard, build, entry, bell, ring, markY, land, scenery, view, fixed, hills, steep, snow } = source;
  return { id, name, starter: source.starter, weather: source.weather, field: { terrain, moats, yard, build, entry, bell, ring, markY, land, scenery, view, fixed, hills, steep, snow } };
}
const challenge = (id: string) => site(`challenge-${id}`, SCENARIOS[id]);
// A separate Sandbox slot keeps this starter and any edits out of the player's yard.
// The archers stand high enough for the Golem to pick them over the front rank.
function infernalField(): Site {
  const field = survivalField(groundOf('shelf'));
  field.entry = { x0: -7, x1: 7, z0: 17, z1: 20.5 };
  field.build.z1 = 7;
  const starter = plan({ ...SCENARIOS.sandbox, terrain: field.terrain, seed: 829 }, [
    ...row('post', 6, -4.8, .48, 2), ...row('post', 6, 2.4, .48, 2),
  ], 'rope', [
    ['archer', -3.6, -.25], ['archer', -2.4, -.25], ['archer', -1.2, -.25],
    ['archer', 1.2, -.25], ['archer', 2.4, -.25], ['archer', 3.6, -.25],
    ['guard', -5.4, 1.6], ['guard', 5.4, 1.6], ['knight', -.6, 1.6], ['knight', .6, 1.6],
    ['guard', -1, -4.4], ['guard', 1, -4.4],
  ]);
  return { id: 'infernal', name: 'Infernal Host', field, starter };
}
export const LOCATION_GROUPS: { label: string; maps: Site[] }[] = [
  { label: 'Example battle', maps: [infernalField()] },
  { label: 'Castles', maps: (Object.keys(FORTS) as (keyof typeof FORTS)[]).map(id => site(id, FORTS[id])) },
  { label: 'Survival', maps: GROUNDS.map(g => ({ id: `survival-${g.id}`, name: g.name, field: { ...survivalField(g), ground: g.id } })) },
  { label: 'The Long Siege', maps: LONG_GROUNDS.map(g => {
    const map = site(`long-${g.id}`, landOf(g.id), g.name);
    // The village buildings and workers need an economy and do not belong in Sandbox.
    map.starter = undefined;
    map.field.longMap = g.id;
    return map;
  }) },
  { label: 'Campaign', maps: Object.values(CAMPAIGN).map(s => {
    const map = site(`campaign-${s.id}`, s);
    map.field.campaignSite = s.id;
    return map;
  }) },
  { label: 'Challenges', maps: CHALLENGES.filter(id => !Object.hasOwn(FORTS, id) && !TRIAL_YARDS.includes(id)).map(challenge) },
  { label: 'Trap trials', maps: TRIAL_YARDS.map(challenge) },
];
const sites = new Map(LOCATION_GROUPS.flatMap(g => g.maps.map(m => [m.id, m] as const)));
export const LOCATIONS: Location[] = ['yard', ...sites.keys()];
export const siteOf = (id?: Location) => id && sites.get(id);
export const locationName = (id: Location) => siteOf(id)?.name ?? 'Your yard';

const searchable = (text: string) => text.toLowerCase().replace(/['’]/g, '');
const choices: { label: string; maps: Pick<Site, 'id' | 'name'>[] }[] = [
  { label: 'Sandbox', maps: [{ id: 'yard', name: locationName('yard') }] },
  ...LOCATION_GROUPS,
];

/** Match parts of a map name and its mode, in any order. */
export function findLocations(query: string) {
  const terms = searchable(query).trim().split(/\s+/);
  return choices.map(({ label, maps }) => ({
    label,
    maps: maps.filter(map => {
      const text = searchable(label + ' ' + map.name);
      return terms.every(term => text.includes(term));
    }),
  })).filter(group => group.maps.length);
}
