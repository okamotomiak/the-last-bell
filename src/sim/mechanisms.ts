import { releaseSmoke } from './smoke.ts';
import { FUSE, explode } from './fuse.ts';
import { spendShot } from './ammunition.ts';
// Workshop hardware is driven by the fixed-step simulation. The designer,
// the yard and Long Siege all have a single authority for the moving leaf,
// the switch contact and the one-use release. No render-time triggers.
import type { ImpulseJoint } from '@dimforge/rapier3d-compat';
import { trackFor } from './railCrossing.ts';
import { railPoint, railProfile, railRun, type RailPoint } from './rail.ts';
import { label, pieceLabel, pieceQ, obb, overlaps, railFrame, rolls, fixtureFeet, type Piece, type V3, type Blueprint } from './model.ts';
import { len, arr, add, mul, sub, dot, dist, rot, qinv, v, qo, clamp } from './math.ts';
import { able, type Person } from './units.ts';
import { ANIM, HZ, SETTLE, type SimEvent } from './tune.ts';
import type { Simulation, Body } from './sim.ts';
import {
  journey,
  flatbed,
  cartBrake,
  boltAngle,
  cordStart,
  cordEnd,
  cordId,
  movingGear,
  triggers,
  liquid, looseGear, vessel,
  weightOfGear,
  type GearState,
  type Gear,
} from './fittings.ts';

type Mechanism = {
  fuseAt?: number;
  leak?: { last: V3; until: number; left: number };
  blockedUntil?: number;
  rail?: Body['rb'];
  route?: RailPoint[];
  guide?: ImpulseJoint;
  reverse?: boolean;
  launched?: boolean;
  braked?: boolean;
  stalled?: number;
  feet?: string[] | null;
  p: Piece;
  g: Gear;
  b: Body;
  state: GearState;
  along: V3;
  heat: Map<string, number>;
};
type Job = { m: Mechanism; progress: number; until: number };

function lineDistance(p: V3, a: V3, b: V3) {
  const v = sub(b, a);
  return dist(p, add(a, mul(v, clamp(dot(sub(p, a), v) / Math.max(0.0001, dot(v, v)), 0, 1))));
}

export class Mechanisms {
  private sim: Simulation;
  private parts = new Map<string, Mechanism>();
  private riders = new Set<Body>();
  onCart(body: Body) { return this.riders.has(body); }
  private operators = new Map<Person, Job>();
  constructor(sim: Simulation) {
    this.sim = sim;
  }
  get active() {
    return this.parts.size > 0;
  }
  busy(u: Person) {
    return this.operators.has(u);
  }
  private railHits = new WeakMap<Mechanism, Map<number, number>>();
  chopRail(id:string, bay:number, by:string, pos:V3) {
    const m=this.parts.get(id);
    if (!m || !flatbed(m.g) || m.state.brokenRails?.includes(bay)) return;
    let hits=this.railHits.get(m);
    if (!hits) { hits=new Map(); this.railHits.set(m,hits); }
    const n=(hits.get(bay) ?? 0)+1;
    hits.set(bay,n);
    if (n>=3) m.state.brokenRails=[...(m.state.brokenRails ?? []),bay];
    this.sim.emit('chop',id,label(by)+(n>=3?' broke rail section ':' struck rail section ')+(bay+1),pos,
      {other:by,power:n,device:'cut',mechanism:{...m.state}});
    if (n>=3) {
      const tracks=this.sim.cartTracks;
      const i=tracks.findIndex(t=>t.id===id);
      if(i>=0) tracks[i]=trackFor(m.p,m.b.dims,m.state.brokenRails);
    }
  }

