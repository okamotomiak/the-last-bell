// A knight takes the raised sword arm off a shield bearer: how both of them move for it up to the cut, and the knight after it. The scene around that is in headsman.ts, what falls in swordarm.ts.
// The bearer rams him with the tall shield (HITS to OFF) and drives his sword down, thinks he has him, throws the shield wide and strikes. The knight, shoved low, lets his own fall round his left side and cuts UP from there
// into the arm that comes down at him, where it sticks for two ticks, and through that at 0. Sides, heights and turns are as in headsman.ts.
import * as T from 'three';
import { arm, bones, boot, clamp, curve, FROM, ground, jointsOf, lerp, M, OTHER, off, pointing, shock, smoothstep, stand, step, trunk, turned, upright, V, written, type Blow, type Boot, type Death, type Pair, type Posed } from './posing.ts';
import { ARM, bleeds, push, sheds, shuts } from './swordarm.ts';

/** When the shield meets the sword, and for how long the two then lean on each other: the shield drives the sword and the man behind it back and down before it, until that slips off to his left. */
const HITS = -11, STANDS = 3, OFF = HITS + STANDS;
/** The knight's hips, chest and hand: he takes the shield on his sword, is shoved down into his left hip, and comes up out of his legs behind the blade. Once it is through that turns him on round to his right, over the foot that catches him behind, and he settles there. */
const HIPS = curve([// tick, x y z, turn bend lean
  [-16, -.03, .755, .02, -30, 4, 0], [-13, -.01, .735, .04, -20, 6, 0], [-11, 0, .72, .04, -10, 8, 0], [-9.5, .005, .70, -.01, -4, 9, 0], [-8, .015, .675, -.08, 4, 10, 0], [-7, .025, .655, -.13, 12, 11, -1], [-6, .04, .635, -.175, 20, 12, -2], [-5, .045, .60, -.18, 25, 13, -3], [-4.2, .045, .60, -.165, 23, 13, -3], [-3.2, .037, .655, -.095, 15, 10, -1], [-2.2, .027, .71, -.03, 8, 8, 0], [-1.2, .02, .737, .01, 3, 6, 0], [0, .015, .745, .035, 0, 5, 0], [2, 0, .79, .10, -14, -2, 1], [4, -.02, .80, .10, -28, -5, 3], [7, -.05, .765, .02, -42, 1, 3], [10, -.055, .70, -.06, -46, 7, 2], [14, -.05, .665, -.11, -39, 10, 1], [19, -.035, .69, -.08, -29, 9, 1], [24, -.02, .725, -.03, -21, 6, 1],
  [30, -.01, .75, .015, -16, 4, 1], [45, 0, .76, .02, -14, 3, 1], [60, -.01, .755, .015, -18, 5, 1], [70, -.03, .785, 0, -26, 3, 0], [84, -.02, .79, 0, -30, 2, 0]]), CHEST = curve([// tick, turn bend lean
  [-16, -44, 3, 2], [-13, -26, 5, 1], [-11, -12, 8, 1], [-9.5, -4, 10, 0], [-8, 6, 12, 0], [-7, 16, 15, -1], [-6, 26, 19, -2], [-5, 34, 23, -3], [-4.2, 33, 23, -3], [-3.2, 24, 17, -2], [-2.2, 14, 11, -1], [-1.2, 8, 9, 0], [0, 4, 7, 0], [1, -7, 2, 1], [2, -18, -4, 3], [4, -36, -11, 6], [7, -56, -4, 6], [10, -62, 8, 4], [14, -52, 17, 2], [19, -37, 16, 1], [24, -25, 11, 1], [30, -16, 8, 1], [45, -12, 5, 1], [60, -14, 8, 1], [66, -20, 8, 1], [73, -27, 5, 1], [84, -30, 4, 1]]);
const GRIP = curve([// tick, x y z, elbows
  [-16, -.10, .44, .32, .5], [-13, -.07, .43, .42, .25], [-11, -.04, .42, .47, .1], [-9.5, -.01, .40, .43, .1], [-8, .04, .35, .36, .1], [-7, .10, .27, .30, .2], [-6, .16, .17, .26, .2], [-5, .19, .10, .26, .2], [-4.2, .19, .11, .28, .2], [-3.2, .165, .125, .36, .2], [-2.2, .135, .145, .41, .2], [-1.2, .12, .155, .42, .2], [0, .11, .16, .42, .3], [1, .10, .30, .44, .4], [2, .07, .48, .42, .5], [3, .01, .64, .39, .5], [4.5, -.08, .74, .35, .6], [6.5, -.17, .73, .33, .6], [9, -.21, .62, .33, .5], [13, -.21, .48, .33, .4], [18, -.17, .43, .31, .3], [24, -.14, .43, .29, .2], [30, -.12, .40, .31, .2], [45, -.09, .26, .35, .1], [62, -.10, .20, .34, .1], [84, -.10, .20, .34, .1]]);
