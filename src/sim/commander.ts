// Whoever leads the raiders: what their scouts saw of the castle, what they remember, what they like, and so whom they bring.
// They look when a raid ends, so whatever goes up after that is news to them. They never get more than the wave's allowance.
import { SPEC, sizeOf, isBow, isTrap, trapDepletion, type EngineSpec, type Piece, type RaiderType, type Unit } from './model.ts';
import { TROOP_COST, engineCost, type Army, type RaidBudget } from './armies.ts';
import type { Intel } from './scouting.ts';
import { hash } from './math.ts';

export type Machine = EngineSpec['type'];
export type Asset = RaiderType | Machine;
type Weights = Partial<Record<Asset, number>>;
/** What scouts can count from the road. */
export interface Castle { wood: number; stone: number; high: number; gates: number; traps: number; bows: number; blades: number; engines: number; crowd: number; /** the side with far less on it */ thin?: 'left' | 'right' }
const COUNTS = ['wood', 'stone', 'high', 'gates', 'traps', 'bows', 'blades', 'engines', 'crowd'] as const;
export const isRig = (p: Piece | undefined) => !!p && !!(p.assembly || p.gear || p.sling || isTrap(p.kind));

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
  if (Math.max(left, right) >= 6 && Math.max(left, right) > 1.5 * Math.min(left, right)) c.thin = left < right ? 'left' : 'right';
  return c;
}
/** From a save. */
export function readCastle(c: unknown): Castle | undefined {
  const o = c as Castle | undefined; if (!o || typeof o !== 'object' || !COUNTS.every(k => Number.isFinite(o[k]) && o[k] >= 0 && o[k] <= 1e4)) return;
  return { ...Object.fromEntries(COUNTS.map(k => [k, o[k]])) as unknown as Castle, ...((o.thin === 'left' || o.thin === 'right') && { thin: o.thin }) };
}

const upTo = (n: number, all: number) => Math.min(1, Math.max(0, n / all));
/** The same castle in shares from 0 to 1. */
export function traits(c?: Castle) {
  if (!c) return null; const walls = upTo(c.wood + c.stone, 16), all = c.wood + c.stone || 1, men = c.bows + c.blades + 2;
  return { walls, open: 1 - walls, wood: walls * c.wood / all, stone: walls * c.stone / all, high: walls * upTo(c.high - 1.4, 2), gate: c.gates ? 1 : 0, traps: upTo(c.traps, 6), bows: upTo(1.4 * c.bows / men, 1), blades: upTo(1.4 * c.blades / men, 1), engines: upTo(c.engines, 3), crowd: upTo(c.crowd - 2, 4) };
}
type Traits = NonNullable<ReturnType<typeof traits>>;
/** How well each of them does against such a castle for their price. Set from 460 test raids, see tests/worth.lab.ts. About 1 is ordinary.
 *  The plans tried there have no gates and no walls above 3 m, so what rams and towers gain from those is a guess. */
const WORTH: Partial<Record<Asset, (t: Traits) => number>> = {
  footman: t => .5 + 1.6 * t.open + .6 * t.traps, axeman: t => .4 + 1.3 * t.wood + 1.7 * t.stone + .7 * t.open, shield: t => .3 + 1.2 * t.bows, ladder: t => .3 + 1.4 * t.wood * (1 - .4 * t.high) + .4 * t.open, bowman: t => .5 + 1.5 * t.blades + .4 * t.walls, torch: t => .2 + 1.6 * t.wood,
  orc: t => .4 + .5 * t.wood + 1.7 * t.stone + .9 * t.open, warg: t => .4 + 1.4 * t.open + .8 * t.traps, troll: t => .6 + 1.2 * t.wood + .9 * t.blades + .4 * t.stone,
  batSwarm: t => .2 + 1.1 * t.crowd + .3 * t.bows, sapper: t => .2 + 1 * t.wood + 1.5 * t.stone + .3 * t.high, stealthGrappler: t => .3 + .5 * t.walls + 1.1 * t.high, mountedArcher: t => .3 + 1.4 * t.blades + .4 * t.wood,
  powderGoblin: t => .5 + 2 * t.wood + .8 * t.stone + .7 * t.gate, harpy: t => .6 + .9 * t.bows + .6 * t.open, necromancer: t => .3 + .8 * t.blades, siegeGiant: t => .2 + .9 * t.stone + .5 * t.blades, wyvern: t => .4 + 2.2 * t.engines + .4 * t.open,
  ram: t => .2 + 1.7 * t.gate, tower: t => .1 + 1.7 * t.high, trebuchet: t => .8 + 1 * t.walls, catapult: t => .4 + .5 * t.walls + 1 * t.blades, ballista: t => 1.2 + .6 * t.walls + .6 * t.bows,
};
/** Who answers what stopped the last raid. */
const COUNTER = {
  classic: { arrows: 'shield', blades: 'bowman', traps: 'footman', walls: 'ladder' },
  fantasy: { arrows: 'shield', blades: 'bowman', traps: 'warg', walls: 'orc' },
} as const;
export const counter = (threat: Intel['threat'], army: Army): RaiderType => army === 'zombies' ? 'zombie' : COUNTER[army][threat];

