// A vanguard on the back of something huge, and what that does to get him off, see sim/neck.ts. The whole struggle runs on the clock that starts as he hooks on, so any moment of it can be drawn from cold.
// A troll and a siege giant get a row of hips, heels and turns, as in a fight with a pack of dogs (brawl.ts); the golem gets its arms and its back bent over its clips. Where he hangs himself follows from how its back is drawn.
import * as T from 'three';
import { NECK, ROUND, turned } from '../../sim/neck.ts';
import type { BodyMeta } from '../../sim/tune.ts';
import type { Brawl } from './brawl.ts';
import { headingOf, HULK } from './duel.ts';
import { sole } from './contact.ts';
import type { Index, Ride } from '../recording.ts';

const { clamp, smoothstep: smooth } = T.MathUtils;
/** Ticks until all of the struggle shows once he has hooked on, and until none of it does once he is off. */
const COMES = 14;
export const GOES = 26;
/** The last ride somebody had, or gave. */
export function rideOf(idx: Index, id: string, tick: number): Ride | undefined { const l = idx.rides.get(id); if (l) for (let i = l.length; i--;) if (l[i].from <= tick) return l[i]; }

/** How much of its guard is left while a dwarf climbs to its neck: it lets that go before he hooks on, and takes it up again if he never does. */
export function guardLeft(idx: Index, id: string, tick: number): number { const l = idx.grabs.get(id); if (l) for (let i = l.length; i--;) if (l[i] <= tick) return 1 - smooth(tick, l[i], l[i] + 24) * (1 - smooth(tick, l[i] + 240, l[i] + 264)); return 1; }

