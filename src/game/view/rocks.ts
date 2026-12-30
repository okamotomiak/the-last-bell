// Move one visible stone from a tray into two hands, then hand it to the
// recorded projectile. Resolve the tray first, independent of body draw order.
import * as THREE from 'three';
import { isKnight } from '../../sim/model.ts';
import { ANIM, type BodyMeta } from '../../sim/tune.ts';
import { alive, frameAt, pose, POSE, type Index, type Recording } from '../recording.ts';
import { ROCKS } from './engines.ts';

export const BLADE_SCALE = { guard: 1.04, knight: 1.12 };
export const RELEASE_Y = 1.3, RELEASE_Z = 0.64;
export interface Lift {
  source: THREE.Vector3;
  radius: number;
  held: boolean;
  released: boolean;
  matrix: THREE.Matrix4;
}

const guardPose = new Float32Array(POSE), pilePose = new Float32Array(POSE);
const rotation = new THREE.Quaternion(), point = new THREE.Vector3();
export class RockTransfers {
  readonly remaining = new Map<number, number>();
  private lifts = new Map<number, Lift>();
  private active = new Map<number, Lift>();
  get(slot: number) { return this.active.get(slot); }

  prepare(r: Recording, idx: Index, tick: number, fi: number) {
    this.remaining.clear();
    this.active.clear();
    if (!idx.rockPiles.length) return;
    // Do not interpolate the discrete count before an actual drop.
    for (const pile of idx.rockPiles) {
      if (!alive(pile, tick) || !pose(r, pile.slot, r.frames[fi].tick, fi, pilePose)) continue;
      this.remaining.set(pile.slot, Math.round((1 - pilePose[8] % 2) * ROCKS.length));
    }
    // Between the drop and the next sampled frame the tray count is stale.
    for (let i = idx.rockDrops.length - 1; i >= 0; --i) {
      const event = idx.rockDrops[i];
      if (event.tick <= r.frames[fi].tick) break;
      if (event.tick > tick) continue;
      const parent = r.bodies[idx.slot.get(event.other!)!]?.parent;
      const slot = parent && idx.slot.get(parent);
      if (typeof slot === 'number' && this.remaining.get(slot)) this.remaining.set(slot, this.remaining.get(slot)! - 1);
    }
    for (const guard of idx.guards) {
      if (!alive(guard, tick) || !pose(r, guard.slot, tick, fi, guardPose)) continue;
      const p = guardPose[8] - ANIM.throw;
      if (p < 0 || p >= 1) continue;
      let lift = this.lifts.get(guard.slot);
      if (!lift) {
        lift = { source: new THREE.Vector3(), radius: 0, held: false, released: false, matrix: new THREE.Matrix4() };
        this.lifts.set(guard.slot, lift);
      }
      const drop = idx.dropsByGuard.get(guard.id)?.findLast(e => e.tick <= tick);
      // Allow for a longer recovery with wounded arms. A new lift starts at p=0.
      if (drop && p >= 0.52 && tick - drop.tick <= 101) {
        lift.held = false;
        lift.released = true;
        this.active.set(guard.slot, lift);
        continue;
      }
      for (const pile of idx.rockPiles) {
        const left = this.remaining.get(pile.slot);
        if (pile.side !== 'home' || !left || !pose(r, pile.slot, tick, fi, pilePose)) continue;
        const dx = pilePose[0] - guardPose[0], dy = pilePose[1] - guardPose[1] + 0.6, dz = pilePose[2] - guardPose[2];
        if (dx * dx + dy * dy + dz * dz > 1.6 ** 2) continue;
        const [x, y, z, size] = ROCKS[left - 1];
        lift.source.set(x, y - pile.dims[1] / 2, z).applyQuaternion(rotation.fromArray(pilePose, 3)).add(point.fromArray(pilePose));
        lift.radius = size;
        lift.released = false;
        lift.held = p >= 0.14 && p < 0.92;
        if (lift.held) this.remaining.set(pile.slot, left - 1);
        this.active.set(guard.slot, lift);
        break;
      }
    }
  }

  /** Keep the first few frames attached to the releasing hands. No changes
   * to the simulation path, collision times, or later replay frames. */
  release(r: Recording, idx: Index, b: BodyMeta, tick: number, center: THREE.Vector3) {
    const age = tick - b.born;
    if (age < 0 || age >= 12) return;
    const drop = idx.drops.get(b.id);
    if (!drop) return;
    const slot = idx.slot.get(drop.id);
    if (slot === undefined || !pose(r, slot, b.born, frameAt(r, b.born), guardPose)) return;
    const d = r.bodies[slot].dims, half = d[0] + d[1], scale = (isKnight(r.bodies[slot].type) ? BLADE_SCALE.knight : BLADE_SCALE.guard) * 2 * half / 1.74;
    point.set(0, RELEASE_Y * scale - half, RELEASE_Z * scale).applyQuaternion(rotation.fromArray(guardPose, 3));
    point.x += guardPose[0] - drop.pos[0];
    point.y += guardPose[1] - drop.pos[1];
    point.z += guardPose[2] - drop.pos[2];
    center.addScaledVector(point, 1 - THREE.MathUtils.smoothstep(age, 0, 12));
  }
}
