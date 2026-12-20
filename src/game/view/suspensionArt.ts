// Physical pivots and releases come from the simulation. The visual timber is
// centred on the local X axis, including when a replay is scrubbed backwards.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canopyMap } from '../campaign/foliage.ts';
import { type Box, type Piece, groundUnder, obb } from '../../sim/model.ts';
import { retainerFor, rotationOf } from '../../sim/suspension.ts';

const tau = Math.PI * 2,
  up = new T.Vector3(0, 1, 0);
const surfaces = new Map<string, Promise<T.Texture | null>>();
const owned = new WeakSet<T.Object3D>();

// Share the four small surface maps across the yard and editor, like canopyMap.
// Apply each map only when loaded so missing assets leave a shaded model.
function surface(name: string, mat: T.MeshStandardMaterial, tint: number, normal = false) {
  if (typeof document === 'undefined') return;
  let texture = surfaces.get(name);
  if (!texture) {
    texture = new T.TextureLoader()
      .loadAsync('/suspension/' + name + '.webp')
      .then((map) => {
        map.wrapS = map.wrapT = T.RepeatWrapping;
        if (!normal) map.colorSpace = T.SRGBColorSpace;
        map.anisotropy = 4;
        return map;
      })
      .catch(() => {
        surfaces.delete(name);
        return null;
      });
    surfaces.set(name, texture);
  }
  void texture.then((map) => {
    if (!map) return;
    if (normal) mat.normalMap = map;
    else {
      mat.map = map;
      mat.color.setHex(tint);
    }
    mat.needsUpdate = true;
  });
}

export function bark() {
  const mat = new T.MeshStandardMaterial({ color: 0x785339, roughness: 0.93, normalScale: new T.Vector2(0.85, 0.85) });
  surface('bark-diff', mat, 0xe7c1a3);
  surface('bark-nor_gl', mat, 0xffffff, true);
  return mat;
}

function hemp() {
  const mat = new T.MeshStandardMaterial({ color: 0xcd985c, roughness: 0.94 });
  surface('hemp', mat, 0xf2deca);
  return mat;
}

export function mesh(geometry: T.BufferGeometry, material: T.Material) {
  const part = new T.Mesh(geometry, material);
  owned.add(part);
  part.castShadow = part.receiveShadow = true;
  return part;
}

export function disposeSuspensionArt(root: T.Object3D) {
  root.traverse((o) => {
    if (!owned.delete(o)) return;
    const part = o as T.Mesh<T.BufferGeometry, T.Material>;
    part.geometry.dispose();
    part.material.dispose();
  });
}

// Tube with longitudinal grain. Smaller branches keep the same bark scale.
function timber(from: T.Vector3, to: T.Vector3, r0: number, r1: number, sides: number, rings = 1) {
  const axis = to.clone().sub(from),
    length = axis.length();
  const g = new T.CylinderGeometry(r1, r0, length, sides, rings, true);
  const { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    const a = uv.getX(i) * tau,
      v = uv.getY(i);
    const f = 1 + 0.024 * Math.cos(4 * a + v) + 0.019 * Math.sin(7 * a + 3 * v) + 0.012 * Math.cos(13 * a);
    p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f);
    uv.setXY(i, uv.getX(i) * Math.max(1, Math.round((r0 + r1) * Math.PI)), v * length * 0.89 + 0.07);
  }
  g.computeVertexNormals();
  const mid = from.clone().lerp(to, 0.5);
  return g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.normalize())).translate(mid.x, mid.y, mid.z);
}

