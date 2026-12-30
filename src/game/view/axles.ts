import type { TowerLook } from './towers.ts';
import { Matrix4, MathUtils } from 'three';
import { clamp, wrap } from '../../sim/math.ts';
import { frameAt, pose, POSE, type Recording } from '../recording.ts';

// Integrate forward travel and heading once per sampled frame. Rewind,
// pause and slow motion then give the same wheel angle as uninterrupted play.
const sample = new Float32Array(POSE);
export class WheelTrack {
  private forward: number[] = [];
  private turns: number[] = [];
  private start = -1;
  private x = 0;
  private z = 0;
  private heading = 0;
  distance = 0;
  yaw = 0;

  at(r: Recording, slot: number, tick: number) {
    const frames = r.frames, i = frameAt(r, tick), j = Math.min(frames.length - 1, i + 1);
    if (this.start < 0) this.start = frameAt(r, r.bodies[slot].born);
    for (let n = this.forward.length; n <= j - this.start; n++) {
      const fi = n + this.start;
      pose(r, slot, frames[fi].tick, fi, sample);
      const [, , , x, y, z, w] = sample;
      const angle = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
      const turn = wrap(angle - this.heading), mid = this.heading + turn * .5;
      const step = (sample[0] - this.x) * Math.sin(mid) + (sample[2] - this.z) * Math.cos(mid);
      this.forward.push(n ? this.forward[n - 1] + step : 0);
      this.turns.push(n ? this.turns[n - 1] + turn : 0);
      this.x = sample[0]; this.z = sample[2]; this.heading = angle;
    }
    const a = i - this.start, b = j - this.start;
    const t = i === j ? 0 : clamp((tick - frames[i].tick) / (frames[j].tick - frames[i].tick), 0, 1);
    this.distance = this.forward[a] + (this.forward[b] - this.forward[a]) * t;
    this.yaw = this.turns[a] + (this.turns[b] - this.turns[a]) * t;
    return this;
  }
}

// A lost pair is the front pair. Lower the bare axle over a third
// of a second, leaving the rear wheels planted. Derive the onset from
// the recorded mask so that repairs and saved, already-damaged carts work.
const rest = new Matrix4();
/** For a siege tower its look, for a ram or a catapult nothing. */
export function suspension(tower: TowerLook | undefined, r?: Recording, slot = -1, tick = 0) {
  let age = 20;
  if (r) {
    for (let i = frameAt(r, tick); i >= 0; i--) {
      const t = r.frames[i].tick;
      if (t < tick - 20 || !pose(r, slot, t, i, sample) || !(sample[10] & 4)) break;
      age = tick - t;
    }
  }
  const y = tower ? tower.wheel[1] : .36, z = tower ? -tower.wheel[2] : -1.2;
  const angle = (tower ? tower.sinks : .108) * MathUtils.smoothstep(age, 0, 18);
  const sin = Math.sin(angle), d = 1 - Math.cos(angle);
  return rest.makeRotationX(angle).setPosition(0, y*d + z*sin, z*d - y*sin);
}