export type Style = 'engineer' | 'rider' | 'butcher';
const ORDER: Style[] = ['engineer', 'rider', 'butcher'];
export const STYLE: Record<Style, { /** of what engines usually get */ engines: number; likes: Weights }> = {
  engineer: { engines: 1.35, likes: { sapper: 1.7, powderGoblin: 1.6, siegeGiant: 1.6, shield: 1.3, trebuchet: 1.2, tower: 1.2 } },
  rider: { engines: .55, likes: { mountedArcher: 1.9, stealthGrappler: 1.7, batSwarm: 1.5, warg: 1.9, harpy: 1.6, wyvern: 1.4, ladder: 1.4, bowman: 1.3 } },
  butcher: { engines: .8, likes: { footman: 1.7, axeman: 1.7, orc: 1.7, torch: 1.3, necromancer: 1.5, ram: 1.6 } },
};
/** The n-th to lead this siege. No two in a row are alike. */
export const styleOf = (seed: number, n: number): Style => ORDER[(Math.floor(hash(seed, 771) * 3) + n - 1) % 3];
/** How many have led it so far. A captain leads until they fall. The other armies have none, so a new warlord takes over every fifth wave. */
export const chief = (army: Army, intel?: Intel, rival?: { n: number }) => rival?.n ?? (army === 'classic' ? intel?.n ?? 1 : 1 + Math.floor((intel?.waves ?? 0) / 5));

export interface Orders {
  n: number; army: Army; seed: number; chief: number; castle?: Castle; intel?: Intel; /** what they blame, unless `intel` knows */ threat?: Intel['threat']; merciless?: boolean;
  /** the ranks and engines of the usual wave, which stay a third of it */ ranks: Weights; engines?: Machine[];
  /** engines known by now, and how many there is room for */ machines?: Machine[]; slots?: number; front?: number; back?: number;
  /** specialists known by now, with the most of each */ special: [RaiderType, number][];
  /** comes for the first time, so it comes whatever they think of it */ debut?: Asset[];
}
/** Scores everything they could bring. */
export function values(o: Orders): (k: Asset) => number {
  const t = traits(o.castle), likes = STYLE[styleOf(o.seed, o.chief)].likes, mem = o.intel?.fresh ? undefined : o.intel?.returns, best = Math.max(.01, ...Object.values(mem ?? {})), threat = o.threat ?? (o.intel?.fresh ? undefined : o.intel?.threat);
  return k => (t ? WORTH[k]?.(t) ?? 1 : 1) * (likes[k] ?? 1) * (mem?.[k] === undefined ? 1.05 : .6 + .9 * mem[k]! / best) * (threat && o.army !== 'zombies' && counter(threat, o.army) === k ? 1.7 : 1);
}
/** A raid that fits the castle does more harm for its price, so a commander with mercy spends less of it.
 *  ponytail: one number for every level, set by fighting waves 5 and 8 on Normal. Split it by level if Easy or Hard feels off. */
const THRIFT = .85;
/** Spends what is left of the raid's allowance. */
export function muster(raid: RaidBudget, o: Orders) {
  if (!o.merciless) raid.left = Math.round(raid.left * THRIFT);
  const worth = values(o), mine = o.merciless ? 1 : 2 / 3, sharp = o.merciless ? 2.5 : 1, same = o.merciless ? .6 : .35, debut = o.debut ?? [], usual = o.engines ?? [], price = (k: Machine) => engineCost(k, raid.village);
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
  // specialists: the two or three that suit this castle, for a third of what is left
  let share = raid.left / 3;
  const send = (k: RaiderType, most: number, part: number) => { const n = Math.min(most, Math.floor(part / TROOP_COST[k])); if (n > 0) { raid.recruit(k, n); share -= n * TROOP_COST[k]; } };
  for (const [k] of o.special) if (debut.includes(k)) send(k, 1, share);
  const chosen = o.special.filter(([k]) => worth(k) > 1).sort((a, b) => worth(b[0]) - worth(a[0])).slice(0, o.merciless ? 3 : 2);
  chosen.forEach(([k, most], i) => send(k, most - (raid.people[k] ?? 0), i === chosen.length - 1 ? share : share * .6));
  // ranks: a third as usual, the rest as they see fit
  const kinds = (Object.keys(o.ranks) as RaiderType[]).filter(k => o.ranks[k]);
  for (const k of kinds) if (debut.includes(k) || k === 'captain') raid.recruit(k, k === 'captain' ? Math.max(1, Math.round(o.n / 10)) - (raid.people.captain ?? 0) : 2);
  const foot = kinds.filter(k => k !== 'captain'), old = foot.reduce((s, k) => s + o.ranks[k]! * TROOP_COST[k], 0) || 1, now = foot.reduce((s, k) => s + worth(k) ** sharp, 0) || 1;
  // Shooters and engines empty a castle but never take the bell. Even without mercy a fifth of the ranks goes to people who run for it.
  const run = o.merciless ? .2 : 0;
  raid.fill(Object.fromEntries(foot.map(k => [k, (1 - mine) * o.ranks[k]! / old + (mine - run) * worth(k) ** sharp / now / TROOP_COST[k] + (k === 'footman' ? run / TROOP_COST[k] : 0)])));
}

export type Sight = 'stone' | 'wood' | 'high' | 'gate' | 'traps' | 'bows' | 'crowd' | 'blades' | 'engines' | 'open';
/** What struck the scouts most, for the player to hear. Never whom they will send. */
export function noticed(c?: Castle): Sight[] {
  const t = traits(c); if (!t) return [];
  return (['high', 'stone', 'gate', 'traps', 'crowd', 'bows', 'engines', 'wood', 'blades', 'open'] as const).map(k => [k, t[k]] as const).filter(x => x[1] >= .45).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
}
