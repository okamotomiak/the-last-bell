import { readLife, type VillageLife, type WorkRow } from './villagers.ts';
import { spikeCost } from './spikes.ts';
import { BELFRY, SOULS } from './infernalStats.ts';
import { FOLK, isRaiderKind } from './roster.ts';
import { readBills, type RaidPattern, type ResetBill } from './trapRestoration.ts';
import { animal, buildKind, hardwareCost, contents, type Fitting } from './fittings.ts';
import { ENGINE_LIMIT, MIXED_WAVE_LIMIT, RAID_LIMIT, RaidBudget, TROOP_COST, horde, dornaksIn, arrives, guests, specialists, readArmy, type Army } from './armies.ts';
// The Long Siege: what things cost, what can be worked out, who comes next, and the state that is saved. Pure, shared by the simulation and the screen.
import { hash } from './math.ts';
import { ENGINE, HZ } from './tune.ts';
import type { OilSpill } from './traps.ts';
import {
  raidBodies, parseBlueprint, cleanRig, BUILDINGS, FASTEN_COST, KINDS, SPEC, UNIT_SPEC, isBuilding, placementError, pruneFastenings,
  type Blueprint, type Box, type BuildingKind, type EngineSpec, type Fastening, type FastenKind, type Kind, type Piece, type RaiderType, type Scenario, type Unit, type UnitKind, type V3,
  backOf, hireCount, suspensionError, priceShare, fasteningCost, spanOf } from './model.ts';
import { readScars } from './wounds.ts';
import { cleanRounds, type Quiver, type Supply } from './ammunition.ts';
import { chief, committed, muster, readCastle, type Castle } from './commander.ts';
import { readIntel, readObservations, type Intel, type Observations } from './scouting.ts';
import { readCareer, readHeld } from './veterans.ts';
import type { Call } from './saddle.ts';
import { longGround, readLongMap, type LongMap } from './longMaps.ts';

export type Good = 'wood' | 'stone' | 'food';
export const GOODS: Good[] = ['wood', 'stone', 'food'];
export type Price = Partial<Record<Good, number>>;
export type Stock = Record<Good, number>;
export type Level = 'easy' | 'normal' | 'hard';

/** People per building, what they make each second while all of them are at it (carrying it away comes on top), and how long it takes to put up. */
export const SITE: Record<BuildingKind, { hands: number; makes?: Good; rate: number; build: number }> = {
  house: { hands: 0, rate: 0, build: 8 }, lumber: { hands: 2, makes: 'wood', rate: 1.82, build: 8 }, quarry: { hands: 2, makes: 'stone', rate: 1.7, build: 10 }, farm: { hands: 2, makes: 'food', rate: 1.82, build: 8 },
  store: { hands: 0, rate: 0, build: 12 }, study: { hands: 2, rate: 0.5, build: 12 }, healer: { hands: 1, rate: 0, build: 12 }, pile: { hands: 0, rate: 0, build: 4 }, barracks: { hands: 0, rate: 0, build: 10 },
};
/** Seconds in a barracks before a villager comes out as a soldier, and how many can wait. */
export const ARMS: Partial<Record<UnitKind, number>> = { archer: 6, longbow: 9, mason: 6, guard: 8, crossbow: 10, knight: 16, pikeman: 9, griffinKnight: 20, vanguard: 20, demolitionist: 22, mountainMage: 24 }, LINE = 8;
export const BASE = { room: 4, house: 3, /** what a stockpile holds of each, what a storehouse adds, and what fits beside the bell when there is neither */ pile: 250, store: 150, bare: 60, /** what one person carries, and what a raider grabs */ load: 8, grab: 10, /** food a new villager asks for, and seconds between two */ grow: 8, every: 9 };
const wood = (n: number): Price => ({ wood: n });
export const HOUSE_UPGRADE = { places: 2, price: wood(16) };
export const houseRoom = (site: Site, lofts: boolean) =>
  BASE.house + (site.expanded ? HOUSE_UPGRADE.places : 0) + (lofts ? 1 : 0);
export const PRICE: Record<Kind | UnitKind, Price> = {
  post: wood(4), beam: wood(3), brace: wood(3), plank: wood(4), merlon: wood(3), stone: { stone: 3 }, block: { stone: 7 }, wedge: { stone: 3 }, gate: { wood: 16, stone: 4 }, bridge: wood(18), steps: wood(5), stairs: wood(9), roof: wood(6),
  ballista: { wood: 24, stone: 12 }, mangonel: { wood: 30, stone: 20 }, volley: { wood: 44, stone: 20 }, rocks: { stone: 16 }, caltrops: { stone: 10 }, pit: wood(12), snare: wood(6), oil: { wood: 6, food: 16 }, logroll: wood(40), sand: { stone: 2 }, moat: { wood: 8, food: 4 },
  house: wood(22), lumber: wood(16), quarry: wood(22), farm: wood(16), store: { wood: 30, stone: 10 }, pile: wood(10), study: wood(26), barracks: wood(20), healer: { wood: 24, stone: 14 },
  archer: { food: 14, wood: 8 }, longbow: { food: 10, wood: 8 }, guard: { food: 18, wood: 4, stone: 6 }, mason: { food: 14, wood: 6 }, crossbow: { food: 22, wood: 12, stone: 8 }, knight: { food: 45, stone: 30 }, pikeman: { food: 20, wood: 14 }, griffinKnight: { food: 70, stone: 24 }, vanguard: { food: 60, stone: 40 }, demolitionist: { food: 60, wood: 20, stone: 40 }, mountainMage: { food: 70, stone: 60 }, villager: {},
};
export const TIE: Record<FastenKind, Price> = { rope: {}, iron: { stone: 1 }, mortar: { stone: 1 } };

