// Arrows. They fly on an analytic path (p = from + vel t + acc t²/2) so a replay needs only the launch.
import { LIFE, obscured, type Cloud } from './smoke.ts';
import type { V3 } from './model.ts';
import { HOLD } from './volley.ts';
import { add, len, mul, sub, v } from './math.ts';
import { ANIM, ARROW, HZ, type Shot } from './tune.ts';
import { isWooden, type Simulation } from './sim.ts';
import { board, through, SHIELDS } from './shields.ts';
import { WINDS } from './spanning.ts';
import { CROUCH } from './cover.ts';
import { able, type Person } from './units.ts';

export { ARROW };
/** Nobody can tell just how fast somebody goes. A shooter allows for their true pace times this, guessed anew for every shot from two numbers between 0 and 1.
 * An arrow or a bolt is right on average, and out by up to half either way: whoever stands still or comes straight on is as easy to hit as ever, and the faster they
 * cross and the longer the shot is in the air, the wider it goes. The crew of a stone thrower guesses short, so a stone comes down behind a lone walker, or among
 * those who follow. */
export const judged = (a: number, b: number, stone = false) => (stone ? (a + b) / 2 : 1 + (a + b - 1) / 2);
export const at = (s: Shot, t: number): V3 => [s.from[0] + s.vel[0] * t + (s.acc[0] * t * t) / 2, s.from[1] + s.vel[1] * t + (s.acc[1] * t * t) / 2, s.from[2] + s.vel[2] * t + (s.acc[2] * t * t) / 2];

