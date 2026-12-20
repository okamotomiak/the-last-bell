import { Quaternion, Vector3 } from 'three';
import { knotAt, type Fastening, type Piece, type V3 } from '../../sim/model.ts';
import { ZUP } from '../../sim/math.ts';

const unroll = new Quaternion(...ZUP).invert();
function end(piece: Piece, point: V3) {
  const local = new Vector3(...point);
  const pos = new Vector3(...knotAt(piece, point));
  // Rapier stores the long axis of a horizontal log along Y. The editor
  // uses the original piece axes, even on a rolled brace.
  if (piece.kind === 'beam' || piece.kind === 'brace') local.applyQuaternion(unroll);
  return { piece, local, pos };
}
export function cableRoute(f: Fastening, first: Piece, pieces: Map<string, Piece>) {
  const cable = f.cable,
    last = pieces.get(f.b);
  if (!cable || !last) return;
  const mount = cable.via && pieces.get(cable.via.id);
  if (cable.via && !mount) return;
  const a = end(first, cable.a),
    b = end(last, cable.b);
  const via = mount && cable.via && end(mount, cable.via.point);
  const left = a.pos.distanceTo(via?.pos ?? b.pos);
  const right = via ? via.pos.distanceTo(b.pos) : 0;
  return { a, b, via, left, right, length: left + right + (cable.slack ?? 0) };
}
type Route = NonNullable<ReturnType<typeof cableRoute>>;
type Stroke = (a: Vector3, b: Vector3, width: number, tint: string) => void;
const high = new Vector3(0, 1, 0),
  across = new Vector3(1, 0, 0);
const prev = new Vector3(),
  next = new Vector3();

// Sample a shallow parabola only when slack exists. A vertical span bows
// sideways rather than doubling back on itself through the lower fitting.
function span(draw: Stroke, start: Vector3, finish: Vector3, slack: number, color: string) {
  if (slack < 0.001) return draw(start, finish, 0.054, color);
  const length = start.distanceTo(finish);
  const drop = Math.sqrt(slack * (0.375 * length + 0.25 * slack));
  const bow = Math.max(0, 1 - Math.hypot(start.x - finish.x, start.z - finish.z) / Math.max(0.001, length * 0.4));
  prev.copy(start);
  for (let i = 1; i <= 8; i++) {
    const u = i / 8,
      sag = drop * 4 * u * (1 - u);
    next.lerpVectors(start, finish, u);
    const fall = Math.min(sag * (1 - bow), Math.max(0, next.y - 0.03));
    next.y -= fall;
    next.z += sag - fall;
    draw(prev, next, 0.054, color);
    prev.copy(next);
  }
}

const left = new Vector3(),
  right = new Vector3(),
  axis = new Vector3();
const lipA = new Vector3(),
  lipB = new Vector3(),
  radial = new Vector3(),
  centre = new Vector3();
const hubA = new Vector3(),
  hubB = new Vector3();
const oak = '#865232',
  iron = '#443d36',
  bronze = '#deaa60';

/** The axle is normal to the current rope plane. Wheel rotation comes
 * from rope travel, without any wall-clock or accumulated animation state. */
export function drawCable(route: Route, draw: Stroke, color: string) {
  const { pos: a } = route.a,
    { pos: b } = route.b,
    pivot = route.via?.pos;
  const d1 = a.distanceTo(pivot ?? b),
    d2 = pivot?.distanceTo(b) ?? 0;
  const slack = Math.max(0, route.length - d1 - d2);
  for (const tip of [a, b]) {
    prev.subVectors(pivot ?? (tip === a ? b : a), tip).normalize();
    draw(tip, next.copy(tip).addScaledVector(prev, 0.115), 0.114, iron);
    draw(next, prev.multiplyScalar(0.155).add(tip), 0.125, bronze);
  }
  if (!pivot) return span(draw, a, b, slack, color);
  left.subVectors(a, pivot).normalize();
  right.subVectors(b, pivot).normalize();
  if (d1 < 0.001) left.copy(right).negate();
  if (d2 < 0.001) right.copy(left).negate();
  if (left.lengthSq() === 0) return;
  axis.crossVectors(left, right);
  if (axis.lengthSq() < 0.0001) axis.crossVectors(left, Math.abs(left.y) < 0.9 ? high : across);
  axis.normalize();
  const radius = Math.min(0.179, 0.43 * d1, 0.43 * d2);
  const share = d1 / Math.max(0.001, d1 + d2);
  lipA.crossVectors(left, axis).multiplyScalar(radius).add(pivot);
  lipB.crossVectors(axis, right).multiplyScalar(radius).add(pivot);
  span(draw, a, lipA, slack * share, color);
  span(draw, b, lipB, slack * (1 - share), color);
  // Continue the visible braid around the sheave instead of ending each leg
  // in thin air above the iron rim.
  radial.subVectors(lipA, pivot);
  const bend = left.angleTo(right) - Math.PI;
  prev.copy(lipA);
  for (let i = 1; i <= 6; i++) {
    next
      .copy(radial)
      .applyAxisAngle(axis, (i * bend) / 6)
      .add(pivot);
    draw(prev, next, 0.054, color);
    prev.copy(next);
  }
  // The two cheek plates sit either side of the rope groove.
  const turn = (d1 - route.left - (d2 - route.right)) / 0.358;
  draw(hubA.copy(pivot).addScaledVector(axis, -0.044), hubB.copy(pivot).addScaledVector(axis, 0.044), 0.357, iron);
  for (const side of [-1, 1]) {
    draw(hubA.copy(pivot).addScaledVector(axis, side * 0.038), hubB.copy(pivot).addScaledVector(axis, side * 0.07), 0.414, oak);
    centre.copy(pivot).addScaledVector(axis, side * 0.074);
    for (let i = 0; i < 2; i++) {
      radial.copy(left).applyAxisAngle(axis, turn + (i * Math.PI) / 2);
      draw(prev.copy(centre).addScaledVector(radial, -0.16), next.copy(centre).addScaledVector(radial, 0.16), 0.037, bronze);
    }
  }
  draw(hubA.copy(pivot).addScaledVector(axis, -0.104), hubB.copy(pivot).addScaledVector(axis, 0.104), 0.128, iron);
  draw(hubA.copy(pivot).addScaledVector(axis, -0.113), hubB.copy(pivot).addScaledVector(axis, 0.113), 0.078, bronze);
}
