// Constants and the shapes of everything a run records. No logic.
import { SPEC, type EngineType, type Fastening, type FastenKind, type Kind, type Piece, type RaiderType, type Unit, type UnitKind, type V3 } from './model.ts';

export const HZ = 60, SETTLE = 90, SAMPLE = 3, AFTERMATH = 240;
/** Trebuchets and their crews stand behind the edge of the yard, where there are no ways to plan. A griffin comes down there as well, as far back as this. */
export const CAMP = 13;
export const timeOf = (tick: number) => (tick - SETTLE) / HZ;
export const tickOf = (t: number) => Math.round(t * HZ) + SETTLE;

// Frame encoding: Int16 per channel. px py pz | qx qy qz qw | load aux hp
export const STRIDE = 10, QP = 500, QQ = 32000, QS = 3000, /** which parts an engine has lost rides on top of its health in a frame */ LOST = 4000;

// Tuned game units. They rank outcomes; they do not predict real timber or masonry.
export const TUNE = {
  gravity: 9.81,
  splitLog: 1500, splitStone: 1500, splitBlock: 3200, crushLog: 9000, /** what a stock beam or deck bears for long, about 1.3 t: a loaded counterweight, not a crowd */ restLog: 12500, crushStone: 60000, overloadTicks: 40, bendLog: 25000,
  woodStrength: 1, stoneStrength: 1, // simulator multipliers on the limits above
  rope: { k: 1.6e5, limit: 13000 }, iron: { k: 2.6e5, limit: 30000 }, mortar: { k: 9e5, limit: 16000 }, frame: { k: 3.2e5, limit: 42000 },
  fastenStrength: 1,
  sustained: 0.6, sustainedTicks: 45, mortarShock: 1100, bellHook: 900, balance: 2.4, crush: 600, capture: 8,
  stoneFriction: 0.8, woodFriction: 0.75,
  raiderSpeed: 2.3, nerve: 1, fireRate: 1, arrowPower: 1, chopRate: 1, /** how fast raiders close by wear out the castle's fighters, 0 for never */ tiring: 1,
};
export type Tune = typeof TUNE;

/** Unit poses, sent as `aux = code + progress`. Unit aux is stored at half scale so codes up to 20 fit. */
export const ANIM = { move: 0, strike: 1, shoot: 2, climb: 3, push: 4, capture: 5, carry: 6, repair: 7, shield: 8, down: 9, throw: 10, crank: 11, cower: 12, /** inside a house, not drawn */ hide: 13, /** swinging an axe at a log, cutting stone, hoeing: work that is not a fight */ work: 14, water: 15, leap: 16, sweep: 17, pull: 18, /** walking with the shield raised at a shooter */ wall: 19, /** walking with the shield held flat overhead */ roof: 20, vault: 21, crawl: 22, bandage: 23, patient: 24, escort: 25, haul: 26, setDown: 27, setStone: 28, /** up with a post that a giant has torn out of the ground */ uproot: 29 } as const;

/** Collision box per engine, base on the ground. Local +z is the way it faces. Arms and ramps reach outside the box. */
export const ENGINE: Record<EngineType, { dims: V3; mass: number; name: string }> = {
  catapult: { dims: [1.6, 1.3, 2.4], mass: 700, name: 'Catapult' }, trebuchet: { dims: [2.4, 3.2, 3.6], mass: 2200, name: 'Trebuchet' }, ballista: { dims: [1.1, 1.2, 1.7], mass: 320, name: 'Ballista' },
  mangonel: { dims: SPEC.mangonel.size, mass: 380, name: 'Mangonel' }, volley: { dims: SPEC.volley.size, mass: 420, name: 'Volley cart' }, rocks: { dims: SPEC.rocks.size, mass: 240, name: 'Rock pile' }, ram: { dims: [1.4, 1.9, 3.4], mass: 900, name: 'Ram' }, tower: { dims: [2.2, 5.2, 2.4], mass: 2400, name: 'Siege tower' },
  bastion: { dims: [3.3, 5.3, 3.2], mass: 9000, name: 'Stone siege tower' },
};
/** Where the hands at an engine stand, from the middle of it. At one of the castle's it is one of these, whichever has floor and room. */
export function SEATS(type: EngineType, side: 'raid' | 'home'): V3[] {
  const [w, h, d] = ENGINE[type].dims, y = -h / 2, x = w / 2 + 0.42, z = -d / 2 - 0.45;
  if (side === 'home') return [[0, y, type === 'volley' ? -d / 2 - 0.32 : z], [x, y, -0.1], [-x, y, -0.1], [0, y, d / 2 + 0.45]];
  return ({ catapult: [[x, y, -0.6], [-x, y, -0.6]], trebuchet: [[x, y, -0.9], [-x, y, -0.9], [0, y, z]], ballista: [[0, y, z]], volley: [[0, y, -d / 2 - 0.32], [0.8, y, -d / 2 - 0.5]], ram: [[x, y, -0.1], [-x, y, -0.1], [x, y, -1.15], [-x, y, -1.15]], tower: [[0.5, y, z], [-0.5, y, z], [0.5, y, z - 0.75], [-0.5, y, z - 0.75]] } as Partial<Record<EngineType, V3[]>>)[type] ?? [];
}
/** Ladder: local y runs up the ladder. */
export const LADDER = { width: 0.55, thick: 0.1, length: 4.8 };

