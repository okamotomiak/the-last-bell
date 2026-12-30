// What the hands at a siege engine do, each engine in its own way. Whoever mans it does it, crew or footman or guard.
//   catapult    two heave the handspikes of the windlass round by turns, one of them lays the stone in, the other pulls the trigger
//   trebuchet   two at the handspikes, the third hauls the arm down hand over hand, lays the stone in the sling and pulls the trigger
//   ballista    both cranks at once, then a bolt in the groove, then an eye along the stock
//   mangonel    the arm comes down on a rope and then under both palms, then the stone, then the trigger
//   volley cart hand over hand at the drum, ten bolts laid in one by one, then a hand on the release
//   ram         four on ropes draw the log back and throw themselves forward with it
//   siege tower two at the bar, two behind them with poles against the corner posts
// All of it follows from the recorded winding, the recorded shots and where they stand, so a replay, a pause and a jump show the same.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { ANIM, SEATS, type BodyMeta } from '../../sim/tune.ts';
import { towerBuild } from '../../sim/belfry.ts';
import { towerLook, type TowerLook } from './towers.ts';
import type { EngineType } from '../../sim/model.ts';
import { order } from '../../sim/volley.ts';
import { alive, frameAt, pose, POSE, since, type Index, type Recording } from '../recording.ts';
import { bends, crouch } from './hauling.ts';
import { GL, GR, HP, HW, HY, J, LE, LX, LZ, RE, RX, RZ, TP, TR, TY } from './people.ts';
import { ramArc } from './siege.ts';
import { LONG, PIVOT, swingAt } from './trebuchet.ts';
import { CART, leverAt } from './volley.ts';
import { CRANK, FROM, spun, WINDLASS } from './windlass.ts';

const { PI, sin, cos, min, max, hypot, floor, atan2 } = Math, QUARTER = PI / 2;
const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x, seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); }, mix = (a: number, b: number, k: number) => a + (b - a) * k, frac = (x: number) => x - floor(x);

// ---- the machines, as far as hands turn them ----
/** The share of the mangonel's work in which its arm is brought down. */
const ARM = { wound: .72, y: .28, z: -.05, k: .68 } as const;
/** How far an arm or a string is drawn at a moment of the whole work: the rest of the time goes to loading. */
export const drawnAt = (type: string | undefined, w: number) => type === 'catapult' ? min(1, w / WINDLASS.catapult.wound) : type === 'ballista' ? min(1, w / CRANK.wound) : type === 'mangonel' ? min(1, w / ARM.wound) : w;
const LAID: Partial<Record<string, number>> = { catapult: .95, ballista: .87, mangonel: .92 };
/** Whether the stone or the bolt lies in it by then. */
export const laidAt = (type: string | undefined, w: number) => LAID[type ?? ''] === undefined ? undefined : w >= LAID[type!]!;
// ---- what somebody does ----
export interface Prop { kind: 'rope' | 'pole' | 'stone' | 'bolt'; a: Vector3; b: Vector3; /** how much a rope hangs, or how thick the rest is */ k: number }
interface Work {
  type: EngineType; seat: number; /** the way the engine points, and where he stands and faces in the world */ right: Vector3; left: Vector3; on: [number, number]; at: Vector3; yaw: number; bar: Matrix4;
  /** where his hands are, over his soles, ahead of him and to his left, for a person of ordinary size */ high: number; far: number; side: number;
  lean: number; drop: number; apart: number; twist: number; nod: number; turn: number; /** how hard he is at it just now */ heave: number; /** a hand over the eyes */ shade: number; walks: boolean; props: Prop[]; n: number;
}
const v = () => new Vector3(), mine: Work = { type: 'catapult', seat: 0, right: v(), left: v(), on: [1, 1], at: v(), yaw: 0, bar: new Matrix4(), high: 1, far: .5, side: 0, lean: NaN, drop: NaN, apart: .5, twist: 0, nod: 0, turn: 0, heave: 0, shade: 0, walks: false, props: Array.from({ length: 6 }, () => ({ kind: 'rope' as const, a: v(), b: v(), k: 0 })), n: 0 };
let now: Work | undefined; export const takesWork = (w?: Work) => { now = w; };
/** Puts the spot for one hand there. */
export function atWork(right: boolean, out: Vector3) { if (now) out.copy(right ? now.right : now.left); return !!now; }
/** How firmly a hand is on it: 1 for whoever is not at an engine. */
export const gripped = (right: boolean) => now ? now.on[right ? 0 : 1] : 1;

