// How a body goes down once nobody holds it up any more: he stands for a beat and sways, a foot that was in the air comes down, his knees fold, his hips sink, and his trunk slumps over one side. Fifteen joints on fixed bones, and whatever is under and around him. Only for the eye: the battle knows nothing of it.
// No clock and no chance in it: the same start always falls the same way, worked out in one go or a few ticks at a time.
export const JOINTS = ['pelvis', 'chest', 'neck', 'shoulderR', 'elbowR', 'handR', 'shoulderL', 'elbowL', 'handL', 'hipR', 'kneeR', 'ankleR', 'hipL', 'kneeL', 'ankleL'] as const;
const N = JOINTS.length, [PELVIS, CHEST, NECK, SHR, ELR, HAR, SHL, ELL, HAL, HIR, KNR, ANR, HIL, KNL, ANL] = JOINTS.map((_, i) => i);
/** His waist, where the trunk bends, and points in front of and behind the chest and the hips, so that each of the two has a front, and weight there. */
const WAIST = N, FRONT = N + 1, BACK = N + 2, BELLY = N + 3, RUMP = N + 4, ALL = N + 5, OUT = .2;
export interface Fall {
  /** where his joints are drawn as it starts, as x, y, z in the world, in the order of JOINTS */ now: Float32Array; /** and a tick before that */ before: Float32Array;
  /** how much larger than a man he is */ scale: number; /** what the blow gives him, metres a second */ push: [number, number, number]; /** the joint it gives the most to */ at: number;
  ground(x: number, z: number): number; /** boxes in his way: the middle, and half their size */ solids: { c: [number, number, number]; h: [number, number, number] }[];
}
/** A fall that can be worked out a few ticks at a time. */
export interface Falling {
  /** where his joints are at each tick so far, the first being the start itself */ all: Float32Array[];
  /** how his hips and his chest have turned in the world since the start, at each of those ticks: two quaternions, x y z w. His spine bends evenly between the two. */ turns: Float32Array[];
  /** when and where his chest or a shoulder strikes the ground, and how fast it came down, in metres a second: there is dust and a thud. Nothing for as long as it has not happened yet. */ hit?: { tick: number; x: number; y: number; z: number; speed: number };
  /** works out all ticks up to that one which are not there yet */ to(tick: number): void;
}
const HZ = 60, STEPS = 6, ROUNDS = 4, H = 1 / HZ / STEPS, G = 9.81, FASTEST = 7.5, JOLT = 3.2, SLIDE = 45, /** the tick his first knee gives at */ BEAT = 9;
const KILOS = [6, 8, 3, 4, 2.6, 1.8, 4, 2.6, 1.8, 5, 7, 4.5, 5, 7, 4.5, 4, 2.5, 2.5, 1.5, 1.5], WEIGHS = KILOS.map(m => 1 / m);
/** How thick he is around each joint, the waist the last. */
const THICK = [.115, .125, .07, .085, .045, .04, .085, .045, .04, .09, .065, .065, .09, .065, .065, .11], SOLE = .107;
/** How well each joint holds on to what it lies on: cloth slides, a hand more so, a sole holds. */
const GRIP = [.7, .7, .6, .6, .15, .12, .6, .15, .12, .6, .3, 1, .6, .3, 1, .7];
const HIPS = [PELVIS, HIR, HIL, WAIST, BELLY, RUMP], RIBS = [CHEST, NECK, SHR, SHL, WAIST, FRONT, BACK], CROWN = [CHEST, NECK, SHR, SHL, FRONT, BACK], BONES = [[SHR, ELR], [ELR, HAR], [SHL, ELL], [ELL, HAL], [HIR, KNR], [KNR, ANR], [HIL, KNL], [KNL, ANL]];
/** What holds him: distances that stay as they were, for each leg, each arm and the waist. */
const LEG = (h: number, k: number, a: number, o: number) => [[h, a], [k, BELLY], [k, RUMP], [k, o], [a, BELLY], [a, RUMP]], ARM = (s: number, e: number, h: number, o: number) => [[s, h], [e, FRONT], [e, BACK], [e, o], [e, WAIST], [h, FRONT], [h, BACK]];
const PULLS = [LEG(HIR, KNR, ANR, HIL), LEG(HIL, KNL, ANL, HIR), ARM(SHR, ELR, HAR, SHL), ARM(SHL, ELL, HAL, SHR), [[FRONT, BELLY], [BACK, RUMP], [SHR, HIR], [SHL, HIL], [SHR, HIL], [SHL, HIR]]].flatMap((p, limb) => p.map(([a, b]) => ({ a, b, limb })));
/** How far a thigh or an upper arm goes. Along forward, down and out to its own side, it keeps at least that share of its length. */
const REACH = [HIR, HIL, SHR, SHL].flatMap(j => { const side = j === HIL || j === SHL ? 1 : -1, leg = j === HIR || j === HIL; return (leg ? [[.91, .42, 0, 0], [0, 1, 0, -.45], [0, 0, -1, -.6], [0, 0, 1, -.35]] : [[.77, .3, .57, -.12], [.5, 0, .87, -.45]]).map(([f, d, o, least]) => ({ j, leg, f, d, o: o * side, least })); });
/** Knees fold back and elbows forward, and neither the other way. */
const HINGES = [[HIR, KNR, ANR, 0], [HIL, KNL, ANL, 0], [SHR, ELR, HAR, -1], [SHL, ELL, HAL, 1]];
/** Never nearer to each other than that: a joint, a line between two joints. */
const APART = [[ELR, WAIST, NECK, .17], [ELL, WAIST, NECK, .17], [HAR, WAIST, NECK, .16], [HAL, WAIST, NECK, .16], [HAR, PELVIS, WAIST, .16], [HAL, PELVIS, WAIST, .16], [KNR, KNL, KNL, .15], [ANR, ANL, ANL, .13], [ANR, KNL, ANL, .11], [ANL, KNR, ANR, .11], [HAR, HIR, KNR, .11], [HAL, HIL, KNL, .11]];
/** How far his waist bends from upright, as the cosine of it or as a sine: forward, back, to a side, and how far it twists. */
const FOLDS = [.7, .34, .42, .5];
const long = (a: number, b: number, c: number) => Math.sqrt(a * a + b * b + c * c), clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v)), s = (v: number, a: number, b: number) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

