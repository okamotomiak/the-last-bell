// A knight takes the head off an axeman: how the two of them move from 16 ticks before the cut until he stands on guard again. Written by hand as key poses, and turned
// into the row that people.ts can put on a whole body (Gait.act) together with where the weapon is. Everything here follows from the tick and from how the two stand.
import * as T from 'three';
import { MOAT } from '../../sim/model.ts';
import { ANIM } from '../../sim/tune.ts';
import { frameAt, indexOf, pose, POSE, since, terrainAt, type Index, type Recording } from '../recording.ts';
import { floorUnder } from './creatureLimbs.ts';
import { BEATS, fateAt, knocks, LAIDS, lyingAt, LYING, masonry, tossed, type Fate } from './gore.ts';
import { HAFT } from './people.ts';
import { acts, arm, armOf, axes, BALL, BEAT, bones, boot, CUTS, curve, EDGE, FA, FROM, ground, handOf, HOLD, jointsOf, LAST, LEANS, MEET, mixed, mixes, of, off, OTHER, pointing, Qs, ROOM, ROW, shock, SHIN, soft, stand, step, trunk, turned, turnOf, UA, upright, written, ANKLE, type Blow, type Boot, type Death, type Loose, type Man, type Pair, type Posed, type Walk } from './posing.ts';
import { dropper, faller, HIPS_FIRST, SITS, WHIPS, JOINTS, SLAPS, type Dropping, type Falling } from './ragdoll.ts';
import { FOOTMAN } from './shieldman.ts';
import { bleeder } from './shorn.ts';
import { BEARER } from './bearer.ts';
export { BEAT, FROM, HOLD, jointsOf, LAST, LEANS, MEET, ROW, TO, type Man, type Pair, type Posed, type Walk } from './posing.ts';

const { degToRad: rad, smoothstep, clamp, lerp } = T.MathUtils, V = () => new T.Vector3(), Q = () => new T.Quaternion(), M = () => new T.Matrix4(), X = new T.Vector3(1, 0, 0), UP = new T.Vector3(0, 1, 0);
/** By when the blade is through and swings freely again. */
const FREED = 6;
/** How long a dead hand still has the axe. */
const HOLDS = 3;

// Both are seen from where they stand with the other one straight ahead: x to their own left, y up, z towards him. Turns are in degrees: round to the left, bent forward, leaning to the right.
/** The knight's hips: where, and how turned. They go first, from the rear foot, and stop first. */
const HIPS = curve([// tick, x y z, turn bend lean
  [-16, -.03, .765, -.04, -36, 4, 0], [-14.2, -.045, .742, -.055, -35, 6, 1], [-11, -.04, .724, -.02, -24, 8, 1], [-9, -.03, .714, .028, -16, 10, 0], [-7.2, -.037, .708, .028, -22, 9, 1], [-5.4, -.05, .696, .004, -31, 7, 4], [-4.2, -.045, .698, .012, -29, 6, 3], [-2.6, -.008, .716, .085, -5, 8, -2], [-1.2, .027, .729, .158, 19, 9, -4], [0, .05, .735, .21, 35, 9, -5], [2, .065, .722, .24, 43, 10, -5], [4, .082, .714, .275, 57, 9, -5], [7, .108, .695, .30, 78, 9, -4],
  [10, .13, .678, .30, 91, 10, -2], [14, .15, .655, .28, 101, 12, 0], [18, .15, .632, .24, 105, 13, 1], [22, .125, .64, .185, 101, 12, 2], [27, .09, .668, .125, 90, 10, 1], [32, .07, .694, .09, 77, 7, 1], [38, .05, .714, .065, 59, 6, 1], [45, .035, .735, .045, 36, 6, 1], [52, .03, .735, .03, 12, 7, 2], [60, -.01, .755, .015, -12, 5, 1], [70, -.03, .785, 0, -26, 3, 0], [84, -.02, .79, 0, -30, 2, 0]]);
/** His chest: wound up while the hips already turn, past them by the end of the cut and pulled on by the sword. */
const CHEST = curve([// tick, turn bend lean
  [-16, -50, 3, 2], [-14.2, -47, 3, 3], [-12.6, -34, 5, 1], [-11, -26, 6, 1], [-9.5, -19, 10, -1], [-8, -18, 12, -1], [-6.4, -26, 9, 3], [-5.2, -34, 6, 5], [-4.2, -33, 5, 5], [-2.8, -20.5, 8, 0], [-1.4, -5.5, 9, -3], [0, 13, 9, -4], [1, 17, 10, -4], [2.2, 23, 10, -5], [4, 42, 9, -6], [7, 67, 8, -7], [10, 85, 8, -7], [14, 106, 11, -6], [18, 121, 15, -4], [21, 125, 18, -2], [25, 119, 17, -1], [30, 104, 13, 0], [36, 84, 9, 1], [42, 63, 8, 1], [48, 42, 10, 1], [54, 20, 13, 1], [60, 0, 12, 1], [66, -16, 8, 1], [73, -27, 5, 1], [84, -30, 4, 1]]);
/** His right hand, seen from his trunk, and how high he carries his elbows. */
const GRIP = curve([// tick, x y z, elbows
  [-16, -.13, .50, .29, .5], [-14.2, -.135, .52, .30, .6], [-11, -.09, .53, .38, .5], [-9, -.08, .58, .375, .45], [-7.4, -.09, .61, .365, .5], [-5.4, -.125, .595, .34, .7], [-4.2, -.13, .585, .35, .85], [-2, -.09, .58, .40, .8], [0, -.055, .575, .43, .8], [3, -.03, .585, .46, .6], [6, -.02, .59, .50, .45], [10, -.02, .54, .50, .25], [14, -.01, .46, .49, .12], [18, -.01, .37, .485, .1], [22, -.01, .32, .46, .1], [27, -.012, .305, .445, .1], [33, -.018, .33, .445, .1], [40, -.03, .335, .43, .1], [47, -.042, .30, .405, .1], [54, -.055, .225, .37, .1], [62, -.075, .13, .34, .1], [74, -.09, .07, .32, .1], [84, -.09, .07, .32, .1]]);
/** The sword: which way it points, round to the left, and how far up. It meets the axe at BEAT, steep, or it would go through the head of the one behind that, leans on it and shoves it off, goes back over him as far as there is time for, bites at 0, where both are what the neck asks for, all but sticks there for a tick, breaks through and goes on round, a little up over the shoulder it came in by and then down past his far side, slower and slower, no further than his arms take it. It never quite stops there: its point still sinks as it turns back. Then its own weight takes its point down and he brings it back low, clear of the one who lies there, and lets it sink on his own side. */
const BLADE = curve([[-16, -104, 48], [-14, -80, 52], [-12.4, -36, 53], [-11, -16, 44], [-10, -13, 47], [-9, -12, 54], [-7.8, -18, 64], [-6.4, -37, 60], [-5.2, -56, 46], [-4.2, -63, 32], [-3, -57, 17], [-2, -42, 7], [-1, -24, 2], [0, 0, 0], [1, 2.5, 0], [2, 8, 1], [3, 20, 4], [4, 35.5, 7], [6, 66, 8], [8.5, 95, 6], [11, 114, 0], [14, 134, -8], [17, 149, -16], [20, 157, -26], [23, 157, -36], [26, 149, -43], [29, 136, -43], [32, 122, -37], [35, 109, -28], [38, 97, -18], [41, 85, -9], [45, 68, -5], [49, 50, -5], [53, 32, -8], [57, 14, -10], [61, -4, -15], [65, -20, -23], [69, -32, -31], [74, -42, -36], [80, -49, -36], [88, -53, -37], [97, -56, -49], [102, -56, -48], [108, -54, -33], [116, -53, -36]]);
/** What he looks at: the neck, then the body going down and lying there (0 to 1), his sword, and then whoever is next. */
const EYES = curve([[-16, 0, 0, 0], [3, 0, 0, 0], [9, 1, 0, 0], [18, 1, 0, 0], [38, 1, 0, 0], [49, .8, 0, .2], [60, .1, 0, .9], [68, 0, 0, 1], [80, 0, 0, 1], [92, .9, 0, .1], [106, .9, 0, .1], [120, 0, 0, 1], [LAST, 0, 0, 1]]);
/** The axeman's hips and chest. He has his weight on the axe. The parry throws his chest and his head back, out of the way of the haft as that goes past them. As the axe is torn away it takes his shoulder and then his chest round after it, over the rear foot, and the knee under him gives: he is still on his way as the blade comes, and his neck is open. */
const SHRINK = curve([// tick, x y z, turn bend lean, chest turn bend lean
  [-16, 0, .75, 0, 0, 5, 0, 0, 10, 0], [-12, 0, .745, .012, 0, 6, 0, 0, 12, 0], [-11, 0, .742, .01, 0, 6, 0, 0, 12, 0], [-9, -.012, .737, -.05, -2, 5, 2, -5, 0, 3], [-7.5, -.025, .737, -.125, -5, 0, 4, -12, -13, 6], [-6, -.036, .737, -.175, -8, -4, 5, -19, -18, 8], [-4, -.045, .73, -.208, -11, -6, 6, -27, -16, 10], [-2, -.05, .717, -.22, -14, -7, 6, -33, -14, 10], [0, -.052, .70, -.225, -17, -8, 6, -38, -16, 9]]);
/** His head: turned to the sword, chin up, then away from it with the chin pulled in. */
const FACE = curve([[-16, 0, 6, 0], [-13, 8, 5, 0], [-11, 16, 2, 0], [-8, 12, -16, 2], [-5.5, -8, -24, 8], [-3.6, -10, -16, 14], [-1.8, -6, -6, 18], [-.7, -5, -4, 19], [0, -5, -11, 28]] /* and the edge takes it along */);
/** His right hand from his trunk, his left one once that is off the axe, thrown up from it and then held out before his chest, under the way of the blade, and how much it is. The axe itself is held up against the sword and then goes out to his right, as KNOCKED has it, shoulder and arm with it until that is nearly straight. */
const ARMS = curve([[-16, -.05, .12, .21, .08, .28, .34, 0], [-12, -.03, .25, .28, .08, .38, .37, 0], [-11, -.02, .29, .29, .10, .41, .36, 0], [-9, -0.050, 0.315, 0.255, .09, .42, .31, .1], [-7.5, -0.140, 0.335, 0.255, .125, .42, .26, .4], [-6, -0.212, 0.335, 0.233, .18, .42, .23, .75], [-4, -0.310, 0.315, 0.140, .255, .39, .19, 1], [-2, -.462, .285, .04, .305, .31, .14, 1], [0, -.575, .255, -.03, .33, .21, .10, 1]]);
/** The same for one who is down on his haunches already: he gets no higher, sinks back from it behind his arm, and looks up only once. */
const COWER = { hips: curve([[-16, 0, .50, 0, 0, 18, 0, 0, 34, 0], [-11, 0, .49, -.02, 0, 17, 0, -2, 31, 1], [-8, 0, .482, -.04, -1, 13, 1, -4, 27, 2], [-5, -.02, .478, -.08, -4, 9, 3, -11, 20, 6], [-2.5, -.04, .465, -.115, -7, 6, 4, -19, 15, 9], [0, -.055, .445, -.15, -10, 3, 5, -27, 12, 10]]),
  face: curve([[-16, 0, 26, 0], [-11, 10, 6, 0], [-8, 10, 2, 2], [-5.2, -4, -8, 8], [-2.6, -6, 6, 14], [0, -8, 18, 18]]),
  arms: curve([[-16, -.16, .30, .26, .16, .52, .34, 1], [-11, -.10, .38, .26, .19, .44, .30, 1], [-9, -0.120, 0.385, 0.220, .20, .43, .30, 1], [-7.5, -0.183, 0.385, 0.220, .22, .42, .29, 1], [-6, -0.245, 0.380, 0.210, .23, .41, .28, 1], [-4, -0.318, 0.360, 0.130, .24, .37, .25, 1], [-2, -.45, .33, .055, .28, .30, .19, 1], [0, -.60, .29, -.01, .32, .22, .12, 1]]) };
