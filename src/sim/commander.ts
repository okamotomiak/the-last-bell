// Whoever leads the raiders: what their scouts saw of the castle, what they remember, what they like, and so whom they bring.
// They look when a raid ends, so whatever goes up after that is news to them. They never get more than the wave's allowance.
import { SPEC, aabbHalf, obb, sizeOf, isBow, isTrap, trapDepletion, type EngineSpec, type Piece, type RaiderType, type Unit } from './model.ts';
import { isTower, reaches } from './belfry.ts';
import { TROOP_COST, type Army, type RaidBudget } from './armies.ts';
import type { Grave, Intel } from './scouting.ts';
import { hash } from './math.ts';

export type Machine = EngineSpec['type'];
export type Asset = RaiderType | Machine;
type Weights = Partial<Record<Asset, number>>;
/** What scouts can count from the road. */
export interface Castle { wood: number; stone: number; high: number; gates: number; traps: number; bows: number; blades: number; engines: number; crowd: number; /** how high most of the wall is that they would come up to, for whoever builds a siege tower */ wall?: number; /** the side with far less on it */ thin?: 'left' | 'right' }
const COUNTS = ['wood', 'stone', 'high', 'gates', 'traps', 'bows', 'blades', 'engines', 'crowd'] as const;
export const isRig = (p: Piece | undefined) => !!p && !!(p.assembly || p.gear || p.sling || (isTrap(p.kind) && p.kind !== 'sand' && p.kind !== 'moat')); // sand hurts nobody

/** They look along the front, half a metre at a time, and see how high the first thing stands that is more than a fence. The middle one of all those heights is the wall. A tower here or a low gap there does not change it. */
function curtain(pieces: Piece[]): number | undefined {
  const parts = pieces.flatMap(p => { if (p.inactive || isRig(p) || p.kind === 'gate' || p.kind === 'bridge' || p.kind === 'roof' || p.kind === 'stairs' || !['wood', 'stone'].includes(SPEC[p.kind].mat)) return []; const h = aabbHalf(obb(p)); return [{ x0: p.x - h[0], x1: p.x + h[0], z: p.z + h[2], back: p.z - h[2], top: p.y + h[1] }]; });
  if (!parts.length) return; const tops: number[] = [], from = Math.min(...parts.map(p => p.x0)), to = Math.max(...parts.map(p => p.x1));
  for (let x = from + .25; x < to; x += .5) {
    const here = parts.filter(p => p.x0 <= x && p.x1 >= x).sort((a, b) => b.z - a.z), first = here.find(p => p.top >= FENCE); if (!first) continue;
    tops.push(Math.max(...here.filter(p => p.z <= first.z + .1 && p.z > first.back - .6).map(p => p.top)));
  }
  return tops.length ? +tops.sort((a, b) => a - b)[tops.length >> 1].toFixed(2) : undefined;
}
/** Nobody brings a tower to get over less. */
const FENCE = 1.8;

export function scout(pieces: Piece[], units: Unit[]): Castle {
  const c: Castle = { wood: 0, stone: 0, high: 0, gates: 0, traps: 0, bows: 0, blades: 0, engines: 0, crowd: 0 }, rigs = new Set<string>(); let left = 0, right = 0;
  const weigh = (x: number, n: number) => { if (x < -1.5) left += n; else if (x > 1.5) right += n; };
  for (const p of pieces) {
    if (p.inactive) continue;
    if (isRig(p)) { if (p.assembly) rigs.add(p.assembly); else if (trapDepletion(p) < 1) c.traps++; continue; }
    const mat = SPEC[p.kind].mat;
    if (mat === 'engine') { c.engines++; weigh(p.x, 3); continue; }
    if (mat !== 'wood' && mat !== 'stone') continue;
    if (p.kind === 'gate' || p.kind === 'bridge') c.gates++;
    c[mat]++; c.high = Math.max(c.high, p.y + sizeOf(p)[1] / 2); weigh(p.x, 1);
  }
  c.traps += rigs.size * 2;
  const men = units.filter(u => u.kind !== 'villager'), bows = men.filter(u => isBow(u.kind));
  c.bows = bows.length; c.blades = men.length - bows.length - men.filter(u => u.kind === 'mason').length;
  for (const u of men) weigh(u.x, 2);
  for (const u of bows) c.crowd = Math.max(c.crowd, bows.filter(o => Math.hypot(o.x - u.x, o.z - u.z) < 2.5).length);
  const wall = curtain(pieces); if (wall) c.wall = wall;
  if (Math.max(left, right) >= 6 && Math.max(left, right) > 1.5 * Math.min(left, right)) c.thin = left < right ? 'left' : 'right';
  return c;
}
/** From a save. */
export function readCastle(c: unknown): Castle | undefined {
  const o = c as Castle | undefined; if (!o || typeof o !== 'object' || !COUNTS.every(k => Number.isFinite(o[k]) && o[k] >= 0 && o[k] <= 1e4)) return;
  return { ...Object.fromEntries(COUNTS.map(k => [k, o[k]])) as unknown as Castle, ...(Number.isFinite(o.wall) && o.wall! > 0 && o.wall! < 20 && { wall: o.wall }), ...((o.thin === 'left' || o.thin === 'right') && { thin: o.thin }) };
}

