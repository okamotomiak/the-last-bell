// Both sides of a contact use the same pair of recorded positions. Cues are
// optional so older recordings still play their original combat animations.
import * as THREE from 'three';
import { ANIM, type BodyMeta, type Exchange } from '../../sim/tune.ts';
import { clings, dogPose, type DogPose } from './dogPose.ts';
import { DWARF } from './dwarfBlows.ts';
import { movesLike } from './cast.ts';
import { locked } from '../../sim/shields.ts';
import { alive, frameAt, peopleOf, pose, POSE, since, whereabouts, type Index, type Recording } from '../recording.ts';
import { hypot2 } from '../hypot.ts';

export interface Duel { /** below 1 while a pikeman still comes out of the wall of points, see leaves() */ enters?: number;
  swing?: Exchange;
  incoming?: Exchange;
  bite?: DogPose;
  /** height of a cut that takes something off, so the blade comes in level and goes on through */ cleave?: number; /** a spear blow that takes an arm off: it comes down from overhead, a thrust would not do that */ chop?: boolean; /** the same for the one it goes through */ cloven?: number;
  /** the blow this wind-up ends in, once the recording has got that far */ lands?: Exchange;
  /** the same for the blow that is coming at them */ comes?: Exchange;
  /** ticks since their own last blow went home. The recording ends such a swing on the spot */ since?: number; /** that blow, and how high it cut something off, if it did and that is only just over */ last?: Exchange; cut?: number;
  /** how far that swing would have got by now. It is drawn to its end, or the blade would stop dead in the man it felled */ after?: number;
  /** what comes is the paw of a great beast, with its whole weight behind it */ paw?: boolean;
  guard: number; /** how strongly the next one after that comes at them */ second?: number; /** below 1 while that one takes over from this one */ yields?: number; /** his own blow begins within the next ticks */ begins?: boolean;
  reaction: number;
  /** how much of the last hit he still feels, whatever comes at him next, from which side it was, and how hard */ hurt?: number; from?: number; hard?: number; /** ticks since */ felt?: number;
  facing: number;
  /** between the two as drawn, a little more than as recorded */ gap: number;
  height: number; /** how much of a dwarf the other one is, 0 to 1: aim, guard and eyes go lower */ short?: number;
  weight: number;
  focus: number;
  /** how far they stand on guard because an enemy is near, and how far they turn to that enemy */ ready: number; turn: number;
  /** steps back and to the left, to leave room between two fighters and between two of a crowd */ back: number; aside: number; away?: number;
  /** a number that stays the same through one blow, the own one and the one that comes, so each can be another kind of blow */ blow: number; theirs: number;
  /** what the one in front has in hand */ foe: string; /** the one the own blow lands on lies on the ground by then */ floored?: boolean;
  /** with two enemies in reach the feet stand between them: how far trunk and weapon turn back to the one they fight, and the shield to the other */ twist?: number; flank?: number;
  /** where the own shield has to stop, because an enemy's begins there: which way that is on the ground, and how far off. Up to six */ walls?: Float32Array;
  /** for one of the dead, when several of them have hold of the same man: how much of a swarm it is, and how far this one is in front of him, beside him, behind him or
      in the second row. left: he has it on his left. The same for the man himself, with who pulls at him from where, eight numbers of two each: which way, times how hard */ mob?: Mob; mobbed?: number; /** how little life he has left, 0 to 1 */ weak?: number; pulls?: Float32Array;
  /** sums while it is worked out */ own: number; sin: number; cos: number; sum: number;
}

