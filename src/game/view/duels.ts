// Both sides of a contact use the same pair of recorded positions. Cues are
// optional so older recordings still play their original combat animations.
import * as THREE from 'three';
import { ANIM, type Exchange } from '../../sim/tune.ts';
import { LEAD } from './response.ts';
import { dogPose, type DogPose } from './dogPose.ts';
import { alive, pose, POSE, since, type Index, type Recording } from '../recording.ts';

export interface Duel {
  swing?: Exchange;
  incoming?: Exchange;
  bite?: DogPose;
  /** height of a cut that takes something off, so the blade comes in level and goes on through */ cleave?: number;
  /** the blow this wind-up ends in, once the recording has got that far */ lands?: Exchange;
  guard: number;
  reaction: number;
  facing: number;
  gap: number;
  height: number;
  weight: number;
  focus: number;
}

const a = new Float32Array(POSE), b = new Float32Array(POSE);
const smooth = THREE.MathUtils.smoothstep;
export class Duels {
  private pool = new Map<number, Duel>();
  private latest = new Map<number, Exchange>();
  private next = new Map<number, Exchange>();
  private active = new Map<number, Duel>();
  get(slot: number) { return this.active.get(slot); }
  private member(slot: number) {
    let d = this.active.get(slot);
    if (d) return d;
    d = this.pool.get(slot);
    if (!d) {
      d = { guard: 0, reaction: 0, facing: 0, gap: 0, height: 0, weight: 0, focus: 0 };
      this.pool.set(slot, d);
    }
    d.guard = d.reaction = d.weight = d.focus = 0;
    d.incoming = d.swing = d.lands = undefined;
    d.bite = undefined;
    this.active.set(slot, d);
    return d;
  }

  prepare(r: Recording, ix: Index, tick: number, fi: number) {
    this.active.clear();
    this.latest.clear();
    this.next.clear();
    const events = ix.exchanges;
    // Only one weapon and one shield per person. In a crowd, give the
    // closest contact in time priority over the next attacker's wind-up.
    for (let i = since(events, tick - 105); i < events.length; i++) {
      const e = events[i];
      if (e.bear) continue;
      if (e.tick > tick + LEAD) break;
      if (e.tick > tick) { if (e.result === 'hit' && !this.next.has(e.from) && this.latest.get(e.from)?.to === e.to) this.next.set(e.from, e); continue; }
      if (e.result !== 'chop') this.latest.set(e.from, e);
    }
    for (const e of this.latest.values()) {
      const age = tick - e.tick;
      const ready = e.result === 'windup';
      if (!ready && age > 72) continue;
      const src = r.bodies[e.from], dst = r.bodies[e.to];
      if (!src || !dst || !alive(src, tick) || !alive(dst, tick)) continue;
      if (!pose(r, e.from, tick, fi, a) || !pose(r, e.to, tick, fi, b)) continue;
      const p = a[8] - ANIM.strike;
      if (ready && (p < 0 || p > .57 || age > 5 && p < .02)) continue;
      const dx = b[0] - a[0], dz = b[2] - a[2], gap = Math.hypot(dx, dz);
      if (gap < .15 || gap > 1.85 || Math.abs(b[1] - a[1]) > 1.1) continue;
      const yaw = Math.atan2(dx, dz);
      const bite = src.animal === 'dog' && (ready || e.result === 'hit') && (ix.down.get(src.id) ?? Infinity) > tick
        ? dogPose(e, tick, p, gap) : undefined;
      const strength = ready ? smooth(p, .18, .52) : Math.max(bite?.hold ?? 0, 1 - smooth(age, 1, 19));
      if (p >= 0 && p < 1 && (ready || p > .45)) {
        const attacker = this.member(e.from);
        attacker.swing = e;
        attacker.lands = ready ? this.next.get(e.from) : e.result === 'hit' ? e : undefined;
        const weight = ready ? .2 + strength * .8 : strength;
        if (weight >= attacker.focus) {
          attacker.focus = weight;
          attacker.facing = yaw;
          attacker.gap = gap;
          attacker.height = (b[1] - a[1]) * .5;
        }
        attacker.weight = Math.max(attacker.weight, ready ? smooth(age, 0, 7) : 1 - smooth(age, 12, 25));
      }
      if (b[8] >= ANIM.down && b[8] < ANIM.down + 1 || strength <= 0) continue;
      const target = this.member(e.to);
      if (strength >= target.guard) {
        target.incoming = e;
        target.bite = bite;
        target.guard = strength;
        target.reaction = ready ? 0 : smooth(age, 0, 4) * strength;
      }
      if (strength > target.focus) {
        target.focus = strength;
        target.facing = yaw + Math.PI;
        target.gap = gap;
        target.height = (a[1] - b[1]) * .5;
      }
      target.weight = Math.max(target.weight, strength);
    }
  }
}

const face = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
export function faceOpponent(d: Duel, q: THREE.Quaternion, feet: THREE.Vector3) {
  // Do not let the physics capsule's push impulse spin a planted torso.
  const turn = d.incoming?.result === 'evade' && !d.swing ? 0 : d.weight;
  q.slerp(face.setFromAxisAngle(up, d.facing), turn);
  const back = Math.min(.15, Math.max(0, (1.08 - d.gap) * .5)) * turn;
  feet.x -= Math.sin(d.facing) * back;
  feet.z -= Math.cos(d.facing) * back;
}
