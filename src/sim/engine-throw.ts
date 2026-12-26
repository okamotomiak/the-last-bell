import { spendShot } from './ammunition.ts';
// Engines that throw: choosing a target, ranging in, loosing, and what stones and bolts do on arrival.
import { inRect, isBow, label, type EngineType, type Q4, type V3 } from './model.ts';
import { add, along, arr, clamp, dist, len, mul, qo, rot, sub, v, wrap } from './math.ts';
import { ANIM, HZ, SETTLE, tickOf } from './tune.ts';
import { isPiece, isRigid, isWooden, type Body } from './sim.ts';
import type { Person } from './units.ts';
import type { Part } from './wounds.ts';
import { flank, heart, lies, vast } from './golem.ts';
import type { Engine, Engines, Lane } from './engines.ts';
import { evade } from './saddle.ts';
import { ARROW, judged } from './shots.ts';
import { FAN, HALT, HOLD, bowAt, order } from './volley.ts';
import { duck } from './panic.ts';

/** A chosen shot. The crew can still change its aim until release. */
export interface Pick { who: string | null; to: V3; T: number; noted: V3 }
interface Flying { b: Body; by: string; acc: V3; vel: V3; people: number; hit: number; through?: Set<string> }
interface Kit { cad: number; mass: number; /** ticks between choosing and loosing */ lead: number; /** steepness of the throw, best first, or a flat speed */ pitch: number[]; speed: number; min: number; max: number; arc: number; wide: number; up: number; r: number }
const rad = Math.PI / 180;
/** An iron head bites into a golem, so all of its force goes into the crack. A round stone glances off. */
const BITE = 1.25;
export const KIT: Partial<Record<EngineType, Kit>> = {
  catapult: { cad: 8, mass: 140, lead: 60, pitch: [46, 56, 38, 64], speed: 0, min: 4, max: 34, arc: 180, wide: 1, up: 1.3, r: 1.6 },
  trebuchet: { cad: 16, mass: 340, lead: 24, pitch: [60, 68, 52], speed: 0, min: 8, max: 60, arc: 180, wide: 1.4, up: 2.3, r: 2.2 },
  ballista: { cad: 6, mass: 18, lead: 100, pitch: [], speed: 38, min: 2, max: 40, arc: 180, wide: 0.4, up: 0.15, r: 0.7 },
  mangonel: { cad: 9, mass: 60, lead: 45, pitch: [50, 60, 42, 68], speed: 0, min: 9, max: 24, arc: 45, wide: 0.55, up: 1, r: 1.3 },
  volley: { cad: 15, mass: 1, lead: 70, pitch: [], speed: ARROW.speed, min: 3, max: 24, arc: 25, wide: 0.5, up: 0.5, r: 1.6 },
};
/** The raiders swing theirs right round by the shafts, and shoot from beyond the reach of archers. */
export const RAID_VOLLEY: Kit = { ...KIT.volley!, arc: 180, max: 36 };
export const HOME_BALLISTA: Kit = { ...KIT.ballista!, cad: 7, lead: 25, speed: 34, max: 26, arc: 50, wide: 0.28 };
/** What an engine of this side throws, how far and how far round. Nothing for one that does not throw. */
export const kitOf = (type: string, side?: 'raid' | 'home') => side !== 'raid' && type === 'ballista' ? HOME_BALLISTA : side === 'raid' && type === 'volley' ? RAID_VOLLEY : KIT[type as EngineType];
/** Shots without effect before a crew tries something else. */
const FUTILE = 3;
/** Wind pushes stones far less than arrows. Crews learn to allow for it. */
const WIND = 0.03;
/** Maximum scatter on each horizontal axis, in metres. Even a veteran crew
 * can't remove release variation or the extra drift of a long shot. */
export function shotSpread(kit: Kit, distance: number, corrections: number) {
  const drift = kit.wide * distance / 15;
  const release = kit.speed ? 0.32 : 0.4 + 0.1 * kit.wide;
  const floor = release + 0.3 * drift;
  const first = Math.max(1.7 * drift, 1.25 * floor);
  return floor + (first - floor) / (1 + 1.5 * corrections);
}
const KICK = { mangonel: 420, ballista: 120 } as Partial<Record<EngineType, number>>;
const gauge = (s: string) => s === 'down' || s === 'retreat';

export class Throw {
  E: Engines; private air: Flying[] = []; private coming: Lane[] = []; private bolts = 0;
  /** Pieces shot at to no effect, and how often. All crews of raiders share it, so one learns from the other. */
  private duds = new Map<string, number>(); private beaten = new Set<string>();
  constructor(E: Engines) { this.E = E; }
  private get S() { return this.E.sim; }
  kit(e: Engine) { return kitOf(e.type, e.side)!; }
  private wind(): V3 { const w = this.S.weather.wind; return [w[0] * WIND, 0, w[1] * WIND]; }

