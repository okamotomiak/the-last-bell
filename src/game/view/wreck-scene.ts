// One-way contacts. Only the detached art can be pushed. Mirror the recorded
// scene into the private solver, never query the live simulation worker.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3 } from 'three';
import type { Box } from '../../sim/model.ts';
import { ANIM, type BodyMeta } from '../../sim/tune.ts';
import { alive, frameAt, pose, POSE, terrainAt, type Recording } from '../recording.ts';

export interface ImpactScene {
  r: Recording;
  source: BodyMeta;
  tick: number;
}

type Physics = typeof RAPIER;
interface Mirror {
  meta: BodyMeta;
  body: RAPIER.RigidBody;
  at: Vector3;
  turn: Quaternion;
}

const a = new Float32Array(POSE), p = new Vector3(), q = new Quaternion();
const range = 5;
export class WreckScene {
  private targets: Mirror[] = [];
  private boxes?: Box[];
  private terrain: RAPIER.Collider[] = [];
  private x = 0;
  private z = 0;

  constructor(R: Physics, w: RAPIER.World, hit: ImpactScene) {
    const { r, tick, source } = hit, fi = frameAt(r, tick);
    if (!pose(r, source.slot, tick, fi, a)) return;
    const x = this.x = a[0], z = this.z = a[2];
    this.surfaces(R, w, terrainAt(r, tick));
    for (const b of r.bodies) {
      if (!b || b === source || b.parent === source.id || !alive(b, tick)) continue;
      if (!pose(r, b.slot, tick, fi, a)) continue;
      const [width, height, depth] = b.dims, reach = range + Math.max(width, height, depth)/2;
      if ((a[0]-x)**2 + (a[2]-z)**2 > reach*reach) continue;
      const shape = R.ColliderDesc;
      let collider;
      switch (b.kind) {
        case 'unit':
          if (Math.floor(a[8]) === ANIM.hide) continue;
          collider = shape.capsule(height, width);
          break;
        case 'log': collider = shape.cylinder(height/2, width); break;
        case 'gate': case 'stone': case 'wedge': case 'bridge': case 'board':
        case 'building': case 'engine':
          collider = shape.cuboid(width/2, height/2, depth/2);
          break;
        default: continue;
      }
      const at = new Vector3().fromArray(a), turn = new Quaternion().fromArray(a, 3);
      const body = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(at.x, at.y, at.z).setRotation(turn));
      // Group 1 contacts the wreckage (2) but never another mirror.
      w.createCollider(collider.setCollisionGroups(0x00010002).setFriction(b.kind === 'unit' ? .22 : .72), body);
      this.targets.push({meta: b, body, at, turn});
    }
  }

  // Use the remaining castle sections at this tick. A falling plank
  // should not land on an invisible wall across an existing breach.
  private surfaces(R: Physics, w: RAPIER.World, boxes: Box[]) {
    if (boxes === this.boxes) return;
    this.boxes = boxes;
    for (const old of this.terrain) w.removeCollider(old, true);
    this.terrain.length = 0;
    for (const {c, h} of boxes) {
      if (Math.abs(this.x-c[0]) > range+h[0] || Math.abs(this.z-c[2]) > range+h[2]) continue;
      this.terrain.push(w.createCollider(R.ColliderDesc.cuboid(...h).setTranslation(...c).setFriction(.81)));
    }
  }
  step(R: Physics, w: RAPIER.World, r: Recording, tick: number) {
    if (r.scenario.fixed) this.surfaces(R, w, terrainAt(r, tick));
    const fi = frameAt(r, tick);
    for (let i = this.targets.length-1; i >= 0; i--) {
      const {meta, body, at, turn} = this.targets[i];
      if (!alive(meta, tick) || !pose(r, meta.slot, tick, fi, a)
        || (meta.kind === 'unit' && Math.floor(a[8]) === ANIM.hide)) {
        w.removeRigidBody(body);
        this.targets.splice(i, 1);
        continue;
      }
      p.fromArray(a);
      q.fromArray(a, 3);
      if (p.equals(at) && q.equals(turn)) continue;
      // A recalled troop or a reset gate must not impart teleport velocity.
      if (p.distanceToSquared(at) > .25 || Math.abs(q.dot(turn)) < .95) {
        body.setTranslation(p, false);
        body.setRotation(q, false);
      }
      body.setNextKinematicTranslation(at.copy(p));
      body.setNextKinematicRotation(turn.copy(q));
    }
  }
}
