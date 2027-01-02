import { cordIssue, pruneCords } from './fittings.ts';
import { contacts, obb, aabbHalf, overlaps } from './model.ts';
import { canEquip, equipment } from './equipment.ts';
import { raiderCamp } from './layout.ts';
import { fills, readShard } from './shards.ts';
import { bitOf } from './wreckage.ts';
import { spikeCost } from './spikes.ts';
import { assessTraps,captureTraps,freezeIssue,readBills,resetTotal,resetPieces,type ResetBill } from './trapRestoration.ts';
import { towerBuild, isTower, storeysFor, tallFor } from './belfry.ts';
import { bodyCost, ENGINE_LIMIT, LAST_WAVE, SURVIVAL_WAVE_LIMIT, RaidBudget, crewFor, arrives, creatures, horde as fielded, guests, joining, newcomers, specialists, dornaksIn, TROOP_COST, waveBudget, readArmy, type Army } from './armies.ts';
import { ALONE } from './dornak.ts';
import { hash } from './math.ts';
import { INFERNAL, FOLK, isInfernalKind, type InfernalKind } from './roster.ts';
import { DORNAK_RIDERS, INFERNAL_RIDERS, cableError, fasteningKey, fasteningMembers, suspensionError, priceShare, riseShare, trapCapacity, fasteningCost, pieceCost, pieceLabel, POST_HEIGHTS, postShare, FASTEN_COST, KINDS, SPEC, UNIT_KINDS, UNIT_SPEC, cost, isStone, parseBlueprint, placementError, pruneFastenings,
  backOf, habit, type Blueprint, type EngineSpec, type Fastening, type Group, type Piece, type RaiderType, type Rubble, type Scenario, type Unit, type V3, type Weather, GARRISON, rolls } from './model.ts';
import { readScars } from './wounds.ts';
import { cleanRounds, type Quiver } from './ammunition.ts';
import { blame, readIntel, learn, type Intel } from './scouting.ts';
import { chief, committed, counter, decoys, FEINT, feints, isRig, muster, readCastle, scout, shunned, styleOf, type Asset, type Castle, type Orders } from './commander.ts';
import { mechanismLock, survivalOnlyUnits, waveLock } from './unlocks.ts';
import { groundOf, readMap, type SurvivalMap } from './survivalMaps.ts';
import { DRILLS, fresh, readCareer, readHeld } from './veterans.ts';
import type { Survey } from './sim.ts';
import type { Call } from './saddle.ts';
import { timeOf, type SimEvent } from './tune.ts';
import { readEnds } from './tears.ts';
import { featPoints, readFeats, type FeatId, type Feats } from './feats.ts';

export type Difficulty = 'easy' | 'normal' | 'hard';
export interface ResetLine { name: string; n: number; credits: number }
export interface SurvivalState {
  rounds?: Quiver; ammoSpent?: number; intel?: Intel;
  army?: Army;
  /** the ground it is fought on, the old yard when left out */ map?: SurvivalMap;
  /** the castle as the scouts saw it when the last wave ended */ scouted?: Castle;
  /** the commander holds nothing back */ merciless?: true;
  /** begun again at the wave that was lost, so it never counts as a best */ practice?: true;
  version: 1; difficulty: Difficulty; seed: number; wave: number; credits: number; blueprint: Blueprint;
  score: number; best: number; over: boolean; won: boolean;
  /** achievements of this siege, each with the wave that earned it */ feats?: Feats;
  history: { wave: number; won: boolean; reason: string; t: number; earned: number; /** what the ground added. Kept with the wave, so that its amount can change */ ground?: number; lost: number; down: number; killCost?: number; payVersion?: 2; bearsDown?: number; wrecked: number; /** defenders who fell. Older saves do not say */ fell?: number; /** kinds of those who reached a new level, one for each. Only where there were any */ rose?: string[] }[];
  // A survey alone cannot distinguish old pieces from purchases, or a broken tie from one never built.
  carried?: string[];
  pending?:ResetBill[];
  lastReset?:{count:number;credits:number;lines?:ResetLine[]};
  loose?: Fastening[];
  /** help paid for and not sent for yet */
  calls?: Partial<Record<Call, 1>>;
  /** the captain who leads the raids, and what they saw your castle do last */
  rival?: Rival;
  /** what the last wave broke beyond repair, as it stood before, so it can be put back */
  broken?: { pieces: Piece[]; fastenings: Fastening[] };
  /** masons who lived through the last wave. They rebuild for less: see helping */ menders?: number;
  /** what they took off each piece that went back up, so that nobody sells it for more than it cost */ eased?: Record<string, number>;
}

/** `n` counts the captains so far. Without `side` and `by` they have learned nothing yet. */
export interface Rival { n: number; /** where most raiders fell */ side?: 'left' | 'right'; /** what stopped most of them */ by?: 'arrows' | 'blades' | 'traps' | 'walls' }
/** What a captain takes home from a lost wave. One who falls takes it to the grave, and the next one starts from nothing. */
function studied(was: Rival | undefined, events: SimEvent[], tick: number, rigs: Set<string>): Rival {
  const n = was?.n ?? 1, downs = events.filter(e => e.type === 'down' && e.tick <= tick && RAIDER.test(e.id)); if (downs.some(e => e.id.startsWith('captain-'))) return { n: n + 1 };
  const left = downs.filter(e => e.pos[0] < -1.5).length, right = downs.filter(e => e.pos[0] > 1.5).length, by = { arrows: 0, blades: 0, traps: 0, walls: 0 };
  for (const e of downs) by[blame(e.other ?? '', rigs.has((e.other ?? '').replace(/(\d)[a-z]+$/, '$1')))]++;
  const most = (Object.keys(by) as (keyof typeof by)[]).reduce((a, b) => by[b] > by[a] ? b : a);
  return { n, ...(Math.max(left, right) >= 3 && Math.max(left, right) > 1.4 * Math.min(left, right) && { side: left > right ? 'left' as const : 'right' as const }), ...(downs.length && { by: most }) };
}
const RAIDER = new RegExp(`^(${INFERNAL.join('|')}|torch|dornak|footman|axeman|shield|ladder|ladderman|bowman|captain|blackKnight|crew|golem|troll|warg|orc|orcbow|sapper|stealthGrappler|mountedArcher|batSwarm|powderGoblin|siegeGiant|necromancer|harpy|wyvern)-`);

// Only IDs accepted by the raider/horde event filters reach this point.
function defeatedCost(id: string) {
  const stem = id.slice(0, id.indexOf('-'));
  return bodyCost(stem === 'ladderman' ? 'ladder' : stem as RaiderType);
}
const maxBodyCost = Math.max(...(Object.keys(TROOP_COST) as RaiderType[]).map(bodyCost));

const PAY_SCALE = { easy: 1.45, normal: 1, hard: 0.72 };
/** What a hard ground adds for every wave held, in the same share of Normal as the rest of the pay. */
export const groundWage = (d: Difficulty, map?: SurvivalMap) => Math.round((groundOf(map).wage ?? 0) * PAY_SCALE[d]);
/** More than any ground adds, for reading saves. */
const WAGE_LIMIT = 150;
const FRAME_BONUS = 10;
/** Wave 1 starts at 1×. Only the holding reward compounds, through the finale.
 * Unversioned records used a wave 20 cap or a single combined rounding. */
function pay(d: Difficulty, wave: number, killCost: number, wrecked: number, rate: 'current' | 'previous' | 1 | 1.4 = 'current') {
  const scale = PAY_SCALE[d];
  const base = 58 + 5 * wave, kills = killCost / 2, engines = wrecked * 10;
  if (typeof rate === 'number') return Math.round(rate * (base + kills + engines) * scale);
  const bounty = rate === 'current' ? kills * .9 + engines * .95 : kills + engines;
  const growth = 1.03 ** (Math.min(wave, rate === 'current' ? LAST_WAVE : 20) - 1);
  return Math.round(Math.round(1.4 * base * scale) * growth) + Math.round(1.4 * bounty * scale);
}
/** Read the same payout rules as save validation, including historical rounding.
 * Bounties round together, so allocate the remainder to the engine line. */
export function waveEarnings(s: Pick<SurvivalState, 'difficulty' | 'army'>, h: SurvivalState['history'][number]) {
  if (!h.won) return undefined;
  const points = h.killCost ?? (s.army === 'zombies' ? 0 : h.down * 4);
  const rates = h.payVersion === 2 ? ['current'] as const :
    h.killCost === undefined ? ['previous', 1.4, 1] as const : ['previous'] as const;
  for (const rate of rates) {
    const total = pay(s.difficulty, h.wave, points, h.wrecked, rate);
    const ground = h.ground ?? 0, frame = h.earned - total - ground;
    if (frame !== 0 && frame !== (rate === 'current' ? FRAME_BONUS : 20)) continue;
    const held = pay(s.difficulty, h.wave, 0, 0, rate);
    const withKills = pay(s.difficulty, h.wave, points, 0, rate);
    return { held, raiders: withKills - held, engines: total - withKills, ...(ground && { ground }), frame };
  }
}
export function waveNet(s: Pick<SurvivalState, 'ammoSpent' | 'lastReset'>, earned: number) {
  return earned - (s.ammoSpent ?? 0) - (s.lastReset?.credits ?? 0);
}
const purse = { easy: 360, normal: 280, hard: 210 };
/** What a siege starts with. Easy and Hard keep their share of what the ground brings on Normal, but Hard has nothing to spare: with less, the first wave takes the bell. */
export const startingCredits = (d: Difficulty, map?: SurvivalMap) => {
  const n = Math.round(purse[d] * (groundOf(map).purse ?? purse.normal) / purse.normal / 5) * 5;
  return d === 'hard' ? Math.max(purse.hard, n) : n;
};
export function newSurvival(difficulty: Difficulty, seed: number, army: Army = 'classic', merciless = false, map?: SurvivalMap): SurvivalState {
  const blueprint: Blueprint = { version: 2, scenario: 'survival', scenarioVersion: 1, seed, pieces: [], fastenings: [], units: [], rubble: [] };
  return { version: 1, army, ...(readMap(map) && { map: readMap(map) }), ...(merciless && army !== 'zombies' && { merciless: true as const }), seed, difficulty, blueprint, rounds:{}, ammoSpent:0, wave: 1, credits: startingCredits(difficulty, map), score: 0, best: 0,
    over: false, won: false, history: [], carried: [], loose: [] };
}

