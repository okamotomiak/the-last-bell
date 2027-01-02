import { hypot2, hypot3 } from './hypot.ts';
import {bowAt,type Bow} from '../sim/timber.ts';
import { offshore, waterline } from './coast.ts';
import { HZ, LOST, QP, QQ, QS, STRIDE, timeOf, type AgentNote, type AimNote, type BodyMeta, type Command, type EvType, type Exchange, type Frame, type Result, type Shot, type SimEvent } from '../sim/tune.ts';
import { IN_FIST } from '../sim/irregulars.ts';
import { stoneBox, stones } from '../sim/ashlar.ts';
import { bays, permanent, remaining } from '../sim/masonry.ts';
import type { Mood, Wind, Wound } from '../sim/wounds.ts';
import { onPurpose } from '../sim/trapWork.ts';
import { tires } from '../sim/wind.ts';
import { CRAWL, GOLEM_POSE, PLANT } from '../sim/golem.ts';
import { SPEC, flooded, naturalWater, type Dug, type Rect, cost, inRect, isBlade, isStone, isWreck, label, rolls, type Blueprint, type Box, type Fastening, type Piece, type Scenario, type V3 } from '../sim/model.ts';

/** Everything needed to show a run again. Live view and replay both read from this. */
export interface Recording {
  id: number;
  /** Joins tied again while it ran → the tick, so a mended join is not drawn broken. */
  retied?: Record<string, number>;
  /** Actual pack purchases, saved with the wave even after the next one starts. */
  ammoSpent?: number;
  /** attempt number in this yard */
  n?: number;
  /** simulator: the rules of this run, in words */
  rules?: string;
  blueprint: Blueprint;
  scenario: Scenario;
  bodies: BodyMeta[];
  frames: Frame[];
  events: SimEvent[];
  notes: AgentNote[];
  aims: AimNote[];
  /** Arrows. One entry per launch and one more per landing, the later one wins. */
  shots: Shot[];
  /** Not in saves from before people had wounds. */
  wounds?: Wound[];
  moods?: Mood[];
  /** older recordings have none */
  winds?: Wind[];
  /** The Long Siege records in stretches: what each defender did in the earlier ones. */
  before?: Record<string, Deeds>;
  /** Previous routes at accepted Long Siege edits. A missing route means the cable was new. */
  cableEdits?: { tick: number; id: string; before?: Fastening }[];
  commands: { tick: number; cmd: Command }[];
  result: Result | null;
  ended: boolean;
}
/** What the drawing and the break list know a join by: the pair it holds, or itself for a hinge. */
export const tieKey = (f: Pick<Fastening, 'id' | 'a' | 'b' | 'hinge'>) => f.hinge ? 'hinge:' + f.id : [f.a, f.b].sort().join('|');
/** What a released join was made of. Undefined for ropes and chains between parts, which break in their own way. */
export const joinKind = (r: Recording, e: SimEvent) => { const f = e.tie ? r.blueprint.fastenings.find(q => q.id === e.tie) : undefined; return f?.cable || f?.rig ? undefined : f?.kind; };
/** The Long Siege: something went up or was untied while it ran. */
export function addBuilt(r: Recording, list: { tick?: number; pieces: Piece[]; fastenings: Fastening[]; untied: string[] }[]) {
  if (!list.length) return;
  for (const op of list) for (const f of op.fastenings) if (!f.cable) (r.retied ??= {})[tieKey(f)] = op.tick ?? headTick(r);
  // Crossings can happen between orders, or twice in one worker batch.
  // Preserve the actual physics tick of each change for backward seeks.
  if (list.length > 1 && list.some(op => op.tick !== undefined)) {
    for (const op of list) addBuilt(r, [op]);
    return;
  }
  const b = r.blueprint, ties = new Map(b.fastenings.map(f => [f.id, f])), ids = new Set(b.pieces.map((p) => p.id));
  const changed = new Set<string>();
  // A moved knot can untie and retie the same rope within a single batch.
  for (const op of list) {
    for (const id of op.untied) {
      if (ties.get(id)?.cable) changed.add(id);
      ties.delete(id);
    }
    for (const f of op.fastenings) {
      if (f.cable) changed.add(f.id);
      ties.set(f.id, f);
    }
  }
  // Paused orders arrive before this batch. Rejected orders produce no
  // build delta, so they cannot create a phantom route during a rewind.
  for (const id of changed) {
    const before = b.fastenings.find(f => f.id === id);
    if (!before && !ties.has(id)) continue;
    (r.cableEdits ??= []).push({ tick: list[0].tick ?? r.commands.at(-1)?.tick ?? headTick(r), id, before });
  }
  r.blueprint = { ...b, pieces: [...b.pieces, ...list.flatMap((x) => x.pieces).filter((p) => !ids.has(p.id))], fastenings: [...ties.values()] };
}

/** Half-open windows let the view precompute routes once per build, including
 * cables that were deleted later. Same-tick edits show only the final state. */
export function ropeVersions(bp: Blueprint, edits?: Recording['cableEdits']) {
  const versions: { f: Fastening; from: number; until: number }[] = [];
  const starts = new Map<string, number>();
  for (const { id, tick, before } of edits ?? []) {
    const from = starts.get(id) ?? -Infinity;
    if (before && from < tick) versions.push({ f: before, from, until: tick });
    starts.set(id, tick);
  }
  for (const f of bp.fastenings)
    if (f.kind === 'rope') versions.push({ f, from: starts.get(f.id) ?? -Infinity, until: Infinity });
  return versions;
}
/** Tie ids distinguish parallel lines. A rebuild can release and replace
 * one at the same tick. Only a subsequent break hides the new route. */
export function ropeRelease(log: readonly SimEvent[] | undefined, from: number, tick: number) {
  return log?.find(e => e.type === 'release' && e.tick <= tick &&
    (e.tick > from || (e.tick === from && !e.replaced)));
}
export function ropeReleased(log: readonly SimEvent[] | undefined, from: number, tick: number) {
  return !!ropeRelease(log, from, tick);
}
export const newRecording = (id: number, blueprint: Blueprint, scenario: Scenario): Recording => ({
  id,
  blueprint,
  scenario: { ...flooded(scenario, blueprint?.pieces ?? []) }, // its own, because the water in it changes while it plays, see `flow`
  bodies: [],
  frames: [],
  events: [],
  notes: [],
  aims: [],
  shots: [],
  wounds: [],
  moods: [],
  winds: [],
  commands: [],
  result: null,
  ended: false,
});
// The worker can be ahead of the playhead. Count only purchases already seen.
export function ammoSpentAt(r: Pick<Recording, 'events'>, tick: number) {
  return r.events.reduce((sum, e) => e.other === 'ammo' && e.tick <= tick ? sum + (e.power ?? 0) : sum, 0);
}

export function creditsAt(r: Pick<Recording, 'scenario' | 'events'>, tick: number) {
  return Math.max(0, Math.floor((r.scenario.supply?.credits ?? 0) - ammoSpentAt(r, tick)));
}

const beds = new WeakMap<BodyMeta[], { n: number; of: BodyMeta[] }>();
/** The water at a moment: what came with the yard, and every section dug and not filled up by then. */
export function waterAt(r: Recording, tick: number, underBridges = false): Rect[] | undefined {
  let k = beds.get(r.bodies); if (!k || k.n > r.bodies.length) beds.set(r.bodies, k = { n: 0, of: [] });
  for (; k.n < r.bodies.length; k.n++) { const b = r.bodies[k.n]; if (!b) break; if (b.type === 'moat') k.of.push(b); }
  if (!k.of.length || !r.frames.length) return r.scenario.moats;
  const out: Rect[] = naturalWater(r.scenario), f = r.frames[frameAt(r, tick)], h = SPEC.moat.size[0] / 2, m = (v: number) => Math.round(v / QP * 100) / 100;
  for (const b of k.of) { const o = b.slot * STRIDE; if (!alive(b, tick) || b.slot >= f.n || (!underBridges && f.xf[o + 8] >= QS)) continue; const x = m(f.xf[o]), z = m(f.xf[o + 2]), d: Dug = { x0: x - h, x1: x + h, z0: z - h, z1: z + h, id: b.id }; out.push(d); }
  return out;
}
/** Everything that is drawn asks the scenario where the water is, so it is told whenever that changes. */
export function flow(r: Recording, tick: number) {
  const now = waterAt(r, tick), was = r.scenario.moats; if (now === was || now?.length === (was?.length ?? 0) && now!.every((m, i) => m.x0 === was![i].x0 && m.z0 === was![i].z0 && m.x1 === was![i].x1)) return;
  r.scenario.moats = now?.length ? now : undefined;
}
export const headTick = (r: Recording) => (r.frames.length ? r.frames[r.frames.length - 1].tick : 0);

