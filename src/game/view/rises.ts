// The dead get up. The battle turns the body on end in half a second. What is drawn begins as soon as it is called and is on its feet a
// little after the battle has it there: fingers claw at the ground, it pushes itself up on its hands with the head hanging, gets a knee
// under it and sways up, and only then comes round to where it is to go. Drawn on an upright root: all the lying is in the joints.
import * as THREE from 'three';
import { wrap } from '../../sim/math.ts';
import { HIP, SOLE, handTo, legAt, mix, rowAt, seg } from './footPoses.ts';
import { HP, HW, HY, LA, LE, LH, LK, LX, LY, LZ, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';

/** Ticks from the call until it stands, and until it has turned to where it is going. */
export const RISE = 88, TURNED = 112;
const foot = (h: number, ahead: number, z: number) => legAt(z - ahead, h - SOLE), up = (tick: number, h: number, z: number, lean: number, side: number, turn: number, head: number, r: number, l: number, ...hands: number[]) => [tick, h, z, lean, side, turn, head, ...foot(h, z, r), ...foot(h, z, l), ...hands];
// tick, hips up, ahead, trunk forward, to the side, turned, head, right hip, knee, left hip, knee, right hand out, up, ahead, left hand, and how much the hands have hold of the ground
const LAST = [up(76, .62, .06, .95, .16, .15, .85, -.1, .2, -.3, .3, .5, .3, .3, .5, 0), up(88, .78, .02, .42, -.12, -.1, .6, -.08, .14, -.3, .5, .3, .3, .5, .3, 0), up(100, .8, 0, .3, .06, 0, .4, -.06, .1, -.3, .5, .3, .3, .5, .3, 0)];
const PRONE = [
  [0, .12, 0, 1.48, 0, 0, -.1, 1.5, .1, 1.45, .15, -.5, .04, .86, .46, .04, .3, 1], [12, .12, 0, 1.44, .1, .2, -.35, 1.5, .1, 1.4, .25, -.36, .1, .92, .44, .04, .34, 1], [24, .13, 0, 1.36, -.12, -.25, .3, 1.46, .1, 1.3, .35, -.32, .04, .6, .4, .04, .5, 1],
  [38, .2, -.02, .92, .08, .1, .9, 1.3, .3, 1.1, .7, -.3, .04, .5, .32, .04, .46, 1], [52, .43, -.12, 1.2, 0, -.08, .75, -.02, 1.55, -.2, 1.7, -.3, .04, .42, .3, .04, .42, 1], [63, .46, -.02, 1.12, -.14, .1, .8, .1, 1.45, ...foot(.46, -.02, .22), -.28, .04, .46, .3, .2, .4, .7], ...LAST];
const SUPINE = [
  [0, .11, 0, -1.46, 0, 0, .1, -1.5, .12, -1.42, .2, -.5, .04, -.3, .46, .04, .05, 1], [12, .11, 0, -1.4, .12, .2, .3, -1.5, .12, -1.35, .35, -.4, .12, -.2, .5, .04, 0, 1], [24, .11, 0, -.95, -.12, -.2, .8, -1.55, .2, -1.6, .55, -.38, .04, -.5, .36, .04, -.42, 1],
  [38, .12, 0, -.1, -.1, -.25, .95, -1.65, .5, -2.05, 1.35, -.27, .04, -.02, .34, .3, .3, 1], [52, .26, .08, .72, -.2, -.3, .85, ...foot(.3, .08, .3), ...foot(.3, .08, .24), -.34, .04, .3, .36, .1, .5, 1], [63, .42, .1, 1.1, -.1, .05, .8, ...foot(.42, .1, .1), ...foot(.42, .1, .24), -.28, .04, .5, .3, .25, .5, .7], ...LAST];
const H = new THREE.Vector3(), R = new Float32Array(20);
export class Rises {
  private t = 0; private face = false; private by = 0; /** how much the hips are held where the pose has them */ slack = 0;
  /** lay: the quaternion the battle has it lie at when it is called. Gives the way it is drawn to face, where `yaw` is the way the battle has it. */
  at(t: number, lay: ArrayLike<number>, o: number, yaw: number): number {
    const [x, y, z, w] = [lay[o], lay[o + 1], lay[o + 2], lay[o + 3]], down = 2 * (y * z - w * x) < 0, head = Math.atan2(2 * (x * y - w * z), 2 * (y * z + w * x)), from = down ? head : head + Math.PI;
    this.t = t; this.face = down; this.by = 1 - seg(t, RISE - 4, TURNED); this.slack = 1 - seg(t, 74, RISE); return from + wrap(yaw - from) * seg(t, RISE - 18, TURNED);
  }
  apply(J: Float32Array) {
    const { t, by } = this, r = rowAt(this.face ? PRONE : SUPINE, t, R), was = J.slice(0, 48), sway = seg(t, 58, 76), set = (i: number, v: number) => { J[i] = v; };
    set(HY, r[0] - HIP); set(OX, 0); set(OZ, r[1]); set(TP, r[2]); set(TR, r[3] + .03 * Math.sin(t * .5) * (1 - sway)); set(TY, r[4]); set(HP, r[5]); set(HW, .12 * Math.sin(t * .22)); set(RH, r[6]); set(RK, r[7]); set(LH, r[8]); set(LK, r[9]);
    const bent = 1 - seg(t, 44, 66); if (this.face) { set(RA, .9 * (1 - seg(t, 58, 74))); set(LA, .9 * (1 - seg(t, 44, 54))); } else { set(RA, .3 * bent); set(LA, .3 * bent); }
    // off the ground they hang straight down from wherever the shoulders are
    const hang = -r[2] + .1 * Math.sin(t * .2); set(RX, hang); set(LX, hang + .15); set(RY, 0); set(LY, 0); set(RZ, -.1); set(LZ, .12); set(RE, -.25); set(LE, -.2);
    // the fingers open and close on the earth before anything else moves
    const claw = .05 * Math.max(0, Math.sin(t * .55)) * (1 - seg(t, 18, 30)); handTo(J, true, H.set(r[10], r[11], r[12] - claw), r[16], r[0]); handTo(J, false, H.set(r[13], r[14], r[15] - claw * .7), r[16], r[0]);
    if (by < 1) for (let i = 0; i < 48; i++) J[i] = mix(was[i], J[i], by);
  }
}