export class Shots {
  private live: Shot[] = []; private n = 0; private sim: Simulation;
  clouds: Cloud[] = [];
  shrouded(a: V3, b: V3) { return obscured(this.clouds, this.sim.tick, a, b); }
  visible(a: V3, b: V3, ignore: string[] = []) {
    return !this.shrouded(a, b) && this.sees(a, b, ignore);
  }
  constructor(sim: Simulation) { this.sim = sim; }
  private acc(): V3 { const w = this.sim.weather.wind; return [w[0] * ARROW.wind, -this.sim.T.gravity, w[1] * ARROW.wind]; }
  /** Launch velocity to hit `to` at arrow speed, or null when it is out of range. `lob` takes the high arc. */
  solve(from: V3, to: V3, speed = ARROW.speed, lob = false): V3 | null {
    const d = sub(to, from), h = Math.hypot(d[0], d[2]), g = this.sim.T.gravity, s2 = speed * speed, q = s2 * s2 - g * (g * h * h + 2 * d[1] * s2);
    if (q < 0 || h < 0.1) return null; const a = Math.atan((s2 + (lob ? 1 : -1) * Math.sqrt(q)) / (g * h)), c = Math.cos(a) * speed;
    return [(d[0] / h) * c, Math.sin(a) * speed, (d[2] / h) * c];
  }
  /** Small crossbows that nobody holds: the one in a trap, and the ten on a volley cart. */
  bolted(by: string) { return this.sim.body(by)?.fitting?.gear?.kind === 'bow' || this.sim.engines.find(by)?.type === 'volley'; }
  /** Each arrow is recorded twice: at launch with end = Infinity, and again when it lands. Same id, the later one wins. */
  /** People an arrow has already passed over, crouched behind a shield. */
  private over = new Map<Shot, Set<string>>();
  /** How many people a bolt from a volley cart has gone through. */
  private gone = new Map<Shot, number>();
  loose(by: string, side: 'raid' | 'home', from: V3, vel: V3, fire = false, plunge = false) { const s: Shot = { id: ++this.n, by, side, born: this.sim.tick, end: Infinity, from, vel, acc: this.acc(), fire, hit: null, ...(plunge && { plunge: true as const }) }; this.live.push(s); this.sim.shot({ ...s }); }
  /** A hook on its line, or a knife: thrown by hand, in the air for just so long. A hook always gets where it was meant to go. */
  toss(by: string, side: 'raid' | 'home', from: V3, to: V3, T: number, what: 'hook' | 'knife') {
    const g = this.sim.T.gravity, s: Shot = { id: ++this.n, by, side, born: this.sim.tick, end: Infinity, from, vel: [(to[0] - from[0]) / T, (to[1] - from[1]) / T + g * T / 2, (to[2] - from[2]) / T], acc: [0, -g, 0], fire: false, hit: null, what };
    if (what === 'hook') s.end = s.born + Math.round(T * HZ); else this.live.push(s); this.sim.shot({ ...s });
  }
  /** True when nothing solid stands between two points. Ids in `ignore` do not count. */
  sees(a: V3, b: V3, ignore: string[] = []): boolean {
    const d = sub(b, a), L = len(d); if (L < 0.05) return true; const S = this.sim;
    return !S.w.castRay(new S.R.Ray(v(a), v(mul(d, 1 / L))), L - 0.05, true, undefined, undefined, undefined, undefined, c => { const t = S.bodyOf(c); return !(t && (t.kind === 'unit' || t.kind === 'ladder' || t.kind === 'trap' || t.kind === 'bolt' || ignore.includes(t.id))); });
  }
  /** Crews keep the shield on their back between turns of the crank. The first shield of the other side this step of the flight meets before `before` (0 to 1), if any. Crossbow bolts go through shields. */
  private shield(s: Shot, p: V3, d: V3, L: number, before: number): { u: Person; t: number } | null {
    const S = this.sim, U = S.units; if (U.find(s.by)?.type === 'crossbow'||this.bolted(s.by)) return null; let best: { u: Person; t: number } | null = null;
    const mx = p[0] + d[0] / 2, mz = p[2] + d[2] / 2;
    for (const u of U.list) {
      if (u.side === s.side || !SHIELDS[u.type] || !able(u)) continue; const q = U.at(u); if (Math.hypot(q[0] - mx, q[2] - mz) > L / 2 + 1.5) continue;
      const b = board(u.type, u.engine ? ANIM.crank : u.pose, q[0], U.feet(u), q[2], u.yaw, u.poseT, Math.hypot(u.vx, u.vz) > 0.6), t = b && through(p, d, b); if (t !== null && t !== undefined && t < (best?.t ?? before)) best = { u, t };
    }
    return best;
  }
  /** Everyone with a shield near where an arrow is aimed or came down now knows where it came from (units.cover). */
  alert(side: 'raid' | 'home', from: V3, p: V3) { for (const u of this.sim.units.list) if (u.side !== side && SHIELDS[u.type] && Math.hypot(u.x - p[0], u.z - p[2]) < 3) { u.mem.sx = from[0]; u.mem.sy = from[1]; u.mem.sz = from[2]; u.mem.st = this.sim.tick; } }
  /** A new recording needs the arrows that are still in the air. */
  again() { for (const s of this.live) this.sim.shot({ ...s }); }
  step() {
    if (this.clouds.length && this.sim.tick - this.clouds[0].start >= LIFE * HZ)
      this.clouds = this.clouds.filter(c => this.sim.tick - c.start < LIFE * HZ);
    const S = this.sim;
    for (const s of this.live) {
      const own = S.units.find(s.by)?.mem.ride; // the tower they shoot from
      const t = (S.tick - s.born) / HZ, p0 = at(s, Math.max(0, t - 1 / HZ)), p1 = at(s, t), d = sub(p1, p0), L = len(d);
      const h = S.w.castRay(new S.R.Ray(v(p0), v(mul(d, 1 / L))), L, true, undefined, undefined, undefined, undefined, c => { const b = S.bodyOf(c); return !(b && (b.id === s.by || b.id === own || b.kind === 'trap' || b.kind === 'ladder' || this.over.get(s)?.has(b.id) || (b.kind === 'unit' && b.side === s.side))); });
      const low = h && S.bodyOf(h.collider)?.kind === 'unit' ? S.units.of(S.bodyOf(h.collider)!) : undefined;
      if (low && (low.mem.low && p0[1] + d[1] * (h!.timeOfImpact / L) > S.units.feet(low) + CROUCH || SHIELDS[low.type] && (low.pose === ANIM.shield || low.pose === ANIM.cower || low.type === 'crossbow' && low.pose === WINDS) && p0[1] + d[1] * (h!.timeOfImpact / L) > S.units.feet(low) + (low.type === 'crossbow' ? 1.4 /* on his knee */ : 1.6) * (low.hh + low.r))) { (this.over.get(s) ?? this.over.set(s, new Set()).get(s)!).add(low.b.id); continue; } // over a crouched head
      const sh = this.shield(s, p0, d, L, h ? h.timeOfImpact / L : 1);
      if (sh) { s.end = S.tick; s.hit = sh.u.b.id; S.shot(s); this.alert(s.side, s.from, add(p0, mul(d, sh.t))); S.later(() => S.units.blocked(sh.u, s.by, d, s.what === 'knife' ? 'cut' : 'arrow')); continue; }
      if (s.side === 'home' && !s.plunge) S.units.whizz(p1, 1, S.s.posts ? 0.02 : 0.05, `arrow-${s.id}`, h ? S.bodyOf(h.collider)?.id : undefined);
      if (!h && t < (s.plunge ? 10 : ARROW.life) && p1[1] > -2) continue;
      const on = h ? S.bodyOf(h.collider) : undefined;
      if (on?.kind === 'unit' && S.engines.find(s.by)?.type === 'volley') { // it goes on through the first of them
        const seen = this.over.get(s) ?? this.over.set(s, new Set()).get(s)!, n = this.gone.get(s) ?? 0; if (n < HOLD.through) { seen.add(on.id); this.gone.set(s, n + 1); const at = add(p0, mul(d, h!.timeOfImpact / L)); S.later(() => S.units.arrow(on, d, s.by, 'Hit by an arrow', at)); continue; }
      }
      s.end = S.tick; const p = h ? add(p0, mul(d, h.timeOfImpact / L)) : p1, b = h ? S.bodyOf(h.collider) : undefined; s.hit = b?.id ?? null; S.shot(s); this.alert(s.side, s.from, p);
      if (s.plunge && s.side === 'home' && d[1] < 0 && (!b || b.kind === 'unit')) {
        // One near miss per shaft, including when many arrive in the same tick.
        S.units.whizz(p, 1.8, .18, 'arrow-' + s.id, b?.id);
        for (const horse of S.units.list) {
          if (horse.type !== 'bayHorse' || horse.side !== 'raid' || !able(horse) || !horse.mem.rider ||
              Math.abs(horse.y - p[1]) > 2 || Math.hypot(horse.x - p[0], horse.z - p[2]) > 2.4) continue;
          if (S.tick >= Number(horse.mem.shyUntil ?? 0) && S.rand(s.id, horse.i + 819) < .4) {
            horse.mem.shyUntil = S.tick + HZ;
            horse.mem.shyX = p[0]; horse.mem.shyZ = p[2];
          }
        }
      }
      if (b?.kind === 'unit') { const how = s.what ? 'Hit by a throwing knife' : s.fire ? 'Hit by a fire arrow' : 'Hit by an arrow'; S.later(() => S.units.arrow(b, d, s.by, how, p, s.plunge)); }
      else if (s.fire) S.fire.spark(p, b && isWooden(b) ? b : null, s.by);
    }
    this.live = this.live.filter(s => s.end === Infinity || (this.over.delete(s), this.gone.delete(s), false));
  }
}