  state(id: string) {
    const m = this.parts.get(id);
    return m && !m.b.gone ? { ...m.state } : undefined;
  }
  mount(p: Piece, b: Body) {
    const g = p.gear!,
      state: GearState = { ...p.motion },
      along = journey(p);
    if (looseGear(g.kind) && state.barrel) {
      const { pos, rotation, velocity, spin } = state.barrel;
      b.rb.setTranslation(v(pos), true);
      b.rb.setRotation(qo(rotation), true);
      b.rb.setLinvel(v(velocity), true);
      b.rb.setAngvel(v(spin), true);
      delete state.barrel;
    }
    const route = g.sections ? railProfile(g).points : undefined;
    this.parts.set(b.id, { p, g, b, state, along, route, heat: new Map() });
    if (movingGear(g.kind)) {
      state.at = clamp(state.at ?? 0, 0, g.stop!);
      b.aux = state.at / g.stop!;
      const pos = add(b.home, mul(along, state.at));
      if (route) pos[1] += railPoint(route,state.at).y;
      b.rb.setTranslation(v(pos), true);
    } else if (triggers(g.kind)) b.aux = state.used ? 1 : 0;
  }
  remove(b: Body) {
    const m = this.parts.get(b.id);
    if (m?.b !== b) return;
    for (const [u, w] of this.operators) if (w.m === m) this.clear(u);
    if (m.rail) this.sim.w.removeRigidBody(m.rail);
    this.parts.delete(b.id);
  }
  private report(
    m: Mechanism,
    type: SimEvent['type'],
    action: NonNullable<SimEvent['device']>,
    text: string,
    other?: string,
    power?: number,
  ) {
    const s = this.sim;
    s.emit(type, m.b.id, pieceLabel(m.b.id, m.p) + ' ' + text, s.pos(m.b), {
      device: action,
      other,
      power,
      mechanism: { ...m.state },
    });
  }
  /** Commands may reverse a working entrance. A tripped latch always stays
   * spent until the next raid, even if the panel stopped halfway. */
  order(id: string | null, open: boolean) {
    for (const m of this.parts.values()) {
      if (m.g.kind !== 'slide' || (id === null ? !m.g.follow : id !== m.b.id)) continue;
      if (m.state.used || m.p.inactive) continue;
      this.travel(m, open);
    }
  }
  private travel(m: Mechanism, open: boolean) {
    const { g, state } = m;
    if (state.jam==='Broken track') return;
    if (g.kind === 'slide' && open && !g.winch) {
      state.jam = 'Missing winch';
      this.report(m, 'jam', 'jam', 'needs a winch');
      return;
    }
    m.blockedUntil = undefined;
    state.want = open ? g.stop : 0;
    state.jam = undefined;
    this.report(m, 'gate', 'move', g.kind === 'cart' ? 'rolling' : open ? 'opening' : 'closing');
  }
  /** Whether a lever that is still to be pulled stands in reach of somebody at `at`. */
  near(at: V3) {
    for (const m of this.parts.values()) {
      if (m.g.kind !== 'lever' || m.state.used || m.p.inactive || m.b.gone) continue;
      const p = this.sim.pos(m.b);
      if (Math.hypot(p[0] - at[0], p[2] - at[2]) < 1.12) return true;
    }
    return false;
  }
  /** A reachable lever is operated by one actual defender. */
  summon(id: string, cancel = false) {
    const s = this.sim,
      m = this.parts.get(id);
    if (!m || m.g.kind !== 'lever' || m.state.used || m.p.inactive) return;
    for (const [u, w] of this.operators)
      if (w.m === m) {
        if (cancel) {
          this.clear(u);
          this.report(m, 'order', 'cancel', 'order cancelled');
        }
        return;
      }
    if (cancel) return;
    const [x, y, z] = s.pos(m.b),
      opts = { links: false, fear: 0 };
    let best = Infinity,
      chosen: Person | undefined;
    for (const u of s.units.home) {
      if (
        !able(u) ||
        !['guard', 'mason'].includes(u.type) ||
        u.engine ||
        (u.seat && !u.mem.nook) ||
        u.climb ||
        u.state === 'dodge' ||
        u.state === 'fight' ||
        this.busy(u) ||
        s.traps.busy(u) ||
        s.rigging.busy(u)
      )
        continue;
      const d = Math.hypot(x - u.x, z - u.z);
      const close = d <= 1.12 && Math.abs(s.units.feet(u) + 0.8 - y) < 1;
      if (!close && s.units.perched(u)) continue;
      const path = close ? null : s.nav.path(u.x, u.z, x, z, 0.6, u.size, u.seed, opts);
      if (path && (!path.ok || Math.abs(s.nav.height[path.cells.at(-1)!] + 0.8 - y) > 1)) continue;
      const distance = path ? path.cells.length * 0.4 + d * 0.01 : d;
      if (distance < best) {
        best = distance;
        chosen = u;
      }
    }
    if (!chosen) {
      this.report(m, 'refused', 'cancel', 'needs a guard or mason in reach');
      return;
    }
    this.operators.set(chosen, { m, progress: 0, until: s.tick + Math.ceil((best * 2 + 6) * HZ) });
    chosen.mem.job = 'logs';
    chosen.face = null;
    s.units.go(chosen, null);
    s.units.go(chosen, { x, z, r: 0.6, why: 'Going to the lever' }, opts);
    s.units.note(chosen, 'return', 'Going to the lever');
    this.report(m, 'order', 'walk', 'awaiting a defender', chosen.id);
  }
  private clear(u: Person) {
    this.operators.delete(u);
    u.mem.job = '';
    u.face = null;
    this.sim.units.go(u, null);
    if (able(u)) {
      u.pose = ANIM.move;
      this.sim.units.note(u, 'guard', 'Back on watch');
    }
  }
  operate(u: Person) {
    const w = this.operators.get(u);
    if (!w) return false;
    const s = this.sim,
      m = w.m,
      at = s.pos(m.b);
    if (Math.hypot(at[0] - u.x, at[2] - u.z) > 1.12 || Math.abs(s.units.feet(u) + 0.8 - at[1]) > 1) return true;
    if (!w.progress) {
      s.units.go(u, null);
      s.units.note(u, 'work', 'Pulling the lever');
    }
    u.face = at;
    s.units.root(u);
    w.progress += u.grip / (0.68 * HZ);
    u.pose = ANIM.pull;
    u.poseT = Math.min(0.99, w.progress);
    if (w.progress >= 1) {
      this.clear(u);
      this.fire(m, u.id);
      return false;
    }
    return true;
  }
  private guide(m:Mechanism, axis:V3, ratio:number, intercept=0) {
    const s=this.sim;
    if (m.guide) s.w.removeImpulseJoint(m.guide,true);
    const guide=s.R.JointData.prismatic(v([0,intercept,0]),v([0,0,0]),v(rot(qinv(pieceQ(m.p)),axis)));
    guide.limitsEnabled=true;
    guide.limits=[0,m.g.stop!*ratio];
    m.guide=s.w.createImpulseJoint(guide,m.rail!,m.b.rb,true);
  }

