// Deck and cargo transforms come from the recording. Release hardware and
// loose rope ends are driven by the recorded catch event.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundUnder, obb, sizeOf, type Box, type Piece } from '../../sim/model.ts';
import { positionOf, rotationOf } from '../../sim/suspension.ts';
import { bark, handleTip, makeLine, mesh, placeLine, retainingWinch } from './suspensionArt.ts';

const up = new T.Vector3(0, 1, 0);
const scale = 0.83;
const tipLimit = 0.63;
// Put the visual eye on the upper outside edge of the hinge strap so
// stones can leave the tray without intersecting the limit lines.
const eye = (chute: boolean, sign: number, z: number) => new T.Vector3(sign * (chute ? 1.19 : 1.02), chute ? 0.24 : 0.131, z);
const iron = () => new T.MeshStandardMaterial({ color: 0x504940, metalness: 0.56, roughness: 0.46 });
const block = (w: number, h: number, d: number, x: number, y: number, z: number) => new T.BoxGeometry(w, h, d).translate(x, y, z);
const barrel = (r: number, w: number, x: number, y: number, z: number) =>
  new T.CylinderGeometry(r, r, w, 12).rotateZ(Math.PI / 2).translate(x, y, z);

// The hinge axis follows the two moving supports. The ropes end in the
// corner eyes, outside the lane along which the loose stones roll.
export function deadfallSides(deck: Piece, pieces: Piece[]) {
  const sling = deck.sling!;
  const chute = sling.deadfall === 'chute';
  return [sling.left, sling.right].flatMap((id, i) => {
    const anchor = pieces.find((p) => p.id === id);
    if (!anchor) return [];
    const sign = i ? 1 : -1;
    const turn = new T.Quaternion().setFromAxisAngle(up, ((deck.yaw - anchor.yaw - sign * 90) * Math.PI) / 180);
    const origin = up.clone().multiplyScalar(sizeOf(anchor)[1] / 2 - 0.14);
    const trigger = handleTip().multiplyScalar(scale).applyQuaternion(turn).add(origin);
    const hands = (chute ? [0.34] : [-0.34, 0.34]).map((z) => eye(chute, sign, z));
    const axle = chute ? { from: new T.Vector3(0, deck.y - anchor.y, 0), to: new T.Vector3(1.24 * sign, 0, -0.45) } : null;
    return [{ anchor, origin, turn, trigger, hands, axle }];
  });
}

type Side = ReturnType<typeof deadfallSides>[number];

/** Iron-bound open lattice, or edge rails over the ordinary painted deck. */
export function deckDetails(chute: boolean) {
  const wood: T.BufferGeometry[] = [],
    steel: T.BufferGeometry[] = [],
    trim: T.BufferGeometry[] = [];
  if (!chute) {
    for (const z of [-0.34, 0.34]) wood.push(block(2.5, 0.115, 0.17, 0, -0.012, z));
    wood.push(block(2.5, 0.135, 0.168, 0, 0, 0));
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.34;
      wood.push(block(0.17, 0.116, 0.9, x, 0.012, 0));
      for (const z of [-0.34, 0.34]) {
        steel.push(block(0.151, 0.053, 0.14, x, -0.083, z));
        steel.push(new T.ConeGeometry(0.073, 0.225, 5).rotateX(Math.PI).translate(x, -0.208, z));
        trim.push(new T.CylinderGeometry(0.038, 0.04, 0.025, 8).translate(x, 0.094, z));
      }
    }
    // Heavy caps and metal retaining straps read from the overhead camera.
    for (const z of [-0.34, 0.34]) steel.push(block(2.42, 0.051, 0.086, 0, 0.059, z));
  }
  for (const sign of [-1, 1]) {
    const x = sign * (chute ? 1.19 : 1.02);
    if (chute) {
      wood.push(block(0.112, 0.138, 0.89, x, 0.124, 0));
      steel.push(barrel(0.093, 0.36, 1.045 * sign, 0, -0.45), block(0.144, 0.052, 0.32, 1.04 * sign, -0.072, -0.29));
      steel.push(block(0.274, 0.038, 0.082, 1.075 * sign, 0.068, 0.34));
      for (const step of [0.91, 1.18]) trim.push(barrel(0.108, 0.041, step * sign, 0, -0.45));
    }
    for (const z of [-0.34, 0.34]) {
      steel.push(block(chute ? 0.13 : 0.203, chute ? 0.278 : 0.214, 0.079, x, chute ? 0.064 : 0.023, z));
      if (!chute || z > 0) trim.push(new T.TorusGeometry(0.063, 0.021, 6, 12).translate(...eye(chute, sign, z).toArray()));
    }
  }
  return { wood: mergeGeometries(wood), steel: mergeGeometries(steel), trim: mergeGeometries(trim) };
}

export function decorateDeck(load: T.Group, chute: boolean) {
  const g = deckDetails(chute);
  load.add(
    mesh(g.wood, bark()),
    mesh(g.steel, iron()),
    mesh(g.trim, new T.MeshStandardMaterial({ color: 0xd9a866, metalness: 0.46, roughness: 0.43 })),
  );
  const lip = new T.Group();
  lip.position.set(0, 0.068, 0.417);
  lip.add(
    mesh(block(2.18, 0.136, 0.054, 0, 0.068, 0), bark()),
    mesh(
      mergeGeometries([-0.72, 0, 0.72].flatMap((x) => [barrel(0.038, 0.19, x, 0, 0), block(0.068, 0.144, 0.07, x, 0.068, 0)])),
      iron(),
    ),
  );
  load.add(lip);
  return lip;
}