// ---- how it holds itself ----
/** Turns are yaw, pitch and roll. The hands are where the wrists are, as seen from the chest of a man of ordinary size, `near` the one that reaches back first in this round. */
interface Pose { hips: number[]; trunk: number[]; head: number[]; near: number[]; far: number[]; /** where those elbows point */ nearElbow: number[]; farElbow: number[]; knees: number }
const KEYS = ['hips', 'trunk', 'head', 'near', 'far', 'nearElbow', 'farElbow'] as const;
/** Written for a round in which the left hand reaches back first; its left is +x. */
const BASE: Pose = { hips: [0, -.03, -.02], trunk: [0, .34, 0], head: [0, .10, 0], near: [.40, -.26, .20], far: [-.40, -.26, .20], nearElbow: [1, -.3, -.6], farElbow: [-1, -.3, -.6], knees: 0 };
const key = (p: Partial<Pose>): Pose => ({ ...BASE, ...p });
const UP = [.45, .8, .7], DOWN = [-1, -.2, -.5], DOWN_L = [1, -.2, -.5], UP_R = [-.45, .8, .7]; // an arm that reaches back has its elbow up beside the head: out to the side the skin of the shoulder would wring
const ROUNDS: readonly (readonly [number, Pose])[] = [
  [0, BASE],
  [13, key({ hips: [.03, -.03, .02], trunk: [.22, .20, -.10], head: [.45, .02, .06], near: [.09, .36, -.16], nearElbow: UP, far: [-.50, -.10, .16], farElbow: DOWN })],
  [21, key({ hips: [.03, -.04, .02], trunk: [.30, .24, -.14], head: [.55, .10, .08], near: [.02, .27, -.24], nearElbow: UP, far: [-.52, -.06, .10], farElbow: DOWN })],
  [30, key({ hips: [.02, -.02, .01], trunk: [.16, .16, -.08], head: [.40, -.02, .05], near: [.13, .40, -.12], nearElbow: UP, far: [-.46, -.02, .20], farElbow: DOWN })],
  [37, key({ hips: [.03, -.05, .02], trunk: [.28, .26, -.14], head: [.50, .12, .08], near: [-.02, .28, -.25], nearElbow: UP, far: [-.34, .22, .20], farElbow: UP_R })],
  [48, key({ hips: [-.03, -.03, .02], trunk: [-.22, .20, .10], head: [-.45, .02, -.06], near: [.46, .02, .20], nearElbow: DOWN_L, far: [-.09, .36, -.16], farElbow: UP_R })],
  [57, key({ hips: [-.03, -.05, .02], trunk: [-.32, .26, .15], head: [-.55, .12, -.08], near: [.52, -.08, .10], nearElbow: DOWN_L, far: [.01, .27, -.25], farElbow: UP_R })],
  [66, key({ hips: [-.02, -.03, .0], trunk: [-.14, .22, .06], head: [-.30, .05, -.04], near: [.46, -.14, .22], nearElbow: DOWN_L, far: [-.16, .38, -.08], farElbow: UP_R })],
  [79, key({ hips: [0, -.20, -.10], trunk: [.10, .92, .04], head: [.05, .15, 0], near: [.26, -.34, .28], nearElbow: DOWN_L, far: [-.26, -.34, .28], farElbow: DOWN })],
  [84, key({ hips: [0, -.22, -.10], trunk: [.12, .98, .05], head: [.08, .20, 0], near: [.22, -.32, .32], nearElbow: DOWN_L, far: [-.22, -.32, .32], farElbow: DOWN })],
  [92, key({ hips: [0, .03, .07], trunk: [-.34, -.30, -.12], head: [-.25, -.38, -.05], near: [.52, .16, -.06], nearElbow: [1, .1, -.6], far: [-.50, .22, -.02], farElbow: [-1, .1, -.6] })],
  [97, key({ hips: [0, .01, .05], trunk: [-.42, -.18, -.14], head: [-.35, -.20, -.08], near: [.54, .08, -.10], nearElbow: [1, 0, -.7], far: [-.50, .10, .06], farElbow: [-1, 0, -.7] })],
  [ROUND.all, BASE],
];
const flat = (p: Pose) => [...KEYS.flatMap(k => p[k]), p.knees], TABLE = ROUNDS.map(([t, p]) => [t, flat(p)] as const), N = TABLE[0][1].length, now = new Float32Array(N);
/** Between the poses each of them runs through without a stop unless it turns back there. */
function between(k: number, out: Float32Array) {
  let i = 0; while (i < TABLE.length - 2 && k >= TABLE[i + 1][0]) i++; const n = TABLE.length - 1, a = TABLE[i], b = TABLE[i + 1], before = i ? TABLE[i - 1] : [TABLE[n - 1][0] - ROUND.all, TABLE[n - 1][1]] as const, after = i + 2 <= n ? TABLE[i + 2] : [ROUND.all + TABLE[1][0], TABLE[1][1]] as const, h = b[0] - a[0], u = (k - a[0]) / h;
  const h0 = a[0] - before[0], h1 = after[0] - b[0], ease = (l: number, r: number) => l * r <= 0 ? 0 : 2 * l * r / (l + r);
  for (let c = 0; c < N; c++) { const d = (b[1][c] - a[1][c]) / h, m0 = ease((a[1][c] - before[1][c]) / h0, d), m1 = ease(d, (after[1][c] - b[1][c]) / h1); out[c] = (1 + 2 * u) * (1 - u) ** 2 * a[1][c] + u * (1 - u) ** 2 * h * m0 + u * u * (3 - 2 * u) * b[1][c] + u * u * (u - 1) * h * m1; }
}
/** Which way round this round goes: 1 has the left hand reach back first. */
const lead = (n: number, seed: number) => (Math.floor(n / ROUND.all) + (seed & 1)) % 2 ? -1 : 1;
/** What an axe in its neck does to it: it jerks away, and that dies down. */
function smart(n: number) { const k = n % ROUND.all; let s = 0; for (const c of ROUND.chops) { const t = k - c; if (t >= 0) s += smooth(t, 0, 3) * Math.exp(-t / 7); } return s; }

