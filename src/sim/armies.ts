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

// Keep the existing population limits. A large wave buys tougher creatures
// once the yard is full. The village starts with only one guard.
export function creatures(army: Exclude<Army, 'classic'>, n: number, level: 'easy' | 'normal' | 'hard', village: boolean) {
  const scale = { easy: .75, normal: 1, hard: 1.28 }[level];
  const size = village ? (3 + n * 1.65) * (n % 5 === 0 ? 1.45 : 1) : 7 + n * 2.7;
  const budget = size * scale, limit = village ? 30 : 45;
  const people: Partial<Record<RaiderType, number>> = {};
  if (army === 'zombies') people.zombie = Math.min(limit, Math.max(5, Math.round(budget * 1.48)));
  else {
    const trolls = n < (village ? 3 : 2) ? 0 : Math.min(5, 1 + Math.floor(n / 5), Math.floor(budget / 5));
    const troops = Math.min(limit - trolls, Math.max(n >= 3 ? 5 : n >= 2 ? 4 : 3, Math.round(budget - trolls * 3)));
    const bows = n >= 2 ? Math.max(1, Math.floor(troops / 6)) : 0;
    const shields = n >= 3 ? Math.max(1, Math.floor(troops / 7)) : 0;
    people.footman = Math.max(1, Math.floor(troops / 3));
    people.warg = Math.max(1, Math.floor(troops / 5));
    people.orc = troops - people.footman - bows - shields - people.warg;
    if (bows) people.bowman = bows;
    if (shields) people.shield = shields;
    if (trolls) people.troll = trolls;
  }
  return people;
}