export interface Mob { by: number; front: number; beside: number; behind: number; row: number; left: boolean }
const a = new Float32Array(POSE), b = new Float32Array(POSE), past = new Float32Array(POSE);
const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp;
/** How far ahead the end of a wind-up is looked for: the longest one there is, in ticks. */
const LEAD = 75;
/** Those who came to fight at arm's length. The rest only fight back when they are hit. */
const FIGHTERS = new Set(['footman', 'captain', 'shield', 'guard', 'knight', 'axeman', 'orc', 'troll', 'zombie', ...DWARF]);
const BOARDS = new Set(['footman', 'shield', 'guard']), ONGUARD = new Set<number>([ANIM.move, ANIM.strike, ANIM.shield, ANIM.sweep]), WALL = new Float32Array(18), FOES = new Float32Array(24), HERE = new Float64Array(2); let AT = new Float64Array(256);
/** Under fire a shield is braced while he stands and raised while he goes, and at a shuffle he changes between the two four times a second. So both turn to the same
 *  enemy, or he would spin to the archer and back each time. Only one whose shield is locked with others keeps his place in the block. */
export const shielded = (type: string | undefined, code: number, prog: number) => code === ANIM.wall && (type === 'guard' || type === 'shield' && !locked(code, prog));
/** Someone about to be looked at: slot, home or not, where, and how much an enemy still minds them. */
interface Near { slot: number; home: boolean; type: string; x: number; y: number; z: number; code: number; live: number; yaw: number; t: number; hp: number; sole: number }
/** A dog is told apart from the other animals: a man has to stoop to hit one. */
const foeOf = (b: { type?: string; animal?: string }) => b.animal === 'dog' ? 'dog' : String(movesLike(b.type));
/** A dwarf reaches no higher than his belt on a giant, but he stands on the same ground: with him it is enough if the soles are level, or the middles. */
const soles = (b: { dims: readonly number[] }, a: Float32Array) => a[1] - b.dims[0] - b.dims[1];
const kindOf = (e: Exchange) => ((e.tick * 7 + e.from * 5) >>> 0);
function look(d: Duel, yaw: number, w: number, gap: number, height: number, focus: number, short: number) {
  w += 1e-6; d.sin += Math.sin(yaw) * w; d.cos += Math.cos(yaw) * w; d.gap += gap * w; d.height += height * w; d.short! += short * w; d.sum += w;
  d.focus = Math.max(d.focus, focus);
}
export class Duels {
  private pool = new Map<number, Duel>();
  private latest = new Map<number, Exchange>();
  private next = new Map<number, Exchange>();
  private began = new Map<number, Exchange>();
  private home = new Map<number, Exchange>();
  /** Who winds up at the next frame. They are drawn at it a tick or two before the recording says so, and stay on guard meanwhile. */ private soon = new Set<number>();
  private active = new Map<number, Duel>();
  private people: Near[] = [];
  clear() { this.active.clear(); }
  get(slot: number) { return this.active.get(slot); }
  private member(slot: number) {
    let d = this.active.get(slot);
    if (d) return d;
    d = this.pool.get(slot);
    if (!d) {
      d = { guard: 0, reaction: 0, facing: 0, gap: 0, height: 0, weight: 0, focus: 0, ready: 0, turn: 0, back: 0, aside: 0, blow: 0, theirs: 0, foe: '', own: 0, sin: 0, cos: 0, sum: 0, walls: new Float32Array(18) };
      this.pool.set(slot, d);
    }
    d.guard = d.reaction = d.weight = d.focus = d.ready = d.turn = d.back = d.aside = d.away = d.own = d.sin = d.cos = d.sum = d.gap = d.height = d.short = 0;
    d.incoming = d.swing = d.lands = d.comes = d.after = d.hurt = undefined; d.floored = d.begins = false; d.second = 0; d.yields = 1;
    d.bite = undefined; d.paw = false; d.walls!.fill(9); d.twist = d.flank = 0; d.mob = undefined; d.mobbed = 0;
    this.active.set(slot, d);
    return d;
  }

