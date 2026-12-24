// Moves a creature that came with clips of its own: the giant eagle, the horses and the wyvern. Their clips are mixed by what the recording says they are doing, so a jump
// in the replay shows the same as playing up to there. scripts/pack-clips.mjs writes them, and mountRig.ts moves the flyers that have none.
import * as T from 'three';
import { ANIM } from '../../sim/tune.ts';
import { weigh, type State } from './mountRig.ts';
import { drape, slim, type Flesh } from './wings.ts';
import { bereft } from './unhorsed.ts';
import { AHEAD, jaw } from './jaws.ts';
import { Steady, type Then } from './steadies.ts';

type Packed = { frames: number; seconds: number; loop: boolean; /** height of the hips */ rise?: number[]; /** a horse: how far the middle of the body has moved, and the two shoulders and two hips on it */ move?: number[]; /** where neck2 and head sit on their parents */ neck: number[]; /** four 16-bit parts for each joint of each frame */ turn: string };
type Name = 'Flap' | 'FlapSlow' | 'Carry' | 'Soar' | 'Dive' | 'Grab' | 'Land' | 'Idle' | 'Walk' | 'Trot' | 'Canter' | 'Gallop' | 'Horse_Falls' | 'Glide' | 'Hover' | 'Strike' | 'Stand' | 'Threat' | 'TakeOff';
export type Clipped = { joints: string[]; parents: number[]; rest: number[]; clips: Record<Name, Packed> };
type Clip = Omit<Packed, 'turn' | 'rise' | 'move'> & { rise: number[]; move: number[]; turn: Int16Array };

const { max, min } = Math, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const size = new T.Vector3(1, 1, 1), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1), q = new T.Quaternion(), tip = new T.Quaternion(), mid = new T.Vector3(), v = new T.Vector3(), back = new T.Matrix4();
const unpack = (s: string) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Int16Array(a.buffer); };

