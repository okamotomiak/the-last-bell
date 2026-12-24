// What the giant, the grappler, the goblin and the necromancer do with their whole body, written as rows of moments. The hands and
// the feet are told by where they are and the joints follow, so that a foot that stands is seen to stand.
import * as THREE from 'three';
import { clamp, wrap } from '../../sim/math.ts';
import { joint } from './engines.ts';
import { HP, HW, HY, J, LA, LE, LH, LK, LX, LY, LZ, OW, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY, reach } from './people.ts';

export const mix = (a: number, b: number, t: number) => a + (b - a) * t, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
/** Lengths of the body: hips over the soles, thigh, shin, and the ankle under it. */
export const HIP = .84, THIGH = .41, SHIN = .333, SOLE = .107;
const CHEST = new THREE.Matrix4(), NONE = new THREE.Matrix4(), OUT = new THREE.Matrix4(), INV = new THREE.Matrix4(), T = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), H = new THREE.Vector3(), T2 = new THREE.Vector3(), WAS = new Float32Array(96);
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
  [0, .8, 0, .14, 0, 0, .1, -.04, 0, .06, 0], [.1, .62, -.12, .5, .1, 0, .1, -.06, 0, .06, 0], [.24, .38, -.22, 1.12, 0, 0, -.5, -.06, 0, .06, 0], [.31, .36, -.22, 1.16, -.1, .06, -.55, -.06, 0, .06, 0], [.37, .39, -.24, 1.05, .1, -.06, -.3, -.06, 0, .06, 0],
  [.48, .43, -.14, .86, -.05, .04, -.2, -.06, 0, .06, 0], [.6, .48, .05, .3, 0, 0, .05, -.06, 0, .06, 0], [.68, .42, .09, .3, 0, 0, .15, -.06, 0, .06, 0], [.78, .62, .16, 0, .06, .05, -.2, .1, .06, .06, 0], [.88, .77, .19, -.28, -.04, -.04, -.25, .24, 0, .06, 0], [1, .77, .18, -.24, 0, 0, -.05, .24, 0, .06, 0]];
/** A foot goes back and the knees dip, the stone goes up past the face with the head out of its way, then the hips go first, the back foot comes through and he catches himself on it. */
const HURL: Rows = [
  [0, .77, .18, -.24, 0, 0, -.05, .24, 0, .06, 0], [.07, .66, .1, -.08, -.05, 0, 0, -.1, .07, .06, 0], [.15, .5, -.06, .12, -.1, 0, -.1, -.34, 0, .06, 0], [.24, .62, -.1, -.2, -.08, 0, -.4, -.36, 0, .06, 0], [.33, .8, -.05, -.32, -.05, 0, -.5, -.36, 0, .06, 0], [.42, .82, .03, -.3, 0, 0, -.35, -.34, .01, .06, 0],
  [.49, .82, .1, -.1, .06, 0, -.1, 0, .1, .06, 0], [.55, .81, .15, .16, .1, 0, .05, .2, .03, .06, 0], [.6, .76, .16, .36, .12, 0, .1, .22, 0, .05, 0], [.7, .66, .14, .5, .06, 0, -.1, .22, 0, .04, 0], [.82, .7, .1, .34, 0, 0, -.1, .22, 0, .03, 0], [.9, .76, .06, .2, 0, 0, 0, .14, .06, .04, 0], [1, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0]];
