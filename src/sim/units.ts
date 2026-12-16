// Everyone on foot, both sides: bodies, walking, climbing, falling, getting up, wounds, nerve and holding the bell.
// What they decide to do lives in raiders.ts and defenders.ts. A brain sets `goal`, `state` and `pose`; this file carries it out.
import { UNIT_SPEC, label, type RaiderType, type Unit, type UnitKind, type V3 } from './model.ts';
import { add, arr, clamp, dist, hash, len, qa, qo, sub, v, wrap, yawQ } from './math.ts';
import { CELL, RADII, type NavLink, type PathOptions } from './nav.ts';
import { ANIM, HZ, SETTLE, tickOf, type AgentState } from './tune.ts';
import type { Blow, Body, Simulation } from './sim.ts';
import type { Q4 } from './model.ts';
import { raiderBrain, raiderInit, raidersBefore } from './raiders.ts';
import { defenderBrain, defenderInit } from './defenders.ts';
import { Ladders } from './ladders.ts';

/** hp is how many arrows they can take. pace multiplies walking speed. */
export const FOLK: Record<RaiderType, { hp: number; pace: number; big: number; name: string }> = {
  footman: { hp: 3, pace: 1, big: 0.35, name: 'Footman' }, axeman: { hp: 3, pace: 0.96, big: 0.6, name: 'Axeman' }, shield: { hp: 5, pace: 0.82, big: 1, name: 'Shield' },
  ladder: { hp: 3, pace: 0.86, big: 0.4, name: 'Ladder' }, bowman: { hp: 2, pace: 1, big: 0, name: 'Bowman' }, captain: { hp: 4, pace: 0.95, big: 1, name: 'Captain' }, crew: { hp: 2, pace: 0.95, big: 0.3, name: 'Crew' },
};
export interface Goal { x: number; z: number; /** stop this close */ r: number; why: string }
export interface Person {
  i: number; b: Body; id: string; side: 'raid' | 'home'; type: RaiderType | UnitKind; hp: number; maxHp: number;
  size: number; r: number; hh: number; mass: number; seed: number; state: AgentState; reason: string; since: number;
  /** Where the brain wants to be. null means stay put, except raiders, who head for the bell. */
  goal: Goal | null; path: number[]; pi: number; ok: boolean; pathCost: number; pathOpt: PathOptions; plannedAt: number;
  next: number; decide: number; pace: number; face: V3 | null; yaw: number; pose: number; poseT: number;
  cap: number; stress: number; nerve: number; stamina: number; stuck: number; px: number; pz: number; lean: number; air: number; told: number; lost: number;
  /** A fixed standing place that may move, such as a spot behind a ram. While set and near, they walk straight to it. */
  seat: V3 | null;
  /** Engine they work, if any. */
  engine: string | null;
  /** Speed multiplier for this tick, set by traps and mud. Returns to 1 by itself. */
  slow: number;
  from: { p: V3; q: Q4 } | null; climb: { link: NavLink; d: number } | null; home: V3; hold: number;
  /** Scratch space for the brains. */
  mem: Record<string, number | string | null | undefined>;
}
const UP = new Set<AgentState>(['fallen', 'recovering', 'down', 'climb']);
export const able = (u: Person) => !UP.has(u.state) && !u.b.gone;

export class Units {
  list: Person[] = []; sim: Simulation; ladders: Ladders; private byBody = new Map<Body, Person>(); private spawned = 0; private lastWave: number;
  constructor(sim: Simulation) {
    this.sim = sim; this.ladders = new Ladders(sim); this.lastWave = Math.max(0, ...sim.s.groups.map(g => tickOf(g.t) + Math.ceil(g.count / 3) * 24));
    for (const u of sim.bp.units ?? []) this.enlist(u);
  }
  get raiders() { return this.list.filter(u => u.side === 'raid'); }
  get home() { return this.list.filter(u => u.side === 'home'); }
  of(b: Body) { return this.byBody.get(b); }
  find(id: string) { return this.list.find(u => u.id === id); }
  at(u: Person): V3 { return this.sim.pos(u.b); }
  feet(u: Person) { return u.b.rb.translation().y - u.hh - u.r; }
  /** Standing well above the walk grid, such as on a deck with a passage under it. */
  perched(u: Person) { const p = this.at(u); return this.feet(u) > this.sim.floor(p[0], p[2]) + 0.6; }

