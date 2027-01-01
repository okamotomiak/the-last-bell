// The power score of the field guide: every stat of a fighter in one number, a footman being 100, and what that costs.
//   power = √(toughness × attack × reach) × movement × skills
// The root keeps it fair: twice as many of the same fighter are twice the power. Health, speed, prices and most blows are read from the
// game's own tables. The few numbers that stand inside the fight code are repeated in BLOWS, and tests/guide-power.test.ts fails when the
// code no longer says the same. MEASURED was taken from the simulation. What counts for how much (WEIGHTS and SKILLS) is a judgement.
import { CHARGE, RELIEF, SLAM, SPEAR } from '../../sim/saddle.ts';
import { AFTER } from '../../sim/demolition.ts';
import { SKIM } from '../../sim/air.ts';
import { SMASH, SWEEPS } from '../../sim/clubs.ts';
import { POWDER } from '../../sim/fuse.ts';
import { ACT } from '../../sim/golem.ts';
import { INFERNAL_HIT, INFERNAL_MELEE } from '../../sim/infernalStats.ts';
import { INFERNAL_RIDERS, isBlade, isPlated, UNIT_SPEC, type FieldKind } from '../../sim/model.ts';
import { hardwareCost, type Animal } from '../../sim/fittings.ts';
import { FLIGHT_SPEED, FOLK, bodyShape, isInfernalKind, isMount, isRaiderKind } from '../../sim/roster.ts';
import { LONGBOW_REACH, REACH, SIGHT } from '../../sim/ranges.ts';
import { SHIELDS } from '../../sim/shields.ts';
import { RELOAD } from '../../sim/spanning.ts';
import { CALLS } from '../../sim/survival.ts';
import { HZ, TUNE } from '../../sim/tune.ts';
import { MIGHT, ROCK } from '../../sim/craft.ts';
import { CLAWS } from '../../sim/zombear.ts';
import { animals, MOUNT, travelsOn, travelSpeed } from './combatBase.ts';
import { MEASURED } from './powerMeasured.ts';

const PI = Math.PI;
/** Somebody who fights. Mounts count with their rider. */
export type Scored = Exclude<FieldKind, 'warhorse' | 'bayHorse' | 'griffin'>;

/** What counts for how much. Attack counts one person for every `area` m² a blow sweeps, `crowd` at most, and spreads what is done once a battle over `once` seconds.
 *  Reach counts one more for every `reach` m beyond `arm`. Twice the speed is `pace` root of two more. Flying is a fifth more, and a skill a tenth. */
export const WEIGHTS = { area: 4, crowd: 3, once: 20, arm: 1.35, reach: 8, pace: .25, flies: 1.2, skill: .1, /** shooters are counted at this distance, metres */ shot: 15 } as const;

/** What the tables do not say: harm, how often it lands and the ticks from one to the next, as written in the fight code. */
export const BLOWS = {
  fists: { harm: 1, hits: .3, every: 84 }, sword: { harm: 1, hits: .66, every: 56 }, longSword: { harm: 2, hits: .66, every: 50 },
  /** as long as his strength lasts he throws faster, and then as often as it comes back */ rock: { harm: 2, hits: .55, every: MIGHT.pause + MIGHT.heave / MIGHT.perSecond },
  raider: { harm: 1, hits: .6, every: 72 }, bite: { harm: 1, hits: .6, every: 49 }, orc: { harm: 1, hits: .6, every: 62 }, blackKnight: { harm: 2, hits: .6, every: 56 }, /** how often raiders get past a sword arm */ parried: .34,
  pike: { harm: 2, hits: .72, every: 66, reach: 3 }, saddle: { harm: 1, hits: .62, every: 62, reach: 2.05 }, thrust: .62,
  claws: { harm: 3 }, troll: { harm: 2, every: 103, reach: 2.35, arc: 1.234 }, giant: { harm: 2 },
  golem: { harm: 3, reach: 3.5, arc: 1.318, slam: 3, slamEvery: 14 * HZ }, dornak: { harm: 2, every: 5 * HZ, area: 2.7 * 2.7, reach: 3.3, stomp: 2, stompEvery: 9 * HZ, under: 1.7, riders: 3 },
  talons: { every: 130, harpy: 1, eagle: 2 }, wyvern: { harm: 2, bite: 80, wing: 96, reach: 2.6 }, bat: { harm: 1, hits: .05, every: 96, swarm: 5 }, keg: { harm: 2, reach: 1.5, blast: 2.7 },
  bow: { archer: 2.88, longbow: 3.4, raider: 190 / HZ, saddle: 224 / HZ }, /** how often an arrow finds a gap in plate */ plate: .08, bolt: 3,
} as const;
/** The share of an arrow and of a blade that gets into bark and hide. A heavy blow always counts in full. */
export const HIDES: Partial<Record<Scored, readonly [arrow: number, blade: number]>> = { golem: [.15, .22], dornak: [.5, .35] };