/** Where his joints are at each tick from the start on, the first being the start itself. */
export function falls(f: Fall, ticks: number): Float32Array[] { const way = faller(f); way.to(ticks); return way.all; }
export function faller(f: Fall): Falling {
  const way: Falling = { all: [Float32Array.from(f.now)], turns: [Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1)], to(end) { for (tick = all.length; tick <= end; tick++) if (still >= 4) { all.push(all[tick - 1]); turns.push(turns[tick - 1]); } else step(); } }, { all, turns } = way, x = new Float64Array(ALL * 3), was = new Float64Array(ALL * 3), v = new Float64Array(ALL * 3), K = f.scale; let tick = 0;
  const gap = (a: number, b: number) => long(x[a * 3] - x[b * 3], x[a * 3 + 1] - x[b * 3 + 1], x[a * 3 + 2] - x[b * 3 + 2]);
  const fill = (p: Float32Array, o: Float64Array) => {
    o.set(p); const at = (i: number) => [o[i * 3], o[i * 3 + 1], o[i * 3 + 2]], less = (a: number[], b: number[]) => a.map((c, i) => c - b[i]), up = less(at(NECK), at(CHEST)), k = .35 * Math.hypot(...less(at(CHEST), at(PELVIS))) / (Math.hypot(...up) || 1);
    for (let c = 0; c < 3; c++) o[WAIST * 3 + c] = o[CHEST * 3 + c] - up[c] * k;
    for (const [r, l, low, high, on, ahead, behind] of [[HIR, HIL, PELVIS, WAIST, PELVIS, BELLY, RUMP], [SHR, SHL, WAIST, NECK, CHEST, FRONT, BACK]]) { const a = less(at(l), at(r)), u = less(at(high), at(low)), n = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]], d = OUT * K / (Math.hypot(...n) || 1); for (let c = 0; c < 3; c++) { o[ahead * 3 + c] = o[on * 3 + c] + n[c] * d; o[behind * 3 + c] = o[on * 3 + c] - n[c] * d; } }
  };
  fill(f.before, was); fill(f.now, x);
  // the blow jolts what is near it, and hardly reaches his hips; of the way he had, his feet take half at once
  for (let i = 0; i < ALL; i++) { const near = Math.exp(-((gap(i, f.at) / .33 / K) ** 2)); for (let c = 0; c < 3; c++) v[i * 3 + c] = (x[i * 3 + c] - was[i * 3 + c]) * HZ * .5 + f.push[c] * near; }
  slow();

  /** Hips and ribs each keep their shape as it is at the start: moves them to where they fit best, or, held by the waist, turns them only. */
  const piece = (ids: number[]) => {
    const kilos = ids.reduce((n, i) => n + KILOS[i], 0), mid = [0, 0, 0], shape = new Float64Array(ALL * 3), q = [0, 0, 0, 1], A = new Float64Array(9), R = new Float64Array(9);
    const middle = () => { mid[0] = mid[1] = mid[2] = 0; for (const i of ids) for (let c = 0; c < 3; c++) mid[c] += x[i * 3 + c] * KILOS[i] / kilos; };
    const turned = () => { const [X, Y, Z, W] = q; R[0] = 1 - 2 * (Y * Y + Z * Z); R[1] = 2 * (X * Y - Z * W); R[2] = 2 * (X * Z + Y * W); R[3] = 2 * (X * Y + Z * W); R[4] = 1 - 2 * (X * X + Z * Z); R[5] = 2 * (Y * Z - X * W); R[6] = 2 * (X * Z - Y * W); R[7] = 2 * (Y * Z + X * W); R[8] = 1 - 2 * (X * X + Y * Y); };
    middle(); for (const i of ids) for (let c = 0; c < 3; c++) shape[i * 3 + c] = x[i * 3 + c] - mid[c];
    return { q, fit(held?: boolean) {
      const w0 = x[WAIST * 3], w1 = x[WAIST * 3 + 1], w2 = x[WAIST * 3 + 2]; middle(); A.fill(0); for (const i of ids) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) A[r * 3 + c] += KILOS[i] * (x[i * 3 + r] - mid[r]) * shape[i * 3 + c];
      for (let n = 0; n < 3; n++) {
        turned(); let a = 0, b = 0, d = 0, w = 1e-9; for (let c = 0; c < 3; c++) { a += R[3 + c] * A[6 + c] - R[6 + c] * A[3 + c]; b += R[6 + c] * A[c] - R[c] * A[6 + c]; d += R[c] * A[3 + c] - R[3 + c] * A[c]; w += R[c] * A[c] + R[3 + c] * A[3 + c] + R[6 + c] * A[6 + c]; }
        w = Math.abs(w); a /= w * 2; b /= w * 2; d /= w * 2; const [X, Y, Z, W] = q; q[0] = X + a * W + b * Z - d * Y; q[1] = Y + b * W + d * X - a * Z; q[2] = Z + d * W + a * Y - b * X; q[3] = W - a * X - b * Y - d * Z; const l = Math.hypot(q[0], q[1], q[2], q[3]); for (let c = 0; c < 4; c++) q[c] /= l;
      }
      turned(); if (held) { const i = WAIST * 3; for (let r = 0; r < 3; r++) mid[r] = [w0, w1, w2][r] - R[r * 3] * shape[i] - R[r * 3 + 1] * shape[i + 1] - R[r * 3 + 2] * shape[i + 2]; }
      for (const i of ids) for (let r = 0; r < 3; r++) x[i * 3 + r] = mid[r] + R[r * 3] * shape[i * 3] + R[r * 3 + 1] * shape[i * 3 + 1] + R[r * 3 + 2] * shape[i * 3 + 2];
    } };
  };
  const hips = piece(HIPS), ribs = piece(RIBS), bones = BONES.map(([a, b]) => gap(a, b)), pulls = PULLS.map(p => gap(p.a, p.b)), pulled = new Float64Array(PULLS.length), wants = Float64Array.from(pulls), softs = new Float64Array(PULLS.length);
  // Forward, down and to his left, of his hips and of his ribs, as they are now, and how far apart the points are that say so.
  const frame = (ahead: number, behind: number, low: number, high: number, r: number, l: number) => ({ F: [0, 0, 0], D: [0, 0, 0], L: [0, 0, 0], ahead, behind, low, high, r, l, tall: gap(low, high), wide: gap(l, r) }), LOW = frame(BELLY, RUMP, PELVIS, WAIST, HIR, HIL), HIGH = frame(FRONT, BACK, WAIST, NECK, SHR, SHL), d = [0, 0, 0], n = [0, 0, 0], w = [0, 0, 0], side = [0, 0, 0];
  const axes = () => { for (const o of [LOW, HIGH]) for (let c = 0; c < 3; c++) { o.F[c] = (x[o.ahead * 3 + c] - x[o.behind * 3 + c]) / (OUT * 2 * K); o.D[c] = (x[o.low * 3 + c] - x[o.high * 3 + c]) / o.tall; o.L[c] = (x[o.l * 3 + c] - x[o.r * 3 + c]) / o.wide; } };
  // how his legs would stand under him, no longer than leaves his hips where they are: the knee ahead, on his hips as they start
  axes(); const foot = [ANR, ANL].map(a => x[a * 3 + 1] - f.ground(x[a * 3], x[a * 3 + 2]) - SOLE * K), up = foot.map((h, i) => h > .05 * K && foot[1 - i] < h - .04 * K), stands = (() => {
    const kept = x.slice(), { F, D } = LOW; [HIR, HIL].forEach((h, i) => {
      const a = bones[4 + i * 2], b = bones[5 + i * 2], l = clamp(x[h * 3 + 1] - f.ground(x[h * 3], x[h * 3 + 2]) - SOLE * K, .4 * (a + b), .985 * (a + b)), along = (a * a - b * b + l * l) / l / 2, ahead = Math.sqrt(Math.max(0, a * a - along * along));
      for (let c = 0; c < 3; c++) { x[(h + 1) * 3 + c] = x[h * 3 + c] + D[c] * along + F[c] * ahead; x[(h + 2) * 3 + c] = x[h * 3 + c] + D[c] * l; }
    });
    const is = PULLS.map(p => gap(p.a, p.b)); x.set(kept); return is;
  })();
  const bent = (h: number) => gap(h, h + 2) / (gap(h, h + 1) + gap(h + 1, h + 2)), /** the leg that gives last: one just put down, or the straighter */ later = up[0] ? 0 : up[1] ? 1 : bent(HIR) > bent(HIL) ? 0 : 1;

  /** Moves some joints along the ways given for each, so that what is wrong by `off` comes right. */
  const js = new Int32Array(8), ways = new Float64Array(24); let used = 0;
  const move = (j: number, a: number, b: number, c: number) => { js[used] = j; ways[used * 3] = a; ways[used * 3 + 1] = b; ways[used++ * 3 + 2] = c; };
  const right = (off: number, soft = 0) => { let sum = soft; for (let i = 0; i < used; i++) { const a = ways[i * 3], b = ways[i * 3 + 1], c = ways[i * 3 + 2]; sum += WEIGHS[js[i]] * (a * a + b * b + c * c); } const by = sum > 1e-9 ? off / sum : 0; for (let i = 0; i < used; i++) for (let c = 0; c < 3; c++) x[js[i] * 3 + c] -= ways[i * 3 + c] * WEIGHS[js[i]] * by; used = 0; return by; };
  const span = (a: number, b: number, want: number, soft = 0, done = 0) => { const d = gap(a, b) || 1e-9, i = a * 3, j = b * 3, X = (x[i] - x[j]) / d, Y = (x[i + 1] - x[j + 1]) / d, Z = (x[i + 2] - x[j + 2]) / d; move(a, X, Y, Z); move(b, -X, -Y, -Z); return right(d - want - soft * done, soft); };
  function slow() { for (let i = 0; i < ALL * 3; i += 3) { const l = long(v[i], v[i + 1], v[i + 2]); if (l > FASTEST) for (let c = 0; c < 3; c++) v[i + c] *= FASTEST / l; } }

  /** By how much a limb goes further than it can, and with `mend` it is brought back. The trunk turns the other way for it. */
  const reach = (r: typeof REACH[number], lets: number, mend: boolean) => {
    const o = r.leg ? LOW : HIGH, a = r.j * 3; for (let c = 0; c < 3; c++) { d[c] = x[a + 3 + c] - x[a + c]; n[c] = o.F[c] * r.f + o.D[c] * r.d + o.L[c] * r.o; } const off = d[0] * n[0] + d[1] * n[1] + d[2] * n[2] - r.least * gap(r.j, r.j + 1) + lets; if (off >= 0 || !mend) return Math.max(0, -off);
    move(r.j + 1, n[0], n[1], n[2]); move(r.j, -n[0], -n[1], -n[2]); const t = r.f / (OUT * 2 * K), u = r.d / o.tall;
    move(o.ahead, d[0] * t, d[1] * t, d[2] * t); move(o.behind, -d[0] * t, -d[1] * t, -d[2] * t); move(o.low, d[0] * u, d[1] * u, d[2] * u); move(o.high, -d[0] * u, -d[1] * u, -d[2] * u);
    right(off); return 0;
  };
  const hinge = ([h, k, a, out]: number[], lets: number, sideways: number, mend: boolean) => {
    // which way it folds: his front, carried round with the limb from how it hangs, or for an arm from where it is held out
    const { F, D, L } = out ? HIGH : LOW, up = gap(h, k), low = gap(k, a), from = out ? side : D; for (let c = 0; c < 3; c++) { d[c] = (x[k * 3 + c] - x[h * 3 + c]) / up; w[c] = x[a * 3 + c] - x[k * 3 + c]; side[c] = L[c] * out; } const cos = 1 + from[0] * d[0] + from[1] * d[1] + from[2] * d[2]; if (cos < .1) return 0; const sure = s(cos, .1, .5);
    const t = (F[0] * d[0] + F[1] * d[1] + F[2] * d[2]) / cos; for (let c = 0; c < 3; c++) n[c] = (F[c] - t * (from[c] + d[c])) * (out ? 1 : -1); const l = long(n[0], n[1], n[2]) || 1; for (let c = 0; c < 3; c++) n[c] /= l;
    const along = (w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / up, fix = (off: number, n: number[]) => { move(a, n[0], n[1], n[2]); move(k, -n[0] * (1 + along), -n[1] * (1 + along), -n[2] * (1 + along)); move(h, n[0] * along, n[1] * along, n[2] * along); right(off * sure); };
    const fold = w[0] * n[0] + w[1] * n[1] + w[2] * n[2], off = fold - (out ? .12 : .02) * low + lets; if (!mend) return Math.max(0, -off); if (off < 0) fix(off, n);
    if (!out) { const m = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], aside = w[0] * m[0] + w[1] * m[1] + w[2] * m[2], most = .45 * Math.max(0, fold) + .04 * low + sideways; if (Math.abs(aside) > most) fix(aside - Math.sign(aside) * most, m); }
    return 0;
  };
  // His waist: how far his ribs lean over his hips' own front and side, and how far they are twisted on them.
  const WAISTS = [[LOW.F, HIGH.D, 1, FOLDS[1]], [LOW.F, HIGH.D, -1, FOLDS[0]], [LOW.L, HIGH.D, 1, FOLDS[2]], [LOW.L, HIGH.D, -1, FOLDS[2]], [LOW.F, HIGH.L, 1, FOLDS[3]], [LOW.F, HIGH.L, -1, FOLDS[3]]] as [number[], number[], number, number][];
  const bend = ([a, b, way1, most]: typeof WAISTS[number], lets: number, mend: boolean) => {
    const off = most + lets - way1 * (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]); if (off >= 0 || !mend) return Math.max(0, -off); const [p, q, t] = a === LOW.F ? [BELLY, RUMP, OUT * 2 * K] : [HIL, HIR, LOW.wide], [r, u, l] = b === HIGH.D ? [WAIST, NECK, HIGH.tall] : [SHL, SHR, HIGH.wide], g = -way1 / t, h = -way1 / l;
    move(p, b[0] * g, b[1] * g, b[2] * g); move(q, -b[0] * g, -b[1] * g, -b[2] * g); move(r, a[0] * h, a[1] * h, a[2] * h); move(u, -a[0] * h, -a[1] * h, -a[2] * h); right(off); return 0;
  };
  /** A joint kept off a line. */
  const apart = ([p, a, b]: number[], least: number, mend: boolean) => {
    let t = 0; if (a !== b) { let up = 0, l = 0; for (let c = 0; c < 3; c++) { const e = x[b * 3 + c] - x[a * 3 + c]; up += e * (x[p * 3 + c] - x[a * 3 + c]); l += e * e; } t = clamp(up / l, 0, 1); }
    for (let c = 0; c < 3; c++) n[c] = x[p * 3 + c] - x[a * 3 + c] * (1 - t) - x[b * 3 + c] * t; const d = long(n[0], n[1], n[2]) || 1e-9; if (!mend || d >= least) return d; for (let c = 0; c < 3; c++) n[c] /= d;
    move(p, n[0], n[1], n[2]); move(a, -n[0] * (1 - t), -n[1] * (1 - t), -n[2] * (1 - t)); if (a !== b) move(b, -n[0] * t, -n[1] * t, -n[2] * t); right(d - least); return d;
  };
  // What he meets, at every joint and half way along every bone. n is which way is out of it.
  const touch = [...THICK.map((r, i) => ({ a: i, b: i, r: r * K, grip: GRIP[i] })), ...BONES.map(([a, b]) => ({ a, b, r: Math.min(THICK[a], THICK[b]) * K, grip: .2 }))], slid = [0, 0, 0];
  const out = (m: number, X: number, Y: number, Z: number) => {
    if (m < 0) {
      const y = f.ground(X, Z); if (Y - y > .6 * K) return Y - y; const a = (f.ground(X + .08, Z) - f.ground(X - .08, Z)) / .16, b = (f.ground(X, Z + .08) - f.ground(X, Z - .08)) / .16;
      // the edge of a step is no slope: whoever is over it lies on it, and whoever is well below the edge is beside it and goes back out
      if (Math.abs(a) > 2 || Math.abs(b) > 2) { if (y - Y > .1) { const l = Math.hypot(a, b); n[0] = -a / l; n[1] = 0; n[2] = -b / l; return -.08; } n[0] = n[2] = 0; n[1] = 1; return Y - y; }
      const l = long(a, 1, b); n[0] = -a / l; n[1] = 1 / l; n[2] = -b / l; return (Y - y) / l;
    }
    const { c, h } = f.solids[m], d = [X - c[0], Y - c[1], Z - c[2]], o = d.map((e, i) => Math.abs(e) - h[i]), far = Math.hypot(Math.max(o[0], 0), Math.max(o[1], 0), Math.max(o[2], 0));
    if (far > 0) { for (let i = 0; i < 3; i++) n[i] = Math.max(o[i], 0) * Math.sign(d[i]) / far; return far; } const i = o[0] > o[1] && o[0] > o[2] ? 0 : o[1] > o[2] ? 1 : 2; n[0] = n[1] = n[2] = 0; n[i] = Math.sign(d[i]) || 1; return o[i];
  };
  const at = (t: { a: number; b: number }, c: number) => (x[t.a * 3 + c] + x[t.b * 3 + c]) / 2, things = [-1, ...f.solids.keys()], hits = touch.flatMap(t => things.map(m => {
    // where he starts closer to it than he is thick, he is let be, and comes out slowly; a sole keeps its ankle up for as long as he stands on it
    const far = out(m, at(t, 0), at(t, 1), at(t, 2)), foot = m < 0 && t.a === t.b && (t.a === ANR || t.a === ANL); return { t, m, r: Math.min(far, foot ? SOLE * K : t.r), pressed: 0, foot, fast: 0 };
  }));
  let limp = 0, slick = 0;
  const meet = (h: typeof hits[number]) => {
    const { t } = h, X = at(t, 0), Y = at(t, 1), Z = at(t, 2); if (h.m >= 0) { const { c, h: e } = f.solids[h.m]; if (Math.abs(X - c[0]) > e[0] + h.r || Math.abs(Y - c[1]) > e[1] + h.r || Math.abs(Z - c[2]) > e[2] + h.r) return; }
    const off = out(h.m, X, Y, Z) - h.r; if (off >= 0) return; const w = t.a === t.b ? 1 : .5; h.pressed -= off;
    // as much hold as there is weight on it: less, and it slides
    for (let c = 0; c < 3; c++) slid[c] = (x[t.a * 3 + c] - was[t.a * 3 + c] + x[t.b * 3 + c] - was[t.b * 3 + c]) / 2; const inward = slid[0] * n[0] + slid[1] * n[1] + slid[2] * n[2]; for (let c = 0; c < 3; c++) slid[c] -= inward * n[c]; const l = long(slid[0], slid[1], slid[2]), hold = l ? Math.min(1, h.pressed * (h.m >= 0 && Math.abs(n[1]) < .5 ? .15 /* he slides down a wall */ : (h.foot ? 1 - .7 * limp : t.grip) * (t.a >= HIR && t.b >= HIR && t.a < N ? 1 - .85 * slick : 1)) / l) : 0;
    const A = WEIGHS[t.a], B = WEIGHS[t.b], share = w === 1 ? 1 : (A + B) / 4; for (let c = 0; c < 3; c++) { const by = (-off * n[c] - slid[c] * hold) / share; if (w === 1) x[t.a * 3 + c] += by; else { x[t.a * 3 + c] += by * A * .5; x[t.b * 3 + c] += by * B * .5; } }
  };
  const strains = REACH.map(r => reach(r, 0, false)), folds = HINGES.map(h => hinge(h, 0, 0, false)), bends = WAISTS.map(b => bend(b, 0, false)), room = APART.map(p => Math.min(p[3] * K, apart(p, 0, false)));
  const closest = HINGES.map(([h, k, a, arm]) => { const u = gap(h, k), l = gap(k, a), c = Math.cos(arm ? .6 : .55); return Math.min(gap(h, a), Math.sqrt(u * u + l * l - 2 * u * l * c)); });

  // Which way his trunk goes over: to the side the blow sends him, and a little the way he leans.
  const over = [0, 0], stood = [0, 0], high = () => x[1] - f.ground(x[0], x[2]), TORSO = [...new Set([...HIPS, ...RIBS])]; let still = 0, lands = Infinity;
  const sides = () => {
    const to = (a: number[]) => { const l = Math.hypot(a[0], a[2]) || 1; return [a[0] / l, a[2] / l]; }, lean = [(x[NECK * 3] - x[0]) / K, (x[NECK * 3 + 2] - x[2]) / K], [l, a] = [to(LOW.L), to(LOW.F)], along = (d: number[], k: number) => (f.push[0] + lean[0] * k) * d[0] + (f.push[2] + lean[1] * k) * d[1];
    const o = along(l, 3) < 0 ? -1 : 1, e = -1; // back and to that side, but not into a wall, or over a block or a step
    const floor = f.ground(x[0], x[2]), free = ([p, q]: number[]) => [.4, .8].every(d => { const X = x[0] + (l[0] * p + a[0] * q) * d * K, Z = x[2] + (l[1] * p + a[1] * q) * d * K; return f.ground(X, Z) - floor < .3 * K && f.solids.every((_, m) => out(m, X, floor + .3 * K, Z) > .1 * K); }), ways = [[o, e], [o, 0], [-o, 0], [o, -e], [-o, e], [-o, -e]], [p, q] = ways.find(free) ?? ways[0]; for (const c of [0, 1]) over[c] = (l[c] * p + a[c] * q) * (q ? .7 : 1.3 /* off a wall it takes more */);
  };
  /** While a foot is under him he keeps his hips over it, first to stay up and then so that they sink where they are. Gone soft, his shoulders go one way. */
  const sways = () => {
    const tall = s(high(), .13 * K, .25 * K), falls = s(tick, 5, BEAT + 16), late = s(tick, BEAT + 9, BEAT + 22), /* once he lies that far from where he stood nothing takes him further */ near = 1 - s(Math.hypot(x[0] - stood[0], x[2] - stood[1]) / K, .22, .36);
    if (tick < BEAT + 8) { let on = 0; stood[0] = stood[1] = 0; [ANR, ANL].forEach((a, i) => { const share = up[i] ? s(tick, 3, BEAT + 1) : 1; on += share; stood[0] += x[a * 3] * share; stood[1] += x[a * 3 + 2] * share; }); for (const c of [0, 1]) stood[c] /= on; }
    for (const c of [0, 1]) { let mid = 0, fast = 0, kilos = 0; for (const j of TORSO) { mid += x[j * 3 + c * 2] * KILOS[j]; fast += v[j * 3 + c * 2] * KILOS[j]; kilos += KILOS[j]; } mid = mid / kilos * (1 - falls) + x[c * 2] * falls; fast = fast / kilos * (1 - falls) + v[c * 2] * falls;
      const pull = clamp((stood[c] + over[c] * .2 * falls * K - mid) * 30 * (1 - late) + over[c] * (3 + 5 * s(tick, BEAT + 29, BEAT + 43)) * late * near - fast * 7, -9, 9) * tall * H; for (const j of TORSO) v[j * 3 + c * 2] += pull * (falls && j !== PELVIS && j !== HIR && j !== HIL && j !== BELLY && j !== RUMP ? 1 - .5 * falls : 1); }
    // and he does not come to lie on edge: the upper shoulder and the upper hip go on, onto his back. Face down he would come to lie over his own folded legs
    for (const [o, r, l] of [[HIGH, SHR, SHL], [LOW, HIR, HIL]] as const) { const by = -300 * late * o.L[1] * H; for (const c of [0, 2]) { v[l * 3 + c] += o.F[c] * by * WEIGHS[l]; v[r * 3 + c] -= o.F[c] * by * WEIGHS[r]; } }
    // the first moment what is left of his balance brings his back up over his hips
    for (const c of [0, 2]) { const by = clamp((x[c] - x[NECK * 3 + c]) * 600 / K - (v[NECK * 3 + c] - v[c]) * 32, -200, 200) * (1 - falls) * s(tick, 4, 9) * H; v[NECK * 3 + c] += by * WEIGHS[NECK]; v[WAIST * 3 + c] -= by * WEIGHS[WAIST]; }
    const k = (60 * falls + (way.hit ? 0 : 800) * s(tick, BEAT + 14, BEAT + 26)) * clamp((x[NECK * 3 + 1] - f.ground(x[NECK * 3], x[NECK * 3 + 2])) / K * 4 - .6, 0, 1) * H; v[NECK * 3] += over[0] * k * WEIGHS[NECK]; v[NECK * 3 + 2] += over[1] * k * WEIGHS[NECK]; v[WAIST * 3] -= over[0] * k * WEIGHS[WAIST]; v[WAIST * 3 + 2] -= over[1] * k * WEIGHS[WAIST];
  };
  /** The cut goes through his shoulders two ticks after it: they are thrown the way of the blade, the one on that side back and the other forward, and his balance brings them up again. An arm that lets go drops from the shoulder. */
  const jolts = () => {
    if (tick === 2) { const l = Math.hypot(f.push[0], f.push[2]) || 1, a = f.push[0] / l, b = f.push[2] / l, o = a * HIGH.L[0] + b * HIGH.L[2] < 0 ? -1 : 1; for (const [j, by, turn] of [[NECK, 1, 0], [SHL, .8, -o], [SHR, .8, o], [CHEST, .6, 0]]) { v[j * 3] += (a * by + HIGH.F[0] * turn) * JOLT * K; v[j * 3 + 2] += (b * by + HIGH.F[2] * turn) * JOLT * K; } }
    for (const [t, e, h] of [[2, ELL, HAL], [5, ELR, HAR]]) if (tick === t) { v[e * 3 + 1] = Math.min(0, v[e * 3 + 1]) - .6; v[h * 3 + 1] = Math.min(0, v[h * 3 + 1]) - 1.5; }
  };
  /** Once his trunk goes over, his hips tip after it and his legs slide out from under him, one further than the other, until he lies long. */
  const slides = () => {
    const a = x[0] - x[NECK * 3], b = x[2] - x[NECK * 3 + 2], l = Math.hypot(a, b) || 1, k = slick = s(l, .25 * K, .45 * K) * s(tick, BEAT + 17, BEAT + 25) * (1 - s(tick, 70, 90)); if (!k) return;
    [HIR, HIL].forEach((h, i) => { for (const [j, goal] of [[h + 1, i === later ? .33 : .25], [h + 2, i === later ? .62 : .5]]) { const far = ((x[j * 3] - x[h * 3]) * a + (x[j * 3 + 2] - x[h * 3 + 2]) * b) / l, fast = (v[j * 3] * a + v[j * 3 + 2] * b) / l, by = clamp((goal * K - far) * 90 - fast * 9, 0, SLIDE) * k * H; v[j * 3] += a / l * by; v[j * 3 + 2] += b / l * by; } });
  };
  const tall = () => { let e = 0; for (let i = 0; i < ALL; i++) e += KILOS[i] * G * x[i * 3 + 1]; return e; }, energy = () => { let e = tall(); for (let i = 0; i < ALL * 3; i++) e += KILOS[i / 3 | 0] * v[i] * v[i] / 2; return e; };
  /** How fast the upper half of him comes down, and the most of that so far. */
  const sinks = () => { let by = 0; for (const j of CROWN) by -= v[j * 3 + 1] / CROWN.length; return by; }; let most = 0;
  function step() {
    // he stands for a beat; then the one knee gives, the other, and his back. His arms have long let go.
    const legs = [0, 1].map(i => s(tick, BEAT + (later === i ? 5 : -4), BEAT + (later === i ? 15 : 8))), odd = 1 - s(tick, 6, 45), rest = 1 - s(tick, 100, 140); limp = s(tick, BEAT + 6, BEAT + 24);
    for (const h of hits) { const to = h.t.r; h.r += clamp(to - h.r, tick > BEAT ? -.002 : 0, .003); } if (tick === 4) sides();
    const loose = [...legs, /* the free arm goes at once, the one that had the axe as the hand opens */ s(tick, 3, 9), s(tick, 0, 5), s(tick, 3, BEAT + 14)], puts = s(tick, 1, 9), keeps = [500, 500, 5, 5, 260];
    for (let i = 0; i < PULLS.length; i++) { const { limb } = PULLS[i], down = up[limb], k = 1 - loose[limb]; if (limb < 2) wants[i] = pulls[i] + (stands[i] - pulls[i]) * puts * (down ? 1 : .7); softs[i] = 1 / ((down ? 5e3 : limb === 4 ? 1.2e4 : 6e4) * k * k * k + keeps[limb] * (limb < 2 ? 1 - loose[limb] : 1 - limp) + (limb === 4 ? 60 : 3)) / H / H; }
    jolts(); for (let n = 0; n < STEPS; n++) {
      was.set(x); sways(); slides(); const had = energy(); for (let i = 0; i < ALL; i++) { v[i * 3 + 1] -= G * H; for (let c = 0; c < 3; c++) x[i * 3 + c] += v[i * 3 + c] * H; } pulled.fill(0); for (const h of hits) { h.pressed = 0; if (h.t.a === h.t.b) h.fast = v[h.t.a * 3 + 1]; }
      for (let round = 0; round < ROUNDS; round++) {
        for (let i = 0; i < PULLS.length; i++) pulled[i] += span(PULLS[i].a, PULLS[i].b, wants[i], softs[i], pulled[i]);
        axes(); for (let i = 0; i < REACH.length; i++) reach(REACH[i], strains[i] * odd, true); for (let i = 0; i < WAISTS.length; i++) bend(WAISTS[i], bends[i] * odd, true); for (let i = 0; i < HINGES.length; i++) { const [h, , a] = HINGES[i]; hinge(HINGES[i], folds[i] * odd, odd * .3, true); if (gap(h, a) < closest[i]) span(h, a, closest[i]); }
        for (let i = 0; i < APART.length; i++) apart(APART[i], room[i], true);
        for (let i = 0; i < BONES.length; i++) span(BONES[i][0], BONES[i][1], bones[i]); hips.fit(); ribs.fit(); for (const h of hits) meet(h);
      }
      for (let i = 0; i < ALL; i++) { const a = i * 3, far = long(x[a] - was[a], x[a + 1] - was[a + 1], x[a + 2] - was[a + 2]), k = FASTEST * H / far; if (k < 1) for (let c = 0; c < 3; c++) x[a + c] = was[a + c] + (x[a + c] - was[a + c]) * k; }
      for (let i = 0; i < ALL * 3; i++) { v[i] = (x[i] - was[i]) / H; if (rest < 1) { v[i] *= rest; x[i] = was[i] + (x[i] - was[i]) * rest; } }
      // flesh and sinew: joints do not swing for long. A little comes back up off the ground.
      for (const p of PULLS) { const a = p.a * 3, b = p.b * 3, d = gap(p.a, p.b) || 1e-9; let fast = 0; for (let c = 0; c < 3; c++) fast += (v[a + c] - v[b + c]) * (x[a + c] - x[b + c]) / d; const by = fast * (p.limb < 2 ? 7 : p.limb < 4 ? 3 : 3) * H / (WEIGHS[p.a] + WEIGHS[p.b]); for (let c = 0; c < 3; c++) { const e = (x[a + c] - x[b + c]) / d * by; v[a + c] -= e * WEIGHS[p.a]; v[b + c] += e * WEIGHS[p.b]; } }
      // whatever pulls at him from two sides at once, only his weight gives him speed
      const is = energy(), fast = is - tall(); if (is > had) { const k = Math.sqrt(Math.max(0, fast - is + had) / fast); for (let i = 0; i < ALL * 3; i++) v[i] *= k; }
      for (const h of hits) if (h.pressed && h.fast < -.6 && h.t.a === h.t.b) v[h.t.a * 3 + 1] = Math.max(v[h.t.a * 3 + 1], -h.fast * .25);
      // the heavy end of him may bounce a little, but nothing levers it up again
      for (const i of [...HIPS, ...RIBS]) v[i * 3 + 1] = Math.min(v[i * 3 + 1], CROWN.includes(i) ? 1.1 : tick > lands + 8 ? 0 : .2);
      slow();
    }
    // his two halves meet at the waist, and no bone is ever longer or shorter than it was
    hips.fit(); ribs.fit(true); for (let i = 0; i < BONES.length; i++) { const [a, b] = BONES[i], k = bones[i] / gap(a, b); for (let c = 0; c < 3; c++) x[b * 3 + c] = x[a * 3 + c] + (x[b * 3 + c] - x[a * 3 + c]) * k; }
    const now = Float32Array.from(x.subarray(0, N * 3)), last = all[tick - 1]; let stir = 0; for (let i = 0; i < now.length; i++) stir = Math.max(stir, Math.abs(now[i] - last[i]));
    if (lands > tick && hits.some(h => h.pressed && (h.t.a === PELVIS || h.t.a === HIR || h.t.a === HIL) && h.t.a === h.t.b)) lands = tick;
    // The blow of it: his shoulders were coming down fast and are stopped. They come up a little once more, and his arms fly up and slap down.
    const by = sinks(), [X, Y, Z] = [0, 1, 2].map(c => x[CHEST * 3 + c]); most = Math.max(most, by); if (!way.hit && tick > BEAT + 16 && by < most * .5 && most > .8 && Y - f.ground(X, Z) < .36 * K) { way.hit = { tick, x: X, y: f.ground(X, Z), z: Z, speed: most }; for (const j of CROWN) v[j * 3 + 1] = most * .35; for (const j of [HAR, HAL]) v[j * 3 + 1] = most * .6; }
    still = tick > lands + 10 && stir < .0004 ? still + 1 : 0; all.push(now); turns.push(Float32Array.of(...hips.q, ...ribs.q));
  }
  return way;
}

