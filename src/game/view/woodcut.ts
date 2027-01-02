// How an axeman or an orc fells timber: the stroke of a woodcutter, measured from a film of one. The axe is drawn out of the cut, swings down past
// the lead leg and back round his right side, goes up over his head with the right hand near the head of it, and comes down with both hands at the
// butt. Then it stays in the wood for a moment while he straightens up. The feet stay where they are, half turned away from the post.
import * as THREE from 'three';
import { clamp } from '../../sim/math.ts';
import { legAt, rowAt, seg } from './footPoses.ts';
import { plants } from './gait.ts';
import { GL, GO, GP, GR, GW, GX, GY, GZ, HP, HW, J, LA, LH, LK, OX, OZ, RA, RH, RK, ST, TP, TR, TY } from './people.ts';
import { STROKE } from './woodcut-data.ts';

/** The columns of a row, after the moment: trunk, hips turned, head, hips to the left, ahead and off the ground, the right heel off the ground, then the
    haft: a point on it, the way it points, and where on it the right and the left hand are. All as if he were 1.74 m tall. */
const PITCH = 0, YAW = 1, ROLL = 2, HIPS = 3, NOD = 4, LOOK = 5, LEFT = 6, AHEAD = 7, HIGH = 8, HEEL = 9, AT = 10, WAY = 13, RIGHT_HAND = 16, LEFT_HAND = 17;
const R = new Float32Array(24), HIT = new Float32Array(24);
/** Ankles on the ground, seen from where he stands, and which way the boots point. */
const BOOTS = [{ x: -.07, z: -.3, yaw: -1.35 }, { x: .17, z: .33, yaw: -.52 }], SOLE = .107, BALL = .125, WIDE = .105;
/** The part of the blade that goes in first. */
export const EDGE = new THREE.Vector3(0, -.19, .8);
const DEEP = .05, SLANT = 1.05;
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ');
const at = new THREE.Vector3(), SIDE = new THREE.Vector3(1, 0, 0), Q0 = new THREE.Quaternion(), S = new THREE.Vector3();

