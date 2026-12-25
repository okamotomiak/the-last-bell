// How a body goes down once nobody holds it up any more: fifteen joints on fixed bones, muscles that hold for a beat and then let go, legs first, and whatever is under and around him. Only for the eye: the battle knows nothing of it.
// Every rule below moves joints against each other by their weight, so nothing but the ground, a wall and the blow can push the whole man. No clock and no chance in it: the same start always falls the same way.
export const JOINTS = ['pelvis', 'chest', 'neck', 'shoulderR', 'elbowR', 'handR', 'shoulderL', 'elbowL', 'handL', 'hipR', 'kneeR', 'ankleR', 'hipL', 'kneeL', 'ankleL'] as const;
const N = JOINTS.length, [PELVIS, CHEST, NECK, SHR, ELR, HAR, SHL, ELL, HAL, HIR, KNR, ANR, HIL, KNL, ANL] = JOINTS.map((_, i) => i);
/** Two more points in front of him and behind him, so that his trunk has a front, and weight there. */
const FRONT = N, BACK = N + 1, ALL = N + 2, OUT = .25;
export interface Fall {
  /** where his joints are drawn as it starts, as x, y, z in the world, in the order of JOINTS */ now: Float32Array; /** and a tick before that */ before: Float32Array;
  /** how much larger than a man he is */ scale: number; /** what the blow gives him, metres a second */ push: [number, number, number]; /** the joint it gives the most to */ at: number;
  ground(x: number, z: number): number; /** boxes in his way: the middle, and half their size */ solids: { c: [number, number, number]; h: [number, number, number] }[];
}
const HZ = 60, STEPS = 6, ROUNDS = 4, H = 1 / HZ / STEPS, G = 9.81, FASTEST = 9;
const KILOS = [11, 14, 3, 4, 2.6, 1.8, 4, 2.6, 1.8, 5, 7, 4.5, 5, 7, 4.5, 3, 3], WEIGHS = KILOS.map(m => 1 / m);
/** How thick he is around each joint. */
const THICK = [.115, .125, .07, .085, .045, .04, .085, .045, .04, .09, .065, .065, .09, .065, .065], SOLE = .107;
/** How well each joint holds on to what it lies on: cloth slides, a hand more so, a sole holds. */
const GRIP = [.7, .7, .6, .6, .15, .12, .6, .15, .12, .6, .2, 1, .6, .2, 1];
const TRUNK = [PELVIS, CHEST, NECK, SHR, SHL, HIR, HIL, FRONT, BACK], BONES = [[SHR, ELR], [ELR, HAR], [SHL, ELL], [ELL, HAL], [HIR, KNR], [KNR, ANR], [HIL, KNL], [KNL, ANL]];
/** What holds him: distances that stay as they were. */
const LEG = (h: number, k: number, a: number, o: number) => [[h, a], [k, FRONT], [k, BACK], [k, o], [a, FRONT], [a, BACK]], ARM = (s: number, e: number, h: number, o: number) => [[s, h], [e, FRONT], [e, BACK], [e, o], [e, PELVIS], [h, FRONT], [h, BACK]];
const PULLS = [LEG(HIR, KNR, ANR, HIL), LEG(HIL, KNL, ANL, HIR), ARM(SHR, ELR, HAR, SHL), ARM(SHL, ELL, HAL, SHR)].flatMap((p, limb) => p.map(([a, b], i) => ({ a, b, limb, side: i === 3, knee: !i && limb < 2 })));
/** How far a thigh or an upper arm goes. Along forward, down and out to its own side, it keeps at least that share of its length. */
const REACH = [HIR, HIL, SHR, SHL].flatMap(j => { const side = j === HIL || j === SHL ? 1 : -1, leg = j === HIR || j === HIL; return (leg ? [[.91, .42, 0, 0], [0, 1, 0, -.45], [0, 0, -1, -.6], [0, 0, 1, -.35]] : [[.77, .3, .57, -.12], [.5, 0, .87, -.45]]).map(([f, d, o, least]) => ({ j, f, d, o: o * side, least })); });
/** Knees fold back and elbows forward, and neither the other way. */
const HINGES = [[HIR, KNR, ANR, 0], [HIL, KNL, ANL, 0], [SHR, ELR, HAR, -1], [SHL, ELL, HAL, 1]];
/** Never nearer to each other than that: a joint, a line between two joints. */
const APART = [[ELR, PELVIS, NECK, .17], [ELL, PELVIS, NECK, .17], [HAR, PELVIS, NECK, .16], [HAL, PELVIS, NECK, .16], [KNR, KNL, KNL, .15], [ANR, ANL, ANL, .13], [ANR, KNL, ANL, .11], [ANL, KNR, ANR, .11], [HAR, HIR, KNR, .11], [HAL, HIL, KNL, .11]];
const long = (a: number, b: number, c: number) => Math.sqrt(a * a + b * b + c * c), clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v)), s = (v: number, a: number, b: number) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

