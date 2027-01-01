import { suspension, WheelTrack } from './axles.ts';
// The skin palette also works for rigid machinery, one weight per vertex.
// All parts of one type share one instanced draw, even after disassembly.
import * as T from 'three';
import { loader } from './gltf.ts';
import { Batch } from './batch.ts';
import { Reach } from './cull.ts';
import { chooses, lend, print } from './yardLod.ts';
import { lists } from './lod.ts';
import { animate } from './actors.ts';
import { depth, modelMaterial } from './material.ts';
import { Breakaway, loadPhysics, type Segment, type Fragment } from './wreck.ts';
import { frameAt, pose, POSE, type Recording, type Index } from '../recording.ts';
import { HZ, type BodyMeta, type SimEvent } from '../../sim/tune.ts';
import { PIVOT, SHORT, swing, swingAt, type Swing } from './trebuchet.ts';
import { hash } from '../../sim/math.ts';
import { isTower } from '../../sim/belfry.ts';
import { towerLook, type TowerLook } from './towers.ts';
import { bastionFalls, bastionParts } from './bastion.ts';
import { spun } from './windlass.ts';
import { CART, tilted } from './volley.ts';

export type SiegeKind = 'catapult' | 'trebuchet' | 'tower' | 'ram' | 'bastion' | 'volley';
type Motion = { distance: number; yaw: number };
type Rig = Map<string, T.Matrix4>;
export type Playhead = { r: Recording; idx: Index; tick: number; body: BodyMeta };
const V = () => new T.Vector3(),
  M = () => new T.Matrix4();
const point = V(),
  axis = V(),
  rotation = new T.Quaternion(),
  base = M(),
  local = M(),
  identity = M();
const none = new T.Matrix4().makeScale(0, 0, 0);
const box = new T.Box3(),
  part = new T.Box3(),
  around = new T.Box3();
const track = new Float32Array(POSE),
  prior = new Float32Array(POSE);
const smooth = T.MathUtils.smoothstep;
const size = 32;
function palette(rows: number) {
  return new T.DataTexture(new Float32Array(size * 16 * rows), size * 4, rows, T.RGBAFormat, T.FloatType);
}
export function ramArc(w: number, stop: number) {
  const pull = w < 0.72 ? smooth(w, 0, 0.72) : Math.cos((((w - 0.72) / 0.28) * Math.PI) / 2);
  const z = stop - (stop + 0.67) * pull;
  return [1.8 - Math.sqrt(0.98 ** 2 - z * z), z];
}
/** The ramp of a wooden tower lies ahead of its hinge at 0, and stands up at `up`. */
export function bridgePitch(w: number, landing?: number, { hinge, ramp, up } = towerLook('tower')) {
  const angle = landing === undefined ? 0.08 : -Math.asin(T.MathUtils.clamp((landing - hinge[0]) / ramp, -0.9, 0.9));
  return T.MathUtils.lerp(up, angle, smooth(w, 0, 1));
}
function mount(m: T.Matrix4, root: T.Matrix4, x: number, y: number, z: number, pitch = 0) {
  return m.multiplyMatrices(root, local.makeRotationX(pitch).setPosition(x, y, z));
}
// Moving parts are in joint-local space. The static pieces and wheels are
// in chassis space, so each wheel spins about its own hub, including in a turn.
export function articulate(
  type: SiegeKind,
  rig: Rig,
  root: T.Matrix4,
  w: number,
  travel?: Motion,
  stop = 0.28,
  landing?: number,
  sw: Swing | undefined = type === 'trebuchet' ? swing(w) : undefined,
  look: TowerLook | undefined = isTower(type) ? towerLook(type) : undefined,
) {
  if (type === 'bastion') return bastionParts(rig, root, w, travel, stop, landing, look);
  for (const [name, m] of rig) {
    if (type === 'volley') {
      const { wheel, axle } = CART;
      if (name === 'wheelL' || name === 'wheelR') mount(m, root, name === 'wheelL' ? -wheel[0] : wheel[0], wheel[1], wheel[2], travel ? (travel.distance + (name === 'wheelL' ? 1 : -1) * wheel[0] * travel.yaw) / wheel[1] : 0);
      else if (name === 'drum') mount(m, root, 0, axle[0], axle[1], -w * CART.turns);
      else if (name === 'lever') mount(m, root, CART.lever[0], CART.lever[1], CART.lever[2], stop);
      else if (landing && /^(bow|line|tie)/.test(name)) m.multiplyMatrices(root, tilted(name, landing, local));
      else m.copy(root);
      continue;
    }
    if (name.startsWith('wheel')) {
      const ram = type === 'ram',
        [side, y, ahead] = look?.wheel ?? (ram ? [0.708, 0.36, 1.2] : [0.762, 0.37, 0.85]);
      const x = (name[5] === 'L' ? -1 : 1) * side,
        z = (name[6] === 'F' ? 1 : name[6] === 'M' ? 0 : -1) * ahead;
      const a = travel ? (travel.distance - x * travel.yaw) / y : 0;
      mount(m, root, x, y, z, a);
      m.setPosition(point.set(-x, -y, -z).applyMatrix4(m));
    } else if (name === 'arm') mount(m, root, 0, 0.56, -0.02, 0.14 - 1.52 * w);
    else if (name === 'drum') {
      if (type === 'catapult') mount(m, root, 0, 0.591, -1.223, -spun('catapult', w));
      else mount(m, root, 0, 0.64, -1.36, sw!.drum);
    } else if (name === 'bridge') mount(m, root, 0, look!.hinge[0], look!.hinge[1], bridgePitch(w, landing, look));
    else if (name === 'log') {
      const [y, z] = ramArc(w, stop);
      mount(m, root, 0, y, z);
    } else if (name === 'tip' || name === 'spar') mount(m, root, 0, PIVOT, 0, sw!.arm);
    else if (name.startsWith('box') || name.startsWith('stone')) {
      mount(m, root, 0, PIVOT - SHORT * Math.cos(sw!.arm), -SHORT * Math.sin(sw!.arm), sw!.box);
    } else m.copy(root);
  }
}

