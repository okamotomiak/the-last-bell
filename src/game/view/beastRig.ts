// The skeleton of the dog and the bear. A pose is a short list of numbers: where the trunk is,
// how the back bends, where the head looks and where each paw stands. The legs are then solved
// from the paws up, so a planted paw stays put while the body moves over it.
import * as T from 'three';

export type Beast = 'dog' | 'bear' | 'dornak' | 'zombear';
export const LEGS = ['armL', 'armR', 'legL', 'legR'] as const;
/** Channels of a pose. Metres and radians, facing +z. A positive pitch turns the nose or the toes down. */
export const CH = ['x', 'y', 'z', 'pitch', 'yaw', 'roll',
  'flex', 'bend', 'twist',        // back arched up, chest turned to its left, chest rolled against the hips
  'neck', 'neckYaw', 'head', 'headYaw', 'headRoll', 'jaw', 'ears',  // neck: raised is negative. jaw: 0 shut, 1 wide. ears: 1 flat back
  'tail', 'tailYaw', 'curl', 'breath', 'slide'] as const;
export type Channel = typeof CH[number];
export type Pose = Record<Channel, number> & { paw: Float64Array[] };
/** Of one paw: left, up, forward, heel raised, toes bent, how much of the body's weight it carries, turned to the left. */
export const PAW = 7;
export const newPose = (): Pose => ({ ...Object.fromEntries(CH.map(k => [k, 0])) as Record<Channel, number>, paw: LEGS.map(() => new Float64Array(PAW)) });

const { clamp, smoothstep: s } = T.MathUtils;
const V = () => new T.Vector3(), Q = () => new T.Quaternion();
const euler = new T.Euler(0, 0, 0, 'YXZ'), a = V(), b = V(), n = V(), pole = V(), mid = V(), end = V(), m = new T.Matrix4();
const e1 = V(), e2 = V(), e3 = V(), qa = Q(), qb = Q(), X = new T.Vector3(1, 0, 0), UNIT = new T.Vector3(1, 1, 1), size = V();

export type Body = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> & { userData: { joints: string[]; parents: number[]; rest: number[]; tips: number[]; support: number[]; muzzle: number; /** floor of the platform on its back: middle x y z, half width, half length */ deck?: number[] } };
export type AnimalModel = T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>;

/** A mesh of its own for one animal, sharing shape and picture with the others. */
export function animalModel(base: Body): AnimalModel {
  const { joints, rest } = base.userData;
  const bones = joints.map((name, i) => {
    const bone = new T.Bone();
    bone.name = name;
    bone.matrixWorld.setPosition(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]);
    return bone;
  });
  const mesh = new T.SkinnedMesh(base.geometry, base.material.clone()) as AnimalModel;
  // The bones hold places within the mesh, not in the yard, and are not part of the scene.
  mesh.bindMode = T.DetachedBindMode;
  mesh.bind(new T.Skeleton(bones, bones.map(x => x.matrixWorld.clone().invert())), new T.Matrix4());
  mesh.userData = base.userData;
  // The loose bound covers every stretch, so no bones are needed to cull it.
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0, .5, 0), base.userData.deck ? 6 : 3);
  return mesh;
}

/** Turns the resting triangle of a limb onto the solved one. */
function basis(out: T.Quaternion, dir: T.Vector3, normal: T.Vector3) {
  e1.copy(dir).normalize();
  e2.copy(normal).addScaledVector(e1, -normal.dot(e1)).normalize();
  e3.crossVectors(e1, e2);
  return out.setFromRotationMatrix(m.makeBasis(e1, e2, e3));
}

