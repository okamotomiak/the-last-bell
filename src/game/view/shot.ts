// Whoever an arrow kills: what it does to them as it lands, the step or two they still take, and which way they go down.
// The battle tips them over at once, and always the way they were walking. Here they are struck first and fall after that, and by the time they lie still both agree again on where.
// Everything follows from the recording and the tick, so a rewind shows the same death.
import { Quaternion, Vector3 } from 'three';
import { clamp, hash } from '../../sim/math.ts';
import { hulk } from '../../sim/roster.ts';
import { ANIM, HZ } from '../../sim/tune.ts';
import type { Wound } from '../../sim/wounds.ts';
import { POSE, frameAt, indexOf, pose, type Recording } from '../recording.ts';
import { sole } from './contact.ts';
import { floorUnder } from './creatureLimbs.ts';
import { ARMED, fateAt, masonry, type Fate } from './gore.ts';
import { HP, HW, HY, J, LA, LE, LH, LK, LX, LY, LZ, RA, RE, RH, RK, RX, RY, RZ, TP, TR, TY } from './people.ts';

const seg = (x: number, a: number, b: number) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** knees: he folds over it and sinks. back: it knocks him over backwards. spin: it turns him round by the shoulder. trip: the leg goes from under him. limp: through the head, and there is nobody left to stagger. */
export type Fall = 'knees' | 'back' | 'spin' | 'trip' | 'limp';
export interface Shot { fall: Fall; /** he comes to lie on his back, with his head where his feet would have been */ over: boolean; /** seconds he is still on his feet */ holds: number; /** metres it drives him back, before he goes down */ shoves: number; /** the way it travelled, as he sees it: 0 from behind */ yaw: number; /** 1 for his left, -1 for his right: the side it takes him on */ side: number; dead: boolean; seed: number; /** which way it drives him, in the world, and how far from where the battle has him he comes to lie, in metres */ way: number; lies: number; /** where he was as it struck */ x: number; z: number; /** the ground he comes to lie on */ floor: number; /** how far over he was already */ tips: number; /** the way he stood, and the way his head goes as he falls, when nothing is near that he could come to lie against */ faces: number; heads?: number; /** how far a blow from the side turns him round meanwhile */ turns: number; /** when and from where what he held leaves his hand */ lets?: Fate }

