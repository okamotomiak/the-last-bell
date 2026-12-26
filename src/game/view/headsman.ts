// A knight takes the head off an axeman: how the two of them move from 16 ticks before the cut until he stands on guard again. Written by hand as key poses, and turned
// into the row that people.ts can put on a whole body (Gait.act) together with where the weapon is. Everything here follows from the tick and from how the two stand.
import * as T from 'three';
import { MOAT } from '../../sim/model.ts';
import { ANIM } from '../../sim/tune.ts';
import { frameAt, pose, POSE, since, terrainAt, type Index, type Recording } from '../recording.ts';
import { floorUnder } from './creatureLimbs.ts';
import { fateAt, knocks, LAIDS, masonry, tossed, type Fate } from './gore.ts';
import { HAFT, reach } from './people.ts';
import { dropper, faller, HIPS_FIRST, JOINTS, SLAPS, type Dropping, type Falling } from './ragdoll.ts';

const { degToRad: rad, smoothstep, clamp, lerp } = T.MathUtils, V = () => new T.Vector3(), Q = () => new T.Quaternion(), M = () => new T.Matrix4(), X = new T.Vector3(1, 0, 0), UP = new T.Vector3(0, 1, 0);
export const ROW = 89, /** when the two are taken over, seen from the cut */ FROM = -16, /** by when he is on guard again */ TO = 70, /** and how long he stays so if nothing calls him, and until when he then goes back to how he stands anyway */ HOLD = 240, LAST = 270;
/** When he beats the axe out of his way: the edge is on the haft then, leans on it for so long, and the cut comes off that. */
export const BEAT = -11, LEANS = 3;
/** By when the blade is through and swings freely again. */
const FREED = 6;
/** How long a dead hand still has the axe. */
const HOLDS = 3;
/** How far below the hand of a longsword the other one holds it, half the width of its blade, and from where to where that cuts. */
const OTHER = -.14, EDGE = .042, CUTS = [.2, 1.02];
const THIGH = .41, SHIN = .333, UA = .27, FA = .255, /** ankle over the ground on a flat sole, and the ball of the foot from there */ ANKLE = .098, BALL = [-.085, .125], /** how far from the boots of the other one he puts his rear foot down after the cut */ ROOM = .5;

/** One of the two: where the battle has him at 0. `tall`: how much larger than a man. `yaw`: which way his hips face. `boots`: where the balls of his feet are at FROM and which way they point, x z yaw, right then left. `leaves`: where they should be at TO. */
export interface Man { x: number; y: number; z: number; yaw: number; tall: number; /** how low he crouches, 0 to 1 */ low?: number; boots?: ArrayLike<number>; leaves?: ArrayLike<number> }
/** What people.brawl and people.low.drawn need: the ground he stands on, turned and as large as he is, his row on it, and his weapon in the world. */
export interface Posed { feet: T.Matrix4; row: Float32Array; weapon: T.Matrix4 }
export interface Pair { knight: Man; victim: Man; /** what the blade goes through at 0, in the world */ neck: T.Vector3; /** which way and how far up the blade has to point at 0 */ aim: [number, number]; /** how much higher or lower than usual the cut is, and how much nearer, in lengths of the knight */ high: number; near: number; /** how far he goes in for it, or stays back, and how far to his left */ inn: number; by: number; /** how the axe is turned on the victim's ground at BEAT, when the sword meets it, and at each tick for as long as that leans on it */ axe?: T.Quaternion[]; /** how much flatter than he would the knight has to hold his sword to get to that, 0 to 1, and how much further round, from there on */ flat?: number; /** how much nearer to himself, for his hands to stay clear of it */ back?: number; /** whether the knight has a long way to go for that, 0 to 1 */ far?: number; /** how far ahead of him the nearer boot of the victim stands */ room?: number }

/** A smooth curve through every key: [tick, ...values]. It bends evenly, so nothing on it jerks. */
function curve(keys: number[][]) {
  const n = keys.length, wide = keys[0].length - 1, t = keys.map(k => k[0]), bend = keys.map(() => new Array(wide).fill(0));
  for (let c = 0; c < wide; c++) {
    const u = new Array(n).fill(0), d = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) { const h = t[i] - t[i - 1], k = t[i + 1] - t[i], p = 2 * (h + k) - h * u[i - 1]; u[i] = k / p; d[i] = (6 * ((keys[i + 1][c + 1] - keys[i][c + 1]) / k - (keys[i][c + 1] - keys[i - 1][c + 1]) / h) - h * d[i - 1]) / p; }
    for (let i = n - 2; i > 0; i--) bend[i][c] = d[i] - u[i] * bend[i + 1][c];
  }
  return (at: number) => {
    at = clamp(at, t[0], t[n - 1]); let i = 0; while (i < n - 2 && at > t[i + 1]) i++; const h = t[i + 1] - t[i], b = (at - t[i]) / h, a = 1 - b;
    return Array.from({ length: wide }, (_, c) => a * keys[i][c + 1] + b * keys[i + 1][c + 1] + ((a * a * a - a) * bend[i][c] + (b * b * b - b) * bend[i + 1][c]) * h * h / 6);
  };
}

// Both are seen from where they stand with the other one straight ahead: x to their own left, y up, z towards him. Turns are in degrees: round to the left, bent forward, leaning to the right.
/** The knight's hips: where, and how turned. They go first, from the rear foot, and stop first. */
const HIPS = curve([// tick, x y z, turn bend lean
  [-16, -.03, .765, -.04, -36, 4, 0], [-14.2, -.045, .742, -.055, -35, 6, 1], [-11, -.04, .724, -.02, -24, 8, 1], [-8, -.03, .712, .045, -12, 11, -1], [-6, -.035, .708, .032, -18, 9, 1], [-4.6, -.05, .696, .01, -26, 7, 4], [-3.8, -.04, .700, .025, -22, 7, 2], [-2, .01, .728, .112, 7, 9, -3], [0, .05, .735, .21, 35, 9, -5], [2, .065, .722, .24, 43, 10, -5], [4, .082, .714, .275, 57, 9, -5], [7, .108, .695, .30, 78, 9, -4],
  [10, .13, .678, .30, 91, 10, -2], [15, .15, .660, .268, 101, 11, 0], [21, .15, .650, .235, 108, 12, 1], [28, .135, .655, .18, 108, 12, 1], [35, .10, .685, .11, 94, 9, 1], [43, .05, .722, .06, 64, 6, 1], [51, .01, .743, .035, 28, 4, 1], [60, -.015, .75, .025, -6, 4, 0], [70, -.02, .75, 0, -24, 4, 0], [84, -.02, .75, 0, -30, 4, 0]]);
/** His chest: wound up while the hips already turn, past them by the end of the cut and pulled on by the sword. */
const CHEST = curve([// tick, turn bend lean
  [-16, -50, 3, 2], [-14.2, -47, 3, 3], [-12.6, -34, 5, 1], [-11, -26, 6, 1], [-9.5, -17, 10, -1], [-8, -9, 13, -2], [-6.3, -17, 10, 0], [-4.8, -28, 7, 4], [-3.8, -26, 6, 4], [-2, -11, 9, -2], [0, 13, 9, -4], [1, 17, 10, -4], [2.2, 23, 10, -5], [4, 42, 9, -6], [7, 67, 8, -7], [10, 84, 8, -7], [14, 105, 10, -6], [18, 121, 13, -4], [23, 132, 16, -2], [28, 134, 17, -1], [34, 122, 14, 0], [41, 93, 9, 1], [48, 58, 6, 1], [55, 23, 5, 1], [62, -6, 5, 1], [70, -23, 5, 1], [84, -30, 5, 1]]);
/** His right hand, seen from his trunk, and how high he carries his elbows. */
const GRIP = curve([// tick, x y z, elbows
  [-16, -.13, .50, .29, .5], [-14.2, -.135, .52, .30, .6], [-11, -.09, .53, .38, .5], [-8, -.07, .605, .375, .45], [-6.3, -.09, .60, .37, .45], [-4.8, -.115, .585, .355, .7], [-3.8, -.12, .585, .36, .85], [-2, -.09, .58, .40, .8], [0, -.055, .575, .43, .8], [3, -.03, .56, .46, .55], [6, -.02, .53, .50, .3], [10, -.02, .49, .50, .15], [14, -.01, .44, .49, .1], [18, -.01, .38, .48, .1], [22, -.01, .34, .47, .1], [28, -.01, .30, .46, .1], [34, -.015, .29, .44, .1], [42, -.03, .27, .41, .1], [52, -.05, .20, .37, .1], [63, -.08, .10, .33, .1], [74, -.09, .07, .32, .1], [84, -.09, .07, .32, .1]]);
/** The sword: which way it points, round to the left, and how far up. It meets the axe at BEAT, steep, or it would go through the head of the one behind that, leans on it and shoves it off, goes back over him as far as there is time for, bites at 0, where both are what the neck asks for, all but sticks there for a tick, breaks through and goes on round, level and then down past his far side, slower and slower, no further than his arms take it. It never quite stops there: its point still sinks as it turns back. In his own time he lifts it back over the one who lies there, clear of him, and lets it sink on his own side. */
const BLADE = curve([[-16, -104, 48], [-14, -80, 52], [-12.4, -36, 53], [-11, -16, 44], [-9.5, -8, 53], [-8, 3, 59], [-6.8, -6, 63], [-5.2, -38, 45], [-4, -54, 22], [-2.3, -38, 9], [-.7, -11, 1.5], [0, 0, 0], [1, 3, 0], [2, 9, 0], [3, 20.5, 0], [4, 35.5, 0], [6, 66, 0], [8.5, 94, -1], [11, 114, -4], [14, 133, -9], [18, 150, -15], [23, 163, -22], [28, 168, -28], [33, 162, -31], [39, 143, -19], [45, 112, -1], [51, 75, 10], [57, 37, 10], [63, 3, 1], [70, -28, -13], [78, -47, -26], [86, -53, -31]]);
/** What he looks at: the neck, then the body going down and lying there (0 to 1), his sword, and then whoever is next. */
const EYES = curve([[-16, 0, 0, 0], [3, 0, 0, 0], [9, 1, 0, 0], [18, 1, 0, 0], [38, 1, 0, 0], [49, .8, 0, .2], [60, .1, 0, .9], [68, 0, 0, 1]]);
/** The axeman's hips and chest. He has his weight on the axe. The parry throws his chest and his head back, out of the way of the haft as that goes past them. As the axe is torn away it takes his shoulder and then his chest round after it, over the rear foot, and the knee under him gives: he is still on his way as the blade comes, and his neck is open. */
const SHRINK = curve([// tick, x y z, turn bend lean, chest turn bend lean
  [-16, 0, .75, 0, 0, 5, 0, 0, 10, 0], [-12, 0, .745, .012, 0, 6, 0, 0, 12, 0], [-11, 0, .742, .01, 0, 6, 0, 0, 12, 0], [-8, -.01, .737, -.1, -2, 4, 1, -4, -6, 1], [-6, -.02, .742, -.162, -4, 0, 2, -9, -14, 4], [-4, -.032, .735, -.19, -8, -4, 4, -18, -15, 7], [-2, -.042, .72, -.215, -12, -6, 5, -28, -13, 9], [0, -.052, .70, -.225, -17, -8, 6, -37, -16, 9]]);
