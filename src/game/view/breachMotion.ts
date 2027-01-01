// A pull has two possible endings. If the joint holds, lean back into the
// next attempt. If the post comes away, catch the weight on the rear foot.
import { timberGrip } from './timberGrip.ts';
import { clamp } from '../../sim/math.ts';
import { rowAt, seg, stand } from './footPoses.ts';
import { HP, HW, J, LA, LE, LH, LK, LX, LZ, OX, RA, RE, RH, RK, RX, RZ, WL, WR } from './people.ts';

// Match the ankle to the angle of the shin so the foot stays flat.
export function plantFeet() {
  J[RA] = -J[RH] - J[RK];
  J[LA] = -J[LH] - J[LK];
}

// Phase, hip height and depth, spine pitch/yaw/roll, gaze, rear and lead
// foot depth and lift, upper arm, elbow. The tug peaks at the battle's .55.
const HEAVE = [
  [0,   .80,  .00,  .10,  .00,  .00, .08, -.05, 0,    .06, 0,   -.24, -.40],
  [.12, .73, -.07,  .21,  .16, -.04, .08, -.19, .05,  .06, 0,   -.48, -.75],
  [.24, .64, -.13,  .38,  .17, -.04, .04, -.28, 0,    .08, .03, -.82, -.86],
  [.35, .61, -.12,  .42, -.05,  .02, .03, -.28, 0,    .10, 0,  -1.13, -.63],
  [.45, .55, -.09,  .40, -.16,  .06, .03, -.28, 0,    .10, 0,  -1.16, -.79],
  [.55, .64, -.14,  .29,  .03, -.01, .14, -.28, 0,    .10, 0,  -1.26, -.49],
  [.61, .66, -.16,  .26,  .05, -.02, .18, -.28, 0,    .10, 0,  -1.26, -.43],
  [.73, .59, -.10,  .35, -.09,  .04, .13, -.28, 0,    .10, 0,   -.66, -1.46],
  [.85, .70, -.08,  .17, -.10,  .02, .20, -.22, .04,  .10, 0,   -.30, -1.13],
  [1,   .80,  .00,  .10,  .00,  .00, .08, -.05, 0,    .06, 0,   -.24, -.40],
];
export function pryTimber(p: number, oneArm: boolean) {
  J.fill(0);
  const r = rowAt(HEAVE, p), g = timberGrip;
  const on = seg(p, .04, .29) * (1 - seg(p, .77, .98));
  const close = g.radius ? clamp(.43 - g.gap, -.12, .20) * on : 0;
  const low = g.radius ? clamp(.84 - g.height, 0, .44) * on : 0;
  const lost = g.radius ? g.loose * seg(p, .55, .68) : 0;
  const rock = lost * seg(p, .59, .72) * (1 - seg(p, .76, .97)), catchStep = lost * (1 - seg(p, .84, 1));
  const height = r[0] - .035 * on - .44 * low - .086 * catchStep;
  const hip = r[1] - .95 * close - .19 * rock;
  const twist = r[3] + .16 * rock - (oneArm ? .21 * on : 0);
  const backFoot = r[6] - .55 * close - .21 * catchStep;
  const frontFoot = r[8] - .75 * close - .18 * lost * seg(p, .74, .86) * (1 - seg(p, .88, 1));
  stand(height, hip, r[2] + .085 * on + .92 * low - .41 * rock, twist, r[4] - .10 * rock, r[5],
    backFoot, r[7] + .072 * lost * (1 - seg(p, .66, .73)),
    frontFoot, r[9] + .06 * lost * seg(p, .72, .79) * (1 - seg(p, .8, .87)));
  plantFeet();
  J[OX] = .086 * rock + (oneArm ? -.054 * on : 0);
  J[HP] += .28 * rock - .52 * low; J[HW] -= .24 * rock;
  J[RX] = r[10] + .55 * rock; J[LX] = r[10] + .36 * rock;
  J[RE] = r[11] - .65 * rock; J[LE] = r[11] - .51 * rock;
  J[RZ] = -.20 - .36 * rock; J[LZ] = .18 + .62 * rock;
  J[WR] = -.24 * on; J[WL] = -.15 * on;
}