const E = new Float32Array(POSE), Q = new Quaternion(), M = new Matrix4(), BACK = new Matrix4(), T = v(), U = v(), S = v(), UP = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0);
const { right: R, left: L } = mine;
const both = (x: number, y: number, z: number) => { R.set(x, y, z); L.set(x, y, z); };
const stand = (x: number, z: number, yaw: number) => { mine.at.set(x, 0, z); mine.yaw = yaw; };
const prop = (kind: Prop['kind'], a: Vector3, b: Vector3, k: number) => { const p = mine.props[mine.n++]; p.kind = kind; p.a.copy(a); p.b.copy(b); p.k = k; };
const toward = (x: number, z: number, X: number, Z: number) => atan2(X - x, Z - z);

/** Ticks until the engine next lets go and since it last did. */
function shots(r: Recording, idx: Index, b: BodyMeta, tick: number): [left: number, age: number] {
  const list = idx.impacts.get(b.id); let left = Infinity, age = Infinity; if (!list) return [left, age];
  for (let i = since(list, tick - 400); i < list.length; i++) { const e = list[i]; if (e.tick - tick > 60) break; if (e.type !== 'impact' && e.type !== 'fired') continue; if (b.type !== 'volley') { const s = e.other ? idx.slot.get(e.other) : undefined; if (s === undefined || r.bodies[s].parent !== b.id || r.bodies[s].born !== e.tick) continue; } if (e.tick > tick) { left = e.tick - tick; break; } age = tick - e.tick; }
  return [left, age];
}
/** Both hands on one spoke through most of half a turn, from low before his knees up and over and down on the far side, and then back for the one that has come up behind it. The two men are half a heave apart. */
function heaves(side: number, turned: number, W: { y: number; z: number; x: number; R: number }) {
  const u = frac(turned / PI + (side < 0 ? .5 : 0)), a = FROM + PI * u, back = seg(u, .62, .98), at = a - PI * back, tuck = .16 * sin(PI * back), hi = W.R - .05 - tuck, lo = W.R - .27 - tuck;
  R.set(side * W.x, W.y + sin(at) * hi, W.z + cos(at) * hi); L.set(side * W.x, W.y + sin(at) * lo, W.z + cos(at) * lo); if (side > 0) { T.copy(R); R.copy(L); L.copy(T); }
  mine.heave = sin(PI * clamp(u / .62, 0, 1)); mine.apart = .8; mine.nod = -.05;
}
/** Hand over hand down a rope: from above him to a spot before his belt. One pull takes PULL ticks. */
const PULL = 74;
function handOverHand(from: Vector3, to: Vector3, tick: number, hi: number, lo: number) {
  for (const [h, i] of [[R, 0], [L, 1]] as const) {
    const c = frac(tick / PULL + i * .5), up = c > .58 ? seg(c, .58, 1) : 0, y = c < .58 ? mix(hi, lo, c / .58) : mix(lo, hi, up), k = clamp((from.y - y) / max(.05, from.y - to.y), 0, 1);
    h.lerpVectors(from, to, k); if (up) h.addScaledVector(S.subVectors(mine.at, h).setY(0).normalize(), .1 * sin(PI * up));
  }
  mine.heave = .5 + .5 * sin(4 * PI * tick / PULL); mine.apart = .8;
}
/** A round stone from the ground into its place: down to it, up with it against the belly, and in. u: 0 to 1 */
function lays(u: number, pile: Vector3, place: Vector3, size: number, tall: number) {
  const up = seg(u, .22, .55), over = seg(u, .55, .92), c = S.copy(pile).lerp(T.set(mix(mine.at.x, place.x, .3), .95 * tall, mix(mine.at.z, place.z, .3)), up).lerp(place, over), a = mine.yaw, off = .16 + size * .35;
  for (const [h, s] of [[R, -1], [L, 1]] as const) h.set(c.x + s * cos(a) * off, c.y - size * .35, c.z - s * sin(a) * off);
  const on = seg(u, 0, .16) * (1 - seg(u, .94, 1)); mine.on = [on, on]; mine.apart = .55; mine.heave = up * (1 - over); if (u > .02 && u < .96) prop('stone', c, c, size);
}
/** Whether the first two ropes are the cord of the trigger. */
let cord = false;
/** Stands to it with the cord in both hands, and gives it one hard pull when the time has come. pull: 0 to 1 */
function trips(hook: Vector3, pull: number, away: Vector3) {
  // his hands go straight away from the hook
  S.subVectors(away, hook).setY(0).normalize(); for (const [h, i] of [[R, 0], [L, 1]] as const) h.copy(mine.at).setY(1.02 - .1 * pull).addScaledVector(S, -.42 + i * .13 + .34 * pull);
  mine.apart = .7 + .5 * pull; mine.lean = .06 - .26 * pull; mine.drop = .06 + .08 * pull; mine.nod = -.05; prop('rope', hook, L.distanceToSquared(hook) < R.distanceToSquared(hook) ? L : R, .16 * (1 - pull)); prop('rope', L, R, .02); cord = true;
}
/** What he does while it flies: straightens up, turns to where it went and looks after it. */
function watches(by: number, yaw: number, who: number) { if (!by) return; mine.yaw += atan2(sin(yaw - mine.yaw), cos(yaw - mine.yaw)) * by; mine.on = [mine.on[0] * (1 - by), mine.on[1] * (1 - by)]; mine.lean = mix(Number.isNaN(mine.lean) ? .12 : mine.lean, -.05, by); mine.drop = mix(Number.isNaN(mine.drop) ? .06 : mine.drop, .015, by); mine.nod = mix(mine.nod, -.42, by); mine.apart = mix(mine.apart, .25, by); mine.heave *= 1 - by; mine.shade = who % 2 ? 0 : by; if (cord) { const c = mine.props[0]; c.b.y = mix(c.b.y, .03, seg(by, 0, .5)); mine.n = 1; } }
const tug = (left: number, age: number, at = 0) => age < 60 ? 1 - seg(age, 12, 50) : seg(at + 9 - left, 0, 9);

