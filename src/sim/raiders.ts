// What raiders decide to do. See "Raider thinking" in DESIGN.md.
// War holds what the whole band knows: where the bell can be reached from, who can see what, where stones will land, and the breach they agreed on.
import { hitStone, resistance, stoneSection, wallStone } from './stoneBreach.ts';
import { MOVE, SWING } from './engine-roll.ts';
import { haul, pullPlan, ramWear, section } from './timberBreach.ts';
import { WRECK } from './infernalStats.ts';
import { ROCK } from './craft.ts';
import { findPassages, tryCrawl, type Passage } from './crawling.ts';
import { told } from './chase.ts';
import { strike, raiderStrike } from './melee.ts';
import { isBlade, isBow, isPlated, label, rolls, surfaceAt, type V3 } from './model.ts';
import { clamp, arr, hash, rot, v } from './math.ts';
import { railPose } from './railCrossing.ts';
import { shelter, shows } from './cover.ts';
import { CELL, LEVELS, type NavLink } from './nav.ts';
import { ANIM, HZ, SETTLE, tickOf, type AgentState } from './tune.ts';
import { isPiece, isRigid, isWooden, type Body, type Simulation } from './sim.ts';
import { able, type Person, type Units } from './units.ts';
import type { Engine, Lane } from './engines.ts';
import { pounce, sweep } from './fantasy.ts';
import { fist } from './limbs.ts';
import { SIGHT, aimError } from './ranges.ts';
import { armed, clubImpact, CLUBS, CUT, HEAVES, HEW, POUND, reach, SMASH, upright, uproots } from './clubs.ts';
import { brawny, hulk, isMount } from './roster.ts';
import { airborne } from './air.ts';
import { large } from './morale.ts';
import { mounted } from './saddle.ts';
import { irregular, sap, unseen } from './irregulars.ts';
import { covers, pikeBrain } from './pikes.ts';
import { loosed, reload, SPAN } from './spanning.ts';
import { zombearBrain } from './zombear.ts';
import { awaken, clear, golemBrain, lies, SKIRT } from './golem.ts';
import { dornakBrain, ride } from './dornak.ts';
import { ridden } from './neck.ts';
import { tossing } from './fuse.ts';
import { recoverRams, answerRamCall } from './ramCrew.ts';
import { gallery, takesOver } from './bastion.ts';
import { HOT } from './fire.ts';
import { GOODS } from './village.ts';
import { halfOf, SPIKE } from './spikes.ts';
import { Clearing } from './clearing.ts';
import { Widening } from './widening.ts';
import { Filling } from './filling.ts';
import { overMoat } from './moatLeap.ts';

/** A walking cell is worth about this many seconds. Turns times into path costs and back. */
export const PACE = CELL / 2.2;
const WALL_GAP = 3.3, TILE = 1, RANGE = 25, /** square metres a raider wants between two walls */ EACH = 0.8, KEEP = 2.5, SHY = 3.5;
export type PlanKind = 'open' | 'chop' | 'clear' | 'fill' | 'ladder' | 'engine' | 'none';
/** The breach everyone works towards. x, z is the raiders' side of it. */
export interface Plan { kind: PlanKind; x: number; z: number; id: string | null; eta: number; why: string }
interface Stone { id: string; /** where it lands, and where it first comes down to head height */ x: number; z: number; x0: number; z0: number; eta: number; dx: number; dz: number; /** rolling, or thrown by the raiders themselves, whose crew calls out */ roll: boolean; own: boolean; /** what share of them see it coming at all */ seen: number }
interface Place { c: number; x: number; z: number; s: number; seen: number }
type Seen = { l: Lane; at: number };

/** Seconds of axe work left in a piece. */
/** Those with something to break timber with. Everyone else on foot only hacks at low spiked things in the way, and takes longer. */
const HEAVY = new Set<string>(['hellsmith', 'pitLord', 'infernalGolem']);
const cutsStone = (u: Person) => hulk(u.type) || HEAVY.has(u.type);
const BREAKS = new Set<string>([...HEAVY, 'imp', 'chainFiend', 'mason', 'axeman', 'sapper', 'orc', 'troll', 'siegeGiant', 'torch']), HACK = .5;
/** A tower's crew brings bars and hammers over the first wall with them, and works on the next one with those: slower than an axe on timber, and slower still on stone. */
const tools = (u: Person) => u.type === 'crew' && !!u.mem.tools;
/** What one of them does to a stone with a blow, where a troll does 1.65. */
const PICK = .9;
const hacks = (u: Person) => !tools(u) && !BREAKS.has(u.type) && u.size < 2 && !u.b.animal && !u.mem.ride && !isBow(u.type) && !isMount(u.type) && u.type !== 'warg' && u.type !== 'zombie' && u.type !== 'batSwarm' && u.type !== 'captain';
/** Seconds without any way in before they step over spikes. */
const DARE = 12;
// Logs store radius in dims[0]. Keep the standard 40 cm post at six units
// of work and scale by the area of the cut for both pathfinding and strikes.
export function chopTime(b: Body, wear = b.wear) {
  const work = b.kind === 'log' ? 6 * section(b) : wallStone(b) ? 6 * stoneSection(b)
    : b.kind === 'building' ? (b.dims[1] < 1 ? 9 : 15)
    : isRigid(b) ? 10 : b.kind === 'board' ? 4 * section(b) : b.dims[0] < 0.18 ? 5 : 6;
  return work * (1 - wear);
}

// Timber and masonry respond differently to a fist, a heavy club and a hammer.
export function breachForce(u: Person, b: Body) {
  const bare = fist(u) || (u.type === 'siegeGiant' && !armed(u));
  const scale = bare ? .5 : 1;
  if (tools(u)) return wallStone(b) ? PICK : .6;
  if (!BREAKS.has(u.type)) return .9 * HACK * scale;
  if (!cutsStone(u)) return (u.type === 'imp' ? .55 : .9) * scale;
  if (wallStone(b)) {
    if (u.type === 'siegeGiant') return 2.7 * scale;
    if (u.type === 'infernalGolem') return 2.35;
    if (u.type === 'hellsmith') return 2.1;
    if (u.type === 'pitLord') return 1.9;
  }
  if (b.kind === 'stone' || b.kind === 'wedge') return 1.65 * scale;
  return (u.type === 'siegeGiant' ? 6.6 : WRECK[u.type] ?? 3.8) * scale;
}

/** Whoever fells timber with an axe takes the long stroke of a woodcutter, and each blow goes as much deeper as it takes longer. */
const fells = (u: Person, b: Body) => (u.type === 'axeman' || u.type === 'orc') && !fist(u) && isWooden(b);
const chopTicks = (u: Person) => u.type === 'siegeGiant' ? armed(u) ? SMASH : POUND : cutsStone(u) ? 92 : 54;

// Compare the quickest hand breach (including pulling lashings) to walking
// back, rolling the ram into contact and swinging with the available crew.
export function quickerByRam(S: Simulation, u: Person, b: Body, target: Body, walk: number, roll: number, rate: number) {
  const force = breachForce(u, b) * S.T.chopRate;
  const cuts = wallStone(b) ? resistance(S, b, force / 6).work * 6 : chopTime(b);
  const blows = opening(S, u, b)?.blows ?? Math.ceil(cuts / force);
  const byHand = blows * chopTicks(u) / HZ;
  const impact = wallStone(target) ? .14 : isRigid(target) ? .145 / S.T.woodStrength : ramWear(target) / S.T.woodStrength;
  const left = wallStone(target) ? resistance(S, target, impact * rate).work : 1 - target.wear;
  const swings = Math.ceil(left / (impact * rate));
  return walk / 1.6 + (roll / MOVE.ram.speed + swings * SWING) / rate < byHand;
}

function opening(S: Simulation, u: Person, b: Body) {
  const hits = Math.ceil(chopTime(b) / (breachForce(u, b) * S.T.chopRate) - 1e-12);
  return pullPlan(S, u, b, hits, fist(u));
}

export class War {
  sim: Simulation; us: Units; plan: Plan = { kind: 'open', x: 0, z: 0, id: null, eta: 0, why: '' };
  /** Cells the bell can be reached from, per body size. */
  open: Uint8Array[];
  passages: Passage[][] = [[], []];
  /** Connected ground, numbered. 0 is blocked. */
  comp: Int32Array; wall: Float32Array;
  /** One bit per home archer for every tile of the yard. */
  sight: Uint32Array; eyes: Person[] = []; stones: Stone[] = []; /** Flames, looked up a few times a second. */ private flames: { p: V3; r: number; heat: number }[] = []; /** Where stones came down lately. More may follow. */ private hits = new Map<string, { x: number; z: number; at: number }>();
  private tile: Int32Array; private tw: number; private td: number; private cursor = 0; private lanes = new Map<string, Seen>(); private stumped = -1; private seenNav = -1; private seenLinks = ''; private planAt = -999; private places = new Map<number, { at: number; list: Place[] }>();
  /** Cells in each piece of connected ground, and the raiders on it this tick. */ private size: number[] = []; private held = new Map<number, number>(); private tick = -1;
  home = 1; private said = -9999; private saidKind = ''; private probed = 0; private crowd = 0; private hot: Float32Array; clearing: Clearing; widening: Widening; filling: Filling;
  /** Places this raid refuses to go back to. */ graves: { x: number; z: number }[] = []; private refused = -1; private barred = false;
  constructor(sim: Simulation, us: Units) {
    const n = sim.nav; this.sim = sim; this.us = us; if (sim.s.refused?.length) { this.graves = sim.s.refused; this.refused = 0; } this.clearing = new Clearing(us, this); this.widening = new Widening(us, this); this.filling = new Filling(us, this); this.open = [0, 1, 2, 3].map(() => new Uint8Array(n.n * LEVELS)); this.comp = new Int32Array(n.n * LEVELS); this.wall = new Float32Array(n.n); this.hot = new Float32Array(n.n);
    this.tw = Math.ceil((n.w * CELL) / TILE); this.td = Math.ceil((n.d * CELL) / TILE); this.sight = new Uint32Array(this.tw * this.td); this.tile = new Int32Array(n.n);
    for (let c = 0; c < n.n; c++) this.tile[c] = Math.floor((((c / n.w) | 0) * CELL) / TILE) * this.tw + Math.floor(((c % n.w) * CELL) / TILE);
  }
  before() {
    const S = this.sim, t = S.tick, links = S.nav.links.map(l => l.id).join(); this.clearing.before(); this.widening.before(); this.filling.before(); if (S.s.feint && t === tickOf(S.s.feint.t)) this.feint(S.s.feint.side);
    if (S.navChangedAt !== this.seenNav || links !== this.seenLinks) { const fresh = this.seenNav < 0; this.seenNav = S.navChangedAt; this.seenLinks = links; this.survey(); if (!fresh) this.planAt = Math.min(this.planAt, t - (this.captain() ? 160 : 130)); }
    if (t % 6 === 0) for (const l of S.nav.links) l.queue = this.us.list.filter(u => u.side === 'raid' && able(u) && !u.climb && queuedFor(u) === l.id).length;
    if (t % 4 === 0) this.watchStones(); this.look(40); if (t % 15 === 1) this.fear(); if (t % 20 === 7) this.steady();
    const crowd = this.us.list.length; if (crowd !== this.crowd) { this.crowd = crowd; this.planAt = Math.min(this.planAt, t - 170); }
    if (t - this.planAt > 180) { this.planAt = t; this.relent(); this.replan(); }
    if (S.nav.heedless && t % 60 === 0 && !this.us.list.some(u => u.side === 'raid' && able(u) && u.state !== 'retreat')) { S.nav.heedless = false; S.later(() => S.refresh()); } // the next lot looks for a way of its own
    if (t % 24 === 7) recoverRams(this.us);
    for (const u of this.us.list) if (u.engine && able(u)) this.man(u);
  }
  captain() { return this.us.list.find(u => u.side === 'raid' && u.type === 'captain' && able(u) && u.state !== 'retreat' && u.state !== 'hesitate' && u.state !== 'regroup'); }

