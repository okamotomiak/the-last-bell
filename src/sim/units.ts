import { beckoned, damageBelfry, fireproof, impLanded, loadBelfry, showBelfry, takeSoul } from './infernal.ts';
import { joinDraw, plungingShot } from './longbow.ts';
import { bodyCost, RAID_LIMIT } from './armies.ts';
// Everyone on foot, both sides: bodies, walking, climbing, falling, getting up, wounds, nerve and holding the bell.
// What they decide to do lives in raiders.ts and defenders.ts. A brain sets `goal`, `state` and `pose`; this file carries it out.
import { crawlStep, type Crawl } from './crawling.ts';
import { BEAR, BearCombat } from './bearCombat.ts';
import { PackFights } from './packFight.ts';
import { BearDuels } from './bearDuel.ts';
import { SkyDuels } from './skyDuel.ts';
import { animal, weightOfGear, fittings } from './fittings.ts';
import { MOAT, raidBodies, UNIT_SPEC, type Piece, isBlade, isBow, isKnight, isPlated, label, woundOrigin, type Fighter, type Group, type RaiderType, type Unit, type UnitKind, type V3 } from './model.ts';
import { add, arr, axisQ, clamp, dist, hash, len, mul, qa, qmul, qo, sub, v, wrap, yawQ } from './math.ts';
import { HEADROOM, CELL, RADII, SCALE, STEP, WAIT, type NavLink, type PathOptions } from './nav.ts';
import { ANIM, HZ, SETTLE, tickOf, type AgentState } from './tune.ts';
import { SHIELDS } from './shields.ts';
import { frontKick } from './melee.ts';
import { isRoof, type Blow, type Body, type Simulation } from './sim.ts';
import type { Q4 } from './model.ts';
import { War, prey, raiderBrain, raiderInit } from './raiders.ts';
import { defenderBrain, defenderInit, defendersBefore } from './defenders.ts';
import { ARROW, judged } from './shots.ts';
import { CAPTAIN_RADIUS, COMBAT, combatMood, nerveLeft, type Fear } from './morale.ts';
import { tire, tires, weary, running, SPRINT } from './wind.ts';
import { react, shaken, type Resolve } from './panic.ts';
import { HALT } from './volley.ts';
import { Horde, own, tipped } from './horde.ts';
import { Testudos } from './testudo.ts';
import { Formations } from './formations.ts';
import { fells } from './felled.ts';
import { Ladders } from './ladders.ts';
import { bodyKind, gripOf, isLimb, limpOf, lost, pickPart, woundText, type Harm, type Part, type Scar } from './wounds.ts';
import { AURA, readCareer, gain, level, levelText, mods, pending, risenText, GAIN, type Career, type Trade } from './veterans.ts';
import { credit, stopped } from './scouting.ts';
import { isRig } from './commander.ts';
import { aimed, DUCKS, leave, posed, tidy } from './cover.ts';
import { spendShot } from './ammunition.ts';
import { railPose } from './railCrossing.ts';
import { fallHurts, SWIM, claw, ducked, footing, landing, regrip, room, stung, swims, wide, type ClawLink, letOut } from './zombear.ts';
import { battered, clear, collapse, crawls, CRUMBLES, haul, lies, ROOM, maim, partAt, rattle, SPARED, soak, stagger, touch, vast, wrench, type Act } from './golem.ts';
import { thrown } from './bastion.ts';
import { caught, torn } from './limbs.ts';
import { expire, flinch, harness, hide, LIES, perish, pricked, sore, steer, unseat, type Deed } from './dornak.ts';

/** HP a moving load takes: `joules` of it (TUNE.crush) is enough to down a footman. */
export const crushing = (kg: number, speed: number, joules: number) => Math.floor(1.5 * kg * speed * speed / joules);
import { fearless, large } from './morale.ts';
import { airBefore, dazed, flock, flyer, hunting } from './air.ts';
import { evade, mounted, mountUp, rein, rides, ridingIn, saddles } from './saddle.ts';
import { loaded, scorched } from './demolition.ts';
import { awaited, irregularsBefore, jarred, putDownLoad, shard, unseen } from './irregulars.ts';
import { Saps } from './sapping.ts';
import { points } from './pikes.ts';
import { baseSpeed, bodyShape, brawny, FOLK, hulk, isMount, isRaiderKind, unitMass } from './roster.ts';
import { checkTeams, grips } from './takedown.ts';
import { onBack } from './rear.ts';
export { FOLK };
/** Someone who has not found room to stand up for this long crawls to a place that has it, at most so far away. */
/** What a thrown knife is called when it lands (shots.ts), to tell it from a blade in the hand. */
const THROWN = /throwing knife/;
const CRAWLS = 5 * HZ, CRAWL = 2;
/** People whose middle is far above everyone else's: compare feet, not centres. */
/** Too tall for a moat to drown: they climb back out. */
const wades = (u: { type: string }) => brawny(u.type) || u.type === 'golem' || u.type === 'infernalGolem';
export const tall = (u: { type: string }) => u.type === 'troll' || u.type === 'siegeGiant' || u.type === 'infernalGolem' || u.type === 'pitLord' || vast(u);
/** Collision groups: solid to everything, or to everything but other people. */
const SOLID = 0x0001ffff, THIN = 0x0002fffe,
  /** settled zombie bodies: falling bodies land on them, walkers and the pile itself pass through */
  DEAD = 0x0008fffe, PILE = 0x0002fff4 /* nor one another: they lie tangled */, KEEP = 48;
export interface Goal { x: number; z: number; /** height to stand at, where a place has two levels */ y?: number; /** stop this close */ r: number; why: string }
interface Bank { x: number; z: number; nx: number; nz: number; shift: number; start: number }
export interface Person {
  i: number; b: Body; id: string; side: 'raid' | 'home'; type: RaiderType | UnitKind; hp: number; maxHp: number;
  size: number; r: number; hh: number; mass: number; seed: number; state: AgentState; reason: string; since: number;
  /** Where the brain wants to be. null means stay put, except raiders, who head for the bell. */
  goal: Goal | null; path: number[]; pi: number; ok: boolean; pathCost: number; pathOpt: PathOptions; plannedAt: number;
  /** Only set on workshop recruits. Each walks the same line at their own pace. */
  testRoute?: { points: V3[]; next: number };
  /** over a rail, or over a stone, which ends `end` higher than it began */
  crawl?: Crawl;
  vault?: {start: number; duration: number; floor:number; rise:number; dx:number; dz:number; end?:number};
  /** Landing mark locked at the start of the belfry windup. */
  castAt?: V3;
  /** What a golem has committed to. */
  act?: { kind: Act; start: number; yaw: number; hit: boolean; /** how high above its feet the blow goes, for something over its head */ high?: number };
  /** The same for a Dornak. */
  deed?: { kind: Deed; start: number; yaw: number; hit: boolean };
  next: number; decide: number; pace: number; face: V3 | null; yaw: number; pose: number; poseT: number;
  /** Shared progress in solo seconds, and this tick's contribution after checking reach. */
  cap: number; ringRate?: number;
  stress: number; nerve: number; stamina: number; stuck: number; px: number; pz: number; lean: number; air: number; told: number; lost: number;
  /** A fixed standing place that may move, such as a spot behind a ram. While set and near, they walk straight to it. */
  seat: V3 | null;
  /** Engine they work, if any. */
  engine: string | null;
  /** Speed multiplier for this tick, set by traps and mud. Returns to 1 by itself. */
  slow: number;
  /** Wounds so far, the speed they leave and how long a blow takes with them. mood is the last value told. */
  wounds: Scar[]; limp: number; grip: number; mood: number;
  /** Fright by what caused it, and the largest of them. Only told, never used in a decision. */
  fears: Partial<Record<Fear, number>>; dread?: Fear;
  from: { p: V3; q: Q4; /** where he drags himself to first */ to?: V3 } | null; climb: { link: NavLink; d: number; /** where they stepped on */ x: number; z: number } | null; home: V3; hold: number;
  /** Centre and speed at the start of this half tick, so nobody has to ask the physics engine again. */
  x: number; y: number; z: number; vx: number; vz: number;
  /** Name of the ladder or ramp their route leads over, if any. */
  via: string | null;
  /** Scratch space for the brains. */
  resolve?: Resolve;
  leap?: { start: number; duration: number };
  sweep?: { start: number; duration: number; yaw: number; hit: boolean };
  equipment?: UnitKind;
  career?: Career;
  contributors?: Map<Person,number>;
  mem: Record<string, number | string | null | undefined>;
  /** The wall a zombie bear is running to. */
  route?: ClawLink;
  /** Last firm footing before a plunge, and the way back while in the water. */
  bank?: number;
  wadingBack?: Bank;
  /** What has struck a golem, when it last touched, and the most it brought. */
  blows?: Map<string, { t: number; force: number; harm: number }>;
}
const UP = new Set<AgentState>(['fallen', 'recovering', 'down', 'climb']);
export const able = (u: Person) => !UP.has(u.state) && !u.b.gone;

export class Units {
  readonly bears=new BearCombat(); readonly duels=new BearDuels(); readonly packs=new PackFights(); readonly skies=new SkyDuels();
  /** calls already used, and knights still on their way in */ calls = { horn: 0, eagle: 0 }; relief?: { x: number; z: number; abreast: 1 | 3; left: number }; get lastArrival() { return this.lastWave; }
  horde?: Horde; /** ropes hanging from walls, by who threw the hook */ lines = new Map<string, import('./irregulars.ts').Line>(); saps = new Saps(this); testudos = new Testudos(this); ranks = new Formations(this);
  private captains: Person[] = [];
  list: Person[] = []; /** zombie bodies that have come to rest, oldest first */ corpses: Person[] = []; sim: Simulation; ladders: Ladders; war: War; private byBody = new Map<Body, Person>(); private spawned = 0; private born = 0; private named: Record<string, number> = {}; private lastWave: number;
  private largeWave: boolean;
  private readonly placedIds: Set<string>;
  constructor(sim: Simulation) {
    this.placedIds = new Set(sim.bp.units?.map(u => u.id));
    this.largeWave = sim.s.groups.reduce((sum,g) => sum + g.count * raidBodies(g.type), 0) > 45;
    this.sim = sim; this.ladders = new Ladders(sim, this); this.war = new War(sim, this); this.lastWave = Math.max(0, ...sim.s.groups.map(g => tickOf(g.t) + Math.ceil(g.count / 3) * 24));
    for (const u of sim.bp.units ?? []) this.join(u);
    for (const p of sim.bp.pieces) if (!p.inactive && animal(p.gear?.kind)) this.release(p);
  }
  get raiders() { return this.list.filter(u => u.side === 'raid'); }
  get home() { return this.list.filter(u => u.side === 'home' && !u.b.animal && !isMount(u.type)); }
  name(u:Person) { return u.b.animal ? fittings[u.b.animal].label + ' ' + u.id.split('-')[1].padStart(2,'0') : label(u.id); }
  of(b: Body) { return this.byBody.get(b); }
  find(id: string) { return this.list.find(u => u.id === id); }
  at(u: Person): V3 { return this.sim.pos(u.b); }
  feet(u: Person) { return u.crawl ? this.sole(u) : u.b.rb.translation().y - u.hh - u.r; }
  /** The lowest point of someone, standing or lying. */
  sole(u: Person) { const q = u.b.rb.rotation(); return u.b.rb.translation().y - u.r - u.hh * Math.abs(1 - 2 * (q.x * q.x + q.z * q.z)); }
  /** Standing well above the ground level of the walk grid, such as on a deck with a passage under it. */
  high(u: Person) { const p = this.at(u); return this.feet(u) > this.sim.floor(p[0], p[2]) + 0.6; }
  /** Up there with no stairs, so no route leads anywhere. */
  perched(u: Person) { return this.high(u) && !(this.sim.nav.tall && this.war.at(u) === this.war.home); }
  /** The cell they stand on, on the right level. */
  cell(u: Person) { return this.sim.nav.stand(u.x, u.z, u.y - u.hh - u.r, +(u.mem.parked ?? 0) > 2); }

  // ---- arriving ----
  private person(id: string, side: 'raid' | 'home', type: Person['type'], x: number, y: number, z: number, hp: number, maxHp: number, big: boolean, yaw: number, nameId?: string, wild?: Piece): Person {
    const S = this.sim, i = this.born++, h = (n: number) => hash(S.bp.seed + i * 17, n);
    const { size, r, hh: height } = bodyShape(type, big);
    // Capsule height drives both the physics body and the rendered rig.
    const beast = wild?.gear?.kind;
    const hh = wild ? wild.cut![1] / 2 - r : height;
    const mass = wild ? weightOfGear(wild) : unitMass(type, big);
    const b = S.make(id, null, 'unit', [r, hh, r], [x, y + hh + r + 0.02, z], yawQ(yaw), false, { mass, size: Math.min(size, 1), type, side: wild ? undefined : side, nameId, ...(animal(beast) && {animal:beast}) });
    b.rb.lockRotations(true, true); b.rb.setLinearDamping(0); b.col.setCollisionGroups(SOLID);
    const u: Person = { i, b, id, side, type, hp, maxHp, size, r, hh, mass, seed: Math.floor(h(2) * 1e6), state: side === 'raid' ? 'seek' : 'guard', reason: '', since: S.tick, goal: null, path: [], pi: 0, ok: false, pathCost: 0, pathOpt: {}, plannedAt: -1, next: S.tick + 1, decide: 18 + Math.floor(h(3) * 30), pace: 1, face: null, yaw, pose: 0, poseT: 0,
      cap: 0, stress: 0, nerve: (2.6 + h(4) * 2.4) * S.T.nerve, stamina: 1, stuck: 0, px: x, pz: z, lean: i % 2 ? 1 : -1, air: 0, told: -999, lost: -999, seat: null, engine: null, slow: 1, wounds: [], limp: 1, grip: 1, mood: 1, fears: {}, from: null, climb: null, home: [x, y, z], hold: 0, x, y: y + hh + r, z, vx: 0, vz: 0, via: null, mem: {} };
    if (type === 'captain' || type === 'pitLord') this.captains.push(u);
    this.list.push(u); this.byBody.set(b, u); return u;
  }
  /** A new recording needs to know how everyone is and what they are doing. */
  again() { const S = this.sim, tick = S.tick; this.list = this.list.filter(u => !u.b.gone); this.captains = this.captains.filter(u => !u.b.gone); for (const u of this.list) { S.note({ tick, id: u.id, state: u.state, reason: u.reason, route: null }); for (const w of u.wounds) S.wound({ tick: 0, id: u.id, ...w, by: '', yaw: 0, pitch: 0, old: true }); if (u.mood < 1) S.mood({ tick, id: u.id, v: u.mood, why: u.dread }); if (u.climb && u.type === 'zombear') regrip(this, u); if (u.type === 'infernalGolem') showBelfry(this, u); } }
  /** Takes someone on while the siege runs. */
  enlist(d: Unit): Person { this.sim.bp.units.push(d); return this.join(d); }
  /** Whoever was placed right under a bell starts a step beside it. With their head in it, the push would tear it off its hook and lose the battle at once. */
  private clear(d: Unit): [number, number] {
    for (const c of [this.sim.s.bell, this.sim.s.watchBell]) if (c && Math.abs(d.y - c[1]) < 1) { const x = d.x - c[0], z = d.z - c[2], r = Math.hypot(x, z); if (r < .3) return r < .01 ? [c[0], c[2] + .65] : [c[0] + x / r * .65, c[2] + z / r * .65]; }
    return [d.x, d.z];
  }
  private join(d: Unit): Person {
    const spec = UNIT_SPEC[d.kind], folk = isRaiderKind(d.kind) ? FOLK[d.kind] : undefined;
    const big = folk ? hash(this.sim.bp.seed + this.born * 17, 1) < folk.big : isBlade(d.kind);
    const [x, z] = this.clear(d), u = this.person(d.id, 'home', d.kind, x, d.y, z, d.hp ?? spec.hp, spec.hp, big, d.yaw * Math.PI / 180, d.nameId);
    u.nerve = 9; u.mem.held = d.held;
    if ((this.sim.s.village || this.sim.s.id === 'survival') && d.equipment === d.kind) u.equipment = d.equipment;
    if (this.sim.s.village && typeof d.wind === 'number' && Number.isFinite(d.wind)) u.stamina = clamp(d.wind, 0, 1);
    if (folk) {
      u.pace = folk.pace;
      if (fearless(u.type)) u.nerve = Infinity;
      if (u.type === 'troll' || u.type === 'siegeGiant') u.nerve *= 2.5;
    } else if (d.kind !== 'villager' && (this.sim.s.village || this.sim.s.id === 'survival')) u.career = readCareer(d.career,d.held);
    for (const w of d.wounds ?? []) { this.scar(u, w); this.sim.wound({ tick: 0, id: u.id, ...w, by: '', yaw: 0, pitch: 0, old: true }); }
    if (u.type === 'infernalGolem') loadBelfry(this, u);
    defenderInit(this, u);
    if (u.type === 'dornak') harness(this, u); this.gather(u);
    return u;
  }
  /** A mounted bowman belongs to the mount's side. A defensive rider must
   * not consume an entry lane or collide with a bowman placed later. */
  rider(u: Person): Person {
    if (u.side === 'raid') return this.recruit('bowman', u.x, u.z);
    return this.join({ id: this.freshId('bowman'), kind: 'bowman', x: u.x, y: this.feet(u), z: u.z, yaw: u.yaw * 180 / Math.PI });
  }
  /** Whoever comes with someone: a mount, or the rest of the flock. Not on any list of what was bought or saved. */
  follow(u: Person, type: Fighter): Person { this.following = true; try { return u.side === 'raid' ? this.recruit(type, u.x, u.z) : this.join({ id: this.freshId(type), kind: type, x: u.x, y: this.feet(u), z: u.z, yaw: u.yaw * 180 / Math.PI }); } finally { this.following = false; } }
  /** Someone who comes when called, for this battle only. */
  summon(type: Fighter, x: number, y: number, z: number, yaw = 0) { const u = this.join({ id: this.freshId(type), kind: type, x, y, z, yaw }); u.mem.called = 1; return u; }
  private following = false;
  private gather(u: Person) { if (this.following) return; if (rides(u.type)) mountUp(this, u); else if (u.type === 'batSwarm') flock(this, u); }
  /** A body gets up as one of the dead, on the side of whoever rang for it. It counts for nobody's tally and never rises again. */
  raise(o: Person, by: Person) {
    if (o.mem.raised) return; o.mem.raised = by.id; const S = this.sim, p = this.at(o), q = qa(o.b.rb.rotation());
    let u: Person; if (by.side === 'raid') { this.rising = 'rose from the dead'; u = this.recruit('zombie', p[0], p[2]); this.rising = ''; } else { u = this.join({ id: this.freshId('zombie'), kind: 'zombie', x: p[0], y: this.feet(o), z: p[2], yaw: by.yaw * 180 / Math.PI }); u.nerve = Infinity; }
    u.mem.raised = by.id; const y = Math.max(p[1], S.floor(p[0], p[2], p[1]) + .3); u.b.rb.setTranslation({ x: p[0], y, z: p[2] }, true); u.b.rb.lockRotations(false, true); u.b.rb.setRotation(qo(q), true); u.x = p[0]; u.y = y; u.z = p[2];
    u.b.col.setCollisionGroups(THIN); u.since = S.tick - 60; this.note(u, 'fallen', 'Called up by the bell'); S.later(() => S.remove(o.b));
  }
  private rising = '';
  private freshId(type: Fighter) {
    const stem = type === 'ladder' ? 'ladderman' : type;
    let n = this.named[type] ?? 0;
    do n++; while (this.placedIds.has(`${stem}-${n}`));
    this.named[type] = n;
    return `${stem}-${n}`;
  }
  private scar(u: Person, w: Scar) { u.wounds.push({ part: w.part, how: w.how, ...(w.origin && { origin: w.origin }), ...(w.off && { off: w.off }) }); u.limp = u.type === 'dornak' ? .75 + .25 * Math.min(1, 2 * u.hp / u.maxHp) : limpOf(u.wounds, bodyKind(u.type)); u.grip = gripOf(u.wounds, isBow(u.type)); }
  /** Brings a raider in. Used by waves, siege engines and their crews. */
  recruit(type: Fighter, x: number, z: number, nameId?: string, crew?: number, carriage?: number): Person {
    const i = this.spawned++, folk = isRaiderKind(type) ? FOLK[type] : undefined;
    const big = folk ? hash(this.sim.bp.seed + i * 17, 1) < folk.big : isBlade(type);
    const hp = UNIT_SPEC[type].hp;
    const u = this.person(this.freshId(type), 'raid', type, x, 0, z, hp, hp, big, Math.PI, nameId);
    u.pace = folk?.pace ?? 1;
    if (fearless(type)) u.nerve = Infinity;
    if (type === 'infernalGolem') loadBelfry(this, u, crew, carriage);
    if (type === 'zombie') this.horde ??= new Horde(this);
    if (type === 'troll' || type === 'siegeGiant') u.nerve *= 2.5;
    if (this.sim.study && isRaiderKind(type)) {
      const arrivals = this.sim.study.entered;
      arrivals[type] = (arrivals[type] ?? 0)+1;
    }
    this.sim.emit('spawn', u.id, `${label(u.id)} ${this.rising || 'entered the yard'}`, [x, 0, z]); raiderInit(this, u); if (type === 'dornak') harness(this, u, crew); this.gather(u); return u;
  }
  activeRaiders() {
    let count = 0;
    for (const u of this.list) if (u.side === 'raid' && !u.b.gone && u.state !== 'down' && u.state !== 'retreat') count += 1 + Number(u.mem.riders ?? 0);
    return count;
  }
  /** Reserve seats for incoming crews before the next troop admission. */
  raidRoom() {
    let room = RAID_LIMIT - this.activeRaiders();
    for (const e of this.sim.engines.list) {
      if (e.side === 'raid' && e.alive && !e.came) room -= e.spec?.crew ?? e.need;
    }
    return Math.max(0, room);
  }
  clearEntry(type: Fighter, x: number, z: number) {
    const radius = type === 'golem' || type === 'dornak' || type === 'infernalGolem' ? RADII[3] : RADII[1];
    return this.roomy(x,z) && !this.list.some(u => !u.b.gone && u.state !== 'down' &&
      Math.hypot(u.x-x, u.z-z) < Math.max(.9, radius + u.r + .06));
  }
  // Track each group independently. A full yard must delay that group's
  // next arrival, and a crew member must never consume an infantry slot.
  private admittedByGroup: number[] = [];
  formation(g: Group<Fighter>) {
    const e = this.sim.s.entry, mixed = this.sim.s.id === 'survival' && (g.type === 'dornak' || (g.type !== 'zombie' && this.sim.s.groups.length > 1 && this.largeWave));
    // Use the full frontage for late mixed armies. A waking golem spans
    // multiple infantry rows and must not trap the next one behind it.
    const lanes = mixed ? 12 : 6, cols = g.from ? lanes / 2 : lanes;
    const w = (e.x1 - e.x0) / lanes, x0 = e.x0 + (g.from === 'right' ? cols * w : 0);
    const rows = Math.max(1, Math.floor((e.z1 - e.z0) / 0.9));
    const at = (n: number): [number, number] => [x0 + w * ((n % cols) + 0.5), e.z0 + 0.5 + (Math.floor(n / cols) % rows) * 0.9];
    return { mixed, cols, rows, at };
  }