  // ---- arriving ----
  private person(id: string, side: 'raid' | 'home', type: Person['type'], x: number, y: number, z: number, hp: number, maxHp: number, big: boolean, yaw: number): Person {
    const S = this.sim, i = this.list.length, h = (n: number) => hash(S.bp.seed + i * 17, n), size = big ? 1 : 0, r = RADII[size], hh = big ? 0.62 : 0.6, mass = big ? 112 : 78;
    const b = S.make(id, null, 'unit', [r, hh, r], [x, y + hh + r + 0.02, z], yawQ(yaw), false, { mass, size, type, side });
    b.rb.lockRotations(true, true); b.rb.setLinearDamping(0); b.col.setCollisionGroups(0x0001ffff);
    const u: Person = { i, b, id, side, type, hp, maxHp, size, r, hh, mass, seed: Math.floor(h(2) * 1e6), state: side === 'raid' ? 'seek' : 'guard', reason: '', since: S.tick, goal: null, path: [], pi: 0, ok: false, pathCost: 0, pathOpt: {}, plannedAt: -1, next: S.tick + 1, decide: 18 + Math.floor(h(3) * 30), pace: 1, face: null, yaw, pose: 0, poseT: 0,
      cap: 0, stress: 0, nerve: (2.6 + h(4) * 2.4) * S.T.nerve, stamina: 1, stuck: 0, px: x, pz: z, lean: i % 2 ? 1 : -1, air: 0, told: -999, lost: -999, seat: null, engine: null, slow: 1, from: null, climb: null, home: [x, y, z], hold: 0, mem: {} };
    this.list.push(u); this.byBody.set(b, u); return u;
  }
  private enlist(d: Unit) { const S = UNIT_SPEC[d.kind], u = this.person(d.id, 'home', d.kind, d.x, d.y, d.z, d.hp ?? S.hp, S.hp, d.kind === 'guard', (d.yaw * Math.PI) / 180); u.nerve = 9; defenderInit(this, u); }
  /** Brings a raider in. Used by waves, siege engines and their crews. */
  recruit(type: RaiderType, x: number, z: number): Person {
    const i = this.spawned++, F = FOLK[type], big = hash(this.sim.bp.seed + i * 17, 1) < F.big, u = this.person(`${type}-${this.list.filter(p => p.type === type).length + 1}`, 'raid', type, x, 0, z, F.hp, F.hp, big, Math.PI);
    u.pace = F.pace; this.sim.emit('spawn', u.id, `${label(u.id)} entered the yard`, [x, 0, z]); raiderInit(this, u); return u;
  }
  private arrive() {
    const S = this.sim, e = S.s.entry;
    for (const g of S.s.groups) for (let k = 0; k < g.count; k++) if (tickOf(g.t) + Math.floor(k / 3) * 24 === S.tick) {
      const cols = 6, w = (e.x1 - e.x0) / cols, n = this.spawned; this.recruit(g.type ?? 'footman', e.x0 + w * ((n % cols) + 0.5), e.z0 + 0.5 + (Math.floor(n / cols) % Math.max(1, Math.floor((e.z1 - e.z0) / 0.9))) * 0.9);
    }
  }