export interface Idea { id: string; name: string; branch: 'Walls' | 'Traps' | 'Engines' | 'Soldiers' | 'Village'; needs: string[]; price: Price; /** seconds with a full workshop */ secs: number; gives?: (Kind | UnitKind | Fitting)[]; line: string }
export const IDEAS: Idea[] = [
  { id: 'gates', name: 'Gates', branch: 'Walls', needs: [], price: wood(25), secs: 20, gives: ['gate', 'slide', 'dog'], line: 'Build gates and sliding rail gates. Keep war dogs in pens and release them on a signal.' },
  { id: 'masonry', name: 'Stonecutting', branch: 'Walls', needs: [], price: { wood: 20, stone: 25 }, secs: 30, gives: ['stone'], line: 'Squared stone for walls that axes and fire cannot touch.' },
  { id: 'iron', name: 'Iron bands', branch: 'Walls', needs: ['gates'], price: { stone: 40 }, secs: 35, line: 'Ties wood with iron. It takes more than twice the load of rope.' },
  { id: 'mortar', name: 'Mortar', branch: 'Walls', needs: ['masonry'], price: { stone: 45 }, secs: 35, line: 'Beds stones onto each other so a knock does not shift them.' },
  { id: 'arches', name: 'Arches', branch: 'Walls', needs: ['mortar'], price: { stone: 50 }, secs: 35, gives: ['wedge'], line: 'Openings in stone that hold up what is above them.' },
  { id: 'great', name: 'Great stones', branch: 'Walls', needs: ['mortar'], price: { stone: 90, food: 30 }, secs: 50, gives: ['block'], line: 'Blocks of more than a tonne, for walls that meet trebuchets.' },
  { id: 'roofs', name: 'Roofs and hoardings', branch: 'Walls', needs: [], price: wood(30), secs: 25, gives: ['roof'], line: 'Cover from arrows and from anything that flies, on posts or hung out over a wall. Slates need Stonecutting as well.' },
  { id: 'spikes', name: 'Spikes and snares', branch: 'Traps', needs: [], price: { wood: 15, stone: 15 }, secs: 20, gives: ['caltrops', 'snare'], line: 'Cheap ways to slow a rush or hold one raider fast.' },
  { id: 'pits', name: 'Covered pits', branch: 'Traps', needs: ['spikes'], price: wood(45), secs: 30, gives: ['pit'], line: 'Swallow whoever steps on them.' },
  { id: 'moats', name: 'Moats', branch: 'Traps', needs: ['pits'], price: { wood: 40, food: 30 }, secs: 35, gives: ['moat'], line: 'Deep water in front of the wall. Raiders must bridge it or fill it.' },
  { id: 'oil', name: 'Oil and fire', branch: 'Traps', needs: ['pits'], price: { wood: 30, food: 50 }, secs: 40, gives: ['oil', 'pitch', 'brazier', 'smokePot'], line: 'Lay oil or spill it from a cask. Light it with braziers or fire arrows. Smoke pots hide your people.' },
  { id: 'logs', name: 'Log rolls', branch: 'Traps', needs: ['pits'], price: wood(90), secs: 45, gives: ['logroll', 'cart'], line: 'Roll logs, hang a swinging load or send a wheel cart down a track.' },
  { id: 'pens', name: 'Bear pens', branch: 'Traps', needs: ['gates', 'logs'], price: { wood: 70, food: 90 }, secs: 55, gives: ['bear'], line: 'Pen bears behind a gate. Once free they attack either side.' },
  { id: 'rocks', name: 'Rock piles', branch: 'Engines', needs: [], price: { stone: 30 }, secs: 20, gives: ['rocks'], line: 'Guards tip rocks on whoever stands below.' },
  { id: 'ballista', name: 'Ballista', branch: 'Engines', needs: ['rocks'], price: { wood: 80, stone: 40 }, secs: 50, gives: ['ballista'], line: 'Flat bolts for engines and crowds.' },
  { id: 'mangonel', name: 'Mangonel', branch: 'Engines', needs: ['ballista'], price: { wood: 120, stone: 90 }, secs: 60, gives: ['mangonel'], line: 'Throws stones back at their engines.' },
  { id: 'volley', name: 'Volley cart', branch: 'Engines', needs: ['ballista'], price: { wood: 140, stone: 60 }, secs: 60, gives: ['volley'], line: 'Ten crossbows on wheels. One volley stops a charge.' },
  { id: 'masons', name: 'Masons', branch: 'Soldiers', needs: [], price: { food: 35 }, secs: 25, gives: ['mason'], line: 'They retie joints, shore up walls and put out fires by themselves.' },
  { id: 'fletching', name: 'Better arrows', branch: 'Soldiers', needs: [], price: { wood: 50, food: 25 }, secs: 35, gives: ['longbow'], line: 'Train longbowmen. Archers and longbowmen shoot a quarter faster.' },
  { id: 'crossbows', name: 'Crossbows', branch: 'Soldiers', needs: ['fletching'], price: { wood: 80, stone: 40, food: 40 }, secs: 50, gives: ['crossbow', 'bow'], line: 'Train crossbowmen and rig fixed crossbows to fire on a signal.' },
  { id: 'armour', name: 'Padded coats', branch: 'Soldiers', needs: [], price: { wood: 30, food: 60 }, secs: 45, line: 'Everyone who fights for you takes one more wound.' },
  { id: 'knights', name: 'Knights', branch: 'Soldiers', needs: ['armour'], price: { stone: 90, food: 140 }, secs: 70, gives: ['knight'], line: 'One knight holds a gap that needs three guards.' },
  { id: 'pikes', name: 'Pike drill', branch: 'Soldiers', needs: [], price: { wood: 60, food: 30 }, secs: 35, gives: ['pikeman'], line: 'Two ranks of pikes hold a straight lane against anything that charges.' },
  { id: 'eyrie', name: 'High eyrie', branch: 'Soldiers', needs: ['knights'], price: { wood: 60, stone: 60, food: 160 }, secs: 70, gives: ['griffinKnight'], line: 'Griffin knights who land on raiders and spear them where they lie, and two eagles that come when called.' },
  { id: 'steam', name: 'Steam cable gear', branch: 'Soldiers', needs: ['knights'], price: { wood: 40, stone: 120, food: 130 }, secs: 70, gives: ['vanguard'], line: 'Dwarves who swing at trolls, giants and golems on steam cables and cut their limbs off.' },
  { id: 'powder', name: 'Black powder', branch: 'Soldiers', needs: ['steam'], price: { wood: 60, stone: 100, food: 140 }, secs: 70, gives: ['demolitionist', 'powderKeg'], line: 'Set powder barrels in traps or train demolitionists to carry them to engines and giants.' },
  { id: 'deepstone', name: 'Song of the deep stone', branch: 'Soldiers', needs: ['steam'], price: { stone: 180, food: 160 }, secs: 80, gives: ['mountainMage'], line: 'Dwarves who throw rocks out of the ground and stop a catapult’s stone in the air.' },
  { id: 'saws', name: 'Frame saws', branch: 'Village', needs: [], price: wood(50), secs: 30, line: 'Woodcutters bring in a third more wood.' },
  { id: 'picks', name: 'Steel picks', branch: 'Village', needs: ['saws'], price: { wood: 30, stone: 40 }, secs: 35, line: 'Stone yards bring in a third more stone.' },
  { id: 'crops', name: 'Crop rotation', branch: 'Village', needs: [], price: { wood: 20, food: 40 }, secs: 30, line: 'Farms bring in a third more food.' },
  { id: 'healing', name: 'Healer', branch: 'Village', needs: ['crops'], price: { wood: 40, food: 50 }, secs: 35, gives: ['healer'], line: 'A healer who gets the wounded back on their feet.' },
  { id: 'lofts', name: 'Lofts', branch: 'Village', needs: ['crops'], price: { wood: 100, food: 40 }, secs: 50, line: 'Every house has room for one more.' },
];
export const BRANCHES = ['Walls', 'Traps', 'Engines', 'Soldiers', 'Village'] as const;
const LOCKED = new Map<string, string>(IDEAS.flatMap(i => (i.gives ?? []).map(k => [k, i.id] as const)));
/** What has to be worked out first, or null when anyone can build it. */
export const lockOf = (k: string, known: readonly string[]): Idea | null => { const id = LOCKED.get(k); return id && !known.includes(id) ? IDEAS.find(i => i.id === id)! : null; };
/** A storey of stone needs squared stones and mortar to bed them in. */
export const stoneFloors = (known: readonly string[]) => !lockOf('stone', known) && !tieLock('mortar', known);
export const tieLock = (k: FastenKind, known: readonly string[]): Idea | null => (k === 'iron' && !known.includes('iron') ? IDEAS.find(i => i.id === 'iron')! : k === 'mortar' && !known.includes('mortar') && !known.includes('arches') ? IDEAS.find(i => i.id === 'mortar')! : null);
export const open = (i: Idea, known: readonly string[]) => !known.includes(i.id) && i.needs.every(n => known.includes(n));

