import { rise, WHEELS } from './hills.ts';
import { spendShot } from './ammunition.ts';
// Siege engines on both sides: their bodies, hands, harm and wreckage.
// Aiming and throwing live in engine-throw.ts, rams and towers in engine-roll.ts.
import { HOT } from './fire.ts';
import { HANDS, habit, boxObb, docks, rolls, groundUnder, isBow, label, type EngineSpec, type EngineType, type Q4, type V3 } from './model.ts';
import { ZUP, add, axisQ, dist, qmul, rot, sub, v, yawQ } from './math.ts';
import { ENGINE, HZ, SEATS, SETTLE, tickOf, timeOf } from './tune.ts';
import { able, type Person } from './units.ts';
import type { Blow, Body, Simulation } from './sim.ts';
import { Throw, type Pick, type Swinging } from './engine-throw.ts';
import { pelted, vast } from './golem.ts';
import { carry, garrison, spill, strength } from './bastion.ts';
import { ramHands, ramSeat } from './ramCrew.ts';
import { NEARER } from './bastion-plan.ts';
import { towerBuild, handsOf, isTower } from './belfry.ts';
import { nearest } from './raiders.ts';
import { Roll, type Course } from './engine-roll.ts';

/** Ground a loaded engine is about to hit. `eta` is the landing tick. People keep `r` clear of `to`, and of the line for flat shots. */
export interface Lane { id: string; side: 'raid' | 'home'; from: V3; to: V3; r: number; flat: boolean; eta: number }
export interface Engine {
  id: string; b: Body; type: EngineType; side: 'raid' | 'home'; hp: number; maxHp: number; alive: boolean;
  /** hands needed to work it, and who has the job. People fill `crew`; engines.ts reads who is actually at a seat. */
  need: number; crew: string[];
  /** Own seed, and the order it came in. */
  i: number; spec: EngineSpec | null;
  /** Standing places, from the middle of the engine. */
  spots: V3[];
  /** Tick its crew arrives, and whether they have. */
  due: number; came: boolean;
  /** 0 nobody is working it, 0.5 to 1 how fast it goes. */
  rate: number; idle: number;
  /** Engine bearing relative to the fixed stand, in radians. */
  traverse?: number;
  training?: Pick | null;
  /** Throwing: work cycle, locked shot and ranging history. */
  work: number; pick: Pick | null; next: number; shots: number; near: V3 | null; ranged: number; held: number; /** ticks it has waited for smoke to clear */ veil: number; told: number;
  /** Last piece aimed at, and how many shots stone has shrugged off. */
  last: string | null; baffled: number;
  /** The last target as it was when the shot was chosen. */
  mark: { p: V3; wear: number; shots: number } | null;
  /** A volley on its way out: how many crossbows have shot, and the heading they were laid on. */
  burst: { n: number; to: V3; marks: V3[]; next: number } | null;
  /** How much further than it looks the crew winds, and how far round it lays: what the shots so far have taught it. */
  trim: { far: number; side: number };
  swinging: Swinging | null;
  /** Recoil still to be passed on, spread over a few ticks. */
  kick: { n: number; j: V3 } | null;
  course: Course | null;
  /** Forward limit of the approach. Artillery can set up sooner. */
  haul?: number;
  /** Rock pile: rocks tipped, and when last. */
  used: number; tipped: number; tilt: number;
  /** Falling speed before the physics step. */
  drop: number;
  /** Harm taken by each part so far. */
  hits: number[];
}
/** Hits from a 60 kg stone it stands, roughly. Also how many posts' worth of chopping it takes. */
export const TOUGH: Record<EngineType, number> = { catapult: 2.6, trebuchet: 4.5, ballista: 1.6, mangonel: 2.2, volley: 2, rocks: 1.5, ram: 3.5, tower: 5.5, bastion: 12 };
export { HANDS };
/** What can break off, one bit each: 1, 2, 4. A part goes when hits on it add up to BREAK of the engine's strength. */
export const PARTS: Record<EngineType, string[]> = { tower: ['its top floor and ramp', 'the hides on its front', 'two wheels'], bastion: ['its roof and ramp', 'the stone on its front', 'two wheels'], ram: ['its roof', 'its beam', 'two wheels'], catapult: ['its arm'], trebuchet: ['its arm'], ballista: ['its bow'], mangonel: ['its arm'], volley: ['its crossbows'], rocks: [] };
const BREAK = 0.5, /** an arm is all an engine has, so it holds longer */ ARM = 0.7;
const HIT = 470, SHOT = 1.5; // N s that count as one hit; a stone or bolt striking an engine square does half again what its push alone would
export const ROCKS = { n: 8, mass: 28, reach: 2.2, drop: 1.2, gap: 72 };