const upTo = (n: number, all: number) => Math.min(1, Math.max(0, n / all));
/** The same castle in shares from 0 to 1. */
export function traits(c?: Castle) {
  if (!c) return null; const walls = upTo(c.wood + c.stone, 16), all = c.wood + c.stone || 1, men = c.bows + c.blades + 2;
  return { walls, open: 1 - walls, wood: walls * c.wood / all, stone: walls * c.stone / all, high: walls * upTo(c.high - 1.4, 2), gate: c.gates ? 1 : 0, traps: upTo(c.traps, 6), bows: upTo(1.4 * c.bows / men, 1), blades: upTo(1.4 * c.blades / men, 1), engines: upTo(c.engines, 3), crowd: upTo(c.crowd - 2, 4) };
}
type Traits = NonNullable<ReturnType<typeof traits>>;
/** An orc archer hunts the same people as a bowman. */
const shooter = (t: Traits) => .5 + 1.5 * t.blades + .4 * t.walls;
/** How well each of them does against such a castle for their price. Set from 460 test raids, see tests/worth.lab.ts. About 1 is ordinary.
 *  The plans tried there have no gates and no walls above 3 m, so what rams and towers gain from those is a guess. */
const WORTH: Partial<Record<Asset, (t: Traits) => number>> = {
  footman: t => .5 + 1.6 * t.open + .6 * t.traps, axeman: t => .4 + 1.3 * t.wood + 1.7 * t.stone + .7 * t.open, shield: t => .3 + 1.2 * t.bows, ladder: t => .3 + 1.4 * t.wood * (1 - .4 * t.high) + .4 * t.open, bowman: shooter, orcbow: shooter, torch: t => .2 + 1.6 * t.wood,
  blackKnight: t => .4 + 1.2 * t.blades + .8 * t.open + .4 * t.bows, /* a guess, he was not in those raids */
  orc: t => .4 + .5 * t.wood + 1.7 * t.stone + .9 * t.open, warg: t => .4 + 1.4 * t.open + .8 * t.traps, troll: t => .6 + 1.2 * t.wood + .9 * t.blades + .4 * t.stone,
  batSwarm: t => .2 + 1.1 * t.crowd + .3 * t.bows, sapper: t => .2 + 1 * t.wood + 1.5 * t.stone + .3 * t.high, stealthGrappler: t => .3 + .5 * t.walls + 1.1 * t.high, mountedArcher: t => .3 + 1.4 * t.blades + .4 * t.wood,
  powderGoblin: t => .5 + 2 * t.wood + .8 * t.stone + .7 * t.gate, harpy: t => .6 + .9 * t.bows + .6 * t.open, necromancer: t => .3 + .8 * t.blades, siegeGiant: t => .2 + .9 * t.stone + .5 * t.blades, wyvern: t => .4 + 2.2 * t.engines + .4 * t.open,
  // Initial estimates for the Host, based on whom each one targets.
  imp: t => .55 + 1.5 * t.open + .6 * t.wood, hellhound: t => .4 + 1.6 * t.open + .6 * t.bows,
  cinderborn: t => .5 + 1.7 * t.wood + t.gate + .6 * t.crowd, chainFiend: t => .6 + 1.1 * t.blades + .7 * t.open,
  gargoyle: t => .5 + 1.4 * t.bows + t.traps, succubus: t => .4 + 1.2 * t.blades + .7 * t.bows,
  hellsmith: t => .4 + 1.3 * t.wood + 1.5 * t.stone, infernalGolem: t => .4 + 1.5 * t.high + t.crowd,
  soulReaper: t => .5 + 1.2 * t.blades + .6 * t.traps, pitLord: t => .8 + t.blades + .7 * t.walls,
  ram: t => .2 + 1.7 * t.gate, tower: t => .1 + 1.7 * t.high, bastion: t => .3 + 1.2 * t.high + .5 * t.stone, trebuchet: t => .8 + 1 * t.walls, catapult: t => .4 + .5 * t.walls + 1 * t.blades, ballista: t => 1.2 + .6 * t.walls + .6 * t.bows, volley: t => .3 + .9 * t.open + .3 * t.bows + .3 * t.crowd,
};
/** Who answers what stopped the last raid. */
const COUNTER = {
  classic: { arrows: 'shield', blades: 'bowman', traps: 'footman', walls: 'ladder' },
  infernal: { arrows: 'gargoyle', blades: 'chainFiend', traps: 'infernalGolem', walls: 'hellsmith' },
  fantasy: { arrows: 'shield', blades: 'orcbow', traps: 'warg', walls: 'orc' },
} as const;
export const counter = (threat: Intel['threat'], army: Army): RaiderType => army === 'zombies' ? 'zombie' : COUNTER[army][threat];