  private arrive() {
    const S = this.sim, survival = S.s.id === 'survival';
    for (const [index,g] of S.s.groups.entries()) {
      const elapsed = S.tick - tickOf(g.t);
      if (elapsed < 0 || elapsed % 24) continue;
      const first = survival ? (this.admittedByGroup[index] ?? 0) : elapsed / 24 * 3;
      if (first >= g.count) continue;
      const { mixed, cols, rows, at } = this.formation(g);
      const count = Math.min(mixed ? 1 : 3, g.count - first, survival ? Math.floor(this.raidRoom() / raidBodies(g.type)) : 3);
      const type = g.type ?? 'footman';
      for (let k = first; k < first + count; k++) {
        let i = 0, p = at(this.spawned);
        while (i < cols * rows && !(mixed ? this.clearEntry(type,...p) : this.roomy(...p))) p = at(this.spawned + ++i);
        if (mixed && i === cols * rows) break;
        this.recruit(type, ...p, k ? undefined : g.nameId);
        if (survival) this.admittedByGroup[index] = k + 1;
      }
    }
  }

  private sinking:Body[]=[];
  rescued = 0;
  private roadPace = 1;
  rallyUntil = 0;
  tollUntil = 0;
  // All mission beats run on the same fixed clock as the attackers, so a
  // rewind, animation quality or a slower device cannot move the deadline.
  private onRoad() {
    const S=this.sim, {id, duration, tollUpgrade}=S.s, t=S.tick-SETTLE;
    if(t<0)return;
    const mid=duration*HZ/2;
    const notice=(text:string)=>S.emit('order','bell',text,S.pos(S.bell));
    if(id==='edrun-stair' && t===mid){
      notice('The stair is down. Village archers have joined the defense.');
      for(const side of [-1,1])this.join({id:'terrace-'+(side+2),kind:'archer',x:side*4.81,y:side<0?1.2:1.8,z:-.32,yaw:0});
    }
    if(id==='edrun-moor' || id==='edrun-camp'){
      const moor=id==='edrun-moor';
      if(t===mid-HZ*5) notice(moor?'The earthwork is sinking. Cover the second line!':'The north palisade is giving way!');
      if(t>=mid && t<mid+HZ*3 && (t-mid)%16===0){
        // Only the original front rank fails. Player-built replacements survive.
        const index=(t-mid)/16;
        const piece=S.s.starter.pieces.filter(p=>p.kind===(moor?'stone':'post'))[index];
        const b=piece&&S.body(piece.id);
        if(b&&!b.gone&&b.type===piece.kind&&Math.hypot(b.home[0]-piece.x,b.home[2]-piece.z)<.01){
          S.emit(moor?'fracture':'split',b.id,moor?'The ground gave way under the stone':'The north wall broke',S.pos(b));
          for(const link of [...S.links])if(link.a===b||link.b===b)S.release(link,null,link.limit,moor?'The bog swallowed the footing':'The palisade gave way');
          if(moor){
            // Drop under the bog without dragging soldiers through the ground.
            b.col.setSensor(true);
            b.rb.setBodyType(S.R.RigidBodyType.KinematicVelocityBased,true);
            b.rb.setLinvel({x:0,y:-.77,z:0},true);
            b.rb.setAngvel({x:-.13,y:0,z:.21},true);
            this.sinking.push(b);
          }else{
            b.rb.applyImpulseAtPoint({x:0,y:0,z:-b.rb.mass()*1.7},{x:b.home[0],y:b.home[1]+1,z:b.home[2]},true);
          }
        }
      }
    }
    if(this.sinking.length){
      for(const stone of this.sinking)if(!stone.gone&&stone.rb.translation().y<-.77)S.discard(stone)
      this.sinking=this.sinking.filter(stone=>!stone.gone)
    }
    if(id==='edrun-ash'){
      if(t% (5*HZ)===0 && t<30*HZ){
        const i=t/(5*HZ), side=i%2?1:-1;
        const u=this.join({id:'refugee-'+(i+1),kind:'villager',x:3.93*side,y:0,z:3.48,yaw:180});
        this.go(u,{x:side*2.59,z:-5.63,r:.58,why:'Escaping to the road'});
        this.note(u,'return','Getting to the carts');
      }
      for(const u of this.list) if(u.type==='villager'&&!u.b.gone&&u.state!=='down'&&u.z<=-4.85){
        S.emit('delivered',u.id,++this.rescued+' of 6 villagers safe',this.at(u));
        S.remove(u.b);
      }
    }
    if(id==='edrun-gates' && t===mid){
      notice('Kael’s wargs have arrived from the north.');
      for(const x of [-4.9,-2.4,2.4,4.9]){
        const w=this.person('ally-warg-'+(this.born+1),'home','warg',x,0,6.72,FOLK.warg.hp,FOLK.warg.hp,false,Math.PI);
        w.pace=FOLK.warg.pace;
      }
    }
    if(t===mid&&tollUpgrade)notice('The old song slows the dead for eight seconds.');
    const rush=id==='edrun-tower'&&t>=mid;
    if(rush&&t===mid)notice('The bell is rising. The dead are rushing the stair!');
    const toll=S.tick<this.tollUntil || (tollUpgrade&&t>=mid&&t<mid+8*HZ);
    // An off-ground raider can skip drive's speed calculation for many ticks.
    // Use the current multiplier once so a landing never compounds the effect.
    this.roadPace = (rush ? 1.23 : 1) * (toll ? 0.52 : 1);
  }

  // Use the existing quadruped body and injury regions. Unlike allied wargs,
  // these are neutral, never assigned to crews, counted in a wave or ordered.
  release(p: Piece) {
    const k = p.gear?.kind;
    if (!animal(k)) return;
    this.escaped.delete(p.id);
    const bear = k === 'bear', hp = bear ? BEAR.hp : 3;
    const u = this.person(p.id, 'home', 'warg', p.x, p.y - p.cut![1]/2, p.z, hp, hp, bear, p.yaw*Math.PI/180, undefined, p);
    u.nerve = Infinity;
    u.pace = bear ? BEAR.pace : 2.04;
    this.note(u, 'wait', 'Waiting for a way out');
  }

  readonly escaped = new Set<string>();
  releasedAlive() {
    const alive = new Set(this.escaped);
    for (const u of this.list) {
      if (u.b.animal && u.mem.loosed && !u.b.gone && u.hp > 0 && u.state !== 'down') alive.add(u.id);
    }
    return [...alive];
  }
  /** Loose trap animals leave by a walkable exit. Never treat the partial
   * path to the inside of a closed gate as a way out. */
  private escape(u: Person) {
    const S = this.sim, m = u.mem;
    if (u.state === 'retreat' && u.goal) {
      if (this.arrived(u, .35)) {
        S.later(() => {
          if (!u.b.gone && u.hp > 0) { this.escaped.add(u.id); S.remove(u.b); }
        });
        return;
      }
      if (u.ok && u.path.length && !(S.navChangedAt > u.plannedAt && this.cut(u))) return;
    }
    this.go(u, null); u.face = null;
    if (S.tick < Number(m.exitCheck ?? 0) && S.navChangedAt <= Number(m.checkedAt ?? -1)) return;
    m.checkedAt = S.tick; m.exitCheck = S.tick + HZ;
    const { yard: y, entry: e } = S.s;
    const front = Math.min(e.z1, y.z1) - .55;
    const lane = clamp(u.x, e.x0 + .5, e.x1 - .5);
    // Use the open end first. A moat or a complete wall can cut that off,
    // in which case make for cover at the tree line on this side.
    const side = u.x < (y.x0 + y.x1) / 2 ? y.x0 + .5 : y.x1 - .5;
    const exits = [[lane, front], [(e.x0+e.x1)/2, front], [side, clamp(u.z, y.z0+1, y.z1-1)],
      [clamp(u.x, y.x0+1, y.x1-1), y.z0+.5], [y.x0+y.x1-side, clamp(u.z, y.z0+1, y.z1-1)]];
    for (const [x,z] of exits) {
      if (S.nav.tall && Math.abs(this.feet(u)) > 1 && this.war.at(u) !== this.war.ground(x,z)) continue;
      this.go(u, { x, y:0, z, r:.4, why:'Running for cover' }, {links:false, fear:0});
      this.plan(u);
      if (!u.ok || !u.path.length) continue;
      this.note(u, 'retreat', 'No target in reach, running away', true);
      m.fleeing = 1;
      return;
    }
    this.go(u, null);
    m.quietSince = undefined;
    this.note(u, 'wait', 'No way out of the pen');
  }

  private hunt(u: Person) {
    const S = this.sim, k = u.b.animal!, bear = k === 'bear';
    u.pose = ANIM.move; u.poseT = 0;
    if (S.tick <= SETTLE) return;
    if (bear && this.bears.handle(this,u)) return;
    if (u.mem.fleeing) return this.escape(u);
    // Dogs of a pack spare the castle's people, go for beasts first and all for the same one: the nearest to the first of them.
    const pack = bear ? undefined : this.packs.of(u), lead = pack?.[0] ?? u, brute = (o: Person) => +!(pack && (o.type === 'warg' || o.type === 'zombear' || hulk(o.type)));
    const eligible = (o: Person) => !(bear && Number(o.mem.safeFromPin)>S.tick && (o.state==='fallen'||o.state==='recovering')) && !this.bears.held(o) && (pack ? o.side !== u.side || o.b.animal === 'bear' && !(S.tick < Number(o.mem.split)) : o.type !== 'warg' || o.side !== u.side && !o.b.animal) && !o.b.gone && o.state !== 'down' && !o.mem.hidden;
    const distance = (o: Person) => Math.hypot(u.x-o.x, u.z-o.z, (u.y-u.hh-u.r)-(o.y-o.hh-o.r));
    const canStrike = (o: Person) => distance(o) <= (bear ? BEAR.reach : 1.06) && S.shots.sees(this.at(u), this.at(o));
    // Whoever has fallen behind keeps up with the rest of the pack.
    const mates = (o: Person) => !!pack?.some(d => d.mem.prey === o.id && Math.hypot(d.x-o.x, d.z-o.z) <= 11);
    let prey = this.find(String(u.mem.prey));
    // Check the current walkable region again as gates move or walls fall.
    // A closed pen shouldn't cause one failed path search for every raider.
    if (S.tick >= Number(u.mem.scan ?? 0) || (prey && !eligible(prey))) {
      u.mem.scan = S.tick + 12;
      const region = this.war.at(u);
      const candidates = this.list.filter(o => eligible(o) && o.state !== 'retreat' &&
        !o.mem.ride && (distance(o) <= (o === prey || pack ? 11 : 9) || mates(o))).sort((a,b)=>brute(a)-brute(b)||Math.hypot(a.x-lead.x,a.z-lead.z)-Math.hypot(b.x-lead.x,b.z-lead.z));
      prey = undefined;
      for (const o of candidates) {
        if (canStrike(o) && (!pack || !brute(o))) { prey = o; break; }
        // A post can briefly hide a moving target as it rounds the corner.
        if (region && this.war.at(o) !== region && !S.shots.sees(this.at(u),this.at(o))) continue;
        this.go(u, {x:o.x,z:o.z,y:this.feet(o),r:.56,why:'Chasing the nearest person'}, {links:false,fear:0});
        this.plan(u);
        if (u.ok) { prey = o; break; }
      }
      u.mem.prey = prey?.id;
      // Only commit to an exit immediately after a fresh target scan. A
      // gate opening between two scans must not pre-empt an actual attack.
      if (!prey) {
        u.mem.quietSince ??= S.tick;
        if (S.tick - Number(u.mem.quietSince) >= HZ / 2) return this.escape(u);
      }
    }
    if (!prey) {
      this.go(u,null); u.face = null;
      this.note(u,'wait','Looking for a target');
      return;
    }
    u.mem.quietSince = undefined;
    const target = prey;
    // The castle's own bear is only ever fought by all of them together, and nobody bites into the fight of a pack.
    if ((target.b.animal || !bear && this.packs.busy(target)) && distance(target) < 4) { this.go(u,null); this.root(u); u.face = this.at(target); this.note(u,'fight','Baying at '+this.name(target)); return; }
    if (!canStrike(target)) {
      if(bear && distance(target)>1.72 && Math.hypot(u.vx,u.vz)>1.05)u.mem.runAt=S.tick;
      u.face = null;
      this.note(u,'seek','Chasing ' + label(target.id));
      return;
    }
    this.go(u,null); this.root(u); u.face = this.at(target);
    if(bear)return this.bears.strike(this,u,target,()=>eligible(target)&&canStrike(target));
    this.note(u,'fight','Biting '+label(target.id));
    this.swing(u,43,ANIM.strike,()=>{
      if(eligible(target)&&canStrike(target))this.hurt(target,1,u.id,'Bitten by '+this.name(u),'cut');
    },target);
  }

