// Moves a creature that came with clips of its own: the giant eagle. Its clips are mixed by what the recording says it is doing, so a jump
// in the replay shows the same as playing up to there. scripts/pack-eagle.mjs writes them, and mountRig.ts moves the flyers that have none.
import * as T from 'three';
import type { State } from './mountRig.ts';

type Packed = { frames: number; seconds: number; loop: boolean; /** height of the hips */ rise: number[]; /** where neck2 and head sit on their parents */ neck: number[]; /** four 16-bit parts for each joint of each frame */ turn: string };
type Name = 'Flap' | 'Carry' | 'Soar' | 'Dive' | 'Snatch' | 'Land';
export type Clipped = { joints: string[]; parents: number[]; rest: number[]; clips: Record<Name, Packed> };
type Clip = Omit<Packed, 'turn'> & { turn: Int16Array };

const { max, min } = Math, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const size = new T.Vector3(1, 1, 1), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1), q = new T.Quaternion(), tip = new T.Quaternion(), mid = new T.Vector3();
const unpack = (s: string) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Int16Array(a.buffer); };

export class ClipRig {
  readonly at: T.Vector3[]; readonly q: T.Quaternion[]; private rest: T.Vector3[]; private parents: number[]; private id: Record<string, number> = {}; private clips = {} as Record<Name, Clip>; private rise = 0; private total = 0; private neck = [0, 0, 0, 0, 0, 0];
  constructor(b: Clipped) {
    this.parents = b.parents; b.joints.forEach((j, i) => { this.id[j] = i; }); this.rest = b.joints.map((_, i) => new T.Vector3(b.rest[i * 3], b.rest[i * 3 + 1], b.rest[i * 3 + 2])); this.at = this.rest.map(v => v.clone()); this.q = b.joints.map(() => new T.Quaternion());
    for (const [k, c] of Object.entries(b.clips)) { const mean = c.rise.reduce((a, x) => a + x, 0) / c.frames; this.clips[k as Name] = { ...c, rise: c.rise.map(x => c.loop ? x - mean : 0), turn: unpack(c.turn) }; }
  }
  /** Adds one clip at `u`, 0 to 1 along it. */
  private add(name: Name, u: number, w: number) {
    if (w < .002) return; const c = this.clips[name], n = this.q.length, f = c.loop ? ((u % 1) + 1) % 1 * c.frames : clamp(u, 0, 1) * (c.frames - 1), a = Math.floor(f) % c.frames, b = c.loop ? (a + 1) % c.frames : min(a + 1, c.frames - 1), t = f - Math.floor(f);
    for (const [g, k] of [[a, (1 - t) * w], [b, t * w]] as const) { this.rise += c.rise[g] * k; for (let i = 0; i < n; i++) { const o = (g * n + i) * 4, r = this.q[i], x = c.turn[o] / 32767, y = c.turn[o + 1] / 32767, z = c.turn[o + 2] / 32767, v = c.turn[o + 3] / 32767, s = r.x * x + r.y * y + r.z * z + r.w * v < 0 ? -k : k; r.set(r.x + x * s, r.y + y * s, r.z + z * s, r.w + v * s); } } c.neck.forEach((x, i) => { this.neck[i] += x * w; }); this.total += w;
  }
  private turn(j: string, axis: T.Vector3, a: number) { this.q[this.id[j]].premultiply(q.setFromAxisAngle(axis, a)); }
  /** The same for a joint and all that hangs on it. */
  private swing(j: string, axis: T.Vector3, a: number) { q.setFromAxisAngle(axis, a); const from = this.id[j], on = this.parents.map(() => false); for (let i = from; i < on.length; i++) if (i === from || on[this.parents[i]]) { on[i] = true; this.q[i].premultiply(q); } }
  pose(s: State, _code: number, _p: number, time: number, seed: number, middle: number) {
    for (const r of this.q) r.set(0, 0, 0, 0); this.rise = this.total = 0; this.neck.fill(0); const dead = s.dead > 0 ? seg(s.dead, 0, .25) : 0, over = seg(s.laid, 0, .4), away = seed < .5 ? 1 : -1, live = 1 - dead;
    // The clip's wings are highest as it starts, and so is the count of beats kept with the recording.
    const beat = s.beat, brake = max(s.flare, s.grab * .15) * live, dive = s.dive * live * (1 - brake), grab = s.grab * live * (1 - brake), fly = live * (1 - brake) * max(0, 1 - s.dive - s.grab), work = seg(s.flap, .2, .75);
    this.add('Flap', beat, fly * work); this.add('Soar', time / this.clips.Soar.seconds + seed, fly * (1 - work)); this.add('Dive', time / this.clips.Dive.seconds, dive); this.add('Carry', beat, grab);
    // Claws come forward as it brakes, and while it hangs there it still has to beat.
    const hang = .45 * seg(s.flap, .5, .9); this.add('Snatch', mix(.2, .48, s.flare), brake * (1 - hang)); this.add('Carry', beat, brake * hang);
    this.add('Flap', .04, dead * (1 - over)); this.add('Soar', 0, dead * over);
    for (const r of this.q) r.normalize(); this.rise /= this.total || 1; const long = [this.id.neck2, this.id.head];
    const look = clamp(s.turn * .12, -.5, .5) * live; this.turn('neck1', Y, look * .3); this.turn('neck2', Y, look * .6); this.turn('head', Y, look);
    if (dead) for (const [k, side] of [[1, 'L'], [-1, 'R']] as const) { const limp = k === away ? dead : dead * .35; this.swing('humerus_' + side, Z, -k * over * .42); this.swing('forearm_' + side, Z, -k * limp * mix(.6, .12, over)); this.swing('hand_' + side, Z, -k * mix(limp * .7, .2, over)); this.swing('forearm_' + side, Y, k * limp * .45); }
    if (over) for (const j of ['neck1', 'neck2', 'head']) this.turn(j, X, over * .35);
    // Joints from their parents out, then the whole bird moved so that its middle is where the body was.
    for (let i = 0; i < this.at.length; i++) { const p = this.parents[i]; if (p < 0) this.at[i].copy(this.rest[i]); else (long.includes(i) ? this.at[i].fromArray(this.neck, long.indexOf(i) * 3).divideScalar(this.total) : this.at[i].copy(this.rest[i]).sub(this.rest[p])).applyQuaternion(this.q[p]).add(this.at[p]); }
    mid.copy(this.at[this.id.hips]).lerp(this.at[this.id.chest], .6); tip.setFromAxisAngle(Z, mix(s.bank + dead * away * min(2.4, s.dead * 3.4), away * .1, over)).multiply(q.setFromAxisAngle(X, -clamp(s.climb * .07, -.3, .3) * live * (1 - s.dive) + dead * .5 * (1 - over)));
    const y = mix(middle + this.rise, .17, over); for (let i = 0; i < this.at.length; i++) { this.at[i].sub(mid).applyQuaternion(tip); this.at[i].y += y; this.q[i].premultiply(tip); }
  }
  write(bones: T.Bone[]) { for (let i = 0; i < bones.length; i++) bones[i].matrixWorld.compose(this.at[i], this.q[i], size); }
}