export type BodyKind = 'log' | 'board' | 'stone' | 'wedge' | 'boulder' | 'bolt' | 'bell' | 'unit' | 'engine' | 'ladder' | 'trap' | 'gate' | 'bridge' | 'stairs' | 'building';
export type Side = 'raid' | 'home';
export interface BodyMeta {
  animal?: import('./fittings.ts').Animal;
  fitting?:Piece;
  /** one of the bits a mount, a cask, a gate or a drawbridge broke into */
  wreckPart?:'bow'|'stave'|'wheel'|'deck'|import('./wreckage.ts').BitName|import('./ruins.ts').RuinName;
  /** what is left of a stone that broke, see shards.ts */
  shard?: import('./shards.ts').Shard;
  /** a dressed ball, or a piece broken off one */
  round?: true;
  /** raised sides on a deck, see Piece.rim */
  rim?: [number, number, number, number];
  /** a roof covered with slates */
  slate?: true;
  /** a trebuchet that throws burning debris */
  hot?: true;
  /** how tall a siege tower is, see belfry.ts */
  storeys?: number;
  /** iron spikes, a bit for each face in the body's own frame, see spikes.ts */
  spikes?: number;
  /** Stable identity for the inspector when a villager changes roles. */
  nameId?: string;
  slot: number; id: string; parent: string | null; kind: BodyKind; dims: V3; born: number; died: number;
  frame: boolean; cut: [boolean, boolean];
  /** what a timber's broken ends look like, see tears.ts */
  ends?: import('./tears.ts').Ends;
  /** raider or defender type, engine type, trap kind, or the piece kind for pieces */
  type?: RaiderType | UnitKind | EngineType | Kind | 'ladder' | /** a bundle of brushwood for a moat */ 'fascine' | /** a demolitionist's powder, once it has left his arms */ 'barrel';
  side?: Side; ring?: true; cord?: number; size?: number; mass?: number;
}
export type EvType =
  | 'infernal'
  | 'steam' | 'trip'
  | /** a mage breaks a rock out of the ground, stops the stone `other` in the air, turns it aside or lets it down, and what strength he has left */ 'heave' | 'halt' | 'swerve' | 'settle' | 'might'
  | 'rank' | 'strain' | 'ruin' | 'front' | 'jam' | 'delivered' | 'looted' | 'recovered' | 'lost' | 'scar' | /** a stone lost a corner and holds */ 'chip' | 'smoulder' | 'impact' | 'shatter' | 'split' | 'fracture' | 'release' | 'shift' | 'bell-detached' | 'bell-fell'
  | 'fall' | 'recover' | 'reroute' | 'blocked' | 'capture-start' | 'capture-lost' | 'captured' | 'retreat' | 'spawn' | 'win' | 'lose'
  | 'chop' | 'breach' | 'muster' | 'ladder-up' | 'ladder-down' | 'climb' | 'docked' | 'fired' | /** a giant takes up a pole or drops it */ 'grab' | 'wrecked' | /** an engine lost one of its parts */ 'part' | 'manned' | 'ignite' | 'burnt' | 'doused'
  | 'trap' | 'hurt' | /** a vanguard is over the rail and among the bowmen on the back of `other` */ 'board' | /* the Long Siege */ 'wave' | 'built' | 'raised' | 'learnt' | 'born' | 'refused' | 'salvage' | 'hide' | 'down' | 'repair' | 'drop' | 'sally' | 'gate' | 'splash' | 'moved' | /** what soldiers will do one after another has changed, see line.ts */ 'queue' | /** a vanguard's steam cables go into something, `other` if it is somebody */ 'cable' | /** the winches release before landing */ 'unhook' | /** he comes down and skids to a stop */ 'skid' | 'noway' | /** a vanguard hooks on to the back of `other`, and how he comes off it again */ 'latch' | 'unlatch' | /** a demolitionist lets go of his barrel, the fuse burning, on or beside `other` */ 'plant' | /** a giant has seen that barrel and is about to send it back: `inferred` says how */ 'boot' | 'order' | 'dodge' | /** a Dornak in pain or in anger, and one that lets its riders down */ 'bellow' | 'kneel' | /** a keg or a barrel of powder */ 'blast' | /** a sapper's hole */ 'mine' | /** a golem's blow, slam or fall. power is how far it shakes the ground */ 'slam';