  // ---- the two halves of a tick ----
  before() { this.arrive(); this.ladders.before(); raidersBefore(this); for (const u of this.list) if (!u.b.gone) this.drive(u); }
  after() {
    const S = this.sim;
    for (const u of this.list) {
      if (u.b.gone) continue;
      if (u.state === 'down') { if (S.tick - u.since > 300) S.later(() => S.remove(u.b)); this.show(u); continue; }
      if (u.state === 'fallen') { this.tryRise(u); this.show(u); continue; }
      if (u.state === 'recovering' || u.state === 'climb') { this.show(u); continue; }
      if (u.state === 'retreat' && S.tick > SETTLE) { const p = this.at(u), e = S.s.entry; if (p[2] > e.z1 - 1.4 && p[0] > e.x0 - 2 && p[0] < e.x1 + 2) { S.later(() => S.remove(u.b)); continue; } }
      if (u.side === 'raid') this.grab(u); (u.side === 'raid' ? raiderBrain : defenderBrain)(this, u);
      if (S.tick >= u.next) { if (u.state !== 'capture' && (u.plannedAt < S.navChangedAt || u.plannedAt < 0 || S.tick - u.plannedAt > 150)) this.plan(u); u.next = S.tick + u.decide; }
      this.show(u);
    }
  }
  private show(u: Person) { u.b.load = u.cap / this.sim.T.capture; u.b.hp = clamp(u.hp / u.maxHp, 0, 1); u.b.aux = u.pose + clamp(u.poseT, 0, 0.99); }

  // ---- routes ----
  note(u: Person, state: AgentState, reason: string, route = false) {
    if (u.state === state && u.reason === reason && !route) return; u.state = state; u.reason = reason; let pts: number[] | null = null; const n = this.sim.nav;
    if (route) { pts = []; for (let i = u.pi; i < u.path.length; i += i + 3 < u.path.length ? 3 : 1) { const c = u.path[i]; pts.push(n.x(c), n.height[c] + 0.08, n.z(c)); } }
    this.sim.note({ tick: this.sim.tick, id: u.id, state, reason, route: pts });
  }
  /** Sends someone somewhere. Replans at once when the goal moved. */
  go(u: Person, goal: Goal | null, opt: PathOptions = {}) {
    const g = u.goal, moved = !g !== !goal || (g && goal && Math.hypot(g.x - goal.x, g.z - goal.z) > 0.5); u.goal = goal; u.pathOpt = opt;
    if (moved) { u.plannedAt = -1; u.next = Math.min(u.next, this.sim.tick + 1); if (!goal && u.side === 'home') { u.path = []; u.ok = false; } }
  }
  arrived(u: Person, slack = 0.4) { const p = this.at(u); return !!u.goal && Math.hypot(p[0] - u.goal.x, p[2] - u.goal.z) < u.goal.r + slack; }
  private linkStep(u: Person, k: number): NavLink | null { const a = u.path[k], b = u.path[k + 1]; if (b === undefined) return null; const n = this.sim.nav; return Math.abs((a % n.w) - (b % n.w)) > 1 || Math.abs(Math.floor(a / n.w) - Math.floor(b / n.w)) > 1 ? (n.links.find(l => l.a === a && l.b === b) ?? null) : null; }
  private broken(u: Person, i: number) { const n = this.sim.nav; return n.blocked[u.size][u.path[i]] || (i > u.pi && !n.passable(u.path[i - 1], u.path[i], u.size) && !this.linkStep(u, i - 1)); }
  plan(u: Person) {
    const S = this.sim, p = u.b.rb.translation(), n = S.nav, B = S.s.bell, e = S.s.entry, out = u.state === 'retreat';
    if (u.side === 'home' && !u.goal) return;
    const g = out ? { x: (e.x0 + e.x1) / 2 + ((u.seed % 5) - 2), z: e.z1 - 0.8, r: 0.8 } : (u.goal ?? { x: B[0], z: B[2], r: 1.05 }), toBell = !out && !u.goal;
    const had = u.ok, first = u.plannedAt < 0, old = u.path, oldCost = u.pathCost, prev = u.plannedAt; let blockedBy: string | null = null;
    for (let i = u.pi; i < old.length; i++) if (this.broken(u, i)) { blockedBy = n.names[n.lastBlocker[old[i]]] ?? 'debris'; break; }
    const res = n.path(p.x, p.z, g.x, g.z, g.r, u.size, u.seed, u.pathOpt); u.plannedAt = S.tick; u.pathCost = res.cost;
    if (!toBell) { u.path = res.cells; u.pi = 0; u.ok = res.ok; return; }
    if (had && !blockedBy && res.ok && !first && old.length) {
      let left = 0; for (let i = u.pi + 1; i < old.length; i++) left += (n.passable(old[i - 1], old[i], u.size) || this.linkStep(u, i - 1) ? 1.2 : 99) + n.danger[old[i]];
      if (res.cost > left * 0.7 || left < 8) return; // keep the current route unless the new one is clearly better
    }
    u.path = res.cells; u.pi = 0; u.ok = res.ok;
    if (u.state !== 'seek' && u.state !== 'wait') return; // busy with a job, the route is only for later
    if (first) { this.note(u, res.ok ? 'seek' : 'wait', res.ok ? 'Found a route to the bell' : 'No way through yet, moving up to wait', true); return; }
    if (res.ok) {
      let via: string | null = null; for (const c of res.cells) if (n.lastBlockTick[c] >= prev - 12 && n.lastBlockTick[c] >= 0 && !n.blocked[u.size][c]) { const w = n.names[n.lastBlocker[c]]; if (w && /^(post|beam|brace|plank|stone|block|wedge|gate|bridge)/.test(w)) { via = w; break; } }
      const why = blockedBy ? `${label(blockedBy)} closed the old route` : via ? `An opening appeared near ${label(via)}` : had ? 'Found a shorter route' : 'A route opened'; this.note(u, 'seek', why, true);
      if (S.tick - u.told > 90) { u.told = S.tick; S.emit('reroute', u.id, `${label(u.id)} changed route`, arr(p), { other: blockedBy ?? via ?? undefined, inferred: why }); }
    } else if (had) {
      const why = blockedBy ? `${label(blockedBy)} blocked the way, no other route` : 'No route to the bell'; this.note(u, 'wait', why, true);
      if (S.tick - u.lost > 300) { u.lost = S.tick; S.emit('blocked', u.id, `${label(u.id)} has no route`, arr(p), { other: blockedBy ?? undefined, inferred: why }); }
    } else if (Math.abs(res.cost - oldCost) > 4) this.note(u, 'wait', u.reason, true);
  }

