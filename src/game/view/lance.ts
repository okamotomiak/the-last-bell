// The charges of a relief knight: the point comes round to the chest of the man it is going to hit. When the shaft breaks on him the rider is rocked back and draws his sword;
// until it does, it goes into its rest at the stirrup whenever he needs the sword.
// Everything is read off the recording: when the lance goes, whom it hits, and from there on where the two halves fly.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { ANIM, HZ, QS, STRIDE, type BodyMeta } from '../../sim/tune.ts';
import { frameAt, indexOf, pose, POSE, type Recording } from '../recording.ts';
import { GO, GP, GR, GW, GX, GY, GZ, GL, HP, J, LE, LX, TP, TR, TY } from './people.ts';
import { seedOf } from './cast.ts';
import { mountOf, riderOf } from './unhorsed.ts';
import { tilts } from './clipRig.ts';
import { floorUnder } from './creatureLimbs.ts';
import { letGo, LIES } from './griffinSpear.ts';
import { stateAt, still } from './mountRig.ts';

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** From the hand to the point, and where in his own measure the hand couches it. */
const REACH = 2.62, HAND = [-.37, 1.05, .3] as const, SIZE = 1.04;
/** Ticks he still has the broken end in his hand, and when the sword is out. */
export const STUB = 8, DRAWN = 46;
/** Ticks a lance that did not break takes to come free. */
const OUT = 12;
interface Charge { /** the tick the lance is gone from his hand, or of a blow it came through whole */ tick: number; /** whom it hit: his slot */ foe: number }
interface Ridden { n: number; ridden: boolean; /** the end of the lance, once it is known */ run?: Charge; /** every spell of sword strokes: the first and the last tick */ cuts: [number, number][] }
const runs = new WeakMap<Recording, { events: number; hits: Map<string, (Charge & { lance: string })[]>; seen: Map<string, Ridden> }>();
const A = new Float32Array(POSE), B = new Float32Array(POSE), C = new Float32Array(POSE), V = new Vector3(), W = new Vector3(), M = new Matrix4(), Q = new Quaternion(), S = new Vector3(), E = new Euler(0, 0, 0, 'YXZ'), D = new Quaternion();
let ridden: ReturnType<typeof still> | undefined; // made at first use: these files load one another in a ring
const at = (r: Recording, slot: number, t: number, out: Float32Array) => slot >= 0 && pose(r, slot, t, frameAt(r, t), out);
const heading = (a: ArrayLike<number>) => Math.atan2(2 * (a[3] * a[5] + a[4] * a[6]), 1 - 2 * (a[3] * a[3] + a[4] * a[4]));
function told(r: Recording) {
  let k = runs.get(r); if (!k || k.events > r.events.length) runs.set(r, k = { events: 0, hits: new Map(), seen: new Map() });
  for (; k.events < r.events.length; k.events++) { const e = r.events[k.events]; if (e.type !== 'slam' || !e.other) continue; let l = k.hits.get(e.id); if (!l) k.hits.set(e.id, l = []); l.push({ tick: e.tick, foe: indexOf(r).slot.get(e.other) ?? -1, lance: e.lance ?? 'broke' }); }
  return k;
}
const NONE: (Charge & { lance: string })[] = [], hitsOf = (r: Recording, b: BodyMeta) => told(r).hits.get(b.id) ?? NONE;
/** What he has done in the saddle so far. */
function historyOf(r: Recording, b: BodyMeta): Ridden {
  const k = told(r); let s = k.seen.get(b.id); if (!s || s.n > r.frames.length) k.seen.set(b.id, s = { n: frameAt(r, b.born), ridden: false, cuts: [] });
  // unless it broke on somebody, it is gone when he is thrown or killed
  for (; s.n < r.frames.length; s.n++) { const f = r.frames[s.n]; if (f.n <= b.slot || f.tick < b.born) continue; const c = Math.floor(f.xf[b.slot * STRIDE + 8] * 2 / QS + 1e-3), last = s.cuts.at(-1); if (c === ANIM.wall) s.ridden = true; if (c === ANIM.strike) { if (last && f.tick - last[1] < 50) last[1] = f.tick; else s.cuts.push([f.tick, f.tick]); } else if (!s.run && (c === ANIM.down || c === ANIM.move)) s.run = { tick: f.tick, foe: -1 }; }
  return s;
}
/** The end of his lance, as far as it is known yet. */
export function chargeOf(r: Recording, b: BodyMeta): Charge | undefined { const run = historyOf(r, b).run, hit = hitsOf(r, b).find(h => h.lance === 'broke'); return hit && (!run || hit.tick <= run.tick) ? hit : run; }
/** Ticks it takes to put the lance in its rest and have the sword out, and to change them back. */
const SHIFT = 16, BACK = 26;
/** How far the lance stands in the rest at his stirrup while he fights with the sword, 0 to 1. */
function rested(r: Recording, b: BodyMeta, tick: number) { const c = historyOf(r, b).cuts; for (let i = c.length - 1; i >= 0; i--) if (c[i][0] - 4 <= tick) return seg(tick, c[i][0] - 5 /* the pose is ahead of its frame */, c[i][0] + SHIFT) * (1 - seg(tick, c[i][1] + 14, c[i][1] + 14 + BACK)); return 0; }
/** From the hand to there. Across the neck of the horse the hand comes up, so that the shaft goes over the mane. */
let lift = 0; const reachFor = (to: Vector3) => { lift = .26 * seg(Math.atan2(to.x - HAND[0], to.z), .15, .6); to.x -= HAND[0] + .3 * lift; to.y -= HAND[1] + lift; to.z -= HAND[2]; return to; };
/** The chest of the one it will hit, in the rider's own measure. */
function chest(r: Recording, b: BodyMeta, foe: number, tick: number) {
  if (!at(r, b.slot, tick, A) || !at(r, foe, tick, B) || !at(r, mountOf(r, b), tick, C)) return; const yaw = heading(C), c = Math.cos(yaw), s = Math.sin(yaw), x = B[0] - A[0], z = B[2] - A[2];
  return W.set(x * c - z * s, B[1] + .25 - A[1] + b.dims[0] + b.dims[1], x * s + z * c).divideScalar(SIZE);
}
/** What the pose has to know of it: whether he has it yet, ticks since it went, and which way the point goes. */
export interface Lance { held: boolean; /** ticks since it broke, or since he let it go */ gone: number; broke: boolean; by: number; pitch: number; yaw: number; slide: number; /** how far the hand comes up for it */ lift: number; /** how far the shaft bows, metres, once the point is on him */ bend: number; /** how far it stands in its rest at the stirrup, 0 to 1, while the sword is out */ rest: number; /** ticks since a blow it came through whole */ jolt: number }
export function lanceOf(r: Recording | null | undefined, b: BodyMeta, tick: number): Lance {
  const run = r ? chargeOf(r, b) : undefined, l: Lance = { held: !run || tick < run.tick, gone: run ? tick - run.tick : -1, broke: !!run && run.foe >= 0, by: 0, pitch: 0, yaw: 0, slide: 0, lift: 0, bend: 0, rest: 0, jolt: -1 };
  if (!r || !l.held) return l; l.rest = rested(r, b, tick); const hits = hitsOf(r, b), next = hits.find(h => h.tick > tick && h.lance !== 'gone'), last = hits.findLast(h => h.tick <= tick); if (last) l.jolt = tick - last.tick;
  // the arm follows the pose by a few ticks, so it is told a little early. A lance that holds slides back out of him as the horse goes by
  const on = next && next.tick - tick < 60 ? next : last && l.jolt < OUT ? last : undefined; if (!on || on.foe < 0) return l; const to = chest(r, b, on.foe, Math.min(on.tick, tick + 3)), off = on === last ? 1 - seg(l.jolt, 0, OUT) : 1;
  if (to) { reachFor(to); l.lift = lift; l.by = on === last ? off : seg(tick - on.tick, -46, -14); l.yaw = clamp(Math.atan2(to.x, to.z), -.95, .95); l.pitch = -Math.atan2(to.y, Math.hypot(to.x, to.z)); const near = REACH + .1 - to.length(); l.bend = .055 * seg(near, .1, .6) * off; l.slide = clamp(near - .1 * seg(near, .15, .75), 0, .95) * off; l.pitch -= .5 * l.bend; }
  return l;
}
/** The point on its way to him, once sit() has laid the lance along the horse. */
export function levels(l: Lance, low: number) { const by = l.by * Math.min(1, low * 1.5); J[GP] = mix(J[GP], l.pitch, by); J[GW] = mix(J[GW], l.yaw, by); J[GX] += .3 * l.lift * by - .04 * by; J[GY] += l.lift * by; J[TP] += .12 * by; J[TY] += .3 * l.yaw * by; }
/** The blow throws his shoulder and his back against the high saddle; the stump goes, and the hand goes to the hilt. */
export function rocked(l: Lance) {
  if (l.held) { const back = l.jolt < 0 ? 0 : .6 * seg(l.jolt, -1, 5) * (1 - seg(l.jolt, 9, 40)); J[TP] -= .4 * back; J[HP] -= .22 * back; J[TY] -= .5 * back; J[TR] += .16 * back; return; }
  const n = l.gone; if (n < 0 || n > 60) return; const back = (l.broke ? 1 : .2) * seg(n, -1, 5) * (1 - seg(n, 9, 54));
  J[TP] -= .4 * back; J[HP] -= .22 * back; J[TY] -= .75 * back; J[TR] += .16 * back; J[LX] += .38 * back; J[LE] *= 1 - .8 * back; /* the rein hand stays down over the withers */
  if (n < STUB) { J[GX] = HAND[0] - .05 * back; J[GY] = HAND[1] + .06 * back; J[GZ] = HAND[2] - .24 * back; J[GP] = -.7 * back; J[GW] = 0; J[GO] = 0; J[GR] = 1; J[GL] = 0; }
}
/** The horse has the man right before its feet: 0 to 1 how far it takes up its head and its forelegs to go over him. */
export function clears(r: Recording, horse: number, tick: number) { const b = riderOf(r, horse), hit = b?.type === 'reliefCavalry' ? hitsOf(r, b).findLast(h => h.tick <= tick) : undefined, n = hit && hit.foe >= 0 ? tick - hit.tick : -99; return seg(n, 0, 11) * (1 - seg(n, 20, 40)); }
/** How far the sword is out of its sheath, 0 to 1: the hand goes across to the hilt, the blade takes a third of a second to come out, and then it goes up. */
export const swordOut = (l: Lance) => { if (l.held) return l.rest; const n = l.gone; return n < 18 ? .34 * clamp((n - STUB) / (18 - STUB), 0, 1) : n < 38 ? mix(.34, .62, (n - 18) / 20) : mix(.62, 1, clamp((n - 38) / (DRAWN - 38), 0, 1)); };

