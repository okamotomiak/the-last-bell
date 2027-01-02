// A catch releases one existing joint. Everything above it is left to the normal solver.
import { held } from './bracing.ts';
import { lockedCastle, wirePoints, wireError, controlAt, cleanRig, inRect, label, payoutError, type Rig, type V3 } from './model.ts';
import { add, rot } from './math.ts';
import { forget } from './defenders.ts';
import type { Link, Simulation, Body } from './sim.ts';
import { able, type Person } from './units.ts';
import { ANIM, HZ, SETTLE } from './tune.ts';

type Work = { link: Link; at: V3; mason: boolean; lever: boolean; progress: number; until: number; tried: Set<Person> };
type Catch = { wire?: [V3,V3]; rig: Rig; at: V3; heat: number; yaw: number };
const anchor = (s: Simulation, l: Link) => add(s.pos(l.b), rot(s.rotation(l.b), l.pb));
export class Rigging {
  private S: Simulation;
  private catches = new Map<Link, Catch>();
  private work = new Map<Person, Work>();
  private reinforced = new Set<Link>();
  /** Somebody has reinforced it already, or braced what it holds. */
  strong(l: Link) { return this.reinforced.has(l) || held(l); }
  private falling = new Map<Body, { y: number; lift: string; lower?: true; until: number }>();
  constructor(s: Simulation) {
    this.S = s;
    for (const f of s.bp.fastenings) if (f.rig && f.kind === 'rope') this.install(f.id, f.rig);
  }
  private member(id: string) {
    const s = this.S,
      f = s.bp.fastenings.find((x) => x.id === id && x.kind === 'rope');
    if (!f || lockedCastle(s.s)) return;
    const p = s.bp.pieces.find((x) => x.id === f.a);
    const l = s.links.find((x) => x.id === id && x.kind === 'rope' && x.b.id === f.a && (x.retainer ? 'ground' : x.a?.id ?? 'ground') === f.b);
    if (!p || p.fixed || !l || s.bp.pieces.some((x) => x.id === f.b && x.fixed)) return;
    return { p, l, f };
  }
  canEdit(id: string) {
    const spot = this.member(id);
    return !!spot && !this.assigned(spot.l) && !this.strong(spot.l);
  }
  install(id: string, rig?: Rig) {
    const spot = this.member(id);
    if (!spot || this.assigned(spot.l)) return;
    const { p, l } = spot;
    if (payoutError({ ...spot.f, rig })) return;
    if (rig?.wire && wireError(p,this.S.s,rig)) return;
    if (!rig) this.catches.delete(l);
    else this.catches.set(l, { rig, wire: rig?.wire && wirePoints(p,this.S.s,rig), yaw: p.sling ? p.yaw * Math.PI / 180 : 0, at: controlAt(p, this.S.s, rig), heat: this.catches.get(l)?.heat ?? 0 });
    return spot;
  }
  configure(id: string, raw?: Rig) {
    const s = this.S;
    if (!s.realm || s.result) return;
    const rig = cleanRig(raw),
      spot = this.install(id, rig);
    if (!spot) return;
    const fresh = { ...spot.f, rig };
    s.bp.fastenings = s.bp.fastenings.map((x) => (x === spot.f ? fresh : x));
    s.built([], [fresh]);
    s.emit('order', spot.l.b.id, rig ? 'Release set' : 'Release removed', anchor(s, spot.l), {
      tie: id,
      rope: 'ready',
      previousRig: spot.f.rig ?? null,
    });
  }
  /** Whether a release cord or lever is in reach of somebody at `at`. */
  near(at: V3) {
    for (const [l, c] of this.catches)
      if (this.S.links.includes(l) && Math.hypot(c.at[0] - at[0], c.at[2] - at[2]) < 0.74) return true;
    return false;
  }
  busy(u: Person) {
    return this.work.has(u);
  }
  private assigned(l: Link) {
    for (const [u, w] of this.work) if (w.link === l) return u;
  }
  private clear(u: Person) {
    this.work.delete(u);
    u.mem.job = '';
    u.face = null;
    this.S.units.go(u, null);
    if (able(u)) {
      u.pose = ANIM.move;
      this.S.units.note(u, 'guard', 'Back on watch');
    }
  }
  private reached(u: Person, [x, y, z]: V3) {
    return Math.hypot(u.x - x, u.z - z) < 0.74 && Math.abs(this.S.units.feet(u) + 1.05 - y) < 0.69;
  }
  order(id: string, action: 'cancel' | 'cut' | 'reinforce', tried = new Set<Person>()) {
    const s = this.S,
      spot = this.member(id);
    if (!spot || s.result) return;
    const { l, p } = spot,
      current = this.assigned(l);
    if (current) {
      if (action === 'cancel') {
        this.clear(current);
        s.emit('order', l.b.id, 'Order cancelled', anchor(s, l), { tie: id, rope: 'cancelled' });
      }
      return;
    }
    const mason = action === 'reinforce';
    if (action === 'cancel' || (mason && this.strong(l))) return;
    const catchment = this.catches.get(l),
      lever = !mason && catchment?.rig.mode === 'lever';
    const remote = catchment?.rig.mode === 'cord' || lever;
    const at = mason ? anchor(s, l) : controlAt(p, s.s, remote ? catchment?.rig : undefined);
    if (mason) at[1] = Math.max(0.6, at[1]);
    const [x, y, z] = at,
      opts = { links: false, fear: 0 };
    let best = Infinity,
      chosen: Person | undefined;
    for (const u of s.units.home) {
      if (
        tried.has(u) ||
        !able(u) ||
        (u.type !== 'mason' && (mason || u.type !== 'guard')) ||
        this.busy(u) ||
        s.traps.busy(u) || s.machines.busy(u) ||
        u.engine ||
        (u.seat && !u.mem.nook) ||
        u.climb ||
        u.state === 'fight' ||
        u.state === 'dodge'
      )
        continue;
      const close = this.reached(u, at);
      if (!close && s.units.perched(u)) continue;
      const path = close ? null : s.nav.path(u.x, u.z, x, z, mason ? 0.68 : 0.42, u.size, u.seed, opts);
      if (path && (!path.ok || Math.abs(s.nav.height[path.cells.at(-1)!] + 1.05 - y) > 0.68)) continue;
      let distance = 0,
        px = u.x,
        pz = u.z;
      for (const c of path?.cells ?? []) {
        const nx = s.nav.x(c),
          nz = s.nav.z(c);
        distance += Math.hypot(nx - px, nz - pz);
        px = nx;
        pz = nz;
      }
      distance += Math.hypot(x - px, z - pz);
      if (distance < best) {
        best = distance;
        chosen = u;
      }
    }
    if (!chosen) {
      s.emit(
        'refused',
        l.b.id,
        mason ? 'No free mason can reach this joint.' : 'No free guard or mason can reach the cord.',
        at,
        { tie: id, rope: 'cancelled' },
      );
      return;
    }
    tried.add(chosen);
    const task = { link: l, mason, lever, at, progress: 0, tried, until: s.tick + Math.ceil((5 + best * 1.5) * HZ) };
    this.work.set(chosen, task);
    chosen.mem.job = 'logs';
    chosen.face = null;
    s.units.go(chosen, null);
    s.units.go(chosen, { x, z, r: mason ? 0.68 : 0.42, why: 'Going to the rope' }, opts);
    s.units.note(chosen, 'return', mason ? 'Going to reinforce the joint' : 'Going to the release');
    this.report(chosen, task);
  }
  private report(u: Person, w: Work) {
    const rope = !w.progress ? 'walking' : w.mason ? 'reinforcing' : w.lever ? 'pulling' : 'cutting';
    this.S.emit(
      'order',
      w.link.b.id,
      label(u.id) +
        ' is ' +
        (w.progress ? rope + (w.mason ? ' the joint' : w.lever ? ' the lever' : ' the rope') : 'on the way'),
      w.at,
      { tie: w.link.id, other: u.id, rope },
    );
  }
  resume() {
    for (const [u, w] of this.work) this.report(u, w);
    for (const l of this.reinforced)
      this.S.emit('repair', l.b.id, 'Joint reinforced', anchor(this.S, l), { tie: l.id, rope: 'reinforced' });
  }
  operate(u: Person) {
    const w = this.work.get(u);
    if (!w) return false;
    const s = this.S,
      l = w.link;
    if (!s.links.includes(l)) {
      this.clear(u);
      return false;
    }
    if (!this.reached(u, w.at)) {
      if (w.progress || s.tick > w.until || (u.plannedAt >= 0 && !u.ok)) {
        this.clear(u);
        this.order(l.id, w.mason ? 'reinforce' : 'cut', w.tried);
        return false;
      }
      return true;
    }
    const start = !w.progress;
    w.progress += u.grip / ((w.mason ? 2.4 : w.lever ? 0.68 : 0.85) * HZ);
    if (start) {
      s.units.go(u, null);
      this.report(u, w);
      s.units.note(u, 'work', w.mason ? 'Reinforcing the joint' : w.lever ? 'Pulling the lever' : 'Cutting the rope');
    }
    u.face = w.at;
    s.units.root(u);
    u.pose = w.mason ? ANIM.repair : ANIM.pull;
    u.poseT = Math.min(0.99, w.progress);
    if (w.progress >= 1) {
      this.clear(u);
      if (w.mason) {
        const joint = anchor(s, l);
        joint[1] = Math.max(0.6, joint[1]);
        if (!this.reached(u, joint)) {
          s.emit('refused', l.b.id, 'The joint shifted out of reach', w.at, { tie: l.id, rope: 'cancelled' });
          return false;
        }
        l.limit *= 1.5;
        this.reinforced.add(l);
        s.emit('repair', l.b.id, label(u.id) + ' reinforced the rope', w.at, { tie: l.id, other: u.id, rope: 'reinforced' });
      } else {
        forget(s, l.id);
        s.release(l, u.id, s.flex(l), label(u.id) + (w.lever ? ' pulled the lever' : ' cut the rope'), w.lever, 'manual');
      }
    }
    return true;
  }
  /** A single drawn segment can keep several separate reserves closed.
   * Endpoints live in each host's frame. Compare them in world space. */
  cutWire(id: string, why = 'Tripwire cut', by: string | null = null) {
    const link = this.S.links.find(l => l.id === id);
    const wire = link && this.catches.get(link)?.wire;
    if (!wire) return false;
    const same = (a: V3, b: V3) => Math.hypot(a[0]-b[0], a[2]-b[2]) < .0001;
    let changed = false;
    for (const [l, c] of this.catches) {
      if (!c.wire || !c.rig.payout) continue;
      const [a,b] = c.wire;
      if ((same(a,wire[0]) && same(b,wire[1])) || (same(a,wire[1]) && same(b,wire[0])))
        changed = this.S.payOut(l, by, why) || changed;
    }
    return changed;
  }
  private drop(l: Link, why: string, by: string | null = null) {
    if (this.catches.get(l)?.rig.payout) {
      this.cutWire(l.id, why, by);
      return;
    }
    forget(this.S, l.id);
    this.S.release(l, by, this.S.flex(l), why, by!==null);
  }
  released(l: Link, intact = false) {
    const u = this.assigned(l);
    if (u) this.clear(u);
    if (!intact) this.reinforced.delete(l);
    const c = this.catches.get(l);
    if (!c) return;
    this.catches.delete(l);
    if (intact) return;
    forget(this.S, l.id);
    const s = this.S,
      { lift, weight } = c.rig;
    if (!lift || !weight) return;
    const b = s.body(weight),
      g = s.body(lift);
    if (
      b &&
      !b.gone &&
      b.kind === 'stone' &&
      g &&
      !g.gone &&
      (g.kind === 'gate' || g.kind === 'bridge') &&
      !s.bp.pieces.some((p) => p.fixed && (p.id === weight || p.id === lift))
    )
      this.falling.set(b, { lift, lower: c.rig.lower, y: s.pos(b)[1], until: s.tick + 4 * HZ });
  }
  after() {
    const s = this.S;
    for (const [u, w] of this.work)
      if (!able(u) || !s.links.includes(w.link) || s.tick > w.until) {
        this.clear(u);
        this.order(w.link.id, w.mason ? 'reinforce' : 'cut', w.tried);
      }
    for (const [b, p] of this.falling) {
      if (b.gone || s.tick > p.until) this.falling.delete(b);
      else if (p.y - s.pos(b)[1] >= 0.55) {
        this.falling.delete(b);
        const g = s.body(p.lift);
        if (g && !g.gone) {
          const open = (g.kind === 'gate') !== !!p.lower;
          s.driveGate({ id: p.lift, open });
          s.emit('trap', b.id, 'The falling counterweight ' + (p.lower ? 'lowered ' : 'raised ') + label(p.lift), s.pos(b), {
            other: p.lift,
            pulleyOpen: open,
          });
        }
      }
    }
    if (s.tick < SETTLE) return;
    for (const [l, c] of this.catches) {
      if (!s.links.includes(l)) {
        this.catches.delete(l);
        continue;
      }
      const { mode, threshold } = c.rig,
        [x, y, z] = c.at;
      c.heat += Math.max(l.b.fire, l.a?.fire ?? 0) / HZ;
      if (c.heat >= 1.8) {
        // The short local catch can burn without cutting a remote shared tripwire.
        if (c.rig.payout) s.payOut(l, null, 'The release cord burned through');
        else this.drop(l, 'The release cord burned through');
        continue;
      }
      if (mode === 'weak' && s.flex(l) >= (l.limit * threshold) / 100) {
        this.drop(l, 'Breakaway rope reached ' + threshold + '% load');
        continue;
      }
      if (mode !== 'wire' && mode !== 'plate') continue;
      if (!c.wire && s.s.moats?.some((m) => inRect(m, x, z))) continue;
      const yaw = mode === 'wire' ? c.yaw : 0, cos = Math.cos(yaw), sin = Math.sin(yaw);
      let mass = 0;
      for (const u of s.units.list) {
        if (u.side !== 'raid' || !able(u) || u.climb) continue;
        if (c.wire) {
          // Measure to the finite segment, including both ends. The player
          // can draw in either direction, independent of the load's yaw.
          const [a,b] = c.wire, dx=b[0]-a[0], dz=b[2]-a[2];
          const t=Math.max(0,Math.min(1,((u.x-a[0])*dx+(u.z-a[2])*dz)/(dx*dx+dz*dz)));
          if (Math.hypot(u.x-a[0]-t*dx,u.z-a[2]-t*dz)>.23 ||
              Math.abs(s.units.feet(u)-a[1]-t*(b[1]-a[1]))>.4 ||
              s.s.moats?.some(m=>inRect(m,u.x,u.z))) continue;
        } else if (
          Math.abs((u.x - x)*cos - (u.z - z)*sin) > (mode === 'wire' ? 1.25 : 0.93) ||
          Math.abs((u.x - x)*sin + (u.z - z)*cos) > (mode === 'wire' ? 0.23 : 0.82) ||
          Math.abs(s.units.feet(u) - y) > 0.4
        )
          continue;
        mass += u.mass;
        if (mode === 'wire' || mass >= threshold) {
          this.drop(l, mode === 'wire' ? label(u.id) + ' tripped the wire' : 'Pressure plate reached ' + mass + ' kg', u.id);
          break;
        }
      }
    }
  }
}
