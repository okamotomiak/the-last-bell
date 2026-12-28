// Two bears against each other, or a bear or a dog and a warg (sim/bearDuel.ts), drawn from the long fight both animated files share. The warg itself is drawn in wargDuel.ts. Every beat of theirs is a stretch of it, laid on the yard where the cue says, so paws, teeth
// and backs stay together as they were made. From one beat to the next both go on moving in the old one while they slide into the new one, and a paw that has to come down elsewhere is lifted there.
import { MathUtils, Quaternion, Vector3 } from 'three';
import { beatAt, DUEL, HOUND, PACK, placeOf } from '../../sim/bearDuel.ts';
import { type Long, longOf, PACKS } from '../../sim/packFight.ts';
import type { Exchange } from '../../sim/tune.ts';
import type { Index } from '../recording.ts';
import type { BeastRig } from './beastRig.ts';
import type { Fate } from './gore.ts';
import { mendBear, paced, shaken } from './wargMend.ts';

const { smoothstep: s, clamp } = MathUtils, WIDE = 76;
/** Where the loins are, how hips, chest, neck and head are turned, the jaw, the four paws with heel and toes, the ways of elbows and knees, how the paws are turned, and the shoulder blades. All of it in the yard, not from the bear. */
export type Shape = Float64Array;
export interface Bout { /** while it only comes in or goes: since which tick, and which way the fight had it look then */ since?: { tick: number; heading: number }; shape: Shape; /** how much of it shows */ w: number; /** its belly is up */ under: boolean; /** the row of the long fight */ row: number; /** the long fight it is of */ F: Long; /** the first row of the beat in which it is meant to die */ last: number }
interface Pack { /** the bear or the dog */ lone: Float32Array[]; rows: Float32Array; wide: number; joints: string[]; parents: number[]; /** in the sculpt */ rest: Vector3[]; /** from the joint each hangs on */ link: Vector3[]; size: number; off: number; own: number[]; onto: number[] }
const packs = new Map<Long, Pack>(), asked = new Map<Long, Promise<void>>(), herds = new Map<Long, Float32Array[]>(), hulks = new Map<Long, Float32Array>(); let rows: Float32Array[] | undefined, ready: Promise<void> | undefined;
/** The long fight is only fetched once there are two bears to fight it. Until it is there they stand and swipe like any bear. */
export const loadFight = () => ready ??= import('./fight-data.ts').then(({ FIGHT, ROWS, SCALE }) => {
  rows = unpack(FIGHT, ROWS, SCALE);
}).catch(e => { ready = undefined; console.warn('No bear fight', e); });
/** Which of those in a long fight somebody is: the first or the second, or one of up to four dogs and the beast. */
const partOf = (d: Exchange, slot: number) => d.beat?.pack === undefined ? +(d.to === slot) : d.to === slot ? 4 : d.beat.pack;
const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function unpack(data: string, n: number, SCALE: number[]) {
  const raw = new Int16Array(bytes(data).buffer); let o = 0;
  return Array.from({ length: raw.length / n / WIDE }, () => { const out = new Float32Array(n * WIDE); for (let c = 0; c < WIDE; c++) for (let i = 0, v = 0; i < n; i++) out[i * WIDE + c] = (v += raw[o++]) / SCALE[c]; return out; });
}
/** The same for a bear, or a dog, and a warg. */
export function loadPack(F: Long = PACK) {
  let p = asked.get(F); if (!p) asked.set(F, p = Promise.all([F === PACKS.warg ? import('./warg-pack-data.ts') : F === HOUND ? import('./dog-fight-data.ts') : import('./warg-fight-data.ts'), import('./warg-bones.ts')]).then(([d, k]) => {
    const { cols, still, data } = d.WARG, raw = new Int16Array(bytes(data).buffer), wide = 3 + k.JOINTS.length * 4, out = new Float32Array(d.ROWS * wide); let o = 0;
    for (const [c, v] of still) for (let i = 0; i < d.ROWS; i++) out[i * wide + c] = v; for (const c of cols) for (let i = 0, v = 0; i < d.ROWS; i++) out[i * wide + c] = (v += raw[o++]) / d.UNIT;
    packs.set(F, { lone: 'LONE' in d ? d.LONE.map(l => spread(l, d.ROWS, d.SCALE)) : unpack(d.FIGHT, d.ROWS, d.SCALE), rows: out, wide, joints: k.JOINTS, parents: k.PARENTS, rest: k.JOINTS.map((_, j) => new Vector3().fromArray(k.REST, j * 3)), link: k.JOINTS.map((_, j) => new Vector3().fromArray(k.LINK, j * 3)), size: k.SIZE, off: k.OFF, own: k.OWN, onto: k.ONTO });
  }).catch(e => { asked.delete(F); console.warn('No fight with a warg', e); })); return p;
}
export const wargRows = (F: Long = PACK) => packs.get(F);
/** Rows of one animal of which only the columns that change were kept. */
function spread({ cols, still, data }: { cols: number[]; still: number[][]; data: string }, n: number, SCALE: number[]) {
  const raw = new Int16Array(bytes(data).buffer), out = new Float32Array(n * WIDE); let o = 0; for (const [c, v] of still) for (let i = 0; i < n; i++) out[i * WIDE + c] = v / SCALE[c]; for (const c of cols) for (let i = 0, v = 0; i < n; i++) out[i * WIDE + c] = (v += raw[o++]) / SCALE[c]; return out;
}
/** How many numbers a row of a troll or a giant has, see Gait.act. */
export const HULK = 89;
export const hulkRows = (F: Long) => hulks.get(F);
/** And for a pack of dogs and a bear, or a troll or a giant. */
export function loadHerd(F: Long) {
  let p = asked.get(F); if (!p) asked.set(F, p = (F === PACKS.troll ? import('./troll-pack-data.ts') : F === PACKS.giant ? import('./giant-pack-data.ts') : import('./bear-pack-data.ts')).then(d => {
    herds.set(F, d.LONE.map(l => spread(l, d.ROWS, d.SCALE))); if (!('HULK' in d)) return;
    const { cols, still, data } = d.HULK, raw = new Int16Array(bytes(data).buffer), out = new Float32Array(d.ROWS * HULK); let o = 0; for (const [c, v] of still) for (let i = 0; i < d.ROWS; i++) out[i * HULK + c] = v; for (const c of cols) for (let i = 0, v = 0; i < d.ROWS; i++) out[i * HULK + c] = (v += raw[o++]) / d.UNIT; hulks.set(F, out);
  }).catch(e => { asked.delete(F); console.warn('No fight of a pack', e); })); return p;
}