/** His head: turned to the sword, chin up, then away from it with the chin pulled in. */
const FACE = curve([[-16, 0, 6, 0], [-13, 8, 5, 0], [-11, 16, 2, 0], [-8, 12, -16, 2], [-5.5, -8, -24, 8], [-3.6, -10, -16, 14], [-1.8, -6, -6, 18], [0, -4, 0, 20]]);
/** His right hand from his trunk, his left one once that is off the axe, thrown up from it and then held out before his chest, under the way of the blade, and how much it is. The axe itself is held up against the sword and then goes out to his right, as KNOCKED has it, shoulder and arm with it until that is nearly straight. */
const ARMS = curve([[-16, -.05, .12, .21, .08, .28, .34, 0], [-12, -.03, .25, .28, .08, .38, .37, 0], [-11, -.02, .29, .29, .10, .41, .36, 0], [-8, -.06, .325, .215, .09, .42, .27, .3], [-6, -.17, .345, .215, .165, .40, .26, .68], [-4, -.305, .35, .165, .24, .36, .21, 1], [-2, -.428, .345, .07, .30, .29, .15, 1], [0, -.565, .30, -.01, .33, .21, .10, 1]]);
/** The same for one who is down on his haunches already: he gets no higher, sinks back from it behind his arm, and looks up only once. */
const COWER = { hips: curve([[-16, 0, .50, 0, 0, 18, 0, 0, 34, 0], [-11, 0, .49, -.02, 0, 17, 0, -2, 31, 1], [-8, 0, .482, -.04, -1, 13, 1, -4, 27, 2], [-5, -.02, .478, -.08, -4, 9, 3, -11, 20, 6], [-2.5, -.04, .465, -.115, -7, 6, 4, -19, 15, 9], [0, -.055, .445, -.15, -10, 3, 5, -27, 12, 10]]),
  face: curve([[-16, 0, 26, 0], [-11, 10, 6, 0], [-8, 10, 2, 2], [-5.2, -4, -8, 8], [-2.6, -6, 6, 14], [0, -8, 18, 18]]),
  arms: curve([[-16, -.16, .30, .26, .16, .52, .34, 1], [-11, -.10, .38, .26, .19, .44, .30, 1], [-8, -.135, .385, .20, .21, .43, .30, 1], [-6, -.20, .385, .18, .23, .42, .29, 1], [-3.4, -.36, .385, .105, .24, .36, .24, 1], [0, -.60, .31, -.01, .32, .22, .12, 1]]) };
const mixes = (a: number[], b: number[], k: number) => a.map((x, i) => lerp(x, b[i], k));

const Qs = { pelvis: 9, spine1: 13, spine2: 17, chest: 21, neck: 25, head: 29, clavR: 33, clavL: 37, uaR: 41, uaL: 45, faR: 49, faL: 53, haR: 57, haL: 61, thR: 65, thL: 69, ftR: 73, ftL: 77, toR: 81, toL: 85 };
const turned = (y: number, x: number, z: number, out = Q()) => out.setFromEuler(new T.Euler(rad(x), rad(y), rad(z), 'YXZ'));
const pointing = (yaw: number, up: number) => new T.Vector3(Math.sin(rad(yaw)) * Math.cos(rad(up)), Math.sin(rad(up)), Math.cos(rad(yaw)) * Math.cos(rad(up)));
/** A weapon that points that way, its other side up. */
const upright = (way: T.Vector3) => axes(V().crossVectors(UP, way).normalize(), V().copy(UP).addScaledVector(way, -way.y).normalize());
/** Up to about here, and never quite there. */
const soft = (x: number, most: number) => most * Math.tanh(x / most);
const axes = (x: T.Vector3, y: T.Vector3) => { const z = V().crossVectors(x, y).normalize(); return Q().setFromRotationMatrix(M().makeBasis(x, V().crossVectors(z, x), z)); };

/** One boot: where its ball is, over the ground, which way it points and how far its heel is up. */
interface Boot { x: number; z: number; up: number; yaw: number; heel: number }
/** Puts a boot down somewhere else. It leaves with the toes and lands on the heel, or on the ball when it goes backwards. */
function step(b: Boot, t: number, from: number, to: number, x: number, z: number, yaw: number, lift: number, heel = 0): Boot {
  const u = clamp((t - from) / (to - from), 0, 1), k = smoothstep(u, .1, .86) /* it goes nowhere before it is up, nor once it is down */, way = Math.atan2(Math.sin(rad(yaw - b.yaw)), Math.cos(rad(yaw - b.yaw))) * T.MathUtils.RAD2DEG; if (u <= 0) return b; const far = Math.hypot(x - b.x, z - b.z);
  return { x: lerp(b.x, x, k), z: lerp(b.z, z, k), yaw: b.yaw + way * k, up: (lift * Math.min(1, .35 + far * 3)) * Math.sin(Math.PI * u), heel: lerp(b.heel, heel, k) + 22 * Math.sin(Math.PI * u) * (1 - u) * Math.min(1, far * 4) };
}
/** The boots he comes with, seen from where he stands. */
const boot = (m: Man, toward: number, side: 0 | 3, or: Boot, of: 'boots' | 'leaves' = 'boots'): Boot => {
  const b = m[of]; if (!b) return or; const x = (b[side] - m.x) / m.tall, z = (b[side + 1] - m.z) / m.tall, s = Math.sin(toward), c = Math.cos(toward), yaw = b[side + 2] - toward; return { x: x * c - z * s, z: x * s + z * c, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) * T.MathUtils.RAD2DEG, up: 0, heel: 0 };
};

const bones = Object.fromEntries([...Object.keys(Qs), 'shR', 'shL'].map(s => [s, { p: V(), q: Q() }])) as Record<keyof typeof Qs | 'shR' | 'shL', { p: T.Vector3; q: T.Quaternion }>;
type Bone = keyof typeof bones;
/** Where a point of a bone is. */
const of = (b: Bone, x: number, y: number, z: number, out = V()) => out.set(x, y, z).applyQuaternion(bones[b].q).add(bones[b].p);
/** The trunk from the hips up, and both legs down to where the boots stand. The hips come down as far as the legs need. */
function stand(hips: number[], chest: T.Quaternion, head: T.Quaternion, feet: [Boot, Boot]) {
  const b = bones, at = b.pelvis.p.set(hips[0], hips[1], hips[2]), turn = turned(hips[3], hips[4], hips[5], b.pelvis.q);
  const ankles = feet.map((f, i) => { const r = i === 0, q = turned(f.yaw, f.heel, 0, b[r ? 'ftR' : 'ftL'].q); turned(f.yaw, f.heel * .6 * smoothstep(f.up, 0, .06), 0, b[r ? 'toR' : 'toL'].q); return V().set(0, -BALL[0], -BALL[1]).applyQuaternion(q).add(V().set(f.x, ANKLE + BALL[0] + f.up, f.z)); });
  // A leg never quite straightens, and the one that would sets the height.
  for (let i = 0; i < 2; i++) { const hip = V().set(i ? .105 : -.105, .01, 0).applyQuaternion(turn), far = Math.hypot(at.x + hip.x - ankles[i].x, at.z + hip.z - ankles[i].z), most = ankles[i].y + Math.sqrt(Math.max(.04, .722 ** 2 - far * far)) - hip.y, over = at.y - most; at.y -= over > .03 ? over : over < -.03 ? 0 : (over + .03) ** 2 / .12; }
  b.spine1.q.copy(turn).slerp(chest, .3); b.spine2.q.copy(turn).slerp(chest, .68); b.chest.q.copy(chest); b.neck.q.copy(chest).slerp(head, .45); b.head.q.copy(head);
  of('pelvis', 0, .1, 0, b.spine1.p); of('spine1', 0, .14, 0, b.spine2.p); of('spine2', 0, .13, 0, b.chest.p); of('chest', 0, .13, 0, b.neck.p); of('neck', 0, .08, .01, b.head.p);
  for (const [i, s] of (['R', 'L'] as const).entries()) {
    const hip = of('pelvis', i ? .105 : -.105, .01, 0, b[`th${s}`].p), to = V().subVectors(ankles[i], hip), far = clamp(to.length(), .15, THIGH + SHIN - .001); to.normalize();
    // The knee goes where the boot points, and half with the hips.
    const f = feet[i], out = V().set(Math.sin(rad(f.yaw)), 0, Math.cos(rad(f.yaw))).add(V().set(0, 0, 1).applyQuaternion(turn).multiplyScalar(.6)); out.addScaledVector(to, -out.dot(to)).normalize();
    const along = (THIGH * THIGH + far * far - SHIN * SHIN) / (2 * far), knee = V().copy(hip).addScaledVector(to, along).addScaledVector(out, Math.sqrt(Math.max(0, THIGH * THIGH - along * along))), x = V().crossVectors(out, to);
    b[`th${s}`].q.copy(axes(x, V().subVectors(hip, knee).normalize())); b[`sh${s}`].p.copy(knee); b[`sh${s}`].q.copy(axes(x, V().subVectors(knee, ankles[i]).normalize())); b[`ft${s}`].p.copy(ankles[i]); of(`ft${s}`, 0, BALL[0], BALL[1], b[`to${s}`].p);
  }
}
/** Brings one hand to a point. The shoulder goes a little after it. `along`: what the fist is closed round, and how much. `steady`: how firmly the back of the hand stays with the forearm where that comes to lie along the weapon, or it would flip over there, and `over`: how much of that goes by way of his palm, or it rolls right round in one tick. */
function arm(s: 'R' | 'L', to: T.Vector3, along: T.Vector3, round: number, elbow: number, steady = 0, over = 0) {
  const b = bones, side = s === 'R' ? -1 : 1, clav = b[`clav${s}`]; of('chest', side * .035, .08, .01, clav.p); const rest = V().set(side, 0, 0).applyQuaternion(b.chest.q), want = V().subVectors(to, clav.p).normalize();
  clav.q.copy(b.chest.q).premultiply(Q().slerp(Q().setFromUnitVectors(rest, want), .2 * smoothstep(rest.dot(want), -1, -.3) /* right across his chest it could go either way round */)); const upper = of(`clav${s}`, side * .215, .03, -.01, b[`ua${s}`].p);
  const trunk = M().compose(V().set(-side * .25, -.48, 0).applyQuaternion(b.chest.q).add(upper), b.chest.q, V().set(1, 1, 1)), seen = V().copy(to).applyMatrix4(M().copy(trunk).invert()), out = M(), bend = reach(out, trunk, side, seen, .25, 0, elbow, 1);
  b[`ua${s}`].q.setFromRotationMatrix(out); b[`fa${s}`].q.copy(b[`ua${s}`].q).multiply(Q().setFromAxisAngle(X, bend)); of(`ua${s}`, 0, -UA, 0, b[`fa${s}`].p); of(`fa${s}`, 0, -FA, 0, b[`ha${s}`].p);
  // A fist holds along its own z, square to the forearm. A wrist gives about 60 degrees, and the hand slides round the handle for the rest.
  const fore = b[`fa${s}`].q, y = V().set(0, 1, 0).applyQuaternion(fore), z = V().copy(along).addScaledVector(y, -.55 * along.dot(y)).normalize(), x = V().crossVectors(y, along).add(V().set(steady, 0, -side * over).applyQuaternion(fore)); x.addScaledVector(z, -x.dot(z)).normalize(); const full = Q().setFromRotationMatrix(M().makeBasis(x, V().crossVectors(z, x), z));
  b[`ha${s}`].q.copy(fore).slerp(full, round);
}
function written(row = new Float32Array(ROW)) {
  bones.pelvis.p.toArray(row, 0); bones.ftR.p.toArray(row, 3); bones.ftL.p.toArray(row, 6); for (const s in Qs) bones[s as keyof typeof Qs].q.toArray(row, Qs[s as keyof typeof Qs]); return row;
}
/** From the hips up to the shoulders the trunk is measured as people.ts draws it: from below, as one piece. */
const trunk = (x: number, y: number, z: number) => of('chest', x, y - .37, z);
const ground = (m: Man, toward: number) => M().compose(V().set(m.x, m.y, m.z), Q().setFromAxisAngle(UP, toward), V().setScalar(m.tall));
const off = (yaw: number, toward: number) => { const a = yaw - toward; return Math.atan2(Math.sin(a), Math.cos(a)) * T.MathUtils.RAD2DEG; };