/** Right hand out, up and ahead: back low by the hip, wide round through whoever stands before him and on past the other hip. */
const SWEEP: Rows = [[0, -.36, .5, .16], [.14, -.54, .5, -.04], [.3, -.7, .6, -.42], [.4, -.72, .62, -.42], [.47, -.86, .52, .08], [.51, -.56, .44, .5], [.55, .02, .42, .6], [.59, .42, .44, .54], [.66, .7, .52, .26], [.76, .74, .62, .02], [.87, .3, .56, .26], [1, -.36, .5, .16]];
const SWAT: Rows = [
  [0, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0], [.14, .72, -.1, .2, -.4, .06, 0, -.14, .04, .06, 0], [.3, .63, -.2, .34, -1.05, .14, -.05, -.2, 0, .1, .03], [.4, .62, -.2, .38, -1.15, .14, -.05, -.2, 0, .3, .12], [.48, .66, .04, .46, -.6, .02, -.05, -.2, 0, .42, 0], [.55, .62, .2, .6, .15, -.1, -.1, -.2, 0, .42, 0],
  [.63, .6, .24, .56, .85, -.16, 0, -.18, 0, .42, 0], [.74, .64, .22, .42, 1.15, -.12, .05, -.04, .07, .42, 0], [.85, .73, .16, .24, .6, 0, .05, .1, 0, .34, .02], [.93, .78, .06, .12, .18, 0, .05, .04, .03, .16, .03], [1, .8, 0, .1, 0, 0, .05, -.04, 0, .06, 0]];
/** Where he has the stone is the battle's. This is all the rest of him. `sway` goes on for as long as he holds it. */
export function giantLoads(p: number, hurling: boolean, sway: number, holds: number) {
  const r = stance(hurling ? HURL : LIFT, p); if (holds) { // the weight goes from foot to foot, and that is how he turns with it
    const s = Math.sin(sway * 5.5); stand(r[0] - .02 * Math.abs(s), r[1], r[2] + .04 * s, .06 * s, .07 * s, r[5], r[6], .05 * Math.max(0, s), r[8], .05 * Math.max(0, -s)); }
  const after = hurling ? seg(p, .56, .68) * (1 - seg(p, .68, .84)) : 0, swung = hurling ? .6 * seg(p, .72, .86) * (1 - seg(p, .86, 1)) : 0;
  arm(true, .3 - .4 * after - .5 * swung, .45, .25); arm(false, .3 - .35 * after - .4 * swung, .5, .25);
}
/** One arm, like a man who sweeps a table clear. His weight goes back over the right foot and comes through with the hand. */
export function giantSwats(p: number) {
  const h = stance(SWAT, p)[0], coil = seg(p, .08, .3) * (1 - seg(p, .42, .54)), past = seg(p, .43, .62) * (1 - seg(p, .78, 1)); J[OX] = -.07 * coil + .05 * past; J[HW] = -.75 * J[TY]; arm(true, .4, .5, .25);
  // the other arm hangs, and goes out behind him against the blow
  arm(false, .3 + .15 * coil - .95 * past, .5 + .3 * coil, .18 + .4 * past); const [x, y, z] = rowAt(SWEEP, p); handTo(J, true, H.set(x, y, z), seg(p, 0, .1) * (1 - seg(p, .88, 1)), h);
}

// The grappler. She goes up a rope that hangs before the wall: .57 from her middle to the stone, one reach of each hand to CYCLE of climbing.
const CYCLE = 1 / (.62 * 3) / .96, WALL = .5;
/** On the rope: she hangs on bent legs while one hand and then the other goes up, and hauls herself past them in one pull with a push of
 *  both boots. The battle has her rise evenly, so the body falls back by a hand or two and catches up. `c` counts the pulls. */
