// Where a dog or a bear puts its paws. The recording says where the body is. From that, each paw is
// planted on one spot of the yard, lifted when its turn comes, and swung to where the body will be.
// Everything is worked out from recorded frames with checkpoints, so any tick can be drawn from cold.
import { MathUtils } from 'three';
import { HZ, QP, QQ, STRIDE, type Frame } from '../../sim/tune.ts';
import type { Beast } from './beastRig.ts';
import { inward, shorter } from './beastLame.ts';

const { clamp, lerp } = MathUtils, ss = MathUtils.smoothstep;
const frac = (v: number) => v - Math.floor(v), near = (v: number) => v - Math.round(v);
const turnBy = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));

/** For each gait: the moment in the stride each paw comes down (left fore, right fore, left hind, right hind). */
const BEATS: Record<Beast, number[][]> = {
  // Walk: one paw at a time, hind before fore on the same side. Trot: diagonal pairs.
  // Gallop: round the body, hind, hind, fore, fore, then all four in the air.
  dog: [[.24, .74, 0, .5], [.5, .985, 0, .5], [.52, .37, 0, .12]],
  bear: [[.24, .74, 0, .5], [.24, .74, 0, .5], [.44, .56, 0, .11]],
  // However fast it goes, it walks. It is far too heavy to leave the ground.
  dornak: [[.25, .75, 0, .5], [.25, .75, 0, .5], [.25, .75, 0, .5]],
  // The same bounding gallop, broken: the bare foreleg comes down late and short.
  zombear: [[.3, .74, 0, .47], [.3, .74, 0, .47], [.7, .47, 0, .11]],
};
/** 0 walk, 1 trot, 2 gallop, and anything between. A bear keeps to its long four-beat walk at every speed it has in a yard, and goes straight from that to a gallop. */
export const gaitAt = (kind: Beast, v: number) => kind === 'dornak' ? ss(v, 1.6, 2.6) : kind === 'dog' ? ss(v, 1.35, 1.95) + ss(v, 3.05, 3.9) : kind === 'bear' ? 2 * ss(v, 2.7, 3.4) : 2 * ss(v, 1.55, 2.25);
const three = (g: number, w: number, t: number, l: number) => g < 1 ? lerp(w, t, g) : lerp(t, l, g - 1);
/** Metres covered by one full stride. Both the stride and its pace grow with speed. */
export const strideAt = (kind: Beast, v: number, g: number) => kind === 'dornak' ? 1.2 + .5 * v : kind === 'dog'
  ? three(g, .5 + .4 * v, .66 + .23 * v, .78 + .215 * v) : three(g, .78 + .46 * v - (kind === 'bear' ? .16 * Math.max(0, v - 1.3) : 0), .8 + .46 * v, 1.05 + .33 * v);
/** Share of the stride a paw spends on the ground. */
export const dutyAt = (kind: Beast, g: number, v = 0) => kind === 'dornak' ? lerp(.72, .56, g) : kind === 'dog' ? three(g, .62, .43, .27) : three(g, .64 - (kind === 'bear' ? .08 * ss(v, 1.3, 2.4) : 0), .6, .37);
const landAt = (kind: Beast, leg: number, g: number) => {
  const [w, t, l] = BEATS[kind], k = Math.min(1, Math.floor(g)), from = [w, t, l][k][leg];
  return from + near([w, t, l][k + 1][leg] - from) * (g - k);
};

