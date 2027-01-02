import type { Intel } from './scouting.ts';
import { chief, committed, muster, type Castle } from './commander.ts';
import { towerBuild, comingWith, handsOf, isTower, storeysFor } from './belfry.ts';
import { DORNAK_RIDERS, INFERNAL_RIDERS, GARRISON, raidBodies, type EngineSpec, type RaiderType } from './model.ts';

export const ARMIES = ['classic', 'zombies', 'fantasy', 'infernal'] as const;
export type Army = typeof ARMIES[number];
export const armyName = { classic: 'Classic', zombies: 'Zombie horde', fantasy: 'Fantasy', infernal: 'Infernal Host' };
export function readArmy(value: unknown): Army {
  if (value === undefined) return 'classic';
  for (const army of ARMIES) if (value === army) return army;
  throw new Error('Unknown attacking army.');
}
export function scoreKey(level: string, army: Army = 'classic', merciless = false, map?: string) {
  return (army === 'classic' ? level : army + '-' + level) + (merciless ? '-merciless' : '') + (map && map !== 'yard' ? '@' + map : '');
}

// Keep the cost of a crowded yard bounded. Later ranks wait off the field.
export const RAID_LIMIT = 150;
export const ENGINE_LIMIT = 8;
// The Long Siege keeps four ranks. Survival needs more reserves for its
// growing fifth-wave bonuses (15,636 points at wave 100 on Hard).
export const MIXED_WAVE_LIMIT = 4 * RAID_LIMIT;
export const SURVIVAL_WAVE_LIMIT = 22 * RAID_LIMIT;

type Level = 'easy' | 'normal' | 'hard';
type Machine = EngineSpec['type'];
type Ranks = Partial<Record<RaiderType, number>>;

import { INFERNAL, TROOP_COST } from './roster.ts';
export { TROOP_COST };
// Formation prices include the three riders. Each body earns only its own
// share of XP and scouting value, even after the bowmen dismount.
export function bodyCost(type: RaiderType) {
  if (type === 'batSwarm') return 1; // the flock's price, by the head
  if (type === 'infernalGolem') return TROOP_COST.infernalGolem - INFERNAL_RIDERS * TROOP_COST.imp;
  return type === 'dornak' ? TROOP_COST.dornak - DORNAK_RIDERS * TROOP_COST.bowman : TROOP_COST[type];
}
export const dornaksIn = (n: number) => n < 9 || n % 3 ? 0 : n < 24 ? 1 : 2;
export const bearsIn = (n: number) => n < 4 ? 0 : Math.min(5, 1 + Math.floor((n - 4) / 3));
export const MACHINE_COST = {
  ballista: 18, ram: 20, volley: 24, catapult: 20, tower: 32, trebuchet: 36, bastion: 38,
} as const satisfies Record<Machine, number>;

// Survival fields a second ballista hand. Crew are paid exactly once.
export function crewFor(type: Machine, village: boolean, storeys?: number) {
  return !village && (type === 'ballista' || type === 'volley') ? 2 : handsOf(type, storeys);
}
/** A taller siege tower costs more, and so do the men or the second giant it takes. */
export function engineCost(type: Machine, village: boolean, storeys?: number) {
  const bare = MACHINE_COST[type] + (isTower(type) ? towerBuild(type, storeys).extra : 0), crew = crewFor(type, village, storeys);
  if (type === 'bastion') return bare + crew * TROOP_COST.siegeGiant + GARRISON * TROOP_COST.orcbow; // whoever pushes it, and those inside
  return bare + crew * TROOP_COST.crew;
}

// Survival teaches one threat at a time, then grows steadily. Villages need
// more time to build, with a surge every fifth raid. Army NEVER changes funds.
// 42 buys the 14 zombies needed for the two simultaneous climbs in Survival.
const opening = [42, 80, 100, 150, 200, 220, 280, 300, 342, 378];
function survivalBudget(n: number) {
  const base = opening[n - 1] ?? 378 + 13 * (n - 10);
  // Each milestone permanently adds another 50.8, 101.6, 152.4, ... points. Round only after difficulty.
  const milestones = Math.floor(n / 5);
  return base + 50.8 * milestones * (milestones + 1) / 2;
}
export function waveBudget(n: number, level: Level, village: boolean) {
  const scale = { easy: .75, normal: 1, hard: 1.28 }[level];
  const base = village
    ? (n <= 15 ? 15 + 13 * (n - 1) : 197 + 17 * (n - 15)) * (n % 5 === 0 ? 1.45 : 1)
    : survivalBudget(n);
  // Even the first Easy raid needs room for a mixed vanguard.
  return Math.max(n >= 3 ? 35 : 15, Math.round(base * scale));
}

/** Holding this wave wins Survival. After it the raids never stop. */
export const LAST_WAVE = 15;