type Engine = EngineSpec['type'];
type Troop = Exclude<RaiderType, 'crew' | 'torch' | 'dornak' | 'zombear' | 'zombie' | 'orc' | 'orcbow' | 'troll' | 'golem' | 'warg'>;
interface Wave { people: Partial<Record<Troop, number>>; engines: Engine[]; warning: string; weather?: Weather }
const waves: Wave[] = [
  { people: { footman: 8 }, engines: [], warning: 'Footmen can slip through either side passage.' },
  { people: { footman: 8, shield: 3 }, engines: ['catapult'], warning: 'A catapult can throw stones over your front wall.' },
  { people: { footman: 9, axeman: 3, shield: 2 }, engines: ['catapult'], warning: 'Axemen will cut through exposed timber.' },
  { people: { footman: 7, ladder: 6, shield: 4, axeman: 4 }, engines: ['catapult', 'catapult'], warning: 'Ladder carriers can get over low walls.' },
  { people: { shield: 6, footman: 8, axeman: 5, bowman: 4 }, engines: ['ballista', 'catapult'], warning: 'Bowmen and a ballista can reach defenders in the open.' },
  { people: { shield: 8, footman: 8, axeman: 5, bowman: 4 }, engines: ['ram', 'catapult'], warning: 'Shields cover a ram on its way to your gate.' },
  { people: { shield: 7, bowman: 6, ladder: 4, footman: 8, captain: 1 }, engines: ['ballista', 'ram', 'ballista'], warning: 'A captain keeps the raiders steady when they would rather run.' },
  { people: { footman: 8, axeman: 9, shield: 10, captain: 1, ladder: 6 }, engines: ['catapult', 'ram', 'ballista'],
    weather: { sky: 'night', rain: 0.9, wind: [-3, 2] }, warning: 'Sappers go for the foot of your walls. Night rain makes stone slippery and cuts bow range.' },
  { people: { footman: 8, axeman: 7, ladder: 5, bowman: 5, shield: 8, captain: 2 }, engines: ['catapult', 'ballista', 'catapult'], warning: 'Heavy stones will fly all day.' },
  { people: { footman: 8, axeman: 9, shield: 10, captain: 2, ladder: 6 }, engines: ['catapult', 'trebuchet', 'catapult'], warning: 'The first trebuchet arrives. It throws heavy stones from far behind the camp, out of reach of your bows. Sally out, or hold on.' },
  { people: { shield: 10, bowman: 8, footman: 5, axeman: 8, captain: 2 }, engines: ['ram', 'volley', 'catapult'], warning: 'Grapplers climb where nobody is looking, and a volley cart knocks people off their feet ten bolts at a time.' },
  { people: { footman: 8, axeman: 7, ladder: 5, bowman: 5, shield: 8, captain: 2 }, engines: ['catapult', 'trebuchet', 'catapult'],
    weather: { sky: 'dusk', rain: 0, wind: [7, -4] }, warning: 'Heavy stones will fly all evening, and dry winds carry fire across timber.' },
  { people: { shield: 8, bowman: 8, footman: 6, axeman: 6, captain: 2 }, engines: ['volley', 'ram', 'trebuchet', 'catapult'], warning: 'Bats go for your people while the engines work on your walls.' },
  { people: { shield: 10, bowman: 8, footman: 5, axeman: 8, captain: 2 }, engines: ['tower', 'ballista', 'catapult'], warning: 'A siege tower can drop a ramp onto your wall.' },
  // The finale: nobody new, everything at once.
  { people: { shield: 8, captain: 2, axeman: 5, ladder: 4, bowman: 4, footman: 4 }, engines: ['tower', 'ram', 'tower', 'trebuchet', 'trebuchet'],
    warning: 'Two siege towers and a ram advance together under heavy fire. Hold this one and the siege is won.' },
];
/** Someone the player has not met comes in this wave, or the weather is the story. */
const lesson = (n: number) => n >= LAST_WAVE || newcomers('classic', n, false).length > 0;
const machineHP: Record<Engine, number> = { ram: 12, tower: 16, trebuchet: 12, ballista: 6, catapult: 8, bastion: 12, volley: 6 };
/** Those the Classic army has. */
const THEIRS = (Object.keys(machineHP) as Engine[]).filter(k => arrives('classic', k, false) < Infinity);

// The opening orders above are mix weights. Spend the same allowance as
// any other army on the specified machines, then the preferred formation.
function classic(s: SurvivalState, w: Wave) {
  const raid = new RaidBudget(s.wave, s.difficulty, false);
  const omit = s.difficulty === 'easy' && w.engines.length > 2
    ? w.engines.findLastIndex(k => k === 'trebuchet' || k === 'catapult' || k === 'ballista' || k === 'volley') : -1;
  const usual = w.engines.filter((_, i) => i !== omit);
  if (s.scouted || s.intel) {
    const { special, debut } = specialists('classic', s.wave, false), here = (k: Asset) => s.wave >= arrives('classic', k as Troop, false);
    // Everybody met so far is there to choose from, though those the wave is not known for come in smaller numbers.
    const met = Object.fromEntries((['footman', 'shield', 'axeman', 'ladder', 'bowman'] as const).filter(here).map(k => [k, 1]));
    const finale = s.wave === LAST_WAVE;
    const orders: Orders = { finale, n: s.wave, army: 'classic', seed: s.seed, chief: chief('classic', s.intel, s.rival), castle: s.scouted, intel: s.intel, threat: s.rival?.by, merciless: s.merciless,
      ranks: { ...met, ...w.people }, engines: finale ? [] : usual, machines: THEIRS.filter(here), slots: ENGINE_LIMIT, front: 6, back: 5,
      special, debut: [...debut, ...newcomers('classic', s.wave, false).filter(k => Object.hasOwn(w.people, k) || Object.hasOwn(machineHP, k))] };
    if (!committed(orders) || s.wave === arrives('classic', 'dornak', false)) raid.recruit('dornak', dornaksIn(s.wave));
    if (s.rival?.by && here('captain')) raid.recruit('captain'); // whoever learned something comes to see it used
    if (finale) for (const k of usual) raid.equip(k); // the engines the player was promised, whoever leads
    muster(raid, orders);
    return raid;
  }
  raid.recruit('dornak', dornaksIn(s.wave));
  for (const k of usual) raid.equip(k);
  guests(raid, 'classic', s.wave, false);
  raid.fill(w.people);
  return raid;
}

function endless(seed: number, wave: number): Wave {
  let i = 0;
  const rand = () => hash(seed ^ Math.imul(wave, 7919), ++i);
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];
  const engines: Engine[] = [];
  const target = Math.min(ENGINE_LIMIT, 4 + Math.floor((wave - LAST_WAVE - 1) / 6));
  for (let j = 0; j < target; j++) {
    // Six machines fit ahead of the camp. Trebuchets have their own back row.
    const back = engines.filter(k => k === 'trebuchet').length;
    engines.push(pick(THEIRS.filter(k => k === 'trebuchet' ? back < 5 : j - back < 6)));
  }
  const elite = Math.min(8, Math.floor((wave - LAST_WAVE - 1) / 6));
  const people = {
    shield: 10 + elite + pick([0,3,6]), footman: 18 - elite, axeman: pick([8,11,14]),
    ladder: pick([6,8,10]), bowman: pick([8,10,12]), captain: 2 + Math.floor(elite / 3),
  };
  const rain = pick([0, 0, 0.4, 0.9]), sky = rain > 0.5 ? 'storm' : pick<Weather['sky']>(['day', 'night', 'dawn', 'dusk']);
  const wind: Weather['wind'] = [Math.round(rand() * 14 - 7), Math.round(rand() * 10 - 5)];
  const warning = rain ? 'Rain weakens bowstrings and loosens the footing under stone.' :
    Math.hypot(...wind) > 4 ? 'Strong winds will carry arrows and flames off course.' : 'Watch both flanks as fresh crews enter the yard.';
  return { people, engines, weather: { sky, wind, rain }, warning };
}

