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

/** Zombies that stay away for each zombie bear in a wave. */
export const BEAR = 5;
// Keep the existing population limits. A large wave buys tougher creatures
// once the yard is full. The village starts with only one guard.
export function creatures(army: Exclude<Army, 'classic'>, n: number, level: 'easy' | 'normal' | 'hard', village: boolean) { return horde(army, n, level, village).people; }
/** A wave of creatures, and in a Long Siege the strength left over once the yard is full. */
export function horde(army: Exclude<Army, 'classic'>, n: number, level: 'easy' | 'normal' | 'hard', village: boolean) {
  const scale = { easy: .75, normal: 1, hard: 1.28 }[level];
  const size = village ? (3 + n * 1.65) * (n % 5 === 0 ? 1.45 : 1) : 7 + n * 2.7;
  let budget = size * scale; const limit = army === 'zombies' ? 60 : village ? 30 : 45;
  const people: Partial<Record<RaiderType, number>> = {}; let left = 0;
  if (army === 'zombies') {
    // Zombie bears join from the fourth wave, a few at a time. Each takes the place of BEAR zombies.
    const bears = n < 4 ? 0 : Math.min(5, 1 + Math.floor((n - 4) / 3));
    people.zombie = Math.max(5, Math.min(limit, Math.max(5, Math.round(budget * 1.48))) - bears * BEAR); if (bears) people.zombear = bears;
    left = Math.max(0, budget * 1.48 - limit) / 1.48;
  }
  else {
    // A golem comes with every third late wave (every fourth to a village), and the rest of the wave pays for it.
    const golems = (village ? n >= 8 && n % 4 === 0 : n >= 6 && n % 3 === 0) ? Math.min(3, 1 + Math.floor(n / 15), Math.floor(budget / 16)) : 0;
    budget -= golems * 8;
    const trolls = n < (village ? 3 : 2) ? 0 : Math.min(5, 1 + Math.floor(n / 5), Math.floor(budget / 5));
    const troops = Math.min(limit - trolls - golems, Math.max(n >= 3 ? 5 : n >= 2 ? 4 : 3, Math.round(budget - trolls * 3)));
    const bows = n >= 2 ? Math.max(1, Math.floor(troops / 6)) : 0;
    const shields = n >= 3 ? Math.max(1, Math.floor(troops / 7)) : 0;
    people.footman = Math.max(1, Math.floor(troops / 3));
    people.warg = Math.max(1, Math.floor(troops / 5));
    people.orc = troops - people.footman - bows - shields - people.warg;
    if (bows) people.bowman = bows;
    if (shields) people.shield = shields;
    if (trolls) people.troll = trolls;
    if (golems) people.golem = golems;
    // a full Long Siege yard trades footmen for orcs, then orcs for trolls, before anyone gets tougher
    left = Math.max(0, budget - trolls * 3 - troops);
    if (village) { while (left >= 1 && people.footman! > 2) { people.footman!--; people.orc!++; left--; } while (left >= 3 && people.orc! > 2 && (people.troll ?? 0) < 10) { people.orc!--; people.troll = (people.troll ?? 0) + 1; left -= 3; } }
  }
  return { people, left };
}
