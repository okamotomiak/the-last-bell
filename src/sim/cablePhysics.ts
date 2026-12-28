import { ZUP, add, arr, dist, dot, len, mul, qinv, rot, sub, v } from './math.ts';
import { wheels, horizontalLog, cableError, knotAt, type Fastening, type V3 } from './model.ts';
import type { Body, Simulation } from './sim.ts';
import { HZ } from './tune.ts';
import { joined, joinedLines, solveJoined } from './ropeJoins.ts';

interface Anchor {
  travelling?: boolean;
  rest?:V3;
  body: Body;
  local: V3;
}
export const lineRating = (material?: 'rope' | 'chain', standard = 13000) => standard * (material === 'chain' ? 2.5 : 1);
export interface Cable {
  material?: 'rope' | 'chain';
  fatigue?: number;
  high?: number;
  highTick?: number;
  a: Anchor;
  b: Anchor;
  via?: Anchor;
  guides: Anchor[];
  path: Anchor[];
  length: number;
  tension: number;
}

/** The editor stores points in the piece frame. Rapier cylinders are upright
 * before rotation, including when used to represent a horizontal beam. */
export function cableFor(sim: Simulation, f: Fastening): Cable | undefined {
  const c = f.cable;
  if (!c || cableError(f, sim.bp.pieces)) return;
  const anchor = (id: string, point: V3) => {
    const body = sim.body(id),
      piece = sim.bp.pieces.find((p) => p.id === id);
    if (!body || !piece) return;
    const local = horizontalLog(piece) ? rot(qinv(ZUP), point) : point;
    return { body, local, start: knotAt(piece, point) };
  };
  const a = anchor(f.a, c.a), b = anchor(f.b, c.b);
  if (!a || !b) return;
  const guides: (Anchor & {start: V3})[] = [];
  for (const wheel of wheels(c)) {
    const pivot = anchor(wheel.id, wheel.point);
    if (!pivot) return;
    guides.push(pivot);
  }
  const path = [a, ...guides, b];
  // A return block hanging between higher knots is meant to travel. Keep
  // reporting slips of overhead mounts. Only the warning uses this hint.
  for (const [i, guide] of guides.entries()) {
    guide.travelling = guide.start[1] < path[i].start[1] && guide.start[1] < path[i + 2].start[1];
  }
  let length = 0;
  for (let i=1;i<path.length;i++) length += dist(path[i-1].start,path[i].start);
  return { a, b, via: guides[0], guides, path, material: c.material, length: length + (c.slack ?? 0), tension: 0 };
}

const point = (s: Simulation, a: Anchor) => add(s.pos(a.body), rot(s.rotation(a.body), a.local));
const direction = (a: V3, b: V3): V3 => {
  const d = sub(a, b),
    length = len(d);
  return length > 1e-6 ? mul(d, 1 / length) : [0, 0, 0];
};

/** Estimated force on end A. The native joint applies it, so this is read-only. */
export function directPull(sim: Simulation, rope: Cable): V3 {
  return mul(direction(point(sim, rope.b), point(sim, rope.a)), rope.tension);
}

/** Native rope joints enforce the length of direct cables. Rapier JS doesn't
 * expose the impulse, so estimate the gauge from weight and radial motion.
 * It never adds a second force to the native constraint. */
function directLoad(sim: Simulation, rope: Cable, group?: Set<Cable>) {
  const a = point(sim, rope.a),
    b = point(sim, rope.b);
  const gap = dist(a, b) - rope.length;
  if (gap < -0.005 && !rope.material) return 0;
  const n = direction(a, b),
    ra = rope.a.body.rb,
    rb = rope.b.body.rb;
  const speed = dot(n, sub(arr(ra.velocityAtPoint(v(a))), arr(rb.velocityAtPoint(v(b)))));
  const load = n[1] < 0 ? ra : rb;
  const weight = load.isDynamic() ? Math.abs(n[1]) * sim.T.gravity * load.mass() : 0;
  const invMass = ra.invMass() + rb.invMass();
  if (!rope.material) return invMass ? Math.max(0, weight + (speed * HZ) / invMass) : 0;
  // A slack line must close its gap before any arresting impulse counts.
  // Rapier may catch it between samples, so use the incoming radial speed.
  const relative = sub(arr(ra.velocityAtPoint(v(a))), arr(rb.velocityAtPoint(v(b))));
  const curvature = (dot(relative, relative) - speed * speed) / Math.max(0.05, rope.length);
  if (gap < -0.005 && gap + (speed + (curvature * 0.5) / HZ) / HZ < 0) return 0;
  let share = 1;
  if (group && load.isDynamic())
    for (const other of group) {
      if (other === rope || other.via || (other.a.body.rb !== load && other.b.body.rb !== load)) continue;
      const x = point(sim, other.a),
        y = point(sim, other.b);
      const rise = other.a.body.rb === load ? y[1] - x[1] : x[1] - y[1];
      if (rise > 0 && dist(x, y) >= other.length - 0.005)
        share += Math.min(1, rise / other.length / Math.max(0.2, Math.abs(n[1])));
    }
  // For the editor's breakable lines, share the hanging weight, include
  // centripetal pull, and treat the short catch as a load over one tick.
  const closing = gap < -0.005 ? Math.max(0, speed) * 0.28 : Math.max(0, speed + Math.min(0, gap * HZ));
  const freeMass = (ra.isDynamic() ? ra.invMass() : 0) + (rb.isDynamic() ? rb.invMass() : 0);
  return freeMass ? Math.max(0, weight + Math.max(0, curvature) * load.mass() + (closing * HZ) / freeMass) / share : 0;
}