export interface Drop {
  /** how the axe is as the hand opens, and a tick before that: its place, turn and size as sixteen numbers, column after column, the haft along its z from the right hand on and the edge along -y */ from: ArrayLike<number>; before: ArrayLike<number>;
  /** what is under a place, no higher than about there */ ground(x: number, z: number, y: number): number; /** which way it slips out of the hand along the ground, metres a second */ slips: [number, number];
  /** what it must miss that many ticks later, as lines: from, to, and how thick */ clear?(tick: number): ArrayLike<number>[];
}
/** An axe on its way down, which can be worked out a few ticks at a time as well. */
export interface Dropping { /** how it is at each tick so far, the first as the hand opens */ all: Float32Array[]; /** when and where the iron strikes the ground, and how fast: there is a clang */ hit?: Falling['hit']; to(tick: number): void }
/** Where an axe touches what it falls on: the end of the haft, its middle and its top, both corners of the edge, and the iron on both sides. */
const AXE = [[0, 0, -.23], [0, 0, .25], [0, 0, .79], [0, -.27, .55], [0, -.27, .85], [.035, .03, .7], [-.035, .03, .7]], /** where its weight sits */ HEFT = [0, -.06, .54], /** and those places from there, and with a few between them */ ENDS = AXE.map(p => p.map((c, i) => c - HEFT[i])), ALONG = [...ENDS, ...[0, .5, .65].map(z => [0, .06, z - .54]), [0, -.21, .16]], /** what it weighs, and how hard it is to turn about its own three ways */ MASS = 2.6, TURNS = [.2, .19, .035], /** how soon after the hand opens the iron is down, in seconds, from as high as a man carries it */ SOON = 13 / HZ;
/** What drops out of a dead hand: one stiff thing, its iron much the heaviest. That swings down out of the loose fingers first and strikes, jumps a little, and the haft slaps down after it. */
export function dropper(f: Drop): Dropping {
  const all = [Float32Array.from(f.from)], K = long(f.from[0], f.from[1], f.from[2]), h = H * .75, n = STEPS / .75, R = Float64Array.from([0, 1, 2, 4, 5, 6, 8, 9, 10], i => f.from[i] / K), p = [0, 0, 0], v = [0, 0, 0], w = [0, 0, 0], r = [0, 0, 0], u = [0, 0, 0]; let still = 0;
  const place = (o: number[], q: number[]) => { for (let c = 0; c < 3; c++) o[c] = (R[c] * q[0] + R[3 + c] * q[1] + R[6 + c] * q[2]) * K; }, cross = (o: number[], a: number[], b: number[]) => { const [x, y, z] = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; o[0] = x; o[1] = y; o[2] = z; };
  /** What a twist does to how it turns. */
  const eased = (o: number[], t: number[]) => { const e = [0, 1, 2].map(a => (R[a * 3] * t[0] + R[a * 3 + 1] * t[1] + R[a * 3 + 2] * t[2]) / TURNS[a] / K / K); for (let c = 0; c < 3; c++) o[c] = R[c] * e[0] + R[3 + c] * e[1] + R[6 + c] * e[2]; };
  const turn = () => { const a = long(w[0], w[1], w[2]) * h; if (a < 1e-9) return; const k = w.map(c => c * h / a), s = Math.sin(a), o = 1 - Math.cos(a), b = [0, 0, 0]; for (let i = 0; i < 9; i += 3) { const e = [R[i], R[i + 1], R[i + 2]], d = (k[0] * e[0] + k[1] * e[1] + k[2] * e[2]) * o; cross(b, k, e); for (let c = 0; c < 3; c++) R[i + c] = e[c] * (1 - o) + b[c] * s + k[c] * d; } };
  const shove = (at: number[], by: number[]) => { const t = [0, 0, 0]; for (let c = 0; c < 3; c++) v[c] += by[c] / MASS; cross(t, at, by); eased(t, t); for (let c = 0; c < 3; c++) w[c] += t[c]; };
  /** How much it takes at a point of it to change how fast that goes along a way. */
  const heavy = (at: number[], along: number[]) => { const t = [0, 0, 0]; cross(t, at, along); eased(t, t); cross(t, t, at); return 1 / (1 / MASS + t[0] * along[0] + t[1] * along[1] + t[2] * along[2]); };
  // It has the hand's own speed, and turns about the grip so that the iron is down soon; and a little about the haft, so that it does not land on its edge.
  place(r, HEFT); const low = Math.min(...AXE.map(q => { place(u, q); return f.from[13] + u[1]; })) - f.ground(f.from[12] + R[6] * .7 * K, f.from[14] + R[8] * .7 * K, f.from[13]), flat = Math.hypot(R[6], R[8]) || 1, down = clamp((low - G * SOON * SOON / 2) / SOON / (.7 * K * Math.max(.4, flat)), 1, 4.2);
  w[0] = R[8] / flat * down; w[2] = -R[6] / flat * down; const roll = 6.5 * Math.sign(R[0] * f.slips[0] + R[2] * f.slips[1] || 1); cross(u, w, r); for (let c = 0; c < 3; c++) { p[c] = f.from[12 + c] + r[c]; v[c] = clamp((f.from[12 + c] - f.before[12 + c]) * HZ, -1.5, 1.5) + u[c] + (c === 1 ? 0 : f.slips[c / 2]); w[c] += R[6 + c] * roll; }
  const way: Dropping = { all, to(end) { for (let tick = all.length; tick <= end; tick++) {
    if (still >= 4) { all.push(all[tick - 1]); continue; }
    // never through him, nor through the legs of whoever stands there: it slips past them
    if (tick < 40) for (const l of f.clear?.(tick) ?? []) { let far = Infinity; const out = [0, 0]; for (const q of ALONG) { place(r, q); const e = [0, 1, 2].map(c => p[c] + r[c]), d = [0, 1, 2].map(c => l[3 + c] - l[c]), t = clamp((d[0] * (e[0] - l[0]) + d[1] * (e[1] - l[1]) + d[2] * (e[2] - l[2])) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1), 0, 1), g = [0, 1, 2].map(c => e[c] - l[c] - d[c] * t), a = long(g[0], g[1], g[2]) - l[6]; if (a < far) { far = a; out[0] = g[0]; out[1] = g[2]; } }
      if (far < .06) { const a = Math.hypot(out[0], out[1]) || 1, by = Math.min(2, (.06 - far) * 20) - (v[0] * out[0] + v[2] * out[1]) / a; if (by > 0) { v[0] += out[0] / a * by; v[2] += out[1] / a * by; } } }
    for (let i = 0; i < n; i++) {
      v[1] -= G * h; for (let c = 0; c < 3; c++) p[c] += v[c] * h; turn(); let lift = 0;
      for (let round = 0; round < 3; round++) for (let j = 0; j < ENDS.length; j++) {
        place(r, ENDS[j]); const deep = f.ground(p[0] + r[0], p[2] + r[2], p[1] + r[1]) + .02 * K - p[1] - r[1]; if (deep < 0) continue; lift = Math.max(lift, deep); cross(u, w, r); for (let c = 0; c < 3; c++) u[c] += v[c]; if (u[1] >= 0) continue;
        if (!way.hit && j > 1) way.hit = { tick, x: p[0] + r[0], y: p[1] + r[1], z: p[2] + r[2], speed: -u[1] };
        const by = -u[1] * (u[1] < -.5 ? 1.15 : 1) * heavy(r, [0, 1, 0]), l = Math.hypot(u[0], u[2]), drag = l ? Math.min(.5 * by, l * heavy(r, [u[0] / l, 0, u[2] / l])) / l : 0; shove(r, [-u[0] * drag, by, -u[2] * drag]);
      }
      p[1] += Math.min(lift, .004) * .5; if (lift) for (let c = 0; c < 3; c++) { w[c] *= 1 - 12 * h; v[c] *= 1 - 4 * h; }
    }
    place(r, HEFT); const now = Float32Array.from(all[0]), last = all[tick - 1]; for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) now[a * 4 + c] = R[a * 3 + c] * K; for (let c = 0; c < 3; c++) now[12 + c] = p[c] - r[c];
    let stir = 0; for (let i = 0; i < 16; i++) stir = Math.max(stir, Math.abs(now[i] - last[i])); still = way.hit && stir < .002 ? still + 1 : 0; all.push(now);
  } } };
  return way;
}
