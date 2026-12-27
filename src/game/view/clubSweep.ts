// The troll's level swing through everybody in front of him, played from his animated model (sweep-data.ts). It follows from the
// moment in the act alone, so a jump in the replay shows the same.
import { MathUtils } from 'three';
import type { Duel } from './duels.ts';
import { CLUB_HAFT, lay, moment } from './folkPoses.ts';
import { footholds } from './gait.ts';
import { GP, GY, GZ, HP, HW, J, LA, PL, PR, RA, ST, TP, TY } from './people.ts';

const CLIP = 'troll.Club_Sweep', { clamp, lerp: mix, smoothstep: seg } = MathUtils;
/** How far ahead of him the thick end of the club goes through them in the clip, in metres of a person of ordinary size, and how high. */
const FAR = 1.34, HIGH = .9;
/** How high over his boots it catches a dwarf, in metres, and how much higher than his the middle of a troll is, halved: on level ground that is all there is between them. */
const LOW = .95, DIFFER = .52, /** how far the swing has got as it meets him */ STOP = .585;
/** p: how far the swing has got. legs: 0 while he is walking, 1 when he stands. */
export function clubSweep(p: number, d: Duel, k: number, legs: number) {
  p += .037 * seg(p, .34, .46) * (1 - seg(p, .6, .76)); // what is drawn trails what is asked for by a few ticks, and the club has to be at them when it counts
  const whole = p, by = seg(p, 0, .1) * (1 - seg(p, .87, 1)), boots = [J[RA], J[LA]];
  J[PR] = CLUB_HAFT[0]; J[PL] = -.13;
  // A dwarf is not swept off his boots: the club stops on him and springs back, or it would come out on his other side. Past .55 the recording knows that it hit.
  if (d.short && d.lands?.result === 'hit' && !d.cleave) p = mix(p, Math.min(p, STOP) - .1 * seg(p, STOP, .8), d.short);
  lay(CLIP, p, by, by * legs); const m = moment(CLIP, p); J[RA] = mix(boots[0], m[30], by * legs); J[LA] = mix(boots[1], m[31], by * legs); for (let i = 32; i < 38; i++) footholds.push(m[i] * by * legs);
  CLUB_HAFT[0] = J[PR]; CLUB_HAFT[1] = Math.min(J[PL], -.05); // the other hand is behind the right one, at the foot of the club
  // The clip knows nothing of who stands there. The hands go out or stay in for whoever is further off or nearer, and to take a head they lift the club level with it, before it comes round.
  const there = seg(p, .3, .5) * (1 - seg(whole, .64, .9)), head = (d.cleave ?? 0) > 1.4;
  if (d.swing) J[GZ] += clamp(d.gap / k - FAR, -.3, .12) * there;
  const up = (head ? d.cleave! / k + .1 : mix(.8 + (d.height ?? 0) / k, LOW / k + ((d.height ?? 0) + DIFFER) * 2 / k, d.short ?? 0)) - HIGH; J[GY] += clamp(up, -.3 - .25 * (d.short ?? 0), .5) * there; if (head) J[GP] = mix(J[GP], 0, there); else if (d.short) { const low = d.short * there; J[GP] += .42 * low; J[TP] += .16 * low; } // his arms do not reach down to a dwarf's belt: he bends to him, and the thick end hangs lower than his hands
  J[HP] -= .1 * by; J[HW] = mix(J[HW], clamp(-J[ST] - J[TY], -1.2, 1.2), by); // his eyes stay on them
}
