import { BEAR } from '../../sim/bearCombat.ts';
import { ACT } from '../../sim/golem.ts';
import { UNIT_SPEC, type FieldKind } from '../../sim/model.ts';
import { LONGBOW_REACH, REACH, SIGHT } from '../../sim/ranges.ts';
import { baseSpeed, bodyShape, FLIGHT_SPEED, FOLK, isRaiderKind, unitMass } from '../../sim/roster.ts';
import { POINT } from '../../sim/pikes.ts';
import { CHARGE, SLAM, SPEAR } from '../../sim/saddle.ts';
import { SMASH } from '../../sim/clubs.ts';
import { TAKES } from '../../sim/irregulars.ts';
import { CLAWS } from '../../sim/zombear.ts';
import { RELOAD } from '../../sim/spanning.ts';
import { HZ, TUNE } from '../../sim/tune.ts';

export type CombatStats = { hp: number; speed: number; range: number; interval: number; damage: number };

// One linear scale per axis for all base units. Never fit the scale to the
// current selection. Frequency increases outward, time between attacks falls.
export const radarScale = { hp: 30, speed: 10, range: 40, attacksPerSecond: 2, damage: 5 } as const;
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


// Use the same build for weight and speed. The roster can also spawn a
// heavier or lighter individual. Riders travel at their mount's pace.
const heavy = (type: FieldKind) => isRaiderKind(type) ? FOLK[type].big >= .5 : type === 'guard' || type === 'knight';
export function travelSpeed(type: FieldKind): number {
  const mount = type === 'mountedArcher' ? 'bayHorse' : type === 'reliefCavalry' ? 'warhorse' : type === 'griffinKnight' ? 'griffin' : type;
  const pace = isRaiderKind(mount) ? FOLK[mount].pace : 1;
  return FLIGHT_SPEED[mount] ?? baseSpeed(TUNE.raiderSpeed, pace, bodyShape(mount, heavy(mount)).size);
}

function fighter(kind: FieldKind, range = 1.35, interval = 72 / HZ, damage = 1): CombatStats {
  return { hp: UNIT_SPEC[kind].hp, speed: travelSpeed(kind), range, interval, damage };
}

// One repeatable attack per profile. Damage is per successful hit, before
// armour. A mount's attack belongs to the mount, not its rider.
export const combatProfiles = {
  archer: fighter('archer', REACH, 2.88),
  longbow: fighter('longbow', LONGBOW_REACH, 3.4),
  crossbow: fighter('crossbow', REACH, RELOAD, 3),
  guard: fighter('guard', 1.35, 56 / HZ),
  knight: fighter('knight', 1.35, 50 / HZ, 2),
  mason: fighter('mason', 1.35, 84 / HZ),
  villager: fighter('villager', 1.14, 84 / HZ),
  pikeman: fighter('pikeman', POINT, 66 / HZ),
  vanguard: fighter('vanguard', 1.35, 56 / HZ),
  demolitionist: fighter('demolitionist', 1.35, 56 / HZ),
  reliefCavalry: fighter('reliefCavalry', CHARGE.close, CHARGE.every / HZ, CHARGE.lance),
  griffinKnight: fighter('griffinKnight', SPEAR.reach, SPEAR.every / HZ, SPEAR.harm),
  griffin: fighter('griffin', SLAM.r, SLAM.rest / HZ, SLAM.harm),
  giantEagle: fighter('giantEagle', .75, 130 / HZ, 2),
  bear: { hp: BEAR.hp, speed: baseSpeed(TUNE.raiderSpeed, BEAR.pace, bodyShape('warg', true).size),
    range: BEAR.reach, interval: BEAR.swipe / HZ, damage: BEAR.damage },
  dog: { hp: 3, speed: baseSpeed(TUNE.raiderSpeed, 2.04, 0), range: 1.06, interval: 43 / HZ, damage: 1 },
  footman: fighter('footman'),
  axeman: fighter('axeman'),
  shield: fighter('shield'),
  ladderman: fighter('ladder'),
  crew: fighter('crew'),
  torch: fighter('torch'),
  captain: fighter('captain'),
  sapper: fighter('sapper'),
  zombie: fighter('zombie'),
  necromancer: fighter('necromancer'),
  orc: fighter('orc', 1.35, 62 / HZ),
  blackKnight: fighter('blackKnight', 1.35, 56 / HZ, 2),
  bowman: fighter('bowman', SIGHT, 190 / HZ),
  orcbow: fighter('orcbow', SIGHT, 190 / HZ),
  mountedArcher: fighter('mountedArcher', SIGHT, 224 / HZ),
  stealthGrappler: fighter('stealthGrappler', 6, (TAKES.knife + 70) / HZ),
  troll: fighter('troll', 2.35, 103 / HZ, 2),
  siegeGiant: fighter('siegeGiant', 2.1, SMASH / HZ, 2),
  golem: fighter('golem', 3.5, ACT.strike / HZ, 3),
  dornak: fighter('dornak', 3.3, 5, 2),
  warg: fighter('warg', 1.35, 49 / HZ),
  zombear: fighter('zombear', CLAWS.reach, CLAWS.every / HZ, 3),
  harpy: fighter('harpy', .75, 130 / HZ),
  wyvern: fighter('wyvern', 2.6, 80 / HZ, 2),
  batSwarm: fighter('batSwarm', .8, 96 / HZ),
} satisfies Record<string, CombatStats>;

