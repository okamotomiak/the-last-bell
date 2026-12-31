// Flames: catching, spreading, burning through, and being put out.
import { label, type V3 } from './model.ts';
import { clamp, rot, sub } from './math.ts';
import { isPiece, isRoof, isWooden, type Body, type Simulation } from './sim.ts';
import { closeToFire } from './morale.ts';
import { ruinOf } from './ruins.ts';
import { HZ } from './tune.ts';

/** An engine is thick green timber and hides: a fire arrow takes hold one time in ten, the flames need half a minute to spread, and below HOT its crew keep working. */
export const HOT = 0.75, CATCH = 0.1;
/** Stone keeps the fire from the wood: of what would set another engine alight one time in ten takes hold here, and it grows and burns at a third of the pace. */
const STONE = 0.1, DULL = 0.3;
/** Wet hides on a roof hold off fire nearly as well. */
const HIDES = 0.15;
const SLOW = 0.18, FEED = 0.03, BEAT = 0.045; // a second of beating takes BEAT off
const reach = (b: Body) => Math.hypot(...b.dims) / 2 + (b.kind === 'log' ? b.dims[0] : 0);

/** A roof or a wall that came off a building burns out where it lies. It neither sets others alight nor keeps people away: the building does that, and losing its roof must not make its fire worse. */
const shed = (b: Body) => (ruinOf(b.wreckPart)?.cell.stage ?? 3) < 3;
/** Seconds of full flame something stands. */
const span = (b: Body) => (b.kind === 'building' ? 62 : 26);
export class Fire {
  sim: Simulation;
  private hurtAt = new Map<Body, number>();
  private engineHeat = new Map<Body, number>();
  private spent = new Set<string>();

  constructor(sim: Simulation) { this.sim = sim; }

  // Gather burning bodies during the existing fire pass, including oil.
  // Only request transforms if a fighter needs to check for nearby flames.
  private burning: Body[] = [];
  frightens(x: number, y: number, z: number) {
    for (const b of this.burning) {
      if (b.gone || b.fire <= .03) continue;
      const p = this.sim.pos(b);
      if (closeToFire([x - p[0], y - p[1], z - p[2]], this.sim.rotation(b), b.dims)) return true;
    }
    return false;
  }

  step() {
    this.burning.length = 0;
    const S = this.sim, rain = S.weather.rain, rate = S.T.fireRate;
    const growth = (0.17 * rate * (1 - 0.85 * rain) - 0.13 * rain) / HZ;
    for (const b of S.bodies) {
      if (!b.fire || b.gone) continue;
      if (b.fire > .03 && !shed(b)) this.burning.push(b);
      if (!isWooden(b)) continue;
      const engine = b.kind === 'engine', hot = engine ? HOT : 0.4;
      b.fire = Math.min(1, b.fire + (engine && growth > 0 ? growth * SLOW * (b.type === 'bastion' ? DULL : 1) : growth > 0 && isRoof(b) ? growth * DULL : growth));
      const e = engine ? S.engines.find(b.id) : undefined, by = e && S.engines.beater(e);
      if (by) b.fire -= BEAT / HZ;
      if (b.fire < 0.05) { this.douse(b, 1, by || 'rain'); continue; }
      const phase = S.tick + b.slot;
      if (!shed(b) && b.fire > hot && phase % 6 === 0) this.nearby(b, b.fire > 0.5 && phase % (HZ / 2) === 0);
      // The five-second rise from 0.15 to full flame costs about two seconds of heat.
      const heat = b.fire * rate / HZ * (b.type === 'bastion' || isRoof(b) ? DULL : 1);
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
    const [wx, wz] = S.weather.wind, p = S.pos(top); let x = wx * 0.1 + S.rand(S.tick, b.slot) - 0.5, z = wz * 0.1 + S.rand(S.tick, b.slot + 1) - 0.5;
    // in a row of posts it goes over forwards or backwards: the next post would hold it up
    const next = S.bodies.filter(o => o !== top && !o.gone && o.kind === 'log' && o.dims[1] > 1).map(o => { const q = S.pos(o); return [q[0] - p[0], q[2] - p[2], Math.hypot(q[0] - p[0], q[2] - p[2])]; }).filter(o => o[2] > 0.1 && o[2] < 0.8).sort((a, c) => a[2] - c[2])[0];
    if (next) { const nx = -next[1] / next[2], nz = next[0] / next[2], s = x * nx + z * nz < 0 ? -1 : 1; x = nx * s; z = nz * s; }
    const k = 1.8 / (Math.hypot(x, z) || 1);
    const h = top.dims[1] / 2; top.rb.setAngvel({ x: z * k, y: 0, z: -x * k }, true); top.rb.setLinvel({ x: x * k * h, y: 0, z: z * k * h }, true); // about its foot, or the neighbours' grip stops it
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
    if (b && (b.fitting?.gear?.kind === 'pitch' || b.fitting?.gear?.kind === 'powderKeg')) this.ignite(b, by, p);
    if (S.traps.torch(p, by) || !b) return;
    const dry = 1 - 0.85 * S.weather.rain, engine = b.kind === 'engine';
    if (engine && b.fire) b.fire = Math.min(1, b.fire + FEED * dry);
    else if (S.rand(S.tick, b.slot) < (engine ? CATCH : 0.75) * dry) this.ignite(b, by, p);
  }

  ignite(b: Body, by: string, at?: V3) {
    if (b.gone || !isWooden(b) || b.fire || b.wear >= 1 || (b.parent && this.spent.has(b.parent))) return;
    // Near a fire warden the castle's own wood is wetted down.
    const damp = isPiece(b) && b.type !== 'oil' ? this.sim.units.damp(this.sim.pos(b)) : 0;
    if (damp && (damp >= 1 || this.sim.rand(this.sim.tick, b.slot + 4247) < damp)) return;
    if (b.type === 'bastion' && this.sim.rand(this.sim.tick, b.slot + 4241) > STONE) return;
    if (isRoof(b) && (b.slate || this.sim.rand(this.sim.tick, b.slot + 4243) > HIDES)) return;
    b.fire = 0.15;
    const S = this.sim, source = S.body(by);
    const caught = source && (isWooden(source) || source.type === 'oil');
    S.emit('ignite', b.id, `${label(b.id)} caught fire`, at ?? S.pos(b), { other: by, inferred: caught ? `Caught from ${label(by)}` : `Lit by ${label(by)}` });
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
      if (!b.fire || b.gone || (b.kind === 'engine' && b.fire < HOT) || shed(b)) continue;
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
