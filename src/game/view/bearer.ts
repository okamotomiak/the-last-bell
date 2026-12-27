// A knight takes the raised sword arm off a shield bearer: how both of them move for it up to the cut, and the knight after it. The scene around that is in headsman.ts, what falls in swordarm.ts.
// The bearer rams him with the tall shield (HITS to OFF), thinks he has him, swings it open to his left and lifts his sword. The knight, shoved low, lets his own fall round his left side and cuts UP from there
// through the arm at 0. Sides, heights and turns are as in headsman.ts.
import * as T from 'three';
import { arm, bones, boot, clamp, curve, EDGE, FROM, ground, jointsOf, lerp, M, MEET, OTHER, off, pointing, shock, smoothstep, stand, step, trunk, turned, upright, V, written, type Blow, type Boot, type Death, type Pair, type Posed } from './posing.ts';
import { ARM, bleeds, push, sheds, shuts } from './swordarm.ts';

/** The knight's hips, chest and hand: he takes the shield on his upright sword, is shoved down into his left hip, and comes up out of his legs behind the blade until he stands taller than ever. */
const HIPS = curve([// tick, x y z, turn bend lean
  [-16, -.03, .755, .02, -30, 4, 0], [-12.5, 0, .73, .03, -18, 6, 0], [-9, 0, .715, .03, -8, 8, 0], [-8, .01, .70, -.05, 1, 9, 0], [-7, .025, .675, -.12, 10, 10, -1], [-6, .035, .645, -.17, 19, 12, -2], [-5, .045, .625, -.195, 26, 12, -3], [-4, .045, .63, -.16, 27, 11, -3], [-3, .04, .66, -.10, 21, 9, -2], [-1, .02, .72, -.01, 6, 6, 0], [0, .01, .745, .02, -1, 4, 0], [2, 0, .775, .05, -8, 0, 1], [4, -.01, .787, .06, -13, -2, 2], [8, -.02, .785, .055, -19, -3, 2], [14, -.025, .765, .02, -20, 0, 1],
  [30, -.01, .75, .015, -16, 4, 1], [45, 0, .76, .02, -14, 3, 1], [60, -.01, .755, .015, -18, 5, 1], [70, -.03, .785, 0, -26, 3, 0], [84, -.02, .79, 0, -30, 2, 0]]), CHEST = curve([// tick, turn bend lean
  [-16, -44, 3, 2], [-12.5, -22, 6, 1], [-9, -6, 9, 0], [-8, 2, 6, 0], [-7, 13, 10, 0], [-6, 24, 16, -2], [-5, 32, 20, -3], [-4, 33, 20, -3], [-3, 27, 16, -2], [-1, 10, 8, 0], [0, 2, 4, 0], [2, -8, -2, 2], [4, -14, -6, 3], [8, -21, -8, 3], [14, -22, -4, 2], [22, -16, 4, 1], [30, -14, 7, 1], [45, -12, 5, 1], [60, -14, 8, 1], [66, -20, 8, 1], [73, -27, 5, 1], [84, -30, 4, 1]]);
const GRIP = curve([// tick, x y z, elbows
  [-16, -.10, .44, .32, .5], [-12.5, -.06, .42, .45, .2], [-9, -.04, .42, .48, .1], [-8, .01, .39, .41, .1], [-7, .08, .30, .32, .3], [-6, .14, .20, .28, .2], [-5, .19, .13, .26, .2], [-4, .20, .12, .27, .2], [-3, .19, .18, .30, .2], [-1, .15, .36, .38, .3], [0, .12, .45, .40, .4], [1, .11, .50, .40, .5], [2, .08, .58, .37, .6], [4, .01, .72, .30, .8], [8, -.10, .77, .25, .9], [14, -.13, .68, .26, .8], [22, -.12, .48, .30, .5], [30, -.11, .34, .35, .2], [45, -.09, .24, .35, .1], [62, -.10, .20, .34, .1], [84, -.10, .20, .34, .1]]);