// Artillery sets up along the road once the bell is in range.
// Trebuchets are already in position behind the camp.
const buildFront = 17;
const camp = raiderCamp(buildFront, 11);
export function survivalField(ground: ReturnType<typeof groundOf>) {
  const yard = { x0: -14, x1: 14, z0: -11, z1: camp.entry.z1 };
  return {
    terrain: ground.terrain(), ...(ground.id !== 'yard' && { ground: ground.id }), ...(ground.moats && { moats: ground.moats() }),
    yard, build: { ...ground.build, z0: backOf(yard), z1: buildFront },
    entry: { ...camp.entry }, bell: [0, 0, -7] as V3, ring: 1.7, markY: 1.1,
  };
}
/** The walk from the camp to the bell takes this many times as long as when the camp stood by the building ground, so a siege lasts that much longer. */
const WALK = 1.45;
const waveDuration = (wave: number) => Math.round(Math.min(150, 75 + (wave - 1) * 8) * WALK);
/** Every other trebuchet throws burning debris, and each of them does at a castle that is mostly wood. Not in the rain. */
export const throwsFire = (i: number, wood: number, rain: number) => rain < 0.3 && (i % 2 === 1 || wood > 0.6);
/** Where they stand side by side, each a step from the next. Men beside a tower, or two giants behind one, take more room, as long as the road has it. */
function rowOf(more: number[]) {
  const n = more.length, step = n === 6 ? 3.6 : 3.7, room = Math.max(0, 25 - n * step), all = more.reduce((a, b) => a + b, 0), k = all ? Math.min(1, room / all) : 0, out: number[] = []; let x = -(n * step + k * all) / 2;
  for (const m of more) { out.push(+(x + (step + k * m) / 2).toFixed(4)); x += step + k * m; }
  return out;
}
/** How much wider than the usual step a tower of that height is with whoever pushes it. */
const comingWide = (type: Engine, wall?: number) => { if (!isTower(type)) return 0; const b = towerBuild(type, storeysFor(type, wall)), out = Math.max(b.dims[0] / 2, ...b.spots.map(p => Math.abs(p[0]) + (type === 'bastion' ? 1.1 : .35))); return Math.max(0, 2 * out - 3.4); };
export function deployment(types: Engine[], s: SurvivalState, rain = 0): EngineSpec[] {
  const back = types.filter(k => k === 'trebuchet').length;
  const ids = new Set(s.blueprint.pieces.map(p => p.id));
  let a = 0, b = 0; const P = s.blueprint.pieces, wood = P.length ? P.filter(p => !isStone(p.kind)).length / P.length : 0;
  const lanes = rowOf(types.filter(k => k !== 'trebuchet').map(k => comingWide(k, s.scouted?.wall)));
  return types.map((type, i) => {
    const far = type === 'trebuchet', rolling = rolls(type);
    const x = far ? 3.7 * (b++ - (back - 1) / 2) : lanes[a++], tall = tallFor(type, s.scouted?.wall);
    let n = 1;
    while (ids.has(type + '-' + n)) n++;
    const id = type + '-' + n; ids.add(id); const hot = far && throwsFire(b - 1 + s.wave, wood, s.army === 'zombies' ? 1 : rain);
    return { type, id, x, z: far ? camp.trebuchet : buildFront + (rolling ? 3 : 4.2), t: i * 1.5, ...(!far && { from: camp.haulFrom }),
      ...tall, crew: crewFor(type, false, tall.storeys), hp: machineHP[type],
      aim: habit(type), ...(hot && { hot }) };
  });
}

function groupsFor(people: RaidBudget['people']): Group[] {
  const entries = Object.entries(people) as [RaiderType, number][];
  // The slow mount needs a head start. Shields lead the infantry.
  const lead = (type: RaiderType) => type === 'dornak' ? 2 : type === 'shield' ? 1 : 0;
  return entries.sort(([a], [b]) => lead(b) - lead(a))
    .map(([type, count], i) => ({ type, t: i, count }));
}

// Extra slots cost 24, 26, 28, ... in standing structures.
// The sum for n slots is n * (n + 23). Invert it to count paid slots.
const FIRST_SLOT = 24;
const halfOffset = (FIRST_SLOT - 1) / 2;
const shelterWorth = (n: number) => n * (n + FIRST_SLOT - 1);
const extraSlots = (worth: number) => Math.floor(Math.sqrt(worth + halfOffset ** 2) - halfOffset);
const pieceValue = (p: Piece) => p.cut || p.kind === 'roof' ? pieceCost(p) : SPEC[p.kind].cost * (p.postHeight ? riseShare(p) : 1);
/** Standing structures provide shelter. Survivors keep their places after a breach. */
export function lodging(s: SurvivalState): { room: number; more: number } {
  const base = s.difficulty === 'easy' ? 6 : 5;
  const worth = s.blueprint.pieces.reduce((sum, p) => {
    if (p.inactive || p.gear || ['trap', 'engine'].includes(SPEC[p.kind].mat)) return sum;
    return sum + pieceValue(p);
  }, 0);
  const room = base + extraSlots(worth);
  const next = Math.max(room, s.blueprint.units.length) + 1;
  return { room, more: Math.ceil(shelterWorth(next - base) - worth) };
}
export const shelter = (s: SurvivalState) => lodging(s).room;
const HOST_WARNING: Record<InfernalKind, string> = {
  imp: 'Imps can chop through posts. Guard the path to the bell.',
  hellhound: 'Hellhounds sit for a heartbeat before they pounce.',
  cinderborn: 'Shoot the Cinderborn before its fuse burns down beside your wall.',
  chainFiend: 'A Chain Fiend can pull a guard out of line. Keep a second rank ready.',
  gargoyle: 'Gargoyles fly over walls to dive at archers.',
  succubus: 'A Succubus can interrupt a fighter’s attacks. Keep someone close.',
  hellsmith: 'Hellsmiths break walls with their hammers. Catch them in traps.',
  infernalGolem: 'A Golem throws three Imps at your platforms. Break the belfry or build a roof.',
  soulReaper: 'The Soul Reaper heals as fighters fall nearby. Shoot it first.',
  pitLord: 'The Pit Lord inspires his allies. Aim your siege engines at him.',
};
function hostWarning(wave: number, ranks: Partial<Record<RaiderType, number>>) {
  if (wave === LAST_WAVE) return 'The whole Infernal Host marches with the Pit Lord. Hold this wave to win the siege.';
  const fresh = newcomers('infernal', wave, false)[0];
  if (isInfernalKind(fresh)) return HOST_WARNING[fresh];
  const threat = INFERNAL.findLast(k => ranks[k]);
  return HOST_WARNING[threat ?? 'imp'];
}
export function survivalScenario(s: SurvivalState): Omit<Scenario, 'groups'> & { groups: Group[] } {
  const w = waves[s.wave - 1] ?? endless(s.seed, s.wave);
  const army = s.army ?? 'classic';
  const raid = army === 'classic' ? classic(s, w) : null;
  const beasts = army === 'classic' ? null : fielded(army, s.wave, s.difficulty, false, s.intel, s.seed, s.scouted, s.merciless);
  const horde = beasts?.people, engines = deployment((raid ?? beasts!).engines, s, w.weather?.rain);
  // Give the slower trolls a head start. Stagger the ranks so they
  // converge at the defence instead of arriving as separate waves.
  const lead = (type: string) => type === 'golem' || type === 'infernalGolem' ? 2 : type === 'troll' || type === 'pitLord' ? 1 : 0;
  const groups: Group[] = horde ? Object.entries(horde)
    .sort(([a], [b]) => lead(b) - lead(a))
    .map(([type, count], i) => ({ type: type as RaiderType, count, t: i * .65 }))
    : groupsFor(raid!.people);
  // Fast ones and the answer to the last raid go round the side that held worse, or that has less on it.
  const side = s.rival?.side ? s.rival.side === 'left' ? 'right' : 'left' : s.scouted?.thin;
  if (army !== 'zombies') for (const g of groups) {
    if (g.type === 'captain' && s.rival) g.nameId = 'captain-' + s.rival.n;
    if (s.rival?.by === 'traps' && g.type !== 'footman' && g.type !== 'dornak') g.t += 5;
    if (side && (s.rival?.by && g.type === counter(s.rival.by, army) || (g.type === 'hellhound' || g.type === 'warg' || g.type === 'mountedArcher' || g.type === 'stealthGrappler') && styleOf(s.seed, chief(army, s.intel, s.rival)) === 'rider')) g.from = side;
  }
  if (s.intel && army === 'zombies') {
    // Split only the walking dead. A flanking order never converts a bear.
    const walkers = groups.find(g => g.type === 'zombie')!;
    const count = Math.floor(walkers.count * .65);
    walkers.count -= count;
    groups.unshift({type:'zombie',count,from:s.intel.side,t:0});
    walkers.from = s.intel.side === 'left' ? 'right' : 'left';
    walkers.t = s.intel.threat === 'traps' ? 4 : 1;
  }
  const show = feints({ army, seed: s.seed, chief: chief(army, s.intel, s.rival), intel: s.intel });
  if (show) {
    const few = decoys(Object.fromEntries(groups.map(g => [g.type, g.count]))), loud = Object.entries(few) as [RaiderType, number][];
    for (const g of groups) { g.count -= few[g.type!] ?? 0; g.t += FEINT.wait; g.from = show === 'left' ? 'right' : 'left'; }
    groups.unshift(...loud.map(([type, count], i): Group => ({ type, count, t: i, from: show })), ...groups.splice(0).filter(g => g.count > 0));
  }
  const refused = shunned({ army, seed: s.seed, chief: chief(army, s.intel, s.rival), intel: s.intel });
  return { ...(show && { feint: { t: FEINT.wait, side: show } }), ...(refused.length && { refused: refused.map(({ x, z }) => ({ x, z })) }), ...(s.calls && { calls: { ...s.calls } }), supply:{credits:s.credits,rounds:cleanRounds(s.rounds),spent:0}, id: 'survival', version: 1, name: 'Survival', lesson: 'Wave ' + s.wave, brief: army === 'infernal' ? hostWarning(s.wave, horde!) : s.wave === LAST_WAVE && army !== 'zombies' ? army === 'classic' ? w.warning : 'A golem, a siege giant and a wyvern come at once, with everyone you have met before them. Hold this one and the siege is won.' : raid?.people.dornak
      ? (raid.people.dornak === 1 ? 'A Dornak carries three bowmen.' : 'Two Dornaks carry three bowmen each.') + ' Aim siege engines at the mount or bring down its riders to send it home.'
      : army === 'zombies' ? horde?.zombear ? 'Zombie bears climb walls, swim moats slowly and hunt the nearest person. Protect your archers.' : 'The dead heap up against your wall and climb over each other. Break the heap at its foot.' :
      army === 'fantasy' ? horde?.golem ? horde.golem > 1 ? `Forest golems and trolls are advancing. Save your heavy weapons for the giants.` : 'A forest golem is coming for the wall. Arrows glance off it. Aim every siege engine at it.' : horde?.troll ? 'Trolls sweep whole ranks aside. Spread out and watch for leaping wargs.' : horde?.warg ? 'Fast wargs can jump low walls. Keep a guard back for the orcs and footmen.' : horde?.orc ? 'Orcs take more blows than footmen. Meet them from behind a wall.' : w.warning : !s.scouted || lesson(s.wave) ? w.warning : 'The raiders choose their own order of battle now.', secret: true, seed: s.seed,
    survivalWave: s.wave, crew: Math.max(shelter(s), s.blueprint.units.length), budget: null, thrift: 0, stoneSupply: Infinity, allowed: KINDS.filter(k=>!waveLock(k,s.wave)),
    units: [...UNIT_KINDS,...survivalOnlyUnits.filter(k=>!waveLock(k,s.wave))],
    duration: waveDuration(s.wave), objective: true, repel: true, rush: 5, ...survivalField(groundOf(s.map)),
    groups, impacts: [], engines, weather: structuredClone(w.weather ?? { sky: 'day', rain: 0, wind: [0, 0] }), starter: s.blueprint };
}

