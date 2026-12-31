// How the mounts and flyers move: what the griffin, the harpy, the bats, the horses, the wyvern and the giant eagle are doing (griffinRig.ts, harpyRig.ts, batRig.ts and clipRig.ts play their own clips). Here every bone is told which way to point,
// from where its body went in the recording, so a jump in the replay shows the same as playing up to there. scripts/pack-flyers.mjs fits the skeletons.
import { horseStride, paces, wyvernStride } from './clipRig.ts';
import * as T from 'three';
import { ANIM, HZ, QP, QQ, QS, STRIDE } from '../../sim/tune.ts';
import { WING } from '../../sim/air.ts';
import { dwarfStride } from './vanguardRig.ts';
import { powderStride } from './demolitionRig.ts';
import { mageStride } from './mageRig.ts';
import { frameAt, type Recording } from '../recording.ts';
import { floorUnder } from './creatureLimbs.ts';

export const CREATURES = { warhorse: 1, bayHorse: 1, griffin: 1, wyvern: 1, giantEagle: 1, harpy: 1, batSwarm: 1, vanguard: 1, demolitionist: 1, mountainMage: 1 } as const;
export type Creature = keyof typeof CREATURES;
export const creature = (type?: string): type is Creature => !!type && type in CREATURES;
export type Bones = { joints: string[]; parents: number[]; rest: number[]; tips: number[]; hang?: number[] };

const { sin, cos, max, min, abs, PI, hypot } = Math, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
/** Wing beats a second, how much of level flight is beating rather than gliding, how far the body is raised in level flight, and how heavy it is on the wing. */
const FLIGHT: Record<string, { beat: number; busy: number; rise: number; wide: number; lift: number }> = {
  griffin: { beat: 1, busy: .5, rise: .06, wide: .72, lift: .12 }, wyvern: { beat: .8, busy: .5, rise: .1, wide: .74, lift: .14 }, giantEagle: { beat: 1.15, busy: .28, rise: .1, wide: .7, lift: .1 },
  harpy: { beat: 2.3, busy: .65, rise: .4, wide: .78, lift: .1 }, batSwarm: { beat: 5.4, busy: .8, rise: .55, wide: .78, lift: .1 } };
const winged = (t: string) => t in FLIGHT, perched = (t: string) => t === 'griffin' || t === 'wyvern', horse = (t: string) => t === 'warhorse' || t === 'bayHorse';
/** Metres to a full stride. */
export const strideOf = (t: string, v: number) => t === 'vanguard' ? dwarfStride(v) : t === 'demolitionist' ? powderStride(v) : t === 'mountainMage' ? mageStride(v) : t === 'wyvern' ? wyvernStride(v) : t === 'griffin' ? 1.08 + .38 * v : horseStride(v, t === 'bayHorse');
/** Strides a second that a griffin takes to turn round where it stands. */
export const treads = (v: number, turn: number) => min(1.6, abs(turn) * 1.1) * (1 - seg(abs(v), .3, 1.2));

// ---- what the recording says, frame by frame ----
/** gait: strides walked. beat: wing beats. air: off the ground. flap: how hard it beats. grab: claws out. laid: seconds on the ground since it died. up, foot: seconds since it last left the ground, and since it last came down. blow, swung: which blow a wyvern began, and how far along it is by its own clock: the recording names the next one as soon as this one has landed.
 *  held: seconds since its claws closed on somebody. hang, hung: how far whoever it carries swings back, and how fast that changes. gain: how far it is above where it took off. */