/** The sword, from where it is at 0: there it points right at the arm (pairUp). He holds it upright with its flat to the shield, it falls over his left side, where nobody is, and comes up out of that in one round; for a tick it bites. */
const BLADE = curve([[-16, 40, 72], [-12.5, 60, 78], [-9, 65, 77], [-8, 78, 59], [-7, 82, 31], [-6, 79, 1], [-5, 72, -25], [-4, 61, -42], [-3, 47, -46], [-2, 32, -37], [-1, 16, -20], [0, 0, 0], [1, 11, 5], [2, 19, 20], [3, 18, 41], [4, 11, 60], [6, -6, 81], [8, -18, 91], [11, -27, 95], [14, -31, 92], [18, -32, 82], [24, -31, 66], [30, -30, 56], [40, -31, 51], [52, -32, 50], [66, -30, 50], [80, -34, 47], [97, -40, 45], [116, -38, 46]]);
/** When the shield meets the sword, and for how long both stand still on that. */
const HITS = -12, STANDS = 2, OFF = HITS + STANDS;
/** Which tick of the curves of both shows at a tick. */
const strikes = (t: number) => t < HITS ? lerp(FROM, MEET, (t - FROM) / (HITS - FROM)) : t < OFF ? MEET : t < 0 ? lerp(MEET, 0, (t - OFF) / -OFF) : t;
const UPWARD: Blow = { hips: HIPS, chest: CHEST, grip: GRIP, blade: BLADE, jolt: .5, down: true, rises: true, feet(t, { p, r0, l0, r1, l1, rear, fore }) {
  // The front foot is driven back out of the way of the shield, and the rear one only if it stands before him too. The shove then takes that behind him. From there he pushes off with it, stands, and walks (walks in headsman.ts).
  const { inn } = p, drive = smoothstep(t, -4.5, 1); let r = step(step(r0, t, FROM, MEET, clamp(r0.x, -.24, -.1), r0.z - .6 * Math.max(0, r0.z - inn - .04), (r0.yaw + rear.yaw) / 2, .05), t, MEET, -4.6, rear.x, rear.z + inn - .1, rear.yaw, .05); r = { ...r, yaw: r.yaw + 26 * drive, heel: r.heel + 38 * drive - 26 * smoothstep(t, 10, 24) };
  let l = step(l0, t, FROM, MEET, fore.x, lerp(l0.z, fore.z + inn, .7), fore.yaw, .03); l = step(l, t, -6.6, -2.8, fore.x, fore.z + inn, fore.yaw, .03); r = step(r, t, 27, 39, r1.x, r1.z, r1.yaw, .06); l = step(l, t, 42, 54, l1.x, l1.z, l1.yaw, .04); return [r, l, .44 + inn];
} };

/** The bearer's hips and chest: he comes in low behind his shield, straightens and leans back for his blow as he throws that open, and is on his way forward with it when the steel comes. */
const SWAY = curve([// tick, x y z, turn bend lean, chest turn bend lean
  [-16, 0, .75, -.04, 0, 4, 0, -4, 8, 0], [-12, 0, .70, .04, -8, 12, 0, -12, 15, 0], [-9, 0, .69, .06, -9, 13, 0, -15, 17, 0], [-8, 0, .695, .07, -8, 11, 0, -13, 14, 0], [-7, 0, .71, .06, -4, 7, 0, -5, 8, 0], [-5, 0, .74, -.025, 4, -2, 0, 8, -8, 2], [-4, 0, .745, -.04, 5, -4, 0, 10, -12, 2], [-2.5, 0, .745, -.03, 5, -2, -1, 10, -9, -2], [-1, .01, .735, -.015, 4, -1, -3, 8, -4, -7], [0, .02, .745, -.02, 2, -2, -4, 4, -4, -10]]);
const FACE = curve([[-16, 0, 8, 0], [-9, 0, 12, 0], [-6, 4, -6, 0], [-3, -4, 6, -4], [-1, -12, 14, -10], [0, -14, 8, -14]]);
/** His right hand, from his trunk, and which way his sword points: held back beside his hat, then lifted and swung back for the blow he never gets to end. */
const RAISED = curve([[-16, -.36, .38, .04, -10, 74], [-12, -.43, .48, -.02, -12, 88], [-9, -.46, .55, -.05, -14, 95], [-7, -.50, .65, -.08, -18, 109], [-4.5, -.52, .70, -.13, -20, 130], [-2.5, -.53, .72, -.07, -20, 123], [-1, -.53, .74, -.01, -18, 110], [0, -.53, .76, 0, -18, 104]]);
/** The middle of his shield, from between his feet over his hips and from the ground up, and which way it faces: it follows the knight for a tick, then opens like a door, as slow to start as it is to stop. */
const DOOR = curve([[-16, .08, .92, .30, 4, 2], [-12, .05, .92, .38, 4, -4], [-9, .05, .92, .39, 4, -4], [-8, .07, .92, .40, 8, -3], [-7, .15, .93, .40, 20, 0], [-6, .27, .93, .31, 37, 0], [-5, .39, .93, .20, 53, 0], [-4, .47, .93, .12, 64, 1], [-3, .51, .93, .08, 69, 2], [-2, .51, .93, .07, 68, 2], [0, .50, .94, .07, 64, 3]]);
/** How far behind the middle of the board his fist is, half its width and height, and how round it is bent. */
const GRIPS = .155, WIDE = .36, TALL = .62, BENT = .45;