/** The wave each of them first comes in, in Survival and in the Long Siege. From then on the commander may choose them.
 *  Footmen or Imps come alone first. After that a wave brings at most one new kind of fighter, and one new engine or beast beside it. Survival has introduced everyone by wave 14. Survival ends with the finale one wave later. */
export const ARRIVES: Record<Exclude<Army, 'zombies'>, Partial<Record<RaiderType | Machine, readonly [survival: number, long: number]>>> = {
  classic: { footman: [1, 1], shield: [2, 4], catapult: [2, 7], axeman: [3, 2], torch: [Infinity, 3], ladder: [4, 6], bowman: [5, 5], ballista: [5, 11], ram: [6, 10], captain: [7, 8], sapper: [8, 10],
    dornak: [9, 9], trebuchet: [10, 13], blackKnight: [10, 13], stealthGrappler: [11, 11], volley: [11, 12], mountedArcher: [12, 12], batSwarm: [13, 7], tower: [14, 14] },
  infernal: { imp: [1, 1], hellhound: [2, 2], cinderborn: [3, 3], chainFiend: [4, 4], gargoyle: [5, 5], succubus: [6, 6], hellsmith: [7, 7], infernalGolem: [9, 9], soulReaper: [11, 11], pitLord: [14, 14] },
  fantasy: { footman: [1, 1], orc: [2, 2], warg: [3, 3], orcbow: [4, 4], shield: [5, 5], troll: [6, 6], powderGoblin: [7, 7], harpy: [8, 9], golem: [9, 8], necromancer: [10, 10], siegeGiant: [12, 12], bastion: [13, 15], wyvern: [14, 14] },
};
export const arrives = (army: Exclude<Army, 'zombies'>, k: RaiderType | Machine, village: boolean) => ARRIVES[army][k]?.[Number(village)] ?? Infinity;
/** Who comes for the first time in wave `n`. */
export const newcomers = (army: Army, n: number, village: boolean): (RaiderType | Machine)[] => army === 'zombies' ? (n === 1 ? ['zombie'] : bearsIn(n) && !bearsIn(n - 1) ? ['zombear'] : [])
  : (Object.keys(ARRIVES[army]) as (RaiderType | Machine)[]).filter(k => arrives(army, k, village) === n);

const NEW: Partial<Record<RaiderType | Machine, string>> = { shield: 'shield bearers', catapult: 'catapults', axeman: 'axemen', torch: 'torchbearers', ladder: 'ladder carriers', ballista: 'ballistas', bowman: 'bowmen', orcbow: 'orc archers', ram: 'rams', captain: 'a captain', blackKnight: 'a black knight', sapper: 'sappers',
  stealthGrappler: 'grapplers', trebuchet: 'trebuchets', mountedArcher: 'mounted archers', tower: 'siege towers', bastion: 'a stone siege tower pushed by a giant', volley: 'volley carts', dornak: 'a Dornak', batSwarm: 'bats', orc: 'orcs', warg: 'wargs', troll: 'trolls', powderGoblin: 'powder goblins', golem: 'a forest golem',
  harpy: 'harpies', necromancer: 'a necromancer', siegeGiant: 'siege giants', wyvern: 'a wyvern', zombear: 'zombie bears',
  imp: 'Imps', hellhound: 'Hellhounds', cinderborn: 'Cinderborn', chainFiend: 'Chain Fiends', gargoyle: 'Gargoyles', succubus: 'a Succubus',
  hellsmith: 'Hellsmiths', infernalGolem: 'an Infernal Golem', soulReaper: 'a Soul Reaper', pitLord: 'the Pit Lord' };
/** For the player: who joins the raiders in wave `n`, or nothing. */
export function joining(army: Army, n: number, village: boolean) {
  const names = newcomers(army, n, village).flatMap(k => NEW[k] ?? []);
  return names.length ? `New among them: ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0]}` : '';
}

/** Who else comes, how often after their first wave, and at most how many. They are paid for like anybody else, so a raid with them has fewer footmen. */
type Guest = [type: RaiderType, every: number, most: number];
const GUESTS: Record<Exclude<Army, 'zombies'>, Guest[]> = {
  classic: [['batSwarm', 4, 3], ['sapper', 2, 4], ['stealthGrappler', 3, 4], ['mountedArcher', 4, 4], ['blackKnight', 2, 3]],
  infernal: [['pitLord', 5, 1], ['infernalGolem', 3, 4], ['soulReaper', 3, 3], ['gargoyle', 2, 4], ['succubus', 3, 3], ['cinderborn', 2, 6]],
  fantasy: [['powderGoblin', 2, 5], ['harpy', 3, 3], ['necromancer', 4, 2], ['siegeGiant', 3, 3], ['wyvern', 4, 2]],
};
/** Never more than a third of what a raid can spend, so that the ranks everybody knows still make up most of it. Only somebody new may cost more, or a poor raid would never bring them. */
export function guests(raid: RaidBudget, army: Exclude<Army, 'zombies'>, n: number, village: boolean) {
  let share = raid.left / 3;
  for (const [type, every, most] of GUESTS[army]) {
    const since = n - arrives(army, type, village); if (since < 0 || since % every) continue;
    const count = Math.min(most, 1 + Math.floor(since / 8), Math.max(since ? 0 : 1, Math.floor(share / TROOP_COST[type])));
    if (count > 0) { raid.recruit(type, count); share -= count * TROOP_COST[type]; }
  }
}

