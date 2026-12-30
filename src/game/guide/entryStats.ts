import { BEAR } from '../../sim/bearCombat.ts';
import type { Entry, Fact } from './entries.ts';
import { statIcons } from './statIcons.ts';

export type ScoreFacts = { score: string; perCredit?: string };
export type Measure = { label: string; value: string; image: string };
const story = (key: string) => '/ui/guide/story/' + key + '.webp';
const headings: Record<string, string> = {
  Cost: '/ui/guide/bear/coins.webp',
  'Before ties': '/ui/guide/bear/coins.webp',
  'Wave cost': story('flag'),
  'With crew': story('flag'),
  Weight: '/ui/guide/bear/weight.webp',
  Health: '/ui/guide/bear/heart.webp',
};
const intervals = new Set(['Shoots every', 'Throws every', 'Swings every', 'Between rocks']);
const availability = ['In Survival', 'In the Long Siege', 'Unlocked by', 'Found in', 'Works in'];

function primary(label: string, value: string, id: string): Measure {
  let image = headings[label];
  if (label === 'Cost' && value.includes('wood')) image = '/ui/build/beam.webp';
  if (label === 'Cost' && value.includes('food')) image = '/ui/build/farm.webp';
  const names: Record<string, string> = {
    'Before ties': 'Cost before ties',
    'With crew': 'Wave cost with crew',
    Weight: id === 'batSwarm' ? 'Weight per bat' : 'Weight',
    Health: id === 'batSwarm' ? 'Health per bat' : 'Health',
  };
  return { label: names[label] ?? label, value, image };
}

// Short icon strips keep a fixed reading order. Retain the individual labels
// on contextual facts (e.g. the load of a rope versus the weight of a rock).
export function entryStats(entry: Entry) {
  const top: Measure[] = [], stats: Measure[] = [], more: Fact[] = [], modes: Fact[] = [];
  const facts = new Map(entry.facts);
  // Summoned allies and mounts come with a call or a rider. Showing the
  // zero enemy-budget charge next to the hire price is misleading.
  if (entry.group === 'people' && facts.get('Wave cost') === '0 points') {
    facts.delete('Wave cost');
    if (facts.get('Kill XP') === '0') facts.delete('Kill XP');
  }
  for (const key of Object.keys(headings)) {
    const value = facts.get(key);
    if (value) {
      top.push(primary(key, value, entry.id));
      facts.delete(key);
    }
  }
  for (const [key, image] of Object.entries(statIcons)) {
    const label = key === 'Attack interval' ? entry.facts.find(([k]) => intervals.has(k))?.[0] ?? key : key;
    const value = facts.get(label);
    if (value) {
      stats.push({ label, image, value });
      facts.delete(label);
    }
  }
  if (entry.id === 'bear' || entry.id === 'zombear') {
    const label = 'Damage against a braced target';
    stats.push({ label, image: statIcons[label], value: (entry.id === 'bear' ? BEAR.bracedDamage : 2) + ' HP' });
  }
  for (const key of availability) {
    const value = facts.get(key);
    if (value) {
      modes.push([key, value]);
      facts.delete(key);
    }
  }
  // The radar and its disclosure share these facts. Don't repeat them in the detail list.
  const score = facts.get('Power score');
  const power: ScoreFacts | undefined = score ? { score, perCredit: facts.get('Power score / cost') } : undefined;
  facts.delete('Power score');
  facts.delete('Power score / cost');
  for (const fact of facts) more.push(fact);
  return { top, stats, more, modes, power };
}

// Shared labels use the same pictures everywhere. Unusual properties keep
// their text instead of guessing at a symbol.
export const detailImages: Record<string, string> = {
  Size: story('size'), Sizes: story('size'), Height: story('size'), Length: story('size'), Opening: story('size'),
  Storeys: '/ui/guide/tower.webp', 'Wall height': '/ui/build/timberWall.webp', 'Moat width': '/ui/build/moat.webp',
  Workers: '/ui/guide/villager.webp', Crew: '/ui/units/crew.webp',
  'Kill XP': '/ui/guide/promotions.webp', Army: story('flag'),
  'Goes up in': statIcons['Attack interval'], 'Lets go at': story('loose'),
  'In Survival': '/ui/build/watchtower.webp', 'In the Long Siege': '/ui/guide/trebuchet.webp',
  'Unlocked by': story('key'), 'Works in': story('scroll'), 'Found in': story('scroll'),
  'Plate armour': story('shield'), 'Cable reach': statIcons.Range, 'High volleys': statIcons.Range,
  'Stones': '/ui/build/wedge.webp', 'Logs': story('logs'), 'Weight per rock': '/ui/build/rocks.webp',
  'Slows to': story('slow'), 'Trip line': '/ui/build/trip.webp',
  'Turns': '/ui/build/turn.webp', 'Stone': '/ui/build/rocks.webp', 'Breaks after': story('break'),
  'Holds for': statIcons['Attack interval'], 'Wound': statIcons.Damage, 'Burn': story('fire'),
  'Lit by': story('torch'), 'Put out by': story('water'),
};