  // ---- what they know ----
  // ---- places they will not go back to ----
  /** Closes the ways in where earlier raids died, for these raiders only. Out in the open they give the place a wide berth instead. */
  refuse(graves: { x: number; z: number }[]) {
    if (!graves.length && !this.graves.length && !this.sim.nav.shun) return;
    this.graves = graves; this.barred = false; this.refused = graves.length ? this.sim.tick : -1; this.sim.nav.shun = null; this.seenNav = -1; this.planAt = -999;
  }
  private bar() {
    const S = this.sim, n = S.nav, B = S.s.bell, e = S.s.entry, shut = new Uint8Array(n.n); let any = false; this.barred = true;
    for (const g of this.graves) {
      const to = n.path(g.x, g.z, B[0], B[2], 1.05, 1, 0, { fear: 0, links: false }), from = n.path((e.x0 + e.x1) / 2, (e.z0 + e.z1) / 2, g.x, g.z, .5, 1, 0, { fear: 0, links: false }); if (!to.ok) continue;
      for (const c of n.narrows([...from.cells, ...to.cells], g.x, g.z, 6, 5) ?? []) { shut[c] = 1; any = true; }
    }
    if (any) n.shun = shut;
  }
  /** The real attack begins: it leaves every narrow way in on the side of the first one alone. */
  feint(side: 'left' | 'right') {
    const S = this.sim, n = S.nav, B = S.s.bell, e = S.s.entry, s = side === 'left' ? -1 : 1, shut = new Uint8Array(n.n); let any = false;
    this.refuse([]);
    for (let k = 0; k < 4; k++) {
      n.shun = any ? shut : null; const r = n.path((e.x0 + e.x1) / 2 + s * (e.x1 - e.x0) / 4, (e.z0 + e.z1) / 2, B[0], B[2], 1.05, 1, 0, { fear: 0, links: false, shun: true }); if (!r.ok) break;
      const way = n.narrows(r.cells.filter(c => (n.x(c) - B[0]) * s > 2.5 && n.z(c) > B[2] + 3), B[0], B[2], 99, 5); if (!way) break; for (const c of way) shut[c] = 1; any = true;
    }
    n.shun = any ? shut : null; this.seenNav = -1; this.planAt = -999; if (any) this.refused = S.tick;
    S.emit('muster', 'bell', `The first attack was a feint. The rest are coming on your ${side === 'left' ? 'right' : 'left'}`, [B[0] - s * 7, 0, e.z0], { inferred: 'They hope your people have run to the other side' });
  }
  /** Nobody can open another way, or it takes too long: better the old way than none. */
  private relent() {
    const S = this.sim; if (this.refused < 0 || !S.nav.shun) return; const walk = Math.max(0, S.s.entry.z0 - S.s.build.z1 - 5.5) / S.T.raiderSpeed, t = S.tick - this.refused - walk * HZ, out = this.us.list.filter(u => u.side === 'raid' && able(u) && u.size < 3 && u.state !== 'retreat');
    if (t < (this.plan.kind === 'none' ? 20 : 60) * HZ || !out.length || out.some(u => this.reach(u))) return;
    const u = this.captain() ?? out[0]; this.refuse([]); this.survey(); for (const o of out) o.plannedAt = -1;
    S.emit('muster', u.id, 'Raiders find no other way and take the one they feared', [u.x, 0, u.z], { inferred: 'Too many of them died there before' });
  }
  /** After the world changed: who can reach what. */
  private survey() {
    const n = this.sim.nav, B = this.sim.s.bell; if (this.graves.length && !this.barred) this.bar(); n.open = this.open; n.bell = [B[0], B[2]]; if (n.great) n.steps ??= [0, 1, 2, 3].map(() => new Uint16Array(n.n * LEVELS)); n.flood(this.open[0], B[0], B[2], 1.05, 0, false, n.steps?.[0]); n.flood(this.open[1], B[0], B[2], 1.05, 1, false, n.steps?.[1]); if (n.giants) n.flood(this.open[2], B[0], B[2], 1.05, 2, false, n.steps?.[2]); if (n.colossi) n.flood(this.open[3], B[0], B[2], 1.6, 3, false, n.steps?.[3]); n.wallDistance(this.wall);
    this.passages = n.gaps.map((_, k) => findPassages(n, k, this.open[k]));
    // connected ground for the larger body size
    n.regions(this.comp, 1); this.size.length = 0; for (const c of this.comp) this.size[c] = (this.size[c] ?? 0) + 1;
    this.home = this.ground(B[0], B[2] + 0.9); this.places.clear();
    if (n.shun) for (let c = 0; c < n.n; c++) if (n.shun[c] && this.comp[c]) this.comp[c] = this.home; // whoever guards the place belongs inside
  }
  /** The number of the connected ground at a point. */
  ground(x: number, z: number, y?: number) { const n = this.sim.nav, c = y === undefined ? n.cell(x, z) : n.node(x, z, y); if (c < 0) return 0; return this.comp[c] || this.comp[n.nearestFree(c, 1)]; }
  /** How many more raiders fit on a piece of connected ground. */
  room(comp: number) {
    if (this.tick !== this.sim.tick) { this.tick = this.sim.tick; this.held.clear(); for (const u of this.us.list) if (u.side === 'raid' && !u.b.gone && u.state !== 'down') { const c = u.climb ? this.comp[u.climb.link.b] : this.at(u); this.held.set(c, (this.held.get(c) ?? 0) + 1); } }
    return (this.size[comp] ?? 0) * CELL * CELL / EACH - (this.held.get(comp) ?? 0);
  }
  /** The connected ground somebody is on. */
  at(u: Person) { const n = this.sim.nav, c = n.stand(u.x, u.z, u.y - u.hh - u.r, +(u.mem.parked ?? 0) > 2), Y = this.sim.s.yard;
    // one of ours behind the yard can go wherever the ground at its edge leads
    if (c < 0 && u.side === 'home' && u.z > Y.z1 - .5) return this.ground(clamp(u.x, Y.x0 + 1, Y.x1 - 1), Y.z1 - .6);
    return c < 0 ? 0 : this.comp[c] || this.comp[n.nearestFree(c, 1)]; }
  reach(u: Person) { const n = this.sim.nav, c = this.us.cell(u), o = this.open[u.size]; return c >= 0 && (!!o[c] || (!!n.blocked[u.size][c] && !!o[n.nearestFree(c, u.size)])); }
  /** How many archers can see this cell. */
  seen(c: number) { let b = this.sight[this.tile[c]], k = 0; while (b) { b &= b - 1; k++; } return k; }
  private look(rays: number) {
    const S = this.sim, n = S.nav; if (S.tick % 30 === 0) { const e = this.us.list.filter(u => u.side === 'home' && isBow(u.type) && able(u)).slice(0, 31); if (e.length !== this.eyes.length || e.some((u, i) => u !== this.eyes[i])) { this.eyes = e; this.sight.fill(0); this.cursor = 0; rays = 400; } }
    const N = this.eyes.length, T = this.tw * this.td; if (!N) return;
    for (let k = 0; k < rays; k++) {
      const at = this.cursor++ % (N * T), e = at % N, i = (at / N) | 0, x = n.yard.x0 + ((i % this.tw) + 0.5) * TILE, z = n.yard.z0 + (Math.floor(i / this.tw) + 0.5) * TILE, from = this.us.eye(this.eyes[e]), bit = 1 << e;
      if (Math.hypot(x - from[0], z - from[2]) < RANGE && S.shots.sees(from, [x, Math.max(0, S.floor(x, z)) + 1.2, z])) this.sight[i] |= bit; else this.sight[i] &= ~bit;
    }
  }
  /** Where stones in the air will come down. */
  private watchStones() {
    const S = this.sim, n = S.nav, g = S.T.gravity; this.stones.length = 0;
    for (const b of S.bodies) {
      if (b.gone || b.kind !== 'boulder') continue; const p = b.rb.translation(), q = b.rb.linvel(), sp = Math.hypot(q.x, q.y, q.z); if (p.y < 0.9 && Math.abs(q.y) < 1 && sp > 2 && sp < 8) { this.stones.push({ id: b.id, x: p.x + q.x * 0.7, z: p.z + q.z * 0.7, x0: p.x, z0: p.z, eta: S.tick + 42, dx: q.x / sp, dz: q.z / sp, roll: true, own: b.side === 'raid' , seen: 1 }); continue; } /* rolling on */ if (sp < 4) continue; this.us.whizz([p.x, p.y, p.z], 2.2, 0.2, b.id);
      let x0 = NaN, z0 = 0; for (let t = 0.1; t < 3; t += 0.1) { const x = p.x + q.x * t, z = p.z + q.z * t, y = p.y + q.y * t - (g * t * t) / 2, c = n.cell(x, z); if (y < 2.3 && x0 !== x0) { x0 = x; z0 = z; } if (y < 0.3 || (c >= 0 && y < n.height[c] + 0.2)) { const h = Math.hypot(q.x, q.z) || 1; this.hits.set(b.id, { x, z, at: S.tick }); this.stones.push({ id: b.id, x, z, x0: x0 === x0 ? x0 : x, z0: x0 === x0 ? z0 : z, eta: S.tick + t * HZ, dx: q.x / h, dz: q.z / h, roll: false, own: b.side === 'raid', seen: b.side !== 'home' ? 1 : b.rb.mass() <= ROCK.mass + .5 || b.parent?.startsWith('mountainMage') ? .35 : 1 }); break; } }
    }
  }
  /** Rebuilds the danger maps. `hot` keeps everything except archers, for choosing where to stand. */
  private fear() {
    const S = this.sim, n = S.nav, D = n.danger, H = n.homeDanger, hot = this.hot, t = S.tick; hot.fill(0); H.fill(0);
    for (const l of S.engines.lanes()) this.lanes.set(l.id, { l, at: t });
    for (const [id, m] of this.lanes) {
      const l = m.l, e = S.engines.find(id); if (t - m.at > 900 || (e && !e.alive)) { this.lanes.delete(id); continue; }
      const soon = l.eta - t < 240 && l.eta > t - 30, cost = soon ? 9 : 5;
      if (l.side === 'raid') { n.splash(hot, l.to[0], l.to[2], Math.max(KEEP, l.r + 0.4), cost); n.streak(hot, l.from[0], l.from[2], l.to[0], l.to[2], l.flat ? 1.1 : 1.3, soon && l.flat ? 4 : 2); /* stones come rolling back along their line */ n.splash(H, l.to[0], l.to[2], Math.max(1.8, l.r), soon ? 8 : 3); }
      else if (soon) n.splash(hot, l.to[0], l.to[2], l.r, 2);
    }
    for (const [id, h] of this.hits) if (t - h.at > 600) this.hits.delete(id); else n.splash(hot, h.x, h.z, 2, t - h.at < 60 ? 5 : 1.5);
    for (const f of (this.flames = S.fire.spots())) { n.splash(hot, f.p[0], f.p[2], f.r + 0.4, 3 + 9 * f.heat); n.splash(H, f.p[0], f.p[2], f.r + 0.4, 3 + 9 * f.heat); }
    for (const g of this.graves) n.splash(hot, g.x, g.z, 3.5, 6);
    if (!n.heedless) for (const b of S.bodies) if (b.spikes && !b.gone) { // room for the points when they pass
      const p = S.pos(b), h = halfOf(b), k = h.indexOf(Math.max(...h)), a = rot(S.rotation(b), [+(k === 0), +(k === 1), +(k === 2)]), L = h[k]; if (p[1] - h[k] * Math.abs(a[1]) > 2) continue;
      n.streak(hot, p[0] - a[0] * L, p[2] - a[2] * L, p[0] + a[0] * L, p[2] + a[2] * L, Math.min(...h.filter((_, i) => i !== k)) + 0.34 + SPIKE.long, 2);
    }
    for (const k of S.traps.known()) n.splash(hot, k.x, k.z, k.r, k.cost);
    for (const b of S.bodies) {
      if (b.gone || b.frame || b.held) continue;
      if (b.type === 'sand' || b.type === 'moat') continue; // soft ground is no danger to anyone
      if (b.kind === 'trap') { const p = b.rb.translation(); n.splash(H, p.x, p.z, Math.max(b.dims[0], b.dims[2]) / 2 + 0.3, 12); continue; }
      if (!b.shifted || !isPiece(b) || b.rb.isSleeping() || this.clearing.has(b)) continue; const p = b.rb.translation(); if (p.y < 0.7) continue;
      const up = rot(S.rotation(b), [0, 1, 0]), tilt = up[0] * b.up0[0] + up[1] * b.up0[1] + up[2] * b.up0[2], q = b.rb.linvel(); if (tilt > 0.985 && Math.hypot(q.x, q.y, q.z) < 0.5) continue;
      for (const m of [hot, H]) n.splash(m, p.x + up[0] * 0.6, p.z + up[2] * 0.6, p.y + 0.9, 6); // it may come down this way
    }
    for (const u of this.us.list) if (u.seat && !u.mem.nook && u.side === 'raid' && !this.us.testudos.has(u)) n.splash(hot, u.x, u.z, 0.45, 3); // walk round people at work
    // nobody lingers in front of their own rolling engines
    for (const e of S.engines.list) if (e.alive && e.side === 'raid' && rolls(e.type)) { const p = S.pos(e.b), f = rot(S.rotation(e.b), [0, 0, 1]), d = e.b.dims; n.streak(hot, p[0], p[2], p[0] + f[0] * (d[2] / 2 + 2.5), p[2] + f[2] * (d[2] / 2 + 2.5), d[0] / 2 + 0.5, 4); if (e.course?.phase === 'back') n.streak(hot, p[0], p[2], p[0] - f[0] * (d[2] / 2 + 2.5), p[2] - f[2] * (d[2] / 2 + 2.5), d[0] / 2 + 0.5, 4); }
    const lut = [0, 0.25, 0.45, 0.6, 0.7]; for (let c = 0; c < n.n; c++) D[c] = hot[c] + (this.eyes.length ? lut[Math.min(4, this.seen(c))] : 0);
    if (this.us.list.some(u => u.type === 'stealthGrappler' && u.side === 'raid')) {
      n.slyDanger.set(D); const line = this.us.list.filter(u => u.side === 'home' && able(u) && u.type !== 'villager' && !isBow(u.type) && !u.b.animal);
      for (const u of line) if (line.some(o => o !== u && Math.hypot(o.x - u.x, o.z - u.z) < 2.5)) n.splash(n.slyDanger, u.x, u.z, u.type === 'pikeman' ? 2.8 : 2.2, u.type === 'pikeman' ? 5 : 4); // two or more together hold a place, one alone does not
    }
  }
  /** Captains settle nerves around them. Everyone calms down slowly by themselves. */
  private steady() {
    const big = this.us.list.filter(o => o.side === 'raid' && large(o) && able(o));
    const band = this.us.list.filter(o => o.side === 'raid' && o.type !== 'batSwarm' && able(o));
    for (const u of this.us.list) { if (u.b.gone) continue; if (u.side === 'raid') u.mem.crowd = band.filter(o => o !== u && Math.hypot(o.x - u.x, o.z - u.z) < 5).length; if (u.side === 'raid' && big.some(o => o !== u && Math.hypot(o.x - u.x, o.z - u.z) < 6)) u.mem.big = this.sim.tick; if (u.side === 'home') { u.stress = Math.max(0, u.stress - 0.01); continue; } const led = this.us.led(u); if (led) u.mem.led = this.sim.tick; u.stress = Math.max(0, u.stress - (led ? 0.12 : 0.007)); }
  }

