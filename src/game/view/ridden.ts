// Whoever a knight rides down at the gallop, or a bolt from a ballista goes through. The battle throws the round body five metres on, standing up all the way, and tips it over once it is down again.
// Here the lance, or the bolt, folds him over it and takes him off his feet: he goes back with it head first, strikes the ground on his shoulders, and skids on his back or rolls over onto his face until he lies.
// Where he goes and comes to rest is the battle's. Everything comes from the recording and the tick, so a rewind shows the same.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, hash } from '../../sim/math.ts';
import { hulk } from '../../sim/roster.ts';
import { HZ, type BodyMeta } from '../../sim/tune.ts';
import { POSE, frameAt, indexOf, pose, type Recording } from '../recording.ts';
import { sole } from './contact.ts';
import { floorUnder } from './creatureLimbs.ts';
import { fateAt, masonry, type Fate } from './gore.ts';
import { HP, HW, HY, J, LA, LE, LH, LK, LX, LY, LZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';
import { joint } from './engines.ts';
import { mountOf } from './unhorsed.ts';

const seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Ticks from the blow until his shoulders strike the ground, and until he has rolled over and lies on his face. */
export const STRIKES = 27, OVER = 58;
/** Metres a second he has to be thrown at: anything slower only knocks him down. */
const FAST = 3, /** and how far from the middle of the horse he goes by */ CLEAR = .95;
/** How much of the way out he has come. */
export const outBy = (n: number) => clamp(n / 8, 0, 1) * (2 - clamp(n / 8, 0, 1));
type Kind = 'skid' | 'roll' | 'spun' | 'folded';
export interface Ridden { /** ticks since the blow */ n: number; down: number; /** the way he is thrown, and the way he faced */ way: number; face: number; /** the blow came from behind him */ fore: boolean; /** no two go alike: onto the shoulders and on over the ground on the back; the same and over onto the face; turned about in the air, down on a side and on over; or doubled over the point, down on the seat and then flat */ kind: Kind; /** he does not stay on his back, he rolls over */ rolls: boolean; /** in plate or behind a great shield: lower, and no bounce */ heavy: boolean; seed: number; /** the ground he stood on */ floor: number; /** what he held, flying out of his hand */ lets: Fate; /** how far he is thrown clear of the horse, over the ground */ x: number; z: number }
/** Whether the ground he stands on ends where he is thrown: then he falls as he always did. */
const ledge = (r: Recording, b: BodyMeta, down: number, x: number, z: number, dx: number, dz: number) => { const y = sole(P, b.dims), far = Math.hypot(dx, dz) || 1; return [.6, 1.2, 1.8, 2.4].some(on => Math.abs(floorUnder(r, down, x + dx / far * on, z + dz / far * on, y + .4) - y) > .45); };
const known = new WeakMap<Recording, Map<string, Ridden | null>>(), P = new Float32Array(POSE), U = new Vector3(), Q = new Quaternion();
/** How a knight on a horse or a ballista sent him flying, if that is how he died. */
export function riddenOf(r: Recording, b: BodyMeta): Ridden | undefined {
  const ix = indexOf(r), down = ix.down.get(b.id); if (down === undefined || b.slot < 0 || b.kind !== 'unit' || b.animal || hulk(b.type)) return;
  let all = known.get(r); if (!all) known.set(r, all = new Map()); const had = all.get(b.id); if (had === null || had?.down === down) return had ?? undefined;
  const w = ix.wounds.get(b.id)?.findLast(w => w.last), by = w && r.bodies[ix.slot.get(w.by) ?? -1]; if (!w || Math.abs(w.tick - down) > 3 || !by || by.type !== 'reliefCavalry' && by.type !== 'ballista' && by.kind !== 'bolt') return; const horsed = by.type === 'reliefCavalry';
  if (r.frames[r.frames.length - 1].tick < down + 6 || !pose(r, b.slot, down + 6, frameAt(r, down + 6), P)) return; const x = P[0], z = P[2];
  if (!pose(r, b.slot, down, frameAt(r, down), P)) return; const dx = x - P[0], dz = z - P[2], fate = fateAt(r, b.id, down);
  if (Math.hypot(dx, dz) * HZ / 6 < FAST || 1 - 2 * (P[3] ** 2 + P[5] ** 2) < .8 || fate?.half || !horsed && fate?.flat || !horsed && ledge(r, b, down, P[0], P[2], dx, dz)) { all.set(b.id, null); return; }
  const way = Math.atan2(dx, dz), face = Math.atan2(2 * (P[3] * P[5] + P[6] * P[4]), 1 - 2 * (P[3] * P[3] + P[4] * P[4])), key = b.slot * 131 + down, seed = hash(key, 91), fore = Math.cos(way - face) > .35, heavy = b.type === 'shield' || b.type === 'knight' || b.type === 'captain' || b.type === 'reliefCavalry', pick = hash(key, 92), kind: Kind = fore ? 'skid' : pick < (heavy ? .45 : .27) ? 'folded' : pick < (heavy ? .6 : .5) ? 'skid' : pick < .76 ? 'spun' : 'roll', k = { n: 0, down, way, face, fore, kind, rolls: kind === 'roll' || kind === 'spun', heavy, seed, floor: sole(P, b.dims), lets: { tick: down + 2 + Math.round(4 * hash(key, 93)), yaw: way - face + (seed < .5 ? -.45 : .45), at: [P[0], sole(P, b.dims), P[2], face] as [number, number, number, number], moats: r.scenario.moats?.length ? r.scenario.moats : undefined, flat: 0, broken: {}, cues: [] }, x: 0, z: 0 };
  // the horse goes on where the battle has him: he is thrown out past its shoulder, on the side he is on already
  const s = Math.sin(way), c = Math.cos(way), y = P[1], X = P[0], Z = P[2], horse = horsed ? mountOf(r, by) : -1; if (horse >= 0 && pose(r, horse, down + 6, frameAt(r, down + 6), P)) { const side = (x - P[0]) * c - (z - P[2]) * s, to = Math.sign(side) || 1; for (const out of [to, -to]) { const by = Math.max(0, CLEAR - out * side); if (by > 1.5 || [1.2, 2.6, 4].some(on => masonry(r, X + s * on + c * out * by, y, Z + c * on - s * out * by, down, true))) continue; k.x = c * out * by; k.z = -s * out * by; break; } }
  all.set(b.id, k); return k;
}
/** The tick of the battle whose place he is seen at: thrown he keeps up with it, and on the ground he loses his speed bit by bit where the battle's round body slides on and stops dead. */
export const lags = (n: number) => { const on = clamp((n - STRIKES) / 50, 0, 1); return n - 16 * on * on * (1 - seg(n, 90, 150)); };
/** How far over he is, in radians: his feet go first, and he strikes a little past level, on his shoulders. */
const FAR = { skid: 1.12, roll: 1.08, spun: 1, folded: .8 }, tips = (k: Ridden, n: number) => { const far = FAR[k.kind]; return Math.PI / 2 * (n < STRIKES ? far * Math.sin(Math.PI / 2 * clamp(n / (STRIKES - 2), 0, 1)) : 1 + (far - 1) * (1 - seg(n, STRIKES, STRIKES + 9))); };
/** How far he has rolled about his own length once he is down, and how far he slews round as he skids. */
const wheels = (k: Ridden, n: number) => k.kind === 'roll' ? Math.PI * seg(n, STRIKES + 1, OVER) : k.kind === 'spun' ? (.8 + 1.1 * k.seed) * seg(n, 3, STRIKES + 4) + (Math.PI - .8 - 1.1 * k.seed) * seg(n, STRIKES - 4, STRIKES + 24) : (k.seed - .5) * .9 * seg(n, 4, STRIKES) * (1 - seg(n, STRIKES, STRIKES + 14)), slews = (k: Ridden, n: number) => { const u = clamp((n - STRIKES) / 44, 0, 1); return (k.seed < .5 ? -1 : 1) * ((.35 + .6 * hash(Math.round(k.seed * 9973), 5)) * u * (2 - u) + (k.fore ? 0 : k.kind === 'spun' ? .5 : .25) * seg(n, 4, STRIKES)); };
/** How high his middle is over the ground: thrown, and down again as his shoulders strike. */
const flies = (k: Ridden, n: number, half: number) => { const low = .3, end = STRIKES / HZ, t = Math.min(n, STRIKES) / HZ; return half + (low - half + 4.9 * end * end) / end * t - 4.9 * t * t - (k.heavy ? .14 : k.kind === 'folded' ? .1 : 0) * Math.sin(Math.PI * t / end); };
/** The ground he comes down on. The battle's round body is still in the air by then, and he would land on nothing and sink after it. */
export function under(r: Recording, b: BodyMeta, k: Ridden, tick: number, floor: number) {
  const n = tick - k.down, t = k.down + lags(n), late = seg(n, 36, 60); if (late >= 1 || !pose(r, b.slot, t, frameAt(r, Math.floor(t)), P)) return floor;
  const y = floorUnder(r, tick, P[0] + k.x * outBy(n), P[2] + k.z * outBy(n), Math.max(k.floor, floor) + .1); return y > floor || y < k.floor - .5 ? floor : mix(y, floor, late);
}
/** Moves the soles `at` and the `turn` of the dead man: `half` is half of him. */
export function thrownOn(r: Recording, b: BodyMeta, k: Ridden, tick: number, at: Vector3, turn: Quaternion, half: number, floor: number) {
  const n = k.n = tick - k.down, t = k.down + lags(n), fi = Math.floor(t); if (!pose(r, b.slot, t, frameAt(r, fi), P)) return; const x = P[0], z = P[2];
  // he is turned square to the way he goes, his back or his chest first
  const to = k.fore ? k.way : k.way + Math.PI, face = k.face + turned(to - k.face) * seg(n, 0, 14) + (k.seed - .5) * .7 * seg(n, 3, STRIKES), over = tips(k, n), c = Math.cos(k.way), s = Math.sin(k.way);
  turn.setFromAxisAngle(U.set(0, 1, 0), face + (k.rolls ? k.seed < .5 ? -1 : 1 : 1) * wheels(k, n)).premultiply(Q.setFromAxisAngle(U.set(c, 0, -s), over)).premultiply(Q.setFromAxisAngle(U.set(0, 1, 0), slews(k, n)));
  U.set(0, 1, 0).applyQuaternion(turn); at.set(x + k.x * outBy(n), mix(Math.min(k.floor, floor), floor, seg(n, 0, STRIKES)) + flies(k, n, half), z + k.z * outBy(n)).addScaledVector(U, -half);
}
/** When he raises dust: ticks after the blow, how much, how fast it goes and how large it is. */
export const struckAt = (k: Ridden): (readonly [number, number, number, number])[] => k.rolls ? [[STRIKES, 14, 2.2, .36], [STRIKES + 14, 9, 1.4, .32], [OVER - 6, 6, .9, .28]] : [[STRIKES, 14, 2.2, .36], [STRIKES + 9, 6, 1, .3], [STRIKES + 18, 5, .8, .28], [STRIKES + 28, 4, .6, .26]];
const HOPS = { skid: .09, roll: .12, spun: .06, folded: .04 }, HIPS = new Matrix4(), LIMB = new Matrix4();
/** The ground carries him by whatever is lowest: a shoulder, his head, his back, a heel. Off it he is only kept out of it. `pelvis` is how high his hips are over his soles. */
export function lands(k: Ridden, root: Matrix4, P: ArrayLike<number>, pelvis: number, floor: number, K: number) {
  let low = Infinity; const touches = (m: Matrix4, x: number, y: number, z: number, thick: number) => { const e = m.elements; low = Math.min(low, e[1] * x + e[5] * y + e[9] * z + e[13] - thick * K); };
  joint(HIPS, root, 0, pelvis, 0, P[TP], P[TY], P[TR]); touches(HIPS, 0, 0, 0, .12); touches(HIPS, 0, .3, 0, .13); touches(HIPS, .16, .44, 0, .09); touches(HIPS, -.16, .44, 0, .09); joint(LIMB, HIPS, 0, .56, .01, P[HP], P[HW], 0); touches(LIMB, 0, .14, .01, .13);
  for (const s of [-1, 1]) { const r = s < 0; joint(LIMB, root, s * .105, pelvis + .01, 0, P[r ? RH : LH], 0, s * .05); joint(LIMB, LIMB, 0, -.41, 0, P[r ? RK : LK]); touches(LIMB, 0, 0, 0, .065); joint(LIMB, LIMB, 0, -.42, 0, P[r ? RA : LA]); touches(LIMB, 0, 0, -.05, .01); touches(LIMB, 0, 0, .15, .01); }
  const n = k.n - STRIKES, hops = (k.heavy ? .35 : 1) * (HOPS[k.kind] * Math.sin(Math.PI * clamp((n - 1) / 11, 0, 1)) + .025 * Math.sin(Math.PI * clamp((n - 13) / 8, 0, 1))), by = floor + hops - low;
  root.elements[13] += by * (by > 0 && n < 0 ? 1 : seg(n, -5, 1));
}

// The rows are ticks, then the back forwards, aside and round, the head forwards and round, and then the one arm: forwards, out, elbow, the other arm, the one leg: hip, knee, ankle, and the other.
type Row = readonly number[];
const FOLDS: Row[] = [[0, .1, 0, 0, .1, 0, -.4, .1, -.5, -.4, .1, -.5, -.1, .2, 0, -.1, .2, 0], [3, .95, .1, .3, .7, .15, -1.5, .2, -.2, -1.35, .35, -.4, -1, .5, .3, -1.25, .8, .3], [9, .45, .14, .5, .95, .3, -2, .7, -.3, -1.3, 1, -.7, -1.35, .3, .5, -.75, 1.15, .4]];
const SKIDS: Row[] = [...FOLDS, [18, -.2, .12, .2, -.5, .3, -1.2, 1.1, -1, -.5, 1.3, -.5, -.65, .9, .5, -1.05, .45, .4], [STRIKES, .02, .06, .05, -.3, .2, -.5, .9, -1.2, -.7, .8, -1, -.8, .5, .5, -.4, .9, .5],
  [STRIKES + 5, .2, .1, .15, .4, .1, -.6, 1, -1.1, -.5, 1.1, -.8, -.75, .95, .5, -.6, .7, .5], [STRIKES + 14, 0, .16, .3, -.2, .5, -.12, 1.7, -.7, -.2, 1.3, -.5, -.4, .9, .45, -.12, .3, .5], [STRIKES + 24, .04, .2, .38, .06, .7, -.05, 2.1, -.75, 0, .95, -.3, -.46, 1.1, .4, -.05, .2, .55], [STRIKES + 46, 0, .2, .4, -.08, .78, 0, 2.3, -.75, 0, .85, -.28, -.42, 1.05, .4, 0, .08, .55]];
const ROLLS: Row[] = [...FOLDS, [18, -.1, .1, .3, -.4, .3, -1.1, .8, -1.1, -.7, 1.4, -.4, -.8, 1.2, .5, -.5, .6, .4], [STRIKES, .1, .1, .1, -.2, .3, -.7, .5, -1.4, -.6, 1, -.9, -.9, 1.1, .5, -.45, .8, .4],
  [STRIKES + 6, .25, .15, .3, .4, .3, -.8, .4, -1.5, -.6, .9, -.9, -.8, 1.1, .5, -.4, .7, .4], [STRIKES + 17, .15, .2, .45, .15, .5, -.4, 1.1, -1.1, -.3, .6, -.8, -.5, .85, .5, -.1, .45, .5], [OVER - 3, -.05, .15, .3, -.2, .75, .1, 1.9, -.6, .15, .7, -.4, -.2, .55, .6, .06, .35, .6], [OVER + 5, .04, .12, .2, .05, .9, .05, 2.2, -.4, .1, .6, -.2, -.12, .3, .7, .04, .14, .75], [OVER + 26, 0, .12, .2, .02, 1, .05, 2.3, -.3, .08, .55, -.12, -.08, .22, .75, .03, .06, .8]];
/** Turned about in the air: one arm flung wide by it, the other wrapped round him, the legs apart. */
const SPINS: Row[] = [FOLDS[0], [3, .6, .3, .7, .4, .5, -1.1, .9, -.3, -1.2, .1, -.9, -.6, .6, .3, -.9, .5, .3], [10, .2, .35, .8, .3, .7, -.6, 1.6, -.3, -1, -.1, -1.4, -.2, .7, .5, -1, .9, .4], [19, 0, .25, .55, -.3, .6, -.3, 1.8, -.4, -.8, 0, -1.5, .15, .6, .6, -.85, 1.2, .5], [STRIKES, .1, .2, .3, -.2, .3, -.4, 1.2, -.8, -.7, .2, -1.4, -.15, 1, .6, -.95, 1.35, .5],
  [STRIKES + 6, .18, .25, .2, .45, .2, -.5, .8, -1, -.6, .3, -1.3, -.5, 1.15, .6, -.6, 1.1, .5], [STRIKES + 18, -.03, .15, .35, -.2, .6, -.1, 1.5, -.9, .1, .5, -1, -.1, .5, .6, -.1, .4, .6], [STRIKES + 30, .03, .1, .3, .04, .9, .05, 1.7, -1.1, .15, .3, -.6, -.06, .3, .7, .03, .12, .75], [STRIKES + 52, 0, .1, .3, 0, 1, .05, 1.75, -1.15, .12, .28, -.5, -.05, .2, .75, .03, .06, .8]];
/** Doubled over the point all the way: his seat comes down first, and then his back claps down after it. */
const DOUBLES: Row[] = [FOLDS[0], [3, 1.05, .05, .15, .5, .1, -1.6, .15, -.15, -1.5, .2, -.2, -1.1, .3, .3, -1, .4, .3], [11, .95, .08, .2, .75, .2, -1.7, .2, -.25, -1.4, .4, -.5, -1.15, .35, .5, -.85, .6, .4], [20, .65, .1, .15, .6, .2, -1.4, .35, -.5, -1.15, .6, -.7, -.85, .4, .5, -.6, .7, .5], [STRIKES, .32, .1, .1, .35, .1, -1, .6, -.6, -.8, .8, -.7, -.5, .5, .5, -.35, .6, .5],
  [STRIKES + 7, -.05, .08, .1, -.35, .1, -.7, 1.3, -.5, -.5, 1.5, -.5, -.5, .8, .5, -.25, .5, .5], [STRIKES + 15, .06, .1, .12, .15, -.3, -.1, 1.5, -.4, -.05, 1.8, -.6, -.3, .65, .5, -.05, .2, .5], [STRIKES + 27, 0, .1, .14, -.05, -.65, 0, 1.35, -.35, 0, 2, -.9, -.2, .5, .5, 0, .1, .55], [STRIKES + 48, 0, .1, .14, 0, -.75, 0, 1.3, -.35, 0, 2.05, -.95, -.18, .45, .5, 0, .06, .55]];
/** Struck from behind: chest out and head back, then down on his face with his arms before him. */
const FACES: Row[] = [[0, .1, 0, 0, .1, 0, -.4, .1, -.5, -.4, .1, -.5, -.1, .2, 0, -.1, .2, 0], [4, -.5, .08, .25, -.7, .1, .7, .6, -.9, .5, .7, -.7, .4, .5, .3, .2, .9, .3], [14, -.3, .1, .3, -.35, .1, -.6, 1, -.6, -1.1, .9, -.4, .35, .9, .5, .1, .5, .4], [STRIKES, -.1, .06, .2, -.4, .3, -1.7, .8, -.7, -1.9, .7, -.5, .15, .9, .6, .1, .5, .6], [STRIKES + 7, .08, .06, .2, .1, .6, -.6, 1.6, -.7, -.7, 1.4, -.6, 0, .8, .6, 0, .3, .7], [STRIKES + 40, 0, .1, .2, -.05, .95, 0, 2.2, -.7, .05, .55, -.25, -.05, .35, .7, .02, .05, .8]];
const OF = { skid: SKIDS, roll: ROLLS, spun: SPINS, folded: DOUBLES };
/** The row at a tick, on a smooth curve through all of them. */
function at(rows: Row[], n: number, i: number) {
  let j = 0; while (j < rows.length - 2 && rows[j + 1][0] <= n) j++; const a = rows[j], b = rows[j + 1], d = b[0] - a[0], u = clamp((n - a[0]) / d, 0, 1), before = rows[j - 1], after = rows[j + 2];
  const m = before ? (b[i] - before[i]) / (b[0] - before[0]) * d : 0, o = after ? (after[i] - a[i]) / (after[0] - a[0]) * d : 0; return a[i] + u * (m + u * (3 * (b[i] - a[i]) - 2 * m - o + u * (2 * (a[i] - b[i]) + m + o)));
}
/** What his back and his limbs do, all the way until he lies still. */
export function hurled(k: Ridden) {
  const n = k.n, rows = k.fore ? FACES : OF[k.kind], right = hash(Math.round(k.seed * 9973), 3) < .5, q = right ? 1 : -1, own = (i: number) => .85 + .3 * hash(Math.round(k.seed * 9973), 10 + i), on = seg(n, -2, 2), set = (i: number, v: number) => { J[i] = mix(J[i], v, on); };
  set(HY, 0); set(TP, at(rows, n, 1)); set(TR, q * at(rows, n, 2)); set(TY, q * at(rows, n, 3)); set(HP, at(rows, n, 4)); set(HW, q * at(rows, n, 5));
  const arm = (x: number, z: number, e: number, y: number, i: number, out: number) => { set(x, at(rows, n, i)); set(z, out * at(rows, n, i + 1) * own(i)); set(e, at(rows, n, i + 2) * own(i + 1)); set(y, 0); }, leg = (h: number, kn: number, a: number, i: number) => { set(h, at(rows, n, i)); set(kn, Math.max(0, at(rows, n, i + 1) * own(i))); set(a, at(rows, n, i + 2)); };
  if (right) { arm(RX, RZ, RE, RY, 6, -1); arm(LX, LZ, LE, LY, 9, 1); leg(RH, RK, RA, 12); leg(LH, LK, LA, 15); } else { arm(LX, LZ, LE, LY, 6, 1); arm(RX, RZ, RE, RY, 9, -1); leg(LH, LK, LA, 12); leg(RH, RK, RA, 15); }
}