/** Which way the axe points as he holds it up against the sword, if that comes nowhere near it, and where it ends up as his hand opens: behind him on his right, away from the one with the sword. */
const GUARD = pointing(10, 62), KNOCKED = pointing(-138, -8);
/** How the axe is turned at a tick, up to HOLDS after the cut. It is top-heavy: off the sword it starts slowly, gathers speed at the end of his arm, slows down as the arm gives, and goes on out of his hand with what is left. */
function topples(q: T.Quaternion, t: number, low = 0) {
  const /** by way of his right, clear of his head and back: one who crouches has that further round */ OUT = pointing(-96 - 30 * low, 42), u = clamp((t - BEAT - LEANS) / (HOLDS - BEAT - LEANS), 0, 1), e = u * u * (2.63 - 1.63 * u), over = Q().setFromUnitVectors(V().set(0, 0, 1).applyQuaternion(q), OUT).multiply(q), down = Q().setFromUnitVectors(OUT, KNOCKED).multiply(over); return q.slerp(over, e).slerp(over.slerp(down, e), e);
}
/** The axeman, up to the tick the blade is through. */
export function victimPose(t: number, { knight: k, victim: v, axe: until }: Pick<Pair, 'knight' | 'victim' | 'axe'>): Posed {
  t = clamp(t, FROM, 0); const to = Math.atan2(k.x - v.x, k.z - v.z), feet = ground(v, to), low = v.low ?? 0, s = mixes(SHRINK(t), COWER.hips(t), low), face = mixes(FACE(t), COWER.face(t), low), a = mixes(ARMS(t), COWER.arms(t), low), off0 = off(v.yaw, to);
  const right = boot(v, to, 0, { x: -.13, z: -.2, yaw: off0 - 40, up: 0, heel: 0 }), left = boot(v, to, 3, { x: .1, z: .2, yaw: off0 - 4, up: 0, heel: 0 }), both: [Boot, Boot] = [right, left], front = right.z > left.z ? 0 : 1, f = both[1 - front];
  // The blow sends him a stumbling step back, his weight after that foot and down on it, and it stands again before the cut.
  both[1 - front] = step(f, t, BEAT + LEANS, -2, f.x, f.z - .28 * (1 - .5 * low), f.yaw, .11); const mid = [(right.x + left.x) / 2, (right.z + left.z) / 2];
  // He turns his chest and his face to the one with the sword, his hips stay where his feet are.
  stand([s[0] + mid[0], s[1], s[2] + mid[1], s[3] + off0, s[4], s[5]], turned(s[6] + off0 * lerp(1, .55, smoothstep(t, -14, -3)), s[7], s[8]), turned(face[0], face[1], face[2]), both);
  const lean = clamp(t - BEAT, 0, LEANS), n = Math.min(LEANS - 1, Math.floor(lean)), q = until ? until[n].clone().slerp(until[n + 1], lean - n) : upright(GUARD), axe = V().set(0, 0, 1).applyQuaternion(q), was = axe.clone(); topples(q, t, low); axe.set(0, 0, 1).applyQuaternion(q); const hand = trunk(a[0], a[1], a[2]); const held = V().copy(hand).addScaledVector(was /* it is torn out of his left hand, which stays behind where that had it */, HAFT[1] - HAFT[0]), free = smoothstep(a[6], 0, 1);
  // The higher he stands, the more steeply the blade comes up at him: his hand stays under it.
  const above = clamp(.2 + (v.y - k.y) / .5, 0, 1);
  arm('R', hand, axe, 1, .1, .6); arm('L', held.lerp(trunk(a[3], a[4] - .2 * above, a[5]), free), was, 1 - .8 * Math.max(low, smoothstep(t, BEAT, -1)), 0, .6);
  return { feet, row: written(), weapon: M().compose(V().copy(bones.haR.p).addScaledVector(axe, -HAFT[0]), q, V().set(1, 1, 1)).premultiply(feet) };
}
/** The middle of the cut through his neck as that pose has it. */
export const neckOf = (p: Posed) => { const c = Q().fromArray(p.row, Qs.chest), at = V().fromArray(p.row, 0); for (const [j, y] of [['pelvis', .1], ['spine1', .14], ['spine2', .13]] as const) at.add(V().set(0, y, 0).applyQuaternion(Q().fromArray(p.row, Qs[j]))); return at.add(V().set(0, .23, .01).applyQuaternion(c)).applyMatrix4(p.feet); };

