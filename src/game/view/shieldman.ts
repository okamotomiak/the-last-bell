// A knight takes the shield arm off a footman: how both of them move for it up to the cut, and the knight after it. The scene around that is in headsman.ts, what falls in shorn.ts.
// The sword comes down on the rim of the shield and stops there (HITS to OFF), the shield is beaten down and out to his left, and while he sways after it the sword is over the knight's
// head already and comes straight down on the outside of him, through the shoulder at 0. Sides, heights and turns are as in headsman.ts.
import * as T from 'three';
import { arm, bones, boot, clamp, curve, EDGE, FROM, ground, jointsOf, LEANS, lerp, M, MEET, off, pointing, shock, smoothstep, stand, step, trunk, turned, upright, V, written, ROOM, type Blow, type Boot, type Death, type Pair, type Posed } from './posing.ts';
import { push, sheds, SWORD } from './shorn.ts';

/** The knight's hips, chest and hand: a short blow onto the shield, up over his head off that, and all of him down behind the sword. He brakes it low before him, over bent knees, and comes up slowly. */
const HIPS = curve([// tick, x y z, turn bend lean
  [-16, -.03, .765, -.04, -36, 4, 0], [-13, -.03, .765, -.08, -36, 1, 1], [-9, -.02, .712, -.05, -16, 9, 0], [-7.8, -.02, .70, -.03, -14, 11, 0], [-6, -.02, .73, -.05, -24, 3, 2], [-4.2, -.02, .762, -.05, -28, -2, 2], [-2.5, 0, .745, .0, -16, 5, 0], [0, .02, .675, .09, 5, 15, -2], [2, .03, .63, .14, 13, 20, -2], [5, .03, .605, .16, 18, 22, -1], [10, .02, .615, .15, 18, 19, 0],
  [18, .01, .66, .12, 13, 13, 0], [28, 0, .705, .08, 0, 9, 1], [45, 0, .735, .045, -12, 6, 1], [60, -.01, .755, .015, -18, 5, 1], [70, -.03, .785, 0, -26, 3, 0], [84, -.02, .79, 0, -30, 2, 0]]), CHEST = curve([// tick, turn bend lean
  [-16, -50, 3, 2], [-13, -46, -5, 3], [-9, -16, 13, -1], [-7.8, -12, 17, -2], [-6, -26, 2, 2], [-4.2, -38, -11, 4], [-3, -31, -7, 3], [-1.5, -14, 7, 0], [0, 3, 21, -3], [2, 12, 31, -4], [5, 17, 34, -4], [10, 18, 30, -3], [18, 15, 20, -1], [28, 2, 14, 0], [45, -10, 11, 1], [60, -14, 10, 1], [66, -20, 8, 1], [73, -27, 5, 1], [84, -30, 4, 1]]);
const GRIP = curve([// tick, x y z, elbows
  [-16, -.13, .50, .29, .5], [-13, -.09, .76, .20, .9], [-9, -.02, .58, .27, .5], [-7.8, -.03, .54, .32, .4], [-6, -.06, .74, .24, .8], [-4.2, -.05, .93, .14, 1], [-3, -.06, .90, .22, 1], [-1.5, -.09, .75, .37, .7], [0, -.10, .53, .43, .5], [1, -.10, .50, .43, .45], [2.4, -.09, .32, .43, .3], [5, -.07, .20, .40, .2], [10, -.06, .18, .39, .1], [18, -.05, .18, .40, .1], [28, -.07, .24, .37, .1], [45, -.09, .22, .35, .1], [62, -.10, .20, .34, .1], [84, -.10, .20, .34, .1]]);
