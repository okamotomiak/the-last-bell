import { gearIssue, pruneCords, type Cord } from '../sim/fittings.ts';
import { chapter } from '../sim/campaign.ts';
import { campaignYard, type Journey } from './campaign/journey.ts';
// The siege a player sets up in Sandbox and Simulator, and reading saved or shared designs of any age. Pure, no store.
import {
  SANDBOX_TEAM_LIMIT, blueprintUnitLimit, cableError, wireError, cleanRig, fastenKinds, isWood, pairKey, parseBlueprint, placementError, pruneFastenings, unitError,
  type Blueprint, type Box, type EngineSpec, type Kind, type Piece, type Scenario, type Unit, type Weather,
} from '../sim/model.ts';
import type { Build } from '../sim/fortifications.ts';
import { clamp } from '../sim/math.ts';
import { MACHINE_COST } from '../sim/armies.ts';
import { comingWith, handsOf, heightOf, isTower, LOWEST, towerBuild } from '../sim/belfry.ts';
import { LOCATIONS, siteOf, type Location } from './sandboxMaps.ts';
export { LOCATIONS, locationName, type Location } from './sandboxMaps.ts';
import { FIGHTERS, INFERNAL, sandboxPrice } from '../sim/roster.ts';
import { cost, habit, lockedCastle, UNIT_SPEC, raidBodies, GARRISON, type Fighter } from '../sim/model.ts';
import { bellOn, readRocks } from './ground.ts';
import { raiderCamp, shoulders } from '../sim/layout.ts';
import { SCENARIOS, banked } from '../sim/scenarios.ts';

// Preserve the arrival order and times of saved sieges. New lineups use
// the occupied groups only, so a lone knight arrives at the opening bell.
const original: Fighter[] = ['footman', 'axeman', 'shield', 'ladder', 'bowman', 'captain', 'golem', 'dornak', 'zombear'];
export const TROOPS = [...original, ...FIGHTERS.filter(t => !original.includes(t))];
export const ENEMY = ['catapult', 'ballista', 'trebuchet', 'ram', 'tower', 'bastion', 'volley'] as const;
export const SHAPES = ['open', 'mouth', 'stair', 'custom'] as const;
export const SKIES = ['dawn', 'day', 'dusk', 'night', 'storm'] as const;
export type Troop = (typeof TROOPS)[number];
export type Enemy = (typeof ENEMY)[number];
/** Stones that come from nowhere, as old sandbox saves had them. New sieges use engines. */
export interface Stones { count: number; mass: number; first: number; gap: number; aim: number; height: number; speed: number }
export interface Siege {
  location?: Location;
  people: Record<Troop, number>; waves: number; gap: number;
  /** storeys: how high a siege tower is, left out for the lowest */
  engines: { type: Enemy; at: -1 | 0 | 1; storeys?: number }[];
  shape: (typeof SHAPES)[number]; moat: boolean; large: boolean;
  /** the player's own ground, used when shape is 'custom' */
  rocks: Box[];
  /** true when the run ends once the bell is taken */
  bell: boolean; duration: number; weather: Weather; stones: Stones | null;
}
export const LIMIT = { people: SANDBOX_TEAM_LIMIT, engines: 5, pieces: 400 };
export const CREW: Record<Enemy, number> = { catapult: 2, ballista: 2, trebuchet: 3, ram: 4, tower: 4, bastion: 1, volley: 2 };
export const SIEGE0: Siege = {
  people: Object.fromEntries(TROOPS.map(t => [t, t === 'footman' ? 8 : 0])) as Siege['people'], waves: 1, gap: 12,
  engines: [{ type: 'catapult', at: 0 }], shape: 'open', rocks: [], moat: false, large: false, bell: false, duration: 60,
  weather: { rain: 0, wind: [0, 0], sky: 'day' }, stones: null,
};
/** A Dornak brings its three riders. */
export const heads = (t: Troop) => raidBodies(t);
/** Everybody who comes with one of them. */
export const bodies = (t: Enemy, storeys?: number) => isTower(t) ? comingWith(t, storeys) : CREW[t];
/** What a siege tower is told about its height: nothing when it is the lowest. */
export const tallness = (t: Enemy, storeys?: number): { storeys?: number } => { if (!isTower(t)) return {}; const n = heightOf(t, storeys); return n > LOWEST[t] ? { storeys: n } : {}; };
export const headcount = (x: Siege) => TROOPS.reduce((n, t) => n + (x.people[t] ?? 0) * heads(t), 0) + x.engines.reduce((n, e) => n + bodies(e.type, e.storeys), 0);