/** The shield bearer, up to the tick the blade is through. */
function bearerPose(t: number, { knight: k, victim: v, board }: Pick<Pair, 'knight' | 'victim' | 'board'>): Posed {
  t = clamp(t, FROM, 0); const u = strikes(t), hit = shock(t, 0, HITS), to = Math.atan2(k.x - v.x, k.z - v.z), feet = ground(v, to), low = v.low ?? 0, s = SWAY(u), face = FACE(u), b = RAISED(u), d = DOOR(u), off0 = off(v.yaw, to), comes = smoothstep(u, FROM, -7);
  const right = boot(v, to, 0, { x: -.13, z: -.2, yaw: off0 - 40, up: 0, heel: 0 }), left = boot(v, to, 3, { x: .1, z: .2, yaw: off0 - 4, up: 0, heel: 0 });
  // The left foot goes in with the shield and the right one comes after it as he opens that.
  const both: [Boot, Boot] = [step(right, t, -9.5, -4.5, -.14, -.06, -38, .06), step(left, t, FROM, HITS - .5, .10, .18, -4, .05)], mid = [(both[0].x + both[1].x) / 2, (both[0].z + both[1].z) / 2];
  const goes = board ? V().copy(board[clamp(Math.floor(t - HITS), 0, STANDS)]).lerp(board[clamp(Math.ceil(t - HITS), 0, STANDS)], clamp(t - HITS, 0, STANDS) % 1).multiplyScalar(smoothstep(t, FROM, HITS) * (1 - smoothstep(t, OFF, OFF + 5))) : V();
  stand([s[0] + mid[0] + .3 * goes.x, s[1] - .02 * hit - .2 * low, s[2] + mid[1] + .3 * goes.z, s[3] + off0 * lerp(1, .3, comes), s[4] + 8 * low, s[5]], turned(s[6] + off0 * lerp(1, .1, comes), s[7] + 5 * hit + 8 * low, s[8]), turned(face[0], face[1], face[2]), both);
  const way = pointing(b[3], b[4]), front = pointing(d[3], d[4]), hips = bones.pelvis.p, at = V().set(hips.x + d[0] + .7 * goes.x, d[1] - .1 * low + goes.y, hips.z + d[2] + .7 * goes.z), turn = upright(front), hold = V().copy(at).addScaledVector(front, -GRIPS);
  arm('R', trunk(b[0], b[1], b[2]), way, 1, lerp(.7, 1, smoothstep(u, -11, -5)), 1); arm('L', hold, V().set(0, 1, 0).applyQuaternion(turn), 0, .1);
  // The board stays in the fist, however far that gets.
  at.add(bones.haL.p).sub(hold); const flat = pointing(b[3] + 90, 0); return { feet, row: written(), weapon: M().makeBasis(flat, V().crossVectors(way, flat), way).setPosition(bones.haR.p).premultiply(feet), shield: M().compose(at, turn, V().set(1, 1, 1)).premultiply(feet) };
}
/** Brings the face of the shield up to the sword, or back to it, for as long as the two stand there: the flat of that lies on the boards, and his hands stay clear of them. */
function meets(p: Pair, both: (t: number) => [T.Matrix4, Posed]): T.Vector3[] {
  p.board = undefined; const at: T.Vector3[] = []; p.board = Array.from({ length: STANDS + 1 }, (_, i) => {
    const [sword, { shield, feet }] = both(HITS + i), inv = M().copy(shield!).invert(), size = V().setFromMatrixScale(shield!).x; let least = Infinity, on = V();
    for (let z = OTHER; z < 1.14; z += .04) { const s = V().set(0, 0, z).applyMatrix4(sword), q = s.clone().applyMatrix4(inv); if (Math.abs(q.x) > WIDE || Math.abs(q.y) > TALL) continue; const gap = q.z - Math.sqrt(BENT ** 2 - q.x ** 2) + BENT - (z < .04 ? .09 /* a fist and the forearm behind it */ : .025); if (gap < least) { least = gap; on = s; } }
    at.push(least < Infinity ? on : V().setFromMatrixPosition(shield!)); return V().set(0, 0, 1).transformDirection(shield!).multiplyScalar(clamp(least < Infinity ? least : 0, -.35, .35) * size).applyMatrix4(M().extractRotation(feet).invert()).divideScalar(V().setFromMatrixScale(feet).x);
  }); return at;
}
/** Where the edge goes into his arm: from below, a little out from the shoulder. */
const under = (p: Posed) => { const j = jointsOf(p), s = V().fromArray(j, 9), e = V().fromArray(j, 12); return s.addScaledVector(e.sub(s).normalize(), .08).add(V().set(0, -.03, 0)); };
export const BEARER: Death = { type: 'shield', off: 'armR', tool: 'sword', shield: 'tower', grips: GRIPS, held: [0], pose: bearerPose, cut: under, high: 1.12, blow: UPWARD, meets, beat: HITS, acts: strikes, push, ...ARM, bleeds, shuts, sheds };
