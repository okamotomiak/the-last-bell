// A single damped bending mode over a rigid chord. Game units, not an
// engineering solver. Keep the end joints seated and drive cable anchors
// from the same deflection recorded for the mesh.
import type { Body, Link, Simulation } from './sim.ts';
import type { V3 } from './model.ts';
import { add, sub, mul, rot, qinv, len, clamp, v, arr, dot } from './math.ts';
import { HZ } from './tune.ts';

export type Bow = [x: number, y: number, z: number, crack: number];
// Outside each bearing the end stock stays straight.
export const bowAt = (u: number) => Math.max(0, 1 - 6.25 * u * u) ** 2;
export type Timber = {
  force: V3;
  mean: V3;
  bend: V3;
  vel: V3;
  set: V3;
  crack: number;
  demand: number;
};
const zero = (): V3 => [0, 0, 0];
function eligible(b: Body) {
  return (
    !b.frame &&
    !b.gone &&
    !b.parent &&
    !b.fitting &&
    (b.type === 'post' || b.type === 'beam' || b.type === 'brace' || b.type === 'plank') &&
    (b.kind === 'log' || b.kind === 'board') &&
    b.dims[b.kind === 'log' ? 1 : 0] > 0.9 && !b.rb.isFixed()
  );
}
function state(b: Body) {
  return (b.timber ??= { force: zero(), mean: zero(), vel: zero(), bend: zero(), set: zero(), crack: 0, demand: 0 });
}
export function restoreBend(b: Body, warp?: Bow) {
  if (!warp || !eligible(b)) return;
  const t = state(b);
  t.bend = t.set = [warp[0], warp[1], warp[2]];
  t.crack = warp[3];
}
export function retained(b: Body): Bow | undefined {
  const t = b.timber;
  if (t && (t.crack > 0.001 || len(t.set) > 0.001)) return [...t.set, t.crack];
}
function drive(b: Body, local: V3, ratio: number) {
  const n = len(local);
  if (n < 1e-6 || ratio < 0.015) return;
  const t = state(b);
  t.force = add(t.force, mul(local, Math.min(2, ratio) / n));
}
// Work on the transverse component only. An end pull on a fixed post
// bends the shaft relative to the straight chord between its endpoints.
export function pull(s: Simulation, b: Body, anchor: V3, toward: V3, force: number) {
  if (!eligible(b) || force < 10) return;
  const ax = b.kind === 'log' ? 1 : 0;
  const arm = anchor[ax] / b.dims[ax];
  const dir = sub(rot(qinv(s.rotation(b)), sub(toward, s.pos(b))), anchor);
  const distance = len(dir);
  if (!distance) return;
  dir[ax] = 0;
  const level = (force * len(dir)) / distance;
  const cap = s.T.crushLog * (b.timberSection ?? 1) * s.T.woodStrength;
  if (b.type === 'post') drive(b, mul(dir, -1), (level * Math.max(0, arm + 0.5) * b.dims[ax]) / (3 * cap));
  else {
    drive(b, dir, (level * bowAt(arm) * b.dims[ax]) / (3.75 * cap));
    // Weight on a line loads a beam like weight set down on it.
    const lift = rot(s.rotation(b), dir)[1];
    b.hung[lift < 0 ? 1 : 0] += (force * Math.abs(lift)) / distance;
  }
}
export function loadLine(s: Simulation, l: Link) {
  const c = l.cable!;
  const pos = (e: typeof c.a) => add(s.pos(e.body), rot(s.rotation(e.body), e.local));
  for(let i=1;i<c.path.length;i++){
    const from=c.path[i-1], to=c.path[i];
    pull(s,from.body,from.local,pos(to),c.tension);
    pull(s,to.body,to.local,pos(from),c.tension);
  }
}
// Measured rotation at the iron foot produces curvature even for a
// sideways pull that has no axial compression.
export function footLoad(s: Simulation, b: Body, moment: number) {
  if (!eligible(b) || b.type !== 'post') return;
  const up = rot(qinv(s.rotation(b)), [0, 1, 0]);
  drive(b, [up[0], 0, up[2]], moment / (s.T.bendLog * (b.timberSection ?? 1) * s.T.woodStrength));
}
/** How much of the bend of a slender timber one of this shape can have, 0 to 1. A great block is stiff: it parts before it bows. */
export const supple = (b: { kind: string; dims: V3 }) =>
  Math.min(1, (b.kind === 'log' ? b.dims[1] / (2 * b.dims[0]) : b.dims[0] / Math.min(b.dims[1], b.dims[2])) / 6) ** 3;