/** Specialists known by wave `n`, with the most of each a commander may send, and whether it is their first time. */
export function specialists(army: Exclude<Army, 'zombies'>, n: number, village: boolean) {
  const known = GUESTS[army].map(([k, , most]) => [k, n - arrives(army, k, village), most] as const).filter(g => g[1] >= 0);
  return { special: known.map(([k, since, most]): [RaiderType, number] => [k, Math.min(most, 1 + Math.floor(since / 3))]), debut: known.filter(g => !g[1]).map(g => g[0]) };
}

/** No free escorts, difficulty multipliers or substitutions after purchase. */
export class RaidBudget {
  readonly people: Ranks = {};
  readonly engines: Machine[] = [];
  readonly village: boolean;
  left: number;
  slots: number;
  /** How high the wall was when they last saw it, which says how tall their siege towers are. */
  readonly wall?: number;
  constructor(n: number, level: Level, village: boolean, wall?: number) {
    this.wall = wall;
    this.village = village;
    this.slots = village ? MIXED_WAVE_LIMIT : SURVIVAL_WAVE_LIMIT;
    this.left = waveBudget(n, level, village);
  }
  /** What one costs them, at the height they would build it. */
  price(type: Machine) { return engineCost(type, this.village, this.tall(type)); }
  private tall(type: Machine) { return isTower(type) ? storeysFor(type, this.wall) : undefined; }
  equip(type: Machine) {
    const cost = this.price(type), crew = Math.max(crewFor(type, this.village, this.tall(type)), comingWith(type, this.tall(type)));
    if (this.engines.length >= ENGINE_LIMIT || cost > this.left || crew > this.slots) return false;
    this.engines.push(type);
    this.left -= cost;
    this.slots -= crew;
    return true;
  }
  recruit(type: RaiderType, wanted = 1) {
    // Zombies use a compact reserve counter, so they have no mixed roster cap.
    const count = Math.min(wanted, Math.floor(this.left / TROOP_COST[type]), type === 'zombie' ? Infinity : Math.floor(this.slots / raidBodies(type)));
    if (count <= 0) return;
    this.people[type] = (this.people[type] ?? 0) + count;
    this.left -= count * TROOP_COST[type];
    if (type !== 'zombie') this.slots -= count * raidBodies(type);
  }
  /** Prefer the most underrepresented affordable rank. Weights specify
   * proportions, not free units. Keep rare specialists in small formations. */
  fill(weights: Ranks) {
    const types = (Object.keys(weights) as RaiderType[]).filter(k => weights[k]! > 0);
    while (this.slots > 0) {
      let best: RaiderType | undefined, ratio = Infinity;
      for (const type of types) {
        if (TROOP_COST[type] > this.left || raidBodies(type) > this.slots) continue;
        const next = (this.people[type] ?? 0) / weights[type]!;
        if (next < ratio) { best = type; ratio = next; }
      }
      if (!best) break;
      this.recruit(best);
    }
  }
}

// Imps take the bell. The slower ranks open a way through. Siege work
// comes out of the same purse, including the three riders in every belfry.
function host(raid: RaidBudget, n: number, intel: Intel | undefined, seed: number, castle: Castle | undefined, merciless: boolean) {
  const army = 'infernal', village = raid.village, finale = !village && n === LAST_WAVE;
  const ranks: Ranks = { imp: 9 };
  for (const [type, weight] of [['hellhound', 4], ['chainFiend', 2], ['hellsmith', 2]] as const) {
    if (n >= arrives(army, type, village)) ranks[type] = n === arrives(army, type, village) ? weight / 2 : weight; // the first time half as many of them, to get to know them
  }
  const { special } = specialists(army, n, village);
  const debut = newcomers(army, n, village);
  // The last Survival wave brings all ten, even on Easy. Reserve this
  // formation before the scouts pick the rest, with no second debut.
  if (finale) for (const type of INFERNAL) raid.recruit(type);
  if (intel || castle) {
    const orders = { army, n, seed, chief: chief(army, intel), castle, intel, merciless, ranks, special, debut, finale } as const;
    // Bring back the carrier and commander on a regular cadence even
    // when a different specialist is the best answer to the last wave.
    if (!finale && !committed(orders)) for (const type of ['infernalGolem', 'pitLord'] as const) {
      const since = n - arrives(army, type, village);
      if (since > 0 && since % (type === 'pitLord' ? 5 : 3) === 0) raid.recruit(type);
    }
    muster(raid, orders);
  } else {
    if (!finale) guests(raid, army, n, village);
    raid.fill(ranks);
  }
}

