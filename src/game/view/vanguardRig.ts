// Moves the dwarven vanguard on his own clips, packed by scripts/pack-clips.mjs. Which clip, how far along it, and how much of the one before still shows comes from the recording alone,
// so a jump in the replay shows the same as playing up to there. Both axes land when the battle says: at 55% of a blow, on the ground and in the air.
import * as T from 'three';
import { ANIM, HZ, QS, STRIDE } from '../../sim/tune.ts';
import { SPIN_END, type SteamUse, type Swing } from '../../sim/steam.ts';
import { REEL } from '../../sim/vanguard.ts';
import { frameAt, indexOf, since, type Recording } from '../recording.ts';
import { Clips, type Name } from './clips.ts';
import type { State } from './mountRig.ts';
import type { Duel } from './duels.ts';
import { fights, type Big, type Blow } from './dwarfBlows.ts';
import { falls } from './dwarfFalls.ts';
import { brace } from './giantStrain.ts';
import type { Blaze } from './ablaze.ts';
import { tensionAt } from './riding.ts';
import { pinned } from '../../sim/breakaway.ts';
import { feels, givesWay, planted, reeled, shaken, type Fall, type Felt } from './dwarfHurt.ts';

const { min, max, acos, floor } = Math, clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), v = new T.Vector3();
const Z = new T.Vector3(0, 0, 1), aim = new T.Vector3(), bank = new T.Quaternion(), turn = new T.Quaternion(), lean = new T.Euler();
const TAU = 2 * Math.PI;
/** Same phase on the shoulders and on the twin exhaust trails. */
export const spinPhase = (p: number, linked: boolean) => seg(p, linked ? .015 : .085, SPIN_END);
/** One thing he does: its code, how far along it is, seconds since it began, and which swing of the axes it is. */
export type Move = { code: number; p: number; since: number; turn: number; /** the tick it began */ began: number };
/** What he does, what he did just before, how much of the new shows, and seconds since he was hurt and since he brought down something huge. */
export type Does = { now: Move; was: Move; mix: number; /** and what he was at before that, and how much of `was` had come through by now if he had stayed at it */ old: Move; held: number; hurt: number; proud: number; pull?: SteamUse; age: number; braced?: number; /** how hard the giant hauls at his cable, or nothing for an ankle */ hauled?: number };
const move = (): Move => ({ code: 0, p: 0, since: 9, turn: 0, began: -1 }), none = (): Does => ({ now: move(), was: move(), mix: 1, old: move(), held: 1, hurt: 9, proud: 9, pull: undefined, age: 0, braced: undefined });
/** Seconds one move takes to become the next. */
const FADE: Partial<Record<number, number>> = { [REEL.smash]: .14, [REEL.flip]: .1, [REEL.alight]: .06, [REEL.slide]: .06, [REEL.latch]: .16, [REEL.cling]: .03, [REEL.rail]: .1, [REEL.brace]: .14 };
const BIG = /^(troll|siegeGiant|golem|dornak)/;