/** What no number shows, each worth a tenth. */
export const SKILLS: Partial<Record<Scored, readonly string[]>> = {
  imp: ['breaks timber'], hellhound: ['lunges'], cinderborn: ['blows up walls'], chainFiend: ['pulls foes in'], gargoyle: ['hunts archers'],
  succubus: ['interrupts attacks'], hellsmith: ['repairs the belfry', 'breaks walls'], infernalGolem: ['throws Imps over walls', 'breaks walls'],
  soulReaper: ['heals from the fallen'], pitLord: ['steadies raiders'],
  longbow: ['shoots over walls'], guard: ['shoves and topples'], mason: ['repairs joints', 'puts out fires'], knight: ['kicks foes back'], blackKnight: ['kicks foes back'], pikeman: ['stops charges'], griffinKnight: ['stuns on landing'],
  vanguard: ['hunts giants', 'climbs walls'], demolitionist: ['wrecks engines', 'climbs walls'], mountainMage: ['stops stones', 'knocks foes down'], reliefCavalry: ['tramples'], giantEagle: ['rescues people from harpies'],
  axeman: ['breaks walls'], ladder: ['brings a ladder'], captain: ['steadies raiders'], torch: ['sets fires'], crew: ['works engines'], sapper: ['digs under walls'], stealthGrappler: ['hides', 'climbs walls'], mountedArcher: ['hard to hit'],
  batSwarm: ['spoils aim'], dornak: ['breaks walls'], orc: ['breaks walls', 'kicks foes back'], troll: ['breaks walls'], golem: ['breaks walls', 'never flees'], powderGoblin: ['blows up walls'], siegeGiant: ['breaks walls', 'throws stones'],
  necromancer: ['raises the fallen'], harpy: ['carries people off'], wyvern: ['tears up engines', 'never flees'], zombie: ['never flees'], zombear: ['climbs walls', 'never flees'],
};
const dps = (b: { harm: number; hits?: number; every: number }) => b.harm * (b.hits ?? 1) * HZ / b.every;
/** How many people a blow over so many square metres is counted for. */
const crowd = (area: number) => Math.min(WEIGHTS.crowd, Math.max(1, area / WEIGHTS.area));
const sector = (arc: number, r: number) => arc * r * r;
const shoots = (who: keyof typeof MEASURED.hits, secs: number, harm = 1) => harm * MEASURED.hits[who] / secs;

