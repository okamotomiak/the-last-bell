// Accumulate path length from simulation samples, never from screen frames.
// Sparse checkpoints bound rewind work even when a siege runs for hours.
import { QP, STRIDE } from '../../sim/tune.ts';
import type { Frame } from '../../sim/tune.ts';

const interval = 64;
export class Footfalls {
  private frame = 0;
  private walked = 0;
  private marks = [0];
  private origin?: Frame;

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
      this.walked += step(frames[this.frame], frames[this.frame + 1], slot, offset);
      if (++this.frame % interval === 0) this.marks[this.frame / interval] = this.walked;
    }
    const a = frames[i],
      b = frames[i + 1];
    return (
      this.walked +
      (b && b.tick > a.tick
        ? step(a, b, slot, offset) * Math.min(1, Math.max(0, (tick - a.tick) / (b.tick - a.tick)))
        : 0)
    );
  }
}
function step(a: Frame, b: Frame, slot: number, o: number) {
  if (slot >= a.n || slot >= b.n) return 0;
  const dist = Math.hypot(b.xf[o] - a.xf[o], b.xf[o + 2] - a.xf[o + 2]) / QP;
  return dist < 0.6 ? dist : 0;
}