/** A blueprint and the live builder must agree on research before charging for a single part. */
export type BuildingSupplies = { known: readonly string[]; stock: Stock };
type Parts = { pieces: Piece[]; fastenings: Fastening[] };
export function buildLock({pieces, fastenings}: Parts, known: readonly string[]) {
  for (const p of pieces) {
    const lock = (p.gear && lockOf(p.gear.kind, known)) ?? lockOf(buildKind(p), known) ?? (p.sling || p.tree ? lockOf('logroll', known) : p.spikes ? lockOf('caltrops', known) : p.slate ? lockOf('stone', known) : null);
    if (lock) return lock;
  }
  for (const f of fastenings) {
    const lock = tieLock(f.kind, known);
    if (lock) return lock;
  }
  return null;
}
export function constructionIssue(plan: Parts, supplies: BuildingSupplies): string | null {
  const lock = buildLock(plan, supplies.known);
  if (lock) return 'Needs ' + lock.name;
  const lack = short(supplies.stock, priceOf(plan));
  return lack ? 'Not enough ' + lack : null;
}

// ---- sums ----
export const add = (a: Price, b: Price, k = 1): Price => { const o: Price = { ...a }; for (const g of GOODS) if (b[g]) o[g] = (o[g] ?? 0) + b[g]! * k; return o; };
export const times = (a: Price, k: number): Price => add({}, a, k);
// A queue entry equips one villager. An order pays for the whole batch up front.
export const trainingPrice = (kind: UnitKind) => times(PRICE[kind], hireCount(kind));
export const short = (have: Stock, p: Price): Good | null => GOODS.find(g => (p[g] ?? 0) > have[g] + 1e-6) ?? null;
export function materialPrice(p: Piece) {
  if (animal(p.gear?.kind)) return { food: hardwareCost(p.gear) } as Price;
  if (p.kind === 'roof') { const [w, d] = spanOf(p), area = w * d; return p.slate ? { wood: Math.ceil(area), stone: 2 * area } : { wood: Math.ceil(area * 1.5) }; } // rafters are the same under either
  const result=times(PRICE[p.kind],priceShare(p));
  if (p.cut) for (const good of GOODS) if(result[good]) result[good]=Math.max(1,Math.ceil(result[good]!-1e-9));
  if (p.spikes) return add(result,{stone:Math.ceil(spikeCost(p)/2)});
  return p.gear?add(add(result,{wood:hardwareCost(p.gear)}),contents(p.gear.kind)):result;
}
export function tiePrice(f: Fastening,pieces: Piece[]): Price {
  if (!f.cable?.material) return TIE[f.kind];
  const fee=fasteningCost(f,pieces);
  return f.cable.material==='chain' ? {stone:fee} : {wood:fee};
}
export const priceOf = (o: { pieces?: Piece[]; fastenings?: Fastening[]; units?: Unit[] }): Price => [...(o.pieces ?? []).map(materialPrice), ...(o.units ?? []).flatMap(u => isRaiderKind(u.kind) ? [] : [PRICE[u.kind]]), ...(o.fastenings ?? []).map(f => tiePrice(f,o.pieces ?? []))].reduce<Price>((s, p) => add(s, p), {});
export const priceText = (p: Price) => GOODS.filter(g => Math.ceil(p[g] ?? 0)).map(g => `${Math.ceil(p[g]!)} ${g}`).join(', ') || 'Free';

