// What two people who meet for a death are made of (headsman.ts, shieldman.ts, bearer.ts): smooth curves through key poses, and a body that is put together out of hips, chest, head, boots
// and hands into the row that people.ts can put on a whole one (Gait.act).
import * as T from 'three';
import { reach } from './people.ts';
import type { Dropping, Shape } from './ragdoll.ts';

export const { degToRad: rad, smoothstep, clamp, lerp } = T.MathUtils, V = () => new T.Vector3(), Q = () => new T.Quaternion(), M = () => new T.Matrix4(), X = new T.Vector3(1, 0, 0), UP = new T.Vector3(0, 1, 0);
export const ROW = 89, /** when the two are taken over, seen from the cut */ FROM = -16, /** by when he is on guard again */ TO = 70, /** and how long he stays so if nothing calls him, and until when he then goes back to how he stands anyway */ HOLD = 240, LAST = 270;
/** When the two weapons meet, and for how long both men stand still on each other then: without that stop, parry, stagger and cut are one movement. */
export const BEAT = -11, LEANS = 2, MEET = BEAT + LEANS;
/** Which tick of the poses below shows at a tick: they come to the one at MEET sooner, and stay in it until then. */
export const acts = (t: number) => t < BEAT ? lerp(FROM, MEET, (t - FROM) / (BEAT - FROM)) : t < MEET ? MEET : t;
/** How much of the shock is in both of them: they sink into their knees and their shoulders are driven in, and it lets go as the axe does, of the axeman a little later. */
export const shock = (t: number, more = 0, beat = BEAT, /** how much sooner it is all there */ soon = 0) => smoothstep(t, beat - .5 - soon, beat + 1 - soon) * (1 - smoothstep(t, beat + LEANS, beat + LEANS + 3 + more));
/** How far below the hand of a longsword the other one holds it, half the width of its blade, and from where to where that cuts. */
export const OTHER = -.14, EDGE = .042, CUTS = [.2, 1.02];
export const THIGH = .41, SHIN = .333, UA = .27, FA = .255, /** ankle over the ground on a flat sole, and the ball of the foot from there */ ANKLE = .098, BALL = [-.085, .125], /** how far from the boots of the other one he puts his rear foot down after the cut */ ROOM = .5;
/** One of the two: where the battle has him at 0. `tall`: how much larger than a man. `yaw`: which way his hips face. `boots`: where the balls of his feet are at FROM and which way they point, x z yaw, right then left. `leaves`: where they should be at TO. */
export interface Man { x: number; y: number; z: number; yaw: number; tall: number; /** how low he crouches, 0 to 1 */ low?: number; boots?: ArrayLike<number>; leaves?: ArrayLike<number> }
/** What people.brawl and people.low.drawn need: the ground he stands on, turned and as large as he is, his row on it, and his weapon in the world. */
export interface Posed { feet: T.Matrix4; row: Float32Array; weapon: T.Matrix4; /** his shield in the world, if he has one */ shield?: T.Matrix4; /** and the bones of the arm that is off, as armOf has them */ limb?: T.Matrix4[] }
export interface Pair { knight: Man; victim: Man; /** what the blade goes through at 0, in the world */ neck: T.Vector3; /** which way and how far up the blade has to point at 0 */ aim: [number, number]; /** how much higher or lower than usual the cut is, and how much nearer, in lengths of the knight */ high: number; near: number; /** how far he goes in for it, or stays back, and how far to his left */ inn: number; by: number; /** how the axe is turned on the victim's ground at BEAT, when the sword meets it, and at each tick for as long as that leans on it */ axe?: T.Quaternion[]; /** how much flatter than he would the knight has to hold his sword to get to that, 0 to 1, and how much further round, from there on */ flat?: number; /** how much nearer to himself, for his hands to stay clear of it */ back?: number; /** how high over the ground the point has to stay after the cut, if somebody lies there */ over?: number; /** how far ahead of him the nearer boot of the victim stands */ room?: number; /** where he goes after it, and how he walks there */ walk?: Walk; /** which of them this is, the axeman's if nothing says so */ death?: Death; /** how far a shield has to be from where he would hold it to be under the edge at BEAT, and at each tick for as long as that leans on it, on the victim's ground */ board?: T.Vector3[] }
/** Where he is then, seen from where he struck, in lengths of him: the middle between his feet, how far he has turned to his left, how much he walks, 0 to 1, and his boots. */
export type Walk = (t: number) => { x: number; y: number; z: number; go: number; m: number; feet: [Boot, Boot]; /** how high his hips can be at most */ low: number };
/** Part of how the knight moves for one of them: his hips, his chest, his right hand and his sword, as the curves in headsman.ts have them; how much what he cuts jerks him; whether the edge leads down and not round, or, with `rises` as well, up; and how he sets his feet, with how far ahead the rear one goes. */
export interface Blow { hips: Curve; chest: Curve; grip: Curve; blade: Curve; jolt: number; down?: true; rises?: true; feet(t: number, b: { p: Pair; r0: Boot; l0: Boot; r1: Boot; l1: Boot; rear: Boot; fore: Boot }): [r: Boot, l: Boot, past: number] }
/** What comes down with him or by itself, worked out a few ticks at a time as the body is. */
export interface Loose { limb: T.Matrix4[][]; shield: T.Matrix4[]; /** his weapon, if that goes with the arm */ weapon?: T.Matrix4[]; /** when and where each first strikes the ground, seen from the cut */ hits: { limb?: Dropping['hit']; shield?: Dropping['hit']; /** and when the shield claps down flat */ flat?: Dropping['hit'] }; /** Works out the whole way of both, or only `few` tries at it: true once it has it. `clear`: what they must miss at a tick, as lines, from, to and how thick */ to(clear: (tick: number) => number[][], few?: number): boolean }
/** What differs from one such death to the other. There are three: an axeman loses his head (headsman.ts), a footman the arm with his shield (shieldman.ts has all of it up to the cut and the knight's blow, shorn.ts what falls after it), a shield bearer the arm with his sword (bearer.ts and swordarm.ts). */
export interface Death {
  type: 'axeman' | 'footman' | 'shield'; off: 'head' | 'armL' | 'armR'; /** what he holds, as people.gearing calls it */ tool: 'axe' | 'sword'; shield?: 'round' | 'tower'; /** how far behind the board he holds that, if not as a round one */ grips?: number; /** where on it from where it is measured his right hand has it, and his left one if that is on it */ held: readonly [number, number?];
  /** him, up to the tick the blade is through */ pose(t: number, p: Pick<Pair, 'knight' | 'victim' | 'axe' | 'board'>): Posed; /** what the edge is in at 0, as that pose has it */ cut(p: Posed): T.Vector3; /** how high that usually is */ high: number; blow: Blow;
  /** has the sword lie on what he wards it off with from BEAT to MEET, out of how both are drawn then, and says where they touch. `was`: how he held his weapon on his ground at the start */ meets(p: Pair, both: (t: number) => [T.Matrix4, Posed], was?: T.Quaternion): T.Vector3[];
  /** when the two weapons meet, if not at BEAT, and which tick of the curves of the knight then shows at a tick */ beat?: number; acts?(t: number): number;
  /** what the blow gives him as he falls and the joint it gives the most to, for the way from the knight to him */ push(to: number): { push: [number, number, number]; at: number; drags?: 1 | -1; kneels?: true }; /** for how many ticks the dead hand still has the weapon, how that turns in it, on his ground, if not with it, what it is as it drops, and how that lies in the hand */ holds: number; hangs?(p: Pair, t: number): T.Quaternion; shape?: Shape; lies?: T.Matrix4;
  /** where it bleeds, if not at the left shoulder: that joint, when it pumps and how hard, and which way the blade throws the first of it, how dark it is at least, and its pools: from when, how wide, for how long they spread, and the tick whose place they are at */ bleeds?: { at: 'shoulderR'; pulses: readonly (readonly [number, number])[]; flung(to: number): T.Vector3; dark?: number; pools?: [number, number, number, number][] }; /** how far his left hand is still closed so long after the cut, if he keeps that */ shuts?(t: number): number;
  /** how he still stands and sinks for some ticks after the cut before nothing holds him any more, `until` when, and for how long after that his left hand goes on with the shield */ reels?(was: Posed, p: Pair): (t: number) => Posed; until?: number; grasps?: number;
  /** what else comes down */ sheds?(p: Pair, ground: (x: number, z: number, y: number) => number): Loose;
}
/** A smooth curve through every key: [tick, ...values]. It bends evenly, so nothing on it jerks. */
export type Curve = (at: number) => number[];
export function curve(keys: number[][]): Curve {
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

export const mixes = (a: number[], b: number[], k: number) => a.map((x, i) => lerp(x, b[i], k));

export const Qs = { pelvis: 9, spine1: 13, spine2: 17, chest: 21, neck: 25, head: 29, clavR: 33, clavL: 37, uaR: 41, uaL: 45, faR: 49, faL: 53, haR: 57, haL: 61, thR: 65, thL: 69, ftR: 73, ftL: 77, toR: 81, toL: 85 };
export const turned = (y: number, x: number, z: number, out = Q()) => out.setFromEuler(new T.Euler(rad(x), rad(y), rad(z), 'YXZ'));
export const pointing = (yaw: number, up: number) => new T.Vector3(Math.sin(rad(yaw)) * Math.cos(rad(up)), Math.sin(rad(up)), Math.cos(rad(yaw)) * Math.cos(rad(up)));
/** A weapon that points that way, its other side up. */
export const upright = (way: T.Vector3) => axes(V().crossVectors(UP, way).normalize(), V().copy(UP).addScaledVector(way, -way.y).normalize());
/** Up to about here, and never quite there. */
export const soft = (x: number, most: number) => most * Math.tanh(x / most);
export const axes = (x: T.Vector3, y: T.Vector3) => { const z = V().crossVectors(x, y).normalize(); return Q().setFromRotationMatrix(M().makeBasis(x, V().crossVectors(z, x), z)); };

/** One boot: where its ball is, over the ground, which way it points and how far its heel is up. */
export interface Boot { x: number; z: number; up: number; yaw: number; heel: number; /** how high the ground is there */ g?: number }
/** Puts a boot down somewhere else. It leaves with the toes and lands on the heel, or on the ball when it goes backwards. */
export function step(b: Boot, t: number, from: number, to: number, x: number, z: number, yaw: number, lift: number, heel = 0): Boot {
  const u = clamp((t - from) / (to - from), 0, 1), k = smoothstep(u, .1, .86) /* it goes nowhere before it is up, nor once it is down */, way = Math.atan2(Math.sin(rad(yaw - b.yaw)), Math.cos(rad(yaw - b.yaw))) * T.MathUtils.RAD2DEG; if (u <= 0) return b; const far = Math.hypot(x - b.x, z - b.z);
  return { x: lerp(b.x, x, k), z: lerp(b.z, z, k), yaw: b.yaw + way * k, up: lift * Math.min(1, .35 + far * 3 + Math.abs(way) / 70 /* nor does it swivel on the spot */) * Math.sin(Math.PI * u), heel: lerp(b.heel, heel, k) + 22 * Math.sin(Math.PI * u) * (1 - u) * Math.min(1, far * 4) };
}
/** The boots he comes with, seen from where he stands. */
export const boot = (m: Man, toward: number, side: 0 | 3, or: Boot, of: 'boots' | 'leaves' = 'boots'): Boot => {
  const b = m[of]; if (!b) return or; const x = (b[side] - m.x) / m.tall, z = (b[side + 1] - m.z) / m.tall, s = Math.sin(toward), c = Math.cos(toward), yaw = b[side + 2] - toward; return { x: x * c - z * s, z: x * s + z * c, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)) * T.MathUtils.RAD2DEG, up: 0, heel: 0 };
};

