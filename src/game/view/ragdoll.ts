// How a body goes down once nobody holds it up any more: a shock goes through his shoulders, both knees go, and he tips over sideways as he drops, never up and hardly round, his chest as fast as anything falls, onto a shoulder. There he stops dead, jumps once and rolls onto his chest. That much of it is acted: his trunk goes the way that is written here, from however he stood, and his limbs hang on it. From the hit on he is only fifteen joints on fixed bones, and whatever is under and around him. Only for the eye: the battle knows nothing of it.
// No clock and no chance in it: the same start always falls the same way, worked out in one go or a few ticks at a time.
import { Matrix4, Quaternion, Vector3 } from 'three';
export const JOINTS = ['pelvis', 'chest', 'neck', 'shoulderR', 'elbowR', 'handR', 'shoulderL', 'elbowL', 'handL', 'hipR', 'kneeR', 'ankleR', 'hipL', 'kneeL', 'ankleL'] as const;
const N = JOINTS.length, [PELVIS, CHEST, NECK, SHR, ELR, HAR, SHL, ELL, HAL, HIR, KNR, ANR, HIL, KNL, ANL] = JOINTS.map((_, i) => i);
/** His waist, where the trunk bends, and points in front of and behind the chest and the hips, so that each of the two has a front, and weight there. */
const WAIST = N, FRONT = N + 1, BACK = N + 2, BELLY = N + 3, RUMP = N + 4, ALL = N + 5, OUT = .2;
export interface Fall {
  /** where his joints are drawn as it starts, as x, y, z in the world, in the order of JOINTS */ now: Float32Array; /** and a tick before that */ before: Float32Array;
  /** how much larger than a man he is */ scale: number; /** what the blow gives him, metres a second */ push: [number, number, number]; /** the joint it gives the most to */ at: number; /** the side a blow from above drags down and back with it, 1 for his left: he catches himself with half a step of that foot before his knees go */ drags?: 1 | -1; /** he is on a knee already: he goes over the way the blow sends him, and is down the sooner */ kneels?: true;
  /** who stands or lies near him, for one whom the blow drags down or who kneels: lines on the ground from x, z to x, z, and how thick */ near?: number[][];
  ground(x: number, z: number): number; /** boxes in his way: the middle, and half their size */ solids: { c: [number, number, number]; h: [number, number, number] }[];
}
/** A fall that can be worked out a few ticks at a time. */
export interface Falling {
  /** where his joints are at each tick so far, the first being the start itself */ all: Float32Array[];
  /** how his hips and his chest have turned in the world since the start, at each of those ticks: two quaternions, x y z w. His spine bends evenly between the two. */ turns: Float32Array[];
  /** when and where his chest or a shoulder strikes the ground, and how fast it came down, in metres a second: there is dust and a thud. Nothing for as long as it has not happened yet. */ hit?: { tick: number; x: number; y: number; z: number; speed: number };
  /** the tick his knees strike */ knees: number; /** and the one his shoulder does, if the blow dragged him down */ down?: number;
  /** works out all ticks up to that one which are not there yet */ to(tick: number): void;
}
/** How many ticks before his shoulder his hips are down, which is hardly any: he goes over long and all of him strikes at once; and how many after it his chest slaps down. */
export const HIPS_FIRST = 1, SLAPS = 2, /** how many ticks earlier the hips and how many later the head of one whom the blow drags down */ SITS = 2, WHIPS = 2;
const HZ = 60, STEPS = 6, ROUNDS = 4, H = 1 / HZ / STEPS, G = 9.81, FASTEST = 7, /** the tick his hips begin to drop at */ GIVES = .4, /** how much of his weight his legs no longer hold, and the tick he begins to roll at */ FOLDING = .95, ROLLS = 6, /** how much lower his chest strikes than his hips: it does not */ DIVES = -.12, /** for how long and how high his chest comes up again once it is down, and how far he slides on */ HOPS = 10, HOP = .087, SLIDES = .13, /** how much of its speed his chest keeps as his knees strike, for how many ticks that holds it up, and how many ticks later than a stone he is down for it */ JARS = .58, CHECKS = 1, LOSES = 3;
/** One whom the blow drags down: how far it throws him, as a share of his size; when his knees strike, the first of them, and when his shoulder does; how far on his side he strikes, and lies; how many ticks his hips come round after his chest; how far beside the way it sends him he may go. */
const THROWN = .42, KNEELS = 8.5, FELLED = 22.5, ONTO = .34, /** his hips further than his chest, so that his knees stay where he knelt */ HIPPED = .5, LEADS = 1.5, ASIDE = [0, .25, -.25, .5, -.5, .75, -.75, 1, -1, 1.3, -1.3, 1.65, -1.65, 2.1, -2.1, 2.6, -2.6, Math.PI];
/** A way through a few places at a given speed at each: [tick, place, speed]. */
const glide = (keys: number[][]) => (t: number) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const [a, p, v] = keys[i], [b, q, w] = keys[i + 1], h = b - a, u = clamp((t - a) / h, 0, 1), k = u * u * (3 - 2 * u); return p + (q - p) * k + h * (v * u * (1 - u) ** 2 - w * u * u * (1 - u)); };
/** How far down his chest has come: a jerk, onto his knees, on down over them as he sways there, and over, faster until he strikes. And how far round he is: with the jerk at once, on all the while he sways, and chest down before any of him but his knees is on the ground, so that he lies as he lands. */
const SINKS = glide([[0, 0, .01], [2, .05, .036], [9, .32, .03], [15.5, .49, .036], [FELLED, 1, .115]]), WRENCH = glide([[0, 0, .05], [2, .2, .05], [15, .76, .045], [FELLED - 3, 1, .03]]);
/** How near two lines on the ground come to each other: the first four numbers of `l`, and from X, Z to U, W. */
const apart2 = ([a, b, c, d]: ArrayLike<number> & Iterable<number>, X: number, Z: number, U: number, W: number) => { let least = Infinity; for (let i = 0; i <= 8; i++) { const x = X + (U - X) * i / 8, z = Z + (W - Z) * i / 8, e = c - a, g = d - b, t = clamp(((x - a) * e + (z - b) * g) / (e * e + g * g || 1), 0, 1); least = Math.min(least, Math.hypot(x - a - e * t, z - b - g * t)); } return least; };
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
  const way: Falling = { knees: 0, all: [Float32Array.from(f.now)], turns: [Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1)], to(end) { for (tick = all.length; tick <= end; tick++) if (still >= 4) { all.push(all[tick - 1]); turns.push(turns[tick - 1]); } else step(); } }, { all, turns } = way, x = new Float64Array(ALL * 3), was = new Float64Array(ALL * 3), v = new Float64Array(ALL * 3), K = f.scale; let tick = 0;
  const gap = (a: number, b: number) => long(x[a * 3] - x[b * 3], x[a * 3 + 1] - x[b * 3 + 1], x[a * 3 + 2] - x[b * 3 + 2]);
  const fill = (p: Float32Array, o: Float64Array) => {
    o.set(p); const at = (i: number) => [o[i * 3], o[i * 3 + 1], o[i * 3 + 2]], less = (a: number[], b: number[]) => a.map((c, i) => c - b[i]), up = less(at(NECK), at(CHEST)), k = .35 * Math.hypot(...less(at(CHEST), at(PELVIS))) / (Math.hypot(...up) || 1);
    for (let c = 0; c < 3; c++) o[WAIST * 3 + c] = o[CHEST * 3 + c] - up[c] * k;
    for (const [r, l, low, high, on, ahead, behind] of [[HIR, HIL, PELVIS, WAIST, PELVIS, BELLY, RUMP], [SHR, SHL, WAIST, NECK, CHEST, FRONT, BACK]]) { const a = less(at(l), at(r)), u = less(at(high), at(low)), n = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]], d = OUT * K / (Math.hypot(...n) || 1); for (let c = 0; c < 3; c++) { o[ahead * 3 + c] = o[on * 3 + c] + n[c] * d; o[behind * 3 + c] = o[on * 3 + c] - n[c] * d; } }
  };
  fill(f.before, was); fill(f.now, x);
  // the blow jolts what is near it; of the way he had, his feet take half at once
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
  const hips = piece(HIPS), ribs = piece(RIBS), bones = BONES.map(([a, b]) => gap(a, b)), pulls = PULLS.map(p => gap(p.a, p.b)), pulled = new Float64Array(PULLS.length), softs = new Float64Array(PULLS.length);
  // Forward, down and to his left, of his hips and of his ribs, as they are now, and how far apart the points are that say so.
  const frame = (ahead: number, behind: number, low: number, high: number, r: number, l: number) => ({ F: [0, 0, 0], D: [0, 0, 0], L: [0, 0, 0], ahead, behind, low, high, r, l, tall: gap(low, high), wide: gap(l, r) }), LOW = frame(BELLY, RUMP, PELVIS, WAIST, HIR, HIL), HIGH = frame(FRONT, BACK, WAIST, NECK, SHR, SHL), d = [0, 0, 0], n = [0, 0, 0], w = [0, 0, 0], side = [0, 0, 0];
  const axes = () => { for (const o of [LOW, HIGH]) for (let c = 0; c < 3; c++) { o.F[c] = (x[o.ahead * 3 + c] - x[o.behind * 3 + c]) / (OUT * 2 * K); o.D[c] = (x[o.low * 3 + c] - x[o.high * 3 + c]) / o.tall; o.L[c] = (x[o.l * 3 + c] - x[o.r * 3 + c]) / o.wide; } };
  axes();

  /** Moves some joints along the ways given for each, so that what is wrong by `off` comes right. */
  const js = new Int32Array(8), ways = new Float64Array(24), /** how easily each joint gives way: his trunk hardly, while it is acted */ light = Float64Array.from(WEIGHS); let used = 0;
  const move = (j: number, a: number, b: number, c: number) => { js[used] = j; ways[used * 3] = a; ways[used * 3 + 1] = b; ways[used++ * 3 + 2] = c; };
  const right = (off: number, soft = 0) => { let sum = soft; for (let i = 0; i < used; i++) { const a = ways[i * 3], b = ways[i * 3 + 1], c = ways[i * 3 + 2]; sum += light[js[i]] * (a * a + b * b + c * c); } const by = sum > 1e-9 ? off / sum : 0; for (let i = 0; i < used; i++) for (let c = 0; c < 3; c++) x[js[i] * 3 + c] -= ways[i * 3 + c] * light[js[i]] * by; used = 0; return by; };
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
  let limp = 0, blocked = false;
  const meet = (h: typeof hits[number]) => {
    const { t } = h, X = at(t, 0), Y = at(t, 1), Z = at(t, 2); if (h.m >= 0) { const { c, h: e } = f.solids[h.m]; if (Math.abs(X - c[0]) > e[0] + h.r || Math.abs(Y - c[1]) > e[1] + h.r || Math.abs(Z - c[2]) > e[2] + h.r) return; }
    const off = out(h.m, X, Y, Z) - h.r; if (off >= 0) return; const w = t.a === t.b ? 1 : .5; h.pressed -= off; if (h.m >= 0 && off < -.03 && TORSO.includes(t.a)) blocked = true;
    // as much hold as there is weight on it: less, and it slides
    for (let c = 0; c < 3; c++) slid[c] = (x[t.a * 3 + c] - was[t.a * 3 + c] + x[t.b * 3 + c] - was[t.b * 3 + c]) / 2; const inward = slid[0] * n[0] + slid[1] * n[1] + slid[2] * n[2]; for (let c = 0; c < 3; c++) slid[c] -= inward * n[c]; const l = long(slid[0], slid[1], slid[2]), hold = l ? Math.min(1, h.pressed * (h.m >= 0 && Math.abs(n[1]) < .5 ? .15 /* he slides down a wall */ : (h.foot ? 1 - .7 * limp : t.grip) * (t.a >= HIR && t.b >= HIR && t.a < N ? .3 : 1)) / l) : 0;
    const A = light[t.a], B = light[t.b], share = w === 1 ? 1 : (A + B) / 4; for (let c = 0; c < 3; c++) { const by = (-off * n[c] - slid[c] * hold) / share; if (w === 1) x[t.a * 3 + c] += by; else { x[t.a * 3 + c] += by * A * .5; x[t.b * 3 + c] += by * B * .5; } }
  };
  const strains = REACH.map(r => reach(r, 0, false)), folds = HINGES.map(h => hinge(h, 0, 0, false)), bends = WAISTS.map(b => bend(b, 0, false)), room = APART.map(p => Math.min(p[3] * K, apart(p, 0, false)));
  const closest = HINGES.map(([h, k, a, arm]) => { const u = gap(h, k), l = gap(k, a), c = Math.cos(arm ? .6 : .55); return Math.min(gap(h, a), Math.sqrt(u * u + l * l - 2 * u * l * c)); });

  const TORSO = [...new Set([...HIPS, ...RIBS])]; let still = 0, lands = Infinity;
  /** The acted part. Where his trunk is and which way it is turned `t` ticks after the cut, and where his legs come to lie. */
  const acts = (() => {
    const V = (a: ArrayLike<number> = [0, 0, 0], i = 0) => new Vector3(a[i], a[i + 1], a[i + 2]), spot = (i: number) => V(x, i * 3), UP = V([0, 1, 0]), way1 = (a: number) => V([Math.sin(a), 0, Math.cos(a)]), heading = (a: ArrayLike<number>) => Math.atan2(a[0], a[2]), off = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    /** Turned so that his back points one way and his front, as near as can be, another. */
    const turn = (back: Vector3, front: Vector3) => { const y = back.clone().normalize(), a = new Vector3().crossVectors(y, front).normalize(); return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(a, y, new Vector3().crossVectors(a, y))); };
    const [low, high] = [LOW, HIGH].map(o => turn(V(o.D).negate(), V(o.F))), front = heading([LOW.F[0] + HIGH.F[0], 0, LOW.F[2] + HIGH.F[2]]), /** no two of them alike */ odd = Math.sin(front * 5 + x[HAR * 3 + 1] * 9), hip = spot(PELVIS), floor = f.ground(hip.x, hip.z);
    // He goes over the way the blow sends him and on from there away from whoever struck it, but never flat on his back, and not into a wall, or over a block or a step.
    const sent = off(heading(f.push) - front), side = f.drags ?? (Math.sign(sent) || 1), free = (a: number) => [-.3, .4, .8, 1.1].every(d => { const X = hip.x + Math.sin(a) * d * K, Z = hip.z + Math.cos(a) * d * K; return Math.abs(f.ground(X, Z) - floor) < (.15 + Math.abs(d) * .3) * K && f.solids.every((_, m) => out(m, X, floor + .3 * K, Z) > .2 * K); });
    const goes = side * (Math.hypot(f.push[0], f.push[2]) > .01 ? Math.max(Math.abs(sent) - .9, Math.min(Math.abs(sent) + .55, 1.95) + .1 * odd) : 1.2), over = f.drags || f.kneels ? drops() : [goes, goes - side * .6, goes - side * 1.2, -goes, side * .6 - goes, 0, side * 2.2, -side * 2.2, Math.PI].map(a => front + a).find(free) ?? front + goes, D = way1(over), P = way1(over - side * Math.PI / 2);
    /** Where the blow sends one whom it drags down: that way, or as little beside it as he has to go so as not to come down on anybody. Where nothing is free it is where he is least in the way. */
    function drops() { let best = 0, least = Infinity; for (const by of ASIDE) { const a = heading(f.push) + by * side, bad = Math.abs(by) * .12 + (free(a) ? 0 : 9) + (f.near ?? []).reduce((n, l) => { const over = Math.max(0, l[4] + .38 * K - apart2(l, hip.x - Math.sin(a) * .2 * K, hip.z - Math.cos(a) * .2 * K, hip.x + Math.sin(a) * 1.3 * K, hip.z + Math.cos(a) * 1.3 * K)); return n + over * (1 + 2 * over) /* close by two is better than right through one */ * (l[5] ?? 1); }, 0); if (bad < least) { least = bad; best = a; } } return best; }
    const h0 = hip.y - floor, kneels = Math.min(h0, .43 * K);
    const on = (p: Vector3, up: number) => p.setY(f.ground(p.x, p.z) + up * K), go = V(Array.from({ length: 3 }, (_, c) => c === 1 ? 0 : (x[c] - was[c]) * HZ * .06)), lies = hip.clone().add(go).addScaledVector(D, (f.drags ? THROWN : .36) * K), along = on(lies.clone().addScaledVector(D, .5 * K), 0).sub(on(lies, 0)).normalize(), bank = new Vector3().crossVectors(along, P).multiplyScalar(Math.sign(new Vector3().crossVectors(along, P).y));
    /** Lying that way, with his chest that much lower than his hips and that far on his side. */
    const lain = (dives: number, roll: number) => turn(along.clone().addScaledVector(UP, -dives), P.clone().multiplyScalar(Math.sin(roll)).addScaledVector(bank, -Math.cos(roll)));
    // He tips over as he is, the way a post does, and rolls towards his chest on the way: his hips and his ribs each from the way they pointed. He strikes on that shoulder, still well on his side.
    const drags = f.drags, tips = [low, high].map((q, i) => {
      const from = UP.clone().applyQuaternion(q), to = along.clone().addScaledVector(UP, -DIVES).normalize(), over = new Quaternion().setFromUnitVectors(from, to).multiply(q), f = V([0, 0, 1]).applyQuaternion(over), on = clamp(Math.abs(off(Math.atan2(f.dot(P), -f.dot(bank)))), .42 + .06 * odd, i ? .5 : .5), faces = Math.atan2(f.dot(P), -f.dot(bank)), ends = lain(DIVES, drags ? i ? ONTO : clamp(faces, -HIPPED, HIPPED) : on), g = V([0, 0, 1]).applyQuaternion(ends), roll = Math.atan2(new Vector3().crossVectors(f, g).dot(to), f.dot(g));
      return { q, from, ends, roll, faces, full: new Quaternion().setFromUnitVectors(from, to) };
    }), none = new Quaternion(), [lowS, highS] = tips.map(t => t.ends), [lowL, highL] = drags ? [lowS, highS] : [lain(0, .13), lain(0, .12 + .05 * odd)];
    const at = hip.clone(), a = new Quaternion(), b = new Quaternion(), p = new Vector3(), w = new Vector3(), shapes = [...HIPS.map(i => ({ i, of: 0, p: spot(i).sub(hip) })), ...RIBS.filter(i => i !== WAIST).map(i => ({ i, of: 1, p: spot(i).sub(spot(WAIST)) }))], waist = spot(WAIST).sub(hip), bow = new Vector3(f.push[2], 0, -f.push[0]).normalize(), jar = new Quaternion(), start = [low.clone().invert(), high.clone().invert()]; let tipped = 0;
    /** How high his hips are when the thickest of him just touches the ground there, turned as a and b say. */
    const rests = (at: Vector3, most = 1) => { w.copy(waist).applyQuaternion(a); let least = -Infinity; for (const { i, of, p: q } of shapes) if (i < THICK.length && of <= most) { p.copy(q).applyQuaternion(of ? b : a); if (of) p.add(w); least = Math.max(least, f.ground(at.x + p.x, at.z + p.z) + THICK[i] * K - p.y); } return least; };
    a.copy(lowS).multiply(start[0]); b.copy(highS).multiply(start[1]); const strikes = rests(lies);
    // His chest comes down as fast as anything falls. His knees strike and check it; then he pitches over them, the faster for it, and it strikes at `down`. It gets faster all the way. Without that check all of him sinks as evenly as in water.
    const breast = spot(CHEST).sub(spot(WAIST)), chest0 = x[CHEST * 3 + 1], under = strikes + waist.clone().applyQuaternion(a).y + breast.clone().applyQuaternion(b).y, stone = Math.floor(clamp(Math.sqrt(2 * Math.max(0, chest0 - under) / G) * HZ, f.kneels ? 18 : 25, 27.9)) + 5 / 6, g = 2 * (chest0 - under) / stone ** 2, folds = FOLDING * g, late = 0, knees = drags ? KNEELS : GIVES + late + Math.sqrt(2 * (h0 - kneels) / folds), kneeling = !drags && knees - late > 8, down = drags ? FELLED : late + (kneeling ? stone + LOSES : stone), sits = drags ? SITS : HIPS_FIRST, hop = drags ? HOP * .95 : HOP, seat = down - sits, /** how fast his chest is and how far down as his knees strike, how fast after that, how long it gets faster again, which is until it strikes, and by how much */ fast = g * (knees - late), jarred = fast * JARS, runs = down - knees - CHECKS, gains = (chest0 - under - fast * (knees - late) / 2 - jarred * (CHECKS + runs)) / runs ** 1.5 /* faster and faster, and most of that at once: with even gains his neck would whip round */; a.copy(lowL).multiply(start[0]); b.copy(highL).multiply(start[1]); lies.addScaledVector(D, (drags ? .03 : SLIDES) * K); lies.y = rests(lies); const rears = new Vector3().crossVectors(along, UP).normalize();
    /** How much higher than where they strike his hips are, of what they were: down to his knees at once with those, and then off them onto the ground, before his chest is there. */
    function seated(t: number) { const low = clamp((floor + kneels - strikes) / (hip.y - strikes), 0, 1); if (drags) return glide([[0, 1, 0], [knees, low, -.04 * low], [15.5, low * .72, -.055 * low], [seat, 0, -.22 * low]] /* his thighs carry them, over knees that stay where they are, until his trunk goes over */)(t); return t < knees ? 1 - (1 - low) * (t / knees) ** 1.7 : low * (1 - clamp((t - knees) / (seat - knees), 0, 1) ** 1.4); }
    /** Where a limb comes to lie: each joint, from when on after his shoulder is down it goes there, and how high it jumps off that place once. */
    type Lain = { j: number; p: Vector3; late: number; hop: number };
    // The knee on the side he faces is drawn up a little and that leg comes down last, its heel loose. The other lies out to the other side.
    const legs = [HIR, HIL].map((h, i): Lain[] => { const from = spot(h).sub(hip).applyQuaternion(a).add(lies), top = (from.x - lies.x) * P.x + (from.z - lies.z) * P.z > 0, [up, low] = top ? [(drags ? .28 : .4) + .12 * odd, -.3 + .1 * odd] : [-.16, -.28], late = drags ? -8 : top ? kneeling ? -3 : -1 : -7, to = (p: Vector3, a: number, long: number, high: number) => on(p.clone().addScaledVector(D, -long * Math.cos(a)).addScaledVector(P, long * Math.sin(a)), high), knee = to(from, up, bones[4 + i * 2], .075); return [{ j: h + 1, p: knee, late, hop: 0 }, { j: h + 2, p: to(knee, low, bones[5 + i * 2], .08), late, hop: drags ? .02 : top ? .085 : .055 }]; });
    /** One whom the blow drags down goes over his knees, and they stay where they are: each thigh lies from his hip to where that knee struck, and the shin stays folded behind it until the fall has knocked all hold out of him. Then it swings open over the ground, and he lies there at full length. */
    const joints = [HIR, HIL].map(h => spot(h).sub(hip).applyQuaternion(a).add(lies)), opens: ((t: number) => void)[] = [], stays = (i: number) => {
      const [knee, ankle] = legs[i], j = knee.j, from = joints[i], flat = (long: number, up: number) => Math.sqrt(Math.max(.1, long * long - up * up)), way = (a: number, p: Vector3) => p.addScaledVector(D, -Math.cos(a)).addScaledVector(P, Math.sin(a)), angle = (X: number, Z: number) => Math.atan2(X * P.x + Z * P.z, -X * D.x - Z * D.z), long = [4, 5].map(n => bones[n + i * 2]);
      const turns = Math.sign(tips[0].faces) || 1, thigh = turns * clamp(turns * angle(x[j * 3] - from.x, x[j * 3 + 2] - from.z), -1.1, 1.3), folded = turns * off(thigh - angle(x[j * 3 + 3] - x[j * 3], x[j * 3 + 5] - x[j * 3 + 2])), shin = clamp(folded < -1.2 ? folded + 2 * Math.PI : folded, .3, from.y > lies.y ? 1.6 : 2.1 /* the upper one falls open over the other */), to = (o: Vector3, a: number, far: number, up: number) => { const at = way(a, V()).multiplyScalar(far).add(o); return on(at, up); };
      knee.p.copy(to(from, thigh, flat(long[0], from.y - f.ground(from.x, from.z) - .075 * K), .075)); opens[i] = t => { ankle.p.copy(to(knee.p, thigh - turns * (shin - Math.max(0, shin - (i ? .5 : .3)) * s(t, down - 3, down + 9)), long[1], .08)); }; opens[i](0);
    };
    const ribs = waist.clone().applyQuaternion(a).add(lies), chest = (i: number) => spot(i).sub(spot(WAIST)).applyQuaternion(b).add(ribs), [shR, shL] = [chest(SHR), chest(SHL)];
    // The arm he lies on is thrown out past his shoulder, or out in front of him if it had the axe: that lies further on. The other one falls down in front of him, a little after the rest.
    const arms = [[SHR, shR, shL], [SHL, shL, shR]].map(([i, own, other], n) => { const under = (own as Vector3).y < (other as Vector3).y, [d, q, e, r] = under ? n ? [.8, .6, .35 + .3 * odd, .93] : [-.2, .98, -.3, .95] : [-.35, .93, .5, .86 + .1 * odd], elbow = on((own as Vector3).clone().addScaledVector(D, d * bones[n * 2]).addScaledVector(P, q * bones[n * 2]), .06), hand = on(elbow.clone().addScaledVector(D, e * bones[n * 2 + 1]).addScaledVector(P, r * bones[n * 2 + 1]), .05); const late = under ? 1 : 4; return { under, to: [{ j: i as number + 1, p: elbow, late: late - 1, hop: .02 }, { j: i as number + 2, p: hand, late, hop: .05 }] as Lain[] }; });
    const first = side > 0 ? KNL : KNR, back = D.clone().multiplyScalar(-.7), trails = arms.flatMap(({ under, to }, n) => to.map(({ j, p }, i) => ({ j, sh: n ? SHL : SHR, long: bones[n * 2] + i * bones[n * 2 + 1], way: under ? p.clone().sub(n ? shL : shR).setY(0).normalize() : P, p: new Vector3() })));
    /** How far his chest is up off the ground again: once. */
    const hops = (on: number) => { const one = (from: number, long: number) => { const u = clamp((on - from) / long, 0, 1); return 4 * u * (1 - u); }; return drags ? one(1, 7) : one(SLAPS, HOPS); };
    /** How far down his chest has come. */
    const falls = (t: number) => { const u = Math.max(0, t - late); return drags ? (chest0 - under) * SINKS(t) : kneeling ? t < knees ? g * u * u / 2 : fast * (knees - late) / 2 + jarred * (t - knees) + gains * Math.max(0, t - knees - CHECKS) ** 1.5 : g * u * u / 2; }, kneelt = falls(knees);
    return { stays, opens, front, knees, kneeling, down, first, legs: legs.flat(), arms: arms.flatMap(a => a.to), /** Neither arm holds him up. They hang and drag behind him, and as he comes down on them they give way outward, the hands always higher than what they would lean on, and slap down once he is there. */ gives: (t: number) => trails.map(({ j, sh, long, way, p }) => { const y = x[sh * 3 + 1], low = Math.min(.95, .75 * Math.max(0, y - f.ground(x[sh * 3], x[sh * 3 + 2]) - .1 * K) / (bones[0] + bones[1])); p.copy(way).lerp(back, .5 * (1 - s(t, down - 9, down - 1))).multiplyScalar(long * Math.sqrt(1 - low * low)).add(spot(sh)).y -= long * low; return p; }), to(t: number) {
      const /* From his knees up he goes over in one piece, as a post does: his hips stay over his knees and come down only as his chest does. Sat down on his heels first he is a ball that unrolls. */ stands = t < knees ? 1 : clamp(1 - (falls(Math.min(t + sits * s(t, knees, seat), down)) - kneelt) / (chest0 - under - kneelt), 0, 1), e = clamp(t / Math.max(knees, 11), 0, 1), fell = Math.max(0, Math.min(t, knees) - GIVES - late), on = Math.max(0, t - down), slap = drags ? clamp((on - 1) / 8, 0, 1) : clamp((on - SLAPS) / HOPS, 0, 1), rolls = s(t, ROLLS, down + 1) / s(down, ROLLS, down + 1), jolt = s(t, 0, 5) * (1 - s(t, 6, 18));
      at.copy(hip).addScaledVector(go, 1 - Math.exp(-t / 8)).addScaledVector(D, .08 * K * e * e + .28 * K * (1 - stands * stands) ** .8 + SLIDES * K * (1 - Math.exp(-on / 5)));
      at.y = t > knees ? strikes + (floor + kneels - strikes) * stands : hip.y - folds * fell * fell / 2; if (drags) { /* his knees give under him, his hips go down off them and his shoulders over those */ const u = SINKS(t); at.copy(hip).addScaledVector(go, 1 - Math.exp(-t / 8)).addScaledVector(D, (THROWN * SINKS(Math.min(t, seat)) / SINKS(seat) + .03 * (1 - Math.exp(-on / 2))) * K); at.y = strikes + (hip.y - strikes) * seated(t); } const sinks = at.y;
      // The blow takes his shoulders along and turns them a little.
      const tip = (k: number) => {
        [a, b].forEach((o, i) => { const { q, from, full, roll } = tips[i]; p.copy(from); o.copy(none).slerp(full, k); p.applyQuaternion(o); o.multiply(q).premultiply(jar.setFromAxisAngle(p, roll * (drags ? WRENCH(i ? t : Math.max(0, t - LEADS)) : rolls))); });
        // his back straightens as he goes: bent as he stood he would go over as a ball
        if (!drags) b.slerp(a, .9 * s(t, 6, 15)); if (drags) { const by = drags * s(t, .7, 2.7) * (1 - s(t, 6, seat)), F = p.set(0, 0, 1).applyQuaternion(b).setY(0).normalize(); b.premultiply(jar.setFromAxisAngle(F, -.7 * by)); a.premultiply(jar.setFromAxisAngle(F, -.24 * by)); /* the shoulder it struck goes down first */ } else b.premultiply(jar.setFromAxisAngle(bow, .3 * jolt)).premultiply(jar.setFromAxisAngle(UP, .3 * side * jolt)); a.multiply(start[0]); b.multiply(start[1]); if (t > seat - 3) at.y = Math.max(sinks, rests(at, 0)); return at.y + w.copy(waist).applyQuaternion(a).y + p.copy(breast).applyQuaternion(b).y;
      };
      // His shoulder is down. His chest rolls onto the ground after it and his hips after that, a little too far and back; then that end of him comes up once more and drops.
      if (on) {
        const up = hops(on), rock = .06 * Math.sin(Math.PI * slap); jar.setFromAxisAngle(rears, hop * 2.9 * up);
        b.copy(highS).slerp(highL, s(on, -1, SLAPS + 1) + rock).premultiply(jar).multiply(start[1]); a.copy(lowS).slerp(lowL, s(on, 0, SLAPS + 2)).premultiply(jar.setFromAxisAngle(rears, hop * 1.5 * up)).multiply(start[0]);
      }
      else { const want = chest0 - falls(t); let hi = 1; for (let k = tipped, n = 0; n < 12; n++) { const mid = (k + hi) / 2; if (tip(mid) > want) k = mid; else hi = mid; } tipped = hi; tip(hi); }
      if (on) at.y = rests(at) + .55 * hop * K * hops(on);
      w.copy(waist).applyQuaternion(a).add(at); for (const { i, of, p: q } of shapes) { p.copy(q).applyQuaternion(of ? b : a).add(of ? w : at); p.toArray(x, i * 3); }
    } };
  })(); way.knees = Math.ceil(acts.knees); if (f.drags) way.down = acts.down;
  const tall = () => { let e = 0; for (let i = 0; i < ALL; i++) e += KILOS[i] * G * x[i * 3 + 1]; return e; }, energy = () => { let e = tall(); for (let i = 0; i < ALL * 3; i++) e += KILOS[i / 3 | 0] * v[i] * v[i] / 2; return e; };
  /** How fast the upper half of him comes down, and the most of that so far. */
  const sinks = () => { let by = 0; for (const j of CROWN) by -= v[j * 3 + 1] / CROWN.length; return by; }; let most = 0;
  let stood = false; const flung: boolean[] = [], lifts = [KNR, KNL].map(j => Math.max(0, x[j * 3 + 1] - f.ground(x[j * 3], x[j * 3 + 2]) - THICK[j] * K)), pins: (number[] | undefined)[] = [KNR, KNL].map((j, i) => lifts[i] < .2 * K ? [...x.subarray(j * 3, j * 3 + 3)] : undefined);
  function step() {
    // The trunk is acted until it strikes, and let go at once when something is in its way; his limbs are slack from the first ticks on.
    const { knees, down } = acts, /** when his legs come round into line with him */ trail = f.drags ? 14 : Math.max(knees, 12), end = way.hit?.tick ?? (blocked ? 80 : down + 20), odd = 1 - s(tick, 6, 45), rest = 1 - (f.drags && !blocked ? s(tick, end + 9, end + 17) : s(tick, end + 14, end + 23)); limp = s(tick, 4, knees);
    for (const h of hits) { const to = h.t.r; h.r += clamp(to - h.r, -.002, .003); }
    const loose = [s(tick, 0, f.drags ? 3 : 7), s(tick, 1, 8), /* the free arm goes at once, the one that had the axe as the hand opens */ s(tick, 3, 9), s(tick, 0, 5), s(tick, 3, knees)], keeps = [4, 4, 2, 2, 260];
    for (let i = 0; i < PULLS.length; i++) { const { limb } = PULLS[i], k = 1 - loose[limb]; softs[i] = 1 / ((limb === 4 ? 1.2e4 : 6e4) * k * k * k + keeps[limb] + (limb === 4 ? 60 : 3)) / H / H; }
    for (let n = 0; n < STEPS; n++) {
      const t = tick - 1 + (n + 1) / STEPS, acted = !blocked, hangs = blocked ? 0 : f.drags ? .07 * s(t, 0, 3) * (1 - s(t, 9, 15)) /* what he held up drops at once */ : .03 * s(t, 3, 8) * (1 - s(t, 8, 14)); for (const j of TORSO) light[j] = WEIGHS[j] * (acted ? .03 : 1);
      was.set(x); const had = energy(); for (let i = 0; i < ALL; i++) { v[i * 3 + 1] -= G * H; for (let c = 0; c < 3; c++) x[i * 3 + c] += v[i * 3 + c] * H; } pulled.fill(0); for (const h of hits) { h.pressed = 0; if (h.t.a === h.t.b) h.fast = v[h.t.a * 3 + 1]; }
      if (acted) {
        acts.to(t); const gives = acts.gives(t), draw = (j: number, p: Vector3, up: number, k: number) => { const wide = Math.min(k, j < HIR ? .12 : 1); x[j * 3] += (p.x - x[j * 3]) * wide; x[j * 3 + 1] += (p.y + up - x[j * 3 + 1]) * k * .5; x[j * 3 + 2] += (p.z - x[j * 3 + 2]) * wide; };
        for (const [i, { j, p, late, hop }] of [...acts.arms, ...acts.legs].entries()) { const on = t - down - late, arm = i < 4, h = /* as he strikes both shins kick up behind him, not alike, and drop one after the other */ clamp(arm ? (on - 3) / 9 : (t - down) / (late < -3 ? 6 : 8), 0, 1), up = hop * K * 4 * h * (1 - h); if (arm && on >= 0 && f.drags && !flung[i]) { flung[i] = true; p.x = x[j * 3]; p.z = x[j * 3 + 2]; /* where that arm comes down it lies */ } if (arm && on < 0) draw(j, gives[i], 0, .12 * (f.drags ? s(t, 14, 19) : s(t, 5, 16))); else if (on > 0) draw(j, p, up, arm ? .45 : acts.kneeling ? .2 * s(on, 0, 6) : .2 * s(on, 0, 7)); if ((j === ANR || j === ANL) && t > knees) { /* no shin is higher than that kick unless it is still folded under him */ const most = p.y + .02 * K + up + (f.drags ? .25 : .6) * Math.max(0, Math.hypot(x[j * 3] - p.x, x[j * 3 + 2] - p.z) - .3 * K); if (x[j * 3 + 1] > most) x[j * 3 + 1] += (most - x[j * 3 + 1]) * .4 * (f.drags ? s(t, 9, 14) : s(t, trail + 3, trail + 7)); } }
      }
      // his knees go down in front of him, the one on the side he falls to first, and stay where they strike, or where they were if he was on them already, until he pulls them over
      if (acted && f.drags && !stood && t >= trail) { stood = true; acts.stays(0); acts.stays(1); } if (stood && acted) for (const o of acts.opens) o(t);
      if (acted) for (const [i, j] of [KNR, KNL].entries()) {
        const floor = f.ground(x[j * 3], x[j * 3 + 2]) + THICK[j] * K, on = pins[i]; x[j * 3 + 1] += (floor + (j === acts.first ? 0 : Math.min(.24 * K, lifts[i]) * (1 - s(t, knees - (f.drags ? 1 : 0), knees + (f.drags ? 1.5 : 5)))) - x[j * 3 + 1]) * .08 * s(t, knees - 6, knees - 1);
        if (on) for (const c of [0, 2]) { /* a leg that is ahead of him comes round into line with him, or he would fold up over it */ const k = s(t, trail, trail + 4); on[c] += (acts.legs[i * 2].p.getComponent(c) - on[c]) * .05 * k; x[j * 3 + 3 + c] += (acts.legs[i * 2 + 1].p.getComponent(c) - x[j * 3 + 3 + c]) * .03 * k; x[j * 3 + c] += (on[c] - x[j * 3 + c]) * (on[1] ? .1 : .25) * (1 - (f.drags ? s(t, down - 1, down + 2) : s(t, (knees + down) / 2, down - 2))); } else if (x[j * 3 + 1] < floor + .02 * K) pins[i] = [x[j * 3], 0, x[j * 3 + 2]];
      }
      // The foot on the side he is dragged to goes back under him, low over the grass, and stands until that knee is down: left where it was, it would swing up in front of him as he sinks.
      if (f.drags && acted && t < knees + 2) {
        const i = (f.drags > 0 ? ANL : ANR) * 3, w = s(t, 1, knees), u = clamp((t - 1) / (knees - 1), 0, 1), k = .3 * (1 - s(t, knees - 1, knees + 2)), X = x[PELVIS * 3] + (LOW.L[0] * .12 * f.drags - Math.sin(acts.front) * .2) * K, Z = x[PELVIS * 3 + 2] + (LOW.L[2] * .12 * f.drags - Math.cos(acts.front) * .2) * K;
        x[i] += (f.now[i] + (X - f.now[i]) * w - x[i]) * k; x[i + 2] += (f.now[i + 2] + (Z - f.now[i + 2]) * w - x[i + 2]) * k; x[i + 1] += (f.ground(x[i], x[i + 2]) + (SOLE + .05 * Math.sin(Math.PI * u)) * K - x[i + 1]) * k;
      }
      // His good hand goes to where the other arm was, and comes away from there as he goes over.
      const holds = f.drags && acted ? .2 * s(t, 0, 2) * (1 - s(t, 13, 17)) : 0; if (holds) for (let c = 0; c < 3; c++) x[HAR * 3 + c] += (x[SHL * 3 + c] * .8 + x[SHR * 3 + c] * .2 + (HIGH.F[c] * .17 + HIGH.D[c] * .1) * K - x[HAR * 3 + c]) * holds;
      if (hangs) for (const [h, i] of [[SHR, 0], [SHL, 2]]) { let drop = 0; for (const j of [h + 1, h + 2]) { drop += bones[j - h - 1 + i]; for (let c = 0; c < 3; c++) x[j * 3 + c] += (x[h * 3 + c] - (c === 1 ? drop * .97 : 0) - x[j * 3 + c]) * hangs; } }
      for (let round = 0; round < ROUNDS; round++) {
        for (let i = 0; i < PULLS.length; i++) pulled[i] += span(PULLS[i].a, PULLS[i].b, pulls[i], softs[i], pulled[i]);
        axes(); for (let i = 0; i < REACH.length; i++) if (!acted || !REACH[i].leg) reach(REACH[i], strains[i] * odd, true); for (let i = 0; i < WAISTS.length; i++) bend(WAISTS[i], bends[i] * odd, true); for (let i = 0; i < HINGES.length; i++) { const [h, , a] = HINGES[i]; hinge(HINGES[i], folds[i] * odd, stood ? Math.max(odd, s(t, trail, trail + 4)) * .3 /* a thigh rolls over in his hip, and lets the shin down onto the ground */ : odd * .3, true); if (gap(h, a) < closest[i]) span(h, a, closest[i]); }
        for (let i = 0; i < APART.length; i++) apart(APART[i], room[i], true);
        for (let i = 0; i < BONES.length; i++) span(BONES[i][0], BONES[i][1], bones[i]); hips.fit(); ribs.fit(); for (const h of hits) meet(h);
      }
      for (let i = 0; i < ALL; i++) { const a = i * 3, far = long(x[a] - was[a], x[a + 1] - was[a + 1], x[a + 2] - was[a + 2]), k = FASTEST * H / far; if (k < 1) for (let c = 0; c < 3; c++) x[a + c] = was[a + c] + (x[a + c] - was[a + c]) * k; }
      for (let i = 0; i < ALL * 3; i++) { v[i] = (x[i] - was[i]) / H; if (rest < 1) { v[i] *= rest; x[i] = was[i] + (x[i] - was[i]) * rest; } }
      // flesh and sinew: joints do not swing for long. A little comes back up off the ground.
      for (const p of PULLS) { const a = p.a * 3, b = p.b * 3, d = gap(p.a, p.b) || 1e-9; let fast = 0; for (let c = 0; c < 3; c++) fast += (v[a + c] - v[b + c]) * (x[a + c] - x[b + c]) / d; const by = fast * (p.limb < 2 ? 7 : 3) * H / (WEIGHS[p.a] + WEIGHS[p.b]); for (let c = 0; c < 3; c++) { const e = (x[a + c] - x[b + c]) / d * by; v[a + c] -= e * WEIGHS[p.a]; v[b + c] += e * WEIGHS[p.b]; } }
      // whatever pulls at him from two sides at once, only his weight gives him speed
      const is = energy(), fast = is - tall(); if (!acted && is > had) { const k = Math.sqrt(Math.max(0, fast - is + had) / fast); for (let i = 0; i < ALL * 3; i++) v[i] *= k; }
      for (const h of hits) if (h.pressed && h.fast < -.6 && h.t.a === h.t.b) v[h.t.a * 3 + 1] = Math.max(v[h.t.a * 3 + 1], -h.fast * .1);
      // the heavy end of him may bounce a little, but nothing levers it up again
      for (const i of TORSO) v[i * 3 + 1] = Math.min(v[i * 3 + 1], CROWN.includes(i) ? 1.1 : tick > lands + 8 ? 0 : .2);
      slow();
    }
    // his two halves meet at the waist, and no bone is ever longer or shorter than it was
    hips.fit(); ribs.fit(true); for (let i = 0; i < BONES.length; i++) { const [a, b] = BONES[i], k = bones[i] / gap(a, b); for (let c = 0; c < 3; c++) x[b * 3 + c] = x[a * 3 + c] + (x[b * 3 + c] - x[a * 3 + c]) * k;
      // the weight of him never presses the end of one into the ground: it goes along it
      const y = f.ground(x[b * 3], x[b * 3 + 2]) + THICK[b] * K * .5, up = y - x[a * 3 + 1], flat = Math.hypot(x[b * 3] - x[a * 3], x[b * 3 + 2] - x[a * 3 + 2]); if (x[b * 3 + 1] < y && Math.abs(up) < bones[i] && flat > 1e-6) { const k = Math.sqrt(bones[i] ** 2 - up * up) / flat; x[b * 3 + 1] = y; for (const c of [0, 2]) x[b * 3 + c] = x[a * 3 + c] + (x[b * 3 + c] - x[a * 3 + c]) * k; } }
    const now = Float32Array.from(x.subarray(0, N * 3)), last = all[tick - 1]; let stir = 0; for (let i = 0; i < now.length; i++) stir = Math.max(stir, Math.abs(now[i] - last[i]));
    if (lands > tick && hits.some(h => h.pressed && (h.t.a === PELVIS || h.t.a === HIR || h.t.a === HIL) && h.t.a === h.t.b)) lands = tick;
    // The blow of it: his shoulders were coming down fast and are stopped. His hands slap down after them.
    const by = sinks(), [X, Y, Z] = [0, 1, 2].map(c => x[CHEST * 3 + c]); most = Math.max(most, by); if (!way.hit && (blocked ? tick > acts.knees + 6 && by < most * .5 && most > .8 && Y - f.ground(X, Z) < .36 * K : tick > acts.down)) way.hit = { tick, x: X, y: f.ground(X, Z), z: Z, speed: most };
    still = rest <= 0 ? 4 /* he lies */ : tick > lands + 10 && stir < .0004 ? still + 1 : 0; all.push(now); turns.push(Float32Array.of(...hips.q, ...ribs.q));
  }
  return way;
}