  // A rail joint constrains one straight chord at a time. Rotate the
  // solver's outgoing velocity onto the new tangent, keeping its sign.
  // Gravity, impacts and rope impulses still act on the actual cart.
  private follow(m: Mechanism) {
    const s=this.sim, {b,state,along,g}=m, points=m.route!;
    const from=railPoint(points,state.at ?? 0);
    const tangent = (p:typeof from) => mul(add(along,[0,p.slope,0]),1/p.factor);
    const delta = dot(sub(s.pos(b),b.home),along)-from.x;
    const at = clamp(railRun(points,from.distance+delta*from.factor),0,g.stop!);
    const to=railPoint(points,at);
    state.at=at;
    b.aux=at/g.stop!;
    if (from.index!==to.index) {
      const speed=dot(arr(b.rb.linvel()),tangent(from));
      const pos=add(b.home,mul(along,at));
      pos[1]+=to.y;
      // The solver integrated the remainder on the old tangent. Account
      // for the small height difference without adding energy at joins.
      const dy=to.y-from.y-delta*from.slope;
      const out=Math.sign(speed)*Math.sqrt(Math.max(0,speed*speed-2*s.T.gravity*dy));
      b.rb.setTranslation(v(pos),true);
      b.rb.setLinvel(v(mul(tangent(to),out)),true);
      this.guide(m,tangent(to),to.factor,to.y-to.slope*at);
    }
  }

