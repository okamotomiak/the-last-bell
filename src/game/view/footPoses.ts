// What the giant, the grappler, the goblin and the necromancer do with their whole body, written as rows of moments. The hands and
// the feet are told by where they are and the joints follow, so that a foot that stands is seen to stand.
import * as THREE from 'three';
import { clamp, wrap } from '../../sim/math.ts';
import { joint } from './engines.ts';
import { ANIM } from '../../sim/tune.ts';
import { GL, GO, GP, GR, GW, GX, GY, GZ, HP, HW, HY, J, LA, LE, LH, LK, LX, LY, LZ, OW, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY, reach } from './people.ts';

export const mix = (a: number, b: number, t: number) => a + (b - a) * t, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
/** Lengths of the body: hips over the soles, thigh, shin, and the ankle under it. */
export const HIP = .84, THIGH = .41, SHIN = .333, SOLE = .107;
const CHEST = new THREE.Matrix4(), NONE = new THREE.Matrix4(), OUT = new THREE.Matrix4(), INV = new THREE.Matrix4(), T = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), H = new THREE.Vector3(), T2 = new THREE.Vector3(), E3 = new THREE.Vector3(), WAS = new Float32Array(96);
/** Turns an arm of `J` so that its hand is at `t`, in lengths of the body from between the soles, `by` of the way. `pelvis` is how high the hips are. */
export function handTo(J: Float32Array, right: boolean, t: THREE.Vector3, by: number, pelvis: number) {
  if (by <= 0) return; const s = right ? -1 : 1; joint(CHEST, NONE.identity(), J[OX], pelvis, J[OZ], J[TP], J[TY], J[TR]);
  const bend = reach(OUT, CHEST, s, T.copy(t).applyMatrix4(INV.copy(CHEST).invert()), .25); E.setFromRotationMatrix(OUT.premultiply(INV));
  const [x, y, z, e] = right ? [RX, RY, RZ, RE] : [LX, LY, LZ, LE]; J[x] += wrap(E.x - J[x]) * by; J[y] += wrap(E.y - J[y]) * by; J[z] += wrap(E.z - J[z]) * by; J[e] += (bend - J[e]) * by;
}
/** Hip and knee for an ankle z ahead of the hip and y below it. */
export function legAt(z: number, y: number): [number, number] {
  const knee = Math.acos(clamp((y * y + z * z - THIGH * THIGH - SHIN * SHIN) / (2 * THIGH * SHIN), -.86, .996)); return [-Math.atan2(z, y) - Math.atan2(SHIN * Math.sin(knee), THIGH + SHIN * Math.cos(knee)), knee];
}
type Rows = readonly (readonly number[])[];
const R = new Float32Array(24);
/** Reads a row of [moment, values…] at p into R, passing through the moments without a stop at each. */
export function rowAt(rows: Rows, p: number, out: Float32Array = R) {
  let k = 0; while (k < rows.length - 2 && p > rows[k + 1][0]) k++; const a = rows[k], b = rows[k + 1], o = rows[Math.max(0, k - 1)], c = rows[Math.min(rows.length - 1, k + 2)], w = b[0] - a[0], u = clamp((p - a[0]) / w, 0, 1), u2 = u * u, u3 = u2 * u;
  for (let i = 1; i < a.length; i++) { // no further than the moment itself: what has turned round comes to rest there
    const d0 = a[i] - o[i], d = b[i] - a[i], d1 = c[i] - b[i], s0 = d0 * d > 0 ? w * (d0 + d) / (b[0] - o[0]) : 0, s1 = d * d1 > 0 ? w * (d + d1) / (c[0] - a[0]) : 0, cap = 3 * Math.abs(d), m0 = clamp(s0, -cap, cap), m1 = clamp(s1, -cap, cap);
    out[i - 1] = (2 * u3 - 3 * u2 + 1) * a[i] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[i] + (u3 - u2) * m1;
  }
  return out;
}
/** Hips so high and so far ahead, trunk forward, turned and leaning, head, and each foot so far ahead and off the ground. */
export function stance(rows: Rows, p: number) { const r = rowAt(rows, p); stand(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9]); return r; }
export function stand(h: number, ahead: number, pitch: number, turn: number, lean: number, head: number, rf: number, rUp: number, lf: number, lUp: number) {
  J[HY] = 0; J[OX] = 0; J[OZ] = ahead; J[TP] = pitch; J[TY] = turn; J[TR] = lean; J[HP] = head; J[HW] = -.5 * turn;
  [J[RH], J[RK]] = legAt(rf - ahead, h - SOLE - rUp); [J[LH], J[LK]] = legAt(lf - ahead, h - SOLE - lUp); J[RA] = J[LA] = 0;
}
const arm = (right: boolean, fwd: number, elbow: number, out: number) => { if (right) { J[RX] = -fwd; J[RE] = -elbow; J[RZ] = -out; J[RY] = 0; } else { J[LX] = -fwd; J[LE] = -elbow; J[LZ] = out; J[LY] = 0; } };

