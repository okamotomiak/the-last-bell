import type { InfernalKind } from './roster.ts';

// Uninjured base values, before morale. The Gargoyle strikes on the dive,
// the Cinderborn spends its one attack when its fuse runs out.
export const INFERNAL_MELEE = {
  imp:           { reach: 1.35, ticks: 54, damage: 1 },
  hellhound:     { reach: 1.35, ticks: 49, damage: 1 },
  cinderborn:    { reach: 2.7, ticks: 60, damage: 2 },
  chainFiend:    { reach: 1.68, ticks: 83, damage: 2 },
  gargoyle:      { reach: .75, ticks: 260, damage: 1 },
  succubus:      { reach: 1.35, ticks: 72, damage: 1 },
  hellsmith:     { reach: 1.5, ticks: 90, damage: 2 },
  infernalGolem: { reach: 2.14, ticks: 102, damage: 3 },
  soulReaper:    { reach: 1.85, ticks: 78, damage: 2 },
  pitLord:       { reach: 2.1, ticks: 94, damage: 3 },
} as const satisfies Record<InfernalKind, { reach: number; ticks: number; damage: number }>;

export const INFERNAL_HIT = .72;
export const BELFRY = { hp: 6, min: 4, max: 22, windup: 90, reload: 150, roll: 21 } as const;
export const HOOK = { range: 6, ticks: 60, cooldown: 420 } as const;
export const CALL = { range: 10, ticks: 75, cooldown: 360, spell: 120 } as const;
export const SOULS = { range: 8, max: 6 } as const;
/** How hard the big ones hit timber. A troll does 3.8. The smith's hammer is made for it, the jailer's hands are not. */
export const WRECK: Partial<Record<string, number>> = { chainFiend: 1.2, hellsmith: 3, infernalGolem: 5.4 };