export function bendTimber(s: Simulation, b: Body, column: number) {
  if (!b.timber && !b.sustain && column <= .14 && (!b.fresh || b.fresh.J <= 18)) return;
  if (!eligible(b)) return;
  const ax = b.kind === 'log' ? 1 : 0,
    L = b.dims[ax];
  // Impacts, compressive instability and joint load are distinct inputs.
  // Do not feed the displayed peak back into the spring.
  if (column > 0.14) drive(b, [1, 0, 0.24], column * 0.85);
  if (b.fresh && b.fresh.by !== 'ground' && b.fresh.J > 18) {
    const d = rot(qinv(s.rotation(b)), sub(s.pos(b), b.fresh.at));
    d[ax] = 0;
    drive(b, d, (b.fresh.J * b.fresh.perp) / (s.T.splitLog * (b.timberSection ?? 1) * s.T.woodStrength));
  }
  if (b.sustain && b.type !== 'post' && (!b.timber || len(b.timber.force) < 0.01)) {
    const d = rot(qinv(s.rotation(b)), [0, -1, 0]);
    d[ax] = 0;
    drive(b, d, 0.75);
  }
  const t = b.timber;
  if (!t) return;
  const limit = Math.min(0.46, L * 0.061) * ((b.timberSection ?? 1) > 1 ? supple(b) : 1);
  const loaded = len(t.force) > 0.001;
  t.mean = add(mul(t.mean, 0.83), mul(t.force, 0.17));
  const demand = len(t.mean);
  t.demand += (Math.min(1.25, demand) - t.demand) * 0.18;
  const dir = demand > 0 ? mul(t.mean, 1 / demand) : zero();
  t.force = zero();
  b.load = Math.max(b.load, t.demand);
  const severity = clamp((t.demand - 0.66) / 0.42, 0, 1);
  const target = limit * 0.62 * severity;
  if (target > len(t.set)) t.set = add(t.set, mul(sub(mul(dir, target), t.set), 0.105));
  t.crack = Math.max(t.crack, Math.min(severity, t.crack + 0.043));
  // Retained set is the new neutral position after unloading. Underdamping
  // lets a released member spring past it and settle, even at quarter speed.
  const goal = add(t.set, mul(dir, Math.min(limit - len(t.set), limit * 0.83 * demand)));
  const accel = mul(sub(goal, t.bend), loaded ? 0.024 : 0.045);
  t.vel = add(mul(t.vel, loaded ? 0.775 : 0.84), mul(accel, Math.min(1, 0.0019 / (len(accel) || 1))));
  t.bend = add(t.bend, t.vel);
  if (len(t.bend) > limit * 1.14) t.bend = mul(t.bend, (limit * 1.14) / len(t.bend));
  if (demand < 0.001 && len(t.vel) < 0.00002 && len(sub(t.set, t.bend)) < 0.0001) {
    t.bend = t.set;
    t.vel = zero();
    if (!t.crack && !len(t.set)) delete b.timber;
  }
}
// Keep the actual joint, tension gauge and drawn knot at a common location.
// Original local points stay immutable so deflections never accumulate.
export function flexAnchor(l: Link) {
  const c = l.cable!;
  for (const end of c.path) {
    if (!end) continue;
    const b = end.body;
    if (!b.timber && !end.rest) continue;
    const a = end.rest ?? end.local;
    const ax = b.kind === 'log' ? 1 : 0;
    const next = b.timber ? add(a, mul(b.timber.bend, bowAt(a[ax] / b.dims[ax]))) : a;
    if (len(sub(next, end.local)) < 0.0001 && b.timber) continue;
    end.rest = a;
    end.local = next;
    if (end === c.a) l.joint?.setAnchor2(v(next));
    if (end === c.b) l.joint?.setAnchor1(v(next));
    if (!b.timber) delete end.rest;
    if (l.joint) {
      c.a.body.rb.wakeUp();
      c.b.body.rb.wakeUp();
    }
  }
}

// Short-lived, tension-only fibres between the fresh faces. Adjacent
// splinters peel away under extension even before their time runs out.
export interface Fibre {
  lo: Body;
  hi: Body;
  tick: number;
  axis: 0 | 1;
  width: number;
}
export function bridgeSplit(s: Simulation, f: Fibre) {
  const { lo, hi, tick, axis, width } = f;
  const life = 1 - (s.tick - tick) / 13;
  if (life <= 0 || lo.gone || hi.gone) return false;
  const edge = (b: Body, sign: number) => {
    const p = zero();
    p[axis] = (sign * b.dims[axis]) / 2;
    return add(s.pos(b), rot(s.rotation(b), p));
  };
  const a = edge(lo, 1),
    b = edge(hi, -1),
    d = sub(b, a),
    dist = len(d);
  if (dist > width * 1.25) return false;
  if (dist > 0.002) {
    const n = mul(d, 1 / dist);
    const speed = dot(n, sub(arr(hi.rb.velocityAtPoint(v(b))), arr(lo.rb.velocityAtPoint(v(a)))));
    const mass = 1 / (lo.rb.invMass() + hi.rb.invMass());
    const j = (clamp(145 * dist + 9 * speed, 0, 14) * life * mass) / HZ;
    lo.rb.applyImpulseAtPoint(v(mul(n, j)), v(a), true);
    hi.rb.applyImpulseAtPoint(v(mul(n, -j)), v(b), true);
  }
  return true;
}
