// Arrows. They fly on an analytic path (p = from + vel t + acc t²/2) so a replay needs only the launch.
import type { V3 } from './model.ts';
import { add, len, mul, sub, v } from './math.ts';
import { HZ, type Shot } from './tune.ts';
import { isWooden, type Simulation } from './sim.ts';

export const ARROW = { speed: 34, wind: 0.22, life: 4 };
export const at = (s: Shot, t: number): V3 => [s.from[0] + s.vel[0] * t + (s.acc[0] * t * t) / 2, s.from[1] + s.vel[1] * t + (s.acc[1] * t * t) / 2, s.from[2] + s.vel[2] * t + (s.acc[2] * t * t) / 2];

export class Shots {
  private live: Shot[] = []; private n = 0; private sim: Simulation;
  constructor(sim: Simulation) { this.sim = sim; }
  private acc(): V3 { const w = this.sim.weather.wind; return [w[0] * ARROW.wind, -this.sim.T.gravity, w[1] * ARROW.wind]; }
  /** Launch velocity to hit `to` at arrow speed, or null when it is out of range. `lob` takes the high arc. */
  solve(from: V3, to: V3, speed = ARROW.speed, lob = false): V3 | null {
    const d = sub(to, from), h = Math.hypot(d[0], d[2]), g = this.sim.T.gravity, s2 = speed * speed, q = s2 * s2 - g * (g * h * h + 2 * d[1] * s2);
    if (q < 0 || h < 0.1) return null; const a = Math.atan((s2 + (lob ? 1 : -1) * Math.sqrt(q)) / (g * h)), c = Math.cos(a) * speed;
    return [(d[0] / h) * c, Math.sin(a) * speed, (d[2] / h) * c];
  }
  /** Each arrow is recorded twice: at launch with end = Infinity, and again when it lands. Same id, the later one wins. */
  loose(by: string, side: 'raid' | 'home', from: V3, vel: V3, fire = false) { const s: Shot = { id: ++this.n, by, side, born: this.sim.tick, end: Infinity, from, vel, acc: this.acc(), fire, hit: null }; this.live.push(s); this.sim.shot({ ...s }); }
  /** True when nothing solid stands between two points. Ids in `ignore` do not count. */
  sees(a: V3, b: V3, ignore: string[] = []): boolean {
    const d = sub(b, a), L = len(d); if (L < 0.05) return true; const S = this.sim;
    return !S.w.castRay(new S.R.Ray(v(a), v(mul(d, 1 / L))), L - 0.05, true, undefined, undefined, undefined, undefined, c => { const t = S.bodyOf(c); return !(t && (t.kind === 'unit' || t.kind === 'ladder' || t.kind === 'trap' || t.kind === 'bolt' || ignore.includes(t.id))); });
  }
  /** A new recording needs the arrows that are still in the air. */
  again() { for (const s of this.live) this.sim.shot({ ...s }); }
  step() {
    const S = this.sim;
    for (const s of this.live) {
      const t = (S.tick - s.born) / HZ, p0 = at(s, Math.max(0, t - 1 / HZ)), p1 = at(s, t), d = sub(p1, p0), L = len(d);
      const o = at(s, 0), crenel = S.s.posts && s.side === 'home'; // where defenders need posts, archers shoot out between their own shields
      const h = S.w.castRay(new S.R.Ray(v(p0), v(mul(d, 1 / L))), L, true, undefined, undefined, undefined, undefined, c => { const b = S.bodyOf(c); return !(b && (b.id === s.by || b.kind === 'trap' || b.kind === 'ladder' || (b.kind === 'unit' && b.side === s.side) || (crenel && b.kind === 'board' && b.id.startsWith('merlon') && Math.hypot(S.pos(b)[0] - o[0], S.pos(b)[2] - o[2]) < 1.2))); });
      if (s.side === 'home') S.units.whizz(p1, 1, S.s.posts ? 0.02 : 0.05, `arrow-${s.id}`, h ? S.bodyOf(h.collider)?.id : undefined);
      if (!h && t < ARROW.life && p1[1] > -2) continue;
      s.end = S.tick; const p = h ? add(p0, mul(d, h.timeOfImpact / L)) : p1, b = h ? S.bodyOf(h.collider) : undefined; s.hit = b?.id ?? null; S.shot(s);
      if (b?.kind === 'unit') { const how = s.fire ? 'Hit by a fire arrow' : 'Hit by an arrow'; S.later(() => S.units.arrow(b, d, s.by, how)); }
      else if (s.fire) S.fire.spark(p, b && isWooden(b) ? b : null, s.by);
    }
    this.live = this.live.filter(s => s.end === Infinity);
  }
}