const E = new T.Euler(), Q = new T.Quaternion(), P = new T.Quaternion(), R = new T.Quaternion(), A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), D = new T.Vector3(), H = new T.Vector3(), X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), M = new T.Matrix4(), UPWARD = new T.Vector3(0, 1, 0);
const CHEST = new T.Vector3();
/** Where the turns of each part are in a row. */
export const AT = { pelvis: 9, spine1: 13, spine2: 17, chest: 21, neck: 25, head: 29, clavR: 33, clavL: 37, uaR: 41, uaL: 45, faR: 49, faL: 53, haR: 57, haL: 61, thR: 65, thL: 69, ftR: 73, ftL: 77, toR: 81, toL: 85 };
const UA = .27, FA = .255;
/** A joint whose bone points along `d` and that bends about `x`. */
const along = (d: T.Vector3, x: T.Vector3, out: T.Quaternion) => { Y.copy(d).negate(); X.copy(x).addScaledVector(Y, -x.dot(Y)).normalize(); return out.setFromRotationMatrix(M.makeBasis(X, Y, Z.crossVectors(X, Y))); };
/** One arm: `p` holds where the wrist is and where the elbow points, as seen from the chest. */
export function arm(row: Float32Array, right: boolean, chest: T.Quaternion, p: ArrayLike<number>, wrist: number, pole: number, m: number) {
  const s = right ? -1 : 1; H.set(p[wrist] * m, p[wrist + 1], p[wrist + 2]); D.set(p[pole] * m, p[pole + 1], p[pole + 2]).normalize();
  // the shoulder goes up with the arm, and back with it
  const up = smooth(H.y, -.1, .4), back = smooth(-H.z, 0, .25) * up; Q.setFromEuler(E.set(0, s * (.35 * back), s * .5 * up, 'YXZ')); R.copy(chest).multiply(Q).toArray(row, right ? AT.clavR : AT.clavL);
  A.set(s * .215, .03, -.01).applyQuaternion(Q).add(B.set(s * .035, .08, .01)); // the shoulder, from the chest
  C.subVectors(H, A); C.z += .40 * smooth(.46 - C.length(), 0, .40); /* on its way up and down the hand goes round before the shoulder and not through it, or the elbow would flip over */ const L = clamp(C.length(), .12, (UA + FA) * .995); C.normalize(); D.addScaledVector(C, -D.dot(C)).normalize(); const x = (UA * UA + L * L - FA * FA) / (2 * L), y = Math.sqrt(Math.max(0, UA * UA - x * x));
  B.copy(C).multiplyScalar(x).addScaledVector(D, y); D.copy(C).multiplyScalar(L).sub(B); // the upper arm, and the lower one
  H.crossVectors(B, D).negate().normalize(); B.normalize(); D.normalize(); along(B, H, Q).premultiply(chest).toArray(row, right ? AT.uaR : AT.uaL); along(D, H, Q).premultiply(chest); Q.toArray(row, right ? AT.faR : AT.faL); Q.toArray(row, right ? AT.haR : AT.haL);
}
/** How far apart it stands, how high its hips and its ankles are, and how much it turns to follow with each foot. */
const WIDE = .20, HIPS = .80, ANKLE = .11, STEPS = [[10, 26], [36, 52], [72, 84], [84, 96]] as const;
interface Tension { face: number; armL: number; armR: number; strain: number }

/** Ease each restraint in and out separately. Only the first withdrawal
 * starts the pull. Topping up the winch does not reset the pose. */
export function tensionAt(idx: Index, id: string, tick: number) {
  const lines = idx.tethers.get(id);
  if (!lines) return;
  const hold: Tension = { face: 0, armL: 0, armR: 0, strain: 0 };
  for (const { shot, tight, end } of lines) {
    const k = shot.snare;
    if (shot.other !== id || tick <= tight || tick >= end + 16 || k !== 'face' && k !== 'armL' && k !== 'armR') continue;
    const age = tick - tight;
    const f = smooth(Math.min(tick, end) - tight, 0, 22) * (1 - smooth(tick - end, 0, 16));
    hold[k] = Math.max(hold[k], f);
    hold.strain += f * (.65 * Math.sin(age * .18) + .35 * Math.sin(age * .4));
  }
  return hold.face || hold.armL || hold.armR ? hold : undefined;
}

/** Bend at the knees and through the spine. An arm whose cable goes
 * slack goes back to reaching for the dwarf on the next key pose. */
