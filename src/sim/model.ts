// Blueprint data model and the geometry the editor, validator and simulation share.
import { bodyShape, reserves, isInfernalKind, type InfernalKind } from './roster.ts';
import { animal, buildKind, canLift, trestles, cordIssue, gearIssue, hardwareCost, fittings, liquid, looseGear, ring, type Gear, type GearState } from './fittings.ts';
import type { Scar } from './wounds.ts';
import type { Village } from './village.ts';
import { add, dot, mul, pieceQ, rot, sub } from './math.ts';
import { spikeCost, spikeError } from './spikes.ts';

export type Kind =
  | 'post' | 'beam' | 'brace' | 'plank' | 'merlon' | 'stone' | 'block' | 'wedge' | 'gate' | 'bridge' | 'steps' | 'stairs' | 'roof'
  | 'ballista' | 'mangonel' | 'volley' | 'rocks' | 'caltrops' | 'pit' | 'snare' | 'oil' | 'logroll' | 'sand' | 'moat'
  | BuildingKind;
/** Buildings of the Long Siege. Villagers work in them. */
export type BuildingKind = 'house' | 'lumber' | 'quarry' | 'farm' | 'store' | 'study' | 'healer' | 'pile' | 'barracks';
export type FastenKind = 'rope' | 'iron' | 'mortar';
export type UnitKind = 'archer' | 'longbow' | 'guard' | 'mason' | 'crossbow' | 'knight' | 'pikeman' | 'griffinKnight' | 'vanguard' | 'demolitionist' | 'mountainMage' | 'villager';
export type RaiderType = 'warg' | 'zombie' | 'zombear' | 'orc' | 'orcbow' | 'troll' | 'golem' | 'dornak' | 'footman' | 'axeman' | 'shield' | 'ladder' | 'bowman' | 'captain' | 'blackKnight' | 'crew' | 'torch'
  | 'sapper' | 'stealthGrappler' | 'mountedArcher' | 'batSwarm' | 'powderGoblin' | 'siegeGiant' | 'necromancer' | 'harpy' | 'wyvern' | InfernalKind | Helper;
/** They come with somebody else or answer a call, and are never placed or hired by themselves. */
export type Helper = 'reliefCavalry' | 'giantEagle' | 'warhorse' | 'bayHorse' | 'griffin';
/** Sandbox allegiance belongs to the instance, not the species or profession. */
export type Fighter = RaiderType | Exclude<UnitKind, 'villager'>;
export type FieldKind = Fighter | 'villager';
export type EngineType = 'catapult' | 'trebuchet' | 'ballista' | 'mangonel' | 'volley' | 'ram' | 'tower' | 'bastion' | 'rocks';
export type V3 = [number, number, number];
export type Q4 = [number, number, number, number];

/** roll tilts a piece about its own z axis, in degrees. Designer stock and arch stones use it.
 * pitch leans it about x, between yaw and roll. Only Designer parts have it. */
export type Deadfall = 'grate' | 'chute';
export type Suspension = { left: string; right: string; rear?: string; deadfall?: Deadfall };
export interface Piece {
  /** Residual local bow and fibre cracking on surviving timber. */
  warp?:import('./timber.ts').Bow;
  gear?:Gear; motion?:GearState; inactive?:true;
  /** Stable placed assembly, independent of the editable library entry. */
  assembly?:string; designName?:string;
  /** Moves as one with every other piece that has it. Empty: taken out of the group it came in. */
  group?: string;
  /** Local full extents for a cut part. Absent in the regular palette and legacy blueprints. */
  cut?: V3;
  /** Existing beams are round logs. Only newly milled beams have this flag. */
  sawn?: true;
  /** A stone dressed to a ball, its cut the same each way. It rolls, and only ropes and chains hold it. */
  round?: true;
  /** Raised sides on a deck, in metres above its top: its -x end, +x end, -z side and +z side, 0 where there is none. */
  rim?: [number, number, number, number];
  /** Iron spikes, a bit for each face: -x, +x, -y, +y, -z and +z in its own frame. */
  spikes?: number;
  /** Roofs only: whole metres along the ridge and across it. Omitted on the standard size. */
  span?: [number, number];
  /** A roof covered with slates in place of wet hides, or a cut stone split thin for a floor. */
  slate?: true;
  cargo?: string; tree?: true; /** Freestanding post height in metres. Omitted on standard posts. */ postHeight?: number; sling?: Suspension; mounted?: true; /** a deck or a post held to the stones under it with iron pegs, as the floor of a hoarding is */ pegged?: true; id: string; kind: Kind; x: number; y: number; z: number; yaw: number; pitch?: number; roll?: number; wear?: number; /** stairs only: how many steps, 2 to 10 */ rise?: number; /** part of a castle that came with the yard: free, and not the player's to change */ fixed?: true }
/** An optional release on a real fastening. Offsets are relative to the first timber. */
export interface Rig {
  mode: 'cord' | 'lever' | 'wire' | 'plate' | 'weak';
  dx: number; dz: number; threshold: number;
  /** Two hand-drawn wire ends, in ground coordinates relative to the first timber. */
  wire?: [number,number,number,number];
  /** A trip cord holds this much of a cable in reserve. Older catches sever
   * their fastening instead. The target is the owning fastening, never an
   * index into the array or a kind of load. */
  payout?: number;
  lift?: string; weight?: string; lower?: true;
}
export const simpleCord: Rig = { mode: 'cord', dx: 0, dz: -1.25, threshold: 150 };
export function cleanRig(r?: Rig): Rig | undefined {
  if (!r || !['cord','lever','wire','plate','weak'].includes(r.mode)) return;
  const clip = (n: number, lo: number, hi: number, fallback: number) => Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
  const wire = r.mode === 'wire' && Array.isArray(r.wire) && r.wire.length === 4 && r.wire.every(Number.isFinite) ? r.wire : undefined;
  return { mode: r.mode, ...(wire && r.payout !== undefined && Number.isFinite(r.payout) && {payout:r.payout}),
    ...(wire ? {wire, dx:(wire[0]+wire[2])/2, dz:(wire[1]+wire[3])/2} :
    {dx: clip(r.dx,-6,6,0), dz: clip(r.dz,-6,6,-1.25)}),
    threshold: r.mode === 'weak' ? clip(r.threshold,5,95,50) : clip(r.threshold,50,400,150),
    ...(r.lower === true && {lower: true}), ...(typeof r.lift === 'string' && { lift: r.lift }), ...(typeof r.weight === 'string' && { weight: r.weight }) };
}
export function controlAt(p: Piece, s: Scenario, rig = simpleCord): V3 {
  const x = Math.max(s.build.x0, Math.min(s.build.x1, p.x + rig.dx));
  const z = Math.max(s.build.z0, Math.min(s.build.z1, p.z + rig.dz));
  return [x, surfaceAt(x,z,[],s.terrain) + (rig.mode === 'wire' ? .24 : rig.mode === 'plate' ? .045 : 1.05), z];
}
export function wirePoints(p: Piece, s: Scenario, rig: Rig): [V3,V3] {
  const [x1,z1,x2,z2] = rig.wire!;
  const end = (dx:number,dz:number):V3 => [p.x+dx, surfaceAt(p.x+dx,p.z+dz,[],s.terrain)+.24, p.z+dz];
  return [end(x1,z1),end(x2,z2)];
}
export function wireError(p: Piece, s: Scenario, rig: Rig) {
  if (!rig.wire) return null;
  const [a,b] = wirePoints(p,s,rig);
  if ([a,b].some(end=>!inRect(s.build,end[0],end[2]))) return 'Keep both ends inside the build area';
  if (Math.hypot(a[0]-b[0],a[2]-b[2]) < .3) return 'Move the two ends farther apart';
  if (Math.abs(a[1]-b[1]) > .4) return 'One tripwire stake is higher than the other. Put both on the same level';
  return null;
}
/** Freely placed knots live in the same local space as the piece's selection box. */
export type Wheel = { id: string; point: V3 };
// Keep the first wheel in the original save field. Subsequent wheels
// continue in travel order, from knot A to knot B.
export type Cable = {material?: 'rope'|'chain'; a:V3;b:V3;via?:Wheel; more?:Wheel[];slack?:number};
export const wheels = (c?: Cable): Wheel[] => c?.via ? [c.via, ...(c.more ?? [])] : [];
export function withWheels(c: Cable, path: Wheel[]): Cable {
  const {via, more, ...rest} = c;
  return {...rest, ...(path.length>0 && { via: path[0] }), ...(path.length>1 && {more:path.slice(1)})};
}
// Degrees. Ground decks measure up from flat, other hinges from the starting
// pose. Swivels bound each local axis symmetrically. Keep settings while free.
export type JointStops = ({ min: number; max: number } | { axes: V3 }) & { free?: true };
export interface Fastening { stops?: JointStops; hinge?: true; pivot?: true; cable?: Cable; rig?: Rig; id: string; a: string; b: string; kind: FastenKind } // b may be 'ground'
/** A defender. y is the height of the surface they stand on. */
export interface Unit { equipment?: UnitKind; career?: import('./veterans.ts').Career; id: string; /** Original ID before training or standing down, for presentation only. */ nameId?: string; kind: FieldKind; x: number; y: number; z: number; yaw: number; hp?: number; /** wind left in a saved Long Siege, missing when fresh */ wind?: number; wounds?: Scar[]; /** waves they have lived through */ held?: number }
/** Something left lying or leaning after a survival wave, at any angle. */
export interface Rubble { wreckPart?:'bow'|'stave'|'wheel'|'deck'|import('./wreckage.ts').BitName|import('./ruins.ts').RuinName; /** Whole loose piece or the owner of debris on a live save. */ recovered?:string; fragmentOf?:string; custom?: true; round?: true; rim?: Piece['rim']; spikes?: number; /** what is left of a stone that broke */ shard?: import('./shards.ts').Shard; id: string; from: Kind; kind: 'log' | 'board' | 'stone' | 'wedge'; dims: V3; p: V3; q: Q4; cut: [boolean, boolean]; ends?: import('./tears.ts').Ends; wear: number }
/** Long Siege resumes a running mechanism, including its real resting
 * transforms. These are runtime data, never part of a reusable trap plan. */
