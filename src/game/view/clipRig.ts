// Moves a creature that came with clips of its own: the giant eagle, the horses and the wyvern. Their clips are mixed by what the recording says they are doing, so a jump
// in the replay shows the same as playing up to there. scripts/pack-clips.mjs writes them, and mountRig.ts moves the flyers that have none.
import * as T from 'three';
import { ANIM } from '../../sim/tune.ts';
import type { State } from './mountRig.ts';
import { bereft } from './unhorsed.ts';

type Packed = { frames: number; seconds: number; loop: boolean; /** height of the hips */ rise?: number[]; /** a horse: how far the middle of the body has moved, and the two shoulders and two hips on it */ move?: number[]; /** where neck2 and head sit on their parents */ neck: number[]; /** four 16-bit parts for each joint of each frame */ turn: string };
type Name = 'Flap' | 'FlapSlow' | 'Carry' | 'Soar' | 'Dive' | 'Grab' | 'Land' | 'Idle' | 'Walk' | 'Trot' | 'Canter' | 'Gallop' | 'Horse_Falls' | 'Glide' | 'Hover' | 'Strike' | 'Stand' | 'Threat' | 'TakeOff';
export type Clipped = { joints: string[]; parents: number[]; rest: number[]; clips: Record<Name, Packed> };
type Clip = Omit<Packed, 'turn' | 'rise' | 'move'> & { rise: number[]; move: number[]; turn: Int16Array };

const { max, min } = Math, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const size = new T.Vector3(1, 1, 1), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1), q = new T.Quaternion(), tip = new T.Quaternion(), mid = new T.Vector3(), back = new T.Matrix4();
const unpack = (s: string) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Int16Array(a.buffer); };