function resist(p: Float32Array, m: number, t: Tension) {
  const { face, armL, armR, strain } = t;
  const s = Math.max(armL, armR), heave = smooth(p[4], .4, .98);
  p[1] -= (.14 * face + .055 * s) * (1 - heave) + .013 * strain;
  p[2] += .07 * face;
  p[3] *= 1 - .68 * Math.max(s, face);
  p[4] += face * (.85 + .28 * heave - .78 * p[4]) + .037 * strain;
  p[5] += m * .085 * (armR - armL);
  p[6] *= 1 - .8 * face;
  p[7] += face * (.17 - .7 * p[7]);
  for (const near of [true, false]) {
    const side = near ? 1 : -1, w = side * m > 0 ? armL : armR;
    if (!w) continue;
    const i = near ? 9 : 12;
    // Wrist out and down, elbow trailing. Keep a little bend to let
    // the shoulder buck against the winch on each blow.
    p[i] += (side * (.675 - .05 * heave) - p[i]) * w;
    p[i + 1] += (-.19 - .034 * strain - p[i + 1]) * w;
    p[i + 2] += (.015 + .06 * heave - p[i + 2]) * w;
    p[i + 6] += (.45 * side - p[i + 6]) * w;
    p[i + 7] += (-.19 - p[i + 7]) * w;
    p[i + 8] += (-1 - p[i + 8]) * w;
  }
}
/** Hips through chest, shared by the rig and the point an axe strikes. */
function trunk(row: Float32Array, n: number, m: number, hit: number, yaw: number, held?: Tension) {
  const p = now; between(n % ROUND.all, p);
  if (held) resist(p, m, held);
  row[0] = p[0] * m; row[1] = HIPS + p[1] - .025 * hit; row[2] = p[2]; A.set(row[0], 0, row[2]).applyAxisAngle(UPWARD, yaw); row[0] = A.x; row[2] = A.z;
  const bend = (part: string, share: number) => { P.setFromEuler(E.set(p[4] * share + .10 * hit * share, yaw + p[3] * m * share, p[5] * m * share, 'YXZ')).toArray(row, AT[part as 'chest']); return P; };
  bend('pelvis', .3); bend('spine1', .5); bend('spine2', .8); return bend('chest', 1);
}
/** Its whole body after n ticks with him on its back, on the spot and facing `yaw`. */
export function struggle(row: Float32Array, n: number, seed: number, yaw: number, turn: number, held?: Tension) {
  const k = n % ROUND.all, m = lead(n, seed), hit = smart(n), p = now, jerk = Math.sin(n * 1.9 + seed) * hit;
  CHEST.set(0, 0, 0); const chest = trunk(row, n, m, hit, yaw, held).clone();
  E.set(p[7] * .5 + .15 * hit, p[6] * m * .5, p[8] * m * .5 + .1 * jerk, 'YXZ'); R.copy(chest).multiply(Q.setFromEuler(E)).toArray(row, AT.neck); E.set(p[7] + .32 * hit, p[6] * m, p[8] * m + .2 * jerk, 'YXZ'); R.copy(chest).multiply(Q.setFromEuler(E)).toArray(row, AT.head);
  arm(row, m < 0, chest, p, 9, 15, m); arm(row, m > 0, chest, p, 12, 18, m);
  // Its feet follow as it comes round: one is always down, and stays where it is until its turn comes.
  const start = Math.floor(n / ROUND.all) * ROUND.all, body = turned(n, seed), a = turned(start, seed), full = turned(start + ROUND.all, seed), mid = turned(start + 66, seed);
  for (const right of [true, false]) {
    const first = right === full < a, [s0, s1] = [STEPS[first ? 0 : 1], STEPS[first ? 2 : 3]], u0 = smooth(k, s0[0], s0[1]), u1 = smooth(k, s1[0], s1[1]), at = a + (mid - a) * u0 + (full - mid) * u1, face = yaw + (at - body) * turn, up = .10 * Math.sin(Math.PI * u0) + .13 * Math.sin(Math.PI * u1), s = right ? -1 : 1, i = right ? 3 : 6, crouch = smooth(-p[1], .05, .2);
    A.set(s * (WIDE + .03 * crouch), ANKLE + up, right ? -.05 : .06).applyAxisAngle(UPWARD, face).toArray(row, i); Q.setFromEuler(E.set(.35 * Math.sin(Math.PI * Math.max(u0 % 1, u1 % 1)), face + s * .28, 0, 'YXZ')); Q.toArray(row, right ? AT.ftR : AT.ftL); Q.toArray(row, right ? AT.toR : AT.toL);
    Q.setFromEuler(E.set(0, (face + yaw) / 2 + s * .35, 0, 'YXZ')).toArray(row, right ? AT.thR : AT.thL);
  }
}
/** How much of the struggle shows. `down`: when it died. */
export function weight(r: Ride, tick: number, down: number) { const end = Math.min(r.to, down); return smooth(tick, r.from, r.from + COMES) * (tick > end ? 1 - smooth(tick, end, end + (r.how === 'done' ? 14 : GOES)) : 1); }
const brawl: Brawl = { feet: new T.Matrix4(), row: new Float32Array(HULK), w: 0, lies: false, turn: 0 };
/** What somebody on two legs does with him on their back, or nothing. */
export function struggleAt(idx: Index, b: BodyMeta, tick: number, tall: number, at: T.Vector3, yaw: number): Brawl | undefined {
  const r = rideOf(idx, b.id, tick), held = tensionAt(idx, b.id, tick);
  if (!r && !held) return;
  const down = idx.down.get(b.id) ?? Infinity, riding = r ? weight(r, tick, down) : 0;
  const w = held ? Math.max(riding, held.face, held.armL, held.armR) : riding;
  if (w <= 0) return;
  const n = r && riding ? Math.min(tick, r.to, down) - r.from : 0;
  const turn = (NECK[b.type!]?.turn ?? 1) / (held ? 1 + 2 * (held.face + held.armL + held.armR) : 1);
  struggle(brawl.row, n, b.slot, yaw, turn, held);
  brawl.feet.makeScale(tall, tall, tall).setPosition(at.x, at.y, at.z); brawl.w = w; return brawl;
}

