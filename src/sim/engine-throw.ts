import { toldCrew } from './chase.ts';
import { boltWear, section } from './timberBreach.ts';
import { spendShot } from './ammunition.ts';
// Engines that throw: choosing a target, ranging in, loosing, and what stones and bolts do on arrival.
import { habit, inRect, isBow, label, type EngineType, type Q4, type V3 } from './model.ts';
import { add, along, arr, clamp, dist, len, mul, qinv, qmul, qo, rot, sub, v, wrap } from './math.ts';
import { ANIM, HZ, SETTLE, tickOf } from './tune.ts';
import { isPiece, isRigid, isWooden, type Body } from './sim.ts';
import { able, type Person } from './units.ts';
import type { Part } from './wounds.ts';
import { flank, heart, lies, vast } from './golem.ts';
import type { Engine, Engines, Lane } from './engines.ts';
import { ARROW, judged } from './shots.ts';
import { FAN, HALT, HOLD, bowAt, order } from './volley.ts';
import { duck } from './panic.ts';
import { LOAD, cast, hookFor, table } from './trebuchet.ts';
import { CLEAR, Siegecraft } from './siegecraft.ts';
import { burrowed } from './sapping.ts';
import { ROCK } from './craft.ts';
import { isMage } from './mountain.ts';

/** How a shot is laid: where it leaves, how fast, for how long it flies, and the kilos in a trebuchet's box. */
interface Way { from: V3; vel: V3; T: number; load?: number }
/** A chosen shot. The crew can still change its aim until release. */
export interface Pick { who: string | null; to: V3; way: Way; marks?: V3[] }
/** A trebuchet whose hook has been knocked off: the arm is on its way round, and nothing can call the stone back. */
export interface Swinging { at: number; from: V3; vel: V3; mass: number; to: V3; T: number; who: string | null }
interface Flying { b: Body; embedded?: { target: Body; local: V3; rotation: Q4 }; /** burning */ hot?: true; by: string; acc: V3; vel: V3; people: number; hit: number; through?: Set<string>; /** what the crew will see of it: how far it carried for how far it was meant to, and how far round it went */ saw?: { far: number; side: number } }
interface Kit { cad: number; mass: number; /** degrees per second */ turn: number; /** the angle at which the arm meets its stop, or 0 for a flat shot */ pitch: number; /** a bolt's speed, or the most the ropes can give a stone */ speed: number; flat?: boolean; min: number; max: number; arc: number; /** how badly the crew judges a distance it has not tried */ eye: number; up: number; r: number }
const rad = Math.PI / 180;
/** An iron head bites into a golem, so all of its force goes into the crack. A round stone glances off. */
const BITE = 1.25;
export const KIT: Partial<Record<EngineType, Kit>> = {
  catapult: { cad: 8, mass: 140, turn: 10, pitch: 45, speed: 27, min: 4, max: 34, arc: 180, eye: 0.12, up: 1.3, r: 1.6 },
  trebuchet: { cad: 16, mass: 340, turn: 5, pitch: 50, speed: 0, min: 8, max: 72, arc: 180, eye: 0.14, up: 2.3, r: 2.2 },
  ballista: { cad: 6, mass: 18, turn: 30, pitch: 0, speed: 38, flat: true, min: 2, max: 40, arc: 90, eye: 0.08, up: 0.15, r: 0.7 },
  mangonel: { cad: 9, mass: 60, turn: 15, pitch: 45, speed: 17, min: 9, max: 24, arc: 45, eye: 0.1, up: 1, r: 1.3 },
  volley: { cad: 15, mass: 1, turn: 35, pitch: 0, speed: ARROW.speed, flat: true, min: 3, max: 24, arc: 25, eye: 0.08, up: 0.5, r: 1.6 },
};
/** The raiders swing theirs right round by the shafts, and shoot from beyond the reach of archers. */
export const RAID_VOLLEY: Kit = { ...KIT.volley!, arc: 180, max: 36 };
export const HOME_BALLISTA: Kit = { ...KIT.ballista!, cad: 7, speed: 34, max: 30 };
/** A ballista's stock tips this far up and down on its stand, in degrees. */
export const TIP = 15;
/** What an engine of this side throws, how far and how far round. Nothing for one that does not throw. */
export const kitOf = (type: string, side?: 'raid' | 'home') => side !== 'raid' && type === 'ballista' ? HOME_BALLISTA : side === 'raid' && type === 'volley' ? RAID_VOLLEY : KIT[type as EngineType];
/** Raiders step out of the way of a shot this many ticks before it goes, not for all the time the engine is wound. */
const ASIDE = 100;
/** A crew that loses its mark in smoke holds the shot this many ticks, then unlocks and starts again. */
const PATIENCE = 4 * HZ;
/** How many ticks of a trebuchet's swing the picture gets. */
const KEEP = 220;
/** Shots without effect before a crew tries something else. */
const FUTILE = 3;
/** Wind pushes stones far less than arrows. Crews learn to allow for it. */
const WIND = 0.03;
/** Why no two throws are alike: stones are never quite the right weight, ropes give a little more or less, the arm has some play, and rain makes ropes slack. */
const VARY = { stone: 0.06, /** nobody dresses a stone of 340 kilos to the pound */ boulder: 0.1, bolt: 0.03, rope: 0.012, play: 0.009, rain: 0.04 };
/** An arm weighs something too, so a light stone does not fly off that much faster. */
const ARM = 0.25;
/** Roughly how far a shot may stray, in metres, after so many the crew has watched come down. For the picture of its reach: nothing is aimed by it. */
export function shotSpread(kit: Kit, distance: number, corrections: number) {
  return 0.3 + distance * ((kit.flat ? 0.02 : VARY.stone) + kit.eye / (1 + 1.5 * corrections));
}
/** Kilos of the stone a raider catapult throws at people. It is meant to knock them down and keep them down: its chips cut less deep than those of a stone for walls. */
const LIGHT = 90;
/** How far chips fly, in metres, from a stone that brings 5 kJ down: sixty kilos at 13 m/s. */
const REACH = 1.25;
/** Kilos in a ball of tar and rags. */
const TAR = 14;
const KICK = { mangonel: 420, ballista: 120 } as Partial<Record<EngineType, number>>;
const gauge = (s: string) => s === 'down' || s === 'retreat';