export interface RigMotion {
  paid: { id: string; rig: Rig }[];
  poses: { id: string; p: V3; q: Q4; velocity: V3; spin: V3 }[];
}
export interface Blueprint {
  rigMotion?: RigMotion;
  version: 2; scenario: string; scenarioVersion: number; seed: number;
  pieces: Piece[]; fastenings: Fastening[]; units: Unit[]; rubble: Rubble[];
}
export interface Impact { t: number; from: V3; target: V3; mass: number; flight: number }
/** A solid that never moves. `as` says what it is drawn as. Left out, it is rock. */
export interface Box { c: V3; h: V3; as?: 'wall' | 'parapet' | 'tower' | 'keep' | 'court' | 'step' | 'house' | 'abbey' | 'spire' | 'arch' | 'tree' | 'hill'; roof?: string; /** natural ground that archers may be posted on, like a castle wall */ post?: true }
export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Group<T extends Fighter = RaiderType> { t: number; count: number; type?: T; /** the side of the yard they come in on */ from?: 'left' | 'right'; /** whose name the first of them carries */ nameId?: string }
// A mounted group enters together. Saved mounts can have fewer riders.
export const DORNAK_RIDERS = 3;
export const INFERNAL_RIDERS = 3;
export const raidBodies = (type?: FieldKind) => type === 'infernalGolem' ? 1 + INFERNAL_RIDERS : type === 'dornak' ? 1 + DORNAK_RIDERS : type === 'batSwarm' ? 5 : type === 'mountedArcher' || type === 'griffinKnight' || type === 'reliefCavalry' ? 2 : 1;
/** Default raider crews, shared by the simulation, briefing and headcount. */
export const HANDS: Record<EngineType, number> = { catapult: 2, trebuchet: 3, ballista: 1, mangonel: 1, volley: 1, rocks: 0, ram: 4, tower: 4, bastion: 1 };
/** Archers in the gallery of the stone siege tower. */
export const GARRISON = 6;
/** Everybody who comes with an engine. */
export const bodiesWith = (t: EngineType) => HANDS[t] + (t === 'bastion' ? GARRISON : 0);
/** Engines that are pushed up to the wall, and those of them that drop a ramp on it. */
export const rolls = (t?: string) => t === 'ram' || docks(t);
export const docks = (t?: string) => t === 'tower' || t === 'bastion';
/** What a crew goes for unless it was told otherwise. */
export const habit = (type: EngineType): NonNullable<EngineSpec['aim']> => type === 'ram' ? 'gate' : type === 'ballista' || type === 'volley' ? 'unit' : type === 'trebuchet' ? 'cover' : type === 'catapult' ? 'folk' : 'wall';
export interface EngineSpec {
  id: string; type: Exclude<EngineType, 'rocks' | 'mangonel'>; x: number; z: number; yaw?: number;
  /** Starting z on the road. The crew advances at most to z, stopping earlier at bell range. */
  from?: number;
  /** second at which crew arrive or a ram or tower starts to roll */
  t?: number; crew?: number; /** archers left in the gallery of a stone siege tower */ garrison?: number;
  /** scripted shots for repeatable puzzles. t is the landing time */
  shots?: { t: number; target: V3; mass: number; flight: number }[];
  /** how tall a siege tower is, see belfry.ts. Without it, the first size */ storeys?: number;
  aim?: 'wall' | 'high' | 'engine' | 'gate' | 'bell' | 'unit' | /** a trebuchet's way: cover first, then one stretch of wall */ 'cover' | /** a catapult's: people and what they hide behind */ 'folk'; mass?: number; hp?: number; /** a trebuchet that throws burning wood and tar */ hot?: true;
}
export interface Weather { rain: number; wind: [number, number]; sky: 'dawn' | 'day' | 'dusk' | 'night' | 'storm' }
export interface Scenario {
  /** Upcoming Survival wave for placing trap designs. Absent on the practice bench. */
  survivalWave?: number;
  supply?: import('./ammunition.ts').Supply;
  id: string; version: number; name: string; lesson: string; brief: string; seed: number;
  /** the third star, the bell frame when there is none */
  goal?: import('./goals.ts').Goal;
  budget: number | null; thrift: number; stoneSupply: number; allowed: Kind[]; units?: FieldKind[];
  /** defenders need posts: archers on the castle, guards on it or by a gate, masons beside it */
  posts?: boolean;
  /** how fast raiders wear the defenders out here, 1 when missing and 0 for not at all */
  tiring?: number;
  /** most defenders who can be placed, when fewer than the usual 40 */
  crew?: number;
  /** How steeply the camera looks down at first. For yards whose roads hide behind rock. */
  steep?: number;
  /** the raid is not shown before it comes */
  secret?: true;
  /** Where earlier raids died, and these raiders will not go again. */
  refused?: { x: number; z: number }[];
  /** The first attack is only for show. From second t the others keep off its side. */
  feint?: { t: number; side: 'left' | 'right' };
  /** Raiders run for an open bell when this many archers can see them. */
  rush?: number;
  /** The hills that the 'hill' boxes in `terrain` follow. */
  hills?: import('./hills.ts').Hill[];
  duration: number; objective: boolean; terrain: Box[]; build: Rect; entry: Rect; yard: Rect;
  bell: V3; ring: number; markY: number; // bell = ground point under the bell
  groups: Group<Fighter>[]; impacts: Impact[]; engines?: EngineSpec[]; moats?: Rect[]; weather?: Weather;
  /** Original scenery for a Sandbox battle without the campaign or village rules. */
  campaignSite?: string;
  longMap?: import('./longMaps.ts').LongMap;
  /** Which survival map this is, for its looks. Missing on the first one. */
  ground?: import('./survivalMaps.ts').SurvivalMap;
  /** Help that can be sent for, and how many times: six relief knights, or two giant eagles. */
  calls?: { horn?: number; eagle?: number };
  /** set to false when driving every raider off should not end the run early */
  repel?: boolean;
  /** Holding the bell is not enough here, this has to be done as well. */
  must?: import('./goals.ts').Goal;
  /** Refugee carts leaving on the protected road in Act I. */
  convoy?: number;
  watchBell?: V3;
  tollUpgrade?: boolean;
  roadOrders?: boolean;
  /** the Long Siege: stores, houses, ideas and the wave it has reached */
  village?: Village;
  /** Full-size destructible castle terrain. Challenge layouts also lock the starter pieces. */
  fixed?: true;
  /** structures outside the build grid, including arches over the gates */
  scenery?: Box[];
  /** the country around it: cliffs on both sides, sea, or a glacier, where every stone is a block of ice */
  land?: 'gorge' | 'sea' | 'ice';
  /** snow lies on the ground and keeps falling */
  snow?: true;
  /** Soldiers can be sent about during the battle, alone or in formation. */
  march?: true;
  /** where the camera starts */
  view?: { eye: V3; look: V3 };
  starter: Blueprint;
}

export type Mat = 'wood' | 'stone' | 'engine' | 'trap' | 'house';
interface Spec { size: V3; cost: number; name: string; pitch: number; mat: Mat; shape: 'log' | 'board' | 'stone' | 'wedge' | 'gate' | 'bridge' | 'stairs' | 'engine' | 'trap' | 'building'; blurb: string; mass?: number }
/** Seven arch stones make a half circle: 1.25 m inside radius, 0.5 m thick. */
export type ArchSize = { width: number; pier: number; depth: number };
export const ARCH_SIZE: ArchSize = { width: 2.5, pier: 0, depth: 0.5 };
export const ARCH = { n: 7, inner: 1.25, thick: 0.5, outerChord: 0.799, taper: 0.714 };
export const POST_HEIGHTS = [2.4, 3.6, 4.8] as const;
export const SPEC: Record<Kind, Spec> = {
  post: { size: [0.4, POST_HEIGHTS[0], 0.4], cost: 4, name: 'Post', pitch: 0.775, mat: 'wood', shape: 'log', blurb: 'Upright log. Ties to the ground and to other wood.' },
  beam: { size: [2.5, 0.3, 0.3], cost: 3, name: 'Beam', pitch: 2.52, mat: 'wood', shape: 'log', blurb: 'Lies across posts and ties them together.' },
  brace: { size: [2.5, 0.26, 0.26], cost: 3, name: 'Brace', pitch: 2.52, mat: 'wood', shape: 'log', blurb: 'Slanted log that stops a wall from leaning. It leans on the side you click, so look from behind too.' },
  merlon: { size: [0.76, 1.12, 0.34], cost: 3, name: 'Timber shield', pitch: 0.78, mat: 'wood', shape: 'board', blurb: 'Upright cover for the front edge of a wall walk. Archers shoot over the top. Tie it down and leave room to stand behind.', mass: 40 }, // boards on a frame, not a solid block
  plank: { size: [2.5, 0.14, 0.9], cost: 4, name: 'Deck', pitch: 2.52, mat: 'wood', shape: 'board', blurb: 'Flat boards for people and engines to stand on.' },
  stone: { size: [0.9, 0.5, 0.5], cost: 6, name: 'Stone', pitch: 0.92, mat: 'stone', shape: 'stone', blurb: 'Cut block. Holds by weight, or with mortar.' },
  block: { size: [1.4, 0.7, 0.7], cost: 14, name: 'Great stone', pitch: 1.42, mat: 'stone', shape: 'stone', blurb: 'Over a tonne. Hard to move and hard to crack.' },
  wedge: { size: [0.57, 0.5, 0.5], cost: 5, name: 'Arch stone', pitch: 1, mat: 'stone', shape: 'wedge', blurb: 'Seven of these make an arch that holds itself up.' },
  gate: { size: [2.4, 2.2, 0.24], cost: 16, name: 'Gate', pitch: 2.42, mat: 'wood', shape: 'gate', blurb: 'Slides up and down on your order.' },
  bridge: { size: [2.4, 0.2, 3], cost: 18, name: 'Drawbridge', pitch: 2.42, mat: 'wood', shape: 'bridge', blurb: 'Crosses a moat. Raise it on your order.' },
  // Only in castles from before the stairs could be set to any height. Not in the build bar any more.
  steps: { size: [1.2, 1.2, 1.2], cost: 5, name: 'Short stairs', pitch: 1.22, mat: 'wood', shape: 'stairs', blurb: 'Up to a low wall, 0.8 to 1.6 m. Raiders can use them too.' },
  stairs: { size: [1.2, 2.4, 2.4], cost: 9, name: 'Stairs', pitch: 1.22, mat: 'wood', shape: 'stairs', blurb: 'Fit themselves to the wall or deck beside them, 0.8 to 4 m, or take as many steps as you set. Raiders can use them too.' },
  roof: { size: [2, 0.7, 2], cost: 8, name: 'Roof', pitch: 2.02, mat: 'wood', shape: 'board', blurb: 'Keeps arrows and flying raiders off whoever stands under it. Heavy stones break it. Nobody can walk on it.', mass: 140 }, // boards and rafters, not a solid block
  ballista: { size: [0.9, 0.9, 1.3], cost: 30, name: 'Ballista', pitch: 1.2, mat: 'engine', shape: 'engine', blurb: 'Flat, fast bolts. Needs a guard or mason beside it.' },
  mangonel: { size: [1.1, 0.9, 1.6], cost: 35, name: 'Mangonel', pitch: 1.4, mat: 'engine', shape: 'engine', blurb: 'Throws 60 kg stones. Kicks hard against what it stands on.' },
  volley: { size: [1.9, 1.3, 2.3], cost: 54, name: 'Volley cart', pitch: 2.4, mat: 'engine', shape: 'engine', blurb: 'Ten crossbows that go off together. A volley knocks people down and stops a charge. Very slow to wind again.' },
  rocks: { size: [0.8, 0.45, 0.8], cost: 14, name: 'Rock pile', pitch: 0.9, mat: 'engine', shape: 'engine', blurb: 'Eight rocks for a guard to tip over the edge.' },
  caltrops: { size: [1.6, 0.06, 1.2], cost: 10, name: 'Caltrops', pitch: 1.6, mat: 'trap', shape: 'trap', blurb: 'Iron spikes. They stop a footman in one step and slow the rest.' },
  pit: { size: [1.2, 0.06, 1.2], cost: 24, name: 'Covered pit', pitch: 1.25, mat: 'trap', shape: 'trap', blurb: 'Swallows the first two to step on it.' },
  snare: { size: [0.6, 0.06, 0.6], cost: 6, name: 'Snare', pitch: 0.7, mat: 'trap', shape: 'trap', blurb: 'Holds one raider fast for eight seconds.' },
  oil: { size: [1.8, 0.06, 1.8], cost: 14, name: 'Oil', pitch: 1.85, mat: 'trap', shape: 'trap', blurb: 'A fire arrow sets it alight. Until then one raider in three slips on it.' },
  logroll: { size: [2.4, 1.1, 1], cost: 36, name: 'Log roll', pitch: 2.45, mat: 'trap', shape: 'trap', blurb: 'Aim at a wall edge for a manual release by a guard or mason. On the ground, raiders trip the line.' },
  sand: { size: [1.9, 0.3, 1.5], cost: 4, name: 'Sand bed', pitch: 1.92, mat: 'trap', shape: 'trap', blurb: 'Lay it under a hanging weight. The stone sinks in and stops gently, so it can be used again.' },
  moat: { size: [2, 0.06, 2], cost: 12, name: 'Moat', pitch: 2, mat: 'trap', shape: 'trap', blurb: 'Two metres of deep water. Drag to dig a row. Raiders have to bridge it or fill it up. Only a Dornak wades it.' },
  house: { size: [2.4, 2.4, 2.2], cost: 24, name: 'House', pitch: 2.42, mat: 'house', shape: 'building', blurb: 'Shelters villagers during raids. Each house can be upgraded once.' },
  lumber: { size: [2.4, 1.9, 2.2], cost: 20, name: 'Woodcutters', pitch: 2.42, mat: 'house', shape: 'building', blurb: 'Two villagers saw logs here. Brings in wood.' },
  quarry: { size: [2.4, 1.6, 2.4], cost: 26, name: 'Stone yard', pitch: 2.42, mat: 'house', shape: 'building', blurb: 'Two villagers cut blocks here. Brings in stone.' },
  farm: { size: [3.2, 0.5, 2.8], cost: 18, name: 'Farm', pitch: 3.22, mat: 'house', shape: 'building', blurb: 'Two villagers work the beds. Brings in food for new people and soldiers.' },
  pile: { size: [2.4, 0.2, 2.4], cost: 10, name: 'Stockpile', pitch: 2.42, mat: 'house', shape: 'building', blurb: 'Holds 250 of everything. Goods count once they are set down here, so keep it close to the work.' },
  barracks: { size: [3.2, 2.4, 2.8], cost: 20, name: 'Barracks', pitch: 3.22, mat: 'house', shape: 'building', blurb: 'Villagers go in and soldiers come out. Order them here, then place the flag where they should gather.' },
  store: { size: [2.6, 2.2, 2.2], cost: 30, name: 'Storehouse', pitch: 2.62, mat: 'house', shape: 'building', blurb: 'Holds 150 more of everything, and takes deliveries like a stockpile. What it holds burns with it.' },
  study: { size: [2.4, 2.6, 2.2], cost: 30, name: 'Workshop', pitch: 2.42, mat: 'house', shape: 'building', blurb: 'Villagers here work out new pieces, traps and soldiers.' },
  healer: { size: [2.4, 2.2, 2.2], cost: 30, name: 'Healer', pitch: 2.42, mat: 'house', shape: 'building', blurb: 'One villager tends the wounded nearby between fights.' },
};
export const FASTEN_COST: Record<FastenKind, number> = { rope: 1, iron: 2, mortar: 1 };
// Prices below are per soldier so casualties, healing and refunds stay individual.
export const hireCount = (kind: string) => kind === 'longbow' ? 2 : 1;
export const UNIT_SPEC: Record<FieldKind, { cost: number; name: string; hp: number; blurb: string }> = {
  ...reserves,
  longbow: { cost: 8.5, name: 'Longbowman', hp: 2, blurb: 'Recruited in pairs. They volley over walls and shoot directly at close range.' },
  archer: { cost: 11, name: 'Archer', hp: 2, blurb: 'Shoots from a distance. Best on high ground.' },
  guard: { cost: 14, name: 'Guard', hp: 5, blurb: 'Holds a gap, pushes ladders away and tips rocks.' },
  mason: { cost: 12, name: 'Mason', hp: 3, blurb: 'Braces what is under attack, fills gaps with what has fallen, repairs and puts out fires.' },
  crossbow: { cost: 18, name: 'Crossbow', hp: 3, blurb: 'Very slow to load, but well covered from the front by a standing shield. The bolt goes through shields and hits three times as hard as an arrow. Good against captains.' },
  knight: { cost: 30, name: 'Knight', hp: 9, blurb: 'Plate armour that turns arrows and knives, and a long sword. Holds a gap alone.' },
  pikeman: { cost: 16, name: 'Pikeman', hp: 4, blurb: 'Holds a straight lane with a long pike. Set two ranks: the second reaches over the first. Weak from the side.' },
  griffinKnight: { cost: 42, name: 'Griffin knight', hp: 5, blurb: 'Flies at raiders who come near its post, lands on top of them and knocks them flat, then goes round with a spear as long as a pike and finishes those who are down. Select it in battle to send it anywhere.' },
  vanguard: { cost: 40, name: 'Dwarven vanguard', hp: 6, blurb: 'Hunts trolls, giants and golems. Swings behind them to hack at the neck or strikes a limb with both axes. In pairs or threes they pull a giant’s head down, pin its arms or trip a golem. Boards a Dornak to fight its bowmen. Chains attacks and climbs walls while he has steam. Longer pulls cost more.' },
  demolitionist: { cost: 45, name: 'Dwarven demolitionist', hp: 6, blurb: 'Carries one barrel of powder for each wave. Select him in battle and press a siege engine or a raider: his steam cables pull him in beside it, he sets the barrel down with the fuse burning, and the cables drag him clear before it blows up. The blast hurts your own people and walls as well. Afterwards he only has a hand axe.' },
  mountainMage: { cost: 55, name: 'Dwarven mountain mage', hp: 4, blurb: 'Breaks rocks out of the ground and throws them, picks up fallen stones, and stops a catapult’s stone in the air to send it back. Two of them together stop even a trebuchet’s. Every move takes strength, which comes back while he rests. New rocks come only out of natural ground: on a wall or in a paved court he needs a rock pile beside him. On planks he can do nothing, and he is weak up close.' },
  villager: { cost: 0, name: 'Villager', hp: 2, blurb: 'Finds work where it’s needed, gains skill and helps neighbours survive raids.' },
};
/** Pieces for every mode. Buildings belong to the Long Siege alone. */
export const KINDS = (Object.keys(SPEC) as Kind[]).filter(k => SPEC[k].mat !== 'house');
export const BUILDINGS = (Object.keys(SPEC) as Kind[]).filter((k): k is BuildingKind => SPEC[k].mat === 'house');
export const isBuilding = (k: string | undefined): k is BuildingKind => !!k && SPEC[k as Kind]?.mat === 'house';
/** People any yard can have. The rest come with the Long Siege. */
export const UNIT_KINDS: UnitKind[] = ['archer', 'guard', 'mason'];
/** Shoots from a distance. */
export const isBow = (k: string | undefined) => k === 'archer' || k === 'longbow' || k === 'crossbow' || k === 'bowman' || k === 'orcbow' || k === 'mountedArcher';
/** Fights from where he stands, with a bow or without one. */
export const isShooter = (k: string | undefined) => isBow(k) || k === 'mountainMage';
/** Holds a gap and fights hand to hand. */
/** On foot in plate with a long sword in both hands, for the castle or against it. */
export const isKnight = (k: string | undefined) => k === 'knight' || k === 'blackKnight';
/** Full plate: arrows and thrown knives glance off it. Bolts, blades, blows and fire do not. */
export const isPlated = (k: string | undefined) => k === 'captain' || k === 'knight' || k === 'blackKnight' || k === 'reliefCavalry';
export const isBlade = (k: string | undefined) => k === 'guard' || k === 'knight' || k === 'vanguard' || k === 'demolitionist';
export const isKind = (k: string | undefined): k is Kind => !!k && Object.hasOwn(SPEC, k);
export const isTrap = (k: Kind) => SPEC[k].mat === 'trap';
// Survival ground traps use the ordinary repair ledger. Full depletion
// reaches the half-price repair cap. Partial uses cost a share of that cap.
export const trapCapacity = (kind: Kind) => kind === 'caltrops' ? 5 : kind === 'pit' ? 2 : kind === 'snare' || kind === 'oil' ? 1 : kind === 'sand' ? 6 : kind === 'moat' ? 8 : 0;
export const trapDepletion = (p: Piece) => {
  const capacity = trapCapacity(p.kind);
  return capacity ? Math.round(Math.min(1, (p.wear ?? 0) * 2) * capacity) / capacity : 0;
};
/** People and whole arches are tools too, so these take any name. */
export const isStone = (k: string | undefined) => !!k && SPEC[k as Kind]?.mat === 'stone';
export const isWood = (k: string | undefined) => !!k && SPEC[k as Kind]?.mat === 'wood';
export const MOAT = { depth: 1.5, water: -0.35, /** Depth at which a large creature has fallen into the water. */ sunk: -0.9 };
/** Water the player had dug, and which section it is. */
export interface Dug extends Rect { id: string }
const dugRect = (p: Piece): Dug => { const h = SPEC.moat.size[0] / 2; return { x0: p.x - h, x1: p.x + h, z0: p.z - h, z1: p.z + h, id: p.id }; };
/** The sections of moat among these pieces, filled up or not. */
export const dugOf = (pieces: readonly Piece[]): Dug[] => pieces.filter(p => p.kind === 'moat' && !p.inactive).map(dugRect);
/** The water that came with the yard. */
export const naturalWater = (s: Pick<Scenario, 'moats'>): Rect[] => (s.moats ?? []).filter(m => !('id' in m));
/** All the water in a yard once these pieces are in it. */
export const waterOf = (s: Pick<Scenario, 'moats'>, pieces: readonly Piece[]): Rect[] => {
  const dug = dugOf(pieces); return dug.length ? [...naturalWater(s), ...dug] : naturalWater(s);
};
/** The same yard with the moats of a blueprint in it. */
export function flooded<S extends Pick<Scenario, 'moats'>>(s: S, pieces: readonly Piece[]): S {
  const dug = dugOf(pieces); if (!dug.length && !s?.moats?.some(m => 'id' in m)) return s;
  return { ...s, moats: [...naturalWater(s), ...dug] };
}
/** The water around a point, straight across it both ways, over every section that joins on. */
export function acrossWater(moats: readonly Rect[], x: number, z: number): Rect | null {
  if (!moats.some(m => inRect(m, x, z))) return null;
  const out = { x0: x, x1: x, z0: z, z1: z };
  for (let more = true; more;) {
    more = false;
    for (const m of moats) {
      if (z >= m.z0 && z <= m.z1 && m.x0 <= out.x1 + 0.02 && m.x1 >= out.x0 - 0.02 && (m.x0 < out.x0 || m.x1 > out.x1)) { out.x0 = Math.min(out.x0, m.x0); out.x1 = Math.max(out.x1, m.x1); more = true; }
      if (x >= m.x0 && x <= m.x1 && m.z0 <= out.z1 + 0.02 && m.z1 >= out.z0 - 0.02 && (m.z0 < out.z0 || m.z1 > out.z1)) { out.z0 = Math.min(out.z0, m.z0); out.z1 = Math.max(out.z1, m.z1); more = true; }
    }
  }
  return out;
}
export const CALM: Weather = { rain: 0, wind: [0, 0], sky: 'day' };

