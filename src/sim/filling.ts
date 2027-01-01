// Raiders who find a moat in their way fill it up. They fetch bundles of brushwood from the back or the
// sides of the field, carry them to the bank and throw them in. See "Raider thinking" in DESIGN.md.
// Only water the player had dug can be filled. A river is too wide and too deep.
import { label, type Dug, type V3 } from './model.ts';
import { ANIM, HZ } from './tune.ts';
import { clamp, qo, v, yawQ, qmul, axisQ } from './math.ts';
import { brawny } from './roster.ts';
import { CELL } from './nav.ts';
import { lob } from './moat.ts';
import type { Body } from './sim.ts';
import { type Plan, type War } from './raiders.ts';
import { able, type Person, type Units } from './units.ts';

/** Length and radius of a bundle, m, and what it weighs, kg. */
export const FASCINE = { long: 1.3, r: 0.2, kg: 16 };
/** Those who do it. Archers and captains do not, nor whoever carries a shield: he covers the others. Of the Infernal Host those with hands to spare do. */
const FILLERS = new Set<Person['type']>(['footman', 'axeman', 'ladder', 'crew', 'mason', 'orc', 'torch', 'pikeman', 'imp', 'chainFiend', 'hellsmith']);
/** Measured in ordinary bundles. A dropped load keeps its original size. */
const capacity = (u: Person) => u.type === 'siegeGiant' ? 4 : u.type === 'troll' || u.type === 'pitLord' ? 2 : 1;
const loadOf = (b: Body) => (b.mass ?? FASCINE.kg) / FASCINE.kg;
/** At most this many at once, or they get in each other's way. */
const CREW = 10;
/** How much a bundle slows a man down. */
const LADEN = 0.72;
/** Ticks to gather a bundle and pick it up, how much of that has gone when it leaves the ground, and ticks to throw it. */
const GATHER = 80, GRIPS = 0.45, THROW = 44, LETS_GO = 0.5;
/** A dropped bundle lies there this long for somebody else to take. */
const LIES = 40 * HZ;
/** How far in from the side of the yard brushwood grows, m. Only on their own side of the water, and never right beside it. */
const EDGE = 1.5;
/** Seconds one bundle takes, there and back. Only a guess to weigh this against other ways in. */
const TRIP = 13;
const NOTHING = 0, WORLD = 0x0004fffe;

interface Way { at: number; /** the sections to fill, in the order they come to them */ line: Dug[]; cost: number }

export class Filling {
  private us: Units; private W: War; private ways = new Map<number, Way>(); private n = 0; private told = -9999;
  private bundles = new Map<string, { b: Body; by: Person | null; since: number }>();
  /** Sections an engine is waiting at, and until when that counts. */ private lanes = new Map<string, number>();
  constructor(us: Units, W: War) { this.us = us; this.W = W; }
  private get S() { return this.us.sim; }
  private willing(u: Person) { return u.side === 'raid' && able(u) && u.state !== 'retreat' && !u.mem.ride && !u.engine && (FILLERS.has(u.type) || brawny(u.type)); }