  // ---- moving ----
  private drive(u: Person) {
    const S = this.sim, rb = u.b.rb, p = rb.translation(), lv = rb.linvel(); if (u.state === 'fallen' || u.state === 'down') return;
    if (u.state === 'recovering') {
      const k = Math.min(1, (S.tick - u.since) / 42), f = u.from!, s = k * k * (3 - 2 * k), q1 = yawQ(u.yaw); let d = 0; for (let i = 0; i < 4; i++) d += f.q[i] * q1[i];
      const q = f.q.map((x, i) => x * (1 - s) + (d < 0 ? -q1[i] : q1[i]) * s) as Q4, m = Math.hypot(...q); rb.setRotation(qo(q.map(x => x / m) as Q4), true); const g = S.floor(p.x, p.z);
      rb.setTranslation({ x: p.x, y: f.p[1] * (1 - s) + (g + u.hh + u.r + 0.02) * s, z: p.z }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (k >= 1) { rb.lockRotations(true, true); u.b.col.setFriction(0); u.next = S.tick; u.plannedAt = -1; u.ok = false; u.pose = 0; S.emit('recover', u.id, `${label(u.id)} got back up`, arr(p)); this.note(u, u.side === 'home' ? 'guard' : 'seek', 'Back on their feet'); this.waver(u); }
      return;
    }
    if (u.climb) return this.ascend(u);
    const n = S.nav, here = n.cell(p.x, p.z), feet = p.y - u.hh - u.r; let wx = 0, wz = 0, hop = false; const B = S.s.bell, db = Math.hypot(p.x - B[0], p.z - B[2]);
    const sd = u.seat ? Math.hypot(u.seat[0] - p.x, u.seat[2] - p.z) : 9; let gain = 1;
    if (u.hold > 0) u.hold--; // rooted to the spot: aiming, chopping, snared
    else if (sd < 1.2) { if (sd > 0.04) { wx = (u.seat![0] - p.x) / sd; wz = (u.seat![2] - p.z) / sd; gain = Math.min(1, sd * 3); } }
    else if (u.path.length && here >= 0) {
      // rejoin the route at the closest point ahead, so cutting a corner or being shoved never sends anyone back
      let near = 1e9, stopAt = u.path.length - 1; for (let k = u.pi; k < Math.min(u.path.length - 1, u.pi + 24); k++) if (this.linkStep(u, k)) { stopAt = k; break; }
      for (let k = u.pi, e = Math.min(stopAt, u.pi + 24); k <= e; k++) { const d = Math.hypot(n.x(u.path[k]) - p.x, n.z(u.path[k]) - p.z); if (d < near - 1e-6) { near = d; u.pi = k; } }
      const link = u.pi === stopAt ? this.linkStep(u, u.pi) : null;
      if (link) { if (near < 0.35 && !this.list.some(o => o.climb && o.climb.link.id === link.id && o.climb.d < 1.1)) { u.climb = { link, d: 0 }; u.mem.was = u.state; this.note(u, 'climb', 'Climbing'); S.emit('climb', u.id, `${label(u.id)} started up ${label(link.id)}`, arr(p), { other: link.id }); return this.ascend(u); } }
      else if (near < CELL * 1.3 && u.pi < stopAt) u.pi++;
      let look = u.pi; for (let k = u.pi + 1; k <= Math.min(stopAt, u.pi + 14); k += 2) { if (n.clear(here, u.path[k], u.size)) look = k; else break; }
      const c = u.path[look], dx = n.x(c) - p.x, dz = n.z(c) - p.z, d = Math.hypot(dx, dz), last = look === u.path.length - 1, toBell = !u.goal && u.side === 'raid' && u.state !== 'retreat';
      const stop = last && (u.ok ? (toBell && db < 1.15) || d < 0.2 : d < (toBell ? 2.6 : 0.3)); if (!stop && d > 0.02) { wx = dx / d; wz = dz / d; }
      const nc = u.path[Math.min(u.pi + 1, stopAt)]; hop = Math.max(n.height[u.path[u.pi]], n.height[nc]) > feet + 0.06 && !!(wx || wz);
    }
    // tired legs slow down, and come back with rest
    const tired = 0.62 + 0.38 * Math.min(1, u.stamina * 1.6); let sp = (u.size ? 0.88 : 1) * S.T.raiderSpeed * u.pace * (0.92 + (u.seed % 17) / 100) * tired * u.slow * gain, ax = 0, az = 0;
    u.slow = 1;
    if (!u.seat) for (const o of this.list) {
      if (o === u || o.b.gone || o.state === 'down') continue; const q = o.b.rb.translation(), dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz), min = u.r + o.r + 0.22; if (d > 1.5 || d < 1e-3 || Math.abs(p.y - q.y) > 1.2) continue;
      if (d < min) { const f = (min - d) / min; ax += (dx / d) * f * 2.2; az += (dz / d) * f * 2.2; }
      const ahead = -(dx * wx + dz * wz) / d; if (ahead > 0.75 && d < 1) { const ov = o.b.rb.linvel(), lead = ov.x * wx + ov.z * wz; sp = Math.min(sp, Math.max(0.5, lead + (d - min) * 2)); }
    }
    if (this.perched(u) || (u.side === 'home' && !u.path.length)) { ax = 0; az = 0; } // nobody gets nudged off a wall
    if (u.stuck > 0) { u.stuck--; const t = wx; wx = wx * 0.4 - wz * u.lean * 0.9; wz = wz * 0.4 + t * u.lean * 0.9; }
    let ix = (wx * sp + ax - lv.x) * u.mass * 0.35, iz = (wz * sp + az - lv.z) * u.mass * 0.35; const m = Math.hypot(ix, iz), cap = (u.size ? 900 : 620) / HZ; if (m > cap) { ix *= cap / m; iz *= cap / m; }
    rb.applyImpulse({ x: ix, y: 0, z: iz }, true); if (hop && lv.y < 1.2) rb.setLinvel({ x: rb.linvel().x, y: 1.9, z: rb.linvel().z }, true);
    const hs = Math.hypot(lv.x, lv.z), look = u.face && hs < 0.6 ? sub(u.face, arr(p)) : hs > 0.5 ? arr(lv) : u.state === 'capture' ? [B[0] - p.x, 0, B[2] - p.z] : null; if (look) u.yaw += wrap(Math.atan2(look[0], look[2]) - u.yaw) * 0.15;
    rb.setRotation(qo(yawQ(u.yaw)), true); u.stamina = clamp(u.stamina + (hs > 1.4 ? -0.022 : 0.03) / HZ, 0, 1);
    if (S.tick % 60 === u.i % 60) { if ((wx || wz) && u.ok && Math.hypot(p.x - u.px, p.z - u.pz) < 0.15) { u.stuck = 35; u.lean = -u.lean; u.next = Math.min(u.next, S.tick + 5); } u.px = p.x; u.pz = p.z; }
    u.air = lv.y < -3.2 ? u.air + 1 : 0; if (u.air > 4) this.topple(u, 'Lost footing and fell', null);
  }
  /** Follows a ladder or ramp. Anything that takes the ladder away drops the climber. */
  private ascend(u: Person) {
    const c = u.climb!, S = this.sim, rb = u.b.rb, via = c.link.via; if (!S.nav.links.some(l => l.id === c.link.id)) { u.climb = null; return this.topple(u, `${label(c.link.id)} went down under them`, c.link.id); }
    c.d += c.link.rate / HZ; let d = c.d, k = 0; while (k < via.length - 2 && d > dist(via[k], via[k + 1])) { d -= dist(via[k], via[k + 1]); k++; }
    const a = via[k], b = via[k + 1], L = Math.max(0.01, dist(a, b)), t = Math.min(1, d / L), q = add(a, [(b[0] - a[0]) * t, (b[1] - a[1]) * t, (b[2] - a[2]) * t]), dir = sub(b, a);
    rb.setTranslation({ x: q[0], y: q[1] + u.hh + u.r + 0.02, z: q[2] }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); u.pose = ANIM.climb; u.poseT = (c.d * 0.8) % 1; if (Math.hypot(dir[0], dir[2]) > 0.1) u.yaw = Math.atan2(dir[0], dir[2]); rb.setRotation(qo(yawQ(u.yaw)), true);
    if (k === via.length - 2 && t >= 1) { u.climb = null; u.pose = 0; u.plannedAt = -1; u.next = S.tick + 1; u.path = []; this.note(u, (u.mem.was as AgentState) === 'climb' ? 'seek' : ((u.mem.was as AgentState) ?? 'seek'), 'Over the top'); }
  }