/** Reads it off the last seconds of the recording. */
export function doing(r: Recording, slot: number, tick: number, out: Does): Does {
  const at = (i: number) => i >= 0 && slot < r.frames[i].n ? r.frames[i].xf[slot * STRIDE + 8] * 2 / QS : 0, code = (i: number) => floor(at(i) + 1e-3), b = r.bodies[slot], born = b?.born ?? 0, now = frameAt(r, tick);
  /** The first frame of the move that frame `i` belongs to. One swing after another counts as a new one each time. */
  const first = (i: number) => { const c = code(i); let k = i; while (k > 0 && i - k < 90 && r.frames[k - 1].tick >= born && code(k - 1) === c && !(c === ANIM.strike && at(k - 1) > at(k) + .02)) k--; return k; };
  const tell = (m: Move, i: number, k: number, t: number) => { m.code = code(i); m.p = at(i) - m.code; m.since = (t - r.frames[k].tick) / HZ; m.began = r.frames[k].tick; m.turn = floor(m.began / 23) % 5; };
  const k = first(now); tell(out.now, now, k, tick);
  if (now + 1 < r.frames.length && code(now + 1) === out.now.code && at(now + 1) > at(now)) out.now.p += (at(now + 1) - at(now)) * (tick - r.frames[now].tick) / max(1, r.frames[now + 1].tick - r.frames[now].tick);
  if (k > 0 && r.frames[k - 1].tick >= born) { const j = first(k - 1); tell(out.was, k - 1, j, tick); out.mix = seg(out.now.since, 0, FADE[out.now.code] ?? .16); out.held = 1; if (out.mix < 1 && j > 0 && r.frames[j - 1].tick >= born) { tell(out.old, j - 1, first(j - 1), tick); out.held = seg(out.was.since, 0, FADE[out.was.code] ?? .16); } } else out.mix = out.held = 1;
  const e = b && indexOf(r).pulls.get(b.id)?.findLast(e => e.tick <= tick);
  out.pull = e?.steam; out.age = e ? tick - e.tick : 0;
  const line = b && indexOf(r).tether(b.id, tick);
  out.braced = line && line.shot.snare !== 'loop' && tick >= line.tight ? tick - line.tight : undefined;
  const held = out.braced != null && pinned(line!.shot.snare) ? tensionAt(indexOf(r), line!.shot.other!, tick) : undefined;
  out.hauled = held && brace(held, line!.shot.snare);
  out.hurt = out.proud = 9; if (b) for (let i = since(r.events, Math.floor(tick) + 1); i-- > 0 && r.events[i].tick > tick - 3 * HZ;) { const e = r.events[i], s = (tick - e.tick) / HZ;
    if (e.type === 'hurt' && e.id === b.id) out.hurt = min(out.hurt, s); else if (e.type === 'down' && e.other === b.id && BIG.test(e.id)) out.proud = min(out.proud, s); }
  return out;
}
/** How far a body has tipped over, in radians. */
export const tilt = (a: ArrayLike<number>) => acos(clamp(1 - 2 * (a[3] ** 2 + a[5] ** 2), -1, 1));
/** How much of a fall that is, for one who lives. */
export const over = (tips: number) => seg(tips, .1, 1.35);
/** The way he faced before he went down. */
export function faced(r: Recording, slot: number, tick: number, yaw: number): number {
  for (let i = frameAt(r, tick), n = 0; i >= 0 && n < 600 && slot < r.frames[i].n; i--, n++) { const o = slot * STRIDE, x = r.frames[i].xf, L = Math.hypot(x[o + 3], x[o + 4], x[o + 5], x[o + 6]) || 1, q = [3, 4, 5, 6].map(k => x[o + k] / L); if (1 - 2 * (q[0] ** 2 + q[2] ** 2) > .995) return Math.atan2(2 * (q[0] * q[2] + q[1] * q[3]), 1 - 2 * (q[0] ** 2 + q[1] ** 2)); }
  return yaw;
}
/** Metres to a full stride. */
export const dwarfStride = (v: number) => 1.02 + .3 * seg(v, .8, 1.8) + .45 * seg(v, 1.8, 2.9);

/** His blows, by turns. */
const CUTS: Name[] = ['Cut_R', 'Cut_L', 'Cut_R', 'Cross', 'Cut_L'];
/** How much of the last quarter of a second he was on his feet and fighting or going about, not at his cables: he turns to whom he fights and away again no faster than that. */
export function afoot(r: Recording, slot: number, tick: number) {
  const LONG = 15; let sum = 0, end = tick; for (let i = frameAt(r, tick); i >= 0 && end > tick - LONG && slot < r.frames[i].n; i--) { const from = max(r.frames[i].tick, tick - LONG), code = floor(r.frames[i].xf[slot * STRIDE + 8] * 2 / QS + 1e-3); if (code === ANIM.strike || code === ANIM.move) sum += max(0, end - from); end = min(end, from); }
  return seg(sum / LONG, 0, 1);
}