  // ---- the working cycle ----
  work(e: Engine) {
    const S = this.S, K = this.kit(e); if (this.E.lame(e)) { e.b.aux = 0; e.pick = e.burst = null; return; } if (e.burst) return this.ripple(e, K); if (e.spec?.shots?.length) return this.scripted(e, K);
    if (S.tick < SETTLE || !e.rate) { e.b.aux = clamp((e.work - 0.1) / 0.85, 0, 1); return; }
    const total = K.cad * HZ, left = (1 - e.work) * total;
    if (left <= K.lead && !e.pick) {
      if (S.tick < e.next) return; e.pick = this.choose(e, K); if (!e.pick) { e.next = S.tick + 20; return; } this.tell(e, e.pick, S.tick + Math.ceil(left / e.rate));
    }
    e.work = Math.min(1, e.work + e.rate / total); e.b.aux = clamp((e.work - 0.1) / 0.85, 0, 1);
    if (e.work < 1 || S.tick < e.next || !e.pick) return;
    if (e.side === 'raid' && e.type !== 'volley' && this.crowded(e, K, e.pick.to)) { // own people in the way: wait a little, then look elsewhere
      if (e.held++ < 240) return; e.held = 0; e.avoid = e.pick.to; const other = this.choose(e, K); e.avoid = null; if (other && !this.crowded(e, K, other.to)) { e.pick = other; e.next = S.tick + 45; this.tell(e, other, e.next); return; }
    }
    e.held = 0; this.loose(e, K, e.pick); e.pick = null;
  }
  /** Puzzle shots: exact target, exact moment, or not at all. */
  private scripted(e: Engine, K: Kit) {
    const S = this.S, shots = e.spec!.shots!; let next = Infinity, prev = -Infinity;
    for (const s of shots) {
      const n = Math.round(s.flight * HZ), land = tickOf(s.t), go = land - n; if (go < S.tick) { prev = Math.max(prev, go); continue; } next = Math.min(next, go);
      const to = s.target, r = K.r; if (S.tick === Math.max(0, Math.min(land - 180, go - 30)) && e.rate) { S.aim({ tick: S.tick, id: e.id, fireAt: go, from: this.muzzle(e, to), target: to, flight: n / HZ, side: e.side }); this.coming.push({ id: e.id, side: e.side, from: this.muzzle(e, to), to, r, flat: !!K.speed, eta: land }); }
      if (go === S.tick) { if (e.rate) { const from = this.muzzle(e, to), a = this.wind(); this.release(e, K, from, this.velocity(from, to, n / HZ, a), s.mass, to, n / HZ, false); } next = Infinity; e.b.aux = 0; }
    }
    if (e.rate && next < Infinity) { const span = Math.min(K.cad * HZ, next - prev) * 0.85; e.b.aux = clamp(1 - (next - S.tick - 4) / span, 0, 1); }
  }
  private tell(e: Engine, k: Pick, fireAt: number) { k.noted = k.to; this.S.aim({ tick: this.S.tick, id: e.id, fireAt, from: this.muzzle(e, k.to), target: k.to, flight: k.T, side: e.side }); }
  /** Every stone it was given has been thrown. */
  spent(e: Engine) { const L = e.spec?.shots; return this.E.lame(e) || !!L?.length && L.every(s => tickOf(s.t) - Math.round(s.flight * HZ) < this.S.tick); }
  lanes(): Lane[] {
    const S = this.S, out = this.coming.filter(l => l.eta >= S.tick && this.E.find(l.id)); this.coming = out; const more: Lane[] = [];
    for (const e of this.E.list) if (e.alive && e.pick && e.rate) { const K = this.kit(e); more.push({ id: e.id, side: e.side, from: this.muzzle(e, e.pick.to), to: e.pick.to, r: K.r, flat: !!K.speed, eta: Math.round(Math.max(S.tick + ((1 - e.work) * K.cad * HZ) / e.rate, e.next) + e.pick.T * HZ) }); }
    return more.length ? [...out, ...more] : out;
  }

  // ---- ballistics ----
  /** Where the stone leaves the sling, or the bolt leaves the bow. */
  private muzzle(e: Engine, to: V3): V3 {
    const S = this.S, K = this.kit(e), [, h, d] = e.b.dims, p = add(S.pos(e.b), rot(S.rotation(e.b), [0, h / 2 + K.up, 0])); if (!K.speed) return p;
    const a = sub(to, p), L = len(a) || 1; return add(p, mul(a, (d / 2 + 0.9) / L));
  }
  /** Launch velocity to be at b after T seconds. The physics takes four steps a tick, each a touch late, so gravity pulls slightly harder than on paper. */
  private velocity(a: V3, b: V3, T: number, acc: V3): V3 { const h = 1 / HZ / 4, g = this.S.T.gravity, w = 1 / HZ; return [(b[0] - a[0]) / T - acc[0] * (T + w) * 0.5, (b[1] - a[1]) / T + 0.5 * g * (T + h), (b[2] - a[2]) / T - acc[2] * (T + w) * 0.5]; }
  private flight(from: V3, to: V3, K: Kit, pitch: number): number {
    const g = this.S.T.gravity, D = Math.hypot(to[0] - from[0], to[2] - from[2]), dy = to[1] - from[1];
    if (K.speed) { const u = this.S.shots.solve(from, to, K.speed); return u ? D / Math.max(0.1, Math.hypot(u[0], u[2])) : 0; }
    const q = D * Math.tan(pitch * rad) - dy; return q > 0.05 ? Math.sqrt((2 * q) / g) : 0;
  }
  /** First solid thing a ball of radius r meets on its way, or null. `b` is null for rock and ground. */
  obstacle(from: V3, vel: V3, acc: V3, T: number, r: number, e: Engine): { b: Body | null; t: number } | null {
    const S = this.S, g = S.T.gravity, n = Math.max(2, Math.ceil(T / 0.12)), dt = T / n, ball = new S.R.Ball(r), at = (t: number): V3 => [from[0] + vel[0] * t + acc[0] * t * t * 0.5, from[1] + vel[1] * t - (g - acc[1]) * t * t * 0.5, from[2] + vel[2] * t + acc[2] * t * t * 0.5];
    for (let i = 0; i < n; i++) {
      const a = at(i * dt), d = sub(at((i + 1) * dt), a), hit = S.w.castShape(v(a), { x: 0, y: 0, z: 0, w: 1 }, v(d), ball, 0, 1, true, undefined, undefined, undefined, e.b.rb, c => { const b = S.bodyOf(c); return !(b && (b.kind === 'unit' || b.kind === 'trap' || b.kind === 'bolt' || b.kind === 'ladder')); });
      if (hit) return { b: S.bodyOf(hit.collider) ?? null, t: (i + hit.time_of_impact) * dt };
    }
    return null;
  }