const q = new Quaternion(), turn = new Quaternion(), up = new Vector3(0, 1, 0), v = new Vector3(), row = new Float64Array(WIDE);
/** Turns everything in a shape that has a heading, from one ground to another. */
function face(out: Shape, yaw: number) {
  turn.setFromAxisAngle(up, yaw); for (let k = 0; k < 4; k++) { q.fromArray(out, 3 + k * 4).premultiply(turn).toArray(out, 3 + k * 4); q.fromArray(out, 52 + k * 4).premultiply(turn).toArray(out, 52 + k * 4); v.fromArray(out, 40 + k * 3).applyQuaternion(turn).toArray(out, 40 + k * 3); }
  for (const o of [68, 72]) q.fromArray(out, o).premultiply(turn).toArray(out, o);
}
/** From the brown bear's shoulder and hip to its paws. The zombie bear's own are set wider: with those its arms would fold up into its chest where the brown one boxes. */
const ARM = new Vector3(-.01, 0, .04), LEG = new Vector3(.05, 0, .04);
/** One of the two at a row of the long fight, with this rig's own bones, on that ground. */
function shape(R: Float32Array, rig: BeastRig, second: boolean, at: number, place: { x: number; z: number; yaw: number }, out: Shape, herd = false, swing = 0) {
  const x = clamp(at, 0, R.length / WIDE - 1.001), i = Math.floor(x), f = x - i, yaw = place.yaw + (second ? -1 : 1) * Math.PI / 2, sin = Math.sin(yaw), cos = Math.cos(yaw);
  for (let c = 0; c < WIDE; c++) row[c] = R[i * WIDE + c] + (R[(i + 1) * WIDE + c] - R[i * WIDE + c]) * f; if (R === packs.get(PACK)?.lone[0]) mendBear(x, row, swing); out.set(row);
  const put = (o: number, rest: Vector3) => { const a = row[o] + rest.x, b = row[o + 2] + rest.z; out[o] = place.x + a * cos + b * sin; out[o + 2] = place.z - a * sin + b * cos; };
  put(0, rig.rest[rig.id.spine2]); rig.limbs.forEach((l, k) => { put(20 + k * 5, herd && rig.kind === 'zombear' ? v.copy(rig.rest[l.ids[l.front ? 1 : 0]]).add(l.front ? ARM : LEG).setX(rig.rest[l.ids[l.front ? 1 : 0]].x + l.side * (l.front ? ARM : LEG).x) : rig.rest[l.ids[l.front ? 4 : 3]]); out[21 + k * 5] = Math.max(0, row[21 + k * 5]); }); face(out, yaw);
  // The two backs are not alike: the brown bear's is flatter, so in the other's part it lies lower.
  if (rig.kind !== 'dog' && second === (rig.kind === 'bear')) out[1] += (second ? -.055 : .055) * s(-belly(out), .5, .95); return out;
}
/** Which way a turn looks that stands at o in a row. */
export const headingOf = (a: ArrayLike<number>, o: number) => Math.atan2(2 * (a[o] * a[o + 2] + a[o + 3] * a[o + 1]), 1 - 2 * (a[o] ** 2 + a[o + 1] ** 2));
/** How far somebody still has to turn, by the same way round as when they set out: half round, the shorter one may change from tick to tick. */
export const roundTo = (left: number, first: number) => { const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x)), mid = wrap(first) / 2; return mid + wrap(left - mid); };
const belly = (a: Shape) => 1 - 2 * (a[3] * a[3] + a[5] * a[5]);
const dot = (a: Shape, b: Shape, o: number) => a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3], TURNS = [3, 7, 11, 15, 52, 56, 60, 64, 68, 72];
/** Goes from one shape to another. sided: which way round each turn goes has been settled.
    A paw that stands and has to come down elsewhere steps there, one of each pair after the other; one in the air goes along with the body. */