/** Shot at from all sides the giant does not squat with his hands up: too big to hide, he stoops where he stands, one forearm before his brow and the other hand over his chest, and shifts from foot to foot. */
export function shelters(by: number, time: number) {
  WAS.set(J); const s = Math.sin(time * 1.9), flinch = Math.sin(time * 5.3) * Math.max(0, Math.sin(time * 1.3)); const h = .75 - .02 * Math.abs(s); stand(h, -.04, .4 + .03 * flinch, .16 + .05 * s, .06 * s, .42, -.16, 0, .15, 0);
  handTo(J, true, T2.set(.1, 1.29 + .02 * flinch, .52), 1, h); handTo(J, false, T2.set(.02, 1.02, .46), 1, h); for (let i = 0; i < J.length; i++) J[i] = mix(WAS[i], J[i], by);
}
// The giant. Moment, hips up, hips ahead, trunk forward, turned, leaning, head, right foot ahead, up, left foot ahead, up.
/** Down on his hams, the stone rocked loose, up on to the thighs, a breath, and with the knees and the back on to the chest. */
const LIFT: Rows = [
  [0, .8, 0, .14, 0, 0, .1, -.04, 0, .06, 0], [.1, .62, -.14, .5, .1, 0, .1, -.06, 0, .02, .02], [.24, .38, -.26, 1.12, .06, 0, -.5, -.08, 0, 0, 0], [.31, .36, -.26, 1.16, -.04, .06, -.55, -.08, 0, 0, 0], [.37, .39, -.28, 1.05, .14, -.06, -.3, -.08, 0, 0, 0],
  [.48, .43, -.2, .86, 0, .04, -.2, -.08, 0, 0, 0], [.6, .48, -.03, .34, .08, 0, .05, -.08, 0, 0, 0], [.68, .42, .01, .36, .1, 0, .15, -.08, 0, 0, 0], [.78, .62, .08, .04, .16, .05, -.2, .08, .06, 0, 0], [.88, .77, .12, -.24, .06, -.04, -.25, .22, 0, .02, 0], [1, .77, .14, -.22, .08, 0, -.05, .24, 0, .03, 0]];
/** A foot goes back and the knees dip, the stone goes up past the face with the head out of its way, then the hips go first, the back foot comes through and he catches himself on it. */
const HURL: Rows = [
  [0, .77, .14, -.22, .08, 0, -.05, .24, 0, .03, 0], [.07, .66, .1, -.08, -.05, 0, 0, -.1, .07, .06, 0], [.15, .5, -.06, .12, -.1, 0, -.1, -.34, 0, .06, 0], [.24, .62, -.1, -.2, -.08, 0, -.4, -.36, 0, .06, 0], [.33, .8, -.05, -.32, -.05, 0, -.5, -.36, 0, .06, 0], [.42, .82, .03, -.3, 0, 0, -.35, -.34, .01, .06, 0],
  [.49, .83, .15, .04, 0, 0, -.1, .06, .1, .06, 0], [.55, .84, .25, .3, 0, 0, -.05, .4, .02, .06, 0], [.62, .74, .34, .68, 0, 0, -.2, .46, 0, .04, 0], [.72, .6, .32, .9, 0, 0, -.45, .46, 0, .02, 0], [.79, .6, .3, .76, 0, 0, -.42, .46, 0, .02, 0], [.87, .7, .16, .36, 0, 0, -.2, .3, .08, .04, 0], [.94, .77, .05, .14, 0, 0, 0, .06, .05, .05, 0], [1, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0]];
