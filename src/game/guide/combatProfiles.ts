import { ACT } from '../../sim/golem.ts';
import { UNIT_SPEC, type FieldKind } from '../../sim/model.ts';
import { LONGBOW_REACH, REACH, SIGHT } from '../../sim/ranges.ts';
import { INFERNAL_MELEE } from '../../sim/infernalStats.ts';
import { INFERNAL, FOLK, isRaiderKind, unitMass, type InfernalKind } from '../../sim/roster.ts';
import { POINT } from '../../sim/pikes.ts';
import { CHARGE, SLAM, SPEAR } from '../../sim/saddle.ts';
import { SMASH } from '../../sim/clubs.ts';
import { TAKES } from '../../sim/irregulars.ts';
import { CLAWS } from '../../sim/zombear.ts';
import { ROCK } from '../../sim/craft.ts';
import { RELOAD } from '../../sim/spanning.ts';
import { HZ } from '../../sim/tune.ts';
import { animals, travelSpeed } from './combatBase.ts';
import { BLOWS, pageOfKind, powerOf } from './power.ts';

export type CombatStats = { hp: number; speed: number; range: number; interval: number | null; damage: number; minDamage?: number; power: number | null };

// One linear scale per axis for all base units. Never fit the scale to the
// current selection. Frequency increases outward, time between attacks falls.
export const radarScale = { hp: 30, speed: 10, range: 40, attacksPerSecond: 2, damage: 5, power: 1500 } as const;
const number = (value: number) => +value.toFixed(2);
export function combatAxes(stats: CombatStats) {
  const rate = stats.interval === null ? null : 1 / stats.interval;
  const harm = stats.minDamage === undefined ? stats.damage : `${stats.minDamage} to ${stats.damage}`;
  return [
    { label: 'Health', value: `${stats.hp} HP`, ratio: stats.hp / radarScale.hp },
    { label: 'Speed', value: `${stats.speed.toFixed(1)} m/s`, ratio: stats.speed / radarScale.speed },
    { label: 'Range', value: `${number(stats.range)} m`, ratio: stats.range / radarScale.range },
    { label: 'Attack rate', value: rate === null ? 'Once' : `${number(rate)}/s`, ratio: rate === null ? null : rate / radarScale.attacksPerSecond },
    { label: 'Damage', value: `${harm} HP`, ratio: stats.damage / radarScale.damage },
    { label: 'Power', value: stats.power?.toLocaleString('en-US') ?? 'Paired', ratio: stats.power === null ? null : stats.power / radarScale.power },
  ];
}

// Use the same build for weight and speed. The roster can also spawn a
// heavier or lighter individual. Riders travel at their mount's pace.
const heavy = (type: FieldKind) => isRaiderKind(type) ? FOLK[type].big >= .5 : type === 'guard' || type === 'knight';

const B = BLOWS;
function fighter(kind: FieldKind, range = 1.35, interval: number | null = B.raider.every / HZ, damage = 1): CombatStats {
  return { hp: UNIT_SPEC[kind].hp, speed: travelSpeed(kind), range, interval, damage, power: powerOf(pageOfKind(kind))?.power ?? null };
}