export function frameAt(r: Recording, tick: number): number {
  let lo = 0,
    hi = r.frames.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (r.frames[m].tick <= tick) lo = m;
    else hi = m - 1;
  }
  return lo;
}
// A Long Siege can move or remove a release while the recording is running.
// The first subsequent edit holds exactly the setting at the playhead.
export function rigAt(f: Fastening, log: readonly SimEvent[] | undefined, tick: number) {
  const next = log?.find(e => (!e.tie || e.tie === f.id) && e.tick > tick && e.previousRig !== undefined);
  return next ? next.previousRig ?? undefined : f.rig;
}
export const alive = (b: BodyMeta, tick: number) => b.born <= tick && tick < b.died;
/** True for a recording this version can draw. Older saves used another frame format. */
export const readable = (r: Recording | null | undefined): r is Recording => !!r?.frames?.length && (r.frames[0].xf instanceof Int16Array || r.frames[0].xf instanceof Int32Array || r.frames[0].xf instanceof Float64Array) && Array.isArray(r.shots) && Array.isArray(r.aims);
/** What `pose` writes: p xyz, q xyzw, load, aux, hp. */
export const POSE = 11;
/** Writes position, quaternion, load, aux, hp and lost parts for one body, between frames. */
export function pose(r: Recording, slot: number, tick: number, fi: number, out: Float32Array): boolean {
  const a = r.frames[fi],
    b = r.frames[Math.min(fi + 1, r.frames.length - 1)],
    o = slot * STRIDE;
  if (!a || !b || (slot >= a.n && slot >= b.n)) return false;
  const A = slot < a.n ? a.xf : b.xf,
    B = slot < b.n ? b.xf : a.xf,
    u = b.tick > a.tick ? Math.min(1, Math.max(0, (tick - a.tick) / (b.tick - a.tick))) : 0;
  let dot = 0,
    m = 0;
  for (let i = 3; i < 7; i++) dot += A[o + i] * B[o + i];
  const s = dot < 0 ? -1 : 1;
  for (let i = 0; i < 3; i++) out[i] = (A[o + i] + (B[o + i] - A[o + i]) * u) / QP;
  for (let i = 3; i < 7; i++) {
    out[i] = (A[o + i] + (B[o + i] * s - A[o + i]) * u) / QQ;
    m += out[i] * out[i];
  }
  m = Math.sqrt(m) || 1;
  for (let i = 3; i < 7; i++) out[i] /= m;
  const unit = r.bodies[slot]?.kind === 'unit',
    k = unit ? 2 / QS : 1 / QS,
    x = A[o + 8] * k,
    y = B[o + 8] * k;
  out[7] = (A[o + 7] + (B[o + 7] - A[o + 7]) * u) / QS;
  // poses and burning are coded in whole steps, so a step between two frames must not be blended, nor one back to the start of the next blow
  out[8] = Math.floor(x / (unit ? 1 : 2)) === Math.floor(y / (unit ? 1 : 2)) && y - x < 0.5 && x - y < 0.2 ? x + (y - x) * u : u < 0.5 ? x : y;
  out[9] = ((A[o + 9] % LOST) + ((B[o + 9] % LOST) - (A[o + 9] % LOST)) * u) / QS;
  out[10] = Math.floor(A[o + 9] / LOST);
  return true;
}
/** Only where `pose` would put them, x and z, for whoever first asks who is near. */
export function whereabouts(r: Recording, slot: number, tick: number, fi: number, out: { [i: number]: number }): boolean {
  const a = r.frames[fi], b = r.frames[Math.min(fi + 1, r.frames.length - 1)], o = slot * STRIDE; if (!a || !b || slot >= a.n && slot >= b.n) return false;
  const A = slot < a.n ? a.xf : b.xf, B = slot < b.n ? b.xf : a.xf, u = b.tick > a.tick ? Math.min(1, Math.max(0, (tick - a.tick) / (b.tick - a.tick))) : 0;
  out[0] = (A[o] + (B[o] - A[o]) * u) / QP; out[1] = (A[o + 2] + (B[o + 2] - A[o + 2]) * u) / QP; return true;
}
const folk = new WeakMap<BodyMeta[], { n: number; of: number[] }>();
/** Where in `bodies` all the people of a recording are, in order. They stay there, so only what is new is looked at. */
export function peopleOf(r: Recording): readonly number[] {
  let k = folk.get(r.bodies); if (!k || k.n > r.bodies.length) folk.set(r.bodies, k = { n: 0, of: [] });
  for (; k.n < r.bodies.length; k.n++) { const b = r.bodies[k.n]; if (!b) break; if (b.kind === 'unit') k.of.push(k.n); }
  return k.of;
}
/** Older recordings and unloaded members have no bend channel. Keep the
 * last sample up to fracture, then let the two new poses take over. */
export function timberAt(r:Recording,slot:number,tick:number,fi:number):Bow|undefined {
 const a=r.frames[fi],b=r.frames[fi+1];
 const prev=a?.bends?.[slot],next=b?.bends?.[slot];
 if(!prev&&!next)return;
 if(!b||b.tick<=a.tick||r.bodies[slot].died<=b.tick)return prev;
 const u=Math.max(0,Math.min(1,(tick-a.tick)/(b.tick-a.tick)));
 const lerp=(k:number)=>(prev?.[k]??0)*(1-u)+(next?.[k]??0)*u;
 return [lerp(0),lerp(1),lerp(2),lerp(3)];
}
export function anchorShift(r:Recording,slot:number,tick:number,fi:number,local:ArrayLike<number>){
 const bend=timberAt(r,slot,tick,fi);
 if(!bend)return;
 const b=r.bodies[slot],axis=b.kind==='log'?1:0;
 const k=bowAt(local[axis]/b.dims[axis]);
 return [bend[0]*k,bend[1]*k,bend[2]*k] as const;
}
/** Decode fire exactly as painted, including burning fragments, oil and engines.
 * On people this channel holds the animation pose instead. */
export function fireLevel(kind: BodyMeta['kind'], aux: number) {
  if (kind === 'log' || kind === 'board' || kind === 'stone' || kind === 'wedge') return aux;
  return kind !== 'unit' && aux >= 2 ? (kind === 'engine' ? Math.floor(aux / 2) / 4 : .9) : 0;
}

/** Copies one body's position at a frame. */
export const placeAt = (r: Recording, slot: number, fi: number): V3 | null => {
  const f = r.frames[fi],
    o = slot * STRIDE;
  return f && slot < f.n ? [f.xf[o] / QP, f.xf[o + 1] / QP, f.xf[o + 2] / QP] : null;
};