/** How far both arms are up before his trunk, and the elbows' bend, from the moment the stone leaves the hands. */
const AFTER: Rows = [[0, 2.4, .5], [.55, 2.6, .3], [.62, 2.6, .18], [.67, 2.5, .5], [.73, 2.2, .95], [.8, 1.85, 1.15], [.88, 1.35, 1.1], [.94, .8, .85], [1, .35, .5]];
/** Right hand out, up and ahead: back and wide at the height of his ribs, round flat through the chests of whoever stands before him, and on up past the other shoulder. */
const SWEEP: Rows = [[0, -.36, .5, .16], [.14, -.6, .66, .02], [.3, -.8, 1, -.36], [.39, -.86, 1.08, -.42], [.45, -.94, .86, -.02], [.5, -.66, .64, .52], [.55, -.04, .54, .74], [.61, .42, .54, .68], [.67, .68, .65, .5], [.74, .84, .77, .36], [.82, .74, .74, .4], [.9, .3, .62, .56], [.95, -.1, .54, .4], [1, -.36, .5, .16]];
const SWAT: Rows = [
  [0, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0], [.14, .72, -.1, .2, -.46, .06, 0, -.14, .04, .06, 0], [.27, .63, -.2, .3, -1, .14, -.05, -.2, 0, .12, .05], [.34, .6, -.18, .36, -1.12, .15, -.05, -.2, 0, .3, .12], [.41, .62, -.04, .42, -.94, .08, -.05, -.2, 0, .42, .02], [.48, .64, .1, .5, -.45, -.02, -.05, -.2, 0, .42, 0], [.55, .62, .2, .6, .13, -.1, -.1, -.18, .02, .42, 0],
  [.61, .61, .26, .58, .62, -.15, 0, .06, .1, .42, 0], [.67, .56, .31, .56, .98, -.17, .05, .36, .02, .42, 0], [.74, .52, .33, .5, 1.23, -.18, .05, .4, 0, .42, 0], [.83, .6, .28, .38, 1, -.1, .05, .4, 0, .4, 0], [.92, .73, .1, .18, .4, 0, .05, .12, .06, .16, .03], [1, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0]];
/** Where a palm of his is on a stone, from the middle of it. Overhead they are at both sides. Lower down the left one is under it and nearer to him: there is often a wall at that side, and he would have his arm in it. */
export function underStone(t: THREE.Vector3, right: boolean, up: number) {
  if (right) return t.set(-.175, -.03, 0); const by = 1 - seg(up, 1.05, 1.45); return t.set(mix(.175, .08, by), -.03 - .09 * by * seg(up, .2, .45), -.12 * by);
}
/** Where he has the stone is the battle's. This is all the rest of him. `sway` goes on for as long as he holds it. */
export function giantLoads(p: number, hurling: boolean, sway: number, holds: number) {
  const r = stance(hurling ? HURL : LIFT, p); if (hurling) { const strains = .025 * Math.sin(p * 170) * seg(p, .1, .2) * (1 - seg(p, .38, .46)); J[TR] += strains; J[HP] += strains; } if (holds) { // the weight goes from foot to foot, and that is how he turns with it
    const s = Math.sin(sway * 5.5); stand(r[0] - .02 * Math.abs(s), r[1], r[2] + .04 * s, .06 * s, .07 * s, r[5], r[6], .05 * Math.max(0, s), r[8], .05 * Math.max(0, -s)); }
  // both arms go out after it, long, then down past his knees, and hang there
  const [fwd, bend] = hurling ? rowAt(AFTER, p) : [.3, .45]; arm(true, fwd, bend, .25); arm(false, fwd + .06, bend + .05, hurling ? .12 - .5 * seg(p, .6, .72) * (1 - seg(p, .9, 1)) /* in before him, clear of the wall at his side */ : .25);
}
/** One arm, like a man who sweeps a table clear. His weight goes back over the right foot and comes through with the hand. */
export function giantSwats(p: number) {
  const h = stance(SWAT, p)[0], coil = seg(p, .08, .3) * (1 - seg(p, .42, .54)), past = seg(p, .43, .62) * (1 - seg(p, .84, 1)); J[OX] = -.07 * coil + .05 * past; J[HW] = -.75 * J[TY]; arm(true, .4, .5, .25);
  // the other arm hangs, and goes out behind him against the blow
  arm(false, .3 + .15 * coil - .95 * past, .5 + .3 * coil, .18 + .4 * past); const [x, y, z] = rowAt(SWEEP, p); handTo(J, true, H.set(x, y, z), seg(p, 0, .1) * (1 - seg(p, .96, 1)), h);
}