  /** only: the one person to work out, when an earlier moment is walked through again for them alone. */
  prepare(r: Recording, ix: Index, tick: number, fi: number, only = -1, lead = LEAD) {
    this.active.clear();
    this.latest.clear();
    this.next.clear();
    this.began.clear();
    this.home.clear();
    this.soon.clear();
    const events = ix.exchanges;
    // Only one weapon and one shield per person. In a crowd, give the
    // closest contact in time priority over the next attacker's wind-up.
    for (let i = since(events, tick - 105); i < events.length; i++) {
      const e = events[i];
      if (e.bear) continue;
      if (e.tick > tick + lead) break;
      if (e.tick > tick) { if (e.result === 'windup' && e.tick < tick + 3) this.soon.add(e.from); if (e.result !== 'chop' && !this.next.has(e.from) && this.latest.get(e.from)?.result === 'windup') this.next.set(e.from, e); continue; }
      if (e.result === 'windup') this.began.set(e.from, e);
      if (e.result !== 'chop' && !(r.bodies[e.from]?.animal === 'dog' && clings(events, i, tick))) this.latest.set(e.from, e);
      if (e.result === 'hit') this.home.set(e.from, e);
    }
    // A blow that was broken off lands on nobody.
    for (const e of this.next.values()) if (e.result === 'windup') this.next.delete(e.from);
    // First everyone's own blow, then what comes at them: that turns nobody away from a blow they are in the middle of.
    for (let pass = 0; pass < 2; pass++) for (const e of this.latest.values()) {
      // Now and then the one who is hit is not the one it was meant for at first. The whole swing goes to the one it hits.
      this.meet(r, ix, tick, fi, e, this.next.get(e.from)?.to ?? e.to, pass, only);
    }
    // Whoever hit somebody may already be about the next blow. The last one is still felt to its end, or he who is knocked back would be let go in a single tick, half way over.
    for (const [from, e] of this.home) if (this.latest.get(from) !== e && tick - e.tick < 28 && !r.bodies[from]?.animal) this.meet(r, ix, tick, fi, e, e.to, 1, only);
    // Between a blow that is over and the next one on its way whoever has a shield comes back on guard, or what he does about the first would turn into the second in a single tick.
    for (const [slot, d] of this.active) if (d.second && !d.bite && !d.paw && BOARDS.has(r.bodies[slot].type ?? '')) { const k = 1 - (1 - smooth(d.guard - d.second, 0, .3)) * (1 - smooth(d.guard, .65, .9)); d.guard *= k; d.reaction *= k; d.yields = k; }
    for (const d of this.active.values()) { d.facing = Math.atan2(d.sin, d.cos); d.gap /= d.sum || 1; d.height /= d.sum || 1; d.short! /= d.sum || 1; }
    this.stand(r, ix, tick, fi, only);
    for (const [slot, d] of this.active) {
      d.begins = this.soon.has(slot); d.last = this.home.get(slot); d.since = d.last && tick - d.last.tick;
      d.turn = Math.max(d.weight, d.turn) * (1 - (d.mobbed ?? 0) * (1 - d.own)); // held from all sides he cannot spin round to each one that bites
      // Room to swing in: both give way by the same amount, so what they share stays half way between them.
      d.back = Math.min(.17, Math.max(d.away ?? 0, (1.24 - .16 * (DWARF.has(String(r.bodies[slot].type)) ? 1 : d.short!) /* his arms are short */ + (d.foe === 'warg' && DWARF.has(String(r.bodies[slot].type)) ? .3 : 0) /* and its head is half a metre ahead of it */ - d.gap) * .5)) * d.turn;
      d.gap += 2 * d.back;
    }
  }

