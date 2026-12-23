// A troll with something missing. Without its club arm it swings the other fist, with a longer step and the whole
// back behind it, for it has to reach as far as the club did. Without a leg it lies on its belly and hauls itself on
// by its arms: every hand stays where it was put down until the body has gone past it. To strike it gets up on its
// knees. All of it follows from the recorded way, so any tick looks the same however it was reached.
import * as T from 'three';
import { ANIM, HZ, QP, QS, STRIDE, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, type Recording } from '../recording.ts';
import { SUNK, tornOff, type Loss } from './creatureLimbs.ts';
import { OverPose } from './overWall.ts';
import { GL, GR, HP, HW, HY, LA, LE, LH, LK, LX, LY, LZ, OW, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY, WL, WR } from './people.ts';

const { clamp, lerp: mix } = T.MathUtils, PI = Math.PI;
const ease = (u: number) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, seg = (v: number, a: number, b: number) => ease((v - a) / (b - a));
const HIP = .84, HITS = .55;
/** Metres hauled for one turn of both hands, the part of it a hand is down, and how far ahead of the hips it is put down, in lengths of the body. */
const TURN = 1.4, HELD = .62, AHEAD = .74, BACK = -.2, WIDE = .33;

interface Trail { from: number; /** metres gone at every recorded frame since */ d: number[] }
const trails = new WeakMap<Recording, Map<string, Trail>>();
/** The way it has hauled itself since it lost the leg. */
function trail(r: Recording, b: BodyMeta, tick: number): Trail {
  let all = trails.get(r); if (!all) trails.set(r, all = new Map()); let w = all.get(b.id);
  if (!w || w.from >= r.frames.length || Math.abs(r.frames[w.from].tick - tick) > 6) { let i = 0; while (i < r.frames.length - 1 && r.frames[i + 1].tick <= tick) i++; all.set(b.id, w = { from: i, d: [0] }); }
  for (let i = w.from + w.d.length, o = b.slot * STRIDE; i < r.frames.length && b.slot < r.frames[i].n; i++) { const p = r.frames[i - 1].xf, q = r.frames[i].xf; w.d.push(w.d[w.d.length - 1] + Math.hypot(q[o] - p[o], q[o + 2] - p[o + 2]) / QP); }
  return w;
}
const at = [0, 0, 0, 0];
/** Where it was after so many metres: x, y, z and the way it faced. */
function spot(r: Recording, b: BodyMeta, w: Trail, d: number) {
  let lo = 0, hi = w.d.length - 1; while (hi - lo > 1) { const m = lo + hi >> 1; if (w.d[m] <= d) lo = m; else hi = m; }
  const u = hi > lo && w.d[hi] > w.d[lo] ? clamp((d - w.d[lo]) / (w.d[hi] - w.d[lo]), 0, 1) : 0, o = b.slot * STRIDE, p = r.frames[w.from + lo].xf, q = r.frames[w.from + hi].xf;
  const way = (f: ArrayLike<number>) => Math.atan2(2 * (f[o + 3] * f[o + 5] + f[o + 6] * f[o + 4]), f[o + 6] ** 2 + f[o + 5] ** 2 - f[o + 3] ** 2 - f[o + 4] ** 2), a = way(p), by = way(q) - a;
  at[3] = a + Math.atan2(Math.sin(by), Math.cos(by)) * u; const extra = Math.min(0, d);
  at[0] = mix(p[o], q[o], u) / QP + Math.sin(at[3]) * extra; at[1] = mix(p[o + 1], q[o + 1], u) / QP; at[2] = mix(p[o + 2], q[o + 2], u) / QP + Math.cos(at[3]) * extra; return at;
}
const gone = (r: Recording, w: Trail, tick: number) => { const T0 = (k: number) => r.frames[w.from + k].tick; let lo = 0, hi = w.d.length - 1; while (hi - lo > 1) { const i = lo + hi >> 1; if (T0(i) <= tick) lo = i; else hi = i; } return hi > lo ? mix(w.d[lo], w.d[hi], clamp((tick - T0(lo)) / (T0(hi) - T0(lo)), 0, 1)) : w.d[lo]; };
const over = new T.Quaternion(), side = new T.Vector3(1, 0, 0), inv = new T.Matrix4(), one = new T.Vector3(1, 1, 1), hand = new T.Vector3(), next = new T.Vector3(), HAND = [0, 0];
/** Of the last twenty ticks, how many it was up to strike, or stood still. */
function upright(r: Recording, b: BodyMeta, w: Trail, tick: number) {
  const o = b.slot * STRIDE, WINDOW = 20; let sum = 0, all = 0;
  for (let i = w.from + w.d.length - 1; i >= w.from; i--) {
    const from = Math.max(r.frames[i].tick, tick - WINDOW), to = Math.min(tick, r.frames[i + 1]?.tick ?? Infinity); if (r.frames[i].tick < tick - WINDOW - 6) break; if (to <= from) continue;
    const code = Math.floor(r.frames[i].xf[o + 8] * 2 / QS + 1e-3), k = Math.max(1, i - w.from), v = (w.d[k] - w.d[k - 1] || 0) * HZ / Math.max(1, r.frames[w.from + k]?.tick - r.frames[w.from + k - 1]?.tick || 1);
    all += to - from; if (code === ANIM.strike || code === ANIM.sweep || code === ANIM.shield || v < .06) sum += to - from;
  }
  return all ? ease(sum / all) : 1;
}
/** The way of the fist or the club from the knees, for the right hand: sideways, up, ahead, and the wrist. */
const REST = [-.34, .5, .4, .5], HIGH = [-.26, 1.42, -.1, .35], HIT = [-.06, .5, 1.15, 1.35], LOW = [-.05, .12, .98, 1.1];
export class LamePose extends OverPose {
  private low = 0; private beat = 0; private sway = 0; private strain = 0; private missing = 0; private readonly wrist = [0, 0]; private live = 0; private hands = true;
  /** The pose of a troll that has lost a leg, or nothing. `place` and `turn` are where its feet would be. */
  at(r: Recording, b: BodyMeta, ls: readonly Loss[], tick: number, place: T.Vector3, turn: T.Quaternion, K: number, flop: number, code: number, p: number, seed: number): this | undefined {
    const first = ls.find(l => l.off[0] === 'l'); if (!first) return;
    const w = trail(r, b, first.tick), d = gone(r, w, tick), up = upright(r, b, w, tick), v = clamp((d - gone(r, w, tick - 10)) * HZ / 10 / .3, 0, 1), armed = (s: number) => !ls.some(l => l.off === (s < 0 ? 'armR' : 'armL'));
    this.missing = ls.reduce((a, l) => a | (l.off === 'legL' ? 1 : l.off === 'legR' ? 2 : 0), 0); this.live = 1 - flop;
    this.into = ease(first.old ? 1 : (tick - first.tick) / 20) * (1 - flop); this.low = up; this.beat = d / TURN; this.hands = armed(-1) && armed(1);
    const swings = code === ANIM.strike || code === ANIM.sweep, load = swings ? seg(p, 0, .4) * (1 - seg(p, .47, HITS)) : 0, fall = swings ? seg(p, .44, HITS + .01) * (1 - seg(p, .78, 1)) : 0;
    this.strain = fall - load * .5; this.sway = 0; const main = armed(-1) ? -1 : 1, back = mix(BACK, .12 * fall, up) * K;
    inv.compose(place, turn, one).invert(); HAND[0] = HAND[1] = 0;
    for (const s of [-1, 1]) {
      const out = s < 0 ? this.right : this.left; if (!armed(s)) { out.set(s * .3, .5, .2); continue; }
      const alone = !armed(-s), round = d / TURN + (s > 0 && !alone ? .5 : 0), n = Math.floor(round), f = round - n, put = (n - (s > 0 && !alone ? .5 : 0)) * TURN;
      const down = (to: T.Vector3, dist: number, more: number) => { const q = spot(r, b, w, dist), c = Math.cos(q[3]), z = Math.sin(q[3]), l = s * WIDE * K, a = (AHEAD + BACK) * K + more; return to.set(q[0] + c * l + z * a, 0, q[2] - z * l + c * a); };
      down(hand, put, 0); let air = 0;
      if (f > HELD) { const u = (f - HELD) / (1 - HELD); down(next, d, (1 - f) * TURN); hand.lerp(next, ease(u)); air = Math.sin(PI * u) * v; }
      hand.y = place.y; hand.applyMatrix4(inv).divideScalar(K); hand.y = .085 + .16 * air; HAND[s < 0 ? 0 : 1] = air;
      out.set(hand.x, hand.y, hand.z);
      const club = s < 0; let wr = club ? clamp(Math.atan2(out.z - .25, .4) + .12, -.2, 1.2) : -.7 * (1 - air);
      if (up > 0) { // on its knees: one hand is for the blow, the other holds it up
        const q = [0, 0, 0, 0];
        if (s === main) {
          const cock = seg(p, 0, .42), hit = seg(p, .44, HITS + .005) , sunk = seg(p, HITS, .66), rest = seg(p, .8, 1);
          for (let i = 0; i < 4; i++) q[i] = swings ? mix(mix(mix(mix(REST[i], HIGH[i], cock), HIT[i], hit), LOW[i], sunk), REST[i], rest) : REST[i] + (i === 1 ? .02 * Math.sin(tick * .05 + seed * 9) : 0);
          if (code === ANIM.sweep) { const a = mix(-1.9, 1.15, seg(p, .42, .7)) * (1 - rest), g = cock * (1 - rest), y = .78 - .12 * hit; q[0] = mix(REST[0], -.12 + .6 * Math.sin(a), g); q[1] = mix(REST[1], y, g); q[2] = mix(REST[2], .15 + .75 * Math.cos(a), g); q[3] = mix(REST[3], 1.2, g); }
          if (s > 0) { q[0] = -q[0]; q[3] = -.1; }
        } else { q[0] = s * .33; q[1] = .5 - .38 * fall; q[2] = .22 + .38 * fall; q[3] = -.6 * fall; }
        out.set(mix(out.x, q[0], up), mix(out.y, q[1], up) + .12 * Math.sin(PI * up), mix(out.z, q[2] + back / K, up)); wr = mix(wr, q[3], up);
      }
      this.wrist[s < 0 ? 0 : 1] = wr;
      out.z -= back / K;
    }
    this.sway = (HAND[0] - HAND[1]) * (1 - up); this.shift = back / K; return this;
  }
  /** It dies as low as it was: from its knees or its arms on to its face, over the hips, and they only go down. `place` is where it knelt and `turn` the way it faced. */
  sinks(r: Recording, b: BodyMeta, down: number, place: T.Vector3, turn: T.Quaternion, floor: number, K: number, seed: number, since: number): this {
    const i = b.slot * STRIDE + 8, last = r.frames[Math.max(0, frameAt(r, down) - 1)].xf[i] * 2 / QS, code = Math.floor(last + 1e-3); // in the middle of a blow, too
    this.at(r, b, tornOff(r, b.id, down), down, place, turn, K, 0, code, last - code, seed); const by = seg(since, 0, SUNK), tip = by * PI / 2, was = mix(.215, .5, this.low), leg = (HIP + (was - HIP) * (1 - by)) * K, back = this.shift * (1 - by);
    hand.set(0, 0, 1).applyQuaternion(turn); place.addScaledVector(hand, mix(this.shift, -.06 * K, by) - leg * Math.sin(tip) - back * Math.cos(tip));
    place.y = floor + mix(was, .17, by) * K - leg * Math.cos(tip) + back * Math.sin(tip); turn.multiply(over.setFromAxisAngle(side, tip)); this.into = 1 - by; return this;
  }
  private shift = 0;
  /** How often a hand has taken hold and pulled so far. */
  get pulls() { return this.beat * (this.hands ? 2 : 1); }
  apply(J: Float32Array) {
    const { into, low: up, strain, missing } = this, to = (i: number, v: number) => { J[i] += (v - J[i]) * into; }, roll = Math.sin(this.beat * 2 * PI) * (1 - up), pull = Math.sin(this.beat * 4 * PI) * (1 - up);
    // On its belly with the chest held up by the arms, or up on its knees with the back thrown into the blow.
    to(HY, mix(.215 + .015 * pull, .5 - .05 * Math.max(0, strain), up) - HIP); to(OX, 0); to(OZ, this.shift); to(OW, 0);
    to(TP, mix(1.17 - .05 * pull, .16 + .86 * strain, up)); to(TR, .1 * roll); to(TY, .16 * this.sway); to(HP, mix(-1.02, -.1 - .3 * Math.max(0, strain), up)); to(HW, -.14 * roll);
    to(RX, -.1); to(LX, -.1); to(RE, -.3); to(LE, -.3); to(RZ, -.12); to(LZ, .12); to(RY, 0); to(LY, 0); to(WR, this.wrist[0]); to(WL, this.wrist[1]); to(GR, 0); to(GL, 0);
    for (const [hip, knee, foot, bit, s] of [[RH, RK, RA, 2, -1], [LH, LK, LA, 1, 1]]) {
      const cut = missing & bit, kick = Math.sin(this.beat * 2 * PI + s) * (1 - up);
      to(hip, mix(1.34 + (cut ? .16 : .06) * kick, cut ? -.02 : .04, up)); to(knee, mix(cut ? .1 : .2 + .16 * Math.max(0, kick), 1.52, up)); to(foot, .7);
    }
  }
}
/** On both legs without the club: guard, a hook or a hammer blow with the left. `J` holds what it would do with the club. */
export function leftFist(J: Float32Array, ls: readonly Loss[], code: number, p: number, tick: number, seed: number) {
  if (!ls.some(l => l.off === 'armR')) return;
  J[GR] = J[GL] = 0; const strike = code === ANIM.strike, sweep = code === ANIM.sweep, sway = Math.sin(tick * .05 + seed * 9);
  // The stump works along with whatever the shoulders do.
  J[RX] = -.25 + .12 * sway; J[RZ] = -.2; J[RY] = 0; J[RE] = -.3;
  if (!strike && !sweep) return;
  const load = seg(p, .02, .4), hit = seg(p, .42, HITS), rest = seg(p, .76, 1), w = load * (1 - rest), on = hit * (1 - rest), k = (i: number, a: number, b: number) => { J[i] = mix(J[i], mix(a, b, hit), w); };
  const tip = sweep ? .5 : .82; k(TP, -.22, tip); k(TY, .62, sweep ? -.95 : -.42); k(TR, .06, -.08); k(HP, .1, -.45); k(HW, -.4, sweep ? .6 : .25);
  J[OX] = 0; J[OW] = 0; J[OZ] = -.08 * w * (1 - hit) + .36 * on;
  k(RH, -.1, .5); k(RK, .4, .35); k(LH, -.12, -.72); k(LK, .3, .72); J[HY] = mix(J[HY], -.05, w);
  if (sweep) { k(LX, -.9, -1.95); k(LZ, 1.45, .12); k(LE, -1.15, -.22); }
  else { k(LX, -2.75, -1.9); k(LZ, .35, -.05); k(LE, -1.35, -.12); }
  k(LY, 0, 0); k(WL, -.1, .1); k(RX, .5, .9);
}
