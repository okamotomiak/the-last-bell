// The field roster is shared by the two Sandbox teams. Keeping these values
// here lets the editor use the same health and prices without importing physics.
import type { Fighter, RaiderType, FieldKind } from './model.ts';

export const INFERNAL = ['imp', 'hellhound', 'cinderborn', 'chainFiend', 'gargoyle', 'succubus', 'hellsmith', 'infernalGolem', 'soulReaper', 'pitLord'] as const;
export type InfernalKind = typeof INFERNAL[number];
const infernalKinds = new Set<string>(INFERNAL);
export const isInfernalKind = (type?: string): type is InfernalKind => !!type && infernalKinds.has(type);

/** hp is how many arrows they can take. pace multiplies walking speed. */
export const FOLK: Record<RaiderType, { hp: number; pace: number; big: number; name: string }> = {
  imp: { hp: 2, pace: 1.25, big: 0, name: 'Imp' },
  hellhound: { hp: 4, pace: 1.82, big: 0, name: 'Hellhound' },
  cinderborn: { hp: 2, pace: 1.42, big: 0, name: 'Cinderborn' },
  chainFiend: { hp: 8, pace: .89, big: 1, name: 'Chain Fiend' },
  gargoyle: { hp: 5, pace: 1, big: 0, name: 'Gargoyle' },
  succubus: { hp: 4, pace: .94, big: 0, name: 'Succubus' },
  hellsmith: { hp: 7, pace: .88, big: 1, name: 'Hellsmith' },
  infernalGolem: { hp: 24, pace: .51, big: 1, name: 'Infernal Golem' },
  soulReaper: { hp: 7, pace: 1.06, big: 1, name: 'Soul Reaper' },
  pitLord: { hp: 18, pace: .78, big: 1, name: 'Pit Lord' },
  warg: { hp: 4, pace: 1.88, big: 0, name: 'Warg' },
  zombie: { hp: 2, pace: 1.16, big: 0, name: 'Zombie' },
  zombear: { hp: 6, pace: 2.35, big: 1, name: 'Zombie bear' },
  orc: { hp: 4, pace: 1.04, big: .65, name: 'Orc' },
  orcbow: { hp: 3, pace: 1, big: .3, name: 'Orc archer' },
  troll: { hp: 12, pace: .68, big: 1, name: 'Troll' },
  golem: { hp: 24, pace: .52, big: 1, name: 'Forest golem' },
  dornak: { hp: 26, pace: .5, big: 1, name: 'Dornak' },
  footman: { hp: 3, pace: 1, big: 0.35, name: 'Footman' }, axeman: { hp: 3, pace: 0.96, big: 0.6, name: 'Axeman' }, shield: { hp: 5, pace: 0.82, big: 1, name: 'Shield' },
  ladder: { hp: 3, pace: 0.86, big: 0.4, name: 'Ladderman' }, bowman: { hp: 2, pace: 1, big: 0, name: 'Bowman' }, captain: { hp: 4, pace: 0.95, big: 1, name: 'Captain' }, blackKnight: { hp: 9, pace: 0.9, big: 1, name: 'Black knight' }, crew: { hp: 2, pace: 0.95, big: 0.3, name: 'Crew' }, torch: { hp: 3, pace: 1.08, big: 0.2, name: 'Torchbearer' },
  sapper: { hp: 3, pace: .92, big: .3, name: 'Sapper' }, stealthGrappler: { hp: 2, pace: 1.08, big: 0, name: 'Grappler' }, mountedArcher: { hp: 2, pace: 1, big: 0, name: 'Mounted archer' }, batSwarm: { hp: 1, pace: 1.6, big: 0, name: 'Bats' },
  powderGoblin: { hp: 2, pace: 1.6, big: 0, name: 'Powder goblin' }, siegeGiant: { hp: 16, pace: .58, big: 1, name: 'Siege giant' }, necromancer: { hp: 3, pace: .84, big: 0, name: 'Necromancer' }, harpy: { hp: 4, pace: 1, big: 0, name: 'Harpy' }, wyvern: { hp: 14, pace: .7, big: 1, name: 'Wyvern' },
  reliefCavalry: { hp: 7, pace: 1, big: 1, name: 'Relief knight' }, giantEagle: { hp: 6, pace: 1, big: 0, name: 'Giant eagle' }, warhorse: { hp: 7, pace: 2.6, big: 1, name: 'Warhorse' }, bayHorse: { hp: 5, pace: 2.3, big: 1, name: 'Bay horse' }, griffin: { hp: 8, pace: 1, big: 1, name: 'Griffin' },
};

