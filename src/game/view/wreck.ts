// Cosmetic Rapier world. The recorded simulation remains the only source of
// damage, navigation, collision and repair. No clock, random stream or body
// handles are shared with it. Seek by tick, including past a second impact.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Matrix4, Vector3, Quaternion, MathUtils } from 'three';
import { hash } from '../../sim/math.ts';

type Physics = typeof RAPIER;
let physics: Promise<Physics> | undefined;
export function loadPhysics() {
  return (physics ??= import('@dimforge/rapier3d-compat').then(async ({ default: R }) => {
    await R.init();
    // This is a separate WASM instance from the simulation worker. Prime
    // the first hull and solver during model loading. Otherwise their lazy
    // compilation stalls the very first hit. Yield between the costly steps.
    if (typeof window !== 'undefined') {
      const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
      await pause();
      const w = new R.World({ x: 0, y: -9.81, z: 0 });
      try {
        w.createCollider(R.ColliderDesc.cuboid(1, 0.1, 1));
        await pause();
        const body = w.createRigidBody(R.RigidBodyDesc.dynamic().setCcdEnabled(true));
        const hull = R.ColliderDesc.convexHull(new Float32Array([0,0,0, 1,0,0, 0,1,0, 0,0,1]));
        if (hull) w.createCollider(hull.setMass(1), body);
        await pause();
        w.step();
      } finally {
        w.free();
      }
    }
    return R;
  }));
}

export interface Segment {
  label: string;
  bit: number;
  center: Vector3;
  size: Vector3;
  hull: Float32Array;
}
export interface Fragment {
  part: Segment;
  initial: Matrix4;
  delay: number;
}
const v = new Vector3(),
  q = new Quaternion(),
  unit = new Vector3(1, 1, 1);