export type State = { gait: number; beat: number; air: number; bank: number; v: number; climb: number; flap: number; dive: number; grab: number; flare: number; turn: number; laid: number; dead: number; rise: number; up: number; foot: number; blow: number; swung: number; held: number; /** seconds since it last had somebody */ lost: number; hang: number; hung: number; /** how far they lean out of its bends, later than it does, and how fast that changes */ sway: number; swayed: number; gain: number; /** a wyvern: how much it is on its guard, from its first blow until a while after its last */ wary: number; /** how fast it went as it died */ ran: number; /** a horse: how hard it gathers speed, or below nought pulls up */ rush: number; /** how far a bird has been knocked out of the air and flails, 0 to 1 */ reel?: number; /** how far a bat has its nose up: down as it darts off, up as it brakes and hangs there */ nose?: number; /** how far along its dart a bat is, 0 to 1 */ dart?: number };
const KEYS = ['gait', 'beat', 'air', 'bank', 'v', 'climb', 'flap', 'dive', 'grab', 'flare', 'turn', 'laid', 'dead', 'rise', 'up', 'foot', 'blow', 'swung', 'held', 'lost', 'hang', 'hung', 'sway', 'swayed', 'gain', 'rush', 'wary', 'ran'] as const, M = KEYS.length;
export const still = (type: string, time = 0): State => ({ gait: 0, beat: winged(type) ? time * FLIGHT[type].beat : 0, air: winged(type) && !perched(type) ? 1 : 0, bank: 0, v: 0, climb: 0, flap: .7, dive: 0, grab: 0, flare: 0, turn: 0, laid: 0, dead: 0, rise: 0, up: 9, foot: 9, blow: 0, swung: 0, held: 0, lost: 9, hang: 0, hung: 0, sway: 0, swayed: 0, gain: 0, rush: 0, wary: 0, ran: 0 });
type Track = { /** how fast it fell a moment ago, once dead */ vy?: number; n: number; last: number; from: number; data: number[]; now: State; x: number; y: number; z: number; yaw: number; up?: boolean; p?: number; again?: boolean; low?: number; /** its hind feet have reached what it lands on */ on?: boolean };
const kept = new WeakMap<Recording, Map<number, Track>>();
function step(k: Track, type: string, x: number, y: number, z: number, yaw: number, code: number, p: number, dt: number, seed: number) {
  const s = k.now, dx = x - k.x, dy = y - k.y, dz = z - k.z, F = FLIGHT[type], dead = code === ANIM.down, to = (key: (typeof KEYS)[number], v: number, rate: number) => { s[key] += (v - s[key]) * (1 - Math.exp(-dt * rate)); };
  const along = (dx * sin(yaw) + dz * cos(yaw)) / dt, vy = dy / dt, by = Math.atan2(sin(yaw - k.yaw), cos(yaw - k.yaw)) / dt; k.x = x; k.y = y; k.z = z; k.yaw = yaw;
  if (abs(along) > 25 || abs(vy) > 25) return;
  if (dead) { if (!s.dead) s.ran = abs(s.v); s.dead += dt; if (s.laid || (type === 'batSwarm' ? k.on || abs(vy) < .3 && s.dead > .7 : abs(vy) < .9 && s.dead > (type === 'griffin' && s.air > .5 ? .3 : .12) /* it hangs a moment before it drops */ && (type !== 'harpy' || abs(vy - (k.vy ?? 9)) < .25 /* she lies, and is not just beginning to drop */))) s.laid += dt; k.vy = vy; to('v', 0, 3); s.beat += dt * (F?.beat ?? 0) * .6 * max(0, 1 - s.dead); return; }
  s.dead = s.laid = 0; const v0 = s.v; if (horse(type)) to('rush', clamp(along - s.v, -1, 1), 5); to('v', along, 8); to('turn', clamp(by, -4, 4), 6); to('climb', vy, 6); s.gait += dt * (horse(type) ? s.v < -.1 ? s.v / strideOf(type, -s.v) : paces(s.v, s.turn, type === 'bayHorse') : s.v / strideOf(type, abs(s.v)) + (type === 'griffin' ? treads(s.v, s.turn) : 0));
  if (!F) return;
  if (type === 'wyvern') { const hits = code === ANIM.strike || code === ANIM.sweep, on = dt * HZ / (s.blow === ANIM.sweep ? 96 : 80); if (s.blow && hits && p < (k.p ?? 0)) k.again = true; /* it strikes again before it is done: it hurries to the end of the one and catches up with the other */
    if (s.swung >= 1) { s.blow = s.swung = 0; k.again = false; } if (k.again) s.swung = min(1, s.swung + on * 1.5); else if (s.blow) s.swung = hits && p < .55 && p !== k.p ? min(p, s.swung + on * 1.8) : min(1, s.swung + on); else if (hits && p < .5) { s.blow = code; s.swung = p > .25 ? p : 0; } k.p = hits ? p : 0; to('wary', s.blow ? 1 : 0, s.blow ? 6 : 1.6); }
  const up = !perched(type) || code === WING.fly || code === WING.dive || code === WING.land && !k.on || code === WING.clutch, was = s.air; if (up) { s.up = k.up === false ? 0 : s.up + dt; } else s.foot = k.up ? 0 : s.foot + dt; s.gain = up && s.up < 2 ? max(0, y - (k.low ?? y)) : 0; if (!up) k.low = y;
  if (type === 'griffin' && up && !k.up) s.beat = Math.floor(s.beat) + .8; /* wings up as it crouches, the first stroke as it springs */ k.up = up; to('air', up ? 1 : 0, up ? 7 : type === 'griffin' ? 14 : 9); s.rise = up && was < .97 && s.climb > .3 ? min(1, s.rise + dt * 6) : max(0, s.rise - dt * 2.2);
  const t = k.last / HZ, burst = seg(sin(t * (type === 'batSwarm' ? 5.2 : 1.35) + seed * 40), 1 - 2 * F.busy, 1.25 - 2 * F.busy), strike = code === ANIM.strike && up;
  // The eagle flies to within six metres, stoops, and for the last two and a half throws its claws out in front and brakes.
  // The harpy does as much over the last metre and a half; when she only rakes somebody the recording says exactly half way.
  const eagle = type === 'giantEagle' && code === WING.dive, far = eagle && p < .02, reach = eagle ? p > .58 : type === 'harpy' && code === WING.dive && p > .3 && abs(p - .5) > .002, stoop = code === WING.dive && !far && !reach;
  const work = type === 'batSwarm' ? .6 + .3 * burst : stoop ? .08 : far || reach ? 1 : code === WING.land ? .8 : code === WING.clutch ? 1 : strike ? .55 : code === WING.fly ? max(clamp((p - .46) * 3, .1, 1), burst * .75) : max(.7, burst);
  to('flap', up ? work : 0, 6); to('dive', stoop ? 1 : 0, eagle ? 8 : 5); to('grab', code === WING.clutch ? 1 : 0, 7); to('flare', code === WING.land || strike || reach ? 1 : 0, reach ? 9 : 6);
  if (code === WING.clutch) { s.held += dt; s.lost = 0; s.hung += ((s.v - v0) / dt * .8 - 11 * s.hang - 1.5 * s.hung) * dt; s.hang = clamp(s.hang + s.hung * dt, -.7, .7); s.swayed += (16 * (.5 * s.bank - s.sway) - 3 * s.swayed) * dt; s.sway = clamp(s.sway + s.swayed * dt, -.45, .45); } else { s.held = s.hang = s.hung = s.sway = s.swayed = 0; s.lost = min(9, s.lost + dt); }
  to('bank', up ? clamp(-by * (.22 + .05 * abs(s.v)), -.85, .85) : 0, 5); s.beat += dt * F.beat * (.72 + .45 * s.flap) * (type === 'wyvern' ? 1 + .9 * s.flare : type === 'batSwarm' ? .78 + .28 * (seed * 7.3 % 1) /* no two in time */ : 1 + s.grab * (.3 + .8 * Math.exp(-s.held * 1.1)) + .5 * s.flare);
}
/** Its hind feet reach the ground a third of a metre before the battle has it down: from there on it stands. */
const touches = (r: Recording, slot: number, tick: number, x: number, y: number, z: number) => { const { dims } = r.bodies[slot], foot = y - dims[0] - dims[1]; return foot - floorUnder(r, tick, x, z, foot + .3) < .32; };
/** A dead bat is so light that its fall starts slowly: it lies only once it is down. */
const lands = (r: Recording, slot: number, tick: number, x: number, y: number, z: number) => y - floorUnder(r, tick, x, z, y) < r.bodies[slot].dims[0] + .14;
const angle = (a: ArrayLike<number>, o: number) => Math.atan2(2 * (a[o] * a[o + 2] + a[o + 3] * a[o + 1]), 1 - 2 * (a[o] * a[o] + a[o + 1] * a[o + 1]));
export function stateAt(r: Recording, slot: number, type: string, tick: number, seed: number, out: State): State {
  let all = kept.get(r); if (!all) kept.set(r, all = new Map()); let k = all.get(slot); tick = min(tick, (r.bodies[slot]?.died ?? Infinity) - 1); const fi = frameAt(r, tick), want = min(fi + 1, r.frames.length - 1), o = slot * STRIDE;
  // frames are only ever added; a recording that was cut short and went on differently starts over
  if (k && (k.n > r.frames.length || r.frames[k.n - 1].tick !== k.last)) k = undefined;
  if (!k) { let from = 0; const born = r.bodies[slot]?.born ?? 0; from = frameAt(r, born); while (from < r.frames.length - 1 && r.frames[from].n <= slot) from++; const f = r.frames[from], now = still(type, seed * 9); if (perched(type)) now.flap = 0; k = { n: from, last: f.tick, from, data: [], now, x: f.xf[o] / QP, y: f.xf[o + 1] / QP, z: f.xf[o + 2] / QP, yaw: angle([f.xf[o + 3] / QQ, f.xf[o + 4] / QQ, f.xf[o + 5] / QQ, f.xf[o + 6] / QQ], 0) }; all.set(slot, k); }
  for (; k.n <= want; k.n++) {
    const f = r.frames[k.n], x = f.xf, dt = (f.tick - k.last) / HZ, aux = x[o + 8] * 2 / QS; k.last = f.tick;
    if (dt > 0 && f.n > slot) { const q = [x[o + 3] / QQ, x[o + 4] / QQ, x[o + 5] / QQ, x[o + 6] / QQ], code = Math.floor(aux + 1e-3); if (type === 'griffin') k.on = code === WING.land && (k.on || touches(r, slot, f.tick, x[o] / QP, x[o + 1] / QP, x[o + 2] / QP)); if (type === 'batSwarm') k.on = code === ANIM.down && lands(r, slot, f.tick, x[o] / QP, x[o + 1] / QP, x[o + 2] / QP); step(k, type, x[o] / QP, x[o + 1] / QP, x[o + 2] / QP, code === ANIM.down ? k.yaw : angle(q, 0), code, aux - code, dt, seed); }
    for (const key of KEYS) k.data.push(k.now[key]);
  }
  const i = clamp(fi - k.from, 0, k.data.length / M - 1), j = min(i + 1, k.data.length / M - 1), a = r.frames[fi].tick, b = r.frames[want].tick, u = b > a ? clamp((tick - a) / (b - a), 0, 1) : 0; KEYS.forEach((key, n) => { const a = k!.data[i * M + n], b = k!.data[j * M + n]; out[key] = (key === 'up' || key === 'foot') && b < a ? b : key === 'blow' || key === 'swung' && b < a ? a : mix(a, b, u); }); return out;
}