  // ---- the breach ----
  /** What an axeman pays, in path cost, to go through a piece. Two on one post is good, more get in each other's way. A tower's crew keeps to one hole. */
  toll(u: Person | null, hack = !!u && !BREAKS.has(u.type) && !tools(u)) {
    const S = this.sim, low = S.nav.thorns, n = new Map<string, number>(), memo = new Map<string, number>(); for (const o of this.us.list) if (o !== u && o.mem.job === 'chop' && able(o)) n.set(o.mem.piece as string, (n.get(o.mem.piece as string) ?? 0) + 1);
    const stone = u && (cutsStone(u) || tools(u));
    return (id: string) => {
      const old = memo.get(id);
      if (old !== undefined) return old;
      const allowed = (!hack || low.has(id)) && (/^(post|beam|brace|plank|merlon|roof|gate|bridge|stairs|steps)/.test(id)
        || (stone && /^(stone|block|wedge)/.test(id)));
      const b = allowed ? S.body(id) : undefined;
      if (!b) { memo.set(id, Infinity); return Infinity; }
      const c = n.get(id) ?? 0, pull = u && b.kind === 'log' ? opening(S, u, b) : null;
      const work = wallStone(b) && u ? 6 * resistance(S, b, breachForce(u, b) * S.T.chopRate / 6).work / S.T.chopRate
        : pull && u ? pull.blows * breachForce(u, b) : chopTime(b) / S.T.chopRate;
      const k = (hack ? 1 / HACK : 1) * Math.max(1, work * (c === 0 ? 1 : c === 1 || (u && tools(u)) ? .7 : 2.5) / PACE / 4.5);
      memo.set(id, k);
      return k;
    };
  }
  private replan() {
    const S = this.sim, n = S.nav, B = S.s.bell, out = this.us.list.filter(u => u.side === 'raid' && able(u) && u.state !== 'retreat' && u.type !== 'golem' && u.type !== 'dornak' && u.type !== 'zombear' && !u.mem.ride && !this.reach(u)), was = this.plan;
    if (!out.length) { this.plan = { kind: 'open', x: B[0], z: B[2], id: null, eta: 0, why: '' }; return; }
    // the captain decides. Without one it is whoever stands in the thick of the crowd.
    let who = this.captain(); if (!who || !out.includes(who)) { const mx = out.reduce((s, u) => s + u.x, 0) / out.length, mz = out.reduce((s, u) => s + u.z, 0) / out.length; who = out.reduce((a, b) => (Math.hypot(a.x - mx, a.z - mz) <= Math.hypot(b.x - mx, b.z - mz) ? a : b)); }
    const ways: Plan[] = [];
    const axes = out.some(u => u.type === 'mason' || u.type === 'axeman' || u.type === 'orc' || cutsStone(u) || tools(u) || u.type === 'imp' || u.type === 'chainFiend');
    if (axes || (n.thorns.size && out.some(hacks))) {
      const r = n.path(who.x, who.z, B[0], B[2], 1.05, out.every(u => hulk(u.type)) ? 2 : 1, 7, { shun: true, through: this.toll(out.find(cutsStone) ?? out.find(tools) ?? null, !axes) }); if (r.ok && r.breach.length) { const i = r.cells.findIndex(c => n.blocked[out.every(u => hulk(u.type)) ? 2 : 1][c]), c = r.cells[Math.max(0, i - 1)]; ways.push({ kind: 'chop', x: n.x(c), z: n.z(c), id: r.breach[0], eta: r.cost * PACE, why: label(r.breach[0]) }); }
    }
    const l = this.us.ladders.outlook(), rubble = this.clearing.outlook(who), moat = this.filling.outlook(who); if (moat) ways.push(moat); if (l) ways.push(l); if (rubble) ways.push(rubble);
    for (const e of S.engines.list) { if (!e.alive || e.side !== 'raid' || S.engines.throwing.spent(e)) continue; const p = this.front(e); if (p) ways.push({ kind: 'engine', x: p[0], z: p[2], id: e.id, eta: (e.type === 'ram' ? 18 : 28) + (e.crew.length ? 0 : 20), why: label(e.id) }); }
    if (ways.length) { const same = ways.find(w => w.kind === was.kind && w.id === was.id); if (same) same.eta *= 0.75; this.plan = ways.reduce((a, b) => (b.eta < a.eta ? b : a)); }
    else { const r = n.path(who.x, who.z, B[0], B[2], 1.05, 1, 7, { fear: 0, shun: true }), c = r.cells[r.cells.length - 1] ?? n.cell(who.x, who.z); this.plan = { kind: 'none', x: n.x(c), z: n.z(c), id: null, eta: 99, why: '' }; }
    this.dare(this.plan.kind === 'none' && n.thorns.size > 0, who);
    if (this.plan.kind !== was.kind || Math.hypot(this.plan.x - was.x, this.plan.z - was.z) > 1) this.places.clear();
  }
  /** Nobody here can break what the spikes shut, or it is out of reach: after a while they pick their way over the points. */
  private dare(stuck: boolean, who: Person) {
    const S = this.sim; if (!stuck) { this.stumped = -1; return; } if (this.stumped < 0) this.stumped = S.tick; if (S.tick - this.stumped < DARE * HZ) return;
    this.stumped = -1; S.nav.heedless = true; S.emit('muster', who.id, 'Raiders find no way round the spikes and pick their way over them', [who.x, 0, who.z], { inferred: 'Nobody there could break them' }); S.later(() => S.refresh());
  }
  /** Where an engine will open the wall: the ground its stones fall on, or the wall a ram or tower rolls towards. */
  private front(e: Engine): V3 | null {
    const S = this.sim, n = S.nav; const to = rolls(e.type) ? null : this.lanes.get(e.id)?.l.to; if (to) return to; if (!e.crew.length && !this.us.list.some(u => able(u) && (u.type === 'footman' || u.type === 'crew' || u.type === 'axeman') && u.state !== 'retreat')) return null;
    const p = S.pos(e.b), f = rot(S.rotation(e.b), [0, 0, 1]); for (let d = e.b.dims[2] / 2; d < 22; d += 0.25) { const c = n.cell(p[0] + f[0] * d, p[2] + f[2] * d); if (c < 0) break; if (this.wall[c] < 0.5) return [p[0] + f[0] * (d - 0.6), 0, p[2] + f[2] * (d - 0.6)]; } return p;
  }

  // ---- waiting well ----
  /** Good ground near the breach: out of lanes, off the wall foot, out of sight if possible. Rebuilt about once a second. */
  private spots(comp: number, p: Plan): Place[] {
    const S = this.sim, had = this.places.get(comp); if (had && S.tick - had.at < 60) return had.list;
    const n = S.nav, none = p.kind === 'none', want = none && this.eyes.length ? 13 : 5.5, R = none ? 18 : 13, list: Place[] = [], k = Math.ceil(R / CELL), s = n.cell(p.x, p.z), w = n.w;
    if (s >= 0) for (let j = Math.max(0, ((s / w) | 0) - k); j < Math.min(n.d, ((s / w) | 0) + k); j += 2) for (let i = Math.max(1, (s % w) - k); i < Math.min(w - 1, (s % w) + k); i += 2) {
      const c = j * w + i; if (this.comp[c] !== comp || n.blocked[1][c] || this.wall[c] < WALL_GAP || this.hot[c] > 1) continue; const x = n.x(c), z = n.z(c), d = Math.hypot(x - p.x, z - p.z); if (d < 3.2 || d > R) continue;
      const seen = this.eyes.length ? this.seen(c) : 0; list.push({ c, x, z, s: Math.abs(d - want) * 0.35 + seen * SHY + (d > 7.6 && !none ? 3.3 : 0), seen });
    }
    this.places.set(comp, { at: S.tick, list }); return list;
  }
  /** The plan may lie on the wall itself. It still counts as theirs when their own ground comes close to it. */
  private beyond(comp: number, p: Plan) { const n = this.sim.nav, s = n.cell(p.x, p.z), k = 12; if (s < 0 || p.kind === 'none') return false; for (let dj = -k; dj <= k; dj += 2) for (let di = -k; di <= k; di += 2) { const i = (s % n.w) + di, j = ((s / n.w) | 0) + dj; if (i >= 0 && j >= 0 && i < n.w && j < n.d && this.comp[j * n.w + i] === comp) return true; } return false; }
  /** Sends someone to wait for the breach. */
  muster(u: Person, why = '') {
    const S = this.sim, t = S.tick, comp = this.at(u), c0 = u.goal ? S.nav.cell(u.goal.x, u.goal.z) : -1;
    const bad = u.mem.job !== 'muster' || c0 < 0 || this.hot[c0] > 1 || this.wall[c0] < WALL_GAP - 0.3; if (!bad && t < (u.mem.settle as number)) return;
    let p = this.plan; if (p.kind === 'open' || (comp !== this.ground(p.x, p.z) && !this.beyond(comp, p))) { const r = S.nav.path(u.x, u.z, S.s.bell[0], S.s.bell[2], 1.05, u.size, u.seed, { fear: 0, shun: true }), c = r.cells[r.cells.length - 1]; p = c === undefined ? p : { ...this.plan, kind: p.kind === 'open' ? 'none' : p.kind, x: S.nav.x(c), z: S.nav.z(c) }; }
    const key = p.kind + p.id; if (!bad && !why && u.mem.plan !== key && c0 >= 0) { u.mem.plan = key; const g = S.nav; this.us.note(u, 'muster', (u.goal!.why = this.because({ c: c0, x: g.x(c0), z: g.z(c0), s: 0, seen: this.eyes.length ? this.seen(c0) : 0 }, p))); }
    const list = this.spots(comp, p), back = u.type === 'captain' || isBow(u.type) ? 1 : 0, others: number[] = []; for (const o of this.us.list) if (o !== u && o.side === 'raid' && !o.b.gone && o.state !== 'down') others.push(o.mem.job === 'muster' && o.goal ? o.goal.x : o.x, o.mem.job === 'muster' && o.goal ? o.goal.z : o.z);
    const score = (q: Place) => { let s = q.s + 0.12 * Math.hypot(q.x - u.x, q.z - u.z) + back * Math.max(0, 6.5 - Math.hypot(q.x - p.x, q.z - p.z)) * 0.5; for (let i = 0; i < others.length; i += 2) { const d = Math.hypot(others[i] - q.x, others[i + 1] - q.z); if (d < 1.15) return 99; if (d < 2.2) s += 0.5; } return s; };
    let best: Place | null = null, bs = 98;
    for (let k = 0; k < 3; k++) {
      best = null; bs = 98; for (const q of list) if (q.s < bs) { const s = score(q); if (s < bs) { bs = s; best = q; } }
      if (!best || best.seen || !this.eyes.length) break; const q = best, hit = this.eyes.filter(e => S.shots.sees(this.us.eye(e), [q.x, S.floor(q.x, q.z) + 1.2, q.z])).length; if (!hit) break; q.seen = hit; q.s += hit * SHY; // the tile lied, look again
    }
    u.mem.settle = t + 80 + (u.seed % 50);
    if (!best) { if (bad) { const c = this.refuge(u); if (c >= 0) this.us.go(u, { x: S.nav.x(c), z: S.nav.z(c), r: 0.3, why: 'Keeping clear' }, { fear: 1 }); this.job(u, 'muster', 'muster', why || 'Keeping clear of danger'); } return; }
    if (!bad) { const here = list.find(q => q.c === c0) ?? null; if (here && score(here) < bs + 1.6) return; }
    const reason = why || this.because(best, p); u.mem.plan = why ? '' : key; this.us.go(u, { x: best.x, z: best.z, r: 0.25, why: reason }, {}); this.job(u, 'muster', 'muster', reason);
    if (t - this.said > 600 && this.plan.kind === p.kind && this.saidKind !== p.kind && t > SETTLE) { this.said = t; this.saidKind = p.kind; S.emit('muster', u.id, p.kind === 'none' ? 'Raiders find no way in and keep their distance' : `Raiders gather near ${p.why || 'the wall'}`, [best.x, 0, best.z], { other: p.id ?? undefined, inferred: p.kind === 'chop' ? 'Axes are opening a way' : p.kind === 'clear' ? 'They are clearing the rubble' : p.kind === 'fill' ? 'They are filling the moat' : p.kind === 'ladder' ? 'A ladder is on its way' : p.kind === 'engine' ? 'Their engines are opening a way' : 'Nothing they have can open this wall' }); }
  }
  private because(q: Place, p: Plan) {
    const S = this.sim, head = p.kind === 'chop' ? `Waiting for the axes to open ${p.why}` : p.kind === 'clear' ? `Waiting for ${p.why} to be cleared away` : p.kind === 'fill' ? `Waiting for ${p.why} to be filled up` : p.kind === 'ladder' ? `Waiting for ${p.why} to go up` : p.kind === 'engine' ? `Waiting for ${p.why} to open the wall` : 'No way in yet, keeping back';
    const lane = [...this.lanes.values()].find(m => m.l.side === 'raid' && Math.hypot(m.l.to[0] - q.x, m.l.to[2] - q.z) < 8); let cover = '';
    if (this.eyes.length && !q.seen) { const e = this.eyes.reduce((a, b) => (Math.hypot(a.x - q.x, a.z - q.z) < Math.hypot(b.x - q.x, b.z - q.z) ? a : b)), o: V3 = [q.x, 1.2, q.z], f = this.us.eye(e), d: V3 = [f[0] - o[0], f[1] - o[1], f[2] - o[2]], L = Math.hypot(...d), h = S.w.castRay(new S.R.Ray(v(o), v([d[0] / L, d[1] / L, d[2] / L])), L, true, undefined, undefined, undefined, undefined, c => { const b = S.bodyOf(c); return !b || (b.kind !== 'unit' && b.kind !== 'ladder' && b.kind !== 'trap'); }); if (h) { const b = S.bodyOf(h.collider); cover = `, behind ${b ? label(b.id) : 'the rocks'}`; } }
    return head + (cover || (lane ? `, out of ${label(lane.l.id)}'s line` : ''));
  }
  /** The nearest walkable cell with no danger on it. */
  private refuge(u: Person, r = 6): number {
    const n = this.sim.nav, s = n.cell(u.x, u.z), comp = this.at(u), k = Math.ceil(r / CELL); let best = -1, bd = 1e9; if (s < 0) return -1;
    for (let dj = -k; dj <= k; dj++) for (let di = -k; di <= k; di++) { const i = (s % n.w) + di, j = ((s / n.w) | 0) + dj, c = j * n.w + i; if (i < 0 || j < 0 || i >= n.w || j >= n.d || !this.comp[c] || comp && this.comp[c] !== comp /* half over the edge of the water he stands on no ground at all: any will do */ || this.hot[c] > 1) continue; const d = Math.hypot(di, dj) + Math.max(0, WALL_GAP - this.wall[c]) * 6; if (d < bd) { bd = d; best = c; } }
    return best;
  }