/** The haft along Z, and the edge ahead of it on its way round. */
function turnOf(r: ArrayLike<number>, out: THREE.Matrix4) {
  Z.set(r[WAY], r[WAY + 1], r[WAY + 2]).normalize(); Y.crossVectors(Z, SIDE).normalize(); X.crossVectors(Y, Z);
  return out.makeBasis(X, Y, Z);
}
/** Where the edge lands if nothing is done about it. */
const LANDS = (() => { rowAt(STROKE, .55, HIT); return EDGE.clone().applyMatrix4(turnOf(HIT, new THREE.Matrix4())).add(new THREE.Vector3(HIT[AT], HIT[AT + 1], HIT[AT + 2])); })();
/** How much of the way the blow has to be led to its mark. */
const led = (p: number) => seg(p, .3, .54) * (1 - seg(p, .84, .97));
/** Between two blows the hands are where the last row has them, and on the way to the wood and from it they slide. */
export const hands: [number, number] = [0, 0];
/** Which way the right elbow points while the axe goes up and over, out, up and ahead from the chest: down and in front of him, not out to the side. And how much of that there is. */
export const elbow = { way: new THREE.Vector3(-.25, -.8, .55), on: 0 };
/** How far his feet are from where he is drawn: they are set by the wood. And how much higher or lower than in the film the cut is. */
let shift = 0, rise = 0;
/** Higher or lower than in the film, half of it is the slope of the haft and half of it the hands. */
const tilt = () => clamp(rise * .5, -.45, .6);
/** target: the face of the wood where the edge is to go in. root: where he stands, at his soles. */
export function woodStance(p: number, target: THREE.Vector3, root: THREE.Matrix4) {
  const r = rowAt(STROKE, p, R); at.copy(target).applyMatrix4(M.copy(root).invert());
  shift = clamp(at.z + DEEP - LANDS.z, -.95, .35); rise = clamp(at.y - LANDS.y, -.75, 1.4);
  const by = led(p), down = Math.max(0, -rise) * by, up = Math.max(0, rise) * by, [gr, gl] = [1, 1];
  J.fill(0); J[GR] = gr; J[GL] = gl;
  J[TP] = r[PITCH] + .75 * down - .28 * up; J[TY] = r[YAW]; J[TR] = r[ROLL]; J[ST] = r[HIPS]; J[HP] = r[NOD] - .1 * down - .3 * up; J[HW] = r[LOOK];
  J[OX] = r[LEFT]; J[OZ] = r[AHEAD] + shift - .1 * down;
  const hips = r[HIGH] - .3 * down, s = Math.sin(r[HIPS]), c = Math.cos(r[HIPS]);
  for (let i = 0; i < 2; i++) {
    const side = i ? WIDE : -WIDE, x = BOOTS[i].x - r[LEFT] - side * c, z = BOOTS[i].z - r[AHEAD] + .1 * down + side * s, lift = i ? 0 : r[HEEL];
    const [hip, knee] = legAt((i ? 1 : -1) * Math.hypot(x, z), hips - SOLE - BALL * Math.sin(lift));
    J[i ? LH : RH] = hip; J[i ? LK : RK] = knee; J[i ? LA : RA] = lift - hip - knee;
  }
  E.setFromRotationMatrix(turnOf(r, M)); J[GP] = E.x; J[GW] = E.y; J[GO] = E.z;
  J[GX] = r[AT] - r[LEFT]; J[GY] = r[AT + 1] + (rise - EDGE.z * .9 * Math.sin(tilt())) * by; J[GZ] = r[AT + 2] - r[AHEAD] + .1 * down;
  hands[0] = r[RIGHT_HAND]; hands[1] = r[LEFT_HAND]; elbow.on = seg(p, .16, .28) * (1 - seg(p, .5, .57));
}
/** The boots go where the wood wants them, whatever the hips do over them. square: his place, moved along with the hips. */
export function woodBoots(square: THREE.Matrix4, left: number, ahead: number) {
  const e = square.elements, turn = Math.atan2(e[8], e[10]);
  for (const b of BOOTS) { P.set(b.x + BALL * Math.sin(b.yaw) - left, 0, b.z + BALL * Math.cos(b.yaw) + shift - ahead).applyMatrix4(square); plants.push({ x: P.x, z: P.z, yaw: turn + b.yaw }); }
}
/** Leads the axe on to its mark and keeps the edge there as long as it is in the wood, whatever the hands do meanwhile. back: out of the wood. */
export function woodAxe(shaft: THREE.Matrix4, square: THREE.Matrix4, p: number, k: number, target: THREE.Vector3, back: THREE.Vector3, inset: number) {
  const by = led(p), held = seg(p, .534, .55) * (1 - seg(p, .815, .87)); if (!by) return;
  shaft.decompose(P, Q, S);
  // higher or lower than in the film: the slope of the haft, see tilt
  Q.premultiply(Q0.setFromAxisAngle(X.setFromMatrixColumn(square, 0).normalize(), -tilt() * by)); shaft.compose(P, Q, S);
  // the head of it comes in on his right side of the post, with the blade slanting down into the wood from there
  at.copy(EDGE).applyMatrix4(shaft); Q.multiply(Q0.setFromAxisAngle(Z.set(0, 0, 1), SLANT * by)); shaft.compose(P, Q, S);
  P.add(at).sub(Z.copy(EDGE).applyMatrix4(shaft)); shaft.compose(P, Q, S);
  at.copy(EDGE).applyMatrix4(shaft);
  Z.copy(target).addScaledVector(back, -(DEEP * k + inset * seg(p, .5, .55) * (1 - seg(p, .8, .86))));
  if (held) P.addScaledVector(Z.sub(at), held);
  // until it lands it stays this side of the wood
  shaft.compose(P, Q, S); const near = at.copy(EDGE).applyMatrix4(shaft).sub(target).dot(back) / k, clear = (.1 * (1 - seg(p, .47, .545)) + .06 * seg(p, .82, .88)) - DEEP * (seg(p, .47, .545) - seg(p, .82, .88)) - inset / k;
  if (near < clear) shaft.setPosition(P.addScaledVector(back, (clear - near) * k * seg(p, .38, .46) * (1 - seg(p, .9, .97))));
}