  // ---- harm ----
  struck(b: Body, f: Blow) {
    const u = this.byBody.get(b); if (!u || u.state === 'down') return; const S = this.sim, o = S.body(f.by); if (!o || o.kind === 'unit' || o.kind === 'trap') return;
    const lv = o.rb.linvel(), sp = Math.hypot(lv.x, lv.y, lv.z); if (sp < 0.9 || f.J < u.mass * S.T.balance) return; // walking into something still is not a blow
    const hard = f.J / u.mass, by = f.by; S.later(() => { if (hard > 5.5) this.hurt(u, Math.ceil((hard - 3) / 2.5), by, `Struck by ${label(by)}`); if (u.state !== 'down' && u.state !== 'fallen' && u.state !== 'recovering') this.topple(u, `Knocked over by ${label(by)}`, by); });
  }
  arrow(b: Body, dir: V3, by: string, how: string) {
    const u = this.byBody.get(b); if (!u || u.state === 'down') return; const f: V3 = [Math.sin(u.yaw), 0, Math.cos(u.yaw)], front = -(dir[0] * f[0] + dir[2] * f[2]) / Math.max(0.01, len(dir));
    if ((u.type === 'shield' || u.type === 'guard') && front > 0.35 && able(u)) { u.stress += 0.05; return; } // caught on the shield
    this.hurt(u, 1, by, how);
  }
  hurt(u: Person, amount: number, by: string, how: string) {
    if (u.state === 'down' || u.b.gone || amount <= 0) return; const S = this.sim, p = this.at(u); u.hp -= amount; u.stress += 0.5; this.scare(p, 2.5, 0.15, u);
    if (u.hp > 0) { S.emit('hurt', u.id, `${label(u.id)} was hurt`, p, { other: by, inferred: how }); this.waver(u); return; }
    if (u.state !== 'fallen') this.topple(u, how, by, true); u.state = 'down'; u.reason = how; u.since = S.tick; u.pose = ANIM.down; u.b.col.setCollisionGroups(0x0002fffe); S.note({ tick: S.tick, id: u.id, state: 'down', reason: how, route: null });
    S.emit('down', u.id, `${label(u.id)} is out of the fight`, p, { other: by, inferred: how }); this.scare(p, 4, 0.5, u);
  }
  drown(b: Body) { const u = this.byBody.get(b); if (!u || u.state === 'down') return; this.sim.emit('splash', u.id, `${label(u.id)} fell in the water`, this.at(u)); this.hurt(u, 99, 'water', 'Fell into the moat'); }
  /** Frightens raiders near p. */
  scare(p: V3, radius: number, amount: number, except?: Person) { for (const o of this.list) if (o !== except && o.side === 'raid' && !o.b.gone && dist(this.at(o), p) < radius) { o.stress += amount; this.waver(o); } }
  private waver(u: Person) {
    if (u.side !== 'raid' || u.stress <= u.nerve || u.state === 'retreat' || !able(u)) return; u.goal = null; u.pathOpt = {}; u.plannedAt = -1; u.pose = 0; u.cap = 0;
    this.note(u, 'retreat', 'Lost their nerve'); this.sim.emit('retreat', u.id, `${label(u.id)} is retreating`, this.at(u), { inferred: 'Too many falls, losses and near misses' });
  }
  topple(u: Person, why: string, by: string | null, dead = false) {
    if (u.state === 'fallen' || u.state === 'down') return; const S = this.sim, rb = u.b.rb, p = arr(rb.translation()); u.climb = null;
    if (u.cap > 0.25) S.emit('capture-lost', u.id, `${label(u.id)} lost the bell after ${u.cap.toFixed(1)} s`, p, { other: by ?? undefined, inferred: why });
    u.cap = 0; u.since = S.tick; u.stress += 1; u.path = []; u.ok = false; u.pose = 0; u.hold = 0; rb.lockRotations(false, true); u.b.col.setFriction(0.8); const lv = rb.linvel();
    rb.applyTorqueImpulse({ x: u.mass * (0.35 + lv.z * 0.1), y: 0, z: -u.mass * (0.1 * u.lean + lv.x * 0.1) }, true);
    if (!dead) S.emit('fall', u.id, `${label(u.id)} went down`, p, { other: by ?? undefined, inferred: why, contacts: S.touching(u.b) }); this.note(u, 'fallen', why); this.scare(p, 3, 0.35, u);
  }
  /** Shoves someone back: guards at a gap, raiders at a guard. */
  push(u: Person, dir: V3, speed: number, by: string) { if (!able(u)) return; const L = Math.hypot(dir[0], dir[2]) || 1; u.b.rb.applyImpulse({ x: (dir[0] / L) * speed * u.mass, y: 0.12 * speed * u.mass, z: (dir[2] / L) * speed * u.mass }, true); if (speed > 3.2) this.topple(u, `Shoved by ${label(by)}`, by); }
  private tryRise(u: Person) {
    const S = this.sim, rb = u.b.rb, p = arr(rb.translation()), lv = rb.linvel(); if (S.tick - u.since <= 80 || (S.tick + u.i) % 12 || Math.hypot(lv.x, lv.y, lv.z) >= 0.5) return;
    const c = S.nav.cell(p[0], p[2]); if (c < 0 || S.nav.blocked[u.size][c] || p[1] > S.nav.height[c] + 1.2) return; const y = S.nav.height[c] + u.hh + u.r + 0.04;
    if (S.w.intersectionWithShape({ x: p[0], y, z: p[2] }, { x: 0, y: 0, z: 0, w: 1 }, new S.R.Capsule(u.hh, u.r * 0.9), undefined, undefined, u.b.col)) return;
    u.from = { p, q: qa(rb.rotation()) }; u.since = S.tick; this.note(u, 'recovering', 'Clear ground, standing up');
  }
  knock(i: number) { const u = this.raiders[i]; if (u) this.topple(u, 'Pushed by a test', null); }