// State of one animal: x z yaw | velocity | turning | gait | phase of the stride | pull (speeding up) |
// then for each paw: phase, in the air, phase at lift-off, x z of the last spot, x z of the next, seconds since it last came down,
// heading of the last spot, heading of the next.
const HEAD = 10, LEG = 10, SIZE = HEAD + 4 * LEG;
const PX = 0, PZ = 1, YAW = 2, VX = 3, VZ = 4, SPIN = 5, GAIT = 6, PHASE = 7, PULL = 8, BACK = 9;
const EVERY = 64;
/** The fastest an animal turns, in radians a second. A body knocked about in the recording can spin faster. */
const TURN: Record<Beast, number> = { dog: 7.3, bear: 7.3, dornak: 7.3, zombear: 3.6 };
/** Share of what is left of a turn that is made from one recorded frame to the next. A heavy body comes round slowly and ignores a wobble. */
const COME: Record<Beast, number> = { dog: .55, bear: .24, dornak: .5, zombear: .3 };
/** How far one of two dead bears hangs back in a run, in metres, and how fast it drops back and closes up again. */
const TRAIL = .7, CLOSE = 2.2;
export interface Steps { yaw: number; /** metres it is drawn behind its recorded place */ back: number; speed: number; gait: number; phase: number; spin: number; pull: number; /** speed across the body, to its left */ side: number; paw: { x: number; z: number; /** 0 to 1 through the swing, or -1 on the ground */ air: number; /** 0 to 1 through the stance */ stand: number; /** the same as it was lifted */ left: number; /** seconds since it last came down */ since: number; /** the way it points */ yaw: number }[] }

export class PawTrack {
  private s = new Float64Array(SIZE);
  private work = new Float64Array(SIZE);
  private marks: Float64Array[] = [];
  private frame = -1;
  /** Which paws stood in the last picture, one bit each. */
  stood = 15;
  private origin?: Frame;
  /** The legs it has lost and when, one bit each, and which of them were gone at the moment that is being worked out. */
  gone: readonly { bit: number; tick: number }[] = []; private less = 0;
  private lacks(tick: number) { this.less = 0; for (const g of this.gone) if (g.tick <= tick) this.less |= g.bit; }
  readonly out: Steps = { yaw: 0, back: 0, speed: 0, gait: 0, phase: 0, spin: 0, pull: 0, side: 0, paw: [0, 1, 2, 3].map(() => ({ x: 0, z: 0, air: -1, stand: 0, left: 0, since: 0, yaw: 0 })) };
  private kind: Beast; private home: readonly { x: number; z: number }[]; private hip: number; private seed: number; /** how long its stride is beside another of its kind, so that two that run together fall out of step */ private reach = 1; private trail: number;
  constructor(kind: Beast, home: readonly { x: number; z: number }[], hip: number, seed: number, /** hangs back in a run */ trails = false) { this.trail = trails ? TRAIL : 0; this.kind = kind; this.home = home; this.hip = hip; this.seed = seed; if (kind === 'zombear') this.reach = .97 + .06 * seed; }