export function climbs(c: number) {
  const n = (c % 1 + 1) % 1, haul = seg(n, .42, .94), drop = CYCLE * (haul - n) + .1, h = HIP + drop, pull = seg(n, .42, .6) * (1 - seg(n, .86, 1)), side = Math.sin(n * 5 * Math.PI) * (1 - seg(n, .38, .44)); J[HY] = drop; J[OX] = .05 * side; J[OZ] = -.1 + .07 * pull;
  J[TP] = -.04 + .3 * pull; J[TR] = .16 * side; J[TY] = .34 * side; J[HP] = -.5 + .1 * pull; J[HW] = -.2 * side;
  for (const right of [true, false]) {
    // since it took hold: it goes down past her as fast as she goes up, then it is thrown up to the next hold
    const at = (last: number) => { const u = ((n - last) % 1 + 1) % 1, v = u < .8 ? 0 : (u - .8) / .2, e = v * v * (3 - 2 * v); return [u < .8 ? -CYCLE * u : mix(-CYCLE * .8, 0, e), Math.sin(v * Math.PI)]; }, s = right ? -1 : 1, [y, off] = at(right ? .2 : .42), [f, free] = at(right ? .4 : .18);
    handTo(J, right, H.set(s * .035, 1.86 + y, .4 - .1 * off), 1, h);
    const [hip, knee] = legAt(WALL - .15 - J[OZ] - .1 * free, h - f - .6); if (right) { J[RH] = hip; J[RK] = knee; J[RA] = -.75; } else { J[LH] = hip; J[LK] = knee; J[LA] = -.75; }
  }
}
/** Over the edge: `up` as the sim lifts her to it, `on` as it takes her in over it. Hands on the stone, she presses herself up along it,
 *  a knee goes on to the edge and she turns over that knee, the other leg folds up behind and steps in, and she stands. */
export function mounts(up: number, on: number) {
  // d: how far her hips still are from the face of the wall
  const edge = 1.51 * (1 - up), z = mix(.57, -.1, on), d = mix(mix(.63, .25, seg(up, .3, 1)), -.1, seg(on, .1, .7)), over = .06 + Math.sqrt(THIGH * THIGH - (Math.min(.33, d + .08)) ** 2), rise = seg(on, .55, 1), h = up < 1 ? .84 - (.84 - over) * up : mix(over, HIP, rise), heave = seg(up, .35, .9) * (1 - seg(on, .4, 1));
  J[HY] = h - HIP; J[OZ] = z - d; J[OX] = 0; J[TP] = .08 + .75 * heave; J[TY] = .2 * heave; J[TR] = -.16 * seg(up, .6, 1) * (1 - rise); J[HP] = -.35 - .1 * heave + .35 * rise; J[HW] = 0;
  const off = 1 - seg(on, .45, .75); arm(true, .4, .5, .2); arm(false, .4, .5, .2); handTo(J, true, H.set(-.24, edge + .05, z + .12), off, h); handTo(J, false, H.set(.24, edge + .05, z + .12), off, h);
  // each boot stays on its stone while she goes up past it, and gets a last step out of it
  const treads = (y: number, step: number) => legAt(d - .2, h - Math.max(-.2, y - 1.51 * up + step)), [lh, lk] = treads(.42, .3 * seg(up, .05, .2)), [rh, rk] = treads(.6, .55 * seg(up, .22, .4)), knee = seg(up, .62, 1), kneels = -Math.acos(clamp((h - edge - .06) / THIGH, .1, 1)), fold = seg(on, 0, .26), steps = seg(on, .3, .56);
  const lands = (ahead: number) => legAt(d + ahead, h - edge - SOLE), [sh, sk] = lands(.02), [th, tk] = lands(.17), hang = seg(up, .74, 1);
  J[LH] = mix(mix(lh, kneels, knee), sh, seg(on, .66, 1)); J[LK] = mix(mix(lk, Math.PI / 2 - kneels, knee) + 1.2 * knee * (1 - knee), sk, seg(on, .66, 1)); J[LA] = mix(mix(-.6, .7, knee), 0, seg(on, .66, 1));
  J[RH] = mix(mix(mix(rh, .1, hang), -1.2, fold), th, steps); J[RK] = mix(mix(mix(rk, .3, hang), 2.1, fold), tk, steps); J[RA] = mix(mix(-.6, .6, hang), 0, steps);
}
/** Out from the wall. The battle has her in the air at once, so for the first fifth she is held back on its edge: deep into the knees with the arms swung
    behind, and up through the legs with the arms ahead. Then a tight ball once round backwards, well clear of the stone, that opens only just above the ground. */