  // ---- choosing ----
  private choose(e: Engine, K: Kit): Pick | null {
    const last = e.last ? this.S.body(e.last) : undefined; if (last && !isWooden(last) && isPiece(last) && dist(this.S.pos(last), last.home) < 0.3) e.baffled = Math.min(5, e.baffled + 1);
    if (e.side === 'raid' && last && isPiece(last) && e.mark) this.learn(e, last); e.last = null;
    const list = e.type === 'volley' ? this.crowds(e, K) : e.side === 'home' ? this.homeTargets(e, K) : this.raidTargets(e, K), from0 = this.S.pos(e.b); let blocked = false;
    for (const t of list.slice(0, 8)) {
      if (e.avoid && dist(e.avoid, t.p) < 2.5) continue; const D = Math.hypot(t.p[0] - from0[0], t.p[2] - from0[2]); const reach = 'target' in t ? 72 : K.max;
      if (D < K.min || D > reach) continue;
      const T = this.arc(e, K, t.p, t.b); if (!T) { blocked = true; continue; }
      return { who: t.b?.id ?? null, to: t.p, T, noted: t.p };
    }
    if (blocked && e.side === 'home' && this.S.tick - e.told > 1200) { e.told = this.S.tick; this.S.emit('blocked', e.id, `${label(e.id)} has no clear shot`, from0, { inferred: 'Something stands in the way of every target in reach' }); }
    return null;
  }
  /** Did the last shot do anything to what it was meant for? After a few that did not, leave it and whatever is like it alone. */
  private learn(e: Engine, b: Body) {
    const m = e.mark!, p = this.S.pos(b); if (e.shots === m.shots) return;
    if (dist(p, m.p) > 0.12 || b.wear > m.wear + 0.04) { this.duds.delete(b.id); return; }
    const was = this.duds.get(b.id) ?? 0, n = was + (e.type === 'trebuchet' ? 1.5 : 1); this.duds.set(b.id, n); if (was >= FUTILE || n < FUTILE) return; // a trebuchet is slow, so it learns faster
    // its neighbours get one more try, and a second failure settles it for every stone like it
    const kind = b.type ?? b.kind, all = !isWooden(b) && this.beaten.has(kind); this.beaten.add(kind);
    for (const o of this.standing()) if (o !== b && o.type === b.type && o.kind === b.kind && (all || dist(this.S.pos(o), p) < 2.2)) this.duds.set(o.id, Math.max(this.duds.get(o.id) ?? 0, all ? FUTILE : FUTILE - 1));
    this.S.emit('reroute', e.id, `${label(e.id)} gives up on ${label(b.id)}`, this.S.pos(e.b), { other: b.id, inferred: 'Shot after shot and it has not moved. The crew looks for something weaker' });
  }
  /** Flight time of the first arc that gets there, or 0. Raiders shoot at walls anyway, so only rock and their own engines stop them. */
  private arc(e: Engine, K: Kit, to: V3, aim: Body | null): number {
    const S = this.S, from = this.muzzle(e, to), home = e.side === 'home' || e.type === 'volley', r = K.speed ? 0.12 : 0.3; if (home && K.speed && !S.shots.sees(add(S.pos(e.b), [0, e.b.dims[1] / 2 + K.up, 0]), from, [e.id])) return 0;
    // a flatter throw puts more of the blow into pushing stones off a wall
    for (const p of K.speed ? [0] : !home && aim && isPiece(aim) && !isWooden(aim) ? [K.pitch[0] - 18, ...K.pitch] : K.pitch) {
      const T = this.flight(from, to, K, p); if (!T) continue; const hit = this.obstacle(from, this.velocity(from, to, T, [0, 0, 0]), [0, 0, 0], T, r, e); if (!hit || ((aim || !home) && hit.b === aim)) return T; // a hole has no body, and neither has the rock in front of it
      const there = hit.t > T - (K.speed ? 0.06 : 0.14);
      if (home ? there && (!hit.b || e.type !== 'volley' && hit.b.side === 'raid') : hit.b ? hit.b.side !== 'raid' : there) return T;
    }
    return 0;
  }
  private crowded(e: Engine, K: Kit, to: V3) {
    const S = this.S, from = this.muzzle(e, to), d = sub(to, from), L2 = d[0] * d[0] + d[2] * d[2]; let n = 0;
    for (const u of S.units.list) {
      if (u.side !== 'raid' || u.b.gone || gauge(u.state) || u.engine === e.id) continue; const p = S.units.at(u); if (Math.hypot(p[0] - from[0], p[2] - from[2]) < 1.5 && p[1] > from[1] - 0.6) return true; if (Math.hypot(p[0] - to[0], p[2] - to[2]) < K.r + 0.4) { n++; continue; }
      if (K.speed) { const k = clamp(((p[0] - from[0]) * d[0] + (p[2] - from[2]) * d[2]) / L2, 0, 1); if (Math.hypot(from[0] + d[0] * k - p[0], from[2] + d[2] * k - p[2]) < 0.5 && Math.abs(from[1] + d[1] * k - p[1]) < 1.1) n++; }
    }
    return n >= (K.speed ? 1 : 3);
  }
  private people(side: 'raid' | 'home') { return this.S.units.list.filter(u => u.side === side && !u.b.gone && !gauge(u.state) && !(side === 'raid' && u.mem.hidden)); }
  /** Thickest knots of people first. */
  private knots(L: Person[]) { const U = this.S.units, P = L.map(u => U.at(u)); return L.map((u, i) => ({ b: u.b as Body | null, p: P[i], n: P.filter(q => dist(q, P[i]) < 1.8).length + (u.type === 'captain' ? 1 : 0) })).sort((a, b) => b.n - a.n); }
  /** Pieces still doing their job, with how much rests above them. */
  standing() { const S = this.S; return S.bodies.filter(b => !b.gone && !b.frame && !b.parent?.startsWith('masonry-') && b.side !== 'raid' && ((isPiece(b) && (!b.shifted || b.rb.translation().y > 0.75) && !(b.parent && this.E.find(b.parent))) || b.kind === 'gate' || (b.kind === 'bridge' && b.aux < 0.5))); }
  private raidTargets(e: Engine, K: Kit): { b: Body | null; p: V3 }[] {
    const S = this.S, at = S.pos(e.b), want = e.spec?.aim ?? 'wall', out: { b: Body | null; p: V3 }[] = [], home = () => this.people('home');
    // Crews range in on a stretch of wall, then alternate with shots at the
    // defenders and the inner stronghold. Every throw still flies through Rapier.
    if (S.fortress && e.type === 'catapult' && e.shots % 5 !== 2) {
      const targets = S.fortress.targets(at, e.shots % 5 >= 3);
      out.push(...targets.slice(0, 3));
    }
    const walls = () => {
      const all = this.standing().map(b => ({ b, p: S.pos(b) })).filter(a => (this.duds.get(a.b.id) ?? 0) < FUTILE); if (!all.length) return []; const B = S.s.bell, L = Math.hypot(B[0] - at[0], B[2] - at[2]) || 1, f: V3 = [(B[0] - at[0]) / L, 0, (B[2] - at[2]) / L], deep = (p: V3) => (p[0] - at[0]) * f[0] + (p[2] - at[2]) * f[2], front = Math.min(...all.map(a => deep(a.p))) + 1.3;
      return all.filter(a => deep(a.p) < front).map(a => {
        const over = all.filter(o => o.p[1] > a.p[1] + 0.2 && Math.hypot(o.p[0] - a.p[0], o.p[2] - a.p[2]) < 0.9).length, worked = e.near && Math.hypot(e.near[0] - a.p[0], e.near[2] - a.p[2]) < 1.3 ? 2.5 : 0;
        // low stones are pinned by what rests on them: after a few shots that moved nothing, work down from the top instead
        const tall = a.b.kind === 'log' && Math.abs(rot(S.rotation(a.b), [0, 1, 0])[1]) > 0.8;
        return { b: a.b, p: (tall ? [a.p[0], a.p[1] - 0.15, a.p[2]] : a.p) as V3, s: -a.p[1] + Math.min(4, over) * 0.35 + a.b.wear * 2 + worked + (isWooden(a.b) ? 0 : e.baffled * 0.6 * a.p[1]) - dist(a.p, at) * 0.05 + S.rand(e.i * 53 + 3, a.b.slot) * 0.5 };
      }).sort((a, b) => b.s - a.s);
    };
    const by: Record<string, () => { b: Body | null; p: V3 }[]> = {
      wall: walls,
      gate: () => S.bodies.filter(b => b.kind === 'gate' && !b.gone && b.aux < 0.5).map(b => ({ b, p: S.pos(b) })),
      engine: () => this.E.list.filter(o => o.side === 'home' && o.alive).sort((a, b) => Number(a.type === 'rocks') - Number(b.type === 'rocks')).map(o => ({ b: o.b, p: S.pos(o.b) })),
      unit: () => this.knots(home()),
      bell: () => S.bodies.filter(b => b.frame && !b.gone && (b.kind === 'log')).map(b => ({ b, p: S.pos(b) })).sort((a, b) => b.p[1] - a.p[1]),
      high: () => [...this.knots(home().filter(u => isBow(u.type) && S.units.feet(u) > 1.2)).map(k => ({ b: null, p: [k.p[0], k.p[1] - 0.7, k.p[2]] as V3 })), ...this.standing().map(b => ({ b, p: S.pos(b) })).filter(x => x.p[1] > 1.5).sort((a, b) => b.p[1] - a.p[1])],
    };
    // a wall that held them off still shields the bell: with nobody in sight they start on it again
    if (this.duds.size && this.standing().length && !walls().length && !home().length) { this.duds.clear(); this.beaten.clear(); }
    // an engine of theirs that is shooting and in reach is answered first
    const duel = this.E.list.some(o => o.side === 'home' && o.alive && o.type !== 'rocks' && o.shots > 0 && Math.hypot(S.pos(o.b)[0] - at[0], S.pos(o.b)[2] - at[2]) <= K.max);
    for (const a of new Set([...(duel ? ['engine'] : []), want, 'wall', 'unit', ...(this.standing().length ? [] : ['bell'])])) { const L = by[a]().slice(0, 5); out.push(...L); if (out.length >= 5) break; }
    return out;
  }
  private homeTargets(e: Engine, K: Kit): { b: Body | null; p: V3 }[] {
    const S = this.S, at = S.pos(e.b), f = rot(S.rotation(e.b), [0, 0, 1]), yaw = Math.atan2(f[0], f[2]), U = S.units, out: { b: Body | null; p: V3; s: number }[] = [], own = K.speed ? [] : this.standing().map(b => S.pos(b));
    const put = (b: Body, s: number, low = false) => {
      // aim where it seems it will be by the time the shot arrives. A crew guesses once for every shot, so the mark holds still while they wind. An engine or a golem comes on slow and steady: no guessing there
      let p = S.pos(b); const u = b.kind === 'unit' ? U.of(b) : undefined, lv = b.rb.linvel(), T = K.speed ? dist(p, at) / K.speed : 1.9, g = (n: number) => S.rand(e.i * 101 + 7, e.shots * 8 + n);
      const lead = (T + (e.work < 1 ? ((1 - e.work) * K.cad) / (e.rate || 1) : 0)) * (u && !vast(u) ? judged(g(6), g(7), !K.speed) : 1); p = [p[0] + lv.x * lead, u && lies(u) ? heart(u) : low ? p[1] - 0.6 : p[1], p[2] + lv.z * lead];
      if (u && vast(u)) p = add(p, flank(u));
      const D = Math.hypot(p[0] - at[0], p[2] - at[2]); if (D < K.min || D > K.max || Math.abs(wrap(Math.atan2(p[0] - at[0], p[2] - at[2]) - yaw)) > K.arc * rad) return;
      if (this.friends(p, K.speed ? 0.6 : 2.6) || own.some(q => Math.hypot(q[0] - p[0], q[2] - p[2]) < 1.5)) return; out.push({ b, p, s });
    };
    const want = S.orders.target, W = { trebuchet: 50, catapult: 48, ballista: 46, tower: 31, ram: 30 } as Partial<Record<EngineType, number>>;
    for (const o of this.E.list) if (o.alive && o.side === 'raid') put(o.b, o.id === want ? 100 : (this.E.lame(o) ? -60 : 0) + W[o.type]! - (o.came && !o.crew.length ? 45 : 0) - dist(S.pos(o.b), at) * 0.05);
    // nothing but an engine can stop a golem, so the crews look for one first
    for (const k of this.knots(this.people('raid'))) { const o = U.of(k.b!), golem = !!o && vast(o); put(k.b!, k.b!.id === want ? 100 : 10 + k.n + (golem ? 12 : o?.type === 'zombear' ? 6 : 0) - dist(k.p, at) * 0.05, !K.speed && !golem); }
    // sappers who have gone under: only a stone on the hole reaches them
    if (!K.speed) for (const h of U.saps.live()) { const p = h.at, D = Math.hypot(p[0] - at[0], p[2] - at[2]); if (D >= K.min && D <= K.max && Math.abs(wrap(Math.atan2(p[0] - at[0], p[2] - at[2]) - yaw)) <= K.arc * rad && !this.friends(p, 2.6) && !own.some(q => Math.hypot(q[0] - p[0], q[2] - p[2]) < 1.5)) out.push({ b: null, p: [p[0], p[1] + .2, p[2]], s: 28 }); }
    return out.sort((a, b) => b.s - a.s);
  }
  /** Light bolts do nothing to timber or stone, so only people are worth ten of them, the more the better. Both sides lay the cart the same way. */
  private crowds(e: Engine, K: Kit): { b: Body | null; p: V3 }[] {
    const S = this.S, U = S.units, at = S.pos(e.b), f = rot(S.rotation(e.b), [0, 0, 1]), yaw = Math.atan2(f[0], f[2]), home = e.side === 'home', foes = this.people(home ? 'raid' : 'home').filter(u => !u.mem.hidden && u.pose !== ANIM.hide), out: { b: Body | null; p: V3; s: number }[] = [];
    for (const k of this.knots(foes)) {
      const u = U.of(k.b!)!, lv = u.b.rb.linvel(), T = dist(k.p, at) / K.speed + (e.work < 1 ? ((1 - e.work) * K.cad) / (e.rate || 1) : 0), lead = vast(u) ? T : T * judged(S.rand(e.i * 101 + 7, e.shots * 8 + 6), S.rand(e.i * 101 + 7, e.shots * 8 + 7), false);
      const p: V3 = [k.p[0] + lv.x * lead, lies(u) ? heart(u) : k.p[1], k.p[2] + lv.z * lead], D = Math.hypot(p[0] - at[0], p[2] - at[2]);
      if (D < K.min || D > K.max || Math.abs(wrap(Math.atan2(p[0] - at[0], p[2] - at[2]) - yaw)) > K.arc * rad || (home && this.friends(p, .6)) || (home && u.id !== S.orders.target && D > (k.n >= HOLD.many ? HOLD.near : HOLD.last))) continue;
      out.push({ b: u.b, p, s: home && u.id === S.orders.target ? 100 : 10 + 1.6 * k.n - (vast(u) ? 12 : 0) - (u.type === 'villager' ? 4 : 0) - D * .08 });
    }
    return out.sort((a, b) => b.s - a.s);
  }
  private friends(p: V3, r: number) { return this.people('home').some(u => { const q = this.S.units.at(u); return Math.hypot(q[0] - p[0], q[2] - p[2]) < r && Math.abs(q[1] - p[1]) < 2.5; }); }

