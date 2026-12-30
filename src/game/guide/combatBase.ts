import { BEAR } from '../../sim/bearCombat.ts';
import { type Animal } from '../../sim/fittings.ts';
import { type FieldKind } from '../../sim/model.ts';
import { baseSpeed, bodyShape, FLIGHT_SPEED, FOLK, isRaiderKind } from '../../sim/roster.ts';
import { HZ, TUNE } from '../../sim/tune.ts';

// The rider's score includes the mount. Both pages use the mount's pace.
export const MOUNT: Partial<Record<FieldKind, 'warhorse' | 'bayHorse' | 'griffin'>> = { reliefCavalry: 'warhorse', mountedArcher: 'bayHorse', griffinKnight: 'griffin' };
export const RIDER: Partial<Record<string, FieldKind>> = Object.fromEntries(Object.entries(MOUNT).map(([rider, mount]) => [mount, rider as FieldKind]));
export const travelsOn = (kind: FieldKind) => MOUNT[kind] ?? kind;
export function travelSpeed(type: FieldKind): number {
  const mount = travelsOn(type);
  const pace = isRaiderKind(mount) ? FOLK[mount].pace : 1;
  return FLIGHT_SPEED[mount] ?? baseSpeed(TUNE.raiderSpeed, pace, bodyShape(mount).size);
}

// Trap animals aren't in UNIT_SPEC. Rate one healthy animal making ordinary
// attacks in reach (sim/units.ts and sim/bearCombat.ts), before charges or packs.
export const animals = {
  bear: { hp: BEAR.hp, speed: baseSpeed(TUNE.raiderSpeed, BEAR.pace, bodyShape('warg', true).size),
    range: BEAR.reach, interval: BEAR.swipe / HZ, damage: BEAR.damage },
  dog: { hp: 3, speed: baseSpeed(TUNE.raiderSpeed, 2.04, 0), range: 1.06, interval: 43 / HZ, damage: 1 },
} satisfies Record<Animal, { hp: number; speed: number; range: number; interval: number; damage: number }>;