export const cost = (b: Pick<Blueprint, 'pieces' | 'fastenings'> & { units?: Unit[] }) =>
  b.pieces.reduce((s, p) => s + (p.fixed ? 0 : pieceCost(p)), 0) +
  (b.pieces.some(p => p.fixed) ? 0 : b.fastenings.reduce((s, f) => s + fasteningCost(f,b.pieces), 0)) + // beside a fixed castle there is nothing to tie
  (b.units ?? []).reduce((s, u) => s + UNIT_SPEC[u.kind].cost, 0);

const SPOKEN: Record<string, string> = { volley: 'Volley cart', stealthGrappler: 'Grappler', mountedArcher: 'Mounted archer', batSwarm: 'Bat', powderGoblin: 'Powder goblin', siegeGiant: 'Siege giant', bastion: 'Stone siege tower', griffinKnight: 'Griffin knight', blackKnight: 'Black knight', vanguard: 'Dwarven vanguard', demolitionist: 'Dwarven demolitionist', mountainMage: 'Dwarven mountain mage', reliefCavalry: 'Relief knight', giantEagle: 'Giant eagle', bayHorse: 'Bay horse', zombear: 'Zombie bear', orcbow: 'Orc archer', pile: 'Stockpile', wedge: 'Arch stone', block: 'Great stone', plank: 'Deck', merlon: 'Timber shield', bridge: 'Drawbridge', sand: 'Sand bed', logroll: 'Log roll', rocks: 'Rock pile', steps: 'Short stairs', ladderman: 'Ladder carrier', shield: 'Shield bearer', torch: 'Torchbearer', lumber: 'Woodcutters', quarry: 'Stone yard', store: 'Storehouse', study: 'Workshop' };
/** Left over from an enemy engine in the Long Siege. Worth nothing: only villagers bring in goods. */
export const isWreck = (id: string) => id.startsWith('wreck-');
export function pieceLabel(id: string, piece?: Piece) {
  const name = piece?.gear ? fittings[piece.gear.kind].label : piece?.cut && piece.kind === 'beam' ? (piece.sawn ? 'Beam' : 'Log') : piece?.round ? 'Round stone' : piece?.cargo ? 'Boulder' : piece?.sling?.deadfall === 'grate' ? 'Drop grate' :
    piece?.sling?.deadfall === 'chute' ? 'Rock chute' : piece?.tree ? 'Tree anchor' : piece?.sling ? 'Swinging ' +
    (piece.kind === 'beam' ? 'log' : SPEC[piece.kind].name.toLowerCase()) : '';
  return name ? name + ' ' + id.split('-')[1].padStart(2,'0') : label(id);
}
/** Snapshot a wound source before a wave clears its bodies. People keep their
 * original identity, while workshop parts need their fitted name, not their stock ID. */
export function woundOrigin(by: string, body: Pick<import('./tune.ts').BodyMeta, 'animal' | 'kind' | 'nameId' | 'fitting'> | undefined, bp: Blueprint) {
  if (!by) return undefined;
  if (by === 'water') return 'the moat';
  if (by === 'ground') return 'the ground';
  if (body?.animal) return fittings[body.animal].label + ' ' + by.split('-').at(-1)!.padStart(2, '0');
  if (body?.kind === 'unit') return body.nameId ?? by;
  const piece = body?.fitting ?? bp.pieces.find(p => p.id === by);
  if (!body && !piece && !/^[a-zA-Z]+-\d+$/.test(by)) return undefined;
  return pieceLabel(by, piece);
}

export const kindName = (kind: string) => isInfernalKind(kind) ? reserves[kind].name : SPOKEN[kind] ?? kind.charAt(0).toUpperCase() + kind.slice(1);

export function label(id: string) {
  if (id === 'ground') return 'Ground';
  if (/^slick-plank-\d+$/.test(id)) return 'Oil slick ' + id.slice(12).padStart(2,'0');
  if (/^(ashlar|chip)-/.test(id)) return 'Loose stone';
  if (id.startsWith('limb-')) return `The golem’s broken ${id[5] === 'a' ? 'arm' : 'leg'}`;
  if (id === 'bell') return 'Bell';
  if (id === 'east-bell') return 'East bell';
  const m = /^(frame-)?([a-zA-Z]+)-(\d+)([a-z]*)$/.exec(id);
  if (!m) return id;
  return `${m[1] ? 'Frame ' : ''}${m[1] ? m[2] : kindName(m[2])} ${m[3].padStart(2, '0')}${m[4]}`;
}

