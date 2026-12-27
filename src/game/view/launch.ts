// The simulation records the cocked state, then the released projectile.
// Give the intervening stroke a duration without changing the shot or its hits.
import { Matrix4, Quaternion, Vector3, MathUtils } from 'three';
import type { BodyMeta } from '../../sim/tune.ts';
import { LONG, PIVOT, casting, swing } from './trebuchet.ts';
import { frameAt, pose, POSE, since, type Index, type Recording } from '../recording.ts';

const release = (type: BodyMeta['type']) => type === 'ballista' ? 0 : .15;
const duration = (type: BodyMeta['type']) => type === 'ballista' ? 5 : 12;

export class Launch {
  private sample = new Float32Array(POSE);
  private pivot = new Matrix4();
  private q = new Quaternion();
  private socket = new Vector3();
  private axis = new Vector3();
  progress = 0;
  loaded = false;

  /** The trebuchet has clips of its own: trebuchet.ts. */
  at(engine: BodyMeta, r: Recording, idx: Index, tick: number, winding: number) {
    const list = idx.impacts.get(engine.id);
    if (!list || engine.type === 'trebuchet') return;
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
    const age = tick - b.born, bolt = b.kind === 'bolt';
    if (age < 0 || age >= 60 || !b.parent) return;
    const slot = idx.slot.get(b.parent);
    if (slot === undefined) return;
    // The sling lets go two metres above where the flight begins, so its stone takes a second to come down to it.
    const host = r.bodies[slot], type = host.type, high = type === 'trebuchet', span = bolt ? 4 : high ? 60 : 7;
    if (age >= span || (high && casting(idx, host.id, b.born))) return; // a thrown stone flies on from where the sling had it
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
      const { arm, pouch } = swing(1, Infinity, 0); socket.set(0, PIVOT + LONG * Math.cos(arm) + pouch[1], LONG * Math.sin(arm) + pouch[0]);
    } else if (type === 'ballista') {
      const up = idx.tilt(host.id, b.born); socket.set(0, .17, .87).applyAxisAngle(this.x, -up); socket.y += .83;
    } else {
      const big = type === 'catapult';
      socket.set(0, 1.84, .16).applyAxisAngle(this.x, .14 - 1.52 * w).multiplyScalar(big ? 1 : .68);
      socket.y += big ? .56 : .28;
      socket.z += big ? -.02 : -.05;
    }
    socket.y -= host.dims[1] / 2;
    socket.applyMatrix4(pivot);
    if (high) { if (pose(r, b.slot, b.born, frameAt(r, b.born), a)) p.add(socket.sub(axis.fromArray(a)).multiplyScalar(1 - MathUtils.smoothstep(age, 0, span))); } else p.lerp(socket, (1 - age / span) ** 2);
  }

  private turn = new Matrix4();
  private x = new Vector3(1, 0, 0);
}
