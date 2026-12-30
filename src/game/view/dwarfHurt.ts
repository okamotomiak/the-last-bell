// What a blow does to a dwarf who lives through it, and which way he goes down from one that he does not. He is short, broad and heavy: he gives way at the knees and the hips the way he was struck, takes a short step if it was hard, and is back on guard within the second.
// All of it is read from the wounds, the exchanges and the falls of the recording, so a jump in the replay shows the same as playing up to there.
import * as T from 'three';
import { ANIM, HZ, QS, STRIDE } from '../../sim/tune.ts';
import type { Wound } from '../../sim/wounds.ts';
import { frameAt, indexOf, pose, POSE, since, type Recording } from '../recording.ts';
import { hash } from '../../sim/math.ts';
import { bends, place, sway, type Limbs } from './dwarfBlows.ts';
import type { Way } from './dwarfFalls.ts';

const { sin, cos, min, max, PI, exp } = Math, seg = (x: number, a: number, b: number) => { const u = min(1, max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); }, wrap = (a: number) => Math.atan2(sin(a), cos(a));
const a = new Float32Array(POSE), b = new Float32Array(POSE), heading = (p: Float32Array) => Math.atan2(2 * (p[3] * p[5] + p[4] * p[6]), 1 - 2 * (p[3] ** 2 + p[4] ** 2));
/** One blow he still feels: seconds since, which way it went in the yard, how hard it was, 1 for a man's axe, where it got him, and whether he stopped it. */
export interface Felt { age: number; way: number; hard: number; part: string; stopped: boolean }
/** Seconds until nothing is left of one. */
const LASTS = .95;
const HARD: Record<string, number> = { troll: 2.1, golem: 2.2, siegeGiant: 2.2, dornak: 2.2, zombear: 1.4, warg: 1.05, knight: 1.15, blackKnight: 1.15, orc: 1.15, axeman: 1.05, captain: 1.05, reliefCavalry: 1.2, vanguard: 1.1, zombie: .45, dog: .5, stealthGrappler: .7 };
/** Every blow of the last second, the oldest first. A wound tells the way it went by itself, one that he stopped by where the other one stood. */
export function feels(r: Recording, slot: number, tick: number): Felt[] {
  const out: Felt[] = [], ix = indexOf(r), id = r.bodies[slot]?.id, wounds = ix.wounds.get(id) ?? [], from = tick - LASTS * HZ, type = (s: number | undefined) => s === undefined ? undefined : r.bodies[s];
  for (const w of wounds) if (!w.old && !w.last && w.how !== 'burn' && w.tick <= tick && w.tick > from && pose(r, slot, w.tick, frameAt(r, w.tick), a)) { const by = type(ix.slot.get(w.by)); out.push({ age: (tick - w.tick) / HZ, way: heading(a) + w.yaw, hard: w.how === 'arrow' ? .5 : w.how === 'bolt' ? .85 : w.how === 'spike' ? .6 : by?.kind === 'unit' ? HARD[by.type ?? ''] ?? .85 : 1.5, part: w.part, stopped: w.part === 'shield' }); }
  for (let i = since(ix.exchanges, from); i < ix.exchanges.length && ix.exchanges[i].tick <= tick; i++) {
    const e = ix.exchanges[i]; if (e.to !== slot || e.tick <= from || e.result === 'windup' || e.result === 'chop' || e.result === 'grapple' || e.result === 'hit' && wounds.some(w => !w.old && Math.abs(w.tick - e.tick) < 3)) continue;
    if (!pose(r, slot, e.tick, frameAt(r, e.tick), a) || !pose(r, e.from, e.tick, frameAt(r, e.tick), b)) continue; const by = type(e.from); out.push({ age: (tick - e.tick) / HZ, way: Math.atan2(a[0] - b[0], a[2] - b[2]), hard: (HARD[by?.type ?? ''] ?? .85) * (e.bash ? 1.25 : 1) * (e.result === 'evade' ? .75 : 1), part: 'body', stopped: e.result !== 'hit' });
  }
  return out.sort((x, y) => y.age - x.age);
}
/** How far he has given way to it: there in a twelfth of a second, held for a moment, and slowly back again. */
const given = (f: Felt) => f.stopped ? seg(f.age, 0, .075) * (1 - seg(f.age, .1, .42)) : seg(f.age, 0, .085) * (1 - seg(f.age, .16, .55 + .2 * min(1.2, f.hard)));
/** How much of a blow his own clip shows: that one throws him straight back. */
export const reeled = (f: Felt, yaw: number) => f.stopped || f.hard < .4 ? 0 : seg(-cos(f.way - yaw), .2, .8) * seg(f.age, 0, .06) * (1 - seg(f.age, .36, .6));
/** How far he has let go of his guard. */
export const shaken = (felt: readonly Felt[]) => min(1, felt.reduce((s, f) => s + (f.stopped ? .15 : .85) * given(f) * min(1, f.hard), 0));