/** An engine at Sandbox prices with everybody who comes with it. A taller siege tower costs more, and so do those who push it. */
export function enginePrice(type: Enemy, storeys?: number, crew?: number) {
  const bare = sandboxPrice(MACHINE_COST[type] + (isTower(type) ? towerBuild(type, storeys).extra : 0));
  if (type === 'bastion') return bare + handsOf(type, storeys) * UNIT_SPEC.siegeGiant.cost + GARRISON * UNIT_SPEC.orcbow.cost;
  return bare + (crew ?? (isTower(type) ? handsOf(type, storeys) : CREW[type])) * UNIT_SPEC.crew.cost;
}

// Waves split one roster. The three riders are in the Dornak's price already.
// Raiders and engines are at Sandbox prices, so equal totals on the two sides are about equal in strength.
// Use the actual lineup so a replay never borrows the current editor's costs.
export function attackCost(s: Scenario) {
  const troops = s.groups.reduce((n, g) => n + g.count * UNIT_SPEC[g.type ?? 'footman'].cost, 0);
  const engines = (s.engines ?? []).reduce((n, e) => n + enginePrice(e.type, e.storeys, e.crew), 0);
  return { troops, engines, total: troops + engines };
}

export function defenseCost(bp: Blueprint) {
  const total = cost(bp);
  const troops = bp.units.reduce((n, u) => n + UNIT_SPEC[u.kind].cost, 0);
  return { troops, construction: total - troops, total };
}

