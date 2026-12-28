// Ropes tied to each other. A join is a small body that hangs in its lines, so
// several loads can share one line and their pulls add up in the shared stretch.
// A join weighs almost nothing beside a log or a stone. Passing impulses along
// one line at a time would take hundreds of rounds to settle, so every line that
// meets at a join is solved together.
import { add, arr, dist, dot, len, mul, sub, v } from './math.ts';
import { ring } from './fittings.ts';
import type { V3 } from './model.ts';
import type { Body, Simulation } from './sim.ts';
import type { Cable } from './cablePhysics.ts';
import { HZ } from './tune.ts';

export const isJoin = (b: Body | null | undefined): b is Body => ring(b?.fitting?.gear?.kind);
export const joined = (c: Cable) => isJoin(c.a.body) || isJoin(c.b.body) || c.guides.some((g) => isJoin(g.body));
const REST = 0.08; // a join lies on the ground at half its own size

/** Every line that shares a moving body with a joined one, in blocks that can be solved apart. */
export function joinedLines(cables: Set<Cable>): Cable[][] {
  const left = new Set([...cables].filter((c) => c.via || joined(c)));
  const blocks: Cable[][] = [];
  for (const first of left) {
    if (!joined(first)) continue;
    const block = [first];
    left.delete(first);
    for (const c of block)
      for (const other of left)
        if (other.path.some((p) => p.body.rb.isDynamic() && c.path.some((q) => q.body === p.body))) {
          left.delete(other);
          block.push(other);
        }
    blocks.push(block);
  }
  return blocks;
}

type Sym = [xx: number, yy: number, zz: number, xy: number, xz: number, yz: number];
const by = ([xx, yy, zz, xy, xz, yz]: Sym, [x, y, z]: V3): V3 => [
  xx * x + xy * y + xz * z,
  xy * x + yy * y + yz * z,
  xz * x + yz * y + zz * z,
];
function inverse([a, d, f, b, c, e]: Sym): Sym {
  const A = d * f - e * e, B = c * e - b * f, C = b * e - c * d, det = a * A + b * B + c * C;
  return [A / det, (a * f - c * c) / det, (a * d - b * b) / det, B / det, C / det, (b * c - a * e) / det];
}

/** Pulls that hold every taut line to its length, and nothing on a slack one.
 * Starts with all lines taut, drops those that would push and takes back those that would stretch. */
export function pulls(A: number[][], want: number[]): number[] {
  const n = want.length, taut = want.map(() => true);
  let x: number[] = [];
  for (let round = 0; round < 6 * n + 8; round++) {
    const on = taut.flatMap((t, i) => (t ? [i] : []));
    const M = on.map((i) => [...on.map((j) => A[i][j]), want[i]]);
    for (let k = 0; k < on.length; k++) {
      let top = k;
      for (let i = k + 1; i < on.length; i++) if (Math.abs(M[i][k]) > Math.abs(M[top][k])) top = i;
      [M[k], M[top]] = [M[top], M[k]];
      for (let i = k + 1; i < on.length; i++) {
        const f = M[i][k] / M[k][k];
        if (f) for (let j = k; j <= on.length; j++) M[i][j] -= f * M[k][j];
      }
    }
    for (let k = on.length - 1; k >= 0; k--) {
      for (let j = k + 1; j < on.length; j++) M[k][on.length] -= M[k][j] * M[j][on.length];
      M[k][on.length] /= M[k][k];
    }
    x = want.map(() => 0);
    on.forEach((i, k) => (x[i] = M[k][on.length]));
    const wrong = want.flatMap((w, i) =>
      (taut[i] ? x[i] < -1e-9 : w - A[i].reduce((s, a, j) => s + a * x[j], 0) > 1e-9) ? [i] : []);
    if (!wrong.length) break;
    // Turning all of them at once is quick but can go round in circles. One at a time always ends.
    for (const i of round < n + 2 ? wrong : wrong.slice(0, 1)) taut[i] = !taut[i];
  }
  return x.map((t) => Math.max(0, t));
}