/** The sword, from where it is at 0: there it points right at the shoulder (pairUp), from a little below, and is turned as much more the nearer to that it is. More than 90 up is back over his head. It stays in the arm for a tick before it is through, and later he lifts the point on his own right side before he turns back, so that nothing of it goes over the one who fell. */
const BLADE = curve([[-16, -104, 48], [-14.5, -56, 78], [-13, -8, 100], [-11, 6, 62], [-9, 8, 18], [-7.8, 2, 14], [-6.4, -4, 48], [-5.2, -6, 84], [-4.2, -6, 103], [-3.4, -5, 98], [-2.5, -4, 75], [-1.6, -3, 46], [-.8, -2, 22], [0, 0, 0], [.7, 0, -3], [1.3, -2, -8], [2, -4, -18], [3, -6, -27], [4.5, -6, -37], [6.5, -5, -39], [9, -13, -36], [14, -44, -31], [18, -53, -22], [24, -52, 6], [31, -46, 34], [40, -38, 46], [52, -32, 50], [66, -30, 50], [80, -34, 47], [97, -40, 45], [116, -38, 46]]);
/** When the sword meets the shield, a little sooner than it would an axe, and when it leaves it: so it has time to spring up off that, to stand over his head where all can see it, and to come down. */
const HITS = -12, OFF = HITS + LEANS, UP = -7.3, FALLS = -3.8, join = (keys: number[][]) => (t: number) => { let i = 1; while (i < keys.length - 1 && t > keys[i][0]) i++; const [[a, x], [b, y]] = [keys[i - 1], keys[i]]; return lerp(x, y, (t - a) / (b - a)); };
/** Which tick of the curves above shows at a tick, and which of those below. */
const swings = join([[FROM, FROM], [HITS, MEET], [OFF, MEET], [UP, -4.7], [FALLS, -3.45], [0, 0], [1, 1]]), sways = join([[FROM, FROM], [HITS, MEET], [OFF, MEET], [0, 0]]);
const DOWN: Blow = { hips: HIPS, chest: CHEST, grip: GRIP, blade: BLADE, jolt: .3, down: true, feet(t, { p, r0, l0, r1, l1, rear, fore }) {
  // His front foot goes in with the blow and comes back after it, the rear one is drawn up behind it on the ball. From CAUGHT on he walks (walks in headsman.ts).
  const { inn, by } = p, hold = rear.z + inn, drive = smoothstep(t, -5, 0), past = Math.min(.24 + inn, (p.room ?? 9) - ROOM); let r = Math.hypot(r0.x - rear.x, r0.z - hold) > .06 ? step(r0, t, FROM, MEET, rear.x, hold, rear.yaw, .05) : r0; r = { ...r, yaw: r.yaw + 20 * drive, heel: r.heel + 40 * drive }; r = step(r, t, 2, 11, by - .15, Math.min(hold + .08, past - .3), -36, .04);
  let l = step(l0, t, MEET, -1.5, by + .12, past, -2, .1); l = step(l, t, 14, 24, by + .13, past - .24, -8, .06); r = step(r, t, 27, 39, r1.x, r1.z, r1.yaw, .06); l = step(l, t, 42, 54, l1.x, l1.z, l1.yaw, .04); return [r, l, .44 + inn];
} };

/** The footman's hips and chest: he comes on behind his shield, the blow on that drives him into his knees, and it takes his left shoulder down and round after it, over a step he has not finished as the sword comes. */
const SWAY = curve([// tick, x y z, turn bend lean, chest turn bend lean
  [-16, 0, .75, 0, 0, 5, 0, -4, 10, 0], [-12, 0, .738, .05, 2, 9, 0, 4, 15, 0], [-9, .005, .715, .03, 3, 8, -1, 2, 6, -2], [-7.5, .03, .675, .02, 7, 12, -5, 12, 20, -11], [-6, .06, .632, .01, 11, 16, -9, 20, 29, -19], [-4, .09, .608, -.01, 14, 16, -11, 25, 28, -23], [-2, .115, .61, -.03, 16, 12, -10, 26, 20, -22], [0, .13, .622, -.055, 16, 8, -9, 25, 12, -19]]);
/** His face: on the sword all the time, up after it as it goes up, and away from it at the end. */
const FACE = curve([[-16, 0, 6, 0], [-12, 2, 4, 0], [-9, 0, -6, 0], [-6.5, 12, 6, -6], [-3.5, 8, -12, 2], [-1.5, -4, -4, 10], [0, -14, 6, 16]]);
/** His right hand, from his trunk, and which way his sword points: drawn back for a blow of his own, which he never gets to. */
const BLOW = curve([[-16, -.28, .30, .28, -8, 56], [-12, -.34, .50, .12, -16, 88], [-9, -.36, .53, .10, -20, 94], [-7, -.47, .52, -.06, -60, 100], [-5, -.50, .44, -.27, -120, 70], [-2.5, -.47, .36, -.35, -150, 38], [0, -.44, .30, -.33, -156, 20]]);
/** The middle of his shield, from his trunk, and which way it faces. */
const SHIELD = curve([[-16, .12, .37, .43, 4, 4], [-12, .18, .46, .42, 4, 14], [-9, .22, .46, .33, 10, 18], [-8, .32, .31, .35, 22, 9], [-7.5, .38, .27, .36, 28, 6], [-6, .58, .14, .28, 54, -8], [-4, .69, .15, .18, 74, -20], [-2, .71, .20, .13, 84, -16], [0, .71, .24, .10, 88, -12]]);
/** How far behind the middle of the board his fist is. */
const GRIPS = .115, /** how far out the sword strikes it, on the rim */ RIM = .3, /** and how far round from its top that may be */ AROUND = Array.from({ length: 15 }, (_, i) => (i - 7) / 5);

