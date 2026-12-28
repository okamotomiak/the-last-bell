// Moves the harpy on her own clips, made in Blender (art/harpy) and packed by scripts/pack-clips.mjs. Which clip, and how far along it, comes from the recording alone, so a jump in the replay shows the same as playing up to there.
// Her blows land when the battle says: her claws are at full reach as they close on somebody, and go in on the tick somebody is raked.
import * as T from 'three';
import { ANIM, HZ, QS, STRIDE } from '../../sim/tune.ts';
import { WING } from '../../sim/air.ts';
import { frameAt, type Recording } from '../recording.ts';
import { Clips, type Clipped, type Name } from './clips.ts';
import { gives, type State } from './mountRig.ts';

const { min, max, abs, sin, PI } = Math, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1), q = new T.Quaternion(), lean = new T.Quaternion(), mid = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
/** The joints she shares with her fight against the eagle (skyDuel.ts). After them come wing tips, toes and skirt, which that fight does not know. */
const OWN = 16;
/** How high the middle of her body is in the battle once she lies (dims, sim/people.ts). */
const LAID = .22;
/** A blow of her claws: how long it is, when it lands, and how much of it is over when the recording first shows it. */
const RAKE = { ticks: 42, lands: .55, begun: 8 };
/** What she is at: seconds since she began to stoop, how far along her grab is, and how much of it shows, and the same of her blow. */
export type Does = { stoops: number; grab: number; grabs: number; rake: number; rakes: number };
const none = (): Does => ({ stoops: 9, grab: 0, grabs: 0, rake: 0, rakes: 0 });
/** Reads it off the last second of the recording. A stoop on somebody she means to seize counts down the way to them; one that only rakes says exactly half way. */
export function doing(r: Recording, slot: number, tick: number, out: Does = none()): Does {
  out.stoops = 9; out.grab = out.grabs = out.rake = out.rakes = 0; const now = frameAt(r, tick), at = (i: number) => i >= 0 && slot < r.frames[i].n ? r.frames[i].xf[slot * STRIDE + 8] * 2 / QS : 0, code = (i: number) => Math.floor(at(i) + 1e-3), way = (i: number) => at(i) - code(i), born = r.bodies[slot]?.born ?? 0;
  let from = -1, end = -1, grab = false; // the last stoop, from its first picture to the first one after it
  for (let i = now; i > 0 && i > now - 22 && r.frames[i].tick >= born; i--) { const on = code(i) === WING.dive; if (on) { if (end < 0) end = i + 1; from = i; if (abs(way(i) - .5) > .002) grab = true; } else if (end >= 0) break; }
  if (from >= 0) {
    const since = (tick - r.frames[from].tick) / HZ, over = end <= now ? (tick - r.frames[end].tick) / HZ : 0; if (!grab) out.stoops = since;
    else { const last = min(end, now + 1, r.frames.length - 1), next = code(last) === WING.dive ? way(last) : 0, p = end <= now ? way(end - 1) : next ? mix(way(now), next, (tick - r.frames[now].tick) / max(1, r.frames[last].tick - r.frames[now].tick)) : way(now); out.grab = code(now) === WING.clutch ? 1 : min(1, .2 + .96 * p); out.grabs = seg(since, 0, .24) * (1 - seg(over, 0, code(now) === WING.clutch ? .24 : .26)); }
  }
  let hit = -1, done = -1; for (let i = now; i > 0 && i > now - 26 && r.frames[i].tick >= born; i--) { if (code(i) === ANIM.strike) { if (done < 0) done = i + 1; hit = i; } else if (done >= 0) break; }
  if (hit >= 0) { const { ticks, lands, begun } = RAKE, along = tick - r.frames[hit].tick, after = done <= now ? tick - r.frames[done].tick : 0; out.rake = done <= now ? min(1, lands + after / ticks) : min(lands, (begun + along) / ticks); out.rakes = seg(along, -3, 7) * (1 - seg(out.rake, .74, 1)); }
  return out;
}
/** Swaps left and right in a clip, so that they do not all fall on the same side. */
function flipped(c: { frames: number; move: number[]; turn: Int16Array }, joints: string[], rest: T.Vector3[]) {
  const n = joints.length, other = joints.map(j => joints.indexOf(/[LR]$/.test(j) ? j.slice(0, -1) + (j.endsWith('L') ? 'R' : 'L') : j)), turn = new Int16Array(c.turn.length), next = (i: number) => /^thigh|^shin/.test(joints[i]) ? i + 1 : -1;
  // One of her legs is modelled ahead of the other: each is turned from where it stands itself.
  const fits = joints.map((_, i) => { const m = other[i], k = next(i); if (k < 0 || m === i) return new T.Quaternion(); a.copy(rest[k]).sub(rest[i]).normalize(); b.copy(rest[next(m)]).sub(rest[m]).normalize(); b.x *= -1; return new T.Quaternion().setFromUnitVectors(a, b); });
  for (let f = 0; f < c.frames; f++) for (let i = 0; i < n; i++) { const o = (f * n + other[i]) * 4; q.set(c.turn[o] / 32767, -c.turn[o + 1] / 32767, -c.turn[o + 2] / 32767, c.turn[o + 3] / 32767).multiply(fits[i]).toArray().forEach((x, k) => { turn[(f * n + i) * 4 + k] = Math.round(clamp(x, -1, 1) * 32767); }); }
  return { ...c, turn, move: c.move.map((x, i) => i % 3 ? x : -x) };
}
const LEGS = ['L', 'R'] as const, LEFT = { Death_Fall: 'Death_Fall_L', Death_Land: 'Death_Land_L' } as const;
export class HarpyRig extends Clips {
  readonly type = 'harpy';
  /** What she is at, by the recording, and how much of a fight in the air shows: wing tips, toes and skirt stay as they are modelled in that. */
  readonly does = none(); calm = 0;
  private own: { rest: T.Vector3[]; parents: number[] }; private more: T.Quaternion[]; private middle: T.Vector3;
  constructor(c: Clipped) {
    super(c); this.own = { rest: this.rest.slice(0, OWN), parents: this.parents.slice(0, OWN) }; this.more = this.rest.slice(OWN).map(() => new T.Quaternion()); this.middle = this.rest[0].clone().lerp(this.rest[1], .8);
    for (const k of ['Death_Fall', 'Death_Land'] as const) this.clips[LEFT[k]] = flipped(this.clips[k] as never, c.joints, this.rest) as never;
  }
  /** Her bones as they are modelled, and what each hangs on, as her fight with the eagle knows them. */
  get skeleton() { return this.own; }
  sees(r: Recording | null | undefined, slot: number, tick: number, fights = 0) { this.calm = fights; if (r) doing(r, slot, tick, this.does); else Object.assign(this.does, none()); }
  pose(s: State, _code: number, _p: number, time: number, seed: number, middle: number) {
    this.clear(); const { does } = this, reel = s.reel ?? 0, dead = s.dead > 0 ? seg(s.dead, 0, .22) : 0, lies = min(1, s.laid * 5), live = 1 - dead, left = seed >= .5, fall: Name = left ? 'Death_Fall_L' : 'Death_Fall', land: Name = left ? 'Death_Land_L' : 'Death_Land';
    // Each takes its share of what the one before it leaves over.
    let rest = live; const take = (w: number) => { const x = rest * clamp(w, 0, 1); rest -= x; return x; }, robbed = take(reel), rakes = take(does.rakes), grabs = take(does.grabs), carry = take(s.grab), dive = take(does.stoops < 9 ? max(s.dive, seg(does.stoops, 0, .12) * s.dive) : s.dive), slow = 1 - seg(abs(s.v), 1.2, 3.4), work = seg(s.flap, .2, .75);
    const { Robbed, Dive, Glide } = this.clips; this.add('Robbed', s.lost / Robbed.seconds, robbed); this.add('Rake', does.rake, rakes); this.add('Grab', does.grab, grabs); this.add('Carry', s.beat, carry); this.add('Dive', does.stoops / Dive.seconds, dive);
    this.add('Hover', s.beat, rest * slow); this.add('Flap', s.beat, rest * (1 - slow) * work); this.add('Glide', time / Glide.seconds + seed, rest * (1 - slow) * (1 - work));
    if (dead) { const on = seg(s.laid, 0, .1); this.add(fall, s.dead + seed, dead * (1 - on)); this.add(land, s.laid / this.clips[land].seconds, dead * on); }
    for (const r of this.q) r.normalize(); for (let i = 0; i < 3; i++) this.move[i] /= this.total || 1;
    // She looks where she turns, and about her for prey while she hangs in the air.
    const looks = rest * max(slow, .5 * (1 - work)), yaw = clamp(s.turn * .14, -.5, .5) * live * (1 - reel) + looks * (.38 * sin(time * 1.1 + seed * 9) + .2 * sin(time * 2.3 + seed * 5)); this.turn('neck1', Y, yaw * .4); this.turn('head', Y, yaw); this.turn('head', X, looks * .16 * sin(time * 1.7 + seed * 3));
    // The air she cuts through in a stoop shakes the ends of her folded wings.
    if (dive > .01) for (const k of LEGS) { const x = dive * (k === 'L' ? 1 : -1); this.swing('wingC' + k, Z, x * .05 * sin(time * 47 + seed * 9)); this.swing('wingD' + k, Z, x * .09 * sin(time * 61 + x)); }
    // Whoever she has taken pulls her down on to bent legs before she beats herself up again.
    const sinks = gives(s) * live; if (sinks > .01) for (const k of LEGS) { this.swing('thigh' + k, X, -.85 * sinks); this.swing('shin' + k, X, 1.25 * sinks); this.swing('pad' + k, X, -.4 * sinks); }
    const drawn = 1 + .12 * s.grab * live; for (let i = 0; i < this.at.length; i++) { const p = this.parents[i]; if (p < 0) this.at[i].copy(this.rest[i]).add(mid.fromArray(this.move)); else this.at[i].copy(this.rest[i]).sub(this.rest[p]).multiplyScalar(this.legs[i] ? drawn : 1).applyQuaternion(this.q[p]).add(this.at[p]); }
    // Nose up as she climbs. In a stoop she points nearly down the line she flies.
    const path = clamp(Math.atan2(s.climb, max(1.5, s.v)) + .5, -.35, .45), nose = live * (1 - reel) * ((1 - dive - carry) * clamp(s.climb * .06, -.2, .28) + dive * path * .7); lean.setFromAxisAngle(Z, s.bank * live).multiply(q.setFromAxisAngle(X, -nose));
    const y = mix(middle + .14 * s.grab * sin(PI * clamp((s.held - .6) / .6, 0, 1)) * live - .42 * sinks, this.middle.y + (middle - LAID) * (1 - lies) /* her place in the recording is let down as she lies */, dead * seg(s.laid, 0, .1));
    for (let i = 0; i < this.at.length; i++) { this.at[i].sub(this.middle).applyQuaternion(lean); this.at[i].y += y; this.q[i].premultiply(lean); }
    for (let i = OWN; i < this.q.length; i++) this.more[i - OWN].copy(this.q[this.parents[i]]).invert().multiply(this.q[i]).slerp(q.identity(), this.calm);
  }
  private legs = this.parents.map((_, i) => /^(shin|pad)/.test(Object.keys(this.id).find(j => this.id[j] === i)!));
  /** The middle between her claws. */
  claws(out: T.Vector3) { return out.copy(this.at[this.id.padL]).add(this.at[this.id.padR]).multiplyScalar(.5); }
  /** The fight in the air and whoever hangs from her have moved the first sixteen since: the others follow them. */
  write(bones: T.Bone[]) { for (let i = OWN; i < this.q.length; i++) { const p = this.parents[i]; this.q[i].copy(this.q[p]).multiply(this.more[i - OWN]); this.at[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); } super.write(bones); }
}