export function blend(a: Shape, b: Shape, u: number, sided = false) {
  const w = s(u, 0, 1), mix = (o: number, n: number, w: number) => { let d = 1; if (n === 4 && !sided) d = dot(a, b, o); for (let c = 0; c < n; c++) a[o + c] += (b[o + c] * (d < 0 ? -1 : 1) - a[o + c]) * w; };
  for (let k = 0; k < 4; k++) { const o = 20 + k * 5, far = Math.hypot(b[o] - a[o], b[o + 2] - a[o + 2]), stands = 1 - s(Math.max(a[o + 1], b[o + 1]), .05, .3), t = u + (clamp((u - (k % 3 ? .3 : 0)) / .7, 0, 1) - u) * stands; mix(o, 5, s(t, 0, 1)); a[o + 1] += Math.min(.24, far * .55) * Math.sin(Math.PI * t) * stands; mix(52 + k * 4, 4, s(t, 0, 1)); mix(3 + k * 4, 4, w); mix(40 + k * 3, 3, w); }
  mix(0, 3, w); mix(19, 1, w); mix(68, 4, w); mix(72, 4, w); return a;
}
const old = new Float64Array(WIDE), old0 = new Float64Array(WIDE), new0 = new Float64Array(WIDE);
/** The beat somebody is in at a tick, the one it still comes out of, and whether they have parted. until: only what was before that counts. */
export function cues({ duels }: Index, slot: number, tick: number, until = Infinity) {
  let part: Exchange | undefined, e: Exchange | undefined, was: Exchange | undefined;
  for (let i = duels.length - 1; i >= 0; i--) {
    const d = duels[i]; if (d.tick > tick || d.from !== slot && d.to !== slot || d.bear === 'duel' && d.tick > until) continue;
    if (d.bear === 'part') { if (e) break; part = d; continue; }
    if (!e) { e = d; if (tick - d.tick >= DUEL.join) break; } else { if (d.tick === e.tick) continue; /* the same beat, told of another dog */ if (d.start === e.start) was = d; break; }
  }
  return { e, was, part };
}
/** A bear and a warg are shown some rows at a pace of their own, see wargMend.ts. */
const paceOf = (d: Exchange, row: number) => longOf(d) === PACK ? paced(row) : row;
/** How far a warg is being swung about in the bear's teeth. */
export const swungBy = (d: Exchange, tick: number) => longOf(d) === PACK ? shaken(d.beat!.at + (tick - d.tick) * DUEL.rate) : 0;
/** The row a beat has come to. One of a warg's fight stands still at its end, for the next lies on other ground. */
export const rowOf = (d: Exchange, tick: number, freeze = Infinity) => Math.min(paceOf(d, d.beat!.at + (tick - d.tick) * DUEL.rate), freeze, longOf(d).apart ? longOf(d).CUTS[beatAt(d.beat!.at, longOf(d)) + 1] - 1 : Infinity);
/** Whether somebody who died at a tick did so in the last hold of a fight with a warg, as the one who was meant to. */
export function doomed(idx: Index, slot: number, down: number) { const { e } = cues(idx, slot, down); return !!e?.beat?.warg && beatAt(e.beat.at, longOf(e)) === longOf(e).holds[e.to === slot ? 0 : 1]; }
/** What is torn off in such a fight comes off one that lies or rears: it flies from where its raw end is drawn, away from the body. */
export function flung(idx: Index, slot: number, f: Fate, end: Vector3, body: Vector3) {
  const { e, part } = cues(idx, slot, f.tick); if (!e || part || !f.at || !f.size) return; const [x, y, z, face] = f.at, dx = end.x - x, dz = end.z - z, sin = Math.sin(face), cos = Math.cos(face);
  f.from = [cos * dx - sin * dz, sin * dx + cos * dz]; f.up = Math.max(.1, end.y - y) / f.size; f.yaw = Math.atan2(end.x - body.x, end.z - body.z) - face;
  // A dog stands right before the warg it tears: there it flies off to the side.
  if (e.beat?.dog && e.to === slot) f.yaw += f.off === 'armL' ? 1.3 : -1.3;
}
/** What the fight has a bear do at a tick, or nothing. freeze: the last row it still acts in, for one that somebody else killed. */
export function boutAt(idx: Index, rig: BeastRig, slot: number, tick: number, out: Shape, freeze = Infinity): Bout | undefined {
  const { e, was, part } = cues(idx, slot, tick);
  if (!e || part && tick >= part.tick + DUEL.leave && freeze === Infinity) return; const F = longOf(e), warg = F.apart, both = warg ? packs.get(F)?.lone ?? herds.get(F) : rows, { LYING } = F, herd = e.beat!.pack !== undefined; if (!both) { void (F === PACKS.bear || e.beat!.hulk ? loadHerd(F) : warg ? loadPack(F) : loadFight()); return; }
  const at = (d: Exchange) => rowOf(d, tick, freeze), now = at(e), of = (d: Exchange) => both[partOf(d, slot)], second = (d: Exchange) => !herd && d.to === slot; shape(of(e), rig, second(e), now, placeOf(e), out, herd, swungBy(e, tick));
  if (was) { shape(of(was), rig, second(was), at(was), placeOf(was), old, herd);
    // Both go on turning meanwhile, and the shorter way round from one to the other may change: it stays the one it was as they met.
    shape(of(was), rig, second(was), rowOf(was, Math.min(tick, e.tick), freeze), placeOf(was), old0, herd); shape(of(e), rig, second(e), Math.min(now, e.beat!.at), placeOf(e), new0, herd);
    for (const o of TURNS) { const flip = (dot(old, old0, o) < 0) !== (dot(out, new0, o) < 0) !== (dot(old0, new0, o) < 0); if (flip) for (let c = 0; c < 4; c++) out[o + c] *= -1; }
    blend(old, out, (tick - e.tick) / DUEL.join, true); out.set(old); }
  const ends = !!part && freeze === Infinity, turns = ends ? part.tick : tick < e.start! + DUEL.enter ? e.start! : -1;
  return { since: turns < 0 ? undefined : { tick: turns, heading: headingOf(shape(of(e), rig, second(e), rowOf(e, Math.max(turns, e.tick)), placeOf(e), new0, herd), 3) }, shape: out, w: clamp((tick - e.start!) / DUEL.enter, 0, 1) * (part && freeze === Infinity ? 1 - (tick - part.tick) / DUEL.leave : 1), under: (warg || belly(out) < -.3) && LYING[partOf(e, slot)].some(([a, b]) => now > a && now < b), row: now, F, last: F.CUTS[F.holds[herd ? +(e.to !== slot) : +F.apart]] };
}
/** The turns of a shape as a bear that looks this way has them, for BeastRig.bends. */
export function bendsOf(from: Shape, heading: number, out: Float64Array) { old.set(from); face(old, -heading); out.set(old.subarray(40, 68)); out.set(old.subarray(3, 19), 28); out.set(old.subarray(68), 44); return out; }
/** The last hold and what follows it: from there on the one below is meant to die, and does as the clip has it. */
export const dies = ({ row, last }: Bout) => row >= last;
/** The last row there is for one that does. */
export const LAST = 2687;
