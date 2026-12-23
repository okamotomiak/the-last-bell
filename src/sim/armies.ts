import type { RaiderType } from './model.ts';

export const ARMIES = ['classic', 'zombies', 'fantasy'] as const;
export type Army = typeof ARMIES[number];
export const armyName = { classic: 'Classic', zombies: 'Zombie horde', fantasy: 'Fantasy' };
export function readArmy(value: unknown): Army {
  if (value === undefined) return 'classic';
  if (value === 'classic' || value === 'zombies' || value === 'fantasy') return value;
  throw new Error('Unknown attacking army.');
}
export function scoreKey(level: string, army: Army = 'classic') {
  return army === 'classic' ? level : army + '-' + level;
}

// Keep the cost of a crowded yard bounded. Later ranks wait off the field.
export const RAID_LIMIT = 150;
export const ENGINE_LIMIT = 8;
export const MIXED_WAVE_LIMIT = 300;

export function creatures(army: Exclude<Army, 'classic'>, n: number, level: 'easy' | 'normal' | 'hard', village: boolean) {
  const scale = { easy: .75, normal: 1, hard: 1.28 }[level];
  const size = village ? (3 + n * 1.65) * (n % 5 === 0 ? 1.45 : 1) : 7 + n * 2.7;
  const budget = size * scale;
  const people: Partial<Record<RaiderType, number>> = {};
  if (army === 'zombies') {
    people.zombie = Math.max(5, Math.round(budget * 1.48));
    return people;
  }

  // Keep the first sightings. Later, whole companies of giants arrive on
  // milestone waves. Both endless modes reach the same giant assault at 60.
  const first = village ? 8 : 6;
  const surge = n % 10 === 0;
  const milestone = surge && n >= 60;
  const ranks = Math.min(1, (n / 60) ** 1.65);
  const giants = n >= first && (surge || n % (village ? 4 : 3) === 0 || n >= 20);
  const golems = !giants ? 0 : milestone ? 20 : Math.min(19, Math.max(1,
    Math.round(20 * ranks * (surge ? 1 : .55) * Math.min(1, scale))));
  const trolls = n < (village ? 3 : 2) ? 0 : milestone ? 10 :
    Math.min(10, 1 + Math.floor(n / 6), Math.floor(budget / 5));
  // Keep escorts even on the biggest waves. Replace some footmen with
  // armoured orcs as the campaign goes on.
  const escort = Math.max(n >= 3 ? 5 : n >= 2 ? 4 : 3, Math.round(budget * .55));
  const troops = Math.min(MIXED_WAVE_LIMIT - trolls - golems,
    Math.max(escort, Math.round(budget - trolls * 3 - golems * 8)));
  const bows = n >= 2 ? Math.max(1, Math.floor(troops / 6)) : 0;
  const shields = n >= 3 ? Math.max(1, Math.floor(troops / 7)) : 0;
  people.footman = Math.max(1, Math.floor(troops / (3 + Math.min(3, Math.floor(n / 15)))));
  people.warg = Math.max(1, Math.floor(troops / 5));
  people.orc = troops - people.footman - bows - shields - people.warg;
  if (bows) people.bowman = bows;
  if (shields) people.shield = shields;
  if (trolls) people.troll = trolls;
  if (golems) people.golem = golems;
  return people;
}
