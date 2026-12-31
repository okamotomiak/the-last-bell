// The little sieges behind the field guide. Each is a real blueprint and yard, run by the real simulation.
// The page shows one held at its first moment, then plays it. tests/guide.test.ts runs them all.
import { BUILDS, canopy, gallery } from '../../sim/fortifications.ts';
import { plan, range, row, shoulders, type Put, type PutUnit } from '../../sim/layout.ts';
import { LONG, SITE, newVillage, type Village } from '../../sim/village.ts';
import { CALM, type Blueprint, type BuildingKind, type EngineSpec, type FastenKind, type Group, type Impact, type RaiderType, type Scenario, type V3 } from '../../sim/model.ts';
import { SCENARIOS } from '../../sim/scenarios.ts';
import { STOREY } from '../../sim/storeys.ts';
import { WALL, ghosts, place, type Spot } from '../editing.ts';
import { XP, fresh, type Career } from '../../sim/veterans.ts';
import { EXAMPLES } from '../mechanismPlans.ts';
import type { TrapPlan } from '../trapPlans.ts';
import { tickOf, type Command, type EvType, type SimOptions } from '../../sim/tune.ts';

export interface Demo {
  scenario: Scenario; blueprint: Blueprint; options: SimOptions;
  /** second the replay stops and starts over */
  end: number;
  /** where the camera starts, and what it looks at */
  eye: V3; at: V3;
  /** a closer look for the still picture, and the second it is held at (0 when left out) */
  near?: [eye: V3, at: V3, pose?: number];
  /** the event that must happen, or the demo shows nothing. The test looks for it. */
  key: { type: EvType; id?: RegExp; words?: RegExp };
  /** arrows this one must catch unhurt before it is first wounded */
  catches?: RegExp;
  /** pieces that must still stand where they were built at the end, and ones that must not */
  stands?: RegExp; falls?: RegExp;
}
interface Make extends Pick<Demo, 'end' | 'eye' | 'at' | 'key' | 'stands' | 'falls' | 'catches' | 'near'> {
  puts?: Put[]; fasten?: 'rope' | 'iron' | null; mortar?: boolean; units?: PutUnit[];
  /** side by side tests: fastenings on these pieces change to another kind, or go */
  retie?: [RegExp, FastenKind | null];
  /** pieces already damaged when it starts */
  worn?: Record<string, number>;
  /** people already wounded when it starts, and the health they have left */
  hurt?: Record<string, number>;
  raid?: [RaiderType, number, number?][]; hits?: Impact[]; engines?: EngineSpec[]; orders?: [number, Command][];
  /** a yard with a working village in it */
  village?: Partial<Village>;
  /** a ready-made trap, set down where it stands in the designer */
  trap?: TrapPlan;
  /** what people have learned before it starts */
  skill?: Record<string, Career>;
  /** z of the line raiders start from, half its width, and its middle */
  from?: number; wide?: number; mid?: number; yard?: Partial<Scenario>;
}

const BASE = SCENARIOS.sandbox;
/** A roof on its posts, its middle at x. */
const shed = (x: number, slate?: true): Put[] => canopy(2, 2, slate).map(p => [p.kind, x + p.x, p.z, 0, 0, p.cut, { slate: p.slate }]);
function demo(id: string, { puts = [], fasten = 'rope', mortar, units = [], raid = [], hits = [], engines, orders = [], village, retie, worn, hurt, trap, skill, from = 5, wide = 1, mid = 0, yard, ...show }: Make): Demo {
  const groups: Group[] = raid.map(([type, count, t = 0]) => ({ type, count, t }));
  const scenario: Scenario = {
    ...BASE, id: `guide-${id}`, name: 'Field guide', weather: CALM, duration: show.end, repel: false, groups, impacts: hits, ...(engines ? { engines } : {}),
    entry: { x0: mid - wide, x1: mid + wide, z0: from, z1: from + 1.5 }, ...yard,
    ...(village ? { allowed: LONG.allowed, units: LONG.units, bell: [0, 0, -9] as V3, objective: true, village: { ...newVillage('normal', 3).village, sites: {}, next: 9e3, wave: 1, known: ['crossbows', 'knights'], ...village } } : {}),
  };
  const blueprint = plan(scenario, puts, fasten, units, mortar);
  if (retie) { const [who, kind] = retie; blueprint.fastenings = blueprint.fastenings.flatMap(f => (!who.test(f.a) && !who.test(f.b) ? [f] : kind ? [{ ...f, kind }] : [])); }
  if (worn) blueprint.pieces = blueprint.pieces.map(p => (worn[p.id] ? { ...p, wear: worn[p.id] } : p));
  if (hurt) blueprint.units = blueprint.units.map(u => (hurt[u.id] ? { ...u, hp: hurt[u.id], wounds: [{ part: 'legL', how: 'cut' }, { part: 'armL', how: 'cut' }] } : u));
  if (trap) { blueprint.pieces = [...blueprint.pieces, ...trap.pieces]; blueprint.fastenings = [...blueprint.fastenings, ...trap.fastenings]; }
  if (skill) blueprint.units = blueprint.units.map(u => (skill[u.id] ? { ...u, career: skill[u.id] } : u));
  return { scenario, blueprint, options: { script: orders.map(([t, cmd]) => ({ tick: tickOf(t), cmd })) }, ...show };
}
const hit = (t: number, x: number, y: number, mass: number, z = 0, flight = 0.9): Impact => ({ t, from: [x, 2.5, 12], target: [x, y, z], mass, flight });
const engine = (type: EngineSpec['type'], x: number, z: number, o: Partial<EngineSpec> = {}): EngineSpec => ({ id: `${type}-1`, type, x, z, ...o });
/** A wall of stones n courses high, every second course shifted half a stone. */
const courses = (n: number, z: number, long = 7): Put[] => range(n, i => i as never).flatMap((_, j) => row('stone', j % 2 ? long - 1 : long, -0.46 * (long - 1) + (j % 2 ? 0.46 : 0), 0.92, z));
/** A platform 2.8 m up on four posts. */
const deck = (z = 0): Put[] => [['post', -1.05, z + 0.8], ['post', 1.05, z + 0.8], ['post', -1.05, z - 0.8], ['post', 1.05, z - 0.8], ['beam', 0, z + 0.8], ['beam', 0, z - 0.8], ...row('plank', 3, -0.92, 0.92, z, 90)];
/** Two storeys as they are dragged out in the yard: a floor of stone and a smaller one of wood on it. */
const castle = (): TrapPlan => {
  const sc = { ...BASE, terrain: [], budget: null, stoneSupply: 999 }; let bp: Blueprint = { ...BASE.starter, pieces: [], units: [], fastenings: [], rubble: [] };
  for (const [x, y, z, x1, z1, stone, yaw] of [[-3.5, 0, 0, 1.5, -5, true, 0], [-3.5, 2.84, 0, 1.5, -5, false, 180]] as const) {
    const wall = { ...WALL, storey: { ...STOREY, stone } }, at = (x: number, z: number): Spot => ({ x, y, z, yaw, roll: 0 }), kind = stone ? 'mortar' : 'rope';
    bp = place(ghosts({ tool: 'platform', yaw, roll: null, lift: 0, fastenWith: kind, wall }, at(x, z), at(x1, z1), bp, sc), sc, kind)(bp);
  }
  return { name: 'Castle', pieces: bp.pieces, fastenings: bp.fastenings };
};
/** Rock on both sides, so the only way on is through the middle. */
const pass = (half: number, front = 1.5, back = -3) => ({ terrain: shoulders(half, front, back, 1.5) });