/** A short peak can be survived. Crossing the shock threshold parts the
 * line immediately. Sustained strain accumulates only in simulation
 * ticks, independent of wall time and playback speed. */
export function lineStress(rope: Cable, ratio: number, tick: number) {
  if (!rope.material) return;
  if (ratio > (rope.high ?? 0)) {
    rope.high = ratio;
    rope.highTick = tick;
  }
  const wear = rope.fatigue ?? 0;
  rope.fatigue = Math.min(1, Math.max(0, wear + (ratio > 1 ? 0.28 + (ratio - 1) * 1.9 : -0.19) / HZ));
  if (ratio >= 2.8 || rope.fatigue >= 1) {
    const name = rope.material === 'chain' ? 'Chain' : 'Rope';
    return name + (ratio >= 2.8 ? ' snapped under a sudden pull' : ' gave way under sustained tension');
  }
}

// A guide carries the vector sum of the two adjacent pulls. Accumulate
// linear and angular gradients per rigid body BEFORE computing inverse
// mass. Multiple sheaves on one travelling block must move as a unit.
function termsFor(path: Anchor[], points: V3[], axes: V3[]) {
  const bodies = new Map<Body,{linear:V3; torque:V3}>();
  const terms = path.map(({body},i) => {
    const rb = body.rb, axis = axes[i], at = v(points[i]);
    if (rb.isDynamic()) {
      const [x,y,z] = sub(points[i],arr(rb.worldCom()));
      const [u,w,h] = axis;
      const sum = bodies.get(body) ?? {linear:[0,0,0],torque:[0,0,0]};
      sum.linear = add(sum.linear,axis);
      sum.torque = add(sum.torque,[y*h-z*w,z*u-x*h,x*w-y*u]);
      bodies.set(body,sum);
    }
    return {rb, at, axis};
  });
  let inverse=0, gravity=0;
  for (const [{rb}, {linear:[u,w,h],torque:[i,j,k]}] of bodies) {
    // Read the inertia matrix last. Another Rapier call overwrites its buffer.
    const [x,y,z]=arr(rb.effectiveInvMass()), m=rb.effectiveWorldInvInertia();
    inverse += u*u*x+w*w*y+h*h*z +
      i*i*m.m11+j*j*m.m22+k*k*m.m33+2*(i*j*m.m12+i*k*m.m13+j*k*m.m23);
    gravity += w*rb.gravityScale();
  }
  return {terms,inverse,gravity};
}

type Row = { cable: Cable; terms: ReturnType<typeof termsFor>['terms']; inverse: number; bias: number; impulse: number };

// Near a guide, fast sideways motion can change the path substantially in
// one tick. Account for the part a purely axial velocity projection misses.
function turn(delta: V3, axis: V3, speed: V3) {
  return (len(add(delta, mul(speed, 1 / HZ))) - len(delta)) * HZ - dot(axis, speed);
}

/** One unilateral constraint per continuous line. Every wheel follows
 * its host, so a load can carry one or several moving pulleys. */
export function solveCables(sim: Simulation, cables: Set<Cable>) {
  const rows: Row[] = [];
  const blocks = joinedLines(cables), tied = new Set(blocks.flat());
  for (const cable of cables) {
    if (tied.has(cable)) continue;
    if (!cable.via) {
      cable.tension = directLoad(sim, cable, cables);
      continue;
    }
    const path = cable.path;
    const points = path.map(p=>point(sim,p));
    const velocity = path.map((p,i)=>arr(p.body.rb.velocityAtPoint(v(points[i]))));
    const axes = path.map((): V3=>[0,0,0]);
    let length=0, curve=0;
    for(let i=1;i<path.length;i++) {
      const d=sub(points[i],points[i-1]);
      const n=direction(points[i],points[i-1]);
      axes[i-1]=sub(axes[i-1],n);
      axes[i]=add(axes[i],n);
      length+=len(d);
      curve+=turn(d,n,sub(velocity[i],velocity[i-1]));
    }
    const {terms,inverse,gravity:weight}=termsFor(path,points,axes);
    if (inverse < 1e-9) {
      cable.tension = 0;
      continue;
    }
    const gap = length - cable.length;
    const gravity = weight * sim.T.gravity / HZ;
    // A mount braced against another rigid body can move less than its free
    // mass predicts. Keep some support force while there is residual stretch.
    const support = gap > 0 ? Math.min(gap * HZ * 0.45, (0.55 * inverse * cable.tension) / HZ) : 0;
    const bias = (gap < 0 ? gap * HZ : Math.min(6, gap * HZ * 0.6 + support)) - gravity + curve;
    rows.push({ cable, terms, inverse, bias, impulse: 0 });
  }
  // Shared loads couple rows. Project the accumulated impulse so slack rope
  // never pushes, and resolve the resulting motion with normal world contacts.
  for (let pass = 0; pass < (rows.length > 1 ? 6 : 1); pass++) {
    for (const row of rows) {
      let speed = row.bias;
      for (const t of row.terms) speed += dot(t.axis, arr(t.rb.velocityAtPoint(t.at)));
      const delta = Math.max(-row.impulse, speed / row.inverse);
      if (Math.abs(delta) < 1e-6) continue;
      row.impulse += delta;
      for (const t of row.terms) if (t.rb.isDynamic() && dot(t.axis,t.axis)>1e-15) t.rb.applyImpulseAtPoint(v(mul(t.axis, -delta)), t.at, true);
    }
  }
  for (const row of rows) row.cable.tension = row.impulse * HZ;
  for (const block of blocks) solveJoined(sim, block, (a) => point(sim, a), turn);
}