// The grappler. How she climbs is in ropework.ts, what she does with her knives in knifework.ts.
/** Out from the wall. The battle has her in the air at once, so for the first fifth she is held back on its edge: deep into the knees with the arms swung
    behind, and up through the legs with the arms ahead. Then a tight ball once round backwards, well clear of the stone, that opens only just above the ground. */
export function flips(u: number) {
  const dips = seg(u, .035, .14), sink = dips * (1 - seg(u, .15, .25)), push = seg(u, .15, .25), swing = seg(u, .11, .33), air = seg(u, .21, .37), flies = seg(u, .19, .44), a = -2 * Math.PI * seg(u, .22, .9), ball = seg(u, .22, .4) * (1 - seg(u, .73, .93)), open = seg(u, .78, .97);
  const h = .72 + .08 * push - .37 * sink, back = -.05 - .1 * sink, [hip, knee] = legAt(-back, h - SOLE), [th, sh] = legAt(.06, .7 - SOLE);
  J[TP] = mix(.55 + .4 * sink - .75 * push, a - .2 * (1 - ball) * (1 - open) + .8 * ball + .55 * open, air); J[HP] = mix(-.2 - .25 * sink, .75 * ball - .3 * open + a / 2 /* the neck takes back half of what the trunk leans, and this is no lean */, air);
  J[OZ] = mix(back + 2 * u, -.55 * seg(u, .25, .45) * (1 - seg(u, .55, 1)) + .4 * (1 - seg(u, .24, .36)), flies);
  J[HY] = mix(h - HIP - .07 * seg(u, 0, .18), .06 * seg(u, .26, .4) * (1 - seg(u, .42, .75)) - .12 * (1 - seg(u, .24, .36)) - .14 * open, flies);
  const thigh = a + .3 * (1 - ball) * (1 - open) - 2.2 * ball + th * open, shin = .12 * (1 - ball) * (1 - open) + 2.6 * ball + sh * open; for (const r of [true, false]) { J[r ? RH : LH] = mix(hip, thigh + (r ? .08 : -.08), air); J[r ? RK : LK] = mix(knee, shin, air); J[r ? RA : LA] = mix(-(hip + knee) + .5 * push, .6 * (1 - open) - (th + sh) * open, air); }
  for (const right of [true, false]) arm(right, mix(.9 * (1 - dips) - 1.1 * dips * (1 - swing) + 2.7 * swing, 2.7 * (1 - seg(u, .26, .38)) + .75 * ball + 1.0 * open, air), .3 + .3 * sink + 1.55 * ball * air, .2 + .15 * sink + .25 * open);
}
/** Down on both boots, deep, both hands on the ground, a beat, and up into the first stride. */
const ALIGHTS: Rows = [[0, .66, 0, .6, 0, 0, -.3, .06, 0, .06, 0], [.06, .5, -.04, .9, -.1, 0, -.25, .03, 0, .14, 0], [.13, .33, -.08, 1.2, -.3, .1, -.45, -.1, 0, .24, 0], [.22, .39, -.07, 1.06, -.3, .1, -.6, -.12, 0, .24, 0], [.42, .37, -.06, 1.08, -.3, .1, -.75, -.14, 0, .24, 0], [.66, .47, .02, .92, .1, 0, -.6, -.14, 0, .24, 0], [.85, .56, .06, .74, .2, 0, -.45, -.14, 0, .24, 0], [1, .6, .05, .62, .05, 0, -.4, -.1, 0, .16, 0]];
export function alights(p: number) {
  const h = stance(ALIGHTS, p)[0]; J[LA] = -J[LH] - J[LK]; J[RA] = 1.2 * seg(p, .02, .14) * (1 - .85 * seg(p, .5, 1)) - J[RH] - J[RK]; // the front boot flat, the rear one on its ball
  const down = seg(p, .0, .12) * (1 - seg(p, .46, .64)), out = seg(p, 0, .18) * (1 - seg(p, .5, .8)); arm(true, .9 * (1 - seg(p, 0, .14)) + .3, .6, .4); arm(false, .5 - .4 * out, .35, .35 + .2 * out); handTo(J, true, H.set(-.24, .04, .42), down, h); handTo(J, false, H.set(.2, .04, .5), down, h);
}
/** left: how many knives she still has. face: how far the wall she climbs is before her. rise: how far she has still to climb. up: she stands on it. since: ticks since the last knife left her hand. held: how far a throw had come
 *  that was broken off. Set by takesKnife in knifework.ts. armed: there is a knife in her hand, as posed. low: how much of the landing is still in her knees. */
