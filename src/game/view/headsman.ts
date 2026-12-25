// A knight takes the head off an axeman: how the two of them move from 16 ticks before the cut until he stands on guard again. Written by hand as key poses, and turned
// into the row that people.ts can put on a whole body (Gait.act) together with where the weapon is. Everything here follows from the tick and from how the two stand.
import * as T from 'three';
import { MOAT } from '../../sim/model.ts';
import { ANIM } from '../../sim/tune.ts';
import { frameAt, pose, POSE, since, type Index, type Recording } from '../recording.ts';
import { floorUnder } from './creatureLimbs.ts';
import { fateAt, LAIDS, masonry, tossed, type Fate } from './gore.ts';
import { HAFT, reach } from './people.ts';
import { falls, JOINTS } from './ragdoll.ts';

const { degToRad: rad, smoothstep, clamp, lerp } = T.MathUtils, V = () => new T.Vector3(), Q = () => new T.Quaternion(), M = () => new T.Matrix4(), X = new T.Vector3(1, 0, 0), UP = new T.Vector3(0, 1, 0);
export const ROW = 89, /** when the two are taken over, seen from the cut */ FROM = -16, /** and when he is on guard again */ TO = 70;
/** How far below the hand of a longsword the other one holds it, half the width of its blade, and from where to where that cuts. */
const OTHER = -.14, EDGE = .042, CUTS = [.2, 1.02];
const THIGH = .41, SHIN = .333, UA = .27, FA = .255, /** ankle over the ground on a flat sole, and the ball of the foot from there */ ANKLE = .098, BALL = [-.085, .125];

/** One of the two: where the battle has him at 0. `tall`: how much larger than a man. `yaw`: which way his hips face. `boots`: where the balls of his feet are at FROM and which way they point, x z yaw, right then left. `leaves`: where they should be at TO. */
export interface Man { x: number; y: number; z: number; yaw: number; tall: number; boots?: ArrayLike<number>; leaves?: ArrayLike<number> }
/** What people.brawl and people.low.drawn need: the ground he stands on, turned and as large as he is, his row on it, and his weapon in the world. */
export interface Posed { feet: T.Matrix4; row: Float32Array; weapon: T.Matrix4 }
export interface Pair { knight: Man; victim: Man; /** what the blade goes through at 0, in the world */ neck: T.Vector3; /** which way and how far up the blade has to point at 0 */ aim: [number, number]; /** how much higher or lower than usual the cut is, and how much nearer, in lengths of the knight */ high: number; near: number; /** and how far he goes in for it, or stays back */ inn: number }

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
const HIPS = curve([ // tick, x y z, turn bend lean
  [-16, -.03, .765, -.03, -36, 4, 0], [-12, -.065, .728, -.08, -47, 4, 3], [-8, -.045, .73, -.02, -27, 7, 2], [-5, -.005, .75, .065, -3, 9, -1], [-2, .035, .757, .135, 17, 9, -4], [0, .045, .755, .18, 28, 9, -5], [3, .055, .745, .23, 39, 9, -5],
  [7, .06, .735, .285, 48, 10, -4], [12, .06, .708, .325, 53, 12, -1], [17, .05, .70, .335, 50, 11, 1], [24, .035, .742, .315, 41, 6, 1], [34, .025, .768, .28, 32, 4, 0], [44, .015, .765, .20, 20, 4, 0], [54, 0, .757, .06, -9, 4, 1], [62, -.02, .768, .005, -29, 3, 0], [70, -.025, .775, -.01, -35, 3, 0]]);
/** His chest: wound up while the hips already turn, past them by the end of the cut and pulled on by the sword. */
const CHEST = curve([ // tick, turn bend lean
  [-16, -50, 3, 2], [-12, -70, 0, 8], [-8, -65, 5, 6], [-5, -44, 11, 0], [-2, -8, 14, -5], [0, 15, 15, -8], [3, 44, 17, -9], [7, 69, 19, -8], [12, 82, 22, -4], [17, 77, 21, 0], [24, 60, 12, 2], [34, 46, 11, 1], [44, 31, 8, 0], [54, -9, 5, 2], [62, -38, 4, 2], [70, -46, 4, 2]]);
/** His right hand, seen from his trunk, and how high he carries his elbows. */
const GRIP = curve([ // tick, x y z, elbows
  [-16, -.13, .50, .29, .5], [-12, -.20, .56, .24, .8], [-8, -.19, .555, .27, .8], [-5, -.14, .53, .33, .7], [-2, -.05, .50, .41, .55], [0, 0, .475, .44, .5], [3, .045, .44, .425, .45], [7, .07, .405, .385, .4], [12, .09, .37, .335, .4], [17, .09, .335, .31, .35], [24, .075, .29, .30, .25], [34, .04, .22, .31, .15], [44, .005, .20, .32, .1], [54, -.05, .26, .33, .2], [62, -.08, .31, .325, .3], [70, -.09, .33, .31, .3]]);
/** The sword: which way it points, round to the left, and how far up. It is the last to start and fastest at 0, where both are what the neck asks for. */
const BLADE = curve([
  [-16, -104, 48], [-12, -143, 40], [-9, -139, 37], [-6, -106, 32], [-4, -75, 24.5], [-2, -39, 13.5], [0, 0, 0], [2, 37, -10], [4, 71, -14], [7, 111, -14], [11, 143, -13], [16, 158, -16], [22, 156, -24], [31, 143, -27], [40, 104, -12], [49, 50, 30], [57, 12, 58], [64, -2, 65], [70, -4, 65]]);
