// Traps the defender lays before a siege.
import { SPEC, isTrap, label, pieceQ, type Piece, type Q4, type V3 } from './model.ts';
import { ZUP, add, qmul, rot, v } from './math.ts';
import { isWooden, type Body, type Simulation } from './sim.ts';
import { HZ } from './tune.ts';
import { able, type Person } from './units.ts';

interface Trap {
  b: Body; q: Q4; front: V3; ground: number; seen: boolean; until: number;
  crossed: Set<number>;
}

export class Traps {
  sim: Simulation;
  private traps = new Map<string, Trap>();
  private falling = new Map<Body, number>();
  private slip = new Map<Person, number>();
  private scorch = new Map<Person, number>();
  private previous = new Map<Person, V3>();
  private lines = 0;

  constructor(sim: Simulation) {
    this.sim = sim;
    for (const p of sim.bp.pieces) if (isTrap(p.kind)) this.lay(p);
  }
  lay(p: Piece) {
      const sim = this.sim, d = SPEC[p.kind].size, q = pieceQ(p), shape = sim.R.ColliderDesc.cuboid(d[0] / 2, d[1] / 2, d[2] / 2).setSensor(true);
      const b = sim.make(p.id, null, 'trap', d, [p.x, p.y, p.z], q, false, { type: p.kind, side: 'home', mode: 'kinematic', shape });
      if (p.kind === 'logroll') this.lines++;
      this.traps.set(p.id, { b, q, front: rot(q, [0, 0, 1]), ground: p.y - d[1] / 2, seen: false, until: 0, crossed: new Set() });
  }
  lift(id: string) { const t = this.traps.get(id); if (t?.b.type === 'logroll') this.lines--; this.traps.delete(id); }

  before() {
    if (!this.lines) return;
    for (const u of this.sim.units.list) if (u.side === 'raid' && able(u)) this.previous.set(u, this.sim.pos(u.b));
  }

  after() {
    if (!this.traps.size) return;
    const S = this.sim;
    for (const [b, y] of this.falling) {
      if (b.gone) { this.falling.delete(b); continue; }
      const p = b.rb.translation();
      if (p.y > y) continue;
      b.rb.setTranslation({ x: p.x, y, z: p.z }, true);
      b.rb.setBodyType(S.R.RigidBodyType.Fixed, true);
      this.falling.delete(b);
    }
    for (const t of this.traps.values()) if (t.b.type === 'oil' && t.until) this.burnOil(t);
    for (const u of S.units.list) {
      if (u.b.gone || u.state === 'down') continue;
      const p = S.pos(u.b), feet = p[1] - u.hh - u.r, walking = u.side === 'raid' && able(u);
      for (const t of this.traps.values()) {
        const b = t.b;
        if (b.aux === 1) continue;
        if (u.state === 'fallen' ? Math.abs(p[1] - t.ground) >= 1 : Math.abs(feet - t.ground) > 0.32) continue;
        if (b.type === 'logroll') {
          if (walking && this.tripped(t, u, p)) this.release(t, u);
          continue;
        }
        if (!this.inside(t, p)) continue;
        if (b.fire > 0) {
          if (S.tick >= (this.scorch.get(u) ?? 0)) {
            this.scorch.set(u, S.tick + 1.2 * HZ);
            S.units.hurt(u, 1, b.id, 'Caught in burning oil', 'burn');
          }
        } else if (walking || (u.side === 'raid' && b.type === 'pit' && !u.climb)) this.trigger(t, u);
        if (u.hp <= 0) break;
      }
    }
  }

  private inside(t: Trap, p: V3) {
    const { b, front: f } = t, x = p[0] - b.home[0], z = p[2] - b.home[2];
    return Math.abs(x * f[2] - z * f[0]) <= b.dims[0] / 2 && Math.abs(x * f[0] + z * f[2]) <= b.dims[2] / 2;
  }