/** A winch holding a specific part, or the moving end of a trip line. */
export type Snare = 'face' | 'armL' | 'armR' | 'legL' | 'legR' | 'loop';
export interface SimEvent {
  /** Hands reach for this timber during the pull, keyed to the chop target. */
  haul?: true;
  /** Host replay cues. Throw position is the landing mark, power the occupied seats left or souls collected. */
  infernal?: 'seats' | 'windup' | 'throw' | 'spill' | 'soul' | 'hook' | 'cut' | 'call' | 'stamp';
  equipped?: UnitKind;
  snare?: Snare;
  /** An 'unhook' because the giant broke free: whether it threw the dwarf as well. */
  breakaway?: import('./breakaway.ts').Breakaway;
  /** A traveller firing again in the air has no separate aiming pose. */
  castTicks?: number;
  secondHook?: V3;
  /** Whose hook this rope hangs from: somebody takes hold of it, or it comes away. */
  line?: string;
  cloud?: import('./smoke.ts').Cloud;
  smokeBomb?: true;
  steam?: import('./steam.ts').SteamUse;
  /** What strength that leaves a mage, of 100. */
  might?: number;
  /** Who, and their orders from the present one on. */
  queue?: { ids: string[]; legs: import('./line.ts').Leg[] };
  /** Which way a giant's handful of broken stone flies. */
  spray?: number;
  /** What a giant does with the log in `other`. */
  club?: 'takes' | 'drops';
  /** He tore it out of the ground where it stood. `power` is its length then, `wide` half its thickness. */
  uproots?: true; wide?: number;
  /** What became of a relief knight's lance on the man in `other`; `gone` when he only had the sword left. Before they charged more than once it always broke. */
  lance?: 'broke' | 'whole' | 'gone';
  /** What a block of locked shields does. other is the most wanted person sheltered in it, if any. */
  testudo?: 'forms' | 'marches' | 'breaks';
  promotion?: { xp: number; title?: string };
  /** Everybody who reached a new level in the wave that has just been held. */
  raised?: string[];
  /** A sapper's hole: where its mouth is, which foot of a wall it goes to, and what has just become of it. */
  hole?: { id: string; step: 'dig' | 'stroke' | 'fill' | 'under' | 'lit' | 'fall' | 'filled' | 'crushed' | 'left' | /** one of yours went down after them, a blow fell there, they dig on, and the last of them is dead */ 'enter' | 'clash' | 'resume' | 'cleared' | /** there already when this recording began */ 'kept'; at: V3; to: V3; /** how much of it there is after this stroke or spadeful, 0 to 1 */ dug?: number; was?: { from: number; open: number; lit: number; holds?: [number, number][]; end?: number; how?: string; over?: V3; since?: number } };
  /** What a stone looks like without the corner it just lost. */
  shard?: import('./shards.ts').Shard;
  /** A stone that went to pieces too small to count: how big it was. They stay where it was as a low heap, which is only drawn. */
  crumbs?: V3;
  /** What broke a timber: hewn, torn, burnt or crushed, see tears.ts. */
  how?: import('./tears.ts').How;
  /** A deliberate cut or lever order remains visible in the timeline but is not a failure. */
  manualRelease?: true;
  /** A plate or tripwire opened a reusable catch as designed. */
  triggeredRelease?: true;
  /** Release cue for a load failure only. Manual cuts and unfastening stay distinct. */
  rupture?: { material: 'rope' | 'chain'; ratio: number };
  /** The whole climb of a zombie bear, told as it takes hold of the wall. */
  claws?: import('./zombear.ts').Climb;
  device?:'walk'|'cancel'|'cut'|'move'|'stop'|'jam'|'trip'|'alarm'|'bolt'|'water'|'slick'|'reset'|'sand'; mechanism?:import('./fittings.ts').GearState; replaced?: boolean; previousRig?: import('./model.ts').Rig | null; pulleyOpen?: boolean; tie?: string; rope?: 'paid' | 'walking' | 'cutting' | 'pulling' | 'reinforcing' | 'cancelled' | 'reinforced' | 'ready'; /** Horizontal ladder deployment or traversal. */ crossing?: boolean; rack?: 'ready' | 'walking' | 'pulling' | 'spent' | 'lost'; masonry?: import('./masonry.ts').MasonryState; tick: number; type: EvType; id: string; other?: string; contacts: string[]; observed: string; inferred?: string; pos: V3; power?: number }