/** Which way the axe points as he holds it up against the sword, if that comes nowhere near it, and where it ends up as his hand opens: behind him on his right, away from the one with the sword. */
const GUARD = pointing(10, 62), OUT = pointing(-124, 6), KNOCKED = [pointing(-148, -9), pointing(-138, -12)];
/** How far the axe has gone round, in degrees: it is top-heavy, so it starts slowly, gathers speed at the end of his arm and slows down as the arm gives. */
const FELL = curve([[-9, 0], [-8, 3], [-7, 11.2], [-6, 24.4], [-5, 41], [-4, 58.8], [-3, 77.2], [-2, 95.9], [-1, 114.8], [0, 134], [1, 146.4], [2, 152.2], [3, 155]]);
/** How the axe is turned at a tick, up to HOLDS after the cut. Off the sword it goes over to his right and down there, away from both of them, and hangs low and out of the way as the blade comes. One who crouches keeps it higher, or it would be in the ground. */
function topples(q: T.Quaternion, t: number, low = 0) {
  const over = Q().setFromUnitVectors(V().set(0, 0, 1).applyQuaternion(q), OUT).multiply(q), down = Q().setFromUnitVectors(OUT, KNOCKED[0].clone().lerp(KNOCKED[1], low).normalize()).multiply(over), whole = q.angleTo(over);
  // It makes for the one and, on its way there, more and more for the other. Where that is not so far it goes slower, and is still on its way as the blade comes.
  const goes = (q: T.Quaternion, most: number) => { let gone = 0, by = 1; while (by > 1e-4) { by = Math.min(.05, most - gone, q.angleTo(down)); q.rotateTowards(Q().copy(over).slerp(down, smoothstep(gone / whole, .6, 1)), by); gone += by; } return gone; };
  goes(q, rad(FELL(Math.min(t, HOLDS))[0]) * Math.min(1, goes(Q().copy(q), 4) / rad(155))); return q;
}
/** The axeman, up to the tick the blade is through. */
export function victimPose(t: number, { knight: k, victim: v, axe: until }: Pick<Pair, 'knight' | 'victim' | 'axe'>): Posed {
  t = clamp(t, FROM, 0); const u = acts(t), hit = shock(t, 1), to = Math.atan2(k.x - v.x, k.z - v.z), feet = ground(v, to), low = v.low ?? 0, s = mixes(SHRINK(u), COWER.hips(u), low), face = mixes(FACE(u), COWER.face(u), low), a = mixes(ARMS(u), COWER.arms(u), low), off0 = off(v.yaw, to);
  const right = boot(v, to, 0, { x: -.13, z: -.2, yaw: off0 - 40, up: 0, heel: 0 }), left = boot(v, to, 3, { x: .1, z: .2, yaw: off0 - 4, up: 0, heel: 0 }), both: [Boot, Boot] = [right, left], front = right.z > left.z ? 0 : 1, f = both[1 - front];
  // The blow sends him a stumbling step back, his weight after that foot and down on it, and it stands again before the cut.
  both[1 - front] = step(f, t, MEET, -2, f.x, f.z - .28 * (1 - .5 * low), f.yaw, .11); const mid = [(right.x + left.x) / 2, (right.z + left.z) / 2];
  // He turns his chest and his face to the one with the sword, his hips stay where his feet are.
  stand([s[0] + mid[0], s[1] - .03 * hit, s[2] + mid[1], s[3] + off0, s[4], s[5]], turned(s[6] + off0 * lerp(1, .55, smoothstep(u, -14, -3)), s[7] + 6 * hit, s[8]), turned(face[0], face[1], face[2]), both);
  const lean = clamp(t - BEAT, 0, LEANS), n = Math.min(LEANS - 1, Math.floor(lean)), q = until ? until[n].clone().slerp(until[n + 1], lean - n) : upright(GUARD), axe = V().set(0, 0, 1).applyQuaternion(q), was = axe.clone(); topples(q, t, low); axe.set(0, 0, 1).applyQuaternion(q); const hand = trunk(a[0], a[1], a[2]); const held = V().copy(hand).addScaledVector(was /* it is torn out of his left hand, which stays behind where that had it */, HAFT[1] - HAFT[0]), free = smoothstep(a[6], 0, 1);
  // The higher he stands, the more steeply the blade comes up at him: his hand stays under it.
  const above = clamp(.2 + (v.y - k.y) / .5, 0, 1);
  arm('R', hand, axe, 1, .1, .6); arm('L', held.lerp(trunk(a[3], a[4] - .2 * above, a[5]), free), was, 1 - .8 * Math.max(low, smoothstep(t, MEET, -1)), 0, .6);
  return { feet, row: written(), weapon: M().compose(V().copy(bones.haR.p).addScaledVector(axe, -HAFT[0]), q, V().set(1, 1, 1)).premultiply(feet) };
}
/** The middle of the cut through his neck as that pose has it. */
export const neckOf = (p: Pick<Posed, 'feet' | 'row'>) => { const c = Q().fromArray(p.row, Qs.chest), at = V().fromArray(p.row, 0); for (const [j, y] of [['pelvis', .1], ['spine1', .14], ['spine2', .13]] as const) at.add(V().set(0, y, 0).applyQuaternion(Q().fromArray(p.row, Qs[j]))); return at.add(V().set(0, .23, .01).applyQuaternion(c)).applyMatrix4(p.feet); };

