import { bedScale, firm, stoneImpact, wallStone } from './stoneBreach.ts';
import { felt } from './bracing.ts';
import { attack, hurry, stay } from './chase.ts';
import { Lines, type Leg } from './line.ts';
import { bitMiddle, bitOf, bitSize, bitsOf, UPRIGHT, type BitKind } from './wreckage.ts';
import { ruinMass, ruinOf } from './ruins.ts';
import { slope, STEPS } from './hills.ts';
import { hulk } from './roster.ts';
import { observe, credit, type Observations } from './scouting.ts';
import type { Machine } from './commander.ts';
import type { Supply } from './ammunition.ts';
import type { RaiderType as RaidKind } from './model.ts';
import { animal } from './fittings.ts';
import {restoreBend,retained,footLoad,bendTimber,bridgeSplit,loadLine,flexAnchor,bowAt,type Fibre,type Timber} from './timber.ts';
import { barrelLift, hingeSeat, wideSwing } from './hinge.ts';
import { goalOf, shortOf, TELLING, type Goal } from './goals.ts';
import { mortarBond, loadBond, seatBond, type Bond } from './mortarBond.ts';
import { PinLoad } from './pinLoad.ts';
import { catchDeck } from './deadfall.ts';
import { cableFor, solveCables, type Cable } from './cablePhysics.ts';
import { isJoin, joined } from './ropeJoins.ts';
import { suspend, linesFor, retainerFor } from './suspension.ts';
import { outcome } from './campaign.ts';
// The physical world: bodies, joints, damage, gates, water, frames and the verdict.
// People live in units.ts, siege engines in engines.ts, traps in traps.ts, flames in fire.ts. They all work through this class.
import type RAPIER from '@dimforge/rapier3d-compat';
import { ARCH, CALM, MOAT, dugOf, waterOf, SPEC, wheels, cableError, wireError, cleanRig, contacts, usesEdgeFoot, groundSeat, obb, aabbHalf, sizeOf, shapeOfPart, riseShare, ROOF, HIGHEST, gable, groundUnder, cost, rimBoxes, inRect, trapCapacity, isTrap, isWreck, label, pieceLabel, pieceQ, treads, type Blueprint, type Fastening, type FastenKind, type Kind, type Piece, type Q4, type Rect, type RigMotion, type Rubble, type Scenario, type Unit, type V3, type Weather } from './model.ts';
import { ZUP, add, mul, arr, axisQ, ballistic, dist, dot, hash, qa, qinv, qmul, qo, rot, sub, v, len, yawQ } from './math.ts';
import { Fortress } from './fortress.ts';
import { permanent } from './masonry.ts';
import { trackFor, type Track } from './railCrossing.ts';
import { Nav, type Solid } from './nav.ts';
import { lineRating, lineStress } from './cablePhysics.ts';
import { blast } from './demolition.ts';
import { cutAt, howOf, sideOf, type Ends, type Tear } from './tears.ts';
import { AFTERMATH, ENGINE, HZ, LOST, QP, QQ, QS, SAMPLE, SETTLE, STRIDE, TUNE, tickOf, timeOf, type AimNote, type AgentNote, type BodyKind, type BodyMeta, type Command, type EvType, type Exchange, type Frame, type Result, type Shot, type SimEvent, type SimOptions, type Tune } from './tune.ts';
import { LEAST, vast as colossal } from './golem.ts';
import { call } from './saddle.ts';
import { Units } from './units.ts';
import { Engines } from './engines.ts';
import {Mechanisms} from './mechanisms.ts';
import {weightOfGear,triggers,movingGear,liquid,looseGear,vessel,ring} from './fittings.ts';
import { Rigging } from './rigging.ts';
import { Traps } from './traps.ts';
import { BANK, Moats } from './moat.ts';
import { Fire } from './fire.ts';
import { Shots } from './shots.ts';
import type { Mood, Wind, Wound } from './wounds.ts';
import { Realm } from './realm.ts';
import { forget, march, remember } from './defenders.ts';
import { bodySpikes, halfSpikes, faces, FACES, SPIKE } from './spikes.ts';
import { breakStone, knock, shardShape, shatters, SHOT, type Shard } from './shards.ts';
import { jab } from './spikeHits.ts';
import { HOLD, type Ledger } from './village.ts';

export * from './tune.ts';
export type RB = RAPIER.RigidBody;
type Joint = RAPIER.ImpulseJoint;
/** The hardest fresh blow a body took this tick. J impulse in N s, perp how much of it bends, by the id that struck. */
export interface Blow { J: number; perp: number; at: V3; by: string; incoming?: V3 }
export interface Body extends BodyMeta {
  /** A stone less the corners it lost, how many those are and when the last one went. */
  chipped?: Shard; chips?: number; chipAt?: number;
  beds?: Set<Body>;
  timber?:Timber;
  slender?:number; buckling?:number; highest?:number;
  /** Cross-section relative to stock for cut timber only. The iron foot
   * and the ropes still have their own, unchanged breaking loads. */
  timberSection?: number;
  /** The first owner survives fragment splitting and save/load. */
  origin?:string; salvaged?:boolean;
  /** A log in a giant's hands: in nobody's way until he drops it. */ held?: boolean;
  /** The dead are round to the engine and roll on over level ground. How far one has rolled since it lay down, which the recording leaves out, and how much of it is held back by now. */ rolled?: { x: number; z: number; w: number };
  rb: RB; col: RAPIER.Collider; home: V3; up0: V3; shifted: boolean; load: number; crush: number; /** Weight borne from below and from above, N. Lines pull on their own. */ press: [number, number]; hung: [number, number];
  rest: Map<number, { F: number; t: number }>; fresh: Blow | null; sustain: number; gone: boolean;
  /** 0 sound, 1 about to fail. Chops, burns and knocks add up here. */
  wear: number;
  /** A mason has propped it, or set it up in a hole. See bracing.ts. */ braced?: true | 'hole';
  /** 0 not burning, up to 1 fully alight. Owned by fire.ts. */
  fire: number;
  /** Frame channels `aux` and `hp`. Pieces fill these in automatically, modules set them for their own bodies. */
  aux: number; hp: number;
  /** buildings: 0 nobody at work, 1 everyone */
  busy?: number;
  /** Parts an engine has lost, one bit each. See PARTS in engines.ts. */
  lost?: number;
}
interface Retainer {
  joints?: Joint[];
  length: number;
  tension: number;
  supports: { body: Body; local: V3; pivot: V3 }[];
}
export interface Link { /** Work done loosening a binding or a mortar footing without a face bond. */ pried?: number; stops?: Fastening['stops']; bond?: Bond; hinge?: true; pivot?: true; retainer?: Retainer; cable?: Cable; id: string; a: Body | null; b: Body; pa: V3; pb: V3; fa: Q4; fb: Q4; k: number; limit: number; joint?: Joint; over: number; kind: FastenKind | 'frame' | 'hook' }
interface Mover { b: Body; kind: 'gate' | 'bridge'; open: number; want: number; p: V3; q: Q4; hinge: V3 }
export interface MakeOptions {
  animal?: BodyMeta['animal'];
  nameId?: string; fitting?:Piece; wreckPart?:BodyMeta['wreckPart']; shard?: BodyMeta['shard']; round?: true; rim?: BodyMeta['rim']; spikes?: number; slate?: true; hot?: true; storeys?: number; /** Stairs: how far the steps end over what they stand on. A floor may sway and give, the stairs do not, and must not wedge it. */ off?: number;
  cut?: [boolean, boolean]; ends?: Ends; ring?: true; mass?: number; size?: number; type?: BodyMeta['type']; cord?: number; side?: BodyMeta['side']; friction?: number;
  /** replaces the default shape for the kind */
  shape?: RAPIER.ColliderDesc; mode?: 'dynamic' | 'kinematic'; wear?: number;
}
/** What is left standing when a run ends, ready for the next survival wave. */
export interface Survey { releasedAlive?: string[]; supply?: Supply; study?: Observations; held?:string[]; rigMotion?: RigMotion; pieces: Piece[]; fastenings: Fastening[]; units: Unit[]; rubble: Rubble[] }
export const isPiece = (b: Body) => b.kind === 'log' || b.kind === 'board' || b.kind === 'stone' || b.kind === 'wedge';
/** A whole roof, not what is left of one. */
export const isRoof = (b: Pick<Body, 'type' | 'parent'>) => b.type === 'roof' && !b.parent;
/** A very heavy stone that comes down slower than this, in m/s, does not break by it: about a drop of five centimetres. */
const EASY = 1;
/** The stone a piece came from: its name without the letters its breaks added. */
const kin = (id: string) => id.replace(/(\d)[a-z]+$/, '$1');
/** The blow that breaks a roof, N s, under wet hides and under slate. */
const ROOF_HOLDS = { hides: 400, slate: 800 };
/** The pegs in the floor of a hoarding: N per m of slack, N per m/s, and the most they push with, N. */
const PEG = { k: 110000, c: 4000, max: 8000 };
/** Wooden things that stand where they were put until they break. */
export const isRigid = (b: Body) => b.kind === 'gate' || b.kind === 'bridge' || b.kind === 'stairs';
export const isWooden = (b: Body) => b.kind === 'log' || (b.kind === 'board' && b.fitting?.gear?.kind !== 'smokePot' && b.fitting?.gear?.kind !== 'brazier') || isRigid(b) || b.kind === 'ladder' || b.kind === 'building' || (b.kind === 'engine' && b.type !== 'rocks');
/** A small cut part can fall further in one step than a deck is thick, so look ahead for it. Not for a big one: it would strike softer. */
const lookAhead = (b: Body) => { if (Math.max(...b.dims) <= 0.5) b.rb.setSoftCcdPrediction(0.4); };
/** The local axis a body breaks across. */
const grain = (k: BodyKind) => (k === 'log' ? 1 : 0);

/** The last blow of a sapper's pick knocks the post off its own stump, load and all, m/s. */
const KICK = 7;
/** The most a body can pass on to a stone that falls on it, N s in one tick. A head gives way at some tens of kilonewtons. */
/** What a loose stone of a castle wall bears before it is crushed, N per square metre of its bed. */
const GRIND = 100_000;
const FLESH = 600;
/** How near a break a knot lets go, in metres: about half the width of its lashing and the splinters round it. */
const KNOT = 0.12;
export class Simulation {
  readonly courtHandles = new Set<number>();
  /** The steps of the hills, and the slope over them that wheels roll on. */ readonly hillHandles = new Set<number>();
  tick = 0; bodies: Body[] = []; links: Link[] = []; nav: Nav; fortress?: Fortress; result: Result | null = null; ended = false;
  R: typeof RAPIER; w: RAPIER.World; T: Tune; s: Scenario; bp: Blueprint; weather: Weather; bell!: Body; watch?: Body; private watchHook?: Link | null; bellLost: string | null = null;
  machines:Mechanisms;
  /** Something here has spikes on it. */
  private spiked = false;
  units: Units; engines: Engines; traps: Traps; rigging: Rigging; moats: Moats; fire: Fire; shots: Shots; /** only in the Long Siege */ realm: Realm | null = null;
  /** Standing orders, changed only through command(). */
  orders = { target: null as string | null, stance: 'hold' as 'hold' | 'back', sally: false, fire: false, holdFire: false };
  private script: { tick: number; cmd: Command }[]; private movers: Mover[] = [];
  private eq: RAPIER.EventQueue; private ground: RB; /** Building goes past the back of the yard, into the cliff. */ rear = false; private byCol = new Map<number, Body>(); private byId = new Map<string, Body>(); private hook!: Link | null;
  bellReachedAt = -1;
  private out = this.blank(); private breaks: (() => void)[] = []; private damaged = false; private telling: SimEvent[] = []; private forceFrame = false; private nImpact = 0; private clearSince = -1;
  navChangedAt = 0;

  supply?: Supply;
  study?: Observations;
  constructor(R: typeof RAPIER, bp: Blueprint, s: Scenario, opt: SimOptions = {}) {
    if (s.supply) this.supply = structuredClone(s.supply);
    if (s.id === 'long' || s.id === 'survival') this.study = observe();
    const dug = dugOf(bp.pieces); if (dug.length || s.village) s = { ...s, moats: waterOf(s, bp.pieces) }; if (!s.moats?.length) s = { ...s, moats: undefined };
    this.R = R; this.moats = new Moats(this); this.s = s.village ? { ...s, groups: [], engines: [] } : s; this.bp = s.village ? structuredClone(bp) : bp; this.T = { ...TUNE, ...(s.village ? { capture: HOLD } : {}), ...opt.tune }; this.weather = s.village ? structuredClone(s.weather ?? CALM) : s.weather ?? CALM; this.script = opt.script ?? [];
    this.machines=new Mechanisms(this);
    this.w = new R.World({ x: 0, y: -this.T.gravity, z: 0 }); this.w.timestep = 1 / HZ; this.eq = new R.EventQueue(true);
    this.ground = this.w.createRigidBody(R.RigidBodyDesc.fixed());
    const rock = this.w.createRigidBody(R.RigidBodyDesc.fixed()), fr = this.grip(0.8);
    const fixed = (c: V3, h: V3, body: RB) => this.w.createCollider(R.ColliderDesc.cuboid(...h).setTranslation(...c).setFriction(fr), body);
    const y = s.yard, cx = (y.x0 + y.x1) / 2, cz = (y.z0 + y.z1) / 2, hx = (y.x1 - y.x0) / 2, hz = (y.z1 - y.z0) / 2, moats = s.moats ?? [];
    this.moats.ground(this.cut(moats));
    // Where walls may run into the bank the rock starts behind them. At the back it only moves for a castle that goes that far, or a village that still may. units.ts keeps people inside the yard there.
    const left = Math.min(y.x0, s.build.x0), right = Math.max(y.x1, s.build.x1), deep = this.rear = s.build.z0 < y.z0 && (!!s.village || [...bp.pieces.map(p => p.z - aabbHalf(obb(p))[2]), ...(bp.rubble ?? []).map(r => r.p[2] - Math.max(...r.dims) / 2)].some(z => z < y.z0)), back = deep ? s.build.z0 : y.z0;
    for (const [c, h] of [[[left - 0.5, 3, cz], [0.5, 4, hz + 1]], [[right + 0.5, 3, cz], [0.5, 4, hz + 1]], [[cx, 3, back - 0.5], [Math.max(hx, right - cx, cx - left) + 1, 4, 0.5]]] as [V3, V3][]) fixed(c, h, rock);
    this.nav = new Nav(y, moats, MOAT.depth, s.terrain.filter(t => t.as === 'hill'));
    const I: [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const crag = (c: V3, h: V3, as?: string) => ({ c, h, ax: I, id: 'rock', moving: false, fixed: true, step: as === 'step' });
    const banks = left < y.x0 ? [crag([y.x0 - 0.5, 3, cz], [0.5, 4, hz]), crag([y.x1 + 0.5, 3, cz], [0.5, 4, hz])] : []; // nobody plans a way through a gap thinner than they are
    for (const t of s.terrain) if (t.as === 'hill') { const col = fixed(t.c, t.h, this.ground); col.setCollisionGroups(STEPS); this.hillHandles.add(col.handle); }
    if (s.hills) { const col = this.w.createCollider(slope(R, s).setFriction(fr), this.ground); this.hillHandles.add(col.handle); }
    this.nav.setFixed(s.terrain.filter(t => t.as !== 'hill' && (!s.fixed || permanent(t))).map(t => { const col = fixed(t.c, t.h, this.ground); if (t.as === 'court') this.courtHandles.add(col.handle); return crag(t.c, t.h, t.as); }).concat(banks));

    if (s.fixed) this.fortress = new Fortress(this, this.ground);
    for (const p of bp.pieces) if (!p.inactive && !animal(p.gear?.kind) && ['log', 'board', 'stone', 'wedge', 'gate', 'bridge', 'stairs', 'engine', 'building'].includes(SPEC[p.kind].shape)) this.place(p);
    for (const r of bp.rubble ?? []) {
      const b=this.make(r.id, null, r.kind, r.dims, r.p, r.q, false, { cut: r.cut, ends: r.ends, wear: r.wear, type: r.from, shard: r.shard, wreckPart:r.wreckPart, round:r.round, rim:r.rim, spikes:r.spikes, mass:r.wreckPart==='bow'?21:r.wreckPart==='stave'?4:ruinOf(r.wreckPart)?ruinMass(r.dims):undefined });
      b.shifted=true; b.origin=r.recovered??r.fragmentOf; b.salvaged=!!r.recovered;
    }
    for (const p of bp.pieces) if (!p.inactive && p.sling) suspend(this, p);
    for (const f of bp.fastenings) this.connect(f);
    for (const p of bp.pieces) if (p.pegged && !p.inactive) this.peg(p);
    const buildBell = (B: V3, prefix = '') => {
      const post = (i: number) =>
        this.make(
          `${prefix}frame-post-${i}`,
          null,
          'log',
          [0.2, 2.4, 0.2],
          [B[0] + (i === 1 ? -0.95 : 0.95), B[1] + 1.2, B[2]],
          [0, 0, 0, 1],
          true,
        );
      const f1 = post(1),
        f2 = post(2),
        fb = this.make(prefix + 'frame-beam-1', null, 'log', [0.15, 2.4, 0.15], [B[0], B[1] + 2.55, B[2]], ZUP, true);
      this.link(prefix + 'frame-a', null, f1, [f1.home[0], B[1], B[2]], 'frame');
      this.link(prefix + 'frame-b', null, f2, [f2.home[0], B[1], B[2]], 'frame');
      this.link(prefix + 'frame-c', f1, fb, [f1.home[0], B[1] + 2.4, B[2]], 'frame');
      this.link(prefix + 'frame-d', f2, fb, [f2.home[0], B[1] + 2.4, B[2]], 'frame');
      const bell = this.make(
        prefix + 'bell',
        null,
        'bell',
        [0.36, 0.7, 0.36],
        [B[0], B[1] + 1.85, B[2]],
        [0, 0, 0, 1],
        true,
      );
      const hook = this.link(prefix + 'hook', fb, bell, [B[0], B[1] + 2.4, B[2]], 'hook');
      return { bell, hook };
    };
    ({ bell: this.bell, hook: this.hook } = buildBell(s.bell));
    if (s.watchBell) ({bell: this.watch, hook: this.watchHook} = buildBell(s.watchBell, 'east-'));
    this.shots = new Shots(this); this.fire = new Fire(this); this.traps = new Traps(this); this.engines = new Engines(this); this.units = new Units(this); this.rigging = new Rigging(this);
    if (s.village && this.bp.rigMotion) {
      this.resumeMotion(this.bp.rigMotion);
      delete this.bp.rigMotion;
    }
    if (dug.length) this.moats.flow(); this.rebuildNav(); if (s.village) { this.realm = new Realm(this, s.village); this.realm.wake(); } this.frame();
  }
  /** The ground, and holes in it where there is water. */
  private cut(moats: readonly Rect[]) {
    const y = this.s.yard, cx = (y.x0 + y.x1) / 2, cz = (y.z0 + y.z1) / 2, hx = (y.x1 - y.x0) / 2, hz = (y.z1 - y.z0) / 2, slab = (c: V3, h: V3, wet = false) => this.earth(this.R.ColliderDesc.cuboid(...h).setTranslation(...c).setFriction(this.grip(0.8)).setCollisionGroups((moats.length && !wet ? BANK : 0xffffffff) - 0x4000 /* see UNDER in sapping.ts */));
    if (!moats.length) return [slab([cx, -0.5, cz + 10], [hx + 12, 0.5, hz + 22])];
    // cut the slab at every moat edge and leave out the cells inside one
    const out: RAPIER.Collider[] = [], lines = (a: number[]) => [...new Set(a)].sort((p, q) => p - q), xs = lines([y.x0 - 12, y.x1 + 12, ...moats.flatMap(m => [m.x0, m.x1])]), zs = lines([y.z0 - 12, y.z1 + 32, ...moats.flatMap(m => [m.z0, m.z1])]), dug = moats.some(m => 'id' in m);
    const hole = (i: number, j: number) => moats.some(m => inRect(m, (xs[i] + xs[i - 1]) / 2, (zs[j] + zs[j - 1]) / 2));
    const put = (i0: number, i1: number, j: number, wet: boolean) => out.push(slab([(xs[i1] + xs[i0 - 1]) / 2, wet ? -MOAT.depth - 0.5 : -1, (zs[j] + zs[j - 1]) / 2], [(xs[i1] - xs[i0 - 1]) / 2, wet ? 0.5 : 1, (zs[j] - zs[j - 1]) / 2], wet));
    if (!dug) for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) put(i, i, j, hole(i, j));
    else for (let j = 1; j < zs.length; j++) for (let i = 1; i < xs.length;) { const from = i, wet = hole(i, j); while (i < xs.length && hole(i, j) === wet) i++; put(from, i - 1, j, wet); } // many small sections: one long piece wherever nothing changes
    return out;
  }
  /** Adds to the ground itself. */
  earth(c: RAPIER.ColliderDesc) { return this.w.createCollider(c, this.ground); }
  /** Digs or fills in the ground after the moats have changed. */
  dig() { this.moats.recut(m => this.cut(m)); }
  private blank(): Out { return { bodies: [] as BodyMeta[], frames: [] as Frame[], events: [] as SimEvent[], notes: [] as AgentNote[], aims: [] as AimNote[], shots: [] as Shot[], wounds: [] as Wound[], moods: [] as Mood[], winds: [] as Wind[], commands: [] as { tick: number; cmd: Command }[], built: [] }; }