/** Seconds by which the drawn fall has caught up with the battle's. */
const CATCHES = 1.2;
/** Nobody whose body is not a man's, and nobody with a fall of their own. */
const OWN = new Set(['warg', 'dog', 'bear', 'zombear', 'golem', 'dornak', 'bowman', 'horseArcher', 'griffinKnight', 'reliefCavalry', 'necromancer', 'sapper', 'batSwarm', 'dwarf', 'vanguard']);
/** Run through or cut down by a man's weapon he falls the same way. What tears him apart, flattens him or sends him flying has a fall of its own. */
export const plain = (f: Fate) => !(f.flat || f.flung || f.half || f.maul || f.burst || f.swung || f.driven || f.hung || f.falls || f.fell || f.seat || f.neck !== undefined || f.off === 'head');
/** What an arrow does to somebody who stands on open ground. `clear`: there is room behind them. */
export function shotBy(w: Pick<Wound, 'part' | 'how' | 'yaw'>, type: string, seed: number, clear: boolean): Shot | undefined {
  if (w.how !== 'arrow' && w.how !== 'bolt' && w.how !== 'cut' || w.part === 'shield' || hulk(type) || OWN.has(type)) return;
  const r = (i: number) => hash(Math.round(seed * 9973), 60 + i), bolt = w.how !== 'arrow' /* as hard as that */, front = Math.cos(w.yaw) < -.5, dead = type === 'zombie', part = w.part, blade = w.how === 'cut', back = (odds: number) => front && clear && (blade /* or he falls into the arms of whoever did it */ || r(0) < odds);
  const side = part.endsWith('L') ? 1 : part.endsWith('R') ? -1 : r(1) < .5 ? 1 : -1, own = .85 + .3 * r(2);
  const [fall, over, holds, shoves]: [Fall, boolean, number, number] = part === 'head' ? ['limp', back(.8), .1, .1] : part.startsWith('leg') ? blade && back(1) ? ['spin', true, .1, .1] : ['trip', false, .13, 0] : part.startsWith('arm') ? ['spin', back(.65), .13, .16]
    : back(bolt ? .9 : .75) ? ['back', true, .13, .3] : ['knees', false, dead ? .2 : .24, front ? .2 : .1];
  return { fall, over, holds: holds * own, shoves: shoves * (bolt ? 1.6 : 1) * own, yaw: w.yaw, side, dead, seed, way: 0, faces: 0, turns: 0, x: 0, z: 0, floor: 0, tips: 0, lies: over ? .7 : 0 };
}
const cutDown = (r: Recording, id: string, down: number, by = '') => { const o = r.bodies[indexOf(r).slot.get(by) ?? -1], f = fateAt(r, id, down); return o?.kind === 'unit' && !o.animal && !hulk(o.type) && ARMED.has(o.type ?? '') && (!f || plain(f)); };
const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const known = new WeakMap<Recording, Map<string, { down: number; shot?: Shot }>>(), P = new Float32Array(POSE);
/** How far round he goes, in radians, so as not to fall through whoever stands or lies there. */
function clears(r: Recording, slot: number, tick: number, x: number, z: number, way: number) {
  const near: number[] = [], fi = frameAt(r, tick); for (const o of r.bodies) if (o?.kind === 'unit' && o.slot !== slot && pose(r, o.slot, tick, fi, P)) { const dx = P[0] - x, dz = P[2] - z; if (Math.hypot(dx, dz) < 2.4) near.push(dx, dz); }
  let best = 0, least = Infinity; if (near.length) for (const by of [0, .3, -.3, .6, -.6, .9, -.9, 1.3, -1.3]) { const s = Math.sin(way + by), c = Math.cos(way + by); let bad = Math.abs(by) * .15; for (let i = 0; i < near.length; i += 2) { const on = clamp(near[i] * s + near[i + 1] * c, .3, 1.8); bad += Math.max(0, .6 - Math.hypot(near[i] - on * s, near[i + 1] - on * c)); } if (bad < least - 1e-6) { least = bad; best = by; } }
  return best;
}
/** The battle's round body is pushed on through the crowd before it lies still. He comes down close to where he was struck: of how far it has come, in metres, he goes only this much, unless it is taken away altogether. */
export const strays = (d: number) => Math.min(d, .35 + 2 * Math.max(0, d - 1.4));
/** Puts what the battle has at x and z where it is drawn. */
export function near(s: Shot, at: { x: number; z: number }) { const dx = at.x - s.x, dz = at.z - s.z, d = Math.hypot(dx, dz), k = d > 1e-6 ? strays(d) / d : 1; at.x = s.x + dx * k; at.z = s.z + dz * k; }
export function shotOf(r: Recording, id: string): Shot | undefined {
  const ix = indexOf(r), down = ix.down.get(id), slot = ix.slot.get(id); if (down === undefined || slot === undefined) return;
  let all = known.get(r); if (!all) known.set(r, all = new Map()); let k = all.get(id); if (k?.down === down) return k.shot;
  all.set(id, k = { down }); const w = ix.wounds.get(id)?.findLast(w => w.last), b = r.bodies[slot]; if (!w || Math.abs(w.tick - down) > 3 || !b.type || !shotBy(w, b.type, 0, false) || w.how === 'cut' && !cutDown(r, id, down, w.by) || !pose(r, slot, down, frameAt(r, down), P)) return;
  // only on their feet and on level ground: from a wall, a ladder or a saddle the battle knows better
  const floor = sole(P, b.dims), code = Math.floor(P[8] + 1e-3), fx = 2 * (P[3] * P[5] + P[6] * P[4]), fz = 1 - 2 * (P[3] * P[3] + P[4] * P[4]); if (1 - 2 * (P[3] ** 2 + P[5] ** 2) < .9 || floor > .6 || code === ANIM.climb || code === ANIM.vault || code === ANIM.leap) return;
  const x = P[0], y = P[1], z = P[2], P0 = P[3], P2 = P[5], level = [-1.1, -.55, .55, 1.1].every(d => Math.abs(floorUnder(r, down, x + fx * d, z + fz * d, floor + .5) - floor) < .16);
  const clear = !masonry(r, x, y, z, down, true) && !r.bodies.some(o => o?.type === 'necromancer') /* they get up again from where the battle has them */, face = Math.atan2(fx, fz); let yaw = w.yaw, turns = 0;
  if (w.how === 'cut') { const by = ix.slot.get(w.by)!; if (pose(r, by, down, frameAt(r, down), P)) { const away = turned(Math.atan2(x - P[0], z - P[2]) - face); yaw = Math.abs(away) > 1.2 ? Math.PI : 0; turns = turned(away - yaw); } } // whichever way the edge goes, he goes down away from the man who holds it, over backwards or on his face
  if (level) k.shot = shotBy({ ...w, yaw }, b.type, hash(slot, 77), clear); if (k.shot) { k.shot.way = face + yaw + turns; k.shot.faces = face; k.shot.x = x; k.shot.z = z; k.shot.tips = Math.acos(clamp(1 - 2 * (P0 ** 2 + P2 ** 2), -1, 1)); k.shot.turns = clear ? turns : 0; if (clear) k.shot.heads = w.how === 'cut' ? k.shot.way : k.shot.over ? face + Math.PI + clamp(turned(yaw - Math.PI), -.5, .5) : face + .5 * (hash(slot, 79) - .5); if (clear) { const by = clears(r, slot, down, x, z, k.shot.heads!); k.shot.heads! += by; k.shot.way += by; k.shot.turns += by; } k.shot.floor = k.shot.over ? (floor + clamp(floorUnder(r, down, x + Math.sin(k.shot.way), z + Math.cos(k.shot.way), floor + .5), floor - .3, floor + .3)) / 2 : Infinity; const falls = k.shot.over ? .15 : .25, to = k.shot.heads !== undefined && (k.shot.over || turns) ? k.shot.heads : Math.atan2(fx, fz); /* his fist opens at the blow or as his knees give, and it comes down beside him when he does */ k.shot.lets = { tick: Math.round(down + (k.shot.over ? 5 : k.shot.holds * HZ) + 5 * hash(slot, 78)), yaw: k.shot.over ? w.yaw : 0, at: [x + Math.sin(to) * falls, floor, z + Math.cos(to) * falls, Math.atan2(fx, fz)], moats: r.scenario.moats?.length ? r.scenario.moats : undefined, walls: r.scenario.terrain?.filter(({ c, h }) => c[1] + h[1] > floor + .6 && Math.hypot(c[0] - x, c[2] - z) < Math.hypot(h[0], h[2]) + 3), flat: 0, slips: true, broken: {}, cues: [] }; }
  return k.shot;
}
/** Seconds into the battle's fall that are drawn t seconds after the blow. */
export const falling = (s: Shot, t: number) => Math.max(0, t - s.holds * (s.over ? .3 /* past his heels there is no holding him */ : 1) * (1 - seg(t, s.holds + .1, s.holds + CATCHES)));
/** Over backwards nothing breaks the fall, not even the knees: that much sooner he goes. */
export const sooner = (s: Shot, into: number) => s.over ? into + .2 * Math.min(1, into / .25) /* started by the blow, and from there no faster than he weighs */ : into + .17 * seg(into, .15, .65) /* the dead do not rest on their hands and knees */;
/** Seconds from the blow until he is seen to hit the ground: when topples() in deaths.ts has him all the way over. */
export function downAt(s: Shot) { const whole = (s.over ? .67 : .7) + .16 * hash(Math.round(s.seed * 9973), 23); for (let i = 1; i < 2 * HZ; i++) if (sooner(s, falling(s, i / HZ)) >= whole) return i / HZ; return 2; }
/** How far the whole of him jumps off the ground again as he hits it, in metres. */
const HOP = .07, HOPS = Math.sqrt(8 * HOP / 9.8);
export const bounces = (s: Shot, t: number) => { const on = t - downAt(s); return s.fall === 'knees' || on <= 0 || on >= HOPS ? 0 : 4.9 * on * (HOPS - on); };
/** How far it has driven him by then, in metres. He makes up for it as he falls. */
export const drives = (s: Shot, t: number) => s.shoves * (.55 * (1 - Math.exp(-Math.max(0, t) * 16)) + .45 * seg(t, .12, .32)) * (s.over ? 1 : 1 - seg(t, s.holds + .1, s.holds + CATCHES));
const UP = new Vector3(), AXIS = new Vector3(), OVER = new Quaternion();
/** How far over he is seen to be. The battle flings some over in a few ticks: he goes no faster than he would fall. */
function leans(s: Shot, t: number, tilt: number) { const by = Math.PI / 2 * clamp((sooner(s, falling(s, t)) - .24) / (s.over ? .44 + .14 * hash(Math.round(s.seed * 9973), 23) : .66), 0, 1) ** (s.over ? 1.7 : 2); if (!s.over) return Math.max(by, tilt); return Math.max(by, Math.min(tilt, t > downAt(s) ? tilt : by + s.tips + .05)); }
/** As far over as the battle has tipped him, but flat on his back or his face and away from what struck him: the battle's round body goes over any way it likes, often onto his side. */
export function laid(q: Quaternion, s: Shot, t = 0) { if (s.heads === undefined) return; UP.set(0, 1, 0).applyQuaternion(q); q.setFromAxisAngle(AXIS.set(Math.cos(s.heads), 0, -Math.sin(s.heads)), leans(s, t, Math.min(1.58, Math.acos(clamp(UP.y, -1, 1))) /* and all the way down, even where the battle has him leaning on the living and the dead around him */)).multiply(OVER.setFromAxisAngle(UP.set(0, 1, 0), s.faces + s.turns * seg(t, 0, .8 * downAt(s)))); }