// Keep the extreme point in each of 98 directions. This retains the long
// diagonals of the frame without asking Rapier to collide the display mesh.
export function fitHulls(geometry: T.BufferGeometry, groups: { label: string; bit: number }[]): Segment[] {
  const { position, _bones } = geometry.attributes;
  const vertices = groups.map(() => [] as T.Vector3[]);
  for (let i = 0; i < position.count; i++) vertices[_bones.getX(i)].push(V().fromBufferAttribute(position, i));
  return groups.map((g, i) => {
    const list = vertices[i],
      b = new T.Box3().setFromPoints(list),
      center = b.getCenter(V()),
      size = b.getSize(V());
    if (!list.length) throw Error('Empty segment ' + g.label);
    const hull = new Set<T.Vector3>();
    for (let x = -2; x <= 2; x++)
      for (let y = -2; y <= 2; y++)
        for (let z = -2; z <= 2; z++) {
          axis.set(x, y, z);
          if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) === 2) hull.add(list.reduce((a, b) => (a.dot(axis) > b.dot(axis) ? a : b)));
        }
    // The hull references members of the same list. Recentre once, then
    // retain the full positions for exact ground support after interpolation.
    const points = new Float32Array(list.length * 3);
    list.forEach((p, j) => p.sub(center).toArray(points, 3*j));
    return {
      ...g,
      center,
      size,
      points,
      hull: Float32Array.from([...hull].flatMap(p => p.toArray())),
    };
  });
}

type Fall = { motion: Breakaway; tick: number; bit: number };
function disposeSurface(surface: T.MeshStandardMaterial) {
  // glTF packs roughness and metalness into the same texture.
  for (const map of new Set([surface.map, surface.normalMap, surface.roughnessMap, surface.metalnessMap])) map?.dispose();
  surface.dispose();
}

