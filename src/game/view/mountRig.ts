// How the mounts and flyers move: two horses, griffin, wyvern, harpy and bat, which have no clips, and what the giant eagle is doing (clipRig.ts plays its own). Every bone is told which way to point,
// from where its body went in the recording, so a jump in the replay shows the same as playing up to there. scripts/pack-flyers.mjs fits the skeletons.
import * as T from 'three';
import { ANIM, HZ, QP, QQ, QS, STRIDE } from '../../sim/tune.ts';
import { WING } from '../../sim/air.ts';
import { SEAT } from '../../sim/saddle.ts';
import { frameAt, type Recording } from '../recording.ts';

export const CREATURES = { warhorse: 1, bayHorse: 1, griffin: 1, wyvern: 1, giantEagle: 1, harpy: 1, batSwarm: 1 } as const;
export type Creature = keyof typeof CREATURES;
export const creature = (type?: string): type is Creature => !!type && type in CREATURES;
export type Bones = { joints: string[]; parents: number[]; rest: number[]; tips: number[]; hang?: number[] };

const { sin, cos, max, min, abs, PI, hypot } = Math, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
/** Wing beats a second, how much of level flight is beating rather than gliding, how far the body is raised in level flight, and how heavy it is on the wing. */
const FLIGHT: Record<string, { beat: number; busy: number; rise: number; wide: number; lift: number }> = {
  griffin: { beat: 1.5, busy: .5, rise: .06, wide: .72, lift: .12 }, wyvern: { beat: 1.25, busy: .5, rise: .1, wide: .74, lift: .14 }, giantEagle: { beat: 2, busy: .28, rise: .1, wide: .7, lift: .1 },
  harpy: { beat: 2.3, busy: .65, rise: .5, wide: .78, lift: .1 }, batSwarm: { beat: 7.5, busy: .8, rise: .55, wide: .95, lift: .1 } };
const winged = (t: string) => t in FLIGHT, perched = (t: string) => t === 'griffin' || t === 'wyvern', horse = (t: string) => t === 'warhorse' || t === 'bayHorse';
/** Metres to a full stride. */
const strideOf = (t: string, v: number) => t === 'wyvern' ? 1.25 + .2 * v : t === 'griffin' ? 1.3 + .36 * v : 1.35 + .34 * v;