const last = 270;
interface Falling extends Fragment {
  body?: RAPIER.RigidBody;
  // Seven numbers at each sample. There are no allocations during rewind.
  samples: Float32Array;
  end: number;
}
export class Breakaway {
  private world?: RAPIER.World;
  private elapsed = -1;
  private pieces: Falling[];
  private platform?: RAPIER.Collider;
  private until = Infinity;
  private R: Physics;
  private seed: number;
  private velocity: Vector3;
  private strike: Vector3;
  constructor(
    R: Physics,
    fragments: Fragment[],
    seed: number,
    velocity: Vector3,
    strike: Vector3,
    carriage?: Matrix4,
    floor = 0,
  ) {
    this.R = R;
    this.seed = seed;
    this.velocity = velocity;
    this.strike = strike;
    this.pieces = fragments.map((f) => ({ ...f, samples: new Float32Array(7 * (last + 1)), end: -1 }));
    const w = (this.world = new R.World({ x: 0, y: -9.81, z: 0 }));
    w.timestep = 1 / 60;
    w.numSolverIterations = 5;
    w.createCollider(
      R.ColliderDesc.cuboid(60, 0.1, 60)
        .setTranslation(0, floor - 0.1, 0)
        .setFriction(0.88),
    );
    if (carriage) {
      v.set(0, 0.39, 0).applyMatrix4(carriage);
      this.platform = w.createCollider(
        R.ColliderDesc.cuboid(0.52, 0.075, 1.46)
          .setTranslation(v.x, v.y, v.z)
          .setRotation(q.setFromRotationMatrix(carriage)),
      );
    }
  }
  private drop?: Breakaway;
  removeSupport(tick: number) {
    if (this.until === tick) return;
    this.until = tick;
    // The log can rest on an intact carriage for minutes. Restart gravity
    // from its cached resting transform if the carriage fails much later.
    if (tick > last && this.pieces.some((p) => p.part.label === 'log')) {
      const pose = new Map(this.pieces.map((p) => [p.part.label, new Matrix4()]));
      this.pose(last, pose);
      const log = this.pieces
        .filter((p) => p.part.label === 'log')
        .map((p) => ({ part: p.part, initial: pose.get(p.part.label)!, delay: 0 }));
      this.drop = new Breakaway(this.R, log, this.seed, new Vector3(), this.strike);
    }
  }
  private release(f: Falling, i: number) {
    const { R, world: w } = this,
      { center, size, hull, label } = f.part;
    if (!w) return;
    const wheel = label.startsWith('wheel'),
      stone = label.startsWith('stone'),
      beam = label === 'log';
    const origin = center.clone().applyMatrix4(f.initial),
      dir = origin.clone().sub(this.strike);
    dir.y = 0;
    if (dir.lengthSq() < 0.01) dir.set(hash(this.seed, i) - 0.5, 0, hash(i, this.seed + 1) - 0.5);
    dir.normalize();
    const volume = Math.max(0.008, size.x * size.y * size.z);
    const mass = MathUtils.clamp(volume * (stone ? 620 : 105), 1.3, 105);
    const impulse =
      ((beam ? 0.055 : wheel ? 1.45 : stone ? 1.1 : 0.72) * (1 + hash(i, this.seed))) / Math.pow(mass, 0.21);
    dir.multiplyScalar(impulse).add(this.velocity);
    const spin = beam ? 0.08 : Math.min(4, 2.35 / Math.sqrt(size.length()));
    const body = (f.body = w.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(origin.x, origin.y, origin.z)
        .setRotation(q.setFromRotationMatrix(f.initial))
        .setLinvel(dir.x, dir.y + 0.22 * impulse, dir.z)
        .setAngvel({
          x: (hash(i + 121, this.seed) - 0.5) * spin,
          y: (hash(i + 203, this.seed) - 0.5) * spin,
          z: (hash(i + 307, this.seed) - 0.5) * spin * 1.8,
        })
        .setLinearDamping(wheel ? 0.48 : 0.76)
        .setAngularDamping(wheel ? 0.69 : 1.6)
        .setCcdEnabled(size.length() > 1.6)
        .setCanSleep(true),
    ));
    const col =
      R.ColliderDesc.convexHull(hull) ??
      R.ColliderDesc.cuboid(
        Math.max(0.02, size.x * 0.43),
        Math.max(0.02, size.y * 0.44),
        Math.max(0.02, size.z * 0.43),
      );
    // Adjacent meshes start nested. Never let that overlap supply energy.
    // Separate cohorts collide with each other after leaving their mount.
    const cohort = 1 << (1 + (i % 4));
    w.createCollider(
      col
        .setMass(mass)
        .setFriction(wheel ? 0.57 : 0.87)
        .setRestitution(stone ? 0.28 : 0.115)
        .setCollisionGroups((cohort << 16) | 1),
      body,
    );
  }
  private advance(stop: number) {
    const w = this.world;
    if (!w) return;
    while (this.elapsed < stop) {
      const t = ++this.elapsed;
      if (t === this.until && this.platform) {
        w.removeCollider(this.platform, true);
        this.platform = undefined;
      }

      if (t > 0) w.step();
      for (let i = 0; i < this.pieces.length; i++) {
        const f = this.pieces[i];
        if (t === f.delay) this.release(f, i);
        const body = f.body;
        if (!body) continue;
        if (t === f.delay + 15) body.collider(0).setCollisionGroups(((1 << (1 + (i % 4))) << 16) | 31);
        const a = f.samples,
          k = t * 7,
          p = body.translation(),
          rot = body.rotation();
        a[k] = p.x;
        a[k + 1] = p.y;
        a[k + 2] = p.z;
        a[k + 3] = rot.x;
        a[k + 4] = rot.y;
        a[k + 5] = rot.z;
        a[k + 6] = rot.w;
        f.end = t;
      }
      if (t === last || (t > 75 && !this.platform && this.pieces.every((f) => f.body?.isSleeping()))) {
        this.dispose();
        break;
      }
    }
  }
  pose(age: number, output: Map<string, Matrix4>) {
    if (age < 0) return;
    this.advance(Math.min(last, Math.ceil(age)));
    for (const f of this.pieces) {
      const m = output.get(f.part.label)!;
      if (age < f.delay || f.end < 0) {
        m.copy(f.initial);
        continue;
      }
      const t = Math.min(f.end, age),
        k = Math.floor(t) * 7,
        a = f.samples;
      v.fromArray(a, k);
      q.fromArray(a, k + 3);
      if (t % 1) {
        v.lerp(next.fromArray(a, k + 7), t % 1);
        q.slerp(other.fromArray(a, k + 10), t % 1);
      }
      v.sub(next.copy(f.part.center).applyQuaternion(q));
      m.compose(v, q, unit);
    }
    if (this.drop && age >= this.until) this.drop.pose(age - this.until, output);
  }
  dispose() {
    this.drop?.dispose();
    this.world?.free();
    this.world = undefined;
    for (const f of this.pieces) f.body = undefined;
    this.platform = undefined;
  }
}
const next = new Vector3(),
  other = new Quaternion();