export function flips(u: number) {
  const sink = seg(u, 0, .09) * (1 - seg(u, .1, .19)), push = seg(u, .1, .19), air = seg(u, .18, .25), a = -2 * Math.PI * seg(u, .19, .9), ball = seg(u, .22, .34) * (1 - seg(u, .73, .93)), open = seg(u, .78, .97);
  const h = .72 + .12 * push - .3 * sink, back = -.05 - .1 * sink, [hip, knee] = legAt(-back, h - SOLE), [th, sh] = legAt(.06, .7 - SOLE);
  J[TP] = mix(.55 + .4 * sink - .75 * push, a - .2 * (1 - ball) * (1 - open) + .6 * ball + .55 * open, air); J[HP] = mix(-.2 - .25 * sink, .55 * ball - .3 * open + a / 2 /* the neck takes back half of what the trunk leans, and this is no lean */, air);
  J[OZ] = mix(back + 2 * u, -.55 * seg(u, .2, .42) * (1 - seg(u, .55, 1)) + .4 * (1 - seg(u, .18, .3)), air);
  J[HY] = mix(h - HIP - .07 * seg(u, 0, .18), .2 * seg(u, .2, .36) * (1 - seg(u, .42, .75)) - .12 * (1 - seg(u, .18, .3)) - .14 * open, air);
  const thigh = a + .3 * (1 - ball) * (1 - open) - 1.95 * ball + th * open, shin = .12 * (1 - ball) * (1 - open) + 2.3 * ball + sh * open; for (const r of [true, false]) { J[r ? RH : LH] = mix(hip, thigh + (r ? .08 : -.08), air); J[r ? RK : LK] = mix(knee, shin, air); J[r ? RA : LA] = mix(-(hip + knee) + .5 * push, .6 * (1 - open) - (th + sh) * open, air); }
  for (const right of [true, false]) arm(right, mix(-1.1 * sink + 2.7 * push, 2.7 * (1 - seg(u, .2, .32)) + 1.0 * ball + 1.0 * open, air), .3 + .3 * sink + 1.3 * ball * air, .2 + .15 * sink + .25 * open);
}
/** Down on both boots, deep, both hands on the ground, a beat, and up into the first stride. */
const ALIGHTS: Rows = [[0, .7, 0, .5, 0, 0, -.3, .06, 0, .06, 0], [.09, .46, -.05, .85, -.1, 0, -.2, .02, 0, .2, 0], [.2, .36, -.08, 1.12, -.3, .1, -.55, -.12, 0, .24, 0], [.42, .38, -.06, 1.08, -.3, .1, -.75, -.14, 0, .24, 0], [.66, .55, .06, .8, .1, 0, -.6, -.14, 0, .24, 0], [.85, .72, .1, .42, .2, 0, -.25, -.14, 0, .24, 0], [1, .78, .06, .2, 0, 0, -.1, -.1, 0, .16, 0]];
export function alights(p: number) {
  const h = stance(ALIGHTS, p)[0], down = seg(p, .06, .2) * (1 - seg(p, .46, .64)), out = seg(p, 0, .18) * (1 - seg(p, .5, .8)); arm(true, .9 * (1 - seg(p, 0, .2)) + .3, .6, .4); arm(false, .5 - .4 * out, .35, .35 + .2 * out); handTo(J, true, H.set(-.24, .04, .42), down, h); handTo(J, false, H.set(.2, .04, .5), down, h);
}
/** Her three knives, each thrown in its own way. left: how many she still has. Set by the painter. */
export const thrower = { left: 3 };
// Body as above, and then the right hand (out, up, ahead) and the left. All of them let go at .55.
const THROWS: readonly { body: Rows; right: Rows; left: Rows }[] = [
  { // over the shoulder, with a step into it
    body: [[0, .74, -.02, .16, 0, 0, 0, -.18, 0, .16, 0], [.2, .7, -.12, .02, -.7, .12, .05, -.2, 0, .16, .02], [.38, .72, -.14, -.12, -1, .16, .05, -.22, 0, .3, .12], [.48, .7, .02, .08, -.4, 0, .05, -.24, 0, .44, 0], [.55, .64, .14, .42, .45, -.12, -.1, -.24, .02, .44, 0], [.66, .58, .2, .72, .85, -.14, -.3, -.16, .05, .44, 0], [.82, .6, .14, .5, .3, 0, -.25, -.12, 0, .4, 0], [1, .62, .08, .4, -.15, 0, -.25, -.16, 0, .34, 0]],
    right: [[0, -.2, .9, .2], [.14, -.16, .92, .14], [.36, -.5, 1.62, -.28], [.46, -.34, 1.68, -.02], [.55, -.12, 1.3, .66], [.66, .2, .72, .56], [.82, -.05, .85, .34], [1, -.17, .92, .3]], left: [[0, .2, .92, .24], [.36, .3, 1.3, .56], [.46, .32, 1.2, .5], [.58, .42, .86, -.05], [.8, .36, .8, .1], [1, .2, .94, .34]] },
  { // flat, from beside the hip, out of the turn of the whole body
    body: [[0, .62, .08, .4, -.15, 0, -.25, -.16, 0, .34, 0], [.2, .56, -.08, .5, -.9, .1, -.2, -.2, 0, .34, 0], [.38, .54, -.12, .52, -1.2, .16, -.2, -.2, 0, .34, 0], [.48, .56, .02, .48, -.5, 0, -.2, -.2, 0, .36, 0], [.55, .58, .14, .46, .5, -.1, -.2, -.2, 0, .36, 0], [.66, .56, .2, .5, 1.05, -.16, -.2, -.14, .04, .36, 0], [.82, .58, .12, .44, .5, 0, -.25, -.1, 0, .36, 0], [1, .6, .06, .4, 0, 0, -.25, -.16, 0, .34, 0]],
    right: [[0, -.17, .92, .3], [.14, -.16, .84, .2], [.36, -.72, .8, -.36], [.47, -.7, .86, .1], [.55, -.2, .98, .7], [.66, .42, 1.0, .42], [.84, .05, .9, .34], [1, -.17, .9, .3]], left: [[0, .2, .94, .34], [.36, .1, .96, .56], [.5, .5, 1.0, .3], [.62, .5, 1.02, -.3], [.84, .36, .84, .1], [1, .2, .92, .32]] },
  { // the last from under, rising out of the knees
    body: [[0, .6, .06, .4, 0, 0, -.25, -.16, 0, .34, 0], [.2, .48, -.02, .7, -.5, .05, -.5, -.18, 0, .34, 0], [.38, .44, -.08, .82, -.75, .1, -.6, -.18, 0, .34, 0], [.48, .54, .06, .5, -.2, 0, -.35, -.18, 0, .36, 0], [.55, .7, .16, .14, .4, -.06, -.1, -.2, .02, .36, 0], [.66, .78, .18, -.06, .7, -.08, 0, -.16, .06, .36, 0], [.82, .68, .1, .26, .3, 0, -.15, -.12, 0, .36, 0], [1, .62, .06, .4, 0, 0, -.25, -.16, 0, .34, 0]],
    right: [[0, -.17, .9, .3], [.14, -.16, .7, .24], [.36, -.42, .5, -.42], [.47, -.34, .5, 0], [.55, -.16, .98, .66], [.66, 0, 1.55, .42], [.84, -.1, 1.0, .36], [1, -.17, .92, .3]], left: [[0, .2, .92, .32], [.36, .34, .8, .5], [.52, .5, .9, .1], [.64, .44, .8, -.34], [.84, .32, .84, .12], [1, .2, .94, .34]] }];
