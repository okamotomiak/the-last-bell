// The held collision box is at chest height. Fit the visible rails over
// the carriers' heads, using the same transform for the ladder and palms.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { ANIM, QP, STRIDE } from '../../sim/tune.ts';
import { alive, pose, POSE, type Index, type Recording } from '../recording.ts';

const sample = new Float32Array(POSE), point = new Vector3(), rotation = new Quaternion();
const up = new Vector3(0, 1, 0), along = new Vector3(), right = new Vector3(), normal = new Vector3();
const center = new Vector3(), facing = new Vector3(), foot = new Vector3();
function ease(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}
class Rails {
  frame = new Matrix4();
  length = 0;
  first = 0;
  height = 0;
  slope = 0;
  carried = false;
  raising = false;
}

export class LadderGrips {
  private pool: Rails[] = [];
  private active = new Map<number, Rails>();
  private hands = new Map<number, Rails>();
  private grip = new Matrix4();

  // The collision ladder goes straight from chest height to its ground
  // pivot. Follow a carrier's shoulder through that handoff instead. Find
  // the last horizontal sample so replay seeks use the same arc.
  private raise(r: Recording, slot: number, rails: Rails, tick: number, fi: number) {
    const o = slot * STRIDE, frames = r.frames;
    for (let i = Math.min(fi + 1, frames.length - 1); i > 0 && tick - frames[i].tick < 120; i--) {
      const a = frames[i - 1], b = frames[i];
      if (slot >= a.n || slot >= b.n) return;
      if (a.xf[o + 1] - b.xf[o + 1] < .8 * QP) continue;
      // A dropped ladder stays flat or tumbles. The planted pivot starts
      // tilted, with the head still pointing away from the wall.
      pose(r, slot, b.tick, i, sample);
      rotation.fromArray(sample, 3);
      normal.set(0, 1, 0).applyQuaternion(rotation);
      if (normal.y < .035 || normal.y > .12) return;
      const u = (tick - a.tick) / 108;
      if (u < 0 || u >= 1) return;
      // Feed the ladder forward over their heads before planting it.
      // Following the collision box directly would swing through the lead
      // bearer as the physics pivot switches ends.
      pose(r, slot, a.tick, i - 1, sample);
      center.fromArray(sample);
      center.y += .56;
      along.set(0, 1, 0).applyQuaternion(rotation.fromArray(sample, 3));
      if (tick < b.tick) {
        pose(r, slot, b.tick, i, sample);
        rails.frame.makeRotationFromQuaternion(rotation.fromArray(sample, 3)).setPosition(point.fromArray(sample));
      }
      right.setFromMatrixColumn(rails.frame, 0);
      facing.crossVectors(right, up);
      normal.setFromMatrixColumn(rails.frame, 1);
      const half = rails.length / 2;
      foot.setFromMatrixPosition(rails.frame).addScaledVector(normal, -half);
      const pitch = Math.atan2(normal.y, normal.dot(facing));
      const slide = ease(u / .53), plant = ease((u - .38) / .54);
      const angle = pitch * ease((u - .29) / .64);
      along.lerp(facing, slide).normalize().multiplyScalar(Math.cos(angle)).setY(Math.sin(angle));
      // Keep the heel clear of the shoulders until it reaches the ground.
      foot.addScaledVector(facing, .34 * (1 - ease((u - .78) / .22)));
      foot.y += (center.y - foot.y) * (1 - plant);
      center.lerp(foot.addScaledVector(along, half), slide);
      right.crossVectors(up, along).normalize();
      normal.crossVectors(right, along);
      rails.frame.makeBasis(right, along, normal).setPosition(center);
      rails.raising = true;
      return;
    }
  }

  prepare(r: Recording, idx: Index, tick: number, fi: number) {
    this.active.clear();
    this.hands.clear();
    for (const b of idx.ladders) {
      if (!alive(b, tick) || !pose(r, b.slot, tick, fi, sample)) continue;
      const rails = this.pool[this.active.size] ??= new Rails();
      rails.length = b.dims[1];
      rails.frame.makeRotationFromQuaternion(rotation.fromArray(sample, 3)).setPosition(point.fromArray(sample));
      rails.carried = false;
      rails.slope = 0;
      rails.raising = false;
      if (!b.parent && !idx.impact(b.id, tick)) this.raise(r, b.slot, rails, tick, fi);
      this.active.set(b.slot, rails);
    }
    if (!this.active.size) return;
    for (const b of idx.raiders) {
      if (!alive(b, tick) || !pose(r, b.slot, tick, fi, sample)) continue;
      const code = Math.floor(sample[8] + .001);
      // Walking frames between decisions frequently carry pose 0. Only
      // reinstate a carry when both the assignment and a nearby rail agree.
      const carry = code === ANIM.carry ||
        (code === ANIM.move && idx.note(b.id, tick)?.state === 'ladder');
      if (!carry && code !== ANIM.climb) continue;
      let best = Infinity, match: Rails | undefined, station = 0;
      for (const rails of this.active.values()) {
        along.setFromMatrixColumn(rails.frame, 1);
        if (carry ? !rails.raising && Math.abs(along.y) > .04 : along.y < .55) continue;
        point.fromArray(sample).sub(center.setFromMatrixPosition(rails.frame));
        if (rails.raising && carry) point.y += .7;
        const t = point.dot(along);
        if (Math.abs(t) > rails.length / 2 + (rails.raising ? .45 : .15)) continue;
        if (carry && !rails.raising && (point.y < -.7 || point.y > -.13)) continue;
        const distance = point.addScaledVector(along, -t).lengthSq();
        if (distance > (rails.raising ? .47 : .64) || distance >= best) continue;
        best = distance; match = rails; station = t;
      }
      if (!match) continue;
      this.hands.set(b.slot, match);
      if (!carry || match.raising) continue;
      const height = sample[1] + (b.dims[0] + b.dims[1]) * 1.04;
      if (!match.carried) {
        match.carried = true;
        match.first = station;
        match.height = height;
      } else if (Math.abs(station - match.first) > .75) {
        // A tall and a short bearer tip the ladder between them.
        match.slope = (height - match.height) / (station - match.first);
      }
    }
    for (const rails of this.active.values()) if (rails.carried) {
      const m = rails.frame;
      center.setFromMatrixPosition(m);
      center.y = rails.height - rails.first * rails.slope;
      along.setFromMatrixColumn(m, 1).setY(rails.slope).normalize();
      right.crossVectors(up, along).normalize();
      normal.crossVectors(right, along);
      m.makeBasis(right, along, normal).setPosition(center);
    }
  }

  carried(slot: number) {
    const rails = this.active.get(slot);
    return rails && (rails.carried || rails.raising) ? rails.frame : undefined;
  }

  holding(slot: number) {
    return this.hands.has(slot);
  }

  at(slot: number, feet: Vector3, turn: Quaternion, carry: boolean) {
    const rails = this.hands.get(slot);
    if (!rails) return;
    const m = rails.frame;
    right.setFromMatrixColumn(m, 0);
    along.setFromMatrixColumn(m, 1);
    center.setFromMatrixPosition(m);
    facing.set(1, 0, 0).applyQuaternion(turn);
    if (right.dot(facing) < 0) right.negate();
    point.copy(feet).sub(center).addScaledVector(up, carry ? 1.73 : 1.52);
    const end = rails.length / 2 - .05;
    center.addScaledVector(along, Math.max(-end, Math.min(end, point.dot(along) + (carry ? .1 : 0))));
    normal.crossVectors(right, along);
    return this.grip.makeBasis(right, along, normal).setPosition(center);
  }
}
