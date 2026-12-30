// Under a beam or a trap that hangs too low to walk beneath (src/sim/crawling.ts): down on the haunches, the hands to the ground, one boot after the other back, and on along the ground on elbows and knees, as the grappler does
// in her model (grapplePoses.ts). Behind it the same way up again. In the battle his body tips over like a board, so all of it is laid out from the ground under him and then turned into that.
// It follows from how far he is over and how far he has come and from nothing else, so a jump in the replay shows the same.
import * as THREE from 'three';
import { KNEEL } from '../../sim/crawling.ts';
import { bodyShape } from '../../sim/roster.ts';
import type { RaiderType, UnitKind } from '../../sim/model.ts';
import { actorName } from './cast.ts';
import { joint } from './engines.ts';
import { HIP, SHIN, THIGH, mix, seg } from './footPoses.ts';
import { crawls, places, row } from './grapplePoses.ts';
import { CRAWLS } from './grappler-moves.ts';
import { HP, HW, HY, J, LA, LE, LH, LK, LX, LY, LZ, OL, OR, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY, UL, UR } from './people.ts';

const PI = Math.PI, UPPER = .27, FORE = .255;
const LEG = new THREE.Matrix4(), UPWARD = new THREE.Vector3(), NONE = new THREE.Matrix4(), CHEST = new THREE.Matrix4(), ONE = new THREE.Matrix4(), TWO = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ');
const UP = new Float32Array(40), FLAT = new Float32Array(40);
/** Where a pose has the hips, the hands, the ankles and what is between them, as the rows of grapplePoses.ts have it: from the ground under him, facing +z. */
function laidOut(out: Float32Array) {
  out[0] = J[OX]; out[1] = HIP + J[HY]; out[2] = J[OZ]; out[3] = J[TP]; out[4] = J[TY]; out[5] = J[TR]; out[6] = J[HP]; out[7] = J[HW]; joint(CHEST, NONE, out[0], out[1], out[2], J[TP], J[TY], J[TR]);
  for (const right of [true, false]) {
    const s = right ? -1 : 1, i = right ? 8 : 14, n = right ? 20 : 27;
    joint(ONE, CHEST, s * .25, .48, 0, J[right ? RX : LX], J[right ? RY : LY], J[right ? RZ : LZ]); limb(out, i, UPPER, FORE, J[right ? RE : LE]);
    joint(ONE, NONE, out[0] + s * .105, out[1] + .01, out[2], J[right ? RH : LH], J[right ? UR : UL], s * .05 + J[right ? OR : OL]); limb(out, n, THIGH, SHIN, J[right ? RK : LK]); out[n + 6] = J[right ? RH : LH] + J[right ? RK : LK] + J[right ? RA : LA];
  }
}
/** Its far end, and which way its joint points from the line between the ends. */
function limb(out: Float32Array, i: number, upper: number, lower: number, bend: number) {
  A.setFromMatrixPosition(ONE); joint(TWO, ONE, 0, -upper, 0, bend); B.setFromMatrixPosition(TWO); C.set(0, -lower, 0).applyMatrix4(TWO).toArray(out, i); B.sub(A.lerp(C, upper / (upper + lower)));
  if (B.lengthSq() < 1e-5) B.setFromMatrixColumn(ONE, 2).multiplyScalar(i < 20 ? -1 : 1); B.normalize().toArray(out, i + 3);
}
/** From a over m to b, without a halt on the way. */
const by = (a: number, m: number, b: number, u: number) => a * (1 - u) * (1 - 2 * u) + 4 * m * u * (1 - u) + b * u * (2 * u - 1);
/** How far down whoever was drawn last is, from 0 to 1, and how high the ground is under him. */
let lies = 0, ground = 0;
/** For how many ticks he has been getting down, at the least: that long he has had to put away what he holds, even if the replay has just skipped to here. */
export const downFor = () => lies * KNEEL + 2;
/** e: the matrix at his soles, tipped over as recorded. gone: how far he has walked and crawled, in metres. Takes the pose he would stand in from J and leaves the one he is in there. */
export function goesUnder(type: RaiderType | UnitKind, e: ArrayLike<number>, gone: number, K: number, scale: number, amp: number, time: number, seed: number) {
  const tilt = Math.acos(Math.min(1, Math.max(0, e[5]))), low = tilt / PI * 2, u = low >= 1 ? 1 : .5 - Math.sin(Math.asin(1 - 2 * low) / 3) /* the battle eases it, and every limb here has its own way */;
  const { r } = bodyShape(type); lies = u; ground = e[13] - r * (1 - Math.cos(tilt));
  laidOut(UP); J.fill(0); crawls(gone / K / CRAWLS * 2 * PI, amp, time, seed); laidOut(FLAT);
  const m = row, first = Math.floor(seed * 997) % 2;
  for (let i = 0; i < 34; i++) m[i] = mix(UP[i], FLAT[i], seg(u, 0, 1));
  m[1] = by(UP[1], .45, FLAT[1], u); m[2] = by(UP[2], -.1, FLAT[2], u); m[3] = by(UP[3], 1.12, FLAT[3], u); m[6] = by(UP[6], -.3, FLAT[6], u);
  for (const i of [8, 14]) { const to = seg(u, .02, .46); for (let k = 0; k < 3; k++) m[i + k] = mix(UP[i + k], FLAT[i + k], to); m[i + 2] += .1 * Math.sin(PI * to); }
  for (const [n, i] of [20, 27].entries()) { const late = n === first ? 0 : .2, back = seg(u, .36 + late, .76 + late), s = i === 20 ? -1 : 1; for (let k = 0; k < 3; k++) m[i + k] = mix(UP[i + k], FLAT[i + k], back); m[i + 1] += .07 * Math.sin(PI * back); m[i] += s * .05 * Math.sin(PI * seg(u, .1, .9)); m[i + 3] += s * .55 * Math.sin(PI * u); m[i + 6] = mix(0, FLAT[i + 6], back); }
  bears(type, seed); places(0, 0); if (tilt) tips(tilt, r / K, .87 * scale / K);
}
/** How high over the ground the knees, the elbows and the wrists have to stay for what he wears there, and how much higher his belly and his boots, and how much further he bows his back. By his body, or else by what he is. */
const SLIM = [.09, .08, .085], BULK: Partial<Record<string, readonly number[]>> = { sapper: [.19, .1, .115, .035], orc: [.13, .09, .1, .01], orcbow: [.13, .09, .1], orcUngar: [.26, .11, .11, .091, .04, .055], axeman: [.115, .11, .085], captain: [.115, .09, .09], crew: [.13, .08, .085], mason: [.15, .11, .085], guard: [.115, .1, .09] };
/** The ground bears him: boots, knees, elbows and hands rest on it and not in it. */
function bears(type: RaiderType | UnitKind, seed: number) {
  const m = row, [knee, elbow, wrist, belly = 0, boot = 0, bow = 0] = BULK[actorName(type, seed)!] ?? BULK[type] ?? SLIM; m[1] += belly * lies; m[3] += bow * lies; places(0, 0);
  for (const n of [20, 27]) { const right = n === 20; joint(TWO, NONE, J[OX], HIP + J[HY], J[OZ]); m[n + 1] += Math.max(0, -sole(TWO, J, right, 0)) + boot * lies; }
  joint(CHEST, NONE, m[0], m[1], m[2], m[3], m[4], m[5]);
  for (const i of [8, 14]) { m[i + 1] = Math.max(m[i + 1], wrist); props(A.set(i === 8 ? -.25 : .25, .48, 0).applyMatrix4(CHEST), i, UPPER, FORE, elbow); }
  for (const n of [20, 27]) props(A.set(m[0] + (n === 20 ? -.105 : .105), m[1] + .01, m[2]), n, THIGH, SHIN, knee);
}
/** How high the lowest point of a boot is. hips: the matrix there. */
function sole(hips: THREE.Matrix4, P: ArrayLike<number>, right: boolean, up: number) {
  const s = right ? -1 : 1; joint(ONE, hips, s * .105, up + .01, 0, P[right ? RH : LH], P[right ? UR : UL], s * .05 + P[right ? OR : OL]); joint(LEG, ONE, 0, -THIGH, 0, P[right ? RK : LK]); joint(ONE, LEG, 0, -SHIN, 0, P[right ? RA : LA]);
  return Math.min(B.set(0, -.105, -.07).applyMatrix4(ONE).y, B.set(0, -.11, .19).applyMatrix4(ONE).y);
}
/** Turns a knee or an elbow about the line between the ends of its limb, from: the upper one, until it is so high, by the side it is on already. */
function props(from: THREE.Vector3, i: number, upper: number, lower: number, least: number) {
  const m = row; B.set(m[i], m[i + 1], m[i + 2]).sub(from); const d = Math.min(upper + lower - .004, Math.max(.14, B.length())), a = (d * d + upper * upper - lower * lower) / (2 * d), h = Math.sqrt(Math.max(1e-6, upper * upper - a * a)); B.normalize();
  C.set(m[i + 3], m[i + 4], m[i + 5]); C.addScaledVector(B, -C.dot(B)).normalize(); const want = (least - from.y - B.y * a) / h; if (C.y >= want) return;
  const steep = Math.sqrt(1 - B.y * B.y); if (steep < .05) return; UPWARD.set(0, 1, 0).addScaledVector(B, -B.y).divideScalar(steep); const c = Math.min(1, want / steep);
  C.addScaledVector(UPWARD, -C.dot(UPWARD)); if (C.lengthSq() < 1e-6) C.set(i === 8 || i === 20 ? -1 : 1, 0, 0); C.normalize().multiplyScalar(Math.sqrt(1 - c * c)).addScaledVector(UPWARD, c).toArray(m, i + 3);
}
/** As he starts to get down and as he comes up again his legs are still in part those of a step: as far as that has the boots in the ground, all of him is that much higher. P: the pose he is in, pelvis: where that has the hips over the soles. */
export function bootsUp(root: THREE.Matrix4, P: ArrayLike<number>, pelvis: number) {
  const by = 1 - seg(lies, .3, .6); if (by) root.elements[13] += by * Math.max(0, ground - Math.min(sole(root, P, true, pelvis), sole(root, P, false, pelvis)));
}
/** What was laid out over the ground, seen from soles that have tipped over by so much. */
function tips(tilt: number, r: number, half: number) {
  const c = Math.cos(tilt), s = Math.sin(tilt), y = HIP + J[HY] - r * (1 - c), z = J[OZ] + half * s, was = J[TP];
  J[HY] = c * y + s * z - HIP; J[OZ] = c * z - s * y; ONE.makeRotationX(-tilt);
  turned(TP, TY, TR, 0); J[HP] += .5 * (J[TP] - was); turned(RH, UR, OR, -.05); turned(LH, UL, OL, .05);
}
function turned(x: number, y: number, z: number, out: number) { joint(TWO, NONE, 0, 0, 0, J[x], J[y], J[z] + out).premultiply(ONE); E.setFromRotationMatrix(TWO); J[x] = E.x; J[y] = E.y; J[z] = E.z - out; }
const POLE = new THREE.Matrix4(), OUT = new THREE.Matrix4(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), T = new THREE.Quaternion();
/** The standard on the back of a captain would stand up into the beam: it comes down over his right shoulder and lies there, the cloth on the grass ahead of him. at: where it is otherwise. */
export function trails(at: THREE.Matrix4, chest: THREE.Matrix4, K: number) {
  const by = seg(lies, .1, .95); if (!by) return at; A.set(-.2, .1, -.2).applyMatrix4(chest); B.setFromMatrixColumn(chest, 1).setY(0); if (B.lengthSq() < 1e-6) return at;
  const dip = Math.max(-1, Math.min(0, (ground + .06 * K - A.y) / (2.1 * K))); B.normalize().multiplyScalar(Math.sqrt(1 - dip * dip)).setY(dip); C.crossVectors(B, S.set(0, 1, 0)).normalize(); // up along the pole, and to his right
  POLE.makeBasis(C.negate(), B, S.crossVectors(C, B)); S.set(0, .1, -.2).multiplyScalar(K).applyMatrix4(POLE); T.setFromRotationMatrix(POLE); A.sub(S);
  at.decompose(B, Q, S); return OUT.compose(B.lerp(A, by), Q.slerp(T, by), S);
}