  /** What lies between this ground and the bell, if it begins with a moat. Walls count, but they are for later. */
  private way(u: { x: number; z: number }, comp: number): Way | null {
    const S = this.S, n = S.nav, t = S.tick; if (!S.moats.any || !comp) return null; const had = this.ways.get(comp); if (had && t - had.at < 90) return had.line.length ? had : null;
    const out: Way = { at: t, line: [], cost: 0 }, c = n.cell(u.x, u.z), s = c < 0 ? c : n.nearestFree(c, 1); this.ways.set(comp, out); if (s < 0) return null;
    const wade = (c: number) => { const r = S.moats.at(n.x(c), n.z(c)); return r ? 2 + S.moats.room(r.id) * 2.5 : Infinity; };
    const r = n.path(n.x(s), n.z(s), S.s.bell[0], S.s.bell[2], 1.05, 1, 7, { fear: 0, shun: true, wade, through: id => /^(gate|bridge)/.test(id) ? 40 : /^(post|beam|brace|plank|merlon|roof|stairs|steps)/.test(id) ? 60 : /^(stone|block|wedge|ashlar|masonry)/.test(id) ? 120 : /^(boulder|rubble|wreck)/.test(id) ? 25 : Infinity });
    if (!r.ok) return null;
    // whatever has to be broken down first is somebody else's work
    let on = false; for (const c of r.cells) { const k = S.moats.at(n.x(c), n.z(c)); if (k) { on = true; if (!out.line.includes(k)) out.line.push(k); } else if (on && !n.blocked[1][c]) break; else if (n.blocked[1][c]) break; }
    out.cost = r.cost; return out.line.length ? out : null;
  }
  /** The section to throw into next: where an engine waits, or else the nearest one they can get to. */
  private next(comp: number, w: Way | null): Dug | undefined {
    const S = this.S, t = S.tick, here = (r: Dug) => S.moats.room(r.id) > 0 && this.banks(r, comp).length > 0; for (const [id, until] of this.lanes) if (until < t || !S.moats.rect(id)) this.lanes.delete(id);
    const lane = [...this.lanes.keys()].map(id => S.moats.rect(id)!).filter(r => S.moats.at(r.x0 + 1, r.z0 + 1) && here(r)).sort((a, b) => S.moats.room(a.id) - S.moats.room(b.id))[0];
    return w?.line.find(here) ?? lane;
  }
  /** Places to stand on the bank, on their own side. */
  private banks(r: Dug, comp: number): number[] {
    const n = this.S.nav, out: number[] = []; for (let x = r.x0 - 0.625; x < r.x1 + 0.7; x += CELL) for (let z = r.z0 - 0.625; z < r.z1 + 0.7; z += CELL) {
      const off = Math.max(r.x0 - x, x - r.x1, r.z0 - z, z - r.z1); if (off < 0.35 || (x < r.x0 || x > r.x1) && (z < r.z0 || z > r.z1)) continue; const c = n.cell(x, z); if (c >= 0 && this.W.comp[c] === comp && !n.blocked[1][c]) out.push(c);
    } return out;
  }
  private crew(but?: Person) { return this.us.list.filter(o => o !== but && o.mem.job === 'fill' && able(o)); }
  /** What this would open, for the band to gather at. */
  outlook(who: Person): Plan | null {
    const S = this.S; if (!S.moats.any) return null;
    const comp = this.W.at(who), w = this.way(who, comp); if (!w) return null;
    const perTrip = this.us.list.filter(u => this.willing(u)).slice(0, CREW).reduce((sum, u) => sum + capacity(u), 0);
    if (!perTrip && !this.crew().length) return null;
    const r = this.next(comp, w) ?? w.line[0], left = w.line.reduce((a, k) => a + S.moats.room(k.id), 0), b = this.banks(r, comp)[0]; if (b === undefined) return null;
    return { kind: 'fill', x: S.nav.x(b), z: S.nav.z(b), id: r.id, eta: 4 + Math.ceil(left / Math.max(1, perTrip)) * TRIP, why: label(r.id) };
  }
  /** An engine stands before a moat. True while somebody is there to fill what lies ahead of it. */
  clears(ahead: Dug[]) {
    const S = this.S; if (!ahead.length) return false; const free = this.us.list.some(u => this.willing(u) && !this.W.reach(u)); if (!free && !this.crew().length) return false;
    for (const r of ahead) this.lanes.set(r.id, S.tick + 90); return true;
  }