const COUNTED = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
export function preview(s: SurvivalState) {
  const names: Record<string, string> = { dornak: 'Dornak', zombear: 'zombie bear', golem: 'forest golem', ladder: 'ladder carrier', tower: 'siege tower', bastion: 'stone siege tower', shield: 'shield bearer', stealthGrappler: 'grappler', mountedArcher: 'mounted archer', batSwarm: 'bat swarm', powderGoblin: 'powder goblin', siegeGiant: 'siege giant' };
  const { groups, engines, brief } = survivalScenario(s), counts = new Map<string, number>();
  for (const g of groups) counts.set(g.type!, (counts.get(g.type!)??0) + g.count);
  for (const e of engines!) {
    const type = e.hot ? 'fire trebuchet' : e.storeys ? `${COUNTED[e.storeys]}-storey ${names[e.type]}` : e.type; counts.set(type, (counts.get(type) ?? 0) + 1);
    const hands = e.type === 'bastion' ? 'siegeGiant' : 'crew member'; counts.set(hands, (counts.get(hands) ?? 0) + e.crew!);
    if (e.type === 'bastion') counts.set('orc archer', (counts.get('orc archer') ?? 0) + GARRISON);
  }
  if (counts.has('infernalGolem')) counts.set('Imp rider', INFERNAL_RIDERS * counts.get('infernalGolem')!);
  if (counts.has('dornak')) counts.set('rider', DORNAK_RIDERS * counts.get('dornak')!);
  const list = Array.from(counts, ([type, n]) => {
    if (isInfernalKind(type)) {
      const name = FOLK[type].name;
      return n + ' ' + (n === 1 || type === 'cinderborn' ? name : type === 'succubus' ? 'Succubi' : name + 's');
    }
    const name = names[type] ?? type;
    return n + ' ' + (n === 1 ? name : name.endsWith('man') ? name.slice(0, -3) + 'men' : name + 's');
  });
  return { list, warning: brief, joining: joining(s.army ?? 'classic', s.wave, false) };
}

export function outfit(s: SurvivalState, id: string): SurvivalState {
  const u = s.blueprint.units.find(x => x.id === id);
  if (s.over || !u || u.equipment || !canEquip(u.kind)) return s;
  const equipmentKind = u.kind, cost = equipment[equipmentKind].cost;
  if (s.credits < cost) return s;
  const units = s.blueprint.units.map(x => x === u ? {...x, equipment:equipmentKind} : x);
  return balance({...s, blueprint:{...s.blueprint, units}}, s.credits - cost);
}

function balance(s: SurvivalState, credits: number): SurvivalState {
  credits = +credits.toFixed(8);
  const score = s.history.reduce((sum, h) => sum + (h.won ? 100 : 0) + h.down * 5 + h.wrecked * 40, featPoints(s.feats));
  return { ...s, credits, score };
}

function missingTies(bp: Blueprint, original: Fastening[], map?: SurvivalMap) {
  const tied = new Set(bp.fastenings.map(fasteningKey));
  const missing = original.filter(f => !tied.has(fasteningKey(f)));
  return missing.length ? pruneFastenings(bp.pieces, missing, groundOf(map).terrain()) : [];
}

interface WaveResult { won: boolean; reason: string; tick: number; events: SimEvent[]; survey: Survey; frameIntact?: boolean }
export function applyResult(s: SurvivalState, result: WaveResult): SurvivalState {
  if (s.over) return s;
  const { won, reason, tick, events } = result, bp = s.blueprint;
  let survey = supportedLoads(result.survey);
  const down = new Set<string>(), wrecked = new Set<string>(), home = new Set(bp.pieces.map(p => p.id));
  let intact = result.frameIntact ?? true;
  for (const e of events) {
    if (e.tick > tick) continue;
    if (e.type === 'down' && (s.army === 'zombies' ? /^(zombie|zombear)-/.test(e.id) : RAIDER.test(e.id))) down.add(e.id);
    if (e.type === 'retreat' && e.id.startsWith('dornak-') && e.inferred === ALONE) down.add(e.id);
    if (e.type === 'wrecked' && !home.has(e.id)) wrecked.add(e.id);
    if (e.id.startsWith('frame-') && ['split', 'release', 'burnt', 'fracture'].includes(e.type)) intact = false;
  }
  const raised = new Set(events.findLast(e => e.raised && e.tick <= tick)?.raised), rose = survey.units.filter(u => raised.has(u.id)).map(u => u.kind);
  // Price each defeated body once, using the same point values as XP.
  const killCost = [...down].reduce((sum, id) => sum + defeatedCost(id), 0);
  const ground = won ? groundWage(s.difficulty, s.map) : 0;
  const earned = won ? pay(s.difficulty, s.wave, killCost, wrecked.size) + ground + (intact ? FRAME_BONUS : 0) : 0;
  const ammoSpent=result.survey.supply?.spent ?? 0;
  let credits=s.credits-ammoSpent+earned;
  let pending=s.pending, lastReset:SurvivalState['lastReset'];
  const plan=won?captureTraps(bp):undefined;
  let lost=bp.pieces.length-survey.pieces.length;
  if(plan?.pieces.length){
    // Keep a receipt before restoring the parts. Once restored, a replaced
    // barrel looks just like one that survived. Pending repairs are unpaid.
    const lines: ResetLine[] = [];
    const bills = assessTraps(plan, result.survey, (name, credits) => {
      if (!credits) return;
      const line = lines.find(l => l.name === name);
      if (line) { line.n++; line.credits += credits; }
      else lines.push({ name, n: 1, credits });
    });
    const total = resetTotal(bills);
    const afford=credits>=total.credits;
    const paid=afford?bills:bills.filter(b=>!b.credits), waiting=afford?[]:bills.filter(b=>b.credits>0);
    pending=[...pending??[],...waiting];
    const ids=new Set(plan.pieces.map(p=>p.id));
    const ties=new Set(plan.fastenings.map(f=>f.id));
    const parts=resetPieces(plan.pieces,pending);
    const newer=new Map(parts.map(p=>[p.id,p]));
    const still=new Map(survey.pieces.map(p=>[p.id,p]));
    // Returning a rig to its starting pose cannot refill a surviving ground trap.
    for (const p of parts) {
      const live = still.get(p.id);
      if (live && trapCapacity(p.kind)) newer.set(p.id, { ...p, wear: live.wear });
    }
    // Preserve drawing order, especially for a brace and its two hosts.
    const pieces=bp.pieces.flatMap(p=>newer.get(p.id)??still.get(p.id)??[]);
    const fastenings=[...survey.fastenings.filter(f=>!ties.has(f.id)),...plan.fastenings];
    const rubble=survey.rubble.filter(r=>!ids.has(r.recovered??r.fragmentOf??''));
    survey={pieces,fastenings,rubble,units:survey.units};
    lost=bp.pieces.length-pieces.length+bills.reduce((n,b)=>n+b.lost.length,0);
    const debit=resetTotal(paid);
    credits-=debit.credits;
    lastReset = { count: paid.length, credits: debit.credits, ...(afford && lines.length && { lines }) };
  }
  const blueprint = { ...bp, pieces:survey.pieces,units:survey.units,fastenings:survey.fastenings,rubble:survey.rubble };
  if (won) blueprint.units = blueprint.units.map(u => ({ ...u, career:u.career ?? fresh(), held: (u.held ?? 0) + 1 }));
  const bearsDown = s.army === 'zombies' ? [...down].filter(id => id.startsWith('zombear-')).length : undefined;
  const entry = { payVersion: 2 as const, wave: s.wave, won, reason, ...(bearsDown !== undefined && {bearsDown}), t: Math.max(0, timeOf(tick)), earned, ...(ground && { ground }), lost, down: down.size, killCost, wrecked: wrecked.size, fell: bp.units.length - survey.units.length, ...(won && rose.length && { rose }) };
  // Preserve the pre-workshop save shape when there is no invoice.
  const {pending: _previousBills, lastReset: _previousReset, menders: _before, eased: _eased, ...base} = s, menders = won ? survey.units.filter(u => u.kind === 'mason').length : 0;
  const calls = s.calls && Object.fromEntries(Object.entries(s.calls).filter(([who]) => !events.some(e => e.type === 'order' && e.other === who && e.tick <= tick)));
  const next = balance({ ...base, ...(menders && { menders }), ...(calls && { calls }), blueprint, ammoSpent, rounds:cleanRounds(result.survey.supply?.rounds ?? s.rounds),
    intel:won && result.survey.study ? learn(s.intel,result.survey.study) : s.intel, ...(won && (s.army ?? 'classic') !== 'zombies' && { scouted: scout(survey.pieces, survey.units) }), history: [...s.history, entry], wave: s.wave + Number(won),
    over: !won, won: s.won || (won && s.wave === LAST_WAVE), ...(pending && {pending}), ...(lastReset && {lastReset}), ...(won && s.wave > 1 && (s.army ?? 'classic') === 'classic' && { rival: studied(s.rival, events, tick, new Set(bp.pieces.filter(isRig).map(p => p.id))) }),
    carried: survey.pieces.map(p => p.id), broken: brokenBy(bp, s.loose ?? [], survey, s.broken), loose: missingTies(blueprint, bp.fastenings.concat(s.loose ?? []), s.map) }, credits);
  return { ...next, best: Math.max(s.best, next.score) };
}