/** Damage a second to one ordinary person in front of them with what they mostly fight with, or null when that is done only once. */
function main(k: Scored): number | null {
  const B = BLOWS;
  if (isInfernalKind(k)) {
    if (k === 'cinderborn') return null;
    const { damage, ticks } = INFERNAL_MELEE[k];
    return dps({ harm: damage, every: ticks, hits: k === 'gargoyle' ? 1 : INFERNAL_HIT });
  }
  switch (k) {
    case 'archer': return shoots('archer', B.bow.archer); case 'crossbow': return shoots('archer', RELOAD, B.bolt); case 'longbow': return shoots('longbow', B.bow.longbow);
    case 'bowman': case 'orcbow': return shoots('bowman', B.bow.raider); case 'mountedArcher': return shoots('mounted', B.bow.saddle);
    case 'guard': case 'vanguard': return dps(B.sword); case 'demolitionist': return dps(B.sword) * AFTER.hits; case 'mountainMage': return B.rock.harm * B.rock.hits / B.rock.every; case 'knight': return dps(B.longSword); case 'mason': case 'villager': return dps(B.fists);
    case 'pikeman': return dps(B.pike); case 'griffinKnight': return dps({ harm: SPEAR.harm, hits: B.thrust, every: SPEAR.every }); case 'reliefCavalry': return dps(B.saddle);
    case 'warg': return dps(B.bite); case 'orc': return dps(B.orc); case 'blackKnight': return dps(B.blackKnight); case 'zombear': return dps({ ...B.claws, every: CLAWS.every });
    case 'troll': return dps(B.troll); case 'siegeGiant': return dps({ ...B.giant, every: SMASH }); case 'golem': return dps({ harm: B.golem.harm, every: ACT.strike }); case 'dornak': return dps(B.dornak);
    case 'harpy': return dps({ harm: B.talons.harpy, every: B.talons.every }); case 'giantEagle': return dps({ harm: B.talons.eagle, every: B.talons.every }); case 'wyvern': return 2 * B.wyvern.harm * HZ / (2 * B.wyvern.bite + B.wyvern.wing);
    case 'batSwarm': return dps(B.bat) * B.bat.swarm; case 'powderGoblin': return null; default: return dps(B.raider);
  }
}
/** The same with everybody a blow reaches, and with what they do besides. */
function attack(k: Scored): number {
  const B = BLOWS, one = main(k) ?? 0, W = WEIGHTS;
  switch (k) {
    case 'troll': return one * crowd(sector(B.troll.arc, B.troll.reach)); case 'siegeGiant': return one * crowd(sector(B.troll.arc, SWEEPS));
    case 'golem': return one * crowd(sector(B.golem.arc, B.golem.reach)) + W.crowd * dps({ harm: B.golem.slam, every: B.golem.slamEvery });
    case 'dornak': return one * crowd(B.dornak.area) + dps({ harm: B.dornak.stomp, every: B.dornak.stompEvery }) * crowd(PI * B.dornak.under ** 2) + B.dornak.riders * main('bowman')!;
    // one landing, two thrusts at those who lie there, then ordinary thrusts until it can land again
    case 'griffinKnight': { const rest = SLAM.rest / HZ, two = 2 * SPEAR.low / HZ; return (SLAM.harm + 2 * SPEAR.finish * SPEAR.sure + one * (rest - two)) / rest; }
    // the lance until it breaks, over three charges, somebody else ridden down each time, and the sword half of the time between
    case 'reliefCavalry': { const whole = 1 - CHARGE.breaks, blows = [1, whole, whole * whole].map(p => p * CHARGE.lance + (1 - p) * CHARGE.sword); return (blows.reduce((a, b) => a + b) / 3 + 1) * HZ / CHARGE.every + one / 2; }
    case 'wyvern': return one + dps({ harm: SKIM.harm * SKIM.hurts, every: SKIM.rest });
    case 'cinderborn': return INFERNAL_MELEE.cinderborn.damage * crowd(PI * INFERNAL_MELEE.cinderborn.reach ** 2) / W.once;
    case 'infernalGolem': return one + INFERNAL_RIDERS * main('imp')!;
    case 'powderGoblin': return B.keg.harm * crowd(PI * B.keg.reach ** 2) / W.once;
    case 'demolitionist': { // the barrel, by how hard it is on average over the ground it reaches, then the hand axe
      const { reach: R, full: F, harm: [most, least] } = POWDER, near = (F * F + 2 / (R - F) * (R * (R * R - F * F) / 2 - (R ** 3 - F ** 3) / 3)) / (R * R); return one + (least + (most - least) * near) * crowd(PI * R * R) / W.once;
    }
    default: return one;
  }
}
function reach(k: Scored): number {
  if (isInfernalKind(k)) return INFERNAL_MELEE[k].reach;
  const B = BLOWS;
  switch (k) {
    case 'archer': case 'crossbow': return REACH; case 'mountainMage': return ROCK.reach; case 'longbow': return LONGBOW_REACH; case 'bowman': case 'orcbow': case 'mountedArcher': return SIGHT;
    case 'pikeman': return B.pike.reach; case 'griffinKnight': return SPEAR.reach; case 'reliefCavalry': return B.saddle.reach; case 'troll': return B.troll.reach; case 'siegeGiant': return SWEEPS; case 'golem': return B.golem.reach; case 'dornak': return B.dornak.reach;
    case 'wyvern': return B.wyvern.reach; case 'zombear': return CLAWS.reach; default: return WEIGHTS.arm;
  }
}
/** Square metres of a person as seen from the front, of ordinary and of heavy build. */
const BODY = [.796, 1.206];
/** Health, the mount's too, over the share of an arrow, a blade and a heavy blow that gets through on average. */
function toughness(k: Scored): number {
  const heavy = isRaiderKind(k) ? FOLK[k].big : +!!bodyShape(k).size, body = BODY[0] * (1 - heavy) + BODY[1] * heavy, m = MOUNT[k]; let [arrow, blade] = HIDES[k] ?? [1, 1];
  if (isPlated(k)) arrow = BLOWS.plate; if (SHIELDS[k]) { const [w, h] = SHIELDS[k].h; arrow *= 1 - Math.min(.9, 4 * w * h / body); } if (isBlade(k)) blade *= BLOWS.parried / BLOWS.raider.hits;
  const hp = UNIT_SPEC[k].hp * (k === 'batSwarm' ? BLOWS.bat.swarm : 1) + (m ? FOLK[m].hp : 0) + (k === 'dornak' ? BLOWS.dornak.riders * FOLK.bowman.hp : k === 'infernalGolem' ? INFERNAL_RIDERS * FOLK.imp.hp : 0);
  return hp / ((arrow + blade + 1) / 3);
}
/** Credits for one of them: the Sandbox price for raiders, which is on the castle's scale, and a share of the call for those who answer one. Null for villagers, who cost none. */
const credits = (k: Scored) => (k === 'reliefCavalry' ? CALLS.horn.price / RELIEF.knights : k === 'giantEagle' ? CALLS.eagle.price / 2 : UNIT_SPEC[k].cost) || null;