export function casts(p: number) {
  const t = THROWS[2 - Math.min(2, Math.max(0, thrower.left - (p < .55 ? 1 : 0)))], b = rowAt(t.body, p), h = b[0], near = b[1] * .7 - .06; stand(h, near, b[2], b[3], b[4], b[5], b[6] * .5 - .06, b[7], b[8] * .5 - .06, b[9]); let q = rowAt(t.right, p); handTo(J, true, H.set(q[0], q[1], q[2]), 1, h); q = rowAt(t.left, p); handTo(J, false, H.set(q[0], q[1], q[2]), 1, h); sidelong(-1.6 + .5 * seg(p, .44, .64) * (1 - seg(p, .8, 1)));
}
/** Legs along the wall and the rest of her as it was: it is half a metre thick, and a stride across it ends in the air. The hips come round with the throw. */
function sidelong(w: number) { const ahead = J[OZ]; J[OX] += ahead * Math.sin(w); J[OZ] = ahead * Math.cos(w) - .08; J[OW] = w; J[TY] -= w; }
/** With a knife still to throw she stays down between two throws, `by` of the way, as the next one begins: never still, her weight goes from foot to foot, she looks for the next man and feels for the next knife. */
export function waits(by: number, time: number) {
  if (by <= 0 || thrower.left > 2 || thrower.left < 1) return; const was = J.slice(); J.fill(0); casts(0); const s = Math.sin(time * 5.4), c = Math.cos(time * 5.4), feel = seg(s, -.2, .8);
  const deep = .5 - .5 * Math.cos(time * 10.8); J[OX] += .16 * s * Math.cos(J[OW]); J[OZ] += .03 * c - .16 * s * Math.sin(J[OW]); J[TY] += .4 * c; J[TR] -= .16 * s; J[TP] += .16 * deep; J[HW] += .6 * Math.sin(time * 2.7) - .3 * c; J[HP] -= .12 * deep;
  J[RH] -= .2 * deep; J[LH] -= .2 * deep; J[RK] += .42 * deep; J[LK] += .42 * deep; J[RA] -= .2 * deep; J[LA] -= .2 * deep; J[RX] -= .7 * feel; J[RE] -= .5 * feel; J[LX] -= .4 * c; J[LE] += .4 * s;
  for (let i = 0; i < J.length; i++) J[i] = mix(was[i], J[i], by);
}