// ---- the golem ----
/** What the golem's bones do, for golemLimbs.ts: the turn of its ribs and its head, where each fist goes and how much of all that shows. Metres of the model, facing +z. */
export interface Shakes { w: number; ribs: T.Euler; hips: number; head: T.Euler; /** left and right */ fists: [T.Vector3, T.Vector3]; reach: [number, number] }
const shakes: Shakes = { w: 0, ribs: new T.Euler(0, 0, 0, 'YXZ'), hips: 0, head: new T.Euler(0, 0, 0, 'YXZ'), fists: [new T.Vector3(), new T.Vector3()], reach: [0, 0] };
export function shaking(idx: Index, b: BodyMeta, tick: number): Shakes | undefined {
  const line = idx.tethers.get(b.id)?.findLast(t => t.shot.other === b.id && t.tight <= tick && t.end + 14 > tick);
  if (line) {
    const age = tick - line.tight, around = line.shot.snare === 'loop', lean = around ? .17 : .08;
    const sway = Math.sin(age * .067), step = Math.sin(age * .129);
    shakes.w = smooth(age, 0, 20) * (1 - smooth(tick - line.end, 0, 14));
    shakes.ribs.set(lean + .1 * step, .18 * sway, -.16 * sway);
    shakes.hips = -.09 - .06 * step;
    shakes.head.set(.24 - .08 * step, .42 * sway, .08 * sway);
    for (const [i, s] of [1, -1].entries()) {
      shakes.fists[i].set(s * (1.55 - .15 * step), -.42 + s * .68 * sway, .77 + s * .34 * step);
      shakes.reach[i] = .85;
    }
    return shakes;
  }
  const r = rideOf(idx, b.id, tick); if (!r) return; const down = idx.down.get(b.id) ?? Infinity, w = weight(r, tick, down); if (w <= 0) return;
  const n = Math.min(tick, r.to, down) - r.from, m = lead(n, b.slot), hit = smart(n), p = now; between(n % ROUND.all, p); shakes.w = w;
  shakes.ribs.set((p[4] - .3) * .55 + .06 * hit, p[3] * m * .8, p[5] * m); shakes.hips = p[1] * .8; shakes.head.set(p[7] * .8 + .22 * hit, p[6] * m * .7, p[8] * m);
  for (const [i, s] of [1, -1].entries()) { const near = s === m, o = near ? 9 : 12; shakes.fists[i].set(p[o] * m * 2.4, p[o + 1] * 2.1, p[o + 2] * 1.9); shakes.reach[i] = 1; }
  return shakes;
}

