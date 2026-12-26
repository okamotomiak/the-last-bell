// A bed of sand under a weight. Hard ground stops a falling stone almost at once. Sand gives
// way and stops it over the depth it sinks, so the force is far smaller and the stone holds.
// The bed is no obstacle: people wade through it and loads sink into it.
import { add, arr, dot, qinv, rot, sub, v } from './math.ts';
import { label, trapCapacity, type V3 } from './model.ts';
import { isPiece, type Body, type Simulation } from './sim.ts';
import { halfOf } from './spikes.ts';
import { HZ } from './tune.ts';

export const SAND = {
  /** Metres of sand in a full bed, and the share of it that is gone when it is used up. */
  deep: 0.3, spent: 0.65,
  /** What the sand weighs against a falling face, kg a cubic metre, and how much harder it bears for each metre down, Pa. */
  heft: 1260, bears: 563000,
  grip: 0.6,
  /** Sand is packed this far ahead of what falls on it, m. */
  ahead: 0.05,
  /** A landing slower than this scatters nothing, m/s. */
  soft: 2.5,
  /** A landing with more than this in it scatters twice as much, J. A stone from four metres stays under it. */
  big: 20000,
} as const;
/** Metres of sand left in a bed that is this far used up, 0 to 1. */
export const sandDepth = (used: number) => SAND.deep * (1 - SAND.spent * Math.min(1, used));