/** How far round the boots he leaves with have him from where he struck. */
const leaving = ({ knight: k, victim: v }: Pair) => { if (!k.leaves) return 0; const a = Math.atan2(v.x - k.x, v.z - k.z), b = k.leaves; return clamp(off(Math.atan2(Math.sin(b[2]) + Math.sin(b[5]), Math.cos(b[2]) + Math.cos(b[5])), a) + 30, -110, 110); };
/** What the neck gives back to the arms that cut it: at its worst a tick after the edge is in it, and gone in five. */
const jolt = (t: number) => t > 0 ? t * t * Math.exp(2 - 2 * t) : 0;
/** The sword in the frame of the knight, once the rest of him stands: where his right hand is, and which way it points. */
function sword(t: number, p: Pair) {
  const { flat = 0 } = p, g = GRIP(t), [yaw, up] = BLADE(t), near = Math.exp(-((t / 9) ** 2)), level = Math.exp(-((t / 14) ** 2)), beat = smoothstep(t, -14, BEAT) * (1 - smoothstep(t, -8.5, -2.5)), at = trunk(g[0] - p.near * .12 * near, g[1] + p.high * (p.high < 0 ? .8 : .3) * near, g[2] - Math.max(.16 * p.near * near, soft(.34 * p.near + (p.back ?? 0), .28) /* never into his chest */ * beat) - .045 * jolt(t)), way = pointing(yaw + 40 * Math.max(0, flat - 1) * beat + p.aim[0] * level + leaving(p) * smoothstep(t, 26, 58), up + p.aim[1] * near - 40 * Math.min(1, flat) * beat);
  // Both hands have to get there. After the cut the sword pulls his shoulders forward and his arms straight.
  const most = .518 + .025 * smoothstep(t, 0, 5) * (1 - smoothstep(t, 24, 40));
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const from = trunk(s * .25, .48, 0), hand = V().copy(at).addScaledVector(way, s < 0 ? 0 : OTHER).sub(from), far = hand.length(); if (far > most) at.addScaledVector(hand, most / far - 1); }
  return { at, way, elbow: g[3] };
}
function body(t: number, p: Pair) {
  const { knight: k, victim: v } = p, to = Math.atan2(v.x - k.x, v.z - k.z), h = HIPS(t), c = CHEST(t), e = EYES(t), near = Math.exp(-((t / 9) ** 2)), come = off(k.yaw, to) + 36, left0 = 1 - smoothstep(t, FROM, -6);
  // He goes over from how he stands to under where the blow needs him: first the rear foot, then the front one steps in, and he turns on the ball of the rear one until the sword takes it off the ground and round in front of him.
  const { inn, by } = p, rear: Boot = { x: by - .16, z: -.16, yaw: -52, up: 0, heel: 0 }, fore: Boot = { x: by + .1, z: .1, yaw: -8, up: 0, heel: 0 }, r0 = boot(k, to, 0, rear), l0 = boot(k, to, 3, fore), r1 = boot(k, to, 0, { ...rear, z: -.28 }, 'leaves'), l1 = boot(k, to, 3, { ...fore, z: -.04 } /* a step clear of whoever lies there */, 'leaves');
  const drive = smoothstep(t, -10, -1), hold = rear.z + inn; let r = Math.hypot(r0.x - rear.x, r0.z - hold) > .06 ? step(r0, t, FROM, -8, rear.x, hold, rear.yaw, .05) : r0; r = { ...r, yaw: r.yaw + 46 * drive, heel: r.heel + 58 * drive };
  const past = Math.min(.44 + inn - p.near * .24, (p.room ?? 9) - ROOM) /* short of the legs that fold up in front of him */; r = step(r, t, .5, 10, by - .06, past, 88, .07); let l = step(l0, t, -11, -2, by + .13, .22 + inn, 4, .05); l = { ...l, yaw: l.yaw + 40 * smoothstep(t, 2, 10) }; l = step(l, t, 10, 20, by + .30, Math.min(-.10 + inn, past - .42), 82, .06) /* the sword pulls him on, and he catches himself on a wide stance */; r = step(r, t, 24, 38, r1.x, r1.z, r1.yaw, .08) /* and that one catches up */; l = step(l, t, 41, 55, l1.x, l1.z, l1.yaw, .04);
  // His weight starts over the boots he came with and ends over those he leaves with, turned as they are.
  const there = smoothstep(t, FROM, -4), gone = smoothstep(t, 21, 58), back = smoothstep(t, 20, 40) /* with the foot that goes back, or he hangs forward off both */, over = (c: 'x' | 'z', a: Boot, b: Boot) => (a[c] + b[c] - rear[c] - fore[c]) / 2, sx = by + lerp(over('x', r0, l0) * (1 - there), over('x', r, l), back), sz = lerp(lerp(over('z', r0, l0), inn, there) - .6 * (.44 + inn - past) * smoothstep(t, 8, 19) /* where his feet stand further back he does not hang in front of them */, over('z', r, l), back), go = leaving(p) * gone;
  const round = 16 * Math.sin((t - 56) / 17) * smoothstep(t, 56, 72) /* he looks round for more of them, his chest after his eyes */, idle = smoothstep(t, 20, 38), air = Math.sin((t - 30) / 12) * idle /* he is out of breath */, sway = (1 - Math.cos((t - 30) / 24)) * idle /* and shifts his weight from one leg to the other */, deep = Math.min(0, p.high), chest = turned(c[0] + come * left0 * .7 + go + round + 4 * sway - 5 * jolt(t), c[1] + 8.5 * air + 7 * jolt(t) - deep * 34 * near - Math.max(0, p.high) * 14 * near, c[2] - 4.5 * sway), hips = [h[0] + sx - .11 * sway, h[1] + deep * .16 * near + .026 * air - .012 * sway, h[2] + sz, h[3] + come * left0 + go + 3 * sway, h[4] - deep * 10 * near, h[5] + 3.5 * sway];
  const looks = (x: number, y: number, z: number) => V().set(x, y, z), gap = Math.hypot(v.x - k.x, v.z - k.z) / k.tall, neck = V().copy(p.neck).applyMatrix4(ground(k, to).invert()), fallen = looks(-.05, (v.y - k.y) / k.tall + .15, gap + .35), about = go + 3 * round, next = looks(4 * Math.sin(rad(about)), 1.25, 4 * Math.cos(rad(about))), [turn, up] = BLADE(t), steel = looks(hips[0], hips[1] + .25, hips[2] + .1).addScaledVector(pointing(turn, up), .75);
  const target = neck.lerp(fallen, clamp(e[0], 0, 1)).lerp(steel, clamp(e[1], 0, 1)).lerp(next, clamp(e[2], 0, 1)), eyes = V().set(hips[0], hips[1] + .66, hips[2] + .05), d = target.sub(eyes), yaw = Math.atan2(d.x, d.z) * T.MathUtils.RAD2DEG, down = Math.atan2(-d.y, Math.hypot(d.x, d.z)) * T.MathUtils.RAD2DEG;
  stand(hips, chest, turned(c[0] + go + soft(off(rad(yaw), rad(c[0] + go)), 62), soft(down, 28) + 3 + 6 * jolt(t), c[2] * .4), [r, l]); return to;
}
/** The knight. */
export function knightPose(t: number, p: Pair): Posed {
  t = clamp(t, FROM, LAST); const swing = (t: number) => { const [a, b] = [t - .25, t + .25].map(t => (body(t, p), sword(t, p))); return b.at.addScaledVector(b.way, .7).sub(a.at).addScaledVector(a.way, -.7); }, moves = t > 0 && t < FREED ? swing(0).normalize().lerp(swing(FREED).normalize(), t / FREED) /* held fast in the neck it does not roll over */ : swing(t), to = body(t, p), w = sword(t, p), feet = ground(p.knight, to);
  // The edge leads: the blade is turned the way that its middle moves for as long as it is quick, and otherwise the way it would swing to his left.
  const quick = smoothstep(t, -4.5, -1.5) * (1 - smoothstep(t, 9, 18)), edge = V().crossVectors(UP, w.way).normalize(); moves.addScaledVector(w.way, -moves.dot(w.way)).normalize(); edge.lerp(moves, quick).addScaledVector(w.way, -edge.dot(w.way)).normalize();
  const firm = .4 * smoothstep(t, 1, 6) /* his wrist does not roll over as the sword comes round past his arm */; arm('R', w.at, w.way, 1, w.elbow, firm, .8 * firm); arm('L', V().copy(w.at).addScaledVector(w.way, OTHER), w.way, 1, w.elbow, firm, .8 * firm);
  return { feet, row: written(), weapon: M().makeBasis(edge, V().crossVectors(w.way, edge), w.way).setPosition(w.at).premultiply(feet) };
}
/** Makes the two ready, or nothing if they stand in a way this was not written for. `neck`: where his neck is drawn at 0, if not where victimPose has it. */
export function pairUp(knight: Man, victim: Man, neck = neckOf(victimPose(0, { knight, victim }))): Pair | undefined {
  const x = victim.x - knight.x, z = victim.z - knight.z, gap = Math.hypot(x, z), to = Math.atan2(x, z); if (gap < .66 || gap > 1.32 || Math.abs(victim.y - knight.y) > .75 || Math.abs(off(knight.yaw, to)) > 95 || Math.abs(off(victim.yaw, to + Math.PI)) > 80) return;
  const at = V().copy(neck).applyMatrix4(ground(knight, to).invert()), p: Pair = { knight, victim, neck: V().copy(neck), aim: [0, 0], high: clamp(at.y - 1.24, -.7, .7), near: 1 - smoothstep(at.z, .5, .95), inn: 0, by: clamp(at.x, -.32, .32), room: Math.min(...([0, 3] as const).map(s => boot({ ...knight, boots: victim.boots }, to, s, { x: 0, z: gap / knight.tall - .2, up: 0, yaw: 0, heel: 0 }).z)) }; p.inn = Math.max(0, at.z - 1.25) - clamp(1 - at.z, 0, .36); if (p.inn > .5) return;
  // The leading edge is in the middle of the neck at 0. What still misses is taken out of the aim.
  let z0 = 0; for (let i = 0; i < 12; i++) { const m = knightPose(0, p).weapon, inv = M().copy(m).invert(), hit = V().copy(neck).applyMatrix4(inv); z0 = hit.z; const goal = V().copy(neck).addScaledVector(V().setFromMatrixColumn(m, 0), -EDGE).applyMatrix4(ground(knight, to).invert()).sub(V().setFromMatrixPosition(m).applyMatrix4(ground(knight, to).invert())); p.aim = [Math.atan2(goal.x, goal.z) * T.MathUtils.RAD2DEG, Math.atan2(goal.y, Math.hypot(goal.x, goal.z)) * T.MathUtils.RAD2DEG]; }
  p.axe = leant(p, upright(GUARD), t => [knightPose(t, p).weapon, victimPose(t, { knight, victim })]).axe; return z0 < CUTS[0] || z0 > CUTS[1] || Math.abs(p.aim[0]) > 48 ? undefined : p;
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
/** The joints of such a pose in the world, in the order of JOINTS in ragdoll.ts: hips, chest, neck, then shoulder, elbow, hand right and left, then hip, knee, ankle right and left. */
export function jointsOf({ feet, row }: Pick<Posed, 'feet' | 'row'>, out = new Float32Array(45)) {
  const q = Q(), p = V(), at = (o: T.Vector3, j: keyof typeof Qs, x: number, y: number, z: number) => V().set(x, y, z).applyQuaternion(q.fromArray(row, Qs[j])).add(o), hips = V().fromArray(row, 0), chest = at(at(at(hips, 'pelvis', 0, .1, 0), 'spine1', 0, .14, 0), 'spine2', 0, .13, 0), all = [hips, chest, at(chest, 'chest', 0, .13, 0)];
  for (const s of ['R', 'L'] as const) { const side = s === 'R' ? -1 : 1, sh = at(at(chest, 'chest', side * .035, .08, .01), `clav${s}`, side * .215, .03, -.01), el = at(sh, `ua${s}`, 0, -UA, 0); all.push(sh, el, at(el, `fa${s}`, 0, -FA, 0)); }
  for (const s of ['R', 'L'] as const) { const hip = at(hips, 'pelvis', s === 'R' ? -.105 : .105, .01, 0); all.push(hip, at(hip, `th${s}`, 0, -THIGH, 0), V().fromArray(row, s === 'R' ? 3 : 6)); }
  all.forEach((v, i) => p.copy(v).applyMatrix4(feet).toArray(out, i * 3)); return out;
}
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
const mixed = (a: T.Matrix4, b: T.Matrix4, k: number) => { const p = V(), q = Q(), s = V(), o = V(), r = Q(); a.decompose(p, q, s); b.decompose(o, r, V()); return M().compose(p.lerp(o, k), q.slerp(r, k), s.setScalar(1)); };
const turnOf = (m: T.Matrix4) => { const q = Q(); m.decompose(V(), q, V()); return q; };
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
const handOf = (p: Pick<Posed, 'feet' | 'row'>, s: 'R' | 'L') => { const j = jointsOf(p), at = V().fromArray(j, s === 'R' ? 15 : 24), q = Q(); p.feet.decompose(V(), q, V()); return M().compose(at, q.multiply(Q().fromArray(p.row, Qs[`ha${s}`])), V().set(1, 1, 1)); };

/** How far down the haft from where a weapon is measured the right hand of each has it, and the left one. */
const HELD = { knight: [0, OTHER], axeman: [HAFT[0], HAFT[1]] } as const;
/** Bends an arm of a row until its hand is at a point of the world. */
function reaches(p: Pick<Posed, 'feet' | 'row'>, s: 'R' | 'L', to: T.Vector3) {
  const inv = M().copy(p.feet).invert(), j = jointsOf(p), n = s === 'R' ? 9 : 18, at = V().fromArray(j, n).applyMatrix4(inv), go = V().copy(to).applyMatrix4(inv).sub(at), far = clamp(go.length(), .05, UA + FA - .002), bend = Math.PI - Math.acos(clamp((UA * UA + FA * FA - far * far) / (2 * UA * FA), -1, 1)), ua = Q().fromArray(p.row, Qs[`ua${s}`]), fa = Q().fromArray(p.row, Qs[`fa${s}`]), ha = Q().copy(fa).invert().multiply(Q().fromArray(p.row, Qs[`ha${s}`]));
  fa.copy(ua).multiply(Q().setFromAxisAngle(X, -bend)); const is = V().set(0, -UA, 0).applyQuaternion(ua).add(V().set(0, -FA, 0).applyQuaternion(fa)).normalize(), turn = Q().setFromUnitVectors(is, go.normalize());
  ua.premultiply(turn).toArray(p.row, Qs[`ua${s}`]); fa.premultiply(turn).toArray(p.row, Qs[`fa${s}`]); fa.multiply(ha).toArray(p.row, Qs[`ha${s}`]);
}
/** Bends him back from his own axe, out of the hips, as far as the haft would go through his face or his chest: that is pressed in on him by the sword. His hands and the axe stay where they are. `k`: how much of that he does. On his way into it he has time for only some of that, and holds the axe further out for the rest: `loose`, as no sword is on it yet. */
function shies(p: Posed, k: number, loose: boolean): Posed {
  if (k <= 0 && !loose) return p; const { row, feet } = p, inv = M().copy(feet).invert(), haft = [-.23, .84].map(z => V().set(0, 0, z).applyMatrix4(p.weapon).applyMatrix4(inv)), hands = (['R', 'L'] as const).map(s => [s, V().setFromMatrixPosition(handOf(p, s)).applyMatrix4(inv), row.slice(Qs[`ha${s}`], Qs[`ha${s}`] + 4)] as const), out = V(), q = Q(), v = V(), at = (o: T.Vector3, j: keyof typeof Qs, y: number, z = 0) => V().set(0, y, z).applyQuaternion(q.fromArray(row, Qs[j])).add(o);
  /** How deep it is in him, which way out of him that lies, and how high up. */
  const inside = () => { const hips = V().fromArray(row, 0), chest = at(at(at(hips, 'pelvis', .1), 'spine1', .14), 'spine2', .13), head = at(at(chest, 'chest', .13), 'neck', .08, .01), way = V(); let deep = 0, high = 1; for (const [low, top, wide] of [[at(chest, 'chest', -.17), at(chest, 'chest', .09), .175], [at(head, 'head', .04), at(head, 'head', .16), .14]] as const) for (let i = 0; i < 5; i++) for (let j = 0; j < 25; j++) { const on = V().copy(low).lerp(top, i / 4), d = v.copy(haft[0]).lerp(haft[1], j / 24).sub(on), by = wide - d.length(); if (by > deep) { deep = by; high = on.y - hips.y; way.copy(d); } } const front = V().set(0, 0, 1).applyQuaternion(q.fromArray(row, Qs.chest)); return { deep, high, front, way: way.addScaledVector(front, Math.max(0, .05 - way.dot(front))).setY(0).normalize() }; };
  let bent = 0, i = inside(); for (let n = 0; k > 0 && n < (k < 1 ? 1 : 4) && i.deep && bent < .3; n++, i = inside()) { const by = Math.min(.3 - bent, k * i.deep / Math.max(.25, i.high)), turn = Q().setFromAxisAngle(v.set(-i.way.z, 0, i.way.x), by); bent += by; for (const j of ['spine1', 'spine2', 'chest', 'neck', 'head', 'clavR', 'clavL', 'uaR', 'uaL', 'faR', 'faL'] as const) q.fromArray(row, Qs[j]).premultiply(turn).toArray(row, Qs[j]); }
  for (let n = 0; loose && n < 3 && i.deep; n++, i = inside()) { v.copy(i.front).multiplyScalar(i.deep); out.add(v); for (const h of haft) h.add(v); }
  if (!bent && !out.lengthSq()) return p; for (const [s, hand, turn] of hands) { reaches(p, s, hand.add(out).applyMatrix4(feet)); row.set(turn, Qs[`ha${s}`]); }
  v.setFromMatrixPosition(p.weapon).applyMatrix4(inv).add(out).applyMatrix4(feet); p.weapon.setPosition(v); return p;
}
/** The body as it goes down, one tick after the other from 1: the joints of the fall put back into rows. `floor`: how high the ground is, seen from his own. */
function* lying(start: Posed, way: Falling, floor: (x: number, z: number) => number): Generator<Float32Array, never> {
  const inv = M().copy(start.feet).invert(), base = turnOf(start.feet), back = base.clone().invert(), q0 = (j: keyof typeof Qs) => Q().fromArray(start.row, Qs[j]);
  // How a limb is turned: along its bone, and round it so that the joint in its middle bends the way that joint does. Nearly straight it keeps the turn it had.
  const limbs = ([['uaR', 'faR', 3, -1], ['uaL', 'faL', 6, -1], ['thR', '', 9, 1], ['thL', '', 12, 1]] as const).map(([upper, lower, at, way]) => ({ upper, lower, at, way, q: q0(upper) }));
  const fists = (['R', 'L'] as const).map(s => q0(`fa${s}`).invert().multiply(q0(`ha${s}`))), soles = [q0('ftR'), q0('ftL')];
  for (let t = 1; ; t++) {
    way.to(t); const j = Array.from({ length: 15 }, (_, i) => V().fromArray(way.all[t], i * 3).applyMatrix4(inv)), row = new Float32Array(ROW), put = (n: keyof typeof Qs, q: T.Quaternion) => q.toArray(row, Qs[n]); j[0].toArray(row, 0); j[11].toArray(row, 3); j[14].toArray(row, 6);
    // His back bends between his hips and his ribs, which turn each by themselves.
    const [low, high] = [0, 4].map(i => Q().fromArray(way.turns[t], i).premultiply(back).multiply(base)); for (const [n, k] of [['pelvis', 0], ['spine1', .2], ['spine2', .8], ['chest', 1], ['neck', 1], ['head', 1], ['clavR', 1], ['clavL', 1]] as const) put(n, low.clone().slerp(high, k).multiply(q0(n)));
    limbs.forEach((l, i) => {
      const a = V().subVectors(j[l.at + 1], j[l.at]).normalize(), b = V().subVectors(j[l.at + 2], j[l.at + 1]).normalize(), y = V().copy(a).negate(), had = V().set(0, 1, 0).applyQuaternion(l.q); l.q.premultiply(Q().setFromUnitVectors(had, y));
      const x = V().set(1, 0, 0).applyQuaternion(l.q), hinge = V().crossVectors(a, b).multiplyScalar(l.way), firm = hinge.length(); if (firm > 1e-4) { hinge.divideScalar(firm); const by = Math.atan2(V().crossVectors(x, hinge).dot(y), x.dot(hinge)), k = smoothstep(firm, .05, .45); l.q.premultiply(Q().setFromAxisAngle(y, clamp(by * k, -.35, .35))); }
      put(l.upper, l.q); x.set(1, 0, 0).applyQuaternion(l.q); const yb = V().copy(b).negate(); x.addScaledVector(yb, -x.dot(yb)).normalize(); const lower = axes(x, yb);
      if (l.lower) { put(l.lower, lower); put(i ? 'haL' : 'haR', Q().copy(lower).multiply(Q().copy(fists[i]).slerp(Q().setFromAxisAngle(X, -.25), smoothstep(t, 2, i ? 26 : 12)))); return; }
      // A boot stays as it stands until the ankle has no more to give, and then goes with the shin, toes hanging. It never goes into the ground.
      const s = soles[i - 2], stood = s.clone(), rel = Q().copy(lower).invert().multiply(s), slack = Q().setFromAxisAngle(X, .5), far = rel.angleTo(slack); rel.slerp(slack, Math.max(far > .85 ? 1 - .85 / far : 0, .045 * smoothstep(t, 6, 30))); s.copy(lower).multiply(rel);
      for (let n = 0; n < 3; n++) for (const [py, pz] of [[BALL[0], .2], [BALL[0], .06], [BALL[0], -.05]]) { const r = V().set(0, py, pz).applyQuaternion(s), low = floor(j[l.at + 2].x + r.x, j[l.at + 2].z + r.z) + .012 - j[l.at + 2].y - r.y; if (low <= 0) continue; const flat = Math.hypot(r.x, r.z); if (flat < .02) continue; s.premultiply(Q().setFromAxisAngle(V().set(-r.z / flat, 0, r.x / flat), Math.min(.5, low / flat))); }
      const quick = s.angleTo(stood); if (quick > .16) s.copy(stood.slerp(s, .16 / quick));
      put(i === 2 ? 'ftR' : 'ftL', s); put(i === 2 ? 'toR' : 'toL', s);
    });
    yield row;
  }
}
/** The dead man from 0 on, as far as it is worked out: his rows, where his axe is, and what works them out up to a tick. */
interface Body { rows: Float32Array[]; axe: T.Matrix4[]; /** works out a few ticks of the fall alone. Whether that is far enough for his axe to miss where he will lie */ falls(): boolean; to(tick: number): void }
/** Which way round the weapon turns between two ways to stand, the right hand and the left one on it, and his hips. */
type Ways = [T.Quaternion, T.Quaternion, T.Quaternion, T.Quaternion];
const fist = (d: Posed, s: 'R' | 'L') => turnOf(d.weapon).invert().multiply(turnOf(handOf(d, s)));
const chestOf = (d: Pick<Posed, 'feet' | 'row'>) => turnOf(d.feet).multiply(Q().fromArray(d.row, Qs.chest)), /** the weapon seen from his chest */ borne = (d: Posed) => chestOf(d).invert().multiply(turnOf(d.weapon));
/** The ways that never turn him fast, out of how he stands and a few of the poses he goes to, with how far the weapon and the hands are by then. */
function waysOf(was: Posed, all: [is: Posed, weapon: number, hands: number][], leaves = false): Ways {
  const mid = all[all.length >> 1][0], pick = (of: (d: Posed) => T.Quaternion, n: 1 | 2, on?: T.Quaternion[]) => {
    const from = of(was), way = Q().copy(from).invert().multiply(of(mid)), [a, b] = [way, Q().set(-way.x, -way.y, -way.z, -way.w)].map(way => { const path = all.map((p, i) => { const q = swings(from, of(p[0]), p[n], way); return on ? q.premultiply(on[i]) : q; }); return { way, path, worst: Math.max(...path.slice(1).map((q, i) => q.angleTo(path[i]))) }; }); return a.worst < b.worst ? a : b;
  }, w = pick(d => leaves ? borne(d) : turnOf(d.weapon), 1); return [w.way, pick(d => fist(d, 'R'), 2, w.path).way, pick(d => fist(d, 'L'), 2, w.path).way, pick(d => turnOf(d.feet).multiply(Q().fromArray(d.row, Qs.pelvis)), 1).way];
}
/** How far he is in it at a tick of the start, his weapon and how the hands have that. The one who dies has his axe out of the way first, and lets go of it only then. */
const joins = (t: number, dies: boolean): [number, number] => dies ? [(softly(t, FROM, BEAT) + clamp((t - FROM) / (BEAT - FROM), 0, 1)) / 2 /* it may have to go a long way round to the sword */, softly(t, FROM, BEAT)] : [softly(t, FROM, BEAT), softly(t, FROM, -3)];
/** How far all the rest of him is, and each of his feet. `far`: one who has a long way to go has to be quicker, or his sword does not get to the axe; and how far the other is down on his haunches, for he takes longer to come up out of that. */
const into = (t: number, dies: boolean, far = 0) => softly(t, FROM, dies ? -6 + 1.5 * far : -6 - 3 * far), stepped = (t: number) => [clamp((t - FROM) / 9, 0, 1), clamp((t - FROM) / 9, 0, 1)];
/** One such death: who, when, and what has been worked out about it. */
interface Kill { f: Fate; at: number; slots: [number, number]; pair: Pair; body?: Body; /** what is left to work out about how the two weapons meet: nothing of that shows on the very first tick */ meets?(): void; feet: T.Matrix4; /** how they stood at the start, however one gets there */ stood: [Drawn, Drawn]; /** which way each turns his weapon and his hands from there to where this has them */ ways: [Ways?, Ways?]; /** and he from this to what comes after it, by when he leaves */ back?: { at: number; ways?: Ways } }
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
  const T0 = idx.down.get(id)!, slot = idx.slot.get(id)!, w = idx.wounds.get(id)?.findLast(w => w.last), by = idx.slot.get(w?.by ?? ''); if (!w || by === undefined || w.part !== 'head' || w.how !== 'cut' || r.bodies[by].type !== 'knight') return null;
  const f = fateAt(r, id, T0); if (!f?.at || f.off !== 'head' || !f.swung || f.tick !== T0 || f.maul || f.flung || f.falls) return null;
  const { all, late } = killsOf(r), had = all.get(f); if (had !== undefined) return had; const no = () => { all.set(f, null); return null; };
  const from = T0 + FROM, a = stands(r, by, T0), b = stands(r, slot, T0), was = stands(r, slot, from); if (!a || !b || !was) return; if (b.tips) b.y = was.y; /* tipping over he sinks into the ground */ if (r.bodies[slot].born > from || r.bodies[by].born > from || (idx.down.get(w.by) ?? Infinity) <= T0 /* what comes later nobody knows yet who watches live */ || [...all.values()].some(k => k?.slots[0] === by && Math.abs(k.at - T0) < APART)) return no();
  // Somebody who is down, up on something or in the middle of a jump then is in no state for it.
  for (const s of [by, slot]) for (const t of [from, T0 - 8]) { pose(r, s, t, frameAt(r, t), pos); const code = Math.floor(pos[8] + 1e-3); if (code !== ANIM.move && code !== ANIM.strike && code !== ANIM.shield && code !== ANIM.cower || 1 - 2 * (pos[3] ** 2 + pos[5] ** 2) < .85) return no(); }
  const k = glance(r, by, T0, peek), v = glance(r, slot, T0, peek); if (!k || !v) { late.add(f); return no(); } // decided once: a model that comes later changes nobody in the middle of it
  const pair = pairUp({ ...a, yaw: yawOf(k), tall: tallOf(k), boots: bootsOf(k) }, { ...b, yaw: yawOf(v), tall: tallOf(v), low: 1 - smoothstep((V().setFromMatrixPosition(v.bones[SLOT.pelvis]).y - b.y) / tallOf(v), .54, .68), boots: bootsOf(v) }); if (!pair) return no();
  const way = (n: number) => waysOf([k, v][n], [-16, -13, -10, -7, -4, -1].map(t => [(n ? victimPose : knightPose)(t, pair), ...joins(t, !!n)])), kill: Kill = { f, at: T0, slots: [by, slot], pair, feet: victimPose(0, pair).feet, stood: [k, v], ways: [way(0), way(1)] }; all.set(f, kill); severs(r, kill);
  // Where the two weapons meet is taken from both as they are drawn then: on their way into it neither is quite where this has him.
  kill.meets = () => { kill.meets = () => { kill.meets = undefined; kill.ways[1] = way(1); }; const hips = ({ row, feet }: Posed) => V().fromArray(row, 0).applyMatrix4(feet); pair.far = smoothstep(hips(k).distanceTo(hips(knightPose(BEAT, pair))), .3, .5);
    const then = (t: number, n: number) => joined(kill.stood[n], (n ? victimPose : knightPose)(t, pair), true, !!n, into(t, !!n, n ? pair.victim.low : pair.far), ...joins(t, !!n), stepped(t), kill.ways[n]).p, hangs: Posed[] = [], hit = leant(pair, turnOf(kill.feet).invert().multiply(turnOf(v.weapon)), t => [then(t, 0).weapon, hangs[t - BEAT] ??= then(t, 1)]);
    pair.axe = hit.axe; if (hit.at.length) knocks(r, { tick: T0 + BEAT, pos: hit.at[0].toArray(), grinds: hit.at.map(p => p.toArray()), name: 'clash', vol: .6, rate: 1.3 }); };
  let laid = LAIDS.get(r); if (!laid) LAIDS.set(r, laid = new Map()); laid.set(slot, (tick, out) => { if (tick < T0) return; const p = fallen(r, kill, tick - T0), q = Q(), neck = neckOf(p); p.feet.decompose(V(), q, V()); q.multiply(Q().fromArray(p.row, Qs.chest)).toArray(out, 3); neck.addScaledVector(V().set(0, 1, 0).applyQuaternion(q), -.62).toArray(out, 0); });
  return kill;
}
/** The head leaves from where it sat, and lands when it lands from there. */
function severs(r: Recording, { f, at, pair }: Kill) {
  const p = victimPose(0, pair), K = pair.victim.tall, head = V().set(0, .08, .01).applyQuaternion(Q().fromArray(p.row, Qs.neck)).multiplyScalar(K), turn = Q(); p.feet.decompose(V(), turn, V()); head.applyQuaternion(turn).add(V().copy(neckOf(p)).add(V().set(0, -.1, 0).applyQuaternion(Q().copy(turn).multiply(Q().fromArray(p.row, Qs.chest))).multiplyScalar(K)));
  const [x, g, z, face] = f.at!, dx = head.x - x, dz = head.z - z, thud = f.cues.find(c => c[1] === 'thud' && c[2] === .34); f.up = (head.y - g) / K; f.from = [dx * Math.cos(face) - dz * Math.sin(face), dx * Math.sin(face) + dz * Math.cos(face)];
  // The blade shoves it along for a moment, and then it goes straight away from the one who struck it: across it would fly past his chest and hands, and half way between the two it would come down where the body and the axe do.
  const { knight: a, victim: b } = pair, to = Math.atan2(b.x - a.x, b.z - a.z); f.seat = { way: to, cut: to + Math.PI / 2, q: turn.multiply(Q().fromArray(p.row, Qs.head)).toArray() as [number, number, number, number], k: K };
  if (thud) thud[0] = at + Math.ceil(tossed(f, at, f.up * K, K).T * 60 - .5);
}
/** Gets the fall ready. It always comes out the same, however many ticks of it are worked out at once. */
function falling(r: Recording, { at, pair, f }: Pick<Kill, 'at' | 'pair'> & { f?: Fate }): Body {
  const { victim: v, knight } = pair, start = victimPose(0, pair), high = v.y, tiles = new Map<number, number>(), moat = MOAT.water - .3;
  const ground = (x: number, z: number) => { const i = Math.round(x * 10), j = Math.round(z * 10), key = i * 65536 + j; let y = tiles.get(key); if (y === undefined) tiles.set(key, y = Math.max(moat, floorUnder(r, at, i / 10, j / 10, high + .35))); return y; };
  // Whatever stands higher than he could tread on is in his way: walls, steps and loose stones.
  const near = terrainAt(r, at).filter(({ c, h }) => c[1] - h[1] < high + 2 && Math.abs(c[0] - v.x) < h[0] + 2.5 && Math.abs(c[2] - v.z) < h[2] + 2.5), blocks = (masonry(r, v.x, high, v.z, at, true) ?? []).map(([x, y, z, a, b, c, q]) => { const s = Math.abs(Math.sin(q)), e = Math.abs(Math.cos(q)); return { c: [x, y, z], h: [a * e + c * s, b, a * s + c * e] }; });
  const solids = [...near, ...blocks].filter(b => b.c[1] + b.h[1] > high + .35).map(({ c, h }) => ({ c: [...c] as [number, number, number], h: [...h] as [number, number, number] })), upon = (x: number, z: number, y: number) => solids.reduce((low, { c, h }) => { const top = c[1] + h[1]; return top > low && y > top - .15 && Math.abs(x - c[0]) < h[0] && Math.abs(z - c[2]) < h[2] ? top : low; }, ground(x, z));
  // The head takes most of the blow with it. What is left goes into the neck, on the way of the blade and a little away from whoever strikes it.
  const to = Math.atan2(v.x - knight.x, v.z - knight.z), side = Math.sin(to + Math.PI / 2), ahead = Math.cos(to + Math.PI / 2), push: [number, number, number] = [side * .45 + Math.sin(to) * .4, 0, ahead * .45 + Math.cos(to) * .4], low = V();
  const way = faller({ now: jointsOf(start), before: jointsOf(victimPose(-1, pair)), scale: v.tall, push, at: JOINTS.indexOf('neck'), ground, solids }), lies = lying(start, way, (x, z) => { low.set(x, 0, z).applyMatrix4(start.feet); return (ground(low.x, low.z) - high) / v.tall; });
  // The axe hangs in the hand until that opens.
  const rows = [start.row], axe: T.Matrix4[] = [], rel = handOf(start, 'R').invert().multiply(start.weapon), K = V().setScalar(v.tall), base = turnOf(start.feet), hung = (t: number) => topples(pair.axe?.[LEANS].clone() ?? upright(GUARD), t, v.low), still = base.clone().multiply(hung(0)).invert(); let goes: Dropping | undefined, knelt = false, fell = false, slapped = false, rang = false;
  // It misses him as he goes down, the legs of the one who struck him, and by a long way the head.
  const rolls = f && tossed(f, at + 200, f.up! * v.tall, v.tall), rolled = rolls ? [[rolls.x, high, rolls.z, rolls.x, high + .1, rolls.z, 1.6]] : [], /** where that is on its way there */ heads = (t: number) => { if (!f) return []; const h = tossed(f, at + t, f.up! * v.tall, v.tall); return [[h.x, h.y, h.z, h.x, h.y + .1, h.z, .13 * v.tall]]; }, legs = jointsOf(knightPose(6, pair)), line = (j: Float32Array, a: number, b: number, wide: number) => [...j.subarray(a * 3, a * 3 + 3), ...j.subarray(b * 3, b * 3 + 3), wide], clear = (t: number) => { way.to(t + HOLDS); const j = way.all[t + HOLDS]; return [line(j, 0, 2, .16), line(j, 3, 4, .08), line(j, 6, 7, .16), line(j, 7, 8, .16), ...t > 5 ? [line(j, 4, 5, .16)] : [] /* the hand it left */, line(j, 9, 10, .16), line(j, 10, 11, .14), line(j, 12, 13, .16), line(j, 13, 14, .14), line(legs, 9, 10, .1), line(legs, 10, 11, .09), line(legs, 12, 13, .1), line(legs, 13, 14, .09), ...heads(t + HOLDS), ...rolled]; };
  return { rows, axe, falls() { if (way.all.length > 34 + HOLDS) return true; way.to(way.all.length + 5); return false; }, to(tick) {
    while (rows.length <= Math.min(tick, FALLS)) rows.push(lies.next().value);
    for (let i = axe.length; i <= Math.min(tick, HOLDS + DROPS); i++) if (i > HOLDS) { goes ??= dropper({ from: axe[HOLDS].elements, before: axe[HOLDS - 1].elements, ground: upon, slips: [Math.sin(to) * .3 + side * 3, Math.cos(to) * .3 + ahead * 3], clear }); goes.to(i - HOLDS); axe.push(M().fromArray(goes.all[i - HOLDS])); }
      else { const p = V(), q = Q(); handOf({ feet: start.feet, row: rows[i] }, 'R').multiply(rel).decompose(p, q, V()); const grip = V().set(0, 0, HAFT[0] * v.tall); p.add(V().copy(grip).applyQuaternion(q)); q.premultiply(base.clone().multiply(hung(i)).multiply(still)); p.sub(grip.applyQuaternion(q)) /* its head goes on down round the hand */; axe.push(M().compose(p, q, K)); }
    if (f && !knelt && way.all.length > way.knees) { knelt = true; const j = way.all[way.knees], k = [JOINTS.indexOf('kneeR'), JOINTS.indexOf('kneeL')].sort((a, b) => j[a * 3 + 1] - j[b * 3 + 1])[0] * 3; knocks(r, { tick: at + way.knees, pos: [j[k], ground(j[k], j[k + 2]), j[k + 2]], name: 'knees', vol: .3, rate: 1.15 }); }
    if (f && way.hit && !fell) { fell = true; const { tick, x, y, z, speed } = way.hit; knocks(r, { tick: at + tick, pos: [x, y, z], name: 'thud', vol: clamp(.22 * speed, .4, .9), rate: .8 }); const n = tick - HIPS_FIRST, j = way.all[n]; if (n > way.knees + 2) knocks(r, { tick: at + n, pos: [j[0], ground(j[0], j[2]), j[2]], name: 'hips', vol: .4, rate: .95 }); knocks(r, { tick: at + tick + SLAPS, pos: [x, y, z], name: 'chest', vol: .45, rate: .9 }); }
    if (f && way.hit && !slapped && way.all.length > way.hit.tick + SLAPS + 1) { slapped = true; const n = way.hit.tick + SLAPS + 1, j = way.all[n], k = [JOINTS.indexOf('handR'), JOINTS.indexOf('handL')].sort((a, b) => Math.hypot(j[b * 3] - way.hit!.x, j[b * 3 + 2] - way.hit!.z) - Math.hypot(j[a * 3] - way.hit!.x, j[a * 3 + 2] - way.hit!.z))[0] * 3; knocks(r, { tick: at + n, pos: [j[k], ground(j[k], j[k + 2]), j[k + 2]], name: 'hand', vol: .15, rate: 1.5 }); }
    if (f && goes?.hit && !rang) { rang = true; const iron = f.cues.find(c => c[1] === 'clash'); if (iron) iron[0] = at + HOLDS + goes.hit.tick; }
  } };
}
/** How the body lies `t` ticks after the cut, and the axe. */
function fallen(r: Recording, k: Kill, t: number): Posed {
  const { rows, axe, to } = k.body ??= falling(r, k); to(Math.ceil(t) + 6 /* sounds come before the picture they belong to */);
  const i = clamp(t, 0, FALLS), n = Math.min(FALLS - 1, Math.floor(i)), a = clamp(t, 0, HOLDS + DROPS), m = Math.floor(a), s = V().setFromMatrixScale(axe[m]);
  const p: Posed = { feet: k.feet, row: i === n ? rows[n] : between(rows[n], rows[n + 1], i - n), weapon: a === m ? axe[m].clone() : mixed(axe[m], axe[m + 1], a - m).scale(s) };
  // ponytail: when what he lies on goes from under him he sinks straight down with the body the battle has. A second fall would look better.
  const b = r.bodies[k.slots[1]], tick = Math.min(k.at + t, b.died - 1); if (t > 60 && pose(r, b.slot, tick, frameAt(r, tick), pos)) { const deep = V().fromArray(p.row, 0).applyMatrix4(p.feet).y - pos[1] - .35; if (deep > 0) { p.feet = p.feet.clone(); p.feet.elements[13] -= deep * smoothstep(t, 60, 80); p.weapon.elements[13] -= deep * smoothstep(t, 60, 80); } }
  return p;
}
/** How far on he is in it at a tick when he leaves from `a` on: he comes to rest there and goes straight to what is next. If he brought his sword back first, that would go one way round and his chest the other. */
const rests = (t: number, a: number) => t < a ? t : a + soft(t - a, 4);
/** From when to when he goes back to what the battle has him do: at his leisure, or as soon as that cannot wait. Every reason is known a dozen ticks before it counts, live as well. */
function leavesAt(r: Recording, idx: Index, { at, slots: [me], pair: { knight: k } }: Kill, tick: number): [number, number] {
  let from = at + HOLD, to = at + LAST; const give = (a: number, b: number, least = 8) => { a = Math.max(a, at + least); if (a < from) { from = a; to = Math.max(b, a + 18); } }, until = Math.min(to, tick + 18), turns = (t: number, i: number) => pose(r, me, t, i, pos) ? Math.atan2(2 * (pos[3] * pos[5] + pos[6] * pos[4]), 1 - 2 * (pos[3] ** 2 + pos[4] ** 2)) : 0, faced = turns(at, frameAt(r, at));
  const dies = idx.down.get(r.bodies[me].id); if (dies !== undefined && dies <= until) { const f = fateAt(r, r.bodies[me].id, dies); from = Math.min(from, Math.max(dies - 12, at + 2)); to = f?.off || f?.half || f?.flung || f?.flat ? dies : Math.max(dies, from + 14); } /* from then on he is one of the dead. Killed right after his own blow he goes over into that as he falls: in two ticks he would jump there */
  for (let i = since(idx.exchanges, at + 3); i < idx.exchanges.length && idx.exchanges[i].tick <= until; i++) { const e = idx.exchanges[i]; if (e.from === me && e.result === 'windup') give(e.tick - 12, e.tick + 4); else if (e.to === me && e.result !== 'windup') give(e.tick - 10, e.tick); }
  for (let i = frameAt(r, at + 3); i < r.frames.length && r.frames[i].tick <= until; i++) { const t = r.frames[i].tick; if (!pose(r, me, t, i, pos)) break; const code = Math.floor(pos[8] + 1e-3); if (code !== ANIM.move && code !== ANIM.strike && code !== ANIM.shield) { give(t - 12, t + 2); break; } if (Math.hypot(pos[0] - k.x, pos[2] - k.z) > .35 || t > at + 40 && Math.abs(off(turns(t, i), faced)) > 30) { give(t - 8, t + 20, 20 /* he looks at what he has done first */); break; } }
  return [from, to];
}