/** What it does to him while he is on his feet, over whatever the fall has made of him already. `t` is in seconds since it struck. */
export function struck(s: Shot, t: number, upright: number) {
  const k = upright * seg(t, -.01, .04) * (1 - (s.over ? seg(t, .2, .48) : seg(t, s.holds + .02, s.holds + .22))); if (k <= 0) return;
  const set = (i: number, v: number, by = 1) => { J[i] = mix(J[i], v, k * by); }, c = Math.cos(s.yaw), q = s.side, r = (i: number) => hash(Math.round(s.seed * 9973), 80 + i), H = s.holds;
  // the blow itself: there on the second tick, and then he gives with it
  const hit = seg(t, -.01, .045) * (1 - seg(t, .13, .36)), late = seg(t, .03, .1) * (1 - seg(t, .2, .42)), soft = s.dead ? .75 : 1;
  const right = q < 0, X = right ? RX : LX, Z = right ? RZ : LZ, E = right ? RE : LE, X2 = right ? LX : RX, Z2 = right ? LZ : RZ, E2 = right ? LE : RE, Y2 = right ? LY : RY;
  if (s.fall === 'limp') { // the head goes with the arrow and takes the rest along
    set(HP, c * (.95 * hit + .5 * late)); set(HW, q * .4 * hit); set(TP, c * (.2 * hit + .18 * late)); set(TY, q * .2 * hit); set(HY, -.06 * late);
    for (const [x, z, e, n] of [[RX, RZ, RE, -1], [LX, LZ, LE, 1]]) { set(x, -.25 - .35 * late); set(z, n * (.2 + .4 * late)); set(e, -.35); } set(RK, .35); set(LK, .5); set(RH, -.15); set(LH, -.3); return;
  }
  if (s.fall === 'trip') { // the leg is swept away under him, and he pitches over it with his hands out
    const [h, kn, h2, k2] = right ? [RH, RK, LH, LK] : [LH, LK, RH, RK], go = seg(t, 0, .1); set(h, c < 0 ? .5 * go : -.7 * go); set(kn, 1.15 * go); set(h2, -.45 * go); set(k2, .75 * go); set(HY, -.09 * go);
    set(TP, .3 * go); set(TR, -q * .28 * go); set(TY, q * .35 * go); set(HP, -.3 * go); set(X, -1.1 * go); set(Z, q * .5 * go); set(E, -.5); set(X2, -1.5 * go); set(Z2, -q * .75 * go); set(E2, -.35); return;
  }
  // chest and belly go with it, the head and the arms stay behind and whip after them
  const spin = s.fall === 'spin' ? 1 : 0, clutch = (s.dead ? 0 : 1) * seg(t, .16, .16 + .5 * Math.max(.2, H - .1)), fold = s.fall === 'knees' ? .45 * seg(t, .08, .18) + .55 * seg(t, .12, H + .1) /* he does not get his height back */ : 0, wild = s.fall === 'back' ? seg(t, .06, .2) : 0;
  set(TP, soft * c * (spin ? .22 : s.over ? .24 : .3) * hit + .5 * fold - .04 * wild); set(HP, -c * .5 * hit * soft + c * .35 * late + .4 * fold - .2 * wild);
  set(TY, -c * q * ((spin ? .7 : .32) * hit + (spin ? .4 : .1) * late)); set(TR, -q * (spin ? .3 : .12) * hit + .06 * Math.sin(t * 17 + s.seed * 9) * (1 - hit)); set(HW, c * q * .5 * hit);
  // two short steps the way it drives him: which foot goes first is his own affair
  const gone = drives(s, Math.min(t, H - .08)) / .84, way = Math.sign(c) || 1, first = r(0) < .5; let dip = .05 * hit + .17 * fold;
  [[.05, .2, .8], [.21, .38, 1.35]].forEach(([up, down, at], i) => { const u = clamp((t - up) / (down - up), 0, 1), air = Math.sin(Math.PI * u), leg = first === !i, on = at * s.shoves / .84 * u * u * (3 - 2 * u) + (i ? .12 : -.06), fore = clamp(way * (on - gone), -.55, .55), bend = .2 + .85 * air + .5 * fold;
    set(leg ? RH : LH, -Math.asin(fore) - .5 * bend); set(leg ? RK : LK, bend); set(leg ? RA : LA, mix(.2 * air, clamp(Math.asin(fore) - .5 * bend, -.5, .5), seg(u, .5, 1))); dip = Math.max(dip, .84 * (1 - Math.cos(fore)) * (1 - air) + .03); });
  set(HY, -dip);
  // the arm on that side is flung out, the other hand goes to where it hurts. The dead feel nothing and only swing
  const out = Math.max(hit, late * .8, wild);
  if (s.dead) { set(X, mix(-.35, .55 * -c, out)); set(Z, q * (.15 + .55 * out)); set(E, -.25 - .3 * late); set(X2, mix(-.35, -.7, out)); set(Z2, -q * (.12 + .3 * out)); set(E2, -.3); return; }
  set(X, mix(-.3, spin ? .85 : -.95, out) - .5 * wild); set(Z, q * (.2 + (spin ? .7 : .8) * out)); set(E, -.35 - .45 * late);
  set(X2, mix(-.95 * out - .1, -.7, clutch)); set(Z2, -q * mix(.2 + .6 * out, spin ? -.34 : -.12, clutch)); set(E2, mix(-.5, spin ? -1.5 : -2.02, clutch)); set(Y2, -q * .8 * clutch);
}