/** A hard landing read from the motion itself, for dust and shake. */
export interface Thump { water?: boolean; tick: number; p: V3; v: V3; power: number; slot: number; stone: boolean }
/** Whether what came down is a whole deck, near enough the ground to be seen and heard as one. */
export const flops = (r: Recording, t: Thump) => { const b = r.bodies[t.slot]; return !t.water && b?.kind === 'board' && b.dims[0] * b.dims[2] > 2 && t.p[1] < 1.2; };
/** A vanguard on a back: who, whose, from when to when, and how he came off it. */
export interface Ride { by: string; on: string; from: number; to: number; how?: 'thrown' | 'done' | 'clear' }
/** One object shared by both ends. A cut during the shot never becomes taut. */
export interface Tether { shot: SimEvent; tight: number; end: number; /** the giant tore it loose, see sim/breakaway.ts */ breakaway?: SimEvent['breakaway'] }
/** Lookups over a growing recording. Each call only reads what arrived since the last one. */
export class Index {
  // Equipment bought during a live Long Siege appears only from this tick.
  equippedAt = new Map<string,number>();
  /** id → slot, and slot → slots of the parts it broke into, low end first. */
  slot = new Map<string, number>();
  private priorSlot = new Map<number, number>();
  /** Rebuilding a piece keeps its name, but allocates a fresh body. */
  liveSlot(id: string, tick: number) {
    let k = this.slot.get(id);
    while (k !== undefined && this.r.bodies[k].born > tick) k = this.priorSlot.get(k);
    return k !== undefined && alive(this.r.bodies[k], tick) ? k : undefined;
  }
  kids = new Map<number, number[]>();
  /** Where the piece a rope was tied to is now. A broken one is followed down to
   * the half with the knot, and `mid` is how far that half's middle lies from the
   * middle of the whole piece, along `ax`. */
  holder(id: string, tick: number, local: ArrayLike<number>) {
    let k = this.slot.get(id);
    while (k !== undefined && this.r.bodies[k].born > tick) k = this.priorSlot.get(k);
    if (k === undefined) return;
    let slot: number = k, b = this.r.bodies[slot], mid = 0;
    const ax = b.kind === 'log' ? 1 : 0;
    while (b.died <= tick) {
      const [lo, hi]: (number | undefined)[] = this.kids.get(slot) ?? [];
      if (lo === undefined || hi === undefined || this.r.bodies[lo].id !== b.id + 'a') return;
      const low: number = this.r.bodies[lo].dims[ax], high = this.r.bodies[hi].dims[ax], L = b.dims[ax];
      const first: boolean = local[ax] - mid < (low - high) / 2;
      mid += first ? (low - L) / 2 : (L - high) / 2;
      slot = first ? lo : hi;
      b = this.r.bodies[slot];
    }
    return { slot, ax, mid };
  }
  /** "a|b" of the original pieces → tick their fastening let go */
  released = new Map<string, number>();
  /** The same key → where it parted */
  breaks = new Map<string, V3>();
  ties = new Map<string, SimEvent[]>();
  /** One entry per successful winch launch. */
  pulls = new Map<string, SimEvent[]>();
  tethers = new Map<string, Tether[]>();
  tether(id: string, tick: number) {
    return this.tethers.get(id)?.findLast(t => t.shot.id === id && t.shot.tick <= tick && tick < t.end);
  }
  /** Shots at moving targets, including those cut short before the hooks arrive. */
  barbs: SimEvent[] = [];
  devices = new Map<string,SimEvent[]>();
  mechanismAt(b:BodyMeta,tick:number){
    return this.devices.get(b.id)?.findLast(e=>e.tick>=b.born&&e.tick<=tick&&e.mechanism);
  }
  /** original piece → spans of fire as [from, to] ticks */
  fires = new Map<string, [number, number][]>();
  shots = new Map<number, Shot>();
  shotList: Shot[] = []; /** hooks and knives, see `shots` */ tossed: number[] = []; /** When whose keg went up. */ blown = new Map<string, number>(); /** When whose rope came away. */ unhooked = new Map<string, number[]>(); /** Who took hold of whose rope, in order. */ borrowed = new Map<string, { tick: number; line: string }[]>();
  thumps: Thump[] = [];
  /** where a golem's feet came down */
  treads: Thump[] = [];
  private golems: { b: BodyMeta; walked: number }[] = [];
  /** events by tick, the ones that make something fly */
  loud: SimEvent[] = [];
  marks: SimEvent[] = [];
  /** what became of sappers' holes, in order */
  mines: SimEvent[] = [];
  /** where round stones ran along the ground */
  rolls: Thump[] = [];
  private rolled = new Map<number, V3>();
  /** when each timber broke, unless a flying stone did it */
  snaps = new Map<string, number>();
  /** every stone that broke or lost a corner, oldest first, and the corners by the stone */
  rubble: SimEvent[] = []; chips = new Map<string, SimEvent[]>();
  /** every timber that broke, oldest first */
  splits: SimEvent[] = [];
  /** first tick of every big fall: much of the castle giving way within a third of a second */
  falls: number[] = []; private going: [number, number][] = [];
  private fall(e: SimEvent) {
    const w = e.masonry?.fallen ? 7 : e.type === 'split' || e.type === 'fracture' ? 3 : e.type === 'release' && isFailure(e) ? 1.2 : 0;
    if (!w || !e.masonry && !this.r.blueprint.pieces.some(p => p.id === rootId(e.id))) return;
    if (e.type === 'split' && !e.other?.startsWith('boulder')) this.snaps.set(e.id, e.tick);
    this.going = [...this.going.filter(g => e.tick - g[0] < 18), [e.tick, w]];
    if (this.going.reduce((n, g) => n + g[1], 0) >= 5 && this.going[0][0] - (this.falls.at(-1) ?? -Infinity) > 20 * HZ) this.falls.push(this.going[0][0]);
  }
  private trod = new Map<string, number>();
  /** stones a fire burnt against, with the pieces that burnt */
  private sooty = new Map<string, Set<string>>();
  soot(id: string, tick: number) { let s = 0; for (const x of this.sooty.get(id) ?? []) s = Math.max(s, this.scorch(x, tick)); return s; }
  /** Churned earth, ash and dents an ordinary siege leaves behind, kept in order of time. The Long Siege records its own. */
  private dirty(tick: number, [x, y, z]: V3, observed: 'dent' | 'ash' | 'mud' | 'rut', /** metres from the middle to the rim of the crater, if there is one */ power?: number) {
    if (this.r.scenario.village || y > 1.5 || y < 0 && this.water?.some(m => inRect(m, x, z)) || this.marks.some(m => m.observed === observed && hypot2(m.pos[0] - x, m.pos[2] - z) < (observed === 'rut' ? 0.3 : 0.8))) return;
    let i = this.marks.length; while (i && this.marks[i - 1].tick > tick) i--;
    this.marks.splice(i, 0, { tick, type: 'scar', id: 'ground', observed, contacts: [], pos: [x, 0, z], power });
  }
  masonry: SimEvent[] = [];
  notes = new Map<string, AgentNote[]>();
  aims = new Map<string, AimNote[]>();
  /** where a piece was last chopped */
  chops = new Map<string, V3>();
  hurts = new Map<string, number[]>();
  down = new Map<string, number>();
  wounds = new Map<string, Wound[]>();
  heals = new Map<string, number[]>();
  exchanges: Exchange[] = [];
  /** Of those, the ones that shape a fight between two bears. */
  duels: Exchange[] = [];
  private cueFrame = 0;
  ringing: SimEvent[] = [];
  eastRinging: SimEvent[] = [];
  eastHits: SimEvent[] = [];
  bellHits: SimEvent[] = [];
  ramBlows = new Map<string, SimEvent[]>();
  // A recorded stop keeps the iron cap on the near side of the timber.
  // Look ahead during the release and back during the rebound.
  ramContact(id: string, tick: number) {
    const blows = this.ramBlows.get(id);
    if (!blows) return;
    const e = blows[since(blows, tick - 32)];
    if (e && e.tick <= tick + 32) return e;
  }
  engineDamage = new Map<string, SimEvent[]>();
  impacts = new Map<string, SimEvent[]>();
  impact(id: string, tick: number) {
    const list = this.impacts.get(id);
    return list?.[since(list, Math.floor(tick) + 1) - 1];
  }
  climbs = new Map<string, SimEvent[]>();
  ladders: BodyMeta[] = [];
  raiders: BodyMeta[] = [];
  carts: BodyMeta[] = [];
  /** Every engine that takes hands to work. The stone tower has its giant. */ manned: BodyMeta[] = [];
  rockPiles: BodyMeta[] = [];
  guards: BodyMeta[] = [];
  rockDrops: SimEvent[] = [];
  drops = new Map<string, SimEvent>();
  dropsByGuard = new Map<string, SimEvent[]>();
  moods = new Map<string, Mood[]>();
  winds = new Map<string, Wind[]>();
  /** Every pole a giant took up or dropped, by giant and by log. */
  clubs = new Map<string, SimEvent[]>();
  /** Posts that giants tore out of the ground. */
  ripped: SimEvent[] = [];
  /** Every time a giant went for a demolitionist's barrel, by giant. */
  boots = new Map<string, SimEvent[]>();
  /** Every time a vanguard hooked on to a back, by him and by whose back it was. */
  rides = new Map<string, Ride[]>();
  /** When somebody small got hold of them and began to climb to their neck. */
  grabs = new Map<string, number[]>();
  /** Where each attacker went at a wall, including stone and failed pulls. */
  pounds = new Map<string, SimEvent[]>();
  /** When each man set to a log, and how high up it he cuts. */
  hewn = new Map<string, SimEvent[]>();
  /** What it last did to that log, or he to any log, by this tick. */
  clubbed(id: string, tick: number) { return this.clubs.get(id)?.findLast(e => e.tick <= tick); }
  private nw = 0;
  private nm = 0;
  private nv = 0;
  private nb = 0;
  private ne = 0;
  private ns = 0;
  private nn = 0;
  private na = 0;
  private nf = 1;
  private r: Recording;
  constructor(r: Recording) {
    this.r = r;
  }
  update() {
    const r = this.r;
    for (; this.nb < r.bodies.length && r.bodies[this.nb]; this.nb++) {
      const b = r.bodies[this.nb],
        p = b.parent === null ? undefined : this.slot.get(b.parent);
      const prior = this.slot.get(b.id);
      if (prior !== undefined && prior !== b.slot) this.priorSlot.set(b.slot, prior);
      this.slot.set(b.id, b.slot);
      if (b.kind === 'ladder') this.ladders.push(b);
      if (b.kind === 'unit' && b.side === 'raid' && b.type !== 'zombie' && b.type !== 'warg' && b.type !== 'zombear') this.raiders.push(b);
      if (b.kind === 'engine' && b.type !== 'rocks' && b.type !== 'bastion') this.manned.push(b);
      if (b.kind === 'engine' && rolls(b.type)) this.carts.push(b);
      if (b.kind === 'engine' && b.type === 'rocks') this.rockPiles.push(b);
      if (b.kind === 'unit' && isBlade(b.type)) this.guards.push(b);
      if (b.type === 'golem') this.golems.push({ b, walked: 0 });
      if (p !== undefined && b.kind !== 'boulder' && b.kind !== 'bolt') this.kids.set(p, [...(this.kids.get(p) ?? []), b.slot]);
    }
    for (; this.ne < r.events.length; this.ne++) {
      const e = r.events[this.ne];
      if (e.equipped) this.equippedAt.set(e.id,e.tick);
      if(e.device){
        const list=this.devices.get(e.id);
        if(list)list.push(e);else this.devices.set(e.id,[e]);
      }
      if(e.type==='part'||e.type==='wrecked'||e.type==='repair'){
        const id = e.type==='repair' ? e.other ?? e.id : e.id;
        const k = this.slot.get(id);
        if(k!==undefined && r.bodies[k].kind==='engine') {
          const events=this.engineDamage.get(id);
          if(events)events.push(e);
          else this.engineDamage.set(id,[e]);
        }
      }
      if (e.tie) {
        const events = this.ties.get(e.tie);
        if (events) events.push(e); else this.ties.set(e.tie, [e]);
      }
      if (e.type === 'split') this.splits.push(e);
      if (e.type === 'chip' || e.crumbs || e.type === 'fracture' && !e.masonry) this.rubble.push(e);
      if (e.type === 'chip') this.chips.set(e.id, [...(this.chips.get(e.id) ?? []), e]);
      if (e.type === 'latch' && e.other) { const ride: Ride = { by: e.id, on: e.other, from: e.tick, to: Infinity }; for (const id of [e.id, e.other]) { const l = this.rides.get(id); if (l) l.push(ride); else this.rides.set(id, [ride]); } }
      else if (e.type === 'grab' && e.other) { const l = this.grabs.get(e.other); if (l) l.push(e.tick); else this.grabs.set(e.other, [e.tick]); }
      else if (e.type === 'unlatch') { const ride = this.rides.get(e.id)?.at(-1); if (ride && ride.to === Infinity) { ride.to = e.tick; ride.how = e.inferred as Ride['how']; } }
      if (e.type === 'release' && e.tie) { this.released.set('hinge:' + e.tie, e.tick); this.breaks.set('hinge:' + e.tie, e.pos); }
      if (e.type === 'release' && !e.device && e.other) { const key = [rootId(e.id), rootId(e.other)].sort().join('|'); this.released.set(key, e.tick); this.breaks.set(key, e.pos); }
      else if (e.type === 'ignite') {
        this.dirty(e.tick, e.pos, 'ash');
        for (const p of r.blueprint.pieces) if (isStone(p.kind) && hypot2(p.x - e.pos[0], p.z - e.pos[2]) < 1.7 && p.y > e.pos[1] - 1 && p.y < e.pos[1] + 2.5) this.sooty.set(p.id, (this.sooty.get(p.id) ?? new Set()).add(rootId(e.id)));
        this.fires.set(rootId(e.id), [...(this.fires.get(rootId(e.id)) ?? []), [e.tick, Infinity]]); }
      else if (e.type === 'doused' || e.type === 'burnt') {
        const f = this.fires.get(rootId(e.id))?.at(-1);
        if (f && f[1] === Infinity && e.type === 'doused') f[1] = e.tick;
      }
      if (e.type === 'chop') { const hit = this.slot.get(e.other ?? ''); this.chops.set(hit !== undefined && r.bodies[hit].kind !== 'unit' ? e.other! : e.id, e.pos); };
      if (e.type === 'down') { this.down.set(e.id, e.tick); this.dirty(e.tick, e.pos, 'mud'); }
      if (e.type === 'climb' && e.other) {
        const trips = this.climbs.get(e.id);
        if (trips) trips.push(e);
        else this.climbs.set(e.id, [e]);
      }
      if (e.type === 'hurt') this.hurts.set(e.id, [...(this.hurts.get(e.id) ?? []), e.tick]);
      // A worker repairing equipment names it as 'other'. Healing only names the patient.
      if (e.type === 'repair' && !e.other && r.scenario.village) this.heals.set(e.id, [...(this.heals.get(e.id) ?? []), e.tick]);
      // The ram is e.id and the struck structure is e.other. A trap or
      // docking tower is itself the moving object.
      if ((e.type === 'impact' || e.type === 'chop' || e.type === 'split' || e.type === 'bell-detached') &&
          [e.id, e.other].some(id => id === 'bell' || id?.startsWith('frame-'))) this.bellHits.push(e);
      if (r.scenario.watchBell && [e.id,e.other].some(id=>id?.startsWith('east-'))) this.eastHits.push(e);
      if (e.type === 'capture-start' || e.type === 'capture-lost' || e.type === 'captured') (r.scenario.watchBell && e.pos[0]>0 ? this.eastRinging : this.ringing).push(e);
      if (e.type === 'chop' && e.power) {
        const blows = this.ramBlows.get(e.id);
        if (blows) blows.push(e);
        else this.ramBlows.set(e.id, [e]);
      }
      const affected = e.type === 'chop' && e.power ? e.other
        : e.type === 'trap' || e.type === 'impact' || e.type === 'docked' || e.type === 'fired' || e.type === 'part' || e.type === 'ladder-up' || e.type === 'ladder-down' || e.type === 'jam' ? e.id : undefined;
      if (affected) {
        const list = this.impacts.get(affected);
        if (list) list.push(e);
        else this.impacts.set(affected, [e]);
      }
      if (e.type === 'drop' && e.other) {
        this.rockDrops.push(e);
        this.drops.set(e.other, e);
        const previous = this.dropsByGuard.get(e.id);
        if (previous) previous.push(e);
        else this.dropsByGuard.set(e.id, [e]);
      }
      if (e.type === 'scar') this.marks.push(e);
      if (e.type === 'chop' && r.bodies[this.slot.get(e.other ?? '') ?? -1]?.kind === 'log') { const l = this.hewn.get(e.id); if (l) l.push(e); else this.hewn.set(e.id, [e]); }
      if (e.type === 'chop') { const l = this.pounds.get(e.id); if (l) l.push(e); else this.pounds.set(e.id, [e]); }
      if (e.uproots) { this.ripped.push(e); this.dirty(e.tick, [e.pos[0], Math.max(0, e.pos[1] - e.power! / 2), e.pos[2]], 'dent', e.wide! * 1.5); }
      if (e.club) for (const id of [e.id, e.other!]) { const l = this.clubs.get(id); if (l) l.push(e); else this.clubs.set(id, [e]); }
      if (e.steam) { const l = this.pulls.get(e.id); if (l) l.push(e); else this.pulls.set(e.id, [e]); }
      if (e.type === 'cable' && e.other) this.barbs.push(e);
      if (e.type === 'cable' || e.type === 'unhook' || e.type === 'down') {
        for (const line of this.tethers.get(e.id) ?? []) {
          if (line.end === Infinity && (line.shot.id === e.id || e.type === 'down')) { line.end = e.tick; if (e.breakaway) line.breakaway = e.breakaway; }
        }
        if (e.type === 'cable' && e.snare && e.other) {
          const line: Tether = { shot: e, tight: Infinity, end: Infinity };
          for (const id of [e.id, e.other]) {
            const list = this.tethers.get(id);
            if (list) list.push(line); else this.tethers.set(id, [line]);
          }
        }
      } else if (e.steam?.action === 'brace' || e.steam?.action === 'circle') {
        const line = this.tether(e.id, e.tick);
        if (line && line.tight === Infinity) line.tight = e.tick;
      }
      if (e.hole) this.mines.push(e);
      if (e.type === 'boot' && e.inferred) { const l = this.boots.get(e.id); if (l) l.push(e); else this.boots.set(e.id, [e]); }
      if (e.type === 'blast') { this.blown.set(e.id, e.tick); this.dirty(e.tick, e.pos, 'ash', 1); }
      if (e.type === 'heave' && e.observed.endsWith('out of the ground')) this.dirty(e.tick, e.pos, 'dent', .5);
      if (e.type === 'slam' && e.power === 1 && e.id.startsWith('golem')) this.dirty(e.tick, e.pos, 'dent', .95);
      if (e.type === 'drop' && !e.other) this.unhooked.set(e.id, [...(this.unhooked.get(e.id) ?? []), e.tick]);
      if (e.type === 'climb' && e.line) this.borrowed.set(e.id, [...(this.borrowed.get(e.id) ?? []), { tick: e.tick, line: e.line }]);
      if (e.masonry) this.masonry.push(e);
      if (LOUD.has(e.type)) this.loud.push(e);
      this.fall(e);
    }
    for (; this.ns < r.shots.length; this.ns++) {
      const s = r.shots[this.ns],
        old = this.shots.get(s.id);
      if (!old) { this.shotList.push(s); if (s.what) this.tossed.push(s.id); }
      else this.shotList[this.shotList.lastIndexOf(old)] = s;
      this.shots.set(s.id, s);
    }
    for (; this.nn < r.notes.length; this.nn++) {
      const n = r.notes[this.nn],
        l = this.notes.get(n.id);
      if (l) l.push(n);
      else this.notes.set(n.id, [n]);
    }
    for (; this.na < r.aims.length; this.na++) { const n = r.aims[this.na], l = this.aims.get(n.id); if (l) l.push(n); else this.aims.set(n.id, [n]); }
    for (const l = r.wounds ?? []; this.nw < l.length; this.nw++) { const w = l[this.nw], m = this.wounds.get(w.id); if (m) m.push(w); else this.wounds.set(w.id, [w]); }
    for (const l = r.moods ?? []; this.nm < l.length; this.nm++) { const w = l[this.nm], m = this.moods.get(w.id); if (m) m.push(w); else this.moods.set(w.id, [w]); }
    for (const l = r.winds ?? []; this.nv < l.length; this.nv++) { const w = l[this.nv], m = this.winds.get(w.id); if (m) m.push(w); else this.winds.set(w.id, [w]); }
    for (; this.cueFrame < r.frames.length; this.cueFrame++) {
      const cues = r.frames[this.cueFrame].exchanges;
      if (cues) { this.exchanges.push(...cues); for (const e of cues) if (e.bear === 'duel' || e.bear === 'part') this.duels.push(e); }
    }
    for (; this.nf < r.frames.length - 1; this.nf++) this.scan(this.nf);
    return this;
  }
  /** Falling or flying things that stop between two frames. */
  /** where the water is at the frame being looked at */
  private water: Rect[] | undefined;
  private scan(i: number) {
    const r = this.r,
      [a, b, c] = [r.frames[i - 1], r.frames[i], r.frames[i + 1]],
      d1 = (b.tick - a.tick) / HZ,
      d2 = (c.tick - b.tick) / HZ;
    this.water = waterAt(r, b.tick);
    if (d1 <= 0 || d2 <= 0) return;
    // the walk is drawn from the ground covered, so a foot lands every half stride of it
    for (const g of this.golems) {
      const s = g.b.slot, o = s * STRIDE; if (s >= a.n || g.b.died <= b.tick) continue;
      const dx = (b.xf[o] - a.xf[o]) / QP, dz = (b.xf[o + 2] - a.xf[o + 2]) / QP, d = hypot2(dx, dz), half = Math.floor(g.walked / PACE), was = g.walked; if (d >= .6) continue;
      // hauling itself along, it is the fists that come down, one at a time
      const code = b.xf[o + 8] / QS * 2, prior = a.xf[o + 8] / QS * 2; // people are kept at half scale
      if (Math.floor(code + 1e-3) === CRAWL) {
        const c = (code - CRAWL) * 2, p = c % 1, before = (prior - CRAWL) * 2; if (Math.floor(prior + 1e-3) !== CRAWL || p < PLANT || (Math.floor(before) === Math.floor(c) && before % 1 >= PLANT)) continue;
        const yaw = 2 * Math.atan2(b.xf[o + 4], b.xf[o + 6]), off = (this.wounds.get(g.b.id) ?? []).filter(w => w.off && w.tick <= b.tick).map(w => w.part), right = off.includes('armR') ? false : off.includes('armL') || c < 1, side = right ? -1.85 : 1.85, x = b.xf[o] / QP + Math.sin(yaw) * 2.15 + Math.cos(yaw) * side, z = b.xf[o + 2] / QP + Math.cos(yaw) * 2.15 - Math.sin(yaw) * side;
        this.treads.push({ tick: b.tick, p: [x, b.xf[o + 1] / QP - g.b.dims[0] - g.b.dims[1], z], v: [0, -1, 0], power: 1, slot: s, stone: true }); this.dirty(b.tick, [x, 0, z], 'rut'); continue;
      }
      // the arm that grabbed and threw comes down again with all its weight, see grasp() in golemLimbs.ts
      if (Math.floor(code + 1e-3) === GOLEM_POSE.grab && code % 1 >= .955 && prior % 1 < .955 && Math.floor(prior + 1e-3) === GOLEM_POSE.grab) {
        const yaw = 2 * Math.atan2(b.xf[o + 4], b.xf[o + 6]), side = (this.wounds.get(g.b.id) ?? []).some(w => w.off && w.tick <= b.tick && w.part === 'armR') ? 1.85 : -1.85, x = b.xf[o] / QP + Math.sin(yaw) * 1.78 + Math.cos(yaw) * side, z = b.xf[o + 2] / QP + Math.cos(yaw) * 1.78 - Math.sin(yaw) * side;
        this.treads.push({ tick: b.tick, p: [x, b.xf[o + 1] / QP - g.b.dims[0] - g.b.dims[1], z], v: [0, -1, 0], power: 2, slot: s, stone: true }); this.dirty(b.tick, [x, 0, z], 'rut'); continue;
      }
      // reeling from a lost arm it catches itself on the foot of that side, brings it up again and then steps off with the other, see golemLimbs.ts
      const reel = Math.floor(prior + 1e-3) === GOLEM_POSE.torn ? prior % 1 : 0, foot = Math.floor(code + 1e-3) === GOLEM_POSE.torn ? [.13, .79, .95].findIndex(u => reel < u && code % 1 >= u) : -1;
      if (foot >= 0) {
        const yaw = 2 * Math.atan2(b.xf[o + 4], b.xf[o + 6]), side = ((this.wounds.get(g.b.id) ?? []).findLast(w => w.off && w.tick <= b.tick)?.part.endsWith('R') ? -1.2 : 1.2) * (foot === 2 ? -1 : 1), back = foot ? 0 : 1;
        this.treads.push({ tick: b.tick, p: [b.xf[o] / QP + Math.cos(yaw) * side - Math.sin(yaw) * back, b.xf[o + 1] / QP - g.b.dims[0] - g.b.dims[1], b.xf[o + 2] / QP - Math.sin(yaw) * side - Math.cos(yaw) * back], v: [0, -1, 0], power: 1, slot: s, stone: false }); continue;
      }
      g.walked += d; if (Math.floor(g.walked / PACE) === half || was === 0 || Math.floor(b.xf[o + 8] / QS + 1e-3) % 5) continue;
      if (this.treads.findLast(t => t.slot === s && t.tick <= b.tick)?.tick! > b.tick - 30) continue; // it has only just set that foot down, coming out of a deed
      const yaw = 2 * Math.atan2(b.xf[o + 4], b.xf[o + 6]), side = half % 2 ? -1.05 : 1.05, x = b.xf[o] / QP + Math.sin(yaw) * .85 + Math.cos(yaw) * side, z = b.xf[o + 2] / QP + Math.cos(yaw) * .85 - Math.sin(yaw) * side;
      const wet = !!this.water?.some(m => inRect(m, x, z)) || r.scenario.land === 'sea' && offshore(r.scenario.yard, x, z) > 0;
      this.treads.push({ tick: b.tick, p: [x, wet ? waterline(r.scenario) : b.xf[o + 1] / QP - g.b.dims[0] - g.b.dims[1], z], v: [0, -1, 0], power: 1, slot: s, stone: false, water: wet });
      if (!wet) this.dirty(b.tick, [x, 0, z], 'rut');
    }
    // twice a second: ground that enough boots have crossed turns to mud
    if (!r.scenario.village && i % 10 === 0) for (let s = 0; s < b.n; s++) {
      const m = r.bodies[s], o = s * STRIDE; if (m?.kind !== 'unit' || m.died <= b.tick || b.xf[o + 1] > 1.3 * QP || b.xf[o + 1] < 0) continue;
      const x = b.xf[o] / QP, z = b.xf[o + 2] / QP, key = `${Math.round(x / 1.3)},${Math.round(z / 1.3)}`, n = (this.trod.get(key) ?? 0) + 1; this.trod.set(key, n); if (n === 5) this.dirty(b.tick, [x, 0, z], 'mud');
    }
    for (let s = 0; s < a.n; s++) {
      const m = r.bodies[s],
        o = s * STRIDE;
      if (m?.kind === 'unit') this.sunk(m, s, a, b);
      if (!m || m.kind === 'unit' || m.kind === 'bell' || m.died <= c.tick) continue;
      const vy = (b.xf[o + 1] - a.xf[o + 1]) / QP / d1,
        vx = (b.xf[o] - a.xf[o]) / QP / d1,
        vz = (b.xf[o + 2] - a.xf[o + 2]) / QP / d1,
        sp = hypot3(vx, vy, vz);
      if (m.round && m.dims[0] === m.dims[1] && sp > 0.9 && Math.abs(vy) < 0.7 && b.xf[o + 1] / QP < m.dims[0] / 2 + 0.12) {
        const p: V3 = [b.xf[o] / QP, 0.05, b.xf[o + 2] / QP], old = this.rolled.get(s);
        if (!old || hypot2(p[0] - old[0], p[2] - old[2]) > 0.32) {
          this.rolled.set(s, p);
          this.rolls.push({ tick: b.tick, p, v: [vx, vy, vz], power: Math.min(1, sp / 6) * m.dims[0], slot: s, stone: true });
          this.dirty(b.tick, p, 'rut');
        }
      }
      // a log that comes rolling raises the dust along its whole length
      if (m.kind === 'log' && m.dims[1] > 2 && sp > .9 && Math.abs(vy) < .7 && b.xf[o + 1] / QP < m.dims[0] / 2 + .3) {
        const x = b.xf[o] / QP, z = b.xf[o + 2] / QP, old = this.rolled.get(s), [i, j, k, w] = [3, 4, 5, 6].map(n => b.xf[o + n] / QQ), ax = 2 * (i * j - w * k), az = 2 * (j * k + w * i);
        if (ax * ax + az * az > .9 && (!old || hypot2(x - old[0], z - old[2]) > .5)) { this.rolled.set(s, [x, 0, z]); for (const n of [-.4, -.13, .13, .4]) this.rolls.push({ tick: b.tick, p: [x + ax * n * m.dims[1], .05, z + az * n * m.dims[1]], v: [vx, vy, vz], power: .08, slot: s, stone: false }); }
      }
      if (sp < 2.2) continue;
      // First fast crossing of the surface, even when water slows the
      // stone gradually. A submerged impact must not kick up dry dust.
      const level = waterline(r.scenario), surface = (level + (m.kind === 'boulder' ? m.dims[0] : 0)) * QP;
      if ((this.water?.length || r.scenario.land === 'sea') && b.xf[o + 1] <= surface) {
        const x = b.xf[o] / QP, z = b.xf[o + 2] / QP;
        if (this.water?.some(rect => inRect(rect, x, z)) ||
            (r.scenario.land === 'sea' && offshore(r.scenario.yard, x, z) > 0)) {
          if (vy < -1 && a.xf[o + 1] > surface) {
            this.thumps.push({ tick: b.tick, p: [x, level, z], v: [vx, vy, vz],
              power: Math.min(1.25, .35 - vy * .12), slot: s, stone: false, water: true });
          }
          continue;
        }
      }
      if (m.parent?.startsWith('siegeGiant') && b.tick < m.born + IN_FIST) continue; // swung about in his hand it hits nothing
      if (m.kind === 'log' && this.clubs.size && (this.clubbed(m.id, c.tick)?.club === 'takes' || this.clubbed(m.id, a.tick)?.club === 'takes')) continue; // from the ground to his hands in no time, or carried about
      const jump = hypot3((c.xf[o] - b.xf[o]) / QP / d2 - vx, (c.xf[o + 1] - b.xf[o + 1]) / QP / d2 - vy, (c.xf[o + 2] - b.xf[o + 2]) / QP / d2 - vz),
        heavy = m.kind === 'boulder';
      // a crater where it comes down, and none where somebody sends it off or stops it in the air
      const after = Math.hypot(c.xf[o] - b.xf[o], c.xf[o + 1] - b.xf[o + 1], c.xf[o + 2] - b.xf[o + 2]) / QP / d2, lands = after < sp && b.xf[o + 1] / QP - m.dims[0] < .35 + Math.max(0, -vy) * d2;
      if (heavy && jump > 3.5 && lands) this.dirty(b.tick, [b.xf[o] / QP, b.xf[o + 1] / QP, b.xf[o + 2] / QP], 'dent', Math.min(1.1, .22 + m.dims[0] * .85 + jump * .017));
      if (jump > (heavy ? 3.5 : 2.4)) this.thumps.push({ tick: b.tick, p: [b.xf[o] / QP, b.xf[o + 1] / QP, b.xf[o + 2] / QP], v: [vx, vy, vz], power: Math.min(heavy ? 3 : 1.1, jump * (heavy ? 0.2 : 0.16)), slot: s, stone: heavy || m.kind === 'stone' || m.kind === 'wedge' });
    }
  }
  private drowned = new Set<string>();
  /** Someone already dead who rolls or slides into the moat. Whoever falls in alive has a splash of the battle's own. */
  private sunk(m: BodyMeta, s: number, a: Frame, b: Frame) {
    const down = this.down.get(m.id), o = s * STRIDE, low = ({ xf }: Frame) => xf[o + 1] / QP - m.dims[0] - m.dims[1] * Math.abs(1 - 2 * ((xf[o + 3] / QQ) ** 2 + (xf[o + 5] / QQ) ** 2)); if (down === undefined || down > a.tick - 6 || low(b) > waterline(this.r.scenario) || this.drowned.has(m.id)) return;
    const x = b.xf[o] / QP, z = b.xf[o + 2] / QP; if (!this.water?.some(rect => inRect(rect, x, z))) return; this.drowned.add(m.id);
    if (!this.r.events.some(e => e.type === 'splash' && e.id === m.id)) this.thumps.push({ tick: b.tick, p: [x, waterline(this.r.scenario), z], v: [0, -1, 0], power: 1.1, slot: s, stone: false, water: true });
  }
  golemsAt(tick: number) { return this.golems.map(g => g.b).filter(b => tick >= b.born && tick < b.died + 2 * HZ); }
  /** How far an engine standing at x, z and facing yaw has turned toward its target, in radians. */
  turn(id: string, tick: number, x: number, z: number, yaw: number): number {
    // Use the actual crew motion, including pauses and reversals. Older recordings use aim notes.
    const slot = this.slot.get(id), body = slot === undefined ? undefined : this.r.bodies[slot];
    if (slot !== undefined && body?.kind === 'engine') {
      const fi = frameAt(this.r, tick), a = this.r.frames[fi], b = this.r.frames[fi + 1];
      const start = a?.traverse?.[slot], end = b?.traverse?.[slot];
      if (start !== undefined || end !== undefined) {
        const from = start ?? 0;
        return end === undefined || b.tick <= a.tick ? from : from + (end - from) * (tick - a.tick) / (b.tick - a.tick);
      }
    }
    const l = this.aims.get(id); if (!l) return 0; let i = l.length - 1; while (i >= 0 && l[i].tick > tick) i--; if (i < 0) return 0;
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), to = (n?: AimNote) => (n ? wrap(Math.atan2(n.target[0] - x, n.target[2] - z) - yaw) : 0), a = to(l[i - 1]), k = Math.min(1, (tick - l[i].tick) / 45);
    return a + wrap(to(l[i]) - a) * k * k * (3 - 2 * k);
  }
  /** How far up an engine that shoots flat points, in radians. Known mounts hold their pitch through winding and release. */
  tilt(id: string, tick: number): number {
    const l = this.aims.get(id); if (!l) return 0; let i = l.length - 1; while (i >= 0 && l[i].tick > tick) i--; if (i < 0) return 0;
    const ease = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
    // Finish tipping before the winch starts, then hold even if the crew is delayed.
    const slot = this.slot.get(id), body = slot === undefined ? undefined : this.r.bodies[slot];
    const locked = body?.type === 'ballista' || body?.type === 'volley';
    const up = (n?: AimNote) => (n ? Math.max(-.6, Math.min(.6, Math.atan2(n.target[1] - n.from[1] + 4.9 * n.flight ** 2, hypot2(n.target[0] - n.from[0], n.target[2] - n.from[2])))) * (locked ? 1 : 1 - ease((tick - n.fireAt - 60) / 60)) : 0);
    const a = up(l[i - 1]); return a + (up(l[i]) - a) * ease((tick - l[i].tick) / (locked ? 30 : 45));
  }
  private lit = new Map<string, [number, [number, number, number]]>();
  /** Where on an engine its latest fire began, in the engine's own frame. */
  source(id: string, tick: number): [number, number, number] | null {
    const l = this.fires.get(id), f = l?.findLast(x => x[0] <= tick); if (!f) return null; const old = this.lit.get(id); if (old?.[0] === f[0]) return old[1];
    const e = this.r.events.find(x => x.type === 'ignite' && x.id === id && x.tick === f[0]), slot = this.slot.get(id), k = this.r.frames[frameAt(this.r, f[0])]; if (!e || slot === undefined || !k || slot >= k.n) return null;
    const o = slot * STRIDE, x = -k.xf[o + 3] / QQ, y = -k.xf[o + 4] / QQ, z = -k.xf[o + 5] / QQ, w = k.xf[o + 6] / QQ, d = [0, 1, 2].map(i => e.pos[i] - k.xf[o + i] / QP);
    const a = 2 * (y * d[2] - z * d[1]), b = 2 * (z * d[0] - x * d[2]), c = 2 * (x * d[1] - y * d[0]), at: [number, number, number] = [d[0] + w * a + y * c - z * b, d[1] + w * b + z * a - x * c, d[2] + w * c + x * b - y * a];
    this.lit.set(id, [f[0], at]); return at;
  }
  /** Scorch 0..1 left on a piece by its fires up to now. */
  scorch(id: string, tick: number) {
    const f = this.fires.get(rootId(id));
    let s = 0;
    if (f) for (const [a, b] of f) if (tick > a) s += (Math.min(tick, b) - a) / (HZ * 12);
    return Math.min(1, s);
  }
  note(id: string, tick: number, withRoute = false): AgentNote | null {
    const l = this.notes.get(id);
    if (l) for (let i = l.length - 1; i >= 0; i--) if (l[i].tick <= tick && (!withRoute || l[i].route)) return l[i];
    return null;
  }
}
const LOUD = new Set<EvType>(['chip', 'strain', 'smoulder', 'ruin', 'split', 'fracture', 'release', 'chop', 'splash', 'burnt', 'doused', 'wrecked', 'part', 'trap', 'down', 'ignite', 'repair', 'docked', 'fired', 'slam', 'bellow', 'blast', 'mine', 'heave', 'halt', 'swerve', 'settle']);
/** Half a golem's stride in metres, see STRIDE_M in view/golem.ts. */
const PACE = 2.24 * 1.65 / 2;
const indexes = new WeakMap<Recording, Index>();
export const indexOf = (r: Recording) => {
  let i = indexes.get(r);
  if (!i) indexes.set(r, (i = new Index(r)));
  return i.update();
};
// A camera can fly through a breach once the wall has fallen, including
// when scrubbing backwards. Rebuild only when crossing a masonry event.
const surfaces = new WeakMap<Recording, { count: number; boxes: Box[] }>();
export function terrainAt(r: Recording, tick: number): Box[] {
  const s = r.scenario;
  if (!s.fixed) return s.terrain;
  const events = indexOf(r).masonry, count = since(events, Math.floor(tick) + 1);
  const cached = surfaces.get(r);
  if (cached?.count === count) return cached.boxes;
  const states = new Map<number, NonNullable<SimEvent['masonry']>>();
  for (let i = 0; i < count; i++) {
    const m = events[i].masonry!;
    states.set(m.index, m);
  }
  const boxes = s.terrain.filter(permanent).concat(bays(s).flatMap(b => {
    const m = states.get(b.index);
    if (!m?.loose?.length) return remaining(b, m?.height ?? b.crown);
    const loose = new Set(m.loose);
    return stones(b).filter(o => !loose.has(o.key)).map(stoneBox);
  }));
  surfaces.set(r, { count, boxes });
  return boxes;
}
/** First entry at or after a tick in a list sorted by tick. */
export function since(list: { tick: number }[], tick: number) {
  let lo = 0,
    hi = list.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (list[m].tick < tick) lo = m + 1;
    else hi = m;
  }
  return lo;
}
export const noteAt = (r: Recording, id: string, tick: number, withRoute = false) => indexOf(r).note(id, tick, withRoute);
const FAIL: EvType[] = ['split', 'fracture', 'release', 'bell-detached', 'shift'];
export const isFailure = (e: SimEvent) => FAIL.includes(e.type) && !onPurpose(e);
/** Breaks in the castle. An enemy engine falling apart is good news, not a failure. */
const ours = (r: Recording) => { const raid = new Set(r.bodies.filter((b) => b?.side === 'raid').map((b) => b.id)); return (e: SimEvent) => isFailure(e) && !isWreck(e.id) && !raid.has(rootId(e.id)) && !raid.has(e.id); };
export const firstFailure = (r: Recording) => { const f = r.events.filter(ours(r)); return f.find((e) => e.type !== 'shift') ?? f[0] ?? null; };
export const firstMove = (r: Recording, but?: (e: SimEvent) => boolean) => { const mine = ours(r); return r.events.find((e) => e.type === 'shift' && mine(e) && !but?.(e)) ?? null; };
export function capLeader(r: Recording, tick: number, east?: boolean): { id: string; p: number } | null {
  const f = r.frames[frameAt(r, tick)];
  if (!f) return null;
  let best: { id: string; p: number } | null = null;
  for (const b of r.bodies)
    if (b?.kind === 'unit' && b.side === 'raid' && b.slot < f.n && alive(b, tick)) {
      const p = f.xf[b.slot * STRIDE + 7] / QS;
      if (east!==undefined && r.scenario.watchBell && (f.xf[b.slot*STRIDE]/QP>0)!==east) continue;
      if (p > 0.001 && (!best || p > best.p)) best = { id: b.id, p };
    }
  return best;
}
const roots = new Map<string, string>();
/** The original piece an id belongs to: post-6ab came from post-6. Asked for every piece and person of every picture, so each is worked out once. */
export function rootId(id: string) {
  let root = roots.get(id); if (root !== undefined) return root;
  if (roots.size > 5e4) roots.clear();
  roots.set(id, root = /^(frame-)?[a-z]+(-[a-z]+)?-\d+/.exec(id)?.[0] ?? id); return root;
}