/** Plays an animal's own clips: what they have in common. */
abstract class Clips {
  readonly at: T.Vector3[]; readonly q: T.Quaternion[]; protected rest: T.Vector3[]; protected parents: number[]; protected id: Record<string, number> = {}; protected clips = {} as Record<Name, Clip>; protected rise = 0; protected total = 0; protected neck = [0, 0, 0, 0, 0, 0]; protected move = new Float64Array(15);
  constructor(b: Clipped) {
    this.parents = b.parents; b.joints.forEach((j, i) => { this.id[j] = i; }); this.rest = b.joints.map((_, i) => new T.Vector3(b.rest[i * 3], b.rest[i * 3 + 1], b.rest[i * 3 + 2])); this.at = this.rest.map(v => v.clone()); this.q = b.joints.map(() => new T.Quaternion());
    for (const [k, c] of Object.entries(b.clips)) { const rise = c.rise ?? Array(c.frames).fill(0), mean = rise.reduce((a, x) => a + x, 0) / c.frames; this.clips[k as Name] = { ...c, rise: rise.map(x => c.loop ? x - mean : 0), move: c.move ?? [], turn: unpack(c.turn) }; }
  }
  /** Adds one clip at `u`, 0 to 1 along it. */
  protected add(name: Name, u: number, w: number) {
    if (w < .002) return; const c = this.clips[name], n = this.q.length, f = c.loop ? ((u % 1) + 1) % 1 * c.frames : clamp(u, 0, 1) * (c.frames - 1), a = Math.floor(f) % c.frames, b = c.loop ? (a + 1) % c.frames : min(a + 1, c.frames - 1), t = f - Math.floor(f);
    for (const [g, k] of [[a, (1 - t) * w], [b, t * w]] as const) { this.rise += c.rise[g] * k; for (let i = 0, m = c.move.length / c.frames; i < m; i++) this.move[i] += c.move[g * m + i] * k; for (let i = 0; i < n; i++) { const o = (g * n + i) * 4, r = this.q[i], x = c.turn[o] / 32767, y = c.turn[o + 1] / 32767, z = c.turn[o + 2] / 32767, v = c.turn[o + 3] / 32767, s = r.x * x + r.y * y + r.z * z + r.w * v < 0 ? -k : k; r.set(r.x + x * s, r.y + y * s, r.z + z * s, r.w + v * s); } } c.neck.forEach((x, i) => { this.neck[i] += x * w; }); this.total += w;
  }
  protected turn(j: string, axis: T.Vector3, a: number) { this.q[this.id[j]].premultiply(q.setFromAxisAngle(axis, a)); }
  /** The same for a joint and all that hangs on it. */
  protected swing(j: string, axis: T.Vector3, a: number) { this.sway(j, q.setFromAxisAngle(axis, a)); }
  protected sway(j: string, by: T.Quaternion) { const from = this.id[j], on = this.parents.map(() => false); for (let i = from; i < on.length; i++) if (i === from || on[this.parents[i]]) { on[i] = true; this.q[i].premultiply(by); } }
  protected clear() { for (const r of this.q) r.set(0, 0, 0, 0); this.rise = this.total = 0; this.neck.fill(0); this.move.fill(0); }
  abstract pose(s: State, code: number, p: number, time: number, seed: number, middle: number): void;
  write(bones: T.Bone[]) { for (let i = 0; i < bones.length; i++) bones[i].matrixWorld.compose(this.at[i], this.q[i], size); }
}
/** The giant eagle. */
export class ClipRig extends Clips {
  pose(s: State, _code: number, _p: number, time: number, seed: number, middle: number) {
    this.clear(); const dead = s.dead > 0 ? seg(s.dead, 0, .25) : 0, over = seg(s.laid, 0, .4), away = seed < .5 ? 1 : -1, live = 1 - dead;
    // The clip's wings are highest as it starts, and so is the count of beats kept with the recording.
    const beat = s.beat, brake = max(s.flare, s.grab * .15) * live, dive = s.dive * live * (1 - brake), grab = s.grab * live * (1 - brake), fly = live * (1 - brake) * max(0, 1 - s.dive - s.grab), work = seg(s.flap, .2, .75);
    // Four beats to the full flap and to the carrying one, three to the slow one, no two alike.
    const hard = seg(s.flap, .6, .9); this.add('Flap', beat / 4, fly * work * hard); this.add('FlapSlow', beat / 3, fly * work * (1 - hard)); this.add('Soar', time / this.clips.Soar.seconds + seed, fly * (1 - work)); this.add('Dive', time / this.clips.Dive.seconds, dive); this.add('Carry', beat / 4, grab);
    // It brakes with its claws held out in front, beating: the last two beats before the grab, each running over into the other for as long as it hangs there.
    const one = beat - Math.floor(beat); this.add('Grab', (2.85 + 1.35 * one) / 6, brake * (1 - one)); this.add('Grab', (1.5 + 1.35 * one) / 6, brake * one);
    this.add('Flap', .01, dead * (1 - over)); this.add('Soar', 0, dead * over);
    for (const r of this.q) r.normalize(); this.rise /= this.total || 1; const long = [this.id.neck2, this.id.head];
    const look = clamp(s.turn * .12, -.5, .5) * live; this.turn('neck1', Y, look * .3); this.turn('neck2', Y, look * .6); this.turn('head', Y, look);
    if (dead) for (const [k, side] of [[1, 'L'], [-1, 'R']] as const) { const limp = k === away ? dead : dead * .35; this.swing('humerus_' + side, Z, -k * over * .42); this.swing('forearm_' + side, Z, -k * limp * mix(.6, .12, over)); this.swing('hand_' + side, Z, -k * mix(limp * .7, .2, over)); this.swing('forearm_' + side, Y, k * limp * .45); }
    if (over) for (const j of ['neck1', 'neck2', 'head']) this.turn(j, X, over * .35);
    // Joints from their parents out, then the whole bird moved so that its middle is where the body was.
    for (let i = 0; i < this.at.length; i++) { const p = this.parents[i]; if (p < 0) this.at[i].copy(this.rest[i]); else (long.includes(i) ? this.at[i].fromArray(this.neck, long.indexOf(i) * 3).divideScalar(this.total) : this.at[i].copy(this.rest[i]).sub(this.rest[p])).applyQuaternion(this.q[p]).add(this.at[p]); }
    mid.copy(this.at[this.id.hips]).lerp(this.at[this.id.chest], .6); tip.setFromAxisAngle(Z, mix(s.bank + dead * away * min(2.4, s.dead * 3.4), away * .1, over)).multiply(q.setFromAxisAngle(X, -clamp(s.climb * .07, -.3, .3) * live * (1 - s.dive) + dead * .5 * (1 - over)));
    const y = mix(middle + this.rise, .17, over); for (let i = 0; i < this.at.length; i++) { this.at[i].sub(mid).applyQuaternion(tip); this.at[i].y += y; this.q[i].premultiply(tip); }
  }
}
/** Metres to a stride in each gait, measured from the hooves on the ground, and the share of the stride at which the left forehoof lands. */
const GAITS = [['Walk', 1.82, .2, 1.5], ['Trot', 2.62, .46, 2.12], ['Canter', 3.65, .45, 3.2], ['Gallop', 5.4, .5, 4.4]] as const;
/** How much of each gait there is at a speed. A horse changes gait quickly: the mixtures between are short. */
const shares = (v: number) => { const t = seg(v, .95, 1.25), c = seg(v, 2, 2.35), g = seg(v, 4.2, 4.8); return [1 - t, t * (1 - c), c * (1 - g), g]; };
/** The raiders' bay is smaller, and takes shorter steps. */
export const horseStride = (v: number, bay = false) => shares(v).reduce((a, w, i) => a + w * GAITS[i][bay ? 3 : 1], 0);
/** Strides a second. A horse that turns on the spot steps round, and does not go round like a figure on a plate. */
export const paces = (v: number, turn: number, bay: boolean) => Math.abs(v) / horseStride(Math.abs(v), bay) + min(1.5, Math.abs(turn) * .8) * (1 - seg(Math.abs(v), .3, 1.2));
const LEGS = ['shoulder_FL', 'shoulder_FR', 'hip_HL', 'hip_HR'];
/** The warhorse and the bay horse, each on its own clips. */
export class HorseRig extends Clips {
  private hub: number; private slide: number[]; private hoof: number[]; private low: number; /** how far behind or before the middle the saddle lies */ private own: number;
  constructor(b: Clipped) { super(b); this.hub = this.id.body; this.slide = LEGS.map(j => this.id[j]); this.hoof = ['fetlock_FL', 'fetlock_FR', 'fetlock_HL', 'fetlock_HR'].map(j => this.id[j]); this.low = min(...this.hoof.map(i => this.rest[i].y)); this.own = this.rest[this.hub].y > 1.25 ? .06 : -.07; }
  /** Where the clip has the hooves, before they are held to the ground, and how far each is to be from there: to the left and forward. */
  readonly bare = LEGS.map(() => new T.Vector3()); readonly reach = new Float32Array(8);
  /** Which hooves are on the ground as the clip has them, one bit each. */
  planted = 0;
  /** Every joint from its parent out. */
  private place(live: number) {
    const hub = this.hub; mid.copy(this.rest[hub]).x += this.move[0]; mid.y += this.move[1]; mid.z += this.move[2] * live;
    for (let i = 0; i < this.at.length; i++) { const p = this.parents[i], k = this.slide.indexOf(i); if (p < 0) this.at[i].copy(this.rest[i]).sub(this.rest[hub]).applyQuaternion(this.q[hub]).add(mid); else { this.at[i].copy(this.rest[i]).sub(this.rest[p]); if (k >= 0) { this.at[i].x += this.move[3 + k * 3]; this.at[i].y += this.move[4 + k * 3]; this.at[i].z += this.move[5 + k * 3]; } this.at[i].applyQuaternion(this.q[p]).add(this.at[p]); } }
  }
  /** Each leg reaches from the shoulder or the hip for the place its hoof is on. */
  private hold() {
    this.planted = 0; let any = false; this.hoof.forEach((i, n) => { this.bare[n].copy(this.at[i]); if (this.at[i].y < this.low + .035) this.planted |= 1 << n; const dx = this.reach[n * 2], dz = this.reach[n * 2 + 1]; if (!dx && !dz) return; any = true;
      const from = mid.copy(this.at[i]).sub(this.at[this.slide[n]]), to = from.clone(); to.x += dx; to.z += dz; const far = to.length(), long = from.length(); to.divideScalar(far); this.sway(LEGS[n], q.setFromUnitVectors(from.divideScalar(long), to));
      // the shoulder gives the little that the leg is too long or too short for it, or the whole horse would be lifted by that hoof
      const at = 3 + n * 3; to.multiplyScalar(clamp(far - long, -.12, .12)).applyQuaternion(q.copy(this.q[this.parents[this.slide[n]]]).invert()); this.move[at] += to.x; this.move[at + 1] += to.y; this.move[at + 2] += to.z; });
    return any;
  }
  /** How far it has stepped to its own left away from the rider who came off, metres. */
  aside = 0;
  /** How far the back tips forward. */
  nose = 0;
  pose(s: State, _code: number, _p: number, time: number, seed: number) {
    this.clear(); const v = Math.abs(s.v), dead = seg(s.dead, 0, .18), live = 1 - dead, run = max(seg(v, .08, .5), .7 * seg(Math.abs(s.turn), .25, .9)) * live, w = shares(v);
    // It loses its rider: the head flies up, the forehand comes off the ground a little, and it steps away from him. The steps are its own walk, on the spot.
    const lost = bereft.t < 0 ? 9 : bereft.t, off = bereft.left ? -1 : 1, fright = live * seg(lost, 0, .16) * (1 - seg(lost, .45, 1.5)), stand = live * (1 - run), shies = stand * (seg(lost, .12, .3) * (1 - seg(lost, .95, 1.2)) + seg(lost, 2.4, 2.7) * (1 - seg(lost, 3.7, 4))), go = max(run, shies); this.aside = stand * off * .5 * seg(lost, .15, 1.1) * (1 - seg(lost, 2.4, 3.9));
    this.add('Idle', time / this.clips.Idle.seconds + seed, live - go); w.forEach((w, i) => this.add(GAITS[i][0], s.gait + (shies > run ? lost * 1.2 : 0) + GAITS[i][2], w * go)); this.add('Horse_Falls', s.dead / this.clips.Horse_Falls.seconds + .06, dead);
    for (const r of this.q) r.normalize(); const bend = clamp(s.turn * .16, -.32, .32) * live, look = clamp(s.turn * .2, -.45, .45) * live, pull = live * run * seg(-s.rush, .1, .8), push = live * run * seg(s.rush, .1, .8); this.swing('neck1', Y, bend + look * .4); this.swing('neck2', Y, look * .4); this.turn('head', Y, look * .2);
    if (fright) { this.swing('neck1', X, -.62 * fright - .1 * fright * Math.sin(lost * 13)); this.swing('neck1', Y, off * .22 * fright); this.turn('head', X, .3 * fright); }
    const hub = this.hub, lean = tip.setFromAxisAngle(Z, -clamp(s.turn * s.v * .05, -.3, .3) * live - off * .09 * fright * stand);
    if (fright * stand > .01) { this.q[hub].premultiply(q.setFromAxisAngle(X, -.13 * fright * stand)); }
    // Pulling up it sits down on its haunches with its head up, gathering speed it stretches out.
    if (pull + push > .01) { this.q[hub].premultiply(q.setFromAxisAngle(X, .05 * push - .1 * pull)); this.swing('neck1', X, .14 * push - .3 * pull); this.turn('head', X, .16 * pull); }
    this.place(live); if (this.hold()) this.place(live);
    this.nose = 2 * Math.atan2(this.q[hub].x, this.q[hub].w);
    // No hoof under the ground, whatever the length of the leg.
    let sunk = 0; if (live > .5) for (const i of this.hoof) sunk = max(sunk, this.low - .02 - this.at[i].y); for (let i = 0; i < this.at.length; i++) { this.at[i].y += sunk; this.at[i].applyQuaternion(lean); this.q[i].premultiply(tip); }
  }
  /** Where the rider's soles belong, `y` above the ground when it stands. */
  seat(out: T.Matrix4, y: number) { const i = this.hub, r = this.rest[i]; return out.compose(this.at[i], this.q[i], size).multiply(back.makeTranslation(-r.x, y - r.y, this.own)); }
}
/** The wyvern: in the air on its own beats, and on the ground from its own landing, stance and threat. */
export class WyvernRig extends Clips {
  private place() { for (let i = 0; i < this.at.length; i++) { const p = this.parents[i]; if (p < 0) this.at[i].copy(mid); else this.at[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); } }
  /** Moves a foot by `dy` and `dz`, as far as the leg reaches, and leaves it pointing as it did. */
  private foot(side: string, dy: number, dz: number) {
    const [i, j, k] = ['thigh', 'shin', 'foot'].map(n => this.id[n + side]), A = this.at[i], B = this.at[j], C = this.at[k], to = C.clone().sub(A); to.y += dy; to.z += dz; const a = A.distanceTo(B), b = B.distanceTo(C), d = clamp(to.length(), Math.abs(a - b) + .02, (a + b) * .995);
    const up = A.clone().sub(B).normalize(), low = C.clone().sub(B).normalize(), axis = up.clone().cross(low).normalize(), was = Math.acos(clamp(up.dot(low), -1, 1)), want = Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)), keep = this.q[k].clone();
    this.swing('shin' + side, axis, want - was); const end = C.clone().sub(B).applyAxisAngle(axis, want - was).add(B).sub(A).normalize(); this.sway('thigh' + side, q.setFromUnitVectors(end, to.normalize())); this.sway('foot' + side, keep.multiply(this.q[k].clone().invert()));
  }
  pose(s: State, code: number, p: number, time: number, seed: number, middle: number) {
    this.clear(); const dead = s.dead > 0 ? seg(s.dead, 0, .3) : 0, over = seg(s.laid, 0, .5), away = seed < .5 ? 1 : -1, live = 1 - dead, air = s.air * live, foot = (1 - s.air) * live, { Stand, Glide, Dive, Land, TakeOff } = this.clips;
    // In the air. A steep way down is a dive; it leaves the ground with its own first beats, claws forward again as it comes to land.
    const off = air * (1 - s.flare) * (1 - seg(s.up, 1.7, 2.4)), rest = air - off, brake = rest * s.flare, dive = rest * (1 - s.flare) * .8 * seg(-s.climb, 1.4, 3), fly = rest - brake - dive, work = seg(s.flap, .15, .7);
    this.add('TakeOff', .22 + s.up / TakeOff.seconds, off); this.add('Flap', s.beat, fly * work); this.add('Glide', time / Glide.seconds + seed, fly * (1 - work)); this.add('Dive', time / Dive.seconds, dive); this.add('Hover', s.beat, brake * .65); this.add('Strike', .35, brake * .35);
    // On the ground. It rears and comes down on them: its threat, played back from its height. The wing blow is the same threat, thrown open.
    const bite = code === ANIM.strike ? seg(p, 0, .12) * (1 - seg(p, .8, 1)) : 0, blow = code === ANIM.sweep ? seg(p, 0, .12) * (1 - seg(p, .85, 1)) : 0, act = max(bite, blow) * foot, down = (foot - act) * (1 - seg(s.foot, 1.7, 2.1));
    this.add('Threat', bite ? p < .36 ? .3 + .12 * seg(p, 0, .3) : mix(.42, .27, seg(p, .36, .55)) : p < .34 ? .18 * seg(p, 0, .3) : mix(.18, .42, seg(p, .34, .55)) + .3 * seg(p, .62, 1), act); this.add('Land', .47 + s.foot / Land.seconds, down); this.add('Stand', time / Stand.seconds + seed, foot - act - down); this.add('Glide', .1, dead);
    for (const r of this.q) r.normalize(); const go = seg(Math.abs(s.v), .06, .5) * foot, hit = bite * seg(p, .42, .55) * (1 - seg(p, .62, .85)) * foot, look = clamp(s.turn * .15, -.5, .5) * live; this.swing('neck1', Y, look * .4); this.swing('neck2', Y, look * .6); this.swing('neck1', X, hit * .5 + over * .12); this.turn('head', X, hit * .1);
    for (let i = 4; i < 14; i++) this.swing('tail' + i, Y, away * (foot + dead * .5) * .17 - clamp(s.turn, -2, 2) * .02 * live); // it lies round behind the feet, out of the way of walls
    if (dead) for (const [k, side] of [[1, 'L'], [-1, 'R']] as const) { this.swing('thigh' + side, X, dead * .5); const limp = k === away ? dead : dead * .4; this.swing('arm' + side, Z, k * limp * .5 * (1 - over)); this.swing('fore' + side, Z, -k * over * .12); this.swing('fore' + side, Y, k * limp * .4); }
    mid.copy(this.rest[this.id.hips]); mid.x = 0; mid.y += this.move[1]; mid.z += this.move[2]; mid.y = mix(mix(mid.y - go * .07, middle + clamp(mid.y, -.15, .25), s.air), .24, over); this.place();
    if (hit > .01) { mid.z += hit * .38; mid.y -= hit * .06; this.place(); for (const side of ['L', 'R']) this.foot(side, hit * .06, hit * -.38); this.place(); } // it lunges over feet that stay put
    if (go > .01) { const half = wyvernStride(Math.abs(s.v)) * .31 * go; for (const [side, off] of [['L', 0], ['R', .5]] as const) { const u = ((s.gait + off) % 1 + 1) % 1, a = seg(u, .62, 1); this.foot(side, go * .07 + go * .17 * Math.sin(Math.PI * clamp((u - .62) / .38, 0, 1)), u < .62 ? mix(half, -half, u / .62) : mix(-half, half, a)); } this.place(); }
    tip.setFromAxisAngle(Z, mix(s.bank * live + dead * away * min(1.2, s.dead * 1.8) * s.air, away * .08, over)).multiply(q.setFromAxisAngle(X, dead * .4 * s.air * (1 - over) - clamp(s.climb * .06, -.25, .25) * air * (1 - s.flare)));
    for (let i = 0; i < this.at.length; i++) { this.at[i].sub(mid).applyQuaternion(tip).add(mid); this.q[i].premultiply(tip); }
  }
}
export const wyvernStride = (v: number) => .95 + .2 * v;
