// The grappler flat on the ground, throwing her hook, and going over the edge of a wall: played from her animated model (grappler-moves.ts). Each follows from the moment in the act, or from the ground she has covered,
// and from nothing else, so a jump in the replay shows the same.
import * as THREE from 'three';
import { joint } from './engines.ts';
import { HIP, SHIN, THIGH, mix, seg } from './footPoses.ts';
import { CRAWL, MANTLE, THROW } from './grappler-moves.ts';
import { HP, HW, HY, J, LA, LE, LH, LK, LX, LY, LZ, OL, OR, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY, UL, UR } from './people.ts';

type Rows = readonly (readonly number[])[];
const M = new Float32Array(40), PI = Math.PI, UPPER = .27, FORE = .255;
export { M as row };
/** What a row says at u from 0 to 1, in M. */
function moment(rows: Rows, u: number) { const x = Math.min(Math.max(u, 0), 1) * (rows.length - 1), i = Math.min(Math.floor(x), rows.length - 2), f = x - i; rows[i].forEach((v, n) => { M[n] = mix(v, rows[i + 1][n], f) / 100; }); return M; }

// OX, HY, OZ, TP, TY, HP, RX, RY, RZ, RE, LX, LY, LZ, LE, RH, UR, OR, RK, LH, UL, OL, LK of people.ts. Written out: that file loads this one first.
const CRAWLED = [43, 0, 44, 1, 3, 4, 5, 8, 6, 7, 9, 12, 10, 11, 13, 49, 51, 14, 15, 50, 52, 16];
/** Elbows and knees, flat to the ground. gait: radians through the round. Lying still she only breathes, and looks about her. */
export function crawls(gait: number, amp: number, time: number, seed: number) {
  const u = gait / 2 / PI; moment(CRAWL, u - Math.floor(u)); CRAWLED.forEach((to, n) => { J[to] = M[n]; }); J[RA] = J[LA] = .8; J[HP] -= .28; // the boots trail, and her eyes are on the way ahead
  const still = 1 - seg(amp, 0, .3); J[TP] += .012 * Math.sin(time * 1.5 + seed * 20) * still; J[HW] = -J[TY] + .35 * still * Math.tanh(2.5 * Math.sin(time * .9 + seed * 20));
}

const CHEST = new THREE.Matrix4(), NONE = new THREE.Matrix4(), INV = new THREE.Matrix4(), B = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ'), D = new THREE.Vector3(), W = new THREE.Vector3(), A = new THREE.Vector3(), X = new THREE.Vector3();
/** Lays a limb of two bones from the origin to D, its joint to the side of W. Leaves the turn of the first bone in E and returns the bend. */
function bend(a: number, b: number, fold: number) {
  const l = Math.min(Math.max(D.length(), .2), (a + b) * .998), c = (a * a + l * l - b * b) / 2 / l, h = Math.sqrt(Math.max(0, a * a - c * c)); D.normalize(); W.addScaledVector(D, -W.dot(D)).normalize();
  A.copy(D).multiplyScalar(-c).addScaledVector(W, -h).normalize(); W.addScaledVector(A, -W.dot(A)).normalize().multiplyScalar(-fold); E.setFromRotationMatrix(B.makeBasis(X.crossVectors(A, W), A, W)); return PI - Math.acos(Math.min(1, Math.max(-1, (a * a + b * b - l * l) / (2 * a * b))));
}
/** The hands and the ankles where M has them and the limbs bent to that. up and ahead: where the point is that M counts from, seen from the spot she is on. */
export function places(up: number, ahead: number) {
  J[OX] = M[0]; J[HY] = M[1] + up - HIP; J[OZ] = M[2] + ahead; J[TP] = M[3]; J[TY] = M[4]; J[TR] = M[5]; J[HP] = M[6]; J[HW] = M[7];
  INV.copy(joint(CHEST, NONE.identity(), M[0], M[1], M[2], M[3], M[4], M[5])).invert();
  for (const right of [true, false]) {
    const s = right ? -1 : 1, i = right ? 8 : 14, n = right ? 20 : 27;
    D.set(M[i], M[i + 1], M[i + 2]).applyMatrix4(INV); D.x -= s * .25; D.y -= .48; W.set(M[i + 3], M[i + 4], M[i + 5]).transformDirection(INV); const elbow = -bend(UPPER, FORE, 1);
    if (right) { J[RX] = E.x; J[RY] = E.y; J[RZ] = E.z; J[RE] = elbow; } else { J[LX] = E.x; J[LY] = E.y; J[LZ] = E.z; J[LE] = elbow; }
    D.set(M[n] - M[0] - s * .105, M[n + 1] - M[1] - .01, M[n + 2] - M[2]); W.set(M[n + 3], M[n + 4], M[n + 5]); const knee = bend(THIGH, SHIN, -1), sole = Math.min(.9, Math.max(-1, M[n + 6] - E.x - knee)), out = E.z - s * .05;
    if (right) { J[RH] = E.x; J[UR] = E.y; J[OR] = out; J[RK] = knee; J[RA] = sole; } else { J[LH] = E.x; J[UL] = E.y; J[OL] = out; J[LK] = knee; J[LA] = sole; }
  }
}
/** Swings the hook back, whirls it once round beside her and lets go of it upwards out of the legs, at .55. */
export function flings(p: number) { moment(THROW, p); places(0, 0); J[HY] = 0; }
/** The hook on its cord while she still has it: how far round from hanging down, forwards and up, and how long the cord. */
export function whirled(p: number) { const m = moment(THROW, p); return [m[34], m[35]] as const; }
/** Once it has left her: her hand at p of the throw, and where the hook was as she let go of it, both in metres to her left, up and ahead of the ground she stands on. */
export function threw(p: number, hand: THREE.Vector3, hook: THREE.Vector3) {
  const TALL = .96; let m = moment(THROW, .55); hook.set(m[8], m[9] - Math.cos(m[34]) * m[35], m[10] + Math.sin(m[34]) * m[35]).multiplyScalar(TALL); m = moment(THROW, p); hand.set(m[8], m[9], m[10]).multiplyScalar(TALL);
}
/** From the press on the edge to standing on the wall. w: how far, from 0 to 1. face: how far the face of the wall is before her. */
export function overTop(w: number, face: number, edge: number) {
  const early = 1 - seg(w, 0, .13); moment(MANTLE, w); M[3] = mix(M[3], .51, early); M[4] = mix(M[4], .2, early); M[6] = mix(M[6], -.7, early); M[7] = mix(M[7], -.1, early); // out of the pull before it, see hauls in ropework.ts
  const by = (Math.max(.1, -face) - M[2]) * seg(w, .67, 1); for (const i of [2, 10, 16]) M[i] += by; places(edge, face); // she ends over the spot the battle has her on, and the boots stay
}