export const thrower: { left: number; face?: number; rise?: number; up?: boolean; since?: number; held?: number; armed?: boolean; low?: number } = { left: 3 };
/** How big the flame is that is the end of a burning fuse. Particles know it by that. */
export const WICK = .037;
// The goblin. A second between the spark and the bang: reaches back over its shoulder with the light, jumps at what it has done, and holds its ears.
/** When the torch is at the fuse over his shoulder, and when that has caught. */
export const TOUCHES = .2, CAUGHT = .36;
/** Where the end of the fuse is from the middle of his chest, and how far the head of the torch is from his hand. */
const FUSE_END = [-.13, .64, -.2] as const, HEAD = .44;
/** Reaches back over a shoulder with the torch, starts up in fright, goes down with his fists on his ears, and cannot stay on the ground: two hops, higher each time. */
const FUSE: Rows = [[0, .7, 0, .3, 0, 0, 0, -.1, 0, .12, 0], [.1, .68, .02, .02, -.5, -.14, -.05, -.12, 0, .16, 0], [.33, .64, .03, -.02, -.62, -.18, -.05, -.12, 0, .16, 0], [.4, .52, 0, .42, .1, 0, -.2, -.1, 0, .12, 0], [.46, .98, .02, .02, .3, 0, .1, -.02, .2, .12, .24], [.55, .5, 0, .62, 0, 0, .15, -.04, 0, .1, 0], [.62, .4, -.03, .85, 0, 0, .35, -.04, 0, .1, 0],
  [.7, .84, .02, .6, .12, .1, .3, -.04, .26, .08, .3], [.79, .44, -.03, .85, 0, 0, .35, -.04, 0, .1, 0], [.83, .38, -.04, .92, 0, 0, .4, -.04, 0, .1, 0], [.92, .92, .02, .55, -.14, -.1, .3, -.04, .36, .08, .32], [1, .5, -.03, .85, 0, 0, .4, -.04, .02, .1, .02]];