/** How big the flame is that is the end of a burning fuse. Particles know it by that. */
export const WICK = .037;
// The goblin. A second between the spark and the bang: reaches back over its shoulder with the light, jumps at what it has done, and holds its ears.
const FUSE: Rows = [[0, .7, 0, .3, 0, 0, 0, -.1, 0, .12, 0], [.1, .7, .02, .06, -.45, -.12, 0, -.1, 0, .14, 0], [.3, .66, .02, .02, -.6, -.14, 0, -.1, 0, .14, 0], [.37, .5, 0, .5, .2, 0, -.2, -.1, 0, .12, 0], [.44, .84, .02, .05, .3, 0, 0, .02, .14, .05, .16], [.52, .5, 0, .6, 0, 0, .1, -.02, 0, .1, 0], [.62, .4, -.04, .85, 0, 0, .35, -.02, 0, .1, 0], [1, .34, -.05, 1.0, 0, 0, .45, -.02, 0, .1, 0]];
export function lights(p: number, time: number) {
  const h = stance(FUSE, p)[0], back = seg(p, .02, .1) * (1 - seg(p, .3, .36)), up = seg(p, .36, .44) * (1 - seg(p, .5, .58)), ears = seg(p, .5, .62), shake = .035 * ears * Math.sin(time * 55); J[TR] += shake; J[OX] = shake * .5; J[HW] = -1.1 * back * (1 - ears);
  arm(true, .5 + 2.1 * up, .7, .3 + .4 * up); arm(false, .5 + 2.1 * up, .7, .3 + .4 * up); handTo(J, true, H.set(-.12, h + .62 + .02 * Math.sin(p * 90), -.24), back, h); joint(CHEST, NONE.identity(), J[OX], h, J[OZ], J[TP], J[TY], J[TR]);
  handTo(J, true, H.set(-.15, .6, .06).applyMatrix4(CHEST), ears, h); joint(CHEST, NONE.identity(), J[OX], h, J[OZ], J[TP], J[TY], J[TR]); handTo(J, false, H.set(.15, .6, .06).applyMatrix4(CHEST), ears, h);
}