// Plot the ordinary attack before armour. Power reflects the whole unit,
// including its mount, an entire swarm or other attacks. A one-off blast
// has no recurring attack rate and a mount has no separate score.
const infernalProfiles = Object.fromEntries(INFERNAL.map(kind => {
  const { reach, ticks, damage } = INFERNAL_MELEE[kind];
  const stats = fighter(kind, reach, kind === 'cinderborn' ? null : ticks / HZ, damage);
  if (kind === 'cinderborn') stats.minDamage = 1;
  return [kind, stats];
})) as Record<InfernalKind, CombatStats>;
export const combatProfiles = {
  ...infernalProfiles,
  archer: fighter('archer', REACH, B.bow.archer),
  longbow: fighter('longbow', LONGBOW_REACH, B.bow.longbow),
  crossbow: fighter('crossbow', REACH, RELOAD, B.bolt),
  guard: fighter('guard', 1.35, B.sword.every / HZ),
  knight: fighter('knight', 1.35, B.longSword.every / HZ, B.longSword.harm),
  mason: fighter('mason', 1.35, B.fists.every / HZ),
  villager: fighter('villager', 1.14, B.fists.every / HZ),
  pikeman: fighter('pikeman', POINT, B.pike.every / HZ),
  vanguard: fighter('vanguard', 1.35, B.sword.every / HZ),
  demolitionist: fighter('demolitionist', 1.35, B.sword.every / HZ),
  mountainMage: fighter('mountainMage', ROCK.reach, B.rock.every, B.rock.harm),
  reliefCavalry: fighter('reliefCavalry', CHARGE.close, CHARGE.every / HZ, CHARGE.lance),
  griffinKnight: fighter('griffinKnight', SPEAR.reach, SPEAR.every / HZ, SPEAR.harm),
  griffin: fighter('griffin', SLAM.r, SLAM.rest / HZ, SLAM.harm),
  giantEagle: fighter('giantEagle', .75, B.talons.every / HZ, B.talons.eagle),
  bear: { ...animals.bear, power: powerOf('bear')!.power },
  dog: { ...animals.dog, power: powerOf('dog')!.power },
  powderGoblin: { ...fighter('powderGoblin', B.keg.blast, null, B.keg.harm), minDamage: 1 },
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
  orc: fighter('orc', 1.35, B.orc.every / HZ),
  blackKnight: fighter('blackKnight', 1.35, B.blackKnight.every / HZ, B.blackKnight.harm),
  bowman: fighter('bowman', SIGHT, B.bow.raider),
  orcbow: fighter('orcbow', SIGHT, B.bow.raider),
  mountedArcher: fighter('mountedArcher', SIGHT, B.bow.saddle),
  stealthGrappler: fighter('stealthGrappler', 6, (TAKES.knife + 70) / HZ),
  troll: fighter('troll', B.troll.reach, B.troll.every / HZ, B.troll.harm),
  siegeGiant: fighter('siegeGiant', 2.1, SMASH / HZ, B.giant.harm),
  golem: fighter('golem', B.golem.reach, ACT.strike / HZ, B.golem.harm),
  dornak: fighter('dornak', B.dornak.reach, B.dornak.every / HZ, B.dornak.harm),
  warg: fighter('warg', 1.35, B.bite.every / HZ),
  zombear: fighter('zombear', CLAWS.reach, CLAWS.every / HZ, B.claws.harm),
  harpy: fighter('harpy', .75, B.talons.every / HZ, B.talons.harpy),
  wyvern: fighter('wyvern', B.wyvern.reach, B.wyvern.bite / HZ, B.wyvern.harm),
  batSwarm: fighter('batSwarm', .8, B.bat.every / HZ, B.bat.harm),
} satisfies Record<string, CombatStats>;

export type CombatId = keyof typeof combatProfiles;
export const hasProfile = (id: string): id is CombatId => Object.hasOwn(combatProfiles, id);

export function combatStats(id: CombatId) {
  const profile = combatProfiles[id], axes = combatAxes(profile);
  return {
    Health: axes[0].value,
    Speed: axes[1].value,
    Range: axes[2].value,
    'Attack interval': profile.interval === null ? 'Once' : `${number(profile.interval)} s`,
    Damage: axes[4].value,
  };
}

export function bodyStats(kind: FieldKind) {
  const id = pageOfKind(kind);
  const stats = hasProfile(id) ? combatStats(id) : {
    Health: `${UNIT_SPEC[kind].hp} HP`, Speed: `${travelSpeed(kind).toFixed(1)} m/s`,
  };
  return Object.entries({ Weight: `${unitMass(kind, heavy(kind))} kg`, ...stats });
}

// Explain which attack the figures describe when a unit has several.
export const attackNotes: Partial<Record<CombatId, string>> = {
  cinderborn: 'One blast. The closer you stand, the harder it hits.',
  chainFiend: 'A close strike. The hook can reach much farther.',
  gargoyle: 'Flight speed and one diving strike.',
  succubus: 'A close strike. Her call reaches beyond arm’s length.',
  infernalGolem: 'The Golem’s fists. The Imps fight separately after landing.',
  bear: 'A running charge can pin a target for two bites.',
  powderGoblin: 'One blast. It deals 2 HP of damage near the centre and 1 HP at the edge.',
  dog: 'One dog’s bite. A pack can bring down much larger prey.',
  longbow: 'Per archer, on level ground. The hire price covers both archers.',
  archer: 'On level ground. Height adds range, heavy rain cuts it.',
  crossbow: 'On level ground, including the time to wind the string back.',
  villager: 'A villager only fights when called to the militia.',
  pikeman: 'A single thrust. It deals double damage beside another braced pikeman.',
  vanguard: 'Sword strikes on foot. The cable gives a much longer reach against giants.',
  mountainMage: 'Rocks out of the ground, for as long as his strength lasts. Up close he has only his fists.',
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