  /** A cord holds the brake until release. Rapier constrains only the route,
   * leaving acceleration, payload, towing and impacts to the same solver.
   * The deck stays level on its carriage. Legacy shields keep their drive. */
  private roll(m: Mechanism) {
    const s = this.sim, { b, g, state, along } = m, rb = b.rb;
    const curve = m.route && railPoint(m.route,state.at ?? 0);
    const run = g.stop!, ratio = curve?.factor ?? len(along);
    const axis = mul(curve ? add(along,[0,curve.slope,0]) : along,1/ratio);
    if (!m.rail) {
      const q = pieceQ(m.p);
      m.rail = s.w.createRigidBody(s.R.RigidBodyDesc.fixed().setTranslation(...b.home).setRotation(qo(q)));
      rb.setBodyType(s.R.RigidBodyType.Dynamic,true);
      rb.enableCcd(true);
      this.guide(m,axis,ratio,curve ? curve.y-curve.x*curve.slope : 0);
    }
    const at = curve?.x ?? clamp(dot(sub(s.pos(b), b.home),axis)/ratio, 0, run);
    const end = run-at < .003;
    const broken = b.wear >= (g.armor ? .82 : .62);
    if (broken || end) {
      state.at = broken ? at : run;
      b.aux = state.at / run;
      rb.setLinvel(v([0,0,0]),true);
      rb.setBodyType(s.R.RigidBodyType.KinematicPositionBased,true);
      const pos=add(b.home,mul(along,state.at));
      if (m.route) pos[1]+=railPoint(m.route,state.at).y;
      rb.setTranslation(v(pos),true);
      m.guide=undefined;
      s.w.removeRigidBody(m.rail);
      m.rail = undefined;
      if (broken) {
        state.jam = 'Broken wheel';
        state.want = undefined;
        this.report(m,'jam','jam','broke a wheel');
      } else {
        state.jam = undefined;
        this.report(m,'gate','stop','reached the stop');
      }
      return;
    }
    state.at = at;
    b.aux = at/run;
    const speed = dot(arr(rb.linvel()), axis);
    // The yard push acts only at launch. Coasting or returning through
    // a level section must never turn it into another powered launch.
    if (curve) {
      if (at >= .65 || curve.slope !== 0 || speed < -.03) m.launched=true;
      if (speed < -.12 && !m.reverse) {
        m.reverse=true;
        this.report(m,'gate','move','rolling back');
      } else if (speed > .12 && m.reverse) {
        m.reverse=false;
        this.report(m,'gate','move','rolling forward again');
      }
      if (m.launched && speed) {
        const drag=Math.min(Math.abs(speed),.19/HZ);
        rb.applyImpulse(v(mul(axis,-Math.sign(speed)*drag*rb.mass())),true);
      }
    }
    // A free cart on level rails can be towed. Only an explicit launch
    // gives it a push, never the weight of cargo sitting on the deck.
    if (!state.used && at > .025) {
      m.launched = true;
      state.used = true;
      this.travel(m, true);
    }
    if (!g.drop && state.used && !m.launched) {
      const limit = 1.9 * Math.min(1, Math.sqrt(340 / rb.mass()));
      const push = Math.min(1500/HZ, Math.max(0,limit-speed)*rb.mass());
      if (push) rb.applyImpulse(v(mul(axis,push)),true);
    }
    m.stalled = Math.abs(speed) > .02 ? 0 : (m.stalled ?? 0) + 1;
    if (Math.abs(speed) > .1) {
      if (state.jam && s.tick >= (m.blockedUntil ?? 0)) {
        state.jam = undefined;
        this.report(m,'gate','move','moving again');
      }
    } else if (m.stalled >= 9 && b.fresh && b.fresh.by !== 'ground' && b.fresh.at[1] < s.pos(b)[1] + b.dims[1]*.45) {
      m.blockedUntil = s.tick + 12;
      if (!state.jam) {
        state.jam = 'Obstructed by ' + pieceLabel(b.fresh.by,s.body(b.fresh.by)?.fitting);
        this.report(m,'jam','jam',state.jam);
      }
    }
    // Register horizontal contact velocities for the existing impact rules.
    s.w.contactPairsWith(b.col, c => {
      const rider = s.bodyOf(c);
      if (rider && rider.rb.isDynamic()) this.riders.add(rider);
    });
  }
  before() {
    this.riders.clear();
    for (const [u, w] of this.operators)
      if (!able(u) || w.m.b.gone || w.until < this.sim.tick) {
        this.clear(u);
        this.report(w.m, 'refused', 'cancel', 'was left unattended');
      }
    for (const m of this.parts.values()) {
      // Check once after all pieces in the assembly have spawned. A gate
      // travels away from its home, but the track still needs its footing.
      const sim = this.sim;
      if (m.g.framed && m.feet === undefined) m.feet = railFrame(m.p,sim.bp.pieces).map(q=>q.id);
      if (m.feet === undefined) m.feet = fixtureFeet(m.p, sim.bp.pieces, sim.s.terrain)?.map((q) => q.id) ?? null;
      if (
        m.feet &&
        (!m.feet.length || !m.feet[m.g.framed || m.g.drop || m.g.endHeight || m.route ? 'every' : 'some']((id) => {
          const support = sim.body(id);
          return support && !support.gone && dist(sim.pos(support), support.home) < 0.13;
        }))
      ) {
        m.state.jam = 'Lost support';
        this.report(m, 'jam', 'jam', 'lost its support');
        if (triggers(m.g.kind)) sim.remove(m.b);
        else sim.damage(m.b, 1, m.feet[0] ?? m.b.id, 'Undermined');
        continue;
      }
      if (!movingGear(m.g.kind) || m.p.inactive) continue;
      const { state: a, g, b } = m,
        s = this.sim;
      if (flatbed(g)) {
        if (a.at === g.stop || a.jam === 'Broken wheel' || a.jam==='Broken track') continue;
        if (a.want === undefined) {
          // Wait for the whole assembly (including incoming cords) and
          // loose cargo to settle before the first playable physics step.
          if (a.used || s.tick < SETTLE) continue;
          m.braked ??= cartBrake(b.id, s.bp.pieces);
          if (m.braked) continue;
          if (g.drop) {
            a.used = true;
            this.travel(m, true);
          }
        }
        this.roll(m);
        continue;
      }
      if (a.want === undefined || a.want === a.at) continue;
      const at = a.at ?? 0,
        want = a.want;
      const cart = g.kind === 'cart';
      const speed = (cart ? 1.9 : 1.52) * Math.min(1, Math.sqrt(340 / (b.mass ?? 340)));
      const step = speed / HZ;
      const next = at + clamp(want - at, -step, step);
      const pos = add(b.home, mul(m.along, next)),
        d = b.dims;
      let jam: string | undefined;
      if (b.wear >= (g.armor ? 0.82 : 0.62)) jam = cart ? 'Broken wheel' : 'Damaged rail';
      else {
        const hit = s.w.intersectionWithShape(
          v(pos),
          qo(pieceQ(m.p)),
          new s.R.Cuboid(...(d.map((n) => Math.max(0.008, n * 0.5 - 0.012)) as V3)),
          undefined,
          undefined,
          b.col,
          b.rb,
          (c) => !c.isSensor(),
        );
        if (hit) {
          const blocker = s.bodyOf(hit);
          jam = 'Obstructed by ' + (blocker ? pieceLabel(blocker.id, blocker.fitting) : 'terrain');
        }
      }
      if (jam) {
        // In a crowd the collider can change on every tick. Record one
        // obstruction until the track is actually clear. Movement itself
        // continues on the first free tick, even in a gap this short.
        m.blockedUntil = s.tick + Math.round(0.2 * HZ);
        if (a.jam !== jam && !(a.jam?.startsWith('Obstructed') && jam.startsWith('Obstructed'))) {
          a.jam = jam;
          this.report(m, 'jam', 'jam', jam[0].toLowerCase() + jam.slice(1));
        }
        continue;
      }
      const reached = Math.abs(next - want) < 1e-7;
      if (a.jam && (reached || s.tick >= (m.blockedUntil ?? 0))) {
        a.jam = undefined;
        m.blockedUntil = undefined;
        if (!reached) this.report(m, 'gate', 'move', 'moving again');
      }
      a.at = next;
      b.aux = next / g.stop!;
      b.rb.setNextKinematicTranslation(v(pos));
      if (reached) {
        a.at = want;
        if (!cart && want > 0 && !g.latch) {
          a.want = 0;
          this.report(m, 'gate', 'move', 'has no latch and is closing');
        } else this.report(m, 'gate', 'stop', cart ? 'reached the stop' : want ? 'latched open' : 'shut');
      }
    }
  }
  /** Only the bench and movement preview can pull a device directly. */
  tryPart(id: string) {
    const m = this.parts.get(id);
    if (m) this.fire(m);
  }
  sever(id: string, to: string) {
    const m = this.parts.get(id);
    if (!m || m.state.used || m.state.cuts?.includes(to) || !m.g.cords?.some((c) => cordId(c) === to)) return false;
    m.state.cuts = [...(m.state.cuts ?? []), to];
    this.report(m, 'release', 'cut', 'lost a trigger cord', to);
    return true;
  }
  private fire(m: Mechanism, other?: string, power?: number) {
    const { p, g, state, b } = m,
      s = this.sim;
    if (b.gone || state.used || p.inactive || vessel(g.kind)) return;
    // A cord works the tipper behind the cask. A loose barrel has no
    // actuator. The physics step decides if the rim ever tilts far enough.
    if (liquid(g.kind)) {
      if (!other || state.tipped || dist(s.pos(b), b.home) > 0.14) return;
      state.tipped = true;
      const kick = rot(pieceQ(p), [0, 0, b.rb.mass() * 2.35]);
      b.rb.applyImpulseAtPoint(v(kick), v(add(s.pos(b), [0, 0.35, 0])), true);
      this.report(m, 'trap', 'move', 'released its tipping stand', other);
      return;
    }
    if (g.kind === 'bow' && !spendShot(s,g.fireBolt?'fire':'bolts',b.id)) return;
    state.used = true;
    if (triggers(g.kind)) {
      b.aux = 1;
      this.report(
        m,
        'trap',
        'trip',
        g.kind === 'plate'
          ? 'pressed at ' + Math.round(power ?? 0) + ' kg'
          : g.kind === 'contact'
            ? 'made contact'
            : g.kind === 'lever'
              ? 'pulled'
              : 'tripped',
        other,
        power,
      );
      for (const c of g.cords ?? []) {
        if (state.cuts?.includes(cordId(c))) continue;
        if (c.line) {
          const line = s.links.find((l) => l.id === c.to && l.cable);
          if (line && !s.payOut(line, b.id, 'Trigger cord pulled'))
            s.release(line, b.id, s.flex(line), 'Released by a trigger cord', true);
        } else {
          const to = this.parts.get(c.to);
          if (to) this.fire(to, b.id);
        }
      }
    } else if (movingGear(g.kind)) this.travel(m, (state.at ?? 0) < g.stop! * 0.5);
    else if (g.kind === 'alarm') {
      this.report(m, 'trap', 'alarm', 'rang and raised the flag', other);
    } else if (g.kind === 'bow') {
      const q = s.rotation(b),
        angle = boltAngle(g),
        c = Math.cos(angle),
        d = Math.sin(angle);
      const from = add(s.pos(b), rot(q, [0, 0.39 + 0.04 * c - 0.5 * d, 0.5 * c + 0.04 * d]));
      s.shots.loose(b.id, 'home', from, rot(q, [0, -34 * d, 34 * c]), !!g.fireBolt);
      this.report(m, 'fired', 'bolt', g.fireBolt ? 'fired a flaming bolt' : 'fired a bolt', other);
    }
  }
  rupture(b: Body, by: string) {
    const m = this.parts.get(b.id);
    if (m && liquid(m.g.kind) && !m.state.used && !m.p.inactive) this.spill(m, by);
  }
  private spill(m: Mechanism, by?: string) {
    const { b, p, g } = m,
      s = this.sim;
    m.state.used = true;
    const center = s.pos(b),
      up = rot(s.rotation(b), [0, 1, 0]);
    const origin: V3 = [center[0] + up[0] * 0.5, center[1] + 0.12, center[2] + up[2] * 0.5];
    // Project the mouth onto the actual support or ground, ignoring the
    // shell itself and pass-through sensors. Never leave oil in mid-air.
    const hit = s.w.castRay(
      new s.R.Ray(v(origin), v([0, -1, 0])),
      Math.max(1, origin[1] + 4),
      true,
      undefined,
      undefined,
      b.col,
      b.rb,
      (c) => !c.isSensor() && s.bodyOf(c)?.kind !== 'unit',
    );
    const floor = hit ? origin[1] - hit.timeOfImpact : 0;
    const at: V3 = [origin[0], floor, origin[2]];
    b.mass = weightOfGear({ ...p, motion: { used: true } });
    b.col.setMass(b.mass);
    b.rb.recomputeMassPropertiesFromColliders();
    b.rb.wakeUp();
    if (g.kind === 'pitch') {
      m.leak = { last: at, until: s.tick + 6 * HZ, left: 5 };
      const id = 'slick-' + p.id;
      if (!s.body(id)) s.traps.lay({ id, kind: 'oil', x: at[0], y: floor + 0.03, z: at[2], yaw: p.yaw });
      this.report(m, 'trap', 'slick', 'spilled oil', by);
      if (b.fire || s.bodies.some((q) => !q.gone && q.fire > 0.1 && dist(at, s.pos(q)) < 1.6))
        s.traps.torch([at[0], floor, at[2]], p.id);
    } else {
      this.report(m, 'splash', 'water', 'spilled water', by);
      for (const pot of this.parts.values()) {
        if (pot.g.kind === 'brazier' && !pot.b.gone && !pot.state.used && dist(s.pos(pot.b), at) < 2.4) {
          pot.state.used = true;
          this.report(pot, 'splash', 'stop', 'cooled by water', b.id);
        }
      }
      for (const q of s.bodies)
        if (!q.gone && q.fire > 0 && dist(s.pos(q), at) < 2.4 + Math.min(1.2, Math.max(...q.dims) * 0.4))
          s.fire.douse(q, 1, b.id);
    }
  }
  breakVessel(b: Body, by: string) {
    if (b.gone) return;
    const s = this.sim, p = s.pos(b), kind = b.fitting?.gear?.kind, lit = b.fire;
    s.emit('fracture', b.id, pieceLabel(b.id, b.fitting!) + ' broke apart', p, { other: by });
    s.remove(b);
    if (b.fitting?.inactive) return;
    if (kind === 'smokePot') releaseSmoke(s, b.id, p);
    if (kind === 'powderKeg' && lit)
      s.later(() => explode(s.units, [p[0], p[1] - .25, p[2]], b.id, 'home'));
  }

