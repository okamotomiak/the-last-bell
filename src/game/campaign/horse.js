import * as T from 'three';
import { prop } from './props.js';
import { detach, fitHorse } from './flow.js';

const { PI, sin, cos } = Math;
const V = (...xyz) => new T.Vector3(...xyz);
const ease = T.MathUtils.smoothstep;
const X = V(1, 0, 0),
  Y = V(0, 1, 0);
const stride = 1.51;
const point = (o) => o.getWorldPosition(V());

// Stance is linear in *distance*, not time. Even as the pair slow to a
// halt the planted hoof stays fixed on the road. Hind and fore contacts
// on one side land a quarter of a cycle apart.
export function footfall(distance, offset) {
  const phase = (distance / stride + offset) % 1;
  const lift = ease(phase, 0.59, 1);
  return { swing: phase < 0.59 ? 0 : Math.sin((PI * (phase - 0.59)) / 0.41) ** 2, forward: stride * (0.295 - phase + lift) };
}
export function approach(u) {
  // Constant pace, then ease to rest before the exchange. No integration
  // between frames so pausing or jumping directly to a line is repeatable.
  const k = Math.min(1, Math.max(0, u / 0.86));
  const t = Math.max(0, k - 0.76) / 0.24;
  return (3.51 * (k - 0.12 * t * t)) / 0.88;
}