/** What he looks at: the neck, then the body going down, then whoever is next. */
const EYES = curve([[-16, 0, 0], [6, 0, 0], [12, .5, 0], [20, 1, 0], [42, 1, 0], [52, .6, .4], [60, 0, 1], [70, 0, 1]]);
/** The axeman's hips and chest. He has a moment of nothing at all, sees it, and gets his weight back over the rear foot, away from the blade, a good deal too late. */
const SHRINK = curve([ // tick, x y z, turn bend lean, chest turn bend lean
  [-16, 0, .75, 0, 0, 5, 0, 0, 10, 0], [-12, 0, .747, .005, 0, 5, 0, 0, 11, 0], [-8, -.008, .757, -.02, -1, 2, 1, -5, 4, 3], [-4, -.026, .772, -.075, -4, -5, 3, -14, -10, 6], [0, -.05, .77, -.14, -7, -11, 4, -21, -23, 8]]);
/** His head: turned to the sword, chin up, then away from it with the chin pulled in. */
const FACE = curve([[-16, 0, 6, 0], [-13, 3, 5, 0], [-9, 22, -6, -2], [-5, 22, -5, 6], [-2, 8, 6, 15], [0, -4, 13, 19]]);
/** His right hand from his trunk, how the axe points from his chest (out to his side, clear of the one before him), his left hand once it has let go of it, and how much it has. */
const ARMS = curve([
  [-16, -.05, .09, .21, 12, 58, .08, .28, .34, 0], [-12, -.055, .09, .21, 11, 58, .08, .28, .34, 0], [-9, -.08, .10, .21, -12, 57, .12, .25, .36, .1], [-6, -.14, .14, .21, -44, 46, .20, .22, .37, .7], [-3, -.20, .18, .20, -70, 30, .27, .245, .37, 1], [0, -.24, .21, .18, -86, 14, .31, .32, .36, 1]]);

const Qs = { pelvis: 9, spine1: 13, spine2: 17, chest: 21, neck: 25, head: 29, clavR: 33, clavL: 37, uaR: 41, uaL: 45, faR: 49, faL: 53, haR: 57, haL: 61, thR: 65, thL: 69, ftR: 73, ftL: 77, toR: 81, toL: 85 };
const turned = (y: number, x: number, z: number, out = Q()) => out.setFromEuler(new T.Euler(rad(x), rad(y), rad(z), 'YXZ'));
const pointing = (yaw: number, up: number) => new T.Vector3(Math.sin(rad(yaw)) * Math.cos(rad(up)), Math.sin(rad(up)), Math.cos(rad(yaw)) * Math.cos(rad(up)));
/** Up to about here, and never quite there. */
const soft = (x: number, most: number) => most * Math.tanh(x / most);
const axes = (x: T.Vector3, y: T.Vector3) => { const z = V().crossVectors(x, y).normalize(); return Q().setFromRotationMatrix(M().makeBasis(x, V().crossVectors(z, x), z)); };