  // ---- stepping aside ----
  /** A stone is coming down here, or a friendly engine is about to let go at this spot. Moves them out of the way. Both sides use it. */
  dodge(u: Person): boolean {
    const S = this.sim, t = S.tick, n = S.nav; if (u.state === 'dodge' && t < (u.mem.until as number)) return true; if (u.hold > 8) return false; // caught fast
    let x = 0, z = 0, r = 0, until = 0, what = '', dx = 0, dz = 0, roll = false;
    for (const s of this.stones) { // they need to notice, and some are slow about it
      const left = s.eta - t, q = hash(u.seed, s.id.length * 31 + (+s.id.split('-')[1] || 0)); if (left > 72 || left < 8 || (!s.roll && !(s.own && u.side === 'raid') && (q > 0.88 || left > 70 - q * 40 || q > s.seen))) continue; // a mage's rock is no bigger than a head, and few see it coming, and his stones come from much nearer than an engine's
      const k = Math.max(0, (u.x - s.x) * -s.dx + (u.z - s.z) * -s.dz), m = Math.min(k, Math.hypot(s.x0 - s.x, s.z0 - s.z)), px = s.x - s.dx * m, pz = s.z - s.dz * m; if (Math.hypot(u.x - px, u.z - pz) > (m > 1 ? 1.1 : 1.7)) continue; // it skims in at head height first
      x = px; z = pz; r = 2.3; until = s.eta + 25; what = s.id; dx = s.dx; dz = s.dz; roll = s.roll; break;
    }
    if (!what && u.side === 'raid') for (const m of this.lanes.values()) {
      const l = m.l, left = l.eta - t; if (l.side !== 'raid' || left > 135 || left < -15) continue; const R = Math.max(KEEP, l.r); let px = l.to[0], pz = l.to[2];
      if (l.flat) { const ax = px - l.from[0], az = pz - l.from[2], k = Math.max(0, Math.min(1, ((u.x - l.from[0]) * ax + (u.z - l.from[2]) * az) / (ax * ax + az * az || 1))); if (Math.hypot(u.x - l.to[0], u.z - l.to[2]) > R) { px = l.from[0] + ax * k; pz = l.from[2] + az * k; if (Math.hypot(u.x - px, u.z - pz) > 1) continue; r = 1.5; } }
      if (Math.hypot(u.x - px, u.z - pz) > (r || R)) { r = 0; continue; } x = px; z = pz; r = (r || R) + 0.3; until = l.eta + 25; what = l.id; break;
    }
    if (!what && !(u.mem.job === 'go' && Math.hypot(u.vx, u.vz) > 0.8)) { const f = this.burning(u.x, u.z, u.y - 0.9); if (f) { x = f.p[0]; z = f.p[2]; r = f.r + 0.3; until = t + 45; what = 'fire'; } }
    if (!what) return false;
    let best = -1, bd = 1e9; const s = n.cell(u.x, u.z), k = Math.ceil((r + 1) / CELL), mine = (u.x - x) * dz - (u.z - z) * dx; if (s < 0) return false; // which side of its path they are on
    for (let dj = -k; dj <= k; dj++) for (let di = -k; di <= k; di++) { const c = s + dj * n.w + di; if (c < 0 || c >= n.n || Math.abs((c % n.w) - (s % n.w)) > k || n.blocked[u.size][c]) continue; const cx = n.x(c) - x, cz = n.z(c) - z; const off = cx * dz - cz * dx; if (roll ? Math.abs(off) < 1.3 || (Math.abs(mine) > 0.3 && off * mine < 0) : Math.hypot(cx, cz) < r) continue; const d = Math.hypot(di, dj) + (off * mine < 0 ? 3 : 0) + Math.abs(cx * dx + cz * dz) * 1.5 + (u.side === 'raid' && this.wall[c] < 1.6 ? 4 : 0) + (this.flames.length && this.burning(n.x(c), n.z(c), n.height[c]) ? 12 : 0); if (d < bd && n.clear(this.us.cell(u), c, u.size)) { bd = d; best = c; } }
    if (best < 0) return false;
    u.mem.back = u.state === 'dodge' ? u.mem.back : u.state; u.mem.until = until; u.mem.job = 'dodge'; u.hold = 0; if (what === 'fire') u.face = null; this.us.go(u, { x: n.x(best), z: n.z(best), r: 0.2, why: 'Stepping clear' }, { fear: 0 }); this.us.note(u, 'dodge', what === 'fire' ? 'Getting away from the flames' : what.startsWith('boulder') ? 'Stone coming, stepping aside' : `Stepping clear of ${label(what)}'s shot`);
    if (what.startsWith('boulder') && u.mem.dodged !== what && !this.us.list.some(o => o !== u && o.mem.dodged === what)) S.emit('dodge', u.id, `${label(u.id)} jumped clear of ${label(what)}`, [u.x, u.y, u.z], { other: what }); u.mem.dodged = what; return true;
  }

  // ---- shared jobs ----
  job(u: Person, name: string, state: AgentState, why: string) { u.mem.job = name; this.us.note(u, state, why); }
  /** Keeps crew walking to their seat and working once there. */
  private man(u: Person) {
    const S = this.sim, e = S.engines.find(u.engine), i = e ? e.crew.indexOf(u.id) : -1; if (!e || !e.alive || i < 0) { u.engine = null; u.seat = null; return; } if (u.state === 'climb' || u.state === 'dodge' || u.mem.job === 'fight' || u.state === 'sally') { u.seat = null; return; }
    const s = S.engines.seat(e, i), d = Math.hypot(s[0] - u.x, s[2] - u.z); u.seat = d < 1.1 ? s : null; if (!u.seat) this.us.go(u, { x: s[0], z: s[2], r: 0.4, why: 'Going to their engine' }, u.side === 'home' ? { map: S.nav.homeDanger } : {});
  }
  /** Runs while someone belongs to an engine. */
  crew(u: Person): boolean {
    const S = this.sim, e = S.engines.find(u.engine); if (!e || !e.alive || e.b.fire > HOT || (!e.need && e.b.fire < 0.02) || S.engines.throwing.spent(e)) return false; // nobody works in a blaze, or without a stone left to throw
    const push = rolls(e.type), p = S.pos(e.b), f = rot(S.rotation(e.b), [0, 0, 1]);
    if (u.seat && S.engines.beater(e) === u.id) { u.face = p; u.pose = ANIM.repair; u.poseT = (S.tick % 50) / 50; this.job(u, 'crew', 'crew', `Beating out the flames on ${label(e.id)}`); }
    else if (u.seat) { u.face = push ? [u.x + f[0] * 3, 0, u.z + f[2] * 3] : p; u.pose = push ? ANIM.push : ANIM.crank; u.poseT = (S.tick % 80) / 80; if (!e.rate && e.idle > 60) this.job(u, 'crew', 'wait', `Too few hands for ${label(e.id)}`); else this.job(u, 'crew', push ? 'push' : 'crew', push ? `Pushing ${label(e.id)}` : `Working ${label(e.id)}`); } else { u.face = null; this.job(u, 'crew', 'crew', `Heading for ${label(e.id)}`); }
    return true;
  }
  join(u: Person, e: Engine) { e.crew.push(u.id); u.engine = e.id; u.mem.job = 'crew'; this.us.note(u, 'crew', `Taking a free place at ${label(e.id)}`); if (u.side === 'raid') this.sim.emit('manned', e.id, `${label(u.id)} took a place at ${label(e.id)}`, [u.x, 0, u.z], { other: u.id }); }