export function hangingLog(length: number, radius: number): T.Group {
  const log = new T.Group(),
    half = length * 0.5;
  const grain = new T.MeshStandardMaterial({ color: 0xb88250, roughness: 0.88 });
  surface('sawn', grain, 0xfff5dc);
  const trunk = timber(new T.Vector3(-half, 0, 0), new T.Vector3(half, 0, 0), radius, radius, 32, 32);
  // Contact shade beneath the bindings travels with the timber as it rolls.
  const tone = new Float32Array(trunk.attributes.position.count * 3);
  for (let i = 0; i < trunk.attributes.position.count; i++) {
    const u = Math.abs(trunk.attributes.position.getX(i)) / length;
    const value = 0.98 - 0.5 * Math.exp(-(((u - 0.34) / 0.035) ** 2)) - 0.37 * Math.exp(-(((u - 0.425) / 0.031) ** 2));
    tone.fill(value, i * 3, i * 3 + 3);
  }
  trunk.setAttribute('color', new T.BufferAttribute(tone, 3));
  const wood = bark();
  wood.vertexColors = true;
  log.add(mesh(trunk, wood));

  const ends: T.BufferGeometry[] = [],
    hoops: T.BufferGeometry[] = [],
    wraps: T.BufferGeometry[] = [];
  const cord = radius * 0.085;
  for (const sign of [-1, 1]) {
    const x = sign * half;
    // Follow the asymmetric outer lip of the bark, leaving a rough dark rim.
    const face = new T.CircleGeometry(radius, 32);
    const p = face.attributes.position;
    const offset = sign > 0 ? 0 : trunk.attributes.position.count - 33;
    for (let j = 0; j <= 32; j++) {
      const k = offset + (sign > 0 ? j : 32 - j);
      p.setXYZ(j + 1, -sign * trunk.attributes.position.getZ(k), trunk.attributes.position.getY(k), 0);
    }
    face.rotateY((sign * Math.PI) / 2).translate(x, 0, 0);
    ends.push(face);
    const hoopX = sign * length * 0.425;
    const ring = new T.CylinderGeometry(radius * 1.065, radius * 1.065, 0.35 * radius, 32, 1, true);
    hoops.push(ring.rotateZ(Math.PI / 2).translate(hoopX, 0, 0));
    for (const edge of [-1, 1]) {
      hoops.push(
        new T.TorusGeometry(radius * 1.025, radius * 0.055, 6, 32)
          .rotateY(Math.PI / 2)
          .translate(hoopX + edge * 0.156 * radius, 0, 0),
      );
    }
    for (let i = 0; i < 8; i++) {
      const angle = (i * tau) / 8 + sign * 0.13;
      const r = radius * 1.055;
      hoops.push(new T.SphereGeometry(radius * 0.084, 6, 4).translate(hoopX, r * Math.cos(angle), r * Math.sin(angle)));
    }
    const tie = sign * length * 0.34;
    for (const j of [-1, 0, 1]) {
      const loop = new T.TorusGeometry(radius + cord * 0.95, cord, 7, 32);
      const uv = loop.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * 9 + j * 0.23);
      wraps.push(
        loop
          .rotateY(Math.PI / 2)
          .rotateZ(j * 0.006)
          .translate(tie + j * cord * 1.97, 0, 0),
      );
    }
  }
  log.add(mesh(mergeGeometries(ends), grain));
  log.add(mesh(mergeGeometries(hoops), new T.MeshStandardMaterial({ color: 0x544c44, roughness: 0.48, metalness: 0.73 })));
  log.add(mesh(mergeGeometries(wraps), hemp()));
  return log;
}

const spans = 12,
  sides = 7,
  stride = sides + 1;
export function makeLine(radius = 0.029): T.Object3D {
  const geometry = new T.BufferGeometry(),
    count = stride * (spans + 1);
  const idx: number[] = [];
  for (let i = 0; i < spans; i++)
    for (let j = 0; j < sides; j++) {
      const k = i * stride + j;
      idx.push(k, k + 1, k + stride, k + stride, k + 1, k + stride + 1);
    }
  geometry.setIndex(idx);
  for (const name of ['position', 'normal', 'uv']) {
    const size = name === 'uv' ? 2 : 3;
    geometry.setAttribute(name, new T.BufferAttribute(new Float32Array(count * size), size).setUsage(T.DynamicDrawUsage));
  }
  const line = mesh(geometry, hemp());
  line.userData.radius = radius;
  line.frustumCulled = false;
  return line;
}

const delta = new T.Vector3(),
  side = new T.Vector3(),
  across = new T.Vector3(),
  tangent = new T.Vector3();
const circle = Array.from({ length: stride }, (_, j) => [Math.cos((tau * j) / sides), Math.sin((tau * j) / sides)]);

