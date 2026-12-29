// The joints in player-built masonry constrain a point and resist rotation.
// Rapier doesn't expose their reaction forces. Estimate the pull from the
// opening of the joint and the bending that peels apart one edge.
import { add, dot, len, mul, qinv, qmul, rot, sub } from './math.ts';
import { MORTAR } from './mortar.ts';
import type { Q4, V3 } from './model.ts';
import type { Body, Link, Simulation } from './sim.ts';
import { HZ } from './tune.ts';

export interface Bond {
  normal: V3;
  axial: number;
  edge: boolean;
  pull: number;
  damage: number;
}

export function mortarBond(a: Body, b: Body, qa: Q4, qb: Q4, frame: Q4): Bond {
  // Find the most nearly touching faces. Using the line between centres
  // instead would read sideways slip in a staggered wall as tension.
  const delta = sub(b.home, a.home);
  const axes = (q: Q4) => [rot(q, [1, 0, 0]), rot(q, [0, 1, 0]), rot(q, [0, 0, 1])];
  const A = axes(qa), B = axes(qb);
  const depth = (axes: V3[], dims: V3, n: V3) =>
    axes.reduce((sum, axis, i) => sum + dims[i] * Math.abs(dot(axis, n)), 0);
  let normal = A[0], best = -Infinity;
  for (const n of [...A, ...B]) {
    const distance = dot(delta, n);
    const gap = Math.abs(distance) - (depth(A, a.dims, n) + depth(B, b.dims, n)) / 2;
    if (gap > best) {
      best = gap;
      normal = distance < 0 ? mul(n, -1) : n;
    }
  }
  // Within a ring, the radial seam bisects the two tapered stones.
  if (a.kind === 'wedge' && b.kind === 'wedge' && Math.abs(dot(delta, A[2])) < .01 && len(delta) > 0)
    normal = mul(delta, 1 / len(delta));

  // Calibrated against a hanging block in the 60 Hz solver. Its anchor
  // opens roughly g/(12 * HZ²) metres, and its weight per square metre of
  // bed equals density times gravity times the depth hanging from the bed.
  const da = depth(A, a.dims, normal), db = depth(B, b.dims, normal);
  const thickness = normal[1] > .5 ? da : normal[1] < -.5 ? db : Math.min(da, db);
  const axial = 12 * HZ * HZ * 2100 * thickness / MORTAR.pull;
  // At the intersection of two courses, diagonal stones touch only
  // along an edge. The adjoining beds carry load across that intersection.
  const edge = a.kind === 'wedge' && b.kind === 'wedge' && Math.abs(dot(A[2], B[2])) > .999 &&
    Math.abs(dot(delta, A[2])) >= (a.dims[2] + b.dims[2]) / 2 - .01 &&
    Math.abs(dot(delta, A[0])) > (a.dims[0] + b.dims[0]) * .48;
  return { normal: rot(qinv(frame), normal), axial, edge, pull: 0, damage: 0 };
}

export function seatBond(l: Link, joined: boolean) {
  const { a, b } = l;
  if (!a || !l.bond || l.bond.edge || a.kind !== 'wedge' || b.kind !== 'wedge') return;
  if (joined) {
    (a.beds ??= new Set()).add(b);
    (b.beds ??= new Set()).add(a);
  } else {
    a.beds?.delete(b);
    b.beds?.delete(a);
  }
}

function edgeCapacity(a: Body, b: Body) {
  if (a.beds && b.beds) for (const neighbour of a.beds) if (b.beds.has(neighbour)) return 1;
  // Both adjoining beds have gone. Only a narrow strip of mortar remains.
  return .02 / Math.min(a.dims[2], b.dims[2]);
}

// A rigid rotation or twist about the normal cannot open the seam. Pressure
// at the centre offsets edge tension. The existing crushing and impact
// limits still apply independently, even if there is no pull.
export function loadBond(sim: Simulation, l: Link, bond: Bond, qa: Q4, qb: Q4, frame: Q4, relative: Q4) {
  const n = bond.normal;
  const twist = relative[0] * n[0] + relative[1] * n[1] + relative[2] * n[2];
  const peel = 2 * Math.sqrt(Math.max(0, relative[0] ** 2 + relative[1] ** 2 + relative[2] ** 2 - twist ** 2));
  const pa = add(sim.pos(l.a!), rot(qa, l.pa)), pb = add(sim.pos(l.b), rot(qb, l.pb));
  const opening = dot(sub(pb, pa), rot(frame, n));
  const ratio = opening * bond.axial / sim.T.fastenStrength + peel * l.k / (.45 * l.limit);
  const area = bond.edge ? edgeCapacity(l.a!, l.b) : 1;
  // Average out solver vibration. Short taps don't propagate a crack.
  bond.pull += (Math.max(0, ratio) / area - bond.pull) / (HZ * .12);
  bond.damage += Math.min(3, Math.max(0, bond.pull - 1)) / HZ;
}
