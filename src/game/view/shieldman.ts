// A knight takes the shield arm off a footman: how both of them move for it up to the cut, and the knight after it. The scene around that is in headsman.ts, what falls in shorn.ts.
// The sword comes down on the rim of the shield and stops there (HITS to OFF), then drives that down before it (DRIVES), and his shoulder, his chest and a foot go with it. It springs up over
// the knight's head in one arc while he hauls sword and shield up again, and comes straight down on the outside of him, through the shoulder at 0. Sides, heights and turns are as in headsman.ts.
import * as T from 'three';
import { arm, bones, boot, clamp, curve, EDGE, FROM, ground, jointsOf, lerp, M, MEET, off, pointing, shock, smoothstep, stand, step, trunk, turned, upright, V, written, ROOM, type Blow, type Boot, type Death, type Pair, type Posed } from './posing.ts';
import { push, sheds, SWORD } from './shorn.ts';

/** The knight's hips, chest and hand: a short blow onto the shield, up over his head off that, and all of him down behind the sword. He brakes it low before him, over bent knees, and comes up slowly. */
const HIPS = curve([// tick, x y z, turn bend lean
  [-16, -.03, .765, -.04, -36, 4, 0], [-12.5, -.03, .775, -.08, -36, 0, 1], [-9, -.02, .712, -.05, -16, 9, 0], [-8, -.01, .665, .01, -9, 15, 0], [-7.3, -.005, .66, .01, -11, 14, 0], [-6.1, -.02, .69, -.05, -20, 8, 2], [-4.9, -.045, .735, -.115, -30, 0, 4], [-3.7, -.055, .755, -.15, -34, -4, 4], [-2.6, -.035, .75, -.08, -26, 0, 3], [-1.3, 0, .715, .03, -8, 8, 0], [0, .02, .675, .09, 5, 15, -2], [1.5, .03, .625, .165, 14, 22, -3], [3.5, .035, .565, .16, 20, 20, -2], [5.5, .035, .54, .145, 22, 19, 0], [8, .045, .545, .165, 25, 18, 0], [11, .04, .565, .165, 24, 15, 0],
  [15, .025, .60, .14, 17, 13, 0], [19, .01, .64, .11, 10, 11, 0], [24, 0, .68, .085, 3, 9, 1], [32, 0, .735, .06, -4, 5, 1], [45, 0, .765, .035, -12, 3, 1], [60, -.01, .755, .015, -18, 5, 1], [70, -.03, .785, 0, -26, 3, 0], [84, -.02, .79, 0, -30, 2, 0]]), CHEST = curve([// tick, turn bend lean
  [-16, -50, 3, 2], [-12.5, -48, -6, 3], [-9, -16, 13, -1], [-8, -7, 24, -3], [-7.3, -8, 24, -3], [-6.1, -20, 10, 1], [-4.9, -34, -5, 4], [-3.7, -42, -13, 5], [-2.6, -34, -8, 4], [-1.3, -12, 9, 0], [0, 3, 21, -3], [1.2, 10, 31, -4], [2.6, 18, 36, -5], [4.2, 22, 36, -5], [6, 25, 33, -5], [9, 30, 28, -4], [12, 29, 24, -3], [15, 23, 21, -2], [19, 15, 17, -1], [24, 7, 13, 0], [32, -2, 7, 0], [45, -10, 5, 1], [60, -14, 8, 1], [66, -20, 8, 1], [73, -27, 5, 1], [84, -30, 4, 1]]);