// ---- oriented boxes ----
/** c centre, h half extents, ax unit axes in world space */
export interface OBB { c: V3; h: V3; ax: [V3, V3, V3] }
const WORLD: [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export const tilted = (p: Pick<Piece, 'pitch' | 'roll'>) => !!(p.pitch || p.roll);
export { pieceQ };
/** Stairs come in any number of 0.4 m steps. */
export const RISE = { min: 2, max: 10, step: 0.4 } as const;
/** Roofs, in whole metres: along the ridge and across it. */
export const ROOF = { wide: 4, deep: 3, /** what slates weigh and cost beside wet hides */ slate: 2, /** room for the tallest helmet under one */ clear: 2.1, /** its upright edge along the eaves */ eave: 0.12 } as const;
export const roofRise = (deep: number) => +(0.3 + 0.2 * deep).toFixed(2);
export const spanOf = (p: Pick<Piece, 'span'>): [number, number] => p.span ?? [SPEC.roof.size[0], SPEC.roof.size[2]];
/** The fields of a roof of this size and covering, none for the standard one. */
export const roofing = (wide: number, deep: number, slate?: boolean): Pick<Piece, 'span' | 'slate'> => ({ ...((wide !== SPEC.roof.size[0] || deep !== SPEC.roof.size[2]) && { span: [wide, deep] as [number, number] }), ...(slate && { slate: true as const }) });
/** The thickest a slab of slate is split, m. */
export const FLAG = 0.2;
export function roofError(p: Pick<Piece, 'kind' | 'span' | 'slate' | 'cut'>) {
  if (p.span === undefined && p.slate === undefined) return null;
  const s = p.span, fits = (n: number, most: number) => Number.isInteger(n) && n >= 1 && n <= most;
  if (p.kind === 'stone') return s === undefined && p.slate === true && p.cut && p.cut[1] <= FLAG ? null : 'Slate comes in thin slabs';
  return p.kind === 'roof' && (p.slate === undefined || p.slate === true) && (s === undefined || (Array.isArray(s) && s.length === 2 && fits(s[0], ROOF.wide) && fits(s[1], ROOF.deep))) ? null : 'Invalid roof';
}
/** The corners of a roof in its own frame: flat below, so that it lies steady on posts, and a ridge along x that stones roll off. */
export const gable = ([w, h, d]: V3): V3[] => [-w / 2, w / 2].flatMap(x => [[x, -h / 2, -d / 2], [x, -h / 2, d / 2], [x, ROOF.eave - h / 2, -d / 2], [x, ROOF.eave - h / 2, d / 2], [x, h / 2, 0]] as V3[]);
type Sizing = Pick<Piece, 'span' | 'slate' | 'cut' | 'sawn' | 'round' | 'rim' | 'cargo' | 'kind' | 'rise' | 'tree' | 'sling' | 'postHeight'>;
export const cutKinds = ['post','beam','brace','plank','merlon','stone','block'] as const;
export function cutError(p: Sizing) {
  if (p.sawn !== undefined && (p.sawn !== true || p.kind !== 'beam' || !p.cut)) return 'Invalid beam shape';
  const d = p.cut;
  if (p.round !== undefined && (p.round !== true || (p.kind !== 'stone' && p.kind !== 'block') || !d || d[0] !== d[1] || d[1] !== d[2])) return 'Invalid round stone';
  if (d === undefined) return null;
  // The seven voussoirs scale together in the arch plane. Keeping their taper
  // fixed makes the faces meet at every span. Each ring is half a metre deep.
  if (p.kind === 'wedge') {
    if (!Array.isArray(d) || d.length !== 3 || !d.every(Number.isFinite)) return 'Invalid arch stone dimensions';
    const scale = d[1] / ARCH.thick;
    return d[2] === ARCH_SIZE.depth &&
      scale >= .8 && scale <= 2 && Math.abs(d[0] - SPEC.wedge.size[0] * scale) < 1e-6
      ? null : 'Invalid arch stone dimensions';
  }
  if (!cutKinds.some(k=>k===p.kind) || p.postHeight !== undefined || p.tree || p.sling || p.cargo ||
      !Array.isArray(d) || d.length !== 3 || !d.every(n=>Number.isFinite(n) && n >= .05) ||
      !Number.isSafeInteger(Math.ceil(d[0]*d[1]*d[2]*10000))) return 'Invalid custom dimensions';
  if (p.kind==='post' ? d[0]!==d[2] : horizontalLog(p) && d[1]!==d[2]) return 'A log needs a round cross section';
  return null;
}
export const RIM = { min: .05, max: .4, step: .05, thick: .06 } as const;
export function rimError(p: Pick<Piece, 'kind' | 'rim'>) {
  const r = p.rim;
  if (r === undefined) return null;
  return p.kind === 'plank' && Array.isArray(r) && r.length === 4 && r.some(h => h) &&
    r.every(h => h === 0 || (Number.isFinite(h) && h >= RIM.min - 1e-9 && h <= RIM.max + 1e-9)) ? null : 'Invalid deck sides';
}
/** Each raised side as a box in the deck's own frame, standing on its top face. */
export function rimBoxes(d: V3, rim: readonly number[]): { c: V3; h: V3 }[] {
  const t = RIM.thick;
  return rim.flatMap((h, i) => !h ? [] : [i < 2
    ? { c: [(i ? 1 : -1) * (d[0] / 2 - t / 2), d[1] / 2 + h / 2, 0] as V3, h: [t / 2, h / 2, d[2] / 2] as V3 }
    : { c: [0, d[1] / 2 + h / 2, (i === 3 ? 1 : -1) * (d[2] / 2 - t / 2)] as V3, h: [d[0] / 2, h / 2, t / 2] as V3 }]);
}
/** The tilt at which a ball or log of this radius rolls over a side this high, in degrees. 90 when it can't. */
export const spillAngle = (radius: number, h: number) => h >= radius ? 90 : Math.acos((radius - h) / radius) * 180 / Math.PI;
export const horizontalLog = (p: Pick<Piece,'kind'|'sawn'>) => !p.sawn && (p.kind === 'beam' || p.kind === 'brace');
export const shapeOfPart = (p: Pick<Piece,'kind'|'sawn'>) => p.sawn ? 'board' as const : SPEC[p.kind].shape;
const volume = (d: V3, cylinder: boolean) => d[0]*d[1]*d[2]*(cylinder ? Math.PI/4 : 1);
export function volumeShare(p: Sizing) {
  const stock = SPEC[p.kind];
  return volume(sizeOf(p), shapeOfPart(p)==='log') * (p.round ? Math.PI/6 : 1) / volume(stock.size, stock.shape==='log');
}
/** What a cut part costs beside a standard one. Weight and stone follow the whole volume, but the
 * price of anything over the standard size climbs a quarter slower, so big parts are worth cutting. */
export const priceShare = (p: Sizing) => { const s = riseShare(p); return p.cut && s > 1 ? 1 + .75 * (s - 1) : s; };
export const pieceCost = (p: Sizing & Pick<Piece,'gear' | 'spikes'>) => animal(p.gear?.kind) ? hardwareCost(p.gear) : hardwareCost(p.gear)+spikeCost(p)+Math.max(1, Math.ceil(SPEC[p.kind].cost * priceShare(p) - 1e-9));
export const canRound = (p: Pick<Piece, 'kind' | 'cargo' | 'sling'>) => (p.kind === 'stone' || p.kind === 'block') && !p.cargo && !p.sling;
/** The same stone dressed to a ball, no heavier than the squared one, or squared again. */
export function roundStone(p: Piece, round = true): Piece {
  const { round: _, cut: __, spikes: ___, ...rest } = p, [x, y, z] = sizeOf(p), foot = p.y - (p.round ? y / 2 : aabbHalf(obb(p))[1]);
  const d = +(Math.floor(Math.cbrt(x * y * z * 6 / Math.PI) * 20 + 1e-6) / 20).toFixed(2);
  const next: Piece = round ? { ...rest, cut: [d, d, d], round: true } : { ...rest, cut: [...SPEC[p.kind].size] };
  return { ...next, y: +(foot + aabbHalf(obb(next))[1]).toFixed(6) };
}
export const stoneUnits = (p: Piece) => isStone(p.kind) && !p.fixed ? Math.max(1,Math.ceil(riseShare(p)-1e-9)) : 0;
export function linePath(f: Fastening, pieces: Piece[]) {
  const c=f.cable;
  if (!c) return 0;
  const a=pieces.find(p=>p.id===f.a), b=pieces.find(p=>p.id===f.b);
  if (!a || !b) return 0;
  let previous=knotAt(a,c.a), total=0;
  for(const wheel of wheels(c)){
    const host=pieces.find(p=>p.id===wheel.id);
    if(!host)return 0;
    const pos=knotAt(host,wheel.point);
    total+=Math.hypot(...sub(pos,previous));
    previous=pos;
  }
  return total+Math.hypot(...sub(previous,knotAt(b,c.b)));
}
/** Legacy lines keep the original price. Include the reserve paid out on release. */
export function fasteningCost(f: Fastening, pieces: Piece[]) {
  if (!f.cable?.material) return FASTEN_COST[f.kind];
  const length = linePath(f,pieces) + (f.cable.slack ?? 0) + (f.rig?.payout ?? 0);
  return Math.max(1,Math.ceil(length * (f.cable.material==='chain' ? 1.5 : .5) - 1e-6));
}
/** A long post can split into fragments that are still longer than a standard post. */
export const postShare = (length: number) => Math.min(length, POST_HEIGHTS[2]) / POST_HEIGHTS[0];
/** Relative to a standard piece, for both credits and village materials. */
const rimShare = (p: Sizing) => p.rim ? rimBoxes(sizeOf(p), p.rim).reduce((n, b) => n + 8 * b.h[0] * b.h[1] * b.h[2], 0) / volume(SPEC.plank.size, false) : 0;
export const riseShare = (p: Sizing) => rimShare(p) + (
  p.cut ? volumeShare(p) : p.tree ? 2 : p.sling && p.kind === 'beam' ? 3 :
  p.kind === 'post' && p.postHeight ? postShare(p.postHeight) :
  p.kind === 'stairs' && p.rise ? p.rise / 6 :
  p.kind === 'roof' ? spanOf(p)[0] * spanOf(p)[1] / 4 * (p.slate ? ROOF.slate : 1) : 1);
export const sizeOf = (p: Sizing): V3 =>
  p.cut ?? (p.cargo ? [.54, .54, .54] : p.tree ? [.46, 4.8, .46] : p.sling && p.kind === 'beam' ? [3.2, .62, .62] :
  p.kind === 'post' && p.postHeight ? [SPEC.post.size[0], p.postHeight, SPEC.post.size[2]] :
  p.kind === 'stairs' && p.rise ? [1.2, p.rise * RISE.step, p.rise * RISE.step] :
  p.kind === 'roof' && p.span ? [p.span[0], roofRise(p.span[1]), p.span[1]] : SPEC[p.kind].size);
export function obb(p: Sizing & Pick<Piece, 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'roll'>): OBB {
  const s = sizeOf(p), q: Q4 = p.round ? [0, 0, 0, 1] : pieceQ(p); // a ball is as tall whichever way it is turned
  return { c: [p.x, p.y, p.z], h: [s[0] / 2, s[1] / 2, s[2] / 2], ax: [rot(q, WORLD[0]), rot(q, WORLD[1]), rot(q, WORLD[2])] };
}
/** Stairs climb towards their own +z, in steps of 0.4 m each way. */
export const isStairs = (k: string | undefined) => k === 'steps' || k === 'stairs';
/** The solid under each step, as centre and half extents in the piece's own frame. */
export const treads = (size: V3): { c: V3; h: V3 }[] => Array.from({ length: Math.round(size[1] / 0.4) }, (_, i) => ({ c: [0, (i + 1) * 0.2 - size[1] / 2, (i + 0.5) * 0.4 - size[2] / 2], h: [size[0] / 2, (i + 1) * 0.2, 0.2] }));
/** The boxes that make up a piece. One, for all but stairs. */
export const solids = (p: Piece): OBB[] => { const o = obb(p); return isStairs(p.kind) ? treads(sizeOf(p)).map(t => ({ c: add(o.c, rot(pieceQ(p), t.c)), h: t.h, ax: o.ax })) : [o]; };
export const boxObb = (b: Box): OBB => ({ c: b.c, h: b.h, ax: WORLD });
export const aabbHalf = (o: OBB): V3 =>
  [0, 1, 2].map(i => Math.abs(o.ax[0][i]) * o.h[0] + Math.abs(o.ax[1][i]) * o.h[1] + Math.abs(o.ax[2][i]) * o.h[2]) as V3;
function project(o: OBB, p: V3, shrink: number): V3 {
  const d = sub(p, o.c);
  let out = o.c;
  for (let k = 0; k < 3; k++) {
    const h = Math.max(0, o.h[k] - shrink), t = Math.max(-h, Math.min(h, dot(d, o.ax[k])));
    out = add(out, [o.ax[k][0] * t, o.ax[k][1] * t, o.ax[k][2] * t]);
  }
  return out;
}
/** Closest points by alternating projection (converges for convex sets). */
function closest(a: OBB, b: OBB, shrink: number): { d: number; p: V3 } {
  const ha = aabbHalf(a), hb = aabbHalf(b);
  let p = [0, 1, 2].map(i => (Math.max(a.c[i] - ha[i], b.c[i] - hb[i]) + Math.min(a.c[i] + ha[i], b.c[i] + hb[i])) / 2) as V3;
  let q = p, d = 0;
  for (let i = 0; i < 30; i++) {
    p = project(a, q, shrink);
    q = project(b, p, shrink);
    d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    if (d < 1e-4) break;
  }
  return { d, p: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2] };
}
export const TOUCH = 0.06;
export const overlaps = (a: OBB, b: OBB) => closest(a, b, 0.02).d < 1e-3;
export function touch(a: OBB, b: OBB): V3 | null {
  const r = closest(a, b, 0);
  if (r.d <= TOUCH) return r.p;
  // Alternating projection converges slowly at acute angles. On a long
  // diagonal the touching end may be metres from the first sample.
  for (const [beam,host] of [[a,b],[b,a]]) {
    if(beam.h[0] < beam.h[1]*2 || Math.abs(beam.ax[0][1]) < .01)continue;
    for (const x of [-1,1]) for(const y of [-1,1]) for(const z of [-1,1]){
      const p = add(beam.c,[0,1,2].map(i=>x*beam.ax[0][i]*beam.h[0]+y*beam.ax[1][i]*beam.h[1]+z*beam.ax[2][i]*beam.h[2]) as V3), q=project(host,p,0);
      if(Math.hypot(...sub(p,q))<=TOUCH)return p;
    }
  }
  return null;
}