/** Whether he is on his feet and his own master, not on a cable or somebody's back: how much of the last sixth of a second. */
export function planted(r: Recording, slot: number, tick: number) {
  const LONG = 10; let sum = 0, end = tick; for (let i = frameAt(r, tick); i >= 0 && end > tick - LONG && slot < r.frames[i].n; i--) { const from = max(r.frames[i].tick, tick - LONG), code = Math.floor(r.frames[i].xf[slot * STRIDE + 8] * 2 / QS + 1e-3); if (code === ANIM.strike || code === ANIM.move || code === ANIM.carry || code === ANIM.throw || code === ANIM.cower) sum += max(0, end - from); end = min(end, from); }
  return seg(sum / LONG, 0, 1);
}
const axis = new T.Vector3(), by = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), feet = [new T.Vector3(), new T.Vector3()], soles = [new T.Quaternion(), new T.Quaternion()];
/** Lays the blows he feels over whatever he is doing. yaw: the way he is drawn. clip: how much of a blow from the front his own clip shows already. arms: how free they are, 0 with a barrel in them. */
export function givesWay(l: Limbs, felt: readonly Felt[], yaw: number, all: number, clip: number, arms: number) {
  if (all < .002 || !felt.length) return; const { q, at, id } = l; let x = 0, z = 0, low = 0, stepX = 0, stepZ = 0, high = 0, headX = 0, headZ = 0, turn = 0, stopX = 0, stopZ = 0; const knock = { armL: [0, 0], armR: [0, 0] } as Record<string, number[]>, knee = { legL: 0, legR: 0 } as Record<string, number>;
  for (const f of felt) {
    const way = f.way - yaw, sx = sin(way), sz = cos(way), g = given(f) * f.hard * all, k = g * (1 - .55 * clip * reeled(f, yaw)), lean = f.stopped ? .45 : 1;
    x += sx * k * lean; z += sz * k * lean * (sz > 0 ? 1.45 : 1) /* from behind he pitches forward: nothing holds him there */; low += g * (f.stopped ? .55 : 1) * (f.part[0] === 'l' ? 1.7 : 1);
    if (f.stopped) { const rings = 1 + .5 * exp(-f.age * 9) * sin(f.age * 55); stopX += sx * g * rings; stopZ += sz * g * rings; }
    // His head is left behind by the jolt and then goes along with it.
    const whip = f.hard * all * (f.stopped ? .3 : f.part === 'head' ? 2 : 1) * (given(f) * 1 - 1.3 * seg(f.age, 0, .05) * (1 - seg(f.age, .05, .17))); headX += sx * whip; headZ += sz * whip;
    if (!f.stopped) { if (knock[f.part]) { knock[f.part][0] += sx * g; knock[f.part][1] += sz * g; } if (f.part in knee) knee[f.part] += g; turn += (f.part === 'armL' || f.part === 'legL' ? 1 : f.part === 'armR' || f.part === 'legR' ? -1 : .4 * Math.sign(sx || 1)) * -sz * g; }
    // A hard one costs him a step: the boot on the side he is driven to goes out, stands there and comes back.
    const s = (f.stopped ? .3 : 1) * max(0, f.hard - .35) * all, out = seg(f.age, .03, .16) * (1 - seg(f.age, .5, .85)); stepX += sx * s * out; stepZ += sz * s * out; high += s * (sin(PI * min(1, max(0, (f.age - .03) / .13))) + .8 * sin(PI * min(1, max(0, (f.age - .5) / .35))));
  }
  const soft = (u: number, v: number, most: number): [number, number] => { const L = Math.hypot(u, v), k = L > 1e-6 ? most * Math.tanh(L / most) / L : 1; return [u * k, v * k]; };
  [x, z] = soft(x, z, 2.3); [stepX, stepZ] = soft(stepX, stepZ, 1); [headX, headZ] = soft(headX, headZ, 2); [stopX, stopZ] = soft(stopX, stopZ, 1.4); low = Math.tanh(low / 1.6) * 1.6; turn = Math.tanh(turn); x *= .8 + .2 * arms; z *= .8 + .2 * arms; turn *= .7 + .3 * arms; // the barrel before him steadies him
  for (const [k, s] of ['L', 'R'].entries()) { feet[k].copy(at[id['foot' + s]]); soles[k].copy(q[id['foot' + s]]); }
  const tips = (j: string, u: number, v: number, by1: number) => { const L = Math.hypot(u, v); if (L > 1e-5) sway(l, id[j], by.setFromAxisAngle(axis.set(v / L, 0, -u / L), L * by1)); };
  at[0].x += .075 * x; at[0].z += .085 * z; at[0].y -= .055 * low;
  tips('spine', x, z, .2); tips('chest', x, z, .1); sway(l, id.spine, by.setFromAxisAngle(Y, .22 * turn)); tips('neck', headX, headZ, .1); tips('head', headX, headZ, .12);
  // What hangs on him is late.
  tips('tail1', headX - 1.6 * x, headZ - 1.6 * z, .2); tips('beard1', headX - x, headZ - z, .1);
  if (arms) { for (const s of ['L', 'R']) { const [u, v] = knock['arm' + s]; tips('upper' + s, u + .25 * x, v + .25 * z, .5 * arms); tips('fore' + s, u, v, .3 * arms); if (stopX || stopZ) { tips('upper' + s, stopX, stopZ, .2 * arms); tips('fore' + s, stopX, stopZ, .22 * arms); } } }
  place(l);
  // The boots stay where they are, but for the step.
  const side = seg(stepX / .3, -1, 1), back = Math.abs(stepZ) > 0 ? 1 : 0; for (const [k, s] of ['L', 'R'].entries()) {
    const share = .25 + .75 * (s === 'L' ? side : 1 - side), foot = feet[k]; foot.x += .15 * stepX * share; foot.z += .17 * stepZ * share * back; foot.y += .05 * min(1, high) * (2 * share - .5 > 0 ? share : 0); foot.y += .02 * min(1, knee['leg' + s]);
    bends(l, id['thigh' + s], id['shin' + s], id['foot' + s], foot, soles[k], 1);
  }
}