/** How steeply the blade points up as it goes into the arm: his hands are low then, so all of it is before the two of them or over that shoulder, and none across the chest or the shield. pairUp finds that much by itself, and it is taken out of the rest here. */
const STEEP = 38;
/** The sword: which way it points and how far up. It lies across the boards and is pushed over to his left and down there, where nobody is, comes up out of that on the outside of him, stops in the arm for two ticks and a half with all of him pushing, breaks out of that, goes over and comes down in one round on his right, and lifts to a guard from there. */
const BLADE = curve([[-16, 40, 72], [-13, 58, 70], [-11, 74, 62], [-9.5, 85, 50], [-8, 98, 23], [-7, 98, -3], [-6, 84, -24], [-5, 62, -31], [-4.2, 44, -27], [-3.4, 26, -7], [-2.7, 12, 15], [-2, 3, 30.5], [-1.2, 1, 33.5], [-.5, 0, 35.5], [0, 0, 38], [1, -2, 52], [2, -7, 68], [3, -20, 79], [4, -47, 82], [5, -74, 75], [6, -88, 64], [8, -97, 43], [10, -95, 28], [13, -84, 17], [17, -69, 18], [22, -57, 27], [28, -44, 36], [36, -34, 42], [46, -32, 48], [66, -30, 50], [80, -34, 47], [97, -40, 45], [116, -38, 46]].map(([t, yaw, up]) => [t, yaw, up - STEEP * Math.exp(-((t / 9) ** 2))]));
const UPWARD: Blow = { hips: HIPS, chest: CHEST, grip: GRIP, blade: BLADE, jolt: 0, down: true, rises: true, feet(t, { p, r0, l0, r1, l1, rear, fore }) {
  // The front foot is driven back out of the way of the shield, and the rear one only if it stands before him too. The shove then takes that behind him. From there he pushes off with it, and the blow swings it round behind him. Then he walks (walks in headsman.ts).
  const { inn, by } = p, drive = smoothstep(t, -4.5, 1); let r = step(step(r0, t, FROM, HITS, clamp(r0.x, -.24, -.1), r0.z - .6 * Math.max(0, r0.z - inn - .04), (r0.yaw + rear.yaw) / 2, .05), t, HITS, -5.2, rear.x, rear.z + inn - .1, rear.yaw, .05); r = { ...r, yaw: r.yaw + 26 * drive, heel: r.heel + 38 * drive };
  let l = step(l0, t, FROM, HITS, fore.x, lerp(l0.z, fore.z + inn, .7), fore.yaw, .03); l = step(l, t, -7, -3.2, fore.x, fore.z + inn, fore.yaw, .03); r = step(r, t, 2.5, 12, by - .26, inn - .42, -84, .06); l = step(l, t, 12, 21.5, by + .10, inn - .12, -10, .07) /* and he gives ground before what comes down there */; r = step(r, t, 27, 39, r1.x, r1.z, r1.yaw, .06); l = step(l, t, 42, 54, l1.x, l1.z, l1.yaw, .04); return [r, l, .28 + inn];
} };

/** The bearer's hips and chest: he comes in low behind his shield and drives on behind it, straightens and leans back as he throws that wide, comes forward with his blow, and is stopped in it: the steel under his arm lifts that shoulder and throws it back. */
const SWAY = curve([// tick, x y z, turn bend lean, chest turn bend lean
  [-16, 0, .75, -.04, 0, 4, 0, -4, 8, 0], [-13, 0, .72, .01, -4, 8, 0, -8, 12, 0], [-11, 0, .70, .05, -8, 12, 0, -12, 15, 0], [-9.5, 0, .69, .09, -9, 14, 0, -14, 17, 0], [-8, 0, .695, .11, -7, 12, 0, -10, 13, 0], [-7, 0, .715, .08, -3, 7, 0, -2, 6, 0], [-5.5, 0, .74, .01, 3, 0, 0, 7, -7, 2], [-4.5, 0, .745, -.02, 5, -2, 0, 11, -10, 2], [-3.5, 0, .742, -.01, 6, 0, 0, 13, -6, 2], [-2, 0, .735, 0, 6, 1, 0, 13, -1, 1], [-1, .011, .748, -.009, 3, -1, -3, 5, -2, -7], [0, .02, .757, -.02, 1, -2, -4, -3, -5, -11]]);