  // ---- shared services for the other modules ----
  /** Seeded, order independent noise in 0..1. */
  rand(a: number, b: number) { return hash(this.bp.seed * 7919 + a, b); }
  /** Friction after rain. */
  wetGround() { for (let i = 0; i < this.ground.numColliders(); i++) this.ground.collider(i).setFriction(this.grip(0.8)); }
  grip(mu: number) { return mu * (1 - 0.38 * this.weather.rain); }
  /** The live body with this id, or undefined once it has split or gone. */
  body(id: string): Body | undefined { return this.byId.get(id); }
  bodyOf(col: RAPIER.Collider): Body | undefined { return this.byCol.get(col.handle); }
  pos(b: Body): V3 { return arr(b.rb.translation()); }
  rotation(b: Body): Q4 { return qa(b.rb.rotation()); }
  /** Fittings reuse structural IDs for placement. An impact still belongs
   * to the named fitting even if it vanished before the event was queued. */
  emit(type: EvType, id: string, observed: string, pos: V3, extra: Partial<SimEvent> = {}) {
    if (this.study && !this.result && extra.other && /^(split|fracture|down|docked|breach)$/.test(type)) { // what their engines broke
      const e = this.engines?.find(type === 'docked' || type === 'breach' ? id : extra.other); if (e?.side === 'raid' && e.b.type && !(type === 'down' && this.units.find(id)?.side === 'raid')) credit(this.study, e.b.type as Machine, type === 'docked' ? 12 : 5, pos[0]);
    }
    let inferred = extra.inferred;
    for (const key of [id,extra.other]) {
      if (!key || !/^(merlon|plank|beam)-\d+$/.test(key)) continue;
      const part = this.body(key)?.fitting ?? this.bp.pieces.find(p => p.id === key);
      if (!part?.gear && !(part?.kind === 'beam' && part.cut)) continue;
      const from = label(key), to = pieceLabel(key,part);
      observed = observed.replaceAll(from,to);
      if (inferred) inferred = inferred.replaceAll(from,to);
    }
    if (type === 'capture-start' && this.s.objective) {
      this.bellReachedAt = this.tick;
      this.forceFrame = true;
    }
    this.out.events.push({ tick: this.tick, type, id, observed, pos, contacts: [], ...extra, ...(inferred && {inferred}) });
    if ((this.s.goal || this.s.must) && TELLING.has(type)) this.telling.push(this.out.events.at(-1)!);
  }
  note(n: AgentNote) { this.out.notes.push(n); }
  aim(n: AimNote) { this.out.aims.push(n); }
  shot(s: Shot) { this.out.shots.push(s); }
  wound(w: Wound) { this.out.wounds.push(w); }
  mood(m: Mood) { this.out.moods.push(m); }
  wind(w: Wind) { this.out.winds.push(w); }
  /** Runs after the physics step, when it is safe to add or remove bodies. */
  later(f: () => void) { this.breaks.push(f); }
  touching(b: Body): string[] {
    const s: string[] = []; this.w.contactPairsWith(b.col, o => { const t = this.byCol.get(o.handle); if (t && s.length < 6) s.push(t.id); }); return s;
  }
  /** Height to stand at for a point, following the walk grid. */
  floor(x: number, z: number, y?: number) { const c = y === undefined ? this.nav.cell(x, z) : this.nav.node(x, z, y); return c < 0 ? 0 : Math.max(this.nav.height[c], this.nav.base[c]); }
  private roadUsed = new Set<string>();
  /** Orders one after another. */
  private lines = new Lines(this);
  /** Those of them who take orders in this battle. Griffin knights do in every one. */
  private takes(ids: string[]) { return this.s.village || this.s.march || this.s.id === 'survival' || this.s.id === 'sandbox' ? ids : ids.filter(i => i.startsWith('griffinKnight')); }
  /** Soldiers begin with an order now. */
  private send(c: Leg) {
    if (c.type === 'move') return march(this.units, c.ids, c.x, c.y, c.z, !!c.form?.again, c.form, c.fight, c.run);
    const said = c.type === 'blast' ? blast(this.units, c.ids, c.id, c.at) : attack(this.units, c.ids, c.id, c.run); if (said) this.emit('order', 'bell', said, this.pos(this.bell));
  }
  command(cmd: Command) {
    if (cmd.type === 'road') {
      if (!this.s.convoy || !this.s.roadOrders || this.result || this.roadUsed.has(cmd.action)) return;
      this.roadUsed.add(cmd.action);
    }
    this.out.commands.push({ tick: this.tick, cmd }); const o = this.orders, at = this.pos(this.bell), say = (m: string) => this.emit('order', 'bell', m, at);
    if (cmd.type === 'fire' && cmd.on && this.realm && !this.realm.knows('oil')) return;
    if (cmd.type === 'road') {
      if(cmd.action==='rally'){
        this.units.rallyUntil=this.tick+6*HZ;
        for(const u of this.units.home)u.stamina=1;
        say('Rally · Defenders attack faster for six seconds');
      }else if(cmd.action==='patch'){
        for(const b of this.bodies)if(!b.gone && !b.frame && b.side!=='raid' && !b.shifted && (isPiece(b)||b.kind==='gate'))b.wear=Math.max(0,b.wear-.4);
        say('Mend · Standing defenses repaired');
      }else{
        this.units.tollUntil=this.tick+(this.s.tollUpgrade?8:4)*HZ;
        say(this.s.tollUpgrade?'The old song · Raiders slowed for eight seconds':'Toll · Raiders slowed for four seconds');
      }
      this.forceFrame=true;
    }
    else if (cmd.type === 'summon') { if (this.realm) this.realm.summon(cmd.who); else call(this.units, cmd.who); this.forceFrame = true; }
    else if(cmd.type==='lever')this.machines.summon(cmd.id,cmd.cancel);
    else if (cmd.type === 'rope') this.rigging.order(cmd.id, cmd.action);
    else if (cmd.type === 'rig') this.rigging.configure(cmd.id, cmd.rig);
    else if (cmd.type === 'releaseLogs') this.traps.order(cmd.id, cmd.cancel);
    else if (cmd.type === 'target') { o.target = cmd.id; say(cmd.id ? `Order: focus on ${label(cmd.id)}` : 'Order: choose your own targets'); }
    else if (cmd.type === 'blast' || cmd.type === 'attack' || cmd.type === 'move') {
      const { then, ...plain } = cmd.type === 'blast' ? cmd : { ...cmd, ids: this.takes(cmd.ids) }; if (!then || !this.lines.add(plain.ids, { ...plain, then } as Leg)) { this.lines.off(plain.ids, plain as Leg); this.send(plain as Leg); } this.forceFrame = true;
    }
    else if (cmd.type === 'run') { const got = hurry(this.units, this.takes(cmd.ids)); if (typeof got === 'string') this.emit('noway', 'bell', got, at); else { this.lines.hurry(got.ids, got.run); say(got.said); } this.forceFrame = true; }
    else if (cmd.type === 'stay') { const ids = this.takes(cmd.ids), said = stay(this.units, ids, !!cmd.hold); this.lines.off(ids); if (said) say(said); this.forceFrame = true; }
    else if (cmd.type === 'stance') { this.lines.off(); o.stance = cmd.stance; for (const u of this.units.home) u.mem.sent = u.mem.run = 0, u.mem.attack = null; say(cmd.stance === 'back' ? 'Order: fall back to the bell' : 'Order: hold your posts'); }
    else if (cmd.type === 'sally') { o.sally = cmd.on; say(cmd.on ? 'Order: sally out' : 'Order: return from the sally'); }
    else if (cmd.type === 'holdFire') { o.holdFire = cmd.on; say(cmd.on ? 'Order: hold fire' : 'Order: resume shooting'); }
    else if (cmd.type === 'fire') { o.fire = cmd.on; say(cmd.on ? 'Order: use fire arrows' : 'Order: plain arrows'); }
    else if (cmd.type !== 'gate') { this.realm?.command(cmd); this.forceFrame = true; }
    else this.driveGate(cmd);
  }
  driveGate(cmd: {id: string | null; open: boolean}) {
    this.machines.order(cmd.id,cmd.open);
    for (const m of this.movers) if (!m.b.gone && (cmd.id === null || m.b.id === cmd.id)) { if (cmd.open) this.realm?.jams.delete(m.b.id); m.want = cmd.open ? 1 : 0; this.emit('gate', m.b.id, `${label(m.b.id)} ${m.kind === 'gate' ? (cmd.open ? 'opening' : 'closing') : cmd.open ? 'lowering' : 'rising'}`, this.pos(m.b)); }
  }
  gateOpen(id: string) {
    const part = this.body(id);
    if (part?.fitting?.gear?.kind === 'slide' && !part.gone) return part.aux;
    return this.movers.find(m => m.b.id === id)?.open ?? 1;
  }