  private trigger(t: Trap, u: Person) {
    const S = this.sim, b = t.b, rb = u.b.rb;
    let action: string;
    if (b.type === 'caltrops') {
      u.slow = 0.4;
      if (t.crossed.has(u.i)) return;
      t.crossed.add(u.i); b.aux = t.crossed.size / 10;
      action = 'pricked';
      S.units.hurt(u, 1, b.id, `Stepped on ${label(b.id)}`, 'spike', undefined, [0, 1, 0]);
    } else if (b.type === 'pit') {
      if (S.tick < t.until) return;
      t.until = S.tick + HZ / 2;
      if (t.seen) b.aux = 1;
      action = 'swallowed';
      S.units.hurt(u, 99, b.id, `Fell into ${label(b.id)}`);
      u.b.col.setCollisionGroups(0);
      rb.setLinvel({ x: 0, y: -0.5, z: 0 }, true);
      this.falling.set(u.b, rb.translation().y - 1.4);
    } else if (b.type === 'snare') {
      u.hold = 8 * HZ; b.aux = 1;
      action = 'caught';
    } else {
      if (S.tick < (this.slip.get(u) ?? 0)) return;
      const vel = rb.linvel(), speed = Math.hypot(vel.x, vel.z);
      if (speed < 0.35) return;
      this.slip.set(u, S.tick + 1.5 * HZ);
      if (S.rand(u.seed + b.slot, S.tick) >= Math.min(0.95, speed * 0.36)) return;
      action = 'tripped';
      S.units.topple(u, `Slipped on ${label(b.id)}`, b.id);
    }
    t.seen = true;
    S.emit('trap', b.id, `${label(b.id)} ${action} ${label(u.id)}`, b.home, { other: u.id });
  }

  private tripped(t: Trap, u: Person, p: V3) {
    const a = this.previous.get(u);
    if (!a) return false;
    const { b, front: f } = t, x = a[0] - b.home[0], z = a[2] - b.home[2], dx = p[0] - a[0], dz = p[2] - a[2];
    // Intersect this step with the line so even a fast shove can trip it.
    const k = (1.6 - x * f[0] - z * f[2]) / (dx * f[0] + dz * f[2]);
    return k >= 0 && k <= 1 && Math.abs((x + k * dx) * f[2] - (z + k * dz) * f[0]) <= b.dims[0] / 2;
  }

  private release(t: Trap, u: Person) {
    const S = this.sim, { b, q } = t;
    b.aux = 1; this.lines--;
    S.emit('trap', b.id, `${label(u.id)} tripped the line and released three logs`, b.home, { other: u.id });
    for (let i = 0; i < 3; i++) {
      const p = add(b.home, rot(q, [0, (i === 2 ? 0.62 : 0.225) - b.dims[1] / 2, [0.23, -0.23, 0][i]]));
      const log = S.make(b.id + 'abc'[i], b.id, 'log', [0.22, 2.3, 0.22], p, qmul(q, ZUP), false);
      log.rb.setLinvel(v(rot(q, [0, 0, 5])), true);
      log.rb.setAngvel(v(rot(q, [5 / 0.22, 0, 0])), true);
    }
  }

  private burnOil(t: Trap) {
    const S = this.sim, b = t.b;
    if (S.tick >= t.until || !b.fire) {
      t.until = 0; b.fire = 0; b.aux = 1;
      S.emit('trap', b.id, `${label(b.id)} stopped burning`, b.home);
      return;
    }
    if ((t.until - S.tick) % 6) return;
    if ((t.until - S.tick) % (HZ / 2) === 0) S.units.scare(b.home, 3.5, 0.18);
    S.w.intersectionsWithShape(b.col.translation(), b.col.rotation(), b.col.shape, c => {
      const wood = S.bodyOf(c);
      if (wood && isWooden(wood)) S.fire.ignite(wood, b.id);
      return true;
    });
  }

  /** Sprung or spotted traps raiders now steer around. cost is added to walking cost per cell. */
  known(): { x: number; z: number; r: number; cost: number }[] {
    const spots = [];
    for (const { b, seen } of this.traps.values()) {
      if (!seen || b.aux === 1) continue;
      spots.push({ x: b.home[0], z: b.home[2], r: b.dims[0] / 2 + 0.2, cost: b.fire || b.type === 'pit' ? 12 : b.type === 'oil' ? 4 : 6 });
    }
    return spots;
  }

  /** Sets light to oil at p. Returns true when there was some. */
  torch(p: V3, by: string): boolean {
    const S = this.sim;
    for (const t of this.traps.values()) {
      const b = t.b;
      if (b.type !== 'oil' || b.aux || Math.abs(p[1] - t.ground) > 0.35 || !this.inside(t, p)) continue;
      if (b.fire) return true;
      b.fire = 1; t.seen = true; t.until = S.tick + Math.round(14 * HZ * (1 - 0.65 * S.weather.rain));
      S.emit('trap', b.id, `${label(by)} set ${label(b.id)} alight`, b.home, { other: by });
      S.units.scare(b.home, 3.5, 0.5);
      return true;
    }
    return false;
  }

  /** A trap still set at the end of a wave is kept. */
  survives(id: string) {
    const t = this.traps.get(id);
    return !!t && (t.b.type === 'caltrops' ? t.b.aux < 0.5 : !t.b.aux && !t.until);
  }
}
