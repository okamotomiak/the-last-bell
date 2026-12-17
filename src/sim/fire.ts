// Flames: catching, spreading, burning through, and being put out.
import { label, type V3 } from './model.ts';
import { clamp, rot, sub } from './math.ts';
import { isWooden, type Body, type Simulation } from './sim.ts';
import { HZ } from './tune.ts';

const reach = (b: Body) => Math.hypot(...b.dims) / 2 + (b.kind === 'log' ? b.dims[0] : 0);

/** Seconds of full flame something stands. */
const span = (b: Body) => (b.kind === 'building' ? 62 : 26);
export class Fire {
  sim: Simulation;
  private hurtAt = new Map<Body, number>();
  private engineHeat = new Map<Body, number>();
  private spent = new Set<string>();

  constructor(sim: Simulation) { this.sim = sim; }

  step() {
    const S = this.sim, rain = S.weather.rain, rate = S.T.fireRate;
    const growth = (0.17 * rate * (1 - 0.85 * rain) - 0.13 * rain) / HZ;
    for (const b of S.bodies) {
      if (!b.fire || b.gone || !isWooden(b)) continue;
      b.fire = Math.min(1, b.fire + growth);
      if (b.fire < 0.05) { this.douse(b, 1, 'rain'); continue; }
      const phase = S.tick + b.slot;
      if (b.fire > 0.4 && phase % 6 === 0) this.nearby(b, b.fire > 0.5 && phase % (HZ / 2) === 0);
      // The five-second rise from 0.15 to full flame costs about two seconds of heat.
      const heat = b.fire * rate / HZ;
      if (b.kind === 'engine') {
        const total = (this.engineHeat.get(b) ?? 0) + heat;
        this.engineHeat.set(b, total);
        if (phase % (HZ / 2) === 0) {
          this.engineHeat.delete(b);
          S.later(() => {
            const e = S.engines.find(b.id);
            if (!e?.alive || b.gone) return;
            const p = S.pos(b);
            if (S.engines.damage(e, e.maxHp * total / 23, 'fire', 'Burnt')) this.burnt(b, p);
          });
        }
      } else if (b.kind === 'ladder') {
        b.wear = Math.min(1, b.wear + heat / 26);
        if (b.wear === 1) S.later(() => {
          if (b.gone) return;
          this.burnt(b, S.pos(b));
          const ladders = S.units.ladders;
          if ('burn' in ladders && typeof ladders.burn === 'function') ladders.burn(b);
        });
      } else if (b.wear + heat / span(b) < 1) S.damage(b, heat / span(b), 'fire', 'Burnt');
      else S.later(() => {
        if (b.gone) return;
        const p = S.pos(b);
        b.fire = 0; // A split normally passes the parent's fire to both halves.
        if (S.damage(b, heat / span(b), 'fire', 'Burnt', this.foot(b))) { this.burnt(b, p); this.topple(b); }
      });
    }
  }

  /** Standing timber burns through at the bottom, so all of it comes down. */
  private foot(b: Body): V3 | undefined {
    const end = rot(this.sim.rotation(b), [0, b.dims[1] / 2, 0]);
    return b.kind === 'log' && Math.abs(end[1]) > b.dims[1] * 0.4 ? sub(this.sim.pos(b), end[1] > 0 ? end : [-end[0], -end[1], -end[2]]) : undefined;
  }

  /** The part above the burn goes over downwind instead of balancing on its stump. */
  private topple(b: Body) {
    const S = this.sim, top = S.bodies.filter(k => k.parent === b.id && !k.gone && k.kind === 'log' && k.dims[1] > b.dims[1] / 2)[0];
    if (!top || !this.foot(top)) return;
    const [wx, wz] = S.weather.wind, x = wx * 0.1 + S.rand(S.tick, b.slot) - 0.5, z = wz * 0.1 + S.rand(S.tick, b.slot + 1) - 0.5, k = 1.8 / (Math.hypot(x, z) || 1);
    top.rb.setAngvel({ x: z * k, y: 0, z: -x * k }, true);
  }

  private burnt(b: Body, p: V3) {
    b.fire = 0;
    this.spent.add(b.id);
    this.sim.realm?.mark(p, 'ash');
    this.sim.emit('burnt', b.id, `${label(b.id)} burnt through`, p, { other: 'fire' });
  }