/** No two lie alike, and nobody lies straight: a knee stays up or falls out to the side, the hips are twisted, an arm comes down after the rest of him. `down` is how flat he is. */
export function sprawls(s: Shot, t: number, down: number) {
  if (down <= 0) return; const r = (i: number) => hash(Math.round(s.seed * 9973), 100 + i), right = r(0) < .5, n = right ? -1 : 1, on = t - downAt(s), flop = down * seg(on, -.08, .1), [h, k, h2, k2] = right ? [RH, RK, LH, LK] : [LH, LK, RH, RK], c = s.over ? 1 : -1, limp = 1 - .7 * r(8) * seg(on, .08, .55); /* the knee that stood up sinks */
  J[k] += down * limp * (s.over ? .55 + .55 * r(1) : .5 + .5 * r(1)); J[h] -= down * limp * (s.over ? .3 + .3 * r(1) : 0); J[k2] += down * .15 * r(2); J[h2] -= down * c * .06 * r(2);
  J[TY] += n * down * (.16 + .16 * r(3)); J[TR] += n * down * .1; J[HW] += n * down * .3 * r(4); if (s.over) J[HP] -= .32 * down * (1 - Math.sin(Math.PI * clamp(on / .2, 0, 1)) * .9); // the head knocks on the ground last
  if (s.over) for (const [i, n] of [[RE, 6], [LE, 7]]) { const k = .85 * down * seg(on, -.06, .16), s = i === RE ? -1 : 1; J[i] = mix(J[i], -.2 - .4 * r(n), k); const [x, z] = s < 0 ? [RX, RZ] : [LX, LZ]; J[x] = mix(J[x], -.05 - .2 * r(n + 2), k * .7); J[z] = mix(J[z], s * (.35 + .6 * r(n + 4)), k * .7); } // nothing holds a forearm up any more
  const [z, e] = right ? [LZ, LE] : [RZ, RE]; J[z] += (right ? 1 : -1) * .35 * r(5) * flop; J[e] -= .4 * (1 - flop) * down;
}