/** The people of such a raid. */
export const creatures = (...of: Parameters<typeof horde>) => horde(...of).people;
/** Every tenth wave from the sixtieth has all the giants there are. */
const great = (n: number) => n % 10 === 0 && n >= 60;
/** The one engine of the Fantasy army comes on every third wave from its first, but not among all the giants. */
const towers = (n: number, village: boolean): Machine[] => { const since = n - arrives('fantasy', 'bastion', village); return since >= 0 && since % 3 === 0 && !great(n) ? ['bastion'] : []; };
export function horde(army: Exclude<Army, 'classic'>, n: number, level: Level, village: boolean, intel?: Intel, seed = 0, castle?: Castle, merciless = false): { people: Ranks; engines: Machine[] } {
  const raid = new RaidBudget(n, level, village, castle?.wall), engines = army === 'fantasy' ? towers(n, village) : [];
  if (army === 'infernal') {
    host(raid, n, intel, seed, castle, merciless);
    return raid;
  }
  if (army === 'zombies') {
    // Reserve the cost first but keep the walking dead at the front.
    const bears = Math.min(bearsIn(n), Math.max(0, Math.floor((raid.left - 5 * TROOP_COST.zombie) / TROOP_COST.zombear)));
    // The mound takes them over any wall, so from the second wave on fewer come than the points would buy.
    raid.recruit('zombie', Math.max(5, Math.floor((raid.left - bears * TROOP_COST.zombear) / TROOP_COST.zombie * (n > 1 ? 7 : 10) / 10)));
    raid.recruit('zombear', bears);
    return raid;
  }

  const here = (k: RaiderType) => n >= arrives('fantasy', k, village);
  const trolls = !here('troll') ? 0 : Math.min(10, 1 + Math.floor(n / 6)), led = !!(intel || castle), milestone = great(n);
  const elite = Math.min(5, Math.floor(n / 12)), ranks = { footman: 10 - elite, ...(here('warg') && { warg: 6 }), ...(here('orc') && { orc: 5 + elite }), ...(here('orcbow') && { orcbow: 5 }), ...(here('shield') && { shield: 4 }) };
  const { special, debut } = specialists('fantasy', n, village), finale = !village && n === LAST_WAVE;
  const orders = { finale, n, army, seed, chief: chief(army, intel), castle, intel, merciless, ranks, engines, machines: n >= arrives('fantasy', 'bastion', village) ? ['bastion'] as Machine[] : [], slots: 1, special: trolls > 1 ? [...special, ['troll', trolls] as [RaiderType, number]] : special,
    debut: [...debut, ...newcomers('fantasy', n, village).filter(k => Object.hasOwn(ranks, k) || k === 'bastion')] as (RaiderType | Machine)[] };
  // Whoever trusts only two kinds of fighter brings no escort and no giants, except the first golem.
  if (led && !milestone && n !== arrives('fantasy', 'golem', village) && committed(orders)) { muster(raid, orders); return raid; }

  if (!led || n === arrives('fantasy', 'bastion', village)) for (const k of engines) raid.equip(k);
  // Reserve the core formation before buying giants. On wave 60 even Easy
  // can afford all 30 giants and the escort from the ordinary wave budget.
  for (const type of ['footman', 'warg', 'orc'] as const) if (here(type)) raid.recruit(type);
  const surge = n % 10 === 0;
  const giants = here('golem') && (surge || n % (village ? 4 : 3) === 0 || n >= 20);
  const might = Math.min(1, (n / 60) ** 1.65);
  const golems = !giants ? 0 : milestone ? 20 : Math.max(1,
    Math.round(20 * might * (surge ? 1 : .55) * (level === 'easy' ? .75 : 1)));
  raid.recruit('golem', golems);
  if (trolls) raid.recruit('troll');
  if (finale) for (const type of ['siegeGiant', 'wyvern'] as const) raid.recruit(type);
  // A supporting rank takes priority over a second troll in a small raid.
  for (const type of ['orcbow', 'shield'] as const) if (here(type)) raid.recruit(type);
  if (!led && !debut.length) raid.recruit('troll', trolls - 1); // else whoever is new gets the money first
  if (led) muster(raid, orders);
  else { guests(raid, 'fantasy', n, village); if (debut.length) raid.recruit('troll', trolls - 1); raid.fill(ranks); }
  return raid;
}