  /** A free cell beside a piece, within reach of it, not taken by anyone else. `near` is where the route meets it. */
  beside(u: Person, b: Body, near: V3, side: (c: number) => boolean): number {
    const S = this.sim, n = S.nav, s = n.cell(near[0], near[2]); let best = -1, bd = 1e9; const arm = u.mem.job === 'chop' ? reach(u) : null, apart = u.mem.job === 'clear' ? 0.5 : 0.75; /* shoulder to shoulder at a stone, but nobody swings an axe that close */ if (s < 0) return -1;
    // A club reaches farther than a hand. Get in close to pry a post loose.
    const pulling = u.mem.job === 'chop' && b.kind === 'log' && opening(S, u, b);
    const at = pulling ? (u.type === 'siegeGiant' ? 1.25 : u.type === 'troll' || u.type === 'pitLord' ? .94 : .55) : arm?.at;
    for (let dj = -7; dj <= 7; dj++) for (let di = -7; di <= 7; di++) {
      const i = (s % n.w) + di, j = ((s / n.w) | 0) + dj, c = j * n.w + i; if (i < 0 || j < 0 || i >= n.w || j >= n.d || n.blocked[u.size][c] || !side(c)) continue; const x = n.x(c), z = n.z(c), q = nearest(S, b, [x, n.height[c] + 0.8, z]), d = Math.hypot(q[0] - x, q[2] - z); if (d > (arm ? arm.out : 1.15) || q[1] - n.height[c] > (arm ? arm.up : 2.3)) continue;
      if (this.us.list.some(o => o !== u && o.side === u.side && !o.b.gone && o.state !== 'down' && Math.hypot((o.mem.job === u.mem.job && o.goal ? o.goal.x : o.x) - x, (o.mem.job === u.mem.job && o.goal ? o.goal.z : o.z) - z) < apart)) continue;
      const k = Math.hypot(di, dj) * 0.25 + (at ? 3 * Math.abs(d - at) : d * 0.5) + this.hot[c] * 0.05; if (k < bd) { bd = k; best = c; }
    }
    return best;
  }
  /** Someone goes close to look the wall over while the rest keep back. */
  probe(u: Person): boolean {
    const S = this.sim, t = S.tick, p = this.plan; if (u.mem.job === 'probe') { if (t < (u.mem.until as number)) return true; u.mem.job = ''; return false; }
    if (p.kind !== 'none' || t < this.probed || u.mem.job !== 'muster' || !this.us.arrived(u)) return false; this.probed = t + 200; if (S.rand(t, u.i) < 0.5) return false;
    const n = S.nav, comp = this.at(u); let best = -1, bs = 1e9; for (let k = 0; k < 60; k++) { const a = S.rand(t + k, 3) * 6.283, d = S.rand(t + k, 4) * 6, c = n.cell(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d); if (c < 0 || this.comp[c] !== comp || this.hot[c] > 1 || this.wall[c] < 2.2 || this.wall[c] > 3.6) continue; const s = this.seen(c) * 3 + Math.hypot(n.x(c) - u.x, n.z(c) - u.z) * 0.1; if (s < bs) { bs = s; best = c; } }
    if (best < 0) return false; u.mem.until = t + 420; this.us.go(u, { x: n.x(best), z: n.z(best), r: 0.3, why: 'Looking for a weak spot' }, {}); this.job(u, 'probe', 'muster', 'Looking the wall over for a weak spot'); return true;
  }
  /** True while a friendly shot is about to land on the next few steps of their route. */
  laneAhead(u: Person): string | null {
    const t = this.sim.tick, n = this.sim.nav; for (const m of this.lanes.values()) { const l = m.l, left = l.eta - t; if (l.side !== 'raid' || left > 130 || left < -15) continue; const R = Math.max(KEEP, l.r); if (Math.hypot(u.x - l.to[0], u.z - l.to[2]) < R) continue; for (let k = u.pi, e = Math.min(u.path.length, u.pi + 10); k < e; k++) if (Math.hypot(n.x(u.path[k]) - l.to[0], n.z(u.path[k]) - l.to[2]) < R) return l.id; } return null;
  }
  /** The fire someone standing here would burn in. */
  burning(x: number, z: number, y: number, pad = 0, heat = 0.3) { return this.flames.find(f => f.heat > heat && Math.abs(f.p[1] - y) < 2.2 && Math.hypot(x - f.p[0], z - f.p[2]) < f.r + pad); }
  laneAt(x: number, z: number) { for (const m of this.lanes.values()) if (m.l.side === 'raid' && m.l.eta - this.sim.tick < 170 && m.l.eta > this.sim.tick - 15 && Math.hypot(x - m.l.to[0], z - m.l.to[2]) < Math.max(KEEP, m.l.r)) return m.l; return null; }
  /** Danger other than archers. */
  risk(x: number, z: number) { const c = this.sim.nav.cell(x, z); return c < 0 ? 0 : this.hot[c]; }
  tileSeenBy(c: number, k: number) { return (this.sight[this.tile[c]] >> k) & 1; }
}
/** The point of a body closest to p, treating logs as lines and everything else as its box. */
export function nearest(S: Simulation, b: Body, p: V3): V3 {
  const c = S.pos(b), q = S.rotation(b), log = b.kind === 'log', h = log ? [0, b.dims[1] / 2, 0] : b.dims.map(x => x / 2), out: V3 = [...c]; for (let k = 0; k < 3; k++) { const a = rot(q, k === 0 ? [1, 0, 0] : k === 1 ? [0, 1, 0] : [0, 0, 1]), t = Math.max(-h[k], Math.min(h[k], (p[0] - c[0]) * a[0] + (p[1] - c[1]) * a[1] + (p[2] - c[2]) * a[2])); out[0] += a[0] * t; out[1] += a[1] * t; out[2] += a[2] * t; } return out;
}

export function raiderInit(us: Units, u: Person) { if (u.type === 'ladder') us.ladders.issue(u); else if (u.type === 'golem') awaken(us, u); }

export function raiderBrain(us: Units, u: Person) {
  if (mounted(us, u) || airborne(us, u) || ridden(us, u) || tossing(us, u)) return;
  if (u.type === 'golem') return golemBrain(us, u); if (u.type === 'dornak') return dornakBrain(us, u); if (u.mem.ride === 'air') { irregular(us, u); return; } if (u.mem.ride) { const e = us.sim.engines.find(u.mem.ride as string); return e ? gallery(us, u, e) : ride(us, u); }
  if (u.type === 'zombear') return zombearBrain(us, u);
  const S = us.sim, W = us.war; if (u.state === 'capture') return; u.pose = 0; u.poseT = 0;
  if (u.state === 'retreat') { if (u.mem.load) S.realm?.dropped(u); if ((u.type === 'warg' || u.type === 'hellhound') && (!u.ok || u.mem.over) && overMoat(us, W, u, false)) return; if (!u.ok && Math.hypot(u.vx, u.vz) < 0.4 && S.tick - u.since > 90) { u.pose = ANIM.cower; u.poseT = 0.5; us.root(u, 30); us.note(u, 'retreat', 'Nowhere to run, giving up'); } return; }
  // Recover from the pull even after the target has left the wall.
  if (u.mem.job === 'stand' && S.tick < Number(u.mem.haulUntil ?? 0)) {
    us.root(u); u.pose = ANIM.haul; u.poseT = (S.tick - Number(u.mem.swing)) / Number(u.mem.every);
    return;
  }
  if (u.type === 'pikeman' && us.foe(u, 7, o => o.state !== 'retreat' && !us.perched(o) && (Math.hypot(o.x - u.x, o.z - u.z) < 1.3 || covers(us, u, o, 2.5)))) { us.go(u, { x: u.x, z: u.z, r: .5, why: 'Holding the pike' }); u.mem.job = 'pike'; us.root(u); return pikeBrain(us, u); }
  if (u.mem.ramCall && answerRamCall(us, u)) return;
  if (takesOver(us, u)) return; if (irregular(us, u)) return; if (u.mem.job === 'own') u.mem.job = '';
  if (u.sweep) return sweep(us, u); if (us.testudos.hold(u)) return;
  if ((S.tick + u.i) % 6 === 0 || u.mem.job === undefined) think(us, W, u); act(us, W, u);
}

function think(us: Units, W: War, u: Person) {
  const S = us.sim; if (W.dodge(u)) return; if (u.state === 'dodge') { u.mem.job = ''; u.state = 'wait'; u.reason = ''; }
  if (melee(us, W, u)) return; if (u.mem.job === 'fight') { u.mem.job = ''; u.face = null; }
  if (u.mem.load) return flee(us, W, u); if (u.engine) { if (W.crew(u)) return; us.quit(u); u.mem.job = ''; }
  if ((S.tick + u.i) % 30 === 0 && (u.type === 'footman' || u.type === 'crew')) { const e = S.engines.ablaze([u.x, u.y, u.z], 8); if (e) return W.join(u, e); }
  const open = W.reach(u); if (W.widening.wedged(u)) return; if (W.clearing.busy(u) || W.filling.busy(u)) return; if (us.ladders.think(u, open) || us.ladders.aside(u)) return;
  if (S.s.posts && undermine(us, W, u)) return;
  if (u.type === 'zombie') {
    if (us.horde?.gather(u)) return;
    if (us.horde?.batter(u)) return;
    if (open) return advance(us, W, u);
    if (W.filling.wadeIn(u)) return;
    W.muster(u, 'Pressing against the walls');
    return;
  }
  if (u.type === 'warg') {
    if (pounce(us, u) || overMoat(us, W, u, open)) return;
    if (open) return advance(us, W, u);
    return W.muster(u, 'Waiting for an opening');
  }
  if (u.type === 'hellhound' && overMoat(us, W, u, open)) return;
  if (S.realm && raze(us, W, u, open)) return;
  if ((u.type === 'sapper' || u.type === 'imp' && open && !u.mem.carrier) && sap(us, u)) return;
  if (isBow(u.type) && shootFrom(us, W, u, open)) return;
  if (open && W.filling.think(u, true)) return;
  if (!open && (hews(us, W, u) || tryCrawl(us, W, u))) return;
  if (W.widening.think(u, open)) return;
  if (open && u.type === 'ladder' && us.ladders.claim(u)) return; // pushed off, or dropped by those before them: up with it again
  if (open) return advance(us, W, u);
  if (u.type === 'crew' && stepIn(us, W, u)) return; // over by their own tower, rather than through the wall it stands at
  if ((BREAKS.has(u.type) || tools(u) || (S.nav.thorns.size && hacks(u))) && chop(us, W, u)) return;
  if (stepIn(us, W, u)) return;
  if (W.filling.think(u)) return;
  if (u.type === 'shield' && screen(us, W, u)) return;
  if (u.type === 'shield' && W.clearing.think(u)) return;
  if (u.type === 'footman' || u.type === 'crew' || u.type === 'axeman') { if ((S.tick + u.i) % 30 === 0 || u.mem.job === '') { const e = S.engines.vacancy('raid', [u.x, u.y, u.z], 14); if (e && e.b.fire < 0.5) return W.join(u, e); } }
  if (u.type !== 'shield' && !isBow(u.type) && u.type !== 'captain' && us.ladders.claim(u)) return; if (u.type !== 'shield' && !isBow(u.type) && W.clearing.think(u)) return;
  if (u.type !== 'shield' && !isBow(u.type) && u.type !== 'captain' && u.type !== 'ladder' && W.probe(u)) return;
  u.face = S.tick % 120 < 60 || !W.eyes.length ? [W.plan.x, 0, W.plan.z] : us.eye(W.eyes[u.i % W.eyes.length]); W.muster(u);
}

/** Only count a reservation while the raider is still on that job. */
function queuedFor(u: Person) {
  if (u.mem.job === 'muster') return u.mem.turn;
  if (u.mem.job === 'go' || u.mem.job === 'step') return u.via;
  return null;
}

/** One after another at a ladder. True while they wait for their turn. */
function turn(us: Units, W: War, u: Person): boolean {
  const S = us.sim, n = S.nav;
  const waiting = u.mem.job === 'muster', id = queuedFor(u);
  u.mem.turn = null;
  if (!id) return false;
  const l = n.links.find(k => k.id === id);
  if (!l) return false;
  const x = n.x(l.a), z = n.z(l.a), d = Math.hypot(u.x - x, u.z - z);
  if (!waiting && d >= 7) return false;

  // Look for a shorter queue occasionally, not all at once.
  if (waiting && (S.tick + u.i * 7) % 60 < 6) {
    const mine = W.at(u);
    if (n.links.some(k => k !== l && (k.queue ?? 0) + 3 <= (l.queue ?? 0) &&
      Math.hypot(u.x - n.x(k.a), u.z - n.z(k.a)) < d + 10 && W.comp[k.a] === mine &&
      (W.open[u.size][k.b] || (!W.reach(u) && nearer(us, W, u, k))))) return false;
  }

  const ahead = us.list.filter(o => o !== u && o.side === 'raid' && able(o) &&
    queuedFor(o) === id &&
    Math.hypot(o.x - x, o.z - z) < d).length;
  if (ahead < (waiting ? 3 : 4)) return false;

  // Hold the approach instead of marching back to a distant rally point
  // each time the queue fills. Leave room for dodging and nearby fights.
  u.mem.turn = id;
  const why = `Waiting for a turn on ${label(l.id)}`;
  if (W.risk(u.x, u.z) > 1 || W.laneAt(u.x, u.z)) W.muster(u, why);
  else {
    us.root(u, 6);
    us.go(u, { x: u.x, z: u.z, r: .3, why });
    W.job(u, 'muster', 'muster', why);
  }
  return true;
}
/** A ladder or a tower's ramp out of this ground that ends nearer the bell, with room for one more at the far end. */
function nearer(us: Units, W: War, u: Person, l: NavLink): boolean {
  const n = us.sim.nav, B = us.objective(u), mine = W.at(u), there = W.comp[l.b], d = (c: number) => Math.hypot(n.x(c) - B[0], n.z(c) - B[2]);
  return (l.id.startsWith('ladder') || us.sim.engines.find(l.id)?.course?.phase === 'done') && W.comp[l.a] === mine && there !== mine && !n.blocked[u.size][l.b] && d(l.b) < d(l.a) - 1 && W.room(there) > 0;
}
/** No whole way in yet, but a ladder or a tower leads over this wall: better to work on the next one from in there than to wait out here. */
function stepIn(us: Units, W: War, u: Person): boolean {
  const n = us.sim.nav; if (us.ladders.of(u) || !n.links.length) return false;
  let best: NavLink | null = null, bs = 1e9;
  for (const l of n.links) { if (!nearer(us, W, u, l)) continue; const s = Math.hypot(n.x(l.a) - u.x, n.z(l.a) - u.z) + (l.queue ?? 0) * 2 - (u.mem.step === l.id ? 3 : 0); if (s < bs) { bs = s; best = l; } }
  if (!best) { if (u.mem.job === 'step') u.mem.job = ''; return false; }
  if (turn(us, W, u)) return true;
  u.mem.step = best.id; if (u.type === 'crew' && us.sim.engines.find(best.id)) u.mem.tools = 1; u.face = null; us.go(u, { x: n.x(best.b), z: n.z(best.b), r: 0.5, why: 'Over the first wall' }, {}); W.job(u, 'step', 'seek', `Going over the wall on ${label(best.id)}, to the next one`); return true;
}

