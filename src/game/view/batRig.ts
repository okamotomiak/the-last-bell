// The bat, on clips of its own: a wing beat, a swoop at somebody's head and a death. The battle and wings.ts say where it is; this says how it holds itself there,
// from the recording alone, so a jump in the replay shows the same as playing up to there. scripts/pack-clips.mjs writes the clips.
import * as T from 'three';
import { Clips, type Clipped } from './clips.ts';
import type { State } from './mountRig.ts';
import { drape, slim, type Flesh } from './wings.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, mix = (a: number, b: number, t: number) => a + (b - a) * t, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1), HANG = new T.Vector3(0, -1, -.15), q = new T.Quaternion(), tip = new T.Quaternion(), mid = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), m = new T.Matrix4();
/** As its clips have it: the nose this far up in level flight, its middle this high, and the second at which it strikes the ground. */
const NOSE = .3, HIGH = 1, HITS = .8;
/** How far the skin of each part of a wing is drawn together when that wing is shut. */
const CLOSES = { wingA: .3, wingB: .5, wingC: .64, wingD: .64 } as const;
const luck = (n: number) => { const h = Math.sin(n * 127.1) * 43758.5453; return h - Math.floor(h); };
export class BatRig extends Clips {
  flesh: Flesh; /** where the ground is, in its own height */ floor = 0;
  private twin: number[]; private skin: [number, 'L' | 'R', number, T.Vector3][]; private shut = { L: 0, R: 0 };
  constructor(d: Clipped) {
    super(d); this.flesh = slim(d.joints); this.twin = d.joints.map((j, i) => this.id[j.slice(0, -1) + (j.endsWith('L') ? 'R' : 'L')] ?? i);
    this.skin = d.joints.flatMap((j, i): [number, 'L' | 'R', number, T.Vector3][] => { const k = CLOSES[j.slice(0, -1) as 'wingA']; if (!k) return []; const n = d.parents.indexOf(i), along = (n < 0 ? this.rest[i].clone().sub(this.rest[d.parents[i]]) : this.rest[n].clone().sub(this.rest[i])).normalize(); return [[i, j.at(-1) as 'L', k, HANG.clone().addScaledVector(along, -HANG.dot(along)).normalize()]]; });
  }
  get skeleton() { return { rest: this.rest, parents: this.parents }; }
  /** Half of them do everything the other way round. */
  private mirror() { for (let i = 0; i < this.q.length; i++) { const n = this.twin[i]; if (n < i) continue; const r = this.q[i], l = this.q[n]; if (n !== i) { q.copy(r); r.copy(l); l.copy(q); l.set(l.x, -l.y, -l.z, l.w); } r.set(r.x, -r.y, -r.z, r.w); } this.move[0] *= -1; }
  private place() { for (let i = 0; i < this.at.length; i++) { const p = this.parents[i]; if (p < 0) this.at[i].set(this.move[0], this.move[1], this.move[2]).add(this.rest[i]); else this.at[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); } }
  pose(s: State, _code: number, _p: number, _time: number, seed: number, middle: number) {
    this.clear(); const dead = seg(s.dead, 0, .13), live = 1 - dead, over = seg(s.laid, 0, .12), dart = s.dart ?? 0, swoop = live * seg(s.dive, .2, .55) * seg(dart, 0, .16) * (1 - seg(dart, .74, 1)), beat = live - swoop, L = this.clips.Death.seconds;
    // Falling farther than its clip does, it turns more and more slowly; with less far to fall it hurries, to come down the way the clip does.
    const fell = Math.max(s.dead < .62 ? s.dead : .62 + .16 * (1 - Math.exp((.62 - s.dead) / .16)), Math.min(s.dead * 2.4, HITS - Math.max(0, middle - .3 - this.floor) / 4.5));
    this.add('Flap', s.beat, beat); this.add('Swoop', dart, swoop); this.add('Death', mix(fell, HITS + s.laid, over) / L, dead); for (const r of this.q) r.normalize();
    // No two strokes are alike: each goes a little farther or less far, and on one side more than on the other.
    if (beat > .01) { const n = Math.floor(s.beat), u = s.beat - n, more = (k: number) => mix(luck(n + k + seed * 91), luck(n + 1 + k + seed * 91), u) - .5, by = beat * Math.cos(u * 2 * Math.PI) * (.55 + .5 * s.flap); this.swing('wingAL', Z, by * (.3 * more(0) + .05)); this.swing('wingAR', Z, -by * (.3 * more(40) + .05)); this.swing('wingCL', Y, .3 * beat * more(80)); this.swing('wingCR', Y, .3 * beat * more(120)); }
    if (seed < .5) this.mirror();
    // Nose down as it darts off, up on end as it brakes and hangs there; the head stays level and turns ahead of the body, and the feet hang.
    const fast = seg(Math.abs(s.v), 1, 5), nose = (s.nose ?? .55 + clamp(s.climb * .1, -.35, .35) + (1 - fast) * .35) - NOSE, up = .84 * nose * beat; this.turn('head', X, .8 * up); this.turn('head', Y, clamp(s.turn * .12, -.45, .45) * live); this.turn('head', Z, -.7 * s.bank * live); const feet = .55 * Math.max(0, up); this.turn('padL', X, feet); this.turn('padR', X, feet);
    this.place(); const mean = mid.copy(this.at[this.id.pelvis]).lerp(this.at[this.id.chest], .5).y; tip.setFromAxisAngle(Z, s.bank * 1.25 * (1 - seg(s.dead, 0, .3))).multiply(q.setFromAxisAngle(X, -up));
    const y = dead ? Math.max(mix(middle + (mean - HIGH) * live, this.floor + mean, over), this.floor + .078) : middle + mean - HIGH; for (let i = 0; i < this.at.length; i++) { this.at[i].sub(mid).applyQuaternion(tip); this.at[i].y += y; this.q[i].premultiply(tip); }
    if (dead) drape(this.at, this.q, this.parents, this.flesh, this.floor);
    // The wrist says how far a wing is shut: its fingers come together, and the skin between them with them.
    for (const k of ['L', 'R'] as const) { const { ['wingB' + k]: B, ['wingC' + k]: C, ['wingD' + k]: D } = this.id; a.copy(this.rest[C]).sub(this.rest[B]).applyQuaternion(this.q[B]).normalize(); b.copy(this.rest[D]).sub(this.rest[C]).applyQuaternion(this.q[C]).normalize(); this.shut[k] = seg(Math.acos(clamp(a.dot(b), -1, 1)), .45, 1.9); }
  }
  write(bones: T.Bone[]) {
    super.write(bones); for (const [i, side, k, { x, y, z }] of this.skin) { const n = -k * this.shut[side]; if (n < -.001) bones[i].matrixWorld.multiply(m.set(1 + n * x * x, n * x * y, n * x * z, 0, n * y * x, 1 + n * y * y, n * y * z, 0, n * z * x, n * z * y, 1 + n * z * z, 0, 0, 0, 0, 1)); }
  }
}