  /** One exchange as it concerns the one who strikes (pass 0) or the one it is meant for (pass 1). to: the one it goes to. */
  private meet(r: Recording, ix: Index, tick: number, fi: number, e: Exchange, to: number, pass: number, only: number) {
    if (only >= 0 && (pass ? to : e.from) !== only) return;
    const age = tick - e.tick;
    const ready = e.result === 'windup';
    if (!ready && age > 72) return;
    const src = r.bodies[e.from], dst = r.bodies[to];
    // A blow that has landed is felt to its end, even if whoever gave it is cut down or thrown out of reach meanwhile.
    const felt = !!pass && e.result === 'hit', gone = !!src && !alive(src, tick), from = gone ? e.tick : tick;
    if (!src || !dst || gone && !(felt && alive(src, e.tick)) || !alive(dst, tick)) return;
    if (!pose(r, e.from, from, gone ? frameAt(r, from) : fi, a) || !pose(r, to, tick, fi, b)) return;
    const giant = Math.floor(a[8] + 1e-3) === ANIM.sweep;
    // A kick can end the fight several frames before the foot comes back down.
    const ended = !pass && e.result === 'hit' && (e.kick || (a[8] < 1 || age < 3) && pose(r, e.from, e.tick + 2, frameAt(r, e.tick + 2), past) && past[8] < 1.4);
    const p = ended ? .55 + age * .55 / clamp(e.tick - (this.began.get(e.from)?.tick ?? 0), 20, 40) : a[8] - (giant ? ANIM.sweep : ANIM.strike);
    if (ready && (p < 0 || p > .57 || age > 5 && p < .02)) return;
    // A club or a kick follows through where the other stood before being sent flying.
    if ((giant || e.kick) && !pass && !ready) { const at = frameAt(r, e.tick); if (!pose(r, e.from, e.tick, at, a) || !pose(r, to, e.tick, at, b)) return; }
    const dx = b[0] - a[0], dz = b[2] - a[2], far = hypot2(dx, dz), gap = felt ? Math.min(far, 1.85) : far;
    const bear = src.type === 'zombear'; // it reaches as far as it is long
    if (gap < .15 || gap > (giant ? 3 : bear ? 2.4 : 1.85) || !felt && Math.min(Math.abs(b[1] - a[1]), DWARF.has(foeOf(src)) || DWARF.has(foeOf(dst)) ? Math.abs(soles(dst, b) - soles(src, a)) : 9) > 1.1) return;
    const yaw = Math.atan2(dx, dz);
    const bite = src.animal === 'dog' && (ready || e.result === 'hit') && (ix.down.get(src.id) ?? Infinity) > tick
      ? dogPose(e, tick, p, gap) : undefined;
    const strength = ready ? smooth(p, .18, bear ? .44 : .52) : Math.max(bite?.hold ?? 0, 1 - (bear ? smooth(age, 12, 34) : e.result === 'hit' ? smooth(age, 6, 28) : smooth(age, 1, 19)));
    const kind = kindOf(this.began.get(e.from) ?? e);
    if (!pass) {
      if (!(p >= 0 && p < 1 && (ready || p > .45))) return;
      const attacker = this.member(e.from);
      attacker.swing = e; attacker.blow = kind; if (ended) attacker.after = p;
      attacker.lands = ready ? this.next.get(e.from) : e;
      // Between the last frame of a swing and the one after it the recording holds it still, just before it lands. It is drawn on, so the blade comes in at full speed.
      const left = ready && attacker.lands?.result === 'hit' ? attacker.lands.tick - tick : 9; if (left < 3 && pose(r, e.from, tick + left + 2, frameAt(r, tick + left + 2), past) && past[8] < 1.4) attacker.after = Math.max(p, .55 - left * .55 / clamp(tick + left - e.tick, 20, 40));
      const land = attacker.lands; attacker.floored = land?.result === 'hit' && pose(r, land.to, land.tick, frameAt(r, land.tick), past) && 1 - 2 * (past[3] * past[3] + past[5] * past[5]) < .6;
      const weight = ready ? .2 + smooth(p, 0, .3) * .8 : giant ? 1 - smooth(p, .85, 1) : 1 - smooth(age, 8, 26);
      look(attacker, yaw, weight * weight, gap, (b[1] - a[1]) * .5, weight, +DWARF.has(foeOf(dst)));
      attacker.own = weight; attacker.foe = foeOf(dst);
      attacker.weight = Math.max(attacker.weight, giant ? 0 : ready ? smooth(age, 0, 7) : 1 - smooth(age, 12, 25));
      return;
    }
    if (b[8] >= ANIM.down && b[8] < ANIM.down + 1 || strength <= 0) return;
    const target = this.member(to);
    if (felt && !bear && !bite) { const give = smooth(age, 0, 6) * strength; if (give >= (target.hurt ?? 0)) { target.hurt = give; target.from = kind; target.hard = e.bash ? 1.35 : 1; target.felt = age; } }
    if (e !== target.incoming) target.second = Math.max(target.second ?? 0, Math.min(strength, target.guard));
    if (strength >= target.guard) {
      target.incoming = e; target.theirs = kind;
      target.comes = !ready ? e : this.next.get(e.from)?.to === to ? this.next.get(e.from) : undefined;
      target.bite = bite; target.paw = bear;
      target.guard = strength;
      target.reaction = ready ? 0 : bear ? smooth(age, -1, 4) * (1 - smooth(age, 9, 30)) : smooth(age, 0, 6) * strength * (foeOf(src) === 'zombie' && e.result === 'hit' ? .4 : 1); // the dead have hold of him
    }
    if (!target.swing && strength > target.focus) target.foe = foeOf(src);
    // In the middle of a blow nobody spins round to one behind them.
    const spin = target.own ? 1 - target.own * (1 - smooth(-(Math.sin(yaw) * target.sin + Math.cos(yaw) * target.cos), -.2, .6)) : 1;
    look(target, yaw + Math.PI, strength * strength * spin * (1 - target.own) ** 2, gap, (a[1] - b[1]) * .5, strength, +DWARF.has(foeOf(src)));
    target.weight = Math.max(target.weight, giant ? strength * .5 : strength);
  }