export type Style = 'engineer' | 'rider' | 'butcher' | 'pair' | 'wary' | 'trickster';
const ORDER: Style[] = ['engineer', 'rider', 'butcher'];
export const STYLE: Record<Style, { /** of what engines usually get */ engines: number; likes: Weights }> = {
  engineer: { engines: 1.35, likes: { hellsmith: 1.7, cinderborn: 1.6, infernalGolem: 1.6, sapper: 1.7, powderGoblin: 1.6, siegeGiant: 1.6, shield: 1.3, trebuchet: 1.2, tower: 1.2, bastion: 1.3 } },
  rider: { engines: .55, likes: { hellhound: 1.9, gargoyle: 1.6, mountedArcher: 1.9, stealthGrappler: 1.7, batSwarm: 1.5, warg: 1.9, harpy: 1.6, wyvern: 1.4, ladder: 1.4, bowman: 1.3, orcbow: 1.3 } },
  butcher: { engines: .8, likes: { imp: 1.7, chainFiend: 1.5, pitLord: 1.6, footman: 1.7, axeman: 1.7, orc: 1.7, torch: 1.3, necromancer: 1.5, ram: 1.6 } },
  pair: { engines: .8, likes: {} },
  wary: { engines: 1, likes: { gargoyle: 1.4, soulReaper: 1.6, ladder: 1.6, axeman: 1.3, sapper: 1.5, orc: 1.4, harpy: 1.4, stealthGrappler: 1.4, bowman: 1.2, orcbow: 1.2 } },
  trickster: { engines: .8, likes: { imp: 1.4, succubus: 1.6, footman: 1.3, ladder: 1.4, axeman: 1.4, orc: 1.3, warg: 1.3, mountedArcher: 1.4, stealthGrappler: 1.3 } },
};
/** The n-th to lead this siege. No two in a row are alike. */
export const styleOf = (seed: number, n: number): Style => pairs(seed, n) ? 'pair' : wary(seed, n) ? 'wary' : tricks(seed, n) ? 'trickster' : ORDER[(Math.floor(hash(seed, 771) * 3) + n - 1) % 3];
/** Never the first to lead a siege, and never two in a row. */
const pairs = (seed: number, n: number): boolean => n > 1 && hash(seed ^ Math.imul(n, 557), 773) < .3 && !pairs(seed, n - 1);

/** The same for the one who learns from places. */
const wary = (seed: number, n: number): boolean => n > 1 && !pairs(seed, n) && hash(seed ^ Math.imul(n, 613), 775) < .4 && !wary(seed, n - 1);