export type AgentState =
  | 'seek' | 'wait' | 'capture' | 'fallen' | 'recovering' | 'hesitate' | 'regroup' | 'retreat' | 'breach' | 'muster' | 'ladder' | 'climb' | 'push' | 'crew' | 'fight' | 'shoot' | 'down'
  | 'guard' | 'sally' | 'repair' | 'return' | 'dodge' | 'work' | 'hide';
/** What one person is doing and why. route is flat x,y,z. */
export interface AgentNote { engine?: string; patient?: string; site?: string; tick: number; id: string; state: AgentState; reason: string; route: number[] | null }
/** A loaded or aimed engine: where the next shot should land. Shown to the player and avoided by raiders. */
export interface AimNote { tick: number; id: string; fireAt: number; from: V3; target: V3; flight: number; side: Side; /** a trebuchet's arm from now on, see Cast in trebuchet.ts */ cast?: number[] }
export const ARROW = { speed: 34, wind: 0.22, life: 4 };
export interface Shot { id: number; by: string; side: Side; born: number; end: number; from: V3; vel: V3; acc: V3; fire: boolean; plunge?: true; hit: string | null; /** something other than an arrow */ what?: 'hook' | 'knife' }
// Optional replay cues only. No new combat events in the player's log.
export interface Exchange {
  bear?: 'rush'|'maul'|'rescue'|'release' | /** two beasts against each other, see bearDuel.ts and skyDuel.ts */ 'duel'|'blow'|'part'; start?:number;
  /** One beat of such a fight: the row of the long one it comes in at, and how the ground of that lies. pos is where its origin is, `from` plays the first of the two. */ beat?: { at: number; yaw: number; /** `from` is the first (0) or the second (2) of two eagles against a wyvern, see skyDuel.ts */ pair?: 0 | 2; /** of a fight with a warg */ warg?: true; /** and it is a dog that fights it, no bear */ dog?: true; /** one of a pack of dogs round a beast, see packFight.ts: which place in it `from` has. `to` is the beast */ pack?: number; /** and that is a troll or a siege giant */ hulk?: 'troll' | 'giant' };
  tick: number; from: number; to: number;
  bash: boolean;
  /** Boot strike, on both the wind-up and the contact. */
  kick?: boolean;
  result: 'windup' | 'hit' | 'block' | 'parry' | 'evade' | 'chop' | 'grapple';
  pos: V3;
}
// Optional channels keep old recordings readable. Spikes are new maxima
// between sampled frames, in triples of tick, body slot and fraction.
export type LineGauge = [id:string, current:number, peak:number, peakTick:number, fatigue:number];
export interface Frame { traverse?: Record<number, number>; bends?:Record<number,import('./timber.ts').Bow>; spikes?:number[]; gauges?:LineGauge[]; tick: number; n: number; xf: Int16Array | Int32Array | Float64Array; exchanges?: Exchange[] }
export interface Result { won: boolean; reason: string; tick: number; frameIntact: boolean; stars: number }
/** script replays recorded orders at their exact ticks. */
export interface SimOptions { tune?: Partial<Tune>; script?: { tick: number; cmd: Command }[] }
export type RoadOrder = 'rally' | 'patch' | 'toll';
/** A paused edit is valid only at the requested simulation tick and against
 * the exact rope the player inspected. A null end means add or remove. */