const FACE = curve([[-16, 0, 8, 0], [-11, 0, 12, 0], [-8, 0, 8, 0], [-6, 4, -6, 0], [-2.2, -2, 4, -2], [-1, -10, 8, -8], [0, -16, 6, -16]]);
/** His right hand, from his trunk, and which way his sword points: held back beside his hat, lifted and swung back as the knight goes down before him, and on its way at him when the steel comes. */
const RAISED = curve([[-16, -.36, .38, .04, -10, 74], [-13, -.41, .44, -.01, -11, 82], [-11, -.44, .48, -.04, -12, 90], [-8.5, -.47, .55, -.07, -14, 99], [-7, -.50, .64, -.09, -18, 112], [-5.5, -.52, .71, -.12, -20, 126], [-4.5, -.53, .73, -.12, -20, 129], [-3.5, -.53, .74, -.07, -19, 121], [-2.2, -.53, .73, -.01, -18, 107], [-1.2, -.53, .75, -.01, -18, 107], [0, -.53, .775, 0, -18, 104]]);
/** The middle of his shield, from between his feet over his hips and from the ground up, and which way it faces: it drives in, and then he throws it wide, still facing him, so that all of him is open. */
const DOOR = curve([[-16, .08, .92, .30, 4, 2], [-13, .06, .92, .36, 4, -2], [-11, .05, .92, .40, 4, -4], [-8.5, .05, .92, .46, 6, -5], [-8, .07, .92, .46, 8, -4], [-7, .17, .93, .40, 17, -1], [-6, .31, .93, .27, 28, 1], [-5, .44, .93, .13, 36, 2], [-4, .52, .93, .04, 38, 2], [-3, .55, .93, .01, 37, 2], [-1.5, .555, .93, 0, 35, 3], [0, .55, .94, 0, 35, 3]]);
/** How far behind the middle of the board his fist is, half its width and height, and how round it is bent. */
const GRIPS = .155, WIDE = .36, TALL = .62, BENT = .45;

/** The shield bearer, up to the tick the blade is through. */
function bearerPose(t: number, { knight: k, victim: v, board }: Pick<Pair, 'knight' | 'victim' | 'board'>): Posed {
  t = clamp(t, FROM, 0); const hit = shock(t, 0, HITS), to = Math.atan2(k.x - v.x, k.z - v.z), feet = ground(v, to), low = v.low ?? 0, s = SWAY(t), face = FACE(t), b = RAISED(t), d = DOOR(t), off0 = off(v.yaw, to), comes = smoothstep(t, FROM, -7);
  const right = boot(v, to, 0, { x: -.13, z: -.2, yaw: off0 - 40, up: 0, heel: 0 }), left = boot(v, to, 3, { x: .1, z: .2, yaw: off0 - 4, up: 0, heel: 0 });
  // The left foot goes in with the shield and the right one comes after it as he opens that.
  const both: [Boot, Boot] = [step(right, t, -8.5, -3.8, -.14, -.06, -38, .06), step(left, t, FROM, HITS - .5, .10, .18, -4, .05)], mid = [(both[0].x + both[1].x) / 2, (both[0].z + both[1].z) / 2];
  const goes = board ? V().copy(board[clamp(Math.floor(t - HITS), 0, STANDS)]).lerp(board[clamp(Math.ceil(t - HITS), 0, STANDS)], clamp(t - HITS, 0, STANDS) % 1).multiplyScalar(smoothstep(t, FROM, HITS) * (1 - smoothstep(t, OFF, OFF + 5))) : V();
  stand([s[0] + mid[0] + .3 * goes.x, s[1] - .02 * hit - .2 * low, s[2] + mid[1] + .3 * goes.z, s[3] + off0 * lerp(1, .3, comes), s[4] + 8 * low, s[5]], turned(s[6] + off0 * lerp(1, .1, comes), s[7] + 5 * hit + 8 * low, s[8]), turned(face[0], face[1], face[2]), both);
  const way = pointing(b[3], b[4]), front = pointing(d[3], d[4]), hips = bones.pelvis.p, at = V().set(hips.x + d[0] + .7 * goes.x, d[1] - .1 * low + goes.y, hips.z + d[2] + .7 * goes.z), turn = upright(front), hold = V().copy(at).addScaledVector(front, -GRIPS);
  arm('R', trunk(b[0], b[1], b[2]), way, 1, lerp(.7, 1, smoothstep(t, HITS, -5)), 1); arm('L', hold, V().set(0, 1, 0).applyQuaternion(turn), 0, .1);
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
export const BEARER: Death = { type: 'shield', off: 'armR', tool: 'sword', shield: 'tower', grips: GRIPS, held: [0], pose: bearerPose, cut: under, high: 1.12, blow: UPWARD, meets, beat: HITS, acts: t => t, push, ...ARM, bleeds, shuts, sheds };
