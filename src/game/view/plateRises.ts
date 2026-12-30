// A man in plate gets up. The battle turns him on end in half a second, like a plank. What is drawn starts with that and takes twice as long: he sits up
// over one hip, rolls forward on to a hand and a knee, sets the other boot, and pushes himself up from that thigh with his trunk still bent, a knight with
// the point of his long sword on the ground as well. Drawn on an upright root: all the lying is in the joints. Only what has happened already counts, so it is the same in a battle that is still going on.
import * as THREE from 'three';
import { wrap } from '../../sim/math.ts';
import { isKnight } from '../../sim/model.ts';
import { ANIM } from '../../sim/tune.ts';
import { POSE, frameAt, pose, type Recording } from '../recording.ts';
import { HIP, SOLE, handTo, legAt, mix, rowAt, seg } from './footPoses.ts';
import { GE, GL, GO, GP, GR, GS, GW, GX, GY, GZ, HP, HW, HY, LA, LE, LH, LK, LX, LY, LZ, OW, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';

/** Who gets up like this. */
export const HEAVY = new Set(['knight', 'blackKnight', 'captain']);
/** Ticks until he stands, and until he has nothing left of it. */
const STANDS = 56, OVER = 74, BLADE = 1.17;
/** So far from upright, as the height of a man's axis, he still lies, and so far he stands. */
const LIES = .06, UP = .95;
/** The steps he comes round by if he does not lie the way he is to face: from when to when, and how much of the turn. */
const TREADS = [[42, 54, .34], [52, 64, .36], [62, 73, .3]] as const, comes = (t: number) => TREADS.reduce((n, [a, b, by]) => n + by * seg(t, a, b), 0);
const foot = (h: number, ahead: number, z: number) => legAt(z - ahead, h - SOLE);
// tick, hips up, ahead, trunk forward, to the side, turned, head, right hip, knee, left hip, knee, right hand out, up, ahead, left hand, how much the right and the left hand have hold of something, and how high the hilt of a long sword is
const END = [
  [35, .47, .04, .72, -.04, -.06, .1, .04, 1.62, ...foot(.47, .04, .42), -.28, .08, .5, .17, .54, .36, .8, 1, .5], // on the right knee, a hand on the other
  [44, .56, .12, .66, 0, 0, .05, .06, 1.2, ...foot(.56, .12, .36), -.28, .3, .5, .17, .6, .36, .2, 1, .78],
  [STANDS, .775, .03, .34, .02, 0, 0, ...foot(.775, .03, -.08), ...foot(.775, .03, .16), -.3, .7, .3, .16, .7, .28, 0, .4, 1.06],
  [OVER, .82, 0, .12, 0, 0, 0, ...foot(.82, 0, -.04), ...foot(.82, 0, .08), -.3, .8, .2, .2, .8, .2, 0, 0, 1.15]] as const;
const SUPINE = [
  [0, .12, 0, -1.5, .1, 0, -.2, -2.1, 1.05, -1.52, .12, -.48, .05, -.04, .48, .05, -.06, .6, .6, .07],
  [7, .12, 0, -1.2, .02, -.1, .5, -1.9, 1.1, -1.55, .3, -.46, .05, -.02, .48, .05, -.12, 1, 1, .07],
  [16, .12, 0, -.3, -.14, -.2, .55, -1.3, .5, -1.75, .95, -.42, .06, .02, .38, .05, -.24, 1, 1, .08],
  [25, .2, .04, .7, -.2, -.2, .3, -.5, 1.7, ...foot(.24, .04, .44), -.32, .06, .42, .2, .36, .36, 1, 1, .1], ...END];
const PRONE = [
  [0, .12, 0, 1.48, 0, 0, -.1, 1.45, .12, 1.4, .3, -.42, .05, .8, .42, .05, .72, .6, .6, .07],
  [8, .13, 0, 1.4, 0, 0, -.5, 1.45, .12, 1.4, .2, -.3, .05, .5, .3, .05, .5, 1, 1, .07],
  [17, .3, -.04, .98, 0, 0, -.3, 1.0, .5, .9, .7, -.27, .05, .44, .27, .05, .44, 1, 1, .08], // up on both straight arms
  [26, .45, -.06, 1.05, -.05, -.05, .1, .02, 1.6, -.9, 1.7, -.27, .06, .46, .22, .2, .42, 1, 1, .1], ...END];
/** How many ticks it takes him to go over to something else he has to do at once. */
const HANDS_OVER = 20;
const QY = new THREE.Quaternion(), QP = new THREE.Quaternion(), ARMS = [RX, RY, RZ, RE, LX, LY, LZ, LE], LAY = new Float32Array(POSE), NOW = new Float32Array(POSE), H = new THREE.Vector3(), R = new Float32Array(24);
const stands = (a: ArrayLike<number>) => 1 - 2 * (a[3] * a[3] + a[5] * a[5]);

export class PlateRise {
  /** How much of him is still getting up, how much his hips are held where the pose has them, and how far he already eases into what he does next. */
  by = 0; slack = 0; loose = 0; readonly late = true;
  /** How he lay on the ground, over and above flat on his back or his face: he rolls out of it in the first moments. */
  readonly rolled = new THREE.Quaternion();
  private t = 0; private face = false; private turn = 0; private sword = false;
  /** Looks whether he is getting up at that tick, and from what. Gives the way he is drawn to face, or nothing. `yaw`*/
  at(r: Recording, slot: number, type: string, tick: number, a: ArrayLike<number>): number | undefined {
    this.by = 0; const code = Math.floor(a[8] + 1e-3), now = stands(a); if (code === ANIM.down || code === ANIM.crawl || now < LIES) return;
    let t = 0, high = now, busy = code === ANIM.move ? -1 : 0;
    for (let u = tick - 1; ; u--) {
      if (++t > OVER || u < 0 || !pose(r, slot, u, frameAt(r, u), NOW)) return;
      const c = Math.floor(NOW[8] + 1e-3), up = stands(NOW); if (c === ANIM.down || c === ANIM.crawl) return; // whoever crawled under something has his own way up: crawling.ts
      if (busy >= 0 && c !== ANIM.move) busy = t; // since when he has something else to do
      if (up < LIES) break; high = Math.max(high, up);
    }
    if (high > UP && now < UP - .05) return; // he is going down once more
    LAY.set(NOW);
    const [x, y, z, w] = [LAY[3], LAY[4], LAY[5], LAY[6]], down = 2 * (y * z - w * x) < 0, head = Math.atan2(2 * (x * y - w * z), 2 * (y * z + w * x)), from = down ? head : head + Math.PI;
    const yaw = Math.atan2(2 * (a[3] * a[5] + a[6] * a[4]), 1 - 2 * (a[3] * a[3] + a[4] * a[4]));
    this.t = t; this.face = down; this.sword = isKnight(type); this.by = (1 - seg(t, STANDS - 4, OVER)) * (busy < 0 ? 1 : 1 - seg(busy, 0, HANDS_OVER)); this.slack = 1 - seg(t, 42, STANDS); this.loose = Math.max(seg(t, STANDS - 8, OVER), .8 * seg(busy, 0, 8));
    this.rolled.set(x, y, z, w).multiply(QY.setFromAxisAngle(H.set(0, 1, 0), from).multiply(QP.setFromAxisAngle(H.set(1, 0, 0), down ? Math.PI / 2 : -Math.PI / 2)).invert()).slerp(QP.identity(), seg(t, 0, 16));
    this.turn = wrap(yaw - from) * seg(now, .3, .9); return from + this.turn * mix(1, comes(t), this.by);
  }
  apply(J: Float32Array, was: ArrayLike<number> = J) {
    const { t, by } = this; if (by <= 0) return; const r = rowAt(this.face ? PRONE : SUPINE, t, R), set = (i: number, v: number) => { J[i] += (v - J[i]) * by; };
    set(HY, r[0] - HIP); set(OX, 0); set(OZ, r[1]); set(OW, 0); set(TP, r[2]); set(TR, r[3]); set(TY, r[4]); set(HP, r[5]); set(HW, .1 * Math.sin(t * .2)); set(RH, r[6]); set(RK, r[7]); set(LH, r[8]); set(LK, r[9]);
    const toes = seg(t, 18, 28) * (1 - seg(t, 44, STANDS)); set(RA, this.face && t < 26 ? .9 : .75 * toes); set(LA, this.face && t < 24 ? .9 * (1 - seg(t, 16, 24)) : -(r[2] < 0 ? 0 : 0) - (r[8] + r[9]) * seg(t, 22, 32));
    // the boots step round with him
    for (const [i, [a, b]] of TREADS.entries()) { const lift = Math.min(1, Math.abs(this.turn)) * by * Math.sin(Math.PI * seg(t, a, b)); J[i === 1 ? LH : RH] -= .4 * lift; J[i === 1 ? LK : RK] += .75 * lift; }
    const hang = -r[2]; for (const [X, YY, Z, E, o] of [[RX, RY, RZ, RE, -.14], [LX, LY, LZ, LE, .14]] as const) { set(X, hang); set(YY, 0); set(Z, o); set(E, -.35); }
    if (this.sword) { // the right hand never lets go of it: it lies ahead of him on the ground, and then the point stays there while the hilt comes up
      const high = r[18], pitch = Math.asin(Math.min(1, high / BLADE)), out = mix(r[10], 0, seg(high, .5, 1.1)), ahead = high < .3 ? r[12] : mix(.44, .34, seg(high, .4, 1.1));
      set(GX, out); set(GY, high); set(GZ, ahead); set(GP, pitch); set(GW, -.25 * (1 - seg(high, .3, .9))); set(GO, 0); set(GS, 0); set(GE, 0); set(GR, 1); set(GL, seg(t, 46, STANDS));
    } else { set(GR, 0); set(GL, 0); handTo(J, true, H.set(r[10], r[11], r[12]), r[16] * by, r[0]); }
    handTo(J, false, H.set(r[13], r[14], r[15]), r[17] * by * (this.sword ? 1 - seg(t, 44, STANDS) : 1), r[0]);
    const on = .15 + .85 * seg(t, 0, 12); if (on < 1) for (const i of ARMS) J[i] = was[i] + (J[i] - was[i]) * on; // the arms come from where they lay
  }
}