// Store the joints in the horse's own metre space, before world scaling.
// Reconstruct the chain from its measured segment lengths, keeping the
// knee and hock on opposite sides of the bend.
function walkingRig(model) {
  const bones = {};
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    if (o.isBone) bones[o.name.replace(/^DEF-/, '').replace(/_\d+$/, '')] = o;
  });
  const rest = new Map(
    Object.values(bones).map((o) => [
      o,
      {
        position: point(o),
        rotation: o.getWorldQuaternion(new T.Quaternion()),
        local: o.quaternion.clone(),
      },
    ]),
  );
  // Relax the upper lip over the incisors once in rest space. Use the
  // parent's local axes so the seal follows the head tilt on every step.
  for (const lip of [bones.lip_upperC, bones.lip_upperL, bones.lip_upperR]) {
    if (!lip) continue;
    const offset = lip === bones.lip_upperC ? 1 : 0.61;
    lip.position.copy(lip.parent.worldToLocal(rest.get(lip).position.clone()
      .addScaledVector(V(0, -0.039, 0.006), offset)));
  }
  const pelvis = bones.pelvis;
  const legs = [];
  for (const side of ['L', 'R'])
    for (const fore of [true, false]) {
      const chain = (
        fore ? ['humerus', 'radius', 'metacarpus', 'fore_pastern'] : ['femur', 'tibia', 'metatarsus', 'hind_pastern']
      ).map((n) => bones[n + side]);
      const xyz = chain.map((j) => rest.get(j).position);
      const lengths = xyz.slice(1).map((v, i) => v.distanceTo(xyz[i]));
      const offset = (side === 'L' ? 0.5 : 0) + (fore ? 0.75 : 0);
      legs.push({ chain, xyz, lengths, offset, fore });
    }
  const tilt = (bone, axis, radians) => {
    const base = rest.get(bone);
    const local = axis.clone().applyQuaternion(base.rotation.clone().invert());
    bone.quaternion.copy(base.local).multiply(new T.Quaternion().setFromAxisAngle(local, radians));
  };
  const base = pelvis.position.clone(),
    localUp = Y.clone()
      .applyQuaternion(pelvis.parent.getWorldQuaternion(new T.Quaternion()).invert())
      .divide(pelvis.parent.getWorldScale(V()));
  const inv = new T.Matrix4(),
    orientation = new T.Quaternion();
  function step(distance, weight, t) {
    const a = (distance / stride) * PI * 2;
    pelvis.position.copy(base).addScaledVector(localUp, -0.034 - weight * (0.036 + 0.016 * cos(a * 2)));
    tilt(bones.neck_01, X, 0.31 + 0.036 * sin(t * 1.84) + 0.076 * weight * sin(2 * a - 0.4));
    tilt(bones.neck_03, Y, -0.12 + 0.035 * sin(t * 2.7));
    tilt(bones.head, X, 0.065 + 0.052 * sin(t * 2.31));
    // The imported rest pose is a whinny. Rotate at the mandible, keeping
    // the tongue and bottom lip together and leaving room for the bit.
    if (bones.jaw) tilt(bones.jaw, X, -0.371 + 0.004 * sin(2.31 * t));
    tilt(bones.tail_01, X, -1.04 + 0.055 * cos(a));
    tilt(bones.tail_02, X, -0.32);
    tilt(bones.tail_03, Y, 0.17 * sin(t * 2.73));
    tilt(bones.ear_01L, X, 0.11 * sin(4 * t));
    tilt(bones.ear_01R, X, 0.14 * cos(3 * t + 0.2));
    model.updateWorldMatrix(true, false);
    inv.copy(model.matrixWorld).invert();
    model.getWorldQuaternion(orientation);
    for (const { fore, chain, xyz, lengths, offset } of legs) {
      const { swing, forward } = footfall(distance, offset);
      const lift = weight * swing;
      const root = point(chain[0]).applyMatrix4(inv);
      const end = xyz[3].clone();
      end.y += lift * (fore ? 0.16 : 0.129);
      end.z += weight * (forward + (fore ? 0.65 : -0.76) - end.z);
      const p = xyz.map((v) => v.clone());
      p[1].z += fore ? -0.08 : 0.09;
      p[2].z += fore ? 0.27 * lift : -0.21 * lift;
      // Forward/backward reaching keeps the hoof on its prescribed path.
      for (let it = 0; it < 6; it++) {
        p[3].copy(end);
        for (let i = 2; i >= 0; i--)
          p[i]
            .sub(p[i + 1])
            .setLength(lengths[i])
            .add(p[i + 1]);
        p[0].copy(root);
        for (let i = 1; i <= 3; i++)
          p[i]
            .sub(p[i - 1])
            .setLength(lengths[i - 1])
            .add(p[i - 1]);
      }
      for (let i = 0; i < 4; i++) {
        const adjust =
          i === 3
            ? new T.Quaternion().setFromAxisAngle(X, lift * 0.22)
            : new T.Quaternion().setFromUnitVectors(
                xyz[i + 1].clone().sub(xyz[i]).normalize(),
                p[i + 1].clone().sub(p[i]).normalize(),
              );
        const parent = chain[i].parent.getWorldQuaternion(new T.Quaternion());
        chain[i].quaternion.copy(parent.invert()).multiply(orientation).multiply(adjust).multiply(rest.get(chain[i]).rotation);
      }
    }
  }
  return { head: bones.head, step, bones };
}

