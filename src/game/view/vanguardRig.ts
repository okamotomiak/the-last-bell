// Moves the dwarven vanguard on his own clips, packed by scripts/pack-clips.mjs. Which clip, how far along it, and how much of the one before still shows comes from the recording alone,
// so a jump in the replay shows the same as playing up to there. Both axes land when the battle says: at 55% of a blow, on the ground and in the air.
import * as T from 'three';
import { ANIM, HZ, QS, STRIDE } from '../../sim/tune.ts';
import { REEL } from '../../sim/vanguard.ts';
import { frameAt, indexOf, since, type Recording } from '../recording.ts';
import { Clips, type Name } from './clips.ts';
import type { State } from './mountRig.ts';

const { min, max, acos, floor } = Math, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), v = new T.Vector3();
const bank = new T.Quaternion(), lean = new T.Euler();
/** One thing he does: its code, how far along it is, seconds since it began, and which swing of the axes it is. */
export type Move = { code: number; p: number; since: number; turn: number };
/** What he does, what he did just before, how much of the new shows, and seconds since he was hurt and since he brought down something huge. */
export type Does = { now: Move; was: Move; mix: number; hurt: number; proud: number };
const move = (): Move => ({ code: 0, p: 0, since: 9, turn: 0 }), none = (): Does => ({ now: move(), was: move(), mix: 1, hurt: 9, proud: 9 });
/** Seconds one move takes to become the next. */
const FADE: Partial<Record<number, number>> = { [REEL.smash]: .14, [REEL.flip]: .1, [REEL.alight]: .06, [REEL.slide]: .06, [REEL.latch]: .16, [REEL.cling]: .03, [REEL.rail]: .1, [REEL.brace]: .14 };
const BIG = /^(troll|siegeGiant|golem|dornak)/;

/** Reads it off the last seconds of the recording. */
export function doing(r: Recording, slot: number, tick: number, out: Does): Does {
  const at = (i: number) => i >= 0 && slot < r.frames[i].n ? r.frames[i].xf[slot * STRIDE + 8] * 2 / QS : 0, code = (i: number) => floor(at(i) + 1e-3), b = r.bodies[slot], born = b?.born ?? 0, now = frameAt(r, tick);
  /** The first frame of the move that frame `i` belongs to. One swing after another counts as a new one each time. */
  const first = (i: number) => { const c = code(i); let k = i; while (k > 0 && i - k < 90 && r.frames[k - 1].tick >= born && code(k - 1) === c && !(c === ANIM.strike && at(k - 1) > at(k) + .02)) k--; return k; };
  const tell = (m: Move, i: number, k: number, t: number) => { m.code = code(i); m.p = at(i) - m.code; m.since = (t - r.frames[k].tick) / HZ; m.turn = floor(r.frames[k].tick / 23) % 5; };
  const k = first(now); tell(out.now, now, k, tick);
  if (now + 1 < r.frames.length && code(now + 1) === out.now.code && at(now + 1) > at(now)) out.now.p += (at(now + 1) - at(now)) * (tick - r.frames[now].tick) / max(1, r.frames[now + 1].tick - r.frames[now].tick);
  if (k > 0 && r.frames[k - 1].tick >= born) { tell(out.was, k - 1, first(k - 1), tick); out.mix = seg(out.now.since, 0, FADE[out.now.code] ?? .16); } else out.mix = 1;
  out.hurt = out.proud = 9; if (b) for (let i = since(r.events, tick); i-- > 0 && r.events[i].tick > tick - 3 * HZ;) { const e = r.events[i], s = (tick - e.tick) / HZ; if (e.type === 'hurt' && e.id === b.id) out.hurt = min(out.hurt, s); else if (e.type === 'down' && e.other === b.id && BIG.test(e.id)) out.proud = min(out.proud, s); }
  return out;
}
/** How far a body has tipped over, in radians. */
export const tilt = (a: ArrayLike<number>) => acos(clamp(1 - 2 * (a[3] ** 2 + a[5] ** 2), -1, 1));
/** The way he faced before he went down. */
export function faced(r: Recording, slot: number, tick: number, yaw: number): number {
  for (let i = frameAt(r, tick), n = 0; i >= 0 && n < 600 && slot < r.frames[i].n; i--, n++) { const o = slot * STRIDE, x = r.frames[i].xf, L = Math.hypot(x[o + 3], x[o + 4], x[o + 5], x[o + 6]) || 1, q = [3, 4, 5, 6].map(k => x[o + k] / L); if (1 - 2 * (q[0] ** 2 + q[2] ** 2) > .995) return Math.atan2(2 * (q[0] * q[2] + q[1] * q[3]), 1 - 2 * (q[0] ** 2 + q[1] ** 2)); }
  return yaw;
}
/** Metres to a full stride. */
export const dwarfStride = (v: number) => 1.02 + .3 * seg(v, .8, 1.8) + .45 * seg(v, 1.8, 2.9);

