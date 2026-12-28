// Pick a triangle once, on the unposed giant. Follow its three
// vertices with the same joint weights as the actor shader. No raycast through
// a moving crowd, and a seek to the middle of a pull finds the same puncture.
import * as T from 'three';
import type { SimEvent } from '../../sim/tune.ts';
import type { ActorBatch } from './actors.ts';

export interface Hide { actor: ActorBatch; instance: number; gore: boolean }
export interface Bite { at: T.Vector3; normal: T.Vector3 }
export type Bites = readonly [Bite, Bite];
export type Punctures = ReadonlyMap<SimEvent, Bites>;
interface Pin { corners: number[]; weights: T.Vector3; reverse: boolean }
const pins = new WeakMap<SimEvent, { mesh: T.BufferGeometry; pair: (Pin | null)[] }>();
const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), hit = new T.Vector3();
const ray = new T.Ray(), matrix = new T.Matrix4(), point = new T.Vector3(), bone = new T.Vector3();

/** Both actor meshes are one unit tall in bind space. A side shot can
 * catch the upper arm. Never pin to the far side of a hollow mesh. */
function pierce(mesh: T.BufferGeometry, outward: T.Vector3, side: number, shot: SimEvent): Pin | null {
  const faces = mesh.index!, { position } = mesh.attributes;
  // Catch the cheekbones or both sides of the wrist. A troll hangs
  // his wrists lower than a giant, even at the same scale.
  const troll = shot.other?.startsWith('troll');
  const arm = shot.snare === 'armL' ? 1 : shot.snare === 'armR' ? -1 : 0;
  const cheek = shot.snare === 'face';
  const inside = arm === side;
  const y = arm ? (troll ? .355 : .45) + (inside ? .015 : 0) : cheek ? (troll ? .909 : .929) : .724 + side * .021;
  const spread = cheek ? (troll ? .042 : .034) : .065;
  if (arm) {
    ray.direction.set(0, 0, -1);
    const x = inside ? .294 : (troll ? .324 : .35);
    ray.origin.set(arm * x, y, .42);
  } else {
    ray.direction.copy(outward).negate();
    ray.origin.set(-outward.z * spread * side, y, outward.x * spread * side).addScaledVector(outward, .42);
  }
  let nearest = Infinity, pin: Pin | null = null;
  for (let i = 0; i < faces.count; i += 3) {
    const x = faces.getX(i), j = faces.getX(i + 1), k = faces.getX(i + 2);
    const u = position.getY(x), v = position.getY(j), w = position.getY(k);
    if (Math.min(u, v, w) > y || Math.max(u, v, w) < y) continue;
    a.fromBufferAttribute(position, x); b.fromBufferAttribute(position, j); c.fromBufferAttribute(position, k);
    if (!ray.intersectTriangle(a, b, c, false, hit) || hit.dot(outward) <= 0) continue;
    const d = hit.distanceToSquared(ray.origin);
    if (d >= nearest) continue;
    const weights = T.Triangle.getBarycoord(hit, a, b, c, new T.Vector3());
    if (weights) {
      nearest = d;
      // Determine the outer side once, before the forearm can twist
      // past the body. A torso-facing normal can flip mid-pull.
      pin = { corners: [x, j, k], weights, reverse: T.Triangle.getNormal(a, b, c, bone).dot(ray.direction) > 0 };
    }
  }
  return pin;
}

function skin(hide: Hide, i: number, out: T.Vector3) {
  const { actor, instance } = hide, { position, _bones, _blend } = actor.mesh.geometry.attributes;
  point.fromBufferAttribute(position, i); out.setScalar(0);
  for (let j = 0; j < 4; j++) {
    const weight = _blend.getComponent(i, j);
    if (!weight) continue;
    actor.joint(_bones.getComponent(i, j), matrix, instance);
    out.addScaledVector(bone.copy(point).applyMatrix4(matrix), weight);
  }
}