export class Throw {
  E: Engines; private air: Flying[] = []; private coming: Lane[] = []; private latest = ''; private bolts = 0;
  /** Pieces shot at to no effect, and how often. All crews of raiders share it, so one learns from the other. */
  private duds = new Map<string, number>(); private beaten = new Set<string>();
  private craft: Siegecraft;
  constructor(E: Engines) { this.E = E; this.craft = new Siegecraft(E); }
  private get S() { return this.E.sim; }
  kit(e: Engine) { return kitOf(e.type, e.side)!; }
  /** Set up as soon as we can range the bell. Walls in the way are targets
   * themselves, so test the launch, not visibility or an unobstructed arc. */
  reachesBell(e: Engine) {
    const K = kitOf(e.type, e.side);
    if (!K || e.side !== 'raid' || e.spec?.shots?.length) return false;
    const bell = this.S.bell.home, at = this.S.pos(e.b);
    const distance = Math.hypot(bell[0] - at[0], bell[2] - at[2]);
    // Leave a quarter metre for the carriage to settle and recoil.
    return distance >= K.min && distance <= K.max - 0.25 && !!this.lay(e, K, bell);
  }
  /** Seconds until it is wound. */
  private toWind(e: Engine, K: Kit) { return e.work < 1 ? ((1 - e.work) * K.cad) / (e.rate || 1) : 0; }
  private wind(): V3 { const w = this.S.weather.wind; return [w[0] * WIND, 0, w[1] * WIND]; }

  // Turn before winding. Refresh the mark during a long swing and once
  // more at alignment. Only a locked shot goes into the firing lanes.
  private train(e: Engine, K: Kit): Pick | null {
    const S = this.S, step = K.turn * rad / HZ;
    const at = S.pos(e.b), forward = rot(S.rotation(e.b), [0, 0, 1]);
    const yaw = Math.atan2(forward[0], forward[2]), current = e.traverse ?? 0;
    const bearing = (p: V3) => wrap(Math.atan2(p[0] - at[0], p[2] - at[2]) - yaw);
    // Full-circle mounts can cross the back seam. Limited mounts turn through the front.
    const delta = (p: V3) => K.arc === 180 ? wrap(bearing(p) - current) : bearing(p) - current;
    if (!e.training || (S.tick + e.i) % 12 === 0 || Math.abs(delta(e.training.to)) <= step) {
      e.training = this.choose(e, K, bearing);
      if (!e.training) { e.next = S.tick + 20; return null; }
    }
    const remaining = delta(e.training.to);
    e.traverse = current + clamp(remaining, -step, step);
    if (Math.abs(remaining) > step) return null;
    const locked = e.training;
    e.training = null;
    return locked;
  }

  // ---- the working cycle ----
  work(e: Engine) {
    const S = this.S, K = this.kit(e); if (this.E.lame(e)) { e.b.aux = 0; e.training = null; e.pick = e.burst = e.swinging = null; return; } if (e.swinging) return this.follow(e, K); if (e.burst) return this.ripple(e, K); if (e.spec?.shots?.length) return this.scripted(e, K);
    if (S.tick < SETTLE || !e.rate) { e.b.aux = clamp((e.work - 0.1) / 0.85, 0, 1); return; }
    const total = K.cad * HZ, left = (1 - e.work) * total;
    if (!e.pick) {
      if (S.tick < e.next) return;
      e.pick = this.train(e, K);
      if (!e.pick) return;
      if (e.type === 'volley') {
        const point = e.pick.to;
        e.pick.marks = Array.from({ length: FAN.bows }, (_, i) =>
          this.laid(e, K, point, i, k => S.rand(e.i * 101 + 7, (e.shots + 1) * 64 + i * 5 + k)));
      }
      this.tell(e, e.pick, S.tick + Math.ceil(left / e.rate));
    }
    e.work = Math.min(1, e.work + e.rate / total); e.b.aux = clamp((e.work - 0.1) / 0.85, 0, 1);
    if (e.work < 1 || S.tick < e.next || !e.pick) return;
    // A stone crew can wait for friends to clear the lane, but cannot redirect a wound shot.
    if (e.side === 'raid' && !K.flat && this.crowded(e, K, e.pick.to) && e.held++ < 240) return;
    if (this.veiled(e, K, e.pick)) { if (++e.veil > PATIENCE) { e.held = e.veil = 0; e.work = 0; e.pick = null; } return; }
    e.held = e.veil = 0;
    this.loose(e, K, e.pick);
    // Keep the lock if payment for the shot failed.
    if (e.work < 1 || e.swinging || e.burst) e.pick = null;
  }
  /** Smoke hides the people it is locked on: from the bow of a flat engine, or for a thrower from everybody on its side. */
  private veiled(e: Engine, K: Kit, k: Pick) {
    const S = this.S, U = S.units, b = k.who ? S.body(k.who) : undefined; if (b && b.kind !== 'unit') return false;
    if (K.flat) return S.shots.shrouded(add(S.pos(e.b), [0, e.b.dims[1] / 2 + K.up, 0]), k.to);
    if (!b || (e.side === 'raid' && e.type === 'trebuchet')) return false; // the same exceptions as for choosing a mark
    const eyes = U.list.filter(u => u.side === e.side && able(u) && u.state !== 'retreat'), mark: V3 = [k.to[0], k.to[1] + 0.3, k.to[2]];
    return eyes.length > 0 && eyes.every(u => S.shots.shrouded(U.eye(u), mark));
  }
  /** Puzzle shots: exact target, exact moment, or not at all. */
  private scripted(e: Engine, K: Kit) {
    const S = this.S, shots = e.spec!.shots!; let next = Infinity, prev = -Infinity;
    for (const s of shots) {
      const n = Math.round(s.flight * HZ), land = tickOf(s.t), go = land - n; if (go < S.tick) { prev = Math.max(prev, go); continue; } next = Math.min(next, go);
      const to = s.target, r = K.r; if (S.tick === Math.max(0, Math.min(land - 180, go - 30)) && e.rate) { S.aim({ tick: S.tick, id: e.id, fireAt: go, from: this.muzzle(e, to), target: to, flight: n / HZ, side: e.side }); this.coming.push({ id: e.id, side: e.side, from: this.muzzle(e, to), to, r, flat: !!K.flat, eta: land }); }
      if (go === S.tick) { if (e.rate) { const from = this.muzzle(e, to), a = this.wind(); this.release(e, K, from, this.velocity(from, to, n / HZ, a), s.mass, to, n / HZ, false); } next = Infinity; e.b.aux = 0; }
    }
    if (e.rate && next < Infinity) { const span = Math.min(K.cad * HZ, next - prev) * 0.85; e.b.aux = clamp(1 - (next - S.tick - 4) / span, 0, 1); }
  }
  private tell(e: Engine, k: Pick, fireAt: number) { this.S.aim({ tick: this.S.tick, id: e.id, fireAt, from: k.way.from, target: k.to, flight: k.way.T, side: e.side }); }
  /** Every stone it was given has been thrown. */
  spent(e: Engine) { const L = e.spec?.shots; return this.E.lame(e) || !!L?.length && L.every(s => tickOf(s.t) - Math.round(s.flight * HZ) < this.S.tick); }
  lanes(): Lane[] {
    const S = this.S, out = this.coming.filter(l => l.eta >= S.tick && this.E.find(l.id)); this.coming = out; const more: Lane[] = [];
    for (const e of this.E.list) if (e.alive && e.pick && e.rate) { const K = this.kit(e); if (((1 - e.work) * K.cad * HZ) / e.rate > ASIDE) continue; more.push({ id: e.id, side: e.side, from: this.muzzle(e, e.pick.to), to: e.pick.to, r: K.r, flat: !!K.flat, eta: Math.round(Math.max(S.tick + ((1 - e.work) * K.cad * HZ) / e.rate, e.next) + e.pick.way.T * HZ) }); }
    return more.length ? [...out, ...more] : out;
  }