/** And for the one who attacks twice. */
const tricks = (seed: number, n: number): boolean => n > 1 && !pairs(seed, n) && !wary(seed, n) && hash(seed ^ Math.imul(n, 677), 777) < .45 && !tricks(seed, n - 1);

/** Seconds between the loud attack and the real one, and what the loud one may cost of all the men. */
export const FEINT = { wait: 26, share: .35 };
/** The side of the loud attack, or nothing for the other commanders. It goes where raids have gone before, because that is where people will be looking. */
export const feints = (o: { army: Army; seed: number; chief: number; intel?: Intel }): 'left' | 'right' | undefined =>
  o.army !== 'zombies' && styleOf(o.seed, o.chief) === 'trickster' ? o.intel?.side ?? (hash(o.seed, 779) < .5 ? 'left' : 'right') : undefined;
/** Who runs in the loud attack: the cheapest first, never the captain or people who open walls. */
export function decoys(people: Partial<Record<RaiderType, number>>): Partial<Record<RaiderType, number>> {
  const men = (Object.entries(people) as [RaiderType, number][]).filter(e => e[1] > 0), out: Partial<Record<RaiderType, number>> = {};
  let purse = FEINT.share * men.reduce((s, [k, n]) => s + n * TROOP_COST[k], 0);
  for (const [k, n] of men.filter(([k]) => ['footman', 'shield', 'bowman', 'orcbow', 'warg', 'torch', 'imp', 'hellhound'].includes(k)).sort((a, b) => TROOP_COST[a[0]] - TROOP_COST[b[0]])) {
    const m = Math.min(Math.ceil(n * .75), Math.floor(purse / TROOP_COST[k])); if (m > 0) { out[k] = m; purse -= m * TROOP_COST[k]; }
  }
  return out;
}

/** So many raids running have to die in one place. */
export const TWICE = 2;
/** Where this raid refuses to go, open or not. Only a wary commander minds. */
export const shunned = (o: { army: Army; seed: number; chief: number; intel?: Intel }): Grave[] =>
  o.army !== 'zombies' && styleOf(o.seed, o.chief) === 'wary' ? (o.intel?.graves ?? []).filter(g => g.times >= TWICE) : [];

/** Two kinds of raider that make up for each other's weakness. */
export interface Duo { a: RaiderType; b: RaiderType; /** of the money, for `a`, and the most of them */ share: number; most: number; /** how well they do against such a castle */ fit: (t: Traits) => number }
export const DUOS: Record<Exclude<Army, 'zombies'>, Duo[]> = {
  infernal: [
    { a: 'chainFiend', b: 'hellhound', share: .55, most: 32, fit: t => .5 + 1.3 * t.open + .5 * t.blades },
    { a: 'cinderborn', b: 'imp', share: .43, most: 14, fit: t => .3 + t.walls + .8 * t.gate },
  ],
  classic: [
    { a: 'shield', b: 'axeman', share: .45, most: 60, fit: t => .6 + .5 * t.open + .6 * t.bows + .3 * t.wood },
    { a: 'sapper', b: 'footman', share: .4, most: 12, fit: t => .6 + .9 * t.open + .7 * t.stone },
  ],
  fantasy: [
    { a: 'troll', b: 'orcbow', share: .64, most: 20, fit: t => .6 + .8 * t.open + 1.2 * t.wood + .4 * t.stone },
    { a: 'warg', b: 'harpy', share: .55, most: 80, fit: t => .3 + 1.3 * t.open + .3 * t.wood + .2 * t.bows },
  ],
};
/** From this wave on there is money enough to bring hardly anybody else. Until then they only lean towards the two. */
export const DUO_FROM = 8;
/** Below this much harm for its price, a raid was a clear loss. */
export const POOR = .5;
/** The two this commander would bring, or nothing for the other styles. After a clear loss it is the other two's turn. */
export function duoOf(o: Pick<Orders, 'army' | 'seed' | 'chief' | 'castle' | 'intel' | 'ranks' | 'special'>): Duo | undefined {
  if (o.army === 'zombies' || styleOf(o.seed, o.chief) !== 'pair') return;
  const t = traits(o.castle), known = (k: RaiderType) => !!o.ranks[k] || o.special.some(s => s[0] === k), last = o.intel?.fresh ? undefined : o.intel?.sent, lost = (d: Duo) => !!last && last.harm < POOR && last.kinds.includes(d.a) && last.kinds.includes(d.b);
  const worth = (d: Duo) => (t ? d.fit(t) : 1) * (lost(d) ? .3 : 1), can = DUOS[o.army].filter(d => known(d.a) && known(d.b));
  return can.length ? can.reduce((x, y) => worth(y) > worth(x) ? y : x) : undefined;
}
/** The same, once they bring hardly anybody else. */
export const committed = (o: Parameters<typeof duoOf>[0] & { n: number; finale?: boolean }) => o.n >= DUO_FROM && !o.finale ? duoOf(o) : undefined;
/** How many have led it so far. A captain leads until they fall. The other armies have none, so a new warlord takes over every fifth wave. */
export const chief = (army: Army, intel?: Intel, rival?: { n: number }) => rival?.n ?? (army === 'classic' ? intel?.n ?? 1 : 1 + Math.floor((intel?.waves ?? 0) / 5));