export class Engines {
  sim: Simulation; list: Engine[] = []; throwing: Throw; rolling: Roll; private byBody = new Map<Body, Engine>(); private roofs = new Map<Engine, number>(); private strays: { u: Person; at: [number, number]; side: number; /** on the way out to wreck this one */ to?: Engine; /** or to this place, so near to it, as of this tick */ spot?: [number, number, number]; as?: number }[] = [];
  constructor(sim: Simulation) {
    this.sim = sim; this.throwing = new Throw(this); this.rolling = new Roll(this);
    for (const b of sim.bodies) if (b.kind === 'engine') this.enlist(b, b.type as EngineType, 'home', null);
    for (const s of sim.s.engines ?? []) { const e = this.raise(s.from === undefined ? s : { ...s, z: s.from }); if (s.from !== undefined) { e.haul = s.z; e.spec = s; } }
  }
  /** A home engine put up while the siege runs. */
  mount(b: Body) { this.enlist(b, b.type as EngineType, 'home', null); }
  private brought = 0;
  /** Another one for the raiders. They haul it in from the road, or it stands there already. */
  bring(type: EngineSpec['type'], x: number, z: number, haul: boolean, crew?: number, garrison?: number, hot?: true, storeys?: number): Engine {
    const S = this.sim, e = this.raise({ id: `${type}-${100 + ++this.brought}`, type, x, z: haul ? Math.max(z, Math.min(z + 15, S.s.yard.z1 + 28)) : z /* the ground ends at 32 */, yaw: 180, t: timeOf(S.tick), aim: habit(type), crew: crew ?? handsOf(type, storeys), garrison, hot, storeys });
    if (haul) e.haul = z; return e;
  }
  private roll(e: Engine) {
    const rb = e.b.rb, p = rb.translation(), z = p.z - 1.5 / HZ;
    if (z <= e.haul! || this.throwing.reachesBell(e)) { e.haul = undefined; return; }
    const q = rb.linvel();
    rb.setTranslation({ x: p.x, y: this.sim.s.hills ? Math.max(p.y, rise(this.sim.s, p.x, z) + e.b.dims[1] / 2) : p.y, z }, true);
    rb.setLinvel({ x: 0, y: Math.min(0, q.y), z: 0 }, true);
    rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    e.work = Math.min(e.work, 0.3);
    e.b.home = this.sim.pos(e.b);
  }
  private raise(s: EngineSpec): Engine {
    const S = this.sim, tall = isTower(s.type) ? towerBuild(s.type, s.storeys) : undefined, E = tall ?? ENGINE[s.type], d = E.dims, B = S.s.bell, yaw = s.yaw === undefined ? Math.atan2(B[0] - s.x, B[2] - s.z) : (s.yaw * Math.PI) / 180;
    // a home ballista may already carry the same name
    let id = s.id, n = +(s.id.split('-')[1] ?? 1); while (S.body(id)) id = `${s.type}-${++n}`;
    const y = groundUnder(boxObb({ c: [s.x, 0, s.z], h: [d[0] / 2, 1, d[2] / 2] }), S.s.terrain) + d[1] / 2;
    const wheels = rolls(s.type), b = S.make(id, null, 'engine', d, [s.x, y, s.z], yawQ(yaw), false, { mass: E.mass, type: s.type, side: 'raid', friction: wheels ? 0.02 : undefined, ...(s.hot && { hot: true as const }), ...(tall && s.storeys && { storeys: tall.storeys }) }), e = this.enlist(b, s.type, 'raid', s);
    if (wheels) b.col.setFrictionCombineRule(S.R.CoefficientCombineRule.Min);
    if (wheels && S.s.hills) b.col.setCollisionGroups(WHEELS);
    if (S.study) S.study.entered[s.type] = (S.study.entered[s.type] ?? 0) + 1;
    if (s.type === 'ram') { // a roof wide enough to shelter the hands beside it
      const R = S.R, c = S.w.createCollider(R.ColliderDesc.cuboid(1.45, 0.05, d[2] / 2).setTranslation(0, d[1] / 2 + 0.17, 0).setDensity(0).setFriction(0.5).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(250), b.rb);
      S['byCol'].set(c.handle, b); this.roofs.set(e, c.handle);
    }
    if (s.type === 'bastion') { // the spiked roof. Between it and the parapet the gallery is open
      const R = S.R, c = S.w.createCollider(R.ColliderDesc.cuboid(1.4, 0.5, 1.5).setTranslation(0, 7.05 + tall!.rises - d[1] / 2, 0).setDensity(0).setFriction(0.5).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(250), b.rb);
      S['byCol'].set(c.handle, b); this.roofs.set(e, c.handle);
    }
    return e;
  }
  private enlist(b: Body, type: EngineType, side: 'raid' | 'home', spec: EngineSpec | null): Engine {
    const tall = isTower(type) ? towerBuild(type, b.storeys) : undefined, [, h, d] = ENGINE[type].dims, maxHp = (tall?.tough ?? TOUGH[type]) * (spec?.hp ?? 1), i = this.list.length;
    const spots: V3[] = side === 'home' ? [[0, -h / 2, -d / 2 - 0.45]] : tall?.spots ?? SEATS(type, side);
    const e: Engine = { id: b.id, b, type, side, hp: maxHp * (1 - b.wear), maxHp, alive: true, need: handsOf(type, b.storeys), crew: [], i, spec, spots, due: !spec || spec.shots?.length ? 0 : tickOf(spec.t ?? 0), came: !spec, rate: 0, idle: -1,
      // Volley carts arrive loaded with 0.6 s to set the lever. Subsequent volleys wind from rest.
      work: type === 'volley' ? 0.96 : type === 'rocks' ? 0.5 : 0, pick: null, next: 0, shots: 0, near: null, ranged: 0, held: 0, veil: 0, told: -9999, last: null, baffled: 0, mark: null, burst: null, trim: { far: 1, side: 0 }, swinging: null, kick: null, course: null, used: 0, tipped: -999, tilt: 0, drop: 0, hits: [0, 0, 0] };
    b.lost ??= 0;
    b.hp = e.hp / maxHp; this.list.push(e); this.byBody.set(b, e); return e;
  }
  find(id: string | null) { return this.list.find(e => e.id === id); }