  private ally(u:Person){
    const foe=this.foe(u,20);
    if(!foe){this.go(u,null);return}
    u.face=this.at(foe);
    if(dist(u.face,this.at(u))>1.36){
      this.go(u,{x:foe.x,z:foe.z,r:.81,why:'Running down the dead'});
      return;
    }
    this.root(u);
    this.swing(u,49,ANIM.strike,()=>this.hurt(foe,1,u.id,'Bitten by a northern warg','cut'),foe);
  }

  /** Somewhere to come in: not on or against an engine, nor in front of one that is about to shoot. */
  roomy(x: number, z: number) { const n = this.sim.nav, c = n.cell(x, z); return c < 0 || (!n.blocked[1][c] && this.war.risk(x, z) <= 1); }

  // ---- the two halves of a tick ----
  before() { this.arrive(); if (this.sim.s.convoy) this.onRoad(); this.feel(); this.ladders.before(); this.war.before(); this.testudos.before(); this.ranks.before(); this.horde?.before(); defendersBefore(this); points(this); irregularsBefore(this); this.saps.before(); ridingIn(this); for (const u of this.list) if (!u.b.gone) this.drive(u); saddles(this); airBefore(this); }
  /** Arms and legs keep the dead from rolling on. The engine does not know that, and the battle goes on as it has it; what is recorded of one who lies flat leaves the rolling out. Whoever goes over an edge is let go again. */
  private lie(u: Person) {
    const b = u.b, S = this.sim; if (u.type === 'zombie' || u.type === 'golem' || u.type === 'dornak' || S.tick - u.since < 12) return;
    const q = b.rb.rotation(), lv = b.rb.linvel(), flat = Math.abs(1 - 2 * (q.x * q.x + q.z * q.z)) < .3 && Math.abs(lv.y) < .5 && !this.bears.held(u) && u.y - u.r < S.floor(u.x, u.z, u.y - u.r + .3) + .15, at = b.rolled;
    if (!flat) { if (at) { at.w = 0; at.x *= .97; at.z *= .97; } return; }
    const k = b.rolled ??= { x: 0, z: 0, w: 0 }, w = b.rb.angvel(), x = -w.z * u.r, z = w.x * u.r, l = Math.hypot(x, z); k.w = Math.min(1, k.w + 1 / 14); if (l < 1e-3) return;
    const by = Math.max(0, Math.min(l, (lv.x * x + lv.z * z) / l)) * k.w / HZ / l; k.x += x * by; k.z += z * by;
  }
  // A zombie body stays for the rest of the wave and freezes once it stops
  // rolling, so the dead heap up at the wall without jittering.
  private settle(u: Person) {
    const S = this.sim, age = S.tick - u.since;
    if (u.mem.still || age < 45 || (age < 240 && Math.hypot(u.vx, u.b.rb.linvel().y, u.vz) > .25)) return;
    // Propped upright against a wall: tip it over backwards once more, so no
    // body is left standing for the rest of the wave.
    const q = u.b.rb.rotation(), up = 1 - 2 * (q.x * q.x + q.z * q.z);
    if (up > .6 && age < 480) { if (!u.mem.tipped) { u.mem.tipped = 1; u.b.rb.applyTorqueImpulse({ x: u.mass * .5, y: 0, z: 0 }, true); } return; }
    u.mem.still = 1; u.b.rb.setBodyType(S.R.RigidBodyType.Fixed, true); u.b.col.setCollisionGroups(DEAD);
    // ponytail: oldest bodies go past KEEP, raise it if big waves need taller heaps
    if (this.corpses.push(u) > KEEP) { const old = this.corpses.shift()!; S.later(() => S.remove(old.b)); }
  }
  private feel() { const y = this.sim.s.yard, b = this.sim.s.build, bank = b.x0 < y.x0 || b.x1 > y.x1, rear = this.sim.rear; for (const u of this.list) if (!u.b.gone) { const p = u.b.rb.translation(), q = u.b.rb.linvel();
    // walls run into the bank past the sides and the back of the yard, people never do
    if (bank) { const x = Math.max(y.x0 + u.r, Math.min(y.x1 - u.r, p.x)); if (x !== p.x) { if (q.x * (x - p.x) < 0) { q.x = 0; u.b.rb.setLinvel(q, true); } p.x = x; u.b.rb.setTranslation(p, true); } }
    if (rear && p.y < 7 && p.z < y.z0 + u.r) { if (q.z < 0) { q.z = 0; u.b.rb.setLinvel(q, true); } p.z = y.z0 + u.r; u.b.rb.setTranslation(p, true); }
    u.x = p.x; u.y = p.y; u.z = p.z; u.vx = q.x; u.vz = q.z; } }
  after() {
    const S = this.sim; this.feel();this.bears.check(this);this.packs.meet(this,p=>this.bears.busy(p)||this.skies.busy(p),this.duels);this.packs.step(this);this.duels.meet(this,p=>this.bears.busy(p)||this.packs.takes(p,this.sim.tick));this.duels.step(this);this.skies.meet(this);this.skies.step(this);
    checkTeams(this);
    for (const u of this.list) {
      u.ringRate = 0;
      if (u.b.gone) continue;
      if (u.type === 'zombear') landing(this, u);
      if (u.state === 'down' || u.state === 'fallen') fells(this, u);
      if (u.state === 'down') { this.lie(u); if (u.type === 'zombie') this.settle(u); else if (u.type === 'golem') { if (S.tick - u.since <= CRUMBLES) collapse(this, u); } else if (u.type === 'dornak') { if (S.tick - u.since <= LIES) perish(this, u); } else if (S.tick - u.since > 300 && !awaited(this, u)) S.later(() => S.remove(u.b)); this.show(u); continue; }
      if (u.state === 'fallen') {
        if (u.mem.flung && S.tick - u.since > HZ && this.feet(u) < S.floor(u.x, u.z, u.y - 0.3) + .06) {
          u.b.rb.setLinearDamping(3); u.b.rb.setAngularDamping(3);
        }
        if (u.mem.falls && this.feet(u) < S.floor(u.x, u.z, u.y - .3) + .25) { const h = Number(u.mem.falls) - this.feet(u); u.mem.falls = null; this.hurt(u, fallHurts(h), 'ground', 'Fell from the back of a Dornak', 'blow', undefined, [0, -1, 0]); this.show(u); continue; }
        if (u.type === 'zombear' && !this.bears.held(u)) letOut(this, u);
        if(!this.bears.held(u))this.tryRise(u); this.show(u); continue; }
      if (u.state === 'recovering' || u.state === 'climb' || u.leap || u.vault || u.crawl || u.wadingBack) { this.show(u); continue; }
      if (!u.b.animal && u.state === 'retreat' && S.tick > SETTLE) { const p = this.at(u), e = S.s.entry; if (S.nav.cell(p[0], p[2]) < 0 || (p[2] > e.z1 - 2 && p[0] > e.x0 - 2 && p[0] < e.x1 + 2)) { S.later(() => S.remove(u.b)); continue; } }
      if (this.duels.busy(u) || this.packs.busy(u) || this.skies.busy(u)) { this.show(u); continue; }
      if (u.b.animal) { this.hunt(u); this.show(u); continue; }
      // A test route replaces tactical decisions until the last point. Falls,
      // recovery and holds still interrupt the walk, and panic can end it.
      if (u.testRoute && u.state !== 'retreat') {
        const route = u.testRoute;
        // A group must be able to turn shoulder to shoulder. Otherwise the
        // rear rank circles back to touch a point occupied by its neighbour.
        const reach = this.list.some(o => o !== u && o.testRoute?.points === route.points &&
          !o.b.gone && Math.hypot(o.x - u.x, o.z - u.z) < 1.2) ? .5 : .18;
        while (route.next < route.points.length) {
          const [x, , z] = route.points[route.next];
          if (Math.hypot(x - u.x, z - u.z) > reach) break;
          route.next++;
        }
        if (route.next < route.points.length) {
          this.note(u, 'seek', 'Following the test path');
          this.show(u);
          continue;
        }
        u.testRoute = undefined;
      }
      if (beckoned(this, u)) { this.show(u); continue; }
      if (!u.resolve?.reaction || !react(this, u)) {
        if (this.bears.help(this, u)) { this.show(u); continue; }
        if (u.side === 'raid' && !u.sweep && !u.act && u.type !== 'dornak' && !u.mem.ride && !u.castAt && !u.mem.bait && !isMount(u.type) && this.grab(u)) { this.show(u); continue; }
        if (u.side === 'home' && u.type === 'warg' && S.s.id !== 'sandbox') this.ally(u);
        else (u.side === 'raid' ? raiderBrain : defenderBrain)(this, u);
        tidy(this, u); this.cover(u);
      }
      if (S.tick >= u.next && !u.mem.ride) { if (u.state !== 'capture' && u.state !== 'hesitate' && (u.plannedAt < 0 || !u.path.length || S.tick - u.plannedAt > 150 || (u.plannedAt < S.navChangedAt && (S.tick - u.plannedAt > 50 || this.cut(u))))) this.plan(u); u.next = S.tick + u.decide; }
      this.show(u);
    }
    if (!S.result) this.ringBells();
  }
  /** A big shield (bearers, guards; a footman's small round one stays at his side) under fire is held at the shooter: braced standing, raised on the move, or tipped over a friend's shield against archers up high, so a close group makes a roof. */
  private cover(u: Person) {
    const S = this.sim, t = u.mem.st as number | undefined; if (!SHIELDS[u.type] || u.type === 'footman' || u.pose !== ANIM.move || t === undefined || S.tick - t > 6 * HZ || !able(u) || u.climb || (u.seat && !u.mem.nook) || u.engine) return;
    const sx = u.mem.sx as number, sz = u.mem.sz as number, dx = sx - u.x, dz = sz - u.z, d = Math.hypot(dx, dz) || 1;
    if (u.type === 'crossbow') { if (Math.hypot(u.vx, u.vz) < 0.6) { u.pose = ANIM.shield; u.poseT = 0.5; u.face = [sx, u.mem.sy as number, sz]; } return; } // his stands on the ground: he goes down behind it, or carries it on his back
    const roof = u.side === 'raid' && (u.mem.sy as number) - this.feet(u) > 1.5 && this.list.some(o => o !== u && o.side === u.side && SHIELDS[o.type] && o.type !== 'footman' && able(o) && Math.hypot(o.x - u.x, o.z - u.z) < 1.5 && ((o.x - u.x) * dx + (o.z - u.z) * dz) / d > 0.4);
    u.pose = roof ? ANIM.roof : Math.hypot(u.vx, u.vz) < 0.6 ? ANIM.shield : ANIM.wall; u.poseT = 0.5; u.face = [sx, u.mem.sy as number, sz];
    if (u.side !== 'raid' || u.mem.job === 'screen') return; let k: Person | null = null, kd = 5; for (const o of this.list) { const e = o !== u && o.side === 'raid' && SHIELDS[o.type] && o.type !== 'footman' && able(o) && (o.x - u.x) * u.vx + (o.z - u.z) * u.vz >= 0 ? Math.hypot(o.x - u.x, o.z - u.z) : 9; if (e < kd) { kd = e; k = o; } }
    if (k && kd > 1.1) { u.mem.kx = k.x; u.mem.kz = k.z; u.mem.kt = S.tick; } // close up on the nearest shield level or ahead: never hold back to wait
  }
  private show(u: Person) { if (!u.pose && loaded(u)) { u.pose = ANIM.carry; u.poseT = 0; } u.b.load = u.cap / this.sim.T.capture; u.b.hp = clamp(u.hp / u.maxHp, 0, 1); const pose = posed(u); u.b.aux = pose + (pose === u.pose ? clamp(u.poseT, 0, 0.99) : pose === ANIM.cower ? DUCKS : 0); const m = this.nerve(u); if (m !== u.mood) this.sim.mood({ tick: this.sim.tick, id: u.id, v: (u.mood = m), why: u.dread }); }

  // ---- routes ----
  note(u: Person, state: AgentState, reason: string, route = false, patient?: string) {
    // A reachable chase, a fight (including pack duels), or a way out spends
    // this animal. Keep that fact even if it later waits for another target.
    if (u.b.animal && (state === 'seek' || state === 'fight' || state === 'retreat')) u.mem.loosed = 1;
    if (u.state === state && u.reason === reason && !route) return; u.state = state; u.reason = reason; let pts: number[] | null = null; const n = this.sim.nav;
    if (route) { pts = []; for (let i = u.pi; i < u.path.length; i += i + 3 < u.path.length ? 3 : 1) { const c = u.path[i]; pts.push(n.x(c), n.height[c] + 0.08, n.z(c)); } }
    this.sim.note({ tick: this.sim.tick, id: u.id, state, reason, route: pts, ...(patient && { patient }),
      ...(typeof u.mem.ramCall === 'string' && state === 'seek' ? { engine: u.mem.ramCall } :
        u.engine && u.pose === ANIM.push ? { engine: u.engine } : {}),
      ...(state === 'work' && u.pose === ANIM.work && typeof u.mem.at === 'string' ? {site: u.mem.at} : state === 'repair' && u.pose === ANIM.repair && typeof u.mem.mends === 'string' ? {site: u.mem.mends} : u.mem.hauls && typeof u.mem.piece === 'string' ? {site: u.mem.piece} : {}) });
  }
  /** Sends someone somewhere. Replans at once when the goal moved. */
  go(u: Person, goal: Goal | null, opt: PathOptions = {}) {
    const g = u.goal, moved = !g !== !goal || (g && goal && (Math.hypot(g.x - goal.x, g.z - goal.z) > 0.5 || Math.abs((g.y ?? 0) - (goal.y ?? 0)) > 0.5)); u.goal = goal; u.pathOpt = opt;
    if (moved) { u.plannedAt = -1; u.next = Math.min(u.next, this.sim.tick + 1); if (!goal && u.side === 'home') { u.path = []; u.ok = false; } }
  }
  /** Stands still for a moment. Never cuts a longer hold short, such as a snare. */
  root(u: Person, ticks = 2) { u.hold = Math.max(u.hold, ticks); }
  arrived(u: Person, slack = 0.4) { const p = this.at(u); return !!u.goal && Math.hypot(p[0] - u.goal.x, p[2] - u.goal.z) < u.goal.r + slack && (u.goal.y === undefined || !this.sim.nav.tall || Math.abs(this.feet(u) - u.goal.y) < HEADROOM); }
  private linkStep(u: Person, k: number): NavLink | null { const a = u.path[k], b = u.path[k + 1]; if (b === undefined) return null; const n = this.sim.nav; return Math.abs((a % n.w) - (b % n.w)) > 1 || Math.abs(Math.floor((a % n.n) / n.w) - Math.floor((b % n.n) / n.w)) > 1 ? (n.links.find(l => l.a === a && l.b === b) ?? null) : null; }
  private broken(u: Person, i: number) { const n = this.sim.nav, own = u.side === 'home'; return n.shut(u.path[i], u.size, own) || (i > u.pi && !n.passable(u.path[i - 1], u.path[i], u.size, own) && !this.linkStep(u, i - 1)); }
  private cut(u: Person) { for (let i = u.pi; i < u.path.length; i++) if (this.broken(u, i)) return true; return !u.ok; }
  plan(u: Person) {
    if (u.type === 'zombear') return; // finds its own way, walls included
    const S = this.sim, p = u.b.rb.translation(), n = S.nav, B = this.objective(u), e = S.s.entry, out = !u.b.animal && u.state === 'retreat' && !((u.type === 'dornak' || u.mem.over) && u.goal);
    if (u.side === 'home' && !u.goal) return;
    const g: { x: number; z: number; r: number; y?: number } = out ? { x: (e.x0 + e.x1) / 2 + ((u.seed % 5) - 2), z: e.z1 - 0.8, r: 0.8 } : (u.goal ?? { x: B[0], z: B[2], r: u.size === 3 ? 1.6 : 1.05 }), toBell = !out && !u.goal;
    const had = u.ok, first = u.plannedAt < 0, old = u.path, oldCost = u.pathCost, prev = u.plannedAt; let blockedBy: string | null = null;
    for (let i = u.pi; i < old.length; i++) if (this.broken(u, i)) { blockedBy = n.names[n.lastBlocker[old[i]]] ?? 'debris'; break; }
    const crush = toBell && u.side === 'raid' ? this.war.widening.crush(u) : null;
    const map = toBell && u.type === 'stealthGrappler' && u.side === 'raid' ? n.slyDanger : n.danger, res = n.path(p.x, p.z, g.x, g.z, g.r, u.size, u.seed, { ...(toBell && { map }), ...u.pathOpt, crush, own: toBell ? u.mem.raised as string | undefined : undefined, shun: !out && u.side === 'raid', nimble: u.side === 'home', y0: p.y - u.hh - u.r, parked: +(u.mem.parked ?? 0) > 2, ...(n.tall && { y1: g.y }) }); u.plannedAt = S.tick; u.pathCost = res.cost; const was = u.via; u.via = null; if (n.links.length) for (let i = 1; i < res.cells.length && !u.via; i++) { const a = res.cells[i - 1], b = res.cells[i]; u.via = n.links.find(l => l.a === a && l.b === b)?.id ?? null; }
    if (!toBell) { u.path = res.cells; u.pi = 0; u.ok = res.ok; return; }
    // A shove can leave the old route intact but across a wall. Its
    // remaining cost assumes the next step is still within reach.
    const step = old[u.pi];
    const cutOff = had && res.ok && step !== undefined &&
      Math.hypot(n.x(step) - p.x, n.z(step) - p.z) > .6 && !n.clear(res.cells[0], step, u.size);
    if (had && !blockedBy && res.ok && !first && old.length && !cutOff) {
      let left = 0; for (let i = u.pi + 1; i < old.length; i++) { const l = this.linkStep(u, i - 1); left += (l ? l.cost + (l.queue ?? 0) * WAIT : n.passable(old[i - 1], old[i], u.size) ? 1.2 : 99) + map[old[i] % n.n] + (crush?.cells.has(old[i] % n.n) ? crush.each : 0); }
      if (res.cost > left * 0.7 || left < 8) { u.via = was; return; } // keep the current route unless the new one is clearly better
    }
    u.path = res.cells; u.pi = 0; u.ok = res.ok;
    if (u.state !== 'seek' && u.state !== 'wait') return; // busy with a job, the route is only for later
    if (first) { this.note(u, res.ok ? 'seek' : 'wait', res.ok ? 'Found a route to the bell' : 'No way through yet, moving up to wait', true); return; }
    if (res.ok) {
      let via: string | null = null; for (const c of res.cells) if (n.lastBlockTick[c] >= prev - 12 && n.lastBlockTick[c] >= 0 && !n.blocked[u.size][c]) { const w = n.names[n.lastBlocker[c]]; if (w && /^(post|beam|brace|plank|stone|block|wedge|gate|bridge|stairs|steps)/.test(w)) { via = w; break; } }
      const why = blockedBy ? `${label(blockedBy)} closed the old route` : u.via ? `Following ${label(u.via)} over the top` : via ? `An opening appeared near ${label(via)}` : cutOff ? 'Going around to rejoin the route' : had ? 'Found a shorter route' : 'A route opened'; this.note(u, 'seek', why, true);
      if (S.tick - u.told > 90) { u.told = S.tick; S.emit('reroute', u.id, `${label(u.id)} changed route`, arr(p), { other: blockedBy ?? via ?? undefined, inferred: why }); }
    } else if (had) {
      const why = blockedBy ? `${label(blockedBy)} blocked the way, no other route` : 'No route to the bell'; this.note(u, 'wait', why, true);
      if (S.tick - u.lost > 300) { u.lost = S.tick; S.emit('blocked', u.id, `${label(u.id)} has no route`, arr(p), { other: blockedBy ?? undefined, inferred: why }); }
    } else if (!u.reason) this.note(u, 'wait', 'No way through yet, moving up to wait', true); // it closed again just as they set off
    else if (Math.abs(res.cost - oldCost) > 4) this.note(u, 'wait', u.reason, true);
  }