/** How far round the boots he leaves with have him from where he struck. */
const leaving = ({ knight: k, victim: v }: Pair) => { if (!k.leaves) return 0; const a = Math.atan2(v.x - k.x, v.z - k.z), b = k.leaves; return clamp(off(Math.atan2(Math.sin(b[2]) + Math.sin(b[5]), Math.cos(b[2]) + Math.cos(b[5])), a) + 30, -110, 110); };
/** What the neck gives back to the arms that cut it: at its worst a tick after the edge is in it, and gone in five. */
const jolt = (t: number) => t > 0 ? t * t * Math.exp(2 - 2 * t) : 0;
/** The blow that takes a head off: from the right round to the left, and on round behind him. */
const ROUND: Blow = { hips: HIPS, chest: CHEST, grip: GRIP, blade: BLADE, jolt: 1, feet(t, { p, r0, l0, r1, l1, rear }) {
  const { inn, by } = p, drive = smoothstep(t, -7, -.5), hold = rear.z + inn; let r = Math.hypot(r0.x - rear.x, r0.z - hold) > .06 ? step(r0, t, FROM, MEET, rear.x, hold, rear.yaw, .05) : r0; r = { ...r, yaw: r.yaw + 46 * drive, heel: r.heel + 58 * drive };
  const past = Math.min(.44 + inn - p.near * .24, (p.room ?? 9) - ROOM) /* short of the legs that fold up in front of him */; r = step(r, t, .5, 10, by - .06, past, 88, .07); let l = step(l0, t, MEET, -1.5, by + .13, .22 + inn, 4, .05); l = { ...l, yaw: l.yaw + 40 * smoothstep(t, 2, 10) }; l = step(l, t, 13, 24, by + .30, Math.min(-.10 + inn, past - .42), 82, .08) /* the sword pulls him on, and he catches himself on a wide stance */; r = step(r, t, 27, 39, r1.x, r1.z, r1.yaw, .08) /* and that one catches up */; l = step(l, t, 42, 54, l1.x, l1.z, l1.yaw, .04);
  return [r, l, past];
} }, blowOf = (p: Pair) => p.death?.blow ?? ROUND;
/** The way of a blade held that high, turned up as far as its point would be in the ground, or as steep as `least`. `k`: how much of that. */
const clears = (way: T.Vector3, high: number, k: number, least = (.07 - high) / 1.17) => { const over = way.y - least, up = Math.min(1, least + (over + Math.hypot(over, .05)) / 2), level = Math.hypot(way.x, way.z) || 1; return way.lerp(V().set(way.x, 0, way.z).multiplyScalar(Math.sqrt(1 - up * up) / level).setY(up), k).normalize(); };
/** Turns a sword in that hand that would go through his own trunk or head out round the front of him. */
function spares(at: T.Vector3, way: T.Vector3, front: T.Vector3, ...him: [low: T.Vector3, top: T.Vector3, wide: number][]) {
  const by = V(), up = V();
  for (let n = 0; n < 4; n++) { let deep = 0, far = 0; const out = V(); for (const [low, top, wide] of him) { up.subVectors(top, low); for (let z = .16; z < 1.17; z += .04) { by.copy(at).addScaledVector(way, z).sub(low); by.addScaledVector(up, -clamp(by.dot(up) / up.lengthSq(), 0, 1)); const d = wide - by.length(); if (d > deep) { deep = d; far = z; out.copy(by); } } }
    if (!deep) break; out.addScaledVector(front, Math.max(0, .06 - out.dot(front))).addScaledVector(way, -out.dot(way)).normalize(); way.multiplyScalar(far).addScaledVector(out, deep).normalize(); } return way;
}
/** The sword in the frame of the knight, once the rest of him stands: where his right hand is, and which way it points. */
function sword(t: number, p: Pair, late = 0, hit = 0) {
  const { flat = 0 } = p, { grip, blade, jolt: gives, down, rises } = blowOf(p), g = grip(t), [yaw, up] = blade(t), near = Math.exp(-((t / 9) ** 2)), level = Math.exp(-((t / 14) ** 2)), beat = smoothstep(t, -14, MEET) * (1 - smoothstep(t, -8.5, -2.5)), at = trunk(g[0] - p.near * .12 * near, g[1] + p.high * (p.high < 0 ? .8 : .3) * near + .085 * gives * jolt(t) /* his chest is jerked forward over it, but the blade stays in the plane of the cut and out of the shoulders */, g[2] - Math.max(.16 * p.near * near, soft(.34 * p.near + (p.back ?? 0), .28) /* never into his chest */ * beat) - .06 * gives * jolt(t) - .035 * hit), way = pointing(yaw + 40 * Math.max(0, flat - 1) * beat + p.aim[0] * level + (p.walk && t > CAUGHT ? p.walk(t + late).go : leaving(p) * smoothstep(t, 26, 58)), up + p.aim[1] * near - 40 * Math.min(1, flat) * beat);
  // Both hands have to get there. After the cut the sword pulls his shoulders forward and his arms straight.
  const most = .518 + .025 * smoothstep(t, 0, 5) * (1 - smoothstep(t, 24, 40));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const from = trunk(s * .25, .48, 0), hand = V().copy(at).addScaledVector(way, s < 0 ? 0 : OTHER).sub(from), far = hand.length(); if (far > most) at.addScaledVector(hand, most / far - 1); }
  // A blow that goes down is braked before the point is in the ground, however low he has to strike, and later he has it over whoever lies there.
  if (down) clears(way, at.y, rises && t <= 0 ? 1 /* it goes by low */ : t > 0 ? smoothstep(t, 0, 2) : 1 - smoothstep(t, -6, -4.5), (lerp(t > 0 ? p.over ?? .07 : .05, .45, smoothstep(t, 24, 34)) - at.y) / 1.17); if (down) spares(at, way, V().set(0, 0, 1).applyQuaternion(bones.chest.q), [trunk(0, .1, 0), of('head', 0, .1, 0), .17]);
  return { at, way, elbow: g[3], edge: pointing(yaw + p.aim[0] * level, up + p.aim[1] * near + (rises ? 90 : -90)) };
}
function body(t: number, p: Pair, late = 0, hit = 0) {
  const { knight: k, victim: v } = p, { hips: goes, chest: winds, blade, jolt: gives, feet } = blowOf(p), to = Math.atan2(v.x - k.x, v.z - k.z), h = goes(t), c = winds(t), e = EYES(t), near = Math.exp(-((t / 9) ** 2)), come = off(k.yaw, to) + 36, left0 = 1 - smoothstep(t, FROM, -6);
  // He goes over from how he stands to under where the blow needs him: first the rear foot, then the front one steps in, and he turns on the ball of the rear one until the sword takes it off the ground and round in front of him.
  const { inn, by } = p, rear: Boot = { x: by - .16, z: -.16, yaw: -52, up: 0, heel: 0 }, fore: Boot = { x: by + .1, z: .1, yaw: -8, up: 0, heel: 0 }, r0 = boot(k, to, 0, rear), l0 = boot(k, to, 3, fore), r1 = boot(k, to, 0, { ...rear, z: -.28 }, 'leaves'), l1 = boot(k, to, 3, { ...fore, z: -.04 } /* a step clear of whoever lies there */, 'leaves');
  let [r, l, past] = feet(t, { p, r0, l0, r1, l1, rear, fore });
  const w = t > CAUGHT ? p.walk?.(t + late) : undefined, m = w?.m ?? 0, was = w && [(r.x + l.x) / 2, (r.z + l.z) / 2]; if (w) [r, l] = w.feet;
  // His weight starts over the boots he came with and ends over those he leaves with, turned as they are.
  const there = smoothstep(t, FROM, -4), gone = smoothstep(t, 21, 58), back = smoothstep(t, 17, 42) /* with the foot that goes back, or he hangs forward off both */, over = (c: 'x' | 'z', a: Boot, b: Boot) => (w && a === r ? lerp(was![c === 'x' ? 0 : 1], w[c], smoothstep(t, CAUGHT, 36)) : (a[c] + b[c]) / 2) - (rear[c] + fore[c]) / 2, sx = by + lerp(over('x', r0, l0) * (1 - there), over('x', r, l), back), sz = lerp(lerp(over('z', r0, l0), inn, there) - .6 * (.44 + inn - past) * smoothstep(t, 8, 19) /* where his feet stand further back he does not hang in front of them */, over('z', r, l), back), go = w?.go ?? leaving(p) * gone;
  const round = 16 * Math.sin((t - 56) / 17) * smoothstep(t, 56, 72) /* he looks round for more of them, his chest after his eyes */, idle = smoothstep(t, 20, 38), air = Math.sin((t - 30) / 12) * idle * (1 + .35 * smoothstep(t, 58, 75)) /* he is out of breath */, sway = (1 - Math.cos((t - 30) / 20)) * idle * (1 - m) /* and shifts his weight from one leg to the other */, deep = Math.min(0, p.high), chest = turned(c[0] + come * left0 * .7 + go + round + 4 * sway - 7 * gives * jolt(t), c[1] + 8.5 * air + 10 * gives * jolt(t) - deep * 34 * near - Math.max(0, p.high) * 14 * near - 6 * hit, c[2] - 4.5 * sway), hips = [h[0] + sx - .11 * sway, h[1] + deep * .16 * near + .026 * air - .012 * sway - .035 * hit + (w?.y ?? 0), h[2] + sz, h[3] + come * left0 + go + 3 * sway, h[4] - deep * 10 * near, h[5] + 3.5 * sway]; if (w) hips[1] = Math.min(hips[1], lerp(hips[1], w.low, smoothstep(t, CAUGHT, 32)));
  const looks = (x: number, y: number, z: number) => V().set(x, y, z), gap = Math.hypot(v.x - k.x, v.z - k.z) / k.tall, neck = V().copy(p.neck).applyMatrix4(ground(k, to).invert()), fallen = looks(-.05, (v.y - k.y) / k.tall + .15, gap + .35), about = go - 30 * m + 3 * round, next = looks(4 * Math.sin(rad(about)), 1.25, 4 * Math.cos(rad(about))), [turn, up] = blade(t), steel = looks(hips[0], hips[1] + .25, hips[2] + .1).addScaledVector(pointing(turn, up), .75);
  const target = neck.lerp(fallen, clamp(e[0], 0, 1)).lerp(steel, clamp(e[1], 0, 1)).lerp(next, clamp(e[2], 0, 1)), eyes = V().set(hips[0], hips[1] + .66, hips[2] + .05), d = target.sub(eyes), aside = off(Math.atan2(d.x, d.z), rad(c[0] + go)), /* what is behind him he does not look round for */ sees = 1 - smoothstep(Math.abs(aside), 100, 165), down = Math.atan2(-d.y, Math.hypot(d.x, d.z)) * T.MathUtils.RAD2DEG;
  stand(hips, chest, turned(c[0] + go + soft(aside, 62) * sees, soft(down, 28) * sees + 3 + 9 * gives * jolt(t), c[2] * .4), [r, l]); return { to, feet: [r, l] as [Boot, Boot] };
}
/** The knight. */
export function knightPose(t: number, p: Pair, /** how much further on his feet are, once the rest of him has come to rest */ late = 0): Posed {
  t = clamp(t, FROM, LAST); const hit = shock(t, 0, p.death?.beat, +!!blowOf(p).down /* or it would push his sword on while that stands still on the rim */); t = (p.death?.acts ?? acts)(t); const swing = (t: number) => { const [a, b] = [t - .25, t + .25].map(t => (body(t, p, late), sword(t, p, late))); return b.at.addScaledVector(b.way, .7).sub(a.at).addScaledVector(a.way, -.7); }, moves = t > 0 && t < FREED ? swing(0).normalize().lerp(swing(FREED).normalize(), t / FREED) /* held fast in the neck it does not roll over */ : swing(t), { to } = body(t, p, late, hit), w = sword(t, p, late, hit), feet = ground(p.knight, to), { down } = blowOf(p);
  // The edge leads: the blade is turned the way that its middle moves for as long as it is quick, and otherwise the way it would swing to his left.
  const quick = down ? 0 : smoothstep(t, -4.5, -1.5) * (1 - smoothstep(t, 9, 18)), edge = down ? w.edge : V().crossVectors(UP, w.way).normalize(); moves.addScaledVector(w.way, -moves.dot(w.way)).normalize(); edge.lerp(moves, quick).addScaledVector(w.way, -edge.dot(w.way)).normalize();
  const firm = .4 * smoothstep(t, 1, 6) /* his wrist does not roll over as the sword comes round past his arm */; arm('R', w.at, w.way, 1, w.elbow, firm, .8 * firm); arm('L', V().copy(w.at).addScaledVector(w.way, OTHER), w.way, 1, w.elbow, firm, .8 * firm);
  return { feet, row: written(), weapon: M().makeBasis(edge, V().crossVectors(w.way, edge), w.way).setPosition(w.at).premultiply(feet) };
}
/** By when the foot that catches him is down. From there on he goes where the battle has him go, on steps of his own. */
const CAUGHT = 24, /** how far behind the battle he then is, in ticks: so he knows where he will be when a foot comes down, live as well */ LATE = 12, /** how much of what is to come a step is planned with */ KNOWN = 12, /** until when he walks like that */ WALKS = 120, SETS = [[-.13, -.12, -52, -.10, 0, -8], [.13, .12, -8, .10, 0, 8]] /* where each foot belongs, ahead of the middle and which way: on guard, and as he walks */;
/** Which tick of the battle he is at. He stays where he struck until he has caught himself, and then makes up for most of that. */
const TRAILS = [0]; for (let t = 0; t < LAST + 40; t++) TRAILS.push(TRAILS[t] + smoothstep(t, 16, 40) * (1 + .35 * smoothstep(t - TRAILS[t], LATE, LATE + 14)));
/** The way the battle goes on with him, on feet that stay where they stand: one at a time, each put down as far ahead as it will be left behind. */
function walks(r: Recording, me: number, at: number, p: Pair): Walk {
  const { knight: k, victim: v, by, inn } = p, to = Math.atan2(v.x - k.x, v.z - k.z), sin = Math.sin(to), cos = Math.cos(to), way = Q(), front = V(), faces = (tick: number) => pose(r, me, tick, frameAt(r, tick), pos) ? (front.set(0, 0, 1).applyQuaternion(way.fromArray(pos, 3)), off(Math.atan2(front.x, front.z), to)) : 0;
  const mid = [by - .03, inn - .22], trails = (t: number) => { t = clamp(t, 0, TRAILS.length - 1); const i = Math.floor(t); return i === t ? TRAILS[i] : lerp(TRAILS[i], TRAILS[i + 1], t - i); }, where = (t: number) => { const s = stands(r, me, at + trails(t)) ?? k, x = (s.x - k.x) / k.tall, z = (s.z - k.z) / k.tall; return { x: mid[0] + x * cos - z * sin, y: (s.y - k.y) / k.tall, z: mid[1] + x * sin + z * cos }; };
  // When he goes, and round which side: on the way the sword takes him, if that is not much further.
  let seen = at + 3, leaves: { from: number; known: number } | undefined; const /** which way he faces from then on, tick by tick, never the short way back once he is past half a turn */ round: number[] = []; const faced = faces(at), left = (known: number) => {
    for (; !leaves && seen <= known; seen++) { const s = stands(r, me, seen); if (!s) break; if (Math.hypot(s.x - k.x, s.z - k.z) > .35 || seen > at + 40 && Math.abs(off(rad(faces(seen)), rad(faced))) > 30) { const first = faces(seen); leaves = { from: Math.max(20, seen - at - 8), known: seen }; round.push(first < -75 ? first + 360 : first); } } return leaves && leaves.known <= known ? leaves : undefined;
  }, turns = (t: number, known: number): [number, number] => { const l = left(known); if (!l || t <= l.from) return [0, 0]; let sum = 0; for (const d of [-8, -4, 0, 4, 8]) { const n = Math.floor(clamp(at + trails(t) + d, l.known, known)) - l.known; while (round.length <= n) { const last = round[round.length - 1]; round.push(last + off(rad(faces(l.known + round.length)), rad(last))); } sum += round[n] / 5; } return [(sum + 30) * smoothstep(t, l.from, l.from + 38), smoothstep(t, l.from, l.from + 24)]; };
  const home = (i: number, t: number, known: number) => { const [go, m] = turns(t, known), c = where(t), a = SETS[i], turn = go - 30 * m, eases = i && t > 90 ? 1 - m : 0 /* once his weight is off that foot he sets it down wider */, x = lerp(a[0], a[3], m) + .13 * eases, z = lerp(a[1], a[4], m) - .1 * eases, s = Math.sin(rad(turn)), o = Math.cos(rad(turn)); return { x: c.x + x * o + z * s, z: c.z - x * s + z * o, yaw: turn + lerp(a[2], a[5], m), y: c.y }; };
  let stood: [Boot, Boot] | undefined, now: [Boot, Boot], next = CAUGHT + 2; const all: { i: number; s: number; e: number; to: Boot }[] = [];
  /** The heel comes up as he goes on past that foot. */
  const heels = (b: Boot, t: number) => { const c = where(t); return { ...b, heel: clamp(((c.x - b.x) * Math.sin(rad(b.yaw)) + (c.z - b.z) * Math.cos(rad(b.yaw)) - .12) * 110, 0, 40) }; };
  const plan = (until: number) => { for (; next <= until; next++) {
    const known = at + next + KNOWN, a = where(next + 14), b = where(next + 8), vx = (a.x - b.x) / 6, vz = (a.z - b.z) / 6, fast = Math.hypot(vx, vz), stride = 1.35 * (1 - Math.exp(-fast / .0145)), takes = !all.length ? 13 : Math.round(clamp(stride / 2 / Math.max(fast, .001) - 3, 12, fast > .006 ? 22 : 15)), ahead = clamp((stride - fast * takes) / 2, 0, all.length ? .3 : .08);
    let worst = all.length ? 1 : 0, one: typeof all[number] | undefined; for (const i of all.length ? [0, 1] : [0] /* first the rear one comes under him */) { let e = next + takes, h = home(i, e, known); const f = now[i], far = Math.round(10 * Math.hypot(h.x - f.x, h.z - f.z)); e = Math.max(e, next + Math.min(22, far)) /* a foot is only so quick */; for (const o = now[1 - i]; e > next + 10; e--) { const c = where(e + 3); if (Math.hypot(c.x - o.x, c.z - o.z) < .44) break; } /* and the other one bears him only so long */ h = home(i, e, known); const bad = Math.max(Math.hypot(h.x - f.x, h.z - f.z) / Math.max(.12, ahead + fast * takes), Math.abs(off(rad(h.yaw), rad(f.yaw))) / 42); if (bad > worst) { worst = bad; const x = h.x + (fast && vx / fast * ahead), z = h.z + (fast && vz / fast * ahead), wx = k.x + (x * cos + z * sin) * k.tall, wz = k.z + (z * cos - x * sin) * k.tall, y = (floorUnder(r, at, wx, wz, k.y + h.y * k.tall + .35) - k.y) / k.tall; one = { i, s: next, e, to: { x, z, yaw: h.yaw, up: 0, heel: 0, g: Math.abs(y - h.y) < .3 ? y : h.y } }; } }
    if (one) { all.push(one); now[one.i] = one.to; next = one.e + (all.length > 1 || fast > .006 ? -2 : 2 /* unless he goes on he comes to stand on that one first */); }
  } };
  const boots = (t: number) => { plan(Math.floor(t)); return stood!.map((b, i) => { for (const n of all) if (n.i === i && n.s < t) { const u = clamp((t - n.s) / (n.e - n.s), 0, 1); b = { ...step(heels(b, n.s), t, n.s, n.e, n.to.x, n.to.z, n.to.yaw, .11), g: lerp(b.g ?? 0, n.to.g!, smoothstep(u, .1, .86)) }; if (t < n.e) return b; } return heels(b, t); }) as [Boot, Boot]; };
  /** As high as both legs reach. */
  const reaches = (t: number) => { const c = where(t); return Math.min(...boots(t).map(b => { const s = Math.sin(rad(b.heel)), o = Math.cos(rad(b.heel)), back = BALL[1] * o + BALL[0] * s, x = b.x - back * Math.sin(rad(b.yaw)) - c.x, z = b.z - back * Math.cos(rad(b.yaw)) - c.z; return ANKLE + BALL[0] - BALL[0] * o + BALL[1] * s + b.up + (b.g ?? 0) + Math.sqrt(Math.max(.04, .7 ** 2 - x * x - z * z)); })); };
  return t => {
    if (!stood) { stood = body(CAUGHT, p).feet; now = [...stood]; } const [go, m] = turns(t, at + t + KNOWN), feet = boots(t), high = [-6, -4, -2, 0, 2, 4, 6].map(d => reaches(Math.max(CAUGHT, t + d))); let low = 0; for (let i = 0; i < 5; i++) low += Math.min(high[i], high[i + 1], high[i + 2]) / 5; /* he sinks before a leg is stretched, and not with a jerk */
    return { ...where(t), go, m, feet, low };
  };
}
/** Makes the two ready, or nothing if they stand in a way this was not written for. `neck`: where the edge has to be at 0, if not where that death has it. */
export function pairUp(knight: Man, victim: Man, death = AXEMAN, neck = death.cut(death.pose(0, { knight, victim }))): Pair | undefined {
  const x = victim.x - knight.x, z = victim.z - knight.z, gap = Math.hypot(x, z), to = Math.atan2(x, z); if (gap < .66 || gap > 1.32 || Math.abs(victim.y - knight.y) > .75 || Math.abs(off(knight.yaw, to)) > 95 || Math.abs(off(victim.yaw, to + Math.PI)) > 80) return;
  const at = V().copy(neck).applyMatrix4(ground(knight, to).invert()), p: Pair = { knight, victim, death, neck: V().copy(neck), aim: [0, 0], high: clamp(at.y - death.high, -.7, .7), near: 1 - smoothstep(at.z, .5, .95), inn: 0, by: clamp(at.x + (death.blow.rises ? -.22 : death.blow.down ? .08 : 0) /* so that the blade goes by on the outside of him */, -.32, .32), room: Math.min(...([0, 3] as const).map(s => boot({ ...knight, boots: victim.boots }, to, s, { x: 0, z: gap / knight.tall - .2, up: 0, yaw: 0, heel: 0 }).z)) }; p.inn = Math.max(0, at.z - 1.25) - clamp(1 - at.z, 0, .36); if (p.inn > .5) return;
  // The leading edge is in the middle of the neck at 0. What still misses is taken out of the aim.
  let z0 = 0; for (let i = 0; i < 12; i++) { const m = knightPose(0, p).weapon, inv = M().copy(m).invert(), hit = V().copy(neck).applyMatrix4(inv); z0 = hit.z; const goal = V().copy(neck).addScaledVector(V().setFromMatrixColumn(m, 0), -EDGE).applyMatrix4(ground(knight, to).invert()).sub(V().setFromMatrixPosition(m).applyMatrix4(ground(knight, to).invert())); p.aim = [Math.atan2(goal.x, goal.z) * T.MathUtils.RAD2DEG, Math.atan2(goal.y, Math.hypot(goal.x, goal.z)) * T.MathUtils.RAD2DEG]; }
  const hangs: Posed[] = [] /* he is the same however flat it comes */; death.meets(p, t => [knightPose(t, p).weapon, hangs[t - FROM] ??= death.pose(t, { knight, victim })]); return z0 < CUTS[0] || z0 > CUTS[1] || Math.abs(p.aim[0]) > (blowOf(p).rises ? 40 : blowOf(p).down ? 20 /* it would come down through his head */ : 48) ? undefined : p;
}
/** How the axe has to be turned for its haft to lie on the edge of the sword, by the least turn from how it `was`, and where the two touch. It is the haft that meets it, not the hand and not the head. */
function met(sword: T.Matrix4, v: Pick<Posed, 'feet' | 'weapon'>, was: T.Quaternion): { axe: T.Quaternion; at?: T.Vector3; /** how far up the haft */ far: number } {
  const inv = M().copy(v.feet).invert(), hand = V().set(0, 0, HAFT[0]).applyMatrix4(v.weapon).applyMatrix4(inv), had = V().set(0, 0, 1).applyQuaternion(was), to = GUARD.clone(); let best = 9, up = 9, touch: T.Vector3 | undefined;
  for (let z = .44; z < 1; z += .02) { const at = V().set(EDGE + .02, 0, z).applyMatrix4(sword), d = V().copy(at).applyMatrix4(inv).sub(hand), far = d.length(), turn = had.angleTo(d.divideScalar(far)) + 40 * Math.max(0, far - .74) /* the head, when no haft gets there */; if (far > .22 && far < .9 && turn < best) { best = turn; up = far; to.copy(d); touch = at; } }
  return { axe: Q().setFromUnitVectors(had, to).multiply(was), at: touch, far: up };
}
/** The same for as long as the sword leans on the axe, and where the two touch. He holds his sword as steep as the haft of that lets him: over the head of the one behind it, but not over the axe of one who crouches or stands far off. */
function leant(p: Pair, was: T.Quaternion, both: (t: number) => [T.Matrix4, Pick<Posed, 'feet' | 'weapon'>]) {
  const tries = (flat: number, back: number) => {
    p.flat = flat; p.back = back; const axe: T.Quaternion[] = [], at: T.Vector3[] = []; let now = was, far = .79 /* near enough */, clear = 9;
    for (let i = 0; i <= LEANS; i++) {
      const [sword, v] = both(BEAT + i), m = met(sword, v, now); if (!i) now = m.axe; else if (m.at) now = now.clone().rotateTowards(m.axe, .35 /* no wrench at his hands */); axe.push(now); if (m.at) at.push(m.at); far = Math.max(far, m.far);
      const way = V().set(0, 0, 1).applyQuaternion(now).transformDirection(v.feet), rel = V().setFromMatrixPosition(sword).sub(V().set(0, 0, HAFT[0]).applyMatrix4(v.weapon)); clear = Math.min(clear, rel.addScaledVector(way, -clamp(rel.dot(way), -.35, .7)).length());
    }
    return { axe, at, far, clear };
  };
  let hit = tries(0, 0), flat = 0; for (let f = .2; hit.far > .79 && f < 2.5; f += .2) { const h = tries(f, 0); if (h.far < hit.far) { hit = h; flat = f; } }
  p.flat = flat; for (let b = .05; hit.clear < .315 && b < .36; b += .05) hit = tries(flat, b); return hit;
}
const AXEMAN: Death = { type: 'axeman', off: 'head', tool: 'axe', held: [HAFT[0], HAFT[1]], pose: victimPose, cut: neckOf, high: 1.24, blow: ROUND,
  meets(p, both, was = upright(GUARD)) { const hit = leant(p, was, both); p.axe = hit.axe; return hit.at; },
  // The head takes most of the blow with it. What is left goes into the neck, on the way of the blade and a little away from whoever strikes it.
  push(to) { const side = Math.sin(to + Math.PI / 2), ahead = Math.cos(to + Math.PI / 2); return { push: [side * .45 + Math.sin(to) * .4, 0, ahead * .45 + Math.cos(to) * .4], at: JOINTS.indexOf('neck') }; },
  holds: HOLDS, hangs: (p, t) => topples(p.axe?.[LEANS].clone() ?? upright(GUARD), t, p.victim.low) };