export class VanguardRig extends Clips {
  protected carrying = false;
  readonly type = 'vanguard'; readonly does = none(); /** how far he has tipped over */ tips = 0; /** he is on a beast that carries him along, so that its pace is not his */ borne = false; /** whom he fights on foot, and how much of a fight it is */ duel?: Duel; fights = 0; /** how much of that one is a beast or a giant */ readonly big: Big = { by: 0, up: 0, opens: 0 }; /** how a blow of his ends that began at a tick, and where */ ends?: (began: number, hands: Blow['hands'], which: number) => Pick<Blow, 'ends' | 'cleave' | 'aim'>; /** he has one axe */ protected single = false; /** the way he is drawn */ face = 0; /** how he goes down, if he does */ fall: Fall = { way: 'Death', lasts: 1.5, turn: 0, from: 0 }; /** how much of a knock has had time to throw him */ caught = 1; /** the blows he still feels, and how firmly he is on his own feet */ protected felt: Felt[] = []; protected firm = 0;
  /** on fire, see ablaze.ts */ blaze?: Blaze;
  /** The falls his own clips do not have, made on his own sculpt. */
  learns(g: T.BufferGeometry) { Object.assign(this.clips, falls(Object.keys(this.id), this.parents, this.rest, g)); }
  sees(r: Recording | null | undefined, slot: number, tick: number) { if (r) doing(r, slot, tick, this.does); else Object.assign(this.does, none()); this.felt = r ? feels(r, slot, tick) : []; this.firm = r && this.felt.length ? planted(r, slot, tick) : 0; }
  /** How far his arms are free to go where a blow sends them, 0 to 1. */
  protected get free() { return 1; }
  /** How far he is down, `dead` seconds after his last blow or 0 while he lives. */
  sinks(dead: number) { return dead > 0 ? this.fall.from + (1 - this.fall.from) * min(1, dead / this.fall.lasts) : over(this.tips) * this.caught; }
  /** One move at weight w. Walking, standing and falling are left to the last. */
  protected act(m: Move, w: number): boolean {
    const s = m.since; switch (m.code) {
      case REEL.aim: if (s > .8 && this.does.braced == null) return false; /* that is somebody at the winch of an engine */ this.add('Aim', m.p, w); return true;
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
      case ANIM.strike: this.add(CUTS[m.turn], m.p, w); return true;
      case ANIM.throw: this.add('Cross', m.p, w); return true;
      case ANIM.push: this.add('Aim', .4 + .2 * m.p, w); return true;
      default: return false;
    }
  }
  /** Redirect one bone and its descendants, keeping the length and twist of the clip. */
  private point(from: string, to: string, x: number, y: number, z: number, w: number) {
    if (w < .001) return;
    const i = this.id[from];
    v.subVectors(this.rest[this.id[to]], this.rest[i]).normalize().applyQuaternion(this.q[i]);
    turn.setFromUnitVectors(v, aim.set(x, y, z).normalize());
    this.sway(from, bank.identity().slerp(turn, w));
  }

  /** First fold round the belt, then open into a long glide. The rotation
   * finishes in time to catch the next line without having to break the pose. */
  private aerobatics(s: State, arc: Swing, w: number) {
    const { side, linked, ticks, move } = arc;
    const flight = this.does.age / ticks;
    const p = this.does.pull?.action === 'drop' ? max(flight, this.does.now.p) : flight;
    const entry = linked ? 1 : seg(p, 0, .2);
    const stretch = w * entry * (1 - seg(p, .71, .97));
    if (stretch <= 0) return;
    const fraction = arc.paired ? seg(p, arc.release / ticks, .9) : spinPhase(arc.burst ? p * 1.25 : p, linked), round = Math.sin(fraction * Math.PI);
    const tuck = move === 'tuck' ? round : 0, cork = move === 'roll' ? round : 0;
    const fold = tuck * (this.carrying ? .64 : 1);
    const lead = side * Math.sin(p * Math.PI);
    // One knee leads the pitch. The trailing foot catches up as he opens.
    for (const k of [1, -1]) {
      const j = k === 1 ? 'L' : 'R';
      const lift = .16 + k * lead * .27 + .16 * cork;
      this.point('thigh' + j, 'shin' + j, k * (.18 + fold * .23), -1 + fold * 1.55, lift + fold * .96, stretch);
      this.point('shin' + j, 'foot' + j, k * .1, -1 + fold * .52, lift - .47 - fold * 1.1, stretch);
      this.swing('foot' + j, X, (.34 - .6 * fold) * stretch);
      if (this.carrying) continue;
      const leading = k * side, spread = 1 - .72 * fold - .56 * cork;
      this.point('upper' + j, 'fore' + j, k * spread, -.35 + leading * .25 - .3 * cork, -.14 + .52 * fold, stretch);
      this.point('fore' + j, 'hand' + j, k * (.82 - .94 * fold - .54 * cork), -.35 + leading * .52 - .45 * fold, .27 + .4 * fold, stretch);
      this.swing('hand' + j, Y, k * (.3 + .48 * cork) * stretch);
    }
    this.swing('spine', X, (.34 * fold - .1) * stretch);
    this.swing('chest', Y, side * (.36 * cork - .12 * tuck) * stretch);
    this.swing('neck', X, (-.48 + .85 * tuck) * stretch);
    this.swing('beard1', X, (.58 - .76 * fold) * stretch);
    this.swing('tail1', X, (.64 + .18 * Math.sin(p * 12)) * stretch);
    // Roll about the flight path, pitch about the hips. Look down the road
    // while pitched forward, then bring both boots under him for the skid.
    const inclination = clamp(Math.atan2(s.climb, max(2, Math.abs(s.v))), -.65, .75);
    const pitch = (1.15 - .87 * tuck) * stretch + (move === 'tuck' ? fraction * TAU : 0);
    // A short last line starts while he is still stretching out of the roll.
    const tilt = side * ((arc.burst ? .42 : .16) + (move === 'bank' ? .46 * seg(p, 0, .21) : 0));
    const roll = (move === 'roll' ? -side * fraction * TAU : 0) - (tilt + clamp(s.turn * .13, -.4, .4)) * stretch;
    bank.setFromAxisAngle(X, -.68 * inclination * stretch)
      .multiply(turn.setFromAxisAngle(Z, roll)).multiply(turn.setFromAxisAngle(X, pitch));
    for (const q of this.q) q.premultiply(bank);
  }