// One scale across both modes. A footman is the baseline. Price mobility,
// formation support and breach potential as well as health and armour.
export const TROOP_COST = {
  imp: 4, hellhound: 6, cinderborn: 7, chainFiend: 18, gargoyle: 26,
  succubus: 11, hellsmith: 8, infernalGolem: 36, soulReaper: 14, pitLord: 28,
  crew: 2, zombie: 3, footman: 4, torch: 5, warg: 5, ladder: 6, axeman: 6,
  orc: 6, bowman: 6, orcbow: 7, shield: 8, captain: 14, blackKnight: 20, troll: 20, golem: 40,
  zombear: 15, dornak: 50,
  sapper: 7, stealthGrappler: 7, mountedArcher: 14, batSwarm: 5, powderGoblin: 6, siegeGiant: 24, necromancer: 18, harpy: 18, wyvern: 32,
  // paid for with their rider, or by the call that brings them
  reliefCavalry: 0, giantEagle: 0, warhorse: 0, bayHorse: 0, griffin: 0,
} as const satisfies Record<RaiderType, number>;

export const HELPERS: ReadonlySet<string> = new Set(['reliefCavalry', 'giantEagle', 'warhorse', 'bayHorse', 'griffin']);
export const isMount = (type: string) => type === 'warhorse' || type === 'bayHorse' || type === 'griffin';
export const isRaiderKind = (type: string): type is RaiderType => Object.hasOwn(FOLK, type);

/** Airspeed before a dive or turn, in metres per second. */
export const FLIGHT_SPEED: Record<string, number> = { gargoyle: 5.4, batSwarm: 6, harpy: 5.4, wyvern: 6, giantEagle: 8.5, griffin: 6 };

/** Kilograms per body. Raiders with two possible builds get their roll at spawn. */
const mass: Partial<Record<FieldKind, number>> = {
  imp: 33, hellhound: 74, cinderborn: 52, chainFiend: 185, gargoyle: 168,
  succubus: 73, hellsmith: 145, infernalGolem: 2450, soulReaper: 88, pitLord: 345,
  golem: 2400, siegeGiant: 520, wyvern: 420, griffin: 380, warhorse: 230, bayHorse: 200,
  powderGoblin: 45, batSwarm: 2, dornak: 4000, troll: 295, zombear: 235, warg: 65,
  vanguard: 125, demolitionist: 125, mountainMage: 120,
};
export const unitMass = (type: FieldKind, big: boolean) => mass[type] ?? (big ? 112 : 78);

export const RADII = [0.25, 0.34, 0.34, 0.72]; // normal, heavy, troll, colossus
/** Metres per second before individual variation, terrain, fatigue or injuries. */
export const baseSpeed = (speed: number, pace: number, size: number) => (size ? 0.88 : 1) * speed * pace;
/** Keep the placement ghost, clearance check and live physics capsule in step. */
/** Bodies that are not built like a person: size on the walk grid, radius, half height. */
const BUILT: Partial<Record<FieldKind, [number, number, number]>> = { 
  imp: [0, .25, .3], hellhound: [0, .25, .32], cinderborn: [0, .25, .33], chainFiend: [1, .34, .96],
  gargoyle: [0, .3, .5], succubus: [0, .25, .7], hellsmith: [1, .34, .73],
  infernalGolem: [3, .72, 1.63], soulReaper: [1, .34, .76], pitLord: [2, .34, 1.41],
  batSwarm: [0, .2, .06], harpy: [0, .3, .5], giantEagle: [0, .34, .22], wyvern: [2, .5, .42], griffin: [1, .5, .34], vanguard: [1, .34, .34], demolitionist: [1, .34, .34], mountainMage: [1, .34, .34], warhorse: [1, .42, .42], bayHorse: [1, .4, .36] };
export function bodyShape(type:FieldKind, big = isRaiderKind(type) ? FOLK[type].big >= .5 : type==='guard'||type==='knight') {
  const own = BUILT[type]; if (own) return { size: own[0], r: own[1], hh: own[2] };
  const size = type === 'golem' || type === 'dornak' ? 3 : type === 'troll' || type === 'siegeGiant' ? 2 : big ? 1 : 0;
  const r = RADII[size];
  const hh = type === 'golem' ? 2.35 - r : type === 'dornak' ? 1.05 - r : type === 'troll' ? 1.74 - r : type === 'siegeGiant' ? 2.05 - r : type === 'powderGoblin' ? .28 :
    type === 'zombear' ? .41 : type === 'warg' ? .32 : big ? .62 : .6;
  return {size, r, hh};
}

export const canSally = (kind?: string) => !!kind && (kind==='guard' || kind==='knight' || kind==='pikeman' || kind==='vanguard' || kind==='demolitionist' || kind==='mountainMage' ||
  (isRaiderKind(kind) && kind!=='bowman' && kind!=='orcbow'));