/** The footman, up to the tick the blade is through. */
function shieldPose(t: number, { knight: k, victim: v, board }: Pick<Pair, 'knight' | 'victim' | 'board'>): Posed {
  t = clamp(t, FROM, 0); const u = sways(t), hit = shock(t, 1, HITS), to = Math.atan2(k.x - v.x, k.z - v.z), feet = ground(v, to), low = v.low ?? 0, s = SWAY(u), face = FACE(u), b = BLOW(u), d = SHIELD(u), off0 = off(v.yaw, to);
  const right = boot(v, to, 0, { x: -.13, z: -.2, yaw: off0 - 40, up: 0, heel: 0 }), left = boot(v, to, 3, { x: .1, z: .2, yaw: off0 - 4, up: 0, heel: 0 }), both: [Boot, Boot] = [right, left], mid = [(right.x + left.x) / 2, (right.z + left.z) / 2];
  // The shield pulls him round over his left foot, which gives way to it: half a step out and back.
  both[1] = step(left, t, OFF, -1, left.x + .12, left.z - .10, left.yaw + 14, .08);
  // and a man whose shield has to come further goes with it.
  const lean = clamp(t - HITS, 0, LEANS), n = Math.min(LEANS - 1, Math.floor(lean)), goes = board ? V().copy(board[n]).lerp(board[n + 1], lean - n).multiplyScalar(smoothstep(t, FROM, HITS) * (1 - smoothstep(t, OFF, OFF + 3))) : V();
  stand([s[0] + mid[0] + .4 * goes.x, s[1] - .05 * hit - .24 * low, s[2] + mid[1] + .4 * goes.z, s[3] + off0, s[4] + 10 * low, s[5]], turned(s[6] + off0 * lerp(1, .3, smoothstep(u, -14, -4)), s[7] + 9 * hit + 12 * low, s[8]), turned(face[0], face[1], face[2]), both);
  const way = pointing(b[3], b[4]), front = pointing(d[3], d[4]), at = trunk(d[0], d[1], d[2]);
  at.add(goes).x -= .4 * goes.x; at.z -= .4 * goes.z; at.y = Math.max(at.y, .33 * Math.hypot(front.x, front.z) + .02) /* its rim on the grass and no lower */;
  const turn = upright(front), hold = V().copy(at).addScaledVector(front, -GRIPS); arm('R', trunk(b[0], b[1], b[2]), way, 1, .2, .5); arm('L', hold, V().set(0, 1, 0).applyQuaternion(turn), 0, .1);
  // The board stays in the fist, however far that gets.
  at.add(bones.haL.p).sub(hold); const size = V().set(1, 1, 1); const flat = pointing(b[3] + 90, 0) /* as upright() has it, but it does not roll over where he points it past straight up */; return { feet, row: written(), weapon: M().makeBasis(flat, V().crossVectors(way, flat), way).setPosition(bones.haR.p).premultiply(feet), shield: M().compose(at, turn, size).premultiply(feet) };
}
/** Brings the rim of the shield under the edge for as long as that stays there: where the two are nearest each other as it comes, from one side of the top to the other, and well up the blade if it can be.
 * Where the shield would have to go too far for it the knight strikes flatter. */
function meets(p: Pair, both: (t: number) => [T.Matrix4, Posed]): T.Vector3[] {
  p.board = undefined; const shields = Array.from({ length: LEANS + 1 }, (_, i) => both(HITS + i)[1]), tries = (flat: number) => {
    p.flat = flat; const all: T.Vector3[] = [], at: T.Vector3[] = []; let where: number | undefined, most = 0;
    shields.forEach(({ shield, feet }, i) => {
      const sword = both(HITS + i)[0], inv = M().copy(sword).invert(), home = M().copy(feet).invert(); let least = 9, go = V(), on = V(), turn = 0;
      for (const a of where === undefined ? AROUND : [where]) { const rim = V().set(RIM * Math.sin(a), RIM * Math.cos(a), .01).applyMatrix4(shield!), z = clamp(V().copy(rim).applyMatrix4(inv).z, .28, 1), edge = V().set(EDGE, 0, z).applyMatrix4(sword), far = edge.distanceTo(rim) + .5 * Math.max(0, .4 - z); if (far < least) { least = far; on = edge; turn = a; go = V().copy(edge).applyMatrix4(home).sub(rim.applyMatrix4(home)); } }
      where = turn; most = Math.max(most, go.length()); all.push(go.clampLength(0, .4)); at.push(on);
    });
    return { all, at, most };
  };
  let hit = tries(0), flat = 0; for (let f = .15; hit.most > .16 && f <= .9; f += .15) { const h = tries(f); if (h.most < hit.most - .01) { hit = h; flat = f; } }
  p.flat = flat; p.board = hit.all; return hit.at;
}
/** The joint his left arm hangs in. */
const shoulderOf = (p: Posed) => V().fromArray(jointsOf(p), 18);
export const FOOTMAN: Death = { type: 'footman', off: 'armL', tool: 'sword', shield: 'round', held: [0], pose: shieldPose, cut: shoulderOf, high: 1.2, blow: DOWN, meets, beat: HITS, acts: swings, push, ...SWORD, sheds };