// ---- what the recording says, frame by frame ----
/** gait: strides walked. beat: wing beats. air: off the ground. flap: how hard it beats. grab: claws out. laid: seconds on the ground since it died. */
export type State = { gait: number; beat: number; air: number; bank: number; v: number; climb: number; flap: number; dive: number; grab: number; flare: number; turn: number; laid: number; dead: number; rise: number };
const KEYS = ['gait', 'beat', 'air', 'bank', 'v', 'climb', 'flap', 'dive', 'grab', 'flare', 'turn', 'laid', 'dead', 'rise'] as const, M = KEYS.length;
export const still = (type: string, time = 0): State => ({ gait: 0, beat: winged(type) ? time * FLIGHT[type].beat : 0, air: winged(type) && !perched(type) ? 1 : 0, bank: 0, v: 0, climb: 0, flap: .7, dive: 0, grab: 0, flare: 0, turn: 0, laid: 0, dead: 0, rise: 0 });
type Track = { n: number; last: number; from: number; data: number[]; now: State; x: number; y: number; z: number; yaw: number };
const kept = new WeakMap<Recording, Map<number, Track>>();
function step(k: Track, type: string, x: number, y: number, z: number, yaw: number, code: number, p: number, dt: number, seed: number) {
  const s = k.now, dx = x - k.x, dy = y - k.y, dz = z - k.z, F = FLIGHT[type], dead = code === ANIM.down, to = (key: (typeof KEYS)[number], v: number, rate: number) => { s[key] += (v - s[key]) * (1 - Math.exp(-dt * rate)); };
  const along = (dx * sin(yaw) + dz * cos(yaw)) / dt, vy = dy / dt, by = Math.atan2(sin(yaw - k.yaw), cos(yaw - k.yaw)) / dt; k.x = x; k.y = y; k.z = z; k.yaw = yaw;
  if (abs(along) > 25 || abs(vy) > 25) return;
  if (dead) { s.dead += dt; if (s.laid || abs(vy) < .9 && s.dead > .12) s.laid += dt; to('v', 0, 3); s.beat += dt * (F?.beat ?? 0) * .6 * max(0, 1 - s.dead); return; }
  s.dead = s.laid = 0; to('v', along, 8); to('turn', clamp(by, -4, 4), 6); to('climb', vy, 6); s.gait += s.v * dt / strideOf(type, abs(s.v));
  if (!F) return;
  const up = !perched(type) || code === WING.fly || code === WING.dive || code === WING.land || code === WING.clutch, was = s.air; to('air', up ? 1 : 0, up ? 7 : 9); s.rise = up && was < .97 && s.climb > .3 ? min(1, s.rise + dt * 6) : max(0, s.rise - dt * 2.2);
  const t = k.last / HZ, burst = seg(sin(t * (type === 'batSwarm' ? 5.2 : 1.35) + seed * 40), 1 - 2 * F.busy, 1.25 - 2 * F.busy), strike = code === ANIM.strike && up;
  const work = code === WING.dive ? .08 : code === WING.land ? .8 : code === WING.clutch ? 1 : strike ? .55 : code === WING.fly ? max(clamp((p - .46) * 3, .1, 1), burst * .75) : max(.7, burst);
  to('flap', up ? work : 0, 6); to('dive', code === WING.dive ? 1 : 0, 5); to('grab', code === WING.clutch ? 1 : 0, 7); to('flare', code === WING.land || strike ? 1 : 0, 6);
  to('bank', up ? clamp(-by * (.22 + .05 * abs(s.v)), -.85, .85) : 0, 5); s.beat += dt * F.beat * (.72 + .45 * s.flap);
}
const angle = (a: ArrayLike<number>, o: number) => Math.atan2(2 * (a[o] * a[o + 2] + a[o + 3] * a[o + 1]), 1 - 2 * (a[o] * a[o] + a[o + 1] * a[o + 1]));
export function stateAt(r: Recording, slot: number, type: string, tick: number, seed: number, out: State): State {
  let all = kept.get(r); if (!all) kept.set(r, all = new Map()); let k = all.get(slot); tick = min(tick, (r.bodies[slot]?.died ?? Infinity) - 1); const fi = frameAt(r, tick), want = min(fi + 1, r.frames.length - 1), o = slot * STRIDE;
  // frames are only ever added; a recording that was cut short and went on differently starts over
  if (k && (k.n > r.frames.length || r.frames[k.n - 1].tick !== k.last)) k = undefined;
  if (!k) { let from = 0; const born = r.bodies[slot]?.born ?? 0; from = frameAt(r, born); while (from < r.frames.length - 1 && r.frames[from].n <= slot) from++; const f = r.frames[from], now = still(type, seed * 9); if (perched(type)) now.flap = 0; k = { n: from, last: f.tick, from, data: [], now, x: f.xf[o] / QP, y: f.xf[o + 1] / QP, z: f.xf[o + 2] / QP, yaw: angle([f.xf[o + 3] / QQ, f.xf[o + 4] / QQ, f.xf[o + 5] / QQ, f.xf[o + 6] / QQ], 0) }; all.set(slot, k); }
  for (; k.n <= want; k.n++) {
    const f = r.frames[k.n], x = f.xf, dt = (f.tick - k.last) / HZ, aux = x[o + 8] * 2 / QS; k.last = f.tick;
    if (dt > 0 && f.n > slot) { const q = [x[o + 3] / QQ, x[o + 4] / QQ, x[o + 5] / QQ, x[o + 6] / QQ], code = Math.floor(aux + 1e-3); step(k, type, x[o] / QP, x[o + 1] / QP, x[o + 2] / QP, code === ANIM.down ? k.yaw : angle(q, 0), code, aux - code, dt, seed); }
    for (const key of KEYS) k.data.push(k.now[key]);
  }
  const i = clamp(fi - k.from, 0, k.data.length / M - 1), j = min(i + 1, k.data.length / M - 1), a = r.frames[fi].tick, b = r.frames[want].tick, u = b > a ? clamp((tick - a) / (b - a), 0, 1) : 0; KEYS.forEach((key, n) => { out[key] = mix(k!.data[i * M + n], k!.data[j * M + n], u); }); return out;
}

/** The way it faced when it died: a capsule that rolls over says nothing about that. Call stateAt first. */
export const lastYaw = (r: Recording, slot: number) => kept.get(r)?.get(slot)?.yaw ?? 0;

// ---- the skeleton ----
type V = [number, number, number]; const one = (v: V): V => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, blend = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const e1 = new T.Vector3(), e2 = new T.Vector3(), e3 = new T.Vector3(), m = new T.Matrix4(), q1 = new T.Quaternion(), ONE = new T.Vector3(1, 1, 1), size = new T.Vector3();
/** A turn that lays x along `d` with `u` as near to y as it goes. */
const basis = (out: T.Quaternion, d: T.Vector3, u: T.Vector3) => { e1.copy(d).normalize(); e2.copy(u).addScaledVector(e1, -u.dot(e1)); if (e2.lengthSq() < 1e-6) e2.set(e1.y, e1.z, e1.x).addScaledVector(e1, -(e1.y * e1.x + e1.z * e1.y + e1.x * e1.z)); e2.normalize(); e3.crossVectors(e1, e2); return out.setFromRotationMatrix(m.makeBasis(e1, e2, e3)); };
const leg4 = [['upper', 'fore', 'shank', 'foot'], ['thigh', 'shin', 'hock', 'pad']], WINGS = ['wingA', 'wingB', 'wingC'];
/** When each foot comes down, as a share of the stride: left and right fore, left and right hind. */
const WALK = [.25, .75, 0, .5], CANTER = [.62, .4, .2, 0];
/** One wing beat of the eagle's own clip (clipRig.ts), shoulder, elbow and wrist: how far up and how far back each part points. Its mean,
 *  then the first two waves of it. On the way up the elbow draws in and the hand sweeps back; the tips hardly droop. */