  /** Puts one of the people down as number n of those looked at. False if there is nothing to look at. */
  private sees(r: Recording, ix: Index, m: BodyMeta, tick: number, fi: number, n: number) {
    if (!pose(r, m.slot, tick, fi, a)) return false;
    const code = Math.floor(a[8] + 1e-3);
    if (code === ANIM.hide || code === ANIM.climb) return false;
    const p = this.people[n] ??= { slot: 0, home: false, type: '', x: 0, y: 0, z: 0, code: 0, live: 0, yaw: 0, t: 0, hp: 1, sole: 0 };
    p.slot = m.slot; p.home = m.side === 'home'; p.type = foeOf(m); p.x = a[0]; p.y = a[1]; p.z = a[2]; p.code = code; p.t = a[8] - code; p.hp = a[9]; p.sole = soles(m, a); p.yaw = Math.atan2(2 * (a[3] * a[5] + a[6] * a[4]), 1 - 2 * (a[3] * a[3] + a[4] * a[4]));
    // They do not turn their back the moment the other one falls.
    p.live = code === ANIM.down ? 1 - smooth(tick - (ix.down.get(m.id) ?? tick), 14, 50) : 1;
    if (p.type === 'zombie') this.dead++;
    return true;
  }
  /** How many of those looked at are of the dead. */
  private dead = 0;
  /** Who has an enemy near enough to be on guard, and which way that is. All of it comes from the recording at this moment. */
  private stand(r: Recording, ix: Index, tick: number, fi: number, only: number) {
    const all = this.people, folk = peopleOf(r); let n = 0; this.dead = 0;
    if (only < 0) { for (const i of folk) { const m = r.bodies[i]; if (m.side && alive(m, tick) && this.sees(r, ix, m, tick, fi, n)) n++; } }
    // For one alone, nobody counts who is further off than anything here reaches: 4.2 m, or 1.75 to a man and as far again to the others who have hold of him.
    else if (whereabouts(r, only, tick, fi, HERE)) {
      const [x, z] = HERE; for (const i of folk) { const m = r.bodies[i]; if (m.side && alive(m, tick) && whereabouts(r, m.slot, tick, fi, HERE) && Math.abs(HERE[0] - x) < 4.3 && Math.abs(HERE[1] - z) < 4.3 && this.sees(r, ix, m, tick, fi, n)) n++; }
    }
    if (AT.length < n * 2) AT = new Float64Array(n * 4); for (let i = 0; i < n; i++) { AT[i * 2] = all[i].x; AT[i * 2 + 1] = all[i].z; }
    for (let i = 0; i < n; i++) {
      const p = all[i];
      if (only >= 0 && p.slot !== only || !FIGHTERS.has(p.type)) continue;
      if (!ONGUARD.has(p.code) && !shielded(p.type, p.code, p.t) && !DWARF.has(p.type) /* he lets go of it by degrees, see afoot() */) continue;
      const had = this.active.get(p.slot);
      // Hewing at a wall or a gate, they mind that.
      const mine = this.latest.get(p.slot);
      if (p.code === ANIM.strike && !had?.swing && !(mine && tick - mine.tick < 60) && !this.soon.has(p.slot)) continue;
      // A wind-up counts for the one it will land on, not for the one it was meant for, or they would turn as it lands.
      const aim = mine?.result === 'windup' ? this.next.get(p.slot)?.to ?? mine.to : mine?.to;
      let ready = 0, s = 0, c = 0, sum = 0, far = 0, high = 0, low = 0, best = 0, foe = '', ax = 0, az = 0, walls = 0, foes = 0;
      for (let j = 0; j < n; j++) {
        const dx = AT[j * 2] - AT[i * 2], dz = AT[j * 2 + 1] - AT[i * 2 + 1]; if (dx * dx + dz * dz > 17.7) continue; // nearly everybody is too far away
        const q = all[j]; if (q === p || !q.live) continue;
        const gap = hypot2(dx, dz);
        if (gap > 4.2 || gap < .01 || Math.min(Math.abs(q.y - p.y), DWARF.has(p.type) ? Math.abs(q.sole - p.sole) : 9) > 1.1) continue;
        if (q.home === p.home) {
          // Shoulder to shoulder, not one in the other.
          if (q.code !== ANIM.down && gap < .62) { const w = (.62 - gap) / gap * .4; ax -= dx * w; az -= dz * w; }
          continue;
        }
        const near = (1 - smooth(gap, 2.7, 4.2)) * q.live;
        // Each keeps to the own half of what lies between. Whoever cannot see to that, crouched or on the way up, is given the room.
        if (walls < 6 && gap < 1.6 && BOARDS.has(p.type) && BOARDS.has(q.type) && q.code !== ANIM.down) { WALL[walls * 3] = dx / gap; WALL[walls * 3 + 1] = dz / gap; WALL[walls++ * 3 + 2] = ONGUARD.has(q.code) || shielded(q.type, q.code, q.t) ? gap / 2 : gap - .75; }
        if (gap < 1.3 && !ONGUARD.has(q.code) && !shielded(q.type, q.code, q.t) && q.code !== ANIM.down && BOARDS.has(q.type)) { const w = (1.3 - gap) / gap; ax -= dx * w; az -= dz * w; }
        const theirs = this.latest.get(q.slot);
        // The one they are trading blows with counts for more than one who only stands closer.
        let w = Math.exp(-2.6 * gap) * near;
        if (mine && aim === q.slot) w *= 1 + 14 * (mine.result === 'windup' ? smooth(tick - mine.tick, -1, 10) : 1 - smooth(tick - mine.tick, 25, 85));
        if (theirs?.to === p.slot) w *= 1 + 6 * (theirs.result === 'windup' ? smooth(tick - theirs.tick, -1, 14) : 1 - smooth(tick - theirs.tick, 15, 70));
        ready = Math.max(ready, near);
        s += dx / gap * w; c += dz / gap * w; sum += w; far += gap * w; high += (q.y - p.y) * w; if (DWARF.has(q.type)) low += w;
        if (w > best) { best = w; foe = q.type; }
        if (gap < 1.9 && foes < 6) { FOES[foes * 4] = dx / gap; FOES[foes * 4 + 1] = dz / gap; FOES[foes * 4 + 2] = w; FOES[foes++ * 4 + 3] = (1 - smooth(gap, 1.3, 1.9)) * q.live; }
      }
      if (ready <= 0 || !sum) continue;
      const d = this.member(p.slot), yaw = Math.atan2(s, c);
      // Someone on the way past keeps going the way they go.
      const back = Math.max(0, tick - 14), moved = pose(r, p.slot, back, frameAt(r, back), past) ? hypot2(p.x - past[0], p.z - past[2]) / Math.max(1, tick - back) * 60 : 0;
      const ahead = moved > .3 ? ((p.x - past[0]) * Math.sin(yaw) + (p.z - past[2]) * Math.cos(yaw)) / (moved * (tick - back) / 60) : 1;
      const calm = Math.max(1 - smooth(moved, .8, 1.7), smooth(ahead, .2, .8));
      for (let j = 0; j < walls * 3; j++) d.walls![j] = WALL[j];
      d.ready = Math.max(ready, d.weight);
      if (p.code !== ANIM.sweep) d.turn = ready * calm;
      const k = d.focus;
      if (k) { d.facing = yaw + Math.atan2(Math.sin(d.facing - yaw), Math.cos(d.facing - yaw)) * k; d.gap += (far / sum - d.gap) * (1 - k); d.height += (high / sum * .5 - d.height) * (1 - k); d.short! += (low / sum - d.short!) * (1 - k); }
      else { d.facing = yaw; d.gap = far / sum; d.height = high / sum * .5; d.short = low / sum; d.foe = foe; }
      // Anyone else within reach is not shown the back: the feet stay between the two, only the trunk goes round, and the shield minds that one.
      let ox = 0, oz = 0;
      for (let j = 0; j < foes; j++) { const m = FOES[j * 4 + 3] * (1 - FOES[j * 4 + 2] / best); ox += FOES[j * 4] * m; oz += FOES[j * 4 + 1] * m; }
      const by = Math.min(1, hypot2(ox, oz)) * ready;
      if (by > .01 && p.code !== ANIM.sweep && p.type !== 'zombie') {
        const side = Math.atan2(ox, oz) - d.facing, to = Math.atan2(Math.sin(side), Math.cos(side)), sees = by * (1 - smooth(Math.abs(to), 2, 2.8));
        const half = THREE.MathUtils.clamp(to * .4, -.5, .5) * sees;
        d.facing += half; d.twist = -half; d.flank = THREE.MathUtils.clamp(to - half, -.4, .9) * sees;
      }
      const l = hypot2(ax, az), most = Math.min(1, .13 / (l || 1)) * ready;
      d.aside = (ax * Math.cos(d.facing) - az * Math.sin(d.facing)) * most;
      d.away = Math.max(0, -(ax * Math.sin(d.facing) + az * Math.cos(d.facing))) * most;
    }
    for (const d of this.active.values()) if (!d.ready) d.ready = d.weight;
    if (this.dead) this.swarm(r, ix, tick, fi, n, only);
  }