  // ---- bodies ----
  private readonly hanging = new Set<string>();
  private readonly cables = new Set<Cable>();
  /** Part of a workshop trap: hung, carried, rigged or roped into an assembly. */
  rigged(b: Body) { const p = this.bp.pieces.find(q => q.id === b.id); return !!(p && (p.sling || p.cargo || p.assembly)) || [...this.cables].some(c => c.a.body === b || c.b.body === b); }
  private readonly windParts = new Set<Body>();
  private place(p: Piece) {
    const b = this.placeBody(p);
    if (p.assembly && (b.kind === 'board' || b.kind === 'log') && b.rb.isDynamic())
      this.windParts.add(b);
    return b;
  }
  /** Steady pressure on the projected area of each trap part. An impulse
   * through its centre loads the real joints without applying a fake twist. */
  private loadWind() {
    const [x, z] = this.weather.wind;
    if ((!x && !z) || !this.windParts.size) return;
    for (const b of this.windParts) {
      const velocity = b.rb.linvel();
      const relative: V3 = [x - velocity.x, 0, z - velocity.z];
      const [u, v, w] = rot(qinv(this.rotation(b)), relative);
      const [a, h, d] = b.dims;
      // Projected area times airspeed. Logs store radius, boards full widths.
      const flow = b.kind === 'log'
        ? 2 * a * h * Math.hypot(u, w) + Math.PI * a * a * Math.abs(v)
        : h * d * Math.abs(u) + a * d * Math.abs(v) + a * h * Math.abs(w);
      const drag = Math.min(0.5 * 1.225 * flow / HZ, b.rb.mass() * 0.1);
      b.rb.applyImpulse({ x: relative[0] * drag, y: 0, z: relative[2] * drag }, true);
    }
  }
  private placeBody(p: Piece) {
    const S = SPEC[p.kind], q = pieceQ(p), at: V3 = [p.x, p.y, p.z], o: MakeOptions = { type: p.kind, wear: p.wear, spikes: bodySpikes(p) };
    if(p.gear){
      const kind=p.gear.kind,d=sizeOf(p),mass=weightOfGear(p);
      const sensor=triggers(kind)||ring(kind),fluid=looseGear(kind);
      const shape=fluid?this.R.ColliderDesc.cylinder(d[1]/2,d[0]/2).setFriction(.76):this.R.ColliderDesc.cuboid(d[0]/2,d[1]/2,d[2]/2).setSensor(sensor);
      // Wheels are guided by the rail joint. Leave a little clearance at
      // ground level so deck grip doesn't also act as a brake on the wheels.
      if (p.gear.drop !== undefined) {
        const clearance=Math.min(.03,d[1]*.15);
        shape.setTranslation(0,clearance/2,0).setFriction(this.grip(.92));
        (shape.shape as RAPIER.Cuboid).halfExtents.y-=clearance/2;
      }
      const b=this.make(p.id,null,sensor?'trap':movingGear(kind)?'gate':'board',d,at,q,false,
        {...o,mode:fluid||ring(kind)?'dynamic':'kinematic',shape:shape.setMass(mass),mass,fitting:p});
      // It carries its ropes and nothing else, so it needs no mechanism.
      if(ring(kind))b.rb.lockRotations(true,true);
      else this.machines.mount(p,b);
      return b;
    }
    if (p.cargo) {
      const dims = sizeOf(p);
      const shape = this.R.ColliderDesc.ball(dims[0]/2).setDensity(2100).setFriction(this.grip(this.T.stoneFriction));
      const b = this.make(p.id, null, 'stone', dims, at, q, false, {...o,shape});
      b.rb.enableCcd(true);
      b.rb.setAngularDamping(.38);
      return b;
    }
    if (p.tree) return this.make(p.id, null, 'log', [.23, 4.8, .23], at, q, false, {...o, mode: 'kinematic'});
    if (p.sling) {
      this.hanging.add(p.id);
      if (p.kind === 'beam') {
        const [length, diameter] = sizeOf(p);
        return this.make(p.id,null,'log',[diameter/2,length,diameter/2],at,qmul(q,ZUP),false,o);
      }
    }
    const dims = sizeOf(p);
    if (shapeOfPart(p) === 'log') {
      const upright = p.kind === 'post', radius = dims[upright ? 0 : 1]/2;
      const log=this.make(p.id, null, 'log', [radius, dims[upright ? 1 : 0], radius], at, upright ? q : qmul(q, ZUP), false, o);
      if (upright && radius === 0.2 && p.y - dims[1] / 2 > groundUnder(obb(p), this.s.terrain) + 2.6) log.rb.setAdditionalSolverIterations(6); // it stands on another storey. Many more shake a tall frame apart, none let it creep
      if (p.cut) {
        const axis = upright ? 0 : 1;
        log.timberSection = (dims[axis] / S.size[axis]) ** 2;
        if (upright) log.slender = dims[1] / dims[0];
        lookAhead(log);
      }
      restoreBend(log,p.warp);
      return log;
    }
    if (S.shape === 'gate' || S.shape === 'bridge') {
      const b = this.make(p.id, null, S.shape, S.size, at, q, false, { ...o, mode: 'kinematic' });
      const open = S.shape === 'gate' ? this.s.village?.blocked?.[p.id]?.open ?? 0 : 0;
      b.aux = open;
      this.movers.push({ b, kind: S.shape, open, want: 0, p: at, q, hinge: add(at, rot(q, [0, 0, -S.size[2] / 2])) }); this.poseMover(this.movers[this.movers.length - 1], true); return b;
    }
    if (S.shape === 'stairs') { const up = p.y - dims[1] / 2 > groundUnder(obb(p), this.s.terrain) + 0.03, b = this.make(p.id, null, 'stairs', sizeOf(p), at, q, false, { ...o, mode: 'kinematic', ...(up && { off: 0.03 }) }); if (up) this.flights.push(b); return b; }
    if (S.shape === 'engine') return this.make(p.id, null, 'engine', S.size, at, q, false, { ...o, side: 'home', mass: ENGINE[p.kind as 'ballista'].mass, friction: this.grip(1) });
    if (S.shape === 'building') return this.make(p.id, null, 'building', S.size, at, q, false, { ...o, side: 'home', mode: 'kinematic' });
    if (p.kind === 'roof') {
      const mass = S.mass! * riseShare(p), shape = this.R.ColliderDesc.convexHull(new Float32Array(gable(dims).flat()))!.setMass(mass).setFriction(this.grip(this.T.woodFriction));
      const roof = this.make(p.id, null, 'board', dims, at, q, false, { ...o, mass, shape, slate: p.slate }); this.roofs.push(roof); return roof;
    }
    if (p.kind === 'plank' && p.roll && this.bp.fastenings.some(f => f.a === p.id && f.hinge && f.b === 'ground' && wideSwing(f.stops)))
      at[1] += barrelLift(p);
    const body = this.make(p.id, null, shapeOfPart(p) as BodyKind, dims, at, q, false, S.mass ? { ...o, mass: S.mass * riseShare(p) } : { ...o, round: p.round, rim: p.rim, slate: p.slate });
    if (p.cut) lookAhead(body);
    if (p.cut && body.kind === 'board') {
      const axis = p.kind === 'merlon' ? 0 : 1;
      body.timberSection = (dims[axis] * dims[2]) / (S.size[axis] * S.size[2]);
    }
    restoreBend(body,p.warp);
    return body;
  }
  /** Stairs that start on a floor instead of the ground. They come down with it. */
  private flights: Body[] = [];
  private holdStairs() {
    if (!this.flights.length || this.tick % 15) return; this.flights = this.flights.filter(b => !b.gone);
    for (const b of this.flights) {
      const p = this.pos(b), q = this.rotation(b); let held = 0;
      for (const i of [-0.7, 0.7]) for (const k of [-0.85, 0, 0.85]) {
        const o = add(p, rot(q, [i * b.dims[0] / 2, 0.02 - b.dims[1] / 2, k * b.dims[2] / 2]));
        if (this.w.castRay(new this.R.Ray(v(o), { x: 0, y: -1, z: 0 }), 0.17, true, undefined, undefined, undefined, b.rb, c => { const u = this.byCol.get(c.handle); return !u || (u.kind !== 'unit' && u.kind !== 'trap' && u.kind !== 'bolt' && u.kind !== 'ladder'); })) held++;
      }
      if (held < 4) this.shatter(b, 'The floor under it gave way', 'ground');
    }
  }
  private readonly roofs: Body[] = [];
  /** The roof over a point, if there is one. Nothing that flies comes at anybody through it. `pad` counts a little more than the roof itself. */
  roofOver(x: number, y: number, z: number, pad = 0): Body | undefined {
    return this.roofs.find(b => { if (b.gone) return false; const l = rot(qinv(this.rotation(b)), sub([x, y, z], this.pos(b))); return l[1] < 0 && Math.abs(l[0]) < b.dims[0] / 2 + pad && Math.abs(l[2]) < b.dims[2] / 2 + pad; });
  }
  make(id: string, parent: string | null, kind: BodyKind, dims: V3, p: V3, q: Q4, frame: boolean, opt: MakeOptions = {}): Body {
    const R = this.R, d = (opt.mode === 'kinematic' ? R.RigidBodyDesc.kinematicPositionBased() : R.RigidBodyDesc.dynamic()).setTranslation(...p).setRotation(qo(q)).setAngularDamping(kind === 'log' || kind === 'board' ? 0.35 : opt.round ? 0.7 : 0.1).setLinearDamping(0.02); if (opt.slate && kind === 'stone') d.setAdditionalSolverIterations(8); // storeys of stone on thin slabs: without it their joints wring themselves loose
    if (kind === 'boulder' || kind === 'bolt' || opt.round || looseGear(opt.fitting?.gear?.kind)) d.setCcdEnabled(true);
    const steps = kind === 'stairs' ? treads(dims) : []; if (opt.off) for (const t of steps) { t.c[1] += opt.off / 2; t.h[1] -= opt.off / 2; }
    // Several stiff joints converge at each vault stone. Resolve their
    // reactions before treating small solver oscillations as real cracks.
    if (kind === 'wedge') d.setAdditionalSolverIterations(3);
    const rb = this.w.createRigidBody(d), wood = this.grip(this.T.woodFriction), stone = this.grip(this.T.stoneFriction); let c: RAPIER.ColliderDesc;
    const broken = opt.shard && kind === 'stone' && !opt.shape ? shardShape(R, opt.shard)?.setDensity(2100).setFriction(stone) : undefined;
    if (opt.shape ?? broken) c = (opt.shape ?? broken)!;
    else if (kind === 'log') c = R.ColliderDesc.cylinder(dims[1] / 2, dims[0]).setDensity(600).setFriction(wood);
    // A loose wheel rolls: its axle runs along x.
    else if (opt.wreckPart === 'wheel') c = R.ColliderDesc.cylinder(dims[0] / 2, dims[1] / 2).setRotation(qo([0, 0, Math.SQRT1_2, Math.SQRT1_2])).setDensity(600).setFriction(wood);
    else if (kind === 'board') c = R.ColliderDesc.cuboid(dims[0] / 2, dims[1] / 2, dims[2] / 2)[opt.mass ? 'setMass' : 'setDensity'](opt.mass ?? 600).setFriction(wood);
    else if (kind === 'stone' && opt.round && dims[0] === dims[1] && dims[1] === dims[2]) c = R.ColliderDesc.ball(dims[0] / 2).setDensity(2100).setFriction(stone);
    else if (kind === 'stone') c = R.ColliderDesc.cuboid(dims[0] / 2, dims[1] / 2, dims[2] / 2).setDensity(2100).setFriction(stone);
    else if (kind === 'wedge') {
      const o = ARCH.outerChord * (dims[1] / ARCH.thick) / 2, i = o * ARCH.taper, h = dims[1] / 2, z = dims[2] / 2;
      c = R.ColliderDesc.convexHull(new Float32Array([-i, -h, -z, i, -h, -z, -o, h, -z, o, h, -z, -i, -h, z, i, -h, z, -o, h, z, o, h, z]))!.setDensity(2100).setFriction(stone);
    } else if (kind === 'boulder') c = R.ColliderDesc.ball(dims[0]).setMass(opt.mass ?? 200).setFriction(stone);
    else if (kind === 'bolt') c = R.ColliderDesc.capsule(dims[1] / 2, dims[0]).setMass(opt.mass ?? 18).setFriction(0.6);
    else if (kind === 'bell') c = R.ColliderDesc.cylinder(dims[1] / 2, dims[0]).setMass(90).setFriction(0.4);
    else if (kind === 'unit') c = R.ColliderDesc.capsule(dims[1], dims[0]).setMass(opt.mass ?? 80).setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min);
    else if (kind === 'stairs') { const t = steps.pop()!; c = R.ColliderDesc.cuboid(...t.h).setTranslation(...t.c).setFriction(wood); }
    else c = R.ColliderDesc.cuboid(dims[0] / 2, dims[1] / 2, dims[2] / 2).setMass(opt.mass ?? 300).setFriction(wood);
    if (opt.friction !== undefined) c.setFriction(opt.friction);
    c.setRestitution(0).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(250);
    const col = this.w.createCollider(c, rb);
    const b = this.register(rb, col, id, parent, kind, dims, p, q, frame, opt);
    // The last tread owns the primary collider. Every other tread must
    // resolve back to this same body for contact, damage and navigation.
    if (kind === 'stairs') for (const t of steps) {
      const tread = R.ColliderDesc.cuboid(...t.h).setTranslation(...t.c).setFriction(wood).setRestitution(0)
        .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(250);
      this.byCol.set(this.w.createCollider(tread, rb).handle, b);
    }
    // Raised sides are part of the deck: same body, same contacts and damage.
    if (kind === 'board' && opt.rim) for (const r of rimBoxes(dims, opt.rim)) {
      const side = R.ColliderDesc.cuboid(...r.h).setTranslation(...r.c).setDensity(600).setFriction(wood).setRestitution(0)
        .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(250);
      this.byCol.set(this.w.createCollider(side, rb).handle, b);
    }
    return b;
  }
  // Bonded stones already own a Rapier body. Start recording it only once it moves.
  /** What hits this collider hits that body, while it is part of something bigger. */
  lend(col: RAPIER.Collider, b?: Body) { if (b) this.byCol.set(col.handle, b); else this.byCol.delete(col.handle); }
  freeStone(rb: RB, col: RAPIER.Collider, id: string, parent: string, dims: V3, wear: number, ring: boolean) {
    rb.setBodyType(this.R.RigidBodyType.Dynamic, true);
    col.setActiveEvents(this.R.ActiveEvents.CONTACT_FORCE_EVENTS);
    col.setContactForceEventThreshold(250);
    const b = this.register(rb, col, id, parent, 'stone', dims, arr(rb.translation()), qa(rb.rotation()), false, {
      wear,
      ring: ring || undefined,
    });
    b.shifted = true;
    this.forceFrame = true;
    return b;
  }
  private register(
    rb: RB,
    col: RAPIER.Collider,
    id: string,
    parent: string | null,
    kind: BodyKind,
    dims: V3,
    p: V3,
    q: Q4,
    frame: boolean,
    opt: MakeOptions,
  ) {
    if (opt.spikes) this.spiked = true;
    const b: Body = {
      slot: this.bodies.length,
      id,
      parent,
      kind,
      dims,
      born: this.tick,
      died: Infinity,
      frame,
      cut: opt.cut ?? [false, false],
      ends: opt.ends,
      size: opt.size,
      ring: opt.ring,
      cord: opt.cord,
      type: opt.type,
      side: opt.side,
      animal:opt.animal, nameId: opt.nameId, fitting:opt.fitting, wreckPart:opt.wreckPart, round:opt.round, rim:opt.rim, spikes:opt.spikes, slate:opt.slate, hot:opt.hot, storeys:opt.storeys, shard:opt.shard,
      mass: opt.mass,
      rb,
      col,
      home: p,
      up0: rot(q, [0, 1, 0]),
      shifted: false,
      load: 0,
      crush: 0,
      press: [0, 0],
      hung: [0, 0],
      rest: new Map(),
      fresh: null,
      sustain: 0,
      gone: false,
      wear: opt.wear ?? 0,
      fire: 0,
      aux: 0,
      hp: 1,
    };
    this.bodies.push(b);
    this.byCol.set(col.handle, b);
    this.byId.set(id, b);
    this.out.bodies.push(this.meta(b));
    return b;
  }
  private meta(b: Body): BodyMeta {
    return {
      slot: b.slot,
      id: b.id,
      parent: b.parent,
      kind: b.kind,
      dims: b.dims,
      born: b.born,
      died: b.died,
      frame: b.frame,
      cut: b.cut,
      ends: b.ends,
      size: b.size,
      ring: b.ring,
      cord: b.cord,
      type: b.type,
      side: b.side,
      animal:b.animal, nameId: b.nameId, fitting:b.fitting, wreckPart:b.wreckPart, round:b.round, rim:b.rim, spikes:b.spikes, slate:b.slate, hot:b.hot, storeys:b.storeys, shard:b.shard,
      mass: b.mass,
    };
  }
  /** Takes a body out of the world. Its joints go with it unless the caller saved them first. */
  private loseSupport(b: Body) {
    // A split carries its lines over to the halves before it comes here.
    // Whatever is still tied has nothing left to hold on to.
    if (this.cables.size) for (const l of [...this.links]) {
      if (l.cable && (l.a === b || l.b === b || l.cable.guides.some(g=>g.body===b)))
        this.release(l, b.id, l.cable.tension, label(b.id) + ' no longer supports the ' + (l.cable.material==='chain'?'chain':'rope'));
    }
    if (!this.hanging.size || b.type !== 'post') return;
    for (const l of [...this.links]) if (l.retainer?.supports.some(s => s.body === b))
      this.release(l, b.id, 0, label(b.id) + ' broke away before the trigger');
  }
  /** Takes the lines off a piece about to break at `cut`, for its halves to carry
   * on holding. A knot right at the break has nothing left around it and lets go. */
  private unhitch(b: Body, ax: 0 | 1, cut: number, crushed: number): Link[] {
    const kept: Link[] = [];
    if (this.cables.size) for (const l of [...this.links]) {
      const knots = l.cable?.path.filter(p => p.body === b);
      if (!knots?.length) continue;
      if (knots.some(p => Math.abs((p.rest ?? p.local)[ax] - cut) < crushed + KNOT)) {
        this.release(l, b.id, l.cable!.tension, label(b.id) + ' broke where the ' + (l.cable!.material === 'chain' ? 'chain' : 'rope') + ' was tied');
        continue;
      }
      this.links.splice(this.links.indexOf(l), 1); this.detach(l); kept.push(l);
    }
    return kept;
  }
  remove(b: Body) {
    if (b.gone) return;
    this.windParts.delete(b);
    if(b.fitting)this.machines.remove(b);
    this.loseSupport(b);
    for (const l of this.links.filter(l => l.a === b || l.b === b)) { this.links.splice(this.links.indexOf(l), 1); this.detach(l); }
    b.gone = true; b.died = this.tick; for (let i = 0; i < b.rb.numColliders(); i++) this.byCol.delete(b.rb.collider(i).handle); if (this.byId.get(b.id) === b) this.byId.delete(b.id);
    this.w.removeRigidBody(b.rb); this.out.bodies.push(this.meta(b)); this.forceFrame = true;
  }

  // ---- building while it runs ----
  /** Puts a piece up in the middle of everything. Only call between physics steps. */
  raise(p: Piece) { this.tracksLeft = this.tracksLeft.filter(t => t.id !== p.id); this.bp.pieces = this.bp.pieces.filter(q => q.id !== p.id); this.bp.pieces.push(p); if (animal(p.gear?.kind)) this.units.release(p); else if (isTrap(p.kind)) { this.traps.lay(p); if (p.kind === 'moat') this.moats.opened(); } else { const b = this.place(p); if (p.sling) suspend(this,p); if (b.kind === 'engine') this.engines.mount(b); if (p.pegged) this.peg(p); else if (b.kind === 'stone') for (const q of this.bp.pieces) if (q.pegged) this.peg(q, p); } this.forceFrame = true; }
  private pegs: { b: Body; on: Body; off: V3 }[] = [];
  /** Iron pegs hold the floor of a hoarding to the stones it lies on, so that it does not creep off them under the feet of whoever is on it. A post is dowelled into the stone under its foot. */
  private peg(p: Piece, only?: Piece) {
    const b = this.byId.get(p.id); if (!b || this.pegs.some(k => k.b === b && !k.on.gone)) return;
    const [at] = (only ? [only] : this.bp.pieces).filter(q => SPEC[q.kind].mat === 'stone' && !q.round && !q.inactive && this.byId.has(q.id) && Math.hypot(q.x - p.x, q.z - p.z) < 5).flatMap(q => contacts([p, q], []).filter(c => c.b === q.id)).sort((m, n) => dist(m.p, [p.x, m.p[1], p.z]) - dist(n.p, [p.x, n.p[1], p.z]));
    const on = at && this.byId.get(at.b); if (on && b.kind === 'log') { if (!this.links.some(l => l.id === 'peg-' + p.id)) this.link('peg-' + p.id, on, b, at.p, 'iron'); } else if (on) this.pegs.push({ b, on, off: sub(this.pos(b), this.pos(on)) });
  }
  /** They push the floor back along the wall, no harder than a peg can, and shear off when it has moved a hand's breadth. */
  private holdPegs() {
    if (!this.pegs.length) return; const slack = (k: { b: Body; on: Body; off: V3 }) => sub(sub(this.pos(k.b), this.pos(k.on)), k.off); this.pegs = this.pegs.filter(k => !k.b.gone && !k.on.gone && len(slack(k)) < 0.1);
    for (const k of this.pegs) { const d = slack(k), u = k.b.rb.linvel(), w = k.on.rb.linvel(), x = -PEG.k * d[0] - PEG.c * (u.x - w.x), z = -PEG.k * d[2] - PEG.c * (u.z - w.z), f = Math.min(1, PEG.max / (Math.hypot(x, z) || 1)) / HZ; const at = k.b.rb.translation(); at.y -= k.b.dims[1] / 2; k.b.rb.applyImpulseAtPoint({ x: x * f, y: 0, z: z * f }, at, true); k.on.rb.applyImpulseAtPoint({ x: -x * f, y: 0, z: -z * f }, at, true); }
  }
  tie(f: Fastening) {
    if (f.cable && this.links.some(l => l.id === f.id)) return;
    const l = this.connect(f);
    if (!l) return;
    this.openedCatches.delete(f.id);
    this.bp.fastenings = this.bp.fastenings.filter(q => q.id !== f.id);
    this.bp.fastenings.push(f);
    if (!l.cable) remember(this, l);
    if (f.rig) this.rigging.install(f.id, f.rig);
    // Rebuild retires the old host and reuses its cable id in the same
    // command. Keep the old release in history, but distinguish it from a
    // break occurring *after* installation, even within this physics tick.
    if (l.cable) for (const e of this.out.events)
      if (e.tick === this.tick && e.type === 'release' && e.tie === f.id) e.replaced = true;
    this.out.built.push({ ...(l.cable ? { tick: this.tick } : {}), pieces: [], fastenings: [f], untied: [] });
  }
  untie(a: string, z: string, id?: string) {
    const l = this.links.find(l => {
      if (id === undefined ? !!l.cable : l.id !== id) return false;
      const end = l.retainer ? 'ground' : l.a?.id ?? 'ground';
      return (l.b.id === a && end === z) || (l.b.id === z && end === a);
    });
    if (!l) return;
    this.links.splice(this.links.indexOf(l), 1);
    this.detach(l);
    forget(this, l.id);
    this.bp.fastenings = this.bp.fastenings.filter(f => f.id !== l.id);
    this.out.built.push({ pieces: [], fastenings: [], untied: [l.id] });
  }
  /** Withdraw a complete design between raids. Detach its joints first so
   * retiring a host can't trip a switch or emit spurious break events. */
  withdrawTrap(ids:Set<string>,lines:Set<string>) {
    const owns=(b:Body)=>ids.has(b.origin??b.parent??b.id)||ids.has(b.id);
    for(const l of [...this.links]){
      if(!lines.has(l.id)&& !owns(l.b)&&!(l.a&&owns(l.a))&&!l.cable?.guides.some(g=>owns(g.body)))continue;
      this.links.splice(this.links.indexOf(l),1);this.detach(l);
      if(l.kind==='rope')this.rigging.released(l,true);
      forget(this,l.id);
      this.openedCatches.delete(l.id);
    }
    for(const id of ids){
      this.hanging.delete(id);
      const oil=this.body('slick-'+id); if(oil)this.discard(oil);
    }
    for(const b of this.bodies)if(!b.gone&&owns(b))this.discard(b);
    for(const key of lines)this.openedCatches.delete(key);
    this.bp.pieces=this.bp.pieces.filter(p=>!ids.has(p.id));
    this.bp.fastenings=this.bp.fastenings.filter(f=>!lines.has(f.id));
    this.out.built.push({tick:this.tick,pieces:[],fastenings:[],untied:[...lines]});
    this.forceFrame=true;
  }
  /** Tells the recording what went up, so its ropes and frames are drawn. */
  built(pieces: Piece[], fastenings: Fastening[]) { this.out.built.push({ pieces, fastenings, untied: [] }); }
  /** Takes something down for good, whatever kind it is. */
  discard(b: Body) { if (b.gone) return; const e = this.engines.find(b.id); if (e) { this.engines.dismiss(e); e.alive = false; } if (b.kind === 'trap') this.traps.lift(b.id); this.movers = this.movers.filter(m => m.b !== b); for (const l of this.links) if (l.a === b || l.b === b) forget(this, l.id); this.remove(b); }
  refresh() { this.rebuildNav(); this.units.war.before(); this.forceFrame = true; }
  /** Closes the recording so far and opens a new one that starts with what is here now. Keeps hours of siege from filling the memory. */
  restart() {
    // Broken pieces are plain rubble from here on, and rubble has no lines.
    for (const l of [...this.links]) if (l.cable?.path.some(p => p.body.parent && isPiece(p.body)))
      this.release(l, null, l.cable.tension, 'The broken piece was cleared from the line');
    Object.assign(this.bp, this.survey('record')); this.frame(); this.past.push(this.out); this.out = this.blank(); this.out.fresh = structuredClone(this.bp);
    this.bodies = this.bodies.filter(b => !b.gone); this.bodies.forEach((b, i) => { if(b.fitting)b.fitting={...b.fitting,motion:this.machines.state(b.id)}; b.slot = i; b.rest.clear(); this.out.bodies.push(this.meta(b)); }); this.last = null;
    this.units.again(); this.units.saps.again(); this.traps.resume(); this.rigging.resume(); this.engines.list = this.engines.list.filter(e => !e.b.gone); this.shots.again(); this.realm?.repeatScars(); if (this.orders.target) this.out.commands.push({ tick: this.tick, cmd: { type: 'target', id: this.orders.target } }); this.frame();
  }

  // ---- fastenings ----
  private connect(f: Fastening) {
    if (f.cable) {
      const rope = cableFor(this, f);
      if (!rope) return;
      // The first editor selection is the controllable end (Link.b).
      return this.link(f.id, rope.b.body, rope.a.body, [0, 0, 0], 'rope', rope);
    }
    const a = this.body(f.a), b = f.b === 'ground' ? null : this.body(f.b);
    if (!a || b === undefined) return;
    const part = this.bp.pieces.find(p => p.id === f.a);
    const stock = !b && part;
    const at = stock && usesEdgeFoot(stock) ? groundSeat(obb(stock)) : this.meet(b, a);
    if (f.hinge && f.kind === 'iron') {
      const first = part!;
      const second = this.bp.pieces.find(p => p.id === f.b) ?? null;
      const seat = hingeSeat(first, second, at, f.stops);
      if (stock && stock.kind === 'plank' && !stock.gear && wideSwing(f.stops)) seat.at[1] += barrelLift(stock);
      // Stops describe the leaf relative to its support, regardless of selection order.
      const limits = f.stops;
      const stops = seat.leaf === second && limits && 'min' in limits
        ? { ...limits, min: -limits.max, max: -limits.min } : limits;
      return this.link(f.id, b, a, seat.at, 'iron', undefined, true, seat.frame, stops);
    }
    // Rapier solves the three spring axes in sequence. Turn those axes with
    // the workshop piece so placing the rig diagonally cannot increase flex.
    const frame = part?.assembly && !f.pivot ? yawQ(part.yaw * Math.PI / 180) : undefined;
    const l = this.link(f.id, b, a, at, f.kind, undefined, f.kind === 'iron' && !!f.pivot, frame, f.stops);
    // A light shield on boards that posts bear down on: the joint shows several times the turn of the boards, which is no load on the shield.
    if (b && f.kind !== 'mortar' && this.bp.pieces.some(p => p.kind === 'merlon' && p.cut && p.y - p.cut[1] / 2 > 2.6 && (p.id === f.a || p.id === f.b))) l.limit *= 2;
    // Clamped by one edge, a leaning board has half the grip: a light one stands, a loaded ramp wants a prop.
    if (stock && !l.pivot && usesEdgeFoot(stock) && shapeOfPart(stock) === 'board') l.limit /= 2;
    return l;
  }
  /** Where two pieces meet, good enough as a joint anchor. */
  private meet(a: Body | null, b: Body): V3 {
    const half = (o: Body): V3 => (o.kind === 'log' ? [0, o.dims[1] / 2, 0] : o.kind === 'wedge' ? [0, 0, 0] : [o.dims[0] / 2, 0, o.kind === 'board' ? o.dims[2] / 2 - 0.05 : 0]);
    if (!a && this.hanging.has(b.id)) return b.home;
    if (!a) { const h = this.reach(b); return [b.home[0], b.home[1] - h, b.home[2]]; }
    const clampTo = (o: Body, x: V3): V3 => { const q = qa(o.rb.rotation()), l = rot(qinv(q), sub(x, o.home)), h = half(o); return add(o.home, rot(q, [Math.max(-h[0], Math.min(h[0], l[0])), Math.max(-h[1], Math.min(h[1], l[1])), Math.max(-h[2], Math.min(h[2], l[2]))])); };
    let p = a.home, q = b.home; for (let i = 0; i < 20; i++) { p = clampTo(a, q); q = clampTo(b, p); }
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  }
  /** Half the height a body covers as it was first placed. */
  private reach(b: Body) { const q = qa(b.rb.rotation()), h = b.kind === 'log' ? [b.dims[0], b.dims[1] / 2, b.dims[0]] : b.dims.map(x => x / 2); return [[1, 0, 0], [0, 1, 0], [0, 0, 1]].reduce((s, a, i) => s + Math.abs(rot(q, a as V3)[1]) * h[i], 0); }
  link(id: string, a: Body | null, b: Body, at: V3, kind: Link['kind'], cable?: Cable, pivot = false, frame?: Q4, stops?: Fastening['stops']): Link {
    const pose = (o: Body | null): [V3, Q4] => (o ? [this.pos(o), this.rotation(o)] : [[0, 0, 0], [0, 0, 0, 1]]), [ta, qA] = pose(a), [tb, qB] = pose(b);
    const t = kind === 'hook' ? { k: 0, limit: this.T.bellHook } : { k: this.T[kind].k, limit: this.T[kind].limit * (kind === 'frame' ? 1 : this.T.fastenStrength) };
    const l: Link = { id, a, b, pa: cable?.b.local ?? rot(qinv(qA), sub(at, ta)), pb: cable?.a.local ?? rot(qinv(qB), sub(at, tb)), fa: qinv(qA), fb: qinv(qB), k: t.k, limit: t.limit, over: 0, kind };
    if (cable) {l.cable = cable;l.limit=lineRating(cable.material,l.limit);}
    // A pin shares a point but applies no aligning torque. Two pins on
    // different supports define an axle without prescribing what rotates.
    if (pivot) { l.k = 0; l.pivot = true; this.pins ??= new PinLoad() }
    if (stops) l.stops = stops;
    if (pivot && frame) {
      // The axle bears on two iron cheeks. Both share the pin reaction.
      l.limit *= 2;
      l.hinge = true;
    }
    // Bounded ball joints turn about the first part's local axes, even
    // when the whole plan has been rotated for placement in the yard.
    // A lying log is stored on its end, so its own axes are those before that turn.
    if (stops && 'axes' in stops && !stops.free) frame = b.kind === 'log' && b.type !== 'post' ? qmul(qB, qinv(ZUP)) : qB;
    if (frame) {
      l.fa = qmul(l.fa, frame);
      l.fb = qmul(l.fb, frame);
    }
    if (!a && kind === 'rope' && this.hanging.has(b.id)) {
      const p = this.bp.pieces.find(p => p.id === b.id)!;
      if (p.sling?.deadfall) {
        const catchment = catchDeck(this,p,b);
        l.retainer = catchment;
        l.joint = catchment.joints[0];
        this.links.push(l);
        return l;
      }
      const line = retainerFor(p, this.bp.pieces, this.s.terrain);
      const stays = linesFor(p, this.bp.pieces);
      const supports = [...stays, line].flatMap(({anchor, local, pivot}) => {
        const body = anchor && this.body(anchor.id);
        return body ? [{body, local, pivot}] : [];
      });
      l.a = line.anchor ? this.body(line.anchor.id) ?? null : null;
      l.pa = line.local; l.pb = line.hand;
      // Only the stress gauge uses static force balance. Rapier carries the
      // actual weight through the three moving, tension-only constraints.
      const [left, right] = stays;
      const back = left && right ? Math.hypot((left.pivot[0]+right.pivot[0])/2-p.x, (left.pivot[2]+right.pivot[2])/2-p.z) : 0;
      const rise = left && right ? (left.pivot[1]+right.pivot[1])/2-p.y : 0;
      const lever = back*(line.pivot[1]-p.y) + rise*Math.hypot(line.pivot[0]-p.x,line.pivot[2]-p.z);
      const tension = b.rb.mass() * this.T.gravity * back * line.length / Math.max(.01, lever);
      l.retainer = { length: line.length, supports, tension };
    }
    if (kind === 'mortar' && a) l.bond = mortarBond(a, b, qA, qB, frame ?? [0, 0, 0, 1]);
    this.attach(l); this.links.push(l); return l;
  }
  private detach(l: Link) {
    if (l.bond) seatBond(l, false);
    if (l.cable) this.cables.delete(l.cable);
    // A rope join with nothing left to hold it is gone too.
    for (const b of [l.a, l.b]) if (isJoin(b) && !b.gone) this.later(() => { if (!b.gone && !this.links.some(k => k.a === b || k.b === b || k.cable?.guides.some(g => g.body === b))) this.remove(b); });
    // Releasing a deck clears every rope in this step, leaving only the
    // independent chute pivots. A broken anchor may already be gone.
    if (l.retainer?.joints) {
      for (const joint of l.retainer.joints) if (joint.isValid()) this.w.removeImpulseJoint(joint, true);
    } else if (l.joint) this.w.removeImpulseJoint(l.joint, true);
  }
  /** What never moves, for ropes that are tied to the ground or a wall. */
  get anchorage() { return this.ground; }
  private attach(l: Link) {
    if (l.bond) seatBond(l, true);
    if (l.cable) {
      this.cables.add(l.cable);
      // A redirect has one shared length, solved before each world step.
      // Lines that meet at a rope join are solved there too.
      if (l.cable.via || joined(l.cable)) return;
      const rope = this.R.JointData.rope(l.cable.length, v(l.pa), v(l.pb));
      l.joint = this.w.createImpulseJoint(rope, l.cable.b.body.rb, l.cable.a.body.rb, true);
      return;
    }
    if (l.retainer) {
      const rope = this.R.JointData.rope(l.retainer.length, v(l.pa), v(l.pb));
      l.joint = this.w.createImpulseJoint(rope, l.a?.rb ?? this.ground, l.b.rb, true);
      return;
    }
    if (l.hinge) {
      // Rapier's revolute joint frees local X. Local frames must agree in
      // world space even for a raised deck or a rotated post.
      const joint = this.R.JointData.revolute(v(l.pa), v(l.pb), v([1,0,0]));
      const pin = this.w.createImpulseJoint(joint, l.a?.rb ?? this.ground, l.b.rb, true);
      pin.setLocalFrame1(v(l.pa), qo(l.fa));
      pin.setLocalFrame2(v(l.pb), qo(l.fb));
      // Avoid a second contact constraint fighting the axle at the seam.
      const raw = (pin as unknown as { rawSet: RawJoints }).rawSet;
      const deck = !l.a && this.bp.pieces.find(p => p.id === l.b.id && p.kind === 'plank' && !p.gear);
      const degrees = Math.PI / 180;
      if (!l.stops?.free) {
        const { min, max } = l.stops && 'min' in l.stops ? l.stops : { min: deck ? 0 : -90, max: 90 };
        // A raised deck starts partway through its arc. Negative tilt lifts
        // the opposite end and reverses the sense of both stops.
        const start = deck ? deck.roll ?? 0 : 0;
        const [lo, hi] = start < 0 ? [-max, -min] : [min, max];
        raw.jointSetLimits(pin.handle, 3, (lo - start) * degrees, (hi - start) * degrees);
      }
      // Bearing drag only. Zero stiffness leaves the angle load-driven.
      if (deck) raw.jointConfigureMotorPosition(pin.handle, 3, 0, 0, 5.5);
      pin.setContactsEnabled(!l.a);
      l.joint = pin;
      return;
    }
    const axes = l.pivot && l.stops && 'axes' in l.stops && !l.stops.free ? l.stops.axes : undefined;
    // Lock a zero-width axis directly. Two coincident stops can fight each
    // other and tear a spinning post free as it passes a quarter turn.
    const mask = this.R.JointAxesMask;
    const locks = axes?.reduce((bits, angle, i) => angle === 0 ? bits | (mask.AngX << i) : bits, 0);
    const joint = locks
      ? this.R.JointData.generic(v(l.pa), v(l.pb), v([1,0,0]), mask.LinX | mask.LinY | mask.LinZ | locks)
      : this.R.JointData.spherical(v(l.pa), v(l.pb));
    const j = this.w.createImpulseJoint(joint, l.a ? l.a.rb : this.ground, l.b.rb, true);
    // Rapier 0.21 hands ball joints back under the wrong wrapper class, so motors are set on the raw joint set.
    const raw = (j as unknown as { rawSet: RawJoints }).rawSet;
    j.setLocalFrame1(v(l.pa), qo(l.fa)); j.setLocalFrame2(v(l.pb), qo(l.fb)); j.setContactsEnabled(!!l.pivot && !l.a); /* like a hinge, a swivel turns clear of the part that holds it: resting on it, an arm would pry itself off instead of swinging */
    axes?.forEach((angle, i) => {
      const limit = angle * Math.PI / 180;
      if (angle > 0 && angle < 180) raw.jointSetLimits(j.handle, 3 + i, -limit, limit);
    });
    if (l.k) for (const ax of [3, 4, 5]) { raw.jointConfigureMotorModel(j.handle, ax, 1); raw.jointConfigureMotorPosition(j.handle, ax, 0, l.k, l.k * 0.04); }
    l.joint = j;
  }
  /** Joint load for the stress overlay and release triggers. */
  flex(l: Link): number {
    return Math.max(this.bending(l), (l.bond?.pull ?? 0) * l.limit);
  }
  /** Spring stiffness times measured flex. Only the physics step advances damage. */
  private bending(l: Link, sample = false): number {
    if (l.cable) return l.cable.tension;
    if (l.pivot) return this.pins?.read(l) ?? 0;
    if (l.retainer) {
      if (l.retainer.joints) return l.retainer.tension;
      const point = l.a ? add(this.pos(l.a), rot(this.rotation(l.a), l.pa)) : l.pa;
      return dist(point, this.pos(l.b)) < l.retainer.length - .02 ? 0 : l.retainer.tension;
    }
    const qA: Q4 = l.a ? this.rotation(l.a) : [0, 0, 0, 1], qB = this.rotation(l.b);
    const frame = qmul(qA, l.fa), r = qmul(qinv(frame), qmul(qB, l.fb));
    if (sample && l.bond && this.tick > 20) loadBond(this, l, l.bond, qA, qB, frame, r);
    return 2 * Math.asin(Math.min(1, Math.hypot(r[0], r[1], r[2]))) * l.k;
  }
  // An unspent line is an invoice for an explicit Rebuild, never a free
  // reset on autosave. Replacing the fastening invalidates this association.
  private readonly unspent = new WeakMap<Fastening, Fastening>();
  private pins?: PinLoad;
  private paid = false;
  private loadStack?: { pieces: Piece[]; above: Map<string, string[]> };
  /** Loose pieces have no joint, but replacing their deck through them would
   * leave two colliders occupying the same space. Trace original contacts up
   * the stack only. Cache by build revision, never by a moving pose. */
  private passengers() {
    const pieces=this.bp.pieces;
    if(this.loadStack?.pieces===pieces)return this.loadStack.above;
    const above=new Map<string,string[]>(), heights=new Map(pieces.map(p=>[p.id,p.y]));
    for(const c of contacts(pieces,[])){
      if(c.b==='ground')continue;
      const a=heights.get(c.a)!,b=heights.get(c.b)!;
      if(Math.abs(a-b)<.01 || c.p[1]<=Math.min(a,b) || c.p[1]>=Math.max(a,b))continue;
      const from=a<b?c.a:c.b,to=a<b?c.b:c.a;
      above.set(from,[...(above.get(from)??[]),to]);
    }
    this.loadStack={pieces,above};
    return above;
  }
  isPaid(f:Fastening){return this.unspent.has(f)}
  /** Moving side of the mechanism, including attached panels. Do not walk
   * through footings into unrelated buildings that share a support. */
  spentParts() {
    const result = new Set<string>();
    if (!this.paid) return result;
    const fixed = new Set(this.links.filter(l=>!l.a && !l.pivot && !l.retainer).map(l=>l.b.id));
    const add = (b:Body | null | undefined) => {
      if(b && isPiece(b) && !b.gone && !fixed.has(b.id) && b.rb.isDynamic())result.add(b.id);
    };
    const spent=new Set(this.bp.fastenings.filter(f=>this.unspent.has(f)).map(f=>f.id));
    for (const l of this.links) if (l.cable && spent.has(l.id)) {
      add(l.a); add(l.b); for(const g of l.cable.guides)add(g.body);
    }
    if(!result.size)return result;
    const above=this.passengers();
    for (let n = -1; result.size!==n;) {
      n=result.size;
      for(const id of result)for(const top of above.get(id)??[])add(this.body(top));
      for (const l of this.links) {
        if (!result.has(l.b.id) && !(l.a && result.has(l.a.id)) &&
            !l.cable?.guides.some(g=>result.has(g.body.id))) continue;
        add(l.a); add(l.b); for(const g of l.cable?.guides??[])add(g.body);
      }
    }
    return result;
  }
  private motion(parts:Set<string>, lines:Fastening[]): RigMotion | undefined {
    const paid = lines.flatMap(f=>{
      const rig=this.unspent.get(f)?.rig;
      return rig ? [{id:f.id,rig}] : [];
    });
    if(!paid.length)return;
    const poses=[...parts].flatMap(id=>{
      const b=this.body(id);
      return b && !b.gone ? [{id,p:this.pos(b),q:this.rotation(b),velocity:arr(b.rb.linvel()),spin:arr(b.rb.angvel())}] : [];
    });
    return {paid,poses};
  }
  private resumeMotion(data: RigMotion) {
    if (!Array.isArray(data?.paid) || !Array.isArray(data.poses))return;
    for(const row of data.paid) {
      const f=this.bp.fastenings.find(f=>f.id===row?.id);
      const rig=cleanRig(row?.rig); if(!f?.cable || f.rig || !rig?.payout || !rig.wire)continue;
      const slack=(f.cable.slack??0)-rig.payout;
      const original = {...f,rig,cable:{...f.cable,slack:Math.max(0,slack)}};
      const host=this.bp.pieces.find(p=>p.id===f.a);
      if(!host || slack<-.00001 || cableError(original,this.bp.pieces) || wireError(host,this.s,rig))continue;
      this.unspent.set(f,original);this.paid=true;
    }
    const parts=this.spentParts();
    for(const row of data.poses) {
      if(!row || !parts.has(row.id))continue;
      const b=this.body(row.id);
      const vector=(a:number[],n=3)=>Array.isArray(a)&&a.length===n&&a.every(v=>Number.isFinite(v)&&Math.abs(v)<200);
      if(!b || !vector(row.p)|| !vector(row.q,4)|| Math.abs(Math.hypot(...row.q)-1)>.001||
          !vector(row.velocity)|| !vector(row.spin))continue;
      // The ropes and pins already have their authored lengths and local
      // anchors. Restore physical poses before the first frame or solver step.
      b.rb.setTranslation(v(row.p),true);b.rb.setRotation(qo(row.q),true);
      b.rb.setLinvel(v(row.velocity),true);b.rb.setAngvel(v(row.spin),true);
    }
  }
  /** Unreeve only the reserved length. Rapier fixes the length at joint
   * creation, so replace that constraint on the same bodies at the same
   * local points. Never set a pose, velocity, or outcome here. */
  payOut(l: Link, by: string | null, why: string) {
    const line = l.cable;
    const f = this.bp.fastenings.find(f => f.id === l.id);
    const metres = f?.rig?.payout;
    if (!metres || !line || !f?.cable || !this.links.includes(l) || cableError(f, this.bp.pieces)) return false;
    const open: Fastening = { ...f, rig: undefined, cable: { ...f.cable, slack: (f.cable.slack ?? 0) + metres } };
    this.detach(l);
    line.length += metres;
    line.tension = 0;
    this.attach(l);
    for (const tip of line.path) tip?.body.rb.wakeUp();
    this.unspent.set(open, f);this.paid=true;
    this.rigging.released(l, true);
    this.bp = { ...this.bp, fastenings: this.bp.fastenings.map(q => q === f ? open : q) };
    this.realm?.spent(this.spentParts());
    this.forceFrame = true;
    this.out.built.push({ tick: this.tick, pieces: [], fastenings: [open], untied: [] });
    this.emit('order', l.b.id, 'Tripwire released ' + metres + ' m of ' + (line.material==='chain'?'chain':'rope'),
      add(this.pos(l.b), rot(this.rotation(l.b), l.pb)),
      { tie: l.id, rope: 'paid', other: by ?? undefined, inferred: why, previousRig: f.rig });
    return true;
  }
  readonly openedCatches=new Set<string>();
  release(l: Link, by: string | null, load: number, why?: string, reusable=false, cause?: SimEvent['rupture'] | 'manual') {
    const rupture = cause === 'manual' ? undefined : cause;
    const i = this.links.indexOf(l); if (i < 0) return; this.links.splice(i, 1);
    if(reusable)this.openedCatches.add(l.id);
    this.detach(l); this.forceFrame = true;
    if (l.cable) {
      const c=l.cable;this.snapped.push([l.id,c.tension/l.limit,c.high??c.tension/l.limit,c.highTick??this.tick,c.fatigue??0]);
      forget(this, l.id);
    }
    if (l.kind === 'rope') this.rigging.released(l);
    const pos = add(this.pos(l.b), rot(this.rotation(l.b), l.cable?.a.local??l.pb)); if (l.b.frame) this.damaged = true;
    if (l.kind === 'hook') { if (l === this.watchHook) this.watchHook = null; else this.hook = null; this.bellLost = l.b === this.watch ? 'The east bell broke loose' : 'The bell broke loose'; this.emit('bell-detached', l.b.id, 'Bell detached from its beam', pos, { contacts: this.touching(l.b), inferred: by === 'ground' ? 'Fell and hit the ground' : by ? `Hit by ${label(by)}` : undefined, power: load }); return; }
    const A = l.a ? label(l.a.id) : 'the ground', noun = rupture && why ? why :
      l.hinge ? 'Hinge broke' : l.cable ? (l.cable.material === 'chain' ? 'Chain released' : 'Rope released') :
      l.kind === 'mortar' ? 'Mortar cracked' : 'Fastening released';
    this.emit('release', l.b.id, this.hanging.has(l.b.id) ? pieceLabel(l.b.id,this.bp.pieces.find(p=>p.id===l.b.id)) + ' released' : `${noun}: ${label(l.b.id)} from ${A}`, pos, { ...(cause === 'manual' ? {manualRelease: true} : reusable && {triggeredRelease: true}), ...(rupture && { rupture }), tie: l.id, other: l.a?.id ?? 'ground', contacts: this.touching(l.b), power: load,
      inferred: why ?? (l.over > this.T.sustainedTicks ? 'Held too much bending load for too long' : by && by !== 'ground' ? `Bending load after ${label(by)} made contact` : 'Bending load passed along the structure') });
  }

  step() {
    if (this.ended) return;
    const s = this.s;
    for (const c of this.script) if (c.tick === this.tick) this.command(c.cmd);
    this.lines.step(leg => { this.send(leg); this.forceFrame = true; });
    s.impacts.forEach((im, i) => { if (tickOf(im.t - im.flight) === this.tick) this.launch(im, i); });
    this.realm?.before(); this.fortress?.before(); this.units.before(); this.engines.before(); this.traps.before(); this.moats.before(); this.moveGates(); if(this.machines.active)this.machines.before(); this.float();
    if(this.fibres.length)this.fibres=this.fibres.filter(f=>bridgeSplit(this,f));
    if (this.cables.size) {
      for(const l of this.links)if(l.cable)flexAnchor(l);
      solveCables(this, this.cables);
    }
    this.loadWind();
    this.holdPegs(); this.sampleLoads(); this.pins?.sample(this);
    this.w.step(this.eq); this.tick++;
    this.readContacts(); this.readLinks(); this.trackStress(); this.shots.step(); this.fire.step();
    const broke = this.breaks.length > 0; for (let i = 0; i < this.breaks.length; i++) this.breaks[i](); this.breaks.length = 0; this.holdStairs();
    if (this.tick % 12 === 0 || broke) this.rebuildNav();
    if (this.study && !this.result && this.tick % 60 === 0) {
      for (const u of this.units.list) {
        if (u.side !== 'raid' || u.b.animal || u.b.gone || u.state === 'down') continue;
        const distance = Math.hypot(u.x-this.s.bell[0],u.z-this.s.bell[2]);
        const progress = distance <= 3 ? 10 : distance <= 9 ? 5 : distance <= 16 ? 1 : 0;
        const last = Number(u.mem.advance ?? 0);
        if (progress > last) {
          credit(this.study,u.type as RaidKind,progress-last,u.x);
          u.mem.advance = progress;
        }
      }
    }
    this.traps.after(); if (this.spiked) jab(this); this.rigging.after();if(this.machines.active)this.machines.after(); this.engines.after(); this.units.after(); this.realm?.after();
    if (this.tick % SAMPLE === 0) this.watchShifts();
    this.judge();
    if (this.tick % SAMPLE === 0 || this.forceFrame) { this.frame(); this.forceFrame = false; }
    if (this.result && this.tick >= this.result.tick + AFTERMATH) { this.ended = true; if (this.tick % SAMPLE) this.frame(); }
  }

  // ---- damage ----
  // The solver can stop a heavy drop almost completely in one step. Keep
  // incoming motion only for falling pieces and loads that can swing sideways.
  // A wall buckling sideways still uses the ordinary structural collision rule.
  private loads = new Map<Body, { linear: V3; spin: V3 }>();
  private sampleLoads() {
    this.loads.clear();
    if (!this.units.list.length) return;
    for (const b of this.bodies) {
      if (b.gone || !isPiece(b) || !b.rb.isMoving()) continue;
      const velocity = b.rb.linvel();
      if (this.machines.onCart(b) || -velocity.y >= Math.max(0.9, Math.hypot(velocity.x, velocity.z)) || this.hanging.has(b.id))
        this.loads.set(b, { linear: arr(velocity), spin: arr(b.rb.angvel()) });
    }
    for (const { a, b } of this.cables) for (const { body } of [a, b]) {
      if (!body.gone && isPiece(body) && !this.loads.has(body) && body.rb.isMoving())
        this.loads.set(body, { linear: arr(body.rb.linvel()), spin: arr(body.rb.angvel()) });
    }
  }

  // A pinned person's floor reaction can exceed the blow from above. Rank moving
  // pieces separately, leaving the original contacts intact for structural loads.
  private pieceHits = new Map<Body, Blow>();
  private fifth = new Map<string, { push: number[]; drop: number[] }>();
  /**
   * The force between two bodies, N. Rapier solves four points of a flat contact and still reports a fifth,
   * whose push stays at some old value. A live push changes a little every step, so the frozen one is left out.
   */
  private bearing(e: RAPIER.TempContactForceEvent) {
    const key = `${e.collider1()}:${e.collider2()}`, push: number[] = []; let extra = 0;
    this.w.contactPair(this.w.getCollider(e.collider1()), this.w.getCollider(e.collider2()), m => {
      extra += Math.max(0, m.numContacts() - m.numSolverContacts());
      for (let i = 0; i < m.numContacts(); i++) push.push(m.contactImpulse(i));
    });
    if (!extra) { this.fifth.delete(key); return e.totalForceMagnitude(); }
    const was = this.fifth.get(key), same = push.flatMap((v, i) => (v > 0 && v === was?.push[i] ? [i] : []));
    const drop = same.length > extra ? was!.drop : same; // at a dead stop they all stand still: keep the last answer
    this.fifth.set(key, { push, drop });
    return Math.max(0, e.totalForceMagnitude() - drop.reduce((t, i) => t + push[i], 0) * HZ);
  }
  private readContacts() {
    this.pieceHits.clear();
    const dt = 1 / HZ; for (const b of this.bodies) { if (b.gone) continue; b.fresh = null; b.load *= 0.9;
      // A sleeping stack reports no contacts, but it still weighs the same.
      if (!b.rb.isSleeping()) b.press = [0, 0];
    }
    this.eq.drainContactForceEvents(e => {
      const a = this.byCol.get(e.collider1()), b = this.byCol.get(e.collider2()), F = a && b ? this.bearing(e) : e.totalForceMagnitude(), dir = arr(e.maxForceDirection());
      this.pins?.contact(a,b,e);
      const hit = (x: Body | undefined, y: Body | undefined, oc: number, from: 0 | 1) => {
        if (!x || x.gone) return;
        const r0 = x.rest.get(oc), was = r0 && this.tick - r0.t < 4 ? r0.F : 0, J = Math.max(0, F - was) * dt; x.rest.set(oc, { F: was + (F - was) * 0.25, t: this.tick });
        if (!y && this.fortress && J > 380) this.fortress.hit(oc, x, J);
        const axis = rot(this.rotation(x), x.kind === 'stone' ? [1, 0, 0] : [0, 1, 0]), along = Math.abs(dir[0] * axis[0] + dir[1] * axis[1] + dir[2] * axis[2]), perp = x.kind === 'log' ? Math.sqrt(Math.max(0, 1 - along * along)) * 0.95 + 0.05 : 1;
        if (y) x.press[from] += was * perp;
        const motion = x.kind === 'unit' && y && this.loads.get(y);
        if (y && motion && J >= (colossal(x) ? LEAST : (x.mass ?? 0) * this.T.balance) && J > (this.pieceHits.get(x)?.J ?? 0)) {
          const at = this.contactAt(x, y), [rx, ry, rz] = sub(at, this.pos(y)), [wx, wy, wz] = motion.spin;
          // A swinging beam's end moves faster than its centre. A brush along
          // the surface or a person walking into a still prop isn't a strike.
          const incoming = add(motion.linear, [wy * rz - wz * ry, wz * rx - wx * rz, wx * ry - wy * rx]);
          if (Math.abs(dot(incoming, dir)) >= 0.9) this.pieceHits.set(x, { J, perp, at, by: y.id, incoming });
        }
        // Whoever a falling stone lands on gives way long before the stone does. Only a golem is as hard as it is.
        const soft = y?.kind === 'unit' && y.type !== 'golem' && x.kind === 'stone' && this.loads.has(x), felt = soft ? Math.min(J, FLESH) : J;
        if (!x.fresh || felt * perp > x.fresh.J * x.fresh.perp) x.fresh = { J: felt, perp, at: this.contactAt(x, y), by: y ? y.id : 'ground' };
      };
      const up = dir[1] > 0; hit(a, b, e.collider2(), up ? 1 : 0); hit(b, a, e.collider1(), up ? 0 : 1);
    });
    const sand = this.traps.sand;
    if (sand.any) for (const b of this.bodies) {
      const s = b.gone ? undefined : sand.blow(b); // the sand pushes back like anything else that is hit, only for longer
      if (s && (!b.fresh || s.J > b.fresh.J * b.fresh.perp)) b.fresh = { ...s, perp: 1 };
    }
    const own = (id: string) => this.units.find(id)?.side === 'home'; // people do no harm to their own gates and houses by brushing past
    for (const b of this.bodies) {
      if (b.gone) continue; const f = b.fresh;
      // The load above and the bearing below are one squeeze, not two. A part's own weight is no load.
      b.crush = Math.max(0, b.press[0] + b.hung[0] - b.rb.mass() * this.T.gravity, b.press[1] + b.hung[1]); const hung = b.hung[1] > b.press[1]; b.hung = [0, 0];
      if (this.realm && f && f.by === 'ground' && f.J > 230 && (b.kind === 'boulder' || (b.shifted && b.kind === 'stone'))) this.realm.mark(f.at, 'dent');
      if (f && f.by === 'ground' && f.J > 230 && this.units.saps.list.length && (b.kind === 'boulder' || (b.shifted && b.kind === 'stone'))) this.units.saps.struck(f.at, b);
      if (b.kind === 'unit') {
        const hit = this.pieceHits.get(b), other = f && this.body(f.by);
        // A floor, a stationary support or another person may push back
        // harder than the load. Only an actual stronger hit takes priority.
        if (f && other && !this.loads.has(other) && (!hit || f.J > hit.J) && this.units.struck(b, f)) continue;
        if (hit) this.units.struck(b, hit);
        continue;
      }
      if (b.kind === 'engine') { if (f) this.engines.struck(b, f); continue; }
      if (b.kind === 'ladder') { if (f) this.units.ladders.struck(b, f); continue; }
      if (b.kind === 'bell') { const h = b === this.watch ? this.watchHook : this.hook; if (f && h && f.J > h.limit) { const by = f.by; this.breaks.push(() => this.release(h, by, f.J)); } continue; }
      if (isRigid(b)) { if (f && f.J > 350 && this.tick > 20 && !own(f.by)) { const by = f.by, J = f.J, at = f.at; this.breaks.push(() => this.damage(b, J / (4200 * this.T.woodStrength), by, 'Struck', at)); } continue; }
      if (b.kind === 'building') { if (f && f.J > 350 && this.tick > 20 && !own(f.by)) { const by = f.by, J = f.J; this.breaks.push(() => this.damage(b, J / 9000, by, 'Struck')); } continue; }
      if (b.parent?.startsWith('masonry-')) {
        if (f && f.J > 780 * this.T.stoneStrength && f.by.startsWith('boulder-'))
          this.later(() => {
            if (!b.gone) this.crumble(b, 'Shattered by another impact', f.by);
          });
        // what a great piece of a wall comes to rest on is ground to rubble under it
        else if (b.shifted && b.crush > GRIND * this.T.stoneStrength * Math.max(0.3, b.dims[0] * b.dims[2])) { if (++b.sustain > 8) this.later(() => { if (!b.gone) this.crumble(b, 'Crushed by the masonry over it', b.parent!); }); }
        else b.sustain = 0;
        continue;
      }
      if (!isPiece(b)) continue;
      const wood = b.kind === 'log' || b.kind === 'board', T = this.T, weak = 1 - 0.8 * b.wear;
      const section = b.timberSection ?? 1;
      // a ball has no long side to snap across, so it holds by its whole section
      const lim = (wood ? T.splitLog * T.woodStrength * section * (b.kind === 'board' ? 0.8 : 1) : this.stoneHolds(b) * (f?.by.startsWith('boulder') && shatters(this, b) ? SHOT : 1)) * (b.frame ? 1.25 : 1) * weak * firm(b), bed = b.kind === 'stone' ? (b.dims[0] * b.dims[2]) / 0.45 : 1, crushLim = (wood ? T.restLog * T.woodStrength * section : T.crushStone * T.stoneStrength * bed) * weak; // stone bears by its area, a plain one is 1
      if (isRoof(b)) { this.batter(b, weak); continue; }
      // A very heavy stone may settle, by a few centimetres, on the ground or among the pieces it broke into, without going to bits under its own weight.
      const gentle = b.kind === 'stone' ? b.rb.mass() * EASY : 0, settles = !!f && gentle > this.stoneHolds(b) && (f.by === 'ground' || !!b.parent && kin(f.by) === kin(b.id)) && f.J * f.perp < gentle;
      const J = f && !settles ? f.J * f.perp : 0; b.load = Math.max(b.load, J / lim, b.crush / crushLim); b.sustain = b.crush > crushLim ? b.sustain + 1 : 0;
      if (this.tick < 20) continue;
      if (!wood && f && f.J > T.mortarShock * T.fastenStrength * bedScale(b)) { const by = f.by, J = f.J; for (const l of this.links) if (l.kind === 'mortar' && (l.a === b || l.b === b)) this.breaks.push(() => this.release(l, by, J, by === 'ground' ? 'Jolted loose when it hit the ground' : `Jolted loose when ${label(by)} struck`)); }
      if (f && J > lim) this.breaks.push(() => this.split(b, f.at, f.by, f.J, f.by === 'ground' ? (sand.blow(b) ? 'Went right through the sand and broke on the ground' : 'Fell and broke on the ground') : sand.wear(f.by) !== undefined ? 'Fell too hard even for the sand' : `Struck by ${label(f.by)}`));
      else if (f && J > lim * 0.45 && f.by !== 'ground' && sand.wear(f.by) === undefined) { felt(this, f.at); b.wear = Math.max(b.wear, Math.min(0.9, b.wear + (J / lim) * 0.12)); if (!wood) knock(this, b, f.at, f.by, J / lim); } // a hard knock that holds still leaves a mark
      else if (b.sustain > T.overloadTicks) { const at = this.pos(b), F = b.crush; this.breaks.push(() => { const by = this.touching(b)[0] ?? 'ground'; const why = hung ? 'Broke under the weight hanging from it' : `Crushed under sustained load (${label(by)} in contact)`; if (this.split(b, at, by, F, why)) return; if (b.parent) b.sustain = -3 * HZ; /* a piece too small to break holds on, and is asked again later, not every tick */ else this.crumble(b, why, by); }); }
    }
  }
  private contactAt(x: Body, y: Body | undefined): V3 {
    let p: V3 | null = null;
    if (y && !y.gone) this.w.contactPair(x.col, y.col, m => { if (!p && m.numSolverContacts() > 0) { const c = m.solverContactPoint(0); if (c) p = arr(c); } });
    return p ?? this.pos(y && !y.gone ? y : x);
  }
  private fibres:Fibre[]=[];
  private between:number[]=[];
  private snapped:NonNullable<Frame['gauges']>=[];
  private trackStress() {
    for(const b of this.bodies){
      if(b.gone||!isPiece(b)||b.frame)continue;
      let column=0;
      // Game-scale column buckling. Bracing shortens the unsupported span.
      // A cut post in free fall carries no compressive weight.
      if(b.slender && b.slender>12 && this.tick>10) {
        let braced=false,held=false;
        for(const l of this.links){
          if(l.a!==b && l.b!==b)continue;
          const other=l.b===b?l.a:l.b;
          if(!other)held=true;
          if(other?.type==='brace' && !l.cable && this.links.some(k=>k!==l && !k.cable && (k.a===other||k.b===other)))braced=true;
        }
        const support=held || !!(b.fresh || b.crush);
        const slender=b.slender*(braced?.58:1);
        const ratio=support ? (slender/27)**2*(b.dims[1]/10.8 + b.crush/(this.T.crushLog*(b.timberSection??1)))/this.T.woodStrength : 0;
        column=ratio;
        b.load=Math.max(b.load,ratio);
        b.buckling=ratio>=1?(b.buckling??0)+Math.min(4,ratio):Math.max(0,(b.buckling??0)-1);
        if(b.buckling>this.T.overloadTicks) this.breaks.push(()=>{if(!b.gone)this.split(b,this.pos(b),'bending',ratio*this.T.bendLog,'The tall post buckled under its load',true);});
      }
      bendTimber(this,b,column);
      if (b.load>(b.highest??0)+.002){
        b.highest=b.load;
        if(this.tick%SAMPLE)this.between.push(this.tick,b.slot,Math.min(1,b.load));
      }
    }
  }
  private readLinks() {
    const T = this.T, bend = T.bendLog * T.woodStrength;
    for (const l of this.links) {
      if (l.kind === 'hook') continue;
      if(l.pivot)this.pins?.update(l,T.gravity);
      const q = this.bending(l, true) / l.limit;
      const stress = Math.max(q, l.bond?.pull ?? 0);
      l.b.load = Math.max(l.b.load, stress);
      if (l.a) l.a.load = Math.max(l.a.load, stress);
      if (l.bond && l.bond.damage >= 1) {
        this.breaks.push(() => this.release(l, null, stress * l.limit, 'Sustained tension pulled the mortar apart'));
        continue;
      }
      if (l.cable) {
        loadLine(this,l);
        const reason=lineStress(l.cable,q,this.tick);
        const material = l.cable.material;
        if (reason && material) this.breaks.push(() => this.release(l, null, q * l.limit, reason, false, { material, ratio: q }));
        for(const {body} of l.cable.guides) body.load = Math.max(body.load,q);
        // Rope tension is not a bending moment. Forces reach other joints
        // through the moving bodies, which can flex and fail as normal.
        continue;
      }
      if (l.retainer) {
        // An overturned mounting pulls the catch free, even during settling.
        const lost = l.retainer.supports.find(({body, local, pivot}) =>
          dist(add(this.pos(body), rot(this.rotation(body), local)), pivot) > .55);
        if (lost) this.breaks.push(() => this.release(l, lost.body.id, 0, label(lost.body.id) + ' gave way before the trigger'));
        continue;
      }
      // a fastening stronger than the wood moves the failure into the wood
      const M = q * l.limit, thin = (b: Body) => bend * (b.timberSection ?? 1) * (b.dims[0] < 0.18 ? 0.8 : 1) * (1 - 0.8 * b.wear) * firm(b);
      if(!l.a && !l.pivot && M>20)footLoad(this,l.b,M);
      if (!l.pivot && this.tick > 20 && M > bend * 0.2 && l.kind !== 'mortar') { const w = [l.b, l.a].find(b => b && !b.frame && b.kind === 'log' && !b.gone && b.dims[1] > 1.9 && M > thin(b)); if (w) { const at = add(this.pos(l.b), rot(this.rotation(l.b), l.pb)), by = w.fresh?.by ?? 'bending'; this.breaks.push(() => this.split(w, at, by, M, 'Bent past its limit, the fastening held')); continue; } }
      l.over = q > T.sustained ? l.over + 1 : 0;
      if (this.realm && !l.b.frame && this.tick > 20 && l.over === 6) {
        this.realm.strain(l.b, add(this.pos(l.b), rot(this.rotation(l.b), l.pb)), q);
      }
      if (this.tick > 20 && (q > 1 || l.over > T.sustainedTicks)) this.breaks.push(() => this.release(l, l.b.fresh?.by ?? l.a?.fresh?.by ?? null, q * l.limit));
    }
  }
  /** Adds wear from chopping, burning or blows. Breaks the body when nothing is left. Returns true when it broke. */
  damage(b: Body, amount: number, by: string, how: string, at?: V3): boolean {
    if (b.gone) return false; const was = b.wear; b.wear = Math.min(1, b.wear + amount / firm(b)); if (by !== 'fire') felt(this, at ?? this.pos(b));
    // Repeated fractional cuts can leave an exact final hit a few ulps short.
    if ((b.kind === 'log' || wallStone(b)) && b.wear > 1 - 1e-12) b.wear = 1;
    if (this.study && b.wear > was && !this.result) {
      const attacker = this.units.find(by);
      if (attacker?.side === 'raid') credit(this.study,attacker.type as RaidKind,(b.wear-was)*6,attacker.x);
    }
    if (this.realm && b.wear < 1) {
      if (b.kind === 'building') this.realm.stage(b, was);
      if (was < 0.45 && b.wear >= 0.45 && !b.frame && (b.kind !== 'building' || b.wear < 0.55)) this.realm.strain(b, at ?? this.pos(b), b.wear, false);
    } if (b.wear < 1) return false;
    const why = `${how} by ${label(by)}`.replace('Burnt by Fire', 'Burnt through');
    const pick = b.kind === 'log' && this.units.find(by)?.type === 'sapper';
    if (isPiece(b)) { if (!this.split(b, at ?? this.pos(b), by, 0, why, pick, pick ? KICK : 0)) this.crumble(b, why, by); } else if (isRigid(b)) this.shatter(b, why, by); else if (b.kind === 'building') this.realm?.fall(b, why, by, was);
    return true;
  }
  /** Too small to split any further: it falls to pieces. */
  crumble(b: Body, why: string, by: string) { this.emit(b.kind === 'log' || b.kind === 'board' ? 'split' : 'fracture', b.id, `${label(b.id)} fell to pieces`, this.pos(b), { other: by, inferred: why, ...((b.kind === 'stone' || b.kind === 'wedge') && { crumbs: b.dims }) }); this.remove(b); }
  /** Which way a blow drives what it breaks, and how fast: away from whoever struck it. Fire only lets it fall. */
  private drive(p: V3, by: string, why: string): V3 {
    const u = this.units.find(by), o = u ? undefined : this.body(by), from = u ? [u.x, 0, u.z] : o && !o.gone ? this.pos(o) : null; if (!from || /^Burn/.test(why)) return [0, 0, 0];
    const x = p[0] - from[0], z = p[2] - from[2], d = Math.hypot(x, z), k = (/^Chop/.test(why) ? 2.2 : 3.4) / d; return d < 0.05 ? [0, 0, 0] : [x * k, 0, z * k];
  }
  private shatter(b: Body, why: string, by: string) {
    if (b.fitting?.gear?.kind === 'cart') return void this.wreckCart(b, by, why, 0); // it moves like a gate but is not built like one
    const p = this.pos(b), q = this.rotation(b), fire = b.fire, away = this.drive(p, by, why), near = this.touching(b), stairs = b.kind === 'stairs', high = b.dims[1] / 2; let n = 0;
    this.emit('split', b.id, `${label(b.id)} broke apart`, p, { other: by, contacts: near, inferred: why }); this.remove(b);
    /** `loose`: how much of the blow it takes, the more the nearer to where a blow lands */
    const throwOff = (kind: 'board' | 'log', dims: V3, at: V3, turn: Q4, cut: [boolean, boolean], loose: number, wreckPart?: Body['wreckPart']) => {
      const i = n++, k = this.make(b.id + 'abcdefghijklmnopqrstuvwxyz'[i], b.id, kind, dims, add(p, rot(q, at)), qmul(q, turn), false, { cut, type: kind === 'log' ? undefined : 'plank', wear: 0.4, wreckPart }), r = (j: number) => this.rand(this.tick, i * 3 + j) - 0.5, f = loose * (0.7 + 0.6 * (r(0) + 0.5));
      k.shifted = true; k.fire = fire; k.rb.setLinvel(v([away[0] * f + r(1) * 0.9, loose * len(away) * 0.25, away[2] * f + r(2) * 0.9]), true); k.rb.setAngvel(v([away[2] * f * 0.9, r(1) * 1.6, -away[0] * f * 0.9]), true);
    };
    if (stairs) {
      for (const s of treads(b.dims)) throwOff('board', [b.dims[0], 0.1, 0.38], [0, s.c[1] + s.h[1] - 0.06, s.c[2]], [0, 0, 0, 1], [false, false], 0.4 + 0.6 * Math.max(0, s.c[1] / high));
      // the two sloping strings under them, each snapped in the middle
      const L = Math.hypot(b.dims[1], b.dims[2]) - 0.15, tip = Math.atan2(b.dims[2], b.dims[1]), turn = axisQ([1, 0, 0], tip);
      if (L > 1) for (const x of [-1, 1]) for (const e of [-1, 1]) throwOff('log', [0.085, L / 2, 0.085], add([x * (b.dims[0] / 2 - 0.12), -0.2, -0.05], rot(turn, [0, e * L / 4, 0])), turn, [e > 0, e < 0], 0.5);
      // the posts under the high end, broken off at the foot
      for (const x of [-1, 1]) throwOff('log', [0.09, b.dims[1] - 0.4, 0.09], [x * (b.dims[0] / 2 - 0.12), 0.1, b.dims[2] / 2 - 0.1], [0, 0, 0, 1], [true, false], 0.8);
    } else bitsOf(b.kind)!.forEach((bit, i) => { const at = bitMiddle(bit); throwOff('board', bitSize(bit), at, bit.upright ? UPRIGHT : [0, 0, 0, 1], bit.torn, bit.torn[0] || bit.torn[1] ? 1 - Math.min(0.6, Math.abs(at[0]) * 0.5) : 0.6, `${b.kind as BitKind}-${i}`); });
  }
  /** A blow on a roof. Arrows and what a person can throw only mark it. A stone from an engine goes through. */
  private batter(b: Body, weak: number) {
    const f = b.fresh, J = f ? f.J : 0, lim = ROOF_HOLDS[b.slate ? 'slate' : 'hides'] * this.T.woodStrength * weak; b.load = Math.max(b.load, J / lim); if (!f || this.tick < 20) return;
    if (J > lim) this.breaks.push(() => this.split(b, f.at, f.by, J, f.by === 'ground' ? 'Fell and broke on the ground' : `Struck by ${label(f.by)}`));
    else if (J > lim * 0.45 && f.by !== 'ground') b.wear = Math.min(0.9, b.wear + (J / lim) * 0.12);
  }
  /** It comes down in its boards and its ridge, slates and all. */
  private cave(b: Body, by: string, power: number, why: string) {
    const p = this.pos(b), q = this.rotation(b), [w, h, d] = b.dims, lv = arr(b.rb.linvel()), fire = b.fire, near = this.touching(b), tip = Math.atan2(h - ROOF.eave, d / 2), slope = Math.hypot(h - ROOF.eave, d / 2), cols = Math.max(1, Math.round(w)); let n = 0;
    this.emit('split', b.id, `${label(b.id)} caved in`, p, { other: by, power, contacts: near, inferred: why }); this.remove(b);
    const drop = (kind: 'board' | 'log' | 'stone', dims: V3, at: V3, turn: Q4, opt: MakeOptions = {}) => {
      const i = n++, r = (j: number) => this.rand(this.tick, i * 3 + j + b.slot) - 0.5, k = this.make(b.id + 'abcdefghijklmnopqrstuvwxyz'[i], b.id, kind, dims, add(p, rot(q, at)), qmul(q, turn), false, { wear: 0.4, ...opt });
      k.shifted = true; if (kind !== 'stone') k.fire = fire; k.rb.setLinvel(v([lv[0] * 0.5 + r(0) * 1.2, lv[1] * 0.5 - 0.4, lv[2] * 0.5 + r(1) * 1.2]), true); k.rb.setAngvel(v([r(2) * 1.6, r(0) * 0.8, r(1) * 1.6]), true);
    };
    const mid = (ROOF.eave - 0.05) / 2;
    for (const s of [-1, 1]) for (let i = 0; i < cols; i++) drop('board', [w / cols - 0.03, 0.07, slope - 0.08], [(i + 0.5 - cols / 2) * (w / cols), mid, s * d / 4], axisQ([1, 0, 0], s * tip), { type: 'plank', cut: [i > 0, i < cols - 1] });
    drop('log', [0.07, w - 0.1, 0.07], [0, -h / 2 + 0.09, 0], ZUP, { type: 'beam', cut: [true, true] });
    if (b.slate) for (let i = 0; i < Math.min(8, 2 * cols); i++) drop('stone', [0.42, 0.05, 0.3], [(Math.floor(i / 2) + 0.5 - cols / 2) * (w / cols), mid + 0.12, (i % 2 ? 1 : -1) * d / 4], axisQ([1, 0, 0], (i % 2 ? 1 : -1) * tip), { type: 'stone' });
    this.units.scare(p, 3, 0.5, 'breaking');
  }
  /** Break the mount into its legs and a dislodged bow, or a cask
   * into staves. Children use small colliders and ordinary debris rules. */
  private wreck(b: Body, by: string, why: string, power: number) {
    const bow = b.fitting!.gear!.kind === 'bow', p = this.pos(b), q = this.rotation(b);
    const velocity = arr(b.rb.linvel()), spin = arr(b.rb.angvel());
    if (!bow) this.machines.rupture(b,by);
    this.emit('split',b.id,pieceLabel(b.id,b.fitting)+' broke apart',p,{other:by,contacts:this.touching(b),power,inferred:why});
    this.remove(b);
    const spawn = (i:number, pos:V3, dims:V3, turn:Q4, head=false) => {
      const off=rot(q,pos);
      const child=this.make(b.id+'abcdefg'[i], b.id,'board',dims,add(p,off),qmul(q,turn),false,
        {type:'plank',wear:0.35,cut:[true,true],mass:head?21:bow?8:4,wreckPart:head?'bow':bow?undefined:'stave'});
      child.shifted=true;
      child.fire=b.fire;
      child.rb.setLinvel(v(add(velocity,mul(off,1.55))),true);
      child.rb.setAngvel(v(add(spin,[2*this.rand(this.tick,i)-1,0.5,1.4*this.rand(this.tick,i+7)-0.7])),true);
    };
    if (bow) spawn(0,[0,0.385,0],[1.11,0.15,0.98],axisQ([0,1,0],0),true);
    for (let i=0;i<(bow?4:6);i++) {
      const a=i*Math.PI/(bow?2:3)+(bow?Math.PI/4:0), r=bow?0.32:0.345;
      spawn(bow?i+1:i,[Math.sin(a)*r,bow?-0.11:0,Math.cos(a)*r],
        bow?[0.78,0.115,0.115]:[0.94,0.065,0.27],qmul(axisQ([0,1,0],a-Math.PI/2),axisQ([0,0,1],bow?1.96:Math.PI/2)));
    }
    this.units.scare(p,3,0.5,'breaking');
    return true;
  }
  /** The bed snaps into planks and the wheels come off and roll. The track was never part of the cart, so it stays. */
  private wreckCart(b: Body, by: string, why: string, power: number) {
    const g = b.fitting!.gear!, p = this.pos(b), q = this.rotation(b), [w, h, d] = b.dims, flat = g.drop !== undefined, away = this.drive(p, by, why);
    const speed = arr(b.rb.linvel()), foot = -h / 2, sx = w / 1.088, sy = h / (flat ? .45 : 1.3743), long = flat ? d : d + .9, bed = flat ? h - .05 : .444 * sy;
    this.emit('split', b.id, pieceLabel(b.id, b.fitting) + ' broke apart', p, { other: by, contacts: this.touching(b), power, inferred: why });
    if (flat) this.tracksLeft.push(trackFor(b.fitting!, b.dims, this.machines.state(b.id)?.brokenRails));
    this.remove(b); let n = 0;
    const throwOff = (dims: V3, at: V3, cut: [boolean, boolean], wheel = false, turn: Q4 = [0, 0, 0, 1]) => {
      const i = n++, r = (j: number) => this.rand(this.tick, i * 3 + j) - .5, off = rot(q, at), k = this.make(b.id + 'abcdefghijklmnopqrstuvwxyz'[i], b.id, 'board', dims, add(p, off), qmul(q, turn), false, { cut, type: 'plank', wear: .35, wreckPart: wheel ? 'wheel' : 'deck' });
      const out = add(add(speed, mul(away, wheel ? .7 : .45)), [off[0] * 1.6 + r(0) * .6, .5 + r(1) * .5, off[2] * 1.6 + r(2) * .6]);
      k.shifted = true; k.fire = b.fire; k.rb.setLinvel(v(out), true); k.rb.setAngvel(v(wheel ? [out[2] / dims[1] * 2, r(0) * 2, -out[0] / dims[1] * 2] : [r(0) * 3, r(1) * 2, r(2) * 3]), true);
    };
    /** One plank across the cart, snapped where it says. */
    const plank = (y: number, z: number, wide: number, snap: number, turn?: Q4) => { const c = snap * w; for (const [a, e] of [[-w / 2, c], [c, w / 2]]) throwOff([e - a, .06, wide], [(a + e) / 2, y, z], [a > -w / 2, e < w / 2], false, turn); };
    [.08, -.16, .2, -.06, .14].forEach((snap, i) => plank(foot + bed, (i - 2) * long / 5, long / 5 - .01, snap));
    if (!flat) [-.12, .1, -.05].forEach((snap, i) => plank(foot + bed + (i + .5) * (h - bed) / 3, 0, (h - bed) / 3 - .02, snap, axisQ([1, 0, 0], Math.PI / 2)));
    for (const s of [-1, 1]) {
      throwOff([.1, .33 * sy, .33 * sy], [s * .3977 * sx, foot + .165 * sy, 0], [false, false], true);
      throwOff([.07, .2174 * sy, .2174 * sy], [0, foot + .1087 * sy, s * .42 * long], [false, false], true);
    }
    this.units.scare(p, 3, .5, 'breaking');
    return true;
  }
  /** The blow that breaks a stone, before it was worn. */
  private stoneHolds(b: Body) {
    const T = this.T;
    if (wallStone(b) && !b.parent) return stoneImpact(b, T) * T.stoneStrength;
    return (b.round && !b.parent ? T.splitBlock * (b.dims[0] / 0.6) ** 2 : b.dims[1] > 0.6 || b.kind === 'wedge' ? T.splitBlock : T.splitStone) * T.stoneStrength;
  }
  name(b: Body) { return label(b.id); }
  /** Takes a stone out that is about to be replaced by its pieces, and returns the joints that go over to them. */
  takeApart(b: Body, mine: Link[], by: string, power: number): Link[] {
    this.loseSupport(b);
    if (this.hanging.has(b.id)) { const latch = this.links.find(l => l.b === b && l.retainer); if (latch) this.release(latch, by, power, 'The suspended load broke apart'); }
    const held = mine.filter(l => this.links.includes(l)); for (const l of held) this.links.splice(this.links.indexOf(l), 1), this.detach(l);
    this.remove(b); return held;
  }
  putBack(links: Link[]) { for (const l of links) { this.attach(l); this.links.push(l); } }
  /** Retire the body, spawn two matching halves, carry motion across and move surviving joints to the correct half. */
  split(b: Body, at: V3, by: string, power: number, why: string, buckle = false, kick = 0): boolean {
    if (b.gone) return false;
    if (this.fortress?.shatter(b)) return true;
    if (vessel(b.fitting?.gear?.kind)) {
      this.machines.breakVessel(b, by);
      return true;
    }
    if (b.fitting?.gear?.kind==='bow' || liquid(b.fitting?.gear?.kind)) return this.wreck(b,by,why,power);
    if (isRoof(b)) { this.cave(b, by, power, why); return true; }
    if (ruinOf(b.wreckPart)) return this.realm?.burst(b, by, power, why) ?? false;
    if (shatters(this, b)) return breakStone(this, b, at, by, /^(Crushed|Broke under)/.test(why) ? 1 : /^Blown/.test(why) ? 4 : power / this.stoneHolds(b), power, why);
    if (b.wreckPart === 'wheel' || bitOf(b.wreckPart)) return false; // broken small enough already
    const ax = b.kind === 'stone' && b.dims[1] >= 2 && b.dims[1] > 2 * b.dims[0] ? 1 : grain(b.kind), /* a tall pillar breaks across */ L = b.dims[ax], p = this.pos(b), q = this.rotation(b), spot = rot(qinv(q), sub(at, p)), local = spot[ax], wood = b.kind === 'log' || b.kind === 'board';
    const zones = b.kind === 'wedge' ? [] : wood ? [] : L > 0.8 ? [0.3, 0.5, 0.7] : L > 0.5 ? [0.5] : [];
    // Timber parts where it was hit, and the ends show what hit it.
    const how = wood ? howOf(why, by, buckle && !kick, ax === 1 && Math.abs(rot(q, [0, 1, 0])[1]) > 0.7) : undefined;
    const part = how && cutAt(L, local, how, this.rand(this.tick, b.slot + 11));
    if (part == null && !zones.length) return false;
    let cut = part ?? zones[0] * L - L / 2; for (const z of zones) { const c = z * L - L / 2; if (Math.abs(c - local) < Math.abs(cut - local)) cut = c; }
    // Keep stock challenge debris on its established trajectories. Custom
    // timbers and cable-loaded members also transmit the tear to Rapier.
    const yielding=wood && !b.frame && !b.parent && (b.timberSection!==undefined ||
      this.links.some(l=>l.cable&&(l.a===b||l.b===b||l.cable.guides.some(g=>g.body===b))));
    if(yielding&&b.timber&&Math.abs(local)<L*.075)cut=0;
    // A crushed section loses its bearing surface. A clean cut would
    // immediately re-seat the two cylinders and lock them by friction.
    const crushed = buckle ? Math.min(b.dims[0]*.82, L*.03) : 0;
    const kept = this.unhitch(b, ax, cut, crushed);
    this.loseSupport(b);
    // A destroyed load cannot leave a fragment pinned to its release point.
    if (this.hanging.has(b.id)) {
      const latch = this.links.find(l => l.b === b && l.retainer);
      if (latch) this.release(latch,by,power,'The suspended load broke apart');
    }
    const lv = arr(b.rb.linvel()), wv = arr(b.rb.angvel()), near = this.touching(b), mine = this.links.filter(l => l.a === b || l.b === b);
    for (const l of mine) this.links.splice(this.links.indexOf(l), 1), this.detach(l);
    this.remove(b);
    const tear: Tear | null = how ? { how, side: sideOf(spot, ax) ?? (b.timber && Math.hypot(...b.timber.bend) > .01 ? sideOf(mul(b.timber.bend, -10), ax) : undefined) ?? +(this.rand(b.slot, 41) * 6.28).toFixed(2) } : null;
    const half = (lo: number, hi: number, tag: string, cutEnds: [boolean, boolean], ends?: Ends): [Body, number] => {
      const mid = (lo + hi) / 2, off: V3 = ax === 1 ? [0, mid, 0] : [mid, 0, 0], o = rot(q, off), dims = [...b.dims] as V3; dims[ax] = hi - lo;
      const n = this.make(b.id + tag, b.id, b.kind, dims, add(p, o), q, b.frame, { cut: cutEnds, ends, type: b.type, round: b.round, slate: b.slate, rim: b.rim && ax === 0 ? [cutEnds[0] ? 0 : b.rim[0], cutEnds[1] ? 0 : b.rim[1], b.rim[2], b.rim[3]] : undefined, spikes: halfSpikes(b.spikes, ax, cutEnds), wear: Math.min(0.5, b.wear * 0.5) }); n.shifted = true; n.fire = b.fire; n.origin=b.origin??b.parent??b.id;
      if (b.timberSection !== undefined) n.timberSection = b.timberSection;
      n.rb.setLinvel({ x: lv[0] + wv[1] * o[2] - wv[2] * o[1], y: lv[1] + wv[2] * o[0] - wv[0] * o[2], z: lv[2] + wv[0] * o[1] - wv[1] * o[0] }, true); n.rb.setAngvel(v(wv), true); return [n, mid];
    };
    const [lo, ml] = half(-L / 2, cut-crushed, 'a', [b.cut[0], true], tear ? [b.ends?.[0] ?? null, tear] : undefined), [hi, mh] = half(cut+crushed, L / 2, 'b', [true, b.cut[1]], tear ? [tear, b.ends?.[1] ?? null] : undefined);
    if(yielding&&b.timber) {
      const lift=rot(q,mul(b.timber.bend,bowAt(cut/L)));
      // Rotate each new chord about its supported end to meet the bent
      // fracture. Both fragments inherit their parent's motion.
      if (Math.hypot(...lift)>.001) for(const [child,sign] of [[lo,1],[hi,-1]] as const){
        const axis:V3=ax===1?[0,1,0]:[1,0,0];
        const side=b.timber.bend;
        const cross:V3=ax===1?[side[2],0,-side[0]]:[0,-side[2],side[1]];
        const turn=axisQ(mul(cross,1/Math.hypot(...cross)),sign*Math.atan2(Math.hypot(...lift),child.dims[ax]));
        const delta=mul(axis,sign*child.dims[ax]/2);
        child.rb.setTranslation(v(add(this.pos(child),rot(q,sub(rot(turn,delta),delta)))),true);
        child.rb.setRotation(qo(qmul(q,turn)),true);
      }
    }
    // Crushed fibres have already lost their bearing. Pulling the ends
    // together here would cancel the sideways release of a buckled post.
    if(yielding && !buckle){
      this.fibres.push({lo,hi,tick:this.tick,axis:ax,width:ax===1?2*b.dims[0]:Math.min(b.dims[1],b.dims[2])});
    }
    for (const l of mine) {
      const isA = l.a === b, anchor = isA ? l.pa : l.pb, low = anchor[ax] < cut, n = low ? lo : hi, moved = [...anchor] as V3; moved[ax] -= low ? ml : mh;
      if (isA) { l.a = n; l.pa = moved; } else { l.b = n; l.pb = moved; }
      this.attach(l); this.links.push(l);
    }
    for (const l of kept) {
      const c = l.cable!;
      for (const end of c.path) if (end.body === b) {
        const at = [...(end.rest ?? end.local)] as V3, low = at[ax] < cut;
        at[ax] -= low ? ml : mh;
        end.body = low ? lo : hi; end.local = at; delete end.rest;
      }
      // The rope runs from Link.b, the end picked first in the designer, to Link.a.
      l.b = c.a.body; l.pb = c.a.local; l.a = c.b.body; l.pa = c.b.local;
      this.attach(l); this.links.push(l);
    }
    if (buckle) {
      // Perfectly centred fracture faces can support each other forever.
      // Release the compression sideways at the joint. Opposite impulses
      // preserve momentum and let surviving ties and obstacles resist it.
      const side = lv[0]*lv[0]+lv[2]*lv[2] > .0025 ? Math.atan2(lv[2],lv[0]) : (this.rand(b.slot,37)-.5)*1.5;
      const spring = yielding && b.timber ? Math.min(.35, Math.hypot(...b.timber.bend)*2) : 0;
      const speed = kick || Math.min(1.65, .72+3*b.dims[0]+spring);
      const j = speed / (1/lo.rb.mass() + 1/hi.rb.mass());
      const push: V3 = [Math.cos(side)*j,0,Math.sin(side)*j];
      const point = v(add(p,rot(q,[0,cut,0])));
      hi.rb.applyImpulseAtPoint(v(push),point,true);
      lo.rb.applyImpulseAtPoint(v(mul(push,-1)),point,true);
    }
    if (b.frame) this.damaged = true;
    const chip = !wood && Math.min(lo.dims[0], hi.dims[0]) / L < 0.35;
    this.emit(wood ? 'split' : 'fracture', b.id, `${label(b.id)} ${wood ? 'split' : chip ? 'chipped' : 'cracked in two'}`, add(p, rot(q, ax === 1 ? [0, cut, 0] : [cut, 0, 0])), { other: by, contacts: near, power, inferred: why, ...(how && { how }) });
    this.units.scare(p, 3, 0.5, 'breaking'); return true;
  }
  private watchShifts() {
    for (const b of this.bodies) {
      if (b.gone || b.shifted || !isPiece(b)) continue;
      const p = this.pos(b), up = rot(this.rotation(b), [0, 1, 0]), tilt = up[0] * b.up0[0] + up[1] * b.up0[1] + up[2] * b.up0[2];
      if (dist(p, b.home) > 0.18 || tilt < 0.97) {
        // A taut swing settles below the authored pose. Don't report the
        // normal flex as a slide while the catch and supports are intact.
        if (this.hanging.size && this.links.some(l => l.retainer && (l.b === b || l.retainer.supports.some(s => s.body === b)))) continue;
        b.shifted = true;
        // Raiders still notice moving hazards. Ordinary motion of a tethered
        // load, though, is not a structural failure to announce in the replay.
        if (this.cables.size && this.links.some(l => l.cable &&
            (l.a === b || l.b === b || l.cable.guides.some(g => g.travelling && g.body === b)))) continue;
        this.emit('shift', b.id, `${label(b.id)} ${b.home[1] - p[1] > 0.3 ? 'dropped' : tilt < 0.97 ? 'tipped' : 'slid'}`, p, { contacts: this.touching(b) }); }
    }
  }
  /** Throws a stone. Returns its body. */
  boulder(from: V3, vel: V3, mass: number, side: 'raid' | 'home', by?: string): Body {
    const b = this.make(`boulder-${++this.nImpact}`, by ?? null, 'boulder', [Math.cbrt(mass / 200) * 0.32, 0, 0], from, [0, 0, 0, 1], false, { mass, side }); b.rb.setLinvel(v(vel), true); return b;
  }
  private launch(im: Scenario['impacts'][number], i: number) {
    const b = this.boulder(im.from, ballistic(im.from, im.target, im.flight, this.T.gravity), im.mass, 'raid'); this.emit('impact', b.id, `Boulder ${String(i + 1).padStart(2, '0')} launched, ${im.mass} kg`, im.from, { power: im.mass });
  }

  // ---- gates, drawbridges, water ----
  private poseMover(m: Mover, now = false) {
    let p = m.p, q = m.q;
    if (m.kind === 'gate') p = [m.p[0], m.p[1] + m.open * 2.15, m.p[2]];
    else { q = qmul(m.q, axisQ([1, 0, 0], -(1 - m.open) * 1.4)); p = add(m.hinge, rot(q, [0, 0, SPEC.bridge.size[2] / 2])); }
    if (now) { m.b.rb.setTranslation(v(p), true); m.b.rb.setRotation(qo(q), true); m.b.home = p; } else { m.b.rb.setNextKinematicTranslation(v(p)); m.b.rb.setNextKinematicRotation(qo(q)); }
  }
  private moveGates() {
    for (const m of this.movers) {
      if (m.b.gone || m.open === m.want) continue; const down = (m.kind === 'gate') === (m.want < m.open);
      if (down && m.kind === 'gate') { // something in the doorway holds the gate up
        const p = this.pos(m.b), d = m.b.dims, hit = this.w.intersectionWithShape({ x: p[0], y: p[1] - d[1] / 2 - 0.06, z: p[2] }, qo(m.q), new this.R.Cuboid(d[0] / 2 - 0.05, 0.05, d[2] / 2), undefined, undefined, m.b.col, undefined, c => { const b = this.byCol.get(c.handle); return !!b && b !== m.b && b.kind !== 'unit'; }); if (hit && m.open * 2.15 > 0.1) { this.realm?.block(m.b, this.byCol.get(hit.handle)!); continue; }
      }
      this.realm?.jams.delete(m.b.id);
      const rate = 1 / (m.kind === 'gate' ? 2.2 : 2.8) / HZ; m.open = m.want > m.open ? Math.min(m.want, m.open + rate) : Math.max(m.want, m.open - rate); m.b.aux = m.open; this.poseMover(m);
    }
  }
  private float() {
    const moats = this.s.moats; if (!moats?.length) return;
    for (const b of this.bodies) {
      if (b.gone || isRigid(b) || b.kind === 'trap') continue; const p = b.rb.translation(), u = b.kind === 'unit' ? this.units.of(b) : undefined;
      if (b.type === 'dornak') continue; // it wades
      // somebody big stands on the bottom with his head and shoulders out, so for him it is his feet that count
      if ((u && u.size > 1 ? this.units.sole(u) > MOAT.sunk : p.y > MOAT.water) || !moats.some(m => inRect(m, p.x, p.z))) continue;
      const lv = b.rb.linvel(), m = b.rb.mass(), wood = isWooden(b), deep = Math.min(1, (MOAT.water - p.y) / 0.25); if (b.fire) b.fire = 0; if (b.type === 'zombear' && u!.hp > 0) continue; // it swims
      b.rb.applyImpulse({ x: -lv.x * m * 0.04, y: (wood ? m * this.T.gravity * 1.7 * deep : m * this.T.gravity * 0.4) / HZ - lv.y * m * 0.06, z: -lv.z * m * 0.04 }, true);
      if (b.kind === 'unit') this.units.drown(b);
    }
  }

  // ---- navigation ----
  readonly cartTracks: Track[] = [];
  /** Tracks still standing after their cart broke. People step over and under them as before, but nobody has to clear them. */
  private tracksLeft: Track[] = [];
  private rebuildNav() {
    this.cartTracks.length = 0; this.cartTracks.push(...this.tracksLeft);
    const solids: Solid[] = [], n = this.nav;
    for (const b of this.bodies) {
      if (b.gone || b.held || b.kind === 'unit' || b.kind === 'ladder' || b.kind === 'trap' || b.kind === 'bolt') continue;
      if (b.fitting?.gear?.kind === 'cart' && b.fitting.gear.drop !== undefined) {
        const t = trackFor(b.fitting, b.dims, this.machines.state(b.id)?.brokenRails);
        this.cartTracks.push(t);
        for (const strip of t.solids) solids.push(strip);
      }
      const p = this.pos(b); if (p[1] > HIGHEST + 1 || p[1] < -3) continue;
      const q = this.rotation(b), lv = b.rb.linvel(), sp = Math.hypot(lv.x, lv.y, lv.z), d = b.dims, h: V3 = b.kind === 'log' || b.kind === 'bell' ? [d[0] * 0.9, d[1] / 2, d[0] * 0.9] : b.kind === 'boulder' ? [d[0] * 0.8, d[0] * 0.8, d[0] * 0.8] : [d[0] / 2, d[1] / 2, d[2] / 2];
      if (b.kind === 'building' && b.wear >= 0.55) {
        h[1] = b.col.halfExtents()!.y; p[1] += h[1] - d[1]/2;
      }
      if (b.kind === 'stairs') { n.tall = true; const T = treads(d), last = T[T.length - 1]; last.c[2] += 0.06; last.h[2] += 0.06; /* over the crack between the top step and the wall */ for (const t of T) solids.push({ c: add(p, rot(q, t.c)), h: t.h, ax: [rot(q, [1, 0, 0]), rot(q, [0, 1, 0]), rot(q, [0, 0, 1])], id: b.id, moving: false, fixed: false }); continue; }
      const teeth = b.spikes ? Math.max(0, ...faces(b.spikes).map(i => -rot(q, FACES[i])[1] * SPIKE.long)) : 0;
      const up = b.spikes ? faces(b.spikes).map(i => rot(q, FACES[i])[1]) : [], sharp = up.some(y => y > 0.5) ? 2 : up.some(y => y > -0.5) ? 1 : undefined;
      solids.push({ c: p, h, teeth, sharp, ax: [rot(q, [1, 0, 0]), rot(q, [0, 1, 0]), rot(q, [0, 0, 1])], id: b.id, moving: b.kind !== 'bell' && sp > 0.8, fixed: false, roof: isRoof(b), laid: b.kind === 'board' && b.type === 'plank' && !b.shifted && d[1] < 0.2, low: b.fire < 0.05 && !isRoof(b) && (b.kind === 'stone' || b.kind === 'wedge' || b.kind === 'boulder' || (b.shifted && isPiece(b))) });
    }
    n.crowd.fill(0);
    for (const r of this.units.list) { if (r.b.gone || r.state === 'down') continue; const p = r.b.rb.translation(), c = n.cell(p.x, p.z); if (c < 0) continue; for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const m = c + dj * n.w + di; if (m >= 0 && m < n.n) n.crowd[m] += 0.35; } }
    const first = !n.giants && this.units.list.some(u => hulk(u.type) || u.type === 'pitLord'); if (first) n.giants = true;
    const vast = !n.colossi && this.units.list.some(u => colossal(u) || u.type === 'infernalGolem'); if (vast) n.colossi = true;
    const claws = !n.tall && this.units.list.some(u => u.type === 'zombear'); if (claws) n.tall = true; // it hunts under decks and on them
    if (n.rebuild(solids, this.tick) || first || vast || claws) this.navChangedAt = this.tick;
  }

  // ---- verdict ----
  private met(g?: Goal, frame = !this.damaged) { return goalOf(g, this.bp, this.telling, this.tick, frame, this.s.terrain); }
  private judge() {
    const s = this.s, t = timeOf(this.tick); if (this.result || (!s.objective && !Number.isFinite(s.duration))) return;
    const done = (won: boolean, reason: string, id = 'bell') => {
      if (won && s.must) { const m = this.met(s.must); if (!m.got) { won = false; reason = shortOf(s.must, m.now); } }
      const frameIntact = !this.damaged; this.result = { won, reason, tick: this.tick, frameIntact, stars: won && s.objective && !s.convoy ? 1 + (cost(this.bp) <= s.thrift ? 1 : 0) + (this.met(s.goal, frameIntact).got ? 1 : 0) : 0 };
      this.emit(won ? 'win' : 'lose', id, reason, this.pos(this.bell)); if (won) this.units.honours(); this.forceFrame = true;
    };
    if (s.objective) {
      const cap = this.units.capturedBy(); if (cap) { this.emit('captured', cap.id, `${label(cap.id)} captured the bell`, this.pos(cap)); return done(false, `${label(cap.id)} captured the bell`, cap.id); }
      if (this.bellLost) return done(false, this.bellLost);
      if (this.watch && s.watchBell && this.watch.rb.translation().y < s.watchBell[1] + s.markY) return done(false, 'The east bell fell', this.watch.id);
      if (this.bell.rb.translation().y < s.bell[1] + s.markY) { this.emit('bell-fell', 'bell', 'Bell dropped below the marked height', this.pos(this.bell)); return done(false, 'The bell dropped below the marked height'); }
    }
    // where breaking an engine is the whole task, the rest go home once it is done
    const ram = s.must?.type === 'wreck' && this.met(s.must).got;
    if (ram) for (const u of this.units.list) if (u.side === 'raid' && !u.b.gone && !['down', 'fallen', 'recovering', 'retreat'].includes(u.state)) this.units.retreat(u);
    // everyone driven off, nothing still to come: no need to wait out the clock
    const clear = s.repel !== false && t > 1 && this.units.done() && !this.engines.threat() && !s.impacts.some(i => i.t > t - 2); this.clearSince = clear ? (this.clearSince < 0 ? this.tick : this.clearSince) : -1;
    if (clear && this.tick - this.clearSince > 150) return done(true, 'Every raider was driven off');
    if (s.id==='edrun-ash' && t>=s.duration - 1e-6 && this.units.rescued < 4) return done(false, 'Only '+this.units.rescued+' of six villagers reached safety. Four must escape.');
    if (t >= s.duration - 1e-6) done(true, s.convoy ? outcome(s) : s.objective ? 'The bell still stands' : 'Run complete');
  }
  /** What stands, what lies about and who is left. Call once the run has ended. */
  survey(mode: 'save' | 'live' | 'record' | 'pattern' = 'save'): Survey {
    const resume=mode==='save' && !!this.s.village;
    const spent=this.spentParts();
    // Keep the authored starting pose of an intact, preloaded assembly.
    const armed = new Set(this.links.flatMap(l => l.retainer ? [l.b.id, ...l.retainer.supports.map(s => s.body.id)] : []));
    for (const cable of this.cables) {
      armed.add(cable.a.body.id);
      armed.add(cable.b.body.id);
      for(const g of cable.guides)armed.add(g.body.id);
    }
    // Off-seat pieces follow the ordinary salvage/rebuild rules between
    // Survival waves. A live placement query likewise sees their actual
    // collision boxes, while the recorder and Long Siege save keep the joints.
    const salvage=!resume && mode!=='record' && mode!=='pattern';
    if (!salvage) {
      for(const id of spent)armed.add(id);
    } else for (const id of spent)armed.delete(id);
    const pieces: Piece[] = [], rubble: Rubble[] = [], ok = new Set<string>(), orig = new Map(this.bp.pieces.map(p => [p.id, p])); let n = 0;
    for (const b of this.bodies) {
      if (b.gone || b.frame) continue; const o = orig.get(b.id), p = this.pos(b), q = this.rotation(b), up = rot(q, [0, 1, 0]), tilt = up[0] * b.up0[0] + up[1] * b.up0[1] + up[2] * b.up0[2];
      const held = o?.cargo ? armed.has(o.cargo) && dist(p,b.home) < .4 : !o?.sling || armed.has(b.id);
      if (b.animal && o) {
        // Live animals keep fighting, but a loose one cannot be saved back
        // into its pen. Track survivors separately for the reset bill.
        if (mode === 'save' && this.units.of(b)?.mem.loosed) continue;
        if (b.hp > 0 || mode === 'pattern') {
          pieces.push(o); ok.add(b.id);
        }
        continue;
      }
      if(o?.gear){
        const motion=mode==='pattern'?undefined:this.machines.state(b.id);
        if (resume && motion && looseGear(o.gear.kind)) {
          motion.barrel={pos:p,rotation:q,velocity:arr(b.rb.linvel()),spin:arr(b.rb.angvel())};
        }
        pieces.push({...o,motion,wear:b.wear||undefined});ok.add(b.id);
      }
      else if (o && (this.s.id === 'survival' || o.kind === 'sand' || o.kind === 'moat') && trapCapacity(o.kind)) {
        pieces.push({ ...o, wear: this.traps.repairWear(o.id) || undefined });
        ok.add(o.id);
      }
      else if (o && held && !(salvage && spent.has(b.id)) && !(b.type === 'logroll' && b.aux) && (o.cargo || armed.has(b.id) || isRigid(b) || ((isPiece(b) || b.side === 'home') && dist(p, b.home) < (b.kind === 'engine' ? 1.5 : 0.12) && tilt > 0.9985))) { pieces.push({ ...o, ...(b.timber && {warp:retained(b)}), wear: this.realm?.s.repairs?.[b.id] ? b.wear : b.wear > 0.02 ? +b.wear.toFixed(2) : undefined }); ok.add(b.id); }
      else if (isPiece(b) && p[1] > -0.3) {
        const owner=b.origin??b.parent??b.id;
        const managed=orig.get(owner)?.assembly||this.realm?.ownsTrapPart(owner);
        rubble.push({ ...(b.wreckPart&&{wreckPart:b.wreckPart}), ...(managed&&(b.salvaged||(!b.parent&&o)?{recovered:owner}:{fragmentOf:owner})), ...((orig.get(owner)?.cut || this.bp.rubble?.find(r=>r.id===b.id)?.custom) && {custom:true as const}), ...(b.round && {round:true as const}), ...(b.shard && {shard:b.shard}), ...(b.rim && {rim:b.rim}), ...(b.spikes && {spikes:b.spikes}), id: `${this.realm && isWreck(b.id) ? 'wreck' : 'rubble'}-${++n}`, from: (b.type as Kind) ?? 'post', kind: b.kind as Rubble['kind'], dims: b.dims, p: p.map(x => +x.toFixed(3)) as V3, q: q.map(x => +x.toFixed(4)) as Q4, cut: b.cut, ...(b.ends && {ends:b.ends}), wear: +b.wear.toFixed(2) });
      }
    }
    const reserved=new Set<string>();
    for(const p of this.bp.pieces)if(p.inactive){pieces.push(p);ok.add(p.id);reserved.add(p.id);}
    for (const p of this.bp.pieces) if (!ok.has(p.id) && this.traps.survives(p.id)) pieces.push(p);
    const alive = new Set(this.links.map(l => l.id));
    const lines = this.bp.fastenings.filter(f => (alive.has(f.id)||reserved.has(f.a)) && ok.has(f.a) && (f.b === 'ground' || ok.has(f.b)) && wheels(f.cable).every(w=>ok.has(w.id)));
    const fastenings = mode === 'pattern' ? lines.map(f => this.unspent.get(f) ?? f) : lines;
    const rigMotion = resume && this.motion(spent,lines);
    const held=mode==='save'&&this.bp.pieces.some(p=>p.assembly)?[...alive,...this.openedCatches]:undefined;
    const releasedAlive = mode === 'save' ? this.units.releasedAlive() : [];
    return { ...(releasedAlive.length && { releasedAlive }), ...(this.supply && { supply: structuredClone(this.supply), study: structuredClone(this.study) }),
      pieces, rubble, units: this.units.survivors(), fastenings, ...(held&&{held}), ...(rigMotion && {rigMotion}) };
  }

  private exchanges?: Exchange[];
  exchange(cue: Exchange) { (this.exchanges ??= []).push(cue); }
  private frame() {
    const n = this.bodies.length, prev = this.last, c = (x: number) => Math.max(-32767, Math.min(32767, Math.round(x)));
    // Keep compact recordings for ordinary scenes. Widen only frames whose
    // positions would overflow. The stride and decoder units do not change.
    let xf: Frame['xf'] = new Int16Array(n * STRIDE);
    const widen = (max: number) => {
      if (max > 2147483647 && xf.BYTES_PER_ELEMENT < 8) xf = new Float64Array(xf);
      else if (max > 32767 && xf.BYTES_PER_ELEMENT === 2) xf = new Int32Array(xf);
    };
    for (let i = 0; i < n; i++) {
      const b = this.bodies[i], o = i * STRIDE;
      if (b.gone) {
        if (prev && i < prev.n && prev.xf.length) {
          if (prev.xf.BYTES_PER_ELEMENT > 2) widen(Math.max(Math.abs(prev.xf[o]),Math.abs(prev.xf[o+1]),Math.abs(prev.xf[o+2]),prev.xf[o+8]));
          xf.set(prev.xf.subarray(o, o + STRIDE), o);
        }
        continue;
      }
      const p = b.rb.translation(), q = b.rb.rotation(), own = isPiece(b);
      // The highest pose, a crawl, does not fit in 16 bits either: cut off there it would read as a vault.
      widen(Math.max(Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) * QP, b.kind === 'unit' ? Math.round(b.aux * QS * .5) : 0));
      xf[o] = Math.round((p.x - (b.rolled?.x ?? 0)) * QP); xf[o + 1] = Math.round(p.y * QP); xf[o + 2] = Math.round((p.z - (b.rolled?.z ?? 0)) * QP); xf[o + 3] = c(q.x * QQ); xf[o + 4] = c(q.y * QQ); xf[o + 5] = c(q.z * QQ); xf[o + 6] = c(q.w * QQ);
      xf[o + 7] = c(Math.min(1, b.busy ?? b.load) * QS); xf[o + 8] = (b.kind === 'unit' ? Math.round : c)((own ? b.fire : b.fire > 0.02 && b.kind !== 'unit' ? b.aux + (b.kind === 'engine' ? 2 * Math.ceil(b.fire * 4) : 2) : b.aux) * QS * (b.kind === 'unit' ? 0.5 : 1)); xf[o + 9] = c((own || isRigid(b) || b.kind === 'building' ? 1 - b.wear : b.hp) * QS + (b.lost ?? 0) * LOST);
    }
    this.last = { tick: this.tick, n, xf };
    for (const e of this.engines.list) if (e.traverse !== undefined && !e.b.gone)
      (this.last.traverse ??= {})[e.b.slot] = e.traverse;
    for(const b of this.bodies)if(!b.gone&&b.timber) {
      const t=b.timber;
      (this.last.bends??={})[b.slot]=[...t.bend,t.crack];
    }
    if(this.between.length){this.last.spikes=this.between;this.between=[];}
    if(this.snapped.length){this.last.gauges=this.snapped;this.snapped=[];}
    if(this.cables.size)for(const l of this.links)if(l.cable){
      const c=l.cable;
      (this.last.gauges??=[]).push([l.id,c.tension/l.limit,c.high??c.tension/l.limit,c.highTick??this.tick,c.fatigue??0]);
    }
    if (this.exchanges) { this.last.exchanges = this.exchanges; this.exchanges = undefined; }
    this.out.frames.push({ ...this.last });
  }
  private last: Frame | null = null;
  /** Shows the yard as it is now, without a step. */
  flush() { this.forceFrame = false; this.frame(); }
  private past: Out[] = [];
  drain() { const o = this.out; this.out = this.blank(); return o; }
  /** Like drain, one entry for each recording that was open since the last call. */
  drains(): Out[] { const o = [...this.past, this.drain()]; this.past = []; return o; }
  stats() { let awake = 0, bodies = 0; for (const b of this.bodies) if (!b.gone) { bodies++; if (!b.rb.isSleeping()) awake++; } return { bodies, awake, joints: this.links.length }; }
  free() { this.eq.free(); this.w.free(); }
}
/** Everything recorded since the last drain. */
export interface Out {
  bodies: BodyMeta[]; frames: Frame[]; events: SimEvent[]; notes: AgentNote[]; aims: AimNote[]; shots: Shot[]; wounds: Wound[]; moods: Mood[]; winds: Wind[]; commands: { tick: number; cmd: Command }[];
  /** the Long Siege: what was put up or untied by the player */
  built: { tick?: number; pieces: Piece[]; fastenings: Fastening[]; untied: string[] }[];
  /** set when a new recording starts here */
  fresh?: Blueprint; ledger?: Ledger; live?: Survey;
}
interface RawJoints {
  jointSetLimits(h: number, axis: number, min: number, max: number): void;
  jointConfigureMotorModel(h: number, axis: number, model: number): void;
  jointConfigureMotorPosition(h: number, axis: number, target: number, k: number, c: number): void;
}