/** Where his joints are at each tick from the start on, the first being the start itself. */
export function falls(f: Fall, ticks: number): Float32Array[] {
  const x = new Float64Array(ALL * 3), was = new Float64Array(ALL * 3), v = new Float64Array(ALL * 3), K = f.scale, all = [Float32Array.from(f.now)]; let tick = 0, eases = 0;
  const gap = (a: number, b: number) => long(x[a * 3] - x[b * 3], x[a * 3 + 1] - x[b * 3 + 1], x[a * 3 + 2] - x[b * 3 + 2]);
  const front = (p: ArrayLike<number>) => { const u = [0, 1, 2].map(c => p[NECK * 3 + c] - p[c]), l = [0, 1, 2].map(c => p[SHL * 3 + c] - p[SHR * 3 + c] + p[HIL * 3 + c] - p[HIR * 3 + c]), n = [l[1] * u[2] - l[2] * u[1], l[2] * u[0] - l[0] * u[2], l[0] * u[1] - l[1] * u[0]], d = Math.hypot(...n) || 1; return n.map(c => c / d); };
  const fill = (p: Float32Array, out: Float64Array) => { out.set(p); const n = front(p); for (let c = 0; c < 3; c++) { const m = (p[c] + p[CHEST * 3 + c]) / 2; out[FRONT * 3 + c] = m + n[c] * OUT * K; out[BACK * 3 + c] = m - n[c] * OUT * K; } };
  fill(f.before, was); fill(f.now, x);
  for (let i = 0; i < ALL; i++) { const near = Math.exp(-gap(i, f.at) / .35 / K); for (let c = 0; c < 3; c++) v[i * 3 + c] = (x[i * 3 + c] - was[i * 3 + c]) * HZ + f.push[c] * near; }
  slow();

  // the trunk is one piece: its shape as it starts, and how it has turned since
  const kilos = TRUNK.reduce((n, i) => n + KILOS[i], 0), mid = [0, 0, 0], shape = new Float64Array(ALL * 3), q = [0, 0, 0, 1], A = new Float64Array(9), R = new Float64Array(9);
  const middle = () => { mid[0] = mid[1] = mid[2] = 0; for (const i of TRUNK) for (let c = 0; c < 3; c++) mid[c] += x[i * 3 + c] * KILOS[i] / kilos; };
  middle(); for (const i of TRUNK) for (let c = 0; c < 3; c++) shape[i * 3 + c] = x[i * 3 + c] - mid[c];
  const bones = BONES.map(([a, b]) => gap(a, b)), spine = gap(NECK, PELVIS), wide = gap(SHL, SHR), pulls = PULLS.map(p => gap(p.a, p.b)), pulled = new Float64Array(PULLS.length), wants = new Float64Array(PULLS.length), softs = new Float64Array(PULLS.length);
  // how joints come to rest by themselves, neither straight nor folded: worked out once, on the trunk as it starts
  const ease = (() => {
    const n = front(x), kept = x.slice(), d = [0, 1, 2].map(c => (x[c] - x[NECK * 3 + c]) / spine), l = [0, 1, 2].map(c => (x[SHL * 3 + c] - x[SHR * 3 + c]) / wide);
    BONES.forEach(([a, b], i) => { const o = a === SHR || a === ELR || a === HIR || a === KNR ? -1 : 1, [ahead, down, aside] = [[.2, .8, .5], [.6, .7, .1], [.2, 1, .2], [-.25, 1, .1]][(i >> 2) * 2 + i % 2], k = bones[i] / Math.hypot(ahead, down, aside); for (let c = 0; c < 3; c++) x[b * 3 + c] = x[a * 3 + c] + (n[c] * ahead + d[c] * down + l[c] * aside * o) * k; });
    const rest = PULLS.map(p => gap(p.a, p.b)); x.set(kept); return rest;
  })();
  // the more bent of his knees gives first
  const bent = (h: number) => gap(h, h + 2) / (gap(h, h + 1) + gap(h + 1, h + 2)), later = bent(HIR) > bent(HIL) ? 0 : 1;

  /** Moves some joints along the ways given for each, so that what is wrong by `off` comes right. */
  const js = new Int32Array(6), ways = new Float64Array(18); let used = 0;
  const way = (j: number, a: number, b: number, c: number) => { js[used] = j; ways[used * 3] = a; ways[used * 3 + 1] = b; ways[used++ * 3 + 2] = c; };
  const right = (off: number, soft = 0) => { let sum = soft; for (let i = 0; i < used; i++) { const a = ways[i * 3], b = ways[i * 3 + 1], c = ways[i * 3 + 2]; sum += WEIGHS[js[i]] * (a * a + b * b + c * c); } const by = sum > 1e-9 ? off / sum : 0; for (let i = 0; i < used; i++) for (let c = 0; c < 3; c++) x[js[i] * 3 + c] -= ways[i * 3 + c] * WEIGHS[js[i]] * by; used = 0; return by; };
  const span = (a: number, b: number, want: number, soft = 0, done = 0) => { const d = gap(a, b) || 1e-9, i = a * 3, j = b * 3, X = (x[i] - x[j]) / d, Y = (x[i + 1] - x[j + 1]) / d, Z = (x[i + 2] - x[j + 2]) / d; way(a, X, Y, Z); way(b, -X, -Y, -Z); return right(d - want - soft * done, soft); };
  const rigid = () => {
    middle(); A.fill(0); for (const i of TRUNK) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) A[r * 3 + c] += KILOS[i] * (x[i * 3 + r] - mid[r]) * shape[i * 3 + c];
    for (let n = 0; n < 3; n++) {
      turned(); let a = 0, b = 0, d = 0, w = 1e-9; for (let c = 0; c < 3; c++) { a += R[3 + c] * A[6 + c] - R[6 + c] * A[3 + c]; b += R[6 + c] * A[c] - R[c] * A[6 + c]; d += R[c] * A[3 + c] - R[3 + c] * A[c]; w += R[c] * A[c] + R[3 + c] * A[3 + c] + R[6 + c] * A[6 + c]; }
      w = Math.abs(w); a /= w * 2; b /= w * 2; d /= w * 2; const [X, Y, Z, W] = q; q[0] = X + a * W + b * Z - d * Y; q[1] = Y + b * W + d * X - a * Z; q[2] = Z + d * W + a * Y - b * X; q[3] = W - a * X - b * Y - d * Z; const l = Math.hypot(q[0], q[1], q[2], q[3]); for (let c = 0; c < 4; c++) q[c] /= l;
    }
    turned(); for (const i of TRUNK) for (let r = 0; r < 3; r++) x[i * 3 + r] = mid[r] + R[r * 3] * shape[i * 3] + R[r * 3 + 1] * shape[i * 3 + 1] + R[r * 3 + 2] * shape[i * 3 + 2];
  };
  function turned() { const [X, Y, Z, W] = q; R[0] = 1 - 2 * (Y * Y + Z * Z); R[1] = 2 * (X * Y - Z * W); R[2] = 2 * (X * Z + Y * W); R[3] = 2 * (X * Y + Z * W); R[4] = 1 - 2 * (X * X + Z * Z); R[5] = 2 * (Y * Z - X * W); R[6] = 2 * (X * Z - Y * W); R[7] = 2 * (Y * Z + X * W); R[8] = 1 - 2 * (X * X + Y * Y); }
  function slow() { for (let i = 0; i < ALL * 3; i += 3) { const l = long(v[i], v[i + 1], v[i + 2]); const most = FASTEST * (1 - .5 * s(tick, 16, 30)); if (l > most) for (let c = 0; c < 3; c++) v[i + c] *= most / l; } }

  // Forward, down and to his left, as they are now.
  const F = [0, 0, 0], D = [0, 0, 0], L = [0, 0, 0], d = [0, 0, 0], n = [0, 0, 0], w = [0, 0, 0], side = [0, 0, 0], axes = () => { for (let c = 0; c < 3; c++) { F[c] = (x[FRONT * 3 + c] - x[BACK * 3 + c]) / (OUT * 2 * K); D[c] = (x[c] - x[NECK * 3 + c]) / spine; L[c] = (x[SHL * 3 + c] - x[SHR * 3 + c]) / wide; } };
  /** By how much a limb goes further than it can, and with `mend` it is brought back. The trunk turns the other way for it. */
  const reach = (r: typeof REACH[number], lets: number, mend: boolean) => {
    const a = r.j * 3; for (let c = 0; c < 3; c++) { d[c] = x[a + 3 + c] - x[a + c]; n[c] = F[c] * r.f + D[c] * r.d + L[c] * r.o; } const off = d[0] * n[0] + d[1] * n[1] + d[2] * n[2] - r.least * gap(r.j, r.j + 1) + lets; if (off >= 0 || !mend) return Math.max(0, -off);
    way(r.j + 1, n[0], n[1], n[2]); way(r.j, -n[0], -n[1], -n[2]); const t = r.f / (OUT * 2 * K), u = r.d / spine;
    way(FRONT, d[0] * t, d[1] * t, d[2] * t); way(BACK, -d[0] * t, -d[1] * t, -d[2] * t); way(PELVIS, d[0] * u, d[1] * u, d[2] * u); way(NECK, -d[0] * u, -d[1] * u, -d[2] * u);
    right(off); return 0;
  };
  const hinge = ([h, k, a, out]: number[], lets: number, sideways: number, mend: boolean) => {
    // which way it folds: his front, carried round with the limb from how it hangs, or for an arm from where it is held out
    const up = gap(h, k), low = gap(k, a), from = out ? side : D; for (let c = 0; c < 3; c++) { d[c] = (x[k * 3 + c] - x[h * 3 + c]) / up; w[c] = x[a * 3 + c] - x[k * 3 + c]; side[c] = L[c] * out; } const cos = 1 + from[0] * d[0] + from[1] * d[1] + from[2] * d[2]; if (cos < .1) return 0; const sure = s(cos, .1, .5);
    const t = (F[0] * d[0] + F[1] * d[1] + F[2] * d[2]) / cos; for (let c = 0; c < 3; c++) n[c] = (F[c] - t * (from[c] + d[c])) * (out ? 1 : -1); const l = long(n[0], n[1], n[2]) || 1; for (let c = 0; c < 3; c++) n[c] /= l;
    const along = (w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / up, fix = (off: number, n: number[]) => { way(a, n[0], n[1], n[2]); way(k, -n[0] * (1 + along), -n[1] * (1 + along), -n[2] * (1 + along)); way(h, n[0] * along, n[1] * along, n[2] * along); right(off * sure); };
    const fold = w[0] * n[0] + w[1] * n[1] + w[2] * n[2], off = fold - (out ? .12 : .02) * low + lets; if (!mend) return Math.max(0, -off); if (off < 0) fix(off, n);
    if (!out) { const m = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], aside = w[0] * m[0] + w[1] * m[1] + w[2] * m[2], most = .45 * Math.max(0, fold) + .04 * low + sideways; if (Math.abs(aside) > most) fix(aside - Math.sign(aside) * most, m); }
    return 0;
  };
  /** A joint kept off a line. */
  const apart = ([p, a, b]: number[], least: number, mend: boolean) => {
    let t = 0; if (a !== b) { let up = 0, l = 0; for (let c = 0; c < 3; c++) { const e = x[b * 3 + c] - x[a * 3 + c]; up += e * (x[p * 3 + c] - x[a * 3 + c]); l += e * e; } t = clamp(up / l, 0, 1); }
    for (let c = 0; c < 3; c++) n[c] = x[p * 3 + c] - x[a * 3 + c] * (1 - t) - x[b * 3 + c] * t; const d = long(n[0], n[1], n[2]) || 1e-9; if (!mend || d >= least) return d; for (let c = 0; c < 3; c++) n[c] /= d;
    way(p, n[0], n[1], n[2]); way(a, -n[0] * (1 - t), -n[1] * (1 - t), -n[2] * (1 - t)); if (a !== b) way(b, -n[0] * t, -n[1] * t, -n[2] * t); right(d - least); return d;
  };
  // What he meets, at every joint and half way along every bone. n is which way is out of it.
  const touch = [...THICK.map((r, i) => ({ a: i, b: i, r: r * K, grip: GRIP[i] })), ...BONES.map(([a, b]) => ({ a, b, r: Math.min(THICK[a], THICK[b]) * K, grip: .2 }))], slid = [0, 0, 0], ground = (X: number, Z: number) => f.ground(X, Z);
  const out = (m: number, X: number, Y: number, Z: number) => {
    if (m < 0) { const y = ground(X, Z); if (Y - y > .6 * K) return Y - y; const a = (ground(X + .08, Z) - ground(X - .08, Z)) / .16, b = (ground(X, Z + .08) - ground(X, Z - .08)) / .16, steep = Math.abs(a) > 2 || Math.abs(b) > 2 /* the edge of a step, not a slope */, l = steep ? 1 : long(a, 1, b); n[0] = steep ? 0 : -a / l; n[1] = 1 / l; n[2] = steep ? 0 : -b / l; return (Y - y) / l; }
    const { c, h } = f.solids[m], d = [X - c[0], Y - c[1], Z - c[2]], o = d.map((e, i) => Math.abs(e) - h[i]), far = Math.hypot(Math.max(o[0], 0), Math.max(o[1], 0), Math.max(o[2], 0));
    if (far > 0) { for (let i = 0; i < 3; i++) n[i] = Math.max(o[i], 0) * Math.sign(d[i]) / far; return far; } const i = o[0] > o[1] && o[0] > o[2] ? 0 : o[1] > o[2] ? 1 : 2; n[0] = n[1] = n[2] = 0; n[i] = Math.sign(d[i]) || 1; return o[i];
  };
  const at = (t: { a: number; b: number }, c: number) => (x[t.a * 3 + c] + x[t.b * 3 + c]) / 2, things = [-1, ...f.solids.keys()], hits = touch.flatMap(t => things.map(m => {
    // where he starts closer to it than he is thick, he is let be, and comes out slowly; a sole keeps its ankle up for as long as he stands on it
    const far = out(m, at(t, 0), at(t, 1), at(t, 2)), foot = m < 0 && t.a === t.b && (t.a === ANR || t.a === ANL); return { t, m, r: Math.min(far, foot ? SOLE * K : t.r), pressed: 0, foot, fast: 0 };
  }));
  const meet = (h: typeof hits[number]) => {
    const { t } = h, X = at(t, 0), Y = at(t, 1), Z = at(t, 2); if (h.m >= 0) { const { c, h: e } = f.solids[h.m]; if (Math.abs(X - c[0]) > e[0] + h.r || Math.abs(Y - c[1]) > e[1] + h.r || Math.abs(Z - c[2]) > e[2] + h.r) return; }
    const off = out(h.m, X, Y, Z) - h.r; if (off >= 0) return; const w = t.a === t.b ? 1 : .5; h.pressed -= off;
    // as much hold as there is weight on it: less, and it slides
    for (let c = 0; c < 3; c++) slid[c] = (x[t.a * 3 + c] - was[t.a * 3 + c] + x[t.b * 3 + c] - was[t.b * 3 + c]) / 2; const inward = slid[0] * n[0] + slid[1] * n[1] + slid[2] * n[2]; for (let c = 0; c < 3; c++) slid[c] -= inward * n[c]; const l = long(slid[0], slid[1], slid[2]), hold = l ? Math.min(1, h.pressed * (h.m >= 0 && Math.abs(n[1]) < .5 ? .15 /* he slides down a wall */ : h.foot ? 1 - .9 * eases : t.grip) / l) : 0;
    const A = WEIGHS[t.a], B = WEIGHS[t.b], share = w === 1 ? 1 : (A + B) / 4; for (let c = 0; c < 3; c++) { const by = (-off * n[c] - slid[c] * hold) / share; if (w === 1) x[t.a * 3 + c] += by; else { x[t.a * 3 + c] += by * A * .5; x[t.b * 3 + c] += by * B * .5; } }
  };
  // Nobody balances once his back lets go: he tips on the way he already leans and is going, hips one way and shoulders the other, until he is down.
  const tips = [0, 0]; let tipping = 0, rolls = 0; const shove = (j: number, X: number, Z: number) => { v[j * 3] += X * H * WEIGHS[j]; v[j * 3 + 2] += Z * H * WEIGHS[j]; };
  const tip = () => {
    const l = 200 * tipping * clamp((x[NECK * 3 + 1] - x[1]) / spine * 1.5, 0, 1) / (Math.hypot(tips[0], tips[1]) || 1); shove(NECK, tips[0] * l, tips[1] * l); shove(PELVIS, -tips[0] * l, -tips[1] * l);
    // nor does he stay with his rump in the air: his hips go off his feet, the way they already hang over, or to one side
    if (rolls) { const X = L[0] * rolls + (x[0] * 2 - x[ANR * 3] - x[ANL * 3]) / K, Z = L[2] * rolls + (x[2] * 2 - x[ANR * 3 + 2] - x[ANL * 3 + 2]) / K, k = 450 * s(tick, 24, 34) * s(x[1] - f.ground(x[0], x[2]), .14 * K, .3 * K) / (Math.hypot(X, Z) || 1); shove(PELVIS, X * k, Z * k); for (const j of [KNR, KNL]) shove(j, -X * k / 2, -Z * k / 2); }
  };
  axes(); const strains = REACH.map(r => reach(r, 0, false)), folds = HINGES.map(h => hinge(h, 0, 0, false)), room = APART.map(p => Math.min(p[3] * K, apart(p, 0, false)));
  const closest = HINGES.map(([h, k, a, arm]) => { const u = gap(h, k), l = gap(k, a), c = Math.cos(arm ? .6 : .7); return Math.min(gap(h, a), Math.sqrt(u * u + l * l - 2 * u * l * c)); });

  let still = 0, lands = Infinity;
  for (tick = 1; tick <= ticks; tick++) {
    if (still >= 4) { all.push(all[tick - 1]); continue; }
    // he stands for a beat, then the one knee gives, the other, and last what holds his arms
    const holds = PULLS.map(p => 1 - (p.limb < 2 ? p.side ? s(tick, 8, 24) : s(tick, p.limb === later ? 8 : 5, p.limb === later ? 20 : 17) : s(tick, 6, 21))), odd = 1 - s(tick, 6, 45), rest = 1 - s(tick, 95, 140); eases = s(tick, 24, 40);
    for (const h of hits) { const to = h.t.r; h.r += clamp(to - h.r, tick > 12 ? -.002 : 0, .003); }
    if (tick === 10) for (const c of [0, 1]) tips[c] = (x[NECK * 3 + c * 2] - x[c * 2]) / spine * 3 + v[NECK * 3 + c * 2] - v[c * 2] * .5 + f.push[c * 2] * .2 + F[c * 2] * .3; tipping = s(tick, 10, 22); if (tick === 24) rolls = x[HIR * 3 + 1] > x[HIL * 3 + 1] ? 1 : -1;
    for (let step = 0; step < STEPS; step++) {
      was.set(x); if (tipping) tip(); for (let i = 0; i < ALL; i++) { v[i * 3 + 1] -= G * H; for (let c = 0; c < 3; c++) x[i * 3 + c] += v[i * 3 + c] * H; } pulled.fill(0); for (const h of hits) { h.pressed = 0; if (h.t.a === h.t.b) h.fast = v[h.t.a * 3 + 1]; }
      // straightening out is for one who is over and still has his hips up: his legs must not lift him again, and once he is down they are all but dead weight
      const lying = (1 - s((x[NECK * 3 + 1] - x[1]) / spine, .15, .7)) * s(x[1] - f.ground(x[0], x[2]), .1 * K, .32 * K);
      for (let i = 0; i < PULLS.length; i++) { const k = holds[i], p = PULLS[i]; wants[i] = p.knee && !eases ? pulls[i] * (.8 + .2 * k) : pulls[i] + (ease[i] - pulls[i]) * eases; softs[i] = 1 / (9e4 * k * k * k + (p.limb < 2 ? 60 + 1400 * lying : 20) * eases + 8) / H / H; }
      for (let round = 0; round < ROUNDS; round++) {
        for (let i = 0; i < PULLS.length; i++) pulled[i] += span(PULLS[i].a, PULLS[i].b, wants[i], softs[i], pulled[i]);
        axes(); for (let i = 0; i < REACH.length; i++) reach(REACH[i], strains[i] * odd, true); for (let i = 0; i < HINGES.length; i++) { const [h, , a] = HINGES[i]; hinge(HINGES[i], folds[i] * odd, odd * .3, true); if (gap(h, a) < closest[i]) span(h, a, closest[i]); }
        for (let i = 0; i < APART.length; i++) apart(APART[i], room[i], true);
        for (let i = 0; i < BONES.length; i++) span(BONES[i][0], BONES[i][1], bones[i]); rigid(); for (const h of hits) meet(h);
      }
      for (let i = 0; i < ALL * 3; i++) { v[i] = (x[i] - was[i]) / H; if (rest < 1) { v[i] *= rest; x[i] = was[i] + (x[i] - was[i]) * rest; } }
      // flesh and sinew: joints do not swing for long. A little comes back up off the ground.
      for (const p of PULLS) { const a = p.a * 3, b = p.b * 3, d = gap(p.a, p.b) || 1e-9; let fast = 0; for (let c = 0; c < 3; c++) fast += (v[a + c] - v[b + c]) * (x[a + c] - x[b + c]) / d; const by = fast * (p.limb < 2 ? 7 : 4) * H / (WEIGHS[p.a] + WEIGHS[p.b]); for (let c = 0; c < 3; c++) { const e = (x[a + c] - x[b + c]) / d * by; v[a + c] -= e * WEIGHS[p.a]; v[b + c] += e * WEIGHS[p.b]; } }
      for (const h of hits) if (h.m < 0 && h.pressed && h.fast < -.6 && h.t.a === h.t.b) v[h.t.a * 3 + 1] = Math.max(v[h.t.a * 3 + 1], -h.fast * .14);
      // the heavy end of him may bounce a little, but nothing levers it up again
      if (tick > 10) for (const i of [PELVIS, CHEST, NECK]) v[i * 3 + 1] = Math.min(v[i * 3 + 1], i ? .25 : .1);
      slow();
    }
    // no bone is ever longer or shorter than it was
    rigid(); for (let i = 0; i < BONES.length; i++) { const [a, b] = BONES[i], k = bones[i] / gap(a, b); for (let c = 0; c < 3; c++) x[b * 3 + c] = x[a * 3 + c] + (x[b * 3 + c] - x[a * 3 + c]) * k; }
    const now = Float32Array.from(x.subarray(0, N * 3)), last = all[tick - 1]; let most = 0; for (let i = 0; i < now.length; i++) most = Math.max(most, Math.abs(now[i] - last[i]));
    if (lands > tick && hits.some(h => h.m < 0 && h.pressed && (h.t.a === PELVIS || h.t.a === HIR || h.t.a === HIL) && h.t.a === h.t.b)) lands = tick; still = tick > lands + 10 && most < .0004 ? still + 1 : 0; all.push(now);
  }
  return all;
}