  // ---- ballistics ----
  /** Where the stone leaves the sling, or the bolt leaves the bow. */
  private muzzle(e: Engine, to: V3): V3 {
    const S = this.S, K = this.kit(e), [, h, d] = e.b.dims, p = add(S.pos(e.b), rot(S.rotation(e.b), [0, h / 2 + K.up, 0])); if (!K.flat) return p;
    const a = sub(to, p), L = len(a) || 1; return add(p, mul(a, (d / 2 + 0.9) / L));
  }
  /** Launch velocity to be at b after T seconds. The physics takes four steps a tick, each a touch late, so gravity pulls slightly harder than on paper. */
  private velocity(a: V3, b: V3, T: number, acc: V3): V3 { const h = 1 / HZ / 4, g = this.S.T.gravity, w = 1 / HZ; return [(b[0] - a[0]) / T - acc[0] * (T + w) * 0.5, (b[1] - a[1]) / T + 0.5 * g * (T + h), (b[2] - a[2]) / T - acc[2] * (T + w) * 0.5]; }
  /** How to lay the engine on a point, or nothing when it cannot be done: a bow has one speed, an arm one angle, and a trebuchet its load. */
  private lay(e: Engine, K: Kit, to: V3): Way | null {
    const S = this.S, g = S.T.gravity, from = this.muzzle(e, to), d = sub(to, from), D = Math.hypot(d[0], d[2]); if (D < 0.1) return null;
    if (K.flat) {
      const vel = S.shots.solve(from, to, K.speed), up = vel && rot(qinv(S.rotation(e.b)), vel)[1] / K.speed; if (!vel || (e.type === 'ballista' && Math.abs(up!) > Math.sin(TIP * rad))) return null;
      const T = D / Math.max(0.1, Math.hypot(vel[0], vel[2])); return { from, vel: this.velocity(from, to, T, [0, 0, 0]), T };
    }
    if (e.type === 'trebuchet') return this.weigh(e, to, K);
    const q = D * Math.tan(K.pitch * rad) - d[1]; if (q < 0.05) return null; const T = Math.sqrt((2 * q) / g), vel = this.velocity(from, to, T, [0, 0, 0]); return len(vel) > K.speed ? null : { from, vel, T };
  }
  /** The load that carries a stone of the right weight as far as that. */
  private weigh(e: Engine, to: V3, K: Kit): Way | null {
    const S = this.S, g = S.T.gravity, p = S.pos(e.b), foot = p[1] - e.b.dims[1] / 2, D = Math.hypot(to[0] - p[0], to[2] - p[2]), t = table(S.R, g, e.spec?.mass ?? K.mass);
    const far = (c: { at: number[]; v: number[] }) => { const h = c.at[1] + foot - to[1], q = c.v[1] ** 2 + 2 * g * h; if (q < 0) return { T: 0, d: -1 }; const T = (c.v[1] + Math.sqrt(q)) / g; return { T, d: c.at[0] + c.v[0] * T }; };
    for (let i = 1; i < t.length; i++) {
      const a = far(t[i - 1].c), b = far(t[i].c); if (a.d > D || b.d < D) continue; const k = (D - a.d) / (b.d - a.d), mix = (x: number, y: number) => x + (y - x) * k, c = { at: [0, 1].map(n => mix(t[i - 1].c.at[n], t[i].c.at[n])), v: [0, 1].map(n => mix(t[i - 1].c.v[n], t[i].c.v[n])) };
      const f: V3 = [(to[0] - p[0]) / D, 0, (to[2] - p[2]) / D]; return { from: [p[0] + f[0] * c.at[0], foot + c.at[1], p[2] + f[2] * c.at[0]], vel: [f[0] * c.v[0], c.v[1], f[2] * c.v[0]], T: far(c).T, load: mix(t[i - 1].load, t[i].load) };
    }
    return null;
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
  private choose(e: Engine, K: Kit, bearing: (p: V3) => number): Pick | null {
    const last = e.last ? this.S.body(e.last) : undefined; if (last && !isWooden(last) && isPiece(last) && dist(this.S.pos(last), last.home) < 0.3) e.baffled = Math.min(5, e.baffled + 1);
    if (e.side === 'raid' && last && isPiece(last) && e.mark) this.learn(e, last); e.last = null;
    const list = e.type === 'volley' ? this.crowds(e, K) : e.side === 'home' ? this.homeTargets(e, K) : this.raidTargets(e, K), from0 = this.S.pos(e.b); let blocked = false, hidden = false;
    // Price a change of target in seconds. Keep the tactical ordering for close
    // calls and give the current mark a head start to prevent repeated reversals.
    const focus = e.side === 'home' ? toldCrew(this.S.units, e) : null;
    const ranked = list.map((t, rank) => {
      const angle = bearing(t.p), offset = angle - (e.traverse ?? 0);
      const seconds = Math.abs(K.arc === 180 ? wrap(offset) : offset) / (K.turn * rad);
      const tracking = e.training && (t.b ? t.b.id === e.training.who : !e.training.who && dist(t.p, e.training.to) < 0.5);
      const category = t.b?.kind === list[0].b?.kind ? 0 : 2;
      const cost = focus && t.b?.id === focus ? -Infinity : seconds + category + 0.4 * rank - (tracking ? 0.9 : 0);
      return { t, angle, cost };
    }).filter(m => Math.abs(m.angle) <= K.arc * rad).sort((a, b) => a.cost - b.cost);
    for (const { t } of ranked.slice(0, 10)) {
      const D = Math.hypot(t.p[0] - from0[0], t.p[2] - from0[2]);
      if (D < K.min || D > K.max) continue;
      // Check the firing lane before winding. Once the string is drawn the shot is committed.
      if (e.side === 'raid' && e.type !== 'volley' && this.crowded(e, K, t.p)) continue;
      if (!this.known(e, K, t.p, t.b)) { hidden = true; continue; } const way = this.arc(e, K, t.p, t.b); if (!way) { blocked = true; continue; }
      return { who: t.b?.id ?? null, to: t.p, way };
    }
    if ((blocked || hidden) && e.side === 'home' && this.S.tick - e.told > 1200) { e.told = this.S.tick; this.S.emit('blocked', e.id, `${label(e.id)} has no clear shot`, from0, { inferred: blocked ? 'Something stands in the way of every target in reach' : K.flat ? 'The crew cannot see a target from there. It has to stand higher, or have an open line. Smoke hides targets too' : 'Nobody on your side can see a target for it. An archer up high would do' }); }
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
  /** A bow is laid by eye, so its own crew must see the mark. A stone may go over a wall, if anybody on their side sees where to. Raiders can see a wall well enough, and a trebuchet lobs into the castle whatever stands in it. Smoke hides people from all of them, and a wall from nobody who knows where it is. */
  private known(e: Engine, K: Kit, p: V3, aim: Body | null) {
    const S = this.S, U = S.units, skip = aim ? [e.id, aim.id] : [e.id], from = add(S.pos(e.b), [0, e.b.dims[1] / 2 + K.up, 0]);
    if (K.flat && (!aim || aim.kind === 'unit') && S.shots.shrouded(from, p)) return false; if (e.type === 'volley' || (e.side === 'raid' && (K.flat || e.type === 'trebuchet' || !aim || isPiece(aim) || aim.frame || aim.kind === 'gate'))) return true;
    if (K.flat) return S.shots.visible(from, p, skip); const mark: V3 = [p[0], p[1] + 0.3, p[2]];
    return U.list.some(u => u.side === e.side && able(u) && u.state !== 'retreat' && S.shots.visible(U.eye(u), mark, skip));
  }
  /** The way there, if it is clear. Raiders shoot at walls anyway, so only rock and their own engines stop them. */
  private arc(e: Engine, K: Kit, to: V3, aim: Body | null): Way | null {
    const S = this.S, home = e.side === 'home' || e.type === 'volley', w = this.lay(e, K, to); if (!w || (home && K.flat && !S.shots.sees(add(S.pos(e.b), [0, e.b.dims[1] / 2 + K.up, 0]), w.from, [e.id]))) return null;
    const hit = this.obstacle(w.from, w.vel, [0, 0, 0], w.T, K.flat ? 0.12 : 0.3, e); if (!hit || ((aim || !home) && hit.b === aim)) return w; // a hole has no body, and neither has the rock in front of it
    const there = hit.t > w.T - (K.flat ? 0.06 : 0.14); return (home ? there && (!hit.b || (e.type !== 'volley' && hit.b.side === 'raid')) : hit.b ? hit.b.side !== 'raid' : there) ? w : null;
  }
  private crowded(e: Engine, K: Kit, to: V3) {
    const S = this.S, from = this.muzzle(e, to), d = sub(to, from), L2 = d[0] * d[0] + d[2] * d[2]; let n = 0;
    for (const u of S.units.list) {
      if (u.side !== 'raid' || u.b.gone || gauge(u.state) || u.engine === e.id) continue; const p = S.units.at(u); if (Math.hypot(p[0] - from[0], p[2] - from[2]) < 1.5 && p[1] > from[1] - 0.6) return true; if (Math.hypot(p[0] - to[0], p[2] - to[2]) < K.r + 0.4) { n++; continue; }
      if (K.flat) { const k = clamp(((p[0] - from[0]) * d[0] + (p[2] - from[2]) * d[2]) / L2, 0, 1); if (Math.hypot(from[0] + d[0] * k - p[0], from[2] + d[2] * k - p[2]) < 0.5 && Math.abs(from[1] + d[1] * k - p[1]) < 1.1) n++; }
    }
    return n >= (K.flat ? 1 : 3);
  }
  private people(side: 'raid' | 'home') { return this.S.units.list.filter(u => u.side === side && !u.b.gone && !gauge(u.state) && !(side === 'raid' && u.mem.hidden) && !burrowed(u)); }
  /** Thickest knots of people first. */
  private knots(L: Person[]) { const U = this.S.units, P = L.map(u => U.at(u)); return L.map((u, i) => ({ b: u.b as Body | null, p: P[i], n: P.filter(q => dist(q, P[i]) < 1.8).length + (u.type === 'captain' ? 1 : 0) })).sort((a, b) => b.n - a.n); }
  /** Pieces still doing their job, with how much rests above them. */
  standing() { const S = this.S; return S.bodies.filter(b => !b.gone && !b.frame && !b.parent?.startsWith('masonry-') && b.side !== 'raid' && ((isPiece(b) && (!b.shifted || b.rb.translation().y > 0.75) && !(b.parent && this.E.find(b.parent))) || b.kind === 'gate' || (b.kind === 'bridge' && b.aux < 0.5))); }
  private raidTargets(e: Engine, K: Kit): { b: Body | null; p: V3 }[] {
    const S = this.S, at = S.pos(e.b), told = e.spec?.aim ?? (e.type === 'ballista' ? 'wall' : habit(e.type)), want = told === 'high' && e.type === 'trebuchet' ? 'cover' /* sieges saved before crews knew better */ : told, out: { b: Body | null; p: V3 }[] = [], home = () => this.people('home');
    const walls = () => {
      const all = this.standing().map(b => ({ b, p: S.pos(b) })).filter(a => (this.duds.get(a.b.id) ?? 0) < FUTILE); if (!all.length) return []; const B = S.s.bell, L = Math.hypot(B[0] - at[0], B[2] - at[2]) || 1, f: V3 = [(B[0] - at[0]) / L, 0, (B[2] - at[2]) / L], deep = (p: V3) => (p[0] - at[0]) * f[0] + (p[2] - at[2]) * f[2], front = Math.min(...all.map(a => deep(a.p))) + 1.3;
      return all.filter(a => deep(a.p) < front).map(a => {
        const over = all.filter(o => o.p[1] > a.p[1] + 0.2 && Math.hypot(o.p[0] - a.p[0], o.p[2] - a.p[2]) < 0.9).length, worked = e.near && Math.hypot(e.near[0] - a.p[0], e.near[2] - a.p[2]) < 1.3 ? 2.5 : 0;
        // low stones are pinned by what rests on them: after a few shots that moved nothing, work down from the top instead
        const tall = a.b.kind === 'log' && Math.abs(rot(S.rotation(a.b), [0, 1, 0])[1]) > 0.8;
        return { b: a.b, p: (tall ? [a.p[0], a.p[1] - 0.15, a.p[2]] : a.p) as V3, s: -a.p[1] + Math.min(4, over) * 0.35 + a.b.wear * 2 + worked + (isWooden(a.b) ? 0 : e.baffled * 0.6 * a.p[1]) - dist(a.p, at) * 0.05 + S.rand(e.i * 53 + 3, a.b.slot) * 0.5 };
      }).sort((a, b) => b.s - a.s);
    };
    const given = (b: Body) => (this.duds.get(b.id) ?? 0) >= FUTILE, reach = (p: V3) => { const D = Math.hypot(p[0] - at[0], p[2] - at[2]); return D >= K.min && D <= K.max; };
    const by: Record<string, () => { b: Body | null; p: V3 }[]> = {
      wall: walls,
      gate: () => S.bodies.filter(b => b.kind === 'gate' && !b.gone && b.aux < 0.5).map(b => ({ b, p: S.pos(b) })),
      engine: () => this.E.list.filter(o => o.side === 'home' && o.alive).sort((a, b) => Number(a.type === 'rocks') - Number(b.type === 'rocks')).map(o => ({ b: o.b, p: S.pos(o.b) })),
      unit: () => this.craft.escort(this.knots(home())),
      cover: () => this.craft.trebuchet(e, this.standing(), home(), given, walls(), reach),
      folk: () => this.craft.catapult(e, this.standing(), this.knots(home()), home(), given, walls(), reach),
      bell: () => S.bodies.filter(b => b.frame && !b.gone && (b.kind === 'log')).map(b => ({ b, p: S.pos(b) })).sort((a, b) => b.p[1] - a.p[1]),
      high: () => [...this.knots(home().filter(u => isBow(u.type) && S.units.feet(u) > 1.2)).map(k => ({ b: null, p: [k.p[0], k.p[1] - 0.7, k.p[2]] as V3 })), ...this.standing().map(b => ({ b, p: S.pos(b) })).filter(x => x.p[1] > 1.5).sort((a, b) => b.p[1] - a.p[1])],
    };
    // a wall that held them off still shields the bell: with nobody in sight they start on it again
    if (this.duds.size && this.standing().length && !walls().length && !home().length) { this.duds.clear(); this.beaten.clear(); }
    // an engine of theirs that is shooting and in reach is answered first
    const duel = this.E.list.some(o => o.side === 'home' && o.alive && o.type !== 'rocks' && o.shots > 0 && Math.hypot(S.pos(o.b)[0] - at[0], S.pos(o.b)[2] - at[2]) <= K.max);
    for (const a of new Set([...(duel ? ['engine'] : []), want, 'wall', 'unit', ...(this.standing().length ? [] : ['bell'])])) { const L = by[a]().slice(0, a === 'folk' ? 9 : 5); out.push(...L); if (out.length >= 5) break; }
    return out;
  }
  private homeTargets(e: Engine, K: Kit): { b: Body | null; p: V3 }[] {
    const S = this.S, at = S.pos(e.b), f = rot(S.rotation(e.b), [0, 0, 1]), yaw = Math.atan2(f[0], f[2]), U = S.units, out: { b: Body | null; p: V3; s: number }[] = [], own = K.flat ? [] : this.standing().map(b => S.pos(b));
    const put = (b: Body, s: number, low = false) => {
      // The crew guesses once, before it winds, where a target will be when the shot gets there. After that the aim is locked.
      let p = S.pos(b); const u = b.kind === 'unit' ? U.of(b) : undefined, lv = b.rb.linvel(), T = K.flat ? dist(p, at) / K.speed : 1.6, g = (n: number) => S.rand(e.i * 101 + 7, e.shots * 8 + n);
      let lead = (T + this.toWind(e, K)) * (u && !vast(u) ? judged(g(6), g(7), !K.flat) : 1);
      // somebody who comes on is met at the edge of its reach, not where he would be too close for it
      const far = (t: number) => Math.hypot(p[0] + lv.x * t - at[0], p[2] + lv.z * t - at[2]), near = K.min + 0.5, full = lead; if (far(0) > near) for (let n = 9; n >= 0 && far(lead) < near; n--) lead = (full * n) / 10;
      p = [p[0] + lv.x * lead, u && lies(u) ? heart(u) : low ? p[1] - 0.6 : p[1], p[2] + lv.z * lead];
      if (u && vast(u)) p = add(p, flank(u));
      const D = Math.hypot(p[0] - at[0], p[2] - at[2]); if (D < K.min || D > K.max || Math.abs(wrap(Math.atan2(p[0] - at[0], p[2] - at[2]) - yaw)) > K.arc * rad) return;
      if (this.friends(p, K.flat ? 0.6 : 2.6) || own.some(q => Math.hypot(q[0] - p[0], q[2] - p[2]) < 1.5)) return; out.push({ b, p, s });
    };
    const want = toldCrew(U, e), W = { trebuchet: 50, catapult: 48, ballista: 46, tower: 31, ram: 30 } as Partial<Record<EngineType, number>>;
    for (const o of this.E.list) if (o.alive && o.side === 'raid') put(o.b, o.id === want ? 100 : (this.E.lame(o) ? -60 : 0) + W[o.type]! - (o.came && !o.crew.length ? 45 : 0) - dist(S.pos(o.b), at) * 0.05);
    // nothing but an engine can stop a golem, so the crews look for one first
    for (const k of this.knots(this.people('raid'))) { const o = U.of(k.b!), golem = !!o && vast(o); put(k.b!, k.b!.id === want ? 100 : 10 + k.n + (golem ? 12 : o?.type === 'zombear' ? 6 : 0) - dist(k.p, at) * 0.05, !K.flat && !golem); }
    // sappers who have gone under: only a stone on the hole reaches them
    if (!K.flat) for (const h of U.saps.live()) { const p = h.at, D = Math.hypot(p[0] - at[0], p[2] - at[2]); if (D >= K.min && D <= K.max && Math.abs(wrap(Math.atan2(p[0] - at[0], p[2] - at[2]) - yaw)) <= K.arc * rad && !this.friends(p, 2.6) && !own.some(q => Math.hypot(q[0] - p[0], q[2] - p[2]) < 1.5)) out.push({ b: null, p: [p[0], p[1] + .2, p[2]], s: 28 }); }
    return out.sort((a, b) => b.s - a.s);
  }
  /** Light bolts do nothing to timber or stone, so only people are worth ten of them, the more the better. Both sides lay the cart the same way. */
  private crowds(e: Engine, K: Kit): { b: Body | null; p: V3 }[] {
    const S = this.S, U = S.units, at = S.pos(e.b), f = rot(S.rotation(e.b), [0, 0, 1]), yaw = Math.atan2(f[0], f[2]), home = e.side === 'home', want = home ? toldCrew(U, e) : null, ramp = home ? null : this.craft.landing(), foes = this.people(home ? 'raid' : 'home').filter(u => !u.mem.hidden && u.pose !== ANIM.hide), out: { b: Body | null; p: V3; s: number }[] = [];
    for (const k of this.knots(foes)) {
      const u = U.of(k.b!)!, lv = u.b.rb.linvel(), T = dist(k.p, at) / K.speed + this.toWind(e, K), lead = vast(u) ? T : T * judged(S.rand(e.i * 101 + 7, e.shots * 8 + 6), S.rand(e.i * 101 + 7, e.shots * 8 + 7), false);
      const p: V3 = [k.p[0] + lv.x * lead, lies(u) ? heart(u) : k.p[1], k.p[2] + lv.z * lead], D = Math.hypot(p[0] - at[0], p[2] - at[2]);
      if (D < K.min || D > K.max || Math.abs(wrap(Math.atan2(p[0] - at[0], p[2] - at[2]) - yaw)) > K.arc * rad || (home && this.friends(p, .6)) || (home && u.id !== want && D > (k.n >= HOLD.many ? HOLD.near : HOLD.last))) continue;
      out.push({ b: u.b, p, s: home && u.id === want ? 100 : 10 + 1.6 * k.n + (ramp && Math.hypot(p[0] - ramp.to[0], p[2] - ramp.to[2]) < CLEAR ? 6 : 0) - (vast(u) ? 12 : 0) - (u.type === 'villager' ? 4 : 0) - D * .08 });
    }
    return out.sort((a, b) => b.s - a.s);
  }
  private friends(p: V3, r: number) { return this.people('home').some(u => { const q = this.S.units.at(u); return Math.hypot(q[0] - p[0], q[2] - p[2]) < r && Math.abs(q[1] - p[1]) < 2.5; }); }

  // ---- loosing ----
  private loose(e: Engine, K: Kit, k: Pick) {
    const S = this.S, { to, way } = k;
    if (e.type === 'volley') { if (e.side === 'home' && !spendShot(S, 'bolts', e.id)) { e.next = S.tick + 20; return; } e.burst = { n: 0, to, marks: k.marks!, next: S.tick }; return this.ripple(e, K); }
    if (e.side === 'home' && !spendShot(S,K.flat?'heavy':'stones',e.id)) { e.next = S.tick + 20; return; }
    // Held or abandoned shots teach nothing. Range in on the committed point.
    const shift = e.near ? dist(e.near, to) : Infinity;
    e.ranged = shift < 1.6 ? e.ranged + 1 : shift < 4 ? Math.max(0, e.ranged - 1) : 0;
    e.near = to; if (e.side === 'raid') this.craft.thrown(e, to);
    e.last = k.who;
    const target = k.who ? S.body(k.who) : undefined;
    e.mark = target ? { p: S.pos(target), wear: target.wear, shots: e.shots } : null;
    const r = (k: number) => S.rand(e.i * 101 + 7, e.shots * 16 + k), off = (k: number) => r(k) + r(k + 1) - 1, at = S.pos(e.b), who = target?.kind === 'unit' ? S.units.of(target) : undefined;
    // a new mark has to be judged by eye, the more so the further it is from the last one
    const fresh = Math.min(1, shift / 5); if (fresh > 0.1) { e.trim.far = clamp(e.trim.far * (1 + off(0) * K.eye * fresh), 0.7, 1.4); e.trim.side += off(2) * 0.02 * fresh; }
    const w = this.wind(), T0 = way.T, d: V3 = [to[0] - way.from[0] - w[0] * T0 * T0 * 0.3, to[1] - way.from[1], to[2] - way.from[2] - w[2] * T0 * T0 * 0.3]; // every crew allows for some of the wind
    const c = Math.cos(e.trim.side), s = Math.sin(e.trim.side), k0 = K.flat ? 1 : e.trim.far, goal: V3 = [way.from[0] + (d[0] * c + d[2] * s) * k0, to[1], way.from[2] + (d[2] * c - d[0] * s) * k0];
    const set = this.lay(e, K, goal) ?? way, m0 = e.spec?.mass && !K.flat ? e.spec.mass : e.side === 'raid' && e.type === 'catapult' && who ? LIGHT : K.mass, mass = m0 * (1 + off(8) * (K.flat ? VARY.bolt : e.type === 'trebuchet' ? VARY.boulder : VARY.stone)), rope = off(10) * VARY.rope, yaw = off(12) * VARY.play, nod = off(14) * VARY.play;
    if (e.type === 'trebuchet') {
      const load = set.load!, now = cast(S.R, S.T.gravity, load, mass, KEEP, hookFor(load) + nod * 2), h = Math.hypot(goal[0] - at[0], goal[2] - at[2]) || 1, sy = Math.sin(yaw), cy = Math.cos(yaw), fx = (goal[0] - at[0]) / h, fz = (goal[2] - at[2]) / h, f: V3 = [fx * cy + fz * sy, 0, fz * cy - fx * sy];
      e.swinging = { at: S.tick + now.n, from: [f[0] * now.at[0], now.at[1] - e.b.dims[1] / 2, f[2] * now.at[0]], vel: [f[0] * now.v[0], now.v[1], f[2] * now.v[0]], mass, to, T: set.T, who: k.who };
      S.aim({ tick: S.tick, id: e.id, fireAt: S.tick + now.n, from: way.from, target: to, flight: set.T, side: e.side, cast: now.rows }); return;
    }
    // the same pull on a heavier stone makes it slower
    const pace = Math.sqrt((m0 * (1 + ARM)) / (mass + m0 * ARM)) * (1 + rope - VARY.rain * S.weather.rain), v0 = mul(set.vel, pace), h = Math.hypot(v0[0], v0[2]) || 1, up = Math.atan2(v0[1], h) + nod, L = len(v0), dir = Math.atan2(v0[0], v0[2]) + yaw;
    this.away(e, K, sub(set.from, at), [Math.sin(dir) * Math.cos(up) * L, Math.sin(up) * L, Math.cos(dir) * Math.cos(up) * L], mass, to, set.T, k.who);
  }
  /** Lets go. `from` and `vel` are for an engine on level ground: a frame that leans or rocks takes the shot with it. */
  private away(e: Engine, K: Kit, from: V3, vel: V3, mass: number, to: V3, T: number, who: string | null) {
    const S = this.S, lean = qo(along(rot(S.rotation(e.b), [0, 1, 0]))), q: Q4 = [lean.x, lean.y, lean.z, lean.w], o = rot(q, from), av = arr(e.b.rb.angvel()), lv = arr(e.b.rb.linvel()), sway: V3 = [lv[0] + av[1] * o[2] - av[2] * o[1], lv[1] + av[2] * o[0] - av[0] * o[2], lv[2] + av[0] * o[1] - av[1] * o[0]];
    const start = add(S.pos(e.b), o), go = add(rot(q, vel), sway); this.release(e, K, start, go, e.spec?.hot ? TAR * 3 : mass, to, T, true, who); e.work = 0; e.b.aux = 0;
    // what whoever watches it will make of it: where it passes the height of the mark, whatever it runs into before
    const g = S.T.gravity, drop = go[1] ** 2 - 2 * g * (to[1] - start[1]), t = drop > 0 ? (go[1] + Math.sqrt(drop)) / g : 0, w = this.wind(), at = S.pos(e.b), x = start[0] + go[0] * t + (w[0] * t * t) / 2 - at[0], z = start[2] + go[2] * t + (w[2] * t * t) / 2 - at[2], D = Math.hypot(to[0] - at[0], to[2] - at[2]);
    const mine = this.air.findLast(f => f.b.id === this.latest)!;
    if (t && !K.flat) mine.saw = { far: Math.hypot(x, z) / D, side: wrap(Math.atan2(x, z) - Math.atan2(to[0] - at[0], to[2] - at[2])) };
    else if (K.flat) mine.saw = { far: 1, side: wrap(Math.atan2(go[0], go[2]) - Math.atan2(to[0] - at[0], to[2] - at[2])) };
  }
  /** The arm is coming over. */
  private follow(e: Engine, K: Kit) { const s = e.swinging!; if (this.S.tick < s.at) return; e.swinging = null; this.away(e, K, s.from, s.vel, s.mass, s.to, s.T, s.who); }
  /** A stone has come down. If anybody saw it, the crew winds a little more or less next time. */
  private correct(f: Flying) { const S = this.S, e = this.E.find(f.by), s = f.saw, p = add(S.pos(f.b), [0, 0.4, 0]); f.saw = undefined; if (!e || !s || !S.units.list.some(u => u.side === e.side && able(u) && S.shots.sees(S.units.eye(u), p, [f.b.id]))) return; e.trim.far = clamp(e.trim.far / clamp(s.far, 0.6, 1.6) ** 0.7, 0.7, 1.4); e.trim.side = clamp(e.trim.side - s.side * 0.7, -0.1, 0.1); }
  /** The lever runs along the triggers, so the ten crossbows go off one after another within half a second. */
  private ripple(e: Engine, K: Kit) {
    const S = this.S, B = e.burst!; if (S.tick < B.next) return; const p = S.pos(e.b), q = S.rotation(e.b), f = rot(q, [0, 0, 1]), yaw = Math.atan2(f[0], f[2]), turn = wrap(Math.atan2(B.to[0] - p[0], B.to[2] - p[2]) - yaw), far = Math.hypot(B.to[0] - p[0], B.to[2] - p[2]), up = clamp(Math.atan2(B.to[1] - p[1] - 1 + 4.9 * (far / K.speed) ** 2, far), -.6, .6);
    if (!B.n) { e.shots++; S.emit(e.side === 'home' ? 'fired' : 'impact', e.id, `${label(e.id)} loosed a volley`, p, { power: FAN.bows }); e.kick = { n: 8, j: [-f[0] * 20, 0, -f[2] * 20] }; }
    if (B.n === 4) this.halt(e, B.to);
    if (!B.n || e.side === 'raid' || spendShot(S, 'bolts', e.id)) {
      const from = add(p, rot(q, bowAt(order[B.n], turn, up))), r = (k: number) => S.rand(e.i * 101 + 7, e.shots * 64 + B.n * 5 + k), at = B.marks[B.n], D = dist(from, at), wide = FAN.near + FAN.far * D, side = (a: number) => (r(a) + r(a + 1) - 1) * wide;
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
    const S = this.S, bolt = !!K.flat, home = e.side === 'home', L = len(vel);
    e.shots++;
    const b = bolt ? S.make(`bolt-${++this.bolts}`, e.id, 'bolt', [0.05, 1.3, 0.05], from, along(vel), false, { mass, side: e.side }) : S.boulder(from, vel, mass, e.side, e.id); if (bolt) b.rb.setLinvel(v(vel), true);
    this.latest = b.id; this.track(b, e.id, this.wind()); if (lane) this.coming.push({ id: e.id, side: e.side, from, to, r: K.r, flat: bolt, eta: S.tick + Math.round(T * HZ) });
    S.emit(home ? 'fired' : 'impact', e.id, `${label(e.id)} loosed a ${bolt ? 'bolt' : e.spec?.hot ? 'load of burning debris' : `${Math.round(mass)} kg stone`}${home ? who ? ` at ${label(who)}` : ' at the hole' : ''}`, from, { other: b.id, power: mass });
    if (e.spec?.hot) this.litter(e, b, from, vel);
    const j = KICK[e.type]; if (home && j) { const n = 8, h = Math.hypot(vel[0], vel[2]) || L; e.kick = { n, j: [(-vel[0] / h) * (j / n), 0, (-vel[2] / h) * (j / n)] }; }
  }

  /** Burning wood and balls of tar instead of one stone. It comes apart in the air. */
  private litter(e: Engine, ball: Body, from: V3, vel: V3) {
    const S = this.S; ball.aux = 1; this.air[this.air.length - 1].hot = true;
    for (let i = 0; i < 5; i++) {
      const r = (k: number) => S.rand(e.i * 101 + 7, e.shots * 64 + i * 5 + k) - 0.5, at = add(from, [r(0) * 0.7, r(1) * 0.7, r(2) * 0.7]), go = add(vel, [r(3) * 2.6, r(4) * 2, r(0) * 2.6]); let b: Body;
      if (i % 2) { b = S.boulder(at, go, TAR, e.side, e.id); b.aux = 1; }
      else { b = S.make(`ember-${++this.bolts}`, e.id, 'log', [0.1, 1 + r(2) * 0.5, 0.1], at, [0.7071, 0, 0, 0.7071], false, { cut: [true, true], type: 'post', wear: 0.2 }); b.shifted = true; b.fire = 0.75; b.rb.setLinvel(v(go), true); b.rb.setAngvel({ x: r(1) * 14, y: r(3) * 6, z: r(4) * 14 }, true); }
      this.track(b, e.id, this.wind()); this.air[this.air.length - 1].hot = true;
    }
  }

  // ---- in the air ----
  track(b: Body, by: string, acc: V3) { b.rb.setLinearDamping(0); this.air.push({ b, by, acc, vel: arr(b.rb.linvel()), people: 0, hit: 0 }); }
  /** What is in the air and has not struck anything yet. */
  flying(): readonly { b: Body; by: string }[] { return this.air.filter(f => !f.hit && !f.b.gone); }
  /** Something has stopped it on its way: it does not strike anything any more. */
  drop(b: Body) { this.air = this.air.filter(f => f.b !== b); }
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
      const b = f.b; if (b.gone) { done.add(f); continue; } if (f.hit) {
        const pin = f.embedded;
        if (S.tick - f.hit > 360 || pin?.target.gone) {
          done.add(f);
          if (b.kind === 'bolt' || this.rock(f)) S.later(() => S.remove(b));
        } else if (pin) {
          const q = S.rotation(pin.target);
          b.rb.setTranslation(v(add(S.pos(pin.target), rot(q, pin.local))), false);
          b.rb.setRotation(qo(qmul(q, pin.rotation)), false);
        }
        continue;
      }
      const y = b.rb.translation().y; if (y < -3 || (y < -0.4 && (S.s.moats ?? []).some(m => inRect(m, b.rb.translation().x, b.rb.translation().z)))) { f.hit = S.tick; continue; }
      const bolt = b.kind === 'bolt', from = bolt ? `a bolt from ${label(f.by)}` : this.mage(f) ? `a rock from ${label(f.by)}` : 'a rock from above';
      if (bolt && f.people) this.onward(f, from); // already through someone: on through whoever else stands in line
      const c = b.fresh; if (!c || c.J < 20) continue; this.correct(f); const o = S.body(c.by); if (f.hot) { S.fire.spark(c.at, o && isWooden(o) && !o.frame ? o : null, f.by); /* the wet hides on the bell frame hold off sparks */ if (b.kind === 'log') { f.hit = S.tick; b.rb.setLinearDamping(0.6); continue; } }
      if (o?.kind === 'unit') {
        const u = S.units.of(o); if (!u || (!bolt && (b.mass ?? b.rb.mass()) > 30)) { if (this.shatter(f)) { f.hit = S.tick; b.rb.setLinearDamping(0.02); } continue; }
        if (bolt) { this.pierce(f, u, from); b.col.setCollisionGroups(0xfffffffc); continue; } // from here on people are found by hand, below
        const big = u.mass > 160 && this.rock(f); /* a rock like a head bruises a troll and does not bowl it over */ S.units.hurt(u, big ? 1 : 2, f.by, `Hit by ${from}`, 'blow', undefined, f.vel, false, len(f.vel) * b.rb.mass()); if (u.hp > 0 && !big) S.units.topple(u, `Knocked down by ${from}`, f.by); f.hit = S.tick; continue;
      }
      if (!bolt && !this.shatter(f)) continue; f.hit = S.tick; b.rb.setLinearDamping(0.02); if (!bolt || !o || o.kind === 'engine') continue;
      const d = mul(f.vel, 1 / (len(f.vel) || 1)), why = `Split by ${from}`;
      if (isRigid(o)) S.damage(o, 0.12 / S.T.woodStrength, f.by, 'Struck', c.at);
      else if (o.kind === 'log' && !o.frame && !o.gone) {
        const inv = qinv(S.rotation(o)), local = rot(inv, sub(c.at, S.pos(o))), dir = rot(inv, d);
        const normal = Math.abs(local[1]) >= o.dims[1] / 2 - .02 ? Math.abs(dir[1])
          : Math.abs(local[0] * dir[0] + local[2] * dir[2]) / (Math.hypot(local[0], local[2]) || 1);
        const wear = boltWear(o, b.rb.mass(), len(f.vel), Math.min(1, normal), S.T.woodStrength);
        if (!S.damage(o, wear, f.by, 'Pierced', c.at)) {
          // Keep the shaft in the moving timber without a second collision
          // or a joint which could hold the target up when it topples.
          const depth = Math.min(.32, o.dims[0] * 1.5, .04 + .35 * wear);
          const centre = add(c.at, mul(d, depth - b.dims[1] / 2));
          f.embedded = { target: o, local: rot(inv, sub(centre, S.pos(o))), rotation: qmul(inv, along(d)) };
          b.col.setCollisionGroups(0);
          b.rb.setBodyType(S.R.RigidBodyType.KinematicPositionBased, true);
          b.rb.setTranslation(v(centre), true);
          b.rb.setRotation(qo(along(d)), true);
          S.emit('chip', o.id, `A bolt lodged in ${label(o.id)}`, c.at, { other: f.by, power: c.J });
        }
      }
      else if (o.kind === 'board' && !o.frame && section(o) > 1) S.damage(o, boltWear(o, b.rb.mass(), len(f.vel), 1, S.T.woodStrength), f.by, 'Pierced', c.at); // no bolt goes through a great block at once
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
  private mage(f: Flying) { const u = this.S.units.find(f.by); return u && isMage(u) ? u : null; }
  /** One of those a mage breaks out of the ground. They do not last. */
  private rock(f: Flying) { return f.b.kind === 'boulder' && f.b.rb.mass() <= ROCK.mass + .5 && !!this.mage(f); }
  /** A thrown stone bursts where it strikes: chips fly and cut whoever stands near, the further the harder it came down. False when it only brushed something and is still on its way. */
  private shatter(f: Flying): boolean {
    const S = this.S, e = this.E.find(f.by) ?? this.mage(f); if (!e || (e.type !== 'catapult' && e.type !== 'trebuchet' && e.type !== 'mangonel' && !isMage(e)) || f.people || f.hot) return true;
    if (this.rock(f)) { if (len(f.vel) > 7) { f.people = 1; S.emit('shatter', f.b.id, `A rock from ${label(e.id)} burst`, S.pos(f.b), { other: e.id }); S.later(() => S.remove(f.b)); } return true; }
    const p = S.pos(f.b), out = len(arr(f.b.rb.linvel())), blow = (f.b.rb.mass() * Math.max(0, len(f.vel) ** 2 - out ** 2)) / 2; if (blow < 400) return len(f.vel) < 6; f.people = 1; /* once */ const light = e.side === 'raid' && 'last' in e && e.type === 'catapult' && !!e.last && S.body(e.last)?.kind === 'unit'; const r = REACH * Math.cbrt(blow / 5000), /* what mages throw is aimed at people, and two together put twice as much into it */ more = isMage(e) ? Math.min(4, Math.floor(blow / 9000)) : 0; S.emit('shatter', f.b.id, `A stone from ${label(e.id)} burst`, p, { other: e.id });
    for (const u of S.units.list) {
      if (u.b.gone || u.state === 'down' || (u.side === 'raid' && u.mem.hidden) || burrowed(u)) continue; const q = S.units.at(u), d = Math.hypot(q[0] - p[0], q[2] - p[2]); if (d > r || Math.abs(q[1] - p[1]) > 1.6) continue;
      S.units.hurt(u, d < r / 2 && !light ? 2 + more : 1 + (more >> 1), e.id, `Cut by stone chips from ${label(e.id)}`, 'blow', undefined, [q[0] - p[0], 0, q[2] - p[2]]); if (u.hp > 0 && d < r / 2) S.units.topple(u, 'Knocked down by flying stone', e.id);
    }
    return true;
  }
}