/** The way is open: go, but not under a friendly stone and not ten to a ladder. */
function advance(us: Units, W: War, u: Person) {
  const S = us.sim, t = S.tick; u.face = null; if (sack(us, W, u) || turn(us, W, u)) return;
  if (u.mem.job !== 'go') { const fresh = u.mem.job === undefined; u.mem.job = 'go'; us.go(u, null, {}); if (!fresh) { u.path = []; u.ok = false; u.plannedAt = Math.max(0, t - 60); u.next = t; u.state = 'wait'; u.reason = ''; } return; }
  const lane = W.laneAhead(u); if (lane) { us.root(u, 7); u.mem.paused = 1; return us.note(u, 'wait', `Waiting for ${label(lane)}'s shot to land`); } if (u.mem.paused) { u.mem.paused = 0; us.note(u, 'seek', 'The line is clear, going on'); }
}

/** Whoever is near enough to fight and not already swarmed. */
export function prey(us: Units, u: Person): Person | null {
  const S = us.sim, B = us.objective(u), n = S.nav, here = us.cell(u); if (here < 0 || us.perched(u)) return null; const ring = Math.hypot(u.x - B[0], u.z - B[2]) < 3.2, shy = isBow(u.type) || u.type === 'captain';
  // Someone pressed against a post or a wall stands where no route ends: the free ground next to them will do, if nothing is in between.
  // The frame of the bell does not count. It is easy to step round.
  const beside = (o: Person) => {
    const c = us.cell(o); if (c < 0) return false; if (n.clear(here, c, u.size)) return true; if (!ring && !n.blocked[u.size][c]) return false;
    const free = n.nearestFree(c, u.size); return (ring ? us.war.comp[free] === us.war.at(u) : n.clear(here, free, u.size)) && S.shots.sees([u.x, u.y + 0.2, u.z], [o.x, o.y + 0.2, o.z], S.bodies.filter(b => b.frame).map(b => b.id));
  };
  // A raider holding the bell may remember a foe, but cannot fight them.
  return us.foe(u, shy ? 1.5 : ring ? 3.4 : 3, o => { const d = Math.hypot(o.x - u.x, o.z - u.z), mine = u.mem.foe === o.id && u.mem.job === 'fight', on = us.list.filter(k => k !== u && k.state !== 'capture' && k.mem.job === 'fight' && k.mem.foe === o.id && able(k)).length; return !us.perched(o) && on < (d < 1.4 ? 4 : 3) && (d < 1.5 || mine || (isBlade(o.type) ? ring || on < 2 : true)) && beside(o); });
}
/** Hits whoever is in the way. The rest of the crowd keeps moving. */
function melee(us: Units, W: War, u: Person): boolean {
  const f = prey(us, u); if (!f) return false;
  if (us.sim.nav.shun && u.size < 3 && Math.hypot(f.x - u.x, f.z - u.z) > 1.6 && W.at(f) !== W.at(u)) return false; // not lured into the place they refuse
  if (u.type === 'troll' && Math.hypot(f.x - u.x, f.z - u.z) <= 2.14) {
    u.mem.foe = f.id;
    W.job(u, 'fight', 'fight', fist(u) ? 'Winding up a sweep with its fist' : 'Winding up a club sweep');
    us.go(u, { x: u.x, z: u.z, r: .5, why: 'Planting feet' });
    return true;
  }
  u.mem.foe = f.id; u.face = [f.x, f.y, f.z]; W.job(u, 'fight', 'fight', `Fighting ${us.name(f)}`); if (Math.hypot(f.x - u.x, f.z - u.z) > 1.15) us.go(u, { x: f.x, z: f.z, r: 0.9, why: 'Closing in' }, { fear: 0 }); else us.go(u, { x: u.x, z: u.z, r: 0.5, why: 'Toe to toe' }, {}); return true;
}
/** Wrecks home engines they can walk up to. */
function sack(us: Units, W: War, u: Person): boolean {
  const S = us.sim, shy = isBow(u.type) || u.type === 'captain' || u.type === 'shield'; if (shy) return false; const here = S.nav.cell(u.x, u.z);
  const e = S.engines.list.find(e => e.side === 'home' && e.alive && e.type !== 'rocks' && (() => { const p = S.pos(e.b); return p[1] < u.y + 1 && Math.hypot(p[0] - u.x, p[2] - u.z) < 4 && us.list.filter(o => o !== u && o.mem.job === 'sack' && o.mem.piece === e.id && able(o)).length < 2; })()); if (!e || here < 0) { if (u.mem.job === 'sack') u.mem.job = ''; return false; }
  if (u.mem.job !== 'sack' || u.mem.piece !== e.id) { u.mem.piece = e.id; const c = W.beside(u, e.b, S.pos(e.b), c => !!W.open[u.size][c]); if (c < 0) return false; us.go(u, { x: S.nav.x(c), z: S.nav.z(c), r: 0.2, why: 'Going for their engine' }, {}); } W.job(u, 'sack', 'breach', `Wrecking ${label(e.id)}`); u.face = S.pos(e.b); return true;
}

/** An armful of somebody else's goods, and off home with it. */
function flee(us: Units, W: War, u: Person) {
  const S = us.sim, e = S.s.entry, x = (e.x0 + e.x1) / 2 + ((u.seed % 9) - 4), why = `Running off with ${u.mem.load} ${u.mem.good}`; u.mem.job = 'flee'; u.face = null; us.go(u, { x, z: e.z1 - 0.8, r: 0.8, why }, {}); us.note(u, 'seek', why);
  if (u.z > e.z1 - 2.2) { u.mem.load = 0; S.later(() => S.remove(u.b)); } else if (!u.ok && u.plannedAt > 0 && Math.hypot(u.vx, u.vz) < 0.3 && S.tick - u.since > 240) { S.realm!.dropped(u); u.mem.job = ''; u.mem.look = S.tick + 1200; }
}
/** Two thrusts of a torch and it burns. */
function light(us: Units, u: Person, b: Body) { const S = us.sim; if (b.fire) return; u.mem.lit = u.mem.lit === b.id ? null : b.id; if (u.mem.lit) return; S.fire.ignite(b, u.id); u.mem.retry = S.tick + 60; }
/** The Long Siege: some come for the village and not for the bell. Torchbearers always do, axemen often, others when they pass close by. */
function raze(us: Units, W: War, u: Person, open: boolean): boolean {
  const S = us.sim, R = S.realm!, t = S.tick, B = S.s.bell; if (u.type === 'captain' || isBow(u.type) || u.type === 'shield' || u.type === 'ladder') return false; const keen = u.type === 'torch' ? 60 : u.type === 'axeman' || u.type === 'imp' || u.type === 'hellsmith' ? 12 : u.seed % 3 === 0 ? 6 : 0; if (!keen || (u.type !== 'torch' && Math.hypot(u.x - B[0], u.z - B[2]) < 4)) return false;
  const was = u.mem.job === 'raze' ? S.body(u.mem.piece as string) : undefined; if (was && (u.type !== 'torch' || !was.fire) && t - (u.mem.chose as number) < 900) return true; if (u.mem.job === 'raze') { u.mem.job = ''; u.face = null; } if (t < ((u.mem.look as number) ?? 0)) return false; u.mem.look = t + 40 + (u.seed % 30);
  const mine = W.at(u), list = [...R.places.values()].map(p => ({ b: p.b, d: Math.hypot(p.b.home[0] - u.x, p.b.home[2] - u.z) })).filter(p => p.d < keen && (u.type !== 'torch' || !p.b.fire) && us.list.filter(o => o !== u && o.mem.job === 'raze' && o.mem.piece === p.b.id && able(o)).length < (u.type === 'torch' ? 1 : 3)).sort((a, b) => a.d - b.d);
  for (const p of list.slice(0, 3)) { u.mem.piece = p.b.id; const a = p.b.home, k = Math.max(p.b.dims[0], p.b.dims[2]) / 2 + 0.3, c = W.beside(u, p.b, [a[0] + ((u.x - a[0]) / p.d) * k, 0, a[2] + ((u.z - a[2]) / p.d) * k], c => W.comp[c] === mine || (open && !!W.open[u.size][c])); if (c < 0) continue; u.mem.chose = t; u.mem.job = 'raze'; u.mem.loot = +(p.b.type === 'pile' && u.type !== 'torch' && !brawny(u.type) && us.list.filter(o => o !== u && able(o) && (o.mem.job === 'flee' || (o.mem.job === 'raze' && o.mem.loot))).length < 3 && GOODS.some(g => R.s.stock[g] >= 1) && !us.home.some(o => o.type !== 'villager' && able(o) && Math.hypot(o.x - p.b.home[0], o.z - p.b.home[2]) < 5)); us.go(u, { x: S.nav.x(c), z: S.nav.z(c), r: 0.2, why: `Going for ${label(p.b.id)}` }, {}); us.note(u, 'breach', `Going for ${label(p.b.id)}`); return true; }
  return false;
}

const PULL = new Set(['footman', 'axeman', 'orc', 'troll', 'zombie', 'crew', 'imp', 'chainFiend', 'hellsmith', 'pitLord']);
/** Where defenders need posts, a raider who passes close under one pulls at what holds them up: a loose pile gives way, a tied and braced frame stands. */
function undermine(us: Units, W: War, u: Person): boolean {
  const S = us.sim, t = S.tick; if (!PULL.has(u.type)) return false;
  if (u.mem.job === 'pull') { const b = S.body(u.mem.piece as string); if (b && !b.gone && t - (u.mem.chose as number) < 480) return true; u.mem.job = ''; }
  const o = us.list.find(o => o.side === 'home' && able(o) && Math.hypot(o.x - u.x, o.z - u.z) < 3 && us.feet(o) > surfaceAt(o.x, o.z, [], S.s.terrain) + 0.6), b = o && holds(us, o);
  if (!o || !b) return false;
  const comp = W.at(u), c = W.beside(u, b, [u.x, 0, u.z], k => W.comp[k] === comp); if (c < 0) return false;
  u.mem.job = 'pull'; u.mem.piece = b.id; u.mem.chose = t; us.go(u, { x: S.nav.x(c), z: S.nav.z(c), r: 0.15, why: `Going for ${label(b.id)}` }, {});
  us.note(u, 'breach', `Pulling at ${label(b.id)} under ${label(o.id)}`); return true;
}
/** What someone stands on, or, when that is out of reach, the grounded piece nearest them that carries it. */
function holds(us: Units, o: Person): Body | undefined {
  const S = us.sim, f = us.feet(o) - 0.05, low = (b: Body) => S.pos(b)[1] - b.dims[1] / 2, list = S.bodies.filter(b => !b.gone && !b.frame && b.side !== 'raid' && isPiece(b));
  const top = list.find(b => { const q = nearest(S, b, [o.x, f, o.z]); return Math.hypot(q[0] - o.x, q[1] - f, q[2] - o.z) < 0.12; });
  if (!top || low(top) < 1.2) return top;
  const d = (b: Body) => Math.hypot(S.pos(b)[0] - o.x, S.pos(b)[2] - o.z);
  return list.filter(b => low(b) < 0.15 && d(b) < 1.8).sort((a, b) => d(a) - d(b))[0];
}