/** Plays an animal's own clips: what they have in common. */
abstract class Clips {
  readonly at: T.Vector3[]; readonly q: T.Quaternion[]; protected rest: T.Vector3[]; protected parents: number[]; protected id: Record<string, number> = {}; protected clips = {} as Record<Name, Clip>; protected rise = 0; protected total = 0; protected neck = [0, 0, 0, 0, 0, 0]; protected move = new Float64Array(15);
  /** How thick it is, and where the ground is in its own height: a flyer lays along it what would go through. */
  flesh: Flesh; floor = 0;
  /** Its bones as they are in the bind pose, and what each hangs on. */
  get skeleton() { return { rest: this.rest, parents: this.parents }; }
  constructor(b: Clipped) {
    this.flesh = slim(b.joints); this.parents = b.parents; b.joints.forEach((j, i) => { this.id[j] = i; }); this.rest = b.joints.map((_, i) => new T.Vector3(b.rest[i * 3], b.rest[i * 3 + 1], b.rest[i * 3 + 2])); this.at = this.rest.map(v => v.clone()); this.q = b.joints.map(() => new T.Quaternion());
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
  /** Moves the limbs whose names fit part of the way to where a clip has them at `u`. */
  protected bend(limbs: RegExp, name: Name, u: number, w: number) { if (w < .002) return; const c = this.clips[name], n = this.q.length, f = clamp(u, 0, 1) * (c.frames - 1), a = Math.floor(f), b = min(a + 1, c.frames - 1), at = (k: number, i: number, out: T.Quaternion) => { const o = (k * n + i) * 4; return out.set(c.turn[o], c.turn[o + 1], c.turn[o + 2], c.turn[o + 3]).normalize(); }; for (const j in this.id) if (limbs.test(j)) { const i = this.id[j]; this.q[i].slerp(at(a, i, q).slerp(at(b, i, tip), f - a), w); } }
  /** Lets one limb run ahead of a clip that goes round, or behind it: where it was or will be at `u`. */
  protected apart(limb: string, name: Name, u: number, w: number) { if (w < .02) return; const c = this.clips[name], n = this.q.length, f = ((u % 1) + 1) % 1 * c.frames, a = Math.floor(f) % c.frames, b = (a + 1) % c.frames, at = (k: number, i: number, out: T.Quaternion) => { const o = (k * n + i) * 4; return out.set(c.turn[o], c.turn[o + 1], c.turn[o + 2], c.turn[o + 3]).normalize(); }; for (const j in this.id) if (j.endsWith(limb)) { const i = this.id[j]; this.q[i].slerp(at(a, i, q).slerp(at(b, i, tip), f - Math.floor(f)), w); } }
  protected settle() { drape(this.at, this.q, this.parents, this.flesh, this.floor); }
  write(bones: T.Bone[]) { for (let i = 0; i < bones.length; i++) bones[i].matrixWorld.compose(this.at[i], this.q[i], size); }
}
/** The giant eagle. */
export class ClipRig extends Clips {
  /** How much longer each bone of a leg is with a weight on it. */
  private long = this.parents.map((_, i) => /^shin/.test(Object.keys(this.id).find(j => this.id[j] === i)!) ? .25 : /^foot/.test(Object.keys(this.id).find(j => this.id[j] === i)!) ? .8 : 0);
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
    // Its legs are drawn out straight by whoever hangs from them, clear of the belly, and the tail spreads to bear them.
    const pull = s.grab * live, legs = ['thigh_', 'shin_', 'foot_', 'toes_']; if (pull > .01) for (const [side, k] of [['L', 1], ['R', -1]] as const) {
      for (let n = 0; n < 3; n++) { v.copy(this.rest[this.id[legs[n + 1] + side]]).sub(this.rest[this.id[legs[n] + side]]).applyQuaternion(this.q[this.id[legs[n] + side]]).normalize(); this.sway(legs[n] + side, tip.setFromUnitVectors(v, mid.set(-k * .06, -1, n === 2 ? .3 : 0).normalize().sub(v).multiplyScalar(pull * .9).add(v).normalize())); }
      this.q[this.id['tail_in_' + side]].multiply(q.setFromAxisAngle(Z, k * .22 * pull)); this.q[this.id['tail_out_' + side]].multiply(q.setFromAxisAngle(Z, k * .5 * pull));
    }
    // Joints from their parents out, then the whole bird moved so that its middle is where the body was.
    for (let i = 0; i < this.at.length; i++) { const p = this.parents[i]; if (p < 0) this.at[i].copy(this.rest[i]); else (long.includes(i) ? this.at[i].fromArray(this.neck, long.indexOf(i) * 3).divideScalar(this.total) : this.at[i].copy(this.rest[i]).sub(this.rest[p])).multiplyScalar(this.long[i] ? 1 + pull * this.long[i] : 1).applyQuaternion(this.q[p]).add(this.at[p]); }
    mid.copy(this.at[this.id.hips]).lerp(this.at[this.id.chest], .6); tip.setFromAxisAngle(Z, mix(s.bank + dead * away * min(2.4, s.dead * 3.4), away * .1, over)).multiply(q.setFromAxisAngle(X, -clamp(s.climb * .07, -.3, .3) * live * (1 - s.dive) + dead * .5 * (1 - over)));
    const y = mix(middle + this.rise + weigh(s) - .05 * grab * Math.cos(beat * 2 * Math.PI - .5), .17, over); for (let i = 0; i < this.at.length; i++) { this.at[i].sub(mid).applyQuaternion(tip); this.at[i].y += y; this.q[i].premultiply(tip); }
  }
}
/** Metres to a stride in each gait, measured from the hooves on the ground, and the share of the stride at which the left forehoof lands. */
const GAITS = [['Walk', 1.82, .2, 1.5], ['Trot', 2.62, .46, 2.12], ['Canter', 3.65, .45, 3.2], ['Gallop', 5.4, .5, 4.4]] as const;
/** How much of each gait there is at a speed. A horse changes gait quickly: the mixtures between are short. */
const shares = (v: number) => { const t = seg(v, .95, 1.25), c = seg(v, 2, 2.35), g = seg(v, 4.2, 4.8); return [1 - t, t * (1 - c), c * (1 - g), g]; };
/** The raiders' bay is smaller, and takes shorter steps. */
export const horseStride = (v: number, bay = false) => shares(v).reduce((a, w, i) => a + w * GAITS[i][bay ? 3 : 1], 0);
/** How sharply it turns, 0 to 1: it collects itself for that, goes a gait slower and takes steps that much shorter and quicker. */
const wheels = (turn: number) => seg(Math.abs(turn), .9, 2), SHORT = .4, collects = (v: number, turn: number) => Math.abs(v) * (1 - .45 * wheels(turn));
/** At a gallop each pair of legs comes down one after the other: the share of a stride by which each leg is early, with the left fore in the lead. */
const LEAD = [['_FL', -.02], ['_FR', .06], ['_HL', -.02], ['_HR', .04]] as const;
/** How far a horse leans into its turn. */
export const tilts = (s: State) => -.36 * Math.tanh(s.turn * (.045 + .055 * Math.abs(s.v)) / .36);
/** Strides a second. A horse that turns on the spot steps round, and does not go round like a figure on a plate. */
export const paces = (v: number, turn: number, bay: boolean) => Math.abs(v) / horseStride(collects(v, turn), bay) / (1 - SHORT * wheels(turn)) + min(1.5, Math.abs(turn) * .8) * (1 - seg(Math.abs(v), .3, 1.2));
const LEGS = ['shoulder_FL', 'shoulder_FR', 'hip_HL', 'hip_HR'];
/** The warhorse and the bay horse, each on its own clips. */
export class HorseRig extends Clips {
  private hub: number; private slide: number[]; private hoof: number[]; private low: number; /** how far behind or before the middle the saddle lies */ private own: number;
  constructor(b: Clipped) { super(b); this.hub = this.id.body; this.slide = LEGS.map(j => this.id[j]); this.hoof = ['fetlock_FL', 'fetlock_FR', 'fetlock_HL', 'fetlock_HR'].map(j => this.id[j]); this.low = min(...this.hoof.map(i => this.rest[i].y)); this.own = this.rest[this.hub].y > 1.25 ? .06 : -.07; }
  /** Where the clip has the hooves, before they are held to the ground, and how far each is to be from there: to the left and forward. */
  readonly bare = LEGS.map(() => new T.Vector3()); readonly reach = new Float32Array(8); /** how far each is off the ground beyond that, and whether it only stands there */ readonly lift = new Float32Array(4); stands = false;
  /** How much shorter its steps are. */
  private short = 0;
  /** Which hooves are on the ground as the clip has them, one bit each. */
  planted = 0;
  /** Every joint from its parent out. */
  private place(live: number) {
    const hub = this.hub; mid.copy(this.rest[hub]).x += this.move[0]; mid.y += this.move[1]; mid.z += this.move[2] * live;
    for (let i = 0; i < this.at.length; i++) { const p = this.parents[i], k = this.slide.indexOf(i); if (p < 0) this.at[i].copy(this.rest[i]).sub(this.rest[hub]).applyQuaternion(this.q[hub]).add(mid); else { this.at[i].copy(this.rest[i]).sub(this.rest[p]); if (k >= 0) { this.at[i].x += this.move[3 + k * 3]; this.at[i].y += this.move[4 + k * 3]; this.at[i].z += this.move[5 + k * 3]; } this.at[i].applyQuaternion(this.q[p]).add(this.at[p]); } }
  }
  /** Each leg reaches from the shoulder or the hip for the place its hoof is on. */
  private hold() {
    this.planted = 0; let any = false; this.hoof.forEach((i, n) => { const less = -this.short * (this.at[i].z - this.rest[i].z); this.bare[n].copy(this.at[i]).z += less; if (this.at[i].y < this.low + .035) this.planted |= 1 << n; const dx = this.reach[n * 2], dz = this.reach[n * 2 + 1] + less, up = this.lift[n]; if (!dx && !dz && !up) return; any = true;
      const from = mid.copy(this.at[i]).sub(this.at[this.slide[n]]), to = from.clone(); to.x += dx; to.y += up; to.z += dz; const far = to.length(), long = from.length(); to.divideScalar(far); this.sway(LEGS[n], q.setFromUnitVectors(from.divideScalar(long), to));
      // the shoulder gives the little that the leg is too long or too short for it, or the whole horse would be lifted by that hoof
      const at = 3 + n * 3; to.multiplyScalar(clamp(far - long, -.12, .12)).applyQuaternion(q.copy(this.q[this.parents[this.slide[n]]]).invert()); this.move[at] += to.x; this.move[at + 1] += to.y; this.move[at + 2] += to.z; });
    return any;
  }
  /** How far it has stepped to its own left away from the rider who came off, metres. */
  aside = 0;
  /** How far the back tips forward. */
  nose = 0;
  pose(s: State, _code: number, _p: number, time: number, seed: number) {
    this.clear(); const v = Math.abs(s.v), dead = seg(s.dead, 0, .18), live = 1 - dead, run = max(seg(v, .08, .5), .7 * seg(Math.abs(s.turn), .25, .9)) * live, w = shares(collects(v, s.turn)), wheel = wheels(s.turn) * live; this.short = SHORT * wheel;
    // It loses its rider: the head flies up, the forehand comes off the ground a little, and it steps away from him. The steps are its own walk, on the spot.
    const lost = bereft.t < 0 ? 9 : bereft.t, off = bereft.left ? -1 : 1, fright = live * seg(lost, 0, .16) * (1 - seg(lost, .45, 1.5)), stand = live * (1 - run), shies = stand * (seg(lost, .12, .3) * (1 - seg(lost, .95, 1.2)) + seg(lost, 2.4, 2.7) * (1 - seg(lost, 3.7, 4))), go = max(run, shies); this.stands = live > .99 && go < .02; this.aside = stand * off * .5 * seg(lost, .15, 1.1) * (1 - seg(lost, 2.4, 3.9));
    this.add('Idle', time / this.clips.Idle.seconds + seed, live - go); w.forEach((w, i) => this.add(GAITS[i][0], s.gait + (shies > run ? lost * 1.2 : 0) + GAITS[i][2], w * go)); this.add('Horse_Falls', s.dead / this.clips.Horse_Falls.seconds + .06, dead);
    for (const r of this.q) r.normalize(); for (const [limb, by] of LEAD) this.apart(limb, 'Gallop', s.gait + GAITS[3][2] + by, w[3] * go); const bend = clamp(s.turn * .24, -.5, .5) * live, look = clamp(s.turn * .28, -.6, .6) * live, pull = live * run * max(seg(-s.rush, .1, .8), wheel), push = live * run * seg(s.rush, .1, .8); this.swing('neck1', Y, bend + look * .4); this.swing('neck2', Y, look * .4); this.turn('head', Y, look * .2);
    // The whole back bends round the inside leg: the forehand goes ahead into the turn, the quarters come round after it and the tail swings out behind.
    const curl = clamp(s.turn * .1, -.24, .24) * live; if (Math.abs(curl) > .004) { this.swing('chest', Y, curl); this.swing('hips', Y, -curl); this.swing('tail2', Y, -curl * .8); this.swing('tail3', Y, -curl * .8); }
    if (fright) { this.swing('neck1', X, -.62 * fright - .1 * fright * Math.sin(lost * 13)); this.swing('neck1', Y, off * .22 * fright); this.turn('head', X, .3 * fright); }
    // Then it drops its head, turns to where he lies and blows, and its tail goes from side to side.
    const seeks = stand * seg(lost, 1.15, 1.8) * (1 - seg(lost, 3.2, 4.1)); if (seeks) { this.swing('neck1', X, .42 * seeks + .05 * seeks * Math.sin(lost * 5)); this.swing('neck1', Y, -off * .38 * seeks); this.swing('neck2', Y, -off * .3 * seeks); this.turn('head', X, .12 * seeks * Math.sin(lost * 7)); for (const n of ['tail2', 'tail3', 'tail4']) this.swing(n, Y, .22 * seeks * Math.sin(lost * 5.2)); }
    const hub = this.hub, lean = tip.setFromAxisAngle(Z, tilts(s) * live - off * .09 * fright * stand);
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
/** How high a wyvern lifts a foot. */
export const LIFT = .2;
const WING = /^(arm|fore|f\d.|thumb)[LR]$/;
/** The wyvern: in the air on its own beats, and on the ground from its own landing, stance and threat. */
export class WyvernRig extends Clips {
  /** Who it strikes at, in its own frame: across, up to the throat, ahead. */
  prey?: T.Vector3; /** an engine stands so close, on its left (1) or its right (-1), that it has no room to beat its wings forward: it goes for them with its jaws instead, past it on the other side */ tight = 0;
  /** Where its feet are on the ground, left and right, and how high a wall or a rock stands at a place (talons.ts). */
  steps?: T.Vector3[]; hill?: (x: number, z: number) => number;
  /** Tail and wings go over whatever stands in their way: each is swung up by the part of it that is deepest. The root of the tail counts for less: a hand's breadth there would throw the tip up by metres. */
  private clears() {
    const { hill } = this; if (!hill) return; const deep = (j: string, by: number) => { const p = this.at[this.id[j]]; return p ? max(0, hill(p.x, p.z) + by - p.y) / (.6 + p.distanceTo(this.at[this.id.hips])) : 0; };
    for (let pass = 0; pass < 5; pass++) {
      let tail = 0, any = false; for (let j = 6; j < 14; j++) tail = max(tail, deep('tail' + j, .16) * min(1, (j - 5) / 3)); tail = max(tail, deep('forkA', .1)); if (tail) { any = true; for (let j = 1; j < 6; j++) this.swing('tail' + j, X, tail * .3); }
      for (const [side, k] of [['L', 1], ['R', -1]] as const) { let w = 0; for (const j of ['fore', 'f1a', 'f1b', 'f1c', 'f1d', 'f2b', 'f2c', 'f3b', 'f3c', 'f4b', 'f4c']) if (j + side in this.id) w = max(w, deep(j + side, .16 + .3 * this.wide)); if (w) { any = true; this.swing('arm' + side, Z, k * w * 1.3); } }
      if (!any) break; this.place();
    }
    /* the end of the tail hangs down behind what it lies over, as far as there is room under it */
    for (let j = 7; j < 13; j++) { let room = 9; for (let n = j + 1; n < 14; n++) { const p = this.at[this.id['tail' + n]]; room = min(room, (p.y - hill(p.x, p.z) - .2) / (.4 + .25 * (n - j))); } if (room > 0) { this.swing('tail' + j, X, -min(.2, room * .3)); this.place(); } }
  }
  /** How far it holds its wings clear of what stands beside it while it strikes. */
  private wide = 0;
  /** How far its jaws are open, 0 to 1. */
  gape = 0;
  write(bones: T.Bone[]) { super.write(bones.slice(0, this.at.length)); const h = this.id.head; if (bones.length > this.at.length) jaw(bones[this.at.length].matrixWorld, this.at[h], this.q[h], this.gape); }
  private place() { for (let i = 0; i < this.at.length; i++) { const p = this.parents[i]; if (p < 0) this.at[i].copy(mid); else this.at[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); } }
  /** Moves a foot by `dy` and `dz`, as far as the leg reaches, and leaves it pointing as it did. */
  private foot(side: string, dy: number, dz: number, dx = 0) {
    const [i, j, k] = ['thigh', 'shin', 'foot'].map(n => this.id[n + side]), A = this.at[i], B = this.at[j], C = this.at[k], to = C.clone().sub(A); to.y += dy; to.z += dz; to.x += dx; const a = A.distanceTo(B), b = B.distanceTo(C), d = clamp(to.length(), Math.abs(a - b) + .02, (a + b) * .995);
    const up = A.clone().sub(B).normalize(), low = C.clone().sub(B).normalize(), axis = up.clone().cross(low).normalize(), was = Math.acos(clamp(up.dot(low), -1, 1)), want = Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)), keep = this.q[k].clone();
    this.swing('shin' + side, axis, want - was); const end = C.clone().sub(B).applyAxisAngle(axis, want - was).add(B).sub(A).normalize(); this.sway('thigh' + side, q.setFromUnitVectors(end, to.normalize())); this.sway('foot' + side, keep.multiply(this.q[k].clone().invert()));
  }
  /** Bends the neck so that the jaws are at `goal`, `w` of the way, over the top, and once there shakes what it has. */
  private snap(w: number, p: number, bite: number) {
    const { neck1, neck2, head } = this.id, A = this.at[neck1], B = this.at[neck2], H = this.at[head], shake = bite * Math.sin(clamp((p - .58) / .17, 0, 1) * Math.PI * 3) * .22, over = .24 * Math.sin(Math.PI * clamp((p - .38) / .17, 0, 1)) + .2 * Math.sin(Math.PI * clamp((p - .76) / .21, 0, 1)), a = A.distanceTo(B), b = B.distanceTo(H);
    const to = goal.clone(); to.y += .17; to.z -= .33; to.lerp(H, 1 - w); to.y += over; to.x += shake; to.sub(A); const d = clamp(to.length(), .15, (a + b) * .97), dir = to.normalize(), c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), lift = Y.clone().addScaledVector(dir, -dir.y).normalize();
    this.sway('neck1', q.setFromUnitVectors(B.clone().sub(A).normalize(), dir.clone().multiplyScalar(c).addScaledVector(lift, Math.sqrt(1 - c * c)).normalize())); this.place(); this.sway('neck2', q.setFromUnitVectors(H.clone().sub(B).normalize(), dir.multiplyScalar(d).add(A).sub(B).normalize())); this.place();
    const nose = AHEAD.clone().applyQuaternion(this.q[head]), want = goal.clone().sub(H); want.x += shake * 2; this.sway('head', q.setFromUnitVectors(nose, nose.clone().lerp(want.normalize(), w).normalize())); if (shake) this.sway('head', q.setFromAxisAngle(want, shake * 2.4)); this.place();
  }
  /** The bite: one foot goes in while it still rears, then it throws itself forward on to the other, as far as its jaws have to go, holds with its weight over that foot, and walks back out of it. */
  private lunge(p: number, foot: number, lead: string) {
    const at = this.prey ?? v.set(0, 1.1, 1.15), n = this.at[this.id.neck1], back = seg(p, .74, .97), far = clamp(at.z - .86 - n.z, .1, 1.4), near = Math.min(.45, far * .4) * seg(p, .1, .34), shot = clamp((p - .4) / .138, 0, 1) ** 2, w = shot * (1 - back) * foot, go = (near + (far - Math.min(.45, far * .4)) * shot) * (1 - back) * foot, up = clamp(at.y - .02 - n.y, -.34, .04) * w;
    goal.copy(at); goal.z -= .08; /* it sets its weight against what it holds, twice, and tears it loose */ const tug = w * Math.sin(Math.PI * clamp((p - .57) / .2, 0, 1) * 2) ** 2 * clamp((p - .5) / .2, 0, 1); goal.z -= .26 * tug; goal.y -= .06 * tug; mid.z += go - .3 * tug; mid.y += up - .09 * tug; /* chest and shoulders go down and in behind the jaws, and rear back as it pulls */ const push = shot * (1 - back) * foot - 1.1 * tug; this.swing('spine', X, .16 * push); this.swing('chest', X, .2 * push); for (const side of ['L', 'R']) this.swing('arm' + side, X, -.36 * push); const by = -.27 * this.tight * w; mid.x += by; this.place();
    const steps = seg(far, .25, .55), first = seg(p, .1, .32), then = seg(p, .4, .535), out1 = seg(p, .7, .87), out2 = seg(p, .8, .99), arc = (a: number, b: number) => Math.sin(Math.PI * a) + Math.sin(Math.PI * b);
    for (const side of ['L', 'R']) { const l = side === lead, z = (l ? then * (1 - out1) * (far + .12) : first * (1 - out2) * far * .5) * steps, y = l ? arc(then, out1) : arc(first, out2); this.foot(side, -up + .09 * tug + .15 * y * steps * foot, z * foot - go + .3 * tug, l ? by : -by); }
    this.place(); if (w > .01) this.snap(w, p, 1);
  }
  /** Turns one bone, and all that hangs on it, `w` of the way to where it points along a line. */
  private aim(j: string, to: string, x: number, y: number, z: number, w: number) {
    if (w < .002 || !(j in this.id) || !(to in this.id)) return; const from = this.at[this.id[to]].clone().sub(this.at[this.id[j]]).normalize(); this.sway(j, new T.Quaternion().slerp(q.setFromUnitVectors(from, v.set(x, y, z).normalize()), w)); this.place();
  }
  /** Dead, nothing holds the upper wing any more: the elbow goes first, the hand after it, and it lies down over the back and on the ground behind it. The legs slide out from under the belly and lie one beside the other. */
  private slump(top: string, low: string, away: number, c: number) {
    const ease = (a: number, b: number) => { const u = clamp((c - a) / (b - a), 0, 1); return u * u * (1.6 - .6 * u); }, arm = ease(.7, 1.3), hand = ease(.8, 1.5), legs = seg(c, .72, 1.12), /* the upper leg goes slack last and sinks to the ground */ sink = seg(c, 1.05, 1.8), o = -away;
    this.aim('arm' + top, 'fore' + top, o * .5, .06, -.85, arm); this.aim('fore' + top, 'f1a' + top, o * .85, -.3, .1, hand); for (const [i, x, z] of [[1, .55, -.8], [2, .3, -.95], [3, .02, -1], [4, -.1, -1]] as const) { const f = 'f' + i, a = [f + 'a' + top, f + 'b' + top, f + 'c' + top, f + 'd' + top]; for (let n = 0; n < 3; n++) this.aim(a[n], a[n + 1], o * x, -.1, z, hand * .9); }
    this.aim('thigh' + top, 'shin' + top, away * .8, -.12 - .5 * sink, .3, legs); this.aim('shin' + top, 'foot' + top, away * .55, -.2 - .5 * sink, -.65, legs); this.aim('foot' + top, 'toe2' + top, away * .8, -.15 - .3 * sink, .1, legs);
    this.aim('thigh' + low, 'shin' + low, away * .55, -.25, .75, legs); this.aim('shin' + low, 'foot' + low, away * .9, -.12, .15, legs); this.aim('foot' + low, 'toe2' + low, away * .6, -.1, .5, legs);
  }
  /** Its tail drops along the ground, the root first, and a last stir runs down it from there to the tip and dies away; it is a dead weight and does not lash. */
  private lash(away: number, c: number, shake: number) {
    this.place(); let y = this.at[this.id.tail2].y; for (let i = 2; i < 13; i++) {
      const j = this.id['tail' + i], fell = clamp((c - .24 - i * .014) / .32, 0, 1) ** 2, dir = this.rest[this.id['tail' + (i + 1)]].clone().sub(this.rest[j]), long = dir.length(), on = c - .72 - i * .045; dir.applyQuaternion(this.q[j]).divideScalar(long); const to = dir.clone();
      const side = away * (.08 * (i - 2) * fell - .4 * (i / 12) * Math.sin(on * 8.5) * seg(on, 0, .12) * (1 - seg(on, .25, 1.15))) + shake * .5, flat = Math.sqrt(1 - Math.min(.8, clamp((.09 - y) / long, -.7, .3) ** 2)); to.set(Math.sin(side) * flat, clamp((.09 - y) / long, -.7, .3), -Math.cos(side) * flat); to.lerp(dir, 1 - fell).normalize(); y += to.y * long; this.sway('tail' + i, new T.Quaternion().setFromUnitVectors(dir, to));
    }
  }
  /** Its death. Hit, it rears and throws up its wings; one knee gives, it goes over that way, the wing under it buckles, the chest strikes and the neck whips down last. Killed in the air it hangs limp and does the rest when it lands. */
  private fall(s: State, time: number, seed: number, middle: number) {
    const { Glide, Stand } = this.clips, air = s.air, c = mix(s.dead, s.laid ? .42 + s.laid * 2 : min(.42, s.dead), air), away = seed < .5 ? -1 : 1, low = away > 0 ? 'R' : 'L', top = away > 0 ? 'L' : 'R', limp = seg(s.dead, 0, .35) * air * (1 - seg(c, .42, .8)), drop = (a: number, b: number) => clamp((c - a) / (b - a), 0, 1) ** 2;
    const rear = seg(c, 0, .26) * (1 - seg(c, .32, .74)) * (1 - air), knee = seg(c, .26, .62), chest = drop(.42, .9), neck = drop(.7, 1.08), tail = drop(.8, 1.3), since = max(0, c - .9), jolt = since ? Math.sin(min(1, since / .22) * Math.PI) * .1 : 0, shake = Math.sin(clamp((c - 1.35) / .9, 0, 1) * Math.PI) * Math.sin(c * 34) * .06;
    this.add('Threat', .42, rear); this.add('Glide', time / Glide.seconds, limp); const lives = 1 - seg(s.dead, 0, .4), rests = max(0, 1 - rear - limp); /* from where its breath stood as it was hit */ this.add('Stand', (time - s.dead) / Stand.seconds + seed, rests * lives); this.add('Stand', seed, rests * (1 - lives)); for (const r of this.q) r.normalize();
    // The wing it falls on is thrown out to catch it and stays half open under it; the other drops over the body.
    this.bend(new RegExp(`^(arm|fore|f\\d.|thumb)${low}$`), 'Threat', .3, seg(c, .25, .6) * .8); this.bend(new RegExp(`^(arm|fore|f\\d.|thumb)${top}$`), 'Land', .71, seg(c, .3, .7) * (.8 - .5 * drop(.82, 1.25)));
    this.swing('arm' + top, Z, away * (drop(.82, 1.25) * .8 + shake)); this.swing('fore' + top, Z, away * drop(.86, 1.3) * .85); this.swing('arm' + low, Z, away * (knee * .2 - chest * .35)); this.swing('arm' + low, Y, away * chest * .5);
    // The neck stays up while the body goes, then comes down past it.
    this.swing('neck1', X, -.35 * chest * (1 - neck) + neck * .35 - rear * .2 + shake * .5); this.swing('neck2', Y, -away * neck * .3); this.swing('head', X, neck * .25 - rear * .25); for (let i = 3; i < 14; i++) this.swing('tail' + i, X, .05 * rear); /* it lies round behind the feet, as it did while it lived */ const round = -away * .17 * (1 - air) * (1 - seg(c, .1, .75)); if (round) for (let i = 4; i < 14; i++) this.swing('tail' + i, Y, round);
    /* the roar, as it is hit; then the jaw hangs, and half closes with its last breath */ this.gape = max(1.25 * seg(s.dead, 0, .16) * (1 - seg(s.dead, .62, 1)) * (.92 + .08 * Math.sin(s.dead * 47)), .34 * seg(s.dead, .3, .9) * (1 - .5 * seg(c, 1.5, 2.3)));
    this.swing('thigh' + low, X, -knee * .7); this.swing('shin' + low, X, knee * 1.1); this.swing('thigh' + top, X, -chest * .5 + shake * 2); this.swing('shin' + top, X, chest * .9);
    mid.copy(this.rest[this.id.hips]); mid.x = 0; mid.y += this.move[1]; mid.z += this.move[2]; mid.y = mix(mix(mid.y - knee * .3, middle, limp), .25, chest) + jolt; this.place();
    tip.setFromAxisAngle(Z, away * (knee * .3 + chest * .75 - jolt * 1.5) + away * limp * min(.9, s.dead * 1.5)).multiply(q.setFromAxisAngle(X, chest * .5 - rear * .1 + limp * .45)); for (let i = 0; i < this.at.length; i++) { this.at[i].sub(mid).applyQuaternion(tip).add(mid); this.q[i].premultiply(tip); }
    /* its feet stay flat where they stand until the knee gives */ const stand = (1 - air) * (1 - seg(c, .3, .62)); if (stand) { for (const [side, k] of [['L', 1], ['R', -1]] as const) { const C = this.at[this.id['foot' + side]]; this.foot(side, (.11 - this.at[this.id['toe2' + side]].y) * stand, (-.36 - C.z) * stand, (.24 * k - C.x) * stand); } this.place(); }
    this.lash(away, c, shake); this.place(); this.slump(top, low, away, c - (shake ? shake * 2 : 0)); this.settle();
  }
  /** What it does a little before and after now, if anybody knows. */
  when?: Then;
  private steady?: Steady;
  /** The whole of it as its clips and its blows have it at one moment, before its feet and its jaws are put where they belong. Leaves where its hips are in `mid`. */
  private shape(s: State, code: number, p: number, time: number, seed: number, middle: number, lands: number) {
    this.clear(); if (code === ANIM.sweep && this.tight) code = ANIM.strike; const away = seed < .5 ? 1 : -1, air = s.air, foot = 1 - s.air, flare = seg(s.flare, 0, 1), { Stand, Glide, Dive, Land, TakeOff } = this.clips;
    // In the air. A steep way down is a dive; it leaves the ground with its own first beats, claws forward again as it comes to land.
    const off = air * (1 - flare) * (1 - seg(s.up, 1.7, 2.4)), rest = air - off, brake = rest * flare, dive = rest * (1 - flare) * .8 * seg(-s.climb, 1.4, 3), fly = rest - brake - dive, work = seg(s.flap, .15, .7);
    this.add('TakeOff', .22 + s.up / TakeOff.seconds, off); this.add('Flap', s.beat, fly * work); this.add('Glide', time / Glide.seconds + seed, fly * (1 - work)); this.add('Dive', time / Dive.seconds, dive); this.add('Hover', s.beat, brake);
    // On the ground. It rears and comes down on them: its threat, played back from its height. The wing blow is the same threat, thrown open. From one blow to the next it stays half drawn up.
    const bite = code === ANIM.strike ? seg(p, 0, .3) * (1 - seg(p, .8, 1)) : 0, blow = code === ANIM.sweep ? seg(p, 0, .25) * (1 - seg(p, .85, 1)) : 0, act = max(bite, blow) * foot, wary = seg(s.wary, .15, .85) * foot, guard = max(0, .6 * wary - act), down = (foot - act - guard) * (1 - seg(s.foot, .95, 1.3));
    this.add('Threat', bite ? p < .36 ? .3 + .12 * seg(p, 0, .3) : mix(.42, .27, seg(p, .36, .55)) : .14 + .28 * seg(p, .06, .4) + .3 * seg(p, .66, 1), act); this.add('Threat', .86, guard); this.add('Land', .47 + s.foot * .42, down); this.add('Stand', time / Stand.seconds + seed, foot - act - guard - down);
    for (const r of this.q) r.normalize(); /* its wings do not beat on into the ground: they are held wide until its legs have taken the weight, half open while it straightens up, and only then fold */ if (down) { this.bend(WING, 'Land', .6 + .1 * seg(s.foot, .4, .8) + .19 * seg(s.foot, .75, 1.3), seg(foot, 0, .85) * (1 - seg(s.foot, 1, 1.4))); this.bend(WING, 'Land', .19, foot * (1 - seg(s.foot, .12, .55))); } if (lands) { this.bend(WING, 'Land', .19, lands * air); this.bend(/^(thigh|shin|foot|toe\d)[LR]$/, 'Land', .3, lands * air); }
    if (wary) this.bend(WING, 'Threat', .8, wary);
    const go = seg(Math.abs(s.v), .06, .5) * foot, hit = (bite + blow) * (clamp((p - .4) / .138, 0, 1) ** 2) * (1 - (bite ? seg(p, .77, .97) : seg(p, .6, .86))) * foot, look = clamp(s.turn * .15, -.5, .5); this.swing('neck1', Y, look * .4); this.swing('neck2', Y, look * .6); /* it weighs up whom it is about to go for */ if (bite) { const eye = bite * foot * seg(p, .08, .2) * (1 - seg(p, .36, .45)) * Math.sin(time * 5.5 + seed * 9); this.swing('neck1', Y, eye * .16); this.swing('head', Z, eye * .22); }
    // Drawn up, it goes on drawing back and sinking on its legs until it lets fly.
    const coil = act * seg(p, .12, .44) * (1 - clamp((p - .44) / .08, 0, 1)); if (coil) { this.swing('neck1', X, -.3 * coil); this.swing('neck2', X, -.15 * coil); this.swing('head', X, .55 * coil); this.swing('armL', Z, .28 * coil); this.swing('armR', Z, -.28 * coil); }
    if (bite) { /* its wings stay up and back over it the whole time, clear of what it reaches across, and are thrown farther back as it shoots forward */ const w = bite * foot, snap = seg(p, .42, .55) * (1 - .6 * seg(p, .6, .8)); this.bend(WING, 'Threat', .42, w); for (const [side, k] of [['L', 1], ['R', -1]] as const) { this.swing('arm' + side, X, -.34 * snap * w); this.swing('arm' + side, Z, k * (.33 + .1 * snap) * w); } }
    if (hit > .01) { // its tail goes the other way, and swings on when the jaws have stopped; the wing blow is a beat of both wings forward, over what stands beside it
      const whip = (bite + blow) * seg(p, .4, .66) * (1 - seg(p, .66, bite ? .9 : .84)) * foot; for (let i = 3; i < 14; i++) this.swing('tail' + i, Y, -away * whip * .11); if (blow) this.bend(WING, 'TakeOff', .47, hit); if (blow) { this.swing('armL', Z, .3 * hit); this.swing('armR', Z, -.3 * hit); }
    }
    for (let i = 4; i < 14; i++) this.swing('tail' + i, Y, away * foot * .17 - clamp(s.turn, -2, 2) * .02); // it lies round behind the feet, out of the way of walls
    // On the wing slow waves run down it to the end, later and wider the farther out.
    if (air > .01) for (let i = 2; i < 14; i++) { const w = air * (.07 + .016 * i); this.swing('tail' + i, X, w * Math.sin(time * 4.6 + seed * 9 - i * .62)); this.swing('tail' + i, Y, w * .8 * Math.sin(time * 3.1 + seed * 5 - i * .5)); }
    // Braking, it holds its claws out in front and its tail streams up behind it, the end last; then its legs give deep under the weight and push it up again.
    const claws = flare * s.air * (1 - lands), give = foot * seg(s.foot, 0, .16) * (1 - seg(s.foot, .3, .95)) * .4; if (claws > .01) { for (const side of ['L', 'R']) { this.swing('thigh' + side, X, -claws * .75); this.swing('shin' + side, X, claws * .2); this.swing('foot' + side, X, -claws * .35); } for (let i = 2; i < 14; i++) this.swing('tail' + i, X, claws * clamp(-s.climb, 0, 2.5) * .045); }
    if (give > .01) { this.swing('neck1', X, give * 1.1); this.swing('head', X, -give * .6); }
    mid.copy(this.rest[this.id.hips]); mid.x = 0; mid.y += this.move[1]; mid.z += this.move[2]; mid.y = mix(mid.y - go * .07, middle + clamp(mid.y, -.15, .25), s.air);
    return { away, foot, lands, bite, blow, hit, coil, give, go, brake };
  }
  pose(s: State, code: number, p: number, time: number, seed: number, middle: number) {
    if (s.dead > 0) { this.clear(); return this.fall(s, time, seed, middle); }
    /* how near the ground is, by the time it still takes */ const { when } = this; let near = 99; if (when && s.air > .02 && s.flare > .2) for (let by = -15, was = 1; by <= 45; by += 3) { const { air } = when(by).s; if (air < .7) { near = by - 3 * clamp((.7 - air) / (was - air || 1), 0, 1); break; } was = air; }
    const lands = (by: number) => seg(25 - near + by, 0, 22); if (when) {
      this.steady ??= new Steady(Object.keys(this.id).map(j => /^arm/.test(j) ? { wide: 10, first: 3 } : /^fore/.test(j) ? { wide: 10, first: 1 } : WING.test(j) ? { wide: 10, first: -2 } : /^tail([3-9]|1\d)$|^fork/.test(j) ? { wide: 8, first: 0 } : undefined));
      const open = (s: State) => max(s.air, .8 * s.wary), opens = clamp((open(when(6).s) - open(when(-6).s)) * 2, -1, 1); this.steady.over(opens, this.q, by => { const k = when(by); const { foot } = this.shape(k.s, k.code, k.p, time + by / 60, seed, middle, lands(by)); return v.set(foot, mid.y, mid.z); });
    }
    const { away, foot, bite, blow, hit, coil, give, go, brake } = this.shape(s, code, p, time, seed, middle, lands(0)); let set = foot; if (when) { this.steady!.lay(this.q); mid.setY(this.steady!.mid.y).setZ(this.steady!.mid.z); set = this.steady!.mid.x * seg(s.foot, -.06, .17); /* its legs reach for the spot, and are not there at a blow */ } if (code === ANIM.sweep && this.tight) code = ANIM.strike;
    this.wide = seg(s.wary, .15, .85) * foot; this.gape = max(yawns(p, bite * foot, blow * foot), brake * .45, .05 + .05 * Math.sin(time * 1.7 + seed * 9)); this.place();
    if (give > .01) { mid.y -= give; this.place(); for (const side of ['L', 'R']) this.foot(side, give, 0); this.place(); }
    if (this.steps) { /* each step heaves the body up and over the leg that carries it, and lets it sink on to the other; the shoulders go against the hips */ const [l, o] = this.steps.map(f => f.y / LIFT * set * (1 - max(bite, hit))), on = l - o; if (l + o > .01 || go > .01) { mid.y += .12 * (l + o) - .07 * go; mid.x -= .07 * on; this.swing('hips', Z, .1 * on); this.swing('hips', Y, -.12 * on); this.swing('chest', Z, -.16 * on); this.swing('chest', Y, .2 * on); this.swing('neck1', X, .12 * (l + o)); this.swing('head', X, -.1 * (l + o)); this.swing('tail1', Y, .14 * on); this.place(); } }
    this.steps?.forEach((to, i) => { const side = i ? 'R' : 'L', C = this.at[this.id['foot' + side]]; this.foot(side, (.31 + to.y - C.y) * set, (to.z - C.z) * set, (to.x - C.x) * set); }); if (this.steps) this.place();
    if (bite) this.lunge(p, foot, (this.tight || -away) > 0 ? 'R' : 'L');
    else if (hit > .01) { // it stretches as its wings come forward: the neck goes up and over whatever stands between, and comes down on them
      const w = hit, at = this.prey ?? v.set(0, 1.1, 1.15), n = this.at[this.id.neck1], far = clamp(at.z - .72 - n.z, .1, .95), up = clamp(at.y + .05 - n.y, -.3, .06), step = far * seg(far, .25, .55), lead = away > 0 ? 'L' : 'R', u = seg(p, .4, .54) * (1 - seg(p, .58, .84)) /* the foot is back before the blow is over */; goal.copy(at);
      mid.z += w * far; mid.y += w * up; this.place(); for (const side of ['L', 'R']) this.foot(side, -w * up + (side === lead && step ? Math.sin(u * Math.PI) * .16 : 0), -w * far + (side === lead ? u * step * 1.1 : u * step * .25)); this.place(); this.snap(w, p, 0);
    }
    if (coil) { mid.y -= .13 * coil; mid.z -= .1 * coil; this.place(); for (const side of ['L', 'R']) this.foot(side, .13 * coil, .1 * coil); this.place(); }
    if (go > .01 && !this.steps) { const half = wyvernStride(Math.abs(s.v)) * .31 * go; for (const [side, off] of [['L', 0], ['R', .5]] as const) { const u = ((s.gait + off) % 1 + 1) % 1, a = seg(u, .62, 1); this.foot(side, go * .07 + go * .17 * Math.sin(Math.PI * clamp((u - .62) / .38, 0, 1)), u < .62 ? mix(half, -half, u / .62) : mix(-half, half, a)); } this.place(); }
    tip.setFromAxisAngle(Z, s.bank).multiply(q.setFromAxisAngle(X, -clamp(s.climb * .06, -.25, .25) * s.air * (1 - seg(s.flare, 0, 1))));
    for (let i = 0; i < this.at.length; i++) { this.at[i].sub(mid).applyQuaternion(tip).add(mid); this.q[i].premultiply(tip); }
    this.clears(); this.settle();
  }
}
const goal = new T.Vector3();
/** How wide its jaws are through a blow: open as it rears, shut on the tick that counts, and wide again to let go. It snaps at them as it beats its wings down, too. */
const yawns = (p: number, bite: number, blow: number) => bite ? bite * (seg(p, .12, .42) * (p < .5 ? 1 : 1 - .8 * clamp((p - .5) / .05, 0, 1)) + .75 * seg(p, .75, .82) * (1 - seg(p, .88, .99))) : blow * seg(p, .1, .36) * (p < .5 ? 1 : 1 - .75 * clamp((p - .5) / .05, 0, 1) + .5 * seg(p, .62, .7)) * (1 - seg(p, .74, .92));
export const wyvernStride = (v: number) => .95 + .2 * v;