// ---- and he himself ----
/** Where its neck is drawn and how its back is turned, by who it is. */
export type Backs = Map<string, { neck: T.Vector3; turn: T.Quaternion }>;
/** Where the neck of each is from his soles, as he hangs there: up and ahead of him. His axes go in at 1.06 and .6 (BITE in the clips), his boots stand against the hide at .3. */
const HANGS: Record<string, readonly [number, number]> = { troll: [1.06, .93], siegeGiant: [1.06, .92], golem: [1.06, .60] };
/** With the shoulders pinned he can plant his boots higher on the
 * harness. Move the axe contact with him as the cables take the strain. */
function footing(type: string, held?: Tension) {
  const [up, ahead] = HANGS[type] ?? HANGS.troll;
  const high = held ? Math.max(held.face, held.armL, held.armR) : 0;
  return A.set(0, .19 * high - up, -ahead - .12 * high);
}
const spine = new Float32Array(AT.neck);
/** Rebuild the neck at the instant of the cut, even when a replay jumps past it. The two axes strike opposite sides. */
export function axeBite(b: BodyMeta, pose: Float32Array, n: number, at: T.Vector3, way: T.Vector3, held?: Tension) {
  const chest = trunk(spine, n, lead(n, b.slot), smart(n), headingOf(pose, 3), held);
  // The four vertebrae of Gait.act, in model space.
  at.fromArray(spine);
  for (const [i, h] of [[AT.pelvis, .1], [AT.spine1, .14], [AT.spine2, .13], [AT.chest, .13]])
    at.add(A.set(0, h, 0).applyQuaternion(Q.fromArray(spine, i)));
  at.multiplyScalar(2 * (b.dims[0] + b.dims[1]) / 1.74).add(A.set(pose[0], sole(pose, b.dims), pose[2]));
  const side = n % ROUND.all === ROUND.chops[0] ? -1 : 1;
  footing(b.type!, held);
  A.x += side * .14; A.y += 1.06; A.z += .60;
  at.add(A.applyQuaternion(chest));
  way.set(side * .86, .2, -.48).applyQuaternion(chest);
}
/** Ticks in which he comes from where the battle has him to where he is drawn, and goes back. */
const TAKES = 9;
/** Puts him on the back as it is drawn. False when he is on none. */
export function mounts(idx: Index, id: string, tick: number, backs: Backs, at: T.Vector3, turn: T.Quaternion): boolean {
  const r = rideOf(idx, id, tick), back = r && backs.get(r.on); if (!r || !back) return false; const w = smooth(tick, r.from - .01, r.from + TAKES) * (1 - smooth(tick, r.to, r.to + TAKES)); if (w <= 0) return false;
  const feet = footing(r.on.split('-')[0], tensionAt(idx, r.on, tick));
  at.lerp(feet.applyQuaternion(back.turn).add(back.neck), w); turn.slerp(back.turn, w); return true;
}
/** The Dornak he is on the back of, and how much he goes where its platform goes as that is drawn. */
export function borne(idx: Index, id: string, tick: number): { on: string; w: number } | undefined {
  const r = rideOf(idx, id, tick); if (!r || !r.on.startsWith('dornak')) return; const w = smooth(tick, r.from - .01, r.from + TAKES) * (1 - smooth(tick, r.to, r.to + 2 * TAKES)); return w > 0 ? { on: r.on, w } : undefined;
}
/** Where the hooks are while he is up there: round both sides of the neck. */
export const HOOKS = [new T.Vector3(.42, 1.12, .52), new T.Vector3(-.42, 1.12, .52)] as const;