  before() {
    const S = this.sim;
    for (const e of this.list) {
      if (!e.alive) continue; e.drop = e.b.rb.linvel().y; this.hands(e);
      if (e.haul !== undefined) { this.roll(e); continue; }
      if (e.kick) { e.b.rb.applyImpulse(v(e.kick.j), true); if (--e.kick.n <= 0) e.kick = null; }
      if (rolls(e.type)) this.rolling.drive(e); else if (e.type !== 'rocks') this.throwing.work(e);
    }
    for (const e of this.list) if (e.type === 'bastion' && e.alive) carry(S.units, e);
    this.throwing.fly(); this.lead();
    for (const u of S.units.list) if (vast(u)) pelted(S.units, u);
  }
  after() {
    this.throwing.land();
    for (const e of this.list) {
      if (!e.alive) continue; const up = rot(this.sim.rotation(e.b), [0, 1, 0])[1];
      if (docks(e.type)) this.rolling.keepLink(e);
      e.tilt = up < 0.6 ? e.tilt + 1 : 0; if (e.tilt > 25) { const by = e.b.fresh?.by; this.wreck(e, by && by !== 'ground' ? by : null, 'Lost its footing and tipped over'); }
    }
  }

  // ---- hands ----
  /** Where hand number i stands, in world space, following the engine as it rolls. */
  seat(e: Engine, i: number): V3 {
    const s = e.spots[i] ?? [((i % 3) - 1) * 0.7, -e.b.dims[1] / 2, -e.b.dims[2] / 2 - 1.2 - 0.7 * Math.floor(i / 3)] as V3;
    const at: V3 = e.type === 'ram' && e.crew[i] ? ramSeat(this.sim.units, e, i) : e.type === 'bastion' && this.sim.units.find(e.crew[i])?.type === 'troll' ? [s[0], s[1], s[2] + NEARER] : s;
    return e.b.gone ? add(e.b.home, at) : add(this.sim.pos(e.b), rot(this.sim.rotation(e.b), at));
  }
  private near(e: Engine, i: number, p: V3, feet: number) { const s = this.seat(e, i); return Math.hypot(s[0] - p[0], s[2] - p[2]) < 0.7 && Math.abs(s[1] - feet) < 0.8; }
  private hands(e: Engine) {
    const S = this.sim, U = S.units; if (!e.need) { e.rate = 0; if (e.crew.length) e.crew = e.crew.filter(id => { const u = U.find(id); return !!u && !u.b.gone && u.engine === e.id && able(u) && u.state !== 'retreat'; }); return; }
    if (!e.came && S.tick >= e.due) { e.came = true; for (let k = 0; k < (e.spec!.crew ?? e.need); k++) { const p = this.seat(e, k), u = U.recruit(e.type === 'bastion' ? 'siegeGiant' : 'crew', p[0], p[2]); u.engine = e.id; u.seat = p; e.crew.push(u.id); } if (e.type === 'bastion') garrison(U, e, e.spec!.garrison); }
    // someone who is down, gone or called away leaves a gap. The last in line fills it, so the others keep their places
    for (let k = e.crew.length - 1; k >= 0; k--) { const u = U.find(e.crew[k]); if (u && !u.b.gone && u.state !== 'down' && u.state !== 'retreat' && u.engine === e.id) continue; const last = e.crew.pop()!; if (k < e.crew.length) e.crew[k] = last; }
    if (S.tick % 10 === e.i % 10) for (const u of U.list) if (u.engine === e.id && u.side === e.side && able(u) && u.state !== 'retreat' && !e.crew.includes(u.id)) e.crew.push(u.id);
    const beating = this.beater(e);
    let n = 0;
    e.crew.forEach((id, k) => {
      const u = U.find(id)!;
      if (u.seat) u.seat = this.seat(e, k);
      if (k >= e.need || !able(u) || !this.near(e, k, U.at(u), U.feet(u))) return;
      if (e.type !== 'ram') n++;
      else if (id !== beating && u.seat && !u.mem.armed && !u.mem.holds) n += ramHands(u.type);
    });
    if (e.side === 'home') {
      if (S.tick % 60 === 1) this.homeSpot(e);
      if (!n && U.list.some(u => u.side === 'home' && !isBow(u.type) && u.type !== 'villager' && able(u) && this.near(e, 0, U.at(u), U.feet(u)))) n = 1;
    }
    if (e.type !== 'ram' && beating) n--;
    e.rate = n * 2 >= e.need ? Math.min(1, n / e.need) : 0; if (e.rate && e.type === 'bastion') e.rate *= strength(U, e);
    if (e.rate) { if (e.idle >= 60 && e.came && S.tick > SETTLE + 60) S.emit('manned', e.id, `${label(e.id)} is manned again`, S.pos(e.b)); e.idle = 0; }
    else if (e.came && e.idle >= 0 && ++e.idle === 60 && e.side === 'raid' && !this.throwing.spent(e)) S.emit('manned', e.id, `${label(e.id)} stands idle, ${e.type === 'bastion' ? 'nobody strong enough to push it' : 'too few hands'}`, S.pos(e.b));
  }
  /** Decks are narrow: the gunner stands behind, or on whichever side has floor and room. */
  private homeSpot(e: Engine) {
    const S = this.sim, all = SEATS(e.type, 'home'), p = S.pos(e.b), q = S.rotation(e.b), solid = (c: Parameters<Simulation['bodyOf']>[0]) => S.bodyOf(c)?.kind !== 'unit';
    const ok = all.find(s => {
      const a = add(p, rot(q, s)), floor = [1, 1.22].every(k => { const o = add(p, rot(q, [s[0] * k, s[1], s[2] * k])), hit = S.w.castRay(new S.R.Ray({ x: o[0], y: o[1] + 0.4, z: o[2] }, { x: 0, y: -1, z: 0 }), 0.75, true, undefined, undefined, undefined, e.b.rb, solid); return !!hit && hit.timeOfImpact > 0.05; });
      return floor && !S.w.intersectionWithShape({ x: a[0], y: a[1] + 1.05, z: a[2] }, { x: 0, y: 0, z: 0, w: 1 }, new S.R.Capsule(0.6, 0.25), undefined, undefined, undefined, e.b.rb, solid);
    });
    e.spots = [ok ?? all[0]];
  }
  /** Lets the crew go. Raiders among them join the attack. */
  /** Crews let go outside the yard have no ground there to plan a route on. They are led straight to its edge, seat by seat, and stepped aside when something is in the way. */
  /** Somebody of the castle goes on from the edge of the yard, straight to an engine that stands beyond it. */
  sortie(u: Person, e: Engine) { if (!this.strays.some(s => s.u === u)) this.strays.push({ u, at: [u.x, u.z], side: 0, to: e }); }
  /** Out past the edge to somewhere, asked for again on every tick. */
  venture(u: Person, spot: [number, number, number]) { let s = this.strays.find(s => s.u === u); if (!s) this.strays.push(s = { u, at: [u.x, u.z], side: 0 }); s.to = undefined; s.spot = spot; s.as = this.sim.tick; }
  outside(u: Person) { return this.strays.some(s => s.u === u); }
  private lead() {
    const S = this.sim, Y = S.nav.yard, near = (x: number, a: number, b: number) => Math.max(a + 0.4, Math.min(b - 0.4, x));
    this.strays = this.strays.filter(s => {
      const u = s.u; if (u.engine) return false; if (u.b.gone || u.state === 'down') { u.seat = null; return false; } if (!able(u)) { u.seat = null; return true; } const [x, y, z] = S.units.at(u); if (s.to && (!s.to.alive || u.mem.job !== 'raid' || !(S.orders.sally || u.mem.attack === s.to.id))) s.to = undefined; const spot = s.as === S.tick ? s.spot : undefined; if (!s.to && !spot && S.nav.cell(x, z) >= 0) { u.seat = null; u.plannedAt = -1; u.next = S.tick + 1; return false; }
      if (S.tick % 60 === 0) { s.side = Math.hypot(x - s.at[0], z - s.at[1]) < (spot ? .6 : 0.3) ? (s.side > 0 ? -1 : 1) : 0; s.at = [x, z]; }
      if (spot && Math.hypot(spot[0] - x, spot[1] - z) <= spot[2]) { u.seat = null; S.units.root(u); return true; }
      const to: V3 | undefined = spot ? [spot[0], y, spot[1]] : s.to && nearest(S, s.to.b, [x, y, z]); if (to && !spot && Math.hypot(to[0] - x, to[2] - z) < 1.05) { u.seat = null; return true; } const dx = (to ? to[0] : near(x, Y.x0, Y.x1)) - x, dz = (to ? to[2] : near(z, Y.z0, Y.z1)) - z, d = Math.hypot(dx, dz) || 1, ax = dx / d, az = dz / d; u.seat = [x + ax * 0.6 + az * s.side * 0.9, y, z + az * 0.6 - ax * s.side * 0.9]; return true;
    });
  }
  /** A docked engine on fire, its crew gone and nobody at the flames yet. */
  ablaze(p: V3, range: number) { return this.list.find(e => e.side === 'raid' && e.alive && !e.need && !e.crew.length && e.b.fire > 0.05 && e.b.fire < HOT && dist(this.sim.pos(e.b), p) < range); }
  /** The one in the crew who beats out the flames while the rest carry on. */
  beater(e: Engine): string | null { return e.b.fire > 0.02 && e.b.fire < HOT && (e.crew.length > 1 || !e.need) ? e.crew.findLast(id => this.sim.units.find(id)?.seat) ?? null : null; }
  dismiss(e: Engine) { for (const id of e.crew) { const u = this.sim.units.find(id); if (u && u.engine === e.id) { u.engine = null; u.seat = null; u.pose = 0; u.plannedAt = -1; u.next = this.sim.tick + 1; if (u.b.gone || u.side !== 'raid') continue; const p = this.sim.units.at(u); if (this.sim.nav.cell(p[0], p[2]) < 0) this.strays.push({ u, at: [p[0], p[2]], side: 0 }); } } e.crew = []; e.rate = 0; }
  /** Nearest engine with a conventional vacancy. Rams allocate weighted places as a group. */
  vacancy(side: 'raid' | 'home', p: V3, range: number, type?: 'bastion'): Engine | null {
    let best: Engine | null = null, bd = range; for (const e of this.list) { if (!e.alive || e.side !== side || (e.type === 'bastion') !== (type === 'bastion') || e.type === 'ram' || !e.came || e.crew.length >= e.need || this.throwing.spent(e)) continue; const d = dist(this.sim.pos(e.b), p); if (d <= bd) { bd = d; best = e; } } return best;
  }
  lanes(): Lane[] { return [...this.throwing.lanes(), ...this.rolling.lanes()]; }
  /** Whether an enemy engine could still do harm. */
  threat() {
    const L = this.sim.units.list; if (this.throwing.lanes().some(l => l.side === 'raid')) return true;
    return this.list.some(e => e.side === 'raid' && e.alive && (!e.came || (e.need > 0 && L.some(u => u.side === 'raid' && !u.b.gone && u.state !== 'down' && u.state !== 'retreat'))));
  }