export type CombatId = keyof typeof combatProfiles;
export const hasProfile = (id: string): id is CombatId => Object.hasOwn(combatProfiles, id);

export function combatStats(id: CombatId) {
  const profile = combatProfiles[id], axes = combatAxes(profile);
  return {
    Health: axes[0].value,
    Speed: axes[1].value,
    Range: axes[2].value,
    'Attack interval': `${number(profile.interval)} s`,
    Damage: axes[4].value,
  };
}

export function bodyStats(kind: FieldKind) {
  const id = kind === 'ladder' ? 'ladderman' : kind;
  const stats = hasProfile(id) ? combatStats(id) : {
    Health: `${UNIT_SPEC[kind].hp} HP`, Speed: `${travelSpeed(kind).toFixed(1)} m/s`,
  };
  return Object.entries({ Weight: `${unitMass(kind, heavy(kind))} kg`, ...stats });
}

// Explain which attack the figures describe when a unit has several.
export const attackNotes: Partial<Record<CombatId, string>> = {
  bear: 'A running charge can pin a target for two bites.',
  dog: 'One dog’s bite. A pack can bring down much larger prey.',
  longbow: 'Per archer, on level ground. The hire price covers both archers.',
  archer: 'On level ground. Height adds range, heavy rain cuts it.',
  crossbow: 'On level ground, including the time to wind the string back.',
  villager: 'A villager only fights when called to the militia.',
  pikeman: 'A single thrust. It deals double damage beside another braced pikeman.',
  vanguard: 'Sword strikes on foot. The cable gives a much longer reach against giants.',
  demolitionist: 'Hand-to-hand combat after dropping the barrel.',
  reliefCavalry: 'A lance charge. The knight draws a sword if the lance breaks.',
  griffinKnight: 'Spear strikes from the saddle. The griffin attacks separately.',
  griffin: 'The landing blow. Only targets near the centre take damage.',
  giantEagle: 'Claw strikes in flight. Turning for another pass takes time.',
  mountedArcher: 'Shots from the saddle at a trot. Health and weight are for the rider.',
  stealthGrappler: 'Thrown knives reach 6 m on the ground and 9 m from a wall.',
  siegeGiant: 'A bare-handed blow. A fallen post extends the giant’s reach.',
  dornak: 'A sweep of the tusks. A charge hits harder. Riders shoot independently.',
  harpy: 'Claw strikes in flight. A lone target can also be carried away.',
  wyvern: 'Flight speed and a bite after landing. Wing sweeps knock people back.',
  batSwarm: 'Per bat. Each swoop spoils aim, with a 5% chance to hurt a target above 1 HP.',
};