export const inRect = (r: Rect, x: number, z: number, pad = 0) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;
const overRect = (r: Rect, c: V3, h: V3, pad = 0) =>
  c[0] + h[0] > r.x0 + pad && c[0] - h[0] < r.x1 - pad && c[2] + h[2] > r.z0 + pad && c[2] - h[2] < r.z1 - pad;
/** Highest terrain top under a footprint. */
export function groundUnder(o: OBB, terrain: Box[]): number {
  const h = aabbHalf(o);
  let y = 0;
  for (const t of terrain)
    if (Math.abs(t.c[0] - o.c[0]) < t.h[0] + h[0] - 0.03 && Math.abs(t.c[2] - o.c[2]) < t.h[2] + h[2] - 0.03)
      y = Math.max(y, t.c[1] + t.h[1]);
  return y;
}
const flat = (o: OBB): OBB => {
  if (Math.abs(o.ax[1][1]) > 0.999) return { c: [o.c[0], 0, o.c[2]], h: [o.h[0], 1, o.h[2]], ax: o.ax };
  const h = aabbHalf(o);
  return { c: [o.c[0], 0, o.c[2]], h: [h[0], 1, h[2]], ax: WORLD };
};
/** Resting height (centre y) for a piece dropped at x,z: on the ground or on whatever lies beneath. Braces lean from the ground. Nothing rests on a roof: it goes under it. */
export function restY(p: Piece, pieces: Piece[], terrain: Box[]): number {
  const o = obb(p), half = aabbHalf(o)[1];
  let y = groundUnder(o, terrain);
  if (p.kind !== 'brace' && p.kind !== 'wedge' && !isTrap(p.kind))
    for (const q of pieces) {
      if (q.id === p.id || animal(q.gear?.kind) || ring(q.gear?.kind) || isTrap(q.kind) || q.kind === 'roof') continue;
      const b = obb(q);
      if ((p.cut || q.cut || (Math.abs(b.c[0] - o.c[0]) < 4 && Math.abs(b.c[2] - o.c[2]) < 4)) && overlaps(flat(o), flat(b))) y = Math.max(y, q.y + aabbHalf(b)[1]);
    }
  return y + half;
}
/** How far a fitting may sit above or below what carries it. The workshop
 * moves in steps of 2.5 cm, so a part drawn one step up lands right on that
 * step. The rest is room for rounding when a trap is moved or saved. */
const SEAT = .03;
/** A contact switch has its own bracket. Barrels can fall. Other fittings
 * need solid ground or a real supporting piece under their mounting plate.
 * null means self-supported. An empty list means the base is in midair. */
// Resolve supports from geometry, including after copying or rotating a design.
// No reserved IDs. A replacement beam can carry the winch on the next run.
export function railFrame(panel: Piece, pieces: Piece[]): Piece[] {
  const frame = obb(panel), [width,height] = sizeOf(panel);
  const top = panel.y + height/2 + (panel.gear?.travel ?? 0);
  const inFrame = (p: Piece) => {
    const delta = sub([p.x,p.y,p.z], frame.c);
    return [dot(delta,frame.ax[0]), dot(delta,frame.ax[2])];
  };
  const uprights: Piece[] = [];
  for (const side of [-1,1]) {
    const post = pieces.find(p=>{
      if (p.kind!=='post' || tilted(p) || p.tree || p.inactive) return false;
      const [x,z]=inFrame(p), [d,h]=sizeOf(p);
      const clearance=side*x-width/2-d/2;
      return clearance>=-.02 && clearance<=.15 && Math.abs(z)<=d/2 &&
        p.y-h/2 <= panel.y-height/2+.05 && p.y+h/2>=top-.05;
    });
    if (!post) return [];
    uprights.push(post);
  }
  const header = pieces.find(p=>{
    if (p.inactive || p.gear || tilted(p) || !(p.kind==='beam' || p.kind==='plank')) return false;
    const shape=obb(p);
    if (Math.abs(dot(shape.ax[0],frame.ax[0]))<.995) return false;
    const [x,z]=inFrame(p);
    return Math.abs(z)<=shape.h[2] && uprights.every(post=>{
      const [d,h]=sizeOf(post);
      return Math.abs(post.y+h/2-(p.y-shape.h[1]))<=.05 &&
        Math.abs(inFrame(post)[0]-x) <= shape.h[0]+d/2-.05;
    });
  });
  return header ? [...uprights,header] : [];
}

export function fixtureFeet(p: Piece, pieces: Piece[], terrain: Box[]): Piece[] | null {
  if (!p.gear || p.inactive || p.gear.kind === 'contact' || ring(p.gear.kind) || looseGear(p.gear.kind)) return null;
  const shape = obb(p), base = shape.c[1] - aabbHalf(shape)[1];
  if (p.gear.drop || p.gear.endHeight || (p.gear.sections && trestles(p).length)) {
    if (base < (p.gear.drop ?? 0) + (p.gear.endHeight ?? 0) - SEAT) return [];
    const legs: Piece[] = [];
    for (const [x, y, z] of trestles(p)) {
      const support = pieces.find(q => {
        if (q.gear || q.tree || q.sling || q.inactive || isTrap(q.kind)) return false;
        const box = obb(q), h = aabbHalf(box);
        return Math.abs(q.y + h[1] - y) < .03 && Math.abs(q.x-x) < h[0]+.015 && Math.abs(q.z-z) < h[2]+.015;
      });
      if (!support) return [];
      legs.push(support);
    }
    return legs;
  }
  if (base <= groundUnder(shape, terrain) + SEAT) return null;
  return pieces.filter(q => {
    if (q === p || q.id === p.id || q.inactive || q.gear || q.sling || q.tree || isTrap(q.kind)) return false;
    const host = obb(q);
    return Math.abs(host.c[1] + aabbHalf(host)[1] - base) <= SEAT && overlaps(flat(shape),flat(host));
  });
}
export const footError = (p: Piece, pieces: Piece[], terrain: Box[]) =>
  fixtureFeet(p,pieces,terrain)?.length === 0 ? (p.gear?.drop || p.gear?.endHeight || p.gear?.sections) ? 'Restore the posts under the sloped rails' : 'Rest the ' + fittings[p.gear!.kind].label.toLowerCase() + ' on ground or a support' : null;
/** Height of the top surface at a point, for placing people. They stand under a roof, not on it. With `under`, only what lies no higher than that. */
export function surfaceAt(x: number, z: number, pieces: Piece[], terrain: Box[], r = 0.12, under = Infinity): number {
  const o: OBB = { c: [x, 0, z], h: [r, 1, r], ax: WORLD };
  let y = groundUnder(o, terrain);
  for (const q of pieces) {
    if (q.inactive || q.tree || animal(q.gear?.kind) || ring(q.gear?.kind) || isTrap(q.kind) || q.kind === 'roof' || (!q.cut && (Math.abs(q.x - x) > 2 || Math.abs(q.z - z) > 2))) continue;
    for (const b of solids(q)) { const top = b.c[1] + aabbHalf(b)[1]; if (top > y && top <= under && overlaps(o, flat(b))) y = top; }
  }
  return y;
}

export interface ContactSpot { a: string; b: string; p: V3 }
export function contacts(pieces: Piece[], terrain: Box[]): ContactSpot[] {
  const out: ContactSpot[] = [], bs = pieces.map(obb), hs = bs.map(aabbHalf);
  for (let i = 0; i < pieces.length; i++) {
    if (animal(pieces[i].gear?.kind) || ring(pieces[i].gear?.kind) || isTrap(pieces[i].kind) || pieces[i].tree || pieces[i].cargo || pieces[i].round) continue;
    // The trigger is a removable hold-back, independent of both load-bearing lines.
    if (pieces[i].sling) {
      out.push({ a: pieces[i].id, b: 'ground', p: [...bs[i].c] });
      continue;
    }
    const base = bs[i].c[1] - hs[i][1];
    if (Math.abs(base - groundUnder(bs[i], terrain)) < TOUCH) out.push({ a: pieces[i].id, b: 'ground', p: usesEdgeFoot(pieces[i]) ? groundSeat(bs[i]) : [bs[i].c[0], base, bs[i].c[2]] });
    for (let j = i + 1; j < pieces.length; j++) {
      if (animal(pieces[j].gear?.kind) || ring(pieces[j].gear?.kind) || pieces[j].tree || pieces[j].cargo || pieces[j].round || pieces[j].sling || isTrap(pieces[j].kind) || [0, 1, 2].some(k => Math.abs(bs[i].c[k] - bs[j].c[k]) > hs[i][k] + hs[j][k] + TOUCH)) continue;
      const p = touch(bs[i], bs[j]);
      if (p) out.push({ a: pieces[i].id, b: pieces[j].id, p });
    }
  }
  return out;
}
export const LOOSE: readonly Kind[] = ['rocks', 'gate', 'bridge', 'steps', 'stairs'];
/** Wood ties to wood with rope or iron. Stone beds onto stone with mortar. Gates and drawbridges carry their own frames. */
export function canFasten(s: ContactSpot, kindOf: (id: string) => Kind | undefined): boolean {
  const a = kindOf(s.a), b = s.b === 'ground' ? undefined : kindOf(s.b);
  if (!a || (s.b !== 'ground' && !b) || [a, b].some(k => k && (LOOSE.includes(k) || isTrap(k)))) return false;
  return !b || isStone(a) === isStone(b);
}
/** The kinds of fastening that suit a pair: first is the default. */
export const fastenKinds = (a: Kind | undefined, b: Kind | undefined): FastenKind[] => (isStone(a) || isStone(b) ? ['mortar'] : ['rope', 'iron']);
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

const ringClear = (s: Scenario, o: OBB) => {
  const within = (b: V3) => closest(o,{c:[b[0],o.c[1],b[2]],h:[0,0,0],ax:WORLD},0).d < s.ring;
  return within(s.bell) || (s.watchBell && within(s.watchBell));
};
// The rack hangs just outside the wall. Its two hooks must rest on the
// same course. The crossbar carries a pull cord down the defended side.
export const RACK = { front: 0.52, hooks: [-0.78, 0.78], depth: 0.69, cord: 1.55 };
export const rackSupport = (kind: Kind) => ['stone', 'block', 'post', 'beam', 'plank', 'merlon'].includes(kind);
export const rampart = (t: Box) => t.as === 'parapet' || t.as === 'wall' || (t.as === 'tower' && !t.roof);
export function hooked(p: Piece, pieces: Piece[], terrain: Box[]) {
  const o = obb(p), lip = p.y - o.h[1];
  if (lip < 0.48 || tilted(p)) return false;
  return RACK.hooks.every(x => {
    const foot = add(o.c, rot(pieceQ(p), [x, -o.h[1], -RACK.depth]));
    const bears = (b: OBB) => Math.abs(b.c[1] + b.h[1] - lip) < 0.04 &&
      [0, 2].every(i => Math.abs(dot(sub(foot, b.c), b.ax[i])) < b.h[i] + 0.005);
    return terrain.some(t => rampart(t) && bears(boxObb(t))) ||
      pieces.some(q => rackSupport(q.kind) && !tilted(q) && bears(obb(q)));
  });
}
/** Nothing rests on top of a trunk, up in the crown. */
const inTree = (o: OBB, s: Scenario) => s.terrain.some(t => t.as === 'tree' && overlaps(flat(o), flat(boxObb(t))));
/** A moat runs up against rock and walls, and a little way under them, so that nobody slips by. What lies open has to be level. */
function diggable(p: Piece, terrain: Box[]): boolean {
  let open = 0; const h = SPEC.moat.size[0] / 2;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    const y = groundUnder({ c: [p.x + (i - 2.5) / 3 * h, 0, p.z + (j - 2.5) / 3 * h], h: [0.02, 1, 0.02], ax: WORLD }, terrain); if (y < 0.03) open++; else if (y < 1.2) return false;
  }
  return open > 2;
}
/** Where the ground for building ends behind the bell: a little way into the cliff, so that a wall can close up against the rock,
 * or right at the edge of the land where there is only the sea. */
