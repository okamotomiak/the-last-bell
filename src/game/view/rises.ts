// The dead get up. The battle turns the body on end in half a second. What is drawn begins as soon as it is called and is on its feet a
// little after the battle has it there: fingers claw at the ground, it pushes itself up on its hands with the head hanging, gets a knee
// under it and sways up, facing as it lay. It comes round to where it is to go in three stumbling steps, the head and shoulders before the hips, and drags one leg for its first steps. Drawn on an upright root: all the lying is in the joints.
import * as THREE from 'three';
import { clamp, wrap } from '../../sim/math.ts';
import { HZ } from './types.ts';
import { POSE, frameAt, pose, type Recording } from '../recording.ts';
import { own } from './gait.ts';
import { HIP, SOLE, handTo, legAt, mix, rowAt, seg } from './footPoses.ts';
import type { BodyMeta } from './types.ts';
import { HP, HW, HY, LA, LE, LH, LK, LX, LY, LZ, OX, OZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';

/** Ticks from the call until it stands, and until it has turned to where it is going. */
export const RISE = 88, TURNED = 128;
/** Until it no longer limps, and how long a hand or a foot is between two steps as it comes round on the ground. */
export const LIMPS = 420;
/** Until it has left the pose the dead one lay in, and how much by then. Until his skin and his clothes have faded into its own. */
export const WAKES = 44, PALES = 22, stirred = (t: number) => seg(t, 6, WAKES);
/** When the earth stirs as one gets up, after how many ticks, how far from its middle towards the head and to the side, and how much: the fingers, an elbow, a knee, the hands, a foot. */
const STIRS = [[3, .5, .4, .7], [14, .4, -.45, .7], [26, -.2, .4, 1], [38, .3, -.3, 1], [48, -.3, -.2, 1.2], [58, .3, .3, 1], [70, 0, .2, .9]] as const, LAY = new Float32Array(POSE);
export function stirs(r: Recording, b: BodyMeta, tick: number, puff: (p: number[], s: number, key: number, much: number) => void) {
  const t = tick - b.born; if (b.type !== 'zombie' || b.born <= 0 || t < 0 || t > 150 || !pose(r, b.slot, b.born + 2, frameAt(r, b.born + 2), LAY)) return; const [x, , z, qx, qy, qz, qw] = LAY; if (1 - 2 * (qx * qx + qz * qz) >= .5) return;
  const ux = 2 * (qx * qy - qw * qz), uz = 2 * (qy * qz + qw * qx); STIRS.forEach(([at, up, side, much], i) => { if (t >= at) puff([x + ux * up + uz * side, LAY[1] - b.dims[0], z + uz * up - ux * side], (t - at) / HZ, b.born * 7 + b.slot * 13 + i, much); });
}
/** The steps it comes round by: from when to when one foot is off the ground, and how much of the turn it takes. */
const TREADS = [[68, 86, .26], [84, 104, .4], [102, 122, .34]] as const, STEP = 16, comes = (t: number) => TREADS.reduce((n, [a, b, by]) => n + by * seg(t, a, b), 0);
/** Of a hand or a foot that steps `late` ticks after the first: the ticks for which it last took hold and takes hold next, and how far it is from the one to the other. */
function shuffles(t: number, late: number): [number, number, number] { const n = (t - late) / STEP, at = Math.floor(n); return [late + (at - .4) * STEP, late + (at + .6) * STEP, Math.min(1, (n - at) / .4)]; }
const foot = (h: number, ahead: number, z: number) => legAt(z - ahead, h - SOLE), up = (tick: number, h: number, z: number, lean: number, side: number, turn: number, head: number, r: number, l: number, ...hands: number[]) => [tick, h, z, lean, side, turn, head, ...foot(h, z, r), ...foot(h, z, l), ...hands];
// tick, hips up, ahead, trunk forward, to the side, turned, head, right hip, knee, left hip, knee, right hand out, up, ahead, left hand, and how much the hands have hold of the ground
const LAST = [up(76, .62, .06, .95, .16, .15, .85, -.1, .2, -.3, .3, .5, .3, .3, .5, 0), up(88, .78, .02, .42, -.12, -.1, .6, -.08, .14, -.3, .5, .3, .3, .5, .3, 0), up(100, .8, 0, .3, .06, 0, .4, -.06, .1, -.3, .5, .3, .3, .5, .3, 0)];
const PRONE = [
  [0, .12, 0, 1.48, 0, 0, -.1, 1.5, .1, 1.45, .15, -.5, .04, .86, .46, .04, .3, 1], [12, .12, 0, 1.44, .1, .2, -.35, 1.5, .1, 1.4, .25, -.36, .1, .92, .44, .04, .34, 1], [24, .13, 0, 1.36, -.12, -.25, .3, 1.46, .1, 1.3, .35, -.32, .04, .6, .4, .04, .5, 1],
  [38, .2, -.02, .92, .08, .1, .9, 1.3, .3, 1.1, .7, -.3, .04, .5, .32, .04, .46, 1], [52, .43, -.12, 1.2, 0, -.08, .75, -.02, 1.55, -.2, 1.7, -.3, .04, .42, .3, .04, .42, 1], [63, .46, -.02, 1.12, -.14, .1, .8, .1, 1.45, ...foot(.46, -.02, .22), -.28, .04, .46, .3, .2, .4, .7], ...LAST];
const SUPINE = [
  [0, .11, 0, -1.46, 0, 0, .1, -1.5, .12, -1.42, .2, -.5, .04, -.3, .46, .04, .05, 1], [12, .11, 0, -1.4, .12, .2, .3, -1.5, .12, -1.35, .35, -.4, .12, -.2, .5, .04, 0, 1], [24, .11, 0, -.95, -.12, -.2, .8, -1.55, .2, -1.6, .4, -.4, .04, -.46, .36, .04, -.42, 1],
  // It sits up over one hip, draws first the one foot in and then the other, and only then goes forward over them, a hand on the ground and one on its thigh.
  up(37, .12, 0, -.22, -.2, -.3, .8, .71, .6, -.4, .04, -.3, .34, .04, -.2, 1), up(48, .13, .02, .3, -.26, -.25, .7, .64, .37, -.38, .04, -.08, .34, .06, .14, 1), up(58, .2, .1, .88, -.2, -.1, .7, .46, .32, -.33, .04, .3, .3, .12, .42, 1),
  up(67, .36, .18, 1.12, -.1, .05, .8, .4, .3, -.27, .04, .52, .19, .38, .52, 1), up(77, .56, .2, .98, .06, .12, .8, .24, .3, -.26, .12, .52, .16, .5, .5, .8), up(88, .75, .12, .5, -.08, -.05, .6, .08, .2, -.3, .5, .3, .2, .6, .4, 0), LAST[2]];
const H = new THREE.Vector3(), WAS = new THREE.Vector3(), HAS = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), R = new Float32Array(20), Q = new Float32Array(20);
export class Rises {
  private t = 0; private turn = 0; private face = false; private by = 0; /** how much the hips are held where the pose has them */ slack = 0; loose = 0;
  /** lay: the quaternion the battle has it lie at when it is called. Gives the way it is drawn to face, where `yaw` is the way the battle has it. */
  at(t: number, lay: ArrayLike<number>, o: number, yaw: number): number {
    const [x, y, z, w] = [lay[o], lay[o + 1], lay[o + 2], lay[o + 3]], down = 2 * (y * z - w * x) < 0, head = Math.atan2(2 * (x * y - w * z), 2 * (y * z + w * x)), from = down ? head : head + Math.PI;
    this.t = t; this.face = down; this.by = 1 - seg(t, RISE - 4, TURNED); this.slack = 1 - seg(t, 74, RISE); this.loose = seg(t, RISE, TURNED); this.turn = wrap(yaw - from); return from + this.turn * comes(t);
  }
  /** Where the hand in columns o to o + 2 has the ground at that tick, seen from how far it has turned by now. */
  private holds(tick: number, o: number, out: THREE.Vector3) { const r = rowAt(this.face ? PRONE : SUPINE, Math.max(0, tick), Q); return out.set(r[o], r[o + 1], r[o + 2]).applyAxisAngle(UP, (comes(tick) - comes(this.t)) * this.turn); }
  /** Its first steps: bent, no spring in them, one leg dragged after with the foot along the ground and the body going down over it. */
  strides() {
    const by = seg(this.t, RISE, TURNED) * (1 - seg(this.t, LIMPS - 80, LIMPS)), side = own.bad ? -1 : 1;
    own.warp = mix(own.warp, own.bad ? .62 : -.62, by); own.drag = mix(own.drag, 1.15, by); own.stiff = mix(own.stiff, .14, by); own.flat = mix(own.flat, 1, by); own.drop = mix(own.drop, .19, by); own.dip += .05 * by; own.pitch = mix(own.pitch, .5, by); own.nod = mix(own.nod, -.1, by); own.roll = mix(own.roll, side * .2, by);
  }
  apply(J: Float32Array) {
    const { t, by } = this, r = rowAt(this.face ? PRONE : SUPINE, t, R), was = J.slice(0, 48), sway = seg(t, 58, 76), set = (i: number, v: number) => { J[i] = v; };
    set(HY, r[0] - HIP); set(OX, 0); set(OZ, r[1]); set(TP, r[2]); set(TR, r[3] + .03 * Math.sin(t * .5) * (1 - sway)); const ahead = (by: number, most: number) => clamp((comes(t + by) - comes(t)) * this.turn, -most, most); set(TY, r[4] + ahead(9, .5)); set(HP, r[5]); set(HW, .12 * Math.sin(t * .22) + ahead(16, .8)); set(RH, r[6]); set(RK, r[7]); set(LH, r[8]); set(LK, r[9]);
    const bent = 1 - seg(t, 44, 66); if (this.face) { set(RA, .9 * (1 - seg(t, 58, 74))); set(LA, .9 * (1 - seg(t, 44, 54))); } else { set(RA, .3 * bent); set(LA, .3 * bent); }
    // off the ground they hang straight down from wherever the shoulders are
    const hang = -r[2] + .1 * Math.sin(t * .2); set(RX, hang); set(LX, hang + .15); set(RY, 0); set(LY, 0); set(RZ, -.1); set(LZ, .12); set(RE, -.25); set(LE, -.2);
    // the fingers open and close on the earth before anything else moves
    const claw = .05 * Math.max(0, Math.sin(t * .55)) * (1 - seg(t, 18, 30)); for (const right of [true, false]) {
      const o = right ? 10 : 13, [last, next, u] = shuffles(t, right ? 0 : STEP / 2), had = this.holds(last, o, WAS), has = this.holds(next, o, HAS), off = .13 * Math.sin(u * Math.PI) * Math.min(1, had.distanceTo(has) * 6);
      H.lerpVectors(had, has, seg(u, 0, 1)); H.y += off; H.z -= claw * (right ? 1 : .7); handTo(J, right, H, r[16], r[0]);
      const lift = Math.min(1, Math.abs(this.turn)) * TREADS.reduce((n, [a, b], i) => n + (right === (i !== 1) ? Math.sin(Math.PI * seg(t, a, b)) : 0), 0); J[right ? RH : LH] -= .45 * lift; J[right ? RK : LK] += .8 * lift;
    }
    if (by < 1) for (let i = 0; i < 48; i++) J[i] = mix(was[i], J[i], by);
    // the right leg does not bend yet: it is swung round stiff and dragged after, and the body goes down on that side
    const limp = seg(t, RISE, TURNED) * (1 - seg(t, LIMPS - 40, LIMPS)), bad = clamp(.5 + J[RH] * 1.6, 0, 1); if (limp) { J[RK] = mix(J[RK], .08, limp); J[RH] = mix(J[RH], Math.max(J[RH] * .6, -.12) + .12, limp); J[RA] = mix(J[RA], .35, limp); J[HY] -= .07 * bad * limp; J[TR] += (.3 * bad - .1) * limp; J[TP] += .14 * bad * limp; }
  }
}