export type RopeEdit = { type: 'editRope'; at: number; before: Fastening | null; after: Fastening | null; undo?: boolean };
export function ropeKey(f?: Fastening | null) {
  if (!f) return '';
  const c = f.cable, r = f.rig;
  return JSON.stringify([f.id, f.a, f.b, f.kind, c?.a, c?.b, c?.via?.id, c?.via?.point, ...(c?.more ? [c.more.map(w=>[w.id,w.point])] : []), c?.slack ?? 0, ...(c?.material ? [c.material] : []),
    r?.mode, r?.dx, r?.dz, r?.threshold, r?.wire, r?.lift, r?.weight, r?.lower, ...(r?.payout === undefined ? [] : [r.payout])]);
}
export type Command =
  | { type: 'summon'; who: 'horn' | 'eagle' }
  | {type:'equip'; id:string}
  | {type:'promote'; id:string; /** which of the two specialties */ path:number}
  | {type:'lever'; id:string; cancel?:boolean}
  | RopeEdit
  | { type:'road'; action:RoadOrder }
  | { type: 'rope'; id: string; action: 'cut' | 'cancel' | 'reinforce' }
  | { type: 'rig'; id: string; rig?: import('./model.ts').Rig }
  | { type: 'releaseLogs'; id: string; cancel?: boolean }
  | { type: 'target'; id: string | null } | { type: 'stance'; stance: 'hold' | 'back' } | { type: 'sally'; on: boolean }
  | /** own soldiers to a new post, in the Long Siege, Survival and the Sandbox. Griffin knights anywhere */ { type: 'move'; ids: string[]; x: number; y: number; z: number; then?: true; /** in this formation, with the middle of its front there */ form?: import('./formations.ts').Form; /** and they fight whoever they meet on the way */ fight?: true; /** running, until they are there or out of breath */ run?: true }
  | /** own soldiers go for one raider or engine, wherever soldiers can be sent */ { type: 'attack'; ids: string[]; id: string; /** once they have done what they are at, see line.ts */ then?: true; run?: true }
  | /** those on the way somewhere or after somebody run from now on, or walk again when all of them run already */ { type: 'run'; ids: string[] }
  | /** own soldiers stop where they are. With `hold` they never leave the spot, whoever comes near */ { type: 'stay'; ids: string[]; hold?: true }
  | /** dwarven demolitionists blow somebody or an engine up, or keep the barrel */ { type: 'blast'; ids: string[]; id: string | null; /** instead of `id`: on this spot, whoever is there or not */ at?: import('./model.ts').V3; then?: true }
  | { type: 'fire'; on: boolean } | { type: 'holdFire'; on: boolean } | { type: 'gate'; id: string | null; open: boolean }
  // the Long Siege
  | import('./villagers.ts').VillageOrder
  | { type: 'build'; pieces: Piece[]; fastenings: Fastening[]; units: Unit[] } | { type: 'sell'; id: string } | { type: 'clear'; id: string } | { type: 'mend'; id: string | null } | { type: 'rebuild' } | {type:'fundTrap'; id:string}
  | { type: 'tie'; a: string; b: string; kind: FastenKind | null } | { type: 'study'; id: string | null } | { type: 'expand'; id: string } | /** other stairs in the place of these ones */ { type: 'restep'; id: string; piece: Piece } | { type: 'hands'; id: string; want: number } | /** soldiers ordered at a barracks, called off again, and where they gather */ { type: 'train'; id: string; kind: UnitKind } | { type: 'untrain'; id: string; at: number } | { type: 'flag'; id: string; x: number; y: number; z: number } | { type: 'call' };
