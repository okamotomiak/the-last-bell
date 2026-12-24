// Somebody a zombie bear strikes dead goes back with the paw: head and chest first, the boots off the ground after them, and flat on his back.
// Where he comes to rest is the battle's. Everything comes from the recording and the tick.
import * as THREE from 'three';
import { clamp } from '../../sim/math.ts';
import type { Wound } from '../../sim/wounds.ts';
import type { Duel } from './duels.ts';
import { frameAt, pose, POSE, since, type Index, type Recording } from '../recording.ts';
import { GO, GP, GW, GX, GY, GZ, HP, HW, HY, J, LA, LE, LH, LK, LX, LZ, OZ, RA, RE, RH, RK, RX, RZ, TP, TR, TY } from './people.ts';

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
/** How far a paw he stands up to shoves him, and how long ago it struck. */
const SHOVE = .27, struck = new WeakMap<Duel, number>();
/** He is driven back half a step by a paw that does not kill him, and is back on his guard before the next one comes. Only on the ground: up on a wall there may be nothing behind him.
 *  ponytail: a wall right behind him is not looked for, he leans a hand's breadth into it at most for half a second. */
export function driven(r: Recording, ix: Index, d: Duel, slot: number, tick: number, feet: THREE.Vector3) {
  const all = ix.exchanges; let age = -1, by = 0;
  if (feet.y < .3) for (let i = since(all, tick - 44); i < all.length && all[i].tick <= tick; i++) { const e = all[i]; if (e.to === slot && e.result !== 'windup' && e.result !== 'evade' && r.bodies[e.from]?.type === 'zombear') { age = tick - e.tick; by = Math.max(by, SHOVE * seg(age, 0, 6) * (1 - seg(age, 24, 43))); } } // two bears at him at once do not snatch him to and fro
  struck.set(d, age); if (age < 0) return;
  feet.x -= Math.sin(d.facing) * by; feet.z -= Math.cos(d.facing) * by;
}
/** What his legs do about it: his knees give as his rear boot goes back under him and the front boot drags after it. Later he steps up again, front boot first, and each boot stands still until it is lifted. The rear leg carries him, so a bend in it alone would push the front boot into the ground. */
function steps(d: Duel) {
  const t = struck.get(d) ?? -1; if (t < 0) return; const lifts = (a: number, b: number) => Math.sin(Math.PI * seg(t, a, b)), body = seg(t, 0, 6) - seg(t, 24, 43), give = lifts(0, 8) + .3 * lifts(24, 43);
  const front = SHOVE * (body - seg(t, 5, 14) + seg(t, 21, 31)) / .75, rear = SHOVE * (body - seg(t, 1, 8) + seg(t, 33, 44)) / .75, up = lifts(21, 31), after = lifts(33, 44);
  J[LH] -= front + .3 * up + .22 * give + .24 * after; J[LK] += .62 * up + .5 * give + .5 * after; J[RH] -= rear + .28 * after + .22 * give; J[RK] += .62 * after + .3 * lifts(1, 8) + .5 * give;
}
/** A bear is inside the reach of a spear before it strikes, and the shaft would stand in its chest. He holds it upright beside him, clear of it, and brings it down only to thrust: `p` is how far his own blow is, less than none without one. */
export function spareSpear(d: Duel, p: number) {
  steps(d);
  const k = d.ready * (1 - seg(d.gap, 2.5, 3.2)) * (p < 0 ? 1 : 1 - seg(p, .12, .42) * (1 - seg(p, .66, .95))), set = (i: number, v: number) => { J[i] += (v - J[i]) * k; };
  set(GP, -1.3); set(GW, -.5); set(GX, J[GX] - .12); set(GY, J[GY] - .06); set(GZ, J[GZ] - .06); flung(struck.get(d) ?? -1);
}
/** The paw throws his spear arm back and out. The shaft tips over behind him, swings past upright again and comes to rest. */
function flung(t: number) {
  if (t < 0) return; const back = seg(t, 0, 7) * (1 - seg(t, 13, 32)), fro = Math.sin(Math.PI * seg(t, 20, 44));
  J[GP] -= .8 * back - .34 * fro; J[GW] -= .5 * back; J[GX] -= .2 * back; J[GY] += .1 * back; J[GZ] -= .26 * back - .08 * fro;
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