// No allocation on update. A straight taut line and a slack parabola use the
// same mesh, so switching between tension and slack never swaps scene objects.
export function placeLine(line: T.Object3D, a: T.Vector3, b: T.Vector3, slack: number) {
  const { position, normal, uv } = (line as T.Mesh).geometry.attributes;
  const distance = delta.subVectors(b, a).length();
  line.visible = distance > 0.0001;
  if (!line.visible) return;
  const radius = line.userData.radius,
    excess = Math.max(0, slack);
  const sag = Math.sqrt(excess * (0.375 * distance + 0.25 * excess));
  const repeats = (distance + excess) / (radius * 8);
  // The rope crosses vertical on every swing. Keep the weave facing the
  // same way through that point instead of flipping the tube by half a turn.
  const useZ = Math.abs(delta.x) > distance * 0.92;
  const bow = sag * Math.max(0, 1 - Math.hypot(delta.x, delta.z) / (0.4 * distance));
  for (let i = 0; i <= spans; i++) {
    const u = i / spans;
    const arc = 4 * u * (1 - u),
      slope = 4 * (1 - 2 * u);
    const x = a.x + delta.x * u,
      y = a.y + delta.y * u - (sag - bow) * arc,
      z = a.z + delta.z * u + bow * arc;
    tangent.set(delta.x, delta.y - slope * (sag - bow), delta.z + slope * bow).normalize();
    side.set(useZ ? 0 : 1, 0, useZ ? 1 : 0);
    across.crossVectors(tangent, side).normalize();
    side.crossVectors(across, tangent);
    for (let j = 0; j <= sides; j++) {
      const k = i * stride + j,
        c = circle[j][0],
        s = circle[j][1];
      const nx = side.x * c + across.x * s,
        ny = side.y * c + across.y * s,
        nz = side.z * c + across.z * s;
      position.setXYZ(k, x + radius * nx, y + radius * ny, z + radius * nz);
      normal.setXYZ(k, nx, ny, nz);
      uv.setXY(k, j / sides, u * repeats);
    }
  }
  position.needsUpdate = normal.needsUpdate = uv.needsUpdate = true;
}