  // ---- the bell ----
  private grab(u: Person) {
    const S = this.sim, B = S.s.bell; if (u.state === 'retreat') return; const p = this.at(u), inRing = Math.hypot(p[0] - B[0], p[2] - B[2]) <= S.s.ring && Math.abs(this.feet(u) - B[1]) < 1; let reach = inRing;
    if (inRing && !S.bellLost) {
      const o: V3 = [p[0], p[1] + 0.35, p[2]], d = sub(S.pos(S.bell), o), L = len(d);
      if (S.w.castRay(new S.R.Ray(v(o), v([d[0] / L, d[1] / L, d[2] / L])), L, true, undefined, undefined, undefined, undefined, c => { const t = S.bodyOf(c); return !(t && (t.kind === 'unit' || t.kind === 'trap' || t.frame)); })) reach = false;
      // a guard in the ring contests it: nobody can hold the bell within arm's reach of one
      if (reach && this.list.some(g => g.side === 'home' && g.type === 'guard' && able(g) && dist(this.at(g), p) < 1.5)) reach = false;
    }
    if (reach && !S.result) {
      if (u.cap === 0) { S.emit('capture-start', u.id, `${label(u.id)} reached the bell`, p); this.note(u, 'capture', 'Holding the bell'); u.pose = ANIM.capture; }
      u.cap += 1 / HZ;
    } else if (u.cap > 0 && !S.result) {
      const why = inRing ? 'Someone or something got in the way' : 'Left the marked ring'; if (u.cap > 0.25) S.emit('capture-lost', u.id, `${label(u.id)} lost the bell after ${u.cap.toFixed(1)} s`, p, { inferred: why }); u.cap = 0; u.pose = 0; this.note(u, 'seek', why);
    }
  }
  capturedBy(): Body | null { return this.list.find(u => u.cap >= this.sim.T.capture - 1e-6)?.b ?? null; }
  /** Every raider has come, and none is left who could still win. */
  done() { return this.sim.tick > this.lastWave && this.spawned > 0 && this.list.every(u => u.side === 'home' || u.b.gone || u.state === 'down' || u.state === 'retreat'); }
  survivors(): Unit[] { const orig = new Map((this.sim.bp.units ?? []).map(u => [u.id, u])); return this.home.filter(u => !u.b.gone && u.state !== 'down').map(u => ({ ...orig.get(u.id)!, hp: u.hp })); }
}