const GRIP = curve([// tick, x y z, elbows
  [-16, -.13, .50, .29, .5], [-14.2, -.10, .67, .22, .8], [-12.5, -.08, .80, .19, .9], [-9, -.03, .53, .33, .5], [-8.2, -.05, .47, .36, .45], [-7.4, -.06, .41, .36, .4], [-6.9, -.06, .40, .35, .45], [-6.1, -.065, .45, .32, .5], [-5.3, -.065, .55, .28, .65], [-4.5, -.06, .67, .23, .8], [-3.7, -.05, .79, .17, .95], [-2.9, -.05, .89, .13, 1], [-2.2, -.06, .92, .15, 1], [-1.5, -.075, .83, .27, .8], [-.8, -.085, .67, .40, .6], [0, -.08, .53, .43, .5], [1, -.12, .545, .43, .45], [2.2, -.18, .41, .42, .3], [4, -.20, .30, .40, .2], [7, -.22, .23, .37, .1], [10, -.23, .19, .34, .1], [13, -.215, .185, .33, .1], [17, -.17, .21, .36, .1], [22, -.12, .24, .38, .1], [30, -.08, .25, .37, .1], [45, -.09, .22, .35, .1], [62, -.10, .20, .34, .1], [84, -.10, .20, .34, .1]]);
/** The sword, from where it is at 0: there it points right at the shoulder (pairUp), from a little below, and is turned as much more the nearer to that it is. More than 90 up is back over his head. It stays in the arm for a tick before it is through, and later he lifts the point on his own right side before he turns back, so that nothing of it goes over the one who fell. */
const BLADE = curve([[-16, -14, 66], [-14.2, -14, 90], [-12.5, -9, 104], [-10.7, -8, 88], [-9, -17, 44], [-8.2, -32, 17], [-7.4, -41, -3], [-6.9, -43, -9], [-6.1, -42, 3], [-5.3, -37, 28], [-4.5, -27, 51], [-3.7, -16, 75], [-2.9, -8, 95], [-2.2, -4, 101], [-1.5, -3, 80], [-.8, -2, 38], [0, 0, 0], [1, -7.5, 3], [2, -30, -34], [3, -39, -49], [4.5, -43, -53], [7, -48, -54], [10, -55, -50], [13, -61, -42], [16, -63, -31], [20, -60, -13], [25, -54, 10], [31, -46, 32], [40, -38, 46], [52, -32, 50], [66, -30, 50], [80, -34, 47], [97, -40, 45], [116, -38, 46]]);
/** When the sword meets the shield, a little sooner than it would an axe, and when it leaves it: so it has time to spring up off that, to stand over his head where all can see it, and to come down. */
const HITS = -12, /** for how long it stands there */ STANDS = 1, OFF = HITS + STANDS, /** and for how many ticks more it lies on the rim and drives that down before it */ DRIVES = 3;
/** Which tick of the curves of both shows at a tick. */
const strikes = (t: number) => t < HITS ? lerp(FROM, MEET, (t - FROM) / (HITS - FROM)) : t < OFF ? MEET : t < 0 ? lerp(MEET, 0, (t - OFF) / -OFF) : t;
const DOWN: Blow = { hips: HIPS, chest: CHEST, grip: GRIP, blade: BLADE, jolt: .8, down: true, feet(t, { p, r0, l0, r1, l1, rear, fore }) {
  // His front foot goes in with the blow and comes back after it, the rear one stays where it is, on the ball. From CAUGHT on he walks (walks in headsman.ts).
  const { inn, by } = p, hold = rear.z + inn, drive = smoothstep(t, -5, 0), past = Math.min(.24 + inn, (p.room ?? 9) - ROOM); let r = Math.hypot(r0.x - rear.x, r0.z - hold) > .06 ? step(r0, t, FROM, MEET, rear.x, hold, rear.yaw, .05) : r0; r = { ...r, yaw: r.yaw + 20 * drive, heel: r.heel + 40 * drive - 20 * smoothstep(t, 3, 14) };
  let l = step(l0, t, -6.2, -.1, by + .12, past, -2, .06); l = step(l, t, 14, 24, by + .13, past - .24, -8, .06); r = step(r, t, 7, 15, rear.x, hold + .16, rear.yaw + 12, .025) /* what is left of the blow drags the rear one after him */; r = step(r, t, 27, 39, r1.x, r1.z, r1.yaw, .06); l = step(l, t, 42, 54, l1.x, l1.z, l1.yaw, .04); return [r, l, .44 + inn];
} };