function catapult(k: number, w: number, left: number, age: number) {
  const s = k ? -1 : 1, W = WINDLASS.catapult, gone = seg(age, 10, 24) * (1 - seg(age, 62, 88)), loads = k === 0 && w > .76 && age > 90, trigger = k === 1 && (w > .84 || age < 60 || left < 4);
  stand(s * 1.13, -.5, PI);
  if (loads) {
    const a = .14 - 1.52, spoon = U.set(0, .56 + 1.84 * cos(a) - .16 * sin(a), -.02 + 1.84 * sin(a) + .16 * cos(a)), u = clamp((w - .8) / .16, 0, 1), done = seg(w, .955, .99); stand(mix(1.02, 1.3, done), mix(-1.38, -1.1, done), 0); mine.yaw = mix(toward(1.02, -1.38, 1.3, -1.95), toward(1.02, -1.38, 0, -1.7) + 2 * PI, seg(u, .3, .62));
    lays(u, T.set(1.28, .2, -1.95).clone(), spoon, .24, 1); if (done) { mine.on = [0, 0]; mine.lean = .02; mine.drop = .02; }
  } else if (trigger) { const hook = U.set(-.12, .62, -.92); stand(-1.36, -.95, toward(-1.36, -.95, 0, -.75)); trips(hook, tug(left, age), T.copy(mine.at)); }
  else if (age < 62 || left < 4) { stand(1.3, -1.1, toward(1.3, -1.1, 0, -1.4)); both(1, 1, -1.2); mine.on = [0, 0]; mine.lean = mine.drop = .02; } // out of the way of the arm
  else heaves(s, spun('catapult', w / W.wound), W);
  watches(gone, s * -.35, k);
}
function trebuchet(k: number, w: number, left: number, age: number, tick: number, sw: ReturnType<typeof swingAt>, knock = 32) {
  const W = WINDLASS.trebuchet, gone = seg(age, 14, 34) * (1 - seg(age, 96, 130));
  if (k < 2) {
    const s = k ? -1 : 1, clear = seg(w, .93, .97) + (age < 130 ? 1 : 0); stand(s * 1.44, -.58, PI);
    if (clear) { stand(mix(s * 1.44, s * 1.72, min(1, clear)), -.5, s * -.9); both(s * 1.3, 1, -.9); mine.on = [0, 0]; mine.lean = .03; mine.drop = .02; mine.nod = -.1; } else heaves(s, spun('trebuchet', w / W.wound), W);
    watches(gone, s * -.3, k + 1); return;
  }
  const tip = U.set(0, PIVOT + LONG * cos(sw.arm), LONG * sin(sw.arm)), hook = w > .93 || age < 60 || left < 60;
  if (hook) { stand(.85, -2.35, toward(.85, -2.35, 0, -1.36)); trips(T.set(.1, .66, -1.42).clone(), tug(left, age, knock), S.copy(mine.at).clone()); }
  else if (w < .56) {
    // the arm is hauled down by a rope from its tip, with a loose end on the ground behind his heels
    stand(.42, -2.42, toward(.42, -2.42, tip.x, min(tip.z, -2.7))); const f = mine.yaw, low = T.set(.42 + sin(f) * .36, .72, -2.42 + cos(f) * .36).clone(), top = min(1.78, tip.y - .12), rope = v().copy(tip).lerp(T.set(0, PIVOT, 0), .06);
    handOverHand(rope, low, tick, max(top, 1.12), .98); const on = seg(w, .015, .05); mine.on = [on, on]; if (on > .5) { const hi = R.y > L.y ? R : L, lo = hi === R ? L : R; prop('rope', rope, hi, .1); prop('rope', hi, lo, .01); prop('rope', lo, T.set(low.x + .16, .02, low.z + .12), .05); } mine.nod = -.3;
  } else {
    // the sling is pulled straight behind it, and the stone goes in and is shoved home along the trough
    const u = clamp((w - .77) / .115, 0, 1), pouch = v().set(tip.x, max(.2, tip.y + sw.pouch[1]), tip.z + sw.pouch[0]);
    if (u <= 0) { stand(.74, -2.42, toward(.74, -2.42, .2, -2.96)); const c = tick * .05; R.set(.12, .16 + .05 * sin(c), -2.92 - .05 * cos(c)); L.set(.34, .16 + .05 * sin(c + 2), -3.05 - .05 * cos(c + 2)); mine.apart = .8; mine.heave = .3; }
    else if (u < 1) { stand(.62, -2.32, 0); mine.yaw = mix(toward(.62, -2.32, 1.05, -2.8), toward(.62, -2.32, 0, -2.05) - 2 * PI, seg(u, .3, .62)); lays(u, T.set(1.05, .28, -2.8).clone(), S.set(0, .5, -2.02).clone(), .33, 1); }
    else { stand(.5, -2.3, toward(.5, -2.3, 0, -1.2)); const z = min(pouch.z - .2, -1.5); R.set(.16, .5, z); L.set(-.14, .5, z); mine.apart = 1.1; mine.heave = 1; const off = 1 - seg(w, .905, .925); mine.on = [off, off]; }
  }
  watches(gone, -.25, k);
}
function ballista(w: number, left: number, age: number, tick: number) {
  const C = CRANK, fetch = seg(w, .7, .75) * (1 - seg(w, .86, .91)), aims = w > .9 || age < 40 || left < 4;
  stand(-.2 * fetch, -1.3 + .1 * fetch, 0);
  if (w <= .7 && !aims) {
    const a = 2 * PI * C.turns * clamp(w / C.wound, 0, 1); for (const [h, s] of [[R, -1], [L, 1]] as const) { const q = a + (s < 0 ? 0 : PI); h.set(s * (C.x + C.grip * .55), C.y + C.R * sin(q), C.z + C.R * cos(q)); }
    mine.apart = .75; mine.heave = .5 + .5 * cos(2 * a); mine.twist = .16 * cos(a);
  } else if (!aims) {
    // a bolt from the ground beside him, along the groove until its butt is at the string
    const u = clamp((w - .7) / .17, 0, 1), up = seg(u, .28, .72), home = seg(u, .72, 1), bolt = v().set(mix(-.62, 0, up), mix(.3, 1.02, up) + .12 * sin(PI * up), mix(-.75, .3, up) - .15 * home), dir = v().set(0, .0, 1).applyAxisAngle(T.set(1, 0, 0), .35 * (1 - up));
    R.copy(bolt).addScaledVector(dir, -.42); R.z = min(R.z, -.14); L.set(mix(.36, .1, up), mix(.83, 1.0, up), mix(-.8, -.5, up)); mine.on[0] = seg(u, 0, .22) * (1 - seg(w, .88, .9)); if (u > .2 && w < LAID.ballista!) prop('bolt', bolt, dir, 1); mine.apart = .6; mine.turn = -.5 * (1 - up);
  } else {
    // his cheek down at the stock, one hand under its end and the other on the trigger
    const kick = age < 40 ? seg(age, 0, 3) * (1 - seg(age, 8, 34)) : 0, settle = .012 * sin(tick * .07); R.set(-.1, .8 - .03 * seg(3 - left, 0, 3), -.86); L.set(.09, .8, -1.0 - .06 * kick); mine.lean = .82 - .4 * kick + settle; mine.drop = .13; mine.apart = 1; mine.nod = -.62 + .2 * kick;
  }
  watches(seg(age, 12, 24) * (1 - seg(age, 38, 60)) * .8, 0, 1);
}
function mangonel(seat: Vector3, w: number, left: number, age: number, tick: number) {
  const s = seat.x < -.3 ? -1 : 1, beside = Math.abs(seat.x) > .3, d = min(1, w / ARM.wound), a = .14 - 1.52 * d, along = (l: number, out: Vector3) => out.set(0, ARM.y + l * cos(a), ARM.z + l * sin(a)), hold = w > .93 || age < 60;
  const X = beside ? seat.x : s * .56, Z = beside ? seat.z : -1.1;
  if (hold) { const bx = beside ? seat.x : s * .72; stand(bx, beside ? seat.z : -1.28, toward(bx, -1.28, 0, -.55)); trips(U.set(0, .24, -.62), tug(left, age), T.copy(mine.at).clone()); }
  else if (d < 1) {
    stand(X, Z, toward(X, Z, 0, -.5)); const reach = seg(d, .4, .56), top = along(1.12, v()), f = mine.yaw, low = v().set(X + sin(f) * .3, .7, Z + cos(f) * .3);
    handOverHand(top, low, tick, min(1.35, top.y - .02), .95); const on = seg(w, .01, .04); mine.on = [on, on]; const hi = R.y > L.y ? R : L, lo = hi === R ? L : R; if (reach < .5 && on > .5) { prop('rope', top, hi, .02); prop('rope', hi, lo, .01); prop('rope', lo, T.set(low.x + s * .1, .02, low.z - .1), .03); }
    // once it is within reach he lays himself on it
    along(1.0, T).x += s * .03; T.y += .08; (s > 0 ? L : R).lerp(T, reach); along(.74, T).x += s * .03; T.y += .08; (s > 0 ? R : L).lerp(T, reach); mine.heave = mix(mine.heave, .6 + .4 * sin(tick * .16), reach); mine.nod = -.1;
  } else {
    const spoon = v().set(0, ARM.y + ARM.k * (1.84 * cos(a) - .16 * sin(a)), ARM.z + ARM.k * (1.84 * sin(a) + .16 * cos(a))), u = clamp((w - .73) / .19, 0, 1), px = X + s * .42, pz = Z - .18; stand(X + (beside ? 0 : s * .06), Z, 0); mine.yaw = toward(X, Z, px, pz) + s * -atan2(sin(s * (toward(X, Z, px, pz) - toward(X, Z, 0, spoon.z))), cos(toward(X, Z, px, pz) - toward(X, Z, 0, spoon.z))) * seg(u, .3, .62);
    lays(u, T.set(px, .17, pz).clone(), spoon, .163, .95);
  }
  watches(seg(age, 10, 24) * (1 - seg(age, 60, 84)), -s * .2, 0);
}
/** The bow that a hand is at with the nth bolt, how far across it is on its way there from the last one, and how far along that is: 0 to 1 */
function bowFor(n: number, i: number): [bow: number, x: number, at: number] { const c = (n - i + .6) / 2, q = clamp(2 * floor(c) + i, i, 8 + i), at = c > 5 ? .99 : c < 0 ? 0 : frac(c), X = (k: number) => CART.x[order[min(k, 8 + i)] % 5]; return [order[q], mix(X(q), X(q + 2), seg(at, .6, 1)), at]; }
function volley(w: number, age: number, lever: number, tick: number) {
  const [y, z] = CART.axle, lays = w > CART.wound && w < .985 && age > 60;
  stand(-.24, -1.46, 0); // the lever comes past his left ear
  if (w > .002 && w <= CART.wound && age > 40) {
    const turned = w / CART.wound * CART.turns; for (const [h, s] of [[R, -1], [L, 1]] as const) { const u = frac((turned + 1.07 - .95) / QUARTER + (s < 0 ? 0 : .5)), back = seg(u, .7, 1), a = .95 + QUARTER * (u - back) + (s < 0 ? 0 : 0); h.set(s * .36, y + sin(a) * (.2 - .05 * sin(PI * back)), z + cos(a) * (.2 - .05 * sin(PI * back)) - .1 * sin(PI * back)); }
    mine.apart = .7; mine.heave = .5 + .5 * sin(turned * 4); mine.twist = .12 * sin(turned * 2); mine.nod = -.1;
  } else if (lays) {
    const n = (w - CART.wound) / .023; const x0 = clamp((bowFor(n, 0)[1] + bowFor(n, 1)[1]) / 2, -.45, .45); let x = 0;
    for (const [h, i] of [[R, 0], [L, 1]] as const) {
      const [b, bx, at] = bowFor(n, i), to = sin(PI * at) ** 1.3; h.set(mix(x0 + (i ? .2 : -.2), mix(x0, bx, .8), to), mix(1.02, CART.seat[b < 5 ? 0 : 1] + .03, to), mix(-.68, b < 5 ? -.56 : -.46, to)); x += bx * .5;
      T.set(x0 + (i ? .2 : -.2), 1.36, -.9); h.sub(T).clampLength(0, .56).add(T); // no further than his arm goes
      if (at < .55 && n < 9.6) prop('bolt', S.copy(h).add(T.set(0, 0, -.06)), T.set(0, 0, 1), .3);
    }
    stand(x0, -1.04, 0); mine.apart = .4; mine.lean = .32; mine.drop = 0; mine.nod = -.3; mine.heave = 0; mine.turn = (x - x0) * .5;
  } else {
    // the lever in one hand and the other on the axle, his eyes on whoever comes
    const c = cos(lever), s = sin(lever), H = CART.lever; L.set(H[0] - .02, H[1] + .225 * c + .72 * s, H[2] + .225 * s - .72 * c); R.set(-.36, y + .04, z - .03); mine.lean = .2 - .3 * lever; mine.drop = .05 - .1 * lever; mine.apart = .8; mine.nod = -.12 + .03 * sin(tick * .02);
  }
}
/** Where the bars at its sides are, see engines.ts. */
const BARS = [.32, -.73], BAR = 1.08;
function ram(k: number, w: number, blow: number, stop: number, tick: number, seed: number) {
  const s = k % 2 ? -1 : 1, back = k > 1 ? 1 : 0, Z = back ? -1.15 : -.1, strikes = max(seg(w, .01, .09), blow < 70 ? 1 : 0); stand(s * 1.12, Z, 0);
  const bar = BARS[back]; R.set(s * 1.12 - .16, BAR, bar); L.set(s * 1.12 + .16, BAR, bar); mine.lean = .5 + .05 * sin(tick * .08 + seed * 9); mine.nod = -.4; mine.drop = .1; mine.apart = 1; if (!strikes) { mine.walks = true; return; }
  // Each has a rope from the log. They lean away from it to draw it back, and go forward with it.
  mine.at.z = Z - .26 * strikes; const [y, z] = ramArc(w, stop), far = clamp((z + .67) / (stop + .67), 0, 1), jolt = blow < 24 ? .06 * sin(blow * .8) * (1 - blow / 24) : 0, at = v().set(s * .2, y + .1, z + (back ? -.75 : .42));
  const inner = T.set(s * .82, mix(1.06, .95, far), Z + mix(-.14, .6, far) + jolt); (s > 0 ? R : L).lerp(inner, strikes); const outer = S.set(s * 1.02, mix(1.1, .95, far), Z + mix(-.3, .46, far) + jolt); (s > 0 ? L : R).lerp(outer, strikes);
  mine.lean = mix(mine.lean, mix(-.34, .56, far), strikes); mine.drop = mix(.17, .12, far); mine.apart = 1.15; mine.twist = -s * .22 * strikes; mine.nod = mix(.05, -.38, far); mine.heave = far; if (strikes > .5) { prop('rope', at, s > 0 ? R : L, .03); prop('rope', R, L, .01); }
}
function tower(k: number, tick: number, { build, bar: [high, back], sides }: TowerLook) {
  const s = k % 2 ? -1 : 1, shove = sin(tick * .075 + (k > 1 ? 1.2 : 0)); mine.walks = true; mine.apart = 1.1; mine.drop = .12 + .02 * shove;
  const [x, , z] = build.spots[k], beside = sides.find(b => Math.abs(b - z - .5) < .05), row = build.storeys > 2 ? 4 : 2;
  if (k < row || beside !== undefined) { const at = beside ?? back; stand(x, at - .52, 0); R.set(x - .17, high, at); L.set(x + .17, high, at); mine.lean = .56 + .06 * shove; mine.nod = -.45; return; }
  // The pole goes past the man in front to the corner post, its butt against the shoulder.
  const D = build.storeys - 2; stand(s * .96, back - 1.27, 0); const head = v().set(s * (.97 + .07 * D), 1.5, -1.2 - .09 * D), butt = v().set(s * .96 - .2, 1.02, back - 1.39 + .03 * shove); R.lerpVectors(butt, head, .26); L.lerpVectors(butt, head, .5); mine.lean = .48 + .07 * shove; mine.nod = -.35; mine.twist = -.25; prop('pole', butt, head, .034);
}
/** Who can be shown at it: people of about a man's size. */
const REACH = .95;
/** What he does at a tick at the engine he mans, given his pose then and where his soles are. `turned` is how far the engine has swung round to its mark. */
export function workOf(r: Recording, idx: Index, b: BodyMeta, a: ArrayLike<number>, soles: Vector3, tick: number, tall: number, seed: number): Work | undefined {
  const code = floor(a[8] + 1e-3); if (code !== ANIM.crank && code !== ANIM.push && code !== ANIM.move) return; const fi = frameAt(r, tick);
  for (const e of idx.manned) {
    if (e.side !== b.side || !alive(e, tick) || !pose(r, e.slot, tick, fi, E)) continue; const dx = E[0] - soles.x, dz = E[2] - soles.z; if (dx * dx + dz * dz > 16) continue; const ground = E[1] - e.dims[1] / 2; if (Math.abs(ground - soles.y) > .5) continue;
    const type = e.type as EngineType, push = type === 'ram' || type === 'tower', lost = E[10] | 0; if (push !== (code === ANIM.push) && code !== ANIM.move || lost & 4 || lost & (type === 'ram' ? 2 : 1)) continue;
    Q.set(E[3], E[4], E[5], E[6]).normalize(); M.makeRotationFromQuaternion(Q).setPosition(T.set(0, -e.dims[1] / 2, 0).applyQuaternion(Q).add(S.set(E[0], E[1], E[2]))); BACK.copy(M).invert(); const p = T.copy(soles).applyMatrix4(BACK).clone();
    let k = -1, best = .8; (type === 'tower' ? towerBuild('tower', e.storeys).spots : SEATS(type, e.side!)).forEach((s, i) => { const d = hypot(s[0] - p.x, s[2] - p.z); if (d < best) { best = d; k = i; } }); if (k < 0) continue;
    const w = E[8] % 2, [left, age] = push ? [Infinity, Infinity] : shots(r, idx, e, tick);
    S.set(0, 0, 1).applyQuaternion(Q); const heading = atan2(S.x, S.z), turn = push ? 0 : idx.turn(e.id, tick, E[0], E[2], heading); M.multiply(BACK.makeRotationY(turn));
    mine.type = type; mine.seat = k; mine.on = [1, 1]; mine.lean = mine.drop = NaN; mine.apart = .5; mine.twist = mine.nod = mine.turn = mine.heave = mine.shade = 0; mine.walks = false; mine.n = 0; cord = false;
    if (type === 'catapult') catapult(k, w, left, age); else if (type === 'trebuchet') { const n = idx.aims.get(e.id)?.find(n => n.cast && Math.abs(n.fireAt - tick - left) < 1); trebuchet(k, w, left, age, tick, swingAt(r, idx, e.id, tick, w), n ? n.fireAt - n.tick - 4 : 32); } else if (type === 'ballista') { ballista(w, left, age, tick); const up = idx.tilt(e.id, tick); if (up) for (const h of [R, L]) { h.y -= .83; h.applyAxisAngle(X, -up); h.y += .83; } } else if (type === 'mangonel') mangonel(p, w, left, age, tick); else if (type === 'volley') volley(w, age, leverAt({ idx, body: e, tick }), tick);
    else if (type === 'ram') { const blows = idx.ramBlows.get(e.id) ?? [], i = since(blows, floor(tick) + 1) - 1, last = blows[i]?.tick ?? -Infinity; ram(k, w, tick - last, .28, tick, seed); } else tower(k, tick, towerLook('tower', e.storeys));
    for (const x of [R, L, mine.at]) x.applyMatrix4(M); for (let i = 0; i < mine.n; i++) { const q = mine.props[i]; q.a.applyMatrix4(M); if (q.kind === 'bolt') q.b.transformDirection(M); else q.b.applyMatrix4(M); } mine.yaw += heading + turn;
    // nobody is drawn further from where the battle has him than a step
    const ax = mine.at.x - soles.x, az = mine.at.z - soles.z, off = hypot(ax, az); if (off > REACH) { mine.at.x = soles.x + ax / off * REACH; mine.at.z = soles.z + az / off * REACH; } mine.at.y = soles.y;
    return mine;
  }
}
/** Where a hand was last drawn, and how firmly it held on. */
export interface Hands { right: Vector3; left: Vector3; on: [number, number] }
/** Takes his hands from one hold to the next no faster than hands move, and whatever hangs from them with them. */
export function follows(h: Work, o: Hands, ticks: number, snap: boolean, comes: boolean) {
  if (comes && !snap) { o.right.copy(h.right); o.left.copy(h.left); o.on[0] = o.on[1] = 0; }
  for (const [to, was, i] of [[h.right, o.right, 0], [h.left, o.left, 1]] as const) {
    if (snap) { was.copy(to); o.on[i] = h.on[i]; continue; } S.copy(to); T.subVectors(to, was); const d = T.length(), k = min(1, .085 * ticks / max(d, 1e-6)); was.addScaledVector(T, k); to.copy(was); h.on[i] = o.on[i] += clamp(h.on[i] - o.on[i], -.07 * ticks, .07 * ticks);
    if (k < 1) for (let n = 0; n < h.n; n++) { const p = h.props[n]; if (p.kind === 'rope') for (const e of [p.a, p.b]) if (e.distanceToSquared(S) < 1e-6) e.copy(to); }
  }
}
/** Where his hands are as seen from where he is drawn, for the pose. */
export function fits(h: Work, feet: Vector3, yaw: number, K: number) {
  S.copy(h.right).add(h.left).multiplyScalar(.5); h.high = (S.y - feet.y) / K; const x = S.x - feet.x, z = S.z - feet.z; h.far = (x * sin(yaw) + z * cos(yaw)) / K; h.side = (x * cos(yaw) - z * sin(yaw)) / K; h.bar.makeRotationFromQuaternion(Q.setFromAxisAngle(UP, yaw)).setPosition(S); return h;
}
/** The pose, over whatever he does otherwise. */
export function works(seed: number, tick: number, amp: number) {
  if (!now) return; const h = now, on = (h.on[0] + h.on[1]) / 2, breath = sin(tick * .03 + seed * 20), t = Number.isNaN(h.lean) ? mix(.05, bends(h.high, hypot(max(.1, h.far), h.side * .6), .5, .1, .15), on) + .06 * h.heave * on : h.lean + .012 * breath;
  const deep = Number.isNaN(h.drop) ? mix(.02, .04 + .15 * seg(t, .1, 1.2) + .02 * h.heave, on) : h.drop;
  J[GR] = J[GL] = J[TR] = 0; J[TP] = t; J[HY] = 0; J[TY] = h.twist + clamp(atan2(h.side, max(.3, h.far)), -.7, .7) * .5 * on; J[HP] = h.nod - (Number.isNaN(h.lean) ? .35 * t : 0) + .01 * breath; J[HW] = h.turn + (on < .5 ? .12 * sin(tick * .017 + seed * 40) : 0);
  if (!h.walks || amp < .12) crouch(deep, h.apart);
  J[RX] = J[LX] = mix(-.12, -t - .7, on); J[RE] = J[LE] = mix(-.35, -.5, on); J[RZ] = -.16; J[LZ] = .16;
  if (h.shade) { J[RX] = mix(J[RX], -1.95, h.shade); J[RE] = mix(J[RE], -2.35, h.shade); J[RZ] = mix(J[RZ], .16, h.shade); }
}