  // ---- harm ----
  struck(b: Body, f: Blow) {
    const e = this.byBody.get(b), S = this.sim; if (!e?.alive || S.tick < 20) return; const o = S.body(f.by), shot = o?.kind === 'boulder' || o?.kind === 'bolt'; if ((shot && o!.parent === e.id) || o?.kind === 'unit') return;
    // stones and bolts count in full. The floor only counts after a real drop, so a stone landing on top is not felt twice. Falling logs must be heavy
    const under = f.by === 'ground' || f.at[1] < S.pos(b)[1] - b.dims[1] / 2 + 0.12, J = shot ? (f.J > 150 ? f.J * SHOT : 0) : under ? (e.drop < -2.5 ? f.J * 0.6 : 0) : f.J - 250 - (isTower(e.type) ? towerBuild(e.type, b.storeys) : ENGINE[e.type]).mass * 0.6; if (J <= 0) return;
    const from = shot && o!.parent ? o!.parent : f.by, how = shot ? `Struck by a ${o!.kind === 'bolt' ? 'bolt' : 'stone'}${o!.parent ? ` from ${label(o!.parent)}` : ''}` : under ? 'Fell' : `Struck by ${label(f.by)}`;
    if (this.harm(e, J / HIT, from, how)) return; if (!under) this.weaken(e, this.partAt(e, f.at), J / HIT, from, how, f.at);
    if (J > HIT * 0.4) S.emit('hurt', e.id, `${label(e.id)} was damaged`, f.at, { other: from, inferred: how, power: f.J });
  }
  /** Axes, torches and fire. 1 is what it takes to fell a fresh post. Returns true when it was wrecked. */
  damage(e: Engine, amount: number, by: string, how: string): boolean {
    // flames work on the whole frame at once, so size matters less to them
    const why = by === 'fire' ? 'Burnt through' : `${how} by ${label(by)}`; if (this.harm(e, amount, by, why)) return true;
    this.weaken(e, PARTS[e.type].length < 3 ? 0 : by === 'fire' ? 1 : 2, PARTS[e.type].length < 3 || (by === 'fire' && !docks(e.type)) ? 0 : amount, by, why, this.sim.pos(e.b)); return false; // fire takes a tower's hides, axes the wheels
  }
  /** A barrel of powder went up beside it, or on top. */
  blown(e: Engine, amount: number, by: string, how: string, at: V3) { if (!this.harm(e, amount, by, how)) this.weaken(e, this.partAt(e, at), amount, by, how, at); }
  /** Which part a point in the world belongs to, or -1. */
  partAt(e: Engine, at: V3): number {
    const b = e.b, q = this.sim.rotation(b), [, y, z] = rot([-q[0], -q[1], -q[2], q[3]], sub(at, this.sim.pos(b))), [, h, d] = b.dims; if (e.type === 'rocks') return -1;
    if (docks(e.type)) return y > h * 0.2 ? 0 : y < -h * 0.3 ? 2 : z > 0 ? 1 : -1; if (e.type === 'ram') return y > h * 0.2 ? 0 : z > d * 0.3 ? 1 : y < -h * 0.1 ? 2 : 0; return y > -h * 0.1 ? 0 : -1;
  }
  /** An engine that can no longer do what it came for. */
  lame(e: Engine) { const l = e.b.lost ?? 0; return !!(l & (e.type === 'ram' ? 2 : 1)); }
  /** A mason has put it right again. */
  mended(b: Body) { const e = this.byBody.get(b); if (!e?.alive) return; e.hp = e.maxHp * (1 - b.wear); b.hp = e.hp / e.maxHp; b.lost = 0; e.hits = [0, 0, 0]; }
  /** Parts that were already gone when a saved siege goes on. */
  missing(e: Engine, lost: number) { e.b.lost = Number.isInteger(lost) && lost > 0 ? lost & ((1 << PARTS[e.type].length) - 1) : 0; if (this.lame(e)) e.need = 0; }
  private weaken(e: Engine, k: number, amount: number, by: string, how: string, at: V3) {
    const S = this.sim, bit = 1 << k; if (k < 0 || !PARTS[e.type][k] || e.b.lost! & bit || (e.hits[k] += amount) < e.maxHp * (PARTS[e.type].length < 2 ? ARM : BREAK)) return; e.b.lost! |= bit;
    S.emit('part', e.id, `${label(e.id)} lost ${PARTS[e.type][k]}`, at, { other: by, inferred: how });
    if (docks(e.type) && !k) { this.rolling.unlink(e); this.rolling.giveUp(e, e.course, `${label(e.id)} is too low now`, 'Its ramp is gone'); }
    else if (e.type === 'ram' && k === 1) this.rolling.giveUp(e, e.course, `${label(e.id)} has nothing to swing`, 'Its beam is gone');
    else if (this.lame(e) && e.side === 'raid') { e.need = 0; this.dismiss(e); } e.pick = this.lame(e) ? null : e.pick;
    S.later(() => this.shed(e, k, at));
  }
  /** A lost part falls beside the engine as loose wood. */
  private shed(e: Engine, k: number, at: V3) {
    const S = this.sim, b = e.b, [w, h, d] = b.dims; if (b.gone) return; const p = S.pos(b), q = S.rotation(b), lv = b.rb.linvel(), flat = axisQ([1, 0, 0], Math.PI / 2), up: Q4 = [0, 0, 0, 1]; let n = 0;
    const drop = (kind: 'log' | 'board', dims: V3, where: V3, turn: Q4) => { const s = Math.sign(where[0]) || 1, r = (m: number) => S.rand(e.i * 61 + k * 7 + n, m) - 0.5, o = S.make(this.rubble(e) + 'hijklmnopqrs'[k * 4 + n++], e.id, kind, dims, add(p, rot(q, where)), qmul(q, turn), false, { cut: [true, true], type: kind === 'log' ? 'post' : 'plank', wear: 0.5 }); o.shifted = true; const out = rot(q, [s * 1.6, 0, r(1) * 2]); o.rb.setLinvel({ x: lv.x + out[0], y: 1 + r(2), z: lv.z + out[2] }, true); o.rb.setAngvel({ x: r(3) * 4, y: r(4) * 3, z: -s * 2 }, true); o.rb.setAngularDamping(1.5); o.rb.setLinearDamping(0.8); // a round arm would roll on and on
    };
    if (e.type === 'bastion' && !k) { this.unroof(e); for (const s of [-1, 1]) { drop('board', [0.9, 0.1, 1.6], [s * (w / 2 + 0.6), h / 2 + 1.4, 0], up); drop('log', [0.16, 1.8, 0.16], [s * (w / 2 + 0.5), h / 2 + 0.6, 0.9], up); } }
    else if (e.type === 'tower' && !k) { // what is left is lower, for stones and arrows too
      b.col.setHalfExtents({ x: w / 2, y: h * 0.35, z: d / 2 }); b.col.setTranslationWrtParent({ x: 0, y: -h * 0.15, z: 0 }); const y = h * 0.36;
      for (const s of [-1, 1]) { drop('board', [0.9, 0.1, 1.4], [s * (w / 2 + 0.6), y, 0], up); drop('log', [0.12, 1.4, 0.12], [s * (w / 2 + 0.5), y - 0.3, 0.9], up); }
    } else if (k === 2) for (const s of [-1, 1]) drop('board', [0.12, 0.7, 0.7], [s * (w / 2 + 0.3), -h / 2 + 0.45, d * 0.3], up);
    else if (docks(e.type)) for (const s of [-1, 1]) drop('board', [0.9, 1.2, 0.07], [s * 0.5, 0, d / 2 + 0.25], up);
    else if (e.type === 'ram' && !k) { this.unroof(e); for (const s of [-1, 1]) for (const z of [-0.8, 0.8]) drop('board', [0.9, 0.07, 1.3], [s * 1.2, h / 2 + 0.35, z], up); }
    else if (e.type === 'ram') drop('log', [0.2, 2.6, 0.2], [0, -h / 2 + 0.3, d / 2 + 1.5], flat);
    else { const L = e.type === 'trebuchet' ? 3 : e.type === 'catapult' ? 1.7 : 1.1; const side = rot([-q[0], -q[1], -q[2], q[3]], sub(at, p))[0] > 0 ? -1 : 1; drop('log', [0.1, L, 0.1], [side * (w / 2 + 0.3), h / 2, 0], flat); } // away from the stone that broke it
  }
  private unroof(e: Engine) { const S = this.sim, c = this.roofs.get(e), roof = c === undefined ? null : S.w.getCollider(c); if (roof) { S['byCol'].delete(c!); S.w.removeCollider(roof, true); this.roofs.delete(e); } }
  harm(e: Engine, amount: number, by: string, how: string): boolean {
    if (!e.alive || !(amount > 0)) return false; e.hp = Math.max(0, e.hp - amount); e.b.hp = e.hp / e.maxHp; e.b.wear = 1 - e.b.hp; if (e.hp > 1e-6) return false; this.wreck(e, by, how); return true;
  }
  wreck(e: Engine, by: string | null, how: string) {
    if (!e.alive) return; const S = this.sim; e.alive = false; e.hp = 0; e.b.hp = 0; e.pick = null; this.dismiss(e); this.rolling.unlink(e); if (e.type === 'bastion') spill(this.sim.units, e);
    S.emit('wrecked', e.id, `${label(e.id)} was wrecked`, S.pos(e.b), { other: by ?? undefined, inferred: how }); S.units.scare(S.pos(e.b), 5, 0.4, 'engine');
    S.later(() => this.scatter(e));
  }
  private rubble(e: Engine) { return this.sim.realm && e.side === 'raid' ? e.id.replace(/^[a-z]+/, 'wreck') : e.id; }
  /** The frame comes apart into logs and boards that lie about like any other rubble. */
  private scatter(e: Engine) {
    const S = this.sim, b = e.b; if (b.gone) return; const p = S.pos(b), q = S.rotation(b), lv = b.rb.linvel(), [w, h, d] = b.dims, roof = this.roofs.get(e); if (roof !== undefined) S['byCol'].delete(roof); S.remove(b);
    const gone = b.lost ?? 0, put = (n: number, kind: 'log' | 'board', dims: V3, at: V3, turn: Q4) => {
      if (gone & 1 && n > 0 && n % 3 === 0) return; // some of it lies about already
      const k = S.make(this.rubble(e) + 'abcdefg'[n], e.id, kind, dims, add(p, rot(q, at)), qmul(q, turn), false, { cut: [true, true], type: kind === 'log' ? 'post' : 'plank', wear: 0.35 }); k.shifted = true; k.fire = b.fire;
      const r = (m: number) => S.rand(e.i * 97 + n, m) - 0.5; k.rb.setLinvel({ x: lv.x + at[0] * 0.5 + r(1), y: lv.y + 0.4, z: lv.z + at[2] * 0.5 + r(2) }, true); k.rb.setAngvel({ x: r(3) * 2, y: r(4) * 2, z: r(5) }, true); k.rb.setAngularDamping(2.5); // so round logs do not roll off across the yard
    };
    if (e.type === 'rocks') { for (let n = 0; n < Math.min(4, ROCKS.n - e.used); n++) S.boulder(add(p, [((n % 2) - 0.5) * 0.45, 0.05, (Math.floor(n / 2) - 0.5) * 0.45]), [0, 0, 0], ROCKS.mass, 'home', e.id); return; }
    const x = w / 2 - 0.16, z = d / 2 - 0.16, flat: Q4 = axisQ([1, 0, 0], Math.PI / 2);
    if (h > 2.5) { // tall frames: four corner posts and the floors between them
      const L = Math.min(3, h * 0.8); [[x, z], [-x, z], [x, -z], [-x, -z]].forEach((c, n) => put(n, 'log', [0.14, L, 0.14], [c[0], (n % 2 ? 1 : -1) * (h - L) * 0.45, c[1]], [0, 0, 0, 1]));
      for (let n = 0; n < (docks(e.type) ? 3 : 2); n++) put(4 + n, 'board', [w - 0.7, 0.12, Math.min(0.9, d - 0.8)], [0, (n - 0.7) * h * 0.3, 0], [0, 0, 0, 1]);
      if (e.type === 'bastion') for (let n = 0; n < 6; n++) S.boulder(add(p, rot(q, [(n % 2 - 0.5) * 1.7, (n / 5 - 0.6) * h * 0.6, (n % 3 - 1) * 0.9])), [lv.x, lv.y, lv.z], 60, 'raid', e.id); // its stones
    } else { // low frames: long rails, a crossbar and the bed
      const L = Math.min(2.6, d - 0.1), y = h / 2 - 0.14; [[x, -y], [-x, -y], [x, y], [-x, y]].forEach((c, n) => put(n, 'log', [0.12, L, 0.12], [c[0], c[1], 0], flat));
      if (w > 1) put(4, 'log', [0.1, w - 0.55, 0.1], [0, y * 0.4, -z * 0.5], ZUP); put(5, 'board', [Math.max(0.3, w - 0.6), 0.1, Math.min(1.2, d - 0.4)], [0, -y * 0.4, 0], [0, 0, 0, 1]);
    }
  }