/** Books what the last wave achieved. Each counts once in a siege. */
export function award(s: SurvivalState, ids: Iterable<FeatId>): SurvivalState {
  const wave = s.history.at(-1)?.wave, feats = { ...s.feats }; if (!wave) return s;
  for (const id of ids) feats[id] ??= wave;
  if (!Object.keys(feats).length) return s;
  const next = balance({ ...s, feats }, s.credits); return { ...next, best: Math.max(s.best, next.score) };
}

export function fundTrap(s:SurvivalState,id:string):SurvivalState {
  const bill=s.pending?.find(b=>b.id===id);
  if(!bill||s.over||s.credits<bill.credits)return s;
  const pending=s.pending!.filter(b=>b!==bill);
  const pieces=resetPieces(s.blueprint.pieces,pending);
  return balance({...s,pending,blueprint:{...s.blueprint,pieces}},s.credits-bill.credits);
}

/** A released load isn't a foundation for rebuilding. Keep loose cargo only
 * while both supports and the deck's actual hold-back survived the survey. */
function supportedLoads(survey: Survey): Survey {
  if (!survey.pieces.some(p => p.cargo || p.sling?.deadfall)) return survey;
  const ids = new Set(survey.pieces.map(p => p.id));
  const held = new Set(survey.fastenings.filter(f => f.kind === 'rope' && f.b === 'ground').map(f => f.a));
  const decks = new Set(survey.pieces.filter(p => p.sling?.deadfall && held.has(p.id) &&
    ids.has(p.sling.left) && ids.has(p.sling.right)).map(p => p.id));
  const pieces = survey.pieces.filter(p => p.cargo ? decks.has(p.cargo) : !p.sling?.deadfall || decks.has(p.id));
  if (pieces.length === survey.pieces.length) return survey;
  const keep = new Set(pieces.map(p => p.id));
  return { ...survey, pieces, fastenings: survey.fastenings.filter(f => fasteningMembers(f).every(id => keep.has(id))) };
}

function brokenBy(bp: Blueprint, loose: Fastening[], survey: Survey, pending: SurvivalState['broken']) {
  const live = new Set(bp.pieces.map(p => p.id)), left = new Set(survey.pieces.map(p => p.id));
  const pieces = bp.pieces.filter(p => !left.has(p.id)).map(({ wear: _, ...p }) => p);
  for (const p of pending?.pieces ?? []) if (!live.has(p.id)) pieces.push(p);
  const gone = new Set(pieces.map(p => p.id));
  const ties = [...bp.fastenings, ...loose, ...pending?.fastenings ?? []];
  return { pieces, fastenings: ties.filter(f => fasteningMembers(f).some(id => gone.has(id))) };
}
/** Both economies rebuild footings first, then pay for a rack and its loose
 * stones together. A single lost stone can still go back on an intact deck. */
export function rebuildBatches(broken: Piece[]): Piece[][] {
  const ordered = [...broken].sort((a, b) => Number(!!a.sling) - Number(!!b.sling) || a.y - b.y);
  const decks = new Set(ordered.filter(p => p.sling?.deadfall).map(p => p.id));
  return ordered.filter(p => !p.cargo || !decks.has(p.cargo))
    .map(p => p.sling?.deadfall ? [p, ...ordered.filter(q => q.cargo === p.id)] : [p]);
}

export interface BrushSelection { ids: ReadonlySet<string>; supports: boolean }
interface RebuildFilter {
  wanted: Set<string>;
  needs: Map<string, Set<string>>;
  rejected: Map<string, string>;
}

/** Only direct bearings count. A post touching its neighbour sideways must
 * not select the rest of the palisade. A loaded rack is always one purchase. */
export function rebuildNeeds(s: SurvivalState, supports: boolean) {
  const pieces = s.broken?.pieces ?? [], byId = new Map(pieces.map(p => [p.id, p]));
  const needs = new Map(pieces.map(p => [p.id, new Set<string>()]));
  const link = (p: Piece, id?: string) => {
    if (id && id !== p.id && byId.has(id)) needs.get(p.id)!.add(id);
  };
  for (const p of pieces) {
    if (p.cargo && byId.has(p.cargo)) {
      link(p, p.cargo);
      link(byId.get(p.cargo)!, p.id);
    }
    if (!supports) continue;
    if (p.sling) {
      link(p, p.sling.left);
      link(p, p.sling.right);
      link(p, p.sling.rear);
    }
    for (const c of p.gear?.cords ?? []) {
      if (!c.line) link(p, c.to);
      else {
        const cable = s.broken?.fastenings.find(f => f.id === c.to);
        if (cable) for (const id of fasteningMembers(cable)) link(p, id);
      }
    }
  }
  if (supports) {
    const half = new Map(pieces.map(p => [p.id, aabbHalf(obb(p))[1]]));
    for (const c of contacts(pieces, [])) {
      const a = byId.get(c.a), b = byId.get(c.b);
      if (!a || !b) continue;
      const [top, foot] = a.y > b.y ? [a, b] : [b, a];
      if (Math.abs(top.y - half.get(top.id)! - foot.y - half.get(foot.id)!) >= .05) continue;
      // A corner contact alone bears no load. Probe slightly into the lower course.
      const probe = obb(top);
      probe.c[1] -= .09;
      if (overlaps(probe, obb(foot))) link(top, foot.id);
    }
  }
  return needs;
}

export function expandRebuild(ids: ReadonlySet<string>, needs: Map<string, Set<string>>) {
  const wanted = new Set(Array.from(ids).filter(id => needs.has(id)));
  for (const id of wanted) for (const dep of needs.get(id)!) wanted.add(dep);
  return wanted;
}

/** What each mason who was there for the wave takes off the price of a piece that goes back up, and how many of them find something to do. */
export const MASON_SHARE = .1, MASONS_HELP = 3;
/** Those of them who are still here. One hired since has not seen how it stood. */
export const helping = (s: SurvivalState) => Math.min(MASONS_HELP, s.menders ?? 0, s.blueprint.units.filter(u => u.kind === 'mason').length);
/** One thing the rebuild paid for. What it earned is below 0. */
export interface RebuildLine { what: 'piece' | 'ties' | 'repair' | 'rubble' | 'masons'; name?: string; n: number; credits: number }
/** Clears the rubble, mends what is worn and puts back what the last wave broke, lowest first, as far as credits allow.
 * note hears of every amount as it is spent, and together they are the whole price. */
export function rebuild(s: SurvivalState, note?: (line: RebuildLine) => void): SurvivalState {
  return putBack(s, note);
}