export class VanguardRig extends Clips {
  readonly type = 'vanguard'; readonly does = none(); /** how far he has tipped over */ tips = 0; /** he is on a beast that carries him along, so that its pace is not his */ borne = false;
  sees(r: Recording | null | undefined, slot: number, tick: number) { if (r) doing(r, slot, tick, this.does); else Object.assign(this.does, none()); }
  /** One move at weight w. Walking, standing and falling are left to the last. */
  protected act(m: Move, w: number): boolean {
    const s = m.since; switch (m.code) {
      case REEL.aim: if (s > .8) return false; /* that is somebody at the winch of an engine */ this.add('Aim', m.p, w); return true;
      case REEL.fly: {
        const launch = 1 - seg(s, .12, .34);
        this.add('Launch', s / .34, w * launch);
        this.add('Swing', s / 1.2, w * (1 - launch));
        return true;
      }
      case REEL.latch: this.add('Latch', m.p, w); return true;
      case REEL.cling: this.add('Hack', m.p, w); return true;
      case REEL.rail: this.add('Board', m.p, w); return true;
      case REEL.brace: this.add('Brace', s / 1.5, w); return true;
      case REEL.smash: this.add('Smash', m.p, w); return true;
      case REEL.flip: this.add('Flip', m.p, w); return true;
      case REEL.alight: case REEL.slide: this.add('Land', m.p, w); return true;
      case ANIM.strike: this.add((['Cut_R', 'Cut_L', 'Cut_R', 'Cross', 'Cut_L'] as Name[])[m.turn], m.p, w); return true;
      case ANIM.throw: this.add('Cross', m.p, w); return true;
      case ANIM.push: this.add('Aim', .4 + .2 * m.p, w); return true;
      default: return false;
    }
  }
  pose(s: State, _code: number, _p: number, time: number, seed: number, _middle: number) {
    this.clear(); const { does } = this, down = s.dead > 0 ? max(seg(this.tips, .1, 1.3), min(1, s.dead / 1.5)) : seg(this.tips, .1, 1.35), lies = down > 0 ? min(1, down * 3) : 0; let rest = 1 - lies;
    if (lies) this.add('Death', down, lies);
    const comes = rest * does.mix, goesOn = rest - comes; if (this.act(does.now, comes)) rest -= comes; if (goesOn > 0 && this.act(does.was, goesOn)) rest -= goesOn;
    const speed = this.borne ? 0 : Math.abs(s.v), falls = this.borne ? 0 : rest * seg(-s.climb, 2.6, 5); rest -= falls; this.add('Fall', time / 1.2 + seed, falls);
    const hit = rest * seg(does.hurt, 0, .05) * (1 - seg(does.hurt, .4, .6)) * (1 - seg(speed, 1, 2)); rest -= hit; this.add('Hit', does.hurt / .6, hit);
    const proud = rest * seg(does.proud, 1.3, 1.5) * (1 - seg(does.proud, 2.6, 2.9)) * (1 - seg(speed, .3, .8)); rest -= proud; this.add('Cheer', (does.proud - 1.3) / 1.4, proud);
    const goes = seg(speed, .12, .6), runs = seg(speed, 1.7, 2.7); this.add('Idle', time / 3.6 + seed, rest * (1 - goes)); this.add('Walk', s.gait, rest * goes * (1 - runs)); this.add('Run', s.gait, rest * goes * runs);
    for (const q of this.q) q.normalize(); for (let i = 0; i < 3; i++) this.move[i] /= this.total || 1;
    // Bank into the turn around his belt, then bring his boots under him on descent.
    // Use the recorded velocity, so a vertical climb or a stationary hang stays upright.
    if (does.now.code === REEL.fly && !this.borne) {
      const weight = comes * seg(speed, 2, 6) * (1 - seg(does.now.p, .73, 1));
      const pitch = .17 - clamp(s.climb * .065, -.12, .24);
      bank.setFromEuler(lean.set(pitch * weight, 0, -clamp(s.turn * .14, -.38, .38) * weight));
      for (const q of this.q) q.premultiply(bank);
    }
    // He looks where he turns, and round him while he stands.
    const calm = rest * (1 - goes); this.swing('neck', Y, clamp(s.turn * .1, -.35, .35) * (1 - lies) + calm * .22 * Math.sin(time * .7 + seed * 9) * Math.sin(time * .31 + seed * 4)); this.swing('head', X, calm * .05 * Math.sin(time * 1.1 + seed * 7));
    for (let i = 0; i < this.at.length; i++) { const p = this.parents[i]; if (p < 0) this.at[i].copy(this.rest[i]).add(v.fromArray(this.move)); else this.at[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); }
  }
  /** Where a cable leaves the winder on his left (0) or right hip, in his own space. */
  muzzle(side: 0 | 1, out: T.Vector3) { const i = this.id[side ? 'gearR' : 'gearL']; return out.set(0, .02, .19).applyQuaternion(this.q[i]).add(this.at[i]); }
  /** Back end of the engine, where the steam comes out. */
}