  private rollOil(m: Mechanism) {
    const { b, leak } = m, s = this.sim;
    if (!leak || !leak.left || s.tick > leak.until || !b.fire) return;
    const [x,y,z] = s.pos(b);
    if (Math.hypot(x - leak.last[0], z - leak.last[2]) < 1.6 ||
        len(arr(b.rb.angvel())) < .75 || Math.abs(rot(s.rotation(b), [0,1,0])[1]) > .65) return;
    const hit = s.w.castRay(new s.R.Ray({x,y,z}, {x:0,y:-1,z:0}), b.dims[0] / 2 + .14,
      true, undefined, undefined, b.col, b.rb, c => !c.isSensor() && s.bodyOf(c)?.kind !== 'unit');
    if (!hit) return;
    const floor = y - hit.timeOfImpact, id = 'trail-' + b.id + '-' + leak.left--;
    leak.last = [x, floor, z];
    s.traps.lay({ id, kind: 'oil', x, y: floor + .03, z, yaw: m.p.yaw });
    s.traps.torch(leak.last, b.id, id);
  }

  private vesselStep(m: Mechanism) {
    const {b, g} = m, s = this.sim, hit = b.fresh;
    const impact = (hit?.J ?? 0) / b.rb.mass();
    if (g.kind === 'smokePot') {
      // The impulse is shared by both bodies. A stationary pot can be crushed from above.
      if (hit && impact >= 3) this.breakVessel(b, hit.by);
    } else if (g.kind === 'powderKeg') {
      if (!b.fire) m.fuseAt = undefined;
      else if (s.tick >= (m.fuseAt ??= s.tick + FUSE * HZ)) this.breakVessel(b, b.id);
    } else {
      // A standing bowl keeps its coals above the supporting surface.
      const tipped = rot(s.rotation(b), [0,1,0])[1] < .55;
      if (!tipped && impact < 2.8) return;
      for (const id of s.touching(b)) {
        const target = s.body(id);
        if (target) s.fire.ignite(target, b.id);
      }
      const [x,y,z] = s.pos(b);
      s.traps.torch([x, y - (tipped ? b.dims[0] : b.dims[1]) / 2, z], b.id);
    }
  }