export interface Orders {
  /** the last wave of Survival: everybody comes, so nobody settles for two kinds of fighter */ finale?: boolean;
  n: number; army: Army; seed: number; chief: number; castle?: Castle; intel?: Intel; /** what they blame, unless `intel` knows */ threat?: Intel['threat']; merciless?: boolean;
  /** the ranks and engines of the usual wave, which stay a third of it */ ranks: Weights; engines?: Machine[];
  /** engines known by now, and how many there is room for */ machines?: Machine[]; slots?: number; front?: number; back?: number;
  /** specialists known by now, with the most of each */ special: [RaiderType, number][];
  /** comes for the first time, so it comes whatever they think of it */ debut?: Asset[];
}
/** Scores everything they could bring. */
export function values(o: Orders): (k: Asset) => number {
  const t = traits(o.castle), duo = duoOf(o), likes: Weights = duo ? { [duo.a]: 1.8, [duo.b]: 1.8 } : STYLE[styleOf(o.seed, o.chief)].likes, mem = o.intel?.fresh ? undefined : o.intel?.returns, best = Math.max(.01, ...Object.values(mem ?? {})), threat = o.threat ?? (o.intel?.fresh ? undefined : o.intel?.threat);
  return k => (isTower(k) && !reaches(k, o.castle?.wall) ? .1 /* a ramp that ends short of the top is no use to anybody */ : 1) * (t ? WORTH[k]?.(t) ?? 1 : 1) * (likes[k] ?? 1) * (mem?.[k] === undefined ? 1.05 : .6 + .9 * mem[k]! / best) * (threat && o.army !== 'zombies' && counter(threat, o.army) === k ? 1.7 : 1);
}
/** A raid that fits the castle does more harm for its price, so a commander with mercy spends less of it.
 *  ponytail: one number for every level, set by fighting waves 5 and 8 on Normal. Split it by level if Easy or Hard feels off. */