  private spot(s: Float64Array, leg: number, x: number, z: number, yaw: number, ahead: number, to: number) {
    const h = this.home[leg], sin = Math.sin(yaw), cos = Math.cos(yaw), v = Math.hypot(s[VX], s[VZ]), g = s[GAIT];
    // At speed the paws land closer to the middle line.
    const narrow = 1 - ss(v, .3, 2.2) * (this.kind === 'dornak' ? .1 : this.kind === 'dog' ? .34 : .22) - .1 * Math.max(0, g - 1), k = v > .01 ? ahead / v : 0;
    // Turning, a dog throws its forepaws ahead into the bend, the outer one across the inner. No further than a leg may stand sideways.
    const side = h.x * narrow * inward(this.less, leg) + (this.kind === 'dog' && leg < 2 ? clamp(h.z * s[SPIN] * k, -.26 * this.hip, .26 * this.hip) : 0);
    s[to] = x + side * cos + h.z * sin + s[VX] * k;
    s[to + 1] = z - side * sin + h.z * cos + s[VZ] * k;
  }
  private settle(s: Float64Array, x: number, z: number, yaw: number) {
    s.fill(0);
    s[PX] = x; s[PZ] = z; s[YAW] = yaw; s[PHASE] = this.seed;
    for (let i = 0; i < 4; i++) {
      const o = HEAD + i * LEG;
      this.spot(s, i, x, z, yaw, 0, o + 3); s[o + 7] = 9;
      s[o + 5] = s[o + 3]; s[o + 6] = s[o + 4]; s[o + 8] = s[o + 9] = yaw;
      s[o] = Math.min(.6, frac(this.seed - landAt(this.kind, i, 0)));
    }
  }
  /** Moves the state on by `dt` seconds, the body going in a straight line to x, z. Rates are read once at the start, so part of a step lies exactly on the way to the whole. */
  private advance(s: Float64Array, x: number, z: number, yaw: number, dt: number) {
    if (this.trail) {
      const b = s[BACK], sin = Math.sin(s[YAW]), cos = Math.cos(s[YAW]), fast = dt ? Math.hypot(x - s[PX] - b * sin, z - s[PZ] - b * cos) / dt : 0;
      const to = b + clamp(this.trail * ss(fast, 2.6, 4.2) - b, -CLOSE * dt, CLOSE * .5 * dt); x -= to * sin; z -= to * cos; s[BACK] = to;
    }
    const x0 = s[PX], z0 = s[PZ], dx = x - x0, dz = z - z0, step = Math.hypot(dx, dz), turn = clamp(turnBy(yaw - s[YAW]) * COME[this.kind], -TURN[this.kind] * dt, TURN[this.kind] * dt);
    if (step > 1.2 || dt > .5) { this.settle(s, x, z, yaw); return; }
    const v = Math.hypot(s[VX], s[VZ]), g = s[GAIT], duty = dutyAt(this.kind, g, v), size = this.hip, own = this.reach * shorter(this.less), slow = 1 - ss(v, .12, .4);
    const stride = own * strideAt(this.kind, v, g), rate = v > .06 ? v / stride : 0;
    const yaw0 = s[YAW], vx = s[VX], vz = s[VZ], spin = s[SPIN], tx = dt ? dx / dt : 0, tz = dt ? dz / dt : 0, ts = dt ? turn / dt : 0;
    // Speed and gait ease towards what the body does. `now` sets them for a moment within the step,
    // so the spot a paw is aimed at moves smoothly and it lands exactly there.
    let half = 0, pace = 0;
    const now = (t: number) => {
      const e = Math.exp(-t / .11);
      s[VX] = tx + (vx - tx) * e; s[VZ] = tz + (vz - tz) * e; s[SPIN] = ts + (spin - ts) * e;
      const w = Math.hypot(s[VX], s[VZ]), h = gaitAt(this.kind, w), length = own * strideAt(this.kind, w, s[GAIT] = h + (g - h) * Math.exp(-t / .16));
      pace = w / length;
      half = dutyAt(this.kind, s[GAIT], w) * length * .5 * ss(w, .1, .78);
    };
    // No swing lasts longer than this, however slow the body goes. In a sharp turn the steps are quick.
    const least = (1 + Math.min(1, Math.abs(spin) * .3)) / (this.kind === 'dornak' ? .72 : this.kind === 'dog' ? three(g, .46, .32, .3) : three(g, this.kind === 'bear' ? .58 : .64, .55, .48));
    // Only a trot and a gallop take both paws of a pair off the ground, and not a bear's while it slows down.
    const brakes = g < .4 || this.kind !== 'dog' && (s[PULL] < -.3 || g < 1.2);
    const heavy = this.kind === 'bear' && g < .4;
    // Nor much shorter, so a paw that lifts late does not fly.
    const slack = heavy ? Math.max(least, Math.min(least * 2, rate / (1 - duty))) : least; // a bear at speed swings every paw as fast, whenever it left the ground
    const swing = (rate: number, from: number) => clamp(rate, (1 - from) * slack, (1 - from) * least * 2);
    let flying = 0, gone = 0, worst = -1, far = 1, fresh = 1, landing = 0;
    for (let i = 0; i < 4; i++) {
      const o = HEAD + i * LEG; if (this.less >> i & 1) continue;
      if (s[o + 1]) { const u = (s[o] - s[o + 2]) / (1 - s[o + 2]); flying |= 1 << i; fresh = Math.min(fresh, u); if (heavy && u > .8) landing |= 1 << i; continue; }
      // A paw the body has turned away from steps round after it, and does not twist on its spot.
      let off = Math.abs(turnBy(yaw0 - s[o + 8])) / .3;
      if (slow >= .5) { this.spot(s, i, x0, z0, yaw0, 0, o + 5); off = Math.max(off, Math.hypot(s[o + 5] - s[o + 3], s[o + 6] - s[o + 4]) / (size * .085)); }
      if (off > far) { far = off; worst = i; }
    }
    s[PHASE] += rate * dt;
    /** How far a paw trails behind the place under its shoulder or hip, along the way the body goes. */
    const behind = (i: number) => ((x0 + this.home[i].z * Math.sin(yaw0) - s[HEAD + i * LEG + 3]) * dx + (z0 + this.home[i].z * Math.cos(yaw0) - s[HEAD + i * LEG + 4]) * dz) / step;
    for (let i = 0; i < 4; i++) {
      const o = HEAD + i * LEG, air = s[o + 1] > 0; if (this.less >> i & 1) { this.spot(s, i, x, z, yaw0 + turn, 0, o + 3); s[o] = .3; s[o + 1] = 0; s[o + 7] += dt; s[o + 8] = yaw0 + turn; continue; }
      // Drift towards this gait's place in the stride without ever running backwards.
      const want = near(s[PHASE] - rate * dt - landAt(this.kind, i, g) - s[o]);
      const hurry = clamp(1 + want * 2.6, .5, 1.75);
      let r = rate * hurry;
      if (air) r = swing(r, s[o + 2]);
      let lift = duty;
      if (!air) {
        const pair = (flying & ~landing | gone) & 1 << (i ^ 1), side = (x0 - s[o + 3]) * Math.cos(yaw0) - (z0 - s[o + 4]) * Math.sin(yaw0) + this.home[i].x;
        // Standing about, one paw at a time steps back under the body. In a sharp turn the legs are stretched sideways, and step round in pairs.
        if (i === worst && !flying || !pair && (Math.abs(side) > size * .3 || Math.abs(turnBy(yaw0 - s[o + 8])) > .55)) { lift = s[o]; gone |= 1 << i; }
        else if (slow > .5) { r = 0; lift = 2; }
        else if (step > 1e-6) {
          // On the move, a leg stretched to its end must go.
          const most = Math.max(size * (this.kind === 'bear' ? .53 : .5), duty * stride * .54);
          const back = behind(i), last = heavy && !((flying | gone) & 1 << (i ^ 1)) && behind(i ^ 1) > back; // of two that are due, the one further back goes first
          // A walking bear lifts one heavy paw at a time: the next waits until the last is on its way down.
          lift = pair && brakes && back < most * (heavy ? 1.1 : 1) || heavy && (last || fresh < .3) && back < most ? 2 : Math.min(duty, s[o] + r * Math.max(0, (most - back) * dt / step));
        }
      }
      let left = dt, phase = s[o];
      s[o + 7] += dt;
      // At most one lift and one landing fit in a step.
      for (let turnover = 0; turnover < 2 && left > 0; turnover++) {
        const goal = s[o + 1] ? 1 : Math.max(phase, lift), need = r > 0 ? (goal - phase) / r : goal > phase ? Infinity : 0;
        if (need > left) { phase += r * left; break; }
        left -= need;
        const u = 1 - left / dt;
        if (s[o + 1]) {
          now(u * dt);
          this.spot(s, i, x0 + dx * u, z0 + dz * u, yaw0 + turn * u, half, o + 3);
          s[o + 1] = 0; phase = 0; s[o + 7] = left; s[o + 8] = yaw0 + turn * u;
        } else {
          // A paw that was held back still takes its time through the air.
          s[o + 1] = 1; phase = Math.min(goal, duty + .1); s[o + 2] = phase;
          r = swing(r, phase);
        }
      }
      s[o] = phase;
      if (s[o + 1]) {
        // Aim for where the body will be when this paw comes down.
        now(dt);
        const wait = (1 - phase) / swing(pace * hurry, s[o + 2]);
        this.spot(s, i, x + s[VX] * wait, z + s[VZ] * wait, yaw0 + turn + clamp(s[SPIN] * wait, -.8, .8), half, o + 5);
        s[o + 9] = yaw0 + turn + clamp(s[SPIN] * wait, -.8, .8);
      }
    }
    s[PX] = x; s[PZ] = z; s[YAW] = yaw0 + turn;
    now(dt);
    if (dt > 0) s[PULL] += ((Math.hypot(s[VX], s[VZ]) - v) / dt - s[PULL]) * (1 - Math.exp(-dt / .14));
  }