  private checkCords(m: Mechanism, hazards: Body[]) {
    const s = this.sim,
      from = cordStart(m.p);
    for (const c of m.g.cords ?? []) {
      const key = cordId(c);
      if (m.state.cuts?.includes(key)) continue;
      const end = c.line || this.parts.has(c.to) ? cordEnd(c, s.bp.pieces, s.bp.fastenings) : undefined;
      if (!end) {
        this.sever(m.b.id, key);
        continue;
      }
      const via = c.via ? add(from, c.via) : end;
      let hot = false;
      for (const b of hazards) {
        const pos = s.pos(b);
        const distance = Math.min(lineDistance(pos, from, via), lineDistance(pos, via, end));
        if (distance > (b.fire > 0.2 ? 0.6 : 0.12) + Math.min(0.55, Math.max(...b.dims) * 0.42)) continue;
        if (b.fire > 0.2) hot = true;
        else {
          this.sever(m.b.id, key);
          break;
        }
      }
      const heat = Math.max(0, (m.heat.get(key) ?? 0) + (hot ? 3 : -1));
      m.heat.set(key, heat);
      if (heat >= HZ * 0.75) this.sever(m.b.id, key);
    }
  }
  after() {
    const s = this.sim;
    let hazards: Body[] | undefined;
    for (const m of this.parts.values()) {
      const { g, p, b, state } = m;
      if (m.rail && !b.gone) {
        const prev=state.at ?? 0;
        if (m.route) this.follow(m);
        else state.at = clamp(dot(sub(s.pos(b),b.home),m.along)/dot(m.along,m.along),0,g.stop!);
        b.aux = state.at!/g.stop!;
        if (state.brokenRails?.length) {
          const {stations}=railProfile(g);
          const margin=Math.min(.34,b.dims[2]*.22);
          for (const i of state.brokenRails) {
            const lo=stations[i]-margin, hi=stations[i+1]+margin;
            if (Math.min(prev,state.at!)>hi || Math.max(prev,state.at!)<lo) continue;
            state.at=clamp(prev<=lo?lo:prev>=hi?hi:prev,0,g.stop!);
            const pos=add(b.home,mul(m.along,state.at));
            if (m.route) pos[1]+=railPoint(m.route,state.at).y;
            b.rb.setLinvel(v([0,0,0]),true);
            b.rb.setBodyType(s.R.RigidBodyType.KinematicPositionBased,true);
            b.rb.setTranslation(v(pos),true);
            b.aux=state.at/g.stop!;
            s.w.removeRigidBody(m.rail);
            m.guide=undefined; m.rail=undefined;
            state.jam='Broken track'; state.want=undefined;
            this.report(m,'jam','jam','stopped at a broken rail');
            break;
          }
        }
        if (m.rail && state.at === g.stop) this.roll(m);
      }
      if (b.gone || p.inactive) continue;
      if (state.used) {
        if (g.kind === 'pitch') this.rollOil(m);
        continue;
      }
      if (vessel(g.kind)) {
        this.vesselStep(m);
        continue;
      }
      if (liquid(g.kind)) {
        const hit = b.fresh,
          impact = (hit?.J ?? 0) / b.rb.mass();
        if (b.fire > 0.4 || b.wear > 0.65 || impact > 5.2) {
          s.damage(b, 1, hit?.by ?? b.id, b.fire > 0.4 ? 'Burned through' : 'Cask burst');
        } else if (!g.sealed && (impact > 3.1 || rot(s.rotation(b), [0, 1, 0])[1] < 0.48)) {
          this.spill(m, hit?.by);
        }
        continue;
      }
      if (!triggers(g.kind)) continue;
      if (g.cords?.length && s.tick % 3 === 0) {
        hazards ??= s.bodies.filter(
          (q) =>
            !q.gone &&
            (q.fire > 0.2 ||
              ((q.kind === 'boulder' || q.kind === 'stone' || (!!q.parent && q.kind === 'board')) && q.rb.linvel().y < -3)),
        );
        this.checkCords(m, hazards);
      }
      if (g.kind === 'contact') {
        for (const q of this.parts.values()) {
          if (!movingGear(q.g.kind) || q.b.gone || !q.state.at) continue;
          const leaf = obb(q.p);
          leaf.c = s.pos(q.b);
          if (overlaps(obb(p), leaf)) {
            this.fire(m, q.b.id);
            break;
          }
        }
      }
      if ((g.kind !== 'trip' && g.kind !== 'plate') || s.tick < SETTLE) continue;
      let mass = 0;
      const d = b.dims,
        inv = qinv(pieceQ(p));
      // A ram or a tower rolling over it counts with its whole weight.
      const roller = s.engines.list.find(e => {
        if (e.side !== 'raid' || !e.alive || !rolls(e.type)) return false;
        const [x, y, z] = rot(qinv(s.rotation(e.b)), sub(b.home, s.pos(e.b)));
        return Math.abs(x) < e.b.dims[0] / 2 && Math.abs(z) < e.b.dims[2] / 2 && Math.abs(y + e.b.dims[1] / 2) < 0.38;
      });
      if (roller) {
        mass += roller.b.rb.mass();
        if (g.kind === 'trip' || mass >= g.threshold!) { this.fire(m, roller.id, mass); continue; }
      }
      for (const u of s.units.list) {
        if (u.side !== 'raid' || !able(u) || u.climb) continue;
        const [x, y, z] = rot(inv, sub([u.x, s.units.feet(u), u.z], b.home));
        if (
          Math.abs(x) > d[0] / 2 + 0.08 ||
          Math.abs(z) > d[2] / 2 + (g.kind === 'trip' ? 0.16 : 0.05) ||
          Math.abs(y) > 0.38
        )
          continue;
        mass += u.mass;
        if (g.kind === 'trip' || mass >= g.threshold!) {
          this.fire(m, u.id, mass);
          break;
        }
      }
    }
  }
}
