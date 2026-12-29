// A rider who is killed in the saddle, and the horse he leaves. The battle lets his capsule go from the middle of the horse: it tips over a flank, often right round on to its head.
// He is thrown over that flank, clear of the horse, lands on his shoulder and slides to where the battle has him. All of it is read off the recording, so a jump shows the same.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { MOUNTS, rides, type Rider } from '../../sim/saddle.ts';
import { HZ, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, indexOf, pose, POSE, type Recording } from '../recording.ts';
import { HP, HW, J, LE, LH, LK, LX, LY, LZ, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The mount of a rider is the first of its kind enlisted after him. */
export function mountOf(r: Recording, b: BodyMeta) { if (!rides(b.type ?? '')) return -1; const kind = MOUNTS[b.type as Rider]; for (let i = b.slot + 1; i < Math.min(r.bodies.length, b.slot + 12); i++) if (r.bodies[i]?.type === kind) return i; return -1; }
export function riderOf(r: Recording, slot: number) { for (let i = slot - 1; i > Math.max(-1, slot - 12); i--) { const b = r.bodies[i]; if (b && b.slot >= 0 && rides(b.type ?? '') && mountOf(r, b) === slot) return b; } }

/** Ticks from the blow until he strikes the ground. */
export const DOWN = 38;
interface Fall { /** the slot of the horse */ horse: number; /** which way he goes over, on the ground, and whether that is his left */ x: number; z: number; left: boolean; /** how high his middle is in the saddle, and where he lies in the end */ seat: number; rest: number; /** the ground there */ deep: number; done: boolean }
const falls = new WeakMap<Recording, Map<number, Fall | null>>(), A = new Float32Array(POSE), B = new Float32Array(POSE), U = new Vector3(), W = new Vector3(), D = new Vector3(), q = new Quaternion();
const heading = (a: ArrayLike<number>) => Math.atan2(2 * (a[3] * a[5] + a[4] * a[6]), 1 - 2 * (a[3] * a[3] + a[4] * a[4]));
/** How he comes off, if he was in the saddle at all. */
export function fallOf(r: Recording, b: BodyMeta, onset: number): Fall | null {
  let all = falls.get(r); if (!all) falls.set(r, all = new Map()); const known = all.get(b.slot); if (known === null || known?.done) return known;
  const horse = mountOf(r, b), last = r.frames[r.frames.length - 1].tick, at = (slot: number, t: number, out: Float32Array) => pose(r, slot, t, frameAt(r, t), out);
  if (horse < 0 || b.type === 'griffinKnight' || !at(b.slot, onset - 3, A) || !at(horse, onset - 3, B) || Math.hypot(A[0] - B[0], A[2] - B[2]) > .7) { all.set(b.slot, null); return null; }
  const seat = A[1], yaw = heading(B), deep = B[1] - r.bodies[horse]!.dims[0] - r.bodies[horse]!.dims[1]; D.set(0, 0, 0);
  for (let t = onset; t <= Math.min(last, onset + 30); t += 2) if (at(b.slot, t, A)) { W.set(0, 1, 0).applyQuaternion(q.fromArray(A, 3)).setY(0); D.copy(W); if (W.length() > .6) break; }
  // over a flank and never over the ears: that far to the side at least
  const side = D.x * Math.cos(yaw) - D.z * Math.sin(yaw), fore = clamp(D.x * Math.sin(yaw) + D.z * Math.cos(yaw), -.5 * Math.abs(side), .5 * Math.abs(side)), left = side > 0 || side === 0 && b.slot % 2 === 1, s = side || (left ? 1 : -1), l = Math.hypot(s, fore);
  const end = onset + 110, done = last >= end, rest = done && at(b.slot, end, A) ? A[1] : deep + b.dims[0], fall = { horse, x: (s * Math.cos(yaw) + fore * Math.sin(yaw)) / l, z: (-s * Math.sin(yaw) + fore * Math.cos(yaw)) / l, left, seat, rest, deep, done };
  if (last >= onset + 30) all.set(b.slot, fall); return fall;
}
/** What the pose needs of it: seconds since the blow, which side, where the ground is, and where the bow goes that he lets go of. */
export const tumble = { t: -1, left: false, /** how far he lies on a side, not on his back or his face, 0..1 */ side: 0, floor: 0, bow: new Vector3(), way: 0, /** how far through its fall the bow is, 1 as it strikes, and on from there */ fell: 0 };
/** Moves the soles `at` and the `turn` of a dead rider from the tumbling capsule to a man thrown over the flank. True while there is such a fall. */
const OPENS = 7, /** how high the ground throws him up again */ HOP = .11, HAND = new Vector3(), SIZE = new Vector3(), LIES = new Quaternion(), HELD = new Quaternion(), X = new Vector3(), Y = new Vector3(), Z = new Vector3(), M = new Matrix4();
/** Where the bow is, thrown a little ahead and to his left out of the opening hand. */
function flies(r: Recording, f: Fall, onset: number, tick: number) {
  if (!pose(r, f.horse, onset, frameAt(r, onset), B)) return; const yaw = heading(B), c = Math.cos(yaw), s = Math.sin(yaw), x = B[0], z = B[2], t = Math.max(0, tick - onset - OPENS) / HZ, y = f.seat + .3, land = Math.sqrt(2 * (y - f.deep) / 9.8), u = Math.min(t, land) + .08 * (1 - Math.exp(-8 * Math.max(0, t - land))), hop = Math.max(0, t - land) / .2, up = hop < 1 ? .5 * hop * (1 - hop) : hop < 1.6 ? .3 * (hop - 1) * (1.6 - hop) : 0;
  pose(r, f.horse, onset - 6, frameAt(r, onset - 6), B); const vx = (x - B[0]) * HZ / 6 * .8, vz = (z - B[2]) * HZ / 6 * .8, side = .4 + .35 * u, fore = .6 + 1.2 * u; tumble.fell = t / land; tumble.way = yaw + .8 + 1.1 * Math.exp(-5 * Math.max(0, t - land));
  tumble.bow.set(x + side * c + fore * s + vx * u, Math.max(f.deep + .035, y - 4.9 * Math.min(t, land) ** 2) + up, z - side * s + fore * c + vz * u);
}
/** The hand opens at the blow: the bow falls by itself and stays lying where it fell. m: the bow in his hand. */
export function lets(m: Matrix4) {
  const n = tumble.t * HZ - OPENS; if (tumble.t < 0 || n <= 0) return; m.decompose(HAND, HELD, SIZE); Y.set(Math.sin(tumble.way), 0, Math.cos(tumble.way)); X.set(0, 1, 0); LIES.setFromRotationMatrix(M.makeBasis(X, Y, Z.crossVectors(X, Y)));
  // end over end once round in the air; it comes down on one tip, the other claps after it, and it skids round and lies
  const on = tumble.fell, past = Math.max(0, on - 1), over = on < 1 ? Math.PI * 2 * Math.max(0, 1 - on / .86) * -1 + .22 * seg(on, .86, 1) : .22 * Math.exp(-7 * past) * Math.cos(past * 14);
  m.compose(HAND.lerp(tumble.bow, seg(n, 0, 9)), HELD.slerp(LIES, seg(n, 0, 16)).premultiply(q.setFromAxisAngle(Z, over * seg(n, 0, 8))), SIZE);
}
const aside = (turn: Quaternion) => { tumble.side = 1 - seg(Math.abs(Z.set(0, 0, 1).applyQuaternion(turn).y), .45, .9); };
export function unhorsed(r: Recording, b: BodyMeta, onset: number, tick: number, a: ArrayLike<number>, at: Vector3, turn: Quaternion, half: number) {
  tumble.t = -1; const f = fallOf(r, b, onset); if (!f) return false; const n = tick - onset, late = seg(n, 60, 100); tumble.t = n / HZ; tumble.left = f.left; flies(r, f, onset, tick); if (late >= 1) { aside(turn); return true; }
  // the blow rocks him back, he sinks over the flank and slides out of the saddle, and shoulder and hip strike together
  const tilt = .5 * seg(n, 0, 16) + 1.02 * seg(n, 12, DOWN); U.set(0, 1, 0).applyQuaternion(turn); W.copy(U).setY(0); const flat = W.length(); D.set(f.x, 0, f.z); if (flat > .01) D.lerp(W.divideScalar(flat), seg(n, 34, 66) * seg(flat, .3, .8)); D.setY(0).normalize();
  W.copy(D).multiplyScalar(Math.sin(tilt)).setY(Math.cos(tilt)).lerp(U, late).normalize(); turn.premultiply(q.setFromUnitVectors(U, W));
  // he comes down on the back of that shoulder and rolls over it
  turn.premultiply(q.setFromAxisAngle(W, (f.left ? -.85 : .85) * seg(n, 6, 30) * (1 - seg(n, DOWN, DOWN + 24))));
  let x = a[0], z = a[2]; const drop = Math.max(0, n - 9) / HZ, up = clamp((n - 9 - Math.sqrt(Math.max(0, f.seat - f.rest) / 4.9) * HZ) / 14, 0, 1), y = mix(Math.max(f.rest, f.seat - 4.9 * drop * drop), a[1], late) + HOP * 4 * up * (1 - up);
  tumble.floor = f.deep; const held = Math.min(tick, onset + DOWN); // once he is on the ground the horse may walk off over him, and he stays where he fell
  if (pose(r, f.horse, held, frameAt(r, held), B) && pose(r, b.slot, held, frameAt(r, held), A)) { // down the side of the horse, as long as he is beside it
    const yaw = heading(B), c = Math.cos(yaw), s = Math.sin(yaw), dx = A[0] - B[0], dz = A[2] - B[2], way = f.left ? 1 : -1, over = way * (dx * c - dz * s), along = Math.abs(dx * s + dz * c);
    const by = (.95 * seg(n, 4, 30) - over) * (1 - seg(along, .9, 1.7)) * (1 - seg(n, 55, 100)); x += way * c * by; z -= way * s * by;
  }
  aside(turn); at.set(x, y, z).addScaledVector(W, -half); return true;
}
/** When the bow he lets go of strikes the ground: ticks after the blow. */
export const bowDown = (f: Fall) => OPENS + Math.round(Math.sqrt(2 * (f.seat + .3 - f.deep) / 9.8) * HZ);
/** The shock is in his chest and his head at once. */
export const struckDown = () => tumble.t >= 0 && tumble.t < .2;
/** The pose on the way down: the blow throws chest and head back, then nothing holds him: the back folds, the knees give, the head hangs over the flank. The ground opens him out again a little, and so he stays lying,
 *  one leg drawn up and the other behind it. Returns how far the legs are apart. */
export function flung(by: number) {
  if (tumble.t < 0 || by <= 0) return 0; const n = tumble.t * HZ, left = tumble.left, s = left ? 1 : -1, lies = seg(n, DOWN + 6, DOWN + 34), k = by * seg(n, -2, 3) * mix(1, tumble.side, lies); if (k <= 0) return 0;
  const jolt = seg(n, -2, 3) * (1 - seg(n, 7, 20)), fold = seg(n, 7, 24), hit = seg(n, DOWN - 2, DOWN + 5), limp = fold * (1 - .9 * hit + .55 * lies), rock = Math.exp(-Math.max(0, n - DOWN) / 7) * hit, set = (i: number, v: number) => { J[i] = mix(J[i], v, k); };
  J[0] = mix(J[0], 0, k); set(TP, -.5 * jolt + .78 * limp - .12 * rock); set(TR, -s * (.4 * fold * (1 - hit))); set(TY, s * (.3 * jolt - .22 * hit)); set(HP, -.75 * jolt + .75 * limp - .35 * rock); set(HW, -s * .3 * fold);
  // the arms fly up with the blow and then only trail after him, the near one under him as he strikes
  const flail = seg(n, -2, 9) * (1 - seg(n, 9, 24)), arm = (near: boolean) => { const l = near === left, o = l ? 1 : -1; set(l ? LX : RX, -.7 * flail - (near ? 1.1 : .55) * fold - (near ? .3 : .25) * hit); set(l ? LZ : RZ, o * (.25 + .3 * flail + (near ? .3 : -.05) * fold)); set(l ? LE : RE, -.3 - (near ? .75 : .35) * fold - (near ? 0 : .35) * hit); set(l ? LY : RY, 0); };
  arm(true); arm(false);
  // out of the stirrups the knees fold; the upper leg comes over the saddle last, drops, and stays drawn up
  const leg = (near: boolean) => { const l = near === left; set(l ? LH : RH, mix(-1.02, near ? -.55 : -.95, fold) + (near ? .4 : .12) * hit - (near ? 0 : .35) * lies); set(l ? LK : RK, mix(1.12, near ? 1.05 : 1.5, fold) - (near ? .5 : .35) * hit + .2 * rock + (near ? .15 : .4) * lies); };
  leg(true); leg(false); return k * mix(.44, .12, fold);
}
/** Seconds since this horse lost its rider, or less than none, and to which side he went. */
export const bereft = { t: -1, left: false };
export function loses(r: Recording, slot: number, tick: number) {
  bereft.t = -1; const b = riderOf(r, slot), onset = b && indexOf(r).down.get(b.id); if (!b || onset === undefined || onset > tick || tick - onset > 260) return; const f = fallOf(r, b, onset); if (f) { bereft.t = (tick - onset) / HZ; bereft.left = f.left; }
}
/** The dust where a rider strikes the ground, seconds since then. */
export function strikes(r: Recording, tick: number, dust: (at: readonly number[], secs: number, key: number) => void) {
  for (const b of r.bodies) { if (!b || !rides(b.type ?? '')) continue; const onset = indexOf(r).down.get(b.id), n = onset === undefined ? -1 : tick - onset - DOWN; if (n < 0 || n > 120) continue; const f = fallOf(r, b, onset!); if (f && pose(r, b.slot, onset! + DOWN, frameAt(r, onset! + DOWN), A)) dust([A[0] + .2 * f.x, f.deep + .02, A[2] + .2 * f.z], n / HZ, onset! + b.slot); }
}