/** What one building of a kind can hold of each good. */
export const holds = (k: string) => (k === 'pile' ? BASE.pile : k === 'store' ? BASE.store : 0);
/** What a building brings in each second, with the walk to a stockpile `far` metres away and back. Measured, see tests/stock.test.ts. */
export const yieldOf = (k: BuildingKind, far: number, hands = SITE[k].hands, better = 1) => { const K = SITE[k], each = (K.rate * better) / Math.max(1, K.hands), work = BASE.load / each; return (hands * BASE.load) / (work + far * 0.95 + 2.7); };
/** The way from a building to the nearest place that takes goods, or to the bell. */
export const wayTo = (pieces: { kind: string; x: number; z: number }[], x: number, z: number, bell = LONG.bell) => { const d = pieces.filter(p => holds(p.kind)).map(p => Math.hypot(p.x - x, p.z - z)); return Math.max(0, (d.length ? Math.min(...d) : Math.hypot(bell[0] - x, bell[2] - z)) - 2.2); };

// ---- who comes ----
export interface Wave { n: number; people: Partial<Record<RaiderType, number>>; engines: EngineSpec['type'][]; big: boolean; /** Legacy wave reports. New waves always use base health. */ tough: 0 }
/** When they first come is in ARRIVES. */
type Pick<K> = { k: K; from: number; w: number; max: (n: number) => number };
const from = (k: RaiderType | EngineSpec['type']) => arrives('classic', k, true);
const POOL: Pick<RaiderType>[] = [
  { k: 'footman', from: from('footman'), w: 5, max: () => MIXED_WAVE_LIMIT }, { k: 'axeman', from: from('axeman'), w: 2.5, max: n => 1 + n / 3 + Math.max(0, n - 20) * .65 }, { k: 'shield', from: from('shield'), w: 2, max: n => n / 2.5 + Math.max(0, n - 20) * .8 }, { k: 'torch', from: from('torch'), w: 1.6, max: n => 1 + n / 5 },
  { k: 'bowman', from: from('bowman'), w: 2, max: n => n / 2.5 }, { k: 'ladder', from: from('ladder'), w: 1.6, max: n => n / 3 }, { k: 'captain', from: from('captain'), w: 1, max: n => 1 + n / 14 + Math.max(0, n - 20) / 9 }, { k: 'blackKnight', from: from('blackKnight'), w: .8, max: n => n / 12 },
];
const ENGINES: Pick<EngineSpec['type']>[] = [{ k: 'catapult', from: from('catapult'), w: 3, max: n => 1 + n / 10 }, { k: 'ram', from: from('ram'), w: 2, max: () => 1 }, { k: 'ballista', from: from('ballista'), w: 2, max: n => n / 9 }, { k: 'volley', from: from('volley'), w: 1.5, max: n => n / 12 }, { k: 'trebuchet', from: from('trebuchet'), w: 2, max: n => n / 12 }, { k: 'tower', from: from('tower'), w: 2, max: n => n / 12 }];
/** Every fifth wave is a large one. */
export function waveOf(seed: number, n: number, level: Level, army: Army = 'classic', intel?: Intel, castle?: Castle, merciless = false): Wave {
  let i = 0;
  const rand = () => hash(seed ^ Math.imul(n, 7919), ++i), big = n % 5 === 0;
  if (army !== 'classic') return { n, ...horde(army, n, level, true, intel, seed, castle, merciless), big, tough: 0 };
  const raid = new RaidBudget(n, level, true, castle?.wall), { people, engines } = raid;
  const ranks = Object.fromEntries(POOL.filter(p => p.from <= n).map(p => [p.k, p.w])), known = specialists('classic', n, true), planned = n >= 3 && !!(intel || castle);
  if (!planned || n === from('dornak') || !committed({ n, army, seed, chief: chief(army, intel), castle, intel, ranks, special: known.special })) raid.recruit('dornak', dornaksIn(n));
  const usual: EngineSpec['type'][] = [], picked = planned ? usual : engines;
  if (!planned) guests(raid, 'classic', n, true);
  function draw<K>(pool: Pick<K>[], available: (k: K) => boolean, have: (k: K) => number) {
    const can = pool.filter(p => p.from <= n && available(p.k) && have(p.k) + 1 <= Math.max(1, p.max(n)));
    let x = rand() * can.reduce((s, p) => s + p.w, 0);
    return can.find(p => (x -= p.w) <= 0) ?? can.at(-1);
  }
  const engineSlots = Math.min(ENGINE_LIMIT, 3 + Math.floor(Math.max(0, n - 15) / 5));
  let budget = raid.left * .4;
  // An engine that comes for the first time is there, whatever the draw says.
  const fresh = ENGINES.find(p => p.from === n && raid.price(p.k) <= raid.left * .6)?.k;
  if (fresh && (planned ? usual.push(fresh) : raid.equip(fresh))) budget -= raid.price(fresh);
  while (picked.length < engineSlots) {
    if (n < from('catapult') || (!big && n < 20 && rand() >= .65)) break;
    // Late surges may spend some of their infantry allowance on artillery.
    const heavy = big && n >= 20 && picked.length === engineSlots - 1 && !picked.includes('trebuchet');
    const type = heavy ? 'trebuchet' : draw(ENGINES, k => raid.price(k) <= budget,
      k => picked.filter(e => e === k).length)?.k;
    if (!type || (planned ? !usual.push(type) : !raid.equip(type))) break;
    budget -= raid.price(type);
  }
  if (planned) {
    muster(raid, { n, army, seed, chief: chief(army, intel), castle, intel, merciless, ranks, engines: usual,
      machines: ENGINES.filter(p => p.from <= n).map(p => p.k), slots: engineSlots, special: known.special, debut: [...known.debut, ...POOL.filter(p => p.from === n).map(p => p.k), ...(usual.length ? ENGINES.filter(p => p.from === n).map(p => p.k) : [])] });
    return { n, people, engines, big, tough: 0 };
  }
  for (const p of POOL) if (p.from === n && n > 1) raid.recruit(p.k);
  const trained = POOL.filter(p => p.k !== 'footman');
  const have = (k: RaiderType) => people[k] ?? 0;
  const affordable = (k: RaiderType) => TROOP_COST[k] <= raid.left;
  for (let j = 0; raid.slots > 0; j++) {
    const p = (j >= 20 && j % 3 !== 0 ? draw(trained, affordable, have) : undefined)
      ?? draw(POOL, affordable, have);
    if (!p) break;
    raid.recruit(p.k);
  }
  return { n, people, engines, big, tough: 0 };
}
/** Seconds from one wave to the next. A large one is followed by a longer rest. */
export const gapAfter = (n: number, level: Level) => Math.max(46, 78 - n * 1.2) * (n % 5 === 0 ? 1.45 : 1) * { easy: 1.15, normal: 1, hard: 0.92 }[level];