  /** Alternating high steps under a vertical line. He folds his legs under
   * the lip for the mantle, keeping the barrel in both hands when laden. */
  private climb(s: State, w: number) {
    const edge = this.does.now.code === REEL.latch, wave = Math.sin(this.does.age * TAU / 32);
    const weight = w * (edge ? 1 : seg(s.climb, .5, 2.6) * (1 - seg(Math.abs(s.v), 1.8, 4.4)));
    if (weight < .001) return;
    for (const k of [1, -1]) {
      const j = k === 1 ? 'L' : 'R', push = edge ? .7 + .28 * k : .5 + .5 * k * wave;
      this.point('thigh' + j, 'shin' + j, k * .38, -1 + 1.32 * push, .45 + .58 * push, weight);
      this.point('shin' + j, 'foot' + j, k * .05, -1, .45 - .74 * push, weight);
      if (this.carrying) continue;
      const reach = edge ? .8 - this.does.now.p * 2 : .45 - .6 * k * wave;
      this.point('upper' + j, 'fore' + j, .27 * k, reach, .8, weight);
      this.point('fore' + j, 'hand' + j, -.23 * k, reach + .24, .82, weight);
    }
    this.swing('spine', X, (edge ? .25 : -.2) * weight);
    this.swing('chest', Y, (edge ? 0 : wave * .22) * weight);
    this.swing('neck', X, (edge ? .16 : -.46) * weight);
  }

  /** Boots staggered, weight behind the reels. He rocks back with
   * each pull and brings his elbows in to wind the line short. Against a
   * giant he answers what it does with that arm. */
  private holdLine(age: number, w: number, hauled?: number) {
    const f = w * seg(age, 0, 14), haul = hauled == null ? .5 + .5 * Math.sin(age * .18) : clamp(.35 + hauled, 0, 1.3);
    this.swing('spine', X, (-.23 - .10 * haul) * f);
    this.swing('chest', Y, .09 * f);
    this.swing('neck', X, .37 * f);
    this.swing('beard1', X, .22 * f);
    for (const k of [1, -1]) {
      const j = k === 1 ? 'L' : 'R';
      this.point('thigh' + j, 'shin' + j, .34 * k, -1, .34 + k * .36, f);
      this.point('shin' + j, 'foot' + j, .09 * k, -1, -.35 + .17 * k, f);
      this.point('upper' + j, 'fore' + j, .6 * k, -.68, -.25 - .28 * haul, f);
      this.point('fore' + j, 'hand' + j, -.25 * k, .28 + .25 * haul, .92, f);
    }
  }