export function lights(p: number, time: number) {
  const h = stance(FUSE, p)[0], back = seg(p, 0, .1) * (1 - seg(p, .36, .42)), up = seg(p, .38, .45) * (1 - seg(p, .5, .58)), ears = seg(p, .5, .6), shake = .05 * ears * Math.sin(time * 55);
  J[HY] = h - HIP; J[RA] = -(J[RH] + J[RK]); J[LA] = -(J[LH] + J[LK]); J[TR] += shake; J[OX] = shake * .5; J[HW] = -1.1 * back * (1 - ears); arm(true, .5 + 2.1 * up, .7, .3 + .4 * up); arm(false, .5 + 2.1 * up, .7, .3 + .4 * up);
  // The torch goes back over the right shoulder until its head is at the fuse. Then up beside his ear, out of the way of the sparks.
  J[TP] += .1 * back; byChest(false, .12, .3, .2, back * (1 - ears), h); byChest(false, .13, .64, .05, ears, h);
  const at = seg(p, .04, TOUCHES) * (1 - seg(p, .38, .5)), x = mix(-.27, -.24, at), y = mix(.62, .66, at), z = mix(.1, .2, at), d = T2.set(FUSE_END[0] - x, FUSE_END[1] - y, FUSE_END[2] - z).multiplyScalar(at).add(H.set(-.25, .9, .1).multiplyScalar(1 - at)).normalize();
  H.set(mix(x, -.15, ears), mix(y, .62, ears), mix(z, .06, ears)); if (at > .5) H.lerp(E3.set(...FUSE_END).addScaledVector(d, -HEAD), 2 * at - 1);
  joint(CHEST, NONE.identity(), J[OX], h, J[OZ], J[TP], J[TY], J[TR]); H.applyMatrix4(CHEST); d.transformDirection(CHEST);
  J[GX] = H.x; J[GY] = H.y; J[GZ] = H.z; J[GP] = -Math.asin(clamp(d.y, -1, 1)); J[GW] = Math.atan2(d.x, d.z); J[GO] = 0; J[GR] = 1; J[GL] = 0;
}
/** A hand to a spot that goes with the chest. */
export function byChest(right: boolean, x: number, y: number, z: number, by: number, h: number) { joint(CHEST, NONE.identity(), J[OX], h, J[OZ], J[TP], J[TY], J[TR]); handTo(J, right, H.set(x, y, z).applyMatrix4(CHEST), by, h); }
/** What the bang leaves of the goblin: it lies as it was thrown, every limb its own way. t: seconds since. Returns how far its legs are apart. */
export function thrownDown(t: number, seed: number) {
  const by = seg(t, .2, .8), way = seed < .5, [X, Z, E, H, K, X2, Z2, E2, H2, K2] = way ? [RX, RZ, RE, LH, LK, LX, LZ, LE, RH, RK] : [LX, LZ, LE, RH, RK, RX, RZ, RE, LH, LK], s = way ? -1 : 1, set = (i: number, v: number) => { J[i] = mix(J[i], v, by); };
  set(X, -2.95); set(Z, s * 1.15); set(E, -.25); set(X2, .1); set(Z2, -s * 1.3); set(E2, -.12); set(H, -.12); set(K, .35); set(H2, .03); set(K2, .08); J[TP] = mix(J[TP], 0, by); J[HW] += s * .7 * by; return .3 * by;
}
/** How the keg rides on his back, up, over, forward, to the side and round: it is thrown up after each step and higher after every other, and swings over a beat behind his shoulders. */
export function heaves(gait: number, amp: number) {
  const up = amp * (.07 * Math.sin(gait * 2 - 1.5) + .07 * Math.sin(gait - 2)), over = amp * Math.sin(gait - 1.5); return [.07 * over, .3 + up, -.1 - 2 * up, .3 * over, .6 * over];
}