export function solveJoined(sim: Simulation, block: Cable[], at: (a: Cable['a']) => V3, turn: (d: V3, n: V3, u: V3) => number) {
  const dt = 1 / HZ, g = sim.T.gravity;
  const speedOf = (b: Body, p: V3) => arr(b.rb.velocityAtPoint(v(p)));
  // How a join will move by itself, and how hard it is to move. A tight line
  // straightens a join that strays sideways, which is counted in ahead of time:
  // otherwise so light a body would swing ever wider between two ticks.
  const joins = new Map<Body, { K: Sym; push: V3; inv: Sym; free: V3 }>();
  const lines = block.map((cable) => {
    const { path } = cable, points = path.map(at), axes = path.map((): V3 => [0, 0, 0]);
    let length = 0, curve = 0;
    for (let i = 1; i < path.length; i++) {
      const d = sub(points[i], points[i - 1]), run = Math.max(1e-6, len(d)), n = mul(d, 1 / run);
      const from = path[i - 1].body, to = path[i].body;
      const u = [speedOf(from, points[i - 1]), speedOf(to, points[i])];
      axes[i - 1] = sub(axes[i - 1], n);
      axes[i] = add(axes[i], n);
      length += run;
      curve += turn(d, n, sub(u[1], u[0]));
      const k = (cable.tension / Math.max(0.05, run)) * dt * dt, [x, y, z] = n;
      const side: Sym = [k * (1 - x * x), k * (1 - y * y), k * (1 - z * z), -k * x * y, -k * x * z, -k * y * z];
      for (const [b, other] of [[from, u[1]], [to, u[0]]] as const) {
        if (!isJoin(b)) continue;
        const j = joins.get(b) ?? { K: [0, 0, 0, 0, 0, 0] as Sym, push: [0, 0, 0] as V3, inv: [0, 0, 0, 0, 0, 0] as Sym, free: [0, 0, 0] as V3 };
        j.K = j.K.map((s, i) => s + side[i]) as Sym;
        j.push = add(j.push, by(side, other));
        joins.set(b, j);
      }
    }
    const ends = new Map<Body, { linear: V3; torque: V3 }>();
    path.forEach(({ body }, i) => {
      if (!body.rb.isDynamic()) return;
      const [x, y, z] = sub(points[i], arr(body.rb.worldCom())), [a, b, c] = axes[i];
      const e = ends.get(body) ?? { linear: [0, 0, 0], torque: [0, 0, 0] };
      ends.set(body, { linear: add(e.linear, axes[i]), torque: add(e.torque, [y * c - z * b, z * a - x * c, x * b - y * a]) });
    });
    return { cable, points, axes, ends, gap: length - cable.length, curve };
  });
  for (const [b, j] of joins) {
    const m = b.rb.mass();
    j.inv = inverse(j.K.map((s, i) => s + (i < 3 ? m : 0)) as Sym);
    j.free = by(j.inv, add(mul(sub(arr(b.rb.linvel()), [0, g * dt, 0]), m), j.push));
  }
  // The answer of a body to one line, as a change of speed.
  const react = (b: Body, { linear, torque: [i, j, k] }: { linear: V3; torque: V3 }): { linear: V3; torque: V3 } => {
    const join = joins.get(b);
    if (join) return { linear: by(join.inv, linear), torque: [0, 0, 0] };
    // Rapier reuses the matrix buffer on the next WASM call. Copy mass first.
    const [x, y, z] = arr(b.rb.effectiveInvMass()), m = b.rb.effectiveWorldInvInertia();
    return { linear: [linear[0] * x, linear[1] * y, linear[2] * z], torque: [
      m.m11 * i + m.m12 * j + m.m13 * k, m.m12 * i + m.m22 * j + m.m23 * k, m.m13 * i + m.m23 * j + m.m33 * k] };
  };
  const answers = lines.map((l) => new Map([...l.ends].map(([b, e]) => [b, react(b, e)])));
  const A = lines.map((l, i) => lines.map((other, j) => {
    let sum = i === j ? 1e-7 : 0;
    for (const [b, e] of l.ends) {
      const r = other.ends.has(b) && answers[j].get(b);
      if (r) sum += dot(e.linear, r.linear) + dot(e.torque, r.torque);
    }
    return sum;
  }));
  const want = lines.map((l, i) => {
    let speed = l.curve, give = 0;
    l.cable.path.forEach(({ body }, k) => {
      speed += dot(l.axes[k], joins.get(body)?.free ?? speedOf(body, l.points[k]));
    });
    for (const [b, e] of l.ends) {
      if (joins.has(b)) continue;
      speed -= e.linear[1] * b.rb.gravityScale() * g * dt;
      const r = answers[i].get(b)!;
      give += dot(e.linear, r.linear) + dot(e.torque, r.torque);
    }
    // A mount braced against something else gives way less than its own weight says.
    const support = l.gap > 0 ? Math.min(l.gap * HZ * 0.45, 0.55 * give * l.cable.tension * dt) : 0;
    return speed + (l.gap < 0 ? l.gap * HZ : Math.min(6, l.gap * HZ * 0.6 + support));
  });
  const force = pulls(A, want);
  lines.forEach((l, i) => {
    l.cable.tension = force[i] * HZ;
    if (force[i] < 1e-6) return;
    for (const [b] of l.ends) {
      const join = joins.get(b), r = answers[i].get(b)!;
      if (join) join.free = sub(join.free, mul(r.linear, force[i]));
    }
    l.cable.path.forEach(({ body }, k) => {
      if (body.rb.isDynamic() && !joins.has(body)) body.rb.applyImpulseAtPoint(v(mul(l.axes[k], -force[i])), v(l.points[k]), true);
    });
  });
  for (const [b, { free }] of joins) {
    const floor = (REST - b.rb.translation().y) * HZ;
    const drag = floor > free[1] ? 0.6 : 1; // lying on the ground
    // Gravity is in this speed already, and the world step adds it again.
    b.rb.setLinvel({ x: free[0] * drag, y: Math.max(free[1], Math.min(floor, 2)) + g * dt, z: free[2] * drag }, true);
  }
}