/** The way it faced when it died: a capsule that rolls over says nothing about that. Call stateAt first. */
export const lastYaw = (r: Recording, slot: number) => kept.get(r)?.get(slot)?.yaw ?? 0;

// ---- the skeleton ----
type V = [number, number, number]; const one = (v: V): V => { const l = hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, blend = (a: V, b: V, t: number): V => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const e1 = new T.Vector3(), e2 = new T.Vector3(), e3 = new T.Vector3(), m = new T.Matrix4(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), ONE = new T.Vector3(1, 1, 1), size = new T.Vector3();
/** A turn that lays x along `d` with `u` as near to y as it goes. */
const basis = (out: T.Quaternion, d: T.Vector3, u: T.Vector3) => { e1.copy(d).normalize(); e2.copy(u).addScaledVector(e1, -u.dot(e1)); if (e2.lengthSq() < 1e-6) e2.set(e1.y, e1.z, e1.x).addScaledVector(e1, -(e1.y * e1.x + e1.z * e1.y + e1.x * e1.z)); e2.normalize(); e3.crossVectors(e1, e2); return out.setFromRotationMatrix(m.makeBasis(e1, e2, e3)); };
const leg4 = [['upper', 'fore', 'shank', 'foot'], ['thigh', 'shin', 'hock', 'pad']], WINGS = ['wingA', 'wingB', 'wingC'], FOLDS = WINGS.flatMap(j => [j + 'L', j + 'R']);
/** When each foot comes down, as a share of the stride: left and right fore, left and right hind. */
const WALK = [.25, .75, 0, .5], CANTER = [.62, .4, .2, 0];
/** One wing beat of the eagle's own clip (clipRig.ts), shoulder, elbow and wrist: how far up and how far back each part points. Its mean,
 *  then the first two waves of it. On the way up the elbow draws in and the hand sweeps back; the tips hardly droop. */
const BEAT = { up: [[.1, .719, -.123, 0, .05], [.08, .708, .207, .06, .05], [.02, .664, .261, 0, .05]], back: [[.2, .23, -.191, .063, .015], [-.3, .063, .22, .048, -.018], [.2, .165, -.162, -.048, .113]] };
const wave = ([m0, a, b, c, d]: number[], p: number) => m0 + a * cos(p) + b * sin(p) + c * cos(2 * p) + d * sin(2 * p);
/** How far its legs give under whoever it has just taken, before they are drawn out straight. */
export const gives = (s: State) => s.grab * sin(PI * clamp(s.held / .62, 0, 1) ** .8);
/** The weight of whoever it has just taken pulls it down, and it beats itself up again, a heave to every stroke. */
export const weigh = (s: State) => .14 * s.grab * sin(PI * clamp((s.held - .6) / .6, 0, 1)) - .42 * gives(s) - .13 * s.grab ** 3 * cos(s.beat * 2 * PI - .5);
/** How much of its climb a griffin has yet to make up: it crouches first and then leaps, while the battle has it rise at once. */
export const lags = (s: State) => s.gain * (1 - seg(s.up, .12, .9));
/** How far a griffin has a joint of its wings open, shoulder 0 to wrist 2: opened from the shoulder out as it springs, folded from the wrist in once it stands. */
const spread = (s: State, i: number) => max(min(seg(s.air, 0, .3), seg(s.up, .03 * i, .15 + .06 * i)), 1 - seg(s.foot, .22 - .08 * i, .74 - .1 * i));
export class MountRig {
  /** Where the ground is, in its own height. */
  floor = 0;
  readonly at: T.Vector3[]; readonly q: T.Quaternion[]; readonly scale: number[]; readonly id: Record<string, number> = {};
  protected rest: T.Vector3[]; private len: number[]; private home: T.Quaternion[]; private d: T.Vector3[]; private u: T.Vector3[]; private b: Bones; readonly type: Creature;
  readonly root = new T.Vector3(); readonly lie = new T.Quaternion();
  constructor(b: Bones, type: Creature) {
    this.b = b; this.type = type; const n = b.joints.length, v = (a: number[], i: number) => new T.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); b.joints.forEach((j, i) => { this.id[j] = i; });
    this.rest = b.joints.map((_, i) => v(b.rest, i)); const dir = b.joints.map((_, i) => v(b.tips, i).sub(this.rest[i])); this.len = dir.map(x => x.length()); this.at = this.rest.map(x => x.clone()); this.q = dir.map(() => new T.Quaternion()); this.d = dir.map(x => x.clone()); this.u = dir.map(() => new T.Vector3(0, 1, 0)); this.scale = new Array(n).fill(1);
    const upright = !!b.hang && type !== 'griffin'; // modelled standing on end, back to -z
    this.home = b.joints.map((j, i) => basis(new T.Quaternion(), dir[i], j.startsWith('wing') ? new T.Vector3(...b.hang!) : /^(upper|fore|shank|thigh|shin|hock)/.test(j) ? new T.Vector3(0, 0, 1) : /^(foot|pad)/.test(j) ? new T.Vector3(0, 1, 1) : upright && !(j === 'head' && type !== 'harpy') ? new T.Vector3(0, 0, -1) : new T.Vector3(0, 1, 0)).invert());
  }
  has(j: string) { return j in this.id; }
  /** Its bones as they are modelled, and what each hangs on. */
  get skeleton() { return { rest: this.rest, parents: this.b.parents }; }
  aim(j: string, d: V, u: V = [0, 1, 0]) { const i = this.id[j]; if (i !== undefined) { this.d[i].set(...d).normalize(); this.u[i].set(...u); } }
  /** Points two bones so that the second ends at `t`, bent towards `pole`. */
  private reach(a: string, b: string, from: V, t: V, pole: V): [V, V] {
    const l1 = this.len[this.id[a]], l2 = this.len[this.id[b]], w: V = [t[0] - from[0], t[1] - from[1], t[2] - from[2]], d = clamp(hypot(...w), abs(l1 - l2) + .01, (l1 + l2) * .998), n = one(w), k = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2], p = one([pole[0] - n[0] * k, pole[1] - n[1] * k, pole[2] - n[2] * k]);
    const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), s = Math.sqrt(1 - c * c), A: V = [n[0] * c + p[0] * s, n[1] * c + p[1] * s, n[2] * c + p[2] * s]; return [A, one([n[0] * d - A[0] * l1, n[1] * d - A[1] * l1, n[2] * d - A[2] * l1])];
  }
  /** Works out where every joint is from where the bones point. */
  solve() {
    const { parents } = this.b; for (let i = 0; i < parents.length; i++) { const p = parents[i]; if (p < 0) this.at[i].copy(this.root); else this.at[i].copy(this.rest[i]).sub(this.rest[p]).multiplyScalar(this.drawn && /^(shin|pad)/.test(this.b.joints[i]) ? 1 + this.drawn : 1).applyQuaternion(this.q[p]).add(this.at[p]); basis(this.q[i], this.d[i], this.u[i]).multiply(this.home[i]); }
    for (let i = 0; i < parents.length; i++) { this.at[i].sub(this.root).applyQuaternion(this.lie).add(this.root); this.q[i].premultiply(this.lie); }
  }
  write(bones: T.Bone[]) { for (let i = 0; i < bones.length; i++) bones[i].matrixWorld.compose(this.at[i], this.q[i], size.setScalar(this.scale[i])); if (this.shut > .001) for (const j of FOLDS) bones[this.id[j]].matrixWorld.multiply(this.closed(j)); }
  /** How far the feathers are closed: drawn together across the wing, they lie over each other. */
  shut = 0;
  private closed(j: string) { const y = e1.set(0, 1, 0).applyQuaternion(q1.copy(this.home[this.id[j]]).invert()), k = -this.shut * (j.startsWith('wingC') ? .62 : j.startsWith('wingB') ? .5 : .3); return m.set(1 + k * y.x * y.x, k * y.x * y.y, k * y.x * y.z, 0, k * y.y * y.x, 1 + k * y.y * y.y, k * y.y * y.z, 0, k * y.z * y.x, k * y.z * y.y, 1 + k * y.z * y.z, 0, 0, 0, 0, 1); }
  /** Where the rider's soles belong. */
  seat(out: T.Matrix4, y: number) {
    const i = this.id.spine; q1.copy(this.q[i]); e1.set(0, 0, 1).applyQuaternion(q1); /* keeps himself half upright on a back that rears */ q1.premultiply(q2.setFromAxisAngle(e2.set(1, 0, 0), Math.asin(clamp(e1.y, -1, 1)) * .55 + this.thrown * .1));
    return out.compose(this.at[i], q1, ONE).multiply(m.makeTranslation(-this.rest[i].x, y - this.rest[i].y, -this.rest[i].z + (this.type === 'griffin' ? .02 : .06)));
  }
  /** How much longer the legs of a harpy are while somebody hangs from them. */
  private drawn = 0;
  /** How hard the landing throws the rider forward. */
  thrown = 0;
  /** Where a joint is, before the body is laid over: legs are solved from there. */
  private from(j: string): V { const i = this.id[j], p = this.b.parents[i]; e1.copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); return [e1.x, e1.y, e1.z]; }
  private trunk() { const { parents } = this.b; for (const j of ['pelvis', 'spine', 'chest']) { const i = this.id[j]; if (i === undefined) continue; const p = parents[i]; if (p < 0) this.at[i].copy(this.root); else this.at[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); basis(this.q[i], this.d[i], this.u[i]).multiply(this.home[i]); } }

  /** Everything at one moment. `p` runs through the act that `code` names. */
  pose(s: State, code: number, p: number, time: number, seed: number, middle: number) {
    this.scale.fill(1); this.lie.identity(); const t = this.type;
    if (horse(t) || t === 'griffin') this.quadruped(s, time, seed); else this.bird(s, time, seed, middle);
    this.solve();
  }
  /** One wing, held open. Stroke up and down, then swept back, then turned about its own length, joint by joint; `pitch` is the body's. */
  private wing(k: 1 | -1, s: State, pitch: number, fold: (V | null)[] | null, w: number, limp = 0) {
    const F = FLIGHT[this.type], ph = s.beat * 2 * PI, A = s.flap * F.wide, g = A / .72 * (1 + .3 * s.grab), tuck = s.dive, cup = s.flare * (1 - .5 * s.flap), c = cos(pitch), n = sin(pitch), side = k > 0 ? 'L' : 'R', droop = limp;
    const phi = [F.lift + g * wave(BEAT.up[0], ph) + .1 * tuck, F.lift * .6 + g * wave(BEAT.up[1], ph) + .12 * tuck - .15 * cup, -.02 + g * wave(BEAT.up[2], ph) - .22 * cup + .1 * (1 - s.flap)], back = [.02 + g * wave(BEAT.back[0], ph) + .32 * tuck - .22 * cup, .1 + g * wave(BEAT.back[1], ph) + .25 * tuck - .3 * cup, .26 + g * wave(BEAT.back[2], ph) + .85 * tuck - .3 * cup], twist = .34 * A * sin(ph) - .22 * cup;
    // On the way up the elbow draws in and the hand folds back at the wrist. The first strokes are thrown forward, clear of what stands behind.
    if (this.type === 'griffin' || this.type === 'harpy') { const lift = max(0, -sin(ph)) * s.flap * (1 - .5 * s.flare), first = this.type === 'griffin' ? seg(s.up, .1, .3) * (1 - seg(s.up, .7, 1.2)) : 0; back[0] += .3 * lift - .3 * first; back[1] -= .35 * lift; back[2] += .75 * lift - .1 * first; phi[0] += .12 * lift; phi[2] -= .4 * lift; }
    if (this.brakes) { /* the last moment before it stands: both wings go up and back and then sweep forward and down together, against the air */ const w = this.brakes, u = this.sweep; [[.9, .04, .3, -.54], [.9, -.06, .1, -.62], [.6, -.16, .15, -.45]].forEach(([y0, y1, z0, z1], i) => { phi[i] = mix(phi[i], mix(y0, y1, u), w); back[i] = mix(back[i], mix(z0, z1, u), w); }); }
    if (this.type === 'batSwarm') { /* down with the whole skin spread, elbow and wrist straight; up with the elbow drawn in to the body and the hand folded back and hanging from the wrist */
      const L = max(0, -sin(ph - .25)) ** .7 * min(1, s.flap * 1.6), h = .6 + .5 * s.flap; [[.26 + h * .85 * cos(ph) + .1 * L, .1 * L + .02], [.24 + h * .8 * cos(ph - .3) - .1 * L, .1 - .62 * L], [.12 + h * .8 * cos(ph - .75) - .7 * L, .08 + 1.35 * L]].forEach(([y, z], i) => { phi[i] = y; back[i] = z + (i ? 0 : .75 * L) - .2 * cup; }); this.shut = .62 * L * w;
    }
    const all = w; WINGS.forEach((j, i) => {
      if (fold && this.type === 'griffin' && !s.dead) w = spread(s, i); else w = all;
      const f = phi[i] * (1 - droop) - droop * .5, a = back[i] + droop * .6, tw = twist * (.6 + i * .3), up3: V = [-k * sin(f), cos(f), 0], span: V = [k * cos(a) * cos(f), cos(a) * sin(f), -sin(a)], t0: V = [-k * sin(a) * cos(f), -sin(a) * sin(f), -cos(a)], trail: V = [t0[0] * cos(tw) + up3[0] * sin(tw), t0[1] * cos(tw) + up3[1] * sin(tw), t0[2] * cos(tw)];
      const lean = (v: V): V => [v[0], v[1] * c + v[2] * n, v[2] * c - v[1] * n], D = lean(span), U = lean(trail), g = fold?.[i * 2], h = fold?.[i * 2 + 1]; this.aim(j + side, g ? blend(g, D, w) : D, h ? blend(h, U, w) : U);
    });
  }
  /** How much of its last stroke before the ground it is in, and how far through. */
  private brakes = 0; private sweep = 0;
  /** Still on the ground, how far it has already gathered itself to spring, 0 to 1. */
  ready = 0;
  private quadruped(s: State, time: number, seed: number) {
    const t = this.type, H = horse(t), v = abs(s.v), run = seg(v, 1.6, 3.4), go = seg(v, .1, .7), ph = s.gait, air = s.air, dead = s.dead > 0 ? seg(s.dead, 0, .45) : 0, over = seg(s.laid || (H ? s.dead - .22 : 0), .02, .62), sway = sin(time * .9 + seed * 9), away = seed < .5 ? 1 : -1, R = this.rest[0], F = FLIGHT[t];
    const beat = F ? s.beat * 2 * PI : 0, bob = go * mix(.018 * cos(ph * 4 * PI), .055 * cos((ph - .28) * 2 * PI), run), rock = go * run * (.085 + .01 * v) * sin((ph - .12) * 2 * PI), ready = F && t === 'griffin' && !dead ? this.ready : 0, crouch = F && !dead ? max(ready, air > 0 ? 1 - seg(s.up, .06, .34) : 0) : 0, give = F && !dead ? seg(s.foot, 0, .15) * (1 - seg(s.foot, .2, .62)) * (1 - air) : 0, shake = F && !dead ? seg(s.foot, .85, 1) * (1 - seg(s.foot, 1.35, 1.75)) * (1 - air) * sin(s.foot * 24) : 0, high = F ? max(0, -this.floor) : 9, /* standing it breathes, hard when it has just come down, and shifts its weight from side to side */ idle = F && !dead ? (1 - air) * (1 - go) : 0, tired = 1 - seg(s.foot, 2, 6), breath = idle * sin(time * (4.2 + 3 * tired)) * (.6 + .6 * tired), shifts = idle * seg(s.foot, .7, 1.4) * sin(time * 1.25 + seed * 5), leap = s.rise * (F ? .62 * seg(s.up, .07, .36) : .55) * (1 - dead), /* reared up to brake, it comes down on to its forefeet, and is not suddenly level */ rears = F && !dead ? max(air, 1 - seg(s.foot, 0, .24)) : air, pitch = (1 - air) * rock * (1 - dead) + leap + rears * (1 - leap) * (F ? F.rise + clamp(s.climb * .12, -.25, .46) * (1 - s.flare) * (1 - crouch) + .62 * s.flare * seg(high, -.25, .5) + .1 * s.flap * sin(beat - .3) * seg(s.up, .5, .9) - .3 * s.dive : 0) * (1 - dead) - .1 * crouch - .13 * give - .42 * dead * (1 - over);
    const height = R.y - .035 * go - .045 * run + bob * (1 - air) + (F ? air * -.36 * s.flap * (1 - s.flare * .6) * seg(s.up, .45, .8) * cos(beat - .6) - .34 * crouch - .34 * give + .036 * breath - .03 * abs(shifts) : 0); this.brakes = F && t === 'griffin' ? seg(s.flare, .7, .92) * seg(rears, 0, .6) * (1 - seg(high, .8, 1.3)) : 0; this.sweep = 1 - seg(high, .26, .86); this.thrown = give; this.root.set(.1 * shifts, mix(height, H ? .36 : .4, over) - .1 * dead * (1 - over), R.z);
    const line = (a: number, w = 0): V => [sin(w), sin(a), cos(a) * cos(w)], bend = clamp(s.turn * .1, -.22, .22) * (1 - air) * (1 - dead), topline = (a: number): V => [0, cos(a), -sin(a)];
    /* on the wing its back gives with every stroke: the shoulders are pulled up and the hips come after */ const whip = F ? air * s.flap * (1 - s.flare) * .24 * sin(beat - .5) * seg(s.up, .3, .7) * (1 - dead) : 0;
    this.aim('pelvis', line(pitch + whip + run * go * .05 * sin((ph + .1) * 2 * PI), -bend), topline(pitch)); this.aim('spine', line(pitch + .3 * whip, 0), topline(pitch)); this.aim('chest', line(pitch - .5 * whip - .03 * run * go + .05 * breath, bend), topline(pitch));
    if (dead) { q1.setFromAxisAngle(e1.set(0, 0, 1), away * over * 1.5); this.lie.copy(q1); } else this.lie.setFromAxisAngle(e1.set(0, 0, 1), air * s.bank - (1 - air) * clamp(s.turn * v * .012, -.16, .16) + .12 * shake + .05 * shifts);
    this.trunk();
    const nod = go * mix(.05 * sin(ph * 4 * PI), .13 * sin((ph + .02) * 2 * PI), run), look = clamp(s.turn * .16, -.4, .4) + (F ? .3 : .12) * sway * (1 - go) * (1 - air) - .3 * shake;
    if (H) {
      const a = mix(mix(.92, .62, run) - nod + .02 * sway, .05, over), h = mix(mix(-1.02, -.72, run) - nod * .6, -.35, over); this.aim('neck1', line(a, bend + look * .4), topline(a)); this.aim('neck2', line(a - .1 - .12 * run, bend + look * .8), topline(a - .1)); this.aim('head', line(h, bend + look), topline(h));
      const w = .12 * sin(time * 1.3 + seed * 7) + .1 * sin(ph * 2 * PI), l = mix(-.55, -.02, run * go); this.aim('tail1', [w * .5, l + .1 * run * sin(ph * 2 * PI), -1], [0, 1, 0]); this.aim('tail2', [w, mix(-3.2, -.75, run * go) + .2 * run * sin(ph * 2 * PI - 1), -1], [0, 1, .3]);
    } else {
      const f = air * (1 - .55 * s.flare), a1 = mix(mix(1.15, .85, run) - nod - .05 * breath - .12 * abs(shake), .32, f), a2 = mix(1.05 - .2 * run - nod, .22, f), h = mix(.02 + .04 * sway, -.12 - .25 * s.flare, air); this.aim('neck1', line(mix(a1, .1, over), look * .4), topline(a1)); this.aim('neck2', line(mix(a2, 0, over), look * .8), topline(a2)); this.aim('head', line(mix(h, -.15, over), look), topline(h));
      const w = .28 * sin(time * 1.5 + seed * 7), st = .16 * sin(time * 2.6 + seed); /* on the wing it streams out behind, down when it climbs, and swings after the body in one slow wave, the end last; its tuft is modelled curled up */ const wind = -clamp(s.climb / max(abs(v), 2.5), -.5, .75) * .42; [[-.55, 0], [-.95, -.04], [.35, -.24]].forEach(([g, fly], i) => { const late = beat - 1.1 - i * 1.2, y = mix(g + .4 * run, fly + wind + .15 * (i + 1) * s.flap * sin(late), air); this.aim('tail' + (i + 1), [mix(w * (i + 1) * .5, st * (i + 1) * .8 - s.bank * .3, air), y, -1], [0, 1, 0]); });
    }
    // Feet: planted while the body passes over them, then lifted through.
    const L = strideOf(t, v), duty = mix(.64, .36, run), kick = (1 - go) * seg(sin(time * .23 + seed * 31), .93, .99);
    for (let i = 0; i < 4; i++) {
      const front = i < 2, k = i % 2 ? -1 : 1, side = k > 0 ? 'L' : 'R', [a, b, c, f] = leg4[front ? 0 : 1].map(n => n + side), hip = this.from(a), u = ((ph + 1 - mix(WALK[i], CANTER[i], run)) % 1 + 1) % 1, air1 = u > duty ? (u - duty) / (1 - duty) : 0, half = L * duty / 2 * go * Math.sign(s.v || 1), lf = this.len[this.id[f]], lc = this.len[this.id[c]];
      const z0 = (front ? .52 : -.52) * (H ? 1 : .92) + (front ? R.z + .62 : R.z + .52) + (front ? .02 : 0), stand = z0 + (1 - go) * (i === 1 ? .07 : i === 2 ? -.07 : 0), e = air1 * air1 * (3 - 2 * air1), /* its forefeet slide on a little under the weight as they come down */ slide = F && front && !dead ? .2 * (1 - seg(s.foot, 0, .2 + .05 * k)) * (1 - air) : 0, z = stand - slide + (air1 ? mix(-half, half, e) : mix(half, -half, u / duty)), lift = go * sin(PI * air1) * mix(.12, .27, run) * (H ? 1 : .8) + (i === 1 ? kick * .1 : 0), flex = sin(PI * min(1, air1 * 1.25)) * go;
      const x = hip[0] * (H ? .86 : 1.15) + 0, foot: V = blend([0, -.82, .57], front ? [0, -.7, -.7] : [0, -.6, -.8], flex * mix(.5, .85, run)), over1 = clamp((z - hip[2]) / hip[1], -.6, .6), shank: V = one(front ? [0, -1, over1 * .9 - flex * mix(.7, 1.5, run)] : [0, -1, over1 * .7 + (H ? .04 : .12) - flex * mix(.35, .8, run)]), fl = one(foot);
      // A griffin's hind feet stand until they have pushed it off, and are the first to stand again.
      const above = F ? high : 0, stands = !F || dead ? 0 : front ? max(1 - seg(s.up, .17, .38), s.flare * (1 - seg(above, .12, .7))) : max(1 - seg(s.up, .32, .6), s.flare * (1 - seg(above, .28, .5)));
      const end: V = [x, max(.03, .03 + lift) - above * stands, z], F1: V = [end[0] - fl[0] * lf, end[1] - fl[1] * lf, end[2] - fl[2] * lf], K: V = [F1[0] - shank[0] * lc, F1[1] - shank[1] * lc, F1[2] - shank[2] * lc], [A, B] = this.reach(a, b, hip, K, front ? [0, 0, -1] : [0, 0, 1]);
      // off the ground: forelegs folded and hind legs trailing, all reaching for the ground to land; dead: loose
      const reach = F && t === 'griffin' ? seg(s.flare, .62, .96) : s.flare, push = s.rise * (front ? 0 : 1), /* it draws its hind legs up as the wings rise, and stretches them out behind as they beat down; the leap leaves them stretched */ kicks = F ? .65 + .35 * mix(sin(beat - .9 - .25 * k) * s.flap, 1, s.rise) : 0, fly: V[] = front ? [blend([k * .12, -.62, .72], [k * .1, -.45, .9], reach), blend([0, -.35, -.92], [0, -.8, .6], reach), blend([0, .12, -1], [0, -.95, .3], reach), blend([0, -.5, -.85], [0, -.35, .95], reach)]
        : [blend(blend([k * .2, -.66, -.56], [k * .16, -.42, -.88], kicks), [k * .18, -.8, .55], reach), blend(blend([0, -.4, -.9], [0, -.26, -.97], kicks), [0, -.7, -.72], reach), blend(blend([0, -.55, -.8], [0, -.1, -1], kicks), [0, -1, .1], reach), blend([0, -.35, -.95], [0, -.35, .95], reach)];
      const loose: V[] = front ? [[0, -.75, .62], [0, -.92, -.1 - .2 * k], [0, -.8, -.5], [0, -.6, -.75]] : [[0, -.8, .5 - .15 * k], [0, -.72, -.7], [0, -.95, .12], [0, -.7, -.5]], buckle: V[] = front ? [[0, -.55, .83], [0, -.45, -.9], [0, -.1, -1], [0, -.2, -1]] : [A, B, shank, foot], w = clamp(air * (F ? 1 - stands : 1 - .5 * push), 0, 1);
      [A, B, shank, foot].forEach((g, j) => { let d = blend(g, one(fly[j]), w); if (dead) d = blend(blend(d, one(buckle[j]), dead), one(loose[j]), over); this.aim([a, b, c, f][j], d, j === 3 ? [0, 1, 1] : [0, 0, 1]); });
    }
    const open = t === 'griffin' ? spread(s, 1) : 1; if (F) this.shut = dead ? .6 * over : 1 - open;
    if (F) for (const k of [1, -1] as const) {
      const br = .02 * sin(time * 1.7) + .03 * breath + .3 * shake * shake, rest: V[] = [[k * (.16 + br), .12 + br, -.9], [-k * .1, -1, -.15], [k * .02, -.12, .9], [-k * .12, -1, -.2], [-k * .15, -.1 + br, -1], [-k * .16, -1, -.1]], /* lying on one side: the upper wing slides down over the back, the other is spread flat under it */ spill: V[] = k === away ? [[k * .3, .75, -.6], [-k * .1, -.5, -1], [-k * .4, .85, .1], [0, -.2, -1], [-k * .3, .55, -.8], [0, -.7, -.6]] : [[k * .15, .8, -.3], [0, -.3, -1], [0, .9, .4], [0, -.4, -1], [0, .75, -.7], [0, -.7, -.7]];
      this.wing(k, s, pitch, dead ? rest.map((d, i) => blend(d, spill[i], over)) : rest, dead ? air * (1 - over) : open, dead * (k === away ? 1 : .3));
    }
  }
  private bird(s: State, time: number, seed: number, middle: number) {
    const t = this.type, F = FLIGHT[t], bat = t === 'batSwarm', harpy = t === 'harpy', ph = s.beat * 2 * PI, dead = s.dead > 0 ? seg(s.dead, 0, .25) : 0, over = seg(s.laid, 0, .4), away = seed < .5 ? 1 : -1, fast = seg(abs(s.v), 1, 5);
    this.shut = 0; const reel = s.reel ?? 0, spin = s.lost * 13 + seed * 9, pitch = reel * (.5 + .75 * sin(s.lost * 6.5 - .6)) + (1 - reel) * mix(mix(bat && s.nose !== undefined ? s.nose : F.rise + clamp(s.climb * .1, -.35, .35) + (1 - fast) * (bat ? .35 : .3) + s.flare * (harpy ? .5 : .75) + s.grab * .35 - s.dive * (harpy ? .75 : .62), .42 + clamp(s.climb * .1, -.2, .2), harpy ? s.grab : 0) * (1 - dead) - .05 * s.flap * sin(ph) * (1 - dead) - dead * .5, harpy ? .04 : -.05, over), D: V = [0, sin(pitch), cos(pitch)], U: V = [0, cos(pitch), -sin(pitch)];
    const back = hypot(this.rest[this.id.chest].x - this.rest[0].x, this.rest[this.id.chest].y - this.rest[0].y, this.rest[this.id.chest].z - this.rest[0].z), heave = -.09 * s.flap * cos(ph - .5) * (bat ? .7 : 1 + s.grab) * (1 - dead) + weigh(s);
    this.root.set(0, mix(middle - D[1] * back * .8 + heave, bat ? .05 : harpy ? .17 : .2, over), -D[2] * back * .8); this.aim('pelvis', blend(D, [0, D[1] - .12, D[2]], 1), U); this.aim('chest', D, U);
    const look = clamp(s.turn * .12, -.45, .45);
    if (harpy) { this.aim('neck1', [look * .3, mix(.75, .1, over), .65], [0, .5, -1]); this.aim('head', [look * .4 * (1 - over), mix(mix(.95, .75, s.dive), .05, over), mix(.32, .7, s.dive)], [0, .35, -1]); }
    else { this.aim('neck1', [look * .4, mix(mix(D[1], .1, .6), -.05, over), 1], [0, 1, -.1]); this.aim('head', [look, bat ? .1 : -.1 - .35 * s.flare - .3 * s.grab, 1], [0, 1, 0]); }
    if (this.has('tail1')) { const fan = max(s.flare, .55 * min(1, abs(s.bank) * 1.6), .5 * s.grab), i = this.id.tail1; this.aim('tail1', [-s.bank * .22, -D[1] - .5 * s.flare - .12 * (1 - s.dive), -D[2]], [sin(s.bank * .35), cos(pitch), .2]); this.scale[i] = 1 + .22 * fan; }
    this.lie.setFromAxisAngle(e1.set(0, 0, 1), mix(s.bank * (bat ? 1.25 : 1) + dead * away * min(2.4, s.dead * (bat ? 7 : 3.4)), away * .16, over));
    this.drawn = harpy ? .15 * s.grab * (1 - dead) : 0; const sinks = harpy ? .75 * gives(s) * (1 - dead) : 0; const beat = s.flap * .1 * sin(ph - 1);
    for (const k of [1, -1] as const) {
      const S = k > 0 ? 'L' : 'R', tuck: V[] = [[k * .16, -.5, -.55 + beat], [0, -.25, -1], [0, -.05 + beat, -1]], out: V[] = [[k * .2, -.62, .72], [0, -.72, .7], [0, -.45, .9]], hang: V[] = [[k * .1, -.95, .22], [0, -1, .02], [0, -.9, .42]], loose: V[] = [[k * .5, -.1, -.8], [k * .3, -.12, -1], [k * .2, 0, -1]], r = max(s.flare, seg(s.dive, .3, 1) * .55);
      (bat ? ['pad'] : ['thigh', 'shin', 'pad']).forEach((j, i) => { const n = bat ? 2 : i; let d = blend(blend(one(tuck[n]), one(out[n]), r), one(hang[n]), s.grab); if (reel) d = blend(d, one([[k * .35, -.7, .75 * sin(spin + k)], [0, -.75, -.6 + .5 * sin(spin + k - 1)], [0, -.5, .7]][n] as V), reel); if (sinks) d = blend(d, one([[k * .3, -.45, .85], [k * .1, -.75, -.66], [0, -.9, .42]][n] as V), sinks); if (dead) d = blend(d, one(loose[n]), max(over, dead * .6)); this.aim(j + S, d, n === 2 ? [0, 1, 1] : [0, .5, 1]); });
      const flail = sin(spin * (k > 0 ? 1 : .83) + (k > 0 ? 0 : 2)), thrash: V[] = [[k * .75, .45 * flail, -.35], [0, -.2, -1], [k * (.35 + .45 * flail), .55 - .5 * flail, -.75], [0, -.3, -1], [k * .25, -.35 - .5 * flail, -.85], [0, -.3, -1]], spill: V[] = k === away ? [[k * .7, .3, -.62], [0, -.2, -1], [k * .35, .12, -.9], [-k * .4, -.3, -.7], [k * .1, -.25, -1], [-k * .6, -.3, -.4]] : [[k * .95, .06, .1], [0, -.05, -1], [k * .9, .12, .3], [0, -.05, -1], [k * .85, -.3, -.4], [0, -.05, -1]];
      this.wing(k, s, pitch, over || dead ? spill : reel ? thrash : null, reel && !dead && !over ? 1 - reel : (dead && k === away ? 1 - .85 * dead : 1) * (1 - over), dead * (k === away ? .5 : 0));
      if (dead && over < 1 && k !== away) { const i = this.id['wingC' + S], { d: { [i]: d }, u: { [i]: u } } = this; this.aim('wingC' + S, blend(one([k * .5, .9, -.3]), [d.x, d.y, d.z], over), blend([0, -.2, -1], [u.x, u.y, u.z], over)); } // the good one streams up as it falls, and comes down as it lands
    }
  }
}