export function embedded(hide: Hide, shot: SimEvent, outward: T.Vector3): Bites | undefined {
  const mesh = hide.actor.mesh.geometry;
  let record = pins.get(shot);
  if (record?.mesh !== mesh) {
    record = { mesh, pair: [pierce(mesh, outward, 1, shot), pierce(mesh, outward, -1, shot)] };
    pins.set(shot, record);
  }
  const pair: Bite[] = [];
  for (const pin of record.pair) {
    if (!pin) return;
    const { corners, weights } = pin;
    skin(hide, corners[0], a); skin(hide, corners[1], b); skin(hide, corners[2], c);
    const at = a.clone().multiplyScalar(weights.x).addScaledVector(b, weights.y).addScaledVector(c, weights.z);
    const normal = T.Triangle.getNormal(a, b, c, new T.Vector3());
    if (normal.lengthSq() < .5) return;
    if (pin.reverse) normal.negate();
    pair.push({ at, normal });
  }
  return [pair[0], pair[1]];
}

const fists = new WeakMap<T.BufferGeometry, { joint: number; at: T.Vector3 }>();
/** The middle of its right fist as it is drawn. */
export function fist({ actor, instance }: Hide, out: T.Vector3) {
  const mesh = actor.mesh.geometry; let f = fists.get(mesh);
  if (!f) {
    // The arms hang down in bind space: the lowest thing out there belongs to the hand.
    const { position, _bones, _blend } = mesh.attributes, most = (i: number) => { let k = 0; for (let j = 1; j < 4; j++) if (_blend.getComponent(i, j) > _blend.getComponent(i, k)) k = j; return _bones.getComponent(i, k); };
    let low = -1; for (let i = 0; i < position.count; i++) if (position.getX(i) < -.27 && (low < 0 || position.getY(i) < position.getY(low))) low = i;
    if (low < 0) return;
    f = { joint: most(low), at: new T.Vector3() }; let n = 0;
    for (let i = 0; i < position.count; i++) if (most(i) === f.joint) { f.at.add(point.fromBufferAttribute(position, i)); n++; }
    f.at.divideScalar(n); fists.set(mesh, f);
  }
  actor.joint(f.joint, matrix, instance); return out.copy(f.at).applyMatrix4(matrix);
}

/** A dark crease at the entry, a broken wet edge and two narrow runs
 * down the skin. X and Z are scaled with the spread, Y is in metres. */
export function puncture() {
  const positions: number[] = [], colors: number[] = [], triangles: number[] = [];
  const vertex = (x: number, z: number, y: number, rgb: number, alpha: number) => {
    positions.push(x, y, z);
    const c = new T.Color(rgb);
    colors.push(c.r, c.g, c.b, alpha);
  };
  const join = (i: number, step: number) => triangles.push(i, i + step, i + 1, i + step, i + step + 1, i + 1);
  const count = 40;
  for (let i = 0; i <= count; i++) {
    const a = i * Math.PI * 2 / count, x = Math.cos(a), z = Math.sin(a);
    const r = .81 + .10 * Math.cos(5 * a) + .11 * Math.sin(9 * a) + .08 * Math.sin(16 * a) + .17 * z;
    vertex(x * .2, z * .2, .006, 0x220202, 1);
    vertex(x * r * .8, z * r * .8, .009, i % 3 ? 0x670706 : 0x850d08, .96);
    vertex(x * r * (i % 5 ? 1.15 : 1.72), z * r * 1.33, .004, 0x910d09, 0);
    if (i < count) { join(i * 3, 3); join(i * 3 + 1, 3); }
  }
  for (const [x, length] of [[.25, 2.7], [-.36, 1.65]]) {
    const start = positions.length / 3;
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, u = x + .04 * Math.sin(t * 8), z = .57 + (length - .57) * t;
      const w = (.08 + .07 * (1 - t) ** 3 + (i === 7 ? .042 : 0)) * (i === 8 ? .15 : 1);
      vertex(u - w, z, .005, 0x550304, .25);
      vertex(u, z, .009, 0x8a0904, .95);
      vertex(u + w, z, .005, 0x6f0806, .28);
      if (i < 8) { join(start + i * 3, 3); join(start + i * 3 + 1, 3); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  g.setIndex(triangles); g.computeVertexNormals();
  return g;
}