/** What one engine, trap or person did to others up to a tick. Stones and bolts count for whoever threw them. */
export interface Deeds { shots: number; downed: string[]; hurt: string[]; wrecked: string[]; parts: { id: string; what: string }[]; damaged: string[]; broke: string[]; lit: string[]; own: string[] }
export function deeds(r: Pick<Recording, 'events' | 'bodies' | 'shots' | 'before'>, id: string, tick: number): Deeds {
  const by = new Map(r.bodies.filter((b) => b).map((b) => [b.id, b])), actor = by.get(id), side = actor?.side ?? 'home';
  const mine = new Set([id, ...r.bodies.filter((b) => b && b.parent === id && (b.kind === 'boulder' || b.kind === 'bolt')).map((b) => b.id)]);
  const o = r.before?.[id], set = (k: 'downed' | 'hurt' | 'wrecked' | 'damaged' | 'broke' | 'lit' | 'own') => new Set(o?.[k]), downed = set('downed'), hurt = set('hurt'), wrecked = set('wrecked'), damaged = set('damaged'), broke = set('broke'), lit = set('lit'), own = set('own'), parts = [...(o?.parts ?? [])];
  let shots = (o?.shots ?? 0) + new Set(r.shots.filter((s) => s.by === id && s.born <= tick).map((s) => s.id)).size;
  for (const e of r.events) {
    if (e.tick > tick) break;
    if (e.id === id && (e.type === 'fired' || (e.type === 'impact' && e.other && mine.has(e.other)))) shots++;
    if (!e.other || !mine.has(e.other) || mine.has(e.id)) continue;
    const b = by.get(e.id), person = b?.kind === 'unit', engine = b?.kind === 'engine', foe = !!actor?.animal || !!b?.animal || (b?.side ?? 'home') !== side;
    if (person && (e.type === 'down' || e.type === 'hurt' || e.type === 'fall')) (foe ? (e.type === 'down' ? downed : hurt) : own).add(e.id);
    else if (engine && !foe) own.add(e.id);
    else if (e.type === 'wrecked') wrecked.add(e.id);
    else if (e.type === 'part') parts.push({ id: e.id, what: e.observed.split(' lost ')[1] });
    else if (e.type === 'hurt' && engine) damaged.add(e.id);
    else if (e.type === 'split' || e.type === 'fracture') broke.add(rootId(e.id));
    else if (e.type === 'ignite') lit.add(e.id);
  }
  for (const x of downed) hurt.delete(x);
  for (const x of wrecked) damaged.delete(x);
  for (const x of parts) damaged.delete(x.id);
  return { shots, downed: [...downed], hurt: [...hurt], wrecked: [...wrecked], parts, damaged: [...damaged], broke: [...broke], lit: [...lit], own: [...own] };
}