const stair: Box[] = [0, 1, 2].map(i => ({ c: [0, 0.15 * (i + 1), -4.25 - i * 0.9], h: [2.7, 0.15 * (i + 1), 4.45] }));
/** Rams and towers, throwers beside them, trebuchets behind. */
const ROW: Record<Enemy, 0 | 1 | 2> = { ram: 0, tower: 0, bastion: 0, catapult: 1, ballista: 1, volley: 1, trebuchet: 2 };
function siegeField(large: boolean) {
  const base = SCENARIOS.sandbox;
  const front = large ? 7 : base.build.z1;
  const camp = raiderCamp(front, large ? 11 : base.entry.x1);
  const yard = { ...(large ? { x0: -14, x1: 14, z0: -11 } : base.yard), z1: camp.entry.z1 };
  return { yard, build: large ? banked(yard, -6, front) : base.build, ...camp };
}
const SMALL = siegeField(false), BIG = siegeField(true);
/** The yard and entry strip rocks must fit in. */
export const roomOf = (large: boolean) => large ? BIG : SMALL;
/** taken: piece ids, so an enemy ballista never shares a name with one of ours. */
export function siegeScenario(x: Siege, taken: Iterable<string> = []): Scenario {
  const site = siteOf(x.location), field = site?.field, castle = field?.fixed;
  const base = SCENARIOS.sandbox, room = roomOf(x.large), ids = new Set(taken), used = new Set<string>();
  const { yard, build, entry } = field ?? room;
  // Keep the old yards' engine positions. On other maps use their own camp
  // and leave room between the building line and the first row of engines.
  const front = Math.max(build.z1 + 3, entry.z0 + .8);
  const rows = castle ? [27, 30, 34]
    : !field ? (x.large ? [12, 13.4, room.trebuchet] : [8.8, 9.6, room.trebuchet])
    : field.longMap || field.ground ? [build.z1 + 3, build.z1 + 4.2, entry.z1 + 8]
    : [front, front + .8, entry.z1 + 8];
  const wide = x.engines.some(e => e.type === 'bastion' && handsOf(e.type, e.storeys) > 1) ? 5.5 : 0; // two giants abreast
  const step = castle ? 12 : Math.max(wide, field ? yard.x1 * .45 : x.large ? 5.5 : 4.6);
  const engines = x.engines.map((e, i): EngineSpec => {
    const row = ROW[e.type], at = [e.at, 0, -1, 1].find(k => !used.has(`${row}|${k}`)) ?? e.at; used.add(`${row}|${at}`);
    let n = 1; while (ids.has(`${e.type}-${n}`)) n++; ids.add(`${e.type}-${n}`);
    const from = row === 1 ? entry.z1 + 4 : entry.z1 - 7;
    return { id: `${e.type}-${n}`, type: e.type, x: at * step + (!castle && row === 1 ? step / 2 : 0), z: rows[row],
      ...(!castle && from > rows[row] && { from }), t: i * 1.5, crew: isTower(e.type) ? handsOf(e.type, e.storeys) : CREW[e.type], ...tallness(e.type, e.storeys), aim: habit(e.type) };
  });
  const active = TROOPS.filter(t => x.people[t] > 0);
  const order = active.some(t => !original.includes(t)) ? active : original;
  const groups = Array.from({ length: x.waves }, (_, w) => order.map((type, i) => ({ type, t: w * x.gap + i * (order === original ? .6 : Math.min(.6, x.gap / order.length)), count: Math.floor(x.people[type] / x.waves) + (w < x.people[type] % x.waves ? 1 : 0) }))).flat().filter(g => g.count).sort((a, b) => a.t - b.t);
  const s = x.stones, impacts = s ? Array.from({ length: s.count }, (_, i) => ({ t: s.first + i * s.gap, from: [s.aim * 0.5, 3.5, 17] as [number, number, number], target: [s.aim + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.5, s.height, 0] as [number, number, number], mass: s.mass, flight: Math.max(0.4, 17 / s.speed) })) : [];
  const battle = { groups, engines, impacts, weather: x.weather, duration: x.duration, objective: x.bell, calls: { horn: 2, eagle: 2 } };
  if (site) {
    // Retain the editable garrison and defenses, never the Long Siege economy.
    const plan = site.starter, seed = plan?.seed ?? base.seed;
    const starter: Blueprint = {
      version: 2, scenario: base.id, scenarioVersion: base.version, seed,
      pieces: plan?.pieces.map(({ fixed, ...piece }) => piece) ?? [],
      fastenings: plan?.fastenings ?? [], units: plan?.units ?? [], rubble: [],
    };
    return { ...base, ...site.field, seed, starter, ...battle };
  }
  const custom = x.shape === 'custom';
  const terrain: Box[] = custom ? readRocks(x.rocks, room) : x.shape === 'open' ? [] : [...shoulders(x.shape === 'stair' ? 2.7 : 3.4, x.shape === 'stair' ? 0.5 : -2, yard.z0, 2.4, yard.x1), ...(x.shape === 'stair' ? stair : [])];
  return {
    ...base, ...battle, yard, build, entry,
    lesson: x.bell ? 'Your yard, your siege' : 'No budget, no bell to lose', bell: custom ? bellOn(base.bell, terrain) : x.shape === 'stair' ? [0, 0.9, -6.6] : base.bell,
    terrain,
    moats: x.moat ? [{ x0: yard.x0, x1: yard.x1, z0: build.z1 - 2.9, z1: build.z1 - 0.5 }] : [],
  };
}

/** The ground a custom shape starts from: the player's rocks if it already is custom, else the blocks of the shape chosen now. */
export const shapeRocks = (x: Siege): Box[] =>
  (x.shape === 'custom' ? x.rocks : siegeScenario(x).terrain).map(b => ({ c: [...b.c], h: [...b.h] }));

