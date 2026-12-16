// The live simulation. No React, no DOM: runs in the worker and in Node tests.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Nav, RADII, CELL, type Solid } from './nav.ts';
import { SPEC, label, type Blueprint, type Scenario, type V3, type Q4, type FastenKind } from './model.ts';

export const HZ = 60,
  SETTLE = 90,
  SAMPLE = 3,
  STRIDE = 8,
  AFTERMATH = 240;
export const timeOf = (tick: number) => (tick - SETTLE) / HZ;
// Tuned game units. They rank outcomes; they do not predict real timber or masonry.
export const TUNE = {
  splitLog: 1500,
  splitStone: 1500,
  crushLog: 9000,
  crushStone: 60000,
  overloadTicks: 40,
  bendLog: 25000,
  rope: { k: 1.6e5, limit: 13000 },
  iron: { k: 2.6e5, limit: 30000 },
  frame: { k: 3.2e5, limit: 42000 },
  sustained: 0.6,
  sustainedTicks: 45,
  bellHook: 900,
  balance: 2.4,
  capture: 3,
};
export type BodyKind = 'log' | 'stone' | 'boulder' | 'bell' | 'raider';
export interface BodyMeta {
  slot: number;
  id: string;
  parent: string | null;
  kind: BodyKind;
  dims: V3;
  born: number;
  died: number;
  frame: boolean;
  cut: [boolean, boolean];
  size?: number;
}
export type EvType =
  | 'impact'
  | 'split'
  | 'fracture'
  | 'release'
  | 'shift'
  | 'bell-detached'
  | 'bell-fell'
  | 'fall'
  | 'recover'
  | 'reroute'
  | 'blocked'
  | 'capture-start'
  | 'capture-lost'
  | 'captured'
  | 'retreat'
  | 'spawn'
  | 'win'
  | 'lose';
export interface SimEvent {
  tick: number;
  type: EvType;
  id: string;
  other?: string;
  contacts: string[];
  observed: string;
  inferred?: string;
  pos: V3;
  power?: number;
}
export type AgentState = 'seek' | 'wait' | 'capture' | 'fallen' | 'recovering' | 'retreat';
export interface AgentNote {
  tick: number;
  id: string;
  state: AgentState;
  reason: string;
  route: number[] | null;
} // route: flat x,y,z
export interface Frame {
  tick: number;
  n: number;
  xf: Float32Array;
}
export interface Result {
  won: boolean;
  reason: string;
  tick: number;
  frameIntact: boolean;
  stars: number;
}
export interface SimOptions {
  tune?: Partial<typeof TUNE>;
  raiderSpeed?: number;
}

type RB = RAPIER.RigidBody;
type Joint = RAPIER.ImpulseJoint;
interface Body extends BodyMeta {
  rb: RB;
  col: RAPIER.Collider;
  home: V3;
  up0: V3;
  shifted: boolean;
  load: number;
  crush: number;
  rest: Map<number, { F: number; t: number }>;
  fresh: { J: number; perp: number; at: V3; by: string } | null;
  sustain: number;
  gone: boolean;
}
interface Link {
  id: string;
  a: Body | null;
  b: Body;
  pa: V3;
  pb: V3;
  fa: Q4;
  fb: Q4;
  k: number;
  limit: number;
  joint: Joint;
  over: number;
  kind: FastenKind | 'frame' | 'hook';
}
interface Raider {
  i: number;
  b: Body;
  size: number;
  r: number;
  hh: number;
  mass: number;
  state: AgentState;
  seed: number;
  path: number[];
  pi: number;
  ok: boolean;
  pathCost: number;
  next: number;
  decide: number;
  plannedAt: number;
  cap: number;
  stress: number;
  nerve: number;
  tired: number;
  stuck: number;
  px: number;
  pz: number;
  since: number;
  from: { p: V3; q: Q4 } | null;
  yaw: number;
  side: number;
  reason: string;
  air: number;
  told: number;
  lost: number;
}

const qmul = (a: Q4, b: Q4): Q4 => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qinv = (q: Q4): Q4 => [-q[0], -q[1], -q[2], q[3]];
const rot = (q: Q4, v: V3): V3 => {
  const t: V3 = [2 * (q[1] * v[2] - q[2] * v[1]), 2 * (q[2] * v[0] - q[0] * v[2]), 2 * (q[0] * v[1] - q[1] * v[0])];
  return [
    v[0] + q[3] * t[0] + q[1] * t[2] - q[2] * t[1],
    v[1] + q[3] * t[1] + q[2] * t[0] - q[0] * t[2],
    v[2] + q[3] * t[2] + q[0] * t[1] - q[1] * t[0],
  ];
};
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const v = (a: V3) => ({ x: a[0], y: a[1], z: a[2] }),
  arr = (a: { x: number; y: number; z: number }): V3 => [a.x, a.y, a.z];