export const backOf = (yard: Rect, land?: Scenario['land']) => yard.z0 - (land === 'sea' ? 0 : 1);
/** How much of a section of moat has to lie inside the build area, m. */
const REACH = 0.35;
/** Whether a piece reaches past the ground it may be built on. */
export function zoneError(p: Piece, s: Scenario, h = aabbHalf(obb(p))): string | null {
  const trap = isTrap(p.kind), zone = trap && p.kind !== 'moat' ? { x0: s.yard.x0, x1: s.yard.x1, z0: s.yard.z0, z1: s.entry.z0 } : s.build;
  if (p.kind === 'moat') h = [REACH - h[0], h[1], REACH - h[2]];
  return p.x - h[0] < zone.x0 - 0.01 || p.x + h[0] > zone.x1 + 0.01 || p.z - h[2] < zone.z0 - 0.01 || p.z + h[2] > zone.z1 + 0.01
    ? trap && p.kind !== 'moat' ? 'Outside the yard' : 'Outside the build area' : null;
}
/** Three floors with battlements on them. Hooks on a wall may hang a little higher. */
export const HIGHEST = 10;
/** Whether something level is under the whole foot of a flight of stairs that does not start on the ground. */
export function footing(p: Piece, pieces: Piece[], terrain: Box[]): boolean {
  const o = obb(p), base = o.c[1] - aabbHalf(o)[1], under = pieces.filter(q => q.id !== p.id && !q.inactive && !isTrap(q.kind) && q.kind !== 'roof' && !isStairs(q.kind) && SPEC[q.kind].mat !== 'engine' && Math.abs(q.y + aabbHalf(obb(q))[1] - base) < 0.04);
  return [-0.8, 0, 0.8].every(i => [-0.9, -0.45, 0, 0.45, 0.9].every(k => {
    const c = add(o.c, rot(pieceQ(p), [i * o.h[0], 0, k * o.h[2]])), at: OBB = { c: [c[0], 0, c[2]], h: [0.08, 1, 0.08], ax: WORLD };
    return Math.abs(groundUnder(at, terrain) - base) < 0.04 || under.some(q => overlaps(at, flat(obb(q))));
  }));
}
/** Why a piece cannot go here, or null. `rubble` blocks new pieces in survival. */
export function placementError(p: Piece, pieces: Piece[], s: Scenario, rubble: Rubble[] = [], mode: 'place' | 'restore' | 'load' = 'place'): string | null {
  const invalid = cutError(p) || gearIssue(p) || roofError(p);
  if (invalid) return invalid;
  if (p.postHeight !== undefined && (p.kind !== 'post' || p.tree || !POST_HEIGHTS.some(h => h === p.postHeight))) return 'Invalid post height';
  const o = obb(p), h = aabbHalf(o), trap = isTrap(p.kind);
  const outside = zoneError(p, s, h), e = s.entry;
  if (outside) return outside;
  // Plans saved before this rule keep the sections they have. They only lie unseen under the hill.
  if (p.kind === 'moat' && mode === 'place' && (p.x + h[0] < s.yard.x0 + REACH - 0.01 || p.x - h[0] > s.yard.x1 - REACH + 0.01 || p.z + h[2] < s.yard.z0 + REACH - 0.01)) return 'Solid rock. The moat can end at the foot of the cliff';
  // A rope join hangs in its lines, so nothing but the ground is in its way.
  if (ring(p.gear?.kind)) return p.y - h[1] < -0.02 ? 'Below the ground' : s.terrain.some(t => t.as !== 'tree' && overlaps(o, boxObb(t))) ? 'The rope join is inside a wall or rock' : null;
  if (p.tree && (p.kind !== 'post' || p.sling || tilted(p) || Math.abs(p.y - 2.4 - groundUnder(o, s.terrain)) > .04)) return 'Tree anchors need bare ground';
  if (p.mounted && (p.kind !== 'logroll' || !hooked(p, pieces, s.terrain))) return 'Rest both hooks on a level wall edge';
  if ((!p.cut || p.kind === 'wedge') && p.y + h[1] > (p.mounted ? HIGHEST + 1.1 : HIGHEST)) return 'Too high';
  const base = p.y - h[1];
  if (base < s.bell[1] + 2.4 && ringClear(s, o)) return 'Keep the capture ring clear';
  if (overRect(e, o.c, h)) return 'Keep the raider entry clear';
  if (base < -0.02) return 'Below the ground';
  // Existing saves may contain elevated houses. Preserve them on load,
  // but require a real foundation for every new placement and drag.
  if (mode !== 'restore' && p.kind === 'house' && base > groundUnder(o, s.terrain) + .03)
    return 'Houses need ground. Select a house to upgrade it.';
  if (trap && !p.mounted && p.kind !== 'moat' && (base > groundUnder(o, s.terrain) + 0.03 || (base > 0.5 && !s.fixed))) return 'Traps go on open ground';
  // A saved list may name the stairs before the floor they stand on. In battle they fall if nothing holds them.
  if (isStairs(p.kind) && base > groundUnder(o, s.terrain) + 0.03 && (p.kind === 'steps' || (mode === 'place' && !footing(p, pieces, s.terrain)))) return 'Stairs stand on the ground or on a level floor';
  if (p.kind === 'moat') {
    if (p.yaw % 90 || tilted(p)) return 'A moat runs straight along the yard';
    if (Math.abs(base) > 0.03 || !diggable(p, s.terrain)) return 'Dig a moat in level ground';
    if (waterOf(s, pieces.filter(q => q.id !== p.id)).some(m => overRect(m, o.c, h, 0.03))) return 'There is water here already';
    if ((s.engines ?? []).some(e => Math.abs(e.x - p.x) < 3 && Math.abs(e.z - p.z) < 3)) return 'Too close to their siege engines';
  }
  for (const m of waterOf(s, pieces)) if (p.kind !== 'moat' && overRect(m, o.c, h, 0.03) && !p.mounted && (trap || !['beam', 'plank', 'bridge'].includes(p.kind)) && base < 1) return 'That would fall in the moat';
  if (inTree(o, s)) return 'A tree is in the way';
  if (p.kind !== 'moat') for (const t of s.terrain) if (overlaps(o, boxObb(t))) return t.as ? 'The castle is in the way' : 'Embedded in rock';
  for (const q of pieces) {
    if (q.id === p.id || ring(q.gear?.kind)) continue;
    if (q.kind === 'moat' || (p.kind === 'moat' && ['beam', 'plank', 'bridge'].includes(q.kind))) continue; // the water has had its say, and timber may lie across it
    const b = obb(q), t = trap ? p : isTrap(q.kind) ? q : null;
    if (!p.cut && !q.cut && (Math.abs(b.c[0] - o.c[0]) > 4 || Math.abs(b.c[2] - o.c[2]) > 4)) continue;
    // Oil lies flat, so timber held clear of it may hang over it: a brazier on its deck, ready to tip.
    const over = t === p ? q : p;
    if (t?.kind === 'oil' && SPEC[over.kind].mat === 'wood' && over.y - aabbHalf(t === p ? b : o)[1] >= t.y + 0.5) continue;
    if (t && !t.mounted ? (t === p ? q.y - aabbHalf(b)[1] : base) < t.y + (t.kind === 'sand' ? SPEC.sand.size[1] / 2 - 0.01 : 1.8) && overlaps(flat(o), flat(b)) : overlaps(o, b)) return `Overlaps ${label(q.id)}`;
  }
  for (const r of rubble) if (overlaps(o, rubbleObb(r))) return 'Rubble is in the way';
  return null;
}
export const rubbleObb = (r: Rubble): OBB => ({
  c: r.p,
  h: r.kind === 'log' ? [r.dims[0], r.dims[1] / 2, r.dims[0]] : [r.dims[0] / 2, r.dims[1] / 2, r.dims[2] / 2],
  ax: [rot(r.q, WORLD[0]), rot(r.q, WORLD[1]), rot(r.q, WORLD[2])],
});
// Budget for bodies on screen, including the riders spawned with each Dornak.
export const SANDBOX_TEAM_LIMIT = 240;
export const defenderCount = (units: readonly Unit[], except?: string) =>
  units.reduce((n, v) => n + (v.id === except ? 0 : raidBodies(v.kind)), 0);
export const blueprintUnitLimit = (s: Scenario) => s.id === 'sandbox' ? SANDBOX_TEAM_LIMIT : 60;

/** Why a defender cannot stand here, or null. */
export function unitError(u: Unit, pieces: Piece[], units: Unit[], s: Scenario): string | null {
  if (s.id === 'sandbox' && defenderCount(units, u.id) + raidBodies(u.kind) > SANDBOX_TEAM_LIMIT)
    return `The yard has room for ${SANDBOX_TEAM_LIMIT} defenders including riders`;
  if (s.convoy && u.z < -7.45) return 'Keep the cart road clear';
  if (s.crew !== undefined && units.filter(v => v.id !== u.id).length >= s.crew) return s.id === 'survival' ? `Your walls shelter ${s.crew}. Build more castle to make room` : `Only ${s.crew} defenders here`;
  if (u.x < s.yard.x0 || u.x > s.yard.x1 || u.z < s.yard.z0) return 'Outside the yard';
  if (!inRect(s.build, u.x, u.z) && Math.hypot(u.x - s.bell[0], u.z - s.bell[2]) > s.ring + 1.5 && (!s.watchBell || Math.hypot(u.x-s.watchBell[0],u.z-s.watchBell[2])>s.ring+1.5)) return 'Outside the build area';
  if (waterOf(s, pieces).some(m => inRect(m, u.x, u.z)) && u.y < 0.1) return 'That is in the moat';
  const {size, r, hh} = bodyShape(u.kind);
  const body: OBB = s.id==='sandbox' && (size>=2 || u.kind==='warg' || u.kind==='zombear')
    ? { c:[u.x,u.y+hh+r+.05,u.z], h:[r,hh+r-.05,r], ax:WORLD }
    : { c: [u.x, u.y + 0.95, u.z], h: [0.24, 0.85, 0.24], ax: WORLD };
  if (inTree(body, s)) return 'A tree is in the way';
  for (const t of s.terrain) if (overlaps(body, boxObb(t))) return t.as ? 'The castle is in the way' : 'Embedded in rock';
  for (const q of pieces) if (!isTrap(q.kind) && !ring(q.gear?.kind) && overlaps(body, obb(q))) return `${label(q.id)} is in the way`;
  if (pieces.some(q => SPEC[q.kind].mat === 'engine' && Math.abs(q.y + aabbHalf(obb(q))[1] - u.y) < 0.1 && overlaps(flat(body), flat(obb(q))))) return 'Nobody can stand on an engine';
  if (units.some(v => v.id !== u.id && Math.abs(v.y - u.y) < 1.5 && Math.hypot(v.x - u.x, v.z - u.z) < (s.id==='sandbox' ? Math.max(.6, r + bodyShape(v.kind).r) : .6))) return 'Someone already stands there';
  if (s.posts && u.kind !== 'villager') { const why = postError(u, pieces, s); if (why) return why; }
  return null;
}
const BUILT = (q: Piece) => !q.tree && !q.sling && !q.cargo && !isTrap(q.kind) && SPEC[q.kind].mat !== 'engine';
/** Ground that came built with the yard counts as castle, except a courtyard floor. */
const MADE = (t: Box) => !!t.post || (!!t.as && t.as !== 'court' && t.as !== 'tree' && t.as !== 'hill');
/** Defenders fight from the castle: archers on it, guards on it or by a gate, masons beside it. */
function postError(u: Unit, pieces: Piece[], s: Scenario): string | null {
  const built = pieces.filter(BUILT), made = s.terrain.filter(MADE), floor = surfaceAt(u.x, u.z, [], s.terrain.filter(t => !MADE(t))), top = surfaceAt(u.x, u.z, built.filter(q => q.kind !== 'steps' && q.kind !== 'stairs'), s.terrain, 0.12, u.y + 0.05); // stairs are for climbing, not a post
  const up = u.y - floor, onTop = up >= 0.95 && Math.abs(top - u.y) < 0.05;
  // ponytail: a piece is "near" by centre distance less its longest half side, close enough for 2 m
  const near = (q: Piece, m: number) => { const h = aabbHalf(obb(q)); return Math.hypot(q.x - u.x, q.z - u.z) - Math.max(h[0], h[2]) <= m; };
  const nearBox = (t: Box, m: number) => Math.hypot(Math.max(0, Math.abs(u.x - t.c[0]) - t.h[0]), Math.max(0, Math.abs(u.z - t.c[2]) - t.h[2])) <= m;
  if (u.kind === 'archer' || u.kind === 'longbow' || u.kind === 'crossbow') return onTop ? null : 'Archers shoot from the castle. Put them on a deck, wall or tower.';
  if (u.kind === 'guard' || u.kind === 'knight' || u.kind === 'vanguard' || u.kind === 'demolitionist') return onTop || (up < 0.05 && built.some(q => canLift(q) && near(q, 2))) ? null : 'Guards hold the walls or a gate. Put them up top, or next to a gate.';
  if (u.kind === 'mountainMage') return onTop || up < .05 && built.some(q => near(q, 3.5)) ? null : 'A mountain mage fights from the castle. Put him on stone or on the ground beside your walls.';
  if (u.kind === 'pikeman') return onTop || (up < .05 && built.some(q => near(q, 3.5))) ? null : 'Pikemen hold the ways into the castle. Put them within a few steps of a wall or a gate.';
  return built.some(q => near(q, 2)) || made.some(t => nearBox(t, 2)) ? null : 'Masons work beside the castle. Put them next to something you built.';
}