/** Longest sandbox battle. Every frame of the replay is kept in memory, so it is not unlimited. */
export const MAX_SECONDS = 600;
/** What the last wave always has left to fight in, so no wave is set to come after the end. */
const LAST_WAVE = 60;
/** Longest time between waves that still lets every wave come within the longest battle. */
export const maxGap = (waves: number) => Math.floor((MAX_SECONDS - LAST_WAVE) / Math.max(1, waves - 1));
/** Changes the waves, and lengthens the battle when the last one would come too late to fight. */
export function setWaves(x: Siege, p: Partial<Pick<Siege, 'waves' | 'gap'>>): Pick<Siege, 'waves' | 'gap' | 'duration'> {
  const waves = p.waves ?? x.waves, gap = Math.min(p.gap ?? x.gap, maxGap(waves));
  return { waves, gap, duration: Math.max(x.duration, waves > 1 ? Math.ceil(((waves - 1) * gap + LAST_WAVE) / 5) * 5 : 0) };
}
const num = (v: unknown, lo: number, hi: number, def: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def);
const one = <T>(v: unknown, of: readonly T[], def: T) => (of.includes(v as T) ? (v as T) : def);
const readStones = (v: unknown): Stones | null => { const s = v as Stones; return s && typeof s === 'object' && num(s.count, 0, 8, 0) >= 1 ? { count: Math.round(num(s.count, 0, 8, 2)), mass: num(s.mass, 20, 600, 180), first: num(s.first, 3, 30, 4), gap: num(s.gap, 1, 12, 5), aim: num(s.aim, -7, 7, 0), height: num(s.height, 0.2, 3, 0.8), speed: num(s.speed, 8, 30, 15) } : null; };
/** Reads a saved siege. Anything missing or out of range falls back to a safe value. Understands the first sandbox settings too. */
export function readSiege(raw: unknown): Siege {
  const x = (raw && typeof raw === 'object' ? raw : {}) as Partial<Siege> & { raiders?: number; wave2?: number; boulders?: number };
  if (x.raiders !== undefined && !x.people) {
    const a = num(x.raiders, 0, 60, 8), b = num(x.wave2, 0, 60, 0);
    return { ...SIEGE0, people: { ...SIEGE0.people, footman: Math.min(LIMIT.people, Math.round(a + b)) }, waves: b ? 2 : 1, engines: [], duration: num(x.duration, 10, MAX_SECONDS, 45), stones: readStones({ ...x, count: x.boulders }) };
  }
  let room = LIMIT.people; const people = { ...SIEGE0.people }, w = x.weather;
  const engines = (Array.isArray(x.engines) ? x.engines : x.engines === undefined ? SIEGE0.engines : []).filter(e => e && ENEMY.includes(e.type)).slice(0, LIMIT.engines).map(e => ({ type: e.type, at: one(e.at, [-1, 0, 1] as const, 0), ...tallness(e.type, num(e.storeys, 0, 9, 0) || undefined) }));
  for (const e of engines) room -= bodies(e.type, e.storeys); for (const t of TROOPS) { people[t] = Math.round(num(x.people?.[t], 0, Math.floor(Math.max(0, room) / heads(t)), x.people ? 0 : SIEGE0.people[t])); room -= people[t] * heads(t); }
  const waves = Math.round(num(x.waves, 1, 3, 1));
  return {
    ...(x.location && x.location !== 'yard' && LOCATIONS.includes(x.location) ? { location: x.location } : {}),
    people, engines, waves, gap: num(x.gap, 4, maxGap(waves), 12), shape: one(x.shape, SHAPES, 'open'), rocks: readRocks(x.rocks, roomOf(x.large === true)), moat: x.moat === true, large: x.large === true, bell: x.bell === true, duration: num(x.duration, 10, MAX_SECONDS, 60),
    weather: { rain: num(w?.rain, 0, 1, 0), wind: [num(w?.wind?.[0], -15, 15, 0), num(w?.wind?.[1], -15, 15, 0)], sky: one(w?.sky, SKIES, 'day') }, stones: readStones(x.stones),
  };
}

/** The same place with nobody coming and nothing lying about: no army, engines, falling stones, rocks or moat. Weather, size, waves and ending stay as set. */
export const bareSiege = (x: Siege): Siege => readSiege({ ...x, people: Object.fromEntries(TROOPS.map(t => [t, 0])), engines: [], stones: null, shape: 'open', rocks: [], moat: false });