function putBack(s: SurvivalState, note?: (line: RebuildLine) => void, filter?: RebuildFilter): SurvivalState {
  if (s.over) return s;
  const cleared = salvage(s);
  // A brush stroke only buys the painted work. Keep the quick action's
  // blanket repair separate, but both clear debris before placing pieces.
  let cur = filter ? cleared : repair(cleared);
  if (note) {
    if (s.blueprint.rubble.length) note({ what: 'rubble', n: s.blueprint.rubble.length, credits: s.credits - cleared.credits });
    const worn = new Set(cleared.blueprint.pieces.filter(p => p.wear).map(p => p.id));
    const mended = cur.blueprint.pieces.filter(p => worn.has(p.id) && !p.wear).length + cur.blueprint.fastenings.length - cleared.blueprint.fastenings.length;
    if (mended) note({ what: 'repair', n: mended, credits: cleared.credits - cur.credits });
  }
  const sc = survivalScenario(s), ties = s.broken?.fastenings ?? [], left: Piece[] = [];
  const batches = rebuildBatches(s.broken?.pieces ?? []);
  const masons = helping(s), eased: Record<string, number> = { ...s.eased }; let worth = 0, off = 0;
  const pending = new Map(batches.flatMap(batch => batch.map(p => [p.id, batch] as const)));
  function place(batch: Piece[]) {
    if (!pending.has(batch[0].id)) return;
    for (const p of batch) pending.delete(p.id);
    const reject = (reason?: string) => {
      left.push(...batch);
      if (reason && filter) for (const p of batch) filter.rejected.set(p.id, reason);
    };
    if (filter && !filter.wanted.has(batch[0].id)) return reject();
    if (filter) for (const p of batch) for (const id of filter.needs.get(p.id)!) {
      const dep = pending.get(id);
      if (dep) place(dep);
      if (filter.rejected.has(id)) return reject('Needs ' + pieceLabel(id));
    }
    const bp = cur.blueprint, have = new Set(bp.pieces.map(q => q.id)), pieces = [...bp.pieces];
    for (const p of batch) {
      if (have.has(p.id)) return reject('Already in the yard');
      const reason = placementError(p, pieces, sc, bp.rubble);
      if (reason) return reject(reason);
      pieces.push(p);
      have.add(p.id);
    }
    if (batch.some(p => p.sling || p.cargo) && suspensionError(pieces)) return reject('Missing suspension or support');
    const tied = new Set(bp.fastenings.map(fasteningKey));
    const add = ties.filter(f => {
      const members = fasteningMembers(f);
      return members.every(id => have.has(id)) && batch.some(p => members.includes(p.id)) && !tied.has(fasteningKey(f));
    });
    const fastenings = [...bp.fastenings, ...add];
    if (batch.some(p => p.gear?.cords?.length) && cordIssue(pieces, [...fastenings, ...cur.loose ?? []])) return reject('Needs its trigger connection');
    // whole credits, counted over everything so far, so that small pieces are not left out
    const less = batch.map(p => { worth += p.fixed ? 0 : pieceCost(p); const k = Math.floor(worth * masons * MASON_SHARE + 1e-9) - off; off += k; return k; }), saved = less.reduce((n, k) => n + k, 0);
    const r = buy({ ...cur, credits: cur.credits + saved }, { ...bp, pieces, fastenings });
    if (typeof r === 'string') { off -= saved; worth -= batch.reduce((n, p) => n + (p.fixed ? 0 : pieceCost(p)), 0); return reject(r); }
    batch.forEach((p, i) => { if (less[i]) eased[p.id] = less[i]; });
    if (note) {
      for (const p of batch) note({ what: 'piece', name: pieceLabel(p.id, p).replace(/ \d+$/, ''), n: 1, credits: p.fixed ? 0 : pieceCost(p) });
      if (saved) note({ what: 'masons', n: masons, credits: -saved });
      const ties = cur.credits + saved - r.credits - batch.reduce((n, p) => n + (p.fixed ? 0 : pieceCost(p)), 0);
      if (add.length) note({ what: 'ties', n: add.length, credits: ties });
    }
    cur = r;
  }
  for (const batch of batches) place(batch);
  const gone = new Set(left.map(p => p.id));
  return { ...cur, ...(Object.keys(eased).length && { eased }), broken: left.length ? { pieces: left, fastenings: ties.filter(f => fasteningMembers(f).some(id => gone.has(id))) } : undefined };
}
/** What the rebuild button would cost and what makes that up, in whole credits that add up to the price. */
export function rebuildBill(s: SurvivalState) {
  const { total, lines, left } = quote(s);
  return { total, lines, left };
}

/** Preview and confirmation both run the real placement and spending rules. */
export function planRebuild(s: SurvivalState, choice: BrushSelection, needs = rebuildNeeds(s, choice.supports)) {
  const wanted = s.over ? new Set<string>() : expandRebuild(choice.ids, needs), rejected = new Map<string, string>();
  const bill = quote(s, { wanted, needs, rejected });
  const ready = new Set([...wanted].filter(id => !rejected.has(id)));
  return { ...bill, wanted, rejected, ready };
}

function quote(s: SurvivalState, filter?: RebuildFilter) {
  if (filter && !filter.wanted.size) return { after: s, total: 0, lines: [], left: brokenCount(s) };
  const lines: RebuildLine[] = [], after = putBack(s, line => {
    const same = lines.find(l => l.what === line.what && l.name === line.name);
    if (same) { if (line.what !== 'masons') same.n += line.n; same.credits += line.credits; } else lines.push({ ...line });
  }, filter);
  if (filter && filter.wanted.size === filter.rejected.size) return { after: s, total: 0, lines: [], left: brokenCount(s) };
  const total = Math.round(s.credits - after.credits), exact = lines.map(l => l.credits);
  for (const l of lines) l.credits = Math.floor(l.credits + 1e-6);
  const byRest = lines.map((_, i) => i).sort((a, b) => exact[b] - lines[b].credits - (exact[a] - lines[a].credits));
  for (let i = 0, rest = total - lines.reduce((n, l) => n + l.credits, 0); rest > 0 && i < byRest.length; i++, rest--) lines[byRest[i]].credits++;
  const order = ['piece', 'ties', 'masons', 'repair', 'rubble'];
  lines.sort((a, b) => order.indexOf(a.what) - order.indexOf(b.what) || b.credits - a.credits);
  return { after, total, lines, left: brokenCount(after) };
}
export const brokenCount = (s: SurvivalState) => s.broken?.pieces.length ?? 0;

export function spend(s: SurvivalState, after: Blueprint): number | string {
  if (s.over) return 'The siege is over.';
  // A saved yard can contain pre-unlock equipment from an older version.
  // Leave it usable, but enforce the same price-list gates on copies and plans.
  const mechanism = mechanismLock(after.pieces, s.wave, s.blueprint.pieces);
  if (mechanism) return mechanism;
  for (const items of [after.pieces,after.units]) for (const item of items) {
    const issue = waveLock(item.kind,s.wave);
    if (!issue) continue;
    const prior = items===after.pieces ? s.blueprint.pieces : s.blueprint.units;
    if (!prior.some(p=>p.id===item.id && p.kind===item.kind)) return issue;
  }
  const locked=freezeIssue(s.blueprint,after);
  if(locked)return locked;
  for (const f of after.fastenings) if (f.cable) {
    const error = cableError(f, after.pieces);
    if (error) return error;
  }
  if (after.pieces.some(p => p.cargo || p.sling?.deadfall)) {
    const invalid = suspensionError(after.pieces);
    if (invalid) return invalid;
    for (const p of after.pieces) if (p.sling?.deadfall &&
      !after.fastenings.some(f => f.a === p.id && f.b === 'ground' && f.kind === 'rope'))
      return 'A deadfall needs a release rope.';
  }
  const old = new Set(s.carried), keep = new Set(after.pieces.map(p => p.id));
  let credits = s.credits + cost(s.blueprint) - cost(after);
  const now = new Map(after.pieces.map(p => [p.id, p]));
  for (const p of s.blueprint.pieces) {
    if (!old.has(p.id) && !p.wear) continue;
    if (keep.has(p.id)) { // sawing a used piece short pays like taking that much of it down
      const q = now.get(p.id)!; if (p.kind === 'roof' || !(p.cut || q.cut)) continue;
      credits -= Math.max(0, pieceCost(p) - pieceCost(q)) / 2; continue;
    }
    credits -= p.cut || p.kind === 'roof' ? pieceCost(p) / 2 : SPEC[p.kind].cost * (p.tree || p.sling || p.postHeight ? riseShare(p) : 1) / 2 + spikeCost(p) / 2;
  }
  // what the masons saved on a piece goes with it, or with the part of it that is sawn off
  for (const p of s.blueprint.pieces) { const k = s.eased?.[p.id]; if (k && !old.has(p.id)) { const q = now.get(p.id); credits -= q ? k * Math.max(0, 1 - pieceCost(q) / pieceCost(p)) : k; } }
  // a hurt defender is worth what is left of them, so leaving and coming back fresh is not a free cure
  const here = new Set(after.units.map(u => u.id));
  for (const u of s.blueprint.units) if (u.hp !== undefined && !here.has(u.id)) credits -= UNIT_SPEC[u.kind].cost * (1 - u.hp / UNIT_SPEC[u.kind].hp);
  if (credits < 0) return 'You need ' + Math.ceil(-credits) + ' more credits.';
  return credits;
}
export const canAfford = (s: SurvivalState, after: Blueprint) => typeof spend(s, after) === 'number';
export function buy(s: SurvivalState, after: Blueprint): SurvivalState | string {
  const credits = spend(s, after);
  if (typeof credits === 'string') return credits;
  // Copies and imported formations cannot duplicate a paid item.
  const issued = new Map(s.blueprint.units.map(u => [u.id,u.equipment]));
  if (after.units.some(u => u.equipment !== issued.get(u.id))) {
    after = {...after, units:after.units.map(u => ({...u,equipment:issued.get(u.id)}))};
  }
  const ids = new Set(after.pieces.map(p => p.id));
  let broken = s.broken;
  // A player can sell or move an anchor while its neighbours are still
  // pending. A stale joint must not invalidate the whole list on reload.
  if (broken?.pieces.length) {
    const sold = new Set(s.blueprint.pieces.filter(p => !ids.has(p.id)).map(p => p.id));
    const moved = s.blueprint.pieces.some((p, i) => {
      const q = after.pieces[i];
      return p !== q && (!q || p.id !== q.id || p.x !== q.x || p.y !== q.y || p.z !== q.z ||
        p.yaw !== q.yaw || p.roll !== q.roll || p.pitch !== q.pitch || p.cut !== q.cut || p.postHeight !== q.postHeight);
    });
    if (sold.size || moved) {
      for (const p of broken.pieces) if (p.sling &&
        (sold.has(p.sling.left) || sold.has(p.sling.right) || (p.sling.rear && sold.has(p.sling.rear)))) sold.add(p.id);
      const pieces = broken.pieces.filter(p => !sold.has(p.id) && !(p.cargo && sold.has(p.cargo)));
      const all = [...after.pieces, ...pieces];
      const fastenings = pruneFastenings(all, broken.fastenings, groundOf(s.map).terrain());
      const valid = pruneCords(all, [...after.fastenings, ...s.loose ?? [], ...fastenings]);
      broken = pieces.length ? { pieces: valid.slice(after.pieces.length), fastenings } : undefined;
    }
  }
  return balance({ ...s, ...(s.broken && { broken }), ...(s.eased && { eased: Object.fromEntries(Object.entries(s.eased).filter(([id]) => ids.has(id))) }), blueprint: after, carried: s.carried?.filter(id => ids.has(id)),
    loose: missingTies(after, s.loose ?? [], s.map) }, credits);
}