type Limb = { front: boolean; side: number; root: number; ids: number[]; l1: number; l2: number; upper: T.Quaternion; lower: T.Quaternion; /** how far the elbow or knee points outward */ out: number };
export class BeastRig {
  readonly at: T.Vector3[]; readonly turn: T.Quaternion[]; readonly rest: T.Vector3[];
  readonly id: Record<string, number> = {};
  readonly limbs: Limb[];
  /** Where each paw stands when the animal just stands: the ball of the paw, on the ground. */
  readonly home: T.Vector3[];
  /** Height of the hip over the ground. Everything about the stride scales with it. */
  readonly hip: number;
  readonly dog: boolean; readonly kind: Beast;
  /** The zombie bear was modelled with its jaw hanging open. Everyone else's is shut. */
  private readonly gape: number;
  /** How far each paw was out of reach of its leg in the last pose, in metres. */
  readonly short = [0, 0, 0, 0];
  /** How far its feet lie over on their side, in radians. They stand flat unless it is falling. */
  tip = 0;
  /** How far the end of its tail lags behind the root, to the side: an S travels down it instead of one stiff bow. */
  lash = 0;
  /** What a clip does with each of the four parts of its tail: pitch and yaw, on top of everything else. */
  readonly whip = new Float64Array(8);
  private readonly muzzle: T.Vector3;
  constructor(body: { userData: Body['userData']; geometry: T.BufferGeometry }, kind: Beast) {
    const { joints, rest, muzzle } = body.userData;
    this.kind = kind; this.dog = kind === 'dog'; this.gape = kind === 'zombear' ? 1 : 0;
    joints.forEach((name, i) => { this.id[name] = i; });
    this.rest = joints.map((_, i) => new T.Vector3().fromArray(rest, i * 3));
    this.at = this.rest.map(p => p.clone());
    this.turn = joints.map(Q);
    this.muzzle = V().fromBufferAttribute(body.geometry.attributes.position as T.BufferAttribute, muzzle);
    this.limbs = LEGS.map(name => {
      const front = name[0] === 'a', s = name[3], side = s === 'L' ? 1 : -1;
      const ids = (front ? ['blade', 'upper', 'fore', 'paw', 'toes'] : ['thigh', 'shin', 'hock', 'pad']).map(k => this.id[k + s]);
      const [i, j, k] = front ? ids.slice(1) : ids, [p, q, r] = [this.rest[i], this.rest[j], this.rest[k]];
      const bend = V().subVectors(q, p).cross(b.subVectors(r, q));
      return { front, side, root: this.id[front ? 'chest' : 'pelvis'], ids, l1: p.distanceTo(q), l2: q.distanceTo(r),
        upper: basis(Q(), a.subVectors(q, p), bend).invert(), lower: basis(Q(), b.subVectors(r, q), bend).invert(),
        // Elbows point back and knees point forward, both a little outward.
        out: front ? .12 : .3 };
    });
    const y = (k: string) => this.rest[this.id[k]].y;
    this.hip = y('thighL');
    const f = this.rest[this.id.upperL].z, h = this.rest[this.id.thighL].z;
    this.home = this.dog
      ? [V().set(.105, 0, f - .005), V().set(-.105, 0, f - .005), V().set(.105, 0, h - .035), V().set(-.105, 0, h - .035)]
      : kind === 'dornak' ? [V().set(.82, 0, f + .22), V().set(-.82, 0, f + .22), V().set(.57, 0, h - .02), V().set(-.57, 0, h - .02)]
      : kind === 'bear' ? [V().set(.235, 0, f - .01), V().set(-.235, 0, f - .01), V().set(.25, 0, h + .05), V().set(-.25, 0, h + .05)]
      : [V().set(.31, 0, f + .06), V().set(-.31, 0, f + .06), V().set(.35, 0, h + .06), V().set(-.35, 0, h + .06)];
  }
  /** Turns joint `i` to a heading given in the animal's own frame and hangs it from `from`. */
  private hang(i: number, from: number, pitch: number, yaw: number, roll: number) {
    this.turn[i].setFromEuler(euler.set(pitch, yaw, roll, 'YXZ')); this.told(i);
    this.at[i].subVectors(this.rest[i], this.rest[from]).applyQuaternion(this.turn[from]).add(this.at[from]);
  }
  /** Turns a joint of the back as the clip has it. Those the clip does not tell lie between two that it does. */
  private told(i: number) {
    const { bends: B, id } = this, k = B && [id.pelvis, id.chest, id.neck2, id.head, id.spine1, id.spine2, id.neck1].indexOf(i); if (!B || k! < 0) return;
    const [f, g, u] = ([[0, 0, 0], [1, 1, 0], [2, 2, 0], [3, 3, 0], [0, 1, .3], [0, 1, .7], [1, 2, .5]] as const)[k!]; qa.fromArray(B.to, 28 + f * 4).normalize(); if (u) qa.slerp(qb.fromArray(B.to, 28 + g * 4).normalize(), u); this.turn[i].slerp(qa, B.w);
  }
  private trunk(p: Pose, drop: number, tip: number) {
    const { id, at, rest, turn } = this;
    const { pelvis, spine1, spine2, chest, neck1, neck2, head, jaw } = id;
    const pitch = p.pitch + tip, half = p.flex / 2, hipPitch = pitch - half, chestPitch = pitch + half, hipYaw = p.yaw - p.bend / 2, chestYaw = p.yaw + p.bend / 2;
    turn[spine2].setFromEuler(euler.set(pitch + half * .4, p.yaw + p.bend * .2, p.roll + p.twist * .2, 'YXZ')); this.told(spine2);
    turn[spine1].setFromEuler(euler.set(pitch - half * .4, p.yaw - p.bend * .2, p.roll - p.twist * .2, 'YXZ')); this.told(spine1);
    turn[pelvis].setFromEuler(euler.set(hipPitch, hipYaw, p.roll - p.twist / 2, 'YXZ')); this.told(pelvis);
    // An arched back also rises in the middle.
    at[spine2].copy(rest[spine2]).add(a.set(p.x, p.y - drop + this.hip * .12 * p.flex * (1 - (this.bends?.w ?? 0)), p.z));
    at[spine1].copy(rest[spine1]).sub(rest[spine2]).applyQuaternion(turn[spine1]).add(at[spine2]);
    at[pelvis].copy(rest[pelvis]).sub(rest[spine1]).applyQuaternion(turn[pelvis]).add(at[spine1]);
    this.hang(chest, spine2, chestPitch, chestYaw, p.roll + p.twist / 2);
    // The head keeps its own heading while the body rocks beneath it. The neck makes up the difference.
    const chestRoll = p.roll + p.twist / 2;
    const mix = (k: number, from: number, to: number) => from + (to - from) * k;
    const hp = p.head, hy = p.headYaw + p.yaw, hr = p.headRoll + p.roll;
    this.hang(neck1, chest, mix(.35, chestPitch, hp) + p.neck, mix(.35, chestYaw, hy) + p.neckYaw * .6, mix(.35, chestRoll, hr));
    this.hang(neck2, neck1, mix(.68, chestPitch, hp) + p.neck * .8, mix(.68, chestYaw, hy) + p.neckYaw, mix(.68, chestRoll, hr));
    this.hang(head, neck2, hp, hy, hr);
    turn[jaw].copy(turn[head]).multiply(qa.setFromAxisAngle(X, this.dog ? (p.jaw - .62) * .62 : (p.jaw - this.gape) * .5));
    at[jaw].subVectors(rest[jaw], rest[head]).applyQuaternion(turn[head]).add(at[head]);
    for (const s of [1, -1]) {
      const i = id[s > 0 ? 'earL' : 'earR'];
      turn[i].copy(turn[head]).multiply(qa.setFromEuler(euler.set(-.25 * p.ears, s * .75 * p.ears, s * -.3 * p.ears)));
      at[i].subVectors(rest[i], rest[head]).applyQuaternion(turn[head]).add(at[head]);
    }
    let from = pelvis;
    for (let k = 1; k < 5; k++) {
      const i = id['tail' + k];
      this.hang(i, from, hipPitch * (1 - k * .2) - p.tail * (.45 + k * .14) - p.curl * (k - 1) * .33 + this.whip[k * 2 - 2], hipYaw * (1 - k * .18) + p.tailYaw * (.2 + k * .27) + this.lash * (k - 1.6) + this.whip[k * 2 - 1], (p.roll - p.twist / 2) * (1 - k * .2));
      // On its back a tail that lags behind the hips would swing right through them.
      if (this.bends) turn[i].slerp(turn[pelvis], this.bends.w);
      from = i;
    }
  }
  /** Root of a leg, and the wrist or hock that its paw asks for. Returns how far the leg falls short. */
  private leg(i: number, p: Pose, solve: boolean) {
    const L = this.limbs[i], { at, turn, rest } = this, w = p.paw[i], [r0, r1, r2, r3, r4] = L.ids;
    const heel = w[3], paw = L.front ? r3 : r2, ball = L.front ? r4 : r3;
    const told = this.bends?.w ?? 0; turn[paw].setFromEuler(euler.set(heel, w[6], this.tip));
    turn[ball].setFromEuler(euler.set(w[4], w[6], this.tip));
    if (told) { const { to } = this.bends!, o = 12 + i * 4; turn[ball].premultiply(qa.copy(turn[paw]).invert()); turn[paw].slerp(qa.set(to[o], to[o + 1], to[o + 2], to[o + 3]).normalize(), told); turn[ball].premultiply(turn[paw]); }
    // A crouched animal has no room to lift a paw as high as a standing one.
    at[ball].set(w[0], w[1] * T.MathUtils.lerp(clamp(1 + p.y / (this.hip * .45), .4, 1), 1, told) + rest[ball].y, w[2]);
    at[paw].subVectors(rest[paw], rest[ball]).applyQuaternion(turn[paw]).add(at[ball]);
    end.copy(at[paw]);
    let top: number;
    if (L.front) {
      // The shoulder blade swings with the leg and rides up over the ribs when it carries weight.
      const reach = (w[2] - this.home[i].z) / this.hip, swing = -clamp(reach * .62 + w[1] / this.hip * .55, -.3, .5) * (1 - told);
      at[r0].subVectors(rest[r0], rest[L.root]).applyQuaternion(turn[L.root]).add(at[L.root]);
      at[r0].y += (w[5] - .5) * p.slide;
      turn[r0].copy(turn[L.root]).multiply(qa.setFromAxisAngle(X, swing));
      if (told) { const { to } = this.bends!, o = 44 + i * 4; turn[r0].slerp(qa.set(to[o], to[o + 1], to[o + 2], to[o + 3]).normalize(), told); }
      top = r1;
      at[top].subVectors(rest[top], rest[r0]).applyQuaternion(turn[r0]).add(at[r0]);
    } else {
      top = r0;
      at[top].subVectors(rest[top], rest[L.root]).applyQuaternion(turn[L.root]).add(at[L.root]);
    }
    const own = L.front && (this.dog || this.kind === 'bear') ? (L.l1 + L.l2) * (this.dog ? .24 : .32) * (1 - told) : 0, close = own && Math.max(0, own - a.subVectors(end, at[top]).length());
    // A paw that would pass through its own shoulder goes round it, outside and below.
    if (close) end.addScaledVector(n.set(L.side * .7, this.dog ? 0 : -.7, 0).applyQuaternion(turn[L.root]), close);
    const d = a.subVectors(end, at[top]).length(), most = (L.l1 + L.l2) * .994, least = Math.abs(L.l1 - L.l2) + .12 * most;
    // How much lower the body must be for the paw to be in reach.
    const flat = Math.hypot(a.x, a.z), need = d <= most ? 0 : -a.y - Math.sqrt(Math.max(0, most * most - flat * flat));
    if (!solve) return Math.max(0, need) * Math.max(0, 1 - w[1] / (this.hip * .3));
    this.short[i] = Math.max(0, d - most);
    const mid1 = L.front ? r2 : r1, reach = clamp(d, least, most);
    a.divideScalar(d || 1);
    // Square to the leg, in the plane the joint bends in. A fixed heading would flip the elbow when the leg trails far behind.
    n.set(1, 0, 0).applyQuaternion(turn[L.root]);
    pole.crossVectors(a, n).multiplyScalar(L.front ? -1 : 1).addScaledVector(n, L.side * L.out);
    // Sunk down beside or below its own hock, that plane would throw a hind knee over from before the hip to behind the rump.
    const over = L.front ? 0 : 1 - s(-a.dot(n.set(0, 1, 0).applyQuaternion(turn[L.root])), 0, .5);
    if (over) pole.addScaledVector(n.set(0, 0, 1).applyQuaternion(turn[L.root]), over);
    // A bear flings its forelegs every way when it rears, and that plane would flip. Its elbow stays behind the arm and a little outside it, as in its clips.
    if (L.front && this.kind === 'bear') pole.set(L.side * .32, -.05, -.95).applyQuaternion(turn[L.root]);
    pole.addScaledVector(a, -pole.dot(a)).normalize();
    if (told) { const { to } = this.bends!; n.set(to[i * 3], to[i * 3 + 1], to[i * 3 + 2]).addScaledVector(a, -n.dot(a)).normalize(); // From the one to the other, and round the outer side of the leg where the two point more or less opposite ways.
      const apart = (1 - pole.dot(n)) / 2; b.set(L.side, 0, 0).applyQuaternion(turn[L.root]); b.addScaledVector(a, -b.dot(a)).normalize();
      pole.multiplyScalar(1 - told).addScaledVector(n, told).addScaledVector(b, 4 * told * (1 - told) * apart * apart).normalize(); }
    const along = (L.l1 * L.l1 + reach * reach - L.l2 * L.l2) / (2 * reach), out = Math.sqrt(Math.max(0, L.l1 * L.l1 - along * along));
    mid.copy(at[top]).addScaledVector(a, along).addScaledVector(pole, out);
    // A leg folded right up has its paw at its own shoulder, and the line between the two says nothing any more: there the clip's own upper bone holds, and the paw comes along.
    const tight = Math.max(told * (1 - s(d, .45 * most, .8 * most)), Math.min(1, told * 5) * (1 - s(d, .1 * most, .45 * most)));
    if (tight) { const { to } = this.bends!; b.set(to[i * 3], to[i * 3 + 1], to[i * 3 + 2]).normalize(); mid.sub(at[top]).divideScalar(L.l1).lerp(b, tight).normalize().multiplyScalar(L.l1).add(at[top]); end.sub(mid);
      // And where the paw belongs right at its own elbow, the way the paw is turned says where the lower bone comes from.
      end.addScaledVector(n.subVectors(rest[paw], rest[mid1]).normalize().applyQuaternion(turn[paw]), .8 * L.l2 * (1 - s(end.length(), 0, .4 * L.l2))).setLength(L.l2).add(mid); }
    else end.copy(at[top]).addScaledVector(a, reach);
    b.subVectors(mid, at[top]);
    n.crossVectors(b, a.subVectors(end, mid));
    if (n.lengthSq() < 1e-12) n.crossVectors(pole, b);
    basis(turn[top], b, n).multiply(L.upper);
    basis(turn[mid1], a.subVectors(end, mid), n).multiply(L.lower);
    at[mid1].copy(mid);
    // A leg that is still too short takes its paw along, rather than coming off at the wrist.
    if (d > most || d < least || tight) { b.subVectors(end, at[paw]); at[paw].add(b); at[ball].add(b); }
    return 0;
  }
  /** A clip that says for itself which way every elbow and knee points and how every paw is turned, and how much that counts: for a bear on its back none of the rules for standing ones hold. */
  bends?: { w: number; to: Float64Array };
  solve(p: Pose) {
    this.trunk(p, 0, 0);
    const front = Math.max(this.leg(0, p, false), this.leg(1, p, false)), back = Math.max(this.leg(2, p, false), this.leg(3, p, false));
    if (front || back) {
      // It gives way softly and only so far. A leg asked for more than that drags its paw.
      const most = this.hip * .16, give = (v: number) => most * (1 - Math.exp(-v / most)), f = give(front), h = give(back);
      this.trunk(p, (f + h) / 2, (f - h) / (this.rest[this.id.upperL].z - this.rest[this.id.thighL].z));
    }
    for (let i = 0; i < 4; i++) this.leg(i, p, true);
  }
  /** The tip of the muzzle after `solve`. */
  nose(out: T.Vector3) { const { head } = this.id; return out.subVectors(this.muzzle, this.rest[head]).applyQuaternion(this.turn[head]).add(this.at[head]); }
  /** Hands the pose to the model's bones. */
  write(mesh: AnimalModel, breath: number) {
    const { bones } = mesh.skeleton, { chest, spine2, spine1 } = this.id, deep = Math.max(0, breath - .05);
    // deeper than anything alive and calm breathes, the ribs carry the shoulder blades and the forelegs out with them
    if (deep) for (const L of this.limbs) if (L.front) { a.set(L.side * deep * this.hip * .34, 0, 0).applyQuaternion(this.turn[chest]); for (const i of L.ids) this.at[i].add(a); }
    for (let i = 0; i < bones.length; i++) {
      const k = i === chest ? breath : i === spine2 ? breath * .7 : i === spine1 ? deep : 0;
      bones[i].matrixWorld.compose(this.at[i], this.turn[i], k ? size.set(1 + k, 1 + k * .8, 1) : UNIT);
    }
  }
}