// The necromancer. The staff stands on its spot while he walks past it. LONG is from his hand to the foot of it.
const LONG = 1.0;
/** Radians of one swing of the bell to a whole act of ringing: he throws his shoulders from side to side and the bell comes after. */
export const SWINGS = 24;
/** How far the bell is behind the hand that swings it. */
export const TOLLS = 1.45;
/** From side to side: slowly off, faster and faster, and stopped short at the end. */
const whips = (at: number) => Math.sin(at + .3 * Math.sin(2 * at - 2.14));
/** How far it is through standing and going forward, for whoever was posed last. It comes down with his left boot. */
export const cane = { u: 1 };
export function staffWalk(gait: number, amp: number, stride: number) {
  const quick = seg(amp, .3, .55); /* it is down before he has stopped */ amp = seg(amp, .05, .35); const u = ((gait / (2 * Math.PI) + .32) % 1 + 1) % 1, on = u < .6, v = on ? 0 : (u - .6) / .4, e = v * v * (3 - 2 * v), far = .3 + .2 * amp /* so that he does not walk up to his own hand */, z = far + amp * stride * (on ? .3 - u : mix(-.3, .3, e)), lift = on ? 0 : .17 * Math.sin(v * Math.PI) * quick, hz = far + .02 + .35 * (z - far), lean = clamp((hz - z) / LONG, -.6, .6); cane.u = u;
  return { y: LONG * Math.sqrt(1 - lean * lean) + lift, z: hz, pitch: -Math.acos(lean) };
}
const RING: Rows = [[0, .82, 0, .1, 0, 0, .1, -.08, 0, .1, 0], [.12, .68, -.02, .34, 0, 0, .2, -.14, 0, .16, 0], [.2, .75, .02, .06, 0, 0, -.1, -.14, 0, .18, 0], [.5, .73, .02, .16, 0, 0, .05, -.14, 0, .18, 0], [.72, .7, .02, .24, 0, 0, .15, -.14, 0, .18, 0], [.82, .68, .04, .38, 0, 0, .3, -.14, 0, .18, 0], [.92, .75, .03, .24, 0, 0, .2, -.12, 0, .16, 0], [1, .82, 0, .1, 0, 0, .1, -.08, 0, .1, 0]];
/** No two swings alike: he heaves it one way and it is only half let go the other, and the last ones are tired. */
const HEAVE: Rows = [[0, 1], [.2, .85], [.33, 1.12], [.46, .92], [.59, 1.1], [.72, .7], [1, .6]];
/** How far each leg is out to its side while he rings, and while the giant has a stone over his head. */
export const astraddle = (type: string, code: number, p: number) => type === 'siegeGiant' && code === ANIM.roof ? .15 * seg(p, .05, .15) * (1 - seg(p, .88, 1)) : type === 'necromancer' && code === ANIM.wall ? .16 * seg(p, .05, .14) * (1 - seg(p, .9, 1)) : 0;
/** How far below his right hand the left one has the staff. */
export const SPREAD = -.27;
const TILT = new THREE.Matrix4(), TURN = new THREE.Matrix4();
/** He takes the staff off the ground in both hands and throws the head of it from side to side, sets it down, hangs on it with both hands for a breath, and stands up. */
export function rings(p: number) {
  const by = seg(p, .13, .23) * (1 - seg(p, .73, .81)), far = by * rowAt(HEAVE, p)[0], hip = whips(p * SWINGS + .4) * far, s = whips(p * SWINGS - .1) * far, staff = whips(p * SWINGS - .3) * far /* the hips go first, the shoulders after them and the staff last */, up = seg(p, .06, .18) * (1 - seg(p, .74, .84)), r = stance(RING, p), dip = by * s * s;
  stand(r[0] - .07 * dip, r[1], r[2] + .08 * dip, r[3] + .52 * s, r[4] - .16 * s, r[5], r[6], .07 * Math.max(0, hip), r[8], .07 * Math.max(0, -hip)); J[RA] = -(J[RH] + J[RK]); J[LA] = -(J[LH] + J[LK]); J[OX] = .08 * hip; J[HW] = -.4 * s;
  const back = .03 + .08 * by, g = { x: -.3 + .315 * by + .12 * staff, y: LONG + .2 * up, z: .32 + .12 * up - .03 * by + .02 * Math.max(0, staff), left: seg(p, .02, .14) * (1 - seg(p, .9, .98)) };
  // the euler angles of a pole that stands nearly upright flip over there: take the ones that go on from how he carries it
  E.setFromRotationMatrix(TILT.makeRotationZ(.2 * by - .5 * staff).multiply(TURN.makeRotationX(-Math.PI / 2 - back))); const pitch = -Math.PI - E.x, yaw = wrap(E.y + Math.PI), roll = wrap(E.z + Math.PI);
  arm(false, .5 * up, .3 + .6 * up, .12 + .55 * up); H.set(0, 0, 1).transformDirection(TILT); // the way the pole points: the left hand has it well below the right
  handTo(J, false, H.multiplyScalar(SPREAD).add(T.set(g.x, g.y, g.z)), g.left, r[0] - .07 * dip); return { ...g, pitch, yaw, roll };
}