/** The footman's hips and chest: he comes on behind his shield, the blow on that drives him into his knees and takes his left shoulder down after it, and he is on his way up again, that shoulder to the knight, as the sword comes. */
const SWAY = curve([// tick, x y z, turn bend lean, chest turn bend lean
  [-16, 0, .75, 0, 0, 5, 0, -4, 10, 0], [-12, 0, .738, .05, 2, 9, 0, 4, 15, 0], [-9, .005, .715, .03, 3, 8, -1, 2, 6, -2], [-8.1, .02, .69, .035, 0, 12, -4, -5, 17, -8], [-7.2, .04, .63, .03, -5, 17, -7, -14, 29, -15], [-6.3, .06, .585, .01, -9, 19, -9, -22, 34, -21], [-4.5, .09, .58, -.05, -10, 15, -9, -32, 27, -15], [-2.2, .085, .625, -.10, -8, 9, -5, -30, 15, -8], [0, .065, .645, -.13, -5, 5, -2, -24, 6, -1]]);
/** His face: on the sword all the time, up after it as it goes up, and away from it at the end. */
const FACE = curve([[-16, 0, 6, 0], [-12, 2, 4, 0], [-9, 0, -6, 0], [-6.3, -6, 14, -8], [-3.6, 2, -12, 2], [-1.5, -6, -6, 10], [0, -14, 2, 16]]);
/** His right hand, from his trunk, and which way his sword points: flung out as the shield goes down, and hauled up for a blow of his own, which he never gets to. */
const BLOW = curve([[-16, -.28, .30, .28, -8, 56], [-12, -.34, .50, .12, -16, 88], [-9, -.36, .53, .10, -20, 94], [-7.2, -.46, .42, .02, -46, 72], [-5.4, -.51, .27, -.10, -72, 40], [-3.6, -.50, .38, -.17, -86, 48], [-1.8, -.42, .60, -.12, -78, 84], [0, -.32, .72, -.02, -52, 112]]);
/** The middle of his shield, from his trunk, and which way it faces. */
const SHIELD = curve([[-16, .12, .37, .43, 4, 4], [-12, .18, .52, .43, 4, 18], [-9, .18, .57, .43, 8, 24], [-8.1, .26, .45, .40, 18, 18], [-7.2, .41, .29, .38, 30, 11], [-6.3, .52, .21, .36, 41, 0], [-5.4, .56, .12, .27, 53, -8], [-3.6, .63, .16, .17, 70, -8], [-1.8, .66, .25, .15, 77, -2], [0, .66, .33, .14, 78, 3]]);
/** How far behind the middle of the board his fist is. */
const GRIPS = .115, /** how far out the sword strikes it, on the rim */ RIM = .3, /** and how far round from its top that may be */ AROUND = Array.from({ length: 15 }, (_, i) => (i - 7) / 5);