// The horizontal bough is kept centred on the selectable range of pivots.
// Extra forks grow away from the lane, keeping the rope and moving load visible.
export function anchorTree(variant = 0, extraBoughs: number[] = [], onLeavesReady?: () => void): T.Group {
  const tree = new T.Group(),
    limbs: T.BufferGeometry[] = [],
    leaves: T.BufferGeometry[] = [];
  const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
  const foot = V(0, -2.4, 0),
    pivot = V(0, 2.08, 0);
  const stem = timber(V(0, -2.52, 0), V(0, 2.4, 0), 0.242, 0.191, 17, 18);
  const p = stem.attributes.position;
  for (let j = 0; j < p.count; j++) {
    const y = p.getY(j),
      v = (y + 2.52) / 4.92,
      twist = variant * 2.41;
    const r = 1 + 0.58 * Math.exp(-v * 15) + 0.13 * Math.exp(-(((y - 2.02) / 0.26) ** 2));
    p.setXYZ(
      j,
      p.getX(j) * r + 0.046 * Math.sin(tau * v) * Math.cos(twist),
      y,
      p.getZ(j) * r + 0.033 * Math.sin(2 * tau * v + twist),
    );
  }
  stem.computeVertexNormals();
  limbs.push(stem);
  for (const angle of [0, ...extraBoughs]) {
    limbs.push(timber(pivot, V(1.62, 2.08, 0), 0.163, 0.118, 13, 4).rotateY(angle));
    limbs.push(timber(V(0, 1.61, 0), V(0.45, 2.09, 0), 0.153, 0.12, 12).rotateY(angle));
  }
  for (let j = 0; j < 7; j++) {
    const a = j * 2.4 + variant,
      r = 0.69 + 0.21 * Math.sin(j * 1.3);
    limbs.push(timber(foot.clone().addScaledVector(up, 0.15), V(r * Math.cos(a), -2.51, r * Math.sin(a)), 0.154, 0.021, 7));
  }

  function spray(base: T.Vector3, azimuth: number, height: number, tilt: number) {
    const g = new T.PlaneGeometry(height * 0.93, height, 2, 1);
    const { uv, position } = g.attributes;
    for (let k = 0; k < uv.count; k++) {
      // Broadleaf quarter of the existing Edrun canopy atlas.
      uv.setXY(k, 0.013 + 0.474 * uv.getX(k), 0.013 + 0.474 * uv.getY(k));
      position.setZ(k, 0.25 * Math.abs(position.getX(k)));
    }
    g.computeVertexNormals();
    g.translate(0, height * 0.416, 0)
      .rotateX(tilt)
      .rotateY(azimuth)
      .translate(base.x, base.y, base.z);
    leaves.push(g);
  }
  // Stagger the crown in height and direction to keep air gaps between sprays.
  for (let j = 0; j < 8; j++) {
    const a = j * 2.4 + 0.72 + variant * 0.93,
      h = j / 8;
    const base = V(0, 1.68 + 0.64 * h, 0),
      len = 1.07 - 0.53 * h + 0.18 * Math.sin(a * 11);
    const fork = V(len * Math.cos(a), 2.64 + h * 0.89 + 0.22 * Math.sin(a * 3), len * Math.sin(a));
    const bend = base.clone().lerp(fork, 0.52);
    bend.y -= 0.13;
    const lower = j === 0 ? V(1.57, 2.08, 0) : base;
    if (j === 0) {
      bend.set(1.78, 2.24, 0.035);
      fork.set(1.89, 2.65 + 0.12 * Math.sin(variant * 3), 0.21);
    }
    // Embed adjoining tapers a few centimetres beyond the joint. The woody
    // elbow stays closed when seen end-on from the swing lane.
    limbs.push(
      timber(lower, bend.clone().lerp(lower, -0.09), 0.12, 0.067, 9),
      timber(bend.clone().lerp(fork, -0.14), fork, 0.083, 0.037, 7),
    );
    for (let k = 0; k < 8; k++) {
      const b = a + (tau * k) / 8,
        side = k % 2 ? 1 : -1;
      const tip = fork.clone().add(V(Math.cos(b) * 0.29, 0.14 + 0.14 * Math.sin(3 * a + b), Math.sin(b) * 0.29));
      limbs.push(timber(fork, tip, 0.037, 0.016, 5));
      spray(tip, b + 0.3, 1.19 + 0.24 * Math.cos(a + 2 * b), 1.01 + 0.37 * side);
      spray(tip, b - 1.1, 0.92 + 0.2 * Math.sin(a - b), 0.84 - 0.38 * side);
    }
  }
  const crown = mesh(
    mergeGeometries(leaves),
    new T.MeshLambertMaterial({
      side: T.DoubleSide,
      color: 0xe8f6d9,
      alphaTest: 0.33,
    }),
  );
  crown.visible = false;
  tree.add(mesh(mergeGeometries(limbs), bark()), crown);
  if (typeof document !== 'undefined')
    void canopyMap().then((map) => {
      if (!map || !owned.has(crown)) return;
      (crown.material as T.MeshLambertMaterial).map = map;
      crown.material.needsUpdate = true;
      crown.visible = true;
      onLeavesReady?.();
    });
  return tree;
}

// The binding lies around local X. A deck or stone needs a square lashing so
// the loop stays on its faces rather than disappearing through the corners.
export function binding(y: number, z?: number) {
  const cord = 0.022,
    loops: T.BufferGeometry[] = [];
  for (const sign of [-1, 1]) {
    let g: T.BufferGeometry;
    if (z === undefined) {
      g = new T.TorusGeometry(y + cord * 0.8, cord, 6, 23).rotateY(Math.PI / 2);
    } else {
      const corners: T.Vector3[] = [];
      for (const [a, b] of [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ]) {
        const corner = new T.Vector3(0, a * (y + 0.013), b * (z + 0.013));
        const offset = a === b ? new T.Vector3(0, 0, -b * 0.035) : new T.Vector3(0, -a * 0.035, 0);
        corners.push(corner.clone().add(offset), corner);
      }
      const path = new T.CatmullRomCurve3(corners, true, 'catmullrom', 0.04);
      g = new T.TubeGeometry(path, 44, cord, 6, true);
    }
    const uv = g.attributes.uv;
    const turns = Math.round((z === undefined ? tau * y : 4 * (y + z)) / 0.19);
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getY(j), turns * uv.getX(j) + 0.17 * sign);
    loops.push(g.translate(cord * sign, 0, 0));
  }
  return mesh(mergeGeometries(loops), hemp());
}

