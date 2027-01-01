import { clamp, rot } from './math.ts';
import type { Q4, V3 } from './model.ts';

// Use the same twenty steps in combat and in the recorded inspector.
export function nerveLeft(stress: number, limit: number) {
  return Math.round(clamp(1 - stress / limit, 0, 1) * 20) / 20;
}

/** What can shake a fighter. */
export type Fear = 'hurt' | 'fall' | 'others' | 'captain' | 'arrows' | 'stones' | 'fire' | 'breaking' | 'engine' | 'beast';

export const CAPTAIN_RADIUS = 6;

// Distance to the nearest face, including the far end of a fallen beam.
export function closeToFire(offset: V3, rotation: Q4, dims: V3) {
  const [x, y, z, w] = rotation;
  const d = rot([-x, -y, -z, w], offset);
  return Math.hypot(Math.max(0, Math.abs(d[0]) - dims[0] / 2),
    Math.max(0, Math.abs(d[1]) - dims[1] / 2),
    Math.max(0, Math.abs(d[2]) - dims[2] / 2)) < 3.5;
}

// Time and spread are multipliers. Hesitation is a pause in ticks before
// committing to an attack. Fire and low nerve never stack two penalties.
export const COMBAT = {
  steady:    { time: 1,    spread: 1,    hit: 1,    hesitate: 0 },
  inspired:  { time: .94,  spread: .92,  hit: 1.05, hesitate: 0 },
  worried:   { time: 1.04, spread: 1.10, hit: .96,  hesitate: 0 },
  scared:    { time: 1.12, spread: 1.25, hit: .90,  hesitate: 9 },
  terrified: { time: 1.20, spread: 1.40, hit: .82,  hesitate: 15 },
} as const;

export function combatMood(nerve: number, raid: boolean, fire: boolean, captain: boolean) {
  if (raid && nerve <= .25) return 'terrified';
  if (fire || nerve <= .5) return 'scared';
  if (nerve <= .75) return 'worried';
  return captain ? 'inspired' : 'steady';
}

/** Nothing sends these home. */
export const fearless = (type: string) => ['zombie', 'zombear', 'golem', 'necromancer', 'wyvern', 'infernalGolem', 'soulReaper', 'pitLord', 'gargoyle', 'cinderborn'].includes(type);
/** The big ones: the others stand firmer beside them, and take it hard when one is killed. */
export const large = (u: { type: string }) => ['troll', 'siegeGiant', 'golem', 'dornak', 'wyvern', 'zombear', 'infernalGolem', 'pitLord'].includes(u.type);
