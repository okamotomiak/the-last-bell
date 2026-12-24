// Accumulate path length from simulation samples, never from screen frames.
// Sparse checkpoints bound rewind work even when a siege runs for hours.
import { ANIM, HZ, LOST, QP, QS, STRIDE, type Frame } from '../../sim/tune.ts';
import { PACED, tread, type Stride } from './gait.ts';

const interval = 64;
export class Footfalls {
  /** stride: metres to a stride at a speed, for whoever wants strides instead of metres. */
  private readonly stride?: (v: number) => number;
  constructor(stride?: (v: number) => number) { this.stride = stride; }
  private frame = 0;
  private walked = 0;
  private marks = [0];
  private origin?: Frame;

  private gone(a: Frame, b: Frame, slot: number, o: number) { const d = step(a, b, slot, o); return this.stride && d ? d / this.stride(d * HZ / (b.tick - a.tick)) : d; }

  at(frames: Frame[], slot: number, i: number, tick: number) {
    if (this.origin !== frames[0]) {
      this.origin = frames[0];
      this.frame = 0;
      this.walked = 0;
      this.marks.length = 1;
    }
    if (i < this.frame) {
      const k = Math.floor(i / interval);
      this.walked = this.marks[k];
      this.frame = k * interval;
    }
    const offset = slot * STRIDE;
    for (; this.frame < i;) {
      this.walked += this.gone(frames[this.frame], frames[this.frame + 1], slot, offset);
      if (++this.frame % interval === 0) this.marks[this.frame / interval] = this.walked;
    }
    const a = frames[i],
      b = frames[i + 1];
    return (
      this.walked +
      (b && b.tick > a.tick
        ? this.gone(a, b, slot, offset) * Math.min(1, Math.max(0, (tick - a.tick) / (b.tick - a.tick)))
        : 0)
    );
  }
}

/** The stride of one walker, a function of the recording alone: seeking, rewinding and playing all land on the same foot. */
export class Strides {
  private frame = -1;
  private now = new Float32Array(PACED);
  private next = new Float32Array(PACED);
  private marks: Float32Array[] = [];
  private origin?: Frame;
  private readonly s: Stride = { phase: 0, pace: 0, shares: new Float32Array(PACED - 2) };

  /** Writes the stride at a tick to out. ills: tell gait.ts what ails this walker at a tick, with that much health left. */
  at(frames: Frame[], slot: number, i: number, tick: number, type: string, seed: number, K: number, ills: (tick: number, hp: number) => void, out: Stride) {
    if (this.origin !== frames[0]) {
      this.origin = frames[0];
      this.frame = -1;
      this.marks.length = 0;
    }
    if (this.frame < 0 || i < this.frame) {
      const k = Math.min(Math.floor(i / interval), this.marks.length - 1);
      this.frame = Math.max(0, k) * interval;
      if (k >= 0) this.now.set(this.marks[k]);
      else { this.now.fill(0); this.now[1] = -1; this.marks.push(this.now.slice()); }
      this.ahead(frames, slot, type, seed, K, ills);
    }
    while (this.frame < i) {
      if (this.last) this.ahead(frames, slot, type, seed, K, ills);
      const past = this.now;
      this.now = this.next;
      this.next = past;
      if (++this.frame % interval === 0 && !this.marks[this.frame / interval]) this.marks[this.frame / interval] = this.now.slice();
      this.ahead(frames, slot, type, seed, K, ills);
    }
    // The newest frame of a battle still going on had nothing after it when it was first drawn.
    if (this.last) this.ahead(frames, slot, type, seed, K, ills);
    const { now, next } = this;
    if (next[1] < 0) { ills(tick, 1); tread(out, 0, 0, 0, type, 0, seed, K, true, slot); return; }
    const a = frames[i], b = frames[i + 1], u = now[1] < 0 ? 1 : b && b.tick > a.tick ? Math.min(1, Math.max(0, (tick - a.tick) / (b.tick - a.tick))) : 0;
    out.phase = now[0] + (next[0] - now[0]) * u;
    out.pace = now[1] + (next[1] - now[1]) * u;
    for (let j = 2; j < PACED; j++) out.shares[j - 2] = now[j] + (next[j] - now[j]) * u;
  }
  private last = false;
  private ahead(frames: Frame[], slot: number, type: string, seed: number, K: number, ills: (tick: number, hp: number) => void) {
    const a = frames[this.frame], b = frames[this.frame + 1], { now, next, s } = this, o = slot * STRIDE;
    this.last = !b;
    next.set(now);
    const code = b && slot < b.n ? Math.floor(b.xf[o + 8] * 2 / QS + 1e-3) : ANIM.down;
    // Whoever is not there yet, or lies on the ground, takes no steps.
    if (code === ANIM.down) return;
    const far = step(a, b, slot, o), seconds = Math.max(1, b.tick - a.tick) / HZ;
    s.phase = now[0]; s.pace = now[1];
    for (let j = 2; j < PACED; j++) s.shares[j - 2] = now[j];
    ills(b.tick, b.xf[o + 9] % LOST / QS);
    tread(s, far, far / seconds, seconds, type, code, seed, K, now[1] < 0, slot);
    next[0] = s.phase; next[1] = s.pace;
    for (let j = 2; j < PACED; j++) next[j] = s.shares[j - 2];
  }
}
function step(a: Frame, b: Frame, slot: number, o: number) {
  if (slot >= a.n || slot >= b.n) return 0;
  const dist = Math.hypot(b.xf[o] - a.xf[o], b.xf[o + 2] - a.xf[o + 2]) / QP;
  return dist < 0.6 ? dist : 0;
}