  /** Keep the inside shoulder low through the ankle run. Lift the
   * leading leg on each real hop, with the outside axe balancing him. */
  private bankAround(s: State, w: number) {
    const lean = clamp(s.turn * .38, -.81, .81), lift = clamp(s.climb * .15, -.3, .3);
    this.swing('spine', Z, -lean * w);
    this.swing('chest', X, .45 * w);
    this.swing('neck', X, -.37 * w);
    this.swing('neck', Y, lean * .7 * w);
    for (const k of [1, -1]) {
      const j = k === 1 ? 'L' : 'R', inside = k * lean > 0;
      this.point('thigh' + j, 'shin' + j, k * .3, -.8 + lift, inside ? .8 : -.35, w);
      this.point('shin' + j, 'foot' + j, -.1 * k, -.76, -.78 - lift, w);
      this.point('upper' + j, 'fore' + j, k, inside ? -.7 : -.22, inside ? .38 : -.65, w);
    }
  }

  pose(s: State, _code: number, _p: number, time: number, seed: number, _middle: number) {
    this.clear(); const { does } = this, down = this.sinks(s.dead), lies = down > 0 ? min(1, down * 3) : 0; let rest = 1 - lies;
    if (lies) this.add(this.clips[this.fall.way] ? this.fall.way : 'Death', down, lies);
    const comes = rest * does.mix, goesOn = (rest - comes) * does.held, lasts = rest - comes - goesOn; if (this.act(does.now, comes)) rest -= comes; if (goesOn > 0 && this.act(does.was, goesOn)) rest -= goesOn; if (lasts > 0 && this.act(does.old, lasts)) rest -= lasts;
    const speed = this.borne ? 0 : Math.abs(s.v), falls = this.borne ? 0 : rest * seg(-s.climb, 2.6, 5); rest -= falls; this.add('Fall', time / 1.2 + seed, falls);
    const slow = 1 - seg(speed, 1, 2); let hit = 0; for (const f of this.felt) { const w = (rest - hit) * reeled(f, this.face) * slow * this.firm; this.add('Hit', f.age / .6, w); hit += w; } rest -= hit;
    const proud = rest * seg(does.proud, 1.3, 1.5) * (1 - seg(does.proud, 2.6, 2.9)) * (1 - seg(speed, .3, .8)); rest -= proud; this.add('Cheer', (does.proud - 1.3) / 1.4, proud);
    const goes = seg(speed, .12, .6), runs = seg(speed, 1.7, 2.7); this.add('Idle', time / 3.6 + seed, rest * (1 - goes)); this.add('Walk', s.gait, rest * goes * (1 - runs)); this.add('Run', s.gait, rest * goes * runs);
    for (const q of this.q) q.normalize(); for (let i = 0; i < 3; i++) this.move[i] /= this.total || 1;
    // Bank into the turn around his belt, then bring his boots under him on descent.
    // Use the recorded velocity, so a vertical climb or a stationary hang stays upright.
    if (does.braced != null && does.now.code === REEL.aim) {
      this.holdLine(does.braced, comes, does.hauled);
    } else if (!this.borne && does.now.code === REEL.fly && does.pull?.action === 'circle') {
      this.bankAround(s, comes);
    } else if (!this.borne && does.now.code === REEL.fly) {
      const arc = does.pull?.swing;
      if (arc && does.age <= arc.ticks) this.aerobatics(s, arc, comes);
      else {
        const climbing = does.pull?.action === 'climb';
        if (climbing) this.climb(s, comes);
        const weight = comes * seg(speed, 1.8, 5.5) * (1 - seg(does.now.p, .66, .99));
        const pitch = (climbing ? .22 : .71) - clamp(s.climb * .1, -.26, .45);
        this.swing('neck', X, -.36 * weight);
        this.swing('thighR', X, .32 * weight);
        this.swing('shinL', X, .27 * weight);
        bank.setFromEuler(lean.set(pitch * weight, 0, -clamp(s.turn * .17, -.52, .52) * weight));
        for (const q of this.q) q.premultiply(bank);
      }
    } else if (!this.borne && does.now.code === REEL.latch && does.pull?.action === 'climb') {
      this.climb(s, comes);
    }
    // He looks where he turns, and round him while he stands.
    const calm = rest * (1 - goes); this.swing('neck', Y, clamp(s.turn * .1, -.35, .35) * (1 - lies) + calm * .22 * Math.sin(time * .7 + seed * 9) * Math.sin(time * .31 + seed * 4)); this.swing('head', X, calm * .05 * Math.sin(time * 1.1 + seed * 7));
    const burns = this.burns(time, seed, rest, lies);
    for (let i = 0; i < this.at.length; i++) { const p = this.parents[i]; if (p < 0) this.at[i].copy(this.rest[i]).add(v.fromArray(this.move)); else this.at[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.q[p]).add(this.at[p]); }
    const blows = this.blows(does); if (this.duel && this.fights > 0) fights(this, this.duel, this.fights * (1 - lies) * (1 - burns), blows, 1 - seg(speed, .3, 1), this.single, time, seed, this.big, shaken(this.felt));
    // Then what he has just been dealt, over all of it. While he strikes himself he gives way less, and least as his own axe bites, or it would be knocked off whom he hits.
    const bites = blows.reduce((s, o) => max(s, o.w * seg(o.p, .3, .5) * (1 - seg(o.p, .6, .85))), 0), strikes = does.now.code === ANIM.strike ? does.mix : does.was.code === ANIM.strike ? 1 - does.mix : 0;
    givesWay(this, this.felt, this.face, this.firm * (1 - lies) * (1 - max(.4 * strikes, .8 * bites)), hit, this.free);
  }
  /** He throws his short arms about and beats at his beard. Not on a cable, in a blow or with a keg in his hands: `rest` is what those leave of him. Once he is down he only jerks, less and less. */
  private burns(time: number, seed: number, rest: number, lies: number) {
    const b = this.blaze; if (!b || this.free < .5) return 0; const t = b.dead === undefined ? 0 : b.dead / HZ, by = b.dead === undefined ? rest * max(b.fire, .7 * b.singe) : lies * .5 * (1 - seg(t, 1.2, 3.2)) * b.fire; if (by < .01) return 0;
    const a = time * 11 + seed * 40, wild = .5 + .5 * Math.sin(a * .31 + seed * 9);
    for (const [j, k, u, f] of [['R', -1, wild, 0], ['L', 1, 1 - wild, 1.9]] as const) { const s = Math.sin(a + f), c = Math.cos(a * .8 + f);
      this.point('upper' + j, 'fore' + j, k * (.75 + .3 * c), -.45 + 1.15 * u + .35 * s, .55 + .3 * c, by); this.point('fore' + j, 'hand' + j, k * (.35 - .95 * (1 - u) + .3 * s), .35 + .75 * u + .4 * c, .75, by); }
    this.swing('neck', X, -.2 * by * (1 + Math.sin(a * .8))); this.swing('neck', Y, .5 * by * Math.sin(a * .6)); bank.setFromEuler(lean.set(.09 * Math.sin(a * .47) * by, .32 * Math.sin(a * .55) * by, .15 * Math.sin(a * .39 + 2) * by)); for (const q of this.q) q.premultiply(bank); return by;
  }
  /** The blows he is in the middle of: the one he strikes, and what is left of the one before. */
  private blows(does: Does): Blow[] {
    const out: Blow[] = []; for (const [m, w] of [[does.now, does.mix], [does.was, (1 - does.mix) * does.held], [does.old, (1 - does.mix) * (1 - does.held)]] as const) if (m.code === ANIM.strike && w > .002) { const cut = CUTS[m.turn], hands = this.single ? 'R' : cut === 'Cut_R' ? 'R' : cut === 'Cut_L' ? 'L' : 'RL', back = this.single && cut !== 'Cut_R'; out.push({ p: m.p, w, hands, back, which: m.turn, ...this.ends?.(m.began, hands, m.turn) }); }
    return out;
  }
  /** Where a cable leaves the winder on his left (0) or right hip, in his own space. */
  muzzle(side: 0 | 1, out: T.Vector3) { const i = this.id[side ? 'gearR' : 'gearL']; return out.set(0, .02, .19).applyQuaternion(this.q[i]).add(this.at[i]); }
  /** Back end of the engine, where the steam comes out. */
}