/** Validates untrusted JSON. Throws with a readable reason. Version 1 designs load with no defenders. */
export const fasteningKey = (f: Fastening) => f.cable ? 'cable:' + f.id : pairKey(f.a,f.b);
export const fasteningMembers = (f: Fastening) => Array.from(new Set([f.a, f.b, ...wheels(f.cable).map(w=>w.id)])).filter(id=>id!=='ground');
export const cableHost = (p: Piece) => !animal(p.gear?.kind) && !p.fixed && !p.sling && !p.cargo &&
  ['post','beam','plank','brace','stone','block','merlon'].includes(p.kind);
export const canTilt = (p: Piece) => cableHost(p) && !p.tree && (!p.gear || liquid(p.gear.kind)) && !p.mounted;
// Stock wall braces have always used a centred ground joint. Moving it to
// the tip changes the leverage and failure timing of existing fortifications.
// The Designer records custom-cut braces with their actual dimensions.
export const usesEdgeFoot = (p: Piece) => tilted(p) && canTilt(p) && (p.kind !== 'brace' || !!p.cut);
// Midpoint of the lowest contacting edge. A rotated piece no longer
// bears directly below its centre. Ignore tiny roundoff at right angles.
export function groundSeat(o: OBB): V3 {
  return o.ax.reduce((v, axis, i) => Math.abs(axis[1]) < 1e-7 ? v :
    add(v, mul(axis, -Math.sign(axis[1]) * o.h[i])), o.c);
}
export const knotAt = (p:Piece, point:V3) => add([p.x,p.y,p.z],rot(pieceQ(p),point));
export const MAX_SLACK = 6;
export function payoutError(f: Fastening) {
  const r = f.rig;
  if (r?.payout === undefined) return null;
  if (!f.cable || r.mode !== 'wire' || !r.wire || r.lift || r.weight || !Number.isFinite(r.payout) ||
      r.payout < .05 || r.payout + (f.cable.slack ?? 0) > MAX_SLACK)
    return 'Reduce initial slack to leave room for the tripwire (6 m total).';
  return null;
}
export function cableError(f: Fastening, pieces: Piece[]): string | null {
  const c = f.cable;
  if (!c || f.kind !== 'rope' || f.a === f.b)
    return 'Choose a different part for each point';
  if ((c.via !== undefined && !c.via?.id) ||
      (c.more !== undefined && (!c.via || !Array.isArray(c.more) || c.more.some(w=>!w?.id))))
    return 'Invalid pulley path';
  if (c.material !== undefined && c.material !== 'rope' && c.material !== 'chain') return 'Invalid cable material';
  if (c.slack !== undefined && (!Number.isFinite(c.slack) || c.slack < 0 || c.slack > MAX_SLACK)) return 'Invalid rope slack';
  const pay = payoutError(f);
  if (pay) return pay;
  let last:V3 | undefined;
  const knots = [{id:f.a,point:c.a},...wheels(c),{id:f.b,point:c.b}];
  const used = new Set<string>();
  for (const {id,point} of knots) {
    const p = pieces.find(q=>q.id===id);
    if (!p || !cableHost(p)) return 'Attach the rope to timber or stone';
    if (ring(p.gear?.kind) && wheels(c).some(w=>w.id===id)) return 'Put the pulley on a part, not on a rope join';
    const dims=sizeOf(p);
    if(!Array.isArray(point) || point.length!==3 || !point.every((n,i)=>Number.isFinite(n)&&Math.abs(n)<=dims[i]/2+.002))
      return 'Keep the knot on the part';
    const key = JSON.stringify([id,...point]);
    if (used.has(key)) return 'Choose a different point for each pulley or knot';
    used.add(key);
    const at=knotAt(p,point);
    if (last && Math.hypot(...sub(at,last)) < .05) return 'Move the knots farther apart';
    last=at;
  }
  return null;
}
export function deckFoot(p: Piece): V3 {
  const [length, thickness] = sizeOf(p);
  return [(p.roll ?? 0) < 0 ? length / 2 : -length / 2, -thickness / 2, 0];
}
export function groundDeckAngle(f: Fastening, part?: Piece) {
  return f.hinge && f.b === 'ground' && part?.kind === 'plank' && !part.gear ? Math.abs(part.roll ?? 0) : undefined;
}
export function stopError(f: Fastening, part?: Piece) {
  const stops = f.stops;
  if (stops === undefined) return null;
  if (!stops || typeof stops !== 'object' || Array.isArray(stops) || (stops.free !== undefined && stops.free !== true))
    return 'Invalid joint stops';
  if ('axes' in stops) {
    return f.pivot && !('min' in stops || 'max' in stops) && Array.isArray(stops.axes) && stops.axes.length === 3 &&
      [...stops.axes].every(n => Number.isFinite(n) && n >= 0 && n <= 180) ? null : 'Invalid swivel stops';
  }
  const angle = groundDeckAngle(f, part);
  if (!f.hinge || !Number.isFinite(stops.min) || !Number.isFinite(stops.max) ||
      stops.min < (angle === undefined ? -180 : 0) || stops.max > 180 || stops.min >= stops.max)
    return 'Invalid hinge stops';
  return !stops.free && (stops.min > (angle ?? 0) || stops.max < (angle ?? 0))
    ? 'Keep the start angle between the hinge stops' : null;
}
function hingeError(pieces: Piece[], f: Fastening, s: Scenario) {
  if (f.stops !== undefined) {
    const issue = stopError(f, pieces.find(p => p.id === f.a));
    if (issue) return issue;
  }
  if (!f.hinge || f.b !== 'ground') return null;
  const part = pieces.find(p => p.id === f.a);
  if (!part || part.kind !== 'plank' || part.gear) return null;
  if (part.pitch || Math.abs(part.roll ?? 0) > 90) return 'A ground hinge needs a level edge';
  const [x, y, z] = knotAt(part, deckFoot(part));
  return waterOf(s, pieces).some(m => inRect(m, x, z)) || Math.abs(surfaceAt(x,z,[],s.terrain) - y) >= TOUCH
    ? 'Place the hinge end on solid ground' : null;
}
export const lockedCastle = (s: Scenario) => !!s.fixed && s.id !== 'sandbox';

export function parseBlueprint(raw: unknown, scenarios: Record<string, Scenario>, pending?: ReadonlySet<string>): Blueprint {
  const fail = (m: string): never => { throw new Error(m); };
  const b = raw as Blueprint, num = (...n: unknown[]) => n.every(Number.isFinite);
  if (!b || typeof b !== 'object' || ![1, 2].includes(b.version as number)) fail('Not a Last Bell blueprint');
  if (typeof b.scenario !== 'string' || !Object.hasOwn(scenarios, b.scenario)) fail('Unknown challenge');
  const s = scenarios[b.scenario];
  if (b.scenarioVersion !== s.version) fail(`Made for version ${String(b.scenarioVersion)} of this challenge, this is version ${s.version}`);
  if (!Number.isSafeInteger(b.seed)) fail('Bad seed');
  if (!Array.isArray(b.pieces) || !Array.isArray(b.fastenings) || b.pieces.length > 1200 || b.fastenings.length > 5000) fail('Bad piece list');
  const castle = s.fixed ? s.starter.pieces.filter(p => p.fixed) : [], ids = new Map<string, Kind>(castle.map(p => [p.id, p.kind])), pieces: Piece[] = [...castle]; // a fixed castle comes from the yard, never from the file
  for (const p of b.pieces) {
    if (s.fixed && p?.fixed) continue;
    if (!p || typeof p.id !== 'string' || typeof p.kind !== 'string' || !Object.hasOwn(SPEC, p.kind)) fail('Bad piece');
    if (!new RegExp(`^${p.kind}-\\d{1,5}$`).test(p.id) || ids.has(p.id)) fail('Bad or repeated piece id');
    const required = buildKind(p);
    if (!s.allowed.includes(required)) fail(`${SPEC[required].name}s are not available in this challenge`);
    if (!num(p.x, p.y, p.z, p.yaw, p.pitch ?? 0, p.roll ?? 0, p.wear ?? 0)) fail(`Bad position for ${p.id}`);
    const q: Piece = { id: p.id, kind: p.kind, x: p.x, y: p.y, z: p.z, yaw: p.yaw };
    const badCut = cutError(p) || gearIssue(p) || rimError(p) || spikeError(p) || roofError(p);
    if (badCut) fail(badCut);
    if (p.cut) q.cut = [...p.cut];
    if (p.sawn) q.sawn = true;
    if (p.round) q.round = true;
    if (p.rim) q.rim = [...p.rim];
    if (p.spikes) q.spikes = p.spikes;
    if (p.span) q.span = [...p.span];
    if (p.slate) q.slate = true;
    if(p.gear) q.gear=structuredClone(p.gear);
    if(typeof p.assembly==='string' && /^rig-\d{1,10}$/.test(p.assembly)){
      q.assembly=p.assembly;
      if(p.inactive===true&&s.id==='survival')q.inactive=true;
      if(typeof p.designName==='string')q.designName=p.designName.slice(0,40);
    }
    if (typeof p.group === 'string' && /^(set-\d{1,10})?$/.test(p.group)) q.group = p.group;
    if (p.mounted === true) q.mounted = true;
    if (p.pegged === true && (p.kind === 'plank' || p.kind === 'post')) q.pegged = true;
    if (p.postHeight !== undefined) q.postHeight = p.postHeight;
    if (p.tree === true) {
      if (lockedCastle(s) || !s.allowed.includes('logroll') || p.kind !== 'post') fail('Tree anchors are unavailable here');
      q.tree = true;
    }
    if (p.cargo !== undefined) {
      if (typeof p.cargo !== 'string' || !p.cargo || p.kind !== 'stone') fail('Invalid load stone');
      q.cargo = p.cargo;
    }
    if (p.sling) {
      if (lockedCastle(s) || !s.allowed.includes('logroll') || !['beam','stone','plank'].includes(p.kind) ||
          typeof p.sling.left !== 'string' || typeof p.sling.right !== 'string') fail('Invalid suspended load');
      q.sling = { left: p.sling.left, right: p.sling.right };
      if (p.sling.deadfall !== undefined) {
        if (p.sling.deadfall !== 'grate' && p.sling.deadfall !== 'chute') fail('Invalid deadfall');
        q.sling.deadfall = p.sling.deadfall;
      }
      if (p.sling.rear !== undefined) {
        if (typeof p.sling.rear !== 'string' || !p.sling.rear) fail('Invalid latch post');
        q.sling.rear = p.sling.rear;
      }
    }
    if (p.pitch) { if (!canTilt(q) || Math.abs(p.pitch) > 90) fail(`${label(p.id)} cannot be tilted`); q.pitch = p.pitch; }
    if (p.roll) { if (p.kind !== 'brace' && p.kind !== 'wedge' && !(canTilt(q) && Math.abs(p.roll) <= 180)) fail(`${label(p.id)} cannot be tilted`); q.roll = p.roll; }
    if (p.rise !== undefined) { if (p.kind !== 'stairs' || !Number.isInteger(p.rise) || p.rise < RISE.min || p.rise > RISE.max) fail(`Bad step count for ${p.id}`); q.rise = p.rise; }
    if (p.warp!==undefined){
      if(!Array.isArray(p.warp)||p.warp.length!==4||!p.warp.every(Number.isFinite)||
        !['beam','plank','brace','post'].includes(q.kind)||p.warp[3]<0||p.warp[3]>1||
        Math.hypot(...p.warp.slice(0,3))>.3||p.warp[shapeOfPart(q)==='log'?1:0]!==0)fail('Invalid timber bend');
      q.warp=[...p.warp];
    }
    if (p.wear) q.wear = Math.min(0.95, Math.max(0, p.wear));
    // Rebuild plans can now be occupied. Validate their geometry here and
    // check conflicts against the actual yard only when putting them back.
    const err = placementError(q, pending?.has(q.id) && !q.mounted ? [] : pieces, s, [], 'load');
    if (err) fail(`${label(p.id)}: ${err}`);
    ids.set(p.id, p.kind);
    pieces.push(q);
  }
  const unsupported = suspensionError(pieces);
  if (unsupported) fail(unsupported);
  const suspended = new Set(pieces.filter(p => p.sling).map(p => p.id));
  const touching = new Set(contacts(pieces, s.terrain).filter(c => canFasten(c, i => ids.get(i))).map(c => pairKey(c.a, c.b)));
  const seen = new Set<string>(), fastenings: Fastening[] = [];
  const tieIds = new Set<string>(), repeated = new Set<string>();
  for (const f of b.fastenings) if (f) {
    if (tieIds.has(f.id)) repeated.add(f.id);
    tieIds.add(f.id);
  }
  if (lockedCastle(s)) fastenings.push(...s.starter.fastenings); else for (const f of b.fastenings) {
    if (!f || typeof f.id !== 'string' || typeof f.a !== 'string' || typeof f.b !== 'string' || typeof f.kind !== 'string' || !Object.hasOwn(FASTEN_COST, f.kind)) fail('Bad fastening');
    const rig = f.kind === 'rope' && cleanRig(f.rig);
    if (f.hinge !== undefined && (f.hinge !== true || f.kind !== 'iron' || f.pivot || f.cable || f.rig)) fail('Invalid hinge');
    const issue = hingeError(pieces, f, s);
    if (issue) fail(issue);
    if (f.pivot !== undefined && (f.pivot !== true || f.kind !== 'iron' || f.cable || f.rig)) fail('Invalid pivot');
    if (payoutError(f)) fail('Invalid tripwire payout');
    if (f.rig?.wire !== undefined && (!rig || !rig.wire || !ids.has(f.a) || wireError(pieces.find(p=>p.id===f.a)!,s,rig))) fail('Invalid tripwire');
    if (f.cable !== undefined) {
      const error = cableError(f,pieces);
      if (error) fail(error);
      if (!f.id || repeated.has(f.id)) fail('Duplicate cable id');
      const c = f.cable;
      fastenings.push({id:f.id,a:f.a,b:f.b,kind:'rope',cable:{...(c.material && {material:c.material}),
        ...withWheels({a:c.a,b:c.b},wheels(c).map(({id,point})=>({id,point}))),...(c.slack && {slack:c.slack})}, ...(rig && {rig})});
      continue;
    }
    const k = pairKey(f.a, f.b);
    if (!touching.has(k) || seen.has(k)) fail('A fastening joins pieces that do not touch');
    if (suspended.has(f.a) || suspended.has(f.b)) {
      if (f.b !== 'ground' || f.kind !== 'rope') fail('Suspended loads need a release rope');
    } else if (!fastenKinds(ids.get(f.a), ids.get(f.b)).includes(f.kind)) fail('That fastening does not suit those pieces');
    seen.add(k);
    fastenings.push({ id: f.id, a: f.a, b: f.b, kind: f.kind, ...(f.pivot && {pivot:true}), ...(f.hinge && {hinge:true}), ...(f.stops && { stops: structuredClone(f.stops) }), ...(rig && { rig }) });
  }
  const units: Unit[] = [];
  if (b.units !== undefined && (!Array.isArray(b.units) || b.units.length > blueprintUnitLimit(s))) fail('Bad defender list');
  for (const u of b.units ?? []) {
    if (!u || typeof u.id !== 'string' || typeof u.kind !== 'string' || !Object.hasOwn(UNIT_SPEC, u.kind) || !new RegExp(`^${u.kind === 'ladder' ? 'ladderman' : u.kind}-\\d{1,3}$`).test(u.id) || units.some(v => v.id === u.id)) fail('Bad defender');
    if (!(s.units ?? []).includes(u.kind)) fail(`${UNIT_SPEC[u.kind].name}s are not available in this challenge`);
    if (!num(u.x, u.y, u.z, u.yaw)) fail(`Bad position for ${u.id}`);
    const v: Unit = { id: u.id, kind: u.kind, x: u.x, y: u.y, z: u.z, yaw: u.yaw }, err = unitError(v, pieces, units, s);
    if (err) fail(`${label(u.id)}: ${err}`);
    units.push(v);
  }
  const badCord=cordIssue(pieces,fastenings); if(badCord)fail(badCord);
  return { version: 2, scenario: b.scenario, scenarioVersion: b.scenarioVersion, seed: s.seed, pieces, fastenings, units, rubble: [] }; // the yard decides its luck, not the file
}
/** Check both ends on import and after editing. A supported load can be left
 * unlatched to swing at the start, but must never dangle from a missing tree. */