/** Finds the piece that opens the cheapest way and walks up beside it. */
function chop(us: Units, W: War, u: Person): boolean {
  const S = us.sim, t = S.tick, n = S.nav, B = us.objective(u); let b = u.mem.job === 'chop' || u.mem.job === 'standoff' ? S.body(u.mem.piece as string) : undefined;
  if (b && b.fire > 0.3 && u.type !== 'infernalGolem') { W.muster(u, `Letting ${label(b.id)} burn first`); u.mem.job = 'muster'; u.mem.retry = t + 120; return true; }
  if (b) { // keep at it, unless a friendly stone is about to land there
    const g = u.goal, l = g && W.laneAt(g.x, g.z); if (l) { W.muster(u, `Standing off ${label(b.id)} until ${label(l.id)} has shot`); u.mem.job = 'muster'; return true; }
    // nor when it has rolled or swung away from where he stands: then he looks for what is in the way now
    const q = g && nearest(S, b, [g.x, u.y, g.z]), off = !!q && Math.hypot(q[0] - g.x, q[2] - g.z) > (reach(u)?.hits ?? 1.2) + 0.15;
    if (u.mem.job === 'chop' && !off && (t - (u.mem.chose as number) < 600 || (b.wear > 0.3 && t - Number(u.mem.swung ?? -999) < 2 * HZ))) return true;
  }
  if (u.mem.job === 'stand' && t < (u.mem.retry as number)) { us.note(u, 'breach', 'Watching what falls'); return true; }
  if (t < ((u.mem.retry as number) ?? 0)) return u.mem.job === 'chop' && !!b; u.mem.retry = t + 45 + (u.seed % 20);
  // Match the clearance around the bell used by War.survey for colossi.
  const r = n.path(u.x, u.z, B[0], B[2], u.size === 3 ? 1.6 : 1.05, u.size, u.seed, { through: W.toll(u) }); if (!r.ok || !r.breach.length) { u.mem.retry = t + 120; if (u.mem.job === 'chop' || u.mem.job === 'stand') u.mem.job = ''; return false; }
  b = S.body(r.breach[0]); if (!b) return false; const i = r.cells.findIndex(c => n.blocked[u.size][c] || n.height[c] > u.y), c = r.cells[Math.max(0, i - 1)], comp = W.at(u); if (W.laneAt(n.x(c), n.z(c))) return false;
  // Among posts or under a floor the walk map may not know the ground he stands on. Then he takes no place on top of a post, or on the platform it carries.
  const own = us.cell(u), sure = own >= 0 && !!W.comp[own] && n.height[own] < us.feet(u) + 0.6;
  const was = u.mem.job; u.mem.job = 'chop'; u.mem.piece = b.id; const s = W.beside(u, b, [n.x(c), 0, n.z(c)], k => (W.comp[k] === comp && sure) || ((W.comp[k] === comp || (u.size === 0 && !W.comp[k])) && n.height[k] < Math.max(us.feet(u), n.base[k]) + 0.6)); if (s < 0) { u.mem.job = was; return false; }
  u.mem.chose = t; us.go(u, { x: n.x(s), z: n.z(s), r: 0.15, why: `Going for ${label(b.id)}` }, {}); us.note(u, 'breach', `Going for ${label(b.id)}, the quickest way in`); return true;
}

/** Where the others crawl under something, whoever has an axe would rather cut the way open. He crawls too if there is nothing there an axe can cut. */
function hews(us: Units, W: War, u: Person): boolean {
  if (u.type !== 'axeman' && u.type !== 'orc' || !W.passages[u.size]?.length) return false;
  return chop(us, W, u) || u.mem.job === 'muster' && us.sim.tick < Number(u.mem.retry ?? 0); // it burns, or a stone is on its way to it: he waits for that and does not go beneath it
}

/** A raider on foot with a bow, man or orc. */
const bowman = (o: Person) => o.type === 'bowman' || o.type === 'orcbow';

/** Shield bearers put themselves between the archers and whoever needs it most. */
function screen(us: Units, W: War, u: Person): boolean {
  const S = us.sim, n = S.nav; if (!W.eyes.length) return false; const comp = W.at(u); let best: Person | null = null, bs = 1e9;
  // not one already walking in through a gap: the bearer would stand in it
  for (const o of us.list) { if (o === u || o.side !== 'raid' || !able(o) || o.type === 'shield' || o.state === 'retreat' || o.mem.job === 'go') continue; const c = n.cell(o.x, o.z); if (c < 0 || W.comp[c] !== comp || !W.seen(c)) continue; if (us.list.some(k => k !== u && k.type === 'shield' && k.mem.ward === o.id && k.mem.job === 'screen')) continue; const s = Math.hypot(o.x - u.x, o.z - u.z) - (o.mem.job === 'chop' || o.mem.job === 'fill' ? 6 : o.mem.job === 'ladder' || o.engine ? 5 : bowman(o) || o.type === 'captain' ? 3 : 0) - (u.mem.ward === o.id ? 2 : 0); if (s < bs) { bs = s; best = o; } }
  if (!best || bs > 12) return false; const o = best, c = n.cell(o.x, o.z), k = W.eyes.findIndex((_, i) => W.tileSeenBy(c, i)), e = W.eyes[Math.max(0, k)], d = Math.hypot(e.x - o.x, e.z - o.z) || 1, ok = (x: number, z: number) => { const q = n.cell(x, z); return q >= 0 && !n.blocked[u.size][q] && W.risk(x, z) <= 1; };
  // ahead of where they are going, else as close in front as the ground allows; not tucked in at a post being chopped, which is the gap
  const spot = (o.mem.job === 'chop' ? [[0, 0.95], [0, 0.6]] : [[1.5, 0.95], [0, 0.95], [0, 0.6], [0, 0.35]]).map(([t, r]) => [o.x + o.vx * t + ((e.x - o.x) / d) * r, o.z + o.vz * t + ((e.z - o.z) / d) * r]).find(([x, z]) => ok(x, z)); if (!spot) return false; const [x, z] = spot;
  u.mem.ward = o.id; o.mem.guard = u.id; o.mem.gt = S.tick; u.face = us.eye(e); us.go(u, { x, z, r: 0.25, why: 'Covering a friend' }, {}); W.job(u, 'screen', 'muster', `Holding a shield in front of ${label(o.id)}`); return true;
}

/** Archers first, villagers last. */
const draw = (o: Person) => (isBow(o.type) ? 6 : o.type === 'villager' ? -6 : 0);
/** The one a bowman shoots at. He looks round afresh twice a second. */
export function sight(us: Units, u: Person): Person | undefined {
  // Mounted archers and Dornak riders also use this targeting routine on defense.
  if (u.side === 'home' && us.sim.orders.holdFire) { u.mem.mark = null; return; }
  const S = us.sim; let f = u.mem.mark ? us.find(u.mem.mark as string) : undefined; const sp = shows(u), eye: V3 = [sp[0], u.y + .62, sp[2]], own = u.mem.ride ? [u.mem.ride as string] : undefined /* nobody's own tower is in their way */, can = (o: Person) => o.side !== u.side && !o.b.gone && !o.mem.hidden && !unseen(o, u) && o.state !== 'down' && Math.hypot(o.x - u.x, o.z - u.z) < SIGHT && (S.shots.visible(eye, [shows(o)[0], o.y + 0.25, shows(o)[2]], own) || (!!o.mem.nook && S.shots.visible(eye, [shows(o)[0], o.y + 0.6, shows(o)[2]], own)));
  const first = u.side==='home' ? told(us, u) : null, target = first ? us.find(first) : undefined;
  const fallback = (o: Person) => u.type !== 'crossbow' && isPlated(o.type);
  if (target && !fallback(target) && can(target)) return target;
  if ((S.tick + u.i) % 30 < 6 || !f || (u.side==='home' && !can(f))) { f = us.list.filter(o => o.side !== u.side && !o.b.gone && !o.mem.hidden && o.state !== 'down').sort((a, b) => Number(fallback(a)) - Number(fallback(b)) || Math.hypot(a.x - u.x, a.z - u.z) - draw(a) - Math.hypot(b.x - u.x, b.z - u.z) + draw(b)).find(can); u.mem.mark = f?.id ?? null; }
  return f;
}
// Search nearby walking surfaces only once in a while. A view is useful only
// if the bowman can actually reach that level, including by stairs or ladder.
function takeHeight(us: Units, W: War, u: Person) {
  const S = us.sim, n = S.nav, t = S.tick, feet = us.feet(u);
  if (u.mem.job === 'climbToShoot' && u.goal) {
    const g = u.goal, c = n.node(g.x, g.z, g.y!);
    if (c >= 0 && !n.blocked[u.size][c] && Math.abs(n.height[c] - g.y!) < .45 &&
        t < Number(u.mem.climbUntil) && (u.ok || u.plannedAt < 0)) {
      if (!us.arrived(u, .3) || Math.abs(feet - g.y!) > .5) return true;
    }
    us.go(u, null);
    u.mem.job = '';
    u.mem.scanHeight = t + 120;
  }
  if (t < Number(u.mem.scanHeight ?? 0)) return false;
  u.mem.scanHeight = t + 120 + u.i % 30;
  const foes = us.list.filter(o => o.side !== u.side && able(o) && !o.mem.hidden &&
    !unseen(o, u) && Math.hypot(o.x-u.x,o.z-u.z) < SIGHT + 12);
  if (!foes.length) return false;
  const options: {x:number; y:number; z:number; score:number}[] = [];
  for (let dz = -12; dz <= 12; dz++) for (let dx = -12; dx <= 12; dx++) {
    const base = n.cell(u.x+dx, u.z+dz);
    if (base < 0) continue;
    for (let c = base; c < n.levels*n.n; c += n.n) {
      const y = n.height[c];
      if (!(y > feet + 1.1) || n.blocked[u.size][c] || n.aloft(c) || !W.open[u.size][c]) continue;
      const x = n.x(c), z = n.z(c);
      if (W.risk(x,z) > 1 || us.list.some(o => o !== u && able(o) &&
          ((Math.abs(us.feet(o)-y) < 1 && Math.hypot(o.x-x,o.z-z) < (o.side === u.side ? .9 : 3)) ||
           (o.side === u.side && o.goal?.y !== undefined && Math.abs(o.goal.y-y) < .5 && Math.hypot(o.goal.x-x,o.goal.z-z) < 1)))) continue;
      options.push({x,y,z,score: Math.min(y-feet,6)*2 - Math.hypot(dx,dz)*.45});
    }
  }
  let paths = 0;
  for (const {x,y,z} of options.sort((a,b) => b.score-a.score).slice(0,24)) {
    const eye: V3 = [x,y+u.hh+u.r+.62,z];
    if (!foes.some(o => Math.hypot(o.x-x,o.z-z) < SIGHT && S.shots.visible(eye,[o.x,o.y+.25,o.z],[o.id]))) continue;
    const route = n.path(u.x,u.z,x,z,.3,u.size,u.seed,{ y0:feet,y1:y,shun:true });
    if (!route.ok || route.cells.length > 26/CELL) {
      if (++paths >= 4) break;
      continue;
    }
    us.go(u,{x,y,z,r:.3,why:'Climbing to a firing position'});
    u.mem.climbUntil = t + 900;
    W.job(u,'climbToShoot','seek','Taking high ground for a clear shot');
    return true;
  }
  return false;
}

/** Bowmen find a place that sees an archer but few archers see, then shoot. */
function shootFrom(us: Units, W: War, u: Person, open: boolean): boolean {
  const S = us.sim, t = S.tick, n = S.nav;
  if (open && !u.mem.ride && (bowman(u) || u.type === 'crossbow') && takeHeight(us,W,u)) return true;
  if (open && us.feet(u) < 1.1 && W.wall[n.cell(u.x, u.z)] < 1.3) { if (u.mem.job === 'shoot') u.mem.job = ''; return false; } // never stop in a doorway
  const f = sight(us, u);
  if (f && u.mem.job === 'shoot') { u.mem.calm = t; return true; }
  if (f && (open || ((us.arrived(u, 0.6) || !u.goal) && (u.mem.chose !== undefined || !W.eyes.length)))) { u.mem.calm = t; us.go(u, { x: u.x, z: u.z, r: 0.5, why: 'Shooting' }, {}); W.job(u, 'shoot', 'shoot', `Shooting at ${us.name(f)}`); return true; }
  if (u.mem.job === 'shoot') u.mem.job = ''; if (open && t - ((u.mem.calm as number) ?? t - 400) > 240) return false; // nobody left to shoot at
  if (!W.eyes.length) return false; if (u.mem.job === 'stalk' && t - (u.mem.chose as number) < 300) return true; const comp = W.at(u); let best = -1, bs = 1e9;
  for (let j = 2; j < n.d; j += 4) for (let i = 2; i < n.w; i += 4) { const c = j * n.w + i, k = W.seen(c); if (!k || W.comp[c] !== comp || W.risk(n.x(c), n.z(c)) > 1 || W.wall[c] < WALL_GAP) continue; const x = n.x(c), z = n.z(c); let d = 99; W.eyes.forEach((e, q) => { if (W.tileSeenBy(c, q)) d = Math.min(d, Math.hypot(e.x - x, e.z - z)); }); if (d < 7 || d > 17) continue; const hide = [c - 4, c + 4, c - 4 * n.w, c + 4 * n.w].some(m => m >= 0 && m < n.n && !W.seen(m)); const s = k * 1.2 + Math.abs(d - 12) * 0.25 + Math.hypot(x - u.x, z - u.z) * 0.12 - (hide ? 1.5 : 0) + (us.list.some(o => o !== u && bowman(o) && o.goal && Math.hypot(o.goal.x - x, o.goal.z - z) < 1.2) ? 9 : 0); if (s < bs) { bs = s; best = c; } }
  u.mem.chose = t; if (best < 0) return false; us.go(u, { x: n.x(best), z: n.z(best), r: 0.3, why: 'Looking for a shot' }, {}); W.job(u, 'stalk', 'shoot', 'Moving to where the archers can be hit'); return true;
}