  // ---- moving ----
  // Follow the takeoff and landing line, keeping the live capsule on the
  // same arc as the recorded pose. Horizontal steering stays collision-limited.
  private vaultRail(u: Person) {
    const a=u.vault!, rb=u.b.rb, p=rb.translation(), age=this.sim.tick-a.start;
    const phase=Math.min(1,age/a.duration);
    const ease=(x:number)=>{ const c=clamp(x,0,1); return c*c*(3-2*c); };
    const y=a.end===undefined ? a.floor + a.rise * Math.sin(Math.PI*phase) ** 1.4 : a.floor + a.rise*ease(phase/.35) - (a.rise-a.end)*ease((phase-.7)/.3);
    // up beside the stone, across, and down behind it, so that nobody brushes it aside
    const speed=HZ/a.duration * (a.end===undefined ? 1 : phase<.2 || phase>.8 ? 0 : 1/.6);
    rb.setTranslation({x:p.x,y,z:p.z},true);
    rb.setLinvel({x:a.dx*speed,y:0,z:a.dz*speed},true);
    u.yaw=Math.atan2(a.dx,a.dz);
    rb.setRotation(qo(yawQ(u.yaw)),true);
    u.pose=ANIM.vault; u.poseT=phase; u.air=0;
    if (phase>=1) {
      u.vault=undefined; u.next=this.sim.tick; u.plannedAt=-1;
      u.stamina=Math.max(0,u.stamina-.06);
    }
  }