/** One boot: where its ball is, over the ground, which way it points and how far its heel is up. */
interface Boot { x: number; z: number; up: number; yaw: number; heel: number }
/** Puts a boot down somewhere else. It leaves with the toes and lands on the heel, or on the ball when it goes backwards. */
function step(b: Boot, t: number, from: number, to: number, x: number, z: number, yaw: number, lift: number, heel = 0): Boot {
  const u = clamp((t - from) / (to - from), 0, 1), k = u * u * u * (10 - 15 * u + 6 * u * u), way = Math.atan2(Math.sin(rad(yaw - b.yaw)), Math.cos(rad(yaw - b.yaw))) * T.MathUtils.RAD2DEG; if (u <= 0) return b; const far = Math.hypot(x - b.x, z - b.z);
  return { x: lerp(b.x, x, k), z: lerp(b.z, z, k), yaw: b.yaw + way * k, up: (lift * Math.min(1, .35 + far * 3)) * Math.sin(Math.PI * k) ** 1.2, heel: lerp(b.heel, heel, k) + 22 * Math.sin(Math.PI * u) * (1 - u) * Math.min(1, far * 4) };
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
/** Brings one hand to a point. The shoulder goes a little after it. `along`: what the fist is closed round, and how much. */
function arm(s: 'R' | 'L', to: T.Vector3, along: T.Vector3, round: number, elbow: number) {
  const b = bones, side = s === 'R' ? -1 : 1, clav = b[`clav${s}`]; of('chest', side * .035, .08, .01, clav.p); const rest = V().set(side, 0, 0).applyQuaternion(b.chest.q), want = V().subVectors(to, clav.p).normalize();
  clav.q.copy(b.chest.q).premultiply(Q().slerp(Q().setFromUnitVectors(rest, want), .2)); const upper = of(`clav${s}`, side * .215, .03, -.01, b[`ua${s}`].p);
  const trunk = M().compose(V().set(-side * .25, -.48, 0).applyQuaternion(b.chest.q).add(upper), b.chest.q, V().set(1, 1, 1)), seen = V().copy(to).applyMatrix4(M().copy(trunk).invert()), out = M(), bend = reach(out, trunk, side, seen, .25, 0, elbow, 1);
  b[`ua${s}`].q.setFromRotationMatrix(out); b[`fa${s}`].q.copy(b[`ua${s}`].q).multiply(Q().setFromAxisAngle(X, bend)); of(`ua${s}`, 0, -UA, 0, b[`fa${s}`].p); of(`fa${s}`, 0, -FA, 0, b[`ha${s}`].p);
  // A fist holds along its own z, square to the forearm. A wrist gives about 60 degrees, and the hand slides round the handle for the rest.
  const fore = b[`fa${s}`].q, y = V().set(0, 1, 0).applyQuaternion(fore), z = V().copy(along).addScaledVector(y, -.55 * along.dot(y)).normalize(), x = V().crossVectors(y, z).normalize(), full = Q().setFromRotationMatrix(M().makeBasis(x, V().crossVectors(z, x), z));
  b[`ha${s}`].q.copy(fore).slerp(full, round);
}
function written(row = new Float32Array(ROW)) {
  bones.pelvis.p.toArray(row, 0); bones.ftR.p.toArray(row, 3); bones.ftL.p.toArray(row, 6); for (const s in Qs) bones[s as keyof typeof Qs].q.toArray(row, Qs[s as keyof typeof Qs]); return row;
}
/** From the hips up to the shoulders the trunk is measured as people.ts draws it: from below, as one piece. */
const trunk = (x: number, y: number, z: number) => of('chest', x, y - .37, z);
const ground = (m: Man, toward: number) => M().compose(V().set(m.x, m.y, m.z), Q().setFromAxisAngle(UP, toward), V().setScalar(m.tall));
const off = (yaw: number, toward: number) => { const a = yaw - toward; return Math.atan2(Math.sin(a), Math.cos(a)) * T.MathUtils.RAD2DEG; };

/** The axeman, up to the tick the blade is through. */
export function victimPose(t: number, { knight: k, victim: v }: Pick<Pair, 'knight' | 'victim'>): Posed {
  t = clamp(t, FROM, 0); const to = Math.atan2(k.x - v.x, k.z - v.z), feet = ground(v, to), s = SHRINK(t), face = FACE(t), a = ARMS(t), off0 = off(v.yaw, to);
  const right = boot(v, to, 0, { x: -.13, z: -.2, yaw: off0 - 40, up: 0, heel: 0 }), left = boot(v, to, 3, { x: .1, z: .2, yaw: off0 - 4, up: 0, heel: 0 }), both: [Boot, Boot] = [right, left], front = right.z > left.z ? 0 : 1, f = both[front];
  // The nearer foot comes off the ground to get him away, and never gets down again.
  both[front] = step(f, t, -7, 9, f.x * .8, Math.min(f.z - .1, -.12), f.yaw, .1); const mid = [(right.x + left.x) / 2, (right.z + left.z) / 2];
  // He turns his chest and his face to the one with the sword, his hips stay where his feet are.
  stand([s[0] + mid[0], s[1], s[2] + mid[1], s[3] + off0, s[4], s[5]], turned(s[6] + off0 * lerp(1, .55, smoothstep(t, -14, -3)), s[7], s[8]), turned(face[0], face[1], face[2]), both);
  const chest = off0 * lerp(1, .55, smoothstep(t, -14, -3)), tight = 1 - smoothstep(Math.hypot(k.x - v.x, k.z - v.z) / v.tall, .6, 1), axe = pointing(s[6] + chest + a[3], a[4] + 22 * tight), hand = trunk(a[0], a[1], a[2]), held = V().copy(hand).addScaledVector(axe, HAFT[1] - HAFT[0]), free = smoothstep(a[8], 0, 1);
  // The higher he stands, the more steeply the blade comes up at him: his hand stays under it.
  const above = clamp(.2 + (v.y - k.y) / .5, 0, 1);
  arm('R', hand, axe, 1, .1); arm('L', held.lerp(trunk(a[5] + .12 * above, a[6] - .4 * above, a[7] - .16 * above), free), axe, 1 - free * .8, .25);
  const q = axes(V().crossVectors(UP, axe).normalize(), V().copy(UP).addScaledVector(axe, -axe.y).normalize());
  return { feet, row: written(), weapon: M().compose(V().copy(bones.haR.p).addScaledVector(axe, -HAFT[0]), q, V().set(1, 1, 1)).premultiply(feet) };
}
/** The middle of the cut through his neck as that pose has it. */
export const neckOf = (p: Posed) => { const c = Q().fromArray(p.row, Qs.chest), at = V().fromArray(p.row, 0); for (const [j, y] of [['pelvis', .1], ['spine1', .14], ['spine2', .13]] as const) at.add(V().set(0, y, 0).applyQuaternion(Q().fromArray(p.row, Qs[j]))); return at.add(V().set(0, .23, .01).applyQuaternion(c)).applyMatrix4(p.feet); };

/** How far round the boots he leaves with have him from where he struck. */
const leaving = ({ knight: k, victim: v }: Pair) => { if (!k.leaves) return 0; const a = Math.atan2(v.x - k.x, v.z - k.z), b = k.leaves; return clamp(off(Math.atan2(Math.sin(b[2]) + Math.sin(b[5]), Math.cos(b[2]) + Math.cos(b[5])), a) + 30, -110, 110); };
/** The sword in the frame of the knight, once the rest of him stands: where his right hand is, and which way it points. */
function sword(t: number, p: Pair) {
  const g = GRIP(t), [yaw, up] = BLADE(t), near = Math.exp(-((t / 9) ** 2)), level = Math.exp(-((t / 14) ** 2)), at = trunk(g[0], g[1] + p.high * .3 * near, g[2] - p.near * .16 * near), way = pointing(yaw + p.aim[0] * level + leaving(p) * smoothstep(t, 40, 62), up + p.aim[1] * near);
  // Both hands have to get there.
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const from = trunk(s * .25, .48, 0), hand = V().copy(at).addScaledVector(way, s < 0 ? 0 : OTHER).sub(from), far = hand.length(); if (far > .518) at.addScaledVector(hand, .518 / far - 1); }
  return { at, way, elbow: g[3] };
}
function body(t: number, p: Pair) {
  const { knight: k, victim: v } = p, to = Math.atan2(v.x - k.x, v.z - k.z), h = HIPS(t), c = CHEST(t), e = EYES(t), near = Math.exp(-((t / 9) ** 2)), come = off(k.yaw, to) + 36, left0 = 1 - smoothstep(t, FROM, -6);
  // He goes over from how he stands to under where the blow needs him: first the rear foot, then the front one steps in, and he turns on the ball of the rear one until the sword takes it off the ground and round in front of him.
  const { inn } = p, rear: Boot = { x: -.16, z: -.12, yaw: -52, up: 0, heel: 0 }, fore: Boot = { x: .1, z: .1, yaw: -8, up: 0, heel: 0 }, r0 = boot(k, to, 0, rear), l0 = boot(k, to, 3, fore), r1 = boot(k, to, 0, rear, 'leaves'), l1 = boot(k, to, 3, fore, 'leaves');
  const drive = smoothstep(t, -9, 1), hold = rear.z + inn; let r = Math.hypot(r0.x - rear.x, r0.z - hold) > .06 ? step(r0, t, FROM, -8, rear.x, hold, rear.yaw, .05) : r0; r = { ...r, yaw: r.yaw + 46 * drive, heel: r.heel + 58 * drive };
  r = step(r, t, 1, 13, -.05, .44 + inn - p.near * .24, 40, .07); let l = step(l0, t, -9, -2, .13, .22 + inn, 4, .05); l = { ...l, yaw: l.yaw + 16 * smoothstep(t, 1, 10) }; r = step(r, t, 40, 56, r1.x, r1.z, r1.yaw, .06); l = step(l, t, 57, 67, l1.x, l1.z, l1.yaw, .04);
  // His weight starts over the boots he came with and ends over those he leaves with, turned as they are.
  const there = smoothstep(t, FROM, -4), gone = smoothstep(t, 40, 62), over = (c: 'x' | 'z', a: Boot, b: Boot) => (a[c] + b[c] - rear[c] - fore[c]) / 2, sx = lerp(over('x', r0, l0) * (1 - there), over('x', r1, l1), gone), sz = lerp(lerp(over('z', r0, l0), inn, there), over('z', r1, l1), gone), go = leaving(p) * gone;
  const deep = Math.min(0, p.high), chest = turned(c[0] + come * left0 * .7 + go, c[1] - deep * 34 * near - Math.max(0, p.high) * 14 * near, c[2]), hips = [h[0] + sx, h[1] + deep * .16 * near, h[2] + sz, h[3] + come * left0 + go, h[4] - deep * 10 * near, h[5]];
  const looks = (x: number, y: number, z: number) => V().set(x, y, z), gap = Math.hypot(v.x - k.x, v.z - k.z) / k.tall, neck = V().copy(p.neck).applyMatrix4(ground(k, to).invert()), fallen = looks(-.05, (v.y - k.y) / k.tall + .15, gap + .35), next = looks(4 * Math.sin(rad(go)), 1.25, 4 * Math.cos(rad(go)));
  const target = neck.lerp(fallen, clamp(e[0], 0, 1)).lerp(next, clamp(e[1], 0, 1)), eyes = V().set(hips[0], hips[1] + .66, hips[2] + .05), d = target.sub(eyes), yaw = Math.atan2(d.x, d.z) * T.MathUtils.RAD2DEG, down = Math.atan2(-d.y, Math.hypot(d.x, d.z)) * T.MathUtils.RAD2DEG;
  stand(hips, chest, turned(c[0] + go + soft(off(rad(yaw), rad(c[0] + go)), 62), soft(down, 38) + 3, c[2] * .4), [r, l]); return to;
}
/** The knight. */
export function knightPose(t: number, p: Pair): Posed {
  t = clamp(t, FROM, TO); body(t, p); const w = sword(t, p), before = (body(t - .25, p), sword(t - .25, p)), after = (body(t + .25, p), sword(t + .25, p)), to = body(t, p), feet = ground(p.knight, to);
  // The edge leads: the blade is turned the way that its middle moves for as long as it is quick, and otherwise the way it would swing to his left.
  const quick = smoothstep(t, -10, -4) * (1 - smoothstep(t, 6, 14)), moves = V().copy(after.at).addScaledVector(after.way, .7).sub(before.at).addScaledVector(before.way, -.7), edge = V().crossVectors(UP, w.way).normalize(); moves.addScaledVector(w.way, -moves.dot(w.way)).normalize(); edge.lerp(moves, quick).addScaledVector(w.way, -edge.dot(w.way)).normalize();
  arm('R', w.at, w.way, 1, w.elbow); arm('L', V().copy(w.at).addScaledVector(w.way, OTHER), w.way, 1, w.elbow);
  return { feet, row: written(), weapon: M().makeBasis(edge, V().crossVectors(w.way, edge), w.way).setPosition(w.at).premultiply(feet) };
}
/** Makes the two ready, or nothing if they stand in a way this was not written for. `neck`: where his neck is drawn at 0, if not where victimPose has it. */
export function pairUp(knight: Man, victim: Man, neck = neckOf(victimPose(0, { knight, victim }))): Pair | undefined {
  const x = victim.x - knight.x, z = victim.z - knight.z, gap = Math.hypot(x, z), to = Math.atan2(x, z); if (gap < .66 || gap > 1.32 || Math.abs(victim.y - knight.y) > .75 || Math.abs(off(knight.yaw, to)) > 95 || Math.abs(off(victim.yaw, to + Math.PI)) > 80) return;
  const at = V().copy(neck).applyMatrix4(ground(knight, to).invert()), p: Pair = { knight, victim, neck: V().copy(neck), aim: [0, 0], high: clamp(at.y - 1.24, -.7, .7), near: 1 - smoothstep(at.z, .5, .95), inn: 0 }; p.inn = Math.max(0, at.z - 1.25) - clamp(1 - at.z, 0, .36); if (p.inn > .5) return;
  // The leading edge is in the middle of the neck at 0. What still misses is taken out of the aim.
  let z0 = 0; for (let i = 0; i < 12; i++) { const m = knightPose(0, p).weapon, inv = M().copy(m).invert(), hit = V().copy(neck).applyMatrix4(inv); z0 = hit.z; const goal = V().copy(neck).addScaledVector(V().setFromMatrixColumn(m, 0), -EDGE).applyMatrix4(ground(knight, to).invert()).sub(V().setFromMatrixPosition(m).applyMatrix4(ground(knight, to).invert())); p.aim = [Math.atan2(goal.x, goal.z) * T.MathUtils.RAD2DEG, Math.atan2(goal.y, Math.hypot(goal.x, goal.z)) * T.MathUtils.RAD2DEG]; }
  return z0 < CUTS[0] || z0 > CUTS[1] || Math.abs(p.aim[0]) > 48 ? undefined : p;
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
/** Part of the way from one row to another on the same ground. A foot that has to go somewhere else is lifted there. */
function between(a: ArrayLike<number>, b: ArrayLike<number>, k: number, lifts = 0) {
  const row = new Float32Array(ROW), p = Q(), q = Q(); for (let i = 0; i < 9; i++) row[i] = lerp(a[i], b[i], k);
  for (const i of [3, 6]) row[i + 1] += Math.min(lifts, .6 * Math.hypot(a[i] - b[i], a[i + 2] - b[i + 2])) * Math.sin(Math.PI * k);
  for (let i = 9; i < ROW; i += 4) p.fromArray(a, i).slerp(q.fromArray(b, i), k).toArray(row, i); return row;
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
/** The body as it goes down, tick by tick from 0: the joints of the fall put back into rows. `floor`: how high the ground is, seen from his own. */
function lying(start: Posed, frames: Float32Array[], floor: (x: number, z: number) => number): Float32Array[] {
  const inv = M().copy(start.feet).invert(), local = frames.map(f => Array.from({ length: 15 }, (_, i) => V().fromArray(f, i * 3).applyMatrix4(inv))), q0 = (j: keyof typeof Qs) => Q().fromArray(start.row, Qs[j]);
  const trunkOf = (j: T.Vector3[]) => { const up = V().subVectors(j[2], j[0]).normalize(), left = V().subVectors(j[6], j[3]).add(j[12]).sub(j[9]); return axes(left.addScaledVector(up, -left.dot(up)).normalize(), up); }, first = trunkOf(local[0]).invert(), rows = [start.row];
  // How a limb is turned: along its bone, and round it so that the joint in its middle bends the way that joint does. Nearly straight it keeps the turn it had.
  const limbs = ([['uaR', 'faR', 3, -1], ['uaL', 'faL', 6, -1], ['thR', '', 9, 1], ['thL', '', 12, 1]] as const).map(([upper, lower, at, way]) => ({ upper, lower, at, way, q: q0(upper) }));
  const fists = (['R', 'L'] as const).map(s => q0(`fa${s}`).invert().multiply(q0(`ha${s}`))), soles = [q0('ftR'), q0('ftL')];
  for (let t = 1; t < local.length; t++) {
    const j = local[t], row = new Float32Array(ROW), round = trunkOf(j).multiply(first), put = (n: keyof typeof Qs, q: T.Quaternion) => q.toArray(row, Qs[n]); j[0].toArray(row, 0); j[11].toArray(row, 3); j[14].toArray(row, 6);
    for (const n of ['pelvis', 'spine1', 'spine2', 'chest', 'neck', 'head', 'clavR', 'clavL'] as const) put(n, Q().multiplyQuaternions(round, q0(n)));
    limbs.forEach((l, i) => {
      const a = V().subVectors(j[l.at + 1], j[l.at]).normalize(), b = V().subVectors(j[l.at + 2], j[l.at + 1]).normalize(), y = V().copy(a).negate(), had = V().set(0, 1, 0).applyQuaternion(l.q); l.q.premultiply(Q().setFromUnitVectors(had, y));
      const x = V().set(1, 0, 0).applyQuaternion(l.q), hinge = V().crossVectors(a, b).multiplyScalar(l.way), firm = hinge.length(); if (firm > 1e-4) { hinge.divideScalar(firm); const by = Math.atan2(V().crossVectors(x, hinge).dot(y), x.dot(hinge)), k = smoothstep(firm, .05, .45); l.q.premultiply(Q().setFromAxisAngle(y, clamp(by * k, -.35, .35))); }
      put(l.upper, l.q); x.set(1, 0, 0).applyQuaternion(l.q); const yb = V().copy(b).negate(); x.addScaledVector(yb, -x.dot(yb)).normalize(); const lower = axes(x, yb);
      if (l.lower) { put(l.lower, lower); put(i ? 'haL' : 'haR', Q().copy(lower).multiply(Q().copy(fists[i]).slerp(Q().setFromAxisAngle(X, -.25), smoothstep(t, 2, 26)))); return; }
      // A boot stays as it stands until the ankle has no more to give, and then goes with the shin, toes hanging. It never goes into the ground.
      const s = soles[i - 2], stood = s.clone(), rel = Q().copy(lower).invert().multiply(s), slack = Q().setFromAxisAngle(X, .5), far = rel.angleTo(slack); rel.slerp(slack, Math.max(far > .85 ? 1 - .85 / far : 0, .045 * smoothstep(t, 6, 30))); s.copy(lower).multiply(rel);
      for (let n = 0; n < 3; n++) for (const [py, pz] of [[BALL[0], .2], [BALL[0], .06], [BALL[0], -.05]]) { const r = V().set(0, py, pz).applyQuaternion(s), low = floor(j[l.at + 2].x + r.x, j[l.at + 2].z + r.z) + .012 - j[l.at + 2].y - r.y; if (low <= 0) continue; const flat = Math.hypot(r.x, r.z); if (flat < .02) continue; s.premultiply(Q().setFromAxisAngle(V().set(-r.z / flat, 0, r.x / flat), Math.min(.5, low / flat))); }
      const quick = s.angleTo(stood); if (quick > .16) s.copy(stood.slerp(s, .16 / quick));
      put(i === 2 ? 'ftR' : 'ftL', s); put(i === 2 ? 'toR' : 'toL', s);
    });
    rows.push(row);
  }
  return rows;
}
/** What drops out of a hand: five points of an axe held at their distances, the head the heaviest, on whatever ground is there. */
function drops(from: T.Matrix4, before: T.Matrix4, floor: (x: number, z: number) => number, ticks: number): T.Matrix4[] {
  const shape = [[0, 0, -.22], [0, .05, .84], [0, -.27, .8], [.03, -.02, .8], [-.03, -.02, .8]].map(p => V().fromArray(p)), light = [1.6, .5, .5, .5, .5], x = shape.map(p => p.clone().applyMatrix4(from)), v = shape.map((p, i) => V().subVectors(x[i], p.clone().applyMatrix4(before)).multiplyScalar(60).clampLength(0, 4)), out = [from], steps = 8, h = 1 / 60 / steps, d = V();
  const pairs = shape.flatMap((_, a) => shape.slice(a + 1).map((_, b) => [a, a + 1 + b, shape[a].distanceTo(shape[a + 1 + b]) * V().setFromMatrixScale(from).x] as const)), K = V().setFromMatrixScale(from).x;
  for (let t = 1; t <= ticks; t++) {
    for (let s = 0; s < steps; s++) {
      const was = x.map(p => p.clone()); x.forEach((p, i) => { v[i].y -= 9.81 * h; p.addScaledVector(v[i], h); });
      for (let n = 0; n < 6; n++) { for (const [a, b, long] of pairs) { d.subVectors(x[a], x[b]); const off = (d.length() - long) / (light[a] + light[b]) / d.length(); x[a].addScaledVector(d, -off * light[a]); x[b].addScaledVector(d, off * light[b]); } x.forEach((p, i) => { const low = floor(p.x, p.z) + .022 - p.y; if (low > 0) { p.y += low; p.x += (was[i].x - p.x) * .55; p.z += (was[i].z - p.z) * .55; } }); }
      x.forEach((p, i) => { v[i].subVectors(p, was[i]).divideScalar(h).multiplyScalar(.9985); if (p.y < floor(p.x, p.z) + .03 && v[i].length() < .12) v[i].set(0, 0, 0); });
    }
    const z = V().addVectors(x[3], x[4]).multiplyScalar(.5).sub(x[0]).normalize(), y = V().subVectors(x[1], x[2]); y.addScaledVector(z, -y.dot(z)).normalize(); const q = axes(V().crossVectors(y, z).normalize(), y), m = M().compose(V(), q, V().setScalar(K));
    // the shape leans a little against its own axis: where it is follows from its foot
    const tilt = Q().setFromUnitVectors(V().subVectors(shape[3], shape[0]).setX(0).normalize(), V().set(0, 0, 1)), w = M().compose(V(), q.multiply(tilt), V().setScalar(K)); m.copy(w); m.setPosition(V().copy(x[0]).sub(V().copy(shape[0]).applyMatrix4(w))); out.push(m);
  }
  return out;
}

/** One such death: who, when, and what has been worked out about it. */
interface Kill { f: Fate; at: number; slots: [number, number]; pair: Pair; rows?: Float32Array[]; axe?: T.Matrix4[]; feet: T.Matrix4; /** how they stood at the start, however one gets there */ stood: [Drawn, Drawn]; left?: true }
const kills = new WeakMap<Recording, WeakMap<Fate, Kill | null>>(), HOLDS = 9, /** the tick from which his way out is looked for, and the one it is taken from */ PARTS = 42, STANDS = 56;
export const FALLS = 150;
/** Draws somebody of a recording at a tick from the recording alone, where nobody sees it. */
export type Peek = (slot: number, tick: number) => Drawn | undefined;
const pos = new Float32Array(POSE);
const stands = (r: Recording, slot: number, tick: number) => { const { dims: d } = r.bodies[slot]; if (r.frames[r.frames.length - 1].tick < tick || !pose(r, slot, tick, frameAt(r, tick), pos)) return; return { x: pos[0], y: pos[1] - d[0] - d[1], z: pos[2] }; };
const yawOf = (d: Drawn) => { const z = V().set(0, 0, 1).transformDirection(d.bones[SLOT.pelvis]); return Math.atan2(z.x, z.z); }, tallOf = (d: Drawn) => V().setFromMatrixScale(d.feet).x;

function prepared(r: Recording, idx: Index, id: string, peek: Peek): Kill | null | undefined {
  const T0 = idx.down.get(id)!, slot = idx.slot.get(id)!, w = idx.wounds.get(id)?.findLast(w => w.last), by = idx.slot.get(w?.by ?? ''); if (!w || by === undefined || w.part !== 'head' || w.how !== 'cut' || r.bodies[by].type !== 'knight') return null;
  const f = fateAt(r, id, T0); if (!f?.at || f.off !== 'head' || !f.swung || f.tick !== T0 || f.maul || f.flung || f.falls) return null;
  let all = kills.get(r); if (!all) kills.set(r, all = new WeakMap()); const had = all.get(f); if (had !== undefined) return had;
  const from = T0 + FROM, a = stands(r, by, T0), b = stands(r, slot, T0); if (!a || !b) return; if (r.bodies[slot].born > from || r.bodies[by].born > from || (idx.down.get(w.by) ?? Infinity) <= T0 + 8) { all.set(f, null); return null; }
  // Somebody who is down, up on something or in the middle of a jump then is in no state for it.
  for (const s of [by, slot]) for (const t of [from, T0 - 8]) { pose(r, s, t, frameAt(r, t), pos); const code = Math.floor(pos[8] + 1e-3); if (code !== ANIM.move && code !== ANIM.strike && code !== ANIM.shield && code !== ANIM.cower || 1 - 2 * (pos[3] ** 2 + pos[5] ** 2) < .85) { all.set(f, null); return null; } }
  const k = peek(by, from), v = peek(slot, from); if (!k || !v) return; // their models are not there yet
  const pair = pairUp({ ...a, yaw: yawOf(k), tall: tallOf(k), boots: bootsOf(k) }, { ...b, yaw: yawOf(v), tall: tallOf(v), boots: bootsOf(v) }); if (!pair) { all.set(f, null); return null; }
  const kill: Kill = { f, at: T0, slots: [by, slot], pair, feet: victimPose(0, pair).feet, stood: [k, v] }; all.set(f, kill); severs(r, kill);
  let laid = LAIDS.get(r); if (!laid) LAIDS.set(r, laid = new Map()); laid.set(slot, (tick, out) => { if (tick < T0) return; const p = fallen(r, kill, tick - T0), q = Q(), neck = neckOf(p); p.feet.decompose(V(), q, V()); q.multiply(Q().fromArray(p.row, Qs.chest)).toArray(out, 3); neck.addScaledVector(V().set(0, 1, 0).applyQuaternion(q), -.62).toArray(out, 0); });
  return kill;
}
/** The head leaves from where it sat, and lands when it lands from there. */
function severs(r: Recording, { f, at, pair }: Kill) {
  const p = victimPose(0, pair), K = pair.victim.tall, head = V().set(0, .08, .01).applyQuaternion(Q().fromArray(p.row, Qs.neck)).multiplyScalar(K), turn = Q(); p.feet.decompose(V(), turn, V()); head.applyQuaternion(turn).add(V().copy(neckOf(p)).add(V().set(0, -.1, 0).applyQuaternion(Q().copy(turn).multiply(Q().fromArray(p.row, Qs.chest))).multiplyScalar(K)));
  const [x, g, z, face] = f.at!, dx = head.x - x, dz = head.z - z, thud = f.cues.find(c => c[1] === 'thud' && c[2] === .34); f.up = (head.y - g) / K; f.from = [dx * Math.cos(face) - dz * Math.sin(face), dx * Math.sin(face) + dz * Math.cos(face)]; f.seat = { q: turn.multiply(Q().fromArray(p.row, Qs.head)).toArray() as [number, number, number, number], k: K };
  if (thud) thud[0] = at + Math.ceil(tossed(f, at, f.up * K, K).T * 60 - .5);
}
/** How the body lies `t` ticks after the cut, and the axe. Worked out once, all of it, as he dies. */
function fallen(r: Recording, k: Kill, t: number): Posed {
  if (!k.rows || !k.axe) {
    const { victim: v, knight } = k.pair, start = victimPose(0, k.pair), before = victimPose(-1, k.pair), high = v.y, tiles = new Map<number, number>(), moat = MOAT.water - .3;
    const ground = (x: number, z: number) => { const i = Math.round(x * 10), j = Math.round(z * 10), key = i * 65536 + j; let y = tiles.get(key); if (y === undefined) tiles.set(key, y = Math.max(moat, floorUnder(r, k.at, i / 10, j / 10, high + .35))); return y; };
    const blocks = (masonry(r, v.x, high, v.z, k.at, true) ?? []).map(([x, y, z, a, b, c, q]) => { const s = Math.abs(Math.sin(q)), e = Math.abs(Math.cos(q)); return { c: [x, y, z] as [number, number, number], h: [a * e + c * s, b, a * s + c * e] as [number, number, number] }; }).filter(b => b.c[1] + b.h[1] > high + .3), walls = (k.f.walls ?? []).map(({ c, h }) => ({ c: [...c] as [number, number, number], h: [...h] as [number, number, number] }));
    // Most of the blow goes into the neck, on the way the blade goes, and a little of it away from whoever strikes it.
    const to = Math.atan2(v.x - knight.x, v.z - knight.z), side = Math.sin(to + Math.PI / 2), ahead = Math.cos(to + Math.PI / 2), push: [number, number, number] = [side * 1.15 + Math.sin(to) * .55, 0, ahead * 1.15 + Math.cos(to) * .55];
    const frames = falls({ now: jointsOf(start), before: jointsOf(before), scale: v.tall, push, at: JOINTS.indexOf('neck'), ground, solids: [...walls, ...blocks] }, FALLS), low = V();
    k.rows = lying(start, frames, (x, z) => { low.set(x, 0, z).applyMatrix4(start.feet); return (ground(low.x, low.z) - high) / v.tall; });
    // The axe hangs in the hand until that opens.
    const rel = M().copy(handOf(start, 'R')).invert().multiply(start.weapon), K = V().setScalar(v.tall), held = k.rows.slice(0, HOLDS + 1).map(row => { const p = V(), q = Q(); handOf({ feet: start.feet, row }, 'R').multiply(rel).decompose(p, q, V()); return M().compose(p, q, K); });
    k.axe = [...held.slice(0, -1), ...drops(held[HOLDS], held[HOLDS - 1], ground, 90)];
  }
  const i = clamp(t, 0, FALLS), n = Math.min(FALLS - 1, Math.floor(i)), a = clamp(t, 0, k.axe.length - 1.001), m = Math.floor(a), s = V().setFromMatrixScale(k.axe[m]);
  const p: Posed = { feet: k.feet, row: i === n ? k.rows[n] : between(k.rows[n], k.rows[n + 1], i - n), weapon: a === m ? k.axe[m].clone() : mixed(k.axe[m], k.axe[m + 1], a - m).scale(s) };
  // ponytail: when what he lies on goes from under him he sinks straight down with the body the battle has. A second fall would look better.
  const b = r.bodies[k.slots[1]], tick = Math.min(k.at + t, b.died - 1); if (t > 60 && pose(r, b.slot, tick, frameAt(r, tick), pos)) { const deep = V().fromArray(p.row, 0).applyMatrix4(p.feet).y - pos[1] - .35; if (deep > 0) { p.feet = p.feet.clone(); p.feet.elements[13] -= deep * smoothstep(t, 60, 80); p.weapon.elements[13] -= deep * smoothstep(t, 60, 80); } }
  return p;
}
/** From when to when he goes back to what the battle has him do: at his leisure, or as soon as that cannot wait. Every reason is known a dozen ticks before it counts, live as well. */
function leavesAt(r: Recording, idx: Index, { at, slots: [me], pair: { knight: k } }: Kill, tick: number): [number, number] {
  let from = at + 44, to = at + TO; const give = (a: number, b: number) => { a = Math.max(a, at + 4); if (a < from) { from = a; to = Math.max(b, a + 10); } }, until = Math.min(at + TO + 12, tick + 18);
  const dies = idx.down.get(r.bodies[me].id); if (dies !== undefined && dies <= until) give(dies - 9, dies);
  for (let i = since(idx.exchanges, at + 3); i < idx.exchanges.length && idx.exchanges[i].tick <= until; i++) { const e = idx.exchanges[i]; if (e.from === me && e.result === 'windup') give(e.tick - 12, e.tick + 4); else if (e.to === me && e.result !== 'windup') give(e.tick - 10, e.tick); }
  for (let i = frameAt(r, at + 3); i < r.frames.length && r.frames[i].tick <= until; i++) { const t = r.frames[i].tick; if (!pose(r, me, t, i, pos)) break; const code = Math.floor(pos[8] + 1e-3); if (code !== ANIM.move && code !== ANIM.strike && code !== ANIM.shield) { give(t - 12, t + 2); break; } if (Math.hypot(pos[0] - k.x, pos[2] - k.z) > .35) { give(t - 8, t + 8); break; } }
  return [from, to];
}

/** Finds every such death that shows at a tick, and how the two stood: before anybody is drawn, since `peek` draws people itself. */
export function readies(r: Recording, idx: Index, tick: number, peek: Peek) {
  for (const w of r.wounds ?? []) { if (w.tick > tick - FROM) break; if (!w.last || w.part !== 'head' || w.how !== 'cut' || r.bodies[idx.slot.get(w.id) ?? -1]?.type !== 'axeman' || idx.down.get(w.id) !== w.tick) continue;
    const k = prepared(r, idx, w.id, peek), t = tick - w.tick; if (k && t > -8 && !k.rows) fallen(r, k, 0); /* worked out before it is wanted, so that no picture waits for it at the cut */ if (k && !k.left && t > PARTS && t < TO) { k.left = true; const d = (idx.down.get(w.by) ?? Infinity) > w.tick + STANDS && peek(k.slots[0], w.tick + STANDS); if (d) k.pair.knight.leaves = bootsOf(d); } }
}
/** What to draw instead of how somebody is drawn anyway, if this is one of the two: `w` is how much of it, and `bare` the ordinary pose he would have, asked for only when that shows. */
export interface Taken extends Posed { w: number; /** the end of the one who dies */ fate?: Fate; /** where the bones come from and how far they have left that */ bones?: T.Matrix4[]; k: number; /** where on it the right hand has the weapon */ grip?: number }
export function beheading(r: Recording, idx: Index, slot: number, tick: number, bare: () => Drawn | undefined): Taken | undefined {
  const me = r.bodies[slot], down = idx.down.get(me.id); let id = me.type === 'axeman' && down !== undefined && tick >= down + FROM ? me.id : undefined;
  if (me.type === 'knight') for (let i = since(r.events, tick - TO); i < r.events.length && r.events[i].tick <= tick - FROM; i++) { const e = r.events[i]; if (e.type === 'down' && idx.wounds.get(e.id)?.findLast(w => w.last)?.by === me.id && r.bodies[idx.slot.get(e.id)!]?.type === 'axeman' && idx.down.get(e.id) === e.tick) { id = e.id; if (tick < e.tick + 24) break; } }
  const f = id && fateAt(r, id, down !== undefined && id === me.id ? Math.max(tick, down) : idx.down.get(id)!), k = f && kills.get(r)?.get(f); if (!k) return; const t = tick - k.at, dies = slot === k.slots[1];
  let is: Posed, w = smoothstep(t, FROM, dies ? -3 : -5);
  if (dies) is = t < 0 ? victimPose(t, k.pair) : fallen(r, k, t);
  else {
    const dead = idx.down.get(me.id) ?? Infinity; if (t >= TO || tick >= dead) return;
    if (t > 0) { const [a, b] = leavesAt(r, idx, k, tick); w = 1 - smoothstep(tick, a, b); if (w <= 0) return; } is = knightPose(t, k.pair);
  }
  const fate = dies && t >= 0 ? k.f : undefined; if (w >= 1) return { ...is, w, fate, k: 1 };
  let was = bare(); if (!was) return;
  // How he is drawn anyway depends a little on what was drawn before. What he comes out of turns into how he stood at the start, which does not.
  if (t < 0) { const s = k.stood[dies ? 1 : 0], c = smoothstep(t, FROM, -10); was = { feet: was.feet, row: between(was.row, seenFrom(s, was.feet), c), weapon: mixed(was.weapon, s.weapon, c).scale(V().setFromMatrixScale(was.weapon)), bones: was.bones.map((b, i) => mixed(b, s.bones[i], c).scale(V().setFromMatrixScale(b))) }; }
  const row = between(seenFrom(was, is.feet), is.row, w, t < 0 ? .06 : .03), weapon = mixed(was.weapon, is.weapon, w).scale(V().setFromMatrixScale(was.weapon)), held = HELD[dies ? 'axeman' : 'knight'], grip = (m: T.Matrix4, i: 0 | 1) => V().set(0, 0, held[i]).applyMatrix4(m), p = { feet: is.feet, row };
  // The weapon goes with the right hand, and the left one stays on it if it was there and is to be there.
  const right = V().setFromMatrixPosition(handOf(p, 'R')); weapon.setPosition(V().setFromMatrixPosition(weapon).add(right).sub(grip(weapon, 0)));
  const on = (d: Posed) => 1 - smoothstep(V().setFromMatrixPosition(handOf(d, 'L')).distanceTo(grip(d.weapon, 1)), .03, .2), both = lerp(on(was), on(is), w); if (both > 0) reaches(p, 'L', V().setFromMatrixPosition(handOf(p, 'L')).lerp(grip(weapon, 1), both));
  return { feet: is.feet, row, weapon, w, fate, bones: was.bones, k: smoothstep(w, 0, .25), grip: held[0] };
}