  // ---- loosing ----
  private loose(e: Engine, K: Kit, k: Pick) {
    const S = this.S, b = k.who ? S.body(k.who) : undefined; let to = k.to, T = k.T;
    if (e.side === 'home' || b?.kind === 'unit') { // targets move: take a last look before letting go
      const own = e.side === 'home' || e.type === 'volley', all = e.type === 'volley' ? this.crowds(e, K) : own ? this.homeTargets(e, K) : [], again = own ? all.find(t => k.who ? t.b === b : !t.b && dist(t.p, k.to) < .5) ?? all[0] : b ? { b, p: S.pos(b) } : null; if (!again) { e.next = S.tick + 20; return; }
      to = again.p; T = this.arc(e, K, to, again.b); if (!T) { e.next = S.tick + 20; return; } if (dist(to, k.noted) > 0.5) this.tell(e, { ...k, to, T }, S.tick); k = { ...k, who: again.b?.id ?? null };
    }
    if (e.type === 'volley') { if (e.side === 'home' && !spendShot(S, 'bolts', e.id)) { e.next = S.tick + 20; return; } e.burst = { n: 0, to, next: S.tick }; return this.ripple(e, K); }
    if (e.side === 'home' && !spendShot(S,K.speed?'heavy':'stones',e.id)) { e.next = S.tick + 20; return; }
    // Held or abandoned shots teach nothing. Range in on the final aim point
    // after the last check for a moving or replacement target.
    const shift = e.near ? dist(e.near, to) : Infinity;
    e.ranged = shift < 1.6 ? e.ranged + 1 : shift < 4 ? Math.max(0, e.ranged - 1) : 0;
    e.near = to;
    e.last = k.who;
    const target = k.who ? S.body(k.who) : undefined;
    e.mark = target ? { p: S.pos(target), wear: target.wear, shots: e.shots } : null;
    const at = S.pos(e.b), D = Math.hypot(to[0] - at[0], to[2] - at[2]), who = target?.kind === 'unit' ? S.units.of(target) : undefined, spread = shotSpread(K, D, e.ranged) + (who ? 2 * D * evade(S.units, who) : 0);
    const r = (k: number) => S.rand(e.i * 101 + 7, e.shots * 8 + k);
    const side = (a: number) => (r(a) + r(a + 1) - 1) * spread;
    const goal = add(to, [side(0), side(2) * 0.35, side(4)]), from = this.muzzle(e, goal), n = Math.max(1, Math.round(T * HZ)), w = this.wind(), know = Math.min(0.95, 0.55 + 0.13 * e.ranged);
    this.release(e, K, from, this.velocity(from, goal, n / HZ, mul(w, know)), e.spec?.mass && !K.speed ? e.spec.mass : K.mass, to, n / HZ, true, k.who); e.work = 0; e.b.aux = 0;
  }
  /** The lever runs along the triggers, so the ten crossbows go off one after another within half a second. */
  private ripple(e: Engine, K: Kit) {
    const S = this.S, B = e.burst!; if (S.tick < B.next) return; const p = S.pos(e.b), q = S.rotation(e.b), f = rot(q, [0, 0, 1]), yaw = Math.atan2(f[0], f[2]), turn = wrap(Math.atan2(B.to[0] - p[0], B.to[2] - p[2]) - yaw), far = Math.hypot(B.to[0] - p[0], B.to[2] - p[2]), up = clamp(Math.atan2(B.to[1] - p[1] - 1 + 4.9 * (far / K.speed) ** 2, far), -.6, .6);
    if (!B.n) { e.shots++; S.emit(e.side === 'home' ? 'fired' : 'impact', e.id, `${label(e.id)} loosed a volley`, p, { power: FAN.bows }); e.kick = { n: 8, j: [-f[0] * 20, 0, -f[2] * 20] }; }
    if (B.n === 4) this.halt(e, B.to);
    if (!B.n || e.side === 'raid' || spendShot(S, 'bolts', e.id)) {
      const from = add(p, rot(q, bowAt(order[B.n], turn, up))), r = (k: number) => S.rand(e.i * 101 + 7, e.shots * 64 + B.n * 5 + k), at = this.laid(e, K, B.to, B.n, r), D = dist(from, at), wide = FAN.near + FAN.far * D, side = (a: number) => (r(a) + r(a + 1) - 1) * wide;
      const w = this.wind(), T = D / K.speed, k = 0.5 * T * T * (ARROW.wind / WIND) * 0.6, goal: V3 = [at[0] + side(0) - w[0] * k, at[1] + side(1) * 0.45, at[2] + side(2) - w[2] * k], vel = S.shots.solve(from, goal, K.speed); if (vel) S.shots.loose(e.id, e.side, from, vel);
    }
    B.next = S.tick + FAN.gap; if (++B.n < FAN.bows) return; e.burst = null; e.pick = null; e.work = 0; e.b.aux = 0; e.next = S.tick + 30;
  }
  /** A charge that runs into ten bolts stops. Those they miss get their heads down. */
  private halt(e: Engine, to: V3) { const U = this.S.units; for (const u of this.people(e.side === 'home' ? 'raid' : 'home')) { const p = U.at(u); if (Math.hypot(p[0] - to[0], p[2] - to[2]) < HALT.r && Math.abs(p[1] - to[1]) < 2.5) duck(U, u, HALT.duck + 6 * (u.i % 5)); } }
  /** Each crossbow is laid by hand on somebody in the knot. With fewer people than bolts the rest go in a fan beside them. */
  private laid(e: Engine, K: Kit, to: V3, n: number, r: (k: number) => number): V3 {
    const S = this.S, U = S.units, T = dist(S.pos(e.b), to) / K.speed, near = this.people(e.side === 'home' ? 'raid' : 'home').filter(u => { const p = U.at(u); return Math.hypot(p[0] - to[0], p[2] - to[2]) < FAN.wide && Math.abs(p[1] - to[1]) < 2.5; }).sort((a, b) => dist(U.at(a), to) - dist(U.at(b), to) || a.i - b.i);
    const u = near[n % Math.max(near.length, 5)]; if (!u) { const s = ((n % 5) - 2) * 0.55, d = sub(to, S.pos(e.b)), L = Math.hypot(d[0], d[2]) || 1; return [to[0] + (d[2] / L) * s, to[1], to[2] - (d[0] / L) * s]; }
    const h = U.at(u), p: V3 = lies(u) ? [h[0], heart(u), h[2]] : h, v = u.b.rb.linvel(), k = T * (vast(u) ? 1 : judged(r(3), r(4))); return [p[0] + v.x * k, p[1], p[2] + v.z * k];
  }
  private release(e: Engine, K: Kit, from: V3, vel: V3, mass: number, to: V3, T: number, lane: boolean, who: string | null = null) {
    const S = this.S, bolt = !!K.speed, home = e.side === 'home', L = len(vel);
    e.shots++;
    const b = bolt ? S.make(`bolt-${++this.bolts}`, e.id, 'bolt', [0.05, 1.3, 0.05], from, along(vel), false, { mass, side: e.side }) : S.boulder(from, vel, mass, e.side, e.id); if (bolt) b.rb.setLinvel(v(vel), true);
    this.track(b, e.id, this.wind()); if (lane) this.coming.push({ id: e.id, side: e.side, from, to, r: K.r, flat: bolt, eta: S.tick + Math.round(T * HZ) });
    S.emit(home ? 'fired' : 'impact', e.id, `${label(e.id)} loosed a ${bolt ? 'bolt' : `${mass} kg stone`}${home ? who ? ` at ${label(who)}` : ' at the hole' : ''}`, from, { other: b.id, power: mass });
    const j = KICK[e.type]; if (home && j) { const n = 8, h = Math.hypot(vel[0], vel[2]) || L; e.kick = { n, j: [(-vel[0] / h) * (j / n), 0, (-vel[2] / h) * (j / n)] }; }
  }