const BEAT = { up: [[.1, .719, -.123, 0, .05], [.08, .708, .207, .06, .05], [.02, .664, .261, 0, .05]], back: [[.2, .23, -.191, .063, .015], [-.3, .063, .22, .048, -.018], [.2, .165, -.162, -.048, .113]] };
const wave = ([m0, a, b, c, d]: number[], p: number) => m0 + a * cos(p) + b * sin(p) + c * cos(2 * p) + d * sin(2 * p);
export class MountRig {
  readonly at: T.Vector3[]; readonly q: T.Quaternion[]; readonly scale: number[]; readonly id: Record<string, number> = {};
  private rest: T.Vector3[]; private len: number[]; private home: T.Quaternion[]; private d: T.Vector3[]; private u: T.Vector3[]; private b: Bones; readonly type: Creature;
  readonly root = new T.Vector3(); readonly lie = new T.Quaternion();
  constructor(b: Bones, type: Creature) {
    this.b = b; this.type = type; const n = b.joints.length, v = (a: number[], i: number) => new T.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); b.joints.forEach((j, i) => { this.id[j] = i; });
    this.rest = b.joints.map((_, i) => v(b.rest, i)); const dir = b.joints.map((_, i) => v(b.tips, i).sub(this.rest[i])); this.len = dir.map(x => x.length()); this.at = this.rest.map(x => x.clone()); this.q = dir.map(() => new T.Quaternion()); this.d = dir.map(x => x.clone()); this.u = dir.map(() => new T.Vector3(0, 1, 0)); this.scale = new Array(n).fill(1);
    const upright = !!b.hang && type !== 'griffin' && type !== 'wyvern'; // modelled standing on end, back to -z
    this.home = b.joints.map((j, i) => basis(new T.Quaternion(), dir[i], j.startsWith('wing') ? new T.Vector3(...b.hang!) : /^(upper|fore|shank|thigh|shin|hock)/.test(j) ? new T.Vector3(0, 0, 1) : /^(foot|pad)/.test(j) ? new T.Vector3(0, 1, 1) : upright && !(j === 'head' && type !== 'harpy') ? new T.Vector3(0, 0, -1) : new T.Vector3(0, 1, 0)).invert());
  }
  has(j: string) { return j in this.id; }
  aim(j: string, d: V, u: V = [0, 1, 0]) { const i = this.id[j]; if (i !== undefined) { this.d[i].set(...d).normalize(); this.u[i].set(...u); } }
  /** Points two bones so that the second ends at `t`, bent towards `pole`. */
  private reach(a: string, b: string, from: V, t: V, pole: V): [V, V] {
    const l1 = this.len[this.id[a]], l2 = this.len[this.id[b]], w: V = [t[0] - from[0], t[1] - from[1], t[2] - from[2]], d = clamp(hypot(...w), abs(l1 - l2) + .01, (l1 + l2) * .998), n = one(w), k = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2], p = one([pole[0] - n[0] * k, pole[1] - n[1] * k, pole[2] - n[2] * k]);
    const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), s = Math.sqrt(1 - c * c), A: V = [n[0] * c + p[0] * s, n[1] * c + p[1] * s, n[2] * c + p[2] * s]; return [A, one([n[0] * d - A[0] * l1, n[1] * d - A[1] * l1, n[2] * d - A[2] * l1])];
  }
  /** Works out where every joint is from where the bones point. */
  solve() {
    const { parents } = this.b; for (let i = 0; i < parents.length; i++) { const p = parents[i]; if (p < 0) this.at[i].copy(this.root); else this.at[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); basis(this.q[i], this.d[i], this.u[i]).multiply(this.home[i]); }
    for (let i = 0; i < parents.length; i++) { this.at[i].sub(this.root).applyQuaternion(this.lie).add(this.root); this.q[i].premultiply(this.lie); }
  }
  write(bones: T.Bone[]) { for (let i = 0; i < bones.length; i++) bones[i].matrixWorld.compose(this.at[i], this.q[i], size.setScalar(this.scale[i])); }
  /** Where the rider's soles belong. */
  seat(out: T.Matrix4) { const i = this.id.spine, y = SEAT[this.type as keyof typeof SEAT] ?? 0; q1.copy(this.q[i]); return out.compose(this.at[i], q1, ONE).multiply(m.makeTranslation(-this.rest[i].x, y - this.rest[i].y, -this.rest[i].z + (this.type === 'griffin' ? .02 : .06))); }
  /** Where a joint is, before the body is laid over: legs are solved from there. */
  private from(j: string): V { const i = this.id[j], p = this.b.parents[i]; e1.copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); return [e1.x, e1.y, e1.z]; }
  private trunk() { const { parents } = this.b; for (const j of ['pelvis', 'spine', 'chest']) { const i = this.id[j]; if (i === undefined) continue; const p = parents[i]; if (p < 0) this.at[i].copy(this.root); else this.at[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); basis(this.q[i], this.d[i], this.u[i]).multiply(this.home[i]); } }

  /** Everything at one moment. `p` runs through the act that `code` names. */
  pose(s: State, code: number, p: number, time: number, seed: number, middle: number) {
    this.scale.fill(1); this.lie.identity(); const t = this.type;
    if (horse(t) || t === 'griffin') this.quadruped(s, time, seed); else if (t === 'wyvern') this.drake(s, code, p, time, seed); else this.bird(s, time, seed, middle);
    this.solve();
  }
  /** One wing, held open. Stroke up and down, then swept back, then turned about its own length, joint by joint; `pitch` is the body's. */
  private wing(k: 1 | -1, s: State, pitch: number, fold: (V | null)[] | null, w: number, limp = 0) {
    const F = FLIGHT[this.type], ph = s.beat * 2 * PI, A = s.flap * F.wide, g = A / .72, tuck = s.dive, cup = s.flare * (1 - .5 * s.flap), c = cos(pitch), n = sin(pitch), side = k > 0 ? 'L' : 'R', droop = limp;
    const phi = [F.lift + g * wave(BEAT.up[0], ph) + .1 * tuck, F.lift * .6 + g * wave(BEAT.up[1], ph) + .12 * tuck - .15 * cup, -.02 + g * wave(BEAT.up[2], ph) - .22 * cup + .1 * (1 - s.flap)], back = [.02 + g * wave(BEAT.back[0], ph) + .32 * tuck - .22 * cup, .1 + g * wave(BEAT.back[1], ph) + .25 * tuck - .3 * cup, .26 + g * wave(BEAT.back[2], ph) + .85 * tuck - .3 * cup], twist = .34 * A * sin(ph) - .22 * cup;
    WINGS.forEach((j, i) => {
      const f = phi[i] * (1 - droop) - droop * .5, a = back[i] + droop * .6, tw = twist * (.6 + i * .3), up3: V = [-k * sin(f), cos(f), 0], span: V = [k * cos(a) * cos(f), cos(a) * sin(f), -sin(a)], t0: V = [-k * sin(a) * cos(f), -sin(a) * sin(f), -cos(a)], trail: V = [t0[0] * cos(tw) + up3[0] * sin(tw), t0[1] * cos(tw) + up3[1] * sin(tw), t0[2] * cos(tw)];
      const lean = (v: V): V => [v[0], v[1] * c + v[2] * n, v[2] * c - v[1] * n], D = lean(span), U = lean(trail), g = fold?.[i * 2], h = fold?.[i * 2 + 1]; this.aim(j + side, g ? blend(g, D, w) : D, h ? blend(h, U, w) : U);
    });
  }
  private quadruped(s: State, time: number, seed: number) {
    const t = this.type, H = horse(t), v = abs(s.v), run = seg(v, 1.6, 3.4), go = seg(v, .1, .7), ph = s.gait, air = s.air, dead = s.dead > 0 ? seg(s.dead, 0, .45) : 0, over = seg(s.laid || (H ? s.dead - .22 : 0), .02, .62), sway = sin(time * .9 + seed * 9), away = seed < .5 ? 1 : -1, R = this.rest[0], F = FLIGHT[t];
    const beat = F ? s.beat * 2 * PI : 0, bob = go * mix(.018 * cos(ph * 4 * PI), .055 * cos((ph - .28) * 2 * PI), run), rock = go * run * (.085 + .01 * v) * sin((ph - .12) * 2 * PI), leap = s.rise * .55 * (1 - dead), pitch = (1 - air) * rock * (1 - dead) + leap + air * (1 - leap) * (F ? F.rise + clamp(s.climb * .09, -.25, .3) + .42 * s.flare - .3 * s.dive : 0) * (1 - dead) - .42 * dead * (1 - over);
    const height = R.y - .035 * go - .045 * run + bob * (1 - air) + (F ? air * -.05 * s.flap * cos(beat - .6) : 0); this.root.set(0, mix(height, H ? .36 : .4, over) - .1 * dead * (1 - over), R.z);
    const line = (a: number, w = 0): V => [sin(w), sin(a), cos(a) * cos(w)], bend = clamp(s.turn * .1, -.22, .22) * (1 - air) * (1 - dead), topline = (a: number): V => [0, cos(a), -sin(a)];
    this.aim('pelvis', line(pitch + run * go * .05 * sin((ph + .1) * 2 * PI), -bend), topline(pitch)); this.aim('spine', line(pitch, 0), topline(pitch)); this.aim('chest', line(pitch - .03 * run * go, bend), topline(pitch));
    if (dead) { q1.setFromAxisAngle(e1.set(0, 0, 1), away * over * 1.5); this.lie.copy(q1); } else this.lie.setFromAxisAngle(e1.set(0, 0, 1), air * s.bank - (1 - air) * clamp(s.turn * v * .012, -.16, .16));
    this.trunk();
    const nod = go * mix(.05 * sin(ph * 4 * PI), .13 * sin((ph + .02) * 2 * PI), run), look = clamp(s.turn * .16, -.4, .4) + .12 * sway * (1 - go) * (1 - air);
    if (H) {
      const a = mix(mix(.92, .62, run) - nod + .02 * sway, .05, over), h = mix(mix(-1.02, -.72, run) - nod * .6, -.35, over); this.aim('neck1', line(a, bend + look * .4), topline(a)); this.aim('neck2', line(a - .1 - .12 * run, bend + look * .8), topline(a - .1)); this.aim('head', line(h, bend + look), topline(h));
      const w = .12 * sin(time * 1.3 + seed * 7) + .1 * sin(ph * 2 * PI), l = mix(-.55, -.02, run * go); this.aim('tail1', [w * .5, l + .1 * run * sin(ph * 2 * PI), -1], [0, 1, 0]); this.aim('tail2', [w, mix(-3.2, -.75, run * go) + .2 * run * sin(ph * 2 * PI - 1), -1], [0, 1, .3]);
    } else {
      const f = air * (1 - .55 * s.flare), a1 = mix(mix(1.15, .85, run) - nod, .32, f), a2 = mix(1.05 - .2 * run - nod, .22, f), h = mix(.02 + .04 * sway, -.12 - .25 * s.flare, air); this.aim('neck1', line(mix(a1, .1, over), look * .4), topline(a1)); this.aim('neck2', line(mix(a2, 0, over), look * .8), topline(a2)); this.aim('head', line(mix(h, -.15, over), look), topline(h));
      const w = .28 * sin(time * 1.5 + seed * 7), st = .16 * sin(time * 2.6 + seed); [[-.55, -.12], [-.95, -.06], [.35, .1]].forEach(([g, fly], i) => { const y = mix(g + .4 * run, fly, air); this.aim('tail' + (i + 1), [mix(w * (i + 1) * .5, st * (i + 1) * .6 - s.bank * .3, air), y, -1], [0, 1, 0]); });
    }
    // Feet: planted while the body passes over them, then lifted through.
    const L = strideOf(t, v), duty = mix(.64, .36, run), kick = (1 - go) * seg(sin(time * .23 + seed * 31), .93, .99);
    for (let i = 0; i < 4; i++) {
      const front = i < 2, k = i % 2 ? -1 : 1, side = k > 0 ? 'L' : 'R', [a, b, c, f] = leg4[front ? 0 : 1].map(n => n + side), hip = this.from(a), u = ((ph + 1 - mix(WALK[i], CANTER[i], run)) % 1 + 1) % 1, air1 = u > duty ? (u - duty) / (1 - duty) : 0, half = L * duty / 2 * go * Math.sign(s.v || 1), lf = this.len[this.id[f]], lc = this.len[this.id[c]];
      const z0 = (front ? .52 : -.52) * (H ? 1 : .92) + (front ? R.z + .62 : R.z + .52) + (front ? .02 : 0), stand = z0 + (1 - go) * (i === 1 ? .07 : i === 2 ? -.07 : 0), e = air1 * air1 * (3 - 2 * air1), z = stand + (air1 ? mix(-half, half, e) : mix(half, -half, u / duty)), lift = go * sin(PI * air1) * mix(.12, .27, run) * (H ? 1 : .8) + (i === 1 ? kick * .1 : 0), flex = sin(PI * min(1, air1 * 1.25)) * go;
      const x = hip[0] * (H ? .86 : 1.15) + 0, foot: V = blend([0, -.82, .57], front ? [0, -.7, -.7] : [0, -.6, -.8], flex * mix(.5, .85, run)), over1 = clamp((z - hip[2]) / hip[1], -.6, .6), shank: V = one(front ? [0, -1, over1 * .9 - flex * mix(.7, 1.5, run)] : [0, -1, over1 * .7 + (H ? .04 : .12) - flex * mix(.35, .8, run)]), fl = one(foot);
      const end: V = [x, max(.03, .03 + lift), z], F1: V = [end[0] - fl[0] * lf, end[1] - fl[1] * lf, end[2] - fl[2] * lf], K: V = [F1[0] - shank[0] * lc, F1[1] - shank[1] * lc, F1[2] - shank[2] * lc], [A, B] = this.reach(a, b, hip, K, front ? [0, 0, -1] : [0, 0, 1]);
      // off the ground: forelegs folded and hind legs trailing, all reaching for the ground to land; dead: loose
      const reach = s.flare, push = s.rise * (front ? 0 : 1), fly: V[] = front ? [blend([k * .12, -.62, .72], [k * .1, -.45, .9], reach), blend([0, -.35, -.92], [0, -.8, .6], reach), blend([0, .12, -1], [0, -.95, .3], reach), blend([0, -.5, -.85], [0, -.35, .95], reach)]
        : [blend([k * .18, -.6, -.62], [k * .18, -.8, .55], reach), blend([0, -.32, -.95], [0, -.7, -.72], reach), blend([0, -.12, -1], [0, -1, .1], reach), blend([0, -.35, -.95], [0, -.35, .95], reach)];
      const loose: V[] = front ? [[0, -.75, .62], [0, -.92, -.1 - .2 * k], [0, -.8, -.5], [0, -.6, -.75]] : [[0, -.8, .5 - .15 * k], [0, -.72, -.7], [0, -.95, .12], [0, -.7, -.5]], buckle: V[] = front ? [[0, -.55, .83], [0, -.45, -.9], [0, -.1, -1], [0, -.2, -1]] : [A, B, shank, foot], w = clamp(air * (1 - .5 * push), 0, 1);
      [A, B, shank, foot].forEach((g, j) => { let d = blend(g, one(fly[j]), w); if (dead) d = blend(blend(d, one(buckle[j]), dead), one(loose[j]), over); this.aim([a, b, c, f][j], d, j === 3 ? [0, 1, 1] : [0, 0, 1]); });
    }
    if (F) for (const k of [1, -1] as const) {
      const br = .02 * sin(time * 1.7), rest: V[] = [[k * .42, .3 + br, -.86], [0, -1, -.15], [k * .1, .42, .72], [-k * .1, -1, -.1], [k * .06, -.2 + br, -1], [-k * .12, -1, .1]], /* lying on one side: the upper wing slides down over the back, the other is spread flat under it */ spill: V[] = k === away ? [[k * .3, .75, -.6], [-k * .1, -.5, -1], [-k * .4, .85, .1], [0, -.2, -1], [-k * .3, .55, -.8], [0, -.7, -.6]] : [[k * .15, .8, -.3], [0, -.3, -1], [0, .9, .4], [0, -.4, -1], [0, .75, -.7], [0, -.7, -.7]];
      this.wing(k, s, pitch, dead ? rest.map((d, i) => blend(d, spill[i], over)) : rest, dead ? air * (1 - over) : seg(air, .05, .8), dead * (k === away ? 1 : .3));
    }
  }
  private bird(s: State, time: number, seed: number, middle: number) {
    const t = this.type, F = FLIGHT[t], bat = t === 'batSwarm', harpy = t === 'harpy', ph = s.beat * 2 * PI, dead = s.dead > 0 ? seg(s.dead, 0, .25) : 0, over = seg(s.laid, 0, .4), away = seed < .5 ? 1 : -1, fast = seg(abs(s.v), 1, 5);
    const pitch = mix((F.rise + clamp(s.climb * .1, -.35, .35) + (1 - fast) * (bat ? .35 : .3) + s.flare * (harpy ? .5 : .75) + s.grab * .35 - s.dive * (harpy ? .75 : .62) - .05 * s.flap * sin(ph)) * (1 - dead) - dead * .5, harpy ? .04 : -.05, over), D: V = [0, sin(pitch), cos(pitch)], U: V = [0, cos(pitch), -sin(pitch)];
    const back = hypot(this.rest[this.id.chest].x - this.rest[0].x, this.rest[this.id.chest].y - this.rest[0].y, this.rest[this.id.chest].z - this.rest[0].z), heave = -.09 * s.flap * cos(ph - .5) * (bat ? .3 : 1) * (1 - dead);
    this.root.set(0, mix(middle - D[1] * back * .8 + heave, bat ? .05 : harpy ? .17 : .2, over), -D[2] * back * .8); this.aim('pelvis', blend(D, [0, D[1] - .12, D[2]], 1), U); this.aim('chest', D, U);
    const look = clamp(s.turn * .12, -.45, .45);
    if (harpy) { this.aim('neck1', [look * .3, mix(.75, .1, over), .65], [0, .5, -1]); this.aim('head', [look * .4 * (1 - over), mix(mix(.95, .75, s.dive), .05, over), mix(.32, .7, s.dive)], [0, .35, -1]); }
    else { this.aim('neck1', [look * .4, mix(mix(D[1], .1, .6), -.05, over), 1], [0, 1, -.1]); this.aim('head', [look, bat ? .1 : -.1 - .35 * s.flare - .3 * s.grab, 1], [0, 1, 0]); }
    if (this.has('tail1')) { const fan = max(s.flare, .55 * min(1, abs(s.bank) * 1.6), .5 * s.grab), i = this.id.tail1; this.aim('tail1', [-s.bank * .22, -D[1] - .5 * s.flare - .12 * (1 - s.dive), -D[2]], [sin(s.bank * .35), cos(pitch), .2]); this.scale[i] = 1 + .22 * fan; }
    this.lie.setFromAxisAngle(e1.set(0, 0, 1), mix(s.bank * (bat ? 1.25 : 1) + dead * away * min(2.4, s.dead * (bat ? 7 : 3.4)), away * .16, over));
    const beat = s.flap * .1 * sin(ph - 1);
    for (const k of [1, -1] as const) {
      const S = k > 0 ? 'L' : 'R', tuck: V[] = [[k * .16, -.5, -.55 + beat], [0, -.25, -1], [0, -.05 + beat, -1]], out: V[] = [[k * .2, -.62, .72], [0, -.72, .7], [0, -.45, .9]], hang: V[] = [[k * .1, -.95, .22], [0, -1, .02], [0, -.9, .42]], loose: V[] = [[k * .5, -.1, -.8], [k * .3, -.12, -1], [k * .2, 0, -1]], r = max(s.flare, seg(s.dive, .3, 1) * .55);
      (bat ? ['pad'] : ['thigh', 'shin', 'pad']).forEach((j, i) => { const n = bat ? 2 : i; let d = blend(blend(one(tuck[n]), one(out[n]), r), one(hang[n]), s.grab); if (dead) d = blend(d, one(loose[n]), max(over, dead * .6)); this.aim(j + S, d, n === 2 ? [0, 1, 1] : [0, .5, 1]); });
      const spill: V[] = k === away ? [[k * .7, .3, -.62], [0, -.2, -1], [k * .35, .12, -.9], [-k * .4, -.3, -.7], [k * .1, -.25, -1], [-k * .6, -.3, -.4]] : [[k * .95, .06, .1], [0, -.05, -1], [k * .9, .12, .3], [0, -.05, -1], [k * .85, -.3, -.4], [0, -.05, -1]];
      this.wing(k, s, pitch, over || dead ? spill : null, over ? 1 - over : dead && k === away ? 1 - .85 * dead : 1, dead * (k === away ? .5 : 0));
      if (dead && !over && k !== away) this.aim('wingC' + S, [k * .5, .9, -.3], [0, -.2, -1]); // the good one streams up as it falls
    }
  }
  private drake(s: State, code: number, p: number, time: number, seed: number) {
    const F = FLIGHT.wyvern, air = s.air, ph = s.gait, go = seg(abs(s.v), .06, .5), beat = s.beat * 2 * PI, dead = s.dead > 0 ? seg(s.dead, 0, .35) : 0, over = seg(s.laid, .02, .5), late = seg(s.laid, .25, 1.05), away = seed < .5 ? 1 : -1, foot = 1 - air, bite = code === ANIM.strike && !dead ? foot : 0, shove = code === WING.shove && !dead ? foot : 0;
    const wind = seg(p, 0, .42) * (1 - seg(p, .44, .55)), hit = seg(p, .44, .55) * (1 - seg(p, .66, .95)), leap = s.rise * .5 * (1 - dead), br = sin(time * 1.4 + seed * 8), sway = go * .16 * sin(ph * 2 * PI);
    const pitch = (foot * (.2 + shove * (.42 * wind - .2 * hit) + bite * (.1 * wind - .12 * hit) + .012 * br) + air * (F.rise + clamp(s.climb * .09, -.3, .3) + .55 * s.flare - .35 * s.dive) + leap) * (1 - dead) - .25 * dead * (1 - over), y = mix(.74, .78, go) + .02 * go * cos(ph * 4 * PI) + shove * .08 * wind - bite * .05 * hit;
    this.root.set(0, mix(mix(y, 1.02 - .08 * s.flap * cos(beat - .5), air), .24, over), mix(-.42, -.35, air) + (bite * .16 + shove * .1) * hit * foot); const line = (a: number, w = 0): V => [sin(w), sin(a), cos(a) * cos(w)], top = (a: number): V => [0, cos(a), -sin(a)], arch = foot * (1 - over);
    this.aim('pelvis', line(pitch - .1 * arch, -sway), top(pitch)); this.aim('spine', line(pitch + .06 * arch), top(pitch)); this.aim('chest', line(pitch + .1 * arch, sway), top(pitch));
    this.lie.setFromAxisAngle(e1.set(0, 0, 1), dead ? away * mix(min(1.2, s.dead * 1.6) * air, .22, over) : air * s.bank); this.trunk();
    const look = clamp(s.turn * .2, -.6, .6) + foot * (1 - go) * .22 * sin(time * .7 + seed * 5) * (1 - bite) * (1 - shove), up = foot * (1 - dead), n1 = up * (.5 + bite * (.45 * wind - .55 * hit) + shove * .3 * wind) + air * .12 - over * .1, n2 = up * (.95 + bite * (.5 * wind - 1.05 * hit)) + air * (.05 - .2 * s.flare) - over * .12, h = up * (-.12 + bite * (.35 * wind - .5 * hit)) - air * .1 - over * .05;
    this.aim('neck1', line(n1, look * .3 + sway), top(n1)); this.aim('neck2', line(n2, look * .7), top(n2)); this.aim('head', line(h, look), top(h)); this.scale[this.id.head] = 1;
    // the tail comes last: it swings against the turn, and its end gets there after its root
    for (let i = 1; i <= 7; i++) {
      const lag = i * .55, wave = foot * (go * .2 * sin(ph * 2 * PI - lag) + (1 - go) * .1 * sin(time * .8 - lag + seed * 6)) + air * .1 * sin(beat - lag), swing = -clamp(s.turn, -2.5, 2.5) * .07 * i * (1 - dead) + shove * (.5 * wind - .6 * hit) * i / 5 + bite * -.1 * hit * i + foot * (1 - dead) * away * (.055 - .025 * go) * i * i * .5 + dead * away * (late * 1.15 - .25) * i / 6, fall = foot * (i === 1 ? -.28 : i === 2 ? -.34 : i === 3 ? -.2 : i > 5 ? .12 : 0) + air * (-.1 + .04 * i - .35 * s.flare * (i < 4 ? 1 : 0)), a = mix(fall, i < 3 ? -.12 : 0, over);
      this.aim('tail' + i, [-sin(wave + swing), sin(a), -cos(wave + swing) * cos(a)], [0, 1, 0]);
    }
    const L = strideOf('wyvern', abs(s.v)), duty = .64, half = L * duty / 2 * go;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, k = (i % 2 ? -1 : 1) as 1 | -1, S = k > 0 ? 'L' : 'R', u = ((ph + 1 - WALK[i]) % 1 + 1) % 1, a1 = u > duty ? (u - duty) / (1 - duty) : 0, e = a1 * a1 * (3 - 2 * a1), dz = a1 ? mix(-half, half, e) : mix(half, -half, u / duty), lift = go * sin(PI * a1) * .16;
      if (front) {
        const hip = this.from('wingA' + S), rear = shove * wind, hand: V = [hip[0] + k * (.3 + .55 * shove * hit), .05 + lift + rear * .75, hip[2] + .16 + dz + shove * .7 * hit + bite * .1 * hit], [A, B] = this.reach('wingA' + S, 'wingB' + S, hip, hand, [k * .55, .35, -1]), hung: V = [-k * .15, -.55, -.85];
        const g: V[] = [A, hung, B, hung, [k * (.42 + .4 * rear), .5 - .2 * go * sin(PI * a1), -.82], [-k * .1, -.75, -.6]], spill: V[] = [[k * .9, .1, -.35], [0, -.25, -1], [k * .8, .02, .55], [0, -.2, -1], [k * .75, -.12, -.75], [-k * .3, -.15, -1]];
        this.wing(k, s, pitch, dead ? g.map((d, j) => blend(d, spill[j], foot > .5 ? dead : over)) : g, dead ? air * (1 - over) : seg(air, .05, .85), dead * (k === away ? .8 : .2));
      } else {
        const hip = this.from('thigh' + S), lp = this.len[this.id['pad' + S]], pd = one([0, -.86, .5 - .9 * sin(PI * a1) * go]), end: V = [hip[0] * 1.5 + k * .05, .04 + lift, hip[2] + .1 + dz], F1: V = [end[0] - pd[0] * lp, end[1] - pd[1] * lp, end[2] - pd[2] * lp], [A, B] = this.reach('thigh' + S, 'shin' + S, hip, F1, [k * .25, 0, 1]);
        const tuck: V[] = [[k * .2, -.45, -.7], [0, -.2, -1], [0, .02, -1]], out: V[] = [[k * .25, -.7, .7], [0, -.95, .05], [0, -.7, .72]], loose: V[] = [[k * .7, -.15, .4], [k * .6, -.1, -.7], [k * .5, -.05, .6]];
        [A, B, pd].forEach((g2, j) => { let d = blend(g2, blend(one(tuck[j]), one(out[j]), s.flare), air); if (dead) d = blend(d, one(loose[j]), over); this.aim(['thigh', 'shin', 'pad'][j] + S, d, j === 2 ? [0, 1, 1] : [0, .3, 1]); });
      }
    }
  }
}