// The necromancer. The staff stands on its spot while he walks past it. LONG is from his hand to the foot of it.
const LONG = 1.0;
/** Radians of one swing of the bell to a whole act of ringing: he throws his shoulders from side to side and the bell comes after. */
export const SWINGS = 24;
/** How far it is through standing and going forward, for whoever was posed last. It comes down with his left boot. */
export const cane = { u: 1 };
export function staffWalk(gait: number, amp: number, stride: number) {
  const quick = seg(amp, .3, .55); /* it is down before he has stopped */ amp = seg(amp, .05, .35); const u = ((gait / (2 * Math.PI) + .32) % 1 + 1) % 1, on = u < .6, v = on ? 0 : (u - .6) / .4, e = v * v * (3 - 2 * v), far = .3 + .2 * amp /* so that he does not walk up to his own hand */, z = far + amp * stride * (on ? .3 - u : mix(-.3, .3, e)), lift = on ? 0 : .17 * Math.sin(v * Math.PI) * quick, hz = far + .02 + .35 * (z - far), lean = clamp((hz - z) / LONG, -.6, .6); cane.u = u;
  return { y: LONG * Math.sqrt(1 - lean * lean) + lift, z: hz, pitch: -Math.acos(lean) };
}
const RING: Rows = [[0, .82, 0, .1, 0, 0, .1, -.08, 0, .1, 0], [.12, .68, -.02, .34, 0, 0, .2, -.16, 0, .22, 0], [.2, .77, .02, .04, 0, 0, -.1, -.2, 0, .24, 0], [.5, .74, .02, .14, 0, 0, .05, -.2, 0, .24, 0], [.74, .72, .02, .16, 0, 0, .05, -.2, 0, .24, 0], [.82, .81, .06, -.2, .2, 0, -.45, -.2, 0, .24, 0], [.92, .81, .06, -.16, .2, 0, -.35, -.2, 0, .24, 0], [1, .82, 0, .1, 0, 0, .1, -.08, 0, .1, 0]];
const TILT = new THREE.Matrix4(), TURN = new THREE.Matrix4();
/** He takes the staff off the ground in both hands and throws the head of it from side to side, holds it out over the dead, and sets it down. */
export function rings(p: number) {
  const by = seg(p, .13, .23) * (1 - seg(p, .73, .81)), s = Math.sin(p * SWINGS) * by, up = seg(p, .06, .18) * (1 - seg(p, .9, 1)), call = seg(p, .74, .84) * (1 - seg(p, .9, 1)), r = stance(RING, p), dip = by * s * s;
  stand(r[0] - .07 * dip, r[1], r[2] + .08 * dip, r[3] + .52 * s, r[4] - .34 * s, r[5], r[6], .06 * Math.max(0, -s), r[8], .06 * Math.max(0, s)); J[OX] = .015 * s; J[HW] = -.4 * s;
  const back = .03 + .3 * by + .2 * call, g = { x: -.3 + .16 * by + .24 * s + .08 * call, y: LONG + .24 * up + .14 * call, z: .32 + .12 * up - .14 * Math.max(0, s) + .06 * call };
  // the euler angles of a pole that stands nearly upright flip over there: take the ones that go on from how he carries it
  E.setFromRotationMatrix(TILT.makeRotationZ(-.62 * s).multiply(TURN.makeRotationX(-Math.PI / 2 - back))); const pitch = -Math.PI - E.x, yaw = wrap(E.y + Math.PI), roll = wrap(E.z + Math.PI);
  arm(false, .5 + .5 * up + 1.3 * call, .9 - .55 * call, .35 + .35 * up); H.set(0, 0, 1).transformDirection(TILT); // the way the pole points: the left hand has it a span below the right
  handTo(J, false, H.multiplyScalar(-.24).add(T.set(g.x, g.y, g.z)), seg(p, .06, .15) * (1 - seg(p, .73, .8)), r[0] - .07 * dip); return { ...g, pitch, yaw, roll };
}