export interface Power {
  kind: Scored | Animal; /** its page */ id: string; own: boolean;
  tough: number; attack: number; /** factors, 1 for a footman */ reach: number; move: number; skill: number; skills: readonly string[];
  power: number; cost: number | null; /** power for each credit */ worth: number | null; /** damage a second for each credit, on one target */ harm: number | null; /** share of its test duels won */ duels: number | null;
}
const HOME = ['dog', 'bear', 'archer', 'longbow', 'crossbow', 'guard', 'mason', 'knight', 'pikeman', 'griffinKnight', 'vanguard', 'demolitionist', 'mountainMage', 'villager', 'reliefCavalry', 'giantEagle'];
function factors(tough: number, attack: number, range: number, speed: number, flies: boolean, skills: readonly string[]) {
  const W = WEIGHTS;
  const reach = 1 + Math.max(0, range - W.arm) / W.reach;
  const move = (speed / TUNE.raiderSpeed) ** W.pace * (flies ? W.flies : 1);
  const skill = 1 + W.skill * skills.length;
  return { tough, attack, reach, move, skill, skills, all: Math.sqrt(tough * attack * reach) * move * skill };
}
const raw = (k: Scored) => factors(toughness(k), attack(k), reach(k), travelSpeed(k), travelsOn(k) in FLIGHT_SPEED, SKILLS[k] ?? []);
const FOOTMAN = raw('footman').all;
export const pageOfKind = (k: FieldKind | Animal) => (k === 'ladder' ? 'ladderman' : k);
function score(kind: Power['kind'], { all, ...parts }: ReturnType<typeof factors>, cost: number | null, one: number | null, duels: number | null): Power {
  const power = Math.round(100 * all / FOOTMAN);
  return { kind, id: pageOfKind(kind), own: HOME.includes(kind), ...parts, power, cost,
    worth: cost === null ? null : power / cost, harm: cost !== null && one !== null ? one / cost : null, duels };
}

/** A single scale for troops, raiders and releases. Animals have no duel samples. */
export const POWERS: Power[] = [
  ...(Object.keys(UNIT_SPEC) as FieldKind[]).filter((k): k is Scored => !isMount(k))
    .map(k => score(k, raw(k), credits(k), main(k), MEASURED.duels[k] ?? null)),
  ...(Object.keys(animals) as Animal[]).map(kind => {
    const { hp, speed, range, damage, interval } = animals[kind], bite = damage / interval;
    return score(kind, factors(hp, bite, range, speed, false, []), hardwareCost({ kind }), bite, null);
  }),
];
const BY = new Map(POWERS.map(p => [p.id, p]));
export const powerOf = (id: string) => BY.get(id);
export { RIDER } from './combatBase.ts';
/** Where one stands among all who have that number, 1 for the highest. */
export const rank = (p: Power, of: 'power' | 'worth') => { const all = POWERS.filter(x => x[of] !== null); return [all.filter(x => x[of]! > p[of]!).length + 1, all.length] as const; };
/** The value as it is shown everywhere. */
export const worthText = (v: number) => (v < 10 ? v.toFixed(1) : String(Math.round(v * 10) / 10));