export class SiegeBatch extends Batch {
  private matrices = new Map<string, T.Matrix4>();
  private texture = { value: palette(4) };
  private shadow = new T.MeshDepthMaterial();
  private surface?: T.MeshStandardMaterial;
  private R?: Awaited<ReturnType<typeof loadPhysics>>;
  private segments: Segment[] = [];
  private requested = false;
  private generation = 0;
  private record?: Recording;
  private falls = new Map<SimEvent, Fall>();
  /** Around every part of each engine, wherever it has come to lie. */
  private reach = new Reach();
  type: SiegeKind;
  /** The measures of a siege tower, which comes in several heights. */
  readonly look?: TowerLook;
  constructor(type: SiegeKind, storeys?: number) {
    super(new T.BufferGeometry(), { cap: 4 });
    this.type = type;
    if (isTower(type)) this.look = towerLook(type, storeys);
  }
  ready() {
    if (!this.requested && typeof window !== 'undefined') void this.load();
    return this.segments.length > 0;
  }
  private async load() {
    this.requested = true;
    const id = this.generation;
    try {
      const model = this.look?.model ?? this.type;
      const [asset, R] = await Promise.all([loader.loadAsync('/siege/' + model + '.glb'), loadPhysics(), lists('siege/' + model)]);
      const part = asset.scene.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
      const { geometry: g, material: surface } = part;
      if (id !== this.generation) {
        g.dispose();
        disposeSurface(surface);
        return;
      }
      const groups = fitHulls(g, part.userData.groups);
      if (!surface.map || !groups.length || groups.length > size || !g.index) {
        g.dispose();
        disposeSurface(surface);
        throw Error('Invalid siege pack');
      }
      const n = g.attributes.position.count,
        flags = new T.BufferAttribute(new Float32Array(n * 4), 4);
      for (let i = 0; i < n; i++) {
        const label = groups[g.attributes._bones.getX(i)].label;
        flags.setY(
          i,
          label.startsWith('stone')
            ? 0
            : label.startsWith('roof')
              ? 0.9
              : label === 'log' && g.attributes.position.getZ(i) > 1.43
                ? -1
                : 2,
        );
      }
      g.setAttribute('aS', flags);
      // A model may bring how much of the sky each point sees.
      const sky = g.attributes._sky, tone = new Float32Array(3 * n).fill(1.29);
      if (sky) for (let i = 0; i < 3 * n; i++) tone[i] *= sky.getX(Math.floor(i / 3));
      g.setAttribute('aCol', new T.BufferAttribute(tone, 3));
      g.setAttribute('aOff', new T.BufferAttribute(new Float32Array(3 * n), 3));
      g.addGroup(0, g.index.count, 0);
      const of = print(g),
        [view, cast] = await Promise.all(['view ', 'cast '].map((k) => lists('siege/' + model, k + of)));
      if (view && cast) lend(g, view.lists, cast.lists);
      if (id !== this.generation) {
        g.dispose();
        disposeSurface(surface);
        return;
      }
      // Keep the tower's baked relief and iron finish, and the old finish on plain engines.
      surface.side = T.DoubleSide;
      if (!surface.roughnessMap) surface.roughness = 0.8;
      this.surface = surface;
      animate(modelMaterial(surface), this.texture, false, false);
      this.shadow.onBeforeCompile = depth.onBeforeCompile;
      animate(this.shadow, this.texture, true, false);
      this.mesh.customDepthMaterial = this.shadow;
      this.install({ geometry: g, materials: [surface] }, true);
      this.mesh.boundingSphere = this.reach;
      this.mesh.frustumCulled = true;
      chooses(this.mesh, this.reach);
      for (const g of groups) this.matrices.set(g.label, M());
      this.R = R;
      this.segments = groups;
    } catch (error) {
      console.warn('Using modular ' + this.type, error);
    }
  }
  private release(head: Playhead, event: SimEvent, previous: number, active: Fall[], landing?: number): Fall | undefined {
    const { r, idx, body: b } = head,
      t = event.tick,
      fi = frameAt(r, t);
    if (!pose(r, b.slot, t, fi, track) || !this.R) return;
    const gone = event.type === 'wrecked';
    if (gone && fi > 0 && pose(r, b.slot, t - 1, frameAt(r, t - 1), prior)) previous |= prior[10];
    // Read the recorded bitfield, never the translated event description.
    let bit = 0;
    if (!gone) {
      for (let i = fi; i < r.frames.length && r.frames[i].tick <= t + 6; i++) {
        if (r.frames[i].tick < t) continue;
        pose(r, b.slot, r.frames[i].tick, i, prior);
        bit = prior[10] & ~previous;
        if (bit) break;
      }
      if (!bit) return;
    }
    rotation.fromArray(track, 3);
    point
      .set(0, -b.dims[1] / 2, 0)
      .applyQuaternion(rotation)
      .add(axis.fromArray(track));
    base.makeRotationFromQuaternion(rotation).setPosition(point);
    if (this.type === 'catapult' || this.type === 'trebuchet' || this.type === 'volley') {
      axis.set(0, 0, 1).applyQuaternion(rotation);
      base.multiply(local.makeRotationY(idx.turn(b.id, t, track[0], track[2], Math.atan2(axis.x, axis.z))));
    }
    const earlier = Math.max(b.born, t - 6),
      velocity = V();
    if (earlier < t && pose(r, b.slot, earlier, frameAt(r, earlier), prior))
      velocity
        .fromArray(track)
        .sub(axis.fromArray(prior))
        .multiplyScalar(HZ / (t - earlier))
        .clampLength(0, 3);
    const initial = new Map(this.segments.map((s) => [s.label, M()]));
    // A break can be the first frame rendered after a seek. Recover the
    // wheel angle and support pose at the event, never the last screen frame.
    if (previous & 4) base.multiply(suspension(this.look, r, b.slot, t));
    const roll = this.type === 'trebuchet' ? undefined : new WheelTrack().at(r, b.slot, t);
    articulate(this.type, initial, base, track[8] % 2, roll, this.type === 'bastion' ? t / HZ : this.type === 'volley' ? 0 : b.dims[2] / 2 + 0.35 - 2.18, this.type === 'volley' ? idx.tilt(b.id, t) : landing,
      this.type === 'trebuchet' ? swingAt(r, head.idx, b.id, t, track[8] % 2) : undefined, this.look);
    const falling: Fragment[] = [];
    for (const [i, part] of this.segments.entries()) {
      if ((gone ? !!(part.bit & previous) : !(part.bit & bit)) || (part.label === 'raid' && b.side !== 'raid')) continue; // only the raiders nail boards to the front of their volley cart
      const primary = ['arm', 'log', 'bridge', 'tip'].includes(part.label);
      const delay = primary
        ? 0
        : part.label.startsWith('stone')
          ? 12
          : Math.floor(hash(i + 11, t) * (gone ? 14 : 8)) + (gone ? 1 : 3);
      falling.push({ part, initial: initial.get(part.label)!, delay, ...(gone && this.type === 'bastion' && bastionFalls(part.label, base, hash(i, t))) });
    }
    if (gone) for (const f of active) f.motion.resume(t - f.tick, falling);
    const motion = new Breakaway(
      this.R,
      falling,
      b.slot * 101 + t,
      velocity,
      V().fromArray(event.pos),
      this.type === 'ram' && bit === 2 ? base : undefined,
      0, { r, source: b, tick: t },
    );
    return { motion, tick: t, bit };
  }
  draw(
    root: T.Matrix4,
    w: number,
    lost: number,
    travel?: Motion,
    stop?: number,
    landing?: number,
    head?: Playhead,
    dead = false,
  ) {
    const rig = this.matrices;
    articulate(this.type, rig, root, w, travel, stop, landing,
      this.type === 'trebuchet' && head ? swingAt(head.r, head.idx, head.body.id, head.tick, w) : undefined, this.look);
    for (const s of this.segments) if (dead || s.bit & lost || (s.label === 'raid' && head?.body.side !== 'raid')) rig.get(s.label)!.copy(none);
    if (head) {
      const { r, idx, body, tick } = head;
      if (this.record !== r) {
        this.clearFalls();
        this.record = r;
      }
      const events = idx.engineDamage.get(body.id);
      if (events) {
        let previous = 0;
        const active: Fall[] = [];
        for (const e of events) {
          if (e.tick > tick) break;
          if (e.type === 'repair') {
            if (
              pose(r, body.slot, Math.min(tick, e.tick + 3), frameAt(r, Math.min(tick, e.tick + 3)), prior) &&
              !prior[10]
            ) {
              previous = 0;
              active.length = 0;
            }
            continue;
          }
          let fall = this.falls.get(e);
          if (!fall) {
            fall = this.release(head, e, previous, active, landing);
            if (!fall) continue;
            this.falls.set(e, fall);
          }
          if (e.type === 'wrecked') active.length = 0;
          previous |= fall.bit;
          active.push(fall);
        }
        for (const f of active) if (dead || f.bit & lost || tick - f.tick < 3) f.motion.pose(tick - f.tick, rig);
      }
    }
    const old = this.texture.value;
    if (this.n >= old.image.height) {
      const next = palette(old.image.height * 2);
      next.image.data!.set(old.image.data!);
      this.texture.value = next;
      old.dispose();
    }
    const buf = this.texture.value.image.data as Float32Array;
    this.segments.forEach(({ label }, i) => rig.get(label)!.toArray(buf, (this.n * size + i) * 16));
    this.put(identity);
    return rig;
  }
  private clearFalls() {
    for (const f of this.falls.values()) f.motion.dispose();
    this.falls.clear();
  }
  private bounds() {
    const { reach, segments, n } = this,
      poses = this.texture.value.image.data as Float32Array;
    if (reach.each.length < n * 4) reach.each = new Float32Array(n * 8);
    reach.n = n;
    reach.r = 0;
    around.makeEmpty();
    for (let i = 0; i < n; i++) {
      box.makeEmpty();
      for (const [j, { center, size: s }] of segments.entries()) {
        base.fromArray(poses, (i * size + j) * 16);
        const wide = base.getMaxScaleOnAxis();
        if (wide) box.union(part.setFromCenterAndSize(point.copy(center).applyMatrix4(base), axis.setScalar(s.length() * wide)));
      }
      if (box.isEmpty()) box.expandByPoint(point.set(0, 0, 0));
      box.getCenter(point).toArray(reach.each, i * 4);
      reach.each[i * 4 + 3] = 1;
      reach.r = Math.max(reach.r, box.getSize(axis).length() / 2);
      around.union(box);
    }
    around.getCenter(reach.center);
    // A blow shakes a machine a little beyond its parts.
    reach.radius = around.getSize(axis).length() / 2 + 0.3;
  }
  override end() {
    super.end();
    if (!this.n) return;
    this.texture.value.needsUpdate = true;
    if (this.segments.length) this.bounds();
  }
  override dispose() {
    this.clearFalls();
    this.record = undefined;
    this.generation++;
    this.requested = false;
    this.segments = [];
    this.matrices.clear();
    this.texture.value.dispose();
    if (this.surface) disposeSurface(this.surface);
    this.surface = undefined;
    this.shadow.dispose();
    super.dispose();
  }
}