/** One battle's help each: six relief knights, or two eagles. The price, and the wave they can first be had for. */
/** The horn brings six mounted knights, so it costs what six knights do. */
export const CALLS: Record<Call, { price: number; from: number; name: string }> = { horn: { price: 180, from: 6, name: 'Relief horn' }, eagle: { price: 40, from: 5, name: 'Eagle call' } };
/** Pays for a call, or takes the money back as long as it has not been used. */
export function bespeak(s: SurvivalState, who: Call): SurvivalState | string {
  if (s.over) return 'The siege is over.';
  const { price, from, name } = CALLS[who], { [who]: had, ...rest } = s.calls ?? {};
  if (!had && s.wave < from) return `${name} unlocks after wave ${from - 1}.`;
  if (!had && s.credits < price) return `You need ${Math.ceil(price - s.credits)} more credits.`;
  return balance({ ...s, calls: had ? rest : { ...rest, [who]: 1 } }, s.credits + (had ? price : -price));
}

export const SNARE_REARM_COST = 1;
/** Never dearer than selling the worn piece and buying a new one. */
const mend = (p: Piece) => p.kind === 'snare' && p.wear
  ? SNARE_REARM_COST
  : Math.ceil(Math.min(p.wear ?? 0, 0.5) * pieceValue(p));
function repairs(s: SurvivalState, id?: string | null) {
  const pieces = s.blueprint.pieces.filter(p => !p.inactive && (!id || p.id === id) && p.wear);
  const ties = missingTies(s.blueprint, s.loose ?? [], s.map).filter(f => !id || f.id === id || fasteningMembers(f).includes(id));
  return { pieces, ties };
}
function price({ pieces, ties }: ReturnType<typeof repairs>, all: Piece[]) {
  return pieces.reduce((sum, p) => sum + mend(p), 0) + ties.reduce((sum, f) => sum + fasteningCost(f,all), 0);
}
export const repairCost = (s: SurvivalState, id?: string | null) => price(repairs(s, id), s.blueprint.pieces);
export function repair(s: SurvivalState, id?: string | null): SurvivalState {
  if (s.over) return s;
  const { pieces, ties } = repairs(s, id), fixed = new Set<string>(), added: Fastening[] = [];
  if (id && price({ pieces, ties },s.blueprint.pieces) > s.credits) return s;
  let credits = s.credits;
  for (const p of pieces) if (mend(p) <= credits) { fixed.add(p.id); credits -= mend(p); }
  for (const f of ties) { const fee = fasteningCost(f,s.blueprint.pieces); if (fee <= credits) { added.push(f); credits -= fee; } }
  if (credits === s.credits) return s;
  const bp = s.blueprint, blueprint = { ...bp, pieces: bp.pieces.map(p => fixed.has(p.id) ? { ...p, wear: 0 } : p),
    fastenings: [...bp.fastenings, ...added] };
  return balance({ ...s, blueprint, loose: s.loose?.filter(f => !added.includes(f)) }, credits);
}
export const repairAll = (s: SurvivalState) => repair(s);

/** Charge half the hiring price for the missing share of health, rounded up per defender. */
function care(u: Unit) {
  const { cost, hp } = UNIT_SPEC[u.kind];
  return Math.ceil(cost * (hp - (u.hp ?? hp)) / (2 * hp));
}
const wounded = (s: SurvivalState, id?: string | null) => s.blueprint.units.filter(u => (!id || u.id === id) && care(u) > 0);
export const healCost = (s: SurvivalState, id?: string | null) => wounded(s, id).reduce((n, u) => n + care(u), 0);
/** Heals one defender, or as many as the purse allows, the cheapest first. */
export function heal(s: SurvivalState, id?: string | null): SurvivalState {
  if (s.over) return s; let credits = s.credits; const well = new Set<string>();
  for (const u of wounded(s, id).sort((a, b) => care(a) - care(b))) if (care(u) <= credits) { credits -= care(u); well.add(u.id); }
  if (!well.size) return s;
  return balance({ ...s, blueprint: { ...s.blueprint, units: s.blueprint.units.map(u => (well.has(u.id) ? { ...u, hp: UNIT_SPEC[u.kind].hp, wounds: undefined } : u)) } }, credits);
}

/** A convenience, not a record: a bad list is dropped rather than failing the save. */
function readBroken(b: unknown, bp: Blueprint, scenario: Scenario): { broken?: SurvivalState['broken'] } {
  const x = b as SurvivalState['broken']; if (!x || !Array.isArray(x.pieces) || !Array.isArray(x.fastenings) || x.pieces.length > 1200) return {};
  try {
    const ids = new Set(x.pieces.map(p => p.id));
    if (!ids.size || bp.pieces.some(p => ids.has(p.id))) return {};
    const all = parseBlueprint({ ...bp, pieces: [...bp.pieces, ...x.pieces],
      fastenings: [...bp.fastenings, ...x.fastenings], units: [], rubble: [] }, { survival: scenario }, ids);
    const fastenings = all.fastenings.slice(bp.fastenings.length);
    if (fastenings.some(f => !fasteningMembers(f).some(id => ids.has(id)))) return {};
    return { broken: { pieces: all.pieces.slice(bp.pieces.length), fastenings } };
  } catch { return {}; }
}
export function salvageValue(r: Rubble) {
  if (r.custom) {
    const [x,y,z] = r.dims;
    const physical: V3 = r.kind!=='log' ? [x,y,z] : r.from==='post' ? [2*x,y,2*x] : [y,2*x,2*x];
    return SPEC[r.from].cost * .5 * fills(r.shard) * priceShare({kind:r.from,cut:physical,...(r.kind==='board' && r.from==='beam' && {sawn:true as const}), ...(r.round && {round:true as const})});
  }
  if (r.shard) { const [w, h, d] = SPEC[r.from].size; return SPEC[r.from].cost * .5 * Math.min(1, fills(r.shard) * r.dims[0] * r.dims[1] * r.dims[2] / (w * h * d)); }
  const spec = SPEC[r.from], length = spec.size[r.from === 'post' ? 1 : 0];
  const left = r.dims[r.kind === 'log' ? 1 : 0];
  return spec.cost * 0.5 * (r.from === 'post' ? postShare(left) : Math.min(1, left / length));
}
export function salvage(s: SurvivalState, id?: string | null): SurvivalState {
  if (s.over) return s;
  let refund = 0;
  const rubble = s.blueprint.rubble.filter(r => {
    if (id && r.id !== id) return true;
    refund += salvageValue(r); return false;
  });
  return balance({ ...s, blueprint: { ...s.blueprint, rubble } }, s.credits + refund);
}
export const salvageAll = (s: SurvivalState) => salvage(s);

const finite = (n: number, max = Number.MAX_SAFE_INTEGER) => Number.isFinite(n) && n >= 0 && n <= max;
const whole = (n: number, max?: number) => Number.isInteger(n) && finite(n, max);
function readRubble(list: Rubble[]): Rubble[] {
  if (!Array.isArray(list) || list.length > 5000) throw new Error('Invalid rubble list.');
  const ids = new Set<string>();
  return Array.from(list, r => {
    if (!r || typeof r.id !== 'string' || !/^rubble-\d{1,6}$/.test(r.id) || ids.has(r.id) ||
        !KINDS.includes(r.from) || !['log', 'stone', 'board', 'wedge'].includes(r.kind) || ((!r.custom || r.from !== 'beam' || r.kind !== 'board') && SPEC[r.from].shape !== r.kind))
      throw new Error('Invalid rubble piece.');
    ids.add(r.id);
    if (!Array.isArray(r.dims) || r.dims.length !== 3 || !r.dims.every((d, i) => finite(d, r.custom === true ? Number.MAX_SAFE_INTEGER : r.from === 'post' && i === 1 ? POST_HEIGHTS[2] : 4) && d >= 0.01) ||
        !Array.isArray(r.p) || r.p.length !== 3 || !r.p.every(x => Number.isFinite(x) && Math.abs(x) <= 1000) ||
        !Array.isArray(r.q) || r.q.length !== 4 || !r.q.every(Number.isFinite) || Math.abs(Math.hypot(...r.q) - 1) > 0.001 ||
        !Array.isArray(r.cut) || r.cut.length !== 2 || !r.cut.every(x => typeof x === 'boolean') || !finite(r.wear, 1))
      throw new Error('Invalid rubble shape or position.');
    const shard = r.kind === 'stone' ? readShard(r.shard, r.dims) : undefined;
    return { ...(r.kind==='board' && (r.wreckPart==='bow' || r.wreckPart==='stave' || r.wreckPart==='wheel' || r.wreckPart==='deck' || bitOf(r.wreckPart)) && {wreckPart:r.wreckPart}), ...(r.custom === true && {custom:true as const}), ...(shard && {shard}), ...(r.round === true && r.kind === 'stone' && {round:true as const}), ...(r.spikes && Number.isInteger(r.spikes) && r.spikes > 0 && r.spikes < 64 && {spikes:r.spikes}), id: r.id, from: r.from, kind: r.kind, dims: [...r.dims], p: [...r.p], q: [...r.q], cut: [...r.cut], ...(readEnds(r.ends) && {ends:readEnds(r.ends)}), wear: r.wear };
  });
}