  at(frames: Frame[], slot: number, fi: number, tick: number): Steps {
    const o = slot * STRIDE;
    if (this.origin !== frames[0]) { this.origin = frames[0]; this.frame = -1; this.marks.length = 0; }
    const place = (f: Frame, use: (x: number, z: number, yaw: number) => void) => {
      const q = f.xf, y = q[o + 4] / QQ, w = q[o + 6] / QQ, qx = q[o + 3] / QQ, qz = q[o + 5] / QQ;
      // Heels over head there is no heading. It keeps the one it had.
      use(q[o] / QP, q[o + 2] / QP, this.frame > 0 && qx * qx + qz * qz > .12 ? this.s[YAW] : Math.atan2(2 * (qx * qz + y * w), 1 - 2 * (qx * qx + y * y)));
    };
    const has = (i: number) => i < frames.length && slot < frames[i].n;
    if (fi < this.frame) {
      const k = Math.min(this.marks.length - 1, Math.floor(fi / EVERY));
      this.frame = k < 0 || !this.marks[k] ? -1 : k * EVERY;
      if (this.frame >= 0) this.s.set(this.marks[k]);
    }
    while (this.frame < fi) {
      const next = ++this.frame;
      if (has(next)) {
        this.lacks(frames[next].tick);
        const fresh = next === 0 || !has(next - 1);
        place(frames[next], (x, z, yaw) => fresh ? this.settle(this.s, x, z, yaw) : this.advance(this.s, x, z, yaw, (frames[next].tick - frames[next - 1].tick) / HZ));
      }
      if (next % EVERY === 0) this.marks[next / EVERY] = this.s.slice();
    }
    const s = this.work;
    s.set(this.s);
    const a = frames[fi], b = frames[fi + 1];
    if (b && has(fi) && has(fi + 1) && tick > a.tick) {
      const u = Math.min(1, (tick - a.tick) / (b.tick - a.tick)); this.lacks(tick);
      let ax = 0, az = 0;
      place(a, (x, z) => { ax = x; az = z; });
      place(b, (x, z, yaw) => this.advance(s, ax + (x - ax) * u, az + (z - az) * u, s[YAW] + turnBy(yaw - s[YAW]) * u, (tick - a.tick) / HZ));
    }
    return this.read(s);
  }
  /** An animal that is not part of a recording just stands. */
  still(x: number, z: number, yaw: number) { this.settle(this.work, x, z, yaw); return this.read(this.work); }
  private read(s: Float64Array) {
    const { out } = this, sin = Math.sin(s[YAW]), cos = Math.cos(s[YAW]), duty = dutyAt(this.kind, s[GAIT], Math.hypot(s[VX], s[VZ]));
    out.yaw = s[YAW]; out.back = s[BACK]; out.speed = Math.hypot(s[VX], s[VZ]); out.gait = s[GAIT]; out.phase = frac(s[PHASE]); out.spin = s[SPIN]; out.pull = s[PULL];
    out.side = s[VX] * cos - s[VZ] * sin;
    for (let i = 0; i < 4; i++) {
      const o = HEAD + i * LEG, w = out.paw[i];
      w.since = s[o + 7];
      if (s[o + 1]) {
        const q = clamp((s[o] - s[o + 2]) / (1 - s[o + 2]), 0, 1), e = q * q * (3 - 2 * q);
        w.x = lerp(s[o + 3], s[o + 5], e); w.z = lerp(s[o + 4], s[o + 6], e); w.air = q; w.stand = 0; w.left = clamp(s[o + 2] / duty, 0, 1); w.yaw = s[o + 8] + (turnBy(s[YAW] - s[o + 8]) + turnBy(s[o + 9] - s[YAW])) * e; // by way of the body: more than half a turn in one step would go the wrong way round
      } else { w.x = s[o + 3]; w.z = s[o + 4]; w.air = -1; w.stand = clamp(s[o] / duty, 0, 1); w.yaw = s[o + 8]; }
    }
    return out;
  }
}