export const bones = Object.fromEntries([...Object.keys(Qs), 'shR', 'shL'].map(s => [s, { p: V(), q: Q() }])) as Record<keyof typeof Qs | 'shR' | 'shL', { p: T.Vector3; q: T.Quaternion }>;
export type Bone = keyof typeof bones;
/** Where a point of a bone is. */
export const of = (b: Bone, x: number, y: number, z: number, out = V()) => out.set(x, y, z).applyQuaternion(bones[b].q).add(bones[b].p);
/** The trunk from the hips up, and both legs down to where the boots stand. The hips come down as far as the legs need. */
export function stand(hips: number[], chest: T.Quaternion, head: T.Quaternion, feet: [Boot, Boot]) {
  const b = bones, at = b.pelvis.p.set(hips[0], hips[1], hips[2]), turn = turned(hips[3], hips[4], hips[5], b.pelvis.q);
  const ankles = feet.map((f, i) => { const r = i === 0, q = turned(f.yaw, f.heel, 0, b[r ? 'ftR' : 'ftL'].q); turned(f.yaw, f.heel * .6 * smoothstep(f.up, 0, .06), 0, b[r ? 'toR' : 'toL'].q); return V().set(0, -BALL[0], -BALL[1]).applyQuaternion(q).add(V().set(f.x, ANKLE + BALL[0] + f.up + (f.g ?? 0), f.z)); });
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
export function arm(s: 'R' | 'L', to: T.Vector3, along: T.Vector3, round: number, elbow: number, steady = 0, over = 0) {
  const b = bones, side = s === 'R' ? -1 : 1, clav = b[`clav${s}`]; of('chest', side * .035, .08, .01, clav.p); const rest = V().set(side, 0, 0).applyQuaternion(b.chest.q), want = V().subVectors(to, clav.p).normalize();
  clav.q.copy(b.chest.q).premultiply(Q().slerp(Q().setFromUnitVectors(rest, want), .2 * smoothstep(rest.dot(want), -1, -.3) /* right across his chest it could go either way round */)); const upper = of(`clav${s}`, side * .215, .03, -.01, b[`ua${s}`].p);
  const trunk = M().compose(V().set(-side * .25, -.48, 0).applyQuaternion(b.chest.q).add(upper), b.chest.q, V().set(1, 1, 1)), seen = V().copy(to).applyMatrix4(M().copy(trunk).invert()), out = M(), bend = reach(out, trunk, side, seen, .25, 0, elbow, 1);
  b[`ua${s}`].q.setFromRotationMatrix(out); b[`fa${s}`].q.copy(b[`ua${s}`].q).multiply(Q().setFromAxisAngle(X, bend)); of(`ua${s}`, 0, -UA, 0, b[`fa${s}`].p); of(`fa${s}`, 0, -FA, 0, b[`ha${s}`].p);
  // A fist holds along its own z, square to the forearm. A wrist gives about 60 degrees, and the hand slides round the handle for the rest.
  const fore = b[`fa${s}`].q, y = V().set(0, 1, 0).applyQuaternion(fore), z = V().copy(along).addScaledVector(y, -.55 * along.dot(y)).normalize(), x = V().crossVectors(y, along).add(V().set(steady, 0, -side * over).applyQuaternion(fore)); x.addScaledVector(z, -x.dot(z)).normalize(); const full = Q().setFromRotationMatrix(M().makeBasis(x, V().crossVectors(z, x), z));
  b[`ha${s}`].q.copy(fore).slerp(full, round);
}
export function written(row = new Float32Array(ROW)) {
  bones.pelvis.p.toArray(row, 0); bones.ftR.p.toArray(row, 3); bones.ftL.p.toArray(row, 6); for (const s in Qs) bones[s as keyof typeof Qs].q.toArray(row, Qs[s as keyof typeof Qs]); return row;
}
/** From the hips up to the shoulders the trunk is measured as people.ts draws it: from below, as one piece. */
export const trunk = (x: number, y: number, z: number) => of('chest', x, y - .37, z);
export const ground = (m: Man, toward: number) => M().compose(V().set(m.x, m.y, m.z), Q().setFromAxisAngle(UP, toward), V().setScalar(m.tall));
export const off = (yaw: number, toward: number) => { const a = yaw - toward; return Math.atan2(Math.sin(a), Math.cos(a)) * T.MathUtils.RAD2DEG; };

/** The joints of such a pose in the world, in the order of JOINTS in ragdoll.ts: hips, chest, neck, then shoulder, elbow, hand right and left, then hip, knee, ankle right and left. */
export function jointsOf({ feet, row }: Pick<Posed, 'feet' | 'row'>, out = new Float32Array(45)) {
  const q = Q(), p = V(), at = (o: T.Vector3, j: keyof typeof Qs, x: number, y: number, z: number) => V().set(x, y, z).applyQuaternion(q.fromArray(row, Qs[j])).add(o), hips = V().fromArray(row, 0), chest = at(at(at(hips, 'pelvis', 0, .1, 0), 'spine1', 0, .14, 0), 'spine2', 0, .13, 0), all = [hips, chest, at(chest, 'chest', 0, .13, 0)];
  for (const s of ['R', 'L'] as const) { const side = s === 'R' ? -1 : 1, sh = at(at(chest, 'chest', side * .035, .08, .01), `clav${s}`, side * .215, .03, -.01), el = at(sh, `ua${s}`, 0, -UA, 0); all.push(sh, el, at(el, `fa${s}`, 0, -FA, 0)); }
  for (const s of ['R', 'L'] as const) { const hip = at(hips, 'pelvis', s === 'R' ? -.105 : .105, .01, 0); all.push(hip, at(hip, `th${s}`, 0, -THIGH, 0), V().fromArray(row, s === 'R' ? 3 : 6)); }
  all.forEach((v, i) => p.copy(v).applyMatrix4(feet).toArray(out, i * 3)); return out;
}
export const mixed = (a: T.Matrix4, b: T.Matrix4, k: number) => { const p = V(), q = Q(), s = V(), o = V(), r = Q(); a.decompose(p, q, s); b.decompose(o, r, V()); return M().compose(p.lerp(o, k), q.slerp(r, k), s.setScalar(1)); };
export const turnOf = (m: T.Matrix4) => { const q = Q(); m.decompose(V(), q, V()); return q; };
export const handOf = (p: Pick<Posed, 'feet' | 'row'>, s: 'R' | 'L') => { const j = jointsOf(p), at = V().fromArray(j, s === 'R' ? 15 : 24), q = Q(); p.feet.decompose(V(), q, V()); return M().compose(at, q.multiply(Q().fromArray(p.row, Qs[`ha${s}`])), V().set(1, 1, 1)); };
/** The bones of his left arm in the world, or of the right one, as a model has them: upper arm, forearm, hand and fingers. `shut`: how far those are closed. */
export function armOf(p: Pick<Posed, 'feet' | 'row'>, shut = 1, s: 'L' | 'R' = 'L'): T.Matrix4[] {
  const j = jointsOf(p), turn = turnOf(p.feet), size = V().setFromMatrixScale(p.feet), [upper, fore, hand] = ([`ua${s}`, `fa${s}`, `ha${s}`] as const).map((n, i) => M().compose(V().fromArray(j, (s === 'L' ? 18 : 9) + i * 3), turn.clone().multiply(Q().fromArray(p.row, Qs[n])), size));
  return [upper, fore, ...fist(hand, shut, s === 'L' ? 1 : -1)];
}
/** The hand and the fingers of it closed that far. */
export function fist(hand: T.Matrix4, shut: number, /** 1 for the left, -1 for the right */ side = 1): [T.Matrix4, T.Matrix4] { const rolls = (by: number) => M().makeRotationZ(-by * side), palm = hand.clone().multiply(M().makeTranslation(.029 * shut * side, -.022 * shut, 0)).multiply(rolls(lerp(.17, 1.24, shut))); return [palm, palm.clone().multiply(M().makeTranslation(0, -.045, 0)).multiply(rolls(lerp(.18, 1.29, shut)))]; }
