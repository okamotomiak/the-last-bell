// The troll's level swing through everybody in front of him, played from his animated model (sweep-data.ts). It follows from the
// moment in the act alone, so a jump in the replay shows the same.
import { MathUtils } from 'three';
import type { Duel } from './duels.ts';
import { CLUB_HAFT, lay, moment } from './folkPoses.ts';
import { footholds } from './gait.ts';
import { GP, GY, GZ, HP, HW, J, LA, PL, PR, RA, ST, TY } from './people.ts';

const CLIP = 'troll.Club_Sweep', { clamp, lerp: mix, smoothstep: seg } = MathUtils;
/** How far ahead of him the thick end of the club goes through them in the clip, in metres of a person of ordinary size, and how high. */
const FAR = 1.34, HIGH = .9;
/** p: how far the swing has got. legs: 0 while he is walking, 1 when he stands. */
export function clubSweep(p: number, d: Duel, k: number, legs: number) {
  p += .037 * seg(p, .34, .46) * (1 - seg(p, .6, .76)); // what is drawn trails what is asked for by a few ticks, and the club has to be at them when it counts
  const by = seg(p, 0, .1) * (1 - seg(p, .87, 1)), boots = [J[RA], J[LA]];
  J[PR] = CLUB_HAFT[0]; J[PL] = -.13;
  lay(CLIP, p, by, by * legs); const m = moment(CLIP, p); J[RA] = mix(boots[0], m[30], by * legs); J[LA] = mix(boots[1], m[31], by * legs); for (let i = 32; i < 38; i++) footholds.push(m[i] * by * legs);
  CLUB_HAFT[0] = J[PR]; CLUB_HAFT[1] = Math.min(J[PL], -.05); // the other hand is behind the right one, at the foot of the club
  // The clip knows nothing of who stands there. The hands go out or stay in for whoever is further off or nearer, and to take a head they lift the club level with it, before it comes round.
  const there = seg(p, .3, .5) * (1 - seg(p, .64, .9)), head = (d.cleave ?? 0) > 1.4;
  if (d.swing) J[GZ] += clamp(d.gap / k - FAR, -.3, .12) * there;
  const up = (head ? d.cleave! / k + .1 : .8 + (d.height ?? 0) / k) - HIGH; J[GY] += clamp(up, -.3, .5) * there; if (head) J[GP] = mix(J[GP], 0, there);
  J[HP] -= .1 * by; J[HW] = mix(J[HW], clamp(-J[ST] - J[TY], -1.2, 1.2), by); // his eyes stay on them
}