  /** One stone in the way, or one more up a heap of rubble: over it by hand. True once they have started. */
  private scramble(u: Person, feet: number): boolean {
    const S = this.sim, n = S.nav, P = u.path, p = u.b.rb.translation(); if (u.size > 1 || u.b.animal || u.type === 'warg' || u.type === 'zombear' || isMount(u.type) || u.mem.wet) return false;
    let k = u.pi; const last = Math.min(P.length - 1, u.pi + 3); while (k < last && n.height[P[k + 1]] - feet <= STEP) k++; if (k >= last || Math.abs(n.height[P[k]] - feet) > .2 || this.linkStep(u, k)) return false;
    if (n.height[P[k + 1]] - n.height[P[k]] > SCALE) return false; // a load on its way down can make the beam over it look like the floor
    let top = n.height[P[k + 1]], j = k + 1; for (let i = k + 2; i < Math.min(P.length, k + 10); i++) { const h = n.height[P[i]]; if (this.linkStep(u, i - 1) || h > feet + SCALE) break; if (h > top) { top = h; j = i; } if (h < feet + .2) { j = i; break; } }
    const over = n.height[P[j]] < feet + .2; if (!over) j = Math.min(P.length - 1, k + 2, j + 1); if (Math.abs(n.height[P[j]] - (over ? feet : top)) > .2) j = k + 1;
    for (let i = k + 1; i <= j; i++) { const b = n.top[P[i]] < 0 ? undefined : S.body(n.names[n.top[P[i]]]); if (b && !b.gone && !b.rb.isSleeping() && len(arr(b.rb.linvel())) > .3) return false; } // not while it is still falling or in somebody's hands
    const x = n.x(P[j]), z = n.z(P[j]), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), ax = n.x(P[k + 1]) - p.x, az = n.z(P[k + 1]) - p.z; if (d > 2.6 || Math.hypot(ax, az) > .84) return false;
    if (this.list.some(o => o !== u && o.vault?.end !== undefined && S.tick - o.vault.start < 24 && Math.hypot(o.x - p.x, o.z - p.z) < .8)) { this.root(u, 4); return true; } // one after another
    u.vault = { start: S.tick, duration: Math.round(HZ * Math.max(1.1, d / 1.4) * (u.type === 'zombie' ? 1.8 : 1) / Math.max(.4, u.limp)), floor: p.y, rise: top - feet + .06, end: n.height[P[j]] - feet + .02, dx, dz }; this.vaultRail(u); return true;
  }

  private drive(u: Person) {
    if (u.mem.hidden || u.mem.ride) return; const S = this.sim, rb = u.b.rb, p = rb.translation(), lv = rb.linvel(); if (u.state === 'fallen' || u.state === 'down') { u.vault=undefined; return; }
    if (u.crawl) return crawlStep(this, u);
    if(u.vault) return this.vaultRail(u);
    if (u.state === 'recovering') {
      const k = Math.min(1, (S.tick - u.since) / 42), f = u.from!, s = k * k * (3 - 2 * k), q1 = yawQ(u.yaw); let d = 0; for (let i = 0; i < 4; i++) d += f.q[i] * q1[i];
      const q = f.q.map((x, i) => x * (1 - s) + (d < 0 ? -q1[i] : q1[i]) * s) as Q4, m = Math.hypot(...q); rb.setRotation(qo(q.map(x => x / m) as Q4), true); const g = u.type === 'zombear' && swims(this, u) ? SWIM.feet : f.to ? f.to[1] : S.floor(p.x, p.z, f.p[1] - 0.3); if (f.to) { p.x = f.p[0] + (f.to[0] - f.p[0]) * s; p.z = f.p[2] + (f.to[2] - f.p[2]) * s; }
      rb.setTranslation({ x: p.x, y: f.p[1] * (1 - s) + (g + u.hh + u.r + 0.02) * s, z: p.z }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (k >= 1) { rb.lockRotations(true, true); u.b.col.setFriction(0); u.b.col.setCollisionGroups(SOLID); if (u.side === 'home' && this.list.some(o => o !== u && o.side === 'home' && !o.b.gone && able(o) && Math.abs(o.y - p.y) < 1 && Math.hypot(o.x - p.x, o.z - p.z) < u.r + o.r)) { u.mem.thin = S.tick + 42; u.b.col.setCollisionGroups(THIN); } u.next = S.tick; u.plannedAt = -1; u.ok = false; u.pose = 0; S.emit('recover', u.id, `${label(u.id)} got back up`, arr(p));
        if (u.wadingBack) u.wadingBack.start = S.tick;
        u.mem.kickSafe = S.tick + 2 * HZ; // time to find their feet before anyone can kick them down again
        if (u.resolve?.routed) this.retreat(u);
        else { this.note(u, u.side === 'home' ? 'guard' : 'seek', 'Back on their feet'); this.waver(u); }
      }
      return;
    }
    if (u.wadingBack && this.backToBank(u, u.wadingBack)) return;
    if (S.s.moats?.length && wades(u) && Math.abs(p.y - u.hh - u.r) < .15) {
      // Keep the entry side even if a bridge drops or a blow carries him past the middle.
      const c = S.nav.cell(p.x, p.z);
      if (c >= 0 && !S.nav.base[c] && !S.nav.brink(c)) u.bank = c;
    }
    if (u.type === 'zombie' && u.side === 'raid' && this.horde?.brace(u)) {
      u.b.col.setCollisionGroups(PILE);
      return;
    }
    // Once launched, the warg has no steering or extra upward impulse.
    if (u.leap) {
      const age = S.tick - u.leap.start;
      if (u.type === 'imp') {
        // A sloping roof can deflect the Imp well before the planned landing.
        for (const id of S.touching(u.b)) {
          const roof = S.body(id);
          if (!roof || !isRoof(roof)) continue;
          this.hurt(u, u.hp, id, 'Crashed into a roof', 'blow');
          return;
        }
      }
      if (age <= u.leap.duration + 4 && (age < 6 || lv.y < -.2 || lv.y > .2 || this.feet(u) > S.floor(p.x, p.z, this.feet(u)) + .08)) {
        u.poseT = Math.min(.99, age / u.leap.duration);
        return;
      }
      u.leap = undefined;
      u.pose = ANIM.move; u.poseT = 0; u.air = 0; u.next = S.tick; u.plannedAt = -1;
      this.note(u, u.state === 'retreat' ? 'retreat' : 'seek', 'Landed');
      if (u.type === 'imp' && u.mem.carrier) { impLanded(this, u); return; }
    }
    if (u.climb) return u.type === 'zombear' ? claw(this, u) : this.ascend(u);
    const n = S.nav, feet = p.y - u.hh - u.r, here = n.node(p.x, p.z, feet); let wx = 0, wz = 0, hop = false; const B = this.objective(u), db = Math.hypot(p.x - B[0], p.z - B[2]);
    const sd = u.seat ? Math.hypot(u.seat[0] - p.x, u.seat[2] - p.z) : 9; let gain = 1;
    if (u.mem.out) wz = 1; // riding off, over the edge of the yard
    else if (u.hold > 0) u.hold--; // rooted to the spot: aiming, chopping, snared
    else if (u.testRoute && u.state !== 'retreat') {
      // Aim directly so pathfinding cannot detour around the selected trigger.
      // The ordinary steering forces and collisions below still apply.
      const [x, , z] = u.testRoute.points[u.testRoute.next];
      const d = Math.hypot(x - p.x, z - p.z) || 1;
      wx = (x - p.x) / d;
      wz = (z - p.z) / d;
    }
    else if (sd < 1.2) { if (sd > 0.04) { wx = (u.seat![0] - p.x) / sd; wz = (u.seat![2] - p.z) / sd; gain = Math.min(1, sd * 3); if (S.s.hills) { const up = S.floor(p.x + wx * 0.4, p.z + wz * 0.4) - feet; hop = up > 0.06 && up < 0.45; } /* a step of the slope */ } }
    else if (n.aloft(here) && feet > n.height[here] - 0.3) { const e = S.body(n.names[n.top[here]]), c = e ? S.pos(e) : B, d = Math.hypot(p.x - c[0], p.z - c[2]) || 1; wx = (p.x - c[0]) / d; wz = (p.z - c[2]) / d || 1; } // thrown up there: straight off again
    else if (u.mem.aims !== undefined && S.tick - Number(u.mem.aims) < 2) { const dx = Number(u.mem.ax) - p.x, dz = Number(u.mem.az) - p.z, d = Math.hypot(dx, dz) || 1; wx = dx / d; wz = dz / d; } // a knight's horse with somebody straight before it
    else if (u.path.length && here >= 0) {
      // rejoin the route at the closest point ahead, so cutting a corner or being shoved never sends anyone back
      let near = 1e9, stopAt = u.path.length - 1; const from = u.pi; for (let k = u.pi; k < Math.min(u.path.length - 1, u.pi + 24); k++) if (this.linkStep(u, k)) { stopAt = k; break; }
      for (let k = u.pi, e = Math.min(stopAt, u.pi + 24); k <= e; k++) { if (k > u.pi && n.tall && Math.abs(n.height[u.path[k]] - feet) > (n.low[u.path[k]] ? SCALE : STEP) + .15) continue; /* further up the stairs, or on another floor */ const d = Math.hypot(n.x(u.path[k]) - p.x, n.z(u.path[k]) - p.z); if (d < near - 1e-6 && (k - from < 5 || !n.walled(here, u.path[k]) /* the route comes back along the other side of this wall */)) { near = d; u.pi = k; } }
      const link = u.pi === stopAt ? this.linkStep(u, u.pi) : null;
      if (link) {
        if (near < 0.35 && !this.list.some(o => o.climb && o.climb.link.id === link.id && o.climb.d < (link.apart ?? 1.1))) {
          u.climb = { link, d: 0, x: p.x, z: p.z }; u.mem.was = u.state;
          this.note(u, 'climb', link.crossing ? 'Crossing the moat' : 'Climbing');
          S.emit('climb', u.id, link.crossing ? `${label(u.id)} started across the moat on ${label(link.id)}` : `${label(u.id)} started up ${label(link.id)}`,
            arr(p), { other: link.id, crossing: link.crossing });
          return this.ascend(u);
        }
      }
      else if (near < CELL * 1.3 && u.pi < stopAt) u.pi++;
      let look = u.pi; for (let k = u.pi + 1; k <= Math.min(stopAt, u.pi + 14); k += 2) { if ((u.mem.wet || n.clear(here, u.path[k], u.size)) && (u.type !== 'zombear' || wide(this, here, u.path[k]))) look = k; else break; }
      const c = u.path[look], dx = n.x(c) - p.x, dz = n.z(c) - p.z, d = Math.hypot(dx, dz), last = look === u.path.length - 1, toBell = !u.goal && u.side === 'raid' && u.state !== 'retreat';
      const stop = last && (u.ok ? (toBell && db < (u.size === 3 ? 1.65 : 1.15)) || d < 0.2 : d < (toBell ? 2.6 : 0.3)); if (!stop && d > 0.02) { wx = dx / d; wz = dz / d; }
      const nc = u.path[Math.min(u.pi + (vast(u) ? 2 : 1), stopAt)]; /* a golem's belly meets the next tread before its feet do */ const up = Math.max(n.height[u.path[u.pi]], n.height[nc]) - feet; hop = up > 0.06 && up < SCALE + 0.25 && !!(wx || wz) && !u.mem.wade;
    }
    else if (here < 0) { // outside the yard there are no routes: straight back to their engine, or in by the open side the raiders come from
      const Y = n.yard, e = u.engine ? S.engines.find(u.engine) : undefined, k = e ? e.crew.indexOf(u.id) : -1, mid = clamp(p.x, Y.x0 + 0.8, Y.x1 - 0.8), q = e && k >= 0 ? S.engines.seat(e, k) : p.z > Y.z1 + 0.5 || Math.abs(mid - p.x) < 0.8 ? [mid, 0, clamp(p.z, Y.z0 + 0.6, Y.z1 - 0.6)] : [p.x, 0, Y.z1 + 1.5], d = Math.hypot(q[0] - p.x, q[2] - p.z); if (d > 0.1) { wx = (q[0] - p.x) / d; wz = (q[2] - p.z) / d; }
    }
    if (hop && !u.seat && !u.hold && this.scramble(u, feet)) return;
    // tired legs slow down, and come back with rest
    const tired = 0.62 + 0.38 * Math.min(1, u.stamina * 1.6); let sp = baseSpeed(S.T.raiderSpeed, u.pace, u.size) * (0.92 + (u.seed % 17) / 100) * tired * (u.side === 'raid' ? this.roadPace : 1) * (running(u) ? SPRINT.pace : 1) * u.slow * (u.mem.laden ? Number(u.mem.laden) : 1) * u.limp * (u.limp < .5 && (wx || wz) && crawls(u) ? haul(this, u) : 1) * gain * (u.side === 'raid' && u.mem.job === 'go' && this.exposed(p.x, p.z) ? 1.4 : 1), ax = 0, az = 0;
    const g = u.mem.job !== 'go' && S.tick - Number(u.mem.gt ?? -99) < 90 ? this.find(u.mem.guard as string) : undefined; if (g && able(g) && Math.hypot(g.x - p.x, g.z - p.z) < 4 && (g.x - p.x) * wx + (g.z - p.z) * wz < 0.5) sp *= 0.45; // a covered friend lets the shield get ahead, but not once a way in is open
    if (S.cartTracks.length && u.type !== 'warg' && u.type !== 'zombear' && !tall(u)) {
      const crossing = railPose(S.cartTracks, p.x, feet, p.z, wx, wz, (u.hh+u.r)*2);
      if (crossing?.vault && !u.seat && !u.hold && (wx || wz)) {
        const {track,across,spacing,height}=crossing;
        const toward=wx*track.co-wz*track.si;
        if (toward*across<0 && Math.abs(across)>spacing && Math.abs(toward)>.32 && Math.abs(across)<spacing+.77) {
          // Align to the path through the gap, away from the trestle feet.
          const dist=Math.abs(across)+spacing+.76, sign=Math.sign(toward);
          const dx=sign*track.co*dist, dz=-sign*track.si*dist;
          const landing=n.node(p.x+dx,p.z+dz,feet);
          if (landing>=0 && here>=0 && n.clear(here,landing,u.size) && Math.abs(n.height[landing]-feet)<.32) {
            u.vault={start:S.tick,duration:Math.round(HZ*dist/Math.max(1.18,sp*.8)),floor:p.y,
              rise:height+.09,dx,dz};
            return this.vaultRail(u);
          }
        }
      } else if (crossing) sp *= 1 - crossing.weight * (crossing.duck ? .41 : .36);
    }
    if (u.type === 'zombear') sp *= footing(this, u, here); // at full speed it would run over the edge
    u.slow = 1; let pressure = 0, bx = 0, bz = 0;
    const thin = S.tick < ((u.mem.thin as number) ?? 0);
    if (!u.seat && !thin) for (const o of this.list) {
      if (o === u || o.b.gone || o.state === 'down' || o.state === 'fallen' || (vast(u) && !vast(o)) || o.mem.ride) continue;
      if (lies(o)) { const c = clear(o, p.x, p.z); if (c.d < ROOM && Math.abs(feet - this.feet(o)) < 1.2) { const f = 6 * (ROOM - c.d) / c.d; bx += c.x * f; bz += c.z * f; } continue; }
      const dx = p.x - o.x, dz = p.z - o.z; if (dx > 1.5 || dx < -1.5 || dz > 1.5 || dz < -1.5) continue; const d = Math.hypot(dx, dz), min = u.r + o.r + 0.22; if (d > 1.5 || d < 1e-3 || Math.abs(tall(u) || tall(o) ? feet - this.feet(o) : p.y - o.y) > 1.2) continue;
      if (d < min) { const f = (min - d) / min; pressure += f; ax += (dx / d) * f * 2.2; az += (dz / d) * f * 2.2; }
      const ahead = -(dx * wx + dz * wz) / d; if (ahead > 0.75 && d < 1 && o.id !== u.mem.ward) { const lead = o.vx * wx + o.vz * wz, x = dx * wz - dz * wx; sp = Math.min(sp, Math.max(0.5, lead + (d - min) * 2)); if (lead < 0.4) { const s = (Math.abs(x) < 0.06 ? u.lean : Math.sign(x)) * 1.1; ax += wz * s; az -= wx * s; } } // round someone who stands still
    }
    if (S.tick - Number(u.mem.kt ?? -9) <= 1) { const dx = (u.mem.kx as number) - p.x, dz = (u.mem.kz as number) - p.z, d = Math.hypot(dx, dz) || 1, side = (dx * wz - dz * wx) / d; ax += wz * side * 0.9; az -= wx * side * 0.9; } // under fire, shields close up sideways, never faster (cover)
    if (this.high(u) || (u.side === 'home' && !u.path.length)) { ax = 0; az = 0; } // nobody gets nudged off a wall
    else if ((ax || az) && here >= 0 && n.height[here] > n.base[here % n.n] + 1 && !vast(u) && u.type !== 'zombear' /* they come down the far side any way they can */ && this.brink(here, p, feet, wx * sp + ax, wz * sp + az)) { ax = 0; az = 0; } // nor off a rampart, a stair or a deck that people walk on
    if (bx || bz) { const f = Math.min(1, 3 / Math.hypot(bx, bz)); ax += bx * f; az += bz * f; } // out from under a golem
    if (u.type === 'zombear') { const [x, z] = room(this, u); ax += x; az += z; }
    if (u.stuck > 0 && !thin) { u.stuck--; const t = wx; wx = wx * 0.4 - wz * u.lean * 0.9; wz = wz * 0.4 + t * u.lean * 0.9; }
    // Give way under pressure. A wet step or a landing takes a moment to regain traction.
    if (S.realm && !u.seat && !this.high(u)) {
      const crowd = Math.min(1, pressure * 1.7);
      sp *= 1 - 0.26 * crowd - 0.1 * S.weather.rain;
      if (hop && crowd > 0.25) u.mem.unsteady = S.tick + 14;
      if (S.tick < Number(u.mem.unsteady ?? 0)) sp *= 0.8;
      u.mem.squeeze = crowd;
    }
    const mountish = isMount(u.type); if (u.type === 'dornak') sp *= steer(u, wx, wz) * (u.mem.wade ? .65 : 1); else if (mountish && (wx || wz)) { sp *= rein(u, wx, wz); wx = Math.sin(u.yaw); wz = Math.cos(u.yaw); ax *= .4; az *= .4; } // only ever the way it faces
    // Plant the paws and pivot before accelerating away from a defeated foe.
    // Walking backwards at full speed twists the hind legs through the turn.
    const fleeing = u.b.animal && u.state==='retreat' && (wx || wz);
    if (fleeing) {
      const turn = wrap(Math.atan2(wx,wz)-u.yaw);
      u.yaw += clamp(turn, -.085, .085);
      sp *= Math.max(0, Math.cos(turn));
    }
    let gx = wx * sp + ax, gz = wz * sp + az;
    // Crowd avoidance can steer a whole column off a ford even with a dry
    // route. Steer along the bank while walking, never rescue a shove into it.
    const bank = S.s.moats && (u.side === 'home' || (u.mem.job === 'go' && here >= 0 && n.height[here] >= 0));
    if ((S.moats.any || bank) && feet < 0.6 && u.mem.job !== 'wade' && u.type !== 'dornak') [gx, gz] = S.moats.shy(p.x, p.z, gx, gz);
    let ix = (gx - lv.x) * u.mass * 0.35, iz = (gz - lv.z) * u.mass * 0.35; const m = Math.hypot(ix, iz), cap = (vast(u) || u.type === 'infernalGolem' ? 4 * u.mass : mountish ? 9 * u.mass : u.type === 'zombear' ? 3500 : u.size ? 900 : 620) / HZ * (S.realm ? 1 - S.weather.rain * 0.26 : 1); if (m > cap) { ix *= cap / m; iz *= cap / m; }
    rb.applyImpulse({ x: ix, y: 0, z: iz }, true); if (hop && lv.y < 1.2) rb.setLinvel({ x: rb.linvel().x, y: 1.9, z: rb.linvel().z }, true);
    if (n.tall && lv.y < -2.2 && here >= 0 && feet < n.height[here] + 0.5 && u.path.length) rb.setLinvel({ x: rb.linvel().x, y: -2.2, z: rb.linvel().z }, true); // step by step down the stairs, not a fall
    const facingPrey = (u.b.animal === 'bear' || u.type === 'zombear') && (u.state === 'fight' || S.tick < Number(u.mem.rest));
    const hs = Math.hypot(lv.x, lv.z), aim = u.sweep ?? u.act ?? u.deed, look = aim ? [Math.sin(aim.yaw), 0, Math.cos(aim.yaw)] : u.face && (hs < 0.6 || u.mem.hauls || facingPrey || u.pose === ANIM.wall || u.pose === ANIM.roof) ? sub(u.face, arr(p)) : hs > (u.mem.wet ? .15 : 0.5) ? arr(lv) : u.state === 'capture' ? [B[0] - p.x, 0, B[2] - p.z] : null;
    if (look && !fleeing && u.type !== 'dornak' && !mountish && !(tall(u) && u.hold && grips(u))) {
      const turn = wrap(Math.atan2(look[0], look[2]) - u.yaw) * (u.type === 'golem' ? .05 : .15);
      u.yaw += tall(u) && onBack(u) ? clamp(turn, -.006, .006) : turn;
    }
    rb.setRotation(qo(u.type === 'dornak' && u.mem.tilt ? qmul(yawQ(u.yaw), axisQ([1, 0, 0], Number(u.mem.tilt))) : yawQ(u.yaw + (!u.sweep && u.type !== 'dornak' && S.realm && hs > 0.3 ? u.lean * Number(u.mem.squeeze ?? 0) * 0.48 : 0))), true); tire(this, u, hs);
    // three seconds on one spot right beside a wall or the water, which the map takes for the top of the one or the bottom of the other
    if (S.tick % 60 === u.i % 60 && (u.mem.parked || n.off(here, feet))) u.mem.parked = n.off(here, feet) && Math.hypot(p.x - u.px, p.z - u.pz) < .15 ? +(u.mem.parked ?? 0) + 1 : 0;
    if (S.tick % 60 === u.i % 60) { if ((wx || wz) && (u.ok || here < 0) && Math.hypot(p.x - u.px, p.z - u.pz) < (u.limp < .5 ? .04 : 0.15)) { u.stuck = 35; u.lean = -u.lean; u.next = Math.min(u.next, S.tick + 5); if ((u.mem.jam = ((u.mem.jam as number) ?? 0) + 1) > 1 && (+u.mem.jam! <= 4 || !this.clamber(u, feet))) this.wriggle(u); } else if (!u.hold) u.mem.jam = 0; u.px = p.x; u.pz = p.z; }
    // three seconds without getting anywhere: squeeze past whoever stands there, shoulder first
    if (!vast(u) && S.tick % 180 === u.i % 60) { if ((wx || wz) && !u.seat && !u.hold && Math.hypot(p.x - ((u.mem.jx as number) ?? 99), p.z - (u.mem.jz as number)) < (u.limp < .5 ? .2 : 0.7)) { u.mem.thin = S.tick + (S.realm ? 42 : 180); u.b.col.setCollisionGroups(THIN); } u.mem.jx = p.x; u.mem.jz = p.z; }
    else if (u.mem.thin && !thin && u.state !== 'retreat' && !this.list.some(o => o !== u && !o.b.gone && Math.hypot(o.x - p.x, o.z - p.z) < 0.55)) { u.mem.thin = 0; u.b.col.setCollisionGroups(SOLID); }
    u.air = lv.y < (u.type === 'stealthGrappler' ? -7 : -3.2) /* a grappler lands on her feet from two metres up */ && !u.mem.wet ? u.air + 1 : 0; if (u.air > 4) this.topple(u, 'Lost footing and fell', null);
  }
  /** Whether a step that way leads over an edge too high to step down from. */
  private brink(here: number, p: { x: number; z: number }, feet: number, x: number, z: number) {
    const n = this.sim.nav, l = Math.hypot(x, z); if (l < .05) return false;
    for (const d of [.25, .5]) { const c = n.cell(p.x + x / l * d, p.z + z / l * d); if (c < 0) return true; if (feet - n.height[n.lift(here, c)] > SCALE) return true; }
    return false;
  }
  /** Caught between low stones with a gap too narrow for them, though the map shows a way: over the top by hand, on to the next clear spot of the route. True once they have started. */
  private clamber(u: Person, feet: number): boolean {
    const S = this.sim, n = S.nav, P = u.path, p = u.b.rb.translation(); if (u.size > 1 || u.hold || u.seat || u.b.animal || u.type === 'warg' || u.type === 'zombear' || isMount(u.type) || u.mem.wet) return false;
    const wedged = [...S.touching(u.b)].some(id => { const b = S.body(id); return !!b && !b.gone && !b.frame && b.kind === 'stone' && (b.rb.isSleeping() || len(arr(b.rb.linvel())) < .1); }); if (!wedged) return false;
    const here = n.node(p.x, p.z, feet); if (here < 0) return false; let rise = feet;
    // where there is room for both feet if he can, or else up on what stands on either side of the slot
    for (const loose of [false, true]) for (let k = u.pi + 1; k < Math.min(P.length, u.pi + 12); k++) {
      if (this.linkStep(u, k - 1)) break; const h = n.height[P[k]], x = n.x(P[k]), z = n.z(P[k]), dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > 2.2) break; if (d < .7 || Math.abs(h - feet) > SCALE) continue;
      let lo = h, top = h; for (let a = 0; a < 8; a++) { const c = n.cell(x + Math.sin(a * Math.PI / 4) * .27, z + Math.cos(a * Math.PI / 4) * .27), y = c < 0 ? Infinity : n.height[n.lift(P[k], c)]; lo = Math.min(lo, y); top = Math.max(top, y); } if (loose ? top > feet + SCALE : top - lo > .2) continue;
      rise = feet; for (let i = 1, m = Math.ceil(d / .12); i < m; i++) for (const s of [-.22, 0, .22]) { const c = n.cell(p.x + dx * i / m + dz / d * s, p.z + dz * i / m - dx / d * s); rise = c < 0 ? Infinity : Math.max(rise, n.height[n.lift(here, c)]); } if (rise > feet + SCALE + .05 || rise < feet + .15) continue;
      if (this.list.some(o => o !== u && !o.b.gone && o.state !== 'down' && Math.hypot(o.x - x, o.z - z) < u.r + o.r)) return false; // not on to somebody's head
      u.vault = { start: S.tick, duration: Math.round(HZ * Math.max(1.1, d / 1.4) / Math.max(.4, u.limp)), floor: p.y, rise: Math.max(rise, top) - feet + .06, end: top - feet + .02, dx, dz }; u.mem.jam = 0; this.vaultRail(u); return true;
    }
    return false;
  }
  /** Wedged between fallen timber: shoves it aside and scrambles over. */
  private wriggle(u: Person) {
    const S = this.sim; for (const id of S.touching(u.b)) { const b = S.body(id); if (!b || !b.shifted || b.frame || (b.kind !== 'log' && b.kind !== 'board')) continue; const p = b.rb.translation(), m = Math.min(90, b.rb.mass()) * 1.2, d = Math.hypot(p.x - u.x, p.z - u.z) || 1; b.rb.applyImpulse({ x: ((p.x - u.x) / d) * m, y: 0.3 * m, z: ((p.z - u.z) / d) * m }, true); }
    if (vast(u) || u.mem.hauls) return; // with his hands on a stone he does not jump
    const q = u.b.rb.linvel(); u.b.rb.setLinvel({ x: q.x, y: 2.1, z: q.z }, true);
  }
  /** Follows a ladder or ramp. Anything that takes the ladder away drops the climber. */
  private ascend(u: Person) {
    const c = u.climb!, S = this.sim, rb = u.b.rb, via = c.link.via;
    const pile = this.horde?.owns(c.link);
    if (pile) u.b.col.setCollisionGroups(PILE);
    if (!pile && !S.nav.links.some(l => l.id === c.link.id)) { u.climb = null; return this.topple(u, `${label(c.link.id)} went down under them`, c.link.id); }
    c.d += (c.link.rate * u.limp) / HZ; let d = c.d, k = 0; while (k < via.length - 2 && d > dist(via[k], via[k + 1])) { d -= dist(via[k], via[k + 1]); k++; }
    const a = via[k], b = via[k + 1], L = Math.max(0.01, dist(a, b)), t = Math.min(1, d / L), q = add(a, [(b[0] - a[0]) * t, (b[1] - a[1]) * t, (b[2] - a[2]) * t]), dir = sub(b, a), on = Math.max(0, 1 - c.d / 0.4); q[0] += (c.x - via[0][0]) * on; q[2] += (c.z - via[0][2]) * on; // the first step is a step, not a jump
    // Crossing follows a recorded path, bypassing normal walking collisions.
    // Never teleport a passenger into a post or a gate that closed mid-step.
    if (c.link.crossing && S.w.intersectionWithShape(
      { x: q[0], y: q[1] + u.hh + u.r + 0.02, z: q[2] }, rb.rotation(), u.b.col.shape,
      undefined, undefined, u.b.col, undefined, col => {
        const b = S.bodyOf(col);
        return !col.isSensor() && (!b || (b.kind !== 'unit' && b.kind !== 'ladder' && b.kind !== 'bolt' && b.kind !== 'trap'));
      })) {
      u.climb = null;
      return this.topple(u, 'The moat crossing was blocked', c.link.id);
    }
    rb.setTranslation({ x: q[0], y: q[1] + u.hh + u.r + 0.02, z: q[2] }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); u.pose = ANIM.climb; u.poseT = (c.d * 0.8) % 1; if (c.link.yaw !== undefined) u.yaw = c.link.yaw; else if (Math.hypot(dir[0], dir[2]) > 0.1) { const to = Math.atan2(dir[0], dir[2]), by = Math.atan2(Math.sin(to - u.yaw), Math.cos(to - u.yaw)); u.yaw = pile ? u.yaw + Math.max(-.1, Math.min(.1, by)) : to; } rb.setRotation(qo(yawQ(u.yaw)), true);
    // The last segment of a pile is a drop, not a ladder on the far
    // side. Release over clear ground and let gravity and fall damage act.
    if (pile && k >= via.length - 3) u.pose = ANIM.move;
    else if (pile) { u.poseT = (c.d * .62 + own(u, 7)) % 1; rb.setRotation(qo(tipped(u.yaw, .42 + .14 * Math.sin(c.d * 5 + 6 * own(u, 53)))), true); } // on all fours up the slope
    if (k === via.length - 2 && (pile || t >= 1)) {
      if (pile) {
        u.b.col.setCollisionGroups(SOLID);
        u.mem.thin = 0;
        rb.setLinvel({ x: 0, y: 0, z: -1.4 }, true);
      }
      u.climb = null; u.pose = 0; u.plannedAt = -1; u.next = S.tick + 1; u.path = []; this.note(u, (u.mem.was as AgentState) === 'climb' ? 'seek' : ((u.mem.was as AgentState) ?? 'seek'), c.link.crossing ? 'Across the moat' : 'Over the top'); }
  }

  // ---- harm ----
  struck(b: Body, f: Blow): boolean {
    const u = this.byBody.get(b); if (!u || u.state === 'down') return false;
    const S = this.sim, o = S.body(f.by); if (!o || o.kind === 'unit' || o.kind === 'trap') return false;
    const golem = vast(u), thrown = golem && S.engines.throwing.speed(o), velocity = f.incoming ?? (thrown || arr(o.rb.linvel()));
    // Contact impulse already includes mass, drop speed and the angle of impact.
    // Keep the existing projectile thresholds. Light debris can do a single HP.
    const hard = f.J / u.mass, by = f.by;
    if (golem) {
      // a stone in flight or the load of a trap brings all its weight and speed, however short the touch
      const heavy = thrown || (f.incoming && S.rigged(o) && velocity), force = heavy ? len(heavy) * o.rb.mass() : f.J, harm = battered(o, thrown ? f.J : Math.max(f.J, force)); if (harm < .5 || len(velocity) < .9) return false;
      // a beam across the front meets the middle of its body first, but it is the stone the beam is nearest to that takes the blow
      const near = !thrown && S.rigged(o) ? touch(this, u, o, 1) : null, at = near?.at ?? f.at;
      S.later(() => this.batter(u, harm, by, `Struck by ${label(by)}`, 'blow', at, velocity, force, by, near?.part));
      return true;
    }
    if (len(velocity) < 0.9 || hard < S.T.balance) return false;
    // A workshop trap's heavy load falling, swinging or rolling into someone
    // puts them out of the fight. Everything else keeps the ordinary blow.
    const crushed = !S.rigged(o) ? 0 : crushing(o.rb.mass(), len(velocity), S.T.crush);
    const mass = o.rb.mass(), heavy = S.engines.throwing.speed(o) ?? (f.incoming && S.rigged(o) ? velocity : null), force = heavy ? Math.max(f.J, len(heavy) * mass) : f.J, /* asked now: the stone may be gone by then */ bit = shard(o);
    S.later(() => {
      this.fling(u, velocity, mass); u.mem.swept = by;
      if (mass > u.mass * 0.4) this.testudos.bowl(u, velocity, by);
      // a handful of broken stone from a siege giant: one wound a throw, however many pieces find him, and none through a shield held towards them
      const again = bit && u.mem.stoned === o.parent && S.tick - Number(u.mem.stonedAt) < 2 * HZ; if (bit && !again) { u.mem.stoned = o.parent; u.mem.stonedAt = S.tick; }
      const guarded = bit && !!SHIELDS[u.type] && (k => !!k && Math.abs(wrap(Math.atan2(k.x - u.x, k.z - u.z) - u.yaw)) < 1)(this.find(o.parent!));
      const struck = bit ? +!(again || guarded) : hard > (f.incoming ? 3 : 5.5) ? Math.ceil((hard - 3) / 2.5) : 0;
      if (crushed > struck) this.hurt(u, crushed, by, `Crushed by ${label(by)}`, 'blow', undefined, velocity, false, force);
      else if (struck) this.hurt(u, struck, by, `Struck by ${label(by)}`, 'blow', undefined, velocity, false, force);
      if (u.state !== 'down' && u.state !== 'fallen' && u.state !== 'recovering') this.topple(u, `Knocked over by ${label(by)}`, by);
    });
    return true;
  }
  /** A heavy blow on a golem lands on the limb nearest to where it hit, and enough force takes that limb off. A limb takes half the harm, until it goes. */
  batter(u: Person, amount: number, by: string, how: string, kind: Harm, at: V3, dir: V3, force: number, thing = by, part = partAt(this, u, at)) {
    if (u.state === 'down' || u.b.gone) return;
    // one stone that bounces or a beam that rests on it is one blow, at its hardest
    const t = this.sim.tick, seen = u.blows ??= new Map(), old = seen.get(thing), was = old && t - old.t < 60 ? old : { t, force: 0, harm: 0 }, more = force - was.force, harm = amount - was.harm; was.t = t;
    if (more <= 0 && harm <= 0) return; seen.set(thing, { t, force: Math.max(force, was.force), harm: Math.max(amount, was.harm) });
    const off = wrench(this, u, part, force, Math.max(0, more), thing);
    this.hurt(u, Math.max(0, harm) * (isLimb(part) && u.type === 'golem' ? .5 : 1) + (off ? 3 : 0), by, how, kind, part, dir, off);
    if (off) maim(this, u, part, dir, force, by);
  }
  arrow(b: Body, dir: V3, by: string, how: string, at?: V3, plunge = false) {
    const u = this.byBody.get(b); if (!u || u.state === 'down') return; // shields are tested before this, in the flight (shots.ts)
    // A spent shaft has less chance of finding a way through plate.
    if (plunge && isPlated(u.type) && this.sim.rand(this.sim.tick + u.i, 321) >= .25) return;
    const man = this.find(by)?.type === 'crossbow', bolt = man||this.sim.shots.bolted(by), cart = bolt && this.sim.engines.find(by)?.type === 'volley', hits = man && u.type !== 'golem' ? 3 : 2; // the small crossbow in a trap hits softer, and bark blunts either (golem.ts soak)
    if (u.type === 'infernalGolem' && at && at[1] > u.y + .4) damageBelfry(this, u, bolt ? hits : 1, by);
    if (u.type === 'dornak' && at) return pricked(this, u, at, bolt ? hits : 1, by, bolt ? 'Hit by a crossbow bolt' : how, bolt ? 'bolt' : 'arrow', dir); if (bolt) { // straight through a shield
      this.hurt(u, hits, by, 'Hit by a crossbow bolt', 'bolt', undefined, dir);
      if (u.hp > 0 && u.mass <= HALT.mass && !u.mem.ride && !u.b.animal && cart) { u.mem.stunned = this.sim.tick + HALT.floor; u.mem.set = undefined; this.topple(u, 'Knocked down by a volley', by); u.b.rb.applyImpulse({ x: dir[0] * 1.6 * u.mass, y: .4 * u.mass, z: dir[2] * 1.6 * u.mass }, true); }
      return;
    }
    this.hurt(u, 1, by, how, THROWN.test(how) ? 'cut' : 'arrow', undefined, dir);
  }
  // ---- fighting ----
  /** Only raiders have nerves to lose. The castle's people have nowhere to run and fight on, and tire instead. */
  private nerve(u: Person) { return u.side === 'raid' ? nerveLeft(u.stress, u.nerve) : 1; }

  led(u: Person) {
    return !u.b.animal && this.captains.some(k => k !== u && k.side === u.side && able(k) && k.state !== 'retreat' && k.state !== 'hesitate' && k.state !== 'regroup' &&
      Math.hypot(k.x - u.x, k.z - u.z) < CAPTAIN_RADIUS);
  }

  /** The most that anybody else of the castle standing within reach of him gives him, in steps. Only the strongest counts. */
  private aura(u: Person, what: 'banner' | 'ward') {
    let most = 0;
    for (const o of this.list) {
      if (o === u || o.side !== 'home' || !o.career) continue;
      const m = mods(o.type, o.career); if (m[what] <= most || !able(o)) continue;
      if (Math.hypot(o.x - u.x, o.z - u.z) <= (m.banner ? m.wide ? AURA.wide : AURA.banner : AURA.ward)) most = m[what];
    }
    return most;
  }
  /** Another soldier of the castle beside him, or only another of his own kind. */
  private company(u: Person, reach: number, kind?: string) {
    return this.list.some(o => o !== u && o.side === 'home' && !!o.career && (!kind || o.type === kind) && Math.hypot(o.x - u.x, o.z - u.z) <= reach && Math.abs(o.y - u.y) < 1.5 && able(o));
  }
  /** How much of the fire that reaches wood here never takes hold, 0 to 1. */
  damp(p: V3) {
    let most = 0;
    for (const o of this.list) if (o.type === 'mason' && o.career && able(o)) { const m = mods(o.type, o.career); if (m.damp > most && dist(this.at(o), p) <= AURA.damp) most = m.damp; }
    return most;
  }

  combat(u: Person) {
    if (u.type === 'zombie' || u.type === 'zombear') return COMBAT.steady;
    const mood = COMBAT[combatMood(this.nerve(u), u.side === 'raid', this.sim.fire.frightens(u.x, u.y, u.z), this.led(u))];
    const c = u.career, w = weary(this, u);
    if (!c || u.type === 'mason') return w.time === 1 ? mood : { time: mood.time * w.time, spread: mood.spread * w.spread, hit: mood.hit * w.hit, hesitate: mood.hesitate };
    const m = mods(u.type, c), flag = u.side === 'home' ? this.aura(u, 'banner') : 0; let { speed, hit } = m;
    if (m.alone || m.crowd) speed += this.company(u, AURA.company) ? -m.crowd : m.alone;
    if (m.rank && this.company(u, 2, 'pikeman')) hit += m.rank;
    if (m.after && u.mem.spent) { speed += m.after; hit += m.after; }
    // Attack speed is a rate. Ranged accuracy controls aim spread, melee accuracy controls hit chance.
    return { time: mood.time * w.time * (1 - GAIN.speed * speed) / (1 + GAIN.banner * flag),
      spread: mood.spread * w.spread * (1 - GAIN.aim * m.aim) * (1 - GAIN.bannerAim * flag),
      hit: mood.hit * w.hit * (1 + GAIN.hit * hit) * (1 + GAIN.bannerAim * flag), hesitate: mood.hesitate };
  }

  // Only between attacks. Reacquiring a target cannot keep restarting a flinch.
  hesitates(u: Person, ticks: number) {
    if (!ticks) return false;
    const t = this.sim.tick;
    if (t - Number(u.mem.flinch ?? -Infinity) >= 3 * HZ) u.mem.flinch = t;
    return t - Number(u.mem.flinch) < ticks;
  }

  /** How much longer than somebody steady and unhurt they take over what their hands do. */
  haste(u: Person) { return u.grip * this.combat(u).time * (!u.b.animal && u.side === 'home' && this.sim.tick < this.rallyUntil ? .76 : 1); }
  /** One swing after another. `hit` runs once per swing, at the moment it lands. */
  swing(u: Person, every: number, pose: number, hit: () => void, foe?: Person,bear?:'rush') {
    const t = this.sim.tick, effect = pose === ANIM.repair ? COMBAT.steady : this.combat(u);
    const rally = !u.b.animal && u.side === 'home' && t < this.rallyUntil;
    every = Math.round(every * u.grip * effect.time * (rally ? .76 : 1));
    const was = u.mem.every as number;
    let k = u.mem.swung === t - 1 ? (t - (u.mem.swing as number)) % was : 0;
    if (k === 0) {
      if (this.hesitates(u, effect.hesitate)) return;
      if (u.type === 'longbow' && pose === ANIM.shoot && u.mem.plunge && u.mem.swung !== t - 1)
        k = joinDraw(this, u, every);
      u.mem.swing = t - k;
      if (u.mem.bootTarget) u.mem.bootTarget = null;
    } else if (was !== every) {
      // Preserve the side of contact when a wound or morale changes the pace.
      // A faster recovery must not wrap straight into the next wind-up.
      const at = Math.round(every * .55), phase = Math.round(k / was * every);
      k = k > Math.round(was * .55) ? clamp(phase, at + 1, every - 1) : clamp(phase, 1, at);
      u.mem.swing = t - k;
    }
    u.mem.swung = t; u.mem.every = every;
    u.pose = pose; u.poseT = k / every;
    const contact = k === Math.round(every * .55);
    if (!contact && k !== 0) return;

    const canKick = pose === ANIM.strike && !bear && (isKnight(u.type) || u.type === 'orc');
    if (canKick && frontKick(this, u, foe, contact)) return;
    if (!foe) { if (contact) hit(); return; }

    // Use the existing combat roll, including misses and the fourth shove.
    // Record the actual opponent even in a crowd or after a change of target.
    const hp = foe.hp, bash = u.type === 'guard' && ((Number(u.mem.blows) || 0) + 1) % 4 === 0;
    const dx = u.x - foe.x, dz = u.z - foe.z;
    const facing = dx * Math.sin(foe.yaw) + dz * Math.cos(foe.yaw) > .15;
    const block = foe.type === 'guard' || foe.type === 'footman' || foe.type === 'shield';
    const parry = isKnight(foe.type) || foe.type === 'orc' || foe.type === 'axeman' || foe.type === 'captain';
    if (contact) hit();
    const result = !contact ? 'windup' : hp > foe.hp ? 'hit' : !facing ? 'evade' :
      block ? 'block' : parry ? 'parry' : 'evade';
    if (canKick && contact) {
      u.mem.turnedBy = result === 'block' || result === 'parry' ? foe.id : null;
      u.mem.turnedAt = t;
    }
    this.sim.exchange({ tick: t, from: u.b.slot, to: foe.b.slot, bash, result,...(bear?{bear}:{}),...(bear && contact && this.bears.held(foe) && hp>foe.hp?{start:t}:{}),
      pos: [(u.x + foe.x) / 2, (u.y + foe.y) / 2 + (bash ? .24 : .4), (u.z + foe.z) / 2] });
  }
  /** The nearest standing enemy within range, on about the same level. */
  foe(u: Person, range: number, pick?: (o: Person) => boolean): Person | null {
    let best: Person | null = null, bd = range;
    for (const o of this.list) {
      if ((o.side === u.side && !(o.b.animal && !this.packs.of(o))) || o.b.gone || o.state === 'down' || o.mem.hidden) continue;
      // A shut gate protects the animal from melee on both sides.
      if (o.b.animal && (this.sim.tick <= SETTLE || Math.hypot(o.x-u.x,o.z-u.z) >= bd || !this.sim.shots.sees(this.at(u),this.at(o)))) continue;
      const d = Math.hypot(o.x - u.x, o.z - u.z);
      if (d >= bd) continue;
      const dy = tall(u) || tall(o) ? (o.y - o.hh - o.r) - (u.y - u.hh - u.r) : o.y - u.y;
      if (Math.abs(dy) <= 1.1 && !unseen(o, u) && (!this.sim.shots.clouds.length || !this.sim.shots.shrouded(this.eye(u), this.eye(o))) && (!pick || pick(o))) { bd = d; best = o; }
    }
    return best;
  }
  /** How fast `f` goes, as somebody about to shoot at them would guess. */
  pace(f: Person, a: number, b: number): V3 { const k = judged(a, b); return [f.vx * k, 0, f.vz * k]; }
  /** Draws a bow on a point and lets go. When that is a person on the move, `f` says who, and the archer allows for the pace they seem to go at.
   * spread is the aiming error in radians. Returns false when out of range. */
  loose(u: Person, to: V3, f: Person | null, spread: number, fire = false, plunge = false): boolean {
    if (u.side === 'home' && this.sim.orders.holdFire) return false;
    if (this.sim.shots.shrouded(this.eye(u), to)) return false;
    if (f && !plunge) to = aimed(this, u, f, to);
    const S = this.sim, from = this.eye(u), w = S.weather.wind; let vel0: V3 | null = null, t = dist(from, to) / ARROW.speed; const vel: V3 = f ? this.pace(f, S.rand(S.tick * 31 + u.i, 11), S.rand(S.tick * 31 + u.i, 12)) : [0, 0, 0], g = (k: number) => (S.rand(S.tick * 31 + u.i, k) + S.rand(S.tick * 31 + u.i, k + 1) + S.rand(S.tick * 31 + u.i, k + 2) - 1.5) * 2;
    spread *= this.combat(u).spread; if (f) spread += evade(this, f); if (dazed(this, u)) spread += .22;
    if (plunge) {
      const radius = Math.max(.65, dist(from, to) * spread * 1.65);
      vel0 = plungingShot(S, from, to, vel, f?.id ?? String(u.mem.mark), [g(1) * radius, 0, g(5) * radius]);
      if (!vel0) return false;
    } else for (let i = 0; i < 3; i++) { const k = 0.35 * ARROW.wind * t * t, q: V3 = [to[0] + vel[0] * t - w[0] * k, to[1], to[2] + vel[2] * t - w[1] * k]; vel0 = S.shots.solve(from, q); if (!vel0) return false; t = Math.hypot(q[0] - from[0], q[2] - from[2]) / Math.max(1, Math.hypot(vel0[0], vel0[2])); }
    let more = 0; // arrows that go with this one, for a master of the volley
    if (u.side === 'home') {
      const bolt = u.type === 'crossbow', skill = mods(u.type,u.career);
      const saved = bolt && S.rand(S.tick,u.i+997) < GAIN.save*skill.save;
      if (!spendShot(S,fire ? 'fire' : bolt ? 'bolts' : 'arrows',u.id,saved)) {
        this.note(u,'guard','Out of ammunition'); return false;
      }
      if (u.career) u.career.shots++;
      if (skill.twin && u.career!.shots % 3 === 0) more = skill.twin;
    }
    if (plunge) {
      S.shots.loose(u.id, u.side, from, vel0!, fire, true);
      for (let i = 0; i < more; i++) { const wide = Math.max(1.3, dist(from, to) * spread * 2), v = plungingShot(S, from, to, vel, f?.id ?? String(u.mem.mark), [g(21 + i * 8) * wide, 0, g(25 + i * 8) * wide]); if (v) S.shots.loose(u.id, u.side, from, v, fire, true); }
      S.shots.alert(u.side, from, to);
      return true;
    }
    const h = Math.hypot(vel0![0], vel0![2]), c = vel0!, send = (a: number, b: number) => { const out: V3 = [c[0] * Math.cos(a) - c[2] * Math.sin(a), c[1] + h * b, c[2] * Math.cos(a) + c[0] * Math.sin(a)]; S.shots.loose(u.id, u.side, from, mul(out, ARROW.speed / len(out)), fire); };
    send(g(1) * spread, g(5) * spread);
    for (let i = 0; i < more; i++) send(g(21 + i * 8) * (spread + .03), g(25 + i * 8) * (spread + .02));
    S.shots.alert(u.side, from, to); return true; // whoever it is meant for sees it coming
  }
  /** Under the eyes of enough archers nobody strolls. */
  private exposed(x: number, z: number) { const c = this.sim.nav.cell(x, z); return c >= 0 && this.war.seen(c) >= (this.sim.s.rush ?? 99); }
  eye(u: Person): V3 { return [u.x, u.y + 0.62, u.z]; }
  /** Leaves an engine's crew. */
  /** Lets someone slip between others for a moment. */
  slip(u: Person) { u.mem.thin = this.sim.tick + 12; u.b.col.setCollisionGroups(THIN); }
  quit(u: Person) { if (!u.engine) return; const e = this.sim.engines.find(u.engine); if (e) { const i = e.crew.indexOf(u.id); if (i >= 0) e.crew.splice(i, 1); } u.engine = null; u.seat = null; }
  /** The way something came, seen from the body it hit. */
  private way(u: Person, d: V3) { return { yaw: wrap(Math.atan2(d[0], d[2]) - u.yaw), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])) }; }
  /** An arrow stuck in their shield: no harm, a little fright. */
  blocked(u: Person, by: string, dir: V3, how: 'arrow' | 'cut' = 'arrow') {
    if (u.b.gone) return;
    this.fright(u, 0.05, 'arrows');
    this.sim.wound({ tick: this.sim.tick, id: u.id, part: 'shield', how, by, ...this.way(u, dir) });
  }
  /** dir is the way the blow travels. Without it, it comes from whoever dealt it. 99 takes anyone down at once and leaves no wound. */
  earn(u: Person, xp: number) {
    const c = u.career, S = this.sim;
    if (!c || u.b.gone || u.state === 'down' || S.result) return;
    const oldTitle = c.title;
    if (gain(c,xp,u.wounds.length)) {
      const earned = !oldTitle && c.title ? ' · '+c.title : '';
      u.mem.rose = Number(u.mem.rose ?? 0) + 1;
      S.emit('rank',u.id,label(u.id)+' reached level '+level(c.xp)+earned+' · '+(pending(c) ? 'choose a specialty' : levelText(u.type as Trade,level(c.xp),c.spec)),this.at(u),
        {power:c.xp,promotion:{xp:c.xp,title:c.title}});
    }
    if (S.realm) S.realm.dirty = true;
  }
  /** The wave is held: everybody who reached a new level in it is named, for the people in the yard to cheer. */
  honours() {
    const all = this.home.filter(u => u.mem.rose && !u.b.gone && u.state !== 'down'), says = risenText(all.map(u => u.type));
    for (const u of this.home) if (u.mem.rose) u.mem.rose = 0;
    if (says) this.sim.emit('rank','bell',says,this.at(all[0]),{raised:all.map(u => u.id)});
  }
  service(u: Person, fire = false) {
    if (!u.career) return;
    if (fire) u.career.fires++; else u.career.repairs++;
    this.earn(u,fire ? 6 : 5);
  }
  private contribution(u: Person, amount: number, by: string) {
    const study = this.sim.study;
    if (!study || this.sim.result) return;
    const who = this.find(by);
    if (u.side === 'home') {
      if (who?.side === 'raid' && !who.b.animal) credit(study,who.type as RaiderType,Math.min(amount,u.hp)*2+(amount>=u.hp?6:0),who.x);
      return;
    }
    if (u.b.animal) return;
    if (who?.career && who.side === 'home') (u.contributors ??= new Map()).set(who,this.sim.tick);
    if (amount < u.hp) return;
    stopped(study,by,isRig(this.sim.bp.pieces.find(p=>p.id===by.replace(/(\d)[a-z]+$/,'$1'))), [u.x,u.z]);
    if (u.type === 'captain') study.fell = (study.fell ?? 0)+1;
    if (u.mem.raised) return; // the same body cannot be fought for twice
    const type = u.type as RaiderType, xp = bodyCost(type);
    for (const [attacker,tick] of u.contributors ?? []) {
      const c = attacker.career!;
      if (attacker === who) {
        c.kills++;
        if (type === 'orc' || type === 'orcbow') c.orcs++;
        if (type === 'troll' || type === 'golem' || type === 'dornak' || type === 'infernalGolem' || type === 'pitLord') c.giants++;
        if (type === 'zombie' || type === 'zombear') c.dead++;
        this.earn(attacker,xp);
      } else if (this.sim.tick-tick <= 10*HZ) {
        c.assists++;
        this.earn(attacker,Math.max(1,Math.round(xp*.3)));
      }
    }
    u.contributors = undefined;
  }
  hurt(u: Person, amount: number, by: string, how: string, kind: Harm = 'blow', part?: Part, dir?: V3, off = false, /** how hard it struck, where it was something heavy, in newton seconds */ force = 0) {
    if (u.state === 'down' || u.b.gone || amount <= 0) return;
    const met: Harm = kind === 'cut' && THROWN.test(how) ? 'arrow' : kind; // armour meets a thrown knife as it meets an arrow, though the wound it leaves is a cut
    if (isPlated(u.type) && met === 'arrow') {
      // Shields have already intercepted blocked shots. Only arrows can find a gap in plate.
      if (kind !== 'arrow' || this.sim.rand(this.sim.tick + u.i * 7919, this.find(by)?.seed ?? 0) >= .08) return;
      how += ' through a gap in the plate';
    }
    if (met === 'burn' && amount < 99 && fireproof(this, u, by)) return;
    if (u.type === 'golem') amount = soak(amount, met);
    else if (u.type === 'dornak') amount = hide(amount, met);
    if (off) amount = Math.min(amount, Math.max(.01, u.hp - SPARED));
    if (u.equipment === 'archer' && kind === 'arrow' && amount < 99 &&
        this.sim.rand(this.sim.tick, u.i + 1931 + (this.find(by)?.i ?? 0) * 53) < .35) return;
    const from = this.find(by), deals = u.side === 'raid' && from?.career && from.side === 'home' ? mods(from.type,from.career) : null;
    if (deals && amount >= 1 && amount < 90) amount += deals.power + (FOLK[u.type as RaiderType]?.big >= .9 ? deals.big : 0);
    if (u.career && amount < 99 && (kind === 'cut'||kind === 'arrow'||kind === 'bolt'||kind === 'blow')) {
      const skill = mods(u.type,u.career), block = GAIN.block*skill.block + GAIN.ward*this.aura(u,'ward');
      if (block > 0 && this.sim.rand(this.sim.tick, u.i+931) < block) {
        if (skill.riposte && met !== 'arrow' && met !== 'bolt' && from && from.side === 'raid' && able(from) && Math.hypot(from.x-u.x,from.z-u.z) < 2.2) {
          this.hurt(from,skill.riposte,u.id,`Struck back by ${label(u.id)}`,'cut');
          if (skill.knock && from.hp > 0 && FOLK[from.type as RaiderType].big < .9) this.topple(from,`Knocked down by ${label(u.id)}`,u.id);
        }
        return;
      }
      // Once a wave he stays up. It is written down by the number of the wave.
      const wave = 1 + (this.sim.realm?.s.wave ?? 0);
      if (skill.last && amount >= u.hp && u.mem.stood !== wave) { u.mem.stood = wave; if (u.hp <= 1) return; amount = u.hp-1; }
    }
    this.contribution(u,amount,by);
    const chip = u.type === 'golem' && !off && amount < 1 && u.hp > amount; if (chip) { u.hp -= amount; return rattle(this, u, amount); } // a scratch on the stone
    const S = this.sim, p = this.at(u), name = this.name(u); u.hp -= amount; S.realm?.injured(u); let says = '';
    if (u.type === 'infernalGolem' && (u.hp <= 0 || met === 'burn' || force > 0)) damageBelfry(this, u, u.hp <= 0 ? Infinity : amount, by);
    if (u.b.animal === 'bear') this.bears.interrupted(this, u, by);
    const source = S.body(by), attacker = source?.animal;
    const action = attacker ? fittings[attacker].label + (attacker === 'dog' ? ' bit ' : ' mauled ') + name : undefined;
    if (amount < 99) {
      const k = S.tick * 7 + u.i, n = u.wounds.length, w: Scar = { part: part ?? caught(u, pickPart(kind, S.rand(k, 81 + n), S.rand(k, 91 + n)), force, S.rand(k, 101 + n), S.rand(k, 111 + n)), how: kind, ...(off && { off: true as const }) };
      if (!off && lost(u.wounds, w.part)) w.part = 'body'; if (torn(u, w.part, force)) w.off = true;
      const from = !dir && source ? S.pos(source) : null;
      this.scar(u, { ...w, origin: woundOrigin(by, source, S.bp) }); says = woundText(w, bodyKind(u.type)).toLowerCase();
      S.wound({ tick: S.tick, id: u.id, ...w, by, ...this.way(u, dir ?? (from ? [p[0] - from[0], 0, p[2] - from[2]] : [0, 0, -1])), ...(u.hp > 0 ? null : { last: true as const }) });
    }
    if (kind === 'burn') scorched(u); if (u.hp > 0) jarred(this, u);
    this.fright(u, 0.5 * this.calm(u), 'hurt'); this.scare(p, 2.5, 0.15, 'others', u);
    if (u.type === 'golem' && u.hp > 0) rattle(this, u, amount); if (u.type === 'dornak' && u.hp > 0) sore(this, u, amount, by);
    if (u.hp > 0) { S.emit('hurt', u.id, action ?? `${name} was hurt${says ? `: ${says}` : ''}`, p, { other: by, inferred: how }); if (u.type === 'zombear') stung(this, u, by, kind); this.waver(u); if (deals?.pin && kind === 'cut' && !vast(u)) this.root(u,45); return; }
    if (S.realm && u.side === 'raid' && !u.mem.beaten) S.realm.s.downed++; if (u.state !== 'fallen') this.topple(u, how, by, true); u.state = 'down'; this.quit(u); if (u.type === 'zombie') u.b.rb.setAngularDamping(3); if (u.mem.load) S.realm?.dropped(u); u.reason = how; u.since = S.tick; u.pose = ANIM.down; u.b.col.setCollisionGroups(THIN); S.note({ tick: S.tick, id: u.id, state: 'down', reason: how, route: null });
    takeSoul(this, u);
    S.emit('down', u.id, action ? action + ' · out of the fight' : `${name} is out of the fight`, p, { other: by, inferred: how }); this.scare(p, 4, 0.5, 'others', u); if (u.type === 'captain' || u.type === 'pitLord') this.scare(p, 7, 0.8, 'captain', u);
    if (large(u)) this.scare(p, 8, 1.2, 'others', u); else if (u.side === 'home' && u.type !== 'villager' && !u.b.animal) this.hearten(p, 6, 0.8);
  }
  /** How hard a fright hits. A captain close by halves it. */
  private calm(u: Person) { const t = this.sim.tick; return (t - ((u.mem.led as number) ?? -999) < 60 ? 0.5 : 1) * (t - ((u.mem.big as number) ?? -999) < 60 ? 0.6 : 1)
    * (1 - 0.05 * Math.min(4, Math.max(0, ((u.mem.crowd as number) ?? 0) - 4))); } /* numbers give courage: from the fifth friend within 5 m, up to 20% less */
  drown(b: Body) {
    const u = this.byBody.get(b); if (!u || u.state === 'down' || u.type === 'zombear' || u.wadingBack) return;
    const S = this.sim;
    S.emit('splash', u.id, `${label(u.id)} fell in the water`, this.at(u));
    if (wades(u)) {
      u.wadingBack = this.entryBank(u);
      if (u.cap) this.letGo(u);
      u.sweep = u.act = undefined; u.climb = null; u.mem.job = ''; u.air = u.hold = u.pose = 0; u.face = u.seat = null;
      this.go(u, null); u.path = []; u.ok = false;
      return;
    }
    const by = u.mem.flung ? u.mem.swept as string | undefined : undefined;
    this.hurt(u, 99, by ?? 'water', by ? `Swept into the water by ${label(by)}` : 'Fell into the moat'); S.moats.drowned(u);
  }
  /** Trace back to the lip on the side he came from. Use the bed, since a
   * bridge or a floating log can temporarily hide the water from walkers. */
  private entryBank(u: Person): Bank {
    const n = this.sim.nav, from = u.bank;
    const dx = (from === undefined ? u.b.home[0] : n.x(from)) - u.x;
    const dz = (from === undefined ? u.b.home[2] : n.z(from)) - u.z;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (CELL / 2)));
    let last = n.cell(u.x, u.z);
    for (let i = 1; i <= steps; i++) {
      const c = n.cell(u.x + dx * i / steps, u.z + dz * i / steps);
      if (c < 0) break;
      if (n.base[c] < 0) { last = c; continue; }
      // A diagonal step can cross two grid lines. Only the line between
      // water and land tells us which way to climb.
      const nx = last >= 0 && n.base[n.cell(n.x(last), n.z(c))] < 0 ? Math.sign(n.x(c) - n.x(last)) : 0;
      const nz = nx || last < 0 ? 0 : Math.sign(n.z(c) - n.z(last));
      if (nx || nz) return { x: n.x(c), z: n.z(c), nx, nz, shift: 0, start: this.sim.tick };
    }
    // A new hole can open underfoot before he has taken a single step.
    const nz = u.side === 'raid' ? 1 : -1;
    return { x: u.x, z: u.z, nx: 0, nz, shift: 0, start: this.sim.tick };
  }
  /** A crowd or a fallen beam at the lip: find a gap along this same bank. */
  private exitGap(u: Person, bank: Bank) {
    const { x, z, nx, nz } = bank, n = this.sim.nav;
    for (let i = 0; i <= 20; i++) {
      const shift = i ? Math.ceil(i / 2) * .5 * (i % 2 ? u.lean : -u.lean) : 0;
      const a = x + nz * shift, b = z - nx * shift;
      // Leave room for his shoulders beside the flared edge of a filled section
      // and for another creature already in the water at this opening.
      const pad = u.r + .1, px = a - nx * (u.r + .4), pz = b - nz * (u.r + .4);
      if (![0, pad, -pad].every(s => n.base[n.cell(px + nz * s, pz - nx * s)] < 0)) continue;
      const tx = a + nx * (u.r + .2), tz = b + nz * (u.r + .2), c = n.cell(tx, tz);
      if (c < 0 || n.blocked[u.size][c] || n.base[c] < 0 || !this.roomToRise(u, tx, 0, tz) || !this.roomToRise(u, px, 0, pz)) continue;
      return shift;
    }
    return bank.shift;
  }
  /** A tall creature can stand on the bed. Walk back under physics, lifting its
   * feet for the last step up the bank. Water stays closed to route planning. */
  private backToBank(u: Person, bank: Bank) {
    const S = this.sim, n = S.nav, c = n.cell(u.x, u.z), feet = this.feet(u), rb = u.b.rb;
    if (feet > -.05 && (c < 0 || !n.base[c] && !n.brink(c))) {
      u.wadingBack = undefined; u.next = S.tick; u.plannedAt = -1;
      this.note(u, u.resolve?.routed ? 'retreat' : u.side === 'home' ? 'guard' : 'seek', 'Climbed out of the moat');
      return false;
    }
    const age = S.tick - bank.start, { nx, nz } = bank;
    if (age % HZ === 1) bank.shift = this.exitGap(u, bank);
    const dx = bank.x - u.x, dz = bank.z - u.z;
    const side = dx * nz - dz * nx + bank.shift, distance = dx * nx + dz * nz;
    // Line up with the opening before climbing, so he can walk past a blocked lip.
    const aligned = Math.abs(side) < .25, up = aligned && distance < u.r + .9;
    const forward = aligned ? Math.max(.4, distance + u.r) : Math.max(0, distance - u.r - .4);
    const scale = Math.min(1.6, age / 15) / Math.hypot(forward, side);
    const x = (nx * forward + nz * side) * scale, z = (nz * forward - nx * side) * scale;
    u.yaw += wrap(Math.atan2(x, z) - u.yaw) * .12;
    rb.setRotation(qo(yawQ(u.yaw)), true);
    rb.setLinvel({ x, y: clamp(((up ? .08 : .04 - MOAT.depth) - feet) * 6, -1.5, 2.3) + S.T.gravity / HZ, z }, true);
    this.note(u, u.resolve?.routed ? 'retreat' : 'seek', up ? 'Climbing out of the moat' : 'Wading back to the bank');
    return true;
  }
  /** Adds to someone's fright and keeps count of what caused it. What has worn off since counts for less. */
  fright(u: Person, amount: number, why: Fear) {
    if (u.mem.hidden && u.side === 'raid') return; // down in a hole he sees and hears nothing of it
    const f = u.fears, keys = Object.keys(f) as Fear[], sum = keys.reduce((s, k) => s + f[k]!, 0), left = sum ? Math.min(1, u.stress / sum) : 0;
    for (const k of keys) f[k]! *= left;
    f[why] = (f[why] ?? 0) + amount; u.stress += amount; if (!u.dread || f[why]! >= (f[u.dread] ?? 0)) u.dread = why;
  }
  /** Frightens raiders near p. */
  scare(p: V3, radius: number, amount: number, why: Fear = 'others', except?: Person) { if (except && (except.side !== 'raid' || except.type === 'batSwarm')) return; /* raiders mourn their own, and nobody mourns a bat */ for (const o of this.list) if (o !== except && o.side === 'raid' && !o.b.gone && dist(this.at(o), p) < radius) { this.fright(o, amount * this.calm(o) * (o.mem.job === 'chop' || o.mem.job === 'stand' ? 0.3 : 1) * (o.pose === ANIM.wall || o.pose === ANIM.roof || o.pose === ANIM.shield ? 0.5 : 1), why); this.waver(o); } }
  /** Something flew past close enough to feel. Counts once per stone or arrow. */
  whizz(p: V3, radius: number, amount: number, id: string, hit?: string) { for (const o of this.list) if (o.side === 'raid' && o.id !== hit && !o.engine && o.mem.whizz !== id && able(o) && Math.abs(o.y - p[1]) < radius + 0.6 && Math.hypot(o.x - p[0], o.z - p[2]) < radius) { o.mem.whizz = id; this.fright(o, amount * this.calm(o) * (o.mem.job === 'chop' || o.mem.job === 'stand' ? 0.3 : 1) * (o.pose === ANIM.wall || o.pose === ANIM.roof || o.pose === ANIM.shield ? 0.5 : 1), id.startsWith('arrow-') ? 'arrows' : 'stones'); this.waver(o); } }
  /** A noise that goes through someone. */
  daunt(u: Person, amount: number) { this.fright(u, amount * this.calm(u), 'others'); }
  private waver(u: Person) { if (!u.mem.ride) shaken(u, this.sim.tick); }
  letGo(u: Person) {
    if (u.cap > 0) this.sim.emit('capture-lost', u.id, label(u.id) + ' let go of the bell', this.at(u), { inferred: 'Lost their nerve' });
    u.cap = u.ringRate = u.b.load = 0;
    if (u.state === 'capture') {
      if (u.pose === ANIM.capture) u.pose = 0;
      this.note(u, 'seek', 'Let go of the bell');
    }
  }
  /** A defender cut down puts heart into the raiders who see it. */
  private hearten(p: V3, radius: number, amount: number) { for (const o of this.list) if (o.side === 'raid' && !o.b.gone && dist(this.at(o), p) < radius) o.stress = Math.max(0, o.stress - amount); }
  retreat(u: Person) {
    // A troll or a giant with a pack at him sees it through: it is to the death.
    if (hulk(u.type) && u.mem.baited && this.list.some(d => d.b.animal === 'dog' && d.hp > 0 && !d.b.gone && d.mem.prey === u.id)) return;
    const r = u.resolve ??= { retry: 0 };
    const returning = r.routed;
    r.routed = true;
    r.reaction = undefined;
    this.letGo(u); leave(u);
    u.next = u.since = this.sim.tick;
    u.face = u.seat = null;
    u.path = [];
    this.quit(u); u.sweep = undefined; u.goal = null; u.pathOpt = {}; u.plannedAt = -1; u.pose = 0; u.mem.job = '';
    u.b.col.setCollisionGroups(THIN); // squeezes past the others, or two streams lock up in a narrow gap
    this.note(u, 'retreat', 'Lost their nerve');
    if (!returning) this.scare(this.at(u), 4, 0.3, 'others', u); // whoever sees one run thinks of it too
    if (!returning && u.type !== 'dornak' && !u.mem.ride) this.sim.emit('retreat', u.id, `${label(u.id)} is retreating`, this.at(u), { inferred: 'Too many falls, losses and near misses' });
  }
  topple(u: Person, why: string, by: string | null, dead = false) {
    if (u.state === 'fallen' || u.state === 'down') return;
    if (u.castAt) { u.castAt = undefined; u.mem.winding = undefined; }
    if (u.mem.bait || u.mem.scent) { u.mem.bait = u.mem.scent = null; u.mem.nextCast = this.sim.tick + HZ; }
    leave(u); if (u.mem.ride) { const e = this.sim.engines.find(u.mem.ride as string); if (e) thrown(this, u, e); else unseat(this, u); }
    if (vast(u)) { // it staggers, and only death brings it down: the drawn fall needs an upright body
      if (!dead) return u.type === 'dornak' ? flinch(this, u, why) : stagger(this, u, why);
      if (u.cap > 0) this.letGo(u); u.act = undefined; u.path = []; u.goal = u.face = null; u.b.rb.setLinearDamping(4); if (u.type === 'dornak') expire(this, u); return;
    }
    if (u.type === 'zombear' && !dead && ducked(this, u)) return;
    const S = this.sim, rb = u.b.rb, p = arr(rb.translation()); u.mem.felled = 0;
    if (u.resolve) u.resolve.reaction = undefined;
    if (u.type === 'zombear') rb.setAngularDamping(3); // short and round, it would roll away and never get up
    if (u.climb && u.type === 'zombear') { const y = (u.climb.link as ClawLink).yaw; if (by && S.body(by) && !this.find(by)) { u.mem.badX = u.x; u.mem.badZ = u.z; } /* something loose hangs there: it tries another place first */ rb.setLinvel({ x: -Math.sin(y) * .9, y: 0, z: -Math.cos(y) * .9 }, true); } // clear of the wall
    u.climb = null; u.crawl = undefined; u.leap = undefined; u.sweep = undefined; u.mem.job = ''; u.face = null;
    if (u.cap > 0.25) S.emit('capture-lost', u.id, `${label(u.id)} let go of the bell`, p, { other: by ?? undefined, inferred: why });
    u.cap = u.ringRate = u.b.load = 0; u.since = S.tick; this.fright(u, this.calm(u), 'fall'); u.seat = null; u.path = []; u.ok = false; u.pose = 0; u.hold = 0; rb.lockRotations(false, true); u.b.col.setFriction(0.8); u.b.col.setCollisionGroups(THIN); u.mem.thin = 0; const lv = rb.linvel();
    rb.applyTorqueImpulse({ x: u.mass * (0.35 + lv.z * 0.1), y: 0, z: -u.mass * (0.1 * u.lean + lv.x * 0.1) }, true);
    if (!dead) S.emit('fall', u.id, `${label(u.id)} went down`, p, { other: by ?? undefined, inferred: why, contacts: S.touching(u.b) }); this.note(u, 'fallen', why); this.scare(p, 3, 0.35, 'others', u);
  }
  /** A heavy load moving sideways carries the person along its path and off their feet, like the troll's club. */
  fling(u: Person, v: V3, m: number) {
    const side = Math.hypot(v[0], v[2]); if (m < u.mass || side < 1.5) return;
    const rb = u.b.rb, lv = rb.linvel(), add = Math.min(6, side * m / (m + u.mass)) - (lv.x * v[0] + lv.z * v[2]) / side; if (add <= 0) return;
    rb.applyImpulse({ x: v[0] / side * add * u.mass, y: 0.35 * add * u.mass, z: v[2] / side * add * u.mass }, true); u.mem.flung = 1;
  }
  /** Shoves someone back: guards at a gap, raiders at a guard. */
  push(u: Person, dir: V3, speed: number, by: string, action: 'Shoved' | 'Kicked' = 'Shoved') { if (!able(u)) return;
    // A guard's shove carries the same momentum into a heavier opponent.
    if (tall(u) || u.type === 'zombear') speed *= 112 / u.mass;
    if (this.duels.busy(u) || this.packs.busy(u) || this.skies.busy(u)) return; // two bears locked together do not feel a shove
    const L = Math.hypot(dir[0], dir[2]) || 1; u.b.rb.applyImpulse({ x: (dir[0] / L) * speed * u.mass, y: 0.12 * speed * u.mass, z: (dir[2] / L) * speed * u.mass }, true); if (speed > 3.2) this.topple(u, `${action} by ${label(by)}`, by); }
  private tryRise(u: Person) {
    const S = this.sim, rb = u.b.rb, p = arr(rb.translation()), lv = rb.linvel(); if (u.type === 'zombear' && u.mem.wet) { if (S.tick - u.since > 40) { u.from = { p, q: qa(rb.rotation()) }; u.since = S.tick; this.note(u, 'recovering', 'Finding its legs in the water'); } return; }
    if (S.tick < Number(u.mem.stunned ?? 0)) return this.note(u, 'fallen', 'Stunned');
    if (u.wadingBack) {
      if (S.tick - u.since < 24) return;
      if (u.mem.flung) { rb.setLinearDamping(0); rb.setAngularDamping(.1); u.mem.flung = 0; }
      u.from = { p, q: qa(rb.rotation()) }; u.since = S.tick;
      return this.note(u, 'recovering', 'Finding its feet in the moat');
    }
    if (S.tick - u.since <= 80 || (S.tick + u.i) % 12 || Math.hypot(lv.x, lv.y, lv.z) >= 0.5) return;
    const c = S.nav.node(p[0], p[2], p[1] - 0.3), g = c < 0 ? 0 : S.nav.height[c]; // beyond the grid is plain ground
    let to: V3 | undefined;
    const wedged = (c >= 0 && S.nav.blocked[u.size][c] && !S.nav.aloft(c)) || Math.abs(p[1] - g) > 1.2;
    if (wedged || !this.roomToRise(u, p[0], g, p[2])) {
      // against a wall, across fallen timber or under it there may never be room: after a while he crawls clear first. People in the way he waits for
      if (S.tick - u.since <= CRAWLS || (!wedged && this.roomToRise(u, p[0], g, p[2], true)) || !(to = this.crawlTo(u, p))) return;
    }
    if (u.mem.flung) { rb.setLinearDamping(0); rb.setAngularDamping(.1); u.mem.flung = 0; }
    u.from = { p, q: qa(rb.rotation()), to }; u.since = S.tick; this.note(u, 'recovering', to ? 'Crawling clear, standing up' : 'Clear ground, standing up');
  }
  /** Whether nothing is in the way of someone standing up on ground so high, or nothing but other people. */
  roomToRise(u: Person, x: number, ground: number, z: number, crowd = false) {
    const S = this.sim;
    // Comrades in a formation do not budge, so whoever lies right beside one gets up between them after a while and squeezes out.
    const squeezes = u.side === 'home' && S.tick - u.since > 4 * HZ;
    return !S.w.intersectionWithShape({ x, y: ground + u.hh + u.r + 0.04, z }, { x: 0, y: 0, z: 0, w: 1 }, new S.R.Capsule(u.hh, u.r * 0.9), undefined, undefined, u.b.col, undefined,
      // Two prone zombies can overlap on landing. Let the first one rise
      // through its prone neighbour, but reserve the space as soon as it does.
      crowd ? col => S.bodyOf(col)?.kind !== 'unit' : u.type !== 'zombie' ? squeezes ? col => { const b = S.bodyOf(col), o = b && this.byBody.get(b); return !(o && o.side === 'home' && able(o)); } : undefined : col => {
        const b = S.bodyOf(col), other = b && this.byBody.get(b);
        return other?.type !== 'zombie' || (other.state !== 'fallen' && other.state !== 'down');
      });
  }
  /** The nearest place somebody who has fallen can drag himself to and stand up. Never one with a wall in between. */
  private crawlTo(u: Person, p: V3): V3 | undefined {
    const S = this.sim, n = S.nav, near: [number, number][] = [], slide = S.tick - u.since > 2 * CRAWLS ? SCALE : 0; // off the top of a heap, when nothing nearer will do
    for (let dx = -CRAWL; dx <= CRAWL; dx += CELL) for (let dz = -CRAWL; dz <= CRAWL; dz += CELL) {
      const d = Math.hypot(dx, dz), c = d > CRAWL ? -1 : n.node(p[0] + dx, p[2] + dz, p[1] - .3); if (c >= 0 && !n.blocked[u.size][c] && n.height[c] < p[1] - u.r + STEP && p[1] - n.height[c] < u.hh + u.r + .3 + slide) near.push([d, c]);
    }
    for (const [, c] of near.sort((a, b) => a[0] - b[0])) {
      const x = n.x(c), z = n.z(c), g = n.height[c]; if (!this.roomToRise(u, x, g, z)) continue;
      const o: V3 = [p[0], Math.max(p[1], g + .3), p[2]], L = Math.hypot(x - o[0], z - o[2]);
      if (L > .05 && S.w.castRay(new S.R.Ray(v(o), v([(x - o[0]) / L, 0, (z - o[2]) / L])), L, false, undefined, undefined, u.b.col, undefined, col => { const b = S.bodyOf(col); return b?.kind !== 'unit' && !b?.shifted; })) continue;
      return [x, g, z];
    }
  }
  knock(i: number) { const u = this.raiders[i]; if (u) this.topple(u, 'Pushed by a test', null); }

  // Two Gates has a separate approach, bell frame and capture circle for each horde.
  objective(u: Person) {
    const {bell, watchBell} = this.sim.s;
    return watchBell && u.b.home[0] > 0 ? watchBell : bell;
  }
  // ---- the bell ----
  private grab(u: Person) {
    if (u.mem.hidden) return;
    if (u.type === 'zombear' && u.mem.prey !== null) return; // people first
    if (flyer(u) && hunting(this, u)) { if (u.cap > 0) this.letGo(u); return; }
    const S = this.sim, B = this.objective(u); if (u.state === 'retreat') return; const p = this.at(u), inRing = Math.hypot(p[0] - B[0], p[2] - B[2]) <= S.s.ring && Math.abs(this.feet(u) - B[1]) < 1; let reach = inRing, guarded = false;
    if (inRing && !S.bellLost) {
      const o: V3 = [p[0], p[1] + 0.35, p[2]], d = sub(S.pos(B === S.s.watchBell && S.watch ? S.watch : S.bell), o), L = len(d);
      // Fallen timber and his own load do not obstruct the rope. A stone can
      // cross this ray as he lowers it, even with its collisions turned off.
      const load = u.type === 'siegeGiant' && u.mem.holds ? u.mem : null;
      if (S.w.castRay(new S.R.Ray(v(o), v([d[0] / L, d[1] / L, d[2] / L])), L, true, undefined, undefined, undefined, undefined, c => {
        const t = S.bodyOf(c);
        if (t && load && (t.id === load.stone || load.pieces && String(load.pieces).split(' ').includes(t.id))) return false;
        return !(t && (t.kind === 'unit' || t.kind === 'trap' || t.frame || t.shifted));
      })) reach = false;
      // a guard in the ring contests it: in older yards nobody can hold the bell within arm's reach of one; where defenders need posts, the hold only goes at a third of the speed
      if (reach && this.list.some(g => g.side === 'home' && isBlade(g.type) && able(g) && dist(this.at(g), p) < 1.5)) { if (S.s.posts) guarded = true; else reach = false; }
    }
    if (reach && !S.result && !S.bellLost) {
      // New arrivals who are needed in a fight cover the ringer instead.
      if (!u.cap && this.list.some(o => o !== u && o.state === 'capture' && this.objective(o) === B) && prey(this, u)) return;
      // Only put down a weapon if he could really take the bell. A
      // contested or obstructed approach can still call for a fight.
      if (u.type === 'siegeGiant') {
        if (putDownLoad(this, u)) return true;
        // He can reach the rope from here. Don't keep walking his old
        // route into the roof while he pulls, or turn back towards the load.
        this.root(u); u.face = B;
      }
      this.note(u, 'capture', 'Ringing the bell');
      u.pose = ANIM.capture;
      u.ringRate = guarded || u.type === 'golem' ? 1 / 3 : 1;
    } else if (u.cap > 0 && !S.result) {
      const why = inRing ? 'Someone or something got in the way' : 'Left the marked ring';
      if (u.cap > 0.25) S.emit('capture-lost', u.id, `${label(u.id)} let go of the bell`, p, { inferred: why });
      u.cap = 0; u.pose = 0; this.note(u, 'seek', why);
    }
  }

  // Resolve after everyone has acted. A grab can be interrupted by a later
  // attack in the same tick. Only a continuing ringer carries progress over.
  private ringBells() {
    const S = this.sim;
    let west = 0, east = 0, westRate = 0, eastRate = 0;
    for (const u of this.list) {
      if (!u.ringRate && !u.cap) continue;
      if (!u.ringRate || u.state !== 'capture' || u.pose !== ANIM.capture || u.b.gone) {
        if (u.cap) this.letGo(u);
        u.b.load = 0;
        continue;
      }
      if (!u.cap) S.emit('capture-start', u.id, `${label(u.id)} started ringing the bell`, this.at(u));
      if (this.objective(u) === S.s.watchBell) {
        east = Math.max(east, u.cap);
        eastRate += u.ringRate;
      } else {
        west = Math.max(west, u.cap);
        westRate += u.ringRate;
      }
      this.ringers.push(u);
    }
    const limit = S.T.capture;
    west += Math.min(westRate, limit) / HZ;
    east += Math.min(eastRate, limit) / HZ;
    for (const u of this.ringers) {
      u.cap = Math.min(limit, this.objective(u) === S.s.watchBell ? east : west);
      u.b.load = u.cap / limit;
    }
    this.ringers.length = 0;
  }
  private readonly ringers: Person[] = [];
  capturedBy(): Body | null { return this.list.find(u => u.cap >= this.sim.T.capture - 1e-6)?.b ?? null; }
  /** The tick the next raiders are due, or have been due since. Infinity once everybody has come. */
  nextArrival(): number {
    const S = this.sim, survival = S.s.id === 'survival'; let due = Infinity;
    for (const [i, g] of S.s.groups.entries()) {
      const at = tickOf(g.t), more = survival ? (this.admittedByGroup[i] ?? 0) < g.count : S.tick < at + Math.ceil(g.count / 3) * 24;
      if (more) due = Math.min(due, Math.max(at, S.tick));
    }
    return due;
  }
  /** Every raider has come, and none is left who could still win. */
  done() { return this.sim.tick > this.lastWave && (this.sim.s.id !== 'survival' || this.sim.s.groups.every((g,i) => this.admittedByGroup[i] === g.count)) && this.spawned > 0 && this.list.every(u => u.side === 'home' || u.b.gone || u.state === 'down' || u.state === 'retreat'); }
  /** Whoever was sent out past the edge of the yard is back where he started by the next wave. */
  survivors(): Unit[] { const orig = new Map((this.sim.bp.units ?? []).map(u => [u.id, u])); return this.home.filter(u => !u.b.gone && u.state !== 'down' && !u.mem.raised && !u.mem.called && !u.mem.flock).map(u => ({ ...orig.get(u.id)!, ...(u.equipment && {equipment:u.equipment}), wind: this.sim.realm && tires(u) && u.stamina < .95 ? +u.stamina.toFixed(2) : undefined, ...(u.career && {career: structuredClone(u.career)}), ...(u.type === 'villager' ? { x: +u.x.toFixed(2), z: +u.z.toFixed(2) } : u.mem.moved && this.sim.nav.cell(u.home[0], u.home[2]) >= 0 ? { x: u.home[0], y: u.home[1], z: u.home[2], ...(u.mem.form != null ? { yaw: +(wrap(Number(u.mem.form)) * 180 / Math.PI).toFixed(1) } : null) } : null), hp: u.hp, wounds: u.wounds.length ? u.wounds : undefined, ...(u.mem.held ? { held: u.mem.held as number } : {}) })); }
}