// Reuse the batched preview's tint. Build this only once per brush and
// reuse it while the pointer moves, including invalid placements.
export function previewDeck(parent: T.InstancedMesh, piece: Piece) {
  const name = piece.sling!.deadfall!;
  let model = parent.getObjectByName(name);
  if (!model) {
    const parts = Object.values(deckDetails(name === 'chute'));
    parts.push(block(2.18, 0.136, 0.054, 0, 0.136, 0.417));
    model = new T.Mesh(mergeGeometries(parts), parent.material);
    model.raycast = () => {};
    model.name = name;
    parent.add(model);
  }
  model.position.fromArray(positionOf(piece));
  model.quaternion.fromArray(rotationOf(piece));
  model.visible = true;
}

/** One rotating hinge pin per side on the chute. The grate has no pin. */
export function sideRig(root: T.Group, post: T.Group, load: T.Group, side: Side, latched: boolean) {
  const pin = side.axle && mesh(new T.CylinderGeometry(0.057, 0.057, 1, 12), iron());
  if (pin && side.axle) {
    root.add(pin);
    const hub = mesh(new T.CylinderGeometry(0.222, 0.222, 0.15, 12), iron());
    hub.position.copy(side.axle.from);
    post.add(hub);
  }
  const winch = latched || side.axle ? retainingWinch() : undefined;
  if (winch) {
    winch.mount.position.copy(side.origin);
    winch.mount.quaternion.copy(side.turn);
    winch.mount.scale.setScalar(scale);
    post.add(winch.mount);
  }
  const cords = winch
    ? side.hands.map((hand, i) => {
        const line = makeLine(0.032);
        root.add(line);
        const exit = winch.exit.clone();
        if (side.hands.length > 1) exit.x = (i ? 1 : -1) * 0.074;
        exit.multiplyScalar(scale).applyQuaternion(side.turn).add(side.origin);
        const initial = exit.clone().applyQuaternion(post.quaternion).add(post.position);
        const rest = initial.distanceTo(hand.clone().applyQuaternion(load.quaternion).add(load.position));
        return { hand, line, exit, rest };
      })
    : [];
  const from = new T.Vector3(),
    to = new T.Vector3(),
    tail = new T.Vector3();
  return function draw(elapsed: number) {
    const visible = post.visible && load.visible;
    if (pin && side.axle) {
      pin.visible = visible;
      if (visible) {
        from.copy(side.axle.from).applyQuaternion(post.quaternion).add(post.position);
        to.copy(side.axle.to).applyQuaternion(load.quaternion).add(load.position);
        pin.position.lerpVectors(from, to, 0.5);
        pin.scale.y = to.sub(from).length();
        pin.quaternion.setFromUnitVectors(up, to.normalize());
      }
    }
    if (!winch) return;
    winch.mount.visible = visible;
    const t = T.MathUtils.clamp(elapsed, 0, 1.2);
    const pull = T.MathUtils.smoothstep(t, 0, 0.27);
    winch.pawl.rotation.x = (latched ? T.MathUtils.smoothstep(t, 0, 0.095) : 1) * 1.86;
    for (const { hand, line, exit, rest } of cords) {
      line.visible = visible;
      if (!visible) continue;
      from.copy(exit).applyQuaternion(post.quaternion).add(post.position);
      to.copy(hand).applyQuaternion(load.quaternion).add(load.position);
      if (side.axle) {
        // The permanent check lines pay out with the recorded tilt.
        winch.spool.rotation.x = (from.distanceTo(to) - rest) / (0.117 * scale);
        placeLine(line, from, to, 0.003 * Math.sin(pull * Math.PI));
        continue;
      }
      winch.spool.rotation.x = -pull * 11;
      if (t > 0) {
        const sway = Math.sin(t * 21) * Math.exp(-5 * t);
        tail
          .set(Math.sign(hand.z) * (0.112 + 0.19 * sway), -0.37, 0.417 + 0.115 * sway)
          .applyQuaternion(side.turn)
          .add(side.origin)
          .applyQuaternion(post.quaternion)
          .add(post.position);
        to.lerp(tail, pull);
      }
      placeLine(line, from, to, 0.012 * pull + 0.092 * Math.sin(pull * Math.PI));
    }
  };
}

export function fallPath(p: Piece, terrain: Box[]) {
  const centre = new T.Vector3(...positionOf(p));
  if (p.sling?.deadfall === 'grate') return [centre, new T.Vector3(p.x, groundUnder(obb(p), terrain) + sizeOf(p)[1] / 2, p.z)];
  const turn = new T.Quaternion(...rotationOf(p));
  const depth = sizeOf(p)[2];
  return Array.from({ length: 25 }, (_, i) => {
    const a = (tipLimit * i) / 24;
    return new T.Vector3(0, -depth * Math.sin(a), depth * (Math.cos(a) - 0.5)).applyQuaternion(turn).add(centre);
  });
}

export function previewCords(p: Piece, pieces: Piece[]) {
  const deck = new T.Vector3(...positionOf(p)),
    q = new T.Quaternion(...rotationOf(p));
  return deadfallSides(p, pieces).flatMap(({ anchor, origin, hands, axle }) => {
    const point = new T.Vector3(...positionOf(anchor));
    const lines = hands.map((hand) => [origin.clone().add(point), hand.applyQuaternion(q).add(deck)]);
    if (axle) lines.push([axle.from.add(point), axle.to.applyQuaternion(q).add(deck)]);
    return lines;
  });
}
