// Share the actual battlefields without carrying over missions, research, or wave economies.
import { CAMPAIGN } from '../sim/campaign.ts';
import { FORTS } from '../sim/challenges/castles.ts';
import { LONG_GROUNDS, type LongMap } from '../sim/longMaps.ts';
import type { Scenario } from '../sim/model.ts';
import { CHALLENGES, SCENARIOS, TRIAL_YARDS } from '../sim/scenarios.ts';
import { survivalField } from '../sim/survival.ts';
import { GROUNDS, type SurvivalMap } from '../sim/survivalMaps.ts';
import { landOf } from '../sim/village.ts';

// Keep existing save keys. Several modes have a yard, a ford or a frost map.
export type Location = 'yard' | keyof typeof FORTS | `survival-${SurvivalMap}` | `long-${LongMap}` | `challenge-${string}` | `campaign-${string}`;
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
export const LOCATION_GROUPS: { label: string; maps: Site[] }[] = [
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