// ---- the saved state ----
export interface Site { expanded?: boolean; done: number; want: number; waiting?: number; /** a barracks: who is ordered, seconds left for the first, and where they gather */ queue?: UnitKind[]; left?: number; trainee?: string; flag?: V3 }
export type Scar = { x: number; z: number; kind: 'ash' | 'dent' | 'path' };
export const SCAR_LIMIT = 96;
export const stageOf = (wear: number) => wear >= 0.8 ? 2 : wear >= 0.55 ? 1 : 0;

/** Continuous, shared clock for live physics, saves and replay. Clear daylight for the first minute. */
export function forecast(seed: number, seconds: number) {
  const cycle = Math.floor(seconds / 240), at = seconds % 240, start = 65 + Math.floor(hash(seed, cycle + 27) * 36);
  const ramp = (x: number) => Math.max(0, Math.min(1, x / 12));
  const rain = ramp(at - start) * ramp(start + 60 - at), dusk = ramp(at - 166) * ramp(232 - at);
  const gust = (hash(seed, cycle + 58) > 0.5 ? 1 : -1) * rain;
  return { rain, dusk, wind: [1.5 + gust * 6, -1 - rain * 2] as [number, number], until: start - at };
}
export interface Raider { type: RaiderType; x: number; z: number; hp: number; /** Riders still aboard a Dornak or Infernal Golem. */ crew?: number; /** Remaining belfry health. */ carriage?: number; /** Filled lantern windows. */ souls?: number; /** shared bell progress in solo seconds */ cap?: number }
/** Seconds at the bell that lose a Long Siege. Longer than elsewhere, since help is often at work. */
export const HOLD = 10;
export interface Village extends VillageLife {
  rounds?: Quiver; empty?: Supply['empty']; intel?: Intel; scouting?: Observations; /** the castle as the scouts saw it when the last raid ended */ scouted?: Castle; /** the commander holds nothing back */ merciless?: true;
  army?: Army;
  /** the ground it is fought on, the pass when left out */ map?: LongMap;
  v: 1; level: Level; seed: number;
  /** the last wave that came, and seconds until the next one */
  wave: number; next: number;
  /** seconds held, raiders brought down, most people at once */
  time: number; downed: number; peak: number;
  stock: Stock; known: string[]; study: { id: string; left: number } | null; grow: number;
  sites: Record<string, Site>;
  repairs?: Record<string, number>;
  /** Separate from ordinary Rebuild. Survives overlapping raids. */
  raidPattern?: RaidPattern;
  spills?: OilSpill[];
  /** Unspawned zombies, including any backlog from earlier waves. */
  zombieReserve?: number;
  waiting?: {type:RaiderType;tough:number}[];
  pending?:ResetBill[];
  /** the castle as it stood when the last wave came, to put back what broke */
  castle?: { pieces: Piece[]; ties: Fastening[] };
  blocked?: Record<string, { open: number; clearing: boolean }>;
  scars?: Scar[];
  /** when each kind of help can be sent for again, on the clock of `time` */ called?: Partial<Record<Call, number>>;
  /** goods are carried to a stockpile. Missing in sieges from before there was one */ piles?: true;
  /** begun again at the wave that was lost, so it never counts as a best */ practice?: true;
  /** who was in the yard when it was saved */
  raid: Raider[]; machines: { type: EngineSpec['type']; x: number; z: number; haul?: number; hp: number; crew?: number; lost?: number; garrison?: number; hot?: true; /** a taller siege tower than the first size */ storeys?: number }[];
  /** highest number used so far for each kind, so names never repeat */
  used: Record<string, number>;
}
/** Help from outside: what it costs, which idea opens it, and how many seconds until it can be sent for again. */
export const HELP: Record<Call, { name: string; price: Price; needs: string; rest: number }> = {
  horn: { name: 'Relief horn', price: { food: 240, wood: 80 }, needs: 'knights', rest: 240 }, eagle: { name: 'Eagle call', price: { food: 60 }, needs: 'eyrie', rest: 150 },
};
/** What the screen shows, sent twice a second. */
export interface Ledger extends Village {
  roster: WorkRow[];
  /** Why an otherwise useful workplace is waiting for work. */
  pausedSites: Record<string, string>;
  /** Recently placed, intact pieces still eligible for a full refund. */
  fullRefunds?: string[];
  reserves?: number;
  fighting?:boolean;
  cap: number; room: number; people: number; villagers: number; idle: number; hiding: boolean;
  /** per second, with everyone at work who is at work now */
  jams: { gate: string; debris: string; clearing: boolean }[];
  /** barracks with a villager on the way, or inside */ arms: Record<string, 'coming' | 'inside'>;
  income: Stock; /** how far each workplace carries its goods */ ways: Record<string, number>;
  hands: Record<string, number>; coming: Wave; left: number;
  /** pieces of the castle the last wave broke, and what putting them back costs */
  broke: number; again: Price;
}
export const START: Record<Level, Stock> = { easy: { wood: 210, stone: 50, food: 80 }, normal: { wood: 170, stone: 35, food: 60 }, hard: { wood: 140, stone: 25, food: 45 } };
/** What a village starts with on this ground, never more than its one stockpile holds, and on Hard not less than usual unless Normal has less still. */
export const startingStock = (level: Level, map?: LongMap): Stock => {
  const k = longGround(map).goods ?? 1, share = (n: number) => k === 1 ? n : Math.min(BASE.pile, Math.round((n * k) / 5) * 5);
  const of = (g: Good) => level === 'hard' ? Math.min(share(START.normal[g]), Math.max(START.hard[g], share(START.hard[g]))) : share(START[level][g]);
  return { wood: of('wood'), stone: of('stone'), food: of('food') };
};
export const FIRST = 95;
/** Seconds before the raid that a siege tried again starts with. */
export const BREATH = 20;
/** A siege as it stood when a raid set out, with a moment to look around. The clock goes back as far, so trying again never adds to the time held. */
export const rewound = <T extends { village: Village }>(l: T): T => ({ ...l, village: { ...l.village, next: BREATH, time: Math.max(0, l.village.time - BREATH) } });
/** The same for a later wave, to practice it. Whoever was left of the raid before is gone, so that no siege starts again already lost. */
export const practiced = <T extends { village: Village }>(l: T): T => { const { waiting: _, zombieReserve: __, ...v } = l.village; return rewound({ ...l, village: { ...v, raid: [], machines: [], practice: true as const } }); };
export function newVillage(level: Level, seed: number, army: Army = 'classic', merciless = false, map?: LongMap): { village: Village; blueprint: Blueprint } {
  const ground = readLongMap(map);
  const man = (n: number, x: number, z: number): Unit => ({ id: `villager-${n}`, kind: 'villager', x, y: 0, z, yaw: 0 }), at = (kind: BuildingKind, x: number, z: number, yaw: number): Piece => ({ id: `${kind}-1`, kind, x, y: SPEC[kind].size[1] / 2, z, yaw });
  return {
    village: { v: 1, army, ...(ground && { map: ground }), ...(merciless && army !== 'zombies' && { merciless: true as const }), level, seed, wave: 0, next: FIRST, time: 0, downed: 0, peak: 5, stock: startingStock(level, ground), known: [], study: null, grow: BASE.every, piles: true, sites: { 'pile-1': { done: 1, want: 0 }, 'house-1': { done: 1, want: 0 }, 'lumber-1': { done: 1, want: 2 } }, raid: [], machines: [], used: { villager: 4, guard: 1, house: 1, lumber: 1, pile: 1 } },
    blueprint: { version: 2, scenario: 'long', scenarioVersion: 1, seed, pieces: [at('house', -5, -8, 0), at('lumber', 5, -8, 0), at('pile', -2.7, -4.4, 0)], fastenings: [], units: [man(1, -1, -3), man(2, 2.4, -4.4), man(3, 1.4, -3.2), man(4, 3.2, -5.4), { id: 'guard-1', kind: 'guard', x: 0, y: 0, z: -4.2, yaw: 0 }], rubble: [] },
  };
}
const buildFront = 19, camp = buildFront + 23;
export const LONG: Scenario = {
  id: 'long', version: 1, name: 'The Long Siege', lesson: 'Build while they come', brief: 'Raiders keep coming and never stop. Your village feeds the fight, so build it, guard it and hold the bell.', seed: 1,
  budget: null, thrift: 0, stoneSupply: Infinity, allowed: [...KINDS.filter(k => k !== 'bridge'), ...BUILDINGS], units: ['archer', 'guard', 'mason', 'longbow', 'crossbow', 'knight', 'pikeman', 'griffinKnight', 'vanguard', 'demolitionist', 'mountainMage', 'villager'],
  duration: Infinity, objective: true, repel: false, rush: 5, terrain: longGround().terrain(),
  yard: { x0: -18, x1: 18, z0: -15, z1: camp }, build: { x0: -15, x1: 15, z0: -16, z1: buildFront }, entry: { x0: -12, x1: 12, z0: camp - 3.5, z1: camp },
  bell: [0, 0, -7], ring: 1.7, markY: 1.1, groups: [], impacts: [], engines: [], weather: { sky: 'day', rain: 0, wind: [1.5, -1] }, starter: null!,
};
LONG.starter = newVillage('normal', 1).blueprint;
const LANDS = new Map<LongMap, Scenario>();
/** The Long Siege on the ground a village stands on. */
export const landOf = (map?: LongMap): Scenario => {
  const g = longGround(map); if (g.id === 'pass') return LONG;
  let s = LANDS.get(g.id); if (!s) LANDS.set(g.id, s = { ...LONG, terrain: g.terrain(), ...(g.moats && { moats: g.moats() }), ...(g.land && { land: g.land, build: { ...LONG.build, z0: backOf(LONG.yard, g.land) } }), ...(g.snow && { snow: g.snow }) }); return s;
};
export const longScenario = (v: Village): Scenario => ({ ...landOf(v.map), seed: v.seed, village: v });