/** The footman, up to the tick the blade is through. */
function shieldPose(t: number, { knight: k, victim: v, board }: Pick<Pair, 'knight' | 'victim' | 'board'>): Posed {
  t = clamp(t, FROM, 0); const u = strikes(t), hit = shock(t, 1, HITS), to = Math.atan2(k.x - v.x, k.z - v.z), feet = ground(v, to), low = v.low ?? 0, s = SWAY(u), face = FACE(u), b = BLOW(u), d = SHIELD(u), off0 = off(v.yaw, to);
  const right = boot(v, to, 0, { x: -.13, z: -.2, yaw: off0 - 40, up: 0, heel: 0 }), left = boot(v, to, 3, { x: .1, z: .2, yaw: off0 - 4, up: 0, heel: 0 }), both: [Boot, Boot] = [right, left], mid = [(right.x + left.x) / 2, (right.z + left.z) / 2];
  // The shield drags his left foot after it, and he gives way over the other one, which he sets back.
  both[1] = step(left, t, OFF, -5.5, left.x + .10, left.z - .10, left.yaw - 6, .07); both[0] = step(right, t, -5.5, -.5, right.x - .02, right.z - .14, right.yaw, .06);
  // and a man whose shield has to come further goes with it.
  const lean = clamp(t - HITS, 0, STANDS + DRIVES), n = Math.min(STANDS + DRIVES - 1, Math.floor(lean)), goes = board ? V().copy(board[n]).lerp(board[n + 1], lean - n).multiplyScalar(smoothstep(t, FROM, HITS) * (1 - smoothstep(t, OFF + DRIVES, OFF + DRIVES + 4))) : V();
  stand([s[0] + mid[0] + .4 * goes.x, s[1] - .05 * hit - .24 * low, s[2] + mid[1] + .4 * goes.z, s[3] + off0, s[4] + 10 * low, s[5]], turned(s[6] + off0 * lerp(1, .3, smoothstep(u, -14, -4)), s[7] + 9 * hit + 12 * low, s[8]), turned(face[0], face[1], face[2]), both);
  const way = pointing(b[3], b[4]), front = pointing(d[3], d[4]), at = trunk(d[0], d[1], d[2]);
  at.add(goes).x -= .4 * goes.x; at.z -= .4 * goes.z; at.y = Math.max(at.y, .33 * Math.hypot(front.x, front.z) + .02) /* its rim on the grass and no lower */;
  const turn = upright(front), hold = V().copy(at).addScaledVector(front, -GRIPS); arm('R', trunk(b[0], b[1], b[2]), way, 1, .2, 1); arm('L', hold, V().set(0, 1, 0).applyQuaternion(turn), 0, .1);
  // The board stays in the fist, however far that gets.
  at.add(bones.haL.p).sub(hold); const size = V().set(1, 1, 1); const flat = pointing(b[3] + 90, 0) /* as upright() has it, but it does not roll over where he points it past straight up */; return { feet, row: written(), weapon: M().makeBasis(flat, V().crossVectors(way, flat), way).setPosition(bones.haR.p).premultiply(feet), shield: M().compose(at, turn, size).premultiply(feet) };
}
/** Brings the rim of the shield under the edge for as long as that stays there: where the two are nearest each other as it comes, from one side of the top to the other, and well up the blade if it can be.
 * Where the shield would have to go too far for it the knight strikes flatter. */
function meets(p: Pair, both: (t: number) => [T.Matrix4, Posed]): T.Vector3[] {
  p.board = undefined; const shields = Array.from({ length: STANDS + DRIVES + 1 }, (_, i) => both(HITS + i)[1]), tries = (flat: number) => {
    p.flat = flat; const all: T.Vector3[] = [], at: T.Vector3[] = []; let where: number | undefined, most = 0;
    shields.forEach(({ shield, feet }, i) => {
      const sword = both(HITS + i)[0], inv = M().copy(sword).invert(), home = M().copy(feet).invert(); let least = 9, go = V(), on = V(), turn = 0;
      for (const a of where === undefined ? AROUND : i > STANDS ? AROUND.map(a => where! + a / 4) /* it slides along that as it goes down */ : [where]) { const rim = V().set(RIM * Math.sin(a), RIM * Math.cos(a), i < shields.length - 1 ? .01 : .03 /* as it springs off that, clear of the face */).applyMatrix4(shield!), z = clamp(V().copy(rim).applyMatrix4(inv).z, .28, 1), edge = V().set(EDGE, 0, z).applyMatrix4(sword), far = edge.distanceTo(rim) + .5 * Math.max(0, .4 - z); if (far < least) { least = far; on = edge; turn = a; go = V().copy(edge).applyMatrix4(home).sub(rim.applyMatrix4(home)); } }
      where = turn; most = Math.max(most, go.length()); all.push(go.clampLength(0, .4)); at.push(on);
    });
    return { all, at, most };
  };
  let hit = tries(0), flat = 0; for (let f = .15; hit.most > .16 && f <= (hit.most > .33 ? 1.4 : .9); f += .15) { const h = tries(f); if (h.most < hit.most - .01) { hit = h; flat = f; } }
  p.flat = flat; p.board = hit.all; return hit.at;
}
/** The joint his left arm hangs in. */
const shoulderOf = (p: Posed) => V().fromArray(jointsOf(p), 18);
export const FOOTMAN: Death = { type: 'footman', off: 'armL', tool: 'sword', shield: 'round', held: [0], pose: shieldPose, cut: shoulderOf, high: 1.2, blow: DOWN, meets, beat: HITS, acts: strikes, push, ...SWORD, sheds };