// Local +Z faces the suspended load. Keep the thick rope on the drum and
// the thinner trip line on the handle, even when a player turns the post.
const drum = new T.Vector3(0, 0, 0.34);
const hinge = new T.Vector3(0.244, 0, drum.z);
export const handleTip = () => hinge.clone().addScaledVector(up, 0.335);
export function latchFor(load: Piece, pieces: Piece[], terrain: Box[]) {
  const { anchor, local, pivot, hand, end, length } = retainerFor(load, pieces, terrain);
  const origin = new T.Vector3(...(anchor ? local : pivot));
  const turn = new T.Quaternion().setFromAxisAngle(up, Math.atan2(end[0] - pivot[0], end[2] - pivot[2]));
  if (anchor) turn.premultiply(new T.Quaternion(...rotationOf(anchor)).invert());
  const trigger = handleTip().applyQuaternion(turn).add(origin);
  const floor = groundUnder(obb({ kind: 'post', x: pivot[0], y: 0, z: pivot[2], yaw: 0 }), terrain);
  return { anchor, origin, turn, trigger, hand: new T.Vector3(...hand), length, floor, pivot, end };
}

/** A single timber bracket carries the winch. On an existing rear anchor the
 * game already draws the upright. Only the older kits need a built-in one. */
export function retainingWinch(upright?: number) {
  const mount = new T.Group();
  const block = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    new T.BoxGeometry(w, h, d).translate(x, y, z);
  const axle = (r: number, w: number, x: number, y: number, z: number) =>
    new T.CylinderGeometry(r, r, w, 16).rotateZ(Math.PI / 2).translate(x, y, z);
  const oak: T.BufferGeometry[] = [block(0.43, 0.29, 0.135, 0, 0, 0.168)];
  const iron: T.BufferGeometry[] = [new T.CylinderGeometry(0.224, 0.224, 0.195, 16), axle(0.046, 0.57, 0, 0, drum.z)];
  const brass: T.BufferGeometry[] = [];
  if (upright !== undefined) {
    const h = Math.max(upright, 0.18);
    oak.push(block(0.302, h + 0.35, 0.302, 0, (0.17 - h) / 2, 0));
    iron.push(block(0.338, 0.092, 0.338, 0, 0.211, 0), block(0.346, 0.11, 0.346, 0, 0.11 - h, 0));
    if (h > 0.64)
      for (const sign of [-1, 1])
        oak.push(timber(new T.Vector3(0, 0.58 - h, 0), new T.Vector3(0.42 * sign, -h, -0.18), 0.089, 0.099, 8));
  }
  for (const sign of [-1, 1]) {
    iron.push(block(0.045, 0.224, 0.294, sign * 0.159, 0, 0.267), axle(0.157, 0.037, sign * 0.193, 0, drum.z));
    brass.push(axle(0.061, 0.035, sign * 0.287, 0, drum.z));
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8;
      brass.push(axle(0.016, 0.022, sign * 0.216, 0.118 * Math.cos(a), drum.z + 0.118 * Math.sin(a)));
    }
  }
  mount.add(mesh(mergeGeometries(oak), bark()));
  mount.add(mesh(mergeGeometries(iron), new T.MeshStandardMaterial({ color: 0x554e48, metalness: 0.64, roughness: 0.51 })));
  mount.add(mesh(mergeGeometries(brass), new T.MeshStandardMaterial({ color: 0xe3ae5b, metalness: 0.46, roughness: 0.38 })));
  const spool = binding(0.083);
  spool.position.copy(drum);
  spool.scale.x = 2.3;
  mount.add(spool);
  const pawl = mesh(
    mergeGeometries([
      block(0.065, 0.42, 0.079, 0, 0.125, 0),
      block(0.092, 0.115, 0.115, 0, 0.335, 0),
      block(0.102, 0.055, 0.094, -0.027, -0.083, 0),
    ]),
    new T.MeshStandardMaterial({ color: 0xcf7131, roughness: 0.57, metalness: 0.25 }),
  );
  pawl.position.copy(hinge);
  mount.add(pawl);
  return { mount, pawl, spool, exit: drum.clone().addScaledVector(up, 0.117) };
}