/** Puts a shoulder to a log so that it falls away from them. */
function heave(b: Body, u: Person, speed: number) { const p = b.rb.translation(), d = Math.hypot(p.x - u.x, p.z - u.z) || 1, m = b.rb.mass() * speed; b.rb.applyImpulseAtPoint({ x: ((p.x - u.x) / d) * m, y: 0, z: ((p.z - u.z) / d) * m }, { x: p.x, y: p.y + b.dims[1] * 0.3, z: p.z }, true); }
/** Sends what was cut loose the way of the blow: the upper half of a standing timber, or the longer one of what lies. */
function topple(S: Simulation, b: Body, u: Person) {
  const a = S.body(b.id + 'a'), c = S.body(b.id + 'b'); if (!a || !c || b.kind !== 'log') return;
  const up = S.pos(c)[1] - S.pos(a)[1], stands = Math.abs(up) > 0.35 * b.dims[1]; heave(!stands ? a.dims[1] > c.dims[1] ? a : c : up > 0 ? c : a, u, 2.2);
}

/** Both a blocked raider and one trying to dislodge a raised defender
 * can work the lashings. Recheck them on contact in case an ally helped. */
function pry(us: Units, u: Person, b: Body, at: V3, every: number) {
  if (b.kind !== 'log' || u.type === 'torch') return false;
  const S = us.sim, pull = opening(S, u, b);
  if (!pull) return false;
  if (u.mem.on !== b.id || !u.mem.prying) {
    u.mem.on = b.id; u.mem.prying = 1;
    S.emit('chop', u.id, `${label(u.id)} is pulling loose ${label(b.id)}`, at, { other: b.id, haul: true });
  }
  us.note(u, 'breach', `Pulling loose ${label(b.id)}`);
  const keeps = upright(us, u, b) && !S.links.some(l => l !== pull.link && (l.a === b || l.b === b));
  us.swing(u, keeps && pull.remaining <= pull.effort ? HEAVES : every, ANIM.haul, () => {
    if (haul(S, u, b, pull, keeps)) {
      if (keeps) { uproots(us, u, b); return; }
      u.mem.haulUntil = Number(u.mem.swing) + Number(u.mem.every);
      u.mem.retry = S.tick + 60; u.mem.job = 'stand';
    }
  });
  return true;
}

function act(us: Units, W: War, u: Person) {
  const S = us.sim, t = S.tick, j = u.mem.job;
  if (u.type==='axeman' && S.cartTracks.length && j!=='fight' && j!=='chop' && !u.engine && !u.climb && !u.seat) {
    const fx=Math.sin(u.yaw), fz=Math.cos(u.yaw);
    const rail=railPose(S.cartTracks,u.x,u.y-u.hh-u.r,u.z,fx,fz,1.74);
    if (rail?.vault) {
      const {track,across,spacing,bay,height}=rail;
      const gap=Math.abs(across)-spacing, dir=-Math.sign(across);
      const b=S.body(track.id);
      if(b && gap>.04 && gap<.88 && (fx*track.co-fz*track.si)*dir>.32 &&
          !S.machines.state(track.id)?.brokenRails?.includes(bay)) {
        const pos:V3=[u.x+dir*track.co*gap,u.y-u.hh-u.r+height,u.z-dir*track.si*gap];
        u.face=pos;
        us.root(u);
        us.note(u,'breach','Chopping rail section '+(bay+1));
        us.swing(u,54,ANIM.strike,()=>{
          S.exchange({tick:t,from:u.b.slot,to:b.slot,result:'chop',bash:false,pos});
          S.machines.chopRail(track.id,bay,u.id,pos);
        });
        return;
      }
    }
  }
  if (j === 'fight') {
    const f = us.find(u.mem.foe as string);
    if (!f || f.b.gone || f.state === 'down') return;
    const gap = Math.hypot(f.x - u.x, f.z - u.z);
    if (u.type === 'troll') {
      if (gap <= 2.14) sweep(us, u, f);
      return;
    }
    if (lies(f) ? clear(f, u.x, u.z).d > SKIRT : gap >= 1.35) return;
    if (isBlade(u.type) || u.type === 'mason') strike(us, u, f);
    else raiderStrike(us, u, f);
  } else if (j === 'batter') {
    const b = S.body(u.mem.piece as string);
    if (!b || b.gone) return;
    const here = us.at(u), q = nearest(S, b, here);
    u.face = q;
    if (Math.hypot(q[0] - u.x, q[1] - u.y, q[2] - u.z) > .95) return;
    us.root(u); us.note(u, 'breach', `Battering ${label(b.id)}`);
    us.swing(u, 60, ANIM.strike, () => {
      if (!S.shots.sees(here, q, [b.id])) return;
      if (u.mem.on !== b.id) {
        u.mem.on = b.id;
        S.emit('chop', u.id, `${label(u.id)} is battering ${label(b.id)}`, b.kind === 'log' ? nearest(S, b, [u.x, us.feet(u) + .3, u.z]) : q, { other: b.id });
      }
      S.exchange({ tick: t, from: u.b.slot, to: b.slot, result: 'chop', bash: false, pos: q });
      const at = b.kind === 'log' ? nearest(S, b, [u.x, us.feet(u) + .3, u.z]) : q;
      if (wallStone(b)) {
        hitStone(S, b, .12 * S.T.chopRate / 6, u.id, 'Battered down', at);
        return;
      }
      const force = b.kind === 'stone' ? .12 : .5;
      if (S.damage(b, force * S.T.chopRate / chopTime(b, 0), u.id, 'Battered down', at)) topple(S, b, u);
    });
  } else if (j === 'chop') {
    const b = S.body(u.mem.piece as string); if (!b || !u.goal) return; const q = nearest(S, b, [u.x, u.y, u.z]), d = Math.hypot(q[0] - u.x, q[2] - u.z); u.face = q; if (d > (reach(u)?.hits ?? 1.2) || Math.hypot(u.goal.x - u.x, u.goal.z - u.z) > 0.45) return;
    const giant = u.type === 'siegeGiant', club = armed(u), big = cutsStone(u), long = fells(u, b);
    /** Low on a standing post, high on a hanging one. */
    const spot = () => { const base = b.kind === 'log' ? nearest(S, b, [u.x, -9, u.z])[1] : 0; return nearest(S, b, [u.x, giant && !club && base < .2 ? .5 : big ? 1.15 : base > 0.2 ? 2.1 : long ? CUT : 0.3, u.z]); };
    us.root(u);
    if (pry(us, u, b, q, chopTicks(u))) return;
    const every = long ? HEW : chopTicks(u);
    const action = giant ? club ? 'clubbing' : 'pounding on' : big ? 'smashing' : 'chopping';
    if (u.mem.on !== b.id || u.mem.prying) {
      u.mem.on = b.id; u.mem.prying = 0;
      S.emit('chop', u.id, `${label(u.id)} is ${action} ${label(b.id)}`, b.kind === 'log' && u.type !== 'torch' && !giant ? spot() : q, { other: b.id });
    }
    us.note(u, 'breach', `${action[0].toUpperCase() + action.slice(1)} ${label(b.id)}`);
    if (u.type === 'torch') { us.swing(u, 80, ANIM.strike, () => light(us, u, b)); return; }
    us.swing(u, every, giant ? club ? CLUBS.breach : CLUBS.pound : ANIM.strike, () => {
      const pos = spot(), force = breachForce(u, b) * every / chopTicks(u);
      if (u.type === 'pitLord') S.emit('infernal', u.id, 'A royal seal scorched the earth', [pos[0], us.feet(u), pos[2]], { infernal: 'stamp' });
      S.exchange({ tick: t, from: u.b.slot, to: b.slot, result: 'chop', bash: false, pos });
      if (club) clubImpact(us, u, 'wall', b.rb.isFixed() ? Infinity : b.rb.mass(), pos, arr(b.rb.velocityAtPoint(v(pos))));
      if (u.type === 'infernalGolem' && isWooden(b) && !b.frame && !b.fire) S.fire.ignite(b, u.id, pos);
      if (wallStone(b)) {
        const dx = pos[0] - u.x, dz = pos[2] - u.z, k = 380 * force / (Math.hypot(dx, dz) || 1);
        if (hitStone(S, b, force * S.T.chopRate / 6, u.id, 'Smashed', pos, [dx * k, 0, dz * k])) {
          u.mem.retry = t + 60; u.mem.job = 'stand';
        }
        return;
      }
      if (S.damage(b, force / chopTime(b, 0) * S.T.chopRate, u.id, big ? 'Smashed' : 'Chopped', pos)) { u.mem.retry = t + 60; u.mem.job = 'stand'; topple(S, b, u); } else if (b.kind === 'log' && !S.links.some(l => l.a === b || l.b === b)) heave(b, u, 1.8);
    });
  } else if (j === 'clear') W.clearing.act(u);
  else if (j === 'fill') W.filling.act(u);
  else if (j === 'pull') {
    const b = S.body(u.mem.piece as string); if (!b || b.gone) { u.mem.job = ''; return; } const q = nearest(S, b, [u.x, u.y, u.z]); if (Math.hypot(q[0] - u.x, q[2] - u.z) > 1.2) return;
    us.root(u); u.face = q;
    if (pry(us, u, b, q, 60)) return;
    us.note(u, 'breach', `Pulling at ${label(b.id)}`);
    us.swing(u, 60, ANIM.strike, () => heave(b, u, brawny(u.type) ? 3 : u.type === 'imp' ? .8 : 1.2)); // shoves it away from them
  } else if (j === 'raze') {
    const b = S.body(u.mem.piece as string); if (!b) { u.mem.job = ''; return; } const q = nearest(S, b, [u.x, u.y, u.z]); if (Math.hypot(q[0] - u.x, q[2] - u.z) > 1.25) return; us.root(u); u.face = q; if (u.mem.loot) { us.note(u, 'breach', `Grabbing what lies on ${label(b.id)}`); us.swing(u, 130, ANIM.repair, () => { u.mem.job = ''; S.realm!.steal(u); }); return; } us.note(u, 'breach', `${u.type === 'torch' ? 'Setting fire to' : 'Wrecking'} ${label(b.id)}`);
    if (u.type === 'torch') us.swing(u, 80, ANIM.strike, () => light(us, u, b)); else us.swing(u, 58, ANIM.strike, () => { S.damage(b, (0.9 / chopTime(b, 0)) * (fist(u) ? 1.25 : brawny(u.type) ? 2.5 : u.type === 'axeman' || u.type === 'orc' || u.type === 'hellsmith' ? 1 : 0.55) * S.T.chopRate, u.id, 'Pulled down'); });
  } else if (j === 'sack') { const e = S.engines.find(u.mem.piece as string); if (e && e.alive) { const q = nearest(S, e.b, [u.x, u.y, u.z]); if (Math.hypot(q[0] - u.x, q[2] - u.z) < 1.2) { us.root(u); us.swing(u, 60, ANIM.strike, () => S.engines.damage(e, e.maxHp / 12, u.id, 'Wrecked')); } } }
  else if (j === 'shoot' && u.type === 'crossbow' && reload(us, u)) { const o = us.find(u.mem.mark as string); if (o) u.face = [o.x, o.y, o.z]; }
  else if (j === 'shoot') { const f = us.find(u.mem.mark as string); if (f && !f.b.gone && f.state !== 'down') { if (u.type !== 'bowman' && u.type !== 'orcbow' || !u.goal || Math.hypot(u.x - u.goal.x, u.z - u.goal.z) > 1.2 || !shelter(us, u, [u.goal.x, 0, u.goal.z], f.id, [f.x, f.y + .15, f.z])) us.root(u); u.face = [f.x, f.y, f.z]; const d = Math.hypot(f.x - u.x, f.z - u.z), up = Math.max(0, f.y - u.y); us.swing(u, (u.type === 'crossbow' ? SPAN.aim * HZ : u.type === 'archer' ? 2.88 * HZ : 190) / S.T.fireRate, ANIM.shoot, () => { if (us.loose(u, [f.x, f.y + 0.15, f.z], f, aimError('raid', d) * (1 + up * 0.15)) && u.type === 'crossbow') loosed(us, u); }); } }
  else if (j === 'screen') { if (Math.hypot(u.vx, u.vz) < 0.6) { u.pose = ANIM.shield; u.poseT = 0.5; } }
  else if (j === 'muster' && u.type === 'shield' && W.eyes.length) { u.pose = ANIM.shield; u.poseT = 0.5; u.face = us.eye(W.eyes[0]); }
  if (j === 'ladder' || j === 'muster') us.ladders.hold(u);
}