/** The way he goes down: which clip, seconds from the blow until he lies still, and how far he is turned meanwhile so that he falls the way the blow went. from: how far he was down already when he died. */
export interface Fall { way: Way; lasts: number; turn: number; from: number; /** the way he was drawn as it began */ yaw?: number; /** and the tick it began */ at?: number }
const PLAIN: Fall = { way: 'Death', lasts: 1.5, turn: 0, from: 0 }, BIG = /^(troll|golem|siegeGiant|dornak|zombear)$/, CHOPS = /^(knight|orc|axeman|captain|reliefCavalry|vanguard|demolitionist)$/;
/** What a last blow does to him. `key` is any number that belongs to it. */
export function fallFrom(w: Pick<Wound, 'part' | 'how' | 'yaw'> | undefined, by: { kind?: string; type?: string } | undefined, why: string, key: number): Fall {
  if (!w || w.how === 'burn' || w.how === 'spike') return PLAIN;
  const yaw = wrap(w.yaw), hard = w.how === 'blow' && !!by && (by.kind !== 'unit' || BIG.test(by.type ?? '')) || w.how === 'bolt' && by?.kind === 'engine' && by.type !== 'volley', chop = w.how === 'cut' && CHOPS.test(by?.type ?? '');
  // Whoever loses his head to a blade sinks on his knees where he stands, and then goes on his face.
  if (!hard && (w.part === 'head' && w.how === 'cut' || /^Beheaded/.test(why))) return PLAIN;
  const side = Math.abs(yaw) > PI * .27 && Math.abs(yaw) < PI * .73, leg = !hard && w.part[0] === 'l'; let way: Way, goes: number;
  if (side || leg) { const left = side ? yaw > 0 : w.part === 'legL'; way = left ? hard ? 'Down_L_Hard' : 'Down_L' : hard ? 'Down_R_Hard' : 'Down_R'; goes = left ? PI / 2 : -PI / 2; }
  else if (Math.abs(yaw) > PI / 2) { if (!hard && hash(key, 41) < (chop ? .2 : .4)) return PLAIN; /* one in a few only sinks down */ way = hard ? 'Down_Back_Hard' : 'Down_Back'; goes = PI; }
  else { if (!hard && !chop) return PLAIN; way = 'Down_Face_Hard'; goes = 0; }
  return { way, lasts: hard ? .85 : way === 'Down_Face_Hard' ? 1 : chop ? 1.15 : 1.35, turn: side || !leg ? wrap(yaw - goes) * .9 : 0, from: 0 };
}
/** Cut in half: the upper half goes off with the blade, `yaw` round from the way he faces, and his legs sink under it on their own, the other way. */
export function halves(yaw: number): { top: Fall; legs: Fall } {
  yaw = wrap(yaw); const side = Math.abs(yaw) > PI * .3 && Math.abs(yaw) < PI * .7, goes = side ? Math.sign(yaw) * PI / 2 : Math.abs(yaw) > PI / 2 ? PI : 0, way: Way = side ? yaw > 0 ? 'Down_L_Hard' : 'Down_R_Hard' : goes ? 'Down_Back_Hard' : 'Down_Face_Hard';
  return { top: { way, lasts: .62, turn: wrap(yaw - goes), from: 0 }, legs: { way: goes === PI || side ? 'Death' : 'Down_Back', lasts: 1.05, turn: 0, from: 0 } };
}
/** A club can have the battle's upright body flat in a few ticks. He is heavier than that: it takes him a third of a second at least. */
export const caught = (f: Fall, tick: number) => f.at === undefined ? 1 : seg((tick - f.at) / HZ, 0, .34);
const kept = new WeakMap<Recording, Map<string, Fall>>();
/** How the battle tells of one whom a giant pulled off his feet, see takedown.ts. */
const HAULED = 'Hauled off his feet';
/** The fall he is in or was in last, alive or dead. Whoever dies on the ground stays as he lies. */
export function fallAt(r: Recording, slot: number, tick: number, tilt: (a: Float32Array) => number, over: (tips: number) => number, faces: (tick: number) => number): Fall {
  const ix = indexOf(r), id = r.bodies[slot].id; let at = -1, last: Fall = PLAIN;
  for (let i = since(r.events, tick + 1); i-- > 0;) { const e = r.events[i]; if (e.id === id && (e.type === 'fall' || e.type === 'down')) { const k = `${id} ${e.tick}`; let all = kept.get(r); if (!all) kept.set(r, all = new Map()); const had = all.get(k); if (had) { last = had; at = e.tick; break; }
    const tips = pose(r, slot, e.tick - 1, frameAt(r, e.tick - 1), a) ? tilt(a) : 0, lies = tips > .12, w = ix.wounds.get(id)?.findLast(w => !w.old && w.tick <= e.tick && w.tick > e.tick - 4), s = ix.slot.get(w?.by ?? e.other ?? ''), from = s === undefined ? undefined : r.bodies[s]; const at0 = pose(r, slot, e.tick, frameAt(r, e.tick), a) ? heading(a) : 0, yaw = faces(e.tick - 1); let way = w && at0 + w.yaw;
    // Thrown down without a mark: away from whatever did it.
    if (!w && from && pose(r, s!, e.tick, frameAt(r, e.tick), b) && Math.hypot(a[0] - b[0], a[2] - b[2]) > .1) way = Math.atan2(a[0] - b[0], a[2] - b[2]) + (e.inferred?.startsWith(HAULED) ? PI : 0); // or towards it, on the end of a cable
    last = lies && e.tick > 1 ? fallAt(r, slot, e.tick - 1, tilt, over, faces) : { ...fallFrom(way === undefined ? undefined : { part: w?.part ?? 'body', how: w?.how ?? 'blow', yaw: way - yaw }, from, e.inferred ?? '', e.tick * 31 + slot), yaw, at: e.tick }; last = { ...last, from: e.type === 'down' && lies ? over(tips) * caught(last, e.tick) : 0 }; all.set(k, last); at = e.tick; break; } }
  return at < 0 ? PLAIN : last;
}