// A reusable strip with a circular cross-section. Both ends are evaluated
// from the actual head and hand bones *after* posing, never from the camera.
function leather(parent) {
  const segments = 22,
    mesh = new T.Mesh(
      new T.CylinderGeometry(0.014, 0.014, 1, 7, segments, true),
      new T.MeshStandardMaterial({ color: 0x512917, roughness: 0.62, side: T.DoubleSide }),
    );
  const pos = mesh.geometry.attributes.position;
  mesh.frustumCulled = false;
  parent.add(mesh);
  return {
    draw(a, b, sag) {
      const d = b.clone().sub(a);
      for (let i = 0; i <= segments; i++) {
        const u = i / segments;
        const p = a.clone().lerp(b, u);
        p.y -= sag * 4 * u * (1 - u);
        const tangent = d.clone();
        tangent.y -= sag * 4 * (1 - 2 * u);
        tangent.normalize();
        const n = V().crossVectors(tangent, X).normalize(),
          bin = V().crossVectors(tangent, n);
        for (let j = 0; j <= 7; j++) {
          const theta = (2 * PI * j) / 7;
          const q = p
            .clone()
            .addScaledVector(n, 0.016 * sin(theta))
            .addScaledVector(bin, 0.012 * cos(theta));
          pos.setXYZ(i * 8 + j, q.x, q.y, q.z);
        }
      }
      pos.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
    },
    dispose() {
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
export function leadHorse(props, stage, curves) {
  const root = new T.Group();
  const horse = prop(root, props, 'stallion', 0, 0, 0);
  const fitted = [];
  // This rig was sculpted neighing. Its incisors are weighted partly to the
  // lips, so closing the jaw alone pushes them through the muzzle. Tuck the
  // two dental ridges inside the closed mouth on both road mesh variants.
  horse.updateMatrixWorld(true);
  horse.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || mesh.material.name !== 'Akhal_Teke_Baked_Mat') return;
    const geometry = mesh.geometry.clone();
    fitted.push(geometry);
    mesh.geometry = geometry;
    const pos = geometry.attributes.position, v = V();
    for (let i = 0; i < pos.count; ++i) {
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      const upper = ease(v.y, 1.653, 1.679) * (1 - ease(v.y, 1.705, 1.732)) * ease(v.z, 1.48, 1.54);
      const lower = ease(v.y, 1.596, 1.612) * (1 - ease(v.y, 1.641, 1.659)) * ease(v.z, 1.474, 1.511);
      if (!upper && !lower) continue;
      pos.setY(i, pos.getY(i) + 0.037 * upper - 0.022 * lower);
      pos.setZ(i, pos.getZ(i) - 0.039 * upper - 0.035 * lower);
    }
  });
  const rig = walkingRig(horse);
  const owned = [];
  const groom = fitHorse(horse, rig.bones, curves, owned);
  const halter = prop(horse, props, 'bridle', 0.058, 1.745, 1.473);
  if (halter) {
    const straps = halter.children[0];
    straps.position.set(0, -2.775, -2.175);
    halter.scale.set(0.73, 0.84, 0.87);
    halter.rotation.x = -0.58;
    // Fold the two loose leather ends back under the jaw, leaving the
    // metal rings fixed at their original lead and rein attachments.
    halter.updateWorldMatrix(true, true);
    halter.traverse((strap) => {
      if (!strap.isMesh || strap.material.name !== 'Material.010') return;
      const geometry = strap.geometry.clone();
      fitted.push(geometry);
      strap.geometry = geometry;
      const pos = geometry.attributes.position, v = V();
      const local = strap.matrixWorld.clone().invert();
      for (let i = 0; i < pos.count; ++i) {
        v.fromBufferAttribute(pos, i).applyMatrix4(strap.matrixWorld);
        const fold = 1 - ease(v.y, 1.456, 1.692);
        if (!fold) continue;
        v.x += (0.058 - v.x) * fold;
        v.y += 0.168 * fold;
        v.z -= 0.046 * fold;
        v.applyMatrix4(local);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      geometry.computeBoundingSphere();
    });
  }
  const ring = new T.Object3D();
  ring.position.set(-0.071, 1.727, 1.48);
  horse.add(ring);
  rig.head.attach(ring);
  if (halter) rig.head.attach(halter);
  const lead = leather(root);
  let secondRein;
  const offRing = ring.clone();
  rig.head.add(offRing);
  // Mirror the bit in horse space, before the animated neck moves it.
  offRing.position.copy(rig.head.worldToLocal(V(0.071, 1.727, 1.48)));
  stage.add(root);
  return {
    root,
    hooves: Object.entries(rig.bones).filter(([key]) => key.includes('pastern')).map(([, bone]) => bone),
    ride(rider, troupe, distance, time, wind) {
      // The rider and feet have the same travelled distance even when the shot eases.
      const pace = distance / 0.95;
      horse.scale.setScalar(0.95);
      horse.position.set(-2.64 + distance, 0, 1.61);
      horse.rotation.y = PI / 2;
      rig.step(pace, 1, time);
      rider.position.set(horse.position.x - 0.08, 0.635 - 0.016 * cos(4 * PI * pace / stride), horse.position.z);
      stage.updateMatrixWorld(true);
      groom?.(time, 1, wind);
      secondRein ??= leather(root);
      for (const [side, rein, bit] of [[1, lead, ring], [-1, secondRein, offRing]]) {
        const grip = rider.position.clone().add(V(0.40, 0.93, -side * 0.16));
        troupe.grasp('Varen', grip, 1, side);
        rein.draw(root.worldToLocal(point(bit)), root.worldToLocal(troupe.palm('Varen', side)), 0.082);
      }
    },
    pose(frame, calm, add, troupe, wind = 0) {
      const { cue, progress, time } = frame;
      const line = cue.line;
      const u = calm || line !== 0 ? 1 : progress;
      const pass = calm
        ? line
          ? 1
          : 0
        : line === 0
          ? ease(u, 0.82, 1) * 0.48
          : line === 1
            ? 0.48 + 0.52 * ease(progress, 0, 0.42)
            : 1;
      const distance = approach(u),
        remaining = 3.51 - distance;
      const walk = 1 - ease(u, 0.68, 0.9);
      const yaw = ease(u, 0.68, 0.94);
      const t = calm ? 0 : time + [0, 4.21, 7.79, 11.13][line];
      const tx = 0.425 + remaining,
        tz = 0.12;
      add('Tam', -0.788, 0, 0.96 + 0.32 * yaw, 0.33, { gesture: 0, lean: 0.056 * sin(PI * pass) });
      add('Teodor', tx, tz, -PI / 2 + 0.46 * yaw, -0.27 * yaw, {
        walk: walk * sin((distance / 1.32) * 2 * PI),
        stride: walk,
        stepPhase: (distance / 1.32) * 2 * PI,
        lean: 0.038 * walk + 0.064 * sin(PI * pass),
        gesture: 0,
        down: 0.15 * walk + 0.095 * sin(pass * PI),
      });
      // Lead by half a pace. The horse closes the gap during the last step.
      const slack = 1.45 * (1 - ease(u, 0.44, 0.94));
      horse.position.set(1.58 + remaining + slack, -0.004, -1.015);
      horse.rotation.y = -PI / 2;
      horse.scale.setScalar(0.97);
      rig.step((distance + 1.45 - slack) / 0.97, 1 - ease(u, 0.77, 0.95), t);
      stage.updateMatrixWorld(true);
      groom?.(t, walk, calm ? 0 : wind);
      const receive = ease(pass, 0.11, 0.62),
        give = 1 - ease(pass, 0.66, 1);
      const meet = V(tx - 0.31 - 0.31 * ease(pass, 0, 0.61) + slack * 0.52, 1.036 + 0.16 * sin(PI * pass), -0.326 + 0.154 * pass);
      troupe.grasp('Teodor', stage.localToWorld(meet.clone()), give, -1);
      troupe.grasp('Tam', stage.localToWorld(V(-0.205, 1.035 + 0.108 * sin(PI * pass), -0.132)), receive, 1);
      const palm = troupe.palm('Teodor', -1).lerp(troupe.palm('Tam', 1), ease(pass, 0.51, 0.7));
      lead.draw(stage.worldToLocal(point(ring)), stage.worldToLocal(palm), 0.18 + 0.033 * yaw);
      return { tx, remaining };
    },
    dispose() {
      root.removeFromParent();
      detach(owned);
      for (const part of fitted) part.dispose();
      lead.dispose();
      secondRein?.dispose();
      horse.traverse((o) => o.skeleton?.dispose());
    },
  };
}