  // ---- in the air ----
  track(b: Body, by: string, acc: V3) { b.rb.setLinearDamping(0); this.air.push({ b, by, acc, vel: arr(b.rb.linvel()), people: 0, hit: 0 }); }
  /** How fast something thrown was going before it struck. */
  speed(b: Body) { return this.air.find(f => f.b === b)?.vel; }
  /** Wind on stones, and bolts kept point first. */
  fly() {
    for (const f of this.air) {
      if (f.hit || f.b.gone) continue; const m = f.b.rb.mass() / HZ; if (f.acc[0] || f.acc[2]) f.b.rb.applyImpulse({ x: f.acc[0] * m, y: 0, z: f.acc[2] * m }, true);
      f.vel = arr(f.b.rb.linvel()); if (f.b.kind === 'bolt') { f.b.rb.setRotation(qo(along(f.vel)), true); f.b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); }
    }
  }
  /** What arrives does more than push: bolts split logs and go through people, tipped rocks fell whoever is below. */
  land() {
    const S = this.S, done = new Set<Flying>();
    for (const f of this.air) {
      const b = f.b; if (b.gone) { done.add(f); continue; } if (f.hit) { if (S.tick - f.hit > 360) { done.add(f); if (b.kind === 'bolt') S.later(() => S.remove(b)); } continue; }
      const y = b.rb.translation().y; if (y < -3 || (y < -0.4 && (S.s.moats ?? []).some(m => inRect(m, b.rb.translation().x, b.rb.translation().z)))) { f.hit = S.tick; continue; }
      const bolt = b.kind === 'bolt', from = bolt ? `a bolt from ${label(f.by)}` : 'a rock from above';
      if (bolt && f.people) this.onward(f, from); // already through someone: on through whoever else stands in line
      const c = b.fresh; if (!c || c.J < 20) continue; const o = S.body(c.by);
      if (o?.kind === 'unit') {
        const u = S.units.of(o); if (!u || (!bolt && b.mass! > 30)) { f.hit = S.tick; b.rb.setLinearDamping(0.02); this.shatter(f); continue; }
        if (bolt) { this.pierce(f, u, from); b.col.setCollisionGroups(0xfffffffc); continue; } // from here on people are found by hand, below
        S.units.hurt(u, 2, f.by, `Hit by ${from}`, 'blow', undefined, f.vel, false, len(f.vel) * b.rb.mass()); if (u.hp > 0) S.units.topple(u, `Knocked down by ${from}`, f.by); f.hit = S.tick; continue;
      }
      f.hit = S.tick; b.rb.setLinearDamping(0.02); if (!bolt) this.shatter(f); if (!bolt || !o || o.kind === 'engine') continue;
      const d = mul(f.vel, 1 / (len(f.vel) || 1)), why = `Split by ${from}`;
      if (isRigid(o)) S.damage(o, 0.12 / S.T.woodStrength, f.by, 'Struck', c.at);
      else if (isPiece(o) && isWooden(o)) { if (o.frame || S.T.woodStrength > 1.6) S.damage(o, 0.3 / S.T.woodStrength, f.by, 'Struck', c.at); else if (!S.split(o, c.at, f.by, c.J, why)) S.damage(o, 0.6, f.by, 'Struck', c.at); }
      else if (isPiece(o)) o.rb.applyImpulseAtPoint(v(mul(d, 420)), v(c.at), true);
    }
    if (done.size) this.air = this.air.filter(f => !done.has(f));
  }
  /** Something thrown has run into a golem's stone, well outside the body it walks with. */
  meet(b: Body, u: Person, t: { part: Part; at: V3 }) {
    const f = this.air.find(f => f.b === b); if (!f || f.hit || f.through?.has(u.id)) return;
    if (b.kind === 'bolt') { this.pierce(f, u, `a bolt from ${label(f.by)}`, t); b.col.setCollisionGroups(0xfffffffc); return; }
    f.hit = this.S.tick; b.rb.setLinearDamping(0.02); this.shatter(f);
  }
  /** A bolt kills whoever it goes through, loses a little speed, and flies on. */
  private pierce(f: Flying, u: Person, from: string, t?: { part: Part; at: V3 }) {
    const S = this.S; (f.through ??= new Set()).add(u.id); f.people++; if (vast(u)) S.units.batter(u, 5, f.by, `Hit by ${from}`, 'bolt', t?.at ?? f.b.fresh?.at ?? S.pos(f.b), f.vel, len(f.vel) * f.b.rb.mass() * BITE, f.b.id, t?.part);
    else S.units.hurt(u, Math.max(3, Math.min(u.hp, 5)), f.by, `Hit by ${from}`, 'bolt', undefined, f.vel, false, len(f.vel) * f.b.rb.mass() * BITE); if (u.hp > 0) S.units.topple(u, `Knocked down by ${from}`, f.by);
    f.vel = mul(f.vel, 0.85); f.b.rb.setLinvel(v(f.vel), true); if (len(f.vel) < 12) { f.hit = S.tick; f.b.rb.setLinearDamping(0.02); }
  }
  /** People the bolt passed this tick, found by hand once it no longer collides with them. */
  private onward(f: Flying, from: string) {
    const p = this.S.pos(f.b), d = mul(f.vel, 1 / HZ), q = sub(p, d), L2 = d[0] * d[0] + d[2] * d[2] || 1;
    for (const u of this.S.units.list) {
      if (f.hit || u.b.gone || u.state === 'down' || f.through?.has(u.id)) continue;
      const k = clamp(((u.x - q[0]) * d[0] + (u.z - q[2]) * d[2]) / L2, 0, 1), y = q[1] + d[1] * k;
      if (Math.hypot(q[0] + d[0] * k - u.x, q[2] + d[2] * k - u.z) < u.r + 0.08 && Math.abs(y - u.y) < u.hh + u.r) this.pierce(f, u, from);
    }
  }
  /** A thrown stone bursts where it strikes: chips fly and cut whoever stands near. */
  private shatter(f: Flying) {
    const S = this.S, e = this.E.find(f.by); if (!e || (e.type !== 'catapult' && e.type !== 'trebuchet' && e.type !== 'mangonel') || f.people) return; f.people = 1; // once
    const p = S.pos(f.b), r = 1.2 + f.b.mass! / 175; S.emit('shatter', f.b.id, `A stone from ${label(e.id)} burst`, p, { other: e.id });
    for (const u of S.units.list) {
      if (u.b.gone || u.state === 'down' || (u.side === 'raid' && u.mem.hidden)) continue; const q = S.units.at(u), d = Math.hypot(q[0] - p[0], q[2] - p[2]); if (d > r || Math.abs(q[1] - p[1]) > 1.6) continue;
      S.units.hurt(u, d < r / 2 ? 2 : 1, e.id, `Cut by stone chips from ${label(e.id)}`, 'blow', undefined, [q[0] - p[0], 0, q[2] - p[2]]); if (u.hp > 0 && d < r / 2) S.units.topple(u, 'Knocked down by flying stone', e.id);
    }
  }
}