const DEATHS = [AXEMAN, FOOTMAN, BEARER], deathOf = (p: Pair) => p.death ?? AXEMAN;
/** What may become of somebody of that kind here. */
export const endOf = (type?: string) => DEATHS.find(d => d.type === type);
/** The boots of a drawn row as Man.boots wants them. */
export function bootsOf({ feet, row }: Pick<Posed, 'feet' | 'row'>) {
  return [['ftR', 3], ['ftL', 6]].flatMap(([s, i]) => { const q = Q().fromArray(row, Qs[s as 'ftR']), a = V().set(0, BALL[0], BALL[1]).applyQuaternion(q).add(V().fromArray(row, i as number)).applyMatrix4(feet), w = V().set(0, 0, 1).applyQuaternion(q).transformDirection(feet); return [a.x, a.z, Math.atan2(w.x, w.z)]; });
}

// From here on the two are put into a battle: taken over from how they are drawn anyway, and handed back to that.
/** Somebody as people.ts drew him: the same as Posed, and every bone in the world. */
export interface Drawn extends Posed { bones: T.Matrix4[] }
const SLOT = { pelvis: 18, spine1: 19, spine2: 20, chest: 0, neck: 23, head: 1, clavR: 21, clavL: 22, uaR: 2, uaL: 6, faR: 3, faL: 7, haR: 10, haL: 11, thR: 4, thL: 8, ftR: 14, ftL: 15, toR: 26, toL: 27 } satisfies Record<keyof typeof Qs, number>;
/** A row that lies closest to those bones. `shut`: how far each fist is closed, right and left, which is how far people.ts rolls it. */
export function drawnAs(bones: T.Matrix4[], weapon: T.Matrix4, shut: [number, number]): Drawn {
  const p = V(), q = Q(), s = V(); bones[SLOT.pelvis].decompose(p, q, s); const feet = M().compose(V().set(p.x, 0, p.z), Q(), s.clone()), inv = M().copy(feet).invert(), row = new Float32Array(ROW); p.applyMatrix4(inv).toArray(row, 0);
  for (const [j, i] of [['ftR', 3], ['ftL', 6]] as const) V().set(0, -SHIN, 0).applyMatrix4(bones[SLOT[j]]).applyMatrix4(inv).toArray(row, i);
  for (const j in Qs) { const n = j as keyof typeof Qs; bones[SLOT[n]].decompose(p, q, s); if (n === 'haR' || n === 'haL') { const r = n === 'haR'; q.multiply(Q().setFromAxisAngle(V().set(0, 0, 1), (r ? -1 : 1) * lerp(.17, 1.24, clamp(shut[r ? 0 : 1], 0, 1)))); } q.toArray(row, Qs[n]); }
  return { feet, row, weapon, bones };
}
/** The same pose seen from other ground. */
function seenFrom(d: Posed, feet: T.Matrix4): Float32Array {
  const m = M().copy(feet).invert().multiply(d.feet), turn = Q(), row = new Float32Array(ROW), p = V(), q = Q(); m.decompose(p, turn, V());
  for (const i of [0, 3, 6]) V().fromArray(d.row, i).applyMatrix4(m).toArray(row, i); for (const j in Qs) q.fromArray(d.row, Qs[j as keyof typeof Qs]).premultiply(turn).toArray(row, Qs[j as keyof typeof Qs]); return row;
}
/** Part of the turn from one to the other. `way`: which of the two ways round, as it is somewhere in between. Both go on moving, and it stays on that side however far they come apart, or a sword would whip round the other way as they pass half a turn. */
function swings(a: T.Quaternion, b: T.Quaternion, k: number, way = Q()) {
  const r = Q().copy(a).invert().multiply(b); if (r.dot(way) < 0) r.set(-r.x, -r.y, -r.z, -r.w);
  const axis = V().set(r.x, r.y, r.z), sin = axis.length(); return sin > 1e-6 ? r.setFromAxisAngle(axis.divideScalar(sin), 2 * Math.atan2(sin, r.w) * k).premultiply(a) : r.copy(a);
}
/** Half as sudden in the middle as smoothstep. */
const softly = (t: number, a: number, b: number) => (smoothstep(t, a, b) + clamp((t - a) / (b - a), 0, 1)) / 2;
/** Part of the way from one row to another on the same ground. A foot that has to go somewhere else is lifted there. `feet`: how much of its step each has behind it, right and left, `eyes` how far the head is, if not as far as the rest, and `round` which way round his hips turn, or he would whip about as the two come to face apart. */
function between(a: ArrayLike<number>, b: ArrayLike<number>, k: number, feet?: number[], eyes = k, round?: T.Quaternion) {
  const row = new Float32Array(ROW), p = Q(), q = Q(); const gone = feet?.map(u => smoothstep(u, .1, .84)) /* it goes nowhere before it is up, nor once it is down */ ?? [k, k], at = (i: number) => i < 3 ? k : i < 6 || i === Qs.ftR || i === Qs.toR ? gone[0] : i < 9 || i === Qs.ftL || i === Qs.toL ? gone[1] : i === Qs.head || i === Qs.neck ? eyes : k; for (let i = 0; i < 9; i++) row[i] = lerp(a[i], b[i], at(i));
  feet?.forEach((u, n) => { const i = 3 + n * 3; row[i + 1] += Math.min(.07, .8 * Math.hypot(a[i] - b[i], a[i + 2] - b[i + 2])) * Math.sin(Math.PI * clamp(u, 0, 1)); });
  // His trunk goes as it sits on his hips and his arms as they hang on his chest: seen from the ground they can be more than half a turn apart, and would whip round the other way.
  const blend = (from: number, to: number, on?: number) => { const [x, y, z] = [a, b, row].map(r => on ? Q().fromArray(r, on) : Q()); x.invert(); y.invert(); for (let i = from; i < to; i += 4) p.fromArray(a, i).premultiply(x).slerp(q.fromArray(b, i).premultiply(y), at(i)).premultiply(z).toArray(row, i); };
  if (round) swings(Q().fromArray(a, Qs.pelvis), Q().fromArray(b, Qs.pelvis), k, round).toArray(row, Qs.pelvis); else blend(Qs.pelvis, Qs.spine1); blend(Qs.spine1, Qs.clavR, Qs.pelvis); blend(Qs.clavR, Qs.thR, Qs.chest); blend(Qs.thR, Qs.ftR, round && Qs.pelvis); blend(Qs.ftR, ROW); return row;
}