export function suspensionError(pieces: Piece[]): string | null {
  const occupied = new Set<string>();
  for (const p of pieces) {
    if (p.cargo !== undefined) {
      const deck = pieces.find(q => q.id === p.cargo);
      if (!deck?.sling?.deadfall || p.kind !== 'stone' || p.sling || p.fixed || p.mounted || p.tree)
        return 'A load stone needs its own drop grate or rock chute';
      const yaw = deck.yaw * Math.PI / 180, dx = p.x-deck.x, dz = p.z-deck.z;
      if (Math.abs(p.y - deck.y - .34) > .01 || Math.abs(dx*Math.cos(yaw) - dz*Math.sin(yaw)) > .99 ||
          Math.abs(dx*Math.sin(yaw) + dz*Math.cos(yaw)) > .17)
        return 'Keep loose stones on their deck';
    }
    if (!p.sling) continue;
    if (!['beam','stone','plank'].includes(p.kind) || p.tree || p.mounted) return 'Invalid suspended load';
    const {left, right} = p.sling;
    const a = pieces.find(t => t.id === left), b = pieces.find(t => t.id === right);
    if (!a || !b || left === right || a.kind !== 'post' || b.kind !== 'post' || a.fixed || b.fixed)
      return 'Choose two different tree anchors or posts';
    if (occupied.has(left) || occupied.has(right)) return 'An anchor can support one swing at a time';
    occupied.add(left); occupied.add(right);
    if (p.sling.deadfall !== undefined) {
      const mode = p.sling.deadfall;
      if (p.kind !== 'plank' || a.tree || b.tree || p.sling.rear || tilted(p) || !['grate','chute'].includes(mode)) return 'Invalid deadfall deck';
      const span = Math.hypot(b.x-a.x,b.z-a.z), yaw = p.yaw*Math.PI/180;
      const y = Math.min(a.y+sizeOf(a)[1]/2,b.y+sizeOf(b)[1]/2) - (mode==='grate'?1.05:.55);
      const forward = mode==='grate' ? 0 : .45;
      if (span < 3.09 || span > 5.5 || Math.abs(p.y-y)>.01 ||
          Math.abs(b.x-a.x-span*Math.cos(yaw))>.01 || Math.abs(b.z-a.z+span*Math.sin(yaw))>.01 ||
          Math.abs(p.x-(a.x+b.x)/2-forward*Math.sin(yaw))>.01 || Math.abs(p.z-(a.z+b.z)/2-forward*Math.cos(yaw))>.01)
        return 'Centre the trap between level posts 3.1–5.5 m apart';
      if (pieces.filter(q=>q.cargo===p.id).length > 4) return 'A deck holds up to four stones';
    }
    const rear = p.sling.rear;
    if (rear !== undefined) {
      const catchPost = pieces.find(t=>t.id===rear);
      if (!catchPost || catchPost.kind!=='post' || catchPost.tree || catchPost.fixed || occupied.has(rear))
        return 'Choose a separate post for the latch';
      const yaw=p.yaw*Math.PI/180, dx=p.x-catchPost.x, dz=p.z-catchPost.z;
      const setback=dx*Math.sin(yaw)+dz*Math.cos(yaw);
      const offset=Math.abs(dx*Math.cos(yaw)-dz*Math.sin(yaw));
      if (setback<.56 || setback>5 || offset>Math.min(.75,setback*.42) ||
          catchPost.y+sizeOf(catchPost)[1]/2-.22 < p.y-.1)
        return 'Choose a tall post behind the raised load';
      occupied.add(rear);
    }
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    if (span < sizeOf(p)[0] + .6 || span > 7 || Math.abs((a.y + sizeOf(a)[1]/2) - (b.y + sizeOf(b)[1]/2)) > .55)
      return 'Pick level anchors with room for the load, up to 7 m apart';
    const x = (a.x+b.x)/2, z = (a.z+b.z)/2;
    if (p.y >= Math.min(a.y + sizeOf(a)[1]/2, b.y + sizeOf(b)[1]/2) - .28 ||
        Math.hypot(p.x - x, p.z - z) > 5) return 'Keep the load below and close to its anchors';
  }
  return null;
}

/** Why a blueprint may be saved but not run. `id` is the piece to look at. `loose` when taking that one piece away is enough to settle it. */
export interface RunIssue { error: string; id?: string; loose?: true }
export function runIssue(b: Blueprint, s: Scenario): RunIssue | null {
  for (const f of b.fastenings) {
    const error = hingeError(b.pieces, f, s);
    if (error) return { error, id: f.a };
  }
  const unsupported = suspensionError(b.pieces);
  if (unsupported) return { error: unsupported };
  for (const part of b.pieces) if (part.gear) {
    const error = footError(part,b.pieces,s.terrain);
    if (error) return { error, id: part.id, loose: true };
  }
  const rack = b.pieces.find(p => p.mounted && !hooked(p, b.pieces, s.terrain));
  if (rack) return { error: 'Reattach or remove the unsupported log roll', id: rack.id, loose: true };
  if (s.budget !== null && cost(b) > s.budget) return { error: `Over budget by ${cost(b) - s.budget} credits` };
  if (b.pieces.reduce((sum,p)=>sum+stoneUnits(p),0) > s.stoneSupply) return { error: `Only ${s.stoneSupply} stones in supply` };
  return null;
}
export const runError = (b: Blueprint, s: Scenario): string | null => runIssue(b, s)?.error ?? null;
/** Drops fastenings whose pieces no longer touch. */
export function pruneFastenings(pieces: Piece[], f: Fastening[], terrain: Box[]): Fastening[] {
  const t = new Set(contacts(pieces, terrain).map(c => pairKey(c.a, c.b)));
  return f.filter(x => x.cable ? !cableError(x,pieces) : t.has(pairKey(x.a, x.b)));
}
let uid = 0;
/** Ties new wood to what it touches. Stones stay dry unless `mortar` is asked for, except arch stones, which always come mortared. */
export function autoFasten(added: string[], pieces: Piece[], existing: Fastening[], terrain: Box[], kind: FastenKind = 'rope'): Fastening[] {
  const set = new Set(added), kinds = new Map(pieces.map(p => [p.id, p.kind])), kindOf = (id: string) => kinds.get(id);
  const have = new Set(existing.map(fasteningKey));
  return contacts(pieces, terrain)
    .filter(c => {
      if (!(set.has(c.a) || set.has(c.b)) || !canFasten(c, kindOf) || have.has(pairKey(c.a, c.b))) return false;
      const a = kindOf(c.a), b = kindOf(c.b);
      if (isStone(a)) return kind === 'mortar' || a === 'wedge' || b === 'wedge';
      return kind !== 'mortar' && (c.b !== 'ground' || a === 'post' || a === 'brace');
    })
    .map(c => ({ id: `f-${Date.now().toString(36)}-${uid++}`, a: c.a, b: c.b, kind: isStone(kindOf(c.a)) ? 'mortar' : kind }));
}
/** Highest numbers already used up. The Long Siege never gives a name twice, since the recording still shows whoever had it. */
export const used: Record<string, number> = {};
/** A free name for a group of pieces that move as one. */
export const nextSet = (pieces: Piece[]) => `set-${Math.max(0, ...pieces.map(p => +(p.group?.slice(4) || 0))) + 1}`;
export function nextId(kind: Kind | FieldKind, pieces: { id: string; kind: string }[]): string {
  let n = used[kind] ?? 0;
  for (const p of pieces) if (p.kind === kind) n = Math.max(n, +p.id.split('-')[1]);
  return `${kind === 'ladder' ? 'ladderman' : kind}-${n + 1}`;
}
/** Seven arch stones standing at x,z with their feet at height y. */
export function archPieces(x: number, y: number, z: number, yaw: number, from: number, width = ARCH_SIZE.width): Piece[] {
  const scale = width / ARCH_SIZE.width;
  const cut: V3 = [SPEC.wedge.size[0] * scale, ARCH.thick * scale, ARCH_SIZE.depth];
  const r = (ARCH.inner + ARCH.thick / 2) * scale, a = (yaw * Math.PI) / 180;
  return Array.from({ length: ARCH.n }, (_, i) => {
    const t = ((i + 0.5) / ARCH.n) * Math.PI, dx = Math.cos(t) * r;
    return { id: `wedge-${from + i}`, kind: 'wedge' as const, ...(scale !== 1 && { cut }), x: +(x + dx * Math.cos(a)).toFixed(4), y: +(y + Math.sin(t) * r + 0.002).toFixed(4), z: +(z - dx * Math.sin(a)).toFixed(4), yaw, roll: +((t * 180) / Math.PI - 90).toFixed(3) };
  });
}