const THRIFT = .85;
/** Nine tenths of the money on two kinds. The rest is a captain, whoever comes for the first time, and footmen. */
function double(raid: RaidBudget, o: Orders, { a, b, share, most }: Duo) {
  const isMachine = (k: Asset): k is Machine => !Object.hasOwn(TROOP_COST, k), debut = o.debut ?? [], purse = raid.left * .9;
  for (const k of debut) if (isMachine(k)) raid.equip(k); else if (k !== 'captain') raid.recruit(k, o.ranks[k] ? 2 : 1);
  if (o.ranks.captain && !raid.people.captain) raid.recruit('captain');
  const pool = Math.min(raid.left, purse), first = Math.min(most, Math.floor(pool * share / TROOP_COST[a])); raid.recruit(a, first);
  raid.recruit(b, Math.floor((pool - first * TROOP_COST[a]) / TROOP_COST[b]));
  raid.fill(o.army === 'infernal' ? { imp: 1 } : { footman: 1 });
}
/** Spends what is left of the raid's allowance. */
export function muster(raid: RaidBudget, o: Orders) {
  // two kinds of men without engines do less against a wall than a mixed raid, so that commander needs all of it
  const duo = committed(o); if (duo && o.army === 'classic') return double(raid, o, duo);
  if (!o.merciless) raid.left = Math.round(raid.left * THRIFT);
  if (duo) return double(raid, o, duo);
  const worth = values(o), mine = o.merciless ? 1 : 2 / 3, sharp = o.merciless ? 3 : 2, same = o.merciless ? .6 : .35, debut = o.debut ?? [], usual = o.engines ?? [], price = (k: Machine) => raid.price(k);
  // engines, more of the same kind only when there is no mercy
  const machines = o.machines ?? [], have = (k: Machine) => raid.engines.filter(e => e === k).length;
  let purse = Math.min(raid.left * .6, (o.merciless ? raid.left * .45 : usual.reduce((s, k) => s + price(k), 0)) * STYLE[styleOf(o.seed, o.chief)].engines);
  const fits = (k: Machine) => raid.engines.length < (o.slots ?? 8) && (k === 'trebuchet' ? have(k) < (o.back ?? 8) : raid.engines.length - have('trebuchet') < (o.front ?? 8));
  const buy = (k: Machine) => { if (fits(k) && raid.equip(k)) purse -= price(k); };
  for (const k of machines) if (debut.includes(k)) buy(k);
  usual.forEach((k, i) => { if (hash(o.seed ^ Math.imul(o.n, 911), i) >= mine && price(k) <= purse) buy(k); });
  for (;;) {
    const can = machines.filter(k => price(k) <= purse && fits(k)); if (!can.length) break;
    const k = can.reduce((a, b) => worth(a) * same ** have(a) >= worth(b) * same ** have(b) ? a : b), was = raid.engines.length;
    buy(k); if (raid.engines.length === was) break;
  }
  // somebody new comes whatever they cost
  for (const [k] of o.special) if (debut.includes(k)) raid.recruit(k, 1);
  // whoever refuses the open way brings the people who make another
  if (shunned(o).length || feints(o)) for (const [k, n] of [['ladder', 4], ['axeman', 4], ['orc', 4], ['hellsmith', 2]] as [RaiderType, number][]) if (o.ranks[k]) raid.recruit(k, n);
  // specialists: the two or three that suit this castle, for a third of what is left
  let share = raid.left / 3;
  const send = (k: RaiderType, most: number, part: number) => { const n = Math.min(most, Math.floor(part / TROOP_COST[k])); if (n > 0) { raid.recruit(k, n); share -= n * TROOP_COST[k]; } };
  const chosen = o.special.filter(([k]) => worth(k) > 1).sort((a, b) => worth(b[0]) - worth(a[0])).slice(0, o.merciless ? 3 : 2);
  chosen.forEach(([k, most], i) => send(k, most - (raid.people[k] ?? 0), i === chosen.length - 1 ? share : share * .6));
  // ranks: a third as usual, the rest as they see fit
  const kinds = (Object.keys(o.ranks) as RaiderType[]).filter(k => o.ranks[k]);
  for (const k of kinds) if (debut.includes(k) || k === 'captain') raid.recruit(k, k === 'captain' ? Math.max(1, Math.round(o.n / 10)) - (raid.people.captain ?? 0) : 2);
  const foot = kinds.filter(k => k !== 'captain'), old = foot.reduce((s, k) => s + o.ranks[k]! * TROOP_COST[k], 0) || 1, now = foot.reduce((s, k) => s + worth(k) ** sharp, 0) || 1;
  // Shooters and engines empty a castle but never take the bell. Even without mercy a fifth of the ranks goes to people who run for it.
  const run = o.merciless ? .2 : 0;
  raid.fill(Object.fromEntries(foot.map(k => [k, (1 - mine) * o.ranks[k]! / old + (mine - run) * worth(k) ** sharp / now / TROOP_COST[k] + (k === 'footman' || k === 'imp' ? run / TROOP_COST[k] : 0)])));
}

export type Sight = 'stone' | 'wood' | 'high' | 'gate' | 'traps' | 'bows' | 'crowd' | 'blades' | 'engines' | 'open';
/** What struck the scouts most, for the player to hear. Never whom they will send. */
export function noticed(c?: Castle): Sight[] {
  const t = traits(c); if (!t) return [];
  return (['high', 'stone', 'gate', 'traps', 'crowd', 'bows', 'engines', 'wood', 'blades', 'open'] as const).map(k => [k, t[k]] as const).filter(x => x[1] >= .45).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
}