type Point = { r: V3; area: number; deep: number; give: number; push: number };
const FACES: V3[] = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]], GRID = [-0.8, -0.4, 0, 0.4, 0.8];
const UP: V3 = [0, 1, 0];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export class SandBeds {
  private sim: Simulation;
  private beds = new Map<string, { b: Body; front: V3; floor: number }>();
  /** Who is in the sand, with the bed that has already counted the landing. */
  private inside = new Map<Body, { bed: Body; J: number; at: V3; was: number }>();
  constructor(sim: Simulation) { this.sim = sim; }
  lay(b: Body, front: V3) { this.beds.set(b.id, { b, front, floor: b.home[1] - b.dims[1] / 2 }); }
  lift(id: string) { this.beds.delete(id); }
  /** How worn a bed is, or undefined when that is not a bed. */
  wear(id: string) { return this.beds.get(id)?.b.wear; }
  /** After a landing or a top-up: how full it looks and counts as. */
  level(b: Body) { b.aux = Math.min(1, b.wear * 2); b.hp = 1 - b.wear; }
  get any() { return this.beds.size > 0; }
  /** The force of this tick on a body in the sand, to be weighed like any other blow. */
  blow(b: Body) { const s = this.inside.get(b); return s?.was === this.sim.tick - 1 ? { J: s.J, at: s.at, by: s.bed.id } : undefined; }

  /** Before the step: every heavy thing in the sand is slowed by the sand under it. */
  before() {
    const S = this.sim;
    for (const { b } of this.beds.values()) this.level(b);
    for (const b of S.bodies) {
      if (b.gone || b.held || !(isPiece(b) || b.kind === 'boulder') || b.rb.isSleeping() || !b.rb.isDynamic()) continue;
      const p = S.pos(b), far = Math.hypot(...halfOf(b)); let met = false;
      for (const bed of this.beds.values()) {
        const [w, , d] = bed.b.dims;
        if (p[1] - far > bed.floor + SAND.deep || Math.hypot(p[0] - bed.b.home[0], p[2] - bed.b.home[2]) > far + Math.hypot(w, d) / 2) continue;
        met = this.slow(b, bed) || met;
      }
      if (!met) this.inside.delete(b);
    }
  }

  private slow(b: Body, { b: bed, front: f, floor }: { b: Body; front: V3; floor: number }) {
    const S = this.sim, p = S.pos(b), q = S.rotation(b), top = floor + sandDepth(bed.aux), h = halfOf(b), m = b.rb.mass(), g = S.T.gravity / HZ;
    const covered = (r: V3) => { const x = p[0] + r[0] - bed.home[0], z = p[2] + r[2] - bed.home[2]; return Math.abs(x * f[2] - z * f[0]) <= bed.dims[0] / 2 && Math.abs(x * f[0] + z * f[2]) <= bed.dims[2] / 2; };
    const pts: Point[] = [], put = (r: V3, area: number) => { const deep = top - p[1] - r[1] + SAND.ahead; if (deep > 0 && area > 0 && covered(r)) pts.push({ r, area, deep, give: 0, push: 0 }); };
    if (b.round || b.kind === 'boulder') { const R = b.round ? h[1] : b.dims[0], z = Math.min(R, top - p[1] + R); put([0, -R, 0], Math.PI * (2 * R * z - z * z)); }
    else FACES.forEach((n, i) => {
      const down = -rot(q, n)[1]; if (down < 0.15) return;
      const k = i >> 1, [a, c] = [0, 1, 2].filter((j) => j !== k), area = (4 * h[a] * h[c]) / GRID.length ** 2; // a slanting face wedges the sand aside as well as down
      for (const s of GRID) for (const t of GRID) { const l: V3 = [0, 0, 0]; l[k] = (i & 1 ? 1 : -1) * h[k]; l[a] = s * h[a]; l[c] = t * h[c]; put(rot(q, l), area); }
    });
    if (!pts.length) return false;
    // Solved together, so a flat stone comes to rest flat. The sand only ever holds back, it never throws anything up.
    const back = qinv(q), I: V3 = [0, 1, 2].map((i) => (m / 3) * (h[(i + 1) % 3] ** 2 + h[(i + 2) % 3] ** 2)) as V3;
    const turn = (t: V3) => { const l = rot(back, t); return rot(q, [l[0] / I[0], l[1] / I[1], l[2] / I[2]]); };
    let lin = add(arr(b.rb.linvel()), [0, -g, 0]), spin = arr(b.rb.angvel()); const speed = -lin[1] - g;
    const velocity = (r: V3) => add(lin, cross(spin, r)), shove = (r: V3, j: V3) => { lin = [lin[0] + j[0] / m, lin[1] + j[1] / m, lin[2] + j[2] / m]; spin = add(spin, turn(cross(r, j))); };
    const mass = (r: V3, n: V3) => 1 / (1 / m + dot(cross(turn(cross(r, n)), r), n));
    for (const c of pts) { const down = Math.max(0, -velocity(c.r)[1]); c.give = (c.area * (SAND.heft * down * down + SAND.bears * c.deep)) / HZ; }
    for (let pass = 0; pass < 6; pass++) for (const c of pts) {
      const push = Math.max(0, Math.min(c.give, c.push - velocity(c.r)[1] * mass(c.r, UP))), j = push - c.push;
      c.push = push; shove(c.r, [0, j, 0]);
    }
    for (const c of pts) { // it drags as well: nothing slides or rolls far in sand
      const u = velocity(c.r), L = Math.hypot(u[0], u[2]); if (L < 1e-4 || !c.push) continue;
      const n: V3 = [u[0] / L, 0, u[2] / L], j = Math.min(SAND.grip * c.push, L * mass(c.r, n) / pts.length); shove(c.r, [-n[0] * j, 0, -n[2] * j]);
    }
    b.rb.setLinvel(v(add(lin, [0, g, 0])), false); b.rb.setAngvel(v(spin), false);
    const J = pts.reduce((n, c) => n + c.push, 0), known = this.inside.get(b);
    if (!known && speed > SAND.soft) this.landed(b, bed, speed, m);
    this.inside.set(b, { bed: known?.bed ?? bed, J: Math.max(0, J - m * g), at: add(p, pts[0].r), was: S.tick });
    return true;
  }

  /** Each hard landing throws some of the sand out of the bed. */
  private landed(b: Body, bed: Body, speed: number, m: number) {
    const S = this.sim, uses = trapCapacity('sand'), left = Math.round(uses * (1 - bed.aux)), n = Math.min(left, (m * speed * speed) / 2 > SAND.big ? 2 : 1);
    bed.wear = Math.min(0.5, bed.wear + n / uses / 2); if (left - n <= 0) bed.wear = 0.5;
    const p = S.pos(b);
    S.emit('trap', bed.id, `${label(b.id)} landed in ${label(bed.id)}`, [p[0], bed.home[1], p[2]], { other: b.id, device: 'sand', inferred: left - n > 0 ? `${left - n} of ${uses} landings left` : 'Most of the sand is gone. Top it up', power: speed });
  }
}