/** Where it is on its way into the rest beside the right stirrup, the point up and a little back, and out of it again. m: the ground he is over; hand: where he holds it when he has nothing else in his hand. */
export function stands(m: Matrix4, hand: Matrix4, rest: number, out: Matrix4) { if (rest <= 0) return out.copy(hand); return out.copy(m).multiply(M.compose(V.set(-.34 - .08 * rest, mix(1.1, .72, rest), mix(.22, .1, rest)), Q.setFromEuler(E.set(mix(-1.36, -Math.PI / 2 - .1, rest), 0, 0)), S.setScalar(1))); }

export type Part = 'pike' | 'lance' | 'lanceHead' | 'lanceButt' | 'lanceChip' | 'pennon';
/** What has gone into the man is not seen any more: the guard stays at the hand and the point on him, by however much the horse has come nearer than the shaft is long. */
export const shortens = (m: Matrix4, by: number) => m.scale(S.set(1, 1, 1 - by / REACH));
/** The cloth behind the point: it streams back the way they came and beats, or hangs when they stand. m: the shaft, as thick as that is. */
export function streams(m: Matrix4, back: Vector3, run: number, time: number, put: (s: Part, m: Matrix4) => void, along: number) {
  const k = V.setFromMatrixColumn(m, 0).length(), X = new Vector3(), Y = new Vector3(), Z = new Vector3().setFromMatrixColumn(m, 2).normalize(), p = new Vector3(0, 0, along).applyMatrix4(m), blow = seg(run, .05, .8);
  for (let i = 0; i < 4; i++) {
    const beat = Math.sin(time * (7 + 6 * blow) - i * 1.35), dir = X.copy(back).multiplyScalar(1.3 * blow).add(W.set(0, -1 + .62 * blow, 0)); dir.y += .2 * blow * Math.sin(time * 5.1 - i); dir.normalize();
    // as tall as the shaft it is tied to, turned out of the way it streams
    Y.copy(Z).addScaledVector(dir, -Z.dot(dir)); if (Y.lengthSq() < .5) Y.lerp(W.set(0, 1, 0).addScaledVector(dir, -dir.y), .8); Y.normalize(); const side = S.crossVectors(dir, Y).normalize(); dir.addScaledVector(side, (.1 + .5 * blow) * beat * (.35 + .22 * i)).normalize(); Y.addScaledVector(dir, -Y.dot(dir)).normalize();
    const long = .17 * k, tall = k * (1 - .2 * i); put('pennon', M.makeBasis(S.crossVectors(Y, dir), Y, dir).scale(S.set(k, tall, k)).setPosition(p)); p.addScaledVector(dir, long);
  }
}
/** The spear of a griffin knight falls from where they were when they left the saddle, and lies there for a while. */
function drops(r: Recording, b: BodyMeta, tick: number, put: (s: Part, m: Matrix4) => void) {
  const from = letGo(r, b.id), n = from === undefined ? -1 : tick - from; if (n < 0 || n > LIES || !at(r, b.slot, from!, A)) return; const yaw = heading(A), y = A[1] + .25, x = A[0] - .4 * Math.cos(yaw), z = A[2] + .4 * Math.sin(yaw), floor = floorUnder(r, tick, x, z, A[1]) + .03, t = n / HZ, land = Math.sqrt(2 * Math.max(.01, y - floor) / 9.8), f = Math.min(1, t / land), on = .5 * Math.min(t, land);
  M.compose(V.set(x - Math.cos(yaw) * on, mix(Math.max(floor, y - 4.9 * Math.min(t, land) ** 2), floor - .06, seg(n, LIES - 60, LIES)), z + Math.sin(yaw) * on), Q.setFromEuler(E.set(-1.2 * (1 - f * f), yaw + .5 * f, 0)), S.setScalar(SIZE)); put('pike', M);
}
/** What is left of the lances that have been ridden: the halves turn over in the air, fall, and stay where they lie for a while. */
export function splinters(r: Recording, tick: number, put: (s: Part, m: Matrix4) => void) {
  for (const b of r.bodies) {
    if (b?.type === 'griffinKnight' && b.slot >= 0 && b.born <= tick) drops(r, b, tick, put);
    if (b?.type !== 'reliefCavalry' || b.slot < 0 || b.born > tick) continue; const run = chargeOf(r, b), n = run ? tick - run.tick : -1; if (!run || n < 0 || n > 900 || !at(r, b.slot, run.tick, A) || !at(r, mountOf(r, b), run.tick, C)) continue;
    const yaw = heading(C), floor = A[1] - b.dims[0] - b.dims[1] - .68 + .04, broke = run.foe >= 0 && at(r, run.foe, run.tick, B), aim = broke ? Math.atan2(B[0] - A[0], B[2] - A[2]) : yaw, sx = Math.cos(yaw), sz = -Math.sin(yaw), t = n / HZ;
    const fly = (s: Part, x: number, y: number, z: number, vx: number, vy: number, vz: number, pitch: number, turns: number, size = 1, thick = size) => {
      const land = (vy + Math.sqrt(vy * vy + 19.6 * Math.max(.01, y - floor))) / 9.8, f = Math.min(1, t / land), on = Math.min(t, land) + .12 * (1 - Math.exp(-Math.max(0, t - land) * 9)), hop = t > land ? .07 * Math.abs(Math.sin((t - land) * 12)) * Math.max(0, 1 - (t - land) * 3) : 0;
      M.compose(V.set(x + vx * on, Math.max(floor, y + vy * Math.min(t, land) - 4.9 * Math.min(t, land) ** 2) + hop - .05 * seg(n, 780, 900), z + vz * on), Q.setFromEuler(E.set(pitch * (1 - f) + turns * Math.PI * 2 * f, aim + .9 * f * Math.sign(turns || 1), 0)), S.set(thick, thick, size)); put(s, M);
    };
    const hx = A[0] - .3 * sx, hz = A[2] - .3 * sz, hy = A[1] + .25, go = 3.2;
    if (!broke) { fly('lance', hx, hy, hz, .5 * go * Math.sin(yaw) - 1.1 * sx, .4, .5 * go * Math.cos(yaw) - 1.1 * sz, -.5, 0); continue; }
    const fx = Math.sin(aim), fz = Math.cos(aim), px = B[0] - .15 * fx, pz = B[2] - .15 * fz, py = B[1] + .25;
    fly('lanceHead', px, py, pz, 3 * fx + 2 * fz, 2.6, 3 * fz - 2 * fx, .1, -1);
    if (n < 80) for (let i = 0; i < 11; i++) { const a = i * 2.4 + b.slot, v = 1.4 + i % 3 * .9; fly('lanceChip', hx + .9 * fx, hy, hz + .9 * fz, 2.4 * fx - sx + v * Math.cos(a), 1.2 + i % 4 * .9, 2.4 * fz - sz + v * Math.sin(a), a, i % 2 ? 2 : -2, .16 + .05 * (i % 3), .4); }
    if (n >= STUB && at(r, b.slot, run.tick + STUB, B)) { // it drops where he lets go of it, and goes on a little the way he rides
      const t0 = STUB / HZ, vx = .7 * (B[0] - A[0]) / t0 - .9 * sx, vz = .7 * (B[2] - A[2]) / t0 - .9 * sz, leans = tilts(stateAt(r, mountOf(r, b), 'warhorse', run.tick + STUB, seedOf(r.bodies[mountOf(r, b)]?.id ?? ''), ridden ??= still('warhorse'))); at(r, mountOf(r, b), run.tick + STUB, C); const way = heading(C);
      // out of the very hand that held it: up in the saddle, and leaning with the horse
      Q.setFromEuler(E.set(0, way, 0)).multiply(D.setFromEuler(E.set(0, 0, leans))); V.set(-.46, 1.88, .24).applyQuaternion(Q).add(W.set(B[0], floor - .04, B[2])); Q.multiply(D.setFromEuler(E.set(-.6, 0, 0)));
      const land = Math.sqrt(2 * Math.max(.01, V.y - floor) / 9.8), u = t - t0, f = Math.min(1, u / land), on = Math.min(u, land) + .1 * (1 - Math.exp(-6 * Math.max(0, u - land)));
      M.compose(V.set(V.x + vx * on, Math.max(floor, V.y - 4.9 * Math.min(u, land) ** 2), V.z + vz * on), Q.slerp(D.setFromEuler(E.set(0, way - .6, 0)), f), S.setScalar(1)); put('lanceButt', M); }
  }
}