/** How far down the haft from where a weapon is measured the right hand of each has it, and the left one. */
const HELD = [0, OTHER] as const;
/** Bends an arm of a row until its hand is at a point of the world. */
function reaches(p: Pick<Posed, 'feet' | 'row'>, s: 'R' | 'L', to: T.Vector3) {
  const inv = M().copy(p.feet).invert(), j = jointsOf(p), n = s === 'R' ? 9 : 18, at = V().fromArray(j, n).applyMatrix4(inv), go = V().copy(to).applyMatrix4(inv).sub(at), far = clamp(go.length(), .05, UA + FA - .002), bend = Math.PI - Math.acos(clamp((UA * UA + FA * FA - far * far) / (2 * UA * FA), -1, 1)), ua = Q().fromArray(p.row, Qs[`ua${s}`]), fa = Q().fromArray(p.row, Qs[`fa${s}`]), ha = Q().copy(fa).invert().multiply(Q().fromArray(p.row, Qs[`ha${s}`]));
  fa.copy(ua).multiply(Q().setFromAxisAngle(X, -bend)); const is = V().set(0, -UA, 0).applyQuaternion(ua).add(V().set(0, -FA, 0).applyQuaternion(fa)).normalize(), turn = Q().setFromUnitVectors(is, go.normalize());
  ua.premultiply(turn).toArray(p.row, Qs[`ua${s}`]); fa.premultiply(turn).toArray(p.row, Qs[`fa${s}`]); fa.multiply(ha).toArray(p.row, Qs[`ha${s}`]);
}
/** Bends him back from his own axe, out of the hips, as far as the haft would go through his face or his chest: that is pressed in on him by the sword. His hands and the axe stay where they are. `k`: how much of that he does. On his way into it he has time for only some of that, and holds the axe further out for the rest: `loose`, as no sword is on it yet. */
function shies(p: Posed, k: number, loose: boolean, death: Death): Posed {
  if (k <= 0 && !loose || death.held[1] === undefined /* nothing of his is between them */) return p; const { row, feet } = p, inv = M().copy(feet).invert(), haft = [-.23, .84].map(z => V().set(0, 0, z).applyMatrix4(p.weapon).applyMatrix4(inv)), hands = (['R', 'L'] as const).map(s => [s, V().setFromMatrixPosition(handOf(p, s)).applyMatrix4(inv), row.slice(Qs[`ha${s}`], Qs[`ha${s}`] + 4)] as const), out = V(), q = Q(), v = V(), at = (o: T.Vector3, j: keyof typeof Qs, y: number, z = 0) => V().set(0, y, z).applyQuaternion(q.fromArray(row, Qs[j])).add(o);
  /** How deep it is in him, which way out of him that lies, and how high up. */
  const inside = () => { const hips = V().fromArray(row, 0), chest = at(at(at(hips, 'pelvis', .1), 'spine1', .14), 'spine2', .13), head = at(at(chest, 'chest', .13), 'neck', .08, .01), way = V(); let deep = 0, high = 1; for (const [low, top, wide] of [[at(chest, 'chest', -.17), at(chest, 'chest', .09), .175], [at(head, 'head', .04), at(head, 'head', .16), .14]] as const) for (let i = 0; i < 5; i++) for (let j = 0; j < 25; j++) { const on = V().copy(low).lerp(top, i / 4), d = v.copy(haft[0]).lerp(haft[1], j / 24).sub(on), by = wide - d.length(); if (by > deep) { deep = by; high = on.y - hips.y; way.copy(d); } } const front = V().set(0, 0, 1).applyQuaternion(q.fromArray(row, Qs.chest)); return { deep, high, front, way: way.addScaledVector(front, Math.max(0, .05 - way.dot(front))).setY(0).normalize() }; };
  let bent = 0, i = inside(); for (let n = 0; k > 0 && n < (k < 1 ? 1 : 4) && i.deep && bent < .3; n++, i = inside()) { const by = Math.min(.3 - bent, k * i.deep / Math.max(.25, i.high)), turn = Q().setFromAxisAngle(v.set(-i.way.z, 0, i.way.x), by); bent += by; for (const j of ['spine1', 'spine2', 'chest', 'neck', 'head', 'clavR', 'clavL', 'uaR', 'uaL', 'faR', 'faL'] as const) q.fromArray(row, Qs[j]).premultiply(turn).toArray(row, Qs[j]); }
  for (let n = 0; loose && n < 3 && i.deep; n++, i = inside()) { v.copy(i.front).multiplyScalar(Math.min(i.deep, .1 - out.length()) /* no further, or his hands jump out and back */); out.add(v); for (const h of haft) h.add(v); }
  if (!bent && !out.lengthSq()) return p; for (const [s, hand, turn] of hands) { reaches(p, s, hand.add(out).applyMatrix4(feet)); row.set(turn, Qs[`ha${s}`]); }
  v.setFromMatrixPosition(p.weapon).applyMatrix4(inv).add(out).applyMatrix4(feet); p.weapon.setPosition(v); return p;
}
/** The head of one whom the blow drags down: it comes after his shoulders, strikes WHIPS ticks after them, knocks once and rolls to its side as the last of him gives way. */
const nods = (q: T.Quaternion, t: number, k: number) => { const y = V().set(0, 1, 0).applyQuaternion(q), axis = V().crossVectors(y, UP), up = NODS(t)[0]; if (axis.lengthSq() > 1e-3) q.premultiply(Q().setFromAxisAngle(axis.normalize(), up * k)); q.premultiply(Q().setFromAxisAngle(y, .22 * smoothstep(t, 13, 21) * k)); }, NODS = curve([[-30, 0], [-14, 0], [-5, .22], [0, .42], [WHIPS, -.3], [WHIPS + 3, -.12], [WHIPS + 7, -.26], [WHIPS + 10, -.26], [60, -.26]]);
/** The body as it goes down, one tick after the other from 1: the joints of the fall put back into rows. `floor`: how high the ground is, seen from his own. */
function* lying(start: Posed, way: Falling, floor: (x: number, z: number) => number, /** how wide his boots are to either side, for one who lies with them turned out */ wide = 0): Generator<Float32Array, never> {
  const inv = M().copy(start.feet).invert(), base = turnOf(start.feet), back = base.clone().invert(), q0 = (j: keyof typeof Qs) => Q().fromArray(start.row, Qs[j]);
  // How a limb is turned: along its bone, and round it so that the joint in its middle bends the way that joint does. Nearly straight it keeps the turn it had.
  const limbs = ([['uaR', 'faR', 3, -1], ['uaL', 'faL', 6, -1], ['thR', '', 9, 1], ['thL', '', 12, 1]] as const).map(([upper, lower, at, way]) => ({ upper, lower, at, way, q: q0(upper), roll: 0 }));
  const fists = (['R', 'L'] as const).map(s => q0(`fa${s}`).invert().multiply(q0(`ha${s}`))), soles = [q0('ftR'), q0('ftL')];
  for (let t = 1; ; t++) {
    way.to(t); const j = Array.from({ length: 15 }, (_, i) => V().fromArray(way.all[t], i * 3).applyMatrix4(inv)), row = new Float32Array(ROW), put = (n: keyof typeof Qs, q: T.Quaternion) => q.toArray(row, Qs[n]); j[0].toArray(row, 0); j[11].toArray(row, 3); j[14].toArray(row, 6);
    // His back bends between his hips and his ribs, which turn each by themselves.
    const [low, high] = [0, 4].map(i => Q().fromArray(way.turns[t], i).premultiply(back).multiply(base)); for (const [n, k] of [['pelvis', 0], ['spine1', .2], ['spine2', .8], ['chest', 1], ['neck', 1], ['head', 1], ['clavR', 1], ['clavL', 1]] as const) { const q = low.clone().slerp(high, k).multiply(q0(n)); if (way.down && (n === 'neck' || n === 'head')) nods(q, t - way.down, n === 'head' ? 1 : .5); put(n, q); }
    limbs.forEach((l, i) => {
      const a = V().subVectors(j[l.at + 1], j[l.at]).normalize(), b = V().subVectors(j[l.at + 2], j[l.at + 1]).normalize(), y = V().copy(a).negate(), had = V().set(0, 1, 0).applyQuaternion(l.q); l.q.premultiply(Q().setFromUnitVectors(had, y));
      const x = V().set(1, 0, 0).applyQuaternion(l.q), hinge = V().crossVectors(a, b).multiplyScalar(l.way), firm = hinge.length(); if (firm > 1e-4) { hinge.divideScalar(firm); const by = Math.atan2(V().crossVectors(x, hinge).dot(y), x.dot(hinge)), k = smoothstep(firm, .05, .45); l.q.premultiply(Q().setFromAxisAngle(y, clamp(by * k, -.35, .35))); }
      // An upper arm goes with his ribs and is not rolled in his shoulder: the elbow has that as far as an elbow turns, or half his fur collar is wound up on end.
      const worn = high.clone().multiply(q0(l.upper)); worn.premultiply(Q().setFromUnitVectors(had.set(0, 1, 0).applyQuaternion(worn), y)); had.set(1, 0, 0).applyQuaternion(worn); x.set(1, 0, 0).applyQuaternion(l.q);
      const roll = Math.atan2(V().crossVectors(had, x).dot(y), had.dot(x)) - l.roll; l.roll += roll - 2 * Math.PI * Math.round(roll / 2 / Math.PI); put(l.upper, i > 1 ? l.q : worn.setFromAxisAngle(y, -clamp(l.roll, -1.2, 1.2)).multiply(l.q)); x.set(1, 0, 0).applyQuaternion(l.q); const yb = V().copy(b).negate(); x.addScaledVector(yb, -x.dot(yb)).normalize(); const lower = axes(x, yb);
      if (l.lower) { put(l.lower, lower); put(i ? 'haL' : 'haR', Q().copy(lower).multiply(Q().copy(fists[i]).slerp(Q().setFromAxisAngle(X, -.25), smoothstep(t, 2, i ? 26 : 12)))); return; }
      // A boot stays as it stands until the ankle has no more to give, and then goes with the shin, toes hanging. It never goes into the ground.
      const s = soles[i - 2], stood = s.clone(), rel = Q().copy(lower).invert().multiply(s), slack = Q().setFromAxisAngle(V().set(0, 1, 0), smoothstep(t, 20, 32)) /* once he lies they fall over to their sides */.multiply(Q().setFromAxisAngle(X, .5)), far = rel.angleTo(slack); rel.slerp(slack, Math.max(far > .85 ? 1 - .85 / far : 0, .045 * smoothstep(t, 6, 30) + .12 * smoothstep(t, 26, 34))); s.copy(lower).multiply(rel);
      const lifts = () => { const rolled = wide * smoothstep(Math.abs(V().set(1, 0, 0).applyQuaternion(s).y), .2, .6); for (let n = 0; n < 3; n++) for (const [py, pz] of [[BALL[0], .2], [BALL[0], .06], [BALL[0], -.05]]) for (const px of rolled ? [-rolled, rolled] : [0]) { const r = V().set(px, py, pz).applyQuaternion(s), low = floor(j[l.at + 2].x + r.x, j[l.at + 2].z + r.z) + .012 - j[l.at + 2].y - r.y; if (low <= 0) continue; const flat = Math.hypot(r.x, r.z); if (flat < .02) continue; s.premultiply(Q().setFromAxisAngle(V().set(-r.z / flat, 0, r.x / flat), Math.min(.5, low / flat))); } }; lifts();
      const quick = s.angleTo(stood); if (quick > .16) { s.copy(stood.slerp(s, .16 / quick)); if (way.down) lifts(); /* struck down he is on the ground sooner than that turns it */ }
      put(i === 2 ? 'ftR' : 'ftL', s); put(i === 2 ? 'toR' : 'toL', s);
    });
    yield row;
  }
}
/** The dead man from 0 on, as far as it is worked out: his rows, where his axe is, and what works them out up to a tick. */
interface Body { rows: Float32Array[]; axe: T.Matrix4[]; /** and what else came off him */ loose?: Loose; /** works out a few ticks of the fall alone. Whether that is far enough for his axe to miss where he will lie */ falls(): boolean; to(tick: number, few?: number): void }
/** Which way round the weapon turns between two ways to stand, the right hand and the left one on it, and his hips. */
type Ways = [T.Quaternion, T.Quaternion, T.Quaternion, T.Quaternion];
const fist = (d: Posed, s: 'R' | 'L') => turnOf(d.weapon).invert().multiply(turnOf(handOf(d, s)));
const chestOf = (d: Pick<Posed, 'feet' | 'row'>) => turnOf(d.feet).multiply(Q().fromArray(d.row, Qs.chest)), /** the weapon seen from his chest */ borne = (d: Posed) => chestOf(d).invert().multiply(turnOf(d.weapon));
/** A longsword is the same turned half round: of the two the one that has less far to go. */
const nearer = (m: T.Matrix4, to: T.Matrix4) => { const o = M().copy(m).multiply(M().makeRotationZ(Math.PI)), q = turnOf(to); return turnOf(o).angleTo(q) < turnOf(m).angleTo(q) ? o : m; };
/** The ways that never turn him fast, out of how he stands and a few of the poses he goes to, with how far the weapon and the hands are by then. */
function waysOf(was: Posed, all: [is: Posed, weapon: number, hands: number][], leaves = false): Ways {
  const mid = all[all.length >> 1][0], pick = (of: (d: Posed) => T.Quaternion, n: 1 | 2, on?: T.Quaternion[]) => {
    const from = of(was), way = Q().copy(from).invert().multiply(of(mid)), [a, b] = [way, Q().set(-way.x, -way.y, -way.z, -way.w)].map(way => { const path = all.map((p, i) => { const q = swings(from, of(p[0]), p[n], way); return on ? q.premultiply(on[i]) : q; }); return { way, path, worst: Math.max(...path.slice(1).map((q, i) => q.angleTo(path[i]))) }; }); return a.worst < b.worst ? a : b;
  }, w = pick(d => leaves ? borne(d) : turnOf(d.weapon), 1); return [w.way, pick(d => fist(d, 'R'), 2, w.path).way, pick(d => fist(d, 'L'), 2, w.path).way, pick(d => turnOf(d.feet).multiply(Q().fromArray(d.row, Qs.pelvis)), 1).way];
}
/** How far he is in it at a tick of the start, his weapon and how the hands have that. The one who dies has his axe out of the way first, and lets go of it only then. */
const joins = (t: number, dies: boolean, /** nothing is done with it: it has time to come round */ idle = false, beat = BEAT): [number, number] => dies ? [idle ? softly(t, FROM, -3) : (softly(t, FROM, beat) + clamp((t - FROM) / (beat - FROM), 0, 1)) / 2 /* it may have to go a long way round to the sword */, softly(t, FROM, beat)] : [beat < BEAT ? 1 - (1 - clamp((t - FROM) / (beat - FROM), 0, 1)) ** 1.6 /* most of it while he winds up, for the blow itself is quick */ : softly(t, FROM, beat), softly(t, FROM, -3)];
/** How far all the rest of him is, and each of his feet. `low`: how far he is down on his haunches, for he takes longer to come up out of that. */
const into = (t: number, low = 0, death?: Death) => softly((death?.acts ?? acts)(t), FROM, -6 + 1.5 * low), /** his feet stamp down as the weapons meet */ stepped = (t: number, /** one after the other, the one that is up already first */ { death, stood }: Pick<Kill, 'stood'> & { death?: Death }, n: number) => [0, 1].map(i => death?.blow.down ? clamp((t - FROM - 2.5 * (i ^ +(stood[n].row[7] > stood[n].row[4]))) / 3.5, 0, 1) : clamp((t - FROM) / (BEAT + 1 - FROM), 0, 1));
/** One such death: who, when, and what has been worked out about it. */
interface Kill { f: Fate; at: number; slots: [number, number]; pair: Pair; body?: Body; /** what is left to work out about how the two weapons meet: nothing of that shows on the very first tick */ meets?(): void; feet: T.Matrix4; /** how they stood at the start, however one gets there */ stood: [Drawn, Drawn]; /** which way each turns his weapon and his hands from there to where this has them */ ways: [Ways?, Ways?]; /** how far round from there his sword is to begin with, if he has only the one hand on it: all of that is out of it by and by, whatever it does meanwhile */ first?: T.Quaternion; /** and he from this to what comes after it, by when he leaves */ back?: { at: number; ways?: Ways } }
/** All of a recording, null for those that are drawn as ever. `late`: those that are only because a model was not there yet as it began. */
interface Kills { all: Map<Fate, Kill | null>; late: Set<Fate>; /** how somebody will stand as such a one begins, by body and tick */ seen: Map<string, Drawn> }
const kills = new WeakMap<Recording, Kills>(), /** how long that falls */ DROPS = 90, /** nobody takes two heads in less than that */ APART = 24;
export const FALLS = 150;
/** Draws somebody of a recording at a tick from the recording alone, where nobody sees it. */
export type Peek = (slot: number, tick: number, /** with what this has him do for those he killed before that */ before: number, /** and nothing that comes later than this, which nobody knows yet who watches live */ known: number) => Drawn | undefined;
const pos = new Float32Array(POSE);
/** Where his soles are, also as he tips over. */
const stands = (r: Recording, slot: number, tick: number) => { const { dims: d } = r.bodies[slot]; if (r.frames[r.frames.length - 1].tick < tick || !pose(r, slot, tick, frameAt(r, tick), pos)) return; const up = V().set(0, d[0], 0).applyQuaternion(Q().fromArray(pos, 3)); return { x: pos[0] - up.x, y: pos[1] - up.y - d[1], z: pos[2] - up.z, tips: up.y < .95 * d[0] }; };
const yawOf = (d: Drawn) => { const z = V().set(0, 0, 1).transformDirection(d.bones[SLOT.pelvis]); return Math.atan2(z.x, z.z); }, tallOf = (d: Drawn) => V().setFromMatrixScale(d.feet).x;