export interface Drop {
  /** how the axe is as the hand opens, and a tick before that: its place, turn and size as sixteen numbers, column after column, the haft along its z from the right hand on and the edge along -y */ from: ArrayLike<number>; before: ArrayLike<number>;
  /** what falls, if not an axe */ shape?: Shape; /** in how many seconds it is down, if not as soon as a weapon: it may go up first */ soon?: number;
  /** what is under a place, no higher than about there */ ground(x: number, z: number, y: number): number; /** which way it slips out of the hand along the ground, metres a second, if there is nothing to miss */ slips: [number, number];
  /** what it must miss that many ticks later, as lines: from, to, and how thick, the first of them from his hips to his neck */ clear?(tick: number): ArrayLike<number>[];
}
/** An axe on its way down, which can be worked out a few ticks at a time as well. */
export interface Dropping { /** how it is at each tick so far, the first as the hand opens */ all: Float32Array[]; /** when and where the iron strikes the ground, and how fast: there is a clang */ hit?: Falling['hit']; to(tick: number): void; /** looks for its way a few tries at a time, and says whether that is found: whoever asks for a tick has it found at once */ seeks?(few: number): boolean }
/** What falls: something stiff that comes to lie flat with its x up. Where its weight sits; where it touches what it falls on, from there, the first two of them the end that slaps down after the rest; those and a few between them; what it weighs, and how hard it is to turn about its own three ways. */
export interface Shape { HEFT: number[]; ENDS: number[][]; ALONG: number[][]; MASS: number; TURNS: number[] }
/** One of those, out of where it touches as that is measured itself. */
export const shaped = (HEFT: number[], at: number[][], MASS: number, TURNS: number[], more: number[][] = []): Shape => { const ENDS = at.map(p => p.map((c, i) => c - HEFT[i])); return { HEFT, ENDS, ALONG: [...ENDS, ...more], MASS, TURNS }; };
/** An axe touches it with the end of the haft, its middle and its top, both corners of the edge, and the iron on both sides. */
const AXE = shaped([0, -.06, .54], [[0, 0, -.23], [0, 0, .25], [0, 0, .79], [0, -.27, .55], [0, -.27, .85], [.035, .03, .7], [-.035, .03, .7]], 2.6, [.2, .19, .035], [...[0, .12, .37, .5, .65].map(z => [0, .06, z - .54]), [0, -.21, .16]]), /** how soon after the hand opens it is down, in seconds, from as high as a man carries it, and how far its iron is ahead of the haft by then, as the sine of how it slants */ SOON = 10 / HZ, NOSE = .21;
/** how much further ahead the point of a sword is, and how fast that hops and swings round once it is down */ const POINTS = .42, /** how soon it is down, against an axe: the hand it comes out of is on its way down, and fast */ HURLED = 1.12, SPRINGS = .85, SWINGS = 2.5;
/** how fast it comes back up off the ground once, in metres a second, and how fast the end of the haft kicks up over that, in radians; how fast it still slides at most, for the iron bites and holds it; for how many ticks the fingers still drag on it; until when it has to miss him: he is down by then */
const BOUNCE = .55, KICKS = .95, SKIDS = 2.5, /** how fast it rolls over on the ground at most, radians a second */ SPINS = 7, DRAGS = 4, MISSES = 60, /** how much thicker he is than his bones and what `clear` says: his fur */ FUR = .06, /** how much grass there has to be between the two for anybody to see that he does not lie on it: a man on the ground hides about as much of it */ GRASS = .55;
/** How it goes once it is out of the hand: along the ground, metres a second, and how fast it swings round and rolls over, radians a second. */
type Throw = { x: number; z: number; yaw: number };
/** How far round and how much faster it is tried once more from the best way there is. */
const NUDGES = [[.14, 1], [-.14, 1], [0, .9], [0, 1.1], [.1, .92], [-.1, .92], [.1, 1.08], [-.1, 1.08]] as const;
/** What drops out of a dead hand: one stiff thing. It turns level and onto its flat as it falls, all in one go, the iron a little ahead: that strikes, the haft slaps down right after it and jumps once. */
export function dropper(f: Drop): Dropping {
  const { clear, shape = AXE } = f, { HEFT, ALONG } = shape; if (!clear) return drops(f, { x: f.slips[0], z: f.slips[1], yaw: 0 });
  // It must never go through him, nor through whoever stands there, nor come to lie where he does or right behind him. Nothing leads it there: it is let go a little otherwise, the way the hand had it if that will do, and falls as it falls. So a few ways to let go are tried, the likeliest first.
  const K = long(f.from[0], f.from[1], f.from[2]), lines = Array.from({ length: MISSES + 1 }, (_, t) => clear(t)), solid = (l: ArrayLike<number>) => l[6] < .5 /* wider than that it is no thing but a place it had better not end up in */, thick = lines.map(all => all.filter(solid).map(l => [l[0], l[1], l[2], l[3], l[4], l[5], l[6] + FUR])), last = thick[MISSES], wide = lines[MISSES].filter(l => !solid(l)), /** his legs as they come round over the ground where it may lie by then */ sweeps = [...thick[17], ...thick[20]].filter(l => Math.max(l[1], l[4]) < last[0][1] + .35);
  const speed = (z: number, c: number) => (f.from[12 + c] - f.before[12 + c] + (f.from[8 + c] - f.before[8 + c]) * z) * HZ, vx = speed(0, 0), vz = speed(0, 2), hand = long(vx, 0, vz), way0 = hand > .5 && !f.shape /* a hand on its way to a wound throws a sword right at whoever struck him */ ? Math.atan2(vx, vz) : Math.atan2(f.slips[0], f.slips[1]), l2 = f.from[8] ** 2 + f.from[10] ** 2 || 1, swing = clamp(((speed(1, 0) - vx) * f.from[10] - (speed(1, 2) - vz) * f.from[8]) / l2, -9, 9);
  /** How far past the end of the first of those lines, his neck, the middle of its weight is. */
  const ahead = (m: ArrayLike<number>) => { const [a, , b, c, , d] = last[0], l = Math.hypot(c - a, d - b) || 1; return ((m[8] * HEFT[2] + m[12] - c) * (c - a) + (m[10] * HEFT[2] + m[14] - d) * (d - b)) / l; };
  /** How far the middle of its weight is from the middle of his trunk. */
  const off = (m: ArrayLike<number>) => { const [a, , b, c, , d] = last[0]; return Math.hypot(m[8] * HEFT[2] + m[12] - (a + c) / 2, m[10] * HEFT[2] + m[14] - (b + d) / 2); };
  /** What is wrong with how it lies there: too near to him, or to where nothing should be. Asked of hundreds of them, so it makes nothing new. */
  const spots = new Float64Array(ALONG.length * 2);
  const wrong = (m: ArrayLike<number>) => { for (let i = 0; i < ALONG.length; i++) { const q = ALONG[i]; for (const c of [0, 2]) spots[i * 2 + c / 2] = m[c] * (q[0] + HEFT[0]) + m[4 + c] * (q[1] + HEFT[1]) + m[8 + c] * (q[2] + HEFT[2]) + m[12 + c]; } const flat = (l: ArrayLike<number>) => { const d = l[3] - l[0], e = l[5] - l[2], n = d * d + e * e || 1; let least = Infinity; for (let i = 0; i < spots.length; i += 2) { const x = spots[i] - l[0], z = spots[i + 1] - l[2], t = clamp((x * d + z * e) / n, 0, 1); least = Math.min(least, (x - d * t) ** 2 + (z - e * t) ** 2); } return Math.sqrt(least) - l[6]; }; const near = Math.min(...last.map(flat)); return sweeps.reduce((n, l) => n + 12 * Math.max(0, .06 - flat(l)), 0) + 4 * Math.max(0, GRASS - near) + 14 * Math.max(0, .38 - near) + 2 * Math.max(0, near - GRASS - (f.shape ? .7 : .1)) /* nor out of sight of him */ + 4 * Math.max(0, off(m) - (f.shape ? 1.7 : .75)) /* nor off by itself past his feet or his neck */ + wide.reduce((n, l) => n + 3.5 * Math.max(0, -flat(l)), 0) + /* beside him and not ahead of him */ 1.2 * Math.max(0, ahead(m) - .1); };
  const tries: { g: Throw; odd: number; bad: number }[] = []; for (const turn of [0, .3, -.3, .6, -.6, .95, -.95, 1.35, -1.35, 1.9, -1.9, 2.5, -2.5, Math.PI]) for (const fast of [4.2, 5.2, 3.2, 6.2, 7.2, 8.4, 2.2, 1.2]) for (const spin of Math.abs(swing) < 1 ? [.35] : [.35, .1, .7, -.25]) {
    const g = { x: Math.sin(way0 + turn) * fast, z: Math.cos(way0 + turn) * fast, yaw: swing * spin }, odd = Math.abs(turn) * (f.shape ? 1.2 : .35) + (f.shape ? 5 * Math.max(0, -turn - .65, turn - 1) /* on the side of that hand, and never back at the one who struck him */ : 0) + Math.abs(fast - (f.shape ? 6.2 /* well out past him, or it is seen behind his head */ : clamp(hand, 1.2, 4.2))) * (f.shape ? .3 : .08) + Math.abs(spin - .35) * .25;
    // about where that ends, without working it out
    const yaw = Math.atan2(f.from[8], f.from[10]) + g.yaw * .09 + swing * .034, far = .088, a = Math.sin(yaw) * K, b = Math.cos(yaw) * K, x = f.from[12] + f.from[8] * HEFT[2] + g.x * far + speed(HEFT[2], 0) * .04 - a * HEFT[2], z = f.from[14] + f.from[10] * HEFT[2] + g.z * far + speed(HEFT[2], 2) * .04 - b * HEFT[2]; tries.push({ g, odd, bad: odd + wrong([b, 0, -a, 0, 0, 0, 0, 0, a, 0, b, 0, x, 0, z]) });
  }
  tries.sort((a, b) => a.bad - b.bad); let best = tries[0].g, oddest = 0, least = Infinity, next = 0, found: Dropping | undefined;
  const seeks = (few = Infinity) => { for (; next < (f.shape && least > 20 /* all of them through him: the sword has twice as many ways out as the axe */ ? 64 : f.shape ? 32 : 32 + NUDGES.length); next++) { if (next === 32 && !f.shape) tries.splice(32, Infinity, ...NUDGES.map(([turn, by]) => { const c = Math.cos(turn) * by, s = Math.sin(turn) * by; return { g: { x: best.x * c + best.z * s, z: best.z * c - best.x * s, yaw: best.yaw }, odd: oddest + .01, bad: 0 }; })); /* and a little to each side of the best of them */ const { g, odd } = tries[next]; if (odd >= least) continue; if (few-- <= 0) return false; const way = drops(f, g); let bad = odd, low = Infinity; /* no further than until it is worse than the best so far */ for (let t = 3; t <= MISSES && bad < least; t += t < 12 ? 1 : 3) { way.to(t); const m = way.all[t], y = m[9] * HEFT[2] + m[13]; low = Math.min(low, y); bad += 150 * Math.max(0, .05 - room(m, thick[t], shape)) + /* it jumps a little and is not flung up */ 3 * Math.max(0, y - low - .06) + /* and is down by then */ (t > 40 ? 3 * Math.max(0, Math.abs(m[9]) - .15) : 0); } if (bad < least) bad += wrong(way.all[MISSES]) + (f.shape ? 2 * Math.max(0, Math.abs(Math.sin(Math.atan2(way.all[MISSES][8], way.all[MISSES][10]) - way0)) - .4) /* a blade comes to lie along the way it flew: right across that, it looks from the side as if it stood in the ground */ : 0); if (bad < least) { least = bad; best = g; oddest = odd; } }
    found ??= drops(f, best); return true; }, way = () => { seeks(); return found!; };
  return { seeks, get all() { return way().all; }, get hit() { return way().hit; }, to(tick) { way().to(tick); } };
}
/** How much room there is between an axe and all those lines. */
const room = (m: ArrayLike<number>, lines: ArrayLike<number>[], { HEFT, ALONG }: Shape) => { let least = Infinity; for (const [x, y, z] of ALONG) { const [a, b, c] = [0, 1, 2].map(i => m[i] * (x + HEFT[0]) + m[4 + i] * (y + HEFT[1]) + m[8 + i] * (z + HEFT[2]) + m[12 + i]); for (const l of lines) { const d = l[3] - l[0], e = l[4] - l[1], g = l[5] - l[2], t = clamp(((a - l[0]) * d + (b - l[1]) * e + (c - l[2]) * g) / (d * d + e * e + g * g || 1), 0, 1); least = Math.min(least, long(a - l[0] - d * t, b - l[1] - e * t, c - l[2] - g * t) - l[6]); } } return least; };
function drops(f: Drop, goes: Throw): Dropping {
  const hops = f.shape ? SPRINGS : BOUNCE, { HEFT, ENDS, MASS, TURNS } = f.shape ?? AXE, all = [Float32Array.from(f.from)], K = long(f.from[0], f.from[1], f.from[2]), h = H * .75, n = STEPS / .75, R = Float64Array.from([0, 1, 2, 4, 5, 6, 8, 9, 10], i => f.from[i] / K), p = [0, 0, 0], v = [0, 0, 0], w = [0, 0, 0], r = [0, 0, 0], u = [0, 0, 0]; let still = 0, /** all of it has been down */ flat = false;
  const place = (o: number[], q: number[]) => { for (let c = 0; c < 3; c++) o[c] = (R[c] * q[0] + R[3 + c] * q[1] + R[6 + c] * q[2]) * K; }, cross = (o: number[], a: number[], b: number[]) => { const [x, y, z] = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; o[0] = x; o[1] = y; o[2] = z; };
  /** What a twist does to how it turns. */
  const eased = (o: number[], t: number[]) => { const [x, y, z] = t; o[0] = o[1] = o[2] = 0; for (let a = 0; a < 3; a++) { const e = (R[a * 3] * x + R[a * 3 + 1] * y + R[a * 3 + 2] * z) / TURNS[a] / K / K; for (let c = 0; c < 3; c++) o[c] += R[a * 3 + c] * e; } };
  const turn = () => { const a = long(w[0], w[1], w[2]) * h; if (a < 1e-9) return; const k = w.map(c => c * h / a), s = Math.sin(a), o = 1 - Math.cos(a), b = [0, 0, 0]; for (let i = 0; i < 9; i += 3) { const e = [R[i], R[i + 1], R[i + 2]], d = (k[0] * e[0] + k[1] * e[1] + k[2] * e[2]) * o; cross(b, k, e); for (let c = 0; c < 3; c++) R[i + c] = e[c] * (1 - o) + b[c] * s + k[c] * d; } };
  const shove = (at: number[], by: number[]) => { const t = [0, 0, 0]; for (let c = 0; c < 3; c++) v[c] += by[c] / MASS; cross(t, at, by); eased(t, t); for (let c = 0; c < 3; c++) w[c] += t[c]; };
  /** How much it takes at a point of it to change how fast that goes along a way. */
  const heavy = (at: number[], along: number[]) => { const t = [0, 0, 0]; cross(t, at, along); eased(t, t); cross(t, t, at); return 1 / (1 / MASS + t[0] * along[0] + t[1] * along[1] + t[2] * along[2]); };
  // It goes on as the hand had it, all of it at the speed and with the turn it has there.
  place(r, HEFT); for (let c = 0; c < 3; c++) { cross(u, [0, 1, 2].map(i => f.before[c * 4 + i] / K), [R[c * 3], R[c * 3 + 1], R[c * 3 + 2]]); for (let i = 0; i < 3; i++) w[i] += u[i] * HZ / 2; } cross(u, w, r); for (let c = 0; c < 3; c++) { p[c] = f.from[12 + c] + r[c]; v[c] = (f.from[12 + c] - f.before[12 + c]) * HZ + u[c]; }
  /** how high its weight is over where it will lie; how fast it goes down as the fingers are off it: as they had it, but no faster than to be down soon, nor so slowly that it hangs there; which of its sides comes up */
  const down = (soon: number) => over() / soon - G * soon / 2, over = () => Math.max(0, p[1] - f.ground(p[0], p[2], p[1]) - .1 * K), sinks = f.soon ? -down(f.soon) : -Math.max(0, Math.min(-v[1], down(SOON)), down(SOON * (f.shape ? HURLED : 1.4))), top = Math.sign(Math.abs(R[1]) > .1 ? R[1] : R[0] * goes.x + R[2] * goes.z) || 1, now = new Matrix4(), then = new Matrix4(), q = new Quaternion(), [X, Y, Z] = [0, 1, 2].map(() => new Vector3());
  /** How it has to turn to be level and flat when it is down, radians a second. */
  const levels = (o: number[]) => {
    const l = Math.hypot(R[6], R[8]) || 1, a = R[6] / l, b = R[8] / l, rise = clamp((f.ground(p[0] + a * .5, p[2] + b * .5, p[1]) - f.ground(p[0] - a * .5, p[2] - b * .5, p[1])), -.5, .5), lies = clamp(rise - (way.hit ? 0 : f.shape ? POINTS : NOSE), -.6, .6), left = Math.max(1.5 / HZ, (Math.sqrt(v[1] * v[1] + 2 * G * over()) + v[1]) / G);
    Z.set(a, lies, b).normalize(); X.set(0, top, 0).addScaledVector(Z, -Z.y * top).normalize(); Y.crossVectors(Z, X); q.setFromRotationMatrix(then.makeBasis(X, Y, Z).multiply(now.set(R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, 0, 0, 0, 1))); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    const sin = Math.hypot(q.x, q.y, q.z), by = sin > 1e-6 ? 2 * Math.atan2(sin, q.w) / sin / left : 0; o[0] = q.x * by; o[1] = q.y * by + goes.yaw; o[2] = q.z * by;
  };
  const way: Dropping = { all, to(end) { for (let tick = all.length; tick <= end; tick++) {
    if (still >= 4) { all.push(all[tick - 1]); continue; }
    for (let i = 0; i < n; i++) {
      // The fingers drag on it as they open: what was too fast to be let go of slows down, and the iron tips out of them.
      const t = tick - 1 + i / n, k = 1 - Math.exp((f.shape ? -160 /* the hand has let go of it and is off to the wound */ : -40) * h * (1 - s(t, 1, DRAGS))); if (k > 0) { v[0] += (goes.x - v[0]) * k; v[2] += (goes.z - v[2]) * k; v[1] += (sinks - G * t / HZ - v[1]) * k; }
      if (!flat) { levels(u); const k = 1 - Math.exp(-30 * h); for (let c = 0; c < 3; c++) w[c] += (u[c] - w[c]) * k; }
      v[1] -= G * h; for (let c = 0; c < 3; c++) p[c] += v[c] * h; turn(); let lift = 0, haft = false, bites: number[] | undefined;
      for (let round = 0; round < (lift ? 3 : 1); round++) for (let j = 0; j < ENDS.length; j++) {
        place(r, ENDS[j]); const deep = f.ground(p[0] + r[0], p[2] + r[2], p[1] + r[1]) + .02 * K - p[1] - r[1]; if (deep < 0) continue; lift = Math.max(lift, deep); haft ||= j < 2; cross(u, w, r); for (let c = 0; c < 3; c++) u[c] += v[c]; if (u[1] >= 0) continue;
        if (j > 1 && !way.hit) { const k = Math.min(1, SKIDS / (Math.hypot(v[0], v[2]) || 1)); bites = [k, .45]; way.hit = { tick, x: p[0] + r[0], y: p[1] + r[1], z: p[2] + r[2], speed: -u[1] }; }
        const by = -u[1] * heavy(r, [0, 1, 0]), l = Math.hypot(u[0], u[2]), drag = l ? Math.min(.4 * by, l * heavy(r, [u[0] / l, 0, u[2] / l])) / l : 0; shove(r, [-u[0] * drag, by, -u[2] * drag]); v[1] = Math.min(v[1], flat ? hops : .3);
      }
      // The iron bites: most of the way it had is gone at once, and the haft swings on round it. That slaps down after it, comes up once, higher than the iron, skids a little further round, and all of it lies still.
      if (bites) { v[0] *= bites[0]; v[2] *= bites[0]; w[1] *= bites[1]; goes = { ...goes, yaw: goes.yaw * .3 }; }
      if (lift && !flat && (haft && way.hit || t > 20)) { flat = true; const l = Math.hypot(R[6], R[8]) || 1, k = Math.min(1, SKIDS / (Math.hypot(v[0], v[2]) || 1)); v[0] *= k; v[2] *= k; v[1] = hops; w[0] = R[8] / l * KICKS; w[2] = -R[6] / l * KICKS; w[1] *= .4; if (f.shape) w[1] += goes.yaw < 0 ? -SWINGS : SWINGS; }
      p[1] += Math.min(lift, .004) * .5; if (lift) { /* The haft drops freely round the iron, and iron that stands on its edge or its back tips over: only what lies flat is held by the grass. */ const up = Math.abs(R[4]), hold = 1 - (haft && way.hit ? 14 : 2) * h, tips = up > .3 ? (R[4] * R[1] < 0 ? -40 : 40) * h : 0; const spin = w[0] * R[6] + w[1] * R[7] + w[2] * R[8], less = clamp(spin, -SPINS, SPINS) - spin; for (let c = 0; c < 3; c++) { w[c] = (w[c] + R[6 + c] * less) * hold + R[6 + c] * tips; v[c] *= 1 - 7 * h; } }
    }
    place(r, HEFT); const now = Float32Array.from(all[0]), last = all[tick - 1]; for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) now[a * 4 + c] = R[a * 3 + c] * K; for (let c = 0; c < 3; c++) now[12 + c] = p[c] - r[c];
    let stir = 0; for (let i = 0; i < 16; i++) stir = Math.max(stir, Math.abs(now[i] - last[i])); still = way.hit && stir < .002 ? still + 1 : 0; all.push(now);
  } } };
  return way;
}