  private nearby(b: Body, spread: boolean) {
    const S = this.sim, r = reach(b) + 0.55, near: Body[] = [];
    if (!spread && !S.units.list.length) return;
    S.w.collidersWithAabbIntersectingAabb(b.rb.translation(), { x: r, y: r, z: r }, c => {
      const o = S.bodyOf(c);
      if (o && (o.kind === 'unit' || (spread && !o.fire && isWooden(o)))) near.push(o);
      return true;
    });
    for (const o of near) {
      if (o.kind === 'unit') {
        const u = S.units.of(o);
        if (!u || u.state === 'down' || S.tick < (this.hurtAt.get(o) ?? 0) || !b.col.contactCollider(o.col, 0.45)) continue;
        this.hurtAt.set(o, S.tick + 2 * HZ);
        S.units.hurt(u, 1, b.id, `Too close to burning ${label(b.id)}`, 'burn');
      } else {
        if (!b.col.contactCollider(o.col, 0.55)) continue;
        const [x, y, z] = sub(S.pos(o), S.pos(b)), [wx, wz] = S.weather.wind;
        const bias = clamp(1 + (0.65 * y + 0.12 * (wx * x + wz * z)) / (Math.hypot(x, y, z) || 1), 0.15, 2.5);
        const chance = 4 * (b.fire - 0.5) ** 3 * bias * (1 - 0.85 * S.weather.rain);
        if (S.rand(S.tick + b.slot * 7919, o.slot) < chance) this.ignite(o, b.id);
      }
    }
  }

  /** A fire arrow landed at p, on body b if it hit wood. */
  spark(p: V3, b: Body | null, by: string) {
    const S = this.sim;
    if (S.traps.torch(p, by) || !b) return;
    if (S.rand(S.tick, b.slot) < 0.75 * (1 - 0.85 * S.weather.rain)) this.ignite(b, by);
  }

  ignite(b: Body, by: string) {
    if (b.gone || !isWooden(b) || b.fire || b.wear >= 1 || (b.parent && this.spent.has(b.parent))) return;
    b.fire = 0.15;
    const S = this.sim, source = S.body(by);
    const caught = source && (isWooden(source) || source.type === 'oil');
    S.emit('ignite', b.id, `${label(b.id)} caught fire`, S.pos(b), { other: by, inferred: caught ? `Caught from ${label(by)}` : `Lit by ${label(by)}` });
  }

  /** Water or a blanket. amount 1 puts out a full blaze. */
  douse(b: Body, amount: number, by: string) {
    if (b.gone || !b.fire || amount <= 0) return;
    b.fire = Math.max(0, b.fire - amount);
    if (b.fire >= 0.05) return;
    b.fire = 0;
    if (this.sim.realm) {
      const p = this.sim.pos(b); this.sim.realm.mark(p,'ash');
      this.sim.emit('smoulder', b.id, 'Embers cooling', p);
    }
    this.sim.emit('doused', b.id, `${by === 'rain' ? 'Rain' : label(by)} put out the fire on ${label(b.id)}`, this.sim.pos(b), { other: by });
  }

  /** Places too hot to walk, for both sides. */
  spots(): { p: V3; r: number; heat: number }[] {
    const spots: { p: V3; r: number; heat: number }[] = [];
    for (const b of this.sim.bodies) {
      if (!b.fire || b.gone) continue;
      const p = this.sim.pos(b);
      let r = Math.max(b.dims[0], b.dims[2]) / 2 + 0.5;
      if (b.kind === 'log' || b.kind === 'ladder') {
        const [x, , z] = rot(this.sim.rotation(b), [0, b.dims[1] / 2, 0]);
        r = Math.hypot(x, z) + b.dims[0] + 0.65;
      }
      const near = spots.find(s => Math.hypot(p[0] - s.p[0], p[2] - s.p[2]) < 0.9 && Math.abs(p[1] - s.p[1]) < 1.5);
      if (near) {
        near.heat = Math.max(near.heat, b.fire);
        near.r = Math.max(near.r, r + Math.hypot(p[0] - near.p[0], p[2] - near.p[2]));
      } else spots.push({ p, r, heat: b.fire });
    }
    return spots;
  }
}