function prepared(r: Recording, idx: Index, id: string, peek: Peek): Kill | null | undefined {
  const T0 = idx.down.get(id)!, slot = idx.slot.get(id)!, w = idx.wounds.get(id)?.findLast(w => w.last), by = idx.slot.get(w?.by ?? ''); if (!w || by === undefined || w.how !== 'cut' || r.bodies[by].type !== 'knight') return null; const death = endOf(r.bodies[slot].type); if (!death || w.part !== death.off) return null;
  const f = fateAt(r, id, T0); if (!f?.at || f.off !== death.off || !f.swung || f.tick !== T0 || f.maul || f.flung || f.falls) return null;
  const { all, late } = killsOf(r), had = all.get(f); if (had !== undefined) return had; const no = () => { all.set(f, null); return null; };
  const from = T0 + FROM, a = stands(r, by, T0), b = stands(r, slot, T0), was = stands(r, slot, from); if (!a || !b || !was) return; if (b.tips) b.y = was.y; /* tipping over he sinks into the ground */ if (r.bodies[slot].born > from || r.bodies[by].born > from || (idx.down.get(w.by) ?? Infinity) <= T0 /* what comes later nobody knows yet who watches live */ || [...all.values()].some(k => k?.slots[0] === by && Math.abs(k.at - T0) < APART && (death !== AXEMAN || deathOf(k.pair) === death) /* a head goes before an arm */)) return no();
  // Somebody who is down, up on something or in the middle of a jump then is in no state for it.
  for (const s of [by, slot]) for (const t of [from, T0 - 8]) { pose(r, s, t, frameAt(r, t), pos); const code = Math.floor(pos[8] + 1e-3); if (code !== ANIM.move && code !== ANIM.strike && code !== ANIM.shield && code !== ANIM.cower || 1 - 2 * (pos[3] ** 2 + pos[5] ** 2) < .85) return no(); }
  let k = glance(r, by, T0, peek); const v = glance(r, slot, T0, peek); if (!k || !v) { late.add(f); return no(); } // decided once: a model that comes later changes nobody in the middle of it
  const pair = pairUp({ ...a, yaw: yawOf(k), tall: tallOf(k), boots: bootsOf(k) }, { ...b, yaw: yawOf(v), tall: tallOf(v), low: 1 - smoothstep((V().setFromMatrixPosition(v.bones[SLOT.pelvis]).y - b.y) / tallOf(v), .54, .68), boots: bootsOf(v) }, death); if (!pair) return no();
  const beat = death.beat ?? BEAT; if (death.blow.down) k = { ...k, weapon: nearer(k.weapon, knightPose(beat, pair).weapon) };
  const way = (n: number) => waysOf([k, v][n], (death.beat ? [-16, -15, -14, -13, -12, -10, -9, -8, -7] /* it is all over so soon, and what comes later is as quick either way */ : [-16, -13, -10, -7, -4, -1]).map(t => [(n ? death.pose : knightPose)(t, pair), ...joins(t, !!n, !!n && death.held[1] === undefined, beat)])), kill: Kill = { f, at: T0, slots: [by, slot], pair, feet: death.pose(0, pair).feet, stood: [k, v], ways: [way(0), way(1)], first: death.held[1] === undefined ? turnOf(v.weapon).multiply(turnOf(death.pose(FROM, pair).weapon).invert()) : undefined }; all.set(f, kill); severs(r, kill);
  // Where the two weapons meet is taken from both as they are drawn then: on their way into it neither is quite where this has him.
  pair.walk = walks(r, by, T0, pair);
  // Whoever lies there stays there.
  if (death.blow.down) { let still = LYING.get(r); if (!still) LYING.set(r, still = new Map()); for (const o of r.bodies) if (o?.kind === 'unit' && !o.animal && (idx.down.get(o.id) ?? Infinity) < from - 24 && o.died > from && pose(r, o.slot, from, frameAt(r, from), pos) && 1 - 2 * (pos[3] ** 2 + pos[5] ** 2) < .75 && Math.hypot(pos[0] - b.x, pos[2] - b.z) < 2.6) still.set(o.slot, Math.min(from, still.get(o.slot) ?? from)); }
  // Where one lies already on the side the blow goes out to, he stops it over him.
  if (death.blow.down) for (const o of r.bodies) { if (!o || o.slot === slot || (idx.down.get(o.id) ?? Infinity) > T0) continue; const t = lyingAt(r, o.slot, T0); if (!pose(r, o.slot, t, frameAt(r, t), pos)) continue; const at = V().set(pos[0], pos[1], pos[2]).applyMatrix4(ground(pair.knight, Math.atan2(b.x - a.x, b.z - a.z)).invert()); if (Math.abs(at.y) < .8 && Math.hypot(at.x, at.z) < 2 && at.z > -.7 && at.x < .8) pair.over = .42; }
  kill.meets = () => { kill.meets = death.held[1] === undefined ? undefined /* the hand that has his weapon does not change with it */ : () => { kill.meets = undefined; kill.ways[1] = way(1); };
    const then = (t: number, n: number) => joined(kill.stood[n], (n ? death.pose : knightPose)(t, pair), true, n ? death.held : HELD, !!n, into(t, n ? pair.victim.low : 0, death), ...joins(t, !!n, !!n && death.held[1] === undefined, beat), stepped(t, { death, stood: kill.stood }, n), kill.ways[n], false, n ? kill.first : undefined, death.grips).p, hangs: Posed[] = [], at = death.meets(pair, t => [then(t, 0).weapon, hangs[t - beat] ??= then(t, 1)], turnOf(kill.feet).invert().multiply(turnOf(v.weapon)));
    if (at.length) knocks(r, { tick: T0 + beat, pos: at[0].toArray(), grinds: at.map(p => p.toArray()), name: 'clash', vol: .6, rate: death.shield ? .9 /* on wood */ : 1.3 }); };
  let laid = LAIDS.get(r); if (!laid) LAIDS.set(r, laid = new Map()); laid.set(slot, (tick, out) => { if (tick < T0) return; const p = fallen(r, kill, tick - T0), q = Q(), neck = neckOf(p); p.feet.decompose(V(), q, V()); q.multiply(Q().fromArray(p.row, Qs.chest)).toArray(out, 3); neck.addScaledVector(V().set(0, 1, 0).applyQuaternion(q), -.62).toArray(out, 0); });
  return kill;
}
/** From when on the blade draws light after it. It breaks through at 1: see swing in particles.ts. */
const TRAIL = -4;
/** The head leaves from where it sat, and lands when it lands from there. */
function severs(r: Recording, kill: Kill) {
  const { f, at, pair } = kill; f.acted = true; if (f.off === 'head') beheads(kill); else bleeds(r, kill);
  /** the edge of the blade four times a tick, well out from the hilt and at its point, one after the other */ const edge = Array.from({ length: 41 }, (_, i) => knightPose(Math.max(f.off === 'head' ? TRAIL : -2.25 /* nothing of it from while the sword is held over his head */, TRAIL + i / 4), pair).weapon).flatMap(m => [.5, 1].map(z => V().set(.042, 0, z).applyMatrix4(m).toArray())); knocks(r, { tick: at + 1, pos: edge[1], grinds: edge, name: 'swing', vol: 0, rate: f.off === 'head' ? 1 : .9 });
}
/** Three pulses out of the shoulder, each weaker than the last, and a few drops out of the arm. Then it only runs, into one pool under him and a small one there. */
const PULSES = [[7, .7], [14, .42], [23, .22]] as const;
function bleeds(r: Recording, kill: Kill) {
  const { f, at, pair, feet } = kill, { knight: a, victim: b } = pair, to = Math.atan2(b.x - a.x, b.z - a.z), body = () => kill.body ??= falling(r, kill), high = b.y, floor = (x: number, z: number, y: number) => floorUnder(r, at, x, z, Math.min(y, high + .35)), { at: from, pulses, flung } = deathOf(pair).bleeds ?? { at: 'shoulderL' as const, pulses: PULSES, flung: (to: number) => V().set(Math.sin(to) * .35 - Math.cos(to) * 1, -.45, Math.cos(to) * .35 + Math.sin(to) * 1) }, raw = JOINTS.indexOf(from) * 3;
  const his = (t: number) => { const b = body(); b.to(t); const j = jointsOf({ feet, row: b.rows[Math.min(t, b.rows.length - 1)] }), p = V().fromArray(j, raw), hangs = V().fromArray(j, raw + 3).sub(p).normalize(); return { p: p.clone().addScaledVector(hangs, .06) /* what is left of it hangs as the arm did */, out: p.sub(V().fromArray(j, 6)).setY(0).normalize().multiplyScalar(.85).add(V().set(0, .1, 0)) /* and it spurts out to that side */ }; };
  const its = (t: number) => { const b = body(); b.to(t); const [upper] = b.loose!.limb[Math.min(t, b.loose!.limb.length - 1)]; return { p: V().setFromMatrixPosition(upper), out: V().set(0, 1, 0).transformDirection(upper) }; };
  const key = at * 31 + kill.slots[1], shoulder = bleeder(key, at, his, floor, pulses, flung(to)), arm = bleeder(key + 7, at, its, floor, [[1, .12], [12, .08]]);
  f.cues = f.cues.filter(c => c[1] !== 'sever' || c[0] <= at + BEATS[2][0]); // heard as long as it pumps
  f.bleeds = tick => { const t = tick - at, spreads = (a: number, b: number) => 1 - (1 - clamp((t - a) / b, 0, 1)) ** 3, pools: [number, number, number, number][] = [], lie = (from: number, wide: number, long: number, of: typeof his) => { if (t <= from) return; const { p } = of(LIES); pools.push([p.x, floor(p.x, p.z, p.y + .3), p.z, wide * spreads(from, long)]); }; lie(20, .85, 32, his); lie(26, .2, 50, its); return { drops: [...shoulder(tick), ...arm(tick)], pools }; };
}
/** By when he and his arm lie. */
const LIES = 52;
function beheads({ f, at, pair }: Kill) {
  const p = victimPose(0, pair), K = pair.victim.tall, head = V().set(0, .08, .01).applyQuaternion(Q().fromArray(p.row, Qs.neck)).multiplyScalar(K), turn = Q(); p.feet.decompose(V(), turn, V()); head.applyQuaternion(turn).add(V().copy(neckOf(p)).add(V().set(0, -.1, 0).applyQuaternion(Q().copy(turn).multiply(Q().fromArray(p.row, Qs.chest))).multiplyScalar(K)));
  const [x, g, z, face] = f.at!, dx = head.x - x, dz = head.z - z, thud = f.cues.find(c => c[1] === 'thud' && c[2] === .34); f.up = (head.y - g) / K; f.from = [dx * Math.cos(face) - dz * Math.sin(face), dx * Math.sin(face) + dz * Math.cos(face)];
  // The blade shoves it along for a moment, and then it goes away from the one who struck it, a little to the side the edge goes to: right across it would fly past his chest and hands, and half way between the two it would come down where the body and the axe do.
  const { knight: a, victim: b } = pair, to = Math.atan2(b.x - a.x, b.z - a.z); f.seat = { way: to + .1, cut: to + Math.PI / 2, q: turn.multiply(Q().fromArray(p.row, Qs.head)).toArray() as [number, number, number, number], k: K };
  if (thud) thud[0] = at + Math.ceil(tossed(f, at, f.up * K, K).T * 60 - .5);
}
/** Who else stands or lies within reach of him at the tick of the cut, as lines from their feet to their heads and how thick they are: all of that is there already for whoever watches live. One who fell in such a scene of his own lies where that puts him. */
function others(r: Recording, at: number, [me, him]: Kill['slots'], { x, y, z }: Man): number[][] {
  const { down } = indexOf(r); return r.bodies.flatMap(o => { if (!o?.type || o.slot === me || o.slot === him) return []; const t = lyingAt(r, o.slot, at); if (!pose(r, o.slot, t, frameAt(r, t), pos)) return []; const fell = down.get(o.id) ?? Infinity, lies = fell < at; if (lies) LAIDS.get(r)?.get(o.slot)?.(fell + LIES, pos);
    if (Math.hypot(pos[0] - x, pos[2] - z) > 2.6 || Math.abs(pos[1] - y) > 2) return []; const up = V().set(0, 1, 0).applyQuaternion(Q().fromArray(pos, 3)); return [[pos[0] - .8 * up.x, pos[1] - .8 * up.y, pos[2] - .8 * up.z, pos[0] + .6 * up.x, pos[1] + .6 * up.y, pos[2] + .6 * up.z, lies ? .16 : .25]]; });
}
/** Gets the fall ready. It always comes out the same, however many ticks of it are worked out at once. */
function falling(r: Recording, { at, pair, f, slots }: Pick<Kill, 'at' | 'pair'> & Partial<Pick<Kill, 'f' | 'slots'>>): Body {
  const { victim: v, knight } = pair, death = deathOf(pair), { holds, held: [grips], shape, lies: flat } = death, start = death.pose(0, pair), high = v.y, tiles = new Map<number, number>(), moat = MOAT.water - .3;
  const ground = (x: number, z: number) => { const i = Math.round(x * 10), j = Math.round(z * 10), key = i * 65536 + j; let y = tiles.get(key); if (y === undefined) tiles.set(key, y = Math.max(moat, floorUnder(r, at, i / 10, j / 10, high + .35))); return y; };
  // Whatever stands higher than he could tread on is in his way: walls, steps and loose stones.
  const near = terrainAt(r, at).filter(({ c, h }) => c[1] - h[1] < high + 2 && Math.abs(c[0] - v.x) < h[0] + 2.5 && Math.abs(c[2] - v.z) < h[2] + 2.5), blocks = (masonry(r, v.x, high, v.z, at, true) ?? []).map(([x, y, z, a, b, c, q]) => { const s = Math.abs(Math.sin(q)), e = Math.abs(Math.cos(q)); return { c: [x, y, z], h: [a * e + c * s, b, a * s + c * e] }; });
  const solids = [...near, ...blocks].filter(b => b.c[1] + b.h[1] > high + .35).map(({ c, h }) => ({ c: [...c] as [number, number, number], h: [...h] as [number, number, number] })), upon = (x: number, z: number, y: number) => solids.reduce((low, { c, h }) => { const top = c[1] + h[1]; return top > low && y > top - .15 && Math.abs(x - c[0]) < h[0] && Math.abs(z - c[2]) < h[2] ? top : low; }, ground(x, z));
  const to = Math.atan2(v.x - knight.x, v.z - knight.z), side = Math.sin(to + Math.PI / 2), ahead = Math.cos(to + Math.PI / 2), low = V(), men = slots && death.sheds ? others(r, at, slots, v) : [], given = death.push(to), /** the arm that is off is the one with his weapon */ right = death.off === 'armR', off = right ? 1 : -1;
  const way = faller({ now: jointsOf(start), before: jointsOf(death.pose(-1, pair)), scale: v.tall, ...given, ground, solids, near: [...men.map(([a, , b, c, , d, wide]) => [a, b, c, d, wide, wide > .2 ? 1.5 : 1]), /* and not onto the one who struck him, nor where his arm and the sword come down */ [knight.x, knight.z, knight.x, knight.z, .35, 3], (right ? [1.1, 1.7] /* that flies further */ : [.8, 1.4]).flatMap(d => [v.x + off * side * d, v.z + off * ahead * d]).concat(.35, 3)] }), lies = lying(start, way, (x, z) => { low.set(x, 0, z).applyMatrix4(start.feet); return (ground(low.x, low.z) - high) / v.tall; }, death.sheds && .03);
  // The axe hangs in the hand until that opens, and a sword stays as that has it.
  const rows = [start.row], axe: T.Matrix4[] = [], rel = handOf(start, 'R').invert().multiply(start.weapon), K = V().setScalar(v.tall), base = turnOf(start.feet), hung = death.hangs?.bind(death, pair), still = hung && base.clone().multiply(hung(0)).invert(), loose = f && death.sheds?.(pair, upon); let goes: Dropping | undefined, knelt = false, fell = false, slapped = false, rang = false; let struck = false;
  // It misses him as he goes down, the legs of the one who struck him, and by a long way the head.
  const rolls = f && !loose && tossed(f, at + 200, f.up! * v.tall, v.tall), rolled = rolls ? [[rolls.x, high, rolls.z, rolls.x, high + .1, rolls.z, 1.02]] : [], /** where that is on its way there */ heads = (t: number) => { if (!f || loose) return []; const h = tossed(f, at + t, f.up! * v.tall, v.tall); return [[h.x, h.y, h.z, h.x, h.y + .1, h.z, .18 * v.tall]]; }, legs = jointsOf(knightPose(6, pair)), /** and his sword, if nothing calls him away: what does is not known yet */ steel = (t: number) => { const { weapon } = knightPose(t, { ...pair, walk: undefined }); return [...V().set(0, 0, .1).applyMatrix4(weapon), ...V().set(0, 0, 1.17).applyMatrix4(weapon), .03]; }, line = (j: Float32Array, a: number, b: number, wide: number) => [...j.subarray(a * 3, a * 3 + 3), ...j.subarray(b * 3, b * 3 + 3), wide], known: number[][][] = [], lines = (t: number) => { way.to(t); const j = way.all[t]; return known[t] ??= [line(j, 0, 2, .16), right ? line(j, 3, 6, .13) : line(j, 3, 4, .11), ...loose && !right ? [line(j, 3, 6, .13)] /* that arm is off, and his shoulders are as wide as ever */ : [line(j, 6, 7, .16), line(j, 7, 8, .16)], ...t > holds + 5 && !right ? [line(j, 4, 5, .16)] : [] /* the hand it left */, line(j, 9, 10, .16), line(j, 10, 11, .14), line(j, 12, 13, .16), line(j, 13, 14, .14), line(legs, 9, 10, .1), line(legs, 10, 11, .09), line(legs, 12, 13, .1), line(legs, 13, 14, .09), ...loose ? [steel(t), ...men] : [], ...heads(t), ...rolled]; }, clear = (t: number) => lines(t + holds);
  /** What came off, all of it at once or `few` tries of it at a time, and when that is heard. */
  const drops = (few?: number) => { if (!loose || struck) return true; if (!loose.to(lines, few)) return false; struck = true; if (loose.hits.flat) f!.cues.push([at + loose.hits.flat.tick, 'knock', .24, .62]); for (const [what, cue, vol] of [['limb', 'thud', .3], ['shield', 'knock', .4]] as const) { const hit = loose.hits[what], c = hit && f!.cues.find(c => c[1] === cue); if (!hit || !c) continue; c[0] = at + hit.tick; knocks(r, { tick: at + hit.tick, pos: [hit.x, hit.y, hit.z], name: what, vol, rate: 1 }); } return true; };
  return { rows, axe, loose, falls() { const n = way.all.length; if (!loose) { if (n > 34 + holds) return true; way.to(n + 5); return false; } if (n <= 48 + 24) for (let t = n; t < n + 6; t++) lines(t); /* the sword looks further ahead than the arm */ return n > 48 && drops(2); }, to(tick, few) {
    while (rows.length <= Math.min(tick, FALLS)) rows.push(lies.next().value);
    if (loose?.weapon) { if (!few) drops(); if (struck) for (let i = axe.length; i <= Math.min(tick, holds + DROPS); i++) axe.push(loose.weapon[Math.min(i, loose.weapon.length - 1)]); } else
    for (let i = axe.length; i <= Math.min(tick, holds + DROPS); i++) if (i > holds) { const as = (m: T.Matrix4) => (flat ? m.clone().multiply(flat) : m).elements; goes ??= dropper({ shape, from: as(axe[holds]), before: as(axe[holds - 1]), ground: upon, slips: loose ? [Math.sin(to) * 3.5 + side * 2.4, Math.cos(to) * 3.5 + ahead * 2.4] /* the blow that throws him back throws that as well, and out on the side of the hand */ : [Math.sin(to) * .3 + side * 3, Math.cos(to) * .3 + ahead * 3], clear }); if (few && !goes.seeks?.(few)) break; goes.to(i - holds); const m = M().fromArray(goes.all[i - holds]); axe.push(flat ? m.multiply(flat.clone().invert()) : m); }
      else { const p = V(), q = Q(); handOf({ feet: start.feet, row: rows[i] }, 'R').multiply(rel).decompose(p, q, V()); if (hung) { const grip = V().set(0, 0, grips * v.tall); p.add(V().copy(grip).applyQuaternion(q)); q.premultiply(base.clone().multiply(hung(i)).multiply(still!)); p.sub(grip.applyQuaternion(q)); /* its head goes on down round the hand */ } if (loose && i) { /* a sword turns in the grip as that goes slack, and its point sinks away from him: with the wrist it would whip through his own body */ const q0 = turnOf(axe[0]); q.copy(Q().setFromUnitVectors(V().set(0, 0, 1).applyQuaternion(q0), V().set(side * .75, -.66, ahead * .75).normalize())); q.copy(Q().slerp(q, i / 13)).multiply(q0); } axe.push(M().compose(p, q, K)); }
    if (f && !knelt && way.all.length > way.knees) { knelt = true; const j = way.all[way.knees], k = [JOINTS.indexOf('kneeR'), JOINTS.indexOf('kneeL')].sort((a, b) => j[a * 3 + 1] - j[b * 3 + 1])[0] * 3; knocks(r, { tick: at + way.knees, pos: [j[k], ground(j[k], j[k + 2]), j[k + 2]], name: 'knees', vol: .3, rate: 1.15 }); }
    if (f && way.hit && !fell) { fell = true; const { tick, x, y, z, speed } = way.hit; knocks(r, { tick: at + tick, pos: [x, y, z], name: 'thud', vol: clamp(.22 * speed, .4, .9), rate: .8 }); const n = tick - (given.drags ? SITS : HIPS_FIRST), j = way.all[n]; if (n > way.knees + 2) knocks(r, { tick: at + n, pos: [j[0], ground(j[0], j[2]), j[2]], name: 'hips', vol: .4, rate: .95 }); if (given.drags) knocks(r, { tick: at + tick + WHIPS, pos: (([a, b, c]) => [a, ground(a, c), c] as [number, number, number])([...way.all[tick].subarray(6, 9)]), name: 'hand', vol: .3, rate: .7 }); knocks(r, { tick: at + tick + SLAPS, pos: [x, y, z], name: 'chest', vol: .45, rate: .9 }); }
    if (f && way.hit && !slapped && way.all.length > way.hit.tick + SLAPS + 1) { slapped = true; const n = way.hit.tick + SLAPS + 1, j = way.all[n], k = [JOINTS.indexOf('handR'), JOINTS.indexOf('handL')].sort((a, b) => Math.hypot(j[b * 3] - way.hit!.x, j[b * 3 + 2] - way.hit!.z) - Math.hypot(j[a * 3] - way.hit!.x, j[a * 3 + 2] - way.hit!.z))[0] * 3; knocks(r, { tick: at + n, pos: [j[k], ground(j[k], j[k + 2]), j[k + 2]], name: 'hand', vol: .15, rate: 1.5 }); }
    if (f && axe.length > holds + 1 && goes?.hit && !rang) { rang = true; const iron = f.cues.find(c => c[1] === 'clash'); if (iron) iron[0] = at + holds + goes.hit.tick; const { x, y, z } = goes.hit; knocks(r, { tick: at + holds + goes.hit.tick, pos: [x, y, z], name: 'iron', vol: .3, rate: 1.3 }); }
    drops(few && 0);
  } };
}
/** How the body lies `t` ticks after the cut, and the axe. */
function fallen(r: Recording, k: Kill, t: number): Posed {
  const { rows, axe, loose, to } = k.body ??= falling(r, k), { holds } = deathOf(k.pair); to(Math.ceil(t) + 6 /* sounds come before the picture they belong to */);
  const i = clamp(t, 0, FALLS), n = Math.min(FALLS - 1, Math.floor(i)), a = clamp(t, 0, holds + DROPS), m = Math.floor(a), s = V().setFromMatrixScale(axe[m]);
  const p: Posed = { feet: k.feet, row: i === n ? rows[n] : between(rows[n], rows[n + 1], i - n), weapon: a === m ? axe[m].clone() : mixed(axe[m], axe[m + 1], a - m).scale(s) };
  if (loose) { const at = (all: T.Matrix4[]) => { const c = clamp(t, 0, all.length - 1), n = Math.floor(c); return c === n ? all[n].clone() : mixed(all[n], all[n + 1], c - n).scale(V().setFromMatrixScale(all[n])); }; p.shield = at(loose.shield); p.limb = loose.limb[0].map((_, i) => at(loose.limb.map(b => b[i]))); }
  // ponytail: when what he lies on goes from under him he sinks straight down with the body the battle has. A second fall would look better.
  const b = r.bodies[k.slots[1]], tick = Math.min(k.at + t, b.died - 1); if (t > 60 && pose(r, b.slot, tick, frameAt(r, tick), pos)) { const deep = V().fromArray(p.row, 0).applyMatrix4(p.feet).y - pos[1] - .35; if (deep > 0) { p.feet = p.feet.clone(); p.feet.elements[13] -= deep * smoothstep(t, 60, 80); for (const m of [p.weapon, p.shield, ...p.limb ?? []]) if (m) m.elements[13] -= deep * smoothstep(t, 60, 80); } }
  return p;
}
/** How far on he is in it at a tick when he leaves from `a` on: he comes to rest there and goes straight to what is next. If he brought his sword back first, that would go one way round and his chest the other. */
const rests = (t: number, a: number) => t < a ? t : a + soft(t - a, 4), /** and his feet go on */ strides = (p: Pair, t: number, a: number) => { const on = rests(t, a); return knightPose(on, p, t - on); };
/** How much of the way back his sword only comes up in, from where it was down beside what fell there. */
const lifts = (p: Pair) => blowOf(p).down ? .2 : 0;
/** From when to when he goes back to what the battle has him do: at his leisure, or as soon as that cannot wait. Every reason is known a dozen ticks before it counts, live as well. */
function leavesAt(r: Recording, idx: Index, { at, slots: [me], pair }: Kill, tick: number): [number, number] {
  const { knight: k } = pair, { down } = blowOf(pair);   let from = at + HOLD, to = at + LAST; const give = (a: number, b: number, least = down ? 11 /* not through what falls there */ : 8) => { a = Math.max(a, at + least); if (a < from) { from = a; to = Math.max(b, a + 18); } }, until = Math.min(to, tick + 18), turns = (t: number, i: number) => pose(r, me, t, i, pos) ? Math.atan2(2 * (pos[3] * pos[5] + pos[6] * pos[4]), 1 - 2 * (pos[3] ** 2 + pos[4] ** 2)) : 0, faced = turns(at, frameAt(r, at));
  const dies = idx.down.get(r.bodies[me].id); if (dies !== undefined && dies <= until) { const f = fateAt(r, r.bodies[me].id, dies); from = Math.min(from, Math.max(dies - 12, at + 2)); to = f?.off || f?.half || f?.flung || f?.flat ? dies : Math.max(dies, from + 14); } /* from then on he is one of the dead. Killed right after his own blow he goes over into that as he falls: in two ticks he would jump there */
  for (let i = since(idx.exchanges, at + 3); i < idx.exchanges.length && idx.exchanges[i].tick <= until; i++) { const e = idx.exchanges[i]; if (e.from === me && e.result === 'windup') give(e.tick - 12, e.tick + 4); else if (e.to === me && e.result !== 'windup') give(e.tick - 10, e.tick); }
  for (let i = frameAt(r, at + 3); i < r.frames.length && r.frames[i].tick <= until; i++) { const t = r.frames[i].tick; if (!pose(r, me, t, i, pos)) break; const code = Math.floor(pos[8] + 1e-3); if (code !== ANIM.move && code !== ANIM.strike && code !== ANIM.shield) { give(t - 12, t + 2); break; } if (Math.hypot(pos[0] - k.x, pos[2] - k.z) > .35 || t > at + 40 && Math.abs(off(turns(t, i), faced)) > 30) give(at + WALKS, at + WALKS + 20); }
  return [from, to];
}

