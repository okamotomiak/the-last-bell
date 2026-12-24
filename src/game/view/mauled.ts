// Somebody a zombie bear strikes dead goes back with the paw: head and chest first, the boots off the ground after them, and flat on his back.
// Where he comes to rest is the battle's. Everything comes from the recording and the tick.
import * as THREE from 'three';
import type { Exchange } from '../../sim/tune.ts';
import { clamp } from '../../sim/math.ts';
import type { Wound } from '../../sim/wounds.ts';
import type { Duel } from './duels.ts';
import { frameAt, pose, POSE, since, terrainAt, type Index, type Recording } from '../recording.ts';
import { BY, BZ, GO, GP, GW, GX, GY, GZ, HP, HW, HY, J, LA, LE, LH, LK, LX, LZ, OZ, RA, RE, RH, RK, RX, RZ, TP, TR, TY } from './people.ts';

const seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
/** Ticks from the blow until his back strikes the ground, and how high his middle is then. */
export const FLIES = 26; const LIES = .2;
const A = new Float32Array(POSE), UP = new THREE.Vector3(), OVER = new THREE.Quaternion();
interface Way { x: number; z: number; read: number }
const ways = new WeakMap<Recording, Map<string, Way | null>>();
/** Which way he goes: the way the battle tips him, if that is more or less where the paw sent him. One that it tips towards the bear just goes down. */
function sent(r: Recording, w: Wound, slot: number): Way | null {
  let by = ways.get(r); if (!by) ways.set(r, by = new Map()); const key = `${w.id} ${w.tick}`, had = by.get(key); if (had === null || had && had.read > w.tick + 90 || had && had.read === r.frames.length) return had;
  let out: Way | null = null; const at = w.tick - 1;
  if (pose(r, slot, at, frameAt(r, at), A)) {
    const face = 2 * Math.atan2(A[4], A[6]) + w.yaw; out = { x: Math.sin(face), z: Math.cos(face), read: r.frames.length };
    for (let i = frameAt(r, w.tick); i < r.frames.length; i++) {
      const t = r.frames[i].tick; if (t > w.tick + 90) { out!.read = Infinity; break; } if (!pose(r, slot, t, i, A)) break;
      const x = 2 * (A[3] * A[4] - A[6] * A[5]), z = 2 * (A[4] * A[5] + A[6] * A[3]), flat = Math.hypot(x, z); if (flat < .5) continue;
      out = (x * out!.x + z * out!.z) / flat > .3 ? { x: x / flat, z: z / flat, read: Infinity } : null; break;
    }
  }
  by.set(key, out); return out;
}
/** Lays the body over: `at` is under his boots, `half` is half of him. Returns the ticks since the blow, or nothing if he does not go that way. */
export function struckBack(r: Recording, w: Wound | undefined, slot: number, tick: number, at: THREE.Vector3, turned: THREE.Quaternion, half: number, floor: number) {
  if (!w || w.how !== 'cut' || !w.by.startsWith('zombear') || Math.cos(w.yaw) > .2 || tick < w.tick || at.y > floor + .6) return;
  const go = sent(r, w, slot); if (!go) return; const t = tick - w.tick, s = t / 60, end = FLIES / 60;
  UP.set(0, 1, 0).applyQuaternion(turned); const is = Math.acos(clamp(UP.y, -1, 1)), by = Math.max(is, 1.5 * Math.min(1, t / FLIES) ** 1.1), over = by - is;
  at.addScaledVector(UP, half); if (over > 0) turned.premultiply(OVER.setFromAxisAngle(UP.set(go.z, 0, -go.x), over));
  // he leaves the ground at the speed that brings him down on his back in that time, and is ahead of the battle's body until that lies as well
  const v = (LIES - half + 4.9 * end * end) / end, up = t < FLIES ? half + v * s - 4.9 * s * s : LIES + .05 * Math.sin(Math.PI * clamp((t - FLIES) / 9, 0, 1)), ahead = .55 * half * (Math.sin(Math.min(by, 1.5)) - Math.sin(Math.min(is, 1.5)));
  if (over > 0) at.y = floor + Math.max(up, LIES); at.x += go.x * ahead; at.z += go.z * ahead;
  UP.set(0, 1, 0).applyQuaternion(turned); at.addScaledVector(UP, -half); return t;
}
/** What his limbs do meanwhile, over how he lies in the end: the chest is driven in and thrown back, the head snaps after it, arms and legs trail behind and are flung out as he strikes the ground. */
export function flies(t: number, seed: number) {
  const k = seg(t, 0, 4) * (1 - seg(t, FLIES - 2, FLIES + 20)), snap = seg(t, 2, 12), hit = seg(t, FLIES - 3, FLIES + 5), way = seed < .5 ? -1 : 1, set = (i: number, v: number) => { J[i] += (v - J[i]) * k; };
  set(HY, 0); set(TP, .28 * (1 - snap) - .38 * snap + .3 * hit); set(TR, .16 * way); set(TY, .3 * way * snap); set(HP, .55 * (1 - snap) - .5 * snap + .5 * hit); set(HW, .3 * way);
  set(RX, -1.15 - .5 * snap * (way > 0 ? 1 : .5) + .5 * hit); set(LX, -1.15 - .5 * snap * (way > 0 ? .5 : 1) + .5 * hit); set(RZ, -.35 - .75 * hit); set(LZ, .35 + .75 * hit); set(RE, -.35); set(LE, -.5);
  // one leg is higher than the other all the way down
  set(RH, (way > 0 ? -.85 : -.4) * snap); set(LH, (way > 0 ? -.4 : -.85) * snap); set(RK, .25 + (way > 0 ? .55 : .2) * snap); set(LK, .25 + (way > 0 ? .2 : .55) * snap); set(RA, .45 * snap); set(LA, .45 * snap);
}
/** How far a paw he stands up to drives him back, how many ticks he takes to be on his mark again, and how long ago and how far this time. */
const SHOVE = .56, BACK = 62, struck = new WeakMap<Duel, readonly [number, number]>(), backs = new WeakMap<Exchange, readonly [number, number, number]>();
/** Which way that blow drives him, away from the bear as both stood when it struck, and how far he can go without a wall in his back: a hand's breadth at least. Read from the recording once for each blow. The way he faces will not do: it goes over to the next enemy in a tick, and he would be thrown across with it. */
function goesBack(r: Recording, e: Exchange) {
  let way = backs.get(e); if (way) return way; const fi = frameAt(r, e.tick), dims = r.bodies[e.to].dims; pose(r, e.from, e.tick, fi, A); const bx = A[0], bz = A[2]; pose(r, e.to, e.tick, fi, A);
  const l = Math.hypot(A[0] - bx, A[2] - bz) || 1, dx = (A[0] - bx) / l, dz = (A[2] - bz) / l, x = A[0] + dx * (SHOVE + .3), z = A[2] + dz * (SHOVE + .3), y = A[1] - dims[0] - dims[1] + .8; let far = SHOVE;
  if (terrainAt(r, e.tick).some(b => Math.abs(x - b.c[0]) < b.h[0] && Math.abs(y - b.c[1]) < b.h[1] && Math.abs(z - b.c[2]) < b.h[2])) far = .1;
  else for (const b of r.bodies) if (b && b.kind !== 'unit' && b.kind !== 'bolt' && e.tick >= b.born && e.tick < b.died && pose(r, b.slot, e.tick, fi, A) && Math.hypot(x - A[0], z - A[2]) < b.dims[0] + b.dims[1] + b.dims[2]) {
    UP.set(x - A[0], y - A[1], z - A[2]).applyQuaternion(OVER.set(A[3], A[4], A[5], A[6]).invert()); const [w, h, d] = b.dims, round = b.kind === 'log' || b.kind === 'boulder';
    if (Math.abs(UP.x) < (round ? w : w / 2) && Math.abs(UP.y) < Math.max(h / 2, round ? w : 0) && Math.abs(UP.z) < (round ? w : d / 2)) { far = .1; break; }
  }
  backs.set(e, way = [dx, dz, far]); return way;
}
/** Where his middle is on the way back and up to his mark again, 0 to 1. */
const goes = (t: number) => Math.sin(Math.PI / 2 * clamp(t / 17, 0, 1)) - seg(t, 28, BACK - 10);
/** He is driven back two stumbling steps by a paw that does not kill him, and is back on his mark before the next one comes. Only on the ground: up on a wall there may be nothing behind him. */
export function driven(r: Recording, ix: Index, d: Duel, slot: number, tick: number, feet: THREE.Vector3) {
  const all = ix.exchanges; let age = -1, by = 0, most = 0, x = 0, z = 0;
  if (feet.y < .3) for (let i = since(all, tick - BACK); i < all.length && all[i].tick <= tick; i++) { const e = all[i]; if (e.to === slot && e.result !== 'windup' && e.result !== 'evade' && r.bodies[e.from]?.type === 'zombear') { const [dx, dz, far] = goesBack(r, e), k = far * goes(tick - e.tick); age = tick - e.tick; most = far; by = Math.max(by, k); x += dx * k; z += dz * k; } }
  struck.set(d, [age, most]); if (age < 0) return;
  const k = Math.min(1, by / (Math.hypot(x, z) || 1)); feet.x += x * k; feet.z += z * k; // two bears at him at once do not drive him twice as far
}
/** While his boots are finding the ground the drawing has to keep up with them, or they would glide. */
export function stumbles(d: Duel) { const t = struck.get(d)?.[0] ?? -1; return t < 0 ? 0 : 1 - seg(t, BACK - 8, BACK); }
const THIGH = .41, SHIN = .42;
/** Puts a boot that far ahead of the hip and that far under it, `w` of the way from where the pose has it, its sole flat on the ground. */
function boot(hip: number, knee: number, ankle: number, ahead: number, under: number, w: number, droop: number) {
  const h = J[hip], k = h + J[knee], mix = THREE.MathUtils.lerp, z = mix(-THIGH * Math.sin(h) - SHIN * Math.sin(k), ahead, w), y = mix(THIGH * Math.cos(h) + SHIN * Math.cos(k), under, w), l = clamp(Math.hypot(z, y), .3, THIGH + SHIN - .004);
  const bend = Math.PI - Math.acos(clamp((THIGH ** 2 + SHIN ** 2 - l * l) / (2 * THIGH * SHIN), -1, 1)), flat = (k + J[ankle]) * (1 - w) + droop * w; J[knee] = bend; J[hip] = -Math.atan2(z, y) - Math.atan2(SHIN * Math.sin(bend), THIGH + SHIN * Math.cos(bend)); J[ankle] = flat - J[hip] - bend;
}
/** What his legs and trunk do about it: the rear boot goes back under him, the front one after it and the rear one once more, and he sinks over his knees with the chest curled down behind the shield. Then he steps up to his mark again, rear boot first: it is as far behind him as the leg is long, and would be dragged along the ground if it waited for the other. Each boot stands still until it is lifted. */
function steps(d: Duel) {
  const [t, far] = struck.get(d) ?? [-1, 0]; if (t < 0) return; const body = goes(t), lifts = (a: number, b: number) => Math.sin(Math.PI * clamp((t - a) / (b - a), 0, 1)), curl = seg(t, 2, 10) * (1 - seg(t, 38, BACK)), jolt = seg(t, 0, 3) * (1 - seg(t, 3, 12)), low = far / SHOVE;
  const w = seg(t, 0, 5) * (1 - seg(t, BACK - 12, BACK)), front = seg(t, 5, 13) - seg(t, 42, 53), rear = .85 * seg(t, 0, 7) + .3 * seg(t, 14, 22) - .95 * seg(t, 33, 43), hip = .75 - (.12 * curl + .05 * lifts(4, 18)) * low, up = lifts(5, 13) + lifts(42, 53), after = lifts(0, 7) + .8 * lifts(14, 22) + lifts(33, 43);
  J[OZ] *= 1 - w; boot(LH, LK, LA, .2 + far * (body - front), hip - .13 * up, w, .4 * up); boot(RH, RK, RA, -.3 + far * (body - rear), hip - .11 * after, w, .4 * after);
  // the blow only snaps his chest and head back for a moment, he does not lie down on the air behind him
  J[TP] += Math.max(0, -.12 - J[TP]) * low * (1 - seg(t, 40, BACK)); const to = (i: number, v: number) => { J[i] += (v - J[i]) * curl * low; }; to(TP, .74); to(TR, .1); to(HP, -.3); J[TP] -= .2 * jolt; J[HP] -= .25 * jolt; to(BY, J[BY] - .12); to(BZ, J[BZ] + .16);
}
/** A bear is inside the reach of a spear before it strikes, and the shaft would stand in its chest. He holds it upright beside him, clear of it, and brings it down only to thrust: `p` is how far his own blow is, less than none without one. */
export function spareSpear(d: Duel, p: number) {
  steps(d);
  const k = d.ready * (1 - seg(d.gap, 2.5, 3.2)) * (p < 0 ? 1 : 1 - seg(p, .12, .42) * (1 - seg(p, .66, .95))), set = (i: number, v: number) => { J[i] += (v - J[i]) * k; };
  set(GP, -1.3); set(GW, -.5); set(GX, J[GX] - .12); set(GY, J[GY] - .06); set(GZ, J[GZ] - .06); flung(struck.get(d)?.[0] ?? -1);
}
/** The paw throws his spear arm back and out, and he has it in against his side again as he catches himself. The shaft tips over behind him and swings past upright once. */
function flung(t: number) {
  if (t < 0) return; const back = seg(t, 0, 5) * (1 - seg(t, 5, 13)), fro = Math.sin(Math.PI * seg(t, 14, 40)), close = seg(t, 5, 13) * (1 - seg(t, 40, BACK));
  J[GP] -= .75 * back - .24 * fro; J[GW] -= .3 * back; J[GX] -= .12 * back - .05 * close; J[GY] += .08 * back - .12 * close; J[GZ] -= .16 * back - .16 * close;
}
/** How far ahead of whoever faces it a zombie bear has its neck, how high the top of that is, and how deep a blade goes in. */
const NECK = 1.2, NAPE = 1.24, BITE = .16;
/** A cut meant for a man passes over a bear on all fours. This one goes up over the shoulder and comes down on its neck at 55%, stays in as the neck sinks and is pulled free towards him. k: how big he is drawn. */
export function hews(d: Duel, p: number, k: number) {
  if (p < 0 || d.gap > 2.1) return; const back = seg(p, .06, .34), u = Math.min(1, Math.max(0, (p - .34) / .21)), go = u * u, into = seg(p, .55, .68), free = seg(p, .72, .84), rest = 1 - seg(p, .86, 1), up = back * (1 - go) * d.ready, down = go * (1 - free) * d.ready;
  const to = (i: number, v: number, w: number) => { J[i] += (v - J[i]) * w; };
  to(GX, -.16, up); to(GY, 1.62, up); to(GZ, .1, up); to(GP, -2.1, up); to(GW, -.1, up); to(GO, 0, up);
  const high = 1.2 - .12 * into, ahead = .42, tall = NAPE / k - BITE - .22 * into; to(TP, .36 + .1 * into, down); to(TY, 0, down * .7);
  to(GX, -.06, down); to(GY, high, down); to(GZ, ahead, down); to(GP, Math.atan2(high - tall, NECK / k - ahead - J[OZ]), down); to(GW, .05, down); to(GO, 0, down);
  const pull = free * rest * d.ready; to(GZ, .16, pull); to(GY, 1.16, pull); to(GP, -.35, pull); to(GW, .1, pull); to(GX, -.14, pull);
}