/** Everyone's deeds so far, to carry into the next stretch of a Long Siege. */
export const tally = (r: Recording) => Object.fromEntries(r.bodies.filter((b) => b && !b.parent && b.side !== 'raid' && b.died === Infinity && b.type).map((b) => [b.id, deeds(r, b.id, Infinity)] as const).filter(([, d]) => d.shots || Object.values(d).some((x) => Array.isArray(x) && x.length)));

export const better = (a: Recording, b: Recording | null) =>
  !!a.result?.won &&
  (!b ||
    a.result.stars > (b.result?.stars ?? 0) ||
    (a.result.stars === b.result?.stars && cost(a.blueprint) < cost(b.blueprint)));
/** Everything the selection is or touched: itself, its parts, and whatever an event names beside it. */
export function touched(r: Recording, sel: string): Set<string> {
  const root = rootId(sel),
    out = new Set<string>([root]);
  for (const e of r.events) {
    const ids = [e.id, e.other, ...e.contacts].filter((x): x is string => !!x).map(rootId);
    if (ids.includes(root)) for (const i of ids) out.add(i);
  }
  for (const b of r.bodies) if (b && b.parent && rootId(b.parent) === root) out.add(rootId(b.id));
  return out;
}

const upTo = <T extends { tick: number }>(l: T[] | undefined, tick: number) => l?.filter(x => x.tick <= tick) ?? [];
export const woundsAt = (r: Recording, id: string, tick: number) => upTo(indexOf(r).wounds.get(id), tick);
/** 1 is calm, 0 is about to run. */
export const moodAt = (r: Recording, id: string, tick: number) => upTo(indexOf(r).moods.get(id), tick).at(-1)?.v ?? 1;
/** Wind left, 1 for fresh. Null for whoever does not tire from fighting, and in recordings from before anybody did. */
export function windAt(r: Recording, b: BodyMeta, tick: number): number | null {
  if (!r.winds || r.scenario.tiring === 0 || b.kind !== 'unit') return null;
  const l = indexOf(r).winds.get(b.id) ?? []; if (!l.length && !tires(b)) return null; // a bowman shows it once he has run
  let i = l.length - 1; while (i >= 0 && l[i].tick > tick) i--;
  return l[i]?.v ?? 1;
}
/** What has frightened them most, if the recording knows. */
export const fearAt = (r: Recording, id: string, tick: number) => upTo(indexOf(r).moods.get(id), tick).at(-1)?.why;
/** Share of health left. */
/** A long siege can start a fresh recording with an already empty rack. */
export function logsSpent(r: Recording, slot: number, tick: number) {
  const frame = r.frames[frameAt(r, tick)];
  return !!frame && slot < frame.n && frame.xf[slot * STRIDE + 8] >= QS;
}
export const hpAt = (r: Recording, slot: number, tick: number) => { const f = r.frames[frameAt(r, tick)]; return f && slot < f.n ? (f.xf[slot * STRIDE + 9] % LOST) / QS : 1; };