const skyOf = (at?: Location) => siteOf(at)?.weather ?? SIEGE0.weather;
/** The same siege somewhere else. The light and rain change with the place, unless the player has set their own. The wind stays, because it moves arrows. */
export function moveTo(x: Siege, location: Location): Siege {
  if (location === 'infernal') return readSiege({
    location, people: Object.fromEntries(INFERNAL.map(kind => [kind, 1])),
    waves: 1, engines: [], bell: true, duration: 90, weather: SIEGE0.weather,
  });
  const was = skyOf(x.location), now = skyOf(location), w = x.weather;
  return readSiege({ ...x, location, weather: w.sky === was.sky && w.rain === was.rain ? { ...w, sky: now.sky, rain: now.rain } : w });
}

/** Keeps whatever still fits a yard and drops the rest. */
export function fit(raw: Pick<Blueprint, 'pieces' | 'fastenings'> & Partial<Blueprint>, s: Scenario): Blueprint {
  const head = { version: 2 as const, scenario: s.id, scenarioVersion: s.version, seed: s.seed }, pieces: Piece[] = s.fixed ? s.starter.pieces.filter(p => p.fixed) : [], units: Unit[] = [], map = { [s.id]: s };
  // A trigger can precede its target, and cables are fitted after all the
  // pieces. Validate the hardware now and resolve its cords at the end.
  const pending = new Map<Piece, Cord[]>();
  const alone = (p: Piece | null, u?: unknown) => {
    try {
      const cords = p?.gear?.cords;
      if (p && cords?.length) {
        if (gearIssue(p)) return null;
        p = { ...p, gear: { ...p.gear!, cords: [] } };
      }
      const parsed = parseBlueprint({ ...head, pieces: p ? (p.mounted ? [...pieces, p] : [p]) : [], fastenings: [], units: u ? [{ ...(u as Unit) }] : [] }, map);
      if (cords?.length) pending.set(parsed.pieces.at(-1)!, cords);
      return parsed;
    } catch { return null; }
  };
  const candidates = (Array.isArray(raw.pieces) ? raw.pieces : []).slice(0, 1200);
  // Validate supports first, then each dependent assembly together. A single
  // floating deck or boulder fails validation when read in isolation.
  for (const p of candidates) { const q = p?.fixed || p?.sling || p?.cargo ? null : alone(p)?.pieces.at(-1); if (q && !pieces.some(o => o.id === q.id) && !placementError(q, pieces, s)) pieces.push(q); }
  for (const deck of candidates.filter(p => p?.sling && !p.fixed)) {
    const load = [deck, ...candidates.filter(p => p?.cargo === deck.id)];
    try {
      const fitted = parseBlueprint({ ...head, pieces: [...pieces, ...load], fastenings: [] }, map);
      pieces.push(...fitted.pieces.slice(pieces.length));
    } catch { /* Only discard the assembly whose anchors no longer fit. */ }
  }
  for (const u of (Array.isArray(raw.units) ? raw.units : []).slice(0, blueprintUnitLimit(s))) { const v = alone(null, u)?.units[0]; if (v && !units.some(o => o.id === v.id) && !unitError(v, pieces, units, s)) units.push(v); }
  const kind = new Map(pieces.map(p => [p.id, p.kind])), seen = new Set<string>();
  const ties = (Array.isArray(raw.fastenings) ? raw.fastenings : []).filter(f => {
    if (!f || typeof f.id !== 'string' || !kind.has(f.a) || (f.b !== 'ground' && !kind.has(f.b))) return false;
    if (f.rig?.wire) {
      const rig = cleanRig(f.rig);
      if (!rig?.wire || wireError(pieces.find(p=>p.id===f.a)!, s, rig)) return false;
    }
    if (f.cable) return !cableError(f, pieces);
    const a = kind.get(f.a), b = f.b === 'ground' ? undefined : kind.get(f.b), k = pairKey(f.a, f.b); if (seen.has(k) || (b && isWood(a) !== isWood(b)) || !fastenKinds(a, b).includes(f.kind)) return false; seen.add(k); return true;
  }).map(f => ({ id: f.id, a: f.a, b: f.b, kind: f.kind, ...(f.hinge && {hinge:true as const}), ...(f.stops && {stops:f.stops}), ...(f.pivot && {pivot:true as const}), ...(f.cable && {cable:f.cable}), ...(f.rig && f.kind === 'rope' && {rig: f.rig}) }));
  for (const [p, cords] of pending) p.gear!.cords = structuredClone(cords);
  const fastenings = pruneFastenings(pieces, ties, s.terrain);
  const bp = { ...head, pieces: pruneCords(pieces, fastenings), units, rubble: [], fastenings };
  try { return parseBlueprint(bp, map); } catch {
    const remaining = lockedCastle(s) ? s.starter.fastenings : [];
    return { ...bp, pieces: pruneCords(bp.pieces, remaining), fastenings: remaining };
  }
}
/** Challenges that are gone. Their castles open in the sandbox. */
export const RETIRED: Record<string, string> = { bell: 'The Bell Yard' };
export interface Design { sid: string; bp: Blueprint; siege?: Siege; note?: string }
/** Reads a design from a save or a file, whatever version made it. Throws with a reason a player can read. */
export function readDesign(raw: unknown, siege: Siege, journey?: Journey): Design {
  const b = raw as Blueprint & { siege?: unknown; mode?: string };
  if (!b || typeof b !== 'object' || !Array.isArray(b.pieces) || typeof b.scenario !== 'string' || ![1, 2].includes(b.version as number)) throw new Error('That is not a Last Bell design');
  const own = b.siege ? readSiege(b.siege) : undefined, yard = siegeScenario(own ?? siege), map: Record<string, Scenario> = { ...SCENARIOS, sandbox: yard }, gone = Object.hasOwn(RETIRED, b.scenario);
  if (journey && chapter(b.scenario)) map[b.scenario]=campaignYard(b.scenario,journey);
  if (!gone && !Object.hasOwn(map, b.scenario)) throw new Error('It is for a challenge this game does not have');
  if (b.pieces.length > LIMIT.pieces) throw new Error(`It has ${b.pieces.length} pieces and a yard holds ${LIMIT.pieces}`);
  const sid = gone ? 'sandbox' : b.scenario, s = map[sid], all = b.pieces.length + (b.units?.length ?? 0), home = sid === 'sandbox' && b.mode === 'simulator' ? 'simulator' : sid;
  if (!gone && b.scenarioVersion === s.version) return { sid: home, bp: parseBlueprint(b, map), siege: own };
  const bp = fit(b, s), lost = all - bp.pieces.length - bp.units.length;
  if (all && lost === all) throw new Error('Nothing in it fits this yard any more');
  return { sid: home, bp, siege: own, note: `${gone ? `${RETIRED[b.scenario]} is now part of The Last Bell, so this castle opened in the sandbox.` : 'This castle was made for an earlier version of the yard.'}${lost ? ` ${lost} ${lost === 1 ? 'piece' : 'pieces'} no longer fit and stayed behind.` : ''}` };
}
export const GROUPS: { name: 'Structure' | 'Access' | 'Defenses' | 'Engines & Traps'; icon: string; kinds: (Kind | Build | 'arch')[] }[] = [
  { name: 'Structure', icon: 'stone', kinds: ['platform', 'post', 'beam', 'brace', 'timberWall', 'stone', 'block', 'arch', 'wedge', 'roof', 'watchtower'] },
  { name: 'Access', icon: 'gate', kinds: ['plank', 'stairs', 'gate', 'bridge'] },
  { name: 'Defenses', icon: 'merlon', kinds: ['merlon', 'woodCrenels', 'stoneCrenels', 'hoarding', 'moat'] },
  { name: 'Engines & Traps', icon: 'ballista', kinds: ['ballista', 'mangonel', 'volley', 'rocks', 'caltrops', 'pit', 'snare', 'oil', 'logroll', 'sand'] },
];