  // ---- one man's part ----
  busy(u: Person) { return u.mem.job === 'fill' && !!u.mem.throwing; }
  /** With a route already open, only the back of a queue works on the wet flank.
   * Finish the trip even if the queue moves on while fetching the bundle. */
  private widen(u: Person, comp: number) {
    const S = this.S, W = this.W, n = S.nav;
    if (u.mem.job === 'fill' && u.mem.widenMoat && S.moats.room(u.mem.moat as string)) return S.moats.rect(u.mem.moat as string);
    if (u.mem.job !== 'go' || u.via || u.climb) return;
    const g = W.widening.crowded(); if (!g) return;
    const dx = u.x - g.x, dz = u.z - g.z;
    if (dx * g.fx + dz * g.fz > -1 || Math.hypot(dx, dz) > 10) return;
    // One side at a time. Prefer a partly filled section and stand on the approach bank.
    let best: Dug | undefined;
    for (const r of S.moats.wet()) {
      const x = (r.x0 + r.x1) / 2 - g.x, z = (r.z0 + r.z1) / 2 - g.z;
      const across = Math.abs(x * g.fz - z * g.fx);
      if (across < 1 || across > 2.6 || Math.abs(x * g.fx + z * g.fz) > 1.15) continue;
      if (!S.moats.room(r.id) || best && S.moats.room(best.id) <= S.moats.room(r.id)) continue;
      if (this.banks(r, comp).some(c => (n.x(c) - g.x) * g.fx + (n.z(c) - g.z) * g.fz < -0.5)) best = r;
    }
    return best;
  }
  think(u: Person, open = false): boolean {
    const S = this.S, n = S.nav, W = this.W, t = S.tick; if (!S.moats.any || !this.willing(u)) return false; if (!open && (W.plan.kind === 'chop' || W.plan.kind === 'clear')) return false;
    if (open && !W.widening.gap && !u.mem.widenMoat) return false;
    const comp = W.at(u), mine = this.held(u);
    if (u.mem.job === 'fill' && !!u.mem.widenMoat === open && t < Number(u.mem.weigh ?? 0) && S.moats.room(u.mem.moat as string) > 0) return true;
    u.mem.weigh = t + 45 + (u.seed % 20);
    const r = open ? this.widen(u, comp) : this.next(comp, this.way(u, comp));
    if (!r) {
      if (u.mem.job === 'fill') { this.quit(u); u.mem.job = ''; }
      return false;
    }
    const on = this.crew(u);
    // Keep the front moving. A volunteer walking back for brushwood already
    // accounts for a load, even before picking it up.
    const reserved = on.reduce((sum, o) => {
      if (o.mem.moat !== r.id) return sum;
      const k = this.held(o);
      if (k) return sum + loadOf(k.b);
      return sum + (open && o.mem.widenMoat && !u.mem.widenMoat ? capacity(o) : 0);
    }, 0);
    if (on.length >= CREW || !mine && reserved >= S.moats.room(r.id)) {
      if (u.mem.job === 'fill') { this.quit(u); u.mem.job = ''; }
      return false;
    }
    const goal = u.mem.job === 'fill' && u.mem.moat === r.id && u.mem.spot !== null ? Number(u.mem.spot) : -1; let spot = goal;
    if (spot < 0 || n.blocked[1][spot] || W.comp[spot] !== comp) {
      spot = -1; let bs = 1e9;
      const g = open && W.widening.gap;
      for (const c of this.banks(r, comp)) {
        const x = n.x(c), z = n.z(c);
        if (g && (x - g.x) * g.fx + (z - g.z) * g.fz > -0.5) continue;
        const taken = on.some(o => o.mem.spot === c || Math.hypot(n.x(Number(o.mem.spot)) - x, n.z(Number(o.mem.spot)) - z) < 0.55);
        const s = Math.hypot(x - u.x, z - u.z) + (taken ? 6 : 0) + W.risk(x, z) * 2;
        if (s < bs) { bs = s; spot = c; }
      }
    }
    if (spot < 0) return false;
    u.mem.widenMoat = +open; u.mem.job = 'fill'; u.mem.moat = r.id; u.mem.spot = spot; u.face = null;
    if (!mine && u.mem.pick === undefined) this.look(u, comp);
    if (t - this.told > 1200 || open && !on.some(o => o.mem.widenMoat)) {
      this.told = t;
      S.emit('muster', u.id, open ? 'Raiders are widening the moat crossing' : 'Raiders are filling the moat', [u.x, 0, u.z], { other: r.id, inferred: `They throw bundles of brushwood into ${label(r.id)}` });
    }
    return true;
  }
  private held(u: Person) { const k = this.bundles.get(u.mem.bundle as string); return k && !k.b.gone && k.by === u ? k : undefined; }
  /** Where the next bundle comes from: one that lies about, or else the back or a side of the field, whichever is nearer. */
  private look(u: Person, comp: number) {
    const S = this.S, n = S.nav, e = S.s.entry, y = S.s.yard, spot = Number(u.mem.spot); u.mem.pick = null;
    let best = -1, bs = 12; for (const [id, k] of this.bundles) if (!k.by && !k.b.gone && loadOf(k.b) <= capacity(u) && !this.us.list.some(o => o !== u && o.mem.pick === id)) { const p = S.pos(k.b), d = Math.hypot(p[0] - u.x, p[2] - u.z); if (d < bs && this.W.ground(p[0], p[2]) === comp) { bs = d; u.mem.pick = id; } }
    if (u.mem.pick) return; bs = 1e9; const sx = n.x(spot), sz = n.z(spot);
    // the nearest ground at the edge that they can walk to, or if there is none, a good way back from the water
    for (const back of [true, false]) {
      for (let c = u.seed % 3; c < n.n; c += 3) { const x = n.x(c), z = n.z(c); if (this.W.comp[c] !== comp || n.blocked[1][c]) continue; const off = Math.hypot(x - sx, z - sz), rear = x >= e.x0 && x <= e.x1 && z >= e.z0 + 0.3 && z <= e.z1 - 0.3, flank = Math.min(x - y.x0, y.x1 - x) < EDGE && z >= sz && off >= 6; if (back ? !rear && !flank : off < 6) continue; const s = off + Math.hypot(x - u.x, z - u.z) + S.rand(u.i, c) * 2.5 + this.W.risk(x, z); if (s < bs) { bs = s; best = c; } }
      if (best >= 0) break;
    }
    u.mem.gx = best < 0 ? u.x : n.x(best); u.mem.gz = best < 0 ? u.z : n.z(best);
  }
  /** Every tick while it is his job. */
  act(u: Person) {
    const S = this.S, t = S.tick, n = S.nav, k = this.held(u);
    if (!k) {
      const lies = u.mem.pick ? this.bundles.get(u.mem.pick as string) : undefined; if (u.mem.pick && (!lies || lies.by || lies.b.gone)) { u.mem.pick = undefined; u.mem.weigh = 0; return; }
      const p = lies ? S.pos(lies.b) : [Number(u.mem.gx), 0, Number(u.mem.gz)]; this.us.note(u, 'breach', 'Going back for brushwood'); this.us.go(u, { x: p[0], z: p[2], r: lies ? 0.55 : 0.3, why: 'Fetching brushwood' }, {});
      if (Math.hypot(p[0] - u.x, p[2] - u.z) > (lies ? 0.9 : 0.6)) return;
      this.take(u, lies?.b); return;
    }
    const b = k.b, up = t - k.since, name = label(b.id); u.mem.hauls = 3; u.mem.piece = b.id;
    if (up < GATHER) { this.us.root(u); u.pose = ANIM.push; u.poseT = (up / GATHER) * 0.3; u.face = S.pos(b); this.us.note(u, 'breach', `Picking up ${name}`); return; }
    const x = n.x(Number(u.mem.spot)), z = n.z(Number(u.mem.spot)), r = S.moats.rect(u.mem.moat as string);
    if (!u.mem.throwing) {
      u.pose = ANIM.push; u.poseT = 0.5; u.mem.laden = brawny(u.type) ? 1 : LADEN; u.face = null; this.us.note(u, 'breach', `Carrying ${name} to the moat`); this.us.go(u, { x, z, r: 0.15, why: 'To the moat' }, {});
      if (Math.hypot(x - u.x, z - u.z) > 0.35 || !r) return; u.mem.throwing = t;
    }
    const w = (t - Number(u.mem.throwing)) / THROW, to: V3 = r ? [clamp(u.x, r.x0 + 0.5, r.x1 - 0.5) * 0.5 + (r.x0 + r.x1) / 4, -0.35, clamp(u.z, r.z0 + 0.5, r.z1 - 0.5) * 0.5 + (r.z0 + r.z1) / 4] : [u.x, 0, u.z];
    this.us.root(u); u.face = to; u.pose = ANIM.throw; u.poseT = clamp(w, 0, 0.99); this.us.note(u, 'breach', `Throwing ${name} into the moat`);
    if (w < LETS_GO) return;
    this.bundles.delete(b.id); b.held = undefined; b.col.setCollisionGroups(WORLD); b.rb.setGravityScale(1, true); b.rb.setLinvel(lob(S.pos(b), to, 0.55, S.T.gravity), true); b.rb.setAngvel({ x: 1.5 * Math.cos(u.yaw), y: 0.4, z: -1.5 * Math.sin(u.yaw) }, true);
    if (r) S.moats.caught(b, r.id, u.id, loadOf(b)); this.free(u); u.mem.weigh = 0; u.hold = 0; this.us.root(u, 14);
  }
  private take(u: Person, lies?: Body) {
    const load = capacity(u), scale = Math.cbrt(load), radius = FASCINE.r * scale;
    const S = this.S, id = lies?.id ?? `fascine-${++this.n}`, x = u.x + Math.sin(u.yaw) * 0.5 * scale, z = u.z + Math.cos(u.yaw) * 0.5 * scale;
    if (!lies) S.later(() => {
      if (!able(u) || u.mem.bundle !== id) return;
      const b = S.make(id, null, 'bolt', [radius, FASCINE.long * scale, radius], [x, Math.max(0, S.floor(x, z)) + radius, z], qmul(yawQ(u.yaw), axisQ([0, 0, 1], Math.PI / 2)), false, { type: 'fascine', side: 'raid', mass: FASCINE.kg * load });
      this.hold(u, b);
    });
    else this.hold(u, lies);
    u.mem.bundle = id; u.mem.pick = undefined; this.us.root(u, 4);
  }
  private hold(u: Person, b: Body) { b.held = true; b.col.setCollisionGroups(NOTHING); b.rb.setGravityScale(0, true); this.bundles.set(b.id, { b, by: u, since: this.S.tick }); }
  private free(u: Person) { u.mem.widenMoat = 0; u.mem.bundle = null; u.mem.pick = undefined; u.mem.throwing = 0; u.mem.hauls = u.mem.laden = 0; u.mem.spot = null; }
  /** Lets go of what he has and does something else. */
  private quit(u: Person) { const k = this.held(u); if (k) this.drop(k); this.free(u); }
  private drop(k: { b: Body; by: Person | null; since: number }) { k.by = null; k.since = this.S.tick; k.b.held = undefined; k.b.col.setCollisionGroups(WORLD); k.b.rb.setGravityScale(1, true); }
  /** Every tick: keeps each bundle in the arms of whoever carries it. */
  before() {
    if (!this.bundles.size) return; const S = this.S, t = S.tick;
    for (const u of this.us.list) if (u.mem.bundle && u.mem.job !== 'fill') this.quit(u);
    for (const [id, k] of this.bundles) {
      const { b, by: u } = k; if (b.gone) { this.bundles.delete(id); continue; }
      if (!u) { if (t - k.since > LIES) { this.bundles.delete(id); S.later(() => S.remove(b)); } continue; }
      if (!able(u) || u.mem.bundle !== id) { this.drop(k); if (u.mem.bundle === id) this.free(u); continue; }
      const reach = brawny(u.type) || u.type === 'imp' ? (u.hh + u.r) / 0.9 : 1, head = u.type === 'imp'; // it is longer than an Imp is tall: he runs with it over his head
      const up = (t - k.since) / GATHER, rise = clamp((up - GRIPS) / (1 - GRIPS), 0, 1), e = rise * rise * (3 - 2 * rise), out = head ? .42 - .4 * e : b.dims[0] + 0.27 * reach + 0.03 * (1 - e), w = u.mem.throwing ? clamp((t - Number(u.mem.throwing)) / THROW / LETS_GO, 0, 1) : 0, y = this.us.feet(u) + b.dims[0] + (head ? e * 1.12 + w * .1 : reach * (e * 0.86 + w * 0.35));
      if (rise <= 0) { b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); continue; } // still tying it up
      const p = S.pos(b), to: V3 = [u.x + Math.sin(u.yaw) * out, y, u.z + Math.cos(u.yaw) * out], m = Math.min(1, 0.15 + e); b.rb.setTranslation(v([p[0] + (to[0] - p[0]) * m, p[1] + (to[1] - p[1]) * m, p[2] + (to[2] - p[2]) * m]), true);
      b.rb.setRotation(qo(qmul(yawQ(u.yaw), axisQ([0, 0, 1], Math.PI / 2))), true); b.rb.setLinvel({ x: u.vx, y: 0, z: u.vz }, true); b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  }

  // ---- the dead ----
  /** They do not stop at the bank. Enough of them make a way for the rest. */
  wadeIn(u: Person): boolean {
    const S = this.S, n = S.nav; if (!S.moats.any) return false; const comp = this.W.at(u), r = this.next(comp, this.way(u, comp)); if (!r) return false;
    let spot = -1, bs = 1e9; for (const c of this.banks(r, comp)) { const s = Math.hypot(n.x(c) - u.x, n.z(c) - u.z); if (s < bs) { bs = s; spot = c; } } if (spot < 0) return false;
    u.mem.job = 'wade'; u.face = null; this.us.go(u, { x: n.x(spot), z: n.z(spot), r: 0.2, why: 'Straight into the moat' }, {}); this.us.note(u, 'seek', 'Walking into the moat');
    if (bs < 0.6) this.us.push(u, [(r.x0 + r.x1) / 2 - u.x, 0, (r.z0 + r.z1) / 2 - u.z], 3, ''); return true;
  }
}
