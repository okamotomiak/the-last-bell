import { BEAR } from '../../sim/bearCombat.ts';
import { ACT } from '../../sim/golem.ts';
import { UNIT_SPEC, type Fighter } from '../../sim/model.ts';
import { LONGBOW_REACH, REACH, SIGHT } from '../../sim/ranges.ts';
import { baseSpeed, bodyShape, FOLK, isRaiderKind } from '../../sim/roster.ts';
import { RELOAD } from '../../sim/spanning.ts';
import { HZ, TUNE } from '../../sim/tune.ts';

export type CombatStats = { hp: number; speed: number; range: number; interval: number; damage: number };

// One linear scale per axis for all base units. Never fit the scale to the
// current selection. Frequency increases outward, time between attacks falls.
export const radarScale = { hp: 30, speed: 6, range: 40, attacksPerSecond: 2, damage: 5 } as const;
const number = (value: number) => +value.toFixed(2);
export function combatAxes(stats: CombatStats) {
  return [
    { label: 'Health', value: `${stats.hp} HP`, ratio: stats.hp / radarScale.hp },
    { label: 'Speed', value: `${stats.speed.toFixed(1)} m/s`, ratio: stats.speed / radarScale.speed },
    { label: 'Range', value: `${number(stats.range)} m`, ratio: stats.range / radarScale.range },
    { label: 'Attack rate', value: `${number(1 / stats.interval)}/s`, ratio: 1 / stats.interval / radarScale.attacksPerSecond },
    { label: 'Damage', value: `${stats.damage} HP`, ratio: stats.damage / radarScale.damage },
  ];
}

// Fresh units on level ground, ordinary hits before armour, no special moves.
// For units with variable builds, use the roster's standard body size.
function fighter(kind: Fighter, range: number, interval: number, damage: number): CombatStats {
  const pace = isRaiderKind(kind) ? FOLK[kind].pace : 1;
  return { hp: UNIT_SPEC[kind].hp, speed: baseSpeed(TUNE.raiderSpeed, pace, bodyShape(kind).size), range, interval, damage };
}

export const combatProfiles = {
  bear: { hp: BEAR.hp, speed: baseSpeed(TUNE.raiderSpeed, BEAR.pace, bodyShape('warg', true).size),
    range: BEAR.reach, interval: BEAR.swipe / HZ, damage: BEAR.damage },
  // Basic strikes in melee.ts and the ordinary animal bite in Units.hunt.
  dog: { hp: 3, speed: baseSpeed(TUNE.raiderSpeed, 2.04, 0), range: 1.06, interval: 43 / HZ, damage: 1 },
  guard: fighter('guard', 1.35, 56 / HZ, 1),
  knight: fighter('knight', 1.35, 50 / HZ, 2),
  archer: fighter('archer', REACH, 2.88, 1),
  longbow: fighter('longbow', LONGBOW_REACH, 3.4, 1),
  crossbow: fighter('crossbow', REACH, RELOAD, 3),
  footman: fighter('footman', 1.35, 72 / HZ, 1),
  torch: fighter('torch', 1.35, 72 / HZ, 1),
  bowman: fighter('bowman', SIGHT, 190 / HZ, 1),
  troll: fighter('troll', 2.35, 103 / HZ, 2),
  golem: fighter('golem', 3.5, ACT.strike / HZ, 3),
} satisfies Record<string, CombatStats>;
