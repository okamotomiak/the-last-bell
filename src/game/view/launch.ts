// The simulation records the cocked state, then the released projectile.
// Give the intervening stroke a duration without changing the shot or its hits.
import { Matrix4, Quaternion, Vector3, MathUtils } from 'three';
import type { BodyMeta } from '../../sim/tune.ts';
import { frameAt, pose, POSE, since, type Index, type Recording } from '../recording.ts';

const release = (type: BodyMeta['type']) => type === 'ballista' ? 0 : type === 'trebuchet' ? .064 : .15;
const duration = (type: BodyMeta['type']) => type === 'ballista' ? 5 : type === 'trebuchet' ? 15 : 12;

// At release the pouch has passed the beam, leaving room for the stone.
// Both the last attached frame and the first projectile use this socket.
export function slingAngle(w: number) { return .61 + .78 * w; }

export class Launch {
  private sample = new Float32Array(POSE);
  private pivot = new Matrix4();
  private q = new Quaternion();
  private socket = new Vector3();
  private axis = new Vector3();
  progress = 0;
  loaded = false;

  at(engine: BodyMeta, r: Recording, idx: Index, tick: number, winding: number) {
    const list = idx.impacts.get(engine.id);
    if (!list) return;
    const span = duration(engine.type);
    for (let i = since(list, tick - 6); i < list.length; i++) {
      const e = list[i], left = e.tick - tick;
      if (left > span) break;
      if ((e.type !== 'impact' && e.type !== 'fired') || !e.other) continue;
      const shot = idx.slot.get(e.other);
      if (shot === undefined || r.bodies[shot].parent !== engine.id || r.bodies[shot].born !== e.tick) continue;
      const end = release(engine.type);
      this.loaded = left > 0;
      const u = MathUtils.smoothstep(1 - left / span, 0, 1);
      this.progress = this.loaded ? winding + (end - winding) * u : end * (1 - MathUtils.smoothstep(-left, 0, 6));
      return this;
    }
  }

  // Read the origin from the launch frame, even when scrubbing backwards.
  // Fade out only the visual offset; after the handoff the original position
  // and orientation are exact, including any deflection or impact.
  handoff(r: Recording, idx: Index, b: BodyMeta, tick: number, p: Vector3) {
    const age = tick - b.born, span = b.kind === 'bolt' ? 4 : 7;
    if (age < 0 || age >= span || !b.parent) return;
    const slot = idx.slot.get(b.parent);
    if (slot === undefined) return;
    const host = r.bodies[slot], type = host.type;
    if (host.kind !== 'engine' || type === 'rocks' || idx.impact(host.id, b.born)?.other !== b.id) return;
    const a = this.sample;
    if (!pose(r, slot, b.born, frameAt(r, b.born), a)) return;
    const { axis, socket, pivot, q } = this;
    q.fromArray(a, 3);
    axis.set(0, 0, 1).applyQuaternion(q);
    const turn = idx.turn(host.id, b.born, a[0], a[2], Math.atan2(axis.x, axis.z));
    pivot.makeRotationFromQuaternion(q).setPosition(axis.fromArray(a)).multiply(this.turn.makeRotationY(turn));
    const w = release(type);
    if (type === 'trebuchet') {
      const angle = .16 - 2.62 * w, sling = slingAngle(w);
      socket.set(0, 3.02 + 3.46 * Math.cos(angle) - 1.5 * Math.cos(sling), 3.46 * Math.sin(angle) + 1.5 * Math.sin(sling));
    } else if (type === 'ballista') {
      socket.set(0, 1, .87);
    } else {
      const big = type === 'catapult';
      socket.set(0, 1.84, .16).applyAxisAngle(this.x, .14 - 1.52 * w).multiplyScalar(big ? 1 : .68);
      socket.y += big ? .56 : .28;
      socket.z += big ? -.02 : -.05;
    }
    socket.y -= host.dims[1] / 2;
    socket.applyMatrix4(pivot);
    p.lerp(socket, (1 - age / span) ** 2);
  }

  private turn = new Matrix4();
  private x = new Vector3(1, 0, 0);
}