/** All of this once with nobody there, a little every picture. The first one of a battle is slow, as the browser has not got to know the work yet, and that would show at the first blow. */
function* practises(r: Recording): Generator<void> {
  const knight: Man = { x: 0, y: 0, z: 0, yaw: 0, tall: 1.09 }, victim: Man = { x: 0, y: 0, z: 1.05, yaw: 180, tall: 1.06 }; for (let i = 0; i < 120; i++) { knightPose(i % 40 - 16, { knight, victim, neck: V(), aim: [0, 0], high: 0, near: 0, inn: 0, by: 0 }); const v = victimPose(-i % 16, { knight, victim }); joined(v, v, true, AXEMAN.held, true, .5, .5, .5, [.5, .5]); if (i % 3) yield; }
  for (const x of [0, .1, .2]) { const pair = pairUp(knight, { ...victim, x }); yield; if (!pair) return; waysOf(knightPose(20, pair), [-16, -13, -10, -7, -4, -1].map(t => [knightPose(t, pair), ...joins(t, false)])); yield; const body = falling(r, { at: r.frames[0].tick, pair }); for (let t = 0; t <= 120; t += 2) { body.to(t); yield; } }
}
let practice: Generator<void> | undefined, /** how often drawing somebody unseen has been practised */ drills = 0;
const killsOf = (r: Recording) => { let k = kills.get(r); if (!k) kills.set(r, k = { all: new Map(), late: new Set(), seen: new Map() }); return k; };
/** How somebody stands as the death at `T0` begins. */
function glance(r: Recording, slot: number, T0: number, peek: Peek) { const { seen } = killsOf(r), key = `${slot}:${T0}`; let d = seen.get(key); if (!d) { d = peek(slot, T0 + FROM, T0, T0); if (d) seen.set(key, d); } return d; }
/** Finds every such death that shows at a tick, and how the two stood: before anybody is drawn, since `peek` draws people itself. */
export function readies(r: Recording, idx: Index, tick: number, peek: Peek) {
  if (practice || r.bodies.some(b => b?.type === 'knight')) (practice ??= practises(r)).next();
  if (drills < 150) { const s = r.bodies.findIndex(b => b?.type === ['knight', 'axeman', 'footman', 'shield'][drills % 4] && b.born < tick && tick < (idx.down.get(b.id) ?? Infinity)); if (s >= 0 && peek(s, tick, tick, tick)) drills++; }
  const { all, late } = killsOf(r); for (const f of late) if (tick < f.tick + FROM) { late.delete(f); all.delete(f); }
  for (const w of r.wounds ?? []) {
    if (w.tick > tick - FROM + 2 || w.tick > r.frames[r.frames.length - 1].tick /* live, how they stood then is not here yet */) break; if (!w.last || w.how !== 'cut' || w.part !== endOf(r.bodies[idx.slot.get(w.id) ?? -1]?.type)?.off || idx.down.get(w.id) !== w.tick) continue;
    if (w.tick > tick - FROM) { const s = idx.slot.get(w.tick > tick - FROM + 1 ? w.by ?? '' : w.id); if (s !== undefined && !endOf(r.bodies[s].type) === w.tick > tick - FROM + 1) glance(r, s, w.tick, peek); continue; } // one of them a picture, since it takes a while
    const n = all.size, k = prepared(r, idx, w.id, peek), t = tick - w.tick; if (!k) continue; while (k.meets && t > FROM) { k.meets(); if (t < FROM + 3) break; } if (t < FROM + 3) continue;
    if (t > 0 && t < LAST) { const [a, b] = leavesAt(r, idx, k, tick), half = Math.round((a + b) / 2); if (tick > a - 4 && k.back?.at !== half) { const d = peek(k.slots[0], half, w.tick, a + 12); k.back = { at: half, ways: d && waysOf(d, [0, .2, .4, .6, .8, 1].map(u => [strides(k.pair, lerp(a, b, u) - w.tick, a - w.tick), 1 - softly(u, lifts(k.pair), 1), 1 - softly(u, 0, 1)]), true) }; continue; } }
    // The fall is worked out a few ticks a picture from the start on, so that none waits for it.
    if (n === all.size && t < FALLS) if (k.body) { if (k.body.falls() || t > -4) k.body.to(k.body.rows.length + 3, 2); } else k.body = falling(r, k);
  }
}
/** Part of the way from how he was drawn to how he is to be, weapon, hands and all. */
function joined(was: Posed, is: Posed, starts: boolean, held: Death['held'], dies: boolean, w: number, turn: number, grips: number, steps: number[], way?: Ways, /** and he lifts his sword over the one who falls there, where it was down */ low = false, first?: T.Quaternion, /** how far behind his shield his fist is */ behind = .115): { p: Posed; from: Posed } {
  const from = { feet: is.feet, row: seenFrom(was, is.feet), weapon: was.weapon }, p: Posed = { feet: is.feet, row: between(from.row, is.row, w, steps, starts ? w : 1 - (1 - w) ** 2 /* his eyes stay on what lies there while he turns */, starts ? undefined : way?.[3]), weapon: M() }, grip = (m: T.Matrix4, i: 0 | 1) => V().set(0, 0, held[i]!).applyMatrix4(m), hand = (d: Posed, s: 'R' | 'L') => V().setFromMatrixPosition(handOf(d, s));
  // The weapon goes with the right hand, and the left one stays on it if it was there and is to be there. Each of the two turns as one with it.
  // When he leaves he carries it round with his chest, or the one could go to his left and the other to his right, and the blade through him.
  p.weapon.compose(V(), first ? Q().slerp(first, 1 - turn).multiply(turnOf(is.weapon)) : starts ? swings(turnOf(was.weapon), turnOf(is.weapon), turn, way?.[0]) : chestOf(p).multiply(swings(borne(from), borne(is), turn, way?.[0])), V().setFromMatrixScale(was.weapon)); p.weapon.setPosition(hand(p, 'R').sub(grip(p.weapon, 0)));
  if (low) { const at = V().setFromMatrixPosition(p.weapon), K = p.feet.getMaxScaleOnAxis(), had = V().set(0, 0, 1).transformDirection(p.weapon), turn = Q().setFromUnitVectors(had, clears(V().copy(had), 0, 1, lerp(Math.min(had.y - .3, (.07 - (at.y - p.feet.elements[13]) / K) / 1.17), .75, smoothstep(1 - w, 0, .18) * (1 - smoothstep(1 - w, .5, 1))))); p.weapon.premultiply(M().makeRotationFromQuaternion(turn)).setPosition(at);
    const j = jointsOf(p), way = V().set(0, 0, 1).transformDirection(p.weapon), chest = chestOf(p), was = way.clone(), front = V().set(0, 0, 1).applyQuaternion(chest), back = .3 - way.dot(front);
    way.addScaledVector(front, (back + Math.hypot(back, .1)) / 2 * smoothstep(1 - w, .12, .4) * (1 - smoothstep(1 - w, .8, 1))).normalize(); /* it goes round before him and not behind his head */ spares(at, way, front, [V().fromArray(j, 0), V().set(0, .22, 0).applyQuaternion(chest).add(V().fromArray(j, 6)), .2], [V().fromArray(j, 9), V().fromArray(j, 18), .15]); p.weapon.premultiply(M().makeRotationFromQuaternion(Q().setFromUnitVectors(was, way))).setPosition(at); }
  const on = (d: Posed) => 1 - smoothstep(hand(d, 'L').distanceTo(grip(d.weapon, 1)), .03, .2), both = held[1] === undefined ? 0 : lerp(on(from), on(is), w); if (both > 0) reaches(p, 'L', hand(p, 'L').lerp(grip(p.weapon, 1), both));
  if (was.shield && is.shield) { p.shield = mixed(was.shield, is.shield, grips).scale(V().setFromMatrixScale(is.shield)); const hold = V().set(0, 0, -behind).applyMatrix4(p.shield); reaches(p, 'L', hold); p.shield.setPosition(V().setFromMatrixPosition(p.shield).add(V().setFromMatrixPosition(handOf(p, 'L')).sub(hold))) /* and it stays in the fist, however far that gets */; }
  const ground = turnOf(p.feet).invert().multiply(turnOf(p.weapon)); for (const [s, i] of [['R', 1], ['L', 2]] as const) if (s === 'R' || !p.shield) ground.clone().multiply(swings(fist(from, s), fist(is, s), grips, way?.[i])).toArray(p.row, Qs[`ha${s}`]);
  return { p, from };
}
/** What to draw instead of how somebody is drawn anyway, if this is one of the two: `w` is how much of it, and `bare` the ordinary pose he would have, asked for only when that shows. */
export interface Taken extends Posed { w: number; /** when the cut is */ at: number; /** the end of the one who dies */ fate?: Fate; /** where the bones come from and how far they have left that */ bones?: T.Matrix4[]; k: number; /** the arm with his shield, on him or off: what is off without it is in `limb` */ arm?: T.Matrix4[]; /** where on it the right hand has the weapon */ grip?: number }
export function beheading(r: Recording, idx: Index, slot: number, tick: number, /** without this death and those after it */ bare: (before: number) => Drawn | undefined, before = Infinity): Taken | undefined {
  const all = kills.get(r)?.all, me = r.bodies[slot], death = endOf(me.type), down = idx.down.get(me.id) ?? Infinity; if (!all) return; let k: Kill | null | undefined;
  if (death) { if (tick < down + FROM || before <= down) return; const f = fateAt(r, me.id, Math.max(tick, down)); k = f && all.get(f); }
  else for (let i = since(r.events, tick - LAST); i < r.events.length && r.events[i].tick <= tick - FROM; i++) { const e = r.events[i], f = e.type === 'down' && e.tick < before && idx.down.get(e.id) === e.tick && fateAt(r, e.id, e.tick), next = f && all.get(f); if (next && next.slots[0] === slot) k = next; }
  if (!k) return; const t = tick - k.at, dies = slot === k.slots[1], n = dies ? 1 : 0; let is: Posed, w = into(t, dies ? k.pair.victim.low : 0, k.pair.death), [turn, grips] = joins(t, dies, dies && death!.held[1] === undefined, k.pair.death?.beat), way: Ways | undefined = k.ways[n], steps = stepped(t, { death: k.pair.death, stood: k.stood }, n);
  const arms = (p: Posed) => p.shield && { arm: death?.off === 'armR' ? armOf(p, death.shuts?.(t)) : p.limb ?? armOf(p) }; if (dies) is = t < 0 ? death!.pose(t, k.pair) : fallen(r, k, t);
  else {
    if (t >= LAST) return;
    if (t > 0) { const [a, b] = leavesAt(r, idx, k, tick), u = clamp((tick - a) / (b - a), 0, 1); if (u >= 1) return; w = 1 - softly(u, 0, 1); turn = 1 - softly(u, lifts(k.pair), 1); grips = 1 - softly(u, 0, .8) /* his hands are back on it as they were before the sword is all the way round, or they would turn twice as fast */; way = k.back?.ways; steps = [clamp(1 - u / .6, 0, 1), clamp((1 - u) / .6, 0, 1)]; /* one foot after the other */ is = strides(k.pair, t, a - k.at); } else is = knightPose(t, k.pair);
  }
  const fate = dies && t >= 0 ? k.f : undefined; const shy = dies && t < 0 ? smoothstep(t, FROM, FROM + 4) * (1 - smoothstep(t, -4, -1)) : 0; if (w >= 1 && grips >= 1) return { ...shies(is, shy, false, death ?? AXEMAN), ...arms(is), w, fate, k: 1, at: k.at };
  let was = bare(k.at); if (!was) return;
  // How he is drawn anyway depends a little on what was drawn before. What he comes out of turns into how he stood at the start, which does not.
  if (t < 0) { const s = k.stood[n]; if (!dies && blowOf(k.pair).down) was = { ...was, weapon: nearer(was.weapon, s.weapon) }; const u = clamp((t - FROM) / (blowOf(k.pair).down ? 2.5 /* before the other foot goes */ : 6), 0, 1), c = smoothstep(u, 0, 1); was = { feet: was.feet, row: between(was.row, seenFrom(s, was.feet), c, [u, u]), weapon: M().compose(V(), swings(turnOf(was.weapon), turnOf(s.weapon), c), V().setFromMatrixScale(was.weapon)).setPosition(V().setFromMatrixPosition(was.weapon).lerp(V().setFromMatrixPosition(s.weapon), c)), shield: was.shield && s.shield && mixed(was.shield, s.shield, c).scale(V().setFromMatrixScale(was.shield)), bones: was.bones.map((b, i) => mixed(b, s.bones[i], c).scale(V().setFromMatrixScale(b))) }; }
  const { p, from } = joined(was, is, t < 0, dies ? death!.held : HELD, dies, w, turn, grips, steps, way, !dies && t > 0 && blowOf(k.pair).down, dies && t < 0 ? k.first : undefined, k.pair.death?.grips); shies(p, shy, dies && t < BEAT, death ?? AXEMAN); return { ...p, ...arms(p), w, fate, bones: carried(was.bones, from, p), k: smoothstep(w, 0, .25), grip: (dies ? death!.held : HELD)[0], at: k.at };
}
/** The bones he comes from, with the hands turned as they have been since. */
function carried(bones: T.Matrix4[], from: Posed, to: Posed) {
  const out = bones.map(b => b.clone()); for (const [s, hand, fingers] of [['R', SLOT.haR, 12], ['L', SLOT.haL, 13]] as const) { const at = V().setFromMatrixPosition(bones[hand]), by = M().makeRotationFromQuaternion(turnOf(handOf(to, s)).multiply(turnOf(handOf(from, s)).invert())).setPosition(at).multiply(M().makeTranslation(-at.x, -at.y, -at.z)); out[hand].premultiply(by); out[fingers].premultiply(by); } return out;
}
/** people.ts leaves the left hand of the two open. Shuts it round the weapon as far as it lies on that: the hand itself and then the fingers, out of their bones. */
export function shutsLeft(bones: T.Matrix4[], weapon: T.Matrix4, type: string): T.Matrix4[] {
  const [, on] = endOf(type)?.held ?? HELD; if (on === undefined) return bones;
  const hand = bones[SLOT.haL], at = V().set(0, 0, on).applyMatrix4(weapon), k = 1 - smoothstep(V().set(0, -FA, 0).applyMatrix4(bones[SLOT.faL]).distanceTo(at) / V().setFromMatrixScale(hand).x, .03, 1.1), turn = (by: number) => M().makeRotationZ(-by);
  if (k > 0) { hand.multiply(turn(-.17)).multiply(M().makeTranslation(.029 * k, -.022 * k, 0)).multiply(turn(lerp(.17, 1.24, k))); bones[13].copy(hand).multiply(M().makeTranslation(0, -.045, 0)).multiply(turn(lerp(.18, 1.29, k))); } return bones;
}
