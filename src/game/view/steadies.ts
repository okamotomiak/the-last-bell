// Nothing as long as a wing gets from one place to another in a tick. Each joint of a big flyer is drawn where it is on the average over a short while around the moment,
// so that a whole fold takes a third of a second however suddenly the recording goes from one act to the next. Worked out from the recording alone: a jump shows the same.
import * as T from 'three';
import type { State } from './mountRig.ts';

/** What it does some ticks before or after now. */
export type Then = (by: number) => { s: State; code: number; p: number };
/** For how many ticks to each side a joint is averaged, and by how many it goes ahead as the wings open. Closing it is as much behind: shoulders first as they open, wrists first as they fold. */
export type Slack = { wide: number; first: number };
const STEP = 3;
export class Steady {
  private sum: T.Quaternion[]; private slack: (Slack | undefined)[]; readonly far: number; readonly mid = new T.Vector3(); private weight = 0;
  constructor(slack: (Slack | undefined)[]) { this.slack = slack; this.sum = slack.map(() => new T.Quaternion()); this.far = Math.ceil(Math.max(...slack.map(k => k ? k.wide + Math.abs(k.first) : 0)) / STEP) * STEP; }
  /** opens: how the wings go, 1 opening and -1 folding. each: lays out the pose of that many ticks from now into `q`, and says where its middle is. */
  over(opens: number, q: T.Quaternion[], each: (by: number) => T.Vector3) {
    for (const k of this.sum) k.set(0, 0, 0, 0); this.mid.set(0, 0, 0); this.weight = 0;
    for (let by = -this.far; by <= this.far; by += STEP) {
      const at = each(by), m = Math.max(0, 1 + Math.cos(Math.PI * Math.min(1, Math.abs(by) / 7))); this.mid.addScaledVector(at, m); this.weight += m;
      this.slack.forEach((k, i) => { if (!k) return; const w = 1 + Math.cos(Math.PI * Math.min(1, Math.abs(by - k.first * opens) / k.wide)), o = this.sum[i], r = q[i]; if (w < 1e-4) return; const n = o.x * r.x + o.y * r.y + o.z * r.z + o.w * r.w < 0 ? -w : w; o.set(o.x + r.x * n, o.y + r.y * n, o.z + r.z * n, o.w + r.w * n); });
    }
    this.mid.divideScalar(this.weight);
  }
  /** Puts what came out over a pose. */
  lay(q: T.Quaternion[]) { this.slack.forEach((k, i) => { if (k) q[i].copy(this.sum[i]).normalize(); }); }
}