export function parseSurvival(raw: unknown): SurvivalState {
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { throw new Error('The siege save is not valid JSON.'); }
  }
  // Older saves carry a separate stone balance. Validate it on import and discard it.
  const s = raw as SurvivalState & { stones?: number };
  if (!s || s.version !== 1) throw new Error('Unknown siege save version.');
  if (!['easy', 'normal', 'hard'].includes(s.difficulty) || !Number.isSafeInteger(s.seed)) throw new Error('Invalid difficulty or seed.');
  if (!whole(s.wave, 100001) || !s.wave || typeof s.over !== 'boolean' || typeof s.won !== 'boolean' || (s.won ? s.wave <= 10 : s.wave > LAST_WAVE)) // ten waves used to win, and those sieges stay won
    throw new Error('Invalid wave or siege outcome.');
  if (!finite(s.credits) || (s.stones !== undefined && !whole(s.stones, 60 + 14 * (s.wave - 1))) || !finite(s.score) || !finite(s.best))
    throw new Error('Invalid balance or score.');
  if (!Array.isArray(s.history) || s.history.length !== s.wave - 1 + Number(s.over)) throw new Error('Incomplete wave history.');
  const history = Array.from(s.history, (h, i) => {
    // Before bears, every horde point went to walkers, and before the mound there were more of them. Keep those records valid.
    if (h?.bearsDown !== undefined) {
      const ranks = creatures('zombies', i+1, s.difficulty, false);
      if (s.army !== 'zombies' || !whole(h.bearsDown, ranks.zombear ?? 0) || !whole(h.down - h.bearsDown, Math.floor((waveBudget(i + 1, s.difficulty, false) - (ranks.zombear ?? 0) * TROOP_COST.zombear) / TROOP_COST.zombie)))
        throw new Error('Invalid horde result for wave ' + (i+1) + '.');
    }
    const maxDown = s.army === 'zombies' ? Math.max(Math.floor(waveBudget(i + 1, s.difficulty, false) / TROOP_COST.zombie),
      Math.round((7 + (i + 1) * 2.7) * { easy: .75, normal: 1, hard: 1.28 }[s.difficulty] * 1.48)) : SURVIVAL_WAVE_LIMIT;
    // Older saves allowed 150 seconds. Later waves can now last longer than that.
    const maxTime = Math.max(150, waveDuration(i + 1));
    if (!h || h.wave !== i + 1 || h.won !== (h.wave < s.wave) || typeof h.reason !== 'string' || h.reason.length > 300 ||
        !finite(h.t, maxTime) || !whole(h.earned, pay(s.difficulty, h.wave, maxDown * maxBodyCost, ENGINE_LIMIT, 'previous') + WAGE_LIMIT + 20) || !whole(h.lost, 1200) || !whole(h.down, maxDown) || !whole(h.wrecked, ENGINE_LIMIT) || (h.fell !== undefined && !whole(h.fell, 1200)) || (h.ground !== undefined && (!h.won || !whole(h.ground, WAGE_LIMIT))))
      throw new Error('Invalid result for wave ' + (i + 1) + '.');
    if (h.payVersion !== undefined && (h.payVersion !== 2 || h.killCost === undefined)) throw new Error('Invalid wave pay version.');
    // Records written before weighted bounties paid a flat rate, with no horde bounty.
    if (h.killCost !== undefined && (!whole(h.killCost, h.down * maxBodyCost) || h.killCost < h.down ||
        (s.army === 'zombies' && h.killCost !== (h.down - (h.bearsDown ?? 0)) * TROOP_COST.zombie + (h.bearsDown ?? 0) * TROOP_COST.zombear)))
      throw new Error('Invalid defeated troop cost.');
    if (h.won ? !waveEarnings(s, h) : h.earned !== 0) throw new Error('Invalid wave earnings.');
    return { wave: h.wave, won: h.won, reason: h.reason, t: h.t, earned: h.earned, ...(h.ground && { ground: h.ground }), lost: h.lost, down: h.down, ...(h.payVersion !== undefined && {payVersion: h.payVersion}), ...(h.killCost !== undefined && {killCost: h.killCost}), ...(h.bearsDown !== undefined && {bearsDown:h.bearsDown}), wrecked: h.wrecked, ...(h.fell === undefined ? {} : { fell: h.fell }), ...(Array.isArray(h.rose) && { rose: h.rose.filter(k => typeof k === 'string' && Object.hasOwn(DRILLS, k)).slice(0, 1200) }) };
  });
  const map = readMap(s.map), bp = s.blueprint, loose = s.loose === undefined ? [] : s.loose;
  if (!bp || bp.version !== 2 || bp.seed !== s.seed || bp.scenario !== 'survival' || bp.scenarioVersion !== 1 ||
      !Array.isArray(bp.units) || !Array.isArray(bp.fastenings) || !Array.isArray(loose) || bp.fastenings.length + loose.length > 5000)
    throw new Error('Invalid survival blueprint.');
  // Loading must preserve earlier yards, including old equipment and crew sizes.
  const scenario = { ...survivalScenario({...newSurvival(s.difficulty,s.seed,'classic',false,map),wave:s.wave}), allowed:[...KINDS], crew:undefined };
  const blueprint = parseBlueprint({ ...bp, fastenings: [...bp.fastenings, ...loose] }, { survival: scenario });
  const ids = new Set<string>();
  for (const f of blueprint.fastenings) {
    if (f.a === 'ground' || !f.id.length || f.id.length > 100 || ids.has(f.id)) throw new Error('Invalid fastening id or anchor.');
    ids.add(f.id);
  }
  const missing = blueprint.fastenings.splice(bp.fastenings.length);
  blueprint.pieces.forEach((p, i) => {
    const { wear } = bp.pieces[i];
    if (Math.abs(p.yaw) > 1e6 || Math.abs(p.roll ?? 0) > 1e6 || Math.abs(p.pitch ?? 0) > 90) throw new Error('Invalid rotation on ' + p.id + '.');
    if (wear !== undefined && !finite(wear, 1)) throw new Error('Invalid wear on ' + p.id + '.');
    if (wear !== undefined) p.wear = wear;
  });
  blueprint.units.forEach((u, i) => {
    const { hp, wounds } = bp.units[i], held = readHeld(bp.units[i].held, s.wave - 1); if (held) u.held = held; u.career = readCareer(bp.units[i].career,held);
    if (canEquip(u.kind) && bp.units[i].equipment === u.kind) u.equipment = u.kind;
    if (!finite(u.y, 8.01) || Math.abs(u.yaw) > 1e6 || (hp !== undefined && (!finite(hp, UNIT_SPEC[u.kind].hp) || !hp)))
      throw new Error('Invalid defender position or health.');
    const w = readScars(wounds); if (hp !== undefined && Math.ceil(hp) < UNIT_SPEC[u.kind].hp) { u.hp = Math.ceil(hp); if (w?.length) u.wounds = w; } // whole hits only, and nobody in full health is wounded
  });
  blueprint.rubble = readRubble(bp.rubble);
  const carried = s.carried === undefined ? [] : s.carried, pieces = new Set(blueprint.pieces.map(p => p.id));
  if (!Array.isArray(carried) || carried.length > pieces.size || new Set(carried).size !== carried.length || carried.some(id => !pieces.has(id)))
    throw new Error('Invalid list of surviving pieces.');
  const pending=readBills(s.pending,blueprint),reset=s.lastReset;
  // Older saves only have the total. Never use receipt data to charge again.
  const lastReset: SurvivalState['lastReset'] = reset && whole(reset.count,1200) && finite(reset.credits)
    ? { count: reset.count, credits: reset.credits } : undefined;
  const lines = reset?.lines;
  if (lastReset && Array.isArray(lines) && lines.length <= 256 &&
      lines.every(l => l && typeof l.name === 'string' && l.name.length <= 80 && whole(l.n) && l.n > 0 && finite(l.credits)) &&
      lines.reduce((sum, l) => sum + l.credits, 0) === lastReset.credits)
    lastReset.lines = lines.map(({ name, n, credits }) => ({ name, n, credits }));
  const r = s.rival, rival: Rival | undefined = r && whole(r.n, 1e5) && r.n ? { n: r.n, ...((r.side === 'left' || r.side === 'right') && { side: r.side }), ...(typeof r.by === 'string' && /^(arrows|blades|traps|walls)$/.test(r.by) && { by: r.by }) } : undefined;
  const scouted = readCastle(s.scouted);
  const menders = whole(s.menders ?? 0, 1e3) ? s.menders : undefined, costs = new Map(blueprint.pieces.map(p => [p.id, pieceCost(p)]));
  const eased = s.eased && typeof s.eased === 'object' ? Object.fromEntries(Object.entries(s.eased).filter(([id, k]) => costs.has(id) && whole(k, costs.get(id)!))) : undefined;
  const feats = readFeats(s.feats, history.length);
  const calls = s.calls && typeof s.calls === 'object' ? Object.fromEntries((Object.keys(CALLS) as Call[]).filter(k => s.calls![k] === 1).map(k => [k, 1])) as SurvivalState['calls'] : undefined;
  return { ...(menders && { menders }), ...(eased && Object.keys(eased).length && { eased }), ...(feats && { feats }), ...(calls && Object.keys(calls).length && { calls }), rounds:cleanRounds(s.rounds), intel:readIntel(s.intel), ...(scouted && {scouted}), ...(s.merciless === true && {merciless:true as const}), ...(s.practice === true && {practice:true as const}), ammoSpent:whole(s.ammoSpent ?? 0,1e7)?s.ammoSpent:0, ...(rival && {rival}), ...(pending&&{pending}),...(lastReset&&{lastReset}),version: 1, army: readArmy(s.army), ...(map && {map}), difficulty: s.difficulty, seed: s.seed, wave: s.wave, credits: s.credits, score: s.score,
    best: s.best, over: s.over, won: s.won, history, blueprint, carried: [...carried], loose: missing, ...readBroken(s.broken, { ...blueprint, fastenings: [...blueprint.fastenings, ...missing] }, scenario) };
}