/** All of this once with nobody there, a little every picture. The first one of a battle is slow, as the browser has not got to know the work yet, and that would show at the first blow. */
function* practises(r: Recording): Generator<void> {
  const knight: Man = { x: 0, y: 0, z: 0, yaw: 0, tall: 1.09 }, victim: Man = { x: 0, y: 0, z: 1.05, yaw: 180, tall: 1.06 }; for (let i = 0; i < 120; i++) { knightPose(i % 40 - 16, { knight, victim, neck: V(), aim: [0, 0], high: 0, near: 0, inn: 0, by: 0 }); const v = victimPose(-i % 16, { knight, victim }); joined(v, v, true, true, .5, .5, .5, [.5, .5]); if (i % 3) yield; }
  for (const x of [0, .1, .2]) { const pair = pairUp(knight, { ...victim, x }); yield; if (!pair) return; waysOf(knightPose(20, pair), [-16, -13, -10, -7, -4, -1].map(t => [knightPose(t, pair), ...joins(t, false)])); yield; const body = falling(r, { at: r.frames[0].tick, pair }); for (let t = 0; t <= 120; t += 2) { body.to(t); yield; } }
}
let practice: Generator<void> | undefined, /** how often drawing somebody unseen has been practised */ drills = 0;
const killsOf = (r: Recording) => { let k = kills.get(r); if (!k) kills.set(r, k = { all: new Map(), late: new Set(), seen: new Map() }); return k; };
/** How somebody stands as the death at `T0` begins. */
function glance(r: Recording, slot: number, T0: number, peek: Peek) { const { seen } = killsOf(r), key = `${slot}:${T0}`; let d = seen.get(key); if (!d) { d = peek(slot, T0 + FROM, T0, T0); if (d) seen.set(key, d); } return d; }
/** Finds every such death that shows at a tick, and how the two stood: before anybody is drawn, since `peek` draws people itself. */
export function readies(r: Recording, idx: Index, tick: number, peek: Peek) {
  if (practice || r.bodies.some(b => b?.type === 'knight')) (practice ??= practises(r)).next();
  if (drills < 100) { const s = r.bodies.findIndex(b => b?.type === (drills % 2 ? 'axeman' : 'knight') && b.born < tick && tick < (idx.down.get(b.id) ?? Infinity)); if (s >= 0 && peek(s, tick, tick, tick)) drills++; }
  const { all, late } = killsOf(r); for (const f of late) if (tick < f.tick + FROM) { late.delete(f); all.delete(f); }
  for (const w of r.wounds ?? []) {
    if (w.tick > tick - FROM + 2 || w.tick > r.frames[r.frames.length - 1].tick /* live, how they stood then is not here yet */) break; if (!w.last || w.part !== 'head' || w.how !== 'cut' || r.bodies[idx.slot.get(w.id) ?? -1]?.type !== 'axeman' || idx.down.get(w.id) !== w.tick) continue;
    if (w.tick > tick - FROM) { const s = idx.slot.get(w.tick > tick - FROM + 1 ? w.by ?? '' : w.id); if (s !== undefined && r.bodies[s].type !== 'axeman' === w.tick > tick - FROM + 1) glance(r, s, w.tick, peek); continue; } // one of them a picture, since it takes a while
    const n = all.size, k = prepared(r, idx, w.id, peek), t = tick - w.tick; if (!k) continue; while (k.meets && t > FROM) { k.meets(); if (t < FROM + 3) break; } if (t < FROM + 3) continue;
    if (t > 0 && t < LAST) { const [a, b] = leavesAt(r, idx, k, tick), half = Math.round((a + b) / 2); if (tick > a - 4 && k.back?.at !== half) { const d = peek(k.slots[0], half, w.tick, a + 12); k.back = { at: half, ways: d && waysOf(d, [0, .2, .4, .6, .8, 1].map(u => [knightPose(rests(lerp(a, b, u) - w.tick, a - w.tick), k.pair), 1 - softly(u, 0, 1), 1 - softly(u, 0, 1)]), true) }; continue; } }
    // The fall is worked out a few ticks a picture from the start on, so that none waits for it.
    if (n === all.size && t < FALLS) if (k.body) { if (t > -4 || k.body.falls()) k.body.to(k.body.rows.length + 3); } else k.body = falling(r, k);
  }
}
/** Part of the way from how he was drawn to how he is to be, weapon, hands and all. */
function joined(was: Posed, is: Posed, starts: boolean, dies: boolean, w: number, turn: number, grips: number, steps: number[], way?: Ways): { p: Posed; from: Posed } {
  const from = { feet: is.feet, row: seenFrom(was, is.feet), weapon: was.weapon }, p: Posed = { feet: is.feet, row: between(from.row, is.row, w, steps, starts ? w : 1 - (1 - w) ** 2 /* his eyes stay on what lies there while he turns */, starts ? undefined : way?.[3]), weapon: M() }, held = HELD[dies ? 'axeman' : 'knight'], grip = (m: T.Matrix4, i: 0 | 1) => V().set(0, 0, held[i]).applyMatrix4(m), hand = (d: Posed, s: 'R' | 'L') => V().setFromMatrixPosition(handOf(d, s));
  // The weapon goes with the right hand, and the left one stays on it if it was there and is to be there. Each of the two turns as one with it.
  // When he leaves he carries it round with his chest, or the one could go to his left and the other to his right, and the blade through him.
  p.weapon.compose(V(), starts ? swings(turnOf(was.weapon), turnOf(is.weapon), turn, way?.[0]) : chestOf(p).multiply(swings(borne(from), borne(is), turn, way?.[0])), V().setFromMatrixScale(was.weapon)); p.weapon.setPosition(hand(p, 'R').sub(grip(p.weapon, 0)));
  const on = (d: Posed) => 1 - smoothstep(hand(d, 'L').distanceTo(grip(d.weapon, 1)), .03, .2), both = lerp(on(from), on(is), w); if (both > 0) reaches(p, 'L', hand(p, 'L').lerp(grip(p.weapon, 1), both));
  const ground = turnOf(p.feet).invert().multiply(turnOf(p.weapon)); for (const [s, i] of [['R', 1], ['L', 2]] as const) ground.clone().multiply(swings(fist(from, s), fist(is, s), grips, way?.[i])).toArray(p.row, Qs[`ha${s}`]);
  return { p, from };
}
/** What to draw instead of how somebody is drawn anyway, if this is one of the two: `w` is how much of it, and `bare` the ordinary pose he would have, asked for only when that shows. */
export interface Taken extends Posed { w: number; /** when the cut is */ at: number; /** the end of the one who dies */ fate?: Fate; /** where the bones come from and how far they have left that */ bones?: T.Matrix4[]; k: number; /** where on it the right hand has the weapon */ grip?: number }
export function beheading(r: Recording, idx: Index, slot: number, tick: number, /** without this death and those after it */ bare: (before: number) => Drawn | undefined, before = Infinity): Taken | undefined {
  const all = kills.get(r)?.all, me = r.bodies[slot], down = idx.down.get(me.id) ?? Infinity; if (!all) return; let k: Kill | null | undefined;
  if (me.type === 'axeman') { if (tick < down + FROM || before <= down) return; const f = fateAt(r, me.id, Math.max(tick, down)); k = f && all.get(f); }
  else for (let i = since(r.events, tick - LAST); i < r.events.length && r.events[i].tick <= tick - FROM; i++) { const e = r.events[i], f = e.type === 'down' && e.tick < before && idx.down.get(e.id) === e.tick && fateAt(r, e.id, e.tick), next = f && all.get(f); if (next && next.slots[0] === slot) k = next; }
  if (!k) return; const t = tick - k.at, dies = slot === k.slots[1], n = dies ? 1 : 0; let is: Posed, on = t, w = into(t, dies, dies ? k.pair.victim.low : k.pair.far), [turn, grips] = joins(t, dies), way: Ways | undefined = k.ways[n], steps = stepped(t);
  if (dies) is = t < 0 ? victimPose(t, k.pair) : fallen(r, k, t);
  else {
    if (t >= LAST) return;
    if (t > 0) { const [a, b] = leavesAt(r, idx, k, tick), u = clamp((tick - a) / (b - a), 0, 1); if (u >= 1) return; w = turn = 1 - softly(u, 0, 1); grips = 1 - softly(u, 0, .8) /* his hands are back on it as they were before the sword is all the way round, or they would turn twice as fast */; way = k.back?.ways; steps = [clamp(1 - u / .6, 0, 1), clamp((1 - u) / .6, 0, 1)]; /* one foot after the other */ on = rests(t, a - k.at); } is = knightPose(on, k.pair);
  }
  const fate = dies && t >= 0 ? k.f : undefined; const shy = dies && t < 0 ? smoothstep(t, FROM, FROM + 4) * (1 - smoothstep(t, -4, -1)) : 0; if (w >= 1 && grips >= 1) return { ...shies(is, shy, false), w, fate, k: 1, at: k.at };
  let was = bare(k.at); if (!was) return;
  // How he is drawn anyway depends a little on what was drawn before. What he comes out of turns into how he stood at the start, which does not.
  if (t < 0) { const s = k.stood[n], u = clamp((t - FROM) / 6, 0, 1), c = smoothstep(u, 0, 1); was = { feet: was.feet, row: between(was.row, seenFrom(s, was.feet), c, [u, u]), weapon: M().compose(V(), swings(turnOf(was.weapon), turnOf(s.weapon), c), V().setFromMatrixScale(was.weapon)).setPosition(V().setFromMatrixPosition(was.weapon).lerp(V().setFromMatrixPosition(s.weapon), c)), bones: was.bones.map((b, i) => mixed(b, s.bones[i], c).scale(V().setFromMatrixScale(b))) }; }
  const { p, from } = joined(was, is, t < 0, dies, w, turn, grips, steps, way); shies(p, shy, dies && t < BEAT); return { ...p, w, fate, bones: carried(was.bones, from, p), k: smoothstep(w, 0, .25), grip: HELD[dies ? 'axeman' : 'knight'][0], at: k.at };
}
/** The bones he comes from, with the hands turned as they have been since. */
function carried(bones: T.Matrix4[], from: Posed, to: Posed) {
  const out = bones.map(b => b.clone()); for (const [s, hand, fingers] of [['R', SLOT.haR, 12], ['L', SLOT.haL, 13]] as const) { const at = V().setFromMatrixPosition(bones[hand]), by = M().makeRotationFromQuaternion(turnOf(handOf(to, s)).multiply(turnOf(handOf(from, s)).invert())).setPosition(at).multiply(M().makeTranslation(-at.x, -at.y, -at.z)); out[hand].premultiply(by); out[fingers].premultiply(by); } return out;
}
/** people.ts leaves the left hand of the two open. Shuts it round the weapon as far as it lies on that: the hand itself and then the fingers, out of their bones. */
export function shutsLeft(bones: T.Matrix4[], weapon: T.Matrix4, knight: boolean): T.Matrix4[] {
  const hand = bones[SLOT.haL], at = V().set(0, 0, HELD[knight ? 'knight' : 'axeman'][1]).applyMatrix4(weapon), k = 1 - smoothstep(V().set(0, -FA, 0).applyMatrix4(bones[SLOT.faL]).distanceTo(at) / V().setFromMatrixScale(hand).x, .03, 1.1), turn = (by: number) => M().makeRotationZ(-by);
  if (k > 0) { hand.multiply(turn(-.17)).multiply(M().makeTranslation(.029 * k, -.022 * k, 0)).multiply(turn(lerp(.17, 1.24, k))); bones[13].copy(hand).multiply(M().makeTranslation(0, -.045, 0)).multiply(turn(lerp(.18, 1.29, k))); } return bones;
}
