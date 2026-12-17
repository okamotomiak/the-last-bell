// The held collision box is at chest height. Fit the visible rails over
// the carriers' heads, using the same transform for the ladder and palms.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { ANIM } from '../../sim/tune.ts';
import { alive, pose, POSE, type Index, type Recording } from '../recording.ts';

const sample = new Float32Array(POSE), point = new Vector3(), rotation = new Quaternion();
const up = new Vector3(0, 1, 0), along = new Vector3(), right = new Vector3(), normal = new Vector3();
const center = new Vector3(), facing = new Vector3();
class Rails {
  frame = new Matrix4();
  length = 0;
  first = 0;
  height = 0;
  slope = 0;
  carried = false;
}

export class LadderGrips {
  private pool: Rails[] = [];
  private active = new Map<number, Rails>();
  private hands = new Map<number, Rails>();
  private grip = new Matrix4();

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
      this.active.set(b.slot, rails);
    }
    if (!this.active.size) return;
    for (const b of idx.raiders) {
      if (!alive(b, tick) || !pose(r, b.slot, tick, fi, sample)) continue;
      const code = Math.floor(sample[8] + .001);
      if (code !== ANIM.carry && code !== ANIM.climb) continue;
      const carry = code === ANIM.carry;
      let best = Infinity, match: Rails | undefined, station = 0;
      for (const rails of this.active.values()) {
        along.setFromMatrixColumn(rails.frame, 1);
        if (carry ? Math.abs(along.y) > .04 : along.y < .55) continue;
        point.fromArray(sample).sub(center.setFromMatrixPosition(rails.frame));
        const t = point.dot(along);
        if (Math.abs(t) > rails.length / 2 + .15) continue;
        if (carry && (point.y < -.7 || point.y > -.13)) continue;
        const distance = point.addScaledVector(along, -t).lengthSq();
        if (distance > .64 || distance >= best) continue;
        best = distance; match = rails; station = t;
      }
      if (!match) continue;
      this.hands.set(b.slot, match);
      if (!carry) continue;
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
    return rails?.carried ? rails.frame : undefined;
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