/** A saved siege. Throws when it cannot be used. One bad piece only costs that piece. */
export function readLong(raw: unknown): { village: Village; blueprint: Blueprint } {
  const r = raw as { village: Village; blueprint: Blueprint }, v = r?.village, b = r?.blueprint, num = (n: unknown, lo = 0, hi = 1e7): n is number => typeof n === 'number' && n >= lo && n <= hi;
  if (!v || v.v !== 1 || !b || !Array.isArray(b.pieces) || !Array.isArray(b.units) || !Array.isArray(b.fastenings) || !Array.isArray(b.rubble) || !['easy', 'normal', 'hard'].includes(v.level) || !num(v.wave, 0, 1e4) || !num(v.next, 0, 1e4) || !num(v.time) || !GOODS.every(g => num(v.stock?.[g])) || !Array.isArray(v.known) || !v.sites || !v.used) throw new Error('Not a Long Siege save');
  const map = readLongMap(v.map), land = landOf(map);
  const here = <T extends { type: string; x: number; z: number; hp: number }>(l: T[], kinds: object): T[] => (Array.isArray(l) ? l : []).filter(r => r && Object.hasOwn(kinds, r.type) && num(r.x, -40, 40) && num(r.z, -40, 90) /* a trebuchet is hauled in from far behind the camp */ && num(r.hp, 0, 1e4));
  const pieces: Piece[] = [], seen = new Set<string>(); for (const p of b.pieces) { if (!p || !Object.hasOwn(SPEC, p.kind) || seen.has(p.id) || ![p.x, p.y, p.z, p.yaw].every(Number.isFinite) || placementError(p, pieces, land, [], 'restore')) continue; seen.add(p.id); pieces.push(p); }
  const unsupported = suspensionError(pieces);
  if (unsupported) throw new Error(unsupported);
  const fastenings = pruneFastenings(pieces, b.fastenings.filter(f => f && Object.hasOwn(FASTEN_COST, f.kind)).map(f => f.rig ? {...f, rig: f.kind === 'rope' ? cleanRig(f.rig) : undefined} : f), land.terrain), units = b.units.filter(u => u && Object.hasOwn(UNIT_SPEC, u.kind) && [u.x, u.y, u.z].every(Number.isFinite)).slice(0, 300).map(u => { let wounds; try { wounds = readScars(u.wounds); } catch { /* healed, then */ } const held = readHeld(u.held, v.wave);
    return { ...u, equipment:u.equipment === u.kind ? u.equipment : undefined, wounds, held, career:u.kind === 'villager' ? undefined : readCareer(u.career,held) }; });
  const used = { ...v.used }; if (!v.piles && !pieces.some(p => p.kind === 'pile')) { // a siege from before stockpiles gets one for free, if there is room near the bell
    const [bx, , bz] = land.bell; for (let i = 0; i < 400; i++) { const r = 3.2 + i * 0.02, p: Piece = { id: `pile-${(used.pile = (used.pile ?? 0) + (i ? 0 : 1))}`, kind: 'pile', x: +(bx + Math.sin(i * 2.4) * r).toFixed(2), y: SPEC.pile.size[1] / 2, z: +(bz + Math.cos(i * 2.4) * r).toFixed(2), yaw: 0 }; if (placementError(p, pieces, land, b.rubble)) continue; pieces.push(p); break; } }
  const available = new Set(units.filter(u => u.kind === 'villager').map(u => u.id));
  const armed = (o?: Site): Partial<Site> => {
    const queue = (Array.isArray(o?.queue) ? o.queue : []).filter(k => Object.hasOwn(ARMS, k)).slice(0, LINE);
    const flag = Array.isArray(o?.flag) && o.flag.length === 3 && o.flag.every(n => num(n, -60, 60)) ? o.flag : undefined;
    const trainee = queue.length && o?.trainee && available.delete(o.trainee) ? o.trainee : undefined;
    return { queue, flag, trainee, left: queue.length && num(o?.left, 0, 60) ? o.left : undefined };
  };
  const sites = Object.fromEntries(pieces.filter(p => isBuilding(p.kind)).map(p => [p.id, { ...(p.kind === 'house' && v.sites[p.id]?.expanded === true ? { expanded: true } : {}), ...(p.kind === 'barracks' ? armed(v.sites[p.id]) : {}), waiting: num(v.sites[p.id]?.waiting ?? -1, 0, 99) ? v.sites[p.id].waiting : 0, done: num(v.sites[p.id]?.done, 0, 1) ? v.sites[p.id].done : 1, want: num(v.sites[p.id]?.want, 0, SITE[p.kind as BuildingKind].hands) ? Math.round(v.sites[p.id].want) : SITE[p.kind as BuildingKind].hands }]));
  const blocked = Object.fromEntries(Object.entries(v.blocked ?? {}).filter(([id,j]) => seen.has(id) && j && num(j.open,0,1) && typeof j.clearing === 'boolean'));
  const repairs = Object.fromEntries(Object.entries(v.repairs ?? {}).filter(([id, amount]) => seen.has(id) && num(amount, 0.000001, 1)));
  const castle = v.castle && Array.isArray(v.castle.pieces) && Array.isArray(v.castle.ties) ? { pieces: v.castle.pieces.filter(p => p && Object.hasOwn(SPEC, p.kind) && typeof p.id === 'string' && [p.x, p.y, p.z, p.yaw].every(Number.isFinite)).slice(0, 1200), ties: v.castle.ties.filter(f => f && Object.hasOwn(FASTEN_COST, f.kind) && typeof f.a === 'string' && typeof f.b === 'string').slice(0, 3000) } : undefined; // only a guide: every piece is checked again when it goes back
  const scars = Array.isArray(v.scars) ? v.scars.slice(-SCAR_LIMIT).filter(m => m && num(m.x, -60, 60) && num(m.z, -60, 60) && ['ash', 'dent', 'path'].includes(m.kind)) : [];
  const pending=readBills(v.pending,{pieces,fastenings});
  let raidPattern:RaidPattern|undefined;
  if(v.raidPattern){
    const saved=v.raidPattern;
    const plan=parseBlueprint({version:2,scenario:land.id,scenarioVersion:land.version,seed:v.seed,
      pieces:saved.pieces,fastenings:saved.fastenings}, {[land.id]:land});
    if(plan.pieces.some(p=>!p.assembly))throw Error('Invalid pre-raid pattern.');
    for(const [i,p] of plan.pieces.entries()){
      const before=saved.pieces[i];
      if(num(before.wear,0,1))p.wear=before.wear;
      if(p.gear?.kind==='slide'&&num(before.motion?.at,0,p.gear.stop))p.motion={at:before.motion.at};
    }
    raidPattern={pieces:plan.pieces,fastenings:plan.fastenings};
    if (Array.isArray(saved.releasedAlive)) {
      const alive = new Set(saved.releasedAlive);
      raidPattern.releasedAlive = plan.pieces.filter(p => animal(p.gear?.kind) && !seen.has(p.id) && alive.has(p.id)).map(p => p.id);
    }
    if(Array.isArray(saved.released))raidPattern.released=saved.released.filter(k=>plan.fastenings.some(f=>f.id===k));
  }
  const spills: OilSpill[] = [];
  if (Array.isArray(v.spills)) {
    const casks = new Set((raidPattern?.pieces ?? pieces).filter(p => p.gear?.kind === 'pitch').map(p => p.id));
    for (const entry of v.spills) {
      if (!entry || !casks.has(entry.cask) || !Array.isArray(entry.point) || entry.point.length !== 3 ||
          !entry.point.every(Number.isFinite) || !Number.isInteger(entry.remaining) ||
          !num(entry.remaining,0,14*HZ) || typeof entry.seen !== 'boolean') continue;
      casks.delete(entry.cask);
      spills.push({...entry,point:[...entry.point]});
    }
  }
  if (v.zombieReserve !== undefined && (v.army !== 'zombies' || !Number.isSafeInteger(v.zombieReserve) || v.zombieReserve < 0 || v.zombieReserve > 1e9))
    throw new Error('Invalid zombie reserve.');
  const called = Object.fromEntries((Object.keys(HELP) as Call[]).filter(k => num(v.called?.[k])).map(k => [k, Math.min(v.called![k]!, v.time + HELP[k].rest)]));
  const raid = here(v.raid, FOLK).slice(0, RAID_LIMIT);
  let bodies = 0;
  for (const r of raid) {
    if (r.souls !== undefined && (r.type !== 'soulReaper' || !Number.isInteger(r.souls) || !num(r.souls, 0, SOULS.max)))
      throw new Error('Invalid soul count.');
    if (r.type !== 'dornak' && r.type !== 'infernalGolem') { bodies += raidBodies(r.type); continue; }
    const capacity = raidBodies(r.type) - 1;
    if (r.crew !== undefined && (!Number.isInteger(r.crew) || r.crew < 0 || r.crew > capacity))
      throw new Error('Invalid number of riders.');
    if (r.type === 'infernalGolem' && r.carriage !== undefined && (!num(r.carriage, 0, BELFRY.hp) || (!r.carriage && r.crew !== 0)))
      throw new Error('Invalid belfry health.');
    bodies += 1 + (r.crew ?? capacity);
  }
  if (bodies > RAID_LIMIT) throw new Error('Too many active raiders.');
  const waiting = Array.isArray(v.waiting) ? v.waiting.filter(w => w && Object.hasOwn(FOLK, w.type) && num(w.tough))
    .slice(0, Math.max(1200, MIXED_WAVE_LIMIT * v.wave)) : undefined;
  return { village: { ...v, ...readLife(v, land.build, units, seen), map, empty: undefined, rounds: cleanRounds(v.rounds), intel: readIntel(v.intel), ...(v.scouted && { scouted: readCastle(v.scouted) }), ...(v.merciless === true && { merciless: true as const }), practice: v.practice === true ? true : undefined, scouting: v.scouting && readObservations(v.scouting), ...(v.spills!==undefined&&{spills}), ...(v.raidPattern&&{raidPattern}),...(v.pending&&{pending}),...(v.waiting&&{waiting}), used, piles: true, called: Object.keys(called).length ? called : undefined, army: readArmy(v.army), repairs, scars, blocked, castle, known: v.known.filter(k => IDEAS.some(i => i.id === k)), study: v.study && IDEAS.some(i => i.id === v.study!.id) && num(v.study.left) ? v.study : null, sites, raid, machines: here(v.machines, ENGINE).slice(0, ENGINE_LIMIT) }, blueprint: { ...b, pieces, fastenings, units } };
}