  // ---- rocks ----
  /** A guard tips a rock from a pile onto a point below. Returns false when the pile is empty or the point is out of reach. */
  tip(e: Engine, at: V3, by: string): boolean {
    const S = this.sim; if (!e.alive || e.type !== 'rocks' || e.used >= ROCKS.n || S.tick - e.tipped < ROCKS.gap) return false;
    const p = S.pos(e.b), dx = at[0] - p[0], dz = at[2] - p[2], D = Math.hypot(dx, dz), base = p[1] - e.b.dims[1] / 2; if (D > ROCKS.reach + 0.05 || base - at[1] < ROCKS.drop) return false;
    // heaved from chest height, so it clears the edge of whatever the pile stands on, and over a parapet or the boards of a hoarding if they are in the way
    const heave = (out: number) => {
      const k = D > 0.1 ? out / D : 0, from: V3 = [p[0] + dx * k, base + 1.35, p[2] + dz * k], T = Math.sqrt((2 * (from[1] - at[1])) / S.T.gravity), vel: V3 = [(at[0] - from[0]) / T, 0, (at[2] - from[2]) / T], bars = (o: V3, v: V3, t: number) => { const hit = this.throwing.obstacle(o, v, [0, 0, 0], t, 0.17, e); return hit && (!hit.b || hit.b.side !== 'raid'); };
      return bars(from, vel, T * 0.9) || (out > 0.3 && bars([p[0], from[1], p[2]], [(from[0] - p[0]) / 0.1, 0, (from[2] - p[2]) / 0.1], 0.1)) ? null : { from, vel };
    };
    const way = heave(0.3) ?? [0.55, 0.75, 0.95].filter(out => out < D).map(heave).find(w => w); if (!way) return false; const { from, vel } = way;
    if (e.side === 'home' && !spendShot(S,'stones',by)) return false;
    e.tipped = S.tick; e.used++; e.b.aux = e.used / ROCKS.n;
    const b = S.boulder(from, vel, ROCKS.mass, 'home', e.id); this.throwing.track(b, by, [0, 0, 0]); S.emit('drop', by, `${label(by)} tipped a rock over the edge`, from, { other: b.id, power: ROCKS.mass }); return true;
  }
}