export const COMPANIES = [
  { name: 'Castle', kinds: ['archer', 'guard', 'mason', 'longbow', 'crossbow', 'knight', 'pikeman', 'griffinKnight', 'vanguard', 'demolitionist', 'mountainMage'] },
  { name: 'Raiders', kinds: ['footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'blackKnight', 'torch', 'crew', 'dornak', 'sapper', 'stealthGrappler', 'mountedArcher', 'batSwarm'] },
  { name: 'Fantasy', kinds: ['orc', 'orcbow', 'warg', 'troll', 'golem', 'powderGoblin', 'siegeGiant', 'necromancer', 'harpy', 'wyvern'] },
  { name: 'Undead', kinds: ['zombie', 'zombear'] },
  { name: 'Infernal Host', kinds: INFERNAL },
] as const satisfies readonly { name: string; kinds: readonly Fighter[] }[];
export const FIGHTERS: Fighter[] = COMPANIES.flatMap<Fighter>(c => c.kinds);

const duties: Record<RaiderType, string> = {
  imp: 'A nimble saboteur that takes a pick to weak posts.',
  hellhound: 'Tracks enemies by scent, then springs on them.',
  cinderborn: 'Rushes into walls and crowds, then explodes.',
  chainFiend: 'Digs in its heels and reels in an enemy with a hooked chain.',
  gargoyle: 'Flies over walls to hunt exposed defenders.',
  succubus: 'Beckons an enemy and interrupts its attacks.',
  hellsmith: 'Mends a Golem’s belfry and breaks walls with a heavy hammer.',
  infernalGolem: 'Throws three Imps at occupied platforms and ignites timber with its fists. Break the belfry to spill the riders.',
  soulReaper: 'Heals by collecting the souls of fallen fighters nearby.',
  pitLord: 'Inspires the Host and strikes hard with a great axe.',
  footman: 'Fights with a short sword and a small round shield.',
  axeman: 'Holds the line and chops at enemy siege engines.',
  shield: 'Raises a broad shield against incoming arrows. Place in front of archers.',
  ladder: 'Keeps enemy ladders off the wall and defends the landing.',
  bowman: 'Covers the approach with arrows. Place on high ground.',
  captain: 'Inspires nearby allies. Plate turns aside arrows and thrown knives, though bolts get through.',
  blackKnight: 'A long sword in both hands, and plate that turns arrows and knives. A match for one of your knights.',
  torch: 'Sets enemy siege engines on fire at close range.',
  crew: 'Works a nearby engine or fights on foot when none needs help.',
  orc: 'An axe fighter who can take a hit and cut through engine crews.',
  orcbow: 'A hardy archer. Shoots from cover or from the wall.',
  warg: 'Runs down nearby enemies and leaps into the fight.',
  troll: 'Sweeps a heavy club through a group. On the attack it can pull rope-bound posts loose.',
  golem: 'Wakes at its post. Heavy blows scatter enemies nearby.',
  dornak: 'Carries three bowmen. Stomps, gores and sweeps its tail at attackers.',
  zombie: 'Fights at close range and never flees.',
  sapper: 'Takes a pick to enemy siege engines and fights beside the guards.',
  stealthGrappler: 'Lies low and throws three knives at whoever strays from the rest.',
  mountedArcher: 'Circles on open ground and shoots from the saddle. Needs room to turn.',
  batSwarm: 'Five bats that spoil the aim of archers standing close together.',
  powderGoblin: 'Its keg breaks gates, walls and crowds. Stop it early.',
  siegeGiant: 'Throws loose stones at walls or crowds. Can tear posts out of ropes and swing them as clubs.',
  necromancer: 'Rings a cracked bell and raises the fallen as zombies.',
  harpy: 'Hunts archers, and carries off somebody who stands alone.',
  wyvern: 'Goes for your engines first, even up on a tower, and wrecks them one by one. Then it glides in low and knocks whole rows of people down.',
  reliefCavalry: 'Answers the horn.', giantEagle: 'Answers the call.', warhorse: 'Carries a knight.', bayHorse: 'Carries an archer.', griffin: 'Carries a knight through the air.',
  zombear: 'Charges at attackers. Unafraid of fire or fallen allies.',
};
/** What a point of a wave's budget is worth in Sandbox credits. Waves buy raiders for about two thirds of what a castle pays for the same strength,
 *  so in Sandbox, where the two totals stand side by side, raiders and their engines cost more. Wave sizes and experience keep to TROOP_COST. */
export const SANDBOX_RATE = 1.5;
export const sandboxPrice = (points: number) => Math.round(points * SANDBOX_RATE);
const roles: Partial<Record<RaiderType, string>> = { shield: 'Shield bearer', ladder: 'Ladder carrier', golem: 'Forest golem' };
/** Raiders as Sandbox fields them, on either side. Nobody else can buy them one by one. */
export const reserves = Object.fromEntries((Object.keys(FOLK) as RaiderType[]).map(k => [
  k, { name: roles[k] ?? FOLK[k].name, hp: FOLK[k].hp, cost: sandboxPrice(TROOP_COST[k]), blurb: duties[k] },
])) as Record<RaiderType, { name: string; hp: number; cost: number; blurb: string }>;
/** The two that are built, walk, sound and fall alike. */
export const hulk = (type?: string) => type === 'troll' || type === 'siegeGiant';
/** As big and as strong as a troll: the Pit Lord does the heavy work of one, but is drawn and wounded as himself. */
export const brawny = (type?: string) => hulk(type) || type === 'pitLord';
