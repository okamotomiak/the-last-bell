// The troll's swing of the club through everybody in front of him, the way a batter swings at a ball, played from his animated model (sweep-data.ts).
// The recording is one whole round: the stance, the front foot up and the club back, down and through, over the other shoulder, and round low in front of him
// back to the stance. It follows from the moment in the act and the swing before it alone, so a jump in the replay shows the same.
import { MathUtils } from 'three';
import { ANIM } from '../../sim/tune.ts';
import type { Duel } from './duels.ts';
import { act, alike, CLUB_HAFT, lay, moment } from './folkPoses.ts';
import { footholds } from './gait.ts';
import { GP, GR, GY, GZ, HP, HW, J, LA, PL, PR, RA, ST, TP, TY } from './people.ts';

const CLIP = 'troll.Club_Sweep', { clamp, lerp: mix, smoothstep: seg } = MathUtils;
/** How far ahead of him the thick end of the club goes through them in the clip, in metres of a person of ordinary size, and how high. */
const FAR = 1.05, HIGH = 1.14;
/** How high over his boots it catches a dwarf, in metres, and how much higher than his the middle of a troll is, halved: on level ground that is all there is between them. */
const LOW = .95, DIFFER = .52, /** how far the swing has got as it meets him */ STOP = .585;
/** Moments of the recording, in frames of it: he has the club back and his foot comes down, it points straight ahead, it lies over his shoulder and he has to get it back, it stands upright in front of him, and it is at the stance again. */
const FRAMES = 104, LIFTS = 6, LOADED = 21.5, MEETS = 33, OVER = 51.5, UPRIGHT = 66, ROUND = 96, /** how many a tick, on the way back */ BACK = .6, /** so many ticks that takes */ LONG = (FRAMES - OVER) / BACK;
/** The frame that belongs to so much of the swing. What the battle hits it hits at .55. From the moment he lets go it is as fast as in the film. */
const frame = (p: number) => p < .28 ? mix(LIFTS, LOADED, p / .28) : p < .55 ? mix(LOADED, MEETS, (p - .28) / .27) : mix(MEETS, OVER, (p - .55) / .45);
/** Lays one moment over him, boots and hands too. */
function put(f: number, by: number, legs: number) {
  const u = f / FRAMES, boots = [J[RA], J[LA]], held = [J[PR], J[PL]]; lay(CLIP, u, by, by * legs);
  const m = moment(CLIP, u); J[RA] = mix(boots[0], m[30], by * legs); J[LA] = mix(boots[1], m[31], by * legs); J[PR] = mix(held[0], m[28], by); J[PL] = mix(held[1], m[29], by);
  for (let i = 0; i < 6; i++) footholds[i] = mix(footholds[i] ?? 0, m[32 + i], by * legs);
  CLUB_HAFT[0] = J[PR]; CLUB_HAFT[1] = Math.min(J[PL], -.05); // the other hand is behind the right one, at the foot of the club
}
/** p: how far the swing has got. legs: 0 while he is walking, 1 when he stands. */
export function clubSweep(p: number, d: Duel, k: number, legs: number) {
  p += .042 * seg(p, .34, .46) * (1 - seg(p, .6, .76)); // what is drawn trails what is asked for by a few ticks, and the club has to be at them when it counts
  const whole = p, again = act.swung < LONG, by = again ? 1 : seg(p, 0, .1); J[PR] = CLUB_HAFT[0]; J[PL] = -.13;
  // A dwarf is not swept off his boots: the club stops on him and springs back, or it would come out on his other side. Past .55 the recording knows that it hit.
  if (d.short && d.lands?.result === 'hit' && !d.cleave) p = mix(p, Math.min(p, STOP) - .1 * seg(p, STOP, .8), d.short);
  // Straight after the last swing he has no time to bring it all the way round: from his shoulder he heaves it back over his head, and from low in front of him up at his side.
  if (again) { const from = OVER + act.swung * BACK, to = from < UPRIGHT + 2 ? Math.max(from, UPRIGHT) : Math.max(from, ROUND); put(mix(from, to, seg(p, 0, .17)), 1, legs); }
  put(frame(p), again ? seg(p, .08, .25) : by, legs);
  // The clip knows nothing of who stands there. The hands go out or stay in for whoever is further off or nearer, and to take a head they lift the club level with it, before it comes round.
  const there = seg(p, .3, .5) * (1 - seg(whole, .62, .98)), head = (d.cleave ?? 0) > 1.4;
  if (d.swing) J[GZ] += clamp(d.gap / k - FAR, -.2, .12) * there;
  const up = (head ? d.cleave! / k + .1 : mix(.68 + (d.height ?? 0) / k, LOW / k + ((d.height ?? 0) + DIFFER) * 2 / k, d.short ?? 0)) - HIGH;
  // Most of them are half as tall as he is and his arms do not reach down to them: he bends to it, and the thick end hangs lower than his hands. Further still for a dwarf.
  const over = Math.cos(J[GP]) < 0 ? -1 : 1, /* the same turn of the club can be written in two ways, see alike() */ low = d.swing ? clamp(-up / .6, 0, 1) * there : 0, dwarf = (d.short ?? 0) * low;
  if (d.swing) J[GY] += clamp(up, -.7 - .25 * (d.short ?? 0), .5) * there; if (head) J[GP] = mix(J[GP], Math.PI * Math.round(J[GP] / Math.PI), there); else J[GP] += (.5 * low + .42 * dwarf) * seg(whole, .47, .56) * (1 + .14 * seg(whole, .56, .62)) * over;
  J[TP] += .34 * low + .2 * dwarf;
  eyes(by);
}
/** His eyes stay on them. */
const eyes = (by: number) => { J[HP] -= .1 * by; J[HW] = mix(J[HW], clamp(-J[ST] - J[TY], -1.2, 1.2), by); };
/** After the last swing he brings the club down off his shoulder and round in front of him, whatever he is about by then. walk: 0 standing, 1 walking, when his boots have other things to do. */
function windsDown(walk: number) {
  const t = act.swung; if (t >= LONG + 26) return; const by = 1 - seg(t, LONG, LONG + 26);
  J[PR] = CLUB_HAFT[0]; J[PL] = -.13; put(Math.min(FRAMES, OVER + t * BACK), by, 1 - walk); eyes(by);
}
const NOBODY = { gap: 0, height: 0 } as Duel;
/** What combat.ts leaves over: the way back after a swing, and a swing when whoever it was meant for is no longer there. amp: how much he walks, goal: where he was on his way to a tick ago. */
export function roundHouse(code: number, p: number, d: Duel | undefined, k: number, amp: number, goal: Float32Array) {
  if (code === ANIM.move) windsDown(seg(amp, .05, .35)); else if (code === ANIM.sweep && !d) clubSweep(p, NOBODY, k, 1 - seg(amp, .3, .8));
  if (J[GR] && goal[GR]) alike(J, GP, goal); // or the club would spin once round where one move goes over into the next
}