const qo = (q: Q4) => ({ x: q[0], y: q[1], z: q[2], w: q[3] }),
  qa = (q: { x: number; y: number; z: number; w: number }): Q4 => [q.x, q.y, q.z, q.w];
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const yawQ = (a: number): Q4 => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const ZUP: Q4 = [0, 0, Math.SQRT1_2, Math.SQRT1_2]; // turns the log axis (y) onto -x
const hash = (a: number, b: number) => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export class Simulation {
  tick = 0;
  bodies: Body[] = [];
  links: Link[] = [];
  raiders: Raider[] = [];
  nav: Nav;
  result: Result | null = null;
  ended = false;
  private R: typeof RAPIER;
  private w: RAPIER.World;
  private eq: RAPIER.EventQueue;
  private ground: RB;
  private byCol = new Map<number, Body>();
  private bell!: Body;
  private hook!: Link | null;
  private T: typeof TUNE;
  private out = { bodies: [] as BodyMeta[], frames: [] as Frame[], events: [] as SimEvent[], notes: [] as AgentNote[] };
  private breaks: (() => void)[] = [];
  private navDirty = true;
  private navChangedAt = 0;
  private damaged = false;
  private forceFrame = false;
  private spawned = 0;
  s: Scenario;
  bp: Blueprint;
  private speed: number;
  private nImpact = 0;
  private bellLost: string | null = null;
  private walls: RAPIER.Collider[] = [];

  constructor(R: typeof RAPIER, bp: Blueprint, s: Scenario, opt: SimOptions = {}) {
    this.R = R;
    this.s = s;
    this.bp = bp;
    this.T = { ...TUNE, ...opt.tune };
    this.speed = opt.raiderSpeed ?? 2.3;
    this.w = new R.World({ x: 0, y: -9.81, z: 0 });
    this.w.timestep = 1 / HZ;
    this.eq = new R.EventQueue(true);
    this.ground = this.w.createRigidBody(R.RigidBodyDesc.fixed());
    const rock = this.w.createRigidBody(R.RigidBodyDesc.fixed());
    const fixedCol = (c: V3, h: V3, body: RB) =>
      this.w.createCollider(
        R.ColliderDesc.cuboid(...h)
          .setTranslation(...c)
          .setFriction(0.8),
        body,
      );
    const y = s.yard,
      cx = (y.x0 + y.x1) / 2,
      cz = (y.z0 + y.z1) / 2,
      hx = (y.x1 - y.x0) / 2,
      hz = (y.z1 - y.z0) / 2;
    fixedCol([cx, -0.5, cz], [hx + 12, 0.5, hz + 12], this.ground);
    for (const [c, h] of [
      [
        [y.x0 - 0.5, 3, cz],
        [0.5, 4, hz + 1],
      ],
      [
        [y.x1 + 0.5, 3, cz],
        [0.5, 4, hz + 1],
      ],
      [
        [cx, 3, y.z0 - 0.5],
        [hx + 1, 4, 0.5],
      ],
    ] as [V3, V3][])
      this.walls.push(fixedCol(c, h, rock));
    // an invisible kerb keeps raiders in, boulders fly over it
    this.walls.push(fixedCol([cx, 1, y.z1 + 0.5], [hx + 1, 1, 0.5], rock));
    this.nav = new Nav(y);
    const I: [V3, V3, V3] = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    this.nav.setFixed(
      s.terrain.map((t) => {
        const c = fixedCol(t.c, t.h, this.ground);
        this.walls.push(c);
        return { c: t.c, h: t.h, ax: I, id: 'rock', moving: false, fixed: true };
      }),
    );

    const byId = new Map<string, Body>();
    const addPiece = (id: string, kind: 'post' | 'beam' | 'stone', p: V3, yaw: number, frame: boolean, len?: number) => {
      const size = SPEC[kind].size,
        q = yawQ((yaw * Math.PI) / 180);
      const b =
        kind === 'stone'
          ? this.make(id, null, 'stone', size, p, q, frame)
          : this.make(
              id,
              null,
              'log',
              kind === 'post' ? [0.2, len ?? size[1], 0.2] : [0.15, len ?? size[0], 0.15],
              p,
              kind === 'post' ? q : qmul(q, ZUP),
              frame,
            );
      byId.set(id, b);
      return b;
    };
    for (const p of bp.pieces) addPiece(p.id, p.kind, [p.x, p.y, p.z], p.yaw, false);
    for (const f of bp.fastenings) {
      const a = byId.get(f.a),
        b = f.b === 'ground' ? null : byId.get(f.b);
      if (!a || b === undefined) continue;
      this.link(f.id, b, a, this.contactPoint(b, a), f.kind);
    }
    // the bell frame
    const B = s.bell;
    const f1 = addPiece('frame-post-1', 'post', [B[0] - 0.95, B[1] + 1.2, B[2]], 0, true),
      f2 = addPiece('frame-post-2', 'post', [B[0] + 0.95, B[1] + 1.2, B[2]], 0, true);
    const fb = addPiece('frame-beam-1', 'beam', [B[0], B[1] + 2.55, B[2]], 0, true, 2.4);
    this.link('frame-a', null, f1, [f1.home[0], B[1], B[2]], 'frame');
    this.link('frame-b', null, f2, [f2.home[0], B[1], B[2]], 'frame');
    this.link('frame-c', f1, fb, [f1.home[0], B[1] + 2.4, B[2]], 'frame');
    this.link('frame-d', f2, fb, [f2.home[0], B[1] + 2.4, B[2]], 'frame');
    this.bell = this.make('bell', null, 'bell', [0.36, 0.7, 0.36], [B[0], B[1] + 1.85, B[2]], [0, 0, 0, 1], true);
    this.hook = this.link('hook', fb, this.bell, [B[0], B[1] + 2.4, B[2]], 'hook');
    this.rebuildNav();
    this.frame();
  }
  private contactPoint(a: Body | null, b: Body): V3 {
    if (!a)
      return [
        b.home[0],
        b.home[1] - (b.kind === 'log' && b.dims[1] > 2 && Math.abs(b.up0[1]) > 0.9 ? b.dims[1] / 2 : b.dims[0]),
        b.home[2],
      ];
    // midpoint of closest points between the two centre lines, good enough as an anchor
    const seg = (o: Body): [V3, V3] => {
      const e = o.up0.map((x) => (x * o.dims[1]) / 2) as V3;
      return [sub(o.home, e), add(o.home, e)];
    };
    const [p0, p1] = seg(a),
      [q0, q1] = seg(b);
    let p = a.home,
      q = b.home;
    const near = (x: V3, s0: V3, s1: V3): V3 => {
      const d = sub(s1, s0),
        t = Math.max(
          0,
          Math.min(
            1,
            ((x[0] - s0[0]) * d[0] + (x[1] - s0[1]) * d[1] + (x[2] - s0[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2),
          ),
        );
      return [s0[0] + d[0] * t, s0[1] + d[1] * t, s0[2] + d[2] * t];
    };
    for (let i = 0; i < 20; i++) {
      p = near(q, p0, p1);
      q = near(p, q0, q1);
    }
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
  }

  private make(
    id: string,
    parent: string | null,
    kind: BodyKind,
    dims: V3,
    p: V3,
    q: Q4,
    frame: boolean,
    opt: { cut?: [boolean, boolean]; mass?: number; size?: number } = {},
  ): Body {
    const R = this.R,
      d = R.RigidBodyDesc.dynamic()
        .setTranslation(...p)
        .setRotation(qo(q))
        .setAngularDamping(kind === 'log' ? 0.35 : 0.1)
        .setLinearDamping(0.02);
    if (kind === 'boulder') d.setCcdEnabled(true);
    const rb = this.w.createRigidBody(d);
    let c: RAPIER.ColliderDesc;
    if (kind === 'log')
      c = R.ColliderDesc.cylinder(dims[1] / 2, dims[0])
        .setDensity(600)
        .setFriction(0.75);
    else if (kind === 'stone')
      c = R.ColliderDesc.cuboid(dims[0] / 2, dims[1] / 2, dims[2] / 2)
        .setDensity(2100)
        .setFriction(0.8);
    else if (kind === 'boulder')
      c = R.ColliderDesc.ball(dims[0])
        .setMass(opt.mass ?? 200)
        .setFriction(0.8);
    else if (kind === 'bell')
      c = R.ColliderDesc.cylinder(dims[1] / 2, dims[0])
        .setMass(90)
        .setFriction(0.4);
    else
      c = R.ColliderDesc.capsule(dims[1], dims[0])
        .setMass(opt.mass ?? 80)
        .setFriction(0)
        .setFrictionCombineRule(R.CoefficientCombineRule.Min);
    c.setRestitution(0).setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(250);
    const col = this.w.createCollider(c, rb);
    const b: Body = {
      slot: this.bodies.length,
      id,
      parent,
      kind,
      dims,
      born: this.tick,
      died: Infinity,
      frame,
      cut: opt.cut ?? [false, false],
      size: opt.size,
      rb,
      col,
      home: p,
      up0: rot(q, [0, 1, 0]),
      shifted: false,
      load: 0,
      crush: 0,
      rest: new Map(),
      fresh: null,
      sustain: 0,
      gone: false,
    };
    this.bodies.push(b);
    this.byCol.set(col.handle, b);
    this.out.bodies.push(this.meta(b));
    return b;
  }
  private meta(b: Body): BodyMeta {
    return {
      slot: b.slot,
      id: b.id,
      parent: b.parent,
      kind: b.kind,
      dims: b.dims,
      born: b.born,
      died: b.died,
      frame: b.frame,
      cut: b.cut,
      size: b.size,
    };
  }

  private link(id: string, a: Body | null, b: Body, at: V3, kind: Link['kind']): Link {
    const pose = (o: Body | null): [V3, Q4] =>
      o
        ? [arr(o.rb.translation()), qa(o.rb.rotation())]
        : [
            [0, 0, 0],
            [0, 0, 0, 1],
          ];
    const [ta, qA] = pose(a),
      [tb, qB] = pose(b),
      t = kind === 'hook' ? { k: 0, limit: this.T.bellHook } : this.T[kind];
    const l: Link = {
      id,
      a,
      b,
      pa: rot(qinv(qA), sub(at, ta)),
      pb: rot(qinv(qB), sub(at, tb)),
      fa: qinv(qA),
      fb: qinv(qB),
      k: t.k,
      limit: t.limit,
      joint: null!,
      over: 0,
      kind,
    };
    this.attach(l);
    this.links.push(l);
    return l;
  }
  private attach(l: Link) {
    const j = this.w.createImpulseJoint(this.R.JointData.spherical(v(l.pa), v(l.pb)), l.a ? l.a.rb : this.ground, l.b.rb, true);
    // Rapier 0.21 hands ball joints back under the wrong wrapper class, so motors are set on the raw joint set.
    const raw = (j as unknown as { rawSet: RawJoints }).rawSet;
    j.setLocalFrame1(v(l.pa), qo(l.fa));
    j.setLocalFrame2(v(l.pb), qo(l.fb));
    j.setContactsEnabled(false);
    if (l.k)
      for (const ax of [3, 4, 5]) {
        raw.jointConfigureMotorModel(j.handle, ax, 1);
        raw.jointConfigureMotorPosition(j.handle, ax, 0, l.k, l.k * 0.04);
      }
    l.joint = j;
  }
  /** Bending load carried by a fastening: spring stiffness times measured flex. */
  flex(l: Link): number {
    const qA: Q4 = l.a ? qa(l.a.rb.rotation()) : [0, 0, 0, 1],
      qB = qa(l.b.rb.rotation());
    const r = qmul(qinv(qmul(qA, l.fa)), qmul(qB, l.fb));
    return 2 * Math.asin(Math.min(1, Math.hypot(r[0], r[1], r[2]))) * l.k;
  }
  private emit(type: EvType, id: string, observed: string, pos: V3, extra: Partial<SimEvent> = {}) {
    this.out.events.push({ tick: this.tick, type, id, observed, pos, contacts: [], ...extra });
  }
  private touching(b: Body): string[] {
    const s: string[] = [];
    this.w.contactPairsWith(b.col, (o) => {
      const t = this.byCol.get(o.handle);
      if (t && s.length < 6) s.push(t.id);
    });
    return s;
  }

  step() {
    if (this.ended) return;
    const s = this.s,
      t = timeOf(this.tick);
    for (const g of s.groups)
      for (let i = 0; i < g.count; i++) if (Math.round(g.t * HZ) + SETTLE + Math.floor(i / 3) * 24 === this.tick) this.spawn(i);
    s.impacts.forEach((im, i) => {
      if (Math.round((im.t - im.flight) * HZ) + SETTLE === this.tick) this.launch(im, i);
    });
    for (const r of this.raiders) this.drive(r);
    this.w.step(this.eq);
    this.tick++;
    this.readContacts();
    this.readLinks();
    const broke = this.breaks.length > 0;
    for (const f of this.breaks) f();
    this.breaks.length = 0;
    if (this.tick % 12 === 0 || broke) this.rebuildNav();
    this.think();
    if (this.tick % SAMPLE === 0) this.watchShifts();
    this.judge(t + 1 / HZ);
    if (this.tick % SAMPLE === 0 || this.forceFrame) {
      this.frame();
      this.forceFrame = false;
    }
    if (this.result && this.tick >= this.result.tick + AFTERMATH) {
      this.ended = true;
      if (this.tick % SAMPLE) this.frame();
    }
  }

  // ---- damage ----
  private readContacts() {
    const dt = 1 / HZ;
    for (const b of this.bodies) {
      if (b.gone) continue;
      b.fresh = null;
      b.crush = 0;
      b.load *= 0.9;
    }
    this.eq.drainContactForceEvents((e) => {
      const a = this.byCol.get(e.collider1()),
        b = this.byCol.get(e.collider2()),
        F = e.totalForceMagnitude(),
        dir = arr(e.maxForceDirection());
      const hit = (x: Body | undefined, y: Body | undefined, oc: number) => {
        if (!x || x.gone) return;
        const r0 = x.rest.get(oc),
          was = r0 && this.tick - r0.t < 4 ? r0.F : 0,
          J = Math.max(0, F - was) * dt;
        x.rest.set(oc, { F: was + (F - was) * 0.25, t: this.tick });
        const axis = rot(qa(x.rb.rotation()), x.kind === 'stone' ? [1, 0, 0] : [0, 1, 0]);
        const along = Math.abs(dir[0] * axis[0] + dir[1] * axis[1] + dir[2] * axis[2]),
          perp = x.kind === 'log' ? Math.sqrt(Math.max(0, 1 - along * along)) * 0.95 + 0.05 : 1;
        if (y) x.crush += was * perp;
        if (!x.fresh || J * perp > x.fresh.J * x.fresh.perp)
          x.fresh = { J, perp, at: this.contactAt(x, y), by: y ? y.id : 'ground' };
      };
      hit(a, b, e.collider2());
      hit(b, a, e.collider1());
    });
    for (const b of this.bodies) {
      if (b.gone) continue;
      const f = b.fresh;
      if (b.kind === 'raider') {
        if (f && f.by !== 'ground') this.shove(b, f);
        continue;
      }
      if (b.kind === 'bell') {
        if (f && this.hook && f.J > this.hook.limit) {
          const h = this.hook,
            by = f.by;
          this.breaks.push(() => this.release(h, by, f.J));
        }
        continue;
      }
      if (b.kind === 'boulder') continue;
      const log = b.kind === 'log',
        lim = (log ? this.T.splitLog : this.T.splitStone) * (b.frame ? 1.25 : 1),
        crushLim = log ? this.T.crushLog : this.T.crushStone;
      const hitJ = f ? f.J * f.perp : 0;
      b.load = Math.max(b.load, hitJ / lim, b.crush / crushLim);
      b.sustain = b.crush > crushLim ? b.sustain + 1 : 0;
      if (this.tick < 20) continue;
      if (f && hitJ > lim) this.breaks.push(() => this.split(b, f.at, f.by, f.J, false));
      else if (b.sustain > this.T.overloadTicks) {
        const at = arr(b.rb.translation()),
          F = b.crush;
        this.breaks.push(() => this.split(b, at, this.touching(b)[0] ?? 'ground', F, true));
      }
    }
  }
  private contactAt(x: Body, y: Body | undefined): V3 {
    let p: V3 | null = null;
    if (y && !y.gone)
      this.w.contactPair(x.col, y.col, (m) => {
        if (!p && m.numSolverContacts() > 0) {
          const c = m.solverContactPoint(0);
          if (c) p = arr(c);
        }
      });
    return p ?? (y ? arr(y.rb.translation()) : arr(x.rb.translation()));
  }
  private readLinks() {
    for (const l of this.links) {
      if (l.kind === 'hook') continue;
      const q = this.flex(l) / l.limit;
      l.b.load = Math.max(l.b.load, q);
      if (l.a) l.a.load = Math.max(l.a.load, q);
      // a fastening stronger than the wood moves the failure into the wood
      const M = q * l.limit,
        thin = (b: Body) => this.T.bendLog * (b.dims[0] < 0.18 ? 0.8 : 1);
      if (this.tick > 20 && l.limit > this.T.bendLog) {
        const w = [l.b, l.a].find((b) => b && !b.frame && b.kind === 'log' && !b.gone && b.dims[1] > 1.9 && M > thin(b));
        if (w) {
          const at = add(arr(l.b.rb.translation()), rot(qa(l.b.rb.rotation()), l.pb));
          this.breaks.push(() => this.split(w, at, w.fresh?.by ?? 'bending', M, false, true));
          continue;
        }
      }
      l.over = q > this.T.sustained ? l.over + 1 : 0;
      if (this.tick > 20 && (q > 1 || l.over > this.T.sustainedTicks))
        this.breaks.push(() => this.release(l, l.b.fresh?.by ?? l.a?.fresh?.by ?? null, q * l.limit));
    }
  }
  private release(l: Link, by: string | null, load: number) {
    const i = this.links.indexOf(l);
    if (i < 0) return;
    this.links.splice(i, 1);
    this.w.removeImpulseJoint(l.joint, true);
    this.forceFrame = true;
    const pos = add(arr(l.b.rb.translation()), rot(qa(l.b.rb.rotation()), l.pb));
    if (l.b.frame) this.damaged = true;
    if (l.kind === 'hook') {
      this.hook = null;
      this.bellLost = 'The bell broke loose';
      this.emit('bell-detached', 'bell', 'Bell detached from its beam', pos, {
        contacts: this.touching(l.b),
        inferred: by ? `Hit by ${label(by)}` : undefined,
        power: load,
      });
      return;
    }
    const A = l.a ? label(l.a.id) : 'the ground';
    this.emit('release', l.b.id, `Fastening released: ${label(l.b.id)} from ${A}`, pos, {
      other: l.a?.id ?? 'ground',
      contacts: this.touching(l.b),
      power: load,
      inferred:
        l.over > this.T.sustainedTicks
          ? 'Held too much bending load for too long'
          : by && by !== 'ground'
            ? `Bending load after ${label(by)} made contact`
            : 'Bending load passed along the structure',
    });
  }
  /** Retire the body, spawn two matching halves, carry motion across and move surviving joints to the correct half. */
  private split(b: Body, at: V3, by: string, power: number, slow: boolean, bent = false) {
    if (b.gone) return;
    const ax = b.kind === 'log' ? 1 : 0,
      L = b.dims[ax],
      p = arr(b.rb.translation()),
      q = qa(b.rb.rotation()),
      local = rot(qinv(q), sub(at, p))[ax];
    const zones =
      b.kind === 'log'
        ? L > 1.9
          ? [0.12, 0.4, 0.6, 0.88]
          : L > 0.9
            ? [0.5]
            : []
        : L > 0.8
          ? [0.3, 0.5, 0.7]
          : L > 0.5
            ? [0.5]
            : [];
    if (!zones.length) return;
    let cut = zones[0] * L - L / 2;
    for (const z of zones) {
      const c = z * L - L / 2;
      if (Math.abs(c - local) < Math.abs(cut - local)) cut = c;
    }
    const lv = arr(b.rb.linvel()),
      wv = arr(b.rb.angvel()),
      near = this.touching(b);
    b.gone = true;
    b.died = this.tick;
    this.byCol.delete(b.col.handle);
    const mine = this.links.filter((l) => l.a === b || l.b === b);
    for (const l of mine) this.w.removeImpulseJoint(l.joint, true);
    this.w.removeRigidBody(b.rb);
    const half = (lo: number, hi: number, tag: string, cutEnds: [boolean, boolean]): [Body, number] => {
      const mid = (lo + hi) / 2,
        off: V3 = ax === 1 ? [0, mid, 0] : [mid, 0, 0],
        o = rot(q, off),
        dims = [...b.dims] as V3;
      dims[ax] = hi - lo;
      const n = this.make(b.id + tag, b.id, b.kind, dims, add(p, o), q, b.frame, { cut: cutEnds });
      n.home = add(p, o);
      n.shifted = true;
      n.rb.setLinvel(
        {
          x: lv[0] + wv[1] * o[2] - wv[2] * o[1],
          y: lv[1] + wv[2] * o[0] - wv[0] * o[2],
          z: lv[2] + wv[0] * o[1] - wv[1] * o[0],
        },
        true,
      );
      n.rb.setAngvel(v(wv), true);
      return [n, mid];
    };
    const [lo, ml] = half(-L / 2, cut, 'a', [b.cut[0], true]),
      [hi, mh] = half(cut, L / 2, 'b', [true, b.cut[1]]);
    for (const l of mine) {
      const isA = l.a === b,
        anchor = isA ? l.pa : l.pb,
        low = anchor[ax] < cut,
        n = low ? lo : hi,
        moved = [...anchor] as V3;
      moved[ax] -= low ? ml : mh;
      if (isA) {
        l.a = n;
        l.pa = moved;
      } else {
        l.b = n;
        l.pb = moved;
      }
      this.attach(l);
    }
    if (b.frame) this.damaged = true;
    this.out.bodies.push(this.meta(b));
    this.forceFrame = true;
    const stone = b.kind === 'stone',
      chip = stone && Math.min(lo.dims[0], hi.dims[0]) / L < 0.35;
    this.emit(
      stone ? 'fracture' : 'split',
      b.id,
      `${label(b.id)} ${stone ? (chip ? 'chipped' : 'cracked in two') : 'split'}`,
      add(p, rot(q, ax === 1 ? [0, cut, 0] : [cut, 0, 0])),
      {
        other: by,
        contacts: near,
        power,
        inferred: bent
          ? 'Bent past its limit, the fastening held'
          : slow
            ? `Crushed under sustained load (${label(by)} in contact)`
            : `Struck by ${label(by)}`,
      },
    );
    for (const r of this.raiders) if (dist(arr(r.b.rb.translation()), p) < 3) r.stress += 0.5;
  }
  private watchShifts() {
    for (const b of this.bodies) {
      if (b.gone || b.shifted || (b.kind !== 'log' && b.kind !== 'stone')) continue;
      const p = arr(b.rb.translation()),
        up = rot(qa(b.rb.rotation()), [0, 1, 0]),
        tilt = up[0] * b.up0[0] + up[1] * b.up0[1] + up[2] * b.up0[2];
      if (dist(p, b.home) > 0.18 || tilt < 0.97) {
        b.shifted = true;
        this.emit('shift', b.id, `${label(b.id)} ${b.home[1] - p[1] > 0.3 ? 'dropped' : tilt < 0.97 ? 'tipped' : 'slid'}`, p, {
          contacts: this.touching(b),
        });
      }
    }
  }
  private launch(im: Scenario['impacts'][number], i: number) {
    const T = im.flight,
      vel: V3 = [
        (im.target[0] - im.from[0]) / T,
        (im.target[1] - im.from[1]) / T + 0.5 * 9.81 * T,
        (im.target[2] - im.from[2]) / T,
      ];
    const b = this.make(
      `boulder-${++this.nImpact}`,
      null,
      'boulder',
      [Math.cbrt(im.mass / 200) * 0.32, 0, 0],
      im.from,
      [0, 0, 0, 1],
      false,
      { mass: im.mass },
    );
    b.rb.setLinvel(v(vel), true);
    this.emit('impact', b.id, `Boulder ${String(i + 1).padStart(2, '0')} launched, ${im.mass} kg`, im.from, { power: im.mass });
  }

  // ---- navigation ----
  private rebuildNav() {
    const solids: Solid[] = [];
    for (const b of this.bodies) {
      if (b.gone || b.kind === 'raider') continue;
      const p = arr(b.rb.translation());
      if (p[1] > 8 || p[1] < -3) continue;
      const q = qa(b.rb.rotation()),
        lv = b.rb.linvel(),
        sp = Math.hypot(lv.x, lv.y, lv.z),
        h: V3 =
          b.kind === 'stone'
            ? [b.dims[0] / 2, b.dims[1] / 2, b.dims[2] / 2]
            : b.kind === 'boulder'
              ? [b.dims[0] * 0.8, b.dims[0] * 0.8, b.dims[0] * 0.8]
              : [b.dims[0] * 0.9, b.dims[1] / 2, b.dims[0] * 0.9];
      solids.push({
        c: p,
        h,
        ax: [rot(q, [1, 0, 0]), rot(q, [0, 1, 0]), rot(q, [0, 0, 1])],
        id: b.id,
        moving: b.kind !== 'bell' && sp > 0.8,
        fixed: false,
      });
    }
    this.nav.crowd.fill(0);
    for (const r of this.raiders) {
      const p = r.b.rb.translation(),
        c = this.nav.cell(p.x, p.z);
      if (c < 0) continue;
      for (let dj = -2; dj <= 2; dj++)
        for (let di = -2; di <= 2; di++) {
          const m = c + dj * this.nav.w + di;
          if (m >= 0 && m < this.nav.n) this.nav.crowd[m] += 0.35;
        }
    }
    if (this.nav.rebuild(solids, this.tick)) this.navChangedAt = this.tick;
  }
  private note(r: Raider, state: AgentState, reason: string, route = false) {
    if (r.state === state && r.reason === reason && !route) return;
    r.state = state;
    r.reason = reason;
    let pts: number[] | null = null;
    if (route) {
      pts = [];
      for (let i = r.pi; i < r.path.length; i += i + 3 < r.path.length ? 3 : 1) {
        const c = r.path[i];
        pts.push(this.nav.x(c), this.nav.height[c] + 0.08, this.nav.z(c));
      }
    }
    this.out.notes.push({ tick: this.tick, id: r.b.id, state, reason, route: pts });
  }
  private plan(r: Raider) {
    const p = r.b.rb.translation(),
      n = this.nav,
      B = this.s.bell,
      e = this.s.entry;
    const had = r.ok,
      first = r.plannedAt < 0,
      oldPath = r.path,
      oldCost = r.pathCost;
    let blockedBy: string | null = null;
    for (let i = r.pi; i < oldPath.length; i++)
      if (n.blocked[r.size][oldPath[i]] || (i > r.pi && !n.passable(oldPath[i - 1], oldPath[i], r.size))) {
        const w = n.lastBlocker[oldPath[i]];
        blockedBy = n.names[w] ?? 'debris';
        break;
      }
    const out = r.state === 'retreat';
    const res = out
      ? n.path(p.x, p.z, (e.x0 + e.x1) / 2 + ((r.seed % 5) - 2), e.z1 - 0.8, 0.8, r.size, r.seed)
      : n.path(p.x, p.z, B[0], B[2], 1.05, r.size, r.seed);
    const prevPlan = r.plannedAt;
    r.plannedAt = this.tick;
    r.pathCost = res.cost;
    if (out) {
      r.path = res.cells;
      r.pi = 0;
      r.ok = res.ok;
      return;
    }
    if (had && !blockedBy && res.ok && !first && oldPath.length) {
      let left = 0;
      for (let i = r.pi + 1; i < oldPath.length; i++) left += n.passable(oldPath[i - 1], oldPath[i], r.size) ? 1.2 : 99;
      if (res.cost > left * 0.7 || left < 8) return; // keep the current route unless the new one is clearly better
    }
    r.path = res.cells;
    r.pi = 0;
    r.ok = res.ok;
    if (first) {
      this.note(
        r,
        res.ok ? 'seek' : 'wait',
        res.ok ? 'Found a route to the bell' : 'No way through yet, moving up to wait',
        true,
      );
      return;
    }
    if (res.ok) {
      let via: string | null = null;
      for (const c of res.cells)
        if (n.lastBlockTick[c] >= prevPlan - 12 && n.lastBlockTick[c] >= 0 && !n.blocked[r.size][c]) {
          const w = n.names[n.lastBlocker[c]];
          if (w && /^(post|beam|stone)/.test(w)) {
            via = w;
            break;
          }
        }
      const why = blockedBy
        ? `${label(blockedBy)} closed the old route`
        : via
          ? `An opening appeared near ${label(via)}`
          : had
            ? 'Found a shorter route'
            : 'A route opened';
      this.note(r, 'seek', why, true);
      if (this.tick - r.told > 90) {
        r.told = this.tick;
        this.emit('reroute', r.b.id, `${label(r.b.id)} changed route`, arr(p), {
          other: blockedBy ?? via ?? undefined,
          inferred: why,
        });
      }
    } else if (had) {
      const why = blockedBy ? `${label(blockedBy)} blocked the way, no other route` : 'No route to the bell';
      this.note(r, 'wait', why, true);
      if (this.tick - r.lost > 300) {
        r.lost = this.tick;
        this.emit('blocked', r.b.id, `${label(r.b.id)} has no route`, arr(p), { other: blockedBy ?? undefined, inferred: why });
      }
    } else if (Math.abs(res.cost - oldCost) > 4) this.note(r, 'wait', r.reason, true);
  }

  // ---- raiders ----
  private spawn(k: number) {
    const e = this.s.entry,
      i = this.spawned++,
      h = (n: number) => hash(this.bp.seed + i * 17, n),
      size = h(1) < 0.35 ? 1 : 0,
      r = RADII[size],
      hh = size ? 0.62 : 0.6,
      mass = size ? 112 : 78;
    const cols = 6,
      w = (e.x1 - e.x0) / cols,
      x = e.x0 + w * ((i % cols) + 0.5),
      z = e.z0 + 0.5 + (Math.floor(i / cols) % Math.max(1, Math.floor((e.z1 - e.z0) / 0.9))) * 0.9;
    const b = this.make(
      `raider-${i + 1}`,
      null,
      'raider',
      [r, hh, r],
      [x, hh + r + 0.02 + Math.floor(k / 60) * 2, z],
      [0, 1, 0, 0],
      false,
      { mass, size },
    );
    b.rb.lockRotations(true, true);
    b.rb.setLinearDamping(0);
    this.raiders.push({
      i,
      b,
      size,
      r,
      hh,
      mass,
      state: 'seek',
      seed: Math.floor(h(2) * 1e6),
      path: [],
      pi: 0,
      ok: false,
      pathCost: 0,
      next: this.tick + 1,
      decide: 18 + Math.floor(h(3) * 30),
      plannedAt: -1,
      cap: 0,
      stress: 0,
      nerve: 2.6 + h(4) * 2.4,
      tired: 0,
      stuck: 0,
      px: x,
      pz: z,
      since: this.tick,
      from: null,
      yaw: Math.PI,
      side: i % 2 ? 1 : -1,
      reason: '',
      air: 0,
      told: -999,
      lost: -999,
    });
    this.emit('spawn', b.id, `${label(b.id)} entered the yard`, [x, 0, z]);
  }
  private drive(r: Raider) {
    const rb = r.b.rb,
      p = rb.translation(),
      lv = rb.linvel();
    if (r.state === 'fallen') return;
    if (r.state === 'recovering') {
      const u = Math.min(1, (this.tick - r.since) / 42),
        f = r.from!,
        s = u * u * (3 - 2 * u),
        q1 = yawQ(r.yaw);
      let d = 0;
      for (let k = 0; k < 4; k++) d += f.q[k] * q1[k];
      const q = f.q.map((x, k) => x * (1 - s) + (d < 0 ? -q1[k] : q1[k]) * s) as Q4,
        m = Math.hypot(...q);
      rb.setRotation(qo(q.map((x) => x / m) as Q4), true);
      const c = this.nav.cell(p.x, p.z),
        g = c < 0 ? 0 : this.nav.height[c];
      rb.setTranslation({ x: p.x, y: f.p[1] * (1 - s) + (g + r.hh + r.r + 0.02) * s, z: p.z }, true);
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      if (u >= 1) {
        rb.lockRotations(true, true);
        r.b.col.setFriction(0);
        r.next = this.tick;
        r.plannedAt = -1;
        r.ok = false;
        const go = r.stress > r.nerve;
        this.emit('recover', r.b.id, `${label(r.b.id)} got back up`, arr(p));
        this.note(r, go ? 'retreat' : 'seek', go ? 'Lost their nerve' : 'Back on their feet');
        if (go)
          this.emit('retreat', r.b.id, `${label(r.b.id)} is retreating`, arr(p), { inferred: 'Too many falls and near misses' });
      }
      return;
    }
    const n = this.nav,
      here = n.cell(p.x, p.z),
      feet = p.y - r.hh - r.r;
    let wx = 0,
      wz = 0,
      hop = false;
    const B = this.s.bell,
      db = Math.hypot(p.x - B[0], p.z - B[2]);
    if (r.path.length && here >= 0) {
      // rejoin the route at the closest point ahead, so cutting a corner or being shoved never sends anyone back
      let near = 1e9;
      for (let k = r.pi, e = Math.min(r.path.length - 1, r.pi + 24); k <= e; k++) {
        const d = Math.hypot(n.x(r.path[k]) - p.x, n.z(r.path[k]) - p.z);
        if (d < near - 1e-6) {
          near = d;
          r.pi = k;
        }
      }
      if (near < CELL * 1.3 && r.pi < r.path.length - 1) r.pi++;
      let look = r.pi;
      for (let k = r.pi + 1; k <= Math.min(r.path.length - 1, r.pi + 14); k += 2) {
        if (n.clear(here, r.path[k], r.size)) look = k;
        else break;
      }
      const c = r.path[look],
        dx = n.x(c) - p.x,
        dz = n.z(c) - p.z,
        d = Math.hypot(dx, dz),
        last = look === r.path.length - 1;
      const stop = last && (r.ok ? (r.state !== 'retreat' && db < 1.15) || d < 0.2 : d < 2.6);
      if (!stop && d > 0.02) {
        wx = dx / d;
        wz = dz / d;
      }
      const nc = r.path[Math.min(r.pi + 1, r.path.length - 1)];
      hop = Math.max(n.height[r.path[r.pi]], n.height[nc]) > feet + 0.06 && !!(wx || wz);
    }
    let sp = (r.size ? 0.88 : 1) * this.speed * (0.92 + (r.seed % 17) / 100) * Math.max(0.65, 1 - r.tired * 0.012),
      ax = 0,
      az = 0;
    for (const o of this.raiders) {
      if (o === r) continue;
      const q = o.b.rb.translation(),
        dx = p.x - q.x,
        dz = p.z - q.z,
        d = Math.hypot(dx, dz),
        min = r.r + o.r + 0.22;
      if (d > 1.5 || d < 1e-3) continue;
      if (d < min) {
        const f = (min - d) / min;
        ax += (dx / d) * f * 2.2;
        az += (dz / d) * f * 2.2;
      }
      const ahead = -(dx * wx + dz * wz) / d;
      if (ahead > 0.75 && d < 1.0) {
        const ov = o.b.rb.linvel(),
          lead = ov.x * wx + ov.z * wz;
        sp = Math.min(sp, Math.max(0.5, lead + (d - min) * 2));
      }
    }
    if (r.stuck > 0) {
      r.stuck--;
      const t = wx;
      wx = wx * 0.4 - wz * r.side * 0.9;
      wz = wz * 0.4 + t * r.side * 0.9;
    }
    const tx = wx * sp + ax,
      tz = wz * sp + az;
    let ix = (tx - lv.x) * r.mass * 0.35,
      iz = (tz - lv.z) * r.mass * 0.35;
    const m = Math.hypot(ix, iz),
      cap = (r.size ? 900 : 620) / HZ;
    if (m > cap) {
      ix *= cap / m;
      iz *= cap / m;
    }
    rb.applyImpulse({ x: ix, y: 0, z: iz }, true);
    if (hop && lv.y < 1.2) rb.setLinvel({ x: rb.linvel().x, y: 1.9, z: rb.linvel().z }, true);
    const hs = Math.hypot(lv.x, lv.z);
    if (hs > 0.5) {
      let d = Math.atan2(lv.x, lv.z) - r.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      r.yaw += d * 0.15;
    } else if (r.state === 'capture') {
      let d = Math.atan2(B[0] - p.x, B[2] - p.z) - r.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      r.yaw += d * 0.1;
    }
    rb.setRotation(qo(yawQ(r.yaw)), true);
    r.tired = Math.max(0, r.tired + (hs > 1.4 ? 1 : -0.5) / HZ);
    if (this.tick % 60 === r.i % 60) {
      if ((wx || wz) && r.ok && Math.hypot(p.x - r.px, p.z - r.pz) < 0.15) {
        r.stuck = 35;
        r.side = -r.side;
        r.next = Math.min(r.next, this.tick + 5);
      }
      r.px = p.x;
      r.pz = p.z;
    }
    r.air = lv.y < -3.2 ? r.air + 1 : 0;
    if (r.air > 4) this.topple(r, 'Lost footing and fell', null);
  }
  private shove(b: Body, f: NonNullable<Body['fresh']>) {
    const r = this.raiders.find((x) => x.b === b)!;
    if (r.state === 'fallen' || r.state === 'recovering') return;
    const o = this.bodies.find((x) => !x.gone && x.id === f.by);
    if (!o || o.kind === 'raider') return;
    const lv = o.rb.linvel(); // walking into something still is not a blow
    if (f.J > r.mass * this.T.balance && Math.hypot(lv.x, lv.y, lv.z) > 0.9)
      this.breaks.push(() => this.topple(r, `Knocked over by ${label(f.by)}`, f.by));
  }
  private topple(r: Raider, why: string, by: string | null) {
    if (r.state === 'fallen') return;
    const rb = r.b.rb,
      p = arr(rb.translation());
    if (r.cap > 0.25)
      this.emit('capture-lost', r.b.id, `${label(r.b.id)} lost the bell after ${r.cap.toFixed(1)} s`, p, {
        other: by ?? undefined,
        inferred: why,
      });
    r.cap = 0;
    r.since = this.tick;
    r.stress += 1;
    r.path = [];
    r.ok = false;
    rb.lockRotations(false, true);
    r.b.col.setFriction(0.8);
    const lv = rb.linvel();
    rb.applyTorqueImpulse({ x: r.mass * (0.35 + lv.z * 0.1), y: 0, z: -r.mass * (0.1 * r.side + lv.x * 0.1) }, true);
    this.emit('fall', r.b.id, `${label(r.b.id)} went down`, p, {
      other: by ?? undefined,
      inferred: why,
      contacts: this.touching(r.b),
    });
    this.note(r, 'fallen', why);
    for (const o of this.raiders) if (o !== r && dist(arr(o.b.rb.translation()), p) < 3) o.stress += 0.35;
  }
  /** Test hook and sandbox tool: knock a raider down. */
  knock(i: number) {
    const r = this.raiders[i];
    if (r) this.topple(r, 'Pushed by a test', null);
  }

  private think() {
    const B = this.s.bell,
      bp = arr(this.bell.rb.translation());
    for (const r of this.raiders) {
      const rb = r.b.rb,
        p = arr(rb.translation());
      if (r.state === 'fallen') {
        const lv = rb.linvel();
        if (this.tick - r.since > 80 && (this.tick + r.i) % 12 === 0 && Math.hypot(lv.x, lv.y, lv.z) < 0.5) {
          const c = this.nav.cell(p[0], p[2]);
          if (c < 0 || this.nav.blocked[r.size][c] || p[1] > this.nav.height[c] + 1.2) continue;
          const y = this.nav.height[c] + r.hh + r.r + 0.04,
            hit = this.w.intersectionWithShape(
              { x: p[0], y, z: p[2] },
              { x: 0, y: 0, z: 0, w: 1 },
              new this.R.Capsule(r.hh, r.r * 0.9),
              undefined,
              undefined,
              r.b.col,
            );
          if (!hit) {
            r.from = { p, q: qa(rb.rotation()) };
            r.since = this.tick;
            this.note(r, 'recovering', 'Clear ground, standing up');
          }
        }
        continue;
      }
      if (r.state === 'recovering') continue;
      if (this.tick >= r.next) {
        const stale = r.plannedAt < this.navChangedAt;
        if (r.state !== 'capture' && (stale || r.plannedAt < 0 || this.tick - r.plannedAt > 150)) this.plan(r);
        r.next = this.tick + r.decide;
      }
      if (r.state === 'retreat') continue;
      const inRing = Math.hypot(p[0] - B[0], p[2] - B[2]) <= this.s.ring && Math.abs(p[1] - r.hh - r.r - B[1]) < 1;
      let reach = inRing;
      if (inRing && !this.bellLost) {
        const o: V3 = [p[0], p[1] + 0.35, p[2]],
          d = sub(bp, o),
          L = Math.hypot(...d);
        const hit = this.w.castRay(
          new this.R.Ray(v(o), v(d.map((x) => x / L) as V3)),
          L,
          true,
          undefined,
          undefined,
          undefined,
          undefined,
          (c) => {
            const t = this.byCol.get(c.handle);
            return !(t && (t.kind === 'raider' || t.frame));
          },
        );
        if (hit) reach = false;
      }
      if (reach && !this.result) {
        if (r.cap === 0) {
          this.emit('capture-start', r.b.id, `${label(r.b.id)} reached the bell`, p);
          this.note(r, 'capture', 'Holding the bell');
        }
        r.cap += 1 / HZ;
      } else if (r.cap > 0 && !this.result) {
        const why = inRing ? 'Reach to the bell was obstructed' : 'Left the marked ring';
        if (r.cap > 0.25)
          this.emit('capture-lost', r.b.id, `${label(r.b.id)} lost the bell after ${r.cap.toFixed(1)} s`, p, { inferred: why });
        r.cap = 0;
        this.note(r, 'seek', why);
      }
      r.b.load = r.cap / this.T.capture;
    }
    for (const r of this.raiders) r.b.load = r.cap / this.T.capture;
  }
  private judge(t: number) {
    if (this.result || (!this.s.objective && !Number.isFinite(this.s.duration))) return;
    const done = (won: boolean, reason: string, id = 'bell') => {
      const frameIntact = !this.damaged,
        spent =
          this.bp.pieces.reduce((a, p) => a + SPEC[p.kind].cost, 0) +
          this.bp.fastenings.reduce((a, f) => a + (f.kind === 'iron' ? 2 : 1), 0);
      this.result = {
        won,
        reason,
        tick: this.tick,
        frameIntact,
        stars: won && this.s.objective ? 1 + (spent <= this.s.thrift ? 1 : 0) + (frameIntact ? 1 : 0) : 0,
      };
      this.emit(won ? 'win' : 'lose', id, reason, arr(this.bell.rb.translation()));
      this.forceFrame = true;
    };
    if (this.s.objective) {
      const cap = this.raiders.find((r) => r.cap >= this.T.capture - 1e-6);
      if (cap) {
        this.emit('captured', cap.b.id, `${label(cap.b.id)} held the bell for 3 seconds`, arr(cap.b.rb.translation()));
        return done(false, `${label(cap.b.id)} captured the bell`, cap.b.id);
      }
      if (this.bellLost) return done(false, this.bellLost);
      if (this.bell.rb.translation().y < this.s.bell[1] + this.s.markY) {
        this.emit('bell-fell', 'bell', 'Bell dropped below the marked height', arr(this.bell.rb.translation()));
        return done(false, 'The bell dropped below the marked height');
      }
    }
    if (t >= this.s.duration - 1e-6) done(true, this.s.objective ? 'The bell still stands' : 'Run complete');
  }

  private frame() {
    const n = this.bodies.length,
      xf = new Float32Array(n * STRIDE),
      prev = this.last;
    for (let i = 0; i < n; i++) {
      const b = this.bodies[i],
        o = i * STRIDE;
      if (b.gone) {
        if (prev && i < prev.n) xf.set(prev.xf.subarray(o, o + STRIDE), o);
        continue;
      }
      const p = b.rb.translation(),
        q = b.rb.rotation();
      xf[o] = p.x;
      xf[o + 1] = p.y;
      xf[o + 2] = p.z;
      xf[o + 3] = q.x;
      xf[o + 4] = q.y;
      xf[o + 5] = q.z;
      xf[o + 6] = q.w;
      xf[o + 7] = Math.min(1, b.load);
    }
    this.last = { tick: this.tick, n, xf };
    this.out.frames.push({ ...this.last });
  }
  private last: Frame | null = null;
  drain() {
    const o = this.out;
    this.out = { bodies: [], frames: [], events: [], notes: [] };
    return o;
  }
  stats() {
    let awake = 0;
    for (const b of this.bodies) if (!b.gone && !b.rb.isSleeping()) awake++;
    return { bodies: this.bodies.filter((b) => !b.gone).length, awake, joints: this.links.length };
  }
  free() {
    this.eq.free();
    this.w.free();
  }
}
interface RawJoints {
  jointConfigureMotorModel(h: number, axis: number, model: number): void;
  jointConfigureMotorPosition(h: number, axis: number, target: number, k: number, c: number): void;
}