/** Body-space lean from two short spans of recorded travel. No dependence on render FPS or seek direction. */
export function momentum(r: Recording, slot: number, fi: number, out: Float32Array) {
  out.fill(0);
  const a = r.frames[fi-4], b = r.frames[fi-2], c = r.frames[fi], o = slot * STRIDE;
  if (!a || !b || !c || a.n <= slot || a.tick >= b.tick || b.tick >= c.tick) return;
  const v0 = HZ / (QP * (b.tick-a.tick)), v1 = HZ / (QP * (c.tick-b.tick));
  const vx = (c.xf[o]-b.xf[o])*v1, vz = (c.xf[o+2]-b.xf[o+2])*v1;
  const x = vx-(b.xf[o]-a.xf[o])*v0, z = vz-(b.xf[o+2]-a.xf[o+2])*v0;
  if (hypot2(vx,vz) > 9 || hypot2(x,z) > 10) return;
  const y = c.xf[o+4]/QQ, sin = 2*y*c.xf[o+6]/QQ, cos = 1-2*y*y;
  out[0] = Math.max(-0.18,Math.min(0.24,(vx*sin+vz*cos)*0.042 + (x*sin+z*cos)*0.076));
  out[1] = Math.max(-0.2,Math.min(0.2,(z*sin-x*cos)*0.11));
  out[2] = Math.min(0.095, Math.max(0, (a.xf[o+1]-b.xf[o+1])*v0 + (c.xf[o+1]-b.xf[o+1])*v1)*0.032);
}
/** When a club starts to be heard, given its wind-up in exchanges: 14 ticks before it lands. Not at all if whoever swings it goes down first. */
export function clubAt(r: Recording, i: number) {
  const x = indexOf(r), w = x.exchanges[i]; let at = w.tick + 43;
  for (let j = i + 1; j < x.exchanges.length && x.exchanges[j].tick < w.tick + 90; j++) if (x.exchanges[j].from === w.from) { if (x.exchanges[j].result !== 'windup') at = x.exchanges[j].tick - 14; break; }
  return x.down.get(r.bodies[w.from]?.id)! <= at ? -1 : at;
}
const struckFrom = new Float32Array(POSE);
/** The way a blow drove what it broke: a unit vector along the ground, or nothing for what fell or burned by itself. */
export function blowWay<V extends { x: number; y: number; z: number }>(r: Recording, idx: Index, e: SimEvent, to: V): V {
  to.x = to.y = to.z = 0;
  const slot = e.other === undefined || /^(Burn|Fell|Crushed|Broke)/.test(e.inferred ?? '') ? undefined : idx.slot.get(e.other);
  if (slot === undefined || !pose(r, slot, e.tick, frameAt(r, e.tick), struckFrom)) return to;
  const x = e.pos[0] - struckFrom[0], z = e.pos[2] - struckFrom[2], d = hypot2(x, z); if (d > .1) { to.x = x / d; to.z = z / d; } return to;
}