/** One building nearly finished, with the people it needs standing by. */
const site = (kind: BuildingKind, hands: number): Omit<Make, 'key'> => ({ puts: [[kind, 0, 0]], units: Array.from({ length: hands }, (_, i): PutUnit => ['villager', -2.2 + i * 4.4, 1.8]), village: { sites: { [`${kind}-1`]: { done: 0.85, want: SITE[kind].hands } } }, end: 10, eye: [4.2, 3.2, 5.4], at: [0, 0.8, 0], near: [[3.4, 2.5, 4.2], [0, 0.8, 0], 8] });

/** An example trap and the raiders the Trap designer sends against it, at the same start. */
const tried = (id: string): Pick<Make, 'trap' | 'raid' | 'from' | 'wide'> => {
  const { plan, opponent } = EXAMPLES[id];
  return { trap: plan, raid: opponent === 'squad' ? [['footman', 3], ['footman', 5, 0.5]] : [[opponent === 'troll' ? 'troll' : 'footman', 1]], from: 4.5, wide: opponent === 'squad' ? 1 : 0.05 };
};

const make: Record<string, Make> = {
  // ---- wood and stone ----
  post: { puts: row('post', 7, -2.325, 0.775, 0), hits: [hit(1.5, 0, 1.4, 160)], end: 6, eye: [4.5, 2.8, 6.5], at: [0, 1.1, 0], key: { type: 'release', id: /^post-4/ }, stands: /^post-[^4]$/, falls: /^post-4$/ },
  beam: { puts: [...row('post', 2, -3.2, 2.1, 0), ['beam', -2.15, 0], ['post', 2, 0]], hits: [hit(1.5, -3.2, 1.4, 70), hit(1.5, 2, 1.4, 70)], end: 5, eye: [3.5, 3, 7.5], at: [-0.4, 1.2, 0], key: { type: 'release', id: /^post-3/ }, stands: /^(post-[12]|beam)/, falls: /^post-3/ },
  brace: { puts: [['post', -1.6, 0], ['brace', -1.6, -1.1, -90, 45], ['post', 1.6, 0]], hits: [hit(1.5, -1.6, 2, 110), hit(1.5, 1.6, 2, 110)], end: 5, eye: [-5, 2.8, 4.6], at: [0, 1, -0.4], key: { type: 'release', id: /^post-2/ }, stands: /^(post-1|brace)/, falls: /^post-2/ },
  plank: { puts: deck(), units: [['archer', -0.6, 0.2], ['archer', 0.6, 0.2]], raid: [['footman', 3]], from: 7, end: 9, eye: [6, 3.6, 6], at: [0, 1.8, 1], key: { type: 'hurt', id: /^footman/ }, stands: /^(post|beam|plank)/ },
  stone: { puts: [...row('post', 3, -3, 0.775, 0), ...[0, 1, 2, 3].flatMap(j => row('stone', j % 2 ? 2 : 3, j % 2 ? 1.54 : 1.08, 0.92, 0))], hits: [hit(1.5, -2.225, 1.2, 130), hit(1.5, 2, 1.2, 130)], end: 5, eye: [3.2, 2.8, 7], at: [0.5, 0.9, 0], key: { type: 'release', id: /^post-2/ }, stands: /^stone/, falls: /^post-2/ },
  block: { puts: [['block', -1.5, 0], ['block', -1.5, 0], ...row('stone', 2, 1.04, 0.92, 0), ['stone', 1.5, 0], ['stone', 1.5, 0]], hits: [hit(1.5, -1.5, 1, 200), hit(1.5, 1.5, 1, 200)], end: 5, eye: [2.2, 2.6, 5.6], at: [0, 0.7, 0], key: { type: 'fracture', id: /^stone/ }, stands: /^block/, falls: /^stone-4/ },
  wedge: { puts: [['arch', 0, 0]], mortar: true, hits: [hit(1.5, -0.6, 1.5, 240)], end: 6, eye: [2.8, 2.4, 5], at: [0, 0.9, 0], key: { type: 'shift', id: /^wedge/ }, falls: /^wedge-4/ },
  arch: { puts: [['arch', 0, 0], ['block', 0, 0]], hits: [{ t: 2, from: [0, 8, 0.01], target: [0, 2.6, 0], mass: 120, flight: 0.9 }], mortar: true, end: 6, eye: [3.5, 2.6, 5.5], at: [0, 1.2, 0], key: { type: 'impact' }, stands: /^wedge/ },
  merlon: { puts: [['plank', 0, 0], ['merlon', -0.85, 0.23]], hits: [hit(1.5, -0.85, 0.8, 42)], end: 5, eye: [3, 2, 4], at: [0, 0.7, 0], key: { type: 'impact' } },
  roof: { puts: [...shed(-1.7), ...shed(1.7, true)], hits: [[-1.7, 30, 6], [1.7, 30, 6], [-1.7, 140, 11], [1.7, 30, 6]].map(([x, mass, y], i) => ({ t: 1 + i * 1.3, from: [x, y, 0.6] as V3, target: [x, 2.6, 0.3] as V3, mass, flight: 0.9 })), end: 8, eye: [4.6, 4.4, 7], at: [0, 1.4, 0], key: { type: 'split', id: /^roof-1/ }, stands: /^roof-2/ },
  hoarding: { puts: [...[0, 1, 2, 3].flatMap(() => row('stone', 5, -1.84, 0.92, 0)), ...gallery(3, 2).map((p): Put => [p.kind, p.x, p.z + 0.31, p.yaw, 0, p.cut, { ...(p.span && { span: p.span }), ...(p.pegged && { pegged: true as const }) }]), ['rocks', 0, 0.85]], mortar: true, units: [['archer', -1, 0.6], ['archer', 1, 0.6], ['guard', 0, 0]], raid: [['footman', 4]], from: 7, end: 16, eye: [5.6, 4.6, 7], at: [0, 1.9, 0.6], key: { type: 'hurt', id: /^footman/ }, stands: /^(stone|plank|roof)/ },
  platform: { trap: castle(), units: [['archer', 2.6, -3], ['archer', 2.6, -4]], raid: [['footman', 3]], village: { stock: { wood: 0, stone: 0, food: 0 }, raid: [{ type: 'footman', x: -0.4, z: 14, hp: 3 }, { type: 'footman', x: 0.8, z: 15, hp: 3 }] }, orders: [[0.5, { type: 'move', ids: ['archer-1'], x: -1, y: 5.68, z: -0.8 }], [0.5, { type: 'move', ids: ['archer-2'], x: -1, y: 2.84, z: -1 }]], end: 18, eye: [8.5, 7.5, 6.5], at: [-1, 2.6, -2.5], key: { type: 'hurt', id: /^footman/ }, stands: /^(post|beam|plank|stairs)/ },
  timberWall: { puts: BUILDS.timberWall.parts, hits: [hit(1.5, 0.35, 1.6, 110)], end: 5, eye: [4, 2.6, 6], at: [0, 1.2, 0], key: { type: 'impact' }, stands: /^post/ },
  woodCrenels: { puts: BUILDS.woodCrenels.parts, hits: [hit(1.5, 0.85, 0.8, 70)], end: 5, eye: [2.8, 2, 4], at: [0, 0.7, 0], key: { type: 'impact' } },
  stoneCrenels: { puts: BUILDS.stoneCrenels.parts, hits: [hit(1.5, 0.55, 0.6, 120)], end: 5, eye: [2.4, 1.7, 3.4], at: [0, 0.5, 0], key: { type: 'impact' } },
  watchtower: { puts: BUILDS.watchtower.parts, units: [['archer', 0, 0]], hits: [hit(2, 0.7, 2.6, 220)], end: 6, eye: [4.2, 3.8, 5.8], at: [0, 1.7, 0], key: { type: 'impact' } },
  // ---- fastenings ----
  rope: { puts: [['post', -1.4, 0], ['post', 1.4, 0]], retie: [/^post-2/, null], hits: [hit(1.5, -1.4, 1.6, 40), hit(1.5, 1.4, 1.6, 40)], end: 5, eye: [2.6, 2.4, 5.6], at: [0, 1, 0], key: { type: 'shift', id: /^post-2/ }, stands: /^post-1/, falls: /^post-2/ },
  iron: { puts: [['post', -1.4, 0], ['post', 1.4, 0]], fasten: 'iron', retie: [/^post-2/, 'rope'], hits: [hit(1.5, -1.4, 1.6, 70), hit(1.5, 1.4, 1.6, 70)], end: 5, eye: [2.6, 2.4, 5.6], at: [0, 1, 0], key: { type: 'release', id: /^post-2/ }, stands: /^post-1/, falls: /^post-2/ },
  mortar: { puts: [-2, 2].flatMap(x => [0, 1, 2, 3].flatMap(j => row('stone', j % 2 ? 2 : 3, x - (j % 2 ? 0.46 : 0.92), 0.92, 0))), mortar: true, retie: [/^stone-1[1-9]|stone-20/, null], hits: [hit(1.5, -2, 1.2, 240), hit(1.5, 2, 1.2, 240)], end: 5, eye: [2.8, 2.9, 7.6], at: [0.3, 0.8, 0], key: { type: 'shift', id: /^stone-(1[1-9]|20)/ }, stands: /^stone-([1-6]|8|9|10)$/, falls: /^stone-19/ },
  // ---- gates ----
  gate: { puts: [...row('post', 2, -2.325, 0.775, 0), ...row('post', 2, 1.55, 0.775, 0), ['gate', 0, 0]], raid: [['footman', 3]], from: 6, yard: pass(2.7), orders: [[0.5, { type: 'gate', id: null, open: true }], [2, { type: 'gate', id: null, open: false }]], end: 9, eye: [5, 3.4, 7], at: [0, 1.2, 0], key: { type: 'gate', words: /closing/ } },
  bridge: { puts: [['bridge', 0, 1.4]], raid: [['footman', 5]], from: 6.5, yard: { moats: [{ x0: -10, x1: 10, z0: 0, z1: 2.6 }] }, orders: [[0.2, { type: 'gate', id: null, open: true }], [5.2, { type: 'gate', id: null, open: false }]], end: 11, eye: [6, 4, 6.5], at: [0, 0.6, 1.3], key: { type: 'splash' } },
  steps: { puts: [...row('block', 5, -1.41 * 2, 1.41, 0), ...row('block', 5, -1.41 * 2, 1.41, 0), ['steps', 0, -0.95]], units: [['archer', 0.6, -3.6], ['archer', -0.6, -3.6]], village: { stock: { wood: 0, stone: 0, food: 0 }, raid: [{ type: 'footman', x: -0.4, z: 11, hp: 3 }, { type: 'footman', x: 0.8, z: 12, hp: 3 }] }, orders: [[0.5, { type: 'move', ids: ['archer-1', 'archer-2'], x: 0, y: 1.42, z: 0 }]], end: 10, eye: [4.2, 3.4, -5.6], at: [0, 1, -0.4], near: [[2.6, 2.8, -4], [0, 1.3, -0.6], 4], key: { type: 'hurt', id: /^footman/ }, stands: /^(block|steps)/ },
  stairs: { puts: [...deck(), ['stairs', 0, -2.45]], units: [['archer', 0.4, -5]], village: { stock: { wood: 0, stone: 0, food: 0 }, raid: [{ type: 'footman', x: -0.4, z: 12, hp: 3 }, { type: 'footman', x: 0.8, z: 13, hp: 3 }] }, orders: [[0.5, { type: 'move', ids: ['archer-1'], x: 0, y: 2.9, z: 0 }]], end: 11, eye: [5.4, 4, -5.6], at: [0, 1.6, -1], near: [[3.2, 3.4, -4.6], [0, 2, -1.4], 4], key: { type: 'hurt', id: /^footman/ }, stands: /^(post|beam|plank|stairs)/ },
  // ---- your engines ----
  ballista: { puts: [['ballista', 0, -2]], units: [['guard', 0, -3.2]], engines: [engine('catapult', 1, 12, { aim: 'bell' })], end: 16, eye: [3.2, 3.2, -7.5], at: [0.4, 1, 1.5], near: [[3, 1.8, 0.4], [0, 0.7, -2.4]], key: { type: 'hurt', id: /^catapult/ } },
  mangonel: { puts: [['mangonel', 0, -2]], units: [['guard', 0, -3.2]], engines: [engine('catapult', 1, 12, { aim: 'bell' })], end: 20, eye: [3.2, 3.6, -7.5], at: [0.4, 1.2, 1.5], near: [[3, 2, 0.6], [0, 0.7, -2.3]], key: { type: 'hurt', id: /^catapult/ } },
  volley: { puts: [['volley', 0, -3]], units: [['guard', 0, -4.7]], raid: [['footman', 9]], from: 13, wide: 1.6, end: 10, eye: [4.6, 3.6, -6.6], at: [0, 1, 3], near: [[-2.6, 2.6, -.4], [.1, 1.2, -3]], key: { type: 'hurt', id: /^footman/, words: /bolt/i } },
  rocks: { puts: [...row('post', 4, -1.1625, 0.775, 0.7), ...row('post', 2, -1.1, 2.2, -0.7), ['beam', 0, 0.7], ['beam', 0, -0.7], ...row('plank', 3, -0.92, 0.92, 0, 90), ['rocks', 0, 1]], units: [['guard', 0, -0.1]], raid: [['axeman', 3]], from: 5, yard: pass(1.4, 0.7), end: 10, eye: [4, 3.6, 6], at: [0, 1.6, 0.6], near: [[2.6, 3.8, 3.8], [0, 2.9, 0.5]], key: { type: 'hurt', id: /^axeman/, words: /rock/i } },
  // ---- traps ----
  caltrops: { puts: [['caltrops', -0.8, 0.5], ['caltrops', 0.8, 0.5]], raid: [['footman', 3]], from: 5, end: 7, eye: [3.4, 2.4, 4.6], at: [0, 0.6, 0.6], near: [[1.6, 1.7, 3.2], [0, 0, 0.5]], key: { type: 'trap', words: /pricked/ } },
  moat: { puts: [['moat', -2, 0], ['moat', 0, 0], ['moat', 2, 0]], raid: [['footman', 5]], from: 5.5, wide: 1.6, yard: pass(1.6), end: 19, eye: [2.6, 5, 6.4], at: [0, 0, 0.9], near: [[1.4, 2.7, 3.4], [0, -0.2, 0.2]], key: { type: 'breach', id: /^moat/, words: /filled up/ } },
  pit: { puts: [['pit', 0, 0.5]], raid: [['footman', 3]], from: 5, wide: 0.4, yard: pass(0.75), end: 7, eye: [0.9, 4.6, 5.2], at: [0, 0.3, 0.9], near: [[0.6, 3.4, 3.4], [0, 0, 0.5]], key: { type: 'trap', words: /swallowed/ } },
  snare: { puts: [['snare', 0, 1]], units: [['archer', 0, -4]], raid: [['footman', 1]], from: 5, wide: 0.1, end: 9, eye: [3, 2.2, 4.6], at: [0, 0.8, 0.6], near: [[1.3, 1.3, 3.1], [0, 0.35, 1]], key: { type: 'trap', words: /caught/ } },
  oil: { puts: [['oil', 0, 1]], units: [['archer', 0, -4.5]], raid: [['footman', 4], ['footman', 2, 2]], from: 5, orders: [[0.1, { type: 'fire', on: true }]], end: 10, eye: [4.2, 3, 5], at: [0, 0.6, 0.6], near: [[1.8, 2, 3.8], [0, 0, 1]], key: { type: 'trap', words: /alight/ } },
  logroll: { puts: [['logroll', 0, -1.5]], raid: [['footman', 4]], from: 5, end: 6, eye: [5.4, 3.2, 3.2], at: [0, 0.6, 0.6], near: [[3.8, 2.2, 1.8], [0, 0.4, -0.8]], key: { type: 'down', id: /^footman/ } },
  // ---- the Trap designer: the example trap of each page, against whoever it was made for ----
  trip: { ...tried('trip'), end: 8, eye: [5.4, 3.2, 5.4], at: [0, 1.2, -0.6], key: { type: 'down', id: /^footman/ } },
  plate: { ...tried('plate'), end: 7, eye: [5.2, 3.4, 5.6], at: [0, 1.5, 0.6], key: { type: 'hurt', id: /^footman/ } },
  lever: { ...tried('lever'), units: [['guard', 1.3, -3.9]], orders: [[0.2, { type: 'lever', id: 'plank-2' }]], end: 9, eye: [5.6, 3.6, -5.6], at: [0.3, 1.2, -0.6], key: { type: 'trap', words: /pulled/ } },
  contact: { ...tried('contact'), end: 9, eye: [-5.2, 3.8, 4.8], at: [-0.4, 0.6, -1], key: { type: 'hurt', id: /^footman/ } },
  signal: { ...tried('signal'), end: 8, eye: [5.6, 3.6, 5.6], at: [0.4, 1.1, -0.4], key: { type: 'trap', words: /rang/ } },
  bow: { ...tried('bow'), end: 7, eye: [3.8, 2.8, 4.8], at: [-0.6, 0.7, -0.8], near: [[1.7, 1.4, -2.4], [0, 0.55, -4]], key: { type: 'hurt', id: /^footman/ } },
  slide: { ...tried('slide'), end: 9, eye: [4.8, 3, 4], at: [-0.5, 1, -0.6], key: { type: 'fall', id: /^footman/ } },
  cart: { ...tried('cart'), end: 9, eye: [3.4, 3.2, 6], at: [-1.4, 0.9, 0.2], near: [[-1.6, 2.8, 3.4], [-3.8, 1.5, 0]], key: { type: 'fall', id: /^footman/ } },
  pitch: { ...tried('pitch'), end: 13, eye: [5, 3.6, 5.6], at: [-0.8, 0.5, 0.2], near: [[2.2, 1.7, 2.6], [0.7, 0.5, -0.1]], key: { type: 'trap', words: /alight/ } },
  water: { ...tried('water'), raid: [['footman', 3]], units: [['mason', 2.9, -5.6], ['guard', -0.7, -6.4], ['guard', 0.7, -6.4]], orders: [[7.1, { type: 'lever', id: 'plank-7' }]], end: 15, eye: [5.6, 4.4, -7], at: [0, 0.8, -1.4], near: [[0.6, 1.8, -5.8], [-1.2, 0.8, -2.6]], key: { type: 'doused', id: /^post/ } },
  smokePot: { ...tried('smokePot'), end: 11, eye: [6.4, 4.2, 6.4], at: [1.2, 1.1, 0], near: [[4.8, 2.2, 3.4], [2.6, 0.9, 0]], key: { type: 'smoulder', words: /smoke/ } },
  brazier: { ...tried('brazier'), end: 13, eye: [5.8, 4, 6.4], at: [0.7, 1.4, 0], near: [[2.6, 3.4, 3.6], [1.3, 2.5, 0.4]], key: { type: 'trap', words: /alight/ } },
  powderKeg: { ...tried('powderKeg'), end: 9, eye: [5.4, 3.8, 6], at: [-0.4, 0.8, 0], near: [[3.4, 1.6, 2], [1.1, 0.4, -0.5]], key: { type: 'blast' } },
  alarm: { ...tried('alarm'), end: 9, eye: [6, 3.6, 6.4], at: [0.8, 1, 0], near: [[4.4, 1.6, 3.8], [3, 0.75, 1.5]], key: { type: 'trap', words: /rang/ } },
  wire: { ...tried('wire'), end: 8, eye: [5.2, 3.4, 5.4], at: [0, 1.4, 0], key: { type: 'down', id: /^footman/ } },
  chain: { ...tried('chain'), end: 8, eye: [4.6, 3, 5.6], at: [0, 1.9, 0], near: [[2.6, 3.2, 3.4], [0, 3.3, 0]], key: { type: 'down', id: /^footman/ } },
  pulley: { ...tried('pulley'), end: 8, eye: [5.6, 3.2, 6], at: [0.8, 2, 0], near: [[4.8, 3, 5.4], [1.1, 2.4, 0]], key: { type: 'down', id: /^footman/ } },
  tackle: { ...tried('tackle'), end: 9, eye: [2.6, 3.4, 8.6], at: [-0.8, 2.4, 0], near: [[-0.4, 2.8, 7], [-1.1, 2.6, 0]], key: { type: 'release', words: /./ } },
  hinge: { ...tried('hinge'), end: 8, eye: [4.6, 2.8, 5], at: [-0.6, 1.1, 0], key: { type: 'fall', id: /^footman/ } },
  ring: { ...tried('ring'), end: 8, eye: [5.4, 3.6, 4.6], at: [0, 1.4, -1.6], near: [[1, 4.6, -5.7], [0, 2.25, -2.9]], key: { type: 'down', id: /^footman/ } },
  sand: { ...tried('sand'), end: 8, eye: [4.4, 2.8, 5.2], at: [0, 1.2, 0], near: [[2.2, 1.3, 2.8], [0, 0.4, 0]], key: { type: 'trap', id: /^sand/, words: /landed in/ } },
  spikes: { ...tried('spikes'), end: 8, eye: [4.6, 2, 5.4], at: [0, 1.6, 0.4], near: [[1.6, 1.7, 3], [0.3, 2.7, 0.5]], key: { type: 'down', id: /^footman/ } },
  bear: { ...tried('bear'), end: 16, eye: [5.6, 4.4, 6.4], at: [0, 0.8, 0], near: [[2.8, 3, -3.4], [0, 0.6, -1]], key: { type: 'hurt', id: /^footman/ } },
  dog: { trap: EXAMPLES.dog.plan, raid: [['troll', 1]], from: 6, wide: .2, end: 24, eye: [5.6, 4.2, 6.6], at: [0, .8, .6], near: [[2.7, 2.9, -2.6], [0, .4, -2]], key: { type: 'hurt', id: /^troll/, words: /dog/i } },
  // ---- your people ----
  longbow: { units: [['longbow', -1.2, -5], ['longbow', 0, -5], ['longbow', 1.2, -5]], raid: [['footman', 10]], from: 16, wide: 2, end: 14, eye: [21, 8, -7], at: [0, 2, 3.5], near: [[3.6, 1.7, -2.6], [0, 1.35, -5], 2], key: { type: 'hurt', id: /^footman/ } },
  archer: { puts: deck(), units: [['archer', 0, 0.3]], raid: [['footman', 2]], from: 8, end: 9, eye: [4.5, 4.2, -5.5], at: [0, 2, 2], near: [[2.2, 4.2, 3], [0, 3.4, 0.3]], key: { type: 'hurt', id: /^footman/ } },
  guard: { puts: [...row('post', 2, -1.9, 0.775, 0), ...row('post', 2, 1.125, 0.775, 0)], units: [['guard', 0, -0.6]], raid: [['footman', 2]], from: 5, yard: pass(2.3), end: 11, eye: [3.4, 2.8, 4.6], at: [0, 0.9, 0], near: [[1.7, 1.6, 2.4], [0, 0.95, -0.6]], key: { type: 'down', id: /^footman/ } },
  mason: { puts: row('post', 5, -1.55, 0.775, 0), worn: { 'post-3': 0.6 }, units: [['mason', 0.8, -2.4]], end: 12, eye: [3.4, 2.6, -4.4], at: [0, 1, 0], near: [[1.9, 1.6, -3.6], [0.2, 0.9, -0.6], 1.5], key: { type: 'repair' } },
  // ---- the village ----
  farm: { ...site('farm', 2), key: { type: 'raised', id: /^farm/ } },
  lumber: { ...site('lumber', 2), key: { type: 'raised', id: /^lumber/ } },
  quarry: { ...site('quarry', 2), key: { type: 'raised', id: /^quarry/ } },
  house: { ...site('house', 1), village: { sites: { 'house-1': { done: 0.85, want: 0 } }, grow: 1 }, key: { type: 'born' } },
  pile: { puts: [['pile', 1.9, 0.4], ['lumber', -1.9, -0.4]], units: [['villager', -2.6, 1.6], ['villager', -1.4, 1.4]], village: { stock: { wood: 120, stone: 60, food: 40 }, sites: { 'pile-1': { done: 1, want: 0 }, 'lumber-1': { done: 1, want: 2, waiting: 16 } } }, end: 10, eye: [4.6, 3.6, 6], at: [0.2, 0.6, 0.2], near: [[3.6, 2.2, 3.8], [1.2, 0.5, 0.6], 4], key: { type: 'delivered' } },
  barracks: { puts: [['barracks', 0, -0.6]], units: [['villager', -2.4, 2.4]], village: { stock: { wood: 0, stone: 0, food: 0 }, sites: { 'barracks-1': { done: 1, want: 0, queue: ['archer'], left: 3, flag: [1.8, 0, 3.4] } } }, end: 12, eye: [5, 4, 7.4], at: [0, 0.8, 0.8], near: [[3.2, 2.4, 5.4], [0.6, 0.8, 1.6], 6.5], key: { type: 'built', id: /^archer/ } },
  store: { ...site('store', 1), key: { type: 'raised', id: /^store/ } },
  study: { ...site('study', 2), village: { sites: { 'study-1': { done: 0.9, want: 2 } }, study: { id: 'masonry', left: 1.5 } }, key: { type: 'learnt' } },
  healer: { ...site('healer', 1), village: { sites: { 'healer-1': { done: 1, want: 1 } } }, units: [['villager', -2, 1.2], ['guard', 2, 1.6]], hurt: { 'guard-1': 3.75 }, key: { type: 'repair', id: /^guard/ } },
  villager: { puts: [['farm', -2.4, -1], ['lumber', 2.4, -1], ['house', 0, -4]], village: { sites: { 'farm-1': { done: 1, want: 2 }, 'lumber-1': { done: 1, want: 2 }, 'house-1': { done: 1, want: 0 } }, stock: { wood: 0, stone: 0, food: 0 }, raid: [{ type: 'footman', x: 0.4, z: 16, hp: 2 }] }, units: [['villager', -2, 1.2], ['villager', -3, 1.4], ['villager', 2, 1.2], ['villager', 3, 1.2], ['guard', 0, 1.5]], end: 16, eye: [5.5, 4.4, 8], at: [0, 0.6, -0.6], near: [[0.6, 2.1, 5.2], [-2.1, 0.9, 0.2], 3.5], key: { type: 'hide' } },
  crossbow: { units: [['crossbow', -0.6, -4.5], ['crossbow', 0.6, -4.5]], raid: [['shield', 2]], from: 8, wide: 0.8, end: 12, eye: [3, 2.4, -6.4], at: [-0.1, 0.9, 1.2], near: [[2, 1.6, -2.4], [0, 0.95, -4.5]], key: { type: 'hurt', id: /^shield/, words: /crossbow bolt/i } },
  knight: { puts: [...row('post', 2, -1.9, 0.775, 0), ...row('post', 2, 1.125, 0.775, 0)], units: [['knight', 0, -0.6]], raid: [['footman', 2]], from: 5, yard: pass(2.3), end: 13, eye: [3.4, 2.8, 4.6], at: [0, 0.9, 0], near: [[1.7, 1.6, 2.4], [0, 0.95, -0.6]], key: { type: 'down', id: /^footman/ } },
  // ---- raiders ----
  imp: { puts: row('post', 5, -1.55, .775, 0), raid: [['imp', 3]], from: 5, yard: pass(2), end: 14, eye: [4, 3, 5.6], at: [0, 1, .4], near: [[.9, 1.46, .88], [-.46, .65, 4.24], .63], key: { type: 'split', id: /^post/ } },
  hellhound: { units: [['mason', 0, 0]], raid: [['hellhound', 1]], from: 5, wide: .1, end: 8, eye: [5.6, 2.4, 3], at: [0, .7, 2.4], near: [[2.2, 1.18, 3.4], [0, .58, 5.4], .15], key: { type: 'climb', id: /^hellhound/ } },
  cinderborn: { units: [['archer', -1, 0], ['archer', 1, 0], ['archer', 0, 0]], orders: [[0, { type: 'holdFire', on: true }]], raid: [['cinderborn', 1]], from: 6, wide: .1, end: 7, eye: [6.3, 3.6, 4.2], at: [0, 1, 1.9], near: [[1.1, 1.08, 3.9], [0, .64, 6.3], .15], key: { type: 'blast' } },
  chainFiend: { units: [['archer', 0, 0]], raid: [['chainFiend', 1]], from: 6, wide: .1, end: 9, eye: [7.2, 3.4, 4], at: [0, 1, 3], near: [[2.2, 1.9, 2.6], [0, 1.28, 6.45], .28], key: { type: 'infernal', words: /hook/i } },
  gargoyle: { puts: deck(), units: [['archer', 0, 0]], raid: [['gargoyle', 1]], from: 7, wide: .1, end: 9, eye: [7.8, 6, 6.4], at: [0, 3.8, 2.4], near: [[2.2, 1.95, 3.9], [0, 1.12, 7.45], .15], key: { type: 'down', id: /^archer/ } },
  succubus: { units: [['guard', 0, 0]], raid: [['succubus', 1]], from: 7, wide: .1, end: 9, eye: [7.9, 3.6, 5], at: [0, 1, 3.5], near: [[1.8, 1.6, 3.9], [0, 1, 7], .4], key: { type: 'infernal', words: /salute/i } },
  hellsmith: { puts: row('post', 5, -1.55, .775, 0), raid: [['hellsmith', 1]], from: 5, wide: .1, yard: pass(2), end: 14, eye: [4, 3, 5.6], at: [0, 1, .8], near: [[1.35, 2, 1], [0, 1.08, 5], .2], key: { type: 'split', id: /^post/ } },
  infernalGolem: { puts: deck(), units: [['archer', 0, 0]], raid: [['infernalGolem', 1]], from: 9, wide: .1, end: 13, eye: [10.5, 6, 6], at: [0, 3.5, 4.6], near: [[7, 5.9, .4], [0, 3.48, 9.45], .5], key: { type: 'infernal', words: /flew/i } },
  soulReaper: { units: [['mason', 0, 0]], raid: [['soulReaper', 1], ['imp', 2]], from: 5, wide: .8, end: 14, eye: [5.8, 3.2, 4.2], at: [0, 1.2, 1.5], near: [[.95, 2.08, .38], [-.8, 1.36, 5.35], .18], key: { type: 'infernal', words: /lantern/i } },
  pitLord: { units: [['guard', 0, 0]], raid: [['pitLord', 1]], from: 5, wide: .1, end: 10, eye: [6, 4, 4.5], at: [0, 1.3, 1.8], near: [[3.8, 3.08, -.95], [0, 2, 5.4], .2], key: { type: 'infernal', words: /seal/i } },
  zombie: { puts: row('post', 9, -3.1, .775, 0), raid: [['zombie', 10]], from: 6, wide: 2, end: 12, eye: [6.3, 3.8, 4.6], at: [0, 1.9, 1.2], near: [[5.45, 2.95, 3.2], [0, 1.9, 1], 4.52], key: { type: 'climb', id: /^zombie/ }, stands: /^post/ },
  orc: { puts: row('post', 5, -1.55, .775, 0), raid: [['orc', 2], ['footman', 1, .75]], from: 5, yard: pass(2), end: 14, eye: [4, 3, 5.6], at: [0, 1, .4], near: [[.9, 1.46, .88], [-.46, .99, 4.24], .63], key: { type: 'split', id: /^post/ } },
  warg: { puts: courses(2, 0), raid: [['warg', 1]], from: 7, wide: .25, end: 6, eye: [5, 2.2, 2.4], at: [0, 1.05, .35], near: [[2.65, 1.84, -1.55], [0, 1.9, 0], 1.92], key: { type: 'climb', id: /^warg/ }, stands: /^stone/ },
  zombear: { puts: courses(6, 0), units: [['mason', 0, -3.4]], raid: [['zombear', 1]], from: 7, wide: .25, yard: pass(3.35), end: 9, eye: [6.2, 3.4, 4.2], at: [0, 1.5, 0], near: [[3.2, 2.5, 3], [0, 1.9, .5], 2.6], key: { type: 'climb', id: /^zombear/ }, stands: /^stone/ },
  golem: { puts: [...row('post', 7, -2.325, .775, 0), ...row('post', 7, -2.325, .775, -1.2)], units: [['guard', -.8, -2.6], ['guard', .8, -2.6]], raid: [['golem', 1]], from: 4, yard: pass(3), end: 16, eye: [2.3, 5, -7.6], at: [0, 1.9, 1], near: [[.4, 3.5, -1], [0, 2.6, 5], 3], key: { type: 'split', id: /^post/ } },
  dornak: { puts: row('post', 9, -3.1, .775, 0), units: [['guard', -.9, -6.5], ['guard', .9, -6.5]], raid: [['dornak', 1]], from: 8, yard: { ...pass(3.6), bell: [0, 0, -9], objective: true }, end: 36, eye: [13, 6, 10], at: [0, 1.5, 5.2], near: [[2.5, 2.4, 1.2], [-.6, 1.8, 6.2], 2.2], key: { type: 'kneel', id: /^dornak/ } },
  troll: { puts: row('post', 5, -1.55, .775, 0), raid: [['troll', 1]], from: 4, yard: pass(2), end: 12, eye: [7.6, 5, 7.4], at: [0, 1.4, 1.9], near: [[1.35, 2.9, .6], [-.63, 1.82, 4.17], .4], key: { type: 'split', id: /^post/ } },
  torch: { puts: [['farm', -2.4, 0], ['house', 1.4, -1]], village: { sites: { 'farm-1': { done: 1, want: 0 }, 'house-1': { done: 1, want: 0 } }, stock: { wood: 0, stone: 0, food: 0 }, raid: [{ type: 'torch', x: 0.6, z: 7, hp: 2 }] }, end: 16, eye: [5, 3.8, 6.5], at: [-0.2, 0.8, 0], near: [[1.8, 1.6, 7.4], [0.4, 0.9, 5], 1.2], key: { type: 'ignite' } },
  footman: { puts: [...row('post', 3, -3.1, 0.775, 0), ...row('post', 3, 1.55, 0.775, 0)], raid: [['footman', 4]], from: 5, yard: { ...pass(3.5), bell: [0, 0, -5], objective: true }, end: 12, eye: [4.6, 4, 7], at: [0, 0.9, -1], near: [[0.6, 1.5, 0.2], [-0.2, 0.9, 3.9], 1], key: { type: 'captured' } },
  axeman: { puts: row('post', 5, -1.55, 0.775, 0), raid: [['axeman', 2]], from: 4, yard: pass(2), end: 13, eye: [3.8, 2.8, 5], at: [0, 1, 0.4], near: [[1.6, 2, 3.6], [0.1, 1, 0.7], 4], key: { type: 'split', id: /^post/ } },
  shield: { units: [['archer', -0.7, -4.5], ['archer', 0.7, -4.5]], raid: [['shield', 8], ['axeman', 1]], from: 11, wide: 1.6, end: 14, eye: [4.6, 3.4, -4.6], at: [-0.2, 0.9, 5], near: [[2.8, 2.6, 2.2], [0, 1, 7.4], 7], key: { type: 'spawn', id: /^shield/ }, catches: /^shield-/ },
  ladderman: { puts: courses(4, 0), raid: [['ladder', 2], ['footman', 2]], from: 5, yard: pass(3.3), end: 12, eye: [5, 3.6, 6], at: [0, 1.4, 0.4], near: [[3.8, 2, 3.4], [-0.9, 1, 4.4], 1.2], key: { type: 'climb' } },
  bowman: { puts: deck(), units: [['archer', 0, 0]], raid: [['bowman', 2]], from: 8, end: 12, eye: [-2.4, 3, 14], at: [-0.2, 1.7, 3], near: [[-2, 1.5, 5.6], [-0.65, 0.95, 8.5], 2], key: { type: 'hurt', id: /^archer/ } },
  orcbow: { puts: deck(), units: [['archer', 0, 0]], raid: [['orcbow', 2]], from: 8, end: 12, eye: [-2.4, 3, 14], at: [-0.2, 1.7, 3], near: [[-2, 1.5, 5.6], [-0.65, 0.95, 8.5], 2], key: { type: 'hurt', id: /^archer/ } },
  blackKnight: { puts: [...row('post', 2, -1.9, 0.775, 0), ...row('post', 2, 1.125, 0.775, 0)], units: [['knight', 0, -0.6]], raid: [['blackKnight', 1]], from: 5, yard: pass(2.3), end: 14, eye: [3.4, 2.8, 4.6], at: [0, 0.9, 0], near: [[1.7, 1.6, 2.4], [0, 0.95, -0.6]], key: { type: 'down', id: /^(blackKnight|knight)/ } },
  captain: { units: [['crossbow', -2, -4.4], ['crossbow', -0.7, -4.8], ['crossbow', 0.7, -4.8], ['crossbow', 2, -4.4]], raid: [['captain', 1], ['footman', 4, 1]], from: 8, orders: [[0.1, { type: 'target', id: 'captain-1' }]], end: 10, eye: [3.6, 3.4, -6.6], at: [-0.1, 0.8, 1.2], near: [[-3.6, 1.6, 3.2], [-1.1, 1, 5.4], 2], key: { type: 'down', id: /^captain/ } },
  crew: { units: [['archer', -1, -4], ['archer', 1, -4]], engines: [engine('catapult', 0, 8, { aim: 'bell' })], end: 14, eye: [4.6, 2.8, 11.5], at: [0, 1, 7], key: { type: 'manned', words: /idle/ } },
  // ---- reinforcements ----
  pikeman: { puts: [...row('post', 2, -1.9, 0.775, 0), ...row('post', 2, 1.125, 0.775, 0)], units: [['pikeman', -.45, -.3], ['pikeman', .45, -.3], ['pikeman', 0, -1.4]], raid: [['footman', 3], ['warg', 2, 1]], from: 7, yard: pass(2.3), end: 13, eye: [3.6, 2.6, 4.6], at: [0, 0.9, 0.6], near: [[2.4, 1.6, 2.6], [0, 1, 0]], key: { type: 'down', id: /^(footman|warg)/ } },
  griffinKnight: { units: [['griffinKnight', 0, -6]], raid: [['footman', 5]], from: 9, end: 14, eye: [6.4, 4, 5.4], at: [0, 1, 1.6], near: [[2.8, 1.8, -3], [0, 1.3, -6]], key: { type: 'slam', id: /^griffin/ } },
  vanguard: { units: [['vanguard', -1.6, -5], ['vanguard', 1.6, -5]], raid: [['troll', 1]], from: 9, end: 16, eye: [9.6, 4, -5.4], at: [-.4, 1.5, 1.5], near: [[-.5, 1.25, -2.9], [-1.6, .74, -5]], key: { type: 'latch', id: /^vanguard/ } },
  demolitionist: { units: [['demolitionist', 0, -5]], raid: [['footman', 4]], engines: [engine('catapult', 0, 6)], from: 9, orders: [[.6, { type: 'blast', ids: ['demolitionist-1'], id: 'catapult-1' }]], end: 9, eye: [7.4, 3.8, -2], at: [0, 1.2, 2.6], near: [[1.7, 1.2, -3.4], [0, .7, -5]], key: { type: 'blast', id: /^demolitionist/ } },
  griffin: { units: [['griffinKnight', 0, -6]], raid: [['footman', 3]], from: 9, end: 12, eye: [-6, 3.6, -6], at: [0, 1.4, 0], near: [[-2.6, 1.6, -3.4], [0, 1.1, -6]], key: { type: 'slam', id: /^griffin/ } },
  sapper: { puts: courses(4, 0), raid: [['sapper', 1]], from: 7, wide: .3, yard: pass(3.3), end: 46, eye: [5.6, 3.8, 7.6], at: [0, .7, 2.6], near: [[2.4, 1.5, 7.4], [0, .7, 5]], key: { type: 'mine', id: /^sapper/ } },
  stealthGrappler: { puts: courses(4, 0), units: [['guard', 0, -4]], raid: [['stealthGrappler', 1]], from: 8, wide: .3, yard: pass(3.3), end: 30, eye: [5.4, 3.6, 5.6], at: [0, 1.4, 1], near: [[2, 1.2, 9.6], [0, .4, 8]], key: { type: 'climb', id: /^stealthGrappler/ } },
  mountedArcher: { units: [['guard', -1, -5], ['guard', 1, -5]], raid: [['mountedArcher', 1]], from: 11, wide: .5, end: 16, eye: [6.5, 4.6, -7], at: [0, 1, 5], near: [[3.6, 1.7, 9.6], [0, 1.3, 11.6]], key: { type: 'hurt', id: /^guard/ } },
  bayHorse: { units: [['archer', -1, -5], ['archer', 0, -5.6], ['archer', 1, -5]], raid: [['mountedArcher', 1]], from: 10, wide: .5, end: 16, eye: [-6, 3.6, 3], at: [0, 1, 7], near: [[-3.4, 1.7, 8.8], [0, 1.1, 10.8]], key: { type: 'spawn', id: /^mountedArcher/ } },
  batSwarm: { puts: deck(), units: [['archer', -.6, 0], ['archer', .6, 0]], raid: [['batSwarm', 1], ['footman', 2]], from: 9, wide: .8, end: 14, eye: [4.2, 4.6, 4.8], at: [0, 3, 0.6], near: [[2.4, 3.6, 3], [0, 3.6, 0], 4], key: { type: 'spawn', id: /^batSwarm/ } },
  powderGoblin: { units: [['guard', -.5, -1], ['guard', .5, -1], ['guard', 0, -1.8]], raid: [['powderGoblin', 1]], from: 9, wide: .2, end: 9, eye: [4.4, 2.6, 3.4], at: [0, 0.8, 0.4], near: [[1.6, 1, 8], [0, .6, 9.4]], key: { type: 'blast' } },
  siegeGiant: { puts: courses(4, -3), hits: [{ t: .1, from: [1.6, 2.5, 7], target: [1.6, .4, 6], mass: 180, flight: .5 }], raid: [['siegeGiant', 1]], from: 9, wide: .3, end: 22, eye: [13, 5.8, 9], at: [0, 1.4, 5.6], near: [[2.6, 2.4, 4.4], [0, 1.9, 9.4]], key: { type: 'fired', id: /^siegeGiant/ } },
  necromancer: { units: [['guard', -.6, -1], ['guard', .6, -1], ['guard', 0, -1.6]], raid: [['footman', 3], ['necromancer', 1, 6]], from: 8, wide: .8, end: 24, eye: [4.6, 2.8, 5.6], at: [0, 0.9, 1], near: [[-2, 1.5, 3.6], [0, 1.1, 6.1], 7.8], key: { type: 'smoulder', id: /^necromancer/ } },
  harpy: { units: [['guard', 0, -1]], raid: [['harpy', 1]], from: 9, wide: .3, end: 16, eye: [5, 3.4, 6.4], at: [0, 2, 1], near: [[3.6, 2.6, 5.4], [.2, 3, 2], 3.3], key: { type: 'climb', id: /^harpy/ } },
  wyvern: { puts: [['ballista', 0, -3]], units: [['guard', 0, -4.4]], raid: [['wyvern', 1]], from: 10, wide: .3, end: 18, eye: [6.4, 4, 3.4], at: [0, 1.4, -1.6], near: [[4.4, 2.6, -3.4], [0, 1.5, .2], 2.5], key: { type: 'slam', id: /^wyvern/ } },
  reliefCavalry: { units: [['guard', 0, -5]], raid: [['footman', 8]], from: 8, wide: 2.4, orders: [[.5, { type: 'summon', who: 'horn' }]], yard: { calls: { horn: 1 } }, end: 16, eye: [-7, 4.6, 0], at: [0, 1, 4.6], near: [[-4.6, 2, 2.6], [-1, 1.2, 4.4], 4], key: { type: 'down', id: /^footman/ } },
  warhorse: { units: [['guard', 0, -5]], raid: [['footman', 5]], from: 8, wide: 1.6, orders: [[.5, { type: 'summon', who: 'horn' }]], yard: { calls: { horn: 1 } }, end: 14, eye: [6, 3, 1], at: [0, 1, 4.6], near: [[4.6, 1.8, 3], [0, 1.1, 5], 4], key: { type: 'order', id: /^bell/ } },
  giantEagle: { units: [['guard', 0, -5]], engines: [engine('catapult', 0, 8, { aim: 'bell' })], orders: [[1, { type: 'summon', who: 'eagle' }]], yard: { calls: { eagle: 1 } }, end: 18, eye: [5.4, 4, 13], at: [0, 1.6, 6.4], near: [[4, 5, 0], [1, 6.4, -4], 1.5], key: { type: 'down', id: /^crew/ } },
  // ---- raider engines ----
  catapult: { puts: row('post', 7, -2.325, 0.775, -3), engines: [engine('catapult', 0, 8, { shots: [{ t: 4, target: [0, 1.2, -3], mass: 140, flight: 1.7 }, { t: 12, target: [-1.5, 1.2, -3], mass: 140, flight: 1.7 }] })], end: 15, eye: [2.8, 4.4, 14.5], at: [0, 0.8, 2], near: [[3.2, 2.2, 5], [0, 0.8, 8]], key: { type: 'release', id: /^post/ } },
  trebuchet: { puts: courses(4, -3), engines: [engine('trebuchet', 0, 9, { shots: [{ t: 5, target: [0, 1.2, -3], mass: 340, flight: 2.4 }] })], end: 10, eye: [3.6, 5.4, 17], at: [0, 1.4, 3], near: [[4.6, 3, 4.6], [0, 1.8, 9]], key: { type: 'fracture' } },
  raidVolley: { puts: [], units: [['archer', -1.6, -3], ['archer', -.5, -3.4], ['guard', .5, -2.8], ['archer', 1.5, -3.3]], engines: [engine('volley', 0, 9)], end: 14, eye: [4.6, 3.2, 13.4], at: [0, 1, 3.4], near: [[2.9, 1.9, 5.2], [0, 1.1, 8.9], .5], key: { type: 'hurt', words: /bolt/i } },
  bolt: { puts: row('post', 7, -2.325, 0.775, -3), engines: [engine('ballista', 0, 8)], end: 14, eye: [2.6, 3, 12.5], at: [0, 0.9, 2], near: [[2.4, 1.7, 5.4], [0, 0.7, 8], 0.5], key: { type: 'split' } },
  ram: { puts: [...row('post', 2, -2.325, 0.775, 0), ...row('post', 2, 1.55, 0.775, 0), ['gate', 0, 0]], engines: [engine('ram', 0, 3.6)], yard: pass(2.7), end: 20, eye: [5.5, 3.4, 6], at: [0, 1, 1.4], key: { type: 'split', id: /^gate/ } },
  tower: { puts: courses(5, 0), engines: [engine('tower', 0, 5.5)], yard: pass(3.3), end: 16, eye: [9, 4.6, 6.5], at: [0, 2.2, 2.6], near: [[6, 3, 8.5], [0, 2.4, 5.5], 1], key: { type: 'docked' } },
  bastion: { puts: courses(7, 0), engines: [engine('bastion', 0, 9)], units: [['guard', -.6, -4], ['guard', .6, -4]], raid: [['orc', 3]], from: 14, yard: pass(3.6), end: 26, eye: [11.5, 5.6, 9.5], at: [0, 3, 4], near: [[10.5, 6.4, .6], [0, 3.9, 8.6], 1], key: { type: 'docked' } },
  ladder: { puts: courses(4, 0), units: [['guard', 0, -0.8]], raid: [['ladder', 2], ['footman', 2]], from: 5, yard: pass(3.3), end: 12, eye: [4.6, 5.6, 5], at: [0, 1.2, 0], near: [[3, 3, 4.2], [-0.6, 1.2, 1], 4.6], key: { type: 'ladder-down', words: /Pushed/ } },
  // ---- what you can tell them ----
  formations: { units: Array.from({ length: 8 }, (_, i): PutUnit => ['pikeman', -2.6 + (i % 4) * 1.7, -5 - Math.floor(i / 4) * 1.5]), village: { stock: { wood: 0, stone: 0, food: 0 }, raid: Array.from({ length: 5 }, (_, i) => ({ type: 'footman' as const, x: -1.6 + i * .8, z: 21 + (i % 2), hp: 2 })) }, orders: [[0.4, { type: 'move', ids: Array.from({ length: 8 }, (_, i) => `pikeman-${i + 1}`), x: 0, y: 0, z: 0, form: { shape: 'wall', yaw: 0 } }]], end: 15, eye: [6, 4, 5.4], at: [0, .8, -.6], near: [[3.4, 2.3, 3.2], [0, .9, -.4], 6], key: { type: 'down', id: /^footman/ } },
  promotions: { units: [['archer', -.9, -4], ['archer', .9, -4]], skill: { 'archer-1': { ...fresh(), xp: XP[6], picks: [1, 1, 1, 0, 0, 0] } }, village: { stock: { wood: 0, stone: 0, food: 0 }, raid: [{ type: 'footman', x: -.9, z: 14, hp: 3 }, { type: 'footman', x: .9, z: 14, hp: 3 }, { type: 'footman', x: 0, z: 17, hp: 3 }] }, end: 12, eye: [4, 3, -7.4], at: [0, 1, 1.5], near: [[2, 1.6, -1.8], [0, 1, -4]], key: { type: 'hurt', id: /^footman/ } },
  // ---- wounds and nerve ----
  wounds: { units: [['archer', -0.8, -4.5], ['archer', 0.8, -4.5]], raid: [['axeman', 2]], from: 8, end: 9, eye: [2.8, 2.4, -5.4], at: [-0.2, 0.9, 1.4], near: [[1.8, 1.5, -0.4], [-0.1, 0.95, 2.6], 3.2], key: { type: 'hurt', id: /^axeman/ } },
  tiring: { units: Array.from({ length: 6 }, (_, i): PutUnit => ['pikeman', (i % 3 - 1) * 1.1, -3 - Math.floor(i / 3) * 1.1]), raid: Array.from({ length: 40 }, (_, i): [RaiderType, number, number] => ['footman', 1, i * .7]), from: 6, yard: pass(3.3), orders: [[0.4, { type: 'move', ids: Array.from({ length: 6 }, (_, i) => `pikeman-${i + 1}`), x: 0, y: 0, z: -1.6, form: { shape: 'wall', yaw: 0 } }]], end: 37, eye: [5.6, 3.4, 4.6], at: [0, .8, -1], near: [[2.6, 1.7, 1.6], [0, 1, -1.4], 25], key: { type: 'down', id: /^pikeman/ } },
  morale: { puts: [['logroll', 0, 0]], units: [['archer', -2.4, -4], ['archer', -0.8, -4.6], ['archer', 0.8, -4.6], ['archer', 2.4, -4]], raid: [['footman', 11]], from: 6, end: 12, eye: [6, 3.6, -0.5], at: [0, 0.8, 1.8], near: [[4.4, 2.4, -.4], [0, 0.8, 2], 2.4], key: { type: 'retreat' } },
};
export const DEMOS = Object.fromEntries(Object.entries(make).map(([id, m]) => [id, demo(id, m)])) as Record<string, Demo>;
