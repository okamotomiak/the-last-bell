// Mixes clips that scripts/pack-clips.mjs packed: how far every joint has turned from where the sculpt has it, and how the middle of the body moves.
import * as T from 'three';

type Packed = { frames: number; seconds: number; loop: boolean; /** height of the hips */ rise?: number[]; /** a horse: how far the middle of the body has moved, and the two shoulders and two hips on it */ move?: number[]; /** where neck2 and head sit on their parents */ neck: number[]; /** four 16-bit parts for each joint of each frame */ turn: string };
export type Name = 'Ready' | 'Heave' | 'Shove' | 'Kick' | 'Catch' | 'Hold' | 'Hurl' | 'Lower' | 'Tired' | 'Aside' | 'Haul' | 'Haul_Walk' | 'Haul_Run' | 'Haul_Hit' | 'Haul_Aim' | 'Haul_Launch' | 'Haul_Swing' | 'Plant' | 'Haul_Land' | 'Haul_Fall' | 'Back' | 'Latch' | 'Hack' | 'Board' | 'Brace' | 'Flap' | 'FlapSlow' | 'Carry' | 'Soar' | 'Dive' | 'Grab' | 'Land' | 'Idle' | 'Walk' | 'Trot' | 'Canter' | 'Gallop' | 'Horse_Falls' | 'Glide' | 'Hover' | 'Strike' | 'Stand' | 'Threat' | 'TakeOff' | 'Howl' | 'Bark' | 'Stalk' | 'Leap_Bite' | 'Swoop' | 'Death' | 'Rake' | 'Robbed' | 'Death_Fall' | 'Death_Land' | 'Death_Fall_L' | 'Death_Land_L' | 'Run' | 'Cut_R' | 'Cut_L' | 'Cross' | 'Hit' | 'Aim' | 'Launch' | 'Swing' | 'Smash' | 'Flip' | 'Fall' | 'Cheer' | 'Down_Back' | 'Down_Back_Hard' | 'Down_Face_Hard' | 'Down_L' | 'Down_R' | 'Down_L_Hard' | 'Down_R_Hard';
export type Clipped = { joints: string[]; parents: number[]; rest: number[]; clips: Record<Name, Packed> };
export type Clip = Omit<Packed, 'turn' | 'rise' | 'move'> & { rise: number[]; move: number[]; turn: Int16Array };

const { min } = Math, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, size = new T.Vector3(1, 1, 1), q = new T.Quaternion(), tip = new T.Quaternion();
const unpack = (s: string) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Int16Array(a.buffer); };

/** Plays an animal's own clips: what they have in common. */
export class Clips {
  readonly at: T.Vector3[]; readonly q: T.Quaternion[]; readonly rest: T.Vector3[]; readonly parents: number[]; readonly id: Record<string, number> = {}; protected clips = {} as Record<Name, Clip>; protected rise = 0; protected total = 0; protected neck = [0, 0, 0, 0, 0, 0]; protected move = new Float64Array(15);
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
  /** Moves the limbs whose names fit part of the way to where a clip has them at `u`. */
  protected bend(limbs: RegExp, name: Name, u: number, w: number) { if (w < .002) return; const c = this.clips[name], n = this.q.length, f = clamp(u, 0, 1) * (c.frames - 1), a = Math.floor(f), b = min(a + 1, c.frames - 1), at = (k: number, i: number, out: T.Quaternion) => { const o = (k * n + i) * 4; return out.set(c.turn[o], c.turn[o + 1], c.turn[o + 2], c.turn[o + 3]).normalize(); }; for (const j in this.id) if (limbs.test(j)) { const i = this.id[j]; this.q[i].slerp(at(a, i, q).slerp(at(b, i, tip), f - a), w); } }
  /** Lets one limb run ahead of a clip that goes round, or behind it: where it was or will be at `u`. */
  protected apart(limb: string, name: Name, u: number, w: number) { if (w < .02) return; const c = this.clips[name], n = this.q.length, f = ((u % 1) + 1) % 1 * c.frames, a = Math.floor(f) % c.frames, b = (a + 1) % c.frames, at = (k: number, i: number, out: T.Quaternion) => { const o = (k * n + i) * 4; return out.set(c.turn[o], c.turn[o + 1], c.turn[o + 2], c.turn[o + 3]).normalize(); }; for (const j in this.id) if (j.endsWith(limb)) { const i = this.id[j]; this.q[i].slerp(at(a, i, q).slerp(at(b, i, tip), f - Math.floor(f)), w); } }
  write(bones: T.Bone[]) { for (let i = 0; i < bones.length; i++) bones[i].matrixWorld.compose(this.at[i], this.q[i], size); }
}