  /** Several of the dead on one man: each does what there is to do where it stands. The one in front goes for his neck, those beside him haul at his arms, one behind hangs
      on his shoulders, and whoever finds no room reaches over the others. Told by where they stand in the recording alone, so a jump shows the same. */
  private swarm(r: Recording, ix: Index, tick: number, fi: number, n: number, only: number) {
    const all = this.people;
    // Whether somebody is there and on his feet. When one alone is looked at, the others are not in the list.
    const up = (slot: number) => {
      if (only < 0) { for (let k = 0; k < n; k++) if (all[k].slot === slot && all[k].live === 1) return true; return false; }
      const m = r.bodies[slot]; if (m?.kind !== 'unit' || !m.side || !alive(m, tick) || !pose(r, slot, tick, fi, a)) return false;
      const code = Math.floor(a[8] + 1e-3); return code !== ANIM.hide && code !== ANIM.climb && (code !== ANIM.down || tick - (ix.down.get(m.id) ?? tick) <= 14);
    };
    for (let v = 0; v < n; v++) {
      const man = all[v]; if (!man.home || man.code === ANIM.down) continue;
      let m = 0, sum = 0;
      for (let i = 0; i < n && m < 12; i++) {
        const z = all[i]; if (z.type !== 'zombie' || z.code === ANIM.down || Math.abs(z.y - man.y) > .8) continue;
        const dx = z.x - man.x, dz = z.z - man.z, gap = hypot2(dx, dz); if (gap > 1.75 || gap < .15) continue;
        const e = this.latest.get(z.slot), to = e && (this.next.get(z.slot)?.to ?? e.to); if (to !== undefined && to !== man.slot && up(to)) continue; // busy with somebody else
        const h = PACK[m] ??= { of: z, gap: 0, at: 0, w: 0 }; h.of = z; h.gap = gap; h.at = Math.atan2(dx, dz) - man.yaw; h.at = Math.atan2(Math.sin(h.at), Math.cos(h.at)); h.w = 1 - smooth(gap, 1.35, 1.75); sum += h.w; m++;
      }
      const by = smooth(sum, 1.3, 2); if (by <= 0) continue;
      const his = this.active.get(man.slot); if (his) { his.mobbed = by; his.weak = clamp(1.15 - 1.3 * man.hp, 0, 1); (his.pulls ??= new Float32Array(8)).fill(0); }
      for (let i = 0; i < m; i++) {
        const h = PACK[i], far = Math.abs(h.at); let row = 0;
        for (let j = 0; j < m; j++) if (j !== i) { const o = PACK[j], off = Math.abs(Math.atan2(Math.sin(o.at - h.at), Math.cos(o.at - h.at))); row = Math.max(row, smooth(h.gap - o.gap, .1, .3) * (1 - smooth(off, .5, .95)) * smooth(h.gap, .95, 1.15)); }
        const front = 1 - smooth(far, .55, 1.05), behind = smooth(far, 2, 2.5), beside = 1 - front - behind;
        const d = this.active.get(h.of.slot); if (d) d.mob = { by: by * h.w, front: front * (1 - row), beside: beside * (1 - row), behind: behind * (1 - row), row, left: h.at > 0 };
        if (!his) continue;
        // It hangs back on him before each bite, and leans into him while it bites.
        const p = h.of.code === ANIM.strike ? h.of.t : 0, hauls = .45 + .55 * smooth(p, .05, .3) * (1 - smooth(p, .38, .52)) + .3 * smooth(p, .55, .62) * (1 - smooth(p, .8, .95)), w = h.w * (1 - row) * hauls, P = his.pulls!, k = h.at > 0 ? 0 : 2;
        P[k] += Math.sin(h.at) * w * beside; P[k + 1] += Math.cos(h.at) * w * beside; P[4] += Math.sin(h.at) * w; P[5] += Math.cos(h.at) * w; P[6] = Math.max(P[6], behind * w); P[7] = Math.max(P[7], front * w);
      }
    }
  }
}

/** The ones round one man, while it is worked out. */
const PACK: { of: Near; gap: number; /** which way they are from him, from where he faces */ at: number; w: number }[] = [];
const face = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
export function faceOpponent(d: Duel, q: THREE.Quaternion, feet: THREE.Vector3) {
  // Do not let the physics capsule's push impulse spin a planted torso.
  q.slerp(face.setFromAxisAngle(up, d.facing), d.turn);
  const s = Math.sin(d.facing), c = Math.cos(d.facing);
  feet.x += c * d.aside - s * d.back;
  feet.z += -s * d.aside - c * d.back;
}
