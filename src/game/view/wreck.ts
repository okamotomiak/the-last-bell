// Cosmetic Rapier world. The recorded simulation remains the only source of
// damage, navigation, collision and repair. No clock, random stream or body
// handles are shared with it. Seek by tick, including past a second impact.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Matrix4, Vector3, Quaternion, MathUtils } from 'three';
import { WreckScene, type ImpactScene } from './wreck-scene.ts';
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
  points?: Float32Array;
}
export interface Fragment {
  part: Segment;
  initial: Matrix4;
  delay: number;
  velocity?: Vector3;
  spin?: Vector3;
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
  settled?: Matrix4;
}
export class Breakaway {
  private world?: RAPIER.World;
  private elapsed = -1;
  private pieces: Falling[];
  private context?: ImpactScene;
  private scene?: WreckScene;
  private floor: number;
  private substeps: number;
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
    context?: ImpactScene,
  ) {
    this.floor = floor;
    this.R = R;
    this.seed = seed;
    this.velocity = velocity;
    this.strike = strike;
    this.pieces = fragments.map((f) => ({ ...f, samples: new Float32Array(7 * (last + 1)), end: -1 }));
    const w = (this.world = new R.World({ x: 0, y: -9.81, z: 0 }));
    // Towers can land on crews in a narrow strip between gate and wall.
    // Use two shorter steps there with the same total solver iterations.
    this.substeps = context?.source.type === 'tower' || context?.source.type === 'bastion' ? 2 : 1;
    w.timestep = 1 / (60 * this.substeps);
    w.numSolverIterations = 6 / this.substeps;
    w.createCollider(
      R.ColliderDesc.cuboid(60, 3, 60)
        .setTranslation(0, floor - 3, 0)
        .setFriction(0.88),
    );
    if (context) {
      this.context = context;
      this.scene = new WreckScene(R, w, context);
    }
    if (carriage) {
      v.set(0, 0.39, 0).applyMatrix4(carriage);
      w.createCollider(
        R.ColliderDesc.cuboid(0.52, 0.075, 1.46)
          .setTranslation(v.x, v.y, v.z)
          .setRotation(q.setFromRotationMatrix(carriage)),
      );
    }
  }
  // A second failure must land on the first one's timbers. Hand their
  // sampled poses and momentum to the new world. The old samples stay
  // intact for seeks back across the impact, even after a long pause.
  resume(age: number, into: Fragment[]) {
    const matrices = new Map(this.pieces.map(f => [f.part.label, new Matrix4()]));
    this.pose(age, matrices);
    for (const f of this.pieces) {
      const initial = matrices.get(f.part.label)!;
      const velocity = new Vector3(), spin = new Vector3();
      if (age > f.delay && age <= f.end) {
        const k = age * 7, a = f.samples;
        velocity.fromArray(a, k).sub(v.fromArray(a, k-7)).multiplyScalar(60).clampLength(0, 8);
        q.fromArray(a, k+3).multiply(other.fromArray(a, k-4).invert());
        spin.set(q.x, q.y, q.z).multiplyScalar(q.w < 0 ? -120 : 120).clampLength(0, 12);
      }
      into.push({ part: f.part, initial, velocity, spin, delay: Math.max(0, f.delay - age) });
    }
  }
  private release(f: Falling, i: number) {
    const { R, world: w } = this,
      { center, size, hull, label } = f.part;
    if (!w) return;
    const wheel = label.startsWith('wheel'),
      stone = label.startsWith('stone') || label.startsWith('wall'),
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
    if (f.velocity) dir.copy(f.velocity);
    const body = (f.body = w.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(origin.x, origin.y, origin.z)
        .setRotation(q.setFromRotationMatrix(f.initial))
        .setLinvel(dir.x, f.velocity ? dir.y : dir.y + 0.22 * impulse, dir.z)
        .setAngvel(f.spin ?? {
          x: (hash(i + 121, this.seed) - 0.5) * spin,
          y: (hash(i + 203, this.seed) - 0.5) * spin,
          z: (hash(i + 307, this.seed) - 0.5) * spin * 1.8,
        })
        .setLinearDamping(wheel ? 0.48 : 0.76)
        .setAngularDamping(wheel ? 0.69 : 1.6)
        .setCcdEnabled(true)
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
    // Let each piece clear its own mounting before enabling mutual contacts.
    w.createCollider(
      col
        .setMass(mass).setContactSkin(.007)
        .setFriction(wheel ? 0.57 : 0.87)
        .setRestitution(stone ? 0.28 : 0.115)
        .setCollisionGroups(0x00020001),
      body,
    );
  }
  private advance(stop: number) {
    const w = this.world;
    if (!w) return;
    while (this.elapsed < stop) {
      const t = ++this.elapsed;
      if (t > 0) for (let j = 1; j <= this.substeps; j++) {
        if (this.context) this.scene?.step(this.R, w, this.context.r, this.context.tick + t-1 + j/this.substeps);
        w.step();
      }
      for (let i = 0; i < this.pieces.length; i++) {
        const f = this.pieces[i];
        if (t === f.delay) this.release(f, i);
        const body = f.body;
        if (!body) continue;
        if (t === f.delay + 11) body.collider(0).setCollisionGroups(0x00020003);
        const a = f.samples,
          k = t * 7,
          p = body.translation(),
          rot = body.rotation();
        // Kinematic scenery cannot yield. Bound the upward rebound when a
        // crew capsule and a wall briefly squeeze a loose timber between them.
        const speed = body.linvel();
        if (speed.y > 2.2 || speed.x*speed.x + speed.z*speed.z > 16) {
          v.set(speed.x, 0, speed.z).clampLength(0, 4);
          v.y = Math.min(2.2, speed.y);
          body.setLinvel(v, false);
        }
        a[k] = p.x;
        a[k + 1] = p.y;
        a[k + 2] = p.z;
        a[k + 3] = rot.x;
        a[k + 4] = rot.y;
        a[k + 5] = rot.z;
        a[k + 6] = rot.w;
        f.end = t;
      }
      if (t === last || (!this.scene && t > 75 && this.pieces.every((f) => f.body?.isSleeping()))) {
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
      if (f.settled && age >= f.end) {
        m.copy(f.settled);
        continue;
      }
      if (age < f.delay || f.end < 0) {
        m.copy(f.initial);
        this.support(f.part, m);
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
      this.support(f.part, m);
      if (!this.world && age >= f.end) f.settled = m.clone();
    }
  }
  // Under load a thin plank can sink past the solver tolerance. Check
  // its actual lowest vertex after interpolation, including fractional
  // replay frames. A sphere rejects pieces still high in the air.
  private support(part: Segment, m: Matrix4) {
    const { center, size, points = part.hull } = part, e = m.elements;
    const y = e[13] + e[1]*center.x + e[5]*center.y + e[9]*center.z;
    if (y - this.floor > size.length() * .5) return;
    let low = 0;
    for (let i = 0; i < points.length; i += 3)
      low = Math.min(low, e[1]*points[i] + e[5]*points[i+1] + e[9]*points[i+2]);
    e[13] += Math.max(0, this.floor - y - low);
  }
  dispose() {
    this.world?.free();
    this.world = undefined;
    this.scene = undefined;
    for (const f of this.pieces) f.body = undefined;
  }
}
const next = new Vector3(),
  other = new Quaternion();
