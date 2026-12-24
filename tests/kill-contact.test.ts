// What touches what at the moment someone is killed, in recordings made by hand and drawn by the real painter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { Painter } from '../src/game/view/painter.ts';
import * as gore from '../src/game/view/gore.ts';
import { fateAt, goreCues, type Fate } from '../src/game/view/gore.ts';
import { bitten as inJaws, deathSounds, halfTurned, strewn, spun, swept } from '../src/game/view/deaths.ts';
import { J, TP, TR, TY, clearOf, reach } from '../src/game/view/people.ts';
import { topple } from '../src/game/view/wallFall.ts';
import { SHIN, WRIST, elbowRoom, hunting, teeth } from '../src/game/view/bites.ts';
import { Particles, cBLOOD, splashed } from '../src/game/view/particles.ts';
import { POSE, frameAt, indexOf, newRecording, pose, type Recording } from '../src/game/recording.ts';
import { ANIM, QP, QQ, QS, STRIDE, type BodyMeta, type Exchange } from '../src/sim/tune.ts';
import { PAWS, embody } from './warg.lab.ts';
import type { Wound } from '../src/sim/wounds.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';

interface Actor { meta: Partial<BodyMeta>; /** where the middle of it is at a tick, how it is turned, and what it does */ at: (t: number) => [number, number, number, Quaternion, number] }
const MAN = { kind: 'unit' as const, dims: [.27, .6, .27] as [number, number, number] }, AX = (x: number, y: number, z: number, a: number) => new Quaternion().setFromAxisAngle(new Vector3(x, y, z), a);
function scene(cast: Actor[], w: Partial<Wound>, why: string, exchanges: Partial<Exchange>[] = []): Recording {
  const r = newRecording(1, { pieces: [], fastenings: [], units: [] } as never, { ...SCENARIOS.sandbox, terrain: [], moats: [], groups: [], impacts: [] });
  r.bodies = cast.map((c, slot) => ({ slot, id: 'abcdef'[slot], parent: null, born: 0, died: Infinity, frame: false, cut: [false, false], ...MAN, ...c.meta }) as BodyMeta);
  r.events = [{ tick: w.tick!, type: 'down', id: 'a', other: 'b', contacts: [], observed: '', pos: [0, 1, 0], inferred: why }];
  r.wounds = [{ id: 'a', by: 'b', yaw: Math.PI, pitch: 0, last: true, ...w } as Wound];
  for (let tick = 0; tick <= w.tick! + 240; tick += 3) {
    const xf = new Int16Array(STRIDE * cast.length); cast.forEach((c, i) => { const [x, y, z, q, code] = c.at(tick); [x * QP, y * QP, z * QP, q.x * QQ, q.y * QQ, q.z * QQ, q.w * QQ, 0, code * QS / 2, 0].forEach((v, k) => { xf[i * STRIDE + k] = Math.round(v); }); });
    r.frames.push({ tick, n: cast.length, xf, exchanges: exchanges.filter(e => e.tick! > tick - 3 && e.tick! <= tick) } as never);
  }
  r.ended = true; return r;
}
/** Draws a recording tick by tick and keeps where every loose shape of each person went. */
function studio(r: Recording) {
  const p = new Painter(), people = p.people as never as { gore: boolean; rehearsing: boolean; put(s: string, m: Matrix4, ...x: unknown[]): void; draw(...a: unknown[]): unknown }, seen = new Map<string, Matrix4>(); let who = '';
  people.gore = true; embody(people); const put = people.put, draw = people.draw;
  people.draw = function (...a) { who = String(a[25]); return draw.apply(this, a); };
  people.put = function (s, m, ...x) { if (!people.rehearsing) { const k = `${who} ${s}`; seen.set(seen.has(k) ? k + ' 2' : k, m.clone()); } return put.call(this, s, m, ...x); };
  const torn = p['torn']; p['torn'] = function (...a) { torn.apply(this, a); seen.clear(); }; // after a jump the painter draws the moment before first: that is not what is seen
  return { p, at(tick: number) { seen.clear(); p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); return seen; } };
}
const spot = (m: Matrix4, x = 0, y = 0, z = 0) => new Vector3(x, y, z).applyMatrix4(m), heading = (m: Matrix4) => Math.atan2(m.elements[8], m.elements[10]);
/** The first tick at which this blow ends the way that is wanted. */
function when(make: (t: number) => Recording, want: (f: Fate) => unknown) { for (let t = 120; t < 400; t++) { const r = make(t), f = fateAt(r, 'a', t + 200); if (f && want(f)) return { r, f, t }; } throw new Error('never'); }

/** A knight cuts down whoever stands in front of him. They stand half turned away from him in the recording. */
const cutDown = (type: BodyMeta['type'], part: Wound['part'], slow = 1) => (T: number) => scene([
  { meta: { type, side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60 / slow, a = -1.5 * Math.min(1, s * s * 2.4 + s * .5); return [0, .27 + .6 * Math.cos(a), 0, AX(1, 0, 0, a).multiply(AX(0, 1, 0, .5)), t > T ? ANIM.down : 0]; } },
  { meta: { type: 'knight', side: 'home' }, at: t => { const p = .55 + (t - T) / 72; return [0, .87, 1.08, AX(0, 1, 0, Math.PI), p > 0 && p < 1 ? ANIM.strike + p * .999 : 0]; } },
], { tick: T, part, how: 'cut' }, 'Struck', [{ tick: T - 40, from: 1, to: 0, bash: false, result: 'windup', pos: [0, .9, .4] }, { tick: T, from: 1, to: 0, bash: false, result: 'hit', pos: [0, .9, .4] }]);

test('someone cut in half falls from the stance they were struck in, and the chest goes on with the blade', () => {
  const { r, t: T, f } = when(cutDown('footman', 'body'), f => f.half), s = studio(r); let old: Matrix4 | undefined, far = 0, turn = 0, start = new Vector3(), end = start; const five: Matrix4[] = [];
  for (let t = T - 90; t < T + 60; t++) {
    const seen = s.at(t), chest = seen.get('a torso')!; assert.ok(chest, [...seen.keys()].join());
    if (old && t > T - 3 && t < T + 12) { far = Math.max(far, spot(chest, 0, .3).distanceTo(spot(old, 0, .3))); turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(heading(chest) - heading(old)), Math.cos(heading(chest) - heading(old))))); }
    if (t === T) start = spot(chest); if (t === T + 5) five.push(chest); if (t === T + 8) assert.ok(spot(chest).y - start.y > .09, `nothing shows of the cut: ${spot(chest).y - start.y} m apart`); if (t === T + 10) assert.ok(new Vector3().setFromMatrixColumn(chest, 1).normalize().y < .87, 'the chest hangs upright in the air'); end = spot(chest); old = chest;
  }
  assert.ok(far < .09, `the chest jumps ${far} m in a tick`); assert.ok(turn < .16, `it turns ${turn} rad in a tick`);
  // the blade comes round from the knight's right, which is +x here
  assert.ok(end.x - start.x < -.5, `the chest went ${end.x - start.x} m along the swing`); assert.ok(f.swung);
  assert.ok(spot(studio(r).at(T + 5).get('a torso')!, 0, .3).distanceTo(spot(five[0], 0, .3)) < .03, 'the same after a jump to that moment');
});

test('a board in the way of a killing cut is beaten down before the blade gets there', () => {
  const { r, t: T } = when(cutDown('footman', 'body'), f => f.half), s = studio(r), v = new Vector3();
  for (let t = T - 60; t <= T; t++) { const seen = s.at(t); if (t < T - 2) continue;
    const board = [...seen].find(([k]) => /^a (round|shield|kite|buckler)/.test(k))?.[1]; assert.ok(board, [...seen.keys()].join()); const inv = board.clone().invert(), blade = seen.get('b longsword')!, a = spot(blade, 0, 0, .1).applyMatrix4(inv), b = spot(blade, 0, 0, 1.2).applyMatrix4(inv);
    if (a.z * b.z < 0) assert.ok(v.lerpVectors(a, b, a.z / (a.z - b.z)).setZ(0).length() > .34, `the blade goes through the board at ${t - T}`); }
});

test('a knight does not lean on his sword in the one he killed', () => {
  const { r, t: T } = when(cutDown('footman', 'body'), f => f.half), s = studio(r); let low = 9;
  for (let t = T - 30; t < T + 200; t++) { const seen = s.at(t); if (t > T + 60) low = Math.min(low, spot(seen.get('b longsword')!, 0, 0, 1.2).y); }
  assert.ok(low > .6, `the point comes down to ${low}`);
});

/** A warg has an archer by the leg, stays or runs on after a while, and another one stands where it would be. */
const bitten = (part: Wound['part'], who = 'archer', off = Infinity) => (T: number) => scene([
  { meta: { type: who as 'archer', side: 'home' }, at: t => { const s = Math.max(0, t - T) / 60, a = -1.5 * Math.min(1, .05 * s + .62 * s ** 3); return [0, .27 + .6 * Math.cos(a), 0, AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
  { meta: { type: 'warg', side: 'raid', dims: [.25, .32, .25] }, at: t => { const p = .55 + (t - T) / 49; return [0, .57, 1.3 + Math.max(0, t - T - off) * .06, AX(0, 1, 0, Math.PI), p > 0 && p < 1 ? ANIM.strike + p * .999 : 0]; } },
  { meta: { type: 'warg', side: 'raid', dims: [.25, .32, .25] }, at: () => [.3, .57, 1.5, AX(0, 1, 0, 2.9), 0] },
], { tick: T, part, how: 'cut' }, 'Struck by Warg 01');
test('the jaws close on the shin or the forearm, well away from the trunk, and bring whoever it is down', () => {
  for (const part of ['legL', 'legR', 'armL', 'armR'] as const) {
    const { r, t: T, f } = when(bitten(part), f => f.off === part), s = studio(r), people = s.p.people as never as { jaws: Map<string, Matrix4> }; let low = 9, sum = 0, n = 0;
    assert.equal(f.tick, T + 78);
    for (let t = T - 60; t < f.tick; t++) {
      const seen = s.at(t); if (t < T + 12) continue; const maw = spot(people.jaws.get('b')!), hips = spot(seen.get('a torso')!), axis = spot(seen.get('a torso')!, 0, .45).sub(hips), up = Math.min(1, Math.max(0, maw.clone().sub(hips).dot(axis) / axis.lengthSq()));
      const far = maw.distanceTo(hips.clone().addScaledVector(axis, up)); sum += far; n++; assert.ok(far > .12, `the teeth are ${far} m from the spine at ${t - T}, holding ${part}`); if (t < T + 40) low = Math.min(low, hips.y);
    }
    assert.ok(sum / n > (part[0] === 'l' ? .45 : .3), `the teeth are ${sum / n} m from the spine, holding ${part}`); assert.ok(low < .62, `still on its feet: hips at ${low}`);
  }
});
test('two wargs keep apart while one of them has hold of someone, and after', () => {
  const { r, t: T } = when(bitten('legL'), f => f.off), v = new Vector3(); let near = 9;
  for (let t = T - 30; t < T + 160; t++) {
    const h = hunting(r, 'b', 1, t), k = h ? 1 - h.firm : 1, hx = h?.dx ?? 0, hz = h?.dz ?? 0, a = { ...elbowRoom(r, 1, t, frameAt(r, t), 0, 1.3, Math.PI, true) }, b = { ...elbowRoom(r, 2, t, frameAt(r, t), .3, 1.5, 2.9, true) };
    for (const mine of [.4, -.45]) for (const theirs of [.4, -.45]) near = Math.min(near, v.set(a.x * k + hx - b.x - .3 - Math.sin(2.9) * theirs, 0, 1.3 - mine + a.z * k + hz - 1.5 - b.z - Math.cos(2.9) * theirs).length());
  }
  assert.ok(near > .4, `chest and haunches come within ${near} m of each other`);
});
test('nobody is pressed flatter than the rock over them has come down', () => {
  const high = (s: number) => s < 0 ? 1.95 : Math.max(s < 90 ? 1 : .42, 1.95 - s * .1 - Math.max(0, s - 90) * .02), rock = (T: number) => scene([
    { meta: { type: 'footman', side: 'home' }, at: t => { const u = Math.min(1, Math.max(0, t - T) / 40), a = -1.5 * u * u; return [0, .27 + .6 * Math.cos(a), 0, AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
    { meta: { kind: 'boulder', type: undefined, side: 'raid', dims: [.36, .36, .36] }, at: t => [0, high(t - T), -.3, new Quaternion(), 0] },
  ], { tick: T, part: 'body', how: 'blow' }, 'Struck by a rock');
  const { r, t: T, f } = when(rock, f => f.flat && !f.burst && Object.keys(f.broken).length), s = studio(r), thick = new Map<number, number>();
  for (let t = T - 30; t < T + 200; t++) { const e = s.at(t).get('a torso')!.elements; thick.set(t - T, Math.hypot(e[1], e[5], e[9])); }
  const full = thick.get(-10)!; for (let t = 0; t < 88; t++) assert.ok(thick.get(t)! > .95 * full, `pressed to ${thick.get(t)! / full} at ${t} with the rock still ${high(t) - .36} up`);
  assert.ok(thick.get(180)! < (1.1 - f.flat) * full, 'and flat once it lies on him');
  const bones = Object.values(f.broken); assert.ok(bones.length > 1, 'only one arm is broken, and that may be the far one'); assert.ok(Object.keys(f.broken).every(l => l.startsWith('arm')), `a rock on the chest breaks ${Object.keys(f.broken)}`); for (const b of bones) assert.ok(high(b - T) - .36 < .7, `a bone comes through with the rock still ${high(b - T) - .36} up`);
  // and what runs out along the ground does so then, not at his feet while he stands
  let out = 0; for (let t = T; t < T + 200 && !out; t++) { s.at(t); const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(16), put() { }, dust() { }, chips(_p: number[], sec: number) { if (sec >= 0) out ||= t; } }) as { spurts(r: Recording, t: number): void }; fx.spurts(r, t); }
  assert.ok(out && high(out - T) - .36 < .7, `blood runs out with the rock still ${high(out - T) - .36} up`);
});
test('whoever a rock comes down on folds up under it, and it never goes through the head or the chest', () => {
  // as it falls in the gallery: it touches the helmet on the tick it kills
  const drop = (s: number) => s < 0 ? 2.11 - 9 * s : Math.max(.48, 2.11 - 6.4 * s - 4.9 * s * s), rock = (T: number) => scene([
    { meta: { type: 'footman', side: 'home' }, at: t => { const s = Math.max(0, t - T) / 60, a = -1.5 * Math.min(1, s * s * 9 + s); return [0, .27 + .6 * Math.cos(a), 0, AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
    { meta: { kind: 'boulder', type: undefined, side: 'raid', dims: [.36, .36, .36] }, at: t => [0, drop((t - T) / 60), -.15 * Math.min(1, Math.max(0, t - T) / 15), new Quaternion(), 0] },
  ], { tick: T, part: 'body', how: 'blow' }, 'Struck by a rock');
  const { r, t: T } = when(rock, f => f.flat && !f.burst && Object.keys(f.broken).length), s = studio(r); let dust = 0;
  for (let t = T - 20; t < T + 13; t++) { // from then on he lies pressed flat under it
    const k = s.at(t); if (t < T) continue; const at = new Vector3(0, drop((t - T) / 60), -.15 * Math.min(1, (t - T) / 15));
    for (const [n, y, thick] of [['a head', .12, .1], ['a torso', .35, .1], ['a torso', .1, .08]] as const) { const gap = spot(k.get(n)!, 0, y, 0).distanceTo(at) - .36 - thick; assert.ok(gap > -.08, `the rock is ${-gap} m into ${n} ${t - T} ticks after it touched`); }
    if (t === T + 9) assert.ok(k.get('a torso')!.elements[13] < .5, `the knees have not given: hips at ${k.get('a torso')!.elements[13]}`);
  }
  const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(16), put() { }, chips() { }, dust(p: number[], sec: number) { if (sec >= 0 && p[1] > 1.4) dust++; } }) as { spurts(r: Recording, t: number): void }; fx.spurts(r, T + 1); assert.ok(dust, 'stone dust flies on the first touch');
});
test('what a club tears off goes on along its swing, and the blood comes from the shoulder that is seen', () => {
  // it sends the body itself off at 4 to 6 m/s along the blow: what comes loose must not be left behind beside the troll
  let on = 0, aside = 0, n = 0, top = 0;
  for (let t = 100; t < 400; t++) { const f = gore.fateOf({ tick: t, part: 'armR', how: 'blow', yaw: 0 }, { kind: 'unit', type: 'troll' } as never, 'Struck', 'axeman', t * 31); if (f.off !== 'armR') continue; const e = gore.tossed({ ...f, at: [0, 0, 0, 0] }, f.tick + 15, 1.35); on += e.z * 4; aside += e.x * 4; n++; for (let k = 0; k < 60; k++) top = Math.max(top, gore.tossed({ ...f, at: [0, 0, 0, 0] }, f.tick + k, 1.35).y - 1.35); }
  assert.ok(top < .7, `it pops ${top} m up instead of going with the club`);
  assert.ok(on / n > 3.8 && aside / n > 2, `${on / n} m/s along the blow, ${aside / n} with the swing`);
  const { r, t: T } = when(T => scene([
    { meta: { type: 'axeman', side: 'home' }, at: t => { const s = Math.min(1, Math.max(0, (t - T) / 60)), a = -1.5 * s; return [0, .27 + .6 * Math.cos(a) + 3 * s * (1 - s), -3 * s, AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
    { meta: { type: 'troll', side: 'raid', dims: [.34, 1.4, .34] }, at: () => [0, 1.74, 1.75, AX(0, 1, 0, Math.PI), 0] },
  ], { tick: T, part: 'armR', how: 'blow' }, 'Struck by Troll 01'), f => f.off === 'armR'), s = studio(r);
  for (let t = T - 30; t < T + 90; t++) { const seen = s.at(t); if (t < T + 3) continue; const at = gore.STUMPS.get('a')!, far = spot(seen.get('a torso')!, -.2, .45).distanceTo(new Vector3(at.x, at.y, at.z)); assert.ok(at.tick === t && far < .35, `${far} m from the shoulder`); }
});
test('a broken neck lies over sideways on the ground where it can be seen, and jerks once more after the crack', () => {
  const axis = (m: Matrix4, x: number, y: number, z: number) => new Vector3(x, y, z).transformDirection(m);
  for (const face of [1, -1]) {
    const { r, t: T, f } = when(T => scene([{ meta: { type: 'axeman', side: 'home' }, at: t => { const s = Math.min(1, Math.max(0, (t - T) / 40)), a = face * 1.5 * s; return [0, .27 + .6 * Math.cos(a), .6 * Math.sin(a), AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
      { meta: { kind: 'boulder', type: undefined, side: 'raid', dims: [.36, .36, .36] }, at: () => [3, .36, 0, new Quaternion(), 0] }], { tick: T, part: 'head', how: 'blow' }, 'Struck by a rock'), f => f.neck !== undefined && !f.burst && !f.off), s = studio(r);
    const bends: number[] = [];
    for (let t = T - 30; t < T + 120; t++) { const seen = s.at(t); if (t < T) continue; const head = seen.get('a head')!, torso = seen.get('a torso')!; bends.push(axis(head, 0, 1, 0).angleTo(axis(torso, 0, 1, 0))); if (t === T + 119) assert.ok(axis(head, 0, 1, 0).y > -.3, `the head points ${axis(head, 0, 1, 0).y} into the ground`); }
    const n = f.neck! - T, rest = bends.at(-1)!, kick = Math.max(...bends.slice(n + 22, n + 45).map(b => Math.abs(b - rest)));
    const hung = bends[n + 25], cracked = Math.max(...bends.slice(n + 26, n + 31)); assert.ok(hung < rest * .7, `it hangs at ${hung} of ${rest} before the second crack`); assert.ok(cracked > hung + .25, `the second crack takes it from ${hung} to ${cracked}`);
    assert.ok(rest > 1, `bent by ${rest}`); assert.ok(cracked > 1.45, `the second crack takes it only to ${cracked}, which nobody sees`); assert.ok(kick > .15, `the late jerk is ${kick} rad`); assert.ok(bends.every((b, i) => !i || Math.abs(b - bends[i - 1]) < .4), 'no jump');
  }
});
test('whoever goes over on one side with a broken neck rolls on until both hands lie on the ground', () => {
  const side = AX(-.6, 0, .8, 0); const { r, t: T } = when(T => scene([{ meta: { type: 'axeman', side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60, a = -1.5 * Math.min(1, s * s * 3.4 + s * .9); return [0, .87 - .6 * (1 - Math.cos(a)), 0, side.clone().setFromAxisAngle(new Vector3(-.6, 0, .8), a), t > T ? ANIM.down : 0]; } },
    { meta: { kind: 'boulder', type: undefined, side: 'home', dims: [.36, .36, .36] }, at: () => [3, .36, 0, new Quaternion(), 0] }], { tick: T, part: 'head', how: 'blow', yaw: Math.PI / 2 }, 'Struck by a rock'), f => f.neck !== undefined && !f.burst), s = studio(r);
  for (let t = T - 5; t <= T + 70; t++) { const seen = s.at(t); if (t === T + 70) for (const arm of ['a fore', 'a fore 2']) { const y = spot(seen.get(arm)!, 0, -.255).y; assert.ok(y < .13, `the hand of ${arm} is ${y} m up`); } }
});
test('a log that comes rolling raises dust along its whole length', () => {
  const r = scene([
    { meta: { type: 'bowman', side: 'raid' }, at: () => [9, .87, 9, new Quaternion(), 0] },
    { meta: { kind: 'log', type: 'beam', side: 'home', dims: [.36, 5.1, .36] }, at: t => [0, .36, t / 60 * 3, AX(0, 0, 1, Math.PI / 2), 0] },
  ], { tick: 60, part: 'body', how: 'blow' }, 'Crushed by a rolling log');
  const xs = indexOf(r).rolls.filter(t => t.tick < 30).map(t => t.p[0]); assert.ok(xs.length && Math.max(...xs) > 1.8 && Math.min(...xs) < -1.8, `${xs}`);
});
test('those one log rolls over do not all lie the same way', () => {
  const lies = [0, 1, 2].map(nth => { J.fill(0); strewn(new Matrix4().elements, { tick: 0, slow: 6, nth } as Fate, 60); return [...J]; });
  for (const [i, k] of [[0, 1], [1, 2], [0, 2]]) assert.ok(Math.hypot(...lies[i].map((v, n) => v - lies[k][n])) > 1);
});
test('a helmet a deck squeezes off stays under the planks', () => {
  for (let tick = 1; tick < 90; tick++) for (let t = tick; t < tick + 60; t++) { const y = gore.tossed({ tick, yaw: 1, at: [0, 0, 0, 0], moats: [], flat: .7, burst: true } as never, t, 1.6).y; assert.ok(y <= 1.61, `${y} m up`); }
});
test('someone a log rolled off an edge drops head first without turning end for end', () => {
  const over = (T: number) => scene([
    { meta: { type: 'bowman', side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60, a = 1.5 * Math.min(1, s * s * 3 + s * .8) + Math.PI * .6 * Math.min(1, Math.max(0, t - T - 50) / 50); return [0, .27 + .6 * Math.abs(Math.cos(a)), -.95 * (1 - Math.exp(-2.6 * s)), AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
    { meta: { kind: 'log', type: 'post', side: 'home', dims: [.2, 1.1, .2] }, at: t => { const s = (t - T) / 60; return [0, .2, .42 - (s < 0 ? s * 5 : 2.3 * (1 - Math.exp(-2.5 * s))), AX(0, 0, 1, Math.PI / 2), 0]; } },
  ], { tick: T, part: 'legR', how: 'blow' }, 'Crushed by a rolling log');
  const { r, t: T } = when(over, f => f.flat && !f.off && !f.burst), s = studio(r); let was: Vector3 | undefined, most = 0;
  for (let t = T - 5; t < T + 110; t++) { const up = new Vector3(0, 1, 0).transformDirection(s.at(t).get('a torso')!); if (was && t > T + 40) most = Math.max(most, up.angleTo(was)); was = up; }
  assert.ok(most < .5, `the back turns ${most} rad in one tick`);
});
test('the shins of someone a log rolls over go before it or over it, not through it', () => {
  const { r, t: T } = when(rolled, f => f.flat && f.flat < .66 && !f.off && !f.burst && f.broken.legL && f.broken.legR), s = studio(r), at = new Float32Array(POSE); let deep = 0;
  for (let t = T - 10; t < T + 30; t++) { const seen = s.at(t); if (t < T || !pose(r, 1, t, frameAt(r, t), at)) continue; for (const n of ['a shin', 'a shin 2']) for (const y of [0, -.2, -.36]) { const p = spot(seen.get(n)!, 0, y); deep = Math.max(deep, .2 - Math.hypot(p.y - at[1], p.z - at[2])); } }
  assert.ok(deep < .06, `a shin is ${deep} m inside the log`);
});
test('the blow that kills leaves no mark on anybody the battle still has on their feet', () => {
  const { r, t: T } = when(T => scene([{ meta: { type: 'footman', side: 'raid' }, at: t => [0, .87, 0, new Quaternion(), t > T + 3 ? ANIM.down : 0] }, { meta: { kind: 'boulder', type: undefined, side: 'home', dims: [.36, .36, .36] }, at: () => [3, .36, 0, new Quaternion(), 0] }], { tick: T, part: 'head', how: 'blow' }, 'Struck by a rock'), f => f.burst && !(f.tick % 3)), s = studio(r);
  const people = s.p.people as never as { blot(): void }; let n = 0; s.at(T - 1); people.blot = () => { n++; }; s.at(T); assert.equal(n, 0, 'a mark before the head goes');
});
test('the jaws have the limb a tenth of a second after they snap and keep it, and the free leg stays above the ground', () => {
  for (const part of ['legL', 'legR', 'armL', 'armR'] as const) {
    const { r, t: T, f } = when(bitten(part), f => f.off === part), s = studio(r), people = s.p.people as never as { jaws: Map<string, Matrix4> }, two = part[3] === 'L' ? ' 2' : '', arm = part[0] === 'a'; let old: Vector3 | undefined;
    for (let t = T - 60; t < f.tick + 40; t++) {
      const seen = s.at(t), hips = spot(seen.get('a torso')!); if (old && t > T) assert.ok(hips.distanceTo(old) < .12, `the hips jump ${hips.distanceTo(old)} m at ${t - T}`); old = hips;
      if (t < T + 6 || t >= f.tick) continue;
      const held = spot(seen.get(`a ${arm ? 'fore' : 'shin'}${two}`)!, 0, -(arm ? WRIST : SHIN)).distanceTo(spot(people.jaws.get('b')!)); assert.ok(held < (arm ? .2 : .12), `the teeth are ${held} m off the ${part} at ${t - T}`);
      const boot = Math.min(...['', ' 2'].filter(n => arm || n !== two).map(n => spot(seen.get('a shin' + n)!, 0, -.42).y)); assert.ok(boot > -.05, `the free boot is at ${boot} at ${t - T}, held by the ${part}`);
    }
  }
});
test('a warg that has a leg has them on their back in just over half a second, and jerks its head away as the leg comes off', () => {
  const { r, t: T, f } = when(bitten('legL'), f => f.off === 'legL'), s = studio(r), chest = spot(s.at(T + 38).get('a torso')!, 0, .3).y;
  assert.ok(chest < .6, `the chest is still ${chest} m up`);
  const jaws = (s.p.people as never as { jaws: Map<string, Matrix4> }).jaws, at = (t: number) => { s.at(t); return spot(jaws.get('b')!); };
  const a = at(f.tick - 1), b = at(f.tick + 7); assert.ok(a.distanceTo(b) > .2, `the head goes only ${a.distanceTo(b)} m`);
});
test('the blood of a headless man follows the neck down, and never hangs where he stood', () => {
  const { r, f } = when(cutDown('footman', 'head'), f => f.off === 'head'), s = studio(r), key = f.tick * 37 + 11; let high = 0, wide = 0, n = 0, old: Vector3 | undefined;
  for (let t = f.tick - 60; t < f.tick + 50; t++) {
    s.at(t); if (t < f.tick + 14) continue; const at = gore.STUMPS.get('a')!;
    const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(16), put() { }, dust() { }, chips(p: number[], sec: number, k: number, _n: number, _c: unknown, _v: number, _s: number, dx: number, dy: number, dz: number) {
      if (k !== key) return; const c = new Vector3(p[0] + dx * sec, p[1] + dy * sec - 6.5 * sec * sec, p[2] + dz * sec); n++; if (c.y > .1) { high = Math.max(high, c.y - at.y); if (old) wide = Math.max(wide, Math.hypot(c.x - old.x, c.z - old.z)); } old = c;
    } }) as { spurts(r: Recording, t: number): void }; fx.spurts(r, t);
  }
  assert.ok(n > 30); assert.ok(high < .8, `a spurt is ${high} m over the neck`); assert.ok(wide < .1, `it slides ${wide} m in a tick`);
});
test('a club that takes a head off comes round at the height of the head, in one smooth sweep', () => {
  for (const gap of [1.27, 1.75]) {
    const { r, f } = when(T => scene([
      { meta: { type: 'footman', side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60, u = Math.min(s, .97); return [0, .87 + 4.5 * u - 4.9 * u * u, -4.2 * u, AX(1, 0, 0, -1.5 * Math.min(1, s)), t > T ? ANIM.down : 0]; } },
      { meta: { type: 'troll', side: 'home', dims: [.34, 1.4, .34] }, at: t => { const p = .55 + (t - T) / 103; return [0, 1.74, gap, AX(0, 1, 0, Math.PI), p > 0 && p < 1 ? ANIM.sweep + p * .999 : 0]; } },
    ], { tick: T, part: 'head', how: 'blow' }, 'Struck', [{ tick: T - 56, from: 1, to: 0, bash: false, result: 'windup', pos: [0, .9, .4] }, { tick: T, from: 1, to: 0, bash: true, result: 'hit', pos: [0, .9, .4] }]), f => f.off === 'head'), s = studio(r);
    let old: Vector3 | undefined, apart = 9, over = 9, at = 0, under = 9; const from = spot(s.at(f.tick).get('a head')!);
    for (let t = f.tick - 60; t < f.tick + 4; t++) {
      const seen = s.at(t), club = seen.get('b club')!, hand = spot(club), head = spot(seen.get('a head')!, 0, .13);
      if (t > f.tick - 8 && t <= f.tick) under = Math.min(under, spot(club, 0, 0, .59).y - spot(seen.get('a head')!).y); // the thick of it, on its way to him
      if (old && t > f.tick - 9) assert.ok(hand.distanceTo(old) < .22, `the fist jumps ${hand.distanceTo(old)} m at ${t - f.tick}`); old = hand;
      if (t > f.tick - 8 && t <= f.tick + 1) for (let z = 0; z < .8; z += .03) { const p = spot(club, 0, 0, z), d = Math.hypot(p.x - head.x, p.z - head.z); if (d < apart) { apart = d; over = p.y - head.y; at = t - f.tick; } }
    }
    assert.ok(apart < .2 && Math.abs(over) < .25, `${gap}: the club passes ${over} m over the head, ${apart} beside it, at ${at}`);
    assert.ok(under > .05, `${gap}: it comes in only ${under} m over his neck`);
    const way = (k: number) => heading(s.at(f.tick + k).get('a torso')!), turned = Math.atan2(Math.sin(way(12) - way(1)), Math.cos(way(12) - way(1))); assert.ok(turned < -.5, `he turns ${turned} with the swing`); assert.ok(Math.abs(spun(f, f.tick + 60) % (2 * Math.PI)) < 1e-6);
    const to = spot(s.at(f.tick + 12).get('a head')!); assert.ok(Math.abs(to.x - from.x) > .8, `the head went ${to.x - from.x} m along the swing`);
  }
});
test('whoever a club takes the head off drops where he stood and slides on, and does not hang in the air', () => {
  const { r, t: T, f } = when(T => scene([
    { meta: { type: 'footman', side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60, u = Math.min(s, 1.03), a = -1.57 * Math.min(1, s / 1.03) ** 1.5; return [0, Math.max(.3, .87 + 4.5 * u - 4.9 * u * u), -4.2 * u, AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
    { meta: { type: 'troll', side: 'home', dims: [.34, 1.4, .34] }, at: () => [0, 1.74, 1.5, AX(0, 1, 0, Math.PI), 0] },
  ], { tick: T, part: 'head', how: 'blow' }, 'Struck'), f => f.off === 'head'), s = studio(r); let was: Vector3 | undefined, high = 0, leap = 0;
  for (let t = T - 10; t < T + 90; t++) { const c = spot(s.at(t).get('a torso')!); if (was && t > T) leap = Math.max(leap, c.distanceTo(was)); was = c; high = Math.max(high, c.y); if (t >= T + 30) assert.ok(c.y < .5, `${t - T}: his seat is ${c.y} m up`); if (t === T + 85) assert.ok(c.z < -3, 'he ends where the battle has him'); }
  assert.ok(high < 1.1, `he goes ${high} m up`); assert.ok(leap < .25, `he jumps ${leap} m in a tick`); assert.ok(f.cues.some(c => c[1] === 'slam' && c[0] === f.landed && c[0] < T + 32), 'he is heard as he comes down');
});
test('whoever is clubbed through the air curls up', () => {
  const upright = new Quaternion(), { r, t: T } = when(T => scene([
    { meta: { type: 'footman', side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60, u = Math.min(s, .97); return [0, .87 + 4.5 * u - 4.9 * u * u, -4.2 * u, upright, t > T ? ANIM.down : 0]; } },
    { meta: { type: 'troll', side: 'home', dims: [.34, 1.4, .34] }, at: () => [0, 1.74, 1.75, AX(0, 1, 0, Math.PI), 0] },
  ], { tick: T, part: 'body', how: 'blow', yaw: Math.PI }, 'Struck'), f => f.flung && !f.half && !f.burst && !f.off), s = studio(r); let sum = 0;
  for (let t = T + 26; t < T + 50; t++) { const seen = s.at(t), hip = spot(seen.get('a torso')!); for (const n of ['', ' 2']) sum += spot(seen.get('a shin' + n)!, 0, -.42).distanceTo(hip) / 48; }
  assert.ok(sum < .52, `the boots are ${sum} m from the hips`);
});
test('whoever loses his head under a falling deck goes down with it, and does not stand there without', () => {
  const { r, t: T } = when(T => scene([
    { meta: { type: 'footman', side: 'raid' }, at: t => { const u = Math.min(1, Math.max(0, t - T) / 60), a = -1.5 * u ** 3; return [0, .27 + .6 * Math.cos(a), 0, AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
    { meta: { kind: 'board', type: undefined, side: 'home', dims: [2, .1, 2] }, at: t => [0, Math.max(.6, 2 - Math.max(0, t - T - 20) * .04), 0, new Quaternion(), 0] },
  ], { tick: T, part: 'body', how: 'blow' }, 'Struck by a board'), f => f.flat && f.burst), s = studio(r), hit = fateAt(r, 'a', T + 90)!.pressed!; let tall = 0; assert.ok(hit > T + 30 && !fateAt(r, 'a', hit - 1)!.burst, 'and has it for as long as the deck is up');
  for (let t = T - 30; t <= hit + 14; t++) { const up = spot(s.at(t).get('a torso')!, 0, .45).y; if (t === T) tall = up; if (t === hit) assert.ok(up < tall - .3, `the shoulders are only ${tall - up} m down`); if (t === hit + 14) assert.ok(up < .55, `the shoulders are still ${up} m up`); }
});
test('the blood goes the way of what the blade took off', () => {
  const { r, f, t: T } = when(cutDown('footman', 'armR'), f => f.swung && f.off), p = new Float32Array(10); p[6] = 1;
  const off = Math.atan2(Math.sin(splashed(f, r.wounds![0], p) - f.at![3] - f.yaw), Math.cos(splashed(f, r.wounds![0], p) - f.at![3] - f.yaw)); assert.ok(Math.abs(off) < .01, `${off} rad apart at ${T}`);
});
test('a sword held off a body lies the same after a jump to that moment', () => {
  const { r, t: T } = when(cutDown('footman', 'body'), f => f.half), s = studio(r), at = T + 150; let blade = new Matrix4();
  for (let t = T - 60; t <= at; t++) blade = s.at(t).get('b longsword')!;
  const again = studio(r); again.at(T - 60);
  const far = spot(again.at(at).get('b longsword')!, 0, 0, 1.2).distanceTo(spot(blade, 0, 0, 1.2)); assert.ok(far < .03, `the point is ${far} m away`);
});
test('someone under a bear shoves at its muzzle with the free hand', () => {
  const T = 200, a = -1.5, r = scene([
    { meta: { type: 'axeman', side: 'home' }, at: t => { const k = a * Math.min(1, Math.max(0, t - T) / 20); return [0, .27 + .6 * Math.cos(k), 0, AX(1, 0, 0, k), 0]; } },
    { meta: { type: 'warg', animal: 'bear', side: 'raid', dims: [.34, .5, .34] }, at: () => [0, .8, 1.6, AX(0, 1, 0, Math.PI), 0] },
  ], { tick: 900, part: 'body', how: 'cut' }, 'Struck', [{ tick: T, start: T, from: 1, to: 0, bash: false, result: 'hit', move: 'tackle', pos: [0, .9, .4] } as never]), s = studio(r), nose = new Vector3(.1, .45, .1);
  r.wounds = []; r.events = []; (s.p as never as { wildlife: { noses?: Map<number, Vector3> } }).wildlife.noses?.set(1, nose); let near = 9;
  for (let t = T - 30; t < T + 80; t++) { const seen = s.at(t); if (t > T + 40) near = Math.min(near, spot(seen.get('a fore 2')!, 0, -.255).distanceTo(nose)); }
  assert.ok(near < .15, `the hand stays ${near} m from it`);
});
test('what was in the hands goes with the blade, the club or the bolt, and a helmet shoots out away from the rock', () => {
  const by = { kind: 'unit', type: 'troll' } as never, bolt = { kind: 'engine', type: 'ballista' } as never, rock = { kind: 'boulder' } as never; let axe = 9, sword = 9, helmet = -9, high = 0, n = 0;
  for (let t = 100; t < 400; t++) {
    const go = (f: Fate, i: number, up: number) => gore.tossed({ ...f, at: [0, 0, 0, 0] }, f.tick + 15, up, 1, i);
    const a = gore.fateOf({ tick: t, part: 'armR', how: 'blow', yaw: Math.PI }, by, 'Struck', 'axeman', t * 31); if (a.off) { const e = go(a, 71, .85); axe = Math.min(axe, e.x * Math.sin(a.yaw) + e.z * Math.cos(a.yaw)); }
    const b = gore.fateOf({ tick: t, part: 'body', how: 'bolt', yaw: Math.PI }, bolt, 'Hit by a bolt', 'footman', t * 31); if (b.half) sword = Math.min(sword, -go(b, 71, .85).z);
    const c = gore.fateOf({ tick: t, part: 'head', how: 'blow', yaw: Math.PI / 2 }, rock, 'Struck by a rock', 'footman', t * 31); if (c.burst) { const e = go(c, 0, 1.5); helmet = Math.max(helmet, e.x); high = Math.max(high, e.y); n++; assert.ok(c.cues.some(q => q[0] === t && q[1] === 'clash'), 'the helmet rings when it is hit'); }
  }
  assert.ok(n && axe > .5, `the axe is only ${axe} m along the swing`); assert.ok(sword > .8, `the sword is only ${sword} m after the bolt`); assert.ok(helmet < -.4 && high < 1.6, `the helmet is at ${helmet}, ${high} up`);
});
test('nothing holds up the half of someone that has no legs under it, however long the battle lets them stand', () => {
  const { r, t: T } = when(cutDown('footman', 'body', 3), f => f.half), s = studio(r), high = (t: number) => spot(s.at(t).get('a torso')!).y, from = high(T); let up = -9;
  for (let t = T + 8; t < T + 28; t++) up = Math.max(up, high(t) - Math.max(.25, 1.12 - 4.9 * ((t - T - 5) / 60) ** 2)); assert.ok(up < .06, `${up} m higher than anything that falls`); assert.ok(from > .7);
});
/** A log rolls over a bowman who stands with his face to it. */
const rolled = (T: number) => scene([
  { meta: { type: 'bowman', side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60, a = 1.5 * Math.min(1, s * s * 3 + s * .8); return [0, .27 + .6 * Math.cos(a), -.95 * (1 - Math.exp(-2.6 * s)), AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
  { meta: { kind: 'log', type: 'post', side: 'home', dims: [.2, 1.1, .2] }, at: t => { const s = (t - T) / 60, d = s < 0 ? s * 5 : 2.3 * (1 - Math.exp(-2.5 * s)); return [0, .2 + .07 * Math.min(1, Math.max(0, (d - .6) * 2)) * Math.min(1, Math.max(0, (2.1 - d) * 3)), .42 - d, AX(0, 0, 1, Math.PI / 2).premultiply(AX(1, 0, 0, -d / .2)), 0]; } },
], { tick: T, part: 'legR', how: 'blow' }, 'Crushed by a rolling log');
test('a log takes someone down in one movement, and breaks what it rolls over', () => {
  const { r, t: T, f } = when(rolled, f => f.flat && f.flat < .66 && !f.off && !f.burst), s = studio(r); let was: Vector3 | undefined, most = 0, at = 0;
  for (let t = T - 30; t < T + 60; t++) { const top = spot(s.at(t).get('a torso')!, 0, .5); if (was && t > T) { const d = top.distanceTo(was); if (d > most) { most = d; at = t - T; } } was = top; }
  assert.ok(most < .22, `the shoulders jump ${most} m at ${at}`); assert.equal(f.broken.legR, T, 'the leg it rolls into goes at once');
});
test('a log on ropes hurls those it hits, no two alike, and a deck that stays up lays nobody down', () => {
  const fall = (T: number) => (t: number): [number, number, number, Quaternion, number] => { const u = Math.min(1, Math.max(0, t - T) / 45), a = -1.5 * u * u; return [0, .27 + .6 * Math.cos(a), 0, AX(1, 0, 0, a), t > T ? ANIM.down : 0]; }, tops: number[] = [];
  for (const T of [150, 171, 192]) {
    const r = scene([{ meta: { type: 'footman', side: 'raid' }, at: fall(T) }, { meta: { kind: 'log', type: 'post', side: 'home', dims: [.2, 3, .2] }, at: t => [0, 1.4, .5 - Math.max(-1, Math.min(8, t - T)) * .04, AX(0, 0, 1, Math.PI / 2), 0] }], { tick: T, part: 'body', how: 'blow' }, 'Crushed by Log 01'), f = fateAt(r, 'a', T + 200)!, s = studio(r);
    assert.ok(!f.flat && Object.values(f.broken).every(b => b! <= f.landed!), 'nothing presses him later'); assert.ok(f.cues.some(c => c[0] === T && c[1] === 'slam'));
    let up = 0, out = 0; for (let t = T; t < T + 40; t++) { const at = spot(s.at(t).get('a torso')!); up = Math.max(up, at.y); out = Math.min(out, at.z); } tops.push(up); assert.ok(out < -.35, `${out} m along the swing`); assert.ok(new Vector3().setFromMatrixColumn(s.at(T + 8).get('a torso')!, 1).normalize().y < .72, 'he stands there after it hit him');
  }
  assert.ok(Math.max(...tops) - Math.min(...tops) > .04, `they all rise to ${tops}`);
  for (const face of [-Math.PI / 2, Math.PI / 2]) { // his shield towards the log, and away from it
    const T = 150, r = scene([{ meta: { type: 'footman', side: 'raid' }, at: t => { const [x, y, z, q, a] = fall(T)(t); return [x, y, z, q.multiply(AX(0, 1, 0, face)), a]; } }, { meta: { kind: 'log', type: 'post', side: 'home', dims: [.2, 3, .2] }, at: t => [0, 1.4, .5 - Math.max(-9, Math.min(9, t - T)) * .06, AX(0, 0, 1, Math.PI / 2), 0] }], { tick: T, part: 'armL', how: 'blow', yaw: Math.PI - face }, 'Crushed by Log 01'), f = fateAt(r, 'a', T + 200)!, s = studio(r);
    for (let t = T + 2; t < T + 30; t++) { const p = spot(s.at(t).get('a round')!); if (p.y > 1) assert.ok(p.z < .5 - Math.min(9, t - T) * .06 - .05, `the shield goes through the log ${t - T} ticks after it hit him`); }
    assert.ok(spot(s.at(T + 60).get('a round')!).z < -.1, 'and lands ahead of it'); assert.equal(f.cues.filter(c => c[1] === 'crush' && c[0] < T + 20).length, 1); assert.equal(f.cues.filter(c => c[1] === 'bone' && c[0] < T + 20).length, 1, 'one crunch as it hits him');
  }
  const { r, t: T } = when(T => scene([{ meta: { type: 'shield', side: 'raid' }, at: t => [0, .87, 0, new Quaternion(), t > T ? ANIM.down : 0] }, { meta: { kind: 'board', side: 'home', type: 'plank', dims: [3, .1, 3] }, at: () => [0, 1.9, 0, new Quaternion(), 0] }], { tick: T, part: 'body', how: 'blow' }, 'Crushed by Deck 01'), f => f.flat && !f.burst && !f.off), s = studio(r);
  const seen = s.at(T + 60).get('a torso')!; assert.ok(new Vector3(0, 1, 0).transformDirection(seen).y > .2, 'he folds flat under nothing');
});
test('three men swept away by the same log do not dive alike, and none of them leaves a leg in the air', () => {
  const T = 150, fall = (x: number) => (t: number): [number, number, number, Quaternion, number] => { const u = Math.min(1, Math.max(0, t - T) / 30), a = -1.5 * u * u; return [x, .27 + .6 * Math.cos(a), -1.2 * u, AX(1, 0, 0, a), t > T ? ANIM.down : 0]; }, man = (x: number) => ({ meta: { type: 'footman' as const, side: 'raid' as const }, at: fall(x) });
  const r = scene([man(0), { meta: { kind: 'log', type: 'post', side: 'home', dims: [.2, 5, .2] }, at: t => [0, 1.4, .6 - Math.max(-1, Math.min(8, t - T)) * .04, AX(0, 0, 1, Math.PI / 2), 0] }, man(1.3), man(-1.3)], { tick: T, part: 'body', how: 'blow' }, 'Crushed by Log 01');
  for (const id of ['c', 'd']) { r.wounds!.push({ ...r.wounds![0], id }); r.events.push({ ...r.events[0], id }); }
  const s = studio(r), limbs = (id: string, t: number) => { const seen = s.at(t), back = seen.get(`${id} torso`)!.clone().invert(); return ['fore', 'fore 2', 'shin', 'shin 2'].map(k => spot(back.clone().multiply(seen.get(`${id} ${k}`)!), 0, -.3)); };
  for (let t = T - 5; t < T + 14; t++) s.at(t);
  const all = ['a', 'c', 'd'].map(id => limbs(id, T + 14)); for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) { const apart = all[i].reduce((n, p, k) => n + p.distanceTo(all[j][k]), 0) / 4; assert.ok(apart > .3, `${i} and ${j} hold their limbs ${apart} m from alike`); }
  for (let t = T + 14; t < T + 44; t++) s.at(t); const seen = s.at(T + 44); for (const id of ['a', 'c', 'd']) for (const k of ['shin', 'shin 2']) { const y = spot(seen.get(`${id} ${k}`)!, 0, -.38).y; assert.ok(y < .32, `the foot of ${id} is ${y} m up`); }
});
test('the leg a warg does not have keeps clear of its snout, and whoever it has by the arm is on the ground before the hard shakes', () => {
  for (const part of ['legL', 'legR'] as const) {
    const { r, t: T, f } = when(bitten(part), f => f.off === part), s = studio(r), jaws = (s.p.people as never as { jaws: Map<string, Matrix4> }).jaws; let near = 9;
    for (let t = T - 20; t < f.tick; t++) { const m = s.at(t).get(part === 'legL' ? 'a shin' : 'a shin 2')!, snout = spot(jaws.get('b')!); if (t > T + 18) for (let y = 0; y < .4; y += .08) near = Math.min(near, spot(m, 0, -y).distanceTo(snout)); }
    assert.ok(near > .1, `held by the ${part} the other leg comes within ${near} m of the teeth`);
  }
  const { r, t: T } = when(bitten('armL'), f => f.off === 'armL'), s = studio(r); for (let t = T - 5; t < T + 26; t++) s.at(t); const y = spot(s.at(T + 26).get('a torso')!, 0, .3).y; assert.ok(y < .32, `the chest is still ${y} m up`);
});
test('a shield knocked up by a warg comes down flat and never stands on its point', () => {
  const { r, t: T, f } = when(bitten('legR', 'footman'), f => f.off === 'legR'), s = studio(r), flat = (t: number) => new Vector3(0, 0, 1).transformDirection(s.at(t).get('a round')!).y; let low = 0;
  for (let t = T - 5; t < f.tick; t++) { const m = s.at(t).get('a round')!; if (t > T + 12 && spot(m).y < 1) { low++; assert.ok(flat(t) > .9, `it stands on edge ${spot(m).y} m up`); } } assert.ok(low > 10);
});
test('whoever a warg holds goes down on the ground with it, is dragged along and fights, and what it tears off is in its teeth at once', () => {
  for (const part of ['legL', 'armL', 'armR'] as const) {
    const { r, t: T, f } = when(bitten(part), f => f.off === part), s = studio(r), jaws = (s.p.people as never as { jaws: Map<string, Matrix4> }).jaws, arm = part[0] === 'a', limb = `a ${arm ? 'fore' : 'shin'}${part[3] === 'L' ? ' 2' : ''}`; let least = 9, most = -9;
    const chest = spot(s.at(T + 46).get('a torso')!, 0, .3); assert.ok(chest.y < .4, `held by the ${part} the chest is still ${chest.y} m up`);
    const from = spot(s.at(T + 38).get('a torso')!).z, to = spot(s.at(T + 76).get('a torso')!).z; if (!arm) assert.ok(to - from > .1, `dragged ${to - from} m`);
    for (let t = T + 46; t < T + 76; t++) { const seen = s.at(t), up = spot(seen.get('a shin')!, 0, -.4).distanceTo(spot(seen.get('a torso')!)); least = Math.min(least, up); most = Math.max(most, up); }
    assert.ok(most - least > .08, `the free leg moves ${most - least} m, held by the ${part}`);
    for (const t of [0, 3, 12]) { const at = spot(s.at(f.tick + t).get(limb)!, 0, -.2).distanceTo(spot(jaws.get('b')!)); assert.ok(at < .4, `the ${part} is ${at} m from the teeth ${t} ticks after it came off`); }
  }
});
test('every shake of a warg goes through the hips and the trunk of whoever it has by the leg, and the other leg fights until it cannot', () => {
  for (const part of ['legL', 'legR'] as const) {
    const { r, f } = when(bitten(part), f => f.off === part), s = studio(r), from = f.maul!.from, span = (a: number, b: number, of: (m: Map<string, Matrix4>) => number) => { let lo = 9, hi = -9; for (let t = a; t < b; t++) { const v = of(s.at(t)); lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; };
    const roll = span(from + 30, from + 74, m => new Vector3(1, 0, 0).transformDirection(m.get('a torso')!).y), kick = (a: number) => span(from + a, from + a + 18, m => new Vector3(0, 1, 0).transformDirection(m.get(part === 'legL' ? 'a thigh' : 'a thigh 2')!).y);
    assert.ok(roll > .8, `the trunk turns only ${roll}`); const early = kick(34), late = kick(60); assert.ok(early > .3 && late < early * .6, `the free leg goes ${early} and then ${late}`);
  }
});
test('a warg that bites from close by snaps at whoever stands there and not through them', () => {
  for (const gap of [.8, .95, 1.2]) {
    const T = 150, r = scene([
      { meta: { type: 'archer', side: 'home' }, at: () => [0, .87, 0, AX(0, 1, 0, 0), 0] },
      { meta: { type: 'warg', side: 'raid', dims: [.25, .32, .25] }, at: t => { const p = .55 + (t - T) / 49; return [0, .57, gap, AX(0, 1, 0, Math.PI), p > 0 && p < 1 ? ANIM.strike + p * .999 : 0]; } },
    ], { tick: T + 200, part: 'legL', how: 'cut' }, 'Struck by Warg 01', [{ tick: T - 26, from: 1, to: 0, bash: false, result: 'windup', pos: [0, .9, .4] }, { tick: T, from: 1, to: 0, bash: false, result: 'hit', pos: [0, .9, .4] }]), s = studio(r); let past = 9;
    for (let t = T - 24; t < T + 14; t++) { const m = s.at(t); past = Math.min(past, spot((s.p.people as never as { jaws: Map<string, Matrix4> }).jaws.get('b')!).z - spot(m.get('a torso')!).z); }
    assert.ok(past > .02 && past < .4, `from ${gap} m its teeth come to ${past} m from the middle of them`);
  }
});
test('the sword of someone whose head a rock bursts is thrown out in front of him and not through the rock, and a stump pumps fast at first', () => {
  for (let tick = 1; tick < 60; tick++) { const at = gore.tossed({ tick, yaw: -Math.PI / 2, at: [0, 0, 0, 0], moats: [], flat: 0, burst: true } as never, tick + 26, .85, 1, 30); assert.ok(at.z > .4 && at.x > -.7, `it goes to ${at.x} ${at.z}`); }
  const beats = gore.BEATS.map(b => b[0]); assert.ok(beats[3] <= 50, `the fourth comes after ${beats[3]} ticks`); for (let i = 2; i < beats.length; i++) assert.ok(beats[i] - beats[i - 1] >= beats[i - 1] - beats[i - 2], 'slower and slower');
});
test('a leg keeps the angle in the jaws at which it was torn off, and the tearing gets louder up to then', () => {
  for (const part of ['legL', 'legR'] as const) {
    const { r, f } = when(bitten(part), f => f.off === part), s = studio(r), jaws = (s.p.people as never as { jaws: Map<string, Matrix4> }).jaws, limb = `a shin${part === 'legL' ? ' 2' : ''}`;
    const lies = (t: number) => { const m = s.at(t).get(limb)!; return new Vector3(0, 1, 0).transformDirection(new Matrix4().copy(jaws.get('b')!).invert().multiply(m)); }, held = lies(f.tick - 6);
    for (const k of [1, 2, 3]) assert.ok(lies(f.tick + k).dot(held) > .8, `the ${part} has turned ${Math.acos(lies(f.tick + k).dot(held))} ${k} ticks after it came off`);
    const from = f.maul!.from, loud = (a: number, b: number) => f.cues.filter(c => c[0] >= from + a && c[0] < from + b && c[1] !== 'strain').reduce((n, c) => n + c[2], 0), shakes = [loud(14, 30), loud(30, 46), loud(46, 62), loud(62, 78)]; assert.ok(shakes[0] > .4 && shakes.every((v, j) => !j || v > shakes[j - 1] + .1), `${shakes}`); assert.ok(f.cues.some(c => c[1] === 'strain' && c[0] > from && c[0] < from + 20), 'it growls as it pulls');
  }
});
test('what a warg tears open bleeds from between its teeth and after it, not off behind the back of whoever it was', () => {
  for (const part of ['legL', 'legR', 'armL', 'armR'] as const) {
    const { r, t: T, f } = when(bitten(part), f => f.off === part), s = studio(r), jaws = (s.p.people as never as { jaws: Map<string, Matrix4> }).jaws; let far = 0;
    for (let t = T + 8; t <= f.tick; t++) { s.at(t); far = Math.max(far, new Vector3(...teeth(r, f, t)!).distanceTo(spot(jaws.get('b')!))); if (t === f.tick) assert.ok(new Vector3(...teeth(r, f, t)!).distanceTo(spot(jaws.get('b')!)) < .3, 'as it tears'); }
    assert.ok(far < .36, `the blood of the ${part} starts ${far} m from the teeth`);
    const p = new Float32Array(POSE); pose(r, 0, f.tick, frameAt(r, f.tick), p); assert.ok(Math.cos(splashed(f, r.wounds![0], p) - f.maul!.toward) > .9, 'it goes the way of the blow');
  }
});
test('what a warg tore off does not jump as it is let go, and nobody flat on the ground bends the other way in one tick', () => {
  for (const part of ['legL', 'legR', 'armL', 'armR'] as const) {
    const { r, f } = when(bitten(part), f => f.off === part), s = studio(r), limb = `a ${part[0] === 'a' ? 'fore' : 'shin'}${part[3] === 'L' ? ' 2' : ''}`, drop = fateAt(r, 'a', f.tick + 150)!.maul!.drop; let old: Vector3 | undefined;
    for (let t = drop - 12; t < drop + 12; t++) { const at = spot(s.at(t).get(limb)!); if (old) assert.ok(at.distanceTo(old) < .25, `the ${part} jumps ${at.distanceTo(old)} m at ${t - drop}`); old = at; }
  }
  // which way someone faces turns right round as the back comes past level
  const { f } = when(bitten('armR'), f => f.off === 'armR'), bend = (a: number) => { J.fill(0); inJaws(new Matrix4().makeRotationX(Math.PI / 2 + a).elements, f, f.tick - 4, .3); return [J[TP], J[TR]]; }, a = bend(-.02), b = bend(.02);
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < .3, `the trunk goes from ${a} to ${b}`);
});
test('whoever is shot off the wall in the gallery is heard to land as the head touches the ground, not after it sank in', () => {
  const { r, t: T, f } = when(T => scene([{ meta: { type: 'footman', side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60, [lean, y, z] = topple(s); return [0, y, z, AX(1, 0, 0, lean), s ? ANIM.down : 0]; } }], { tick: T, part: 'body', how: 'arrow', by: 'x' }, 'Shot'), f => f.landed), s = studio(r); let touch = 0, low = 9;
  for (let t = T - 30; t < T + 100; t++) { const y = spot(s.at(t).get('a head')!, 0, .25).y; if (t <= T) continue; low = Math.min(low, y); if (!touch && y < .05) touch = t; }
  assert.ok(low > -.08, `the head goes ${low} m into the ground`); assert.ok(f.cues.some(c => c[0] === f.landed && c[1] === 'slam' && c[2] >= .9), 'the landing is the loudest of it'); assert.ok(Math.abs(f.landed! - touch) <= 1, `it touches at ${touch - T} and lands at ${f.landed! - T}`);
});

/** A deck strikes whoever stands under it, hangs a second on its ropes and only then comes down. The battle keeps them on their feet as long. */
const hung = (T: number) => scene([
  { meta: { type: 'shield', side: 'raid' }, at: t => { const a = 1.5 * Math.min(1, Math.max(0, t - T - 66) / 24); return [0, .27 + .6 * Math.cos(a), 0, AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
  { meta: { kind: 'board', dims: [3.15, .14, 1.8] }, at: t => [0, t < T ? 2 + (T - t) * .06 : t < T + 60 ? 2 : Math.max(.45, 2 - ((t - T - 60) / 24) ** 2), 0, new Quaternion(), 0] },
], { tick: T, part: 'body', how: 'blow' }, 'Crushed by Deck 01');

test('whoever a deck comes down on holds it up on bent legs as long as it hangs, goes down exactly as it does, and is flat once it has him', () => {
  const { r, t: T, f } = when(hung, f => f.flat && !f.burst && !f.off && f.neck === undefined), s = studio(r), at: Record<number, { chest: number; head: number; hand: number; hips: number }> = {};
  for (let t = T - 30; t < T + 110; t++) { const seen = s.at(t), m = seen.get('a torso')!; at[t - T] = { chest: spot(m, 0, .3).y, head: spot(seen.get('a head')!, 0, .25).y, hand: Math.max(...[...seen].filter(([k]) => /^a (hand|fore|cuff)/.test(k)).map(([, m]) => spot(m, 0, -.2).y)), hips: spot(m).y }; }
  const wood = (t: number) => t < 60 ? 1.93 : Math.max(.38, 1.93 - ((t - 60) / 24) ** 2);
  for (const t of [20, 30, 45, 60]) assert.ok(at[t].hips < at[-2].hips - .08 && at[t].chest > .85 && at[t].hand > 1.55, `${t} ticks on: hips ${at[t].hips}, chest ${at[t].chest}, hands ${at[t].hand}`);
  for (let t = 6; t < 80; t++) assert.ok(at[t].head < wood(t) + .02, `the head is at ${at[t].head} on tick ${t}, the wood at ${wood(t)}`);
  assert.ok(f.pressed! > T + 60 && f.cues.some(c => c[1] === 'slam' && c[2] > 1 && c[0] === f.pressed) && !f.cues.some(c => c[1] === 'slam' && c[2] > .6 && c[0] < f.pressed!), 'the great blow is heard as it comes all the way down');
  assert.ok(at[f.pressed! - T + 16].chest < .5, 'and is down once it has');
});

test('a dead man who rolls into the moat splashes once, and so does what flies in from his hands', () => {
  const T = 120, make = (T: number) => { const r = scene([
    { meta: { type: 'footman', side: 'raid' }, at: t => { const s = Math.max(0, t - T); return [s < 40 ? 0 : Math.min(2.4, (s - 40) * .04), s < 80 ? .87 - .57 * Math.min(1, s / 30) : Math.max(-1.2, .3 - (s - 80) * .03), 0, AX(1, 0, 0, Math.min(1.5, s * .05)), s ? ANIM.down : 0]; } },
    { meta: { kind: 'log', dims: [.36, 5, .36] }, at: t => [-1.6 + Math.max(0, t - T + 40) * .02, .36, 0, AX(1, 0, 0, Math.PI / 2), 0] },
  ], { tick: T, part: 'legL', how: 'blow' }, 'Crushed by Log 01'); r.scenario = { ...r.scenario, moats: [{ x0: .3, x1: 9, z0: -9, z1: 9 }, { x0: -9, x1: -.3, z0: -9, z1: 9 }, { x0: -9, x1: 9, z0: -9, z1: -.3 }, { x0: -9, x1: 9, z0: .3, z1: 9 }] }; return r; };
  const r = make(T), wet = indexOf(r).thumps.filter(t => t.water && t.slot === 0); assert.equal(wet.length, 1); assert.ok(Math.abs(wet[0].tick - T - 97) < 8, `at ${wet[0].tick - T}`);
  const cues = goreCues(r, T, T + 90); assert.ok(cues.some(c => c.name === 'splash'), 'nothing heard of the sword'); assert.ok(!cues.some(c => c.name === 'clash' && c.vol < .4), 'and no ring of steel on stone');
  assert.equal(fateAt(r, 'a', T + 90)!.wash?.length, cues.filter(c => c.name === 'splash').length);
});

test('cut in half, the legs stand a moment and the chest is down first, and the board was not laid flat for the blade', () => {
  const { r, t: T } = when(cutDown('footman', 'body'), f => f.half), s = studio(r), hips = new Map<number, number>(); let chest = 9, flat = 0;
  for (let t = T - 30; t < T + 30; t++) { const seen = s.at(t), board = [...seen].find(([k]) => /^a (round|shield|kite)/.test(k))?.[1]; if (t < T && board) flat = Math.max(flat, Math.abs(new Vector3().setFromMatrixColumn(board, 2).normalize().y));
    const thigh = seen.get('a thigh') ?? seen.get('a hip'); if (thigh) hips.set(t - T, spot(thigh).y); if (t === T + 24) chest = spot(seen.get('a torso')!).y; }
  assert.ok(hips.size, [...s.at(T + 5).keys()].join()); assert.ok(hips.get(3)! - hips.get(10)! < .07, `the hips sink ${hips.get(3)! - hips.get(10)!} m at once`); assert.ok(chest < .3, `the chest is still ${chest} m up`); assert.ok(flat < .7, `the board lies flat: ${flat}`);
  assert.ok(!deathSounds(r, T, T + 90, true).some(c => c.name === 'fall'), 'and he does not gasp any more');
});

test('a warg that drags someone stands on its paws and does not slide, and a jump to just after the tear shows what playing up to it does', () => {
  const { r, t: T, f } = when(bitten('legL'), f => f.off === 'legL'), s = studio(r), old: Vector3[] = [], paws: Vector3[] = []; let slide = 0, n = 0, set = 0;
  const batch = (s.p.people as never as { actors: { warg: { set(i: number, m: Matrix4): void } } }).actors.warg, set0 = batch.set; batch.set = function (i, m, ...x: []) { if (PAWS.includes(i)) paws.push(spot(m)); return set0.call(this, i, m, ...x); };
  for (let t = T - 60; t < f.tick + 12; t++) {
    paws.length = 0; s.at(t); if (t < T + 14 || t > f.tick - 2) continue;
    paws.slice(0, 4).forEach((p, i) => { if (old[i]) { if (p.y < .06 && old[i].y < .06) { slide += Math.hypot(p.x - old[i].x, p.z - old[i].z); n++; } else if (p.y > .06 && old[i].y <= .06) set++; } old[i] = p; });
  }
  assert.ok(n > 100 && slide / n < .005, `${1000 * slide / n} mm a tick under a paw that stands`); assert.ok(set >= 8, `only ${set} steps back`);
  const far = spot(studio(r).at(f.tick + 11).get('a torso')!).distanceTo(spot(s.at(f.tick + 11).get('a torso')!)); assert.ok(far < .07, `${far} m apart after a jump`);
});

test('a warg that comes in from the front knocks the shield up and out of its way instead of biting through it', () => {
  const { r, t: T, f } = when(T => bitten('legR', 'guard')(T), f => f.off === 'legR' && !!f.maul), s = studio(r), at = (t: number) => spot([...s.at(t)].find(([k]) => k === 'a heater')![1]);
  const held = at(T - 1); let low = 9; for (let t = T; t < T + 24; t++) { const p = at(t); if (t > T + 3) low = Math.min(low, p.y); }
  assert.ok(f.off && low > held.y - .15, `the shield is down to ${low} m from ${held.y} while the head is under it`);
});
test('a hand on the ground that passes under its own shoulder does not swap the elbow over', () => {
  // three ticks of a man bowled over by the swinging log: which way is up from his chest, and where the hand is from the shoulder
  const back = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(.76, -.15, -.63).normalize(), new Vector3(0, 1, 0))), arm = new Matrix4(), way = [[.09, .33, .94, .1], [.36, .76, .53, .1], [.47, .87, .16, .16]];
  const most = (clear: boolean) => { let far = 0, was: Vector3 | undefined; for (const [x, y, z, l] of way) { arm.makeTranslation(-.2, .48, 0).premultiply(back); const hand = new Vector3(x * l - .2, y * l + .48, z * l).applyMatrix4(back); if (clear) clearOf(hand, arm, back, -1, 1, 1); reach(arm, back, -1, hand.applyMatrix4(back.clone().invert()), .2, 1); const elbow = spot(arm, 0, -.27); if (was) far = Math.max(far, elbow.distanceTo(was)); was = elbow; } return far; };
  const kept = most(true), bare = most(false); assert.ok(bare > .3 && kept < bare * .6, `the elbow goes ${kept} m in a tick, and ${bare} if nothing keeps the hand clear`);
});

test('the dust of a deck and of a rock that land is seen beside them, not hidden under them', () => {
  // how much dust there is to see further than so many metres from the middle of it
  const beside = (far: number, x: number, z: number, draw: (fx: never) => void) => { let sum = 0; draw(Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(16), chips() { }, sparks() { }, put(_: number, px: number, _y: number, pz: number, size: number, _c: unknown, alpha: number) { if (Math.hypot(px - x, pz - z) > far) sum += alpha * size; } }) as never); return sum; };
  const { r, f } = when(hung, f => f.flat && !f.burst && !f.off && f.neck === undefined), deck = beside(.9, f.at![0], f.at![2], (fx: { spurts(r: Recording, t: number): void }) => fx.spurts(r, f.pressed! + 15)); assert.ok(deck > 3, `beside the deck: ${deck}`);
  const rock = beside(.5, 0, 0, (fx: { thump(t: object, s: number, k: number): void }) => fx.thump({ p: [0, .36, 0], v: [0, -5, 0], power: 1.5, slot: 0, stone: true, tick: 0 }, .05, 1)); assert.ok(rock > .8, `beside the rock: ${rock}`);
});

test('a rock on somebody never leaves every limb straight, and one that only breaks a neck stays clean', () => {
  const rock = (part: Wound['part']) => (T: number) => scene([
    { meta: { type: 'footman', side: 'home' }, at: t => { const u = Math.min(1, Math.max(0, t - T) / 40), a = -1.5 * u * u; return [0, .27 + .6 * Math.cos(a), 0, AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
    { meta: { kind: 'boulder', type: undefined, side: 'raid', dims: [.36, .36, .36] }, at: t => [0, t < T ? 1.95 : Math.max(.42, 1.95 - (t - T) * .1), -.3, new Quaternion(), 0] },
  ], { tick: T, part, how: 'blow' }, 'Struck by a rock');
  for (let T = 120; T < 160; T++) { const f = fateAt(rock('body')(T), 'a', T + 200)!; assert.ok(!f.flat || f.burst || Object.values(f.broken).some(Number.isFinite), `nothing is broken at ${T}`); }
  const marks = (want: (f: Fate) => unknown) => { const { r, t } = when(rock('head'), want), s = studio(r), stain = (s.p.people as never as { b: { stain: { put(m: Matrix4): void } } }).b.stain, put = stain.put; let n = 0; stain.put = function (m) { const e = m.elements; if (Math.hypot(e[12], e[13] - .42, e[14] + .3) < .37) n++; return put.call(this, m); }; s.at(t + 60); return n; };
  // one spot is his own, on the neck beside it
  assert.ok(marks(f => f.neck !== undefined && !f.burst && !f.flat) < 4); assert.ok(marks(f => f.burst) > 10);
  const drops = (want: (f: Fate) => unknown) => { const { r, t } = when(rock('head'), want); let n = 0; const count = () => { n++; }, fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(16), trails: new Map(), tone: { copy() { return this; }, lerp() { return this; } }, spurts() { }, put: count, dust(...a: number[]) { n += a[3]; }, chips(...a: number[]) { n += a[3]; } }) as { blood(r: Recording, t: number): void }; for (const by of [2, 60, 150]) fx.blood(r, t + by); return n; };
  assert.equal(drops(f => f.neck !== undefined && !f.burst && !f.flat && !f.off), 0, 'a neck that only snaps does not bleed'); assert.ok(drops(f => f.burst) > 30);
  let sparks = 0, dust = 0; const fx = Object.assign(Object.create(Particles.prototype), { chips() { }, dust() { dust++; }, sparks() { sparks++; } }) as { thump(t: object, s: number, k: number): void }, thump = (y: number) => fx.thump({ p: [0, y, 0], v: [0, -5, 0], power: 1.5, slot: 0, stone: true, tick: 0 }, 0, 1);
  thump(.36); assert.deepEqual([sparks, dust], [0, 1], 'a rock on grass throws up dust and no sparks'); thump(1.5); assert.equal(sparks, 1);
});
test('a blade that cuts someone apart starts from behind the hip and runs on round past the other side', () => {
  for (const [type, part, want] of [['footman', 'body', (f: Fate) => f.half], ['axeman', 'head', (f: Fate) => f.off === 'head']] as const) {
    const { r, t: T } = when(cutDown(type, part), want), s = studio(r); let back = -9, on = -9;
    for (let t = T - 45; t < T + 20; t++) { const m = s.at(t).get('b longsword')!, tip = spot(m, 0, 0, 1.17); if (t < T - 40) continue; // the one who strikes stands at z 1.08 and looks down it
      if (t < T - 6 && tip.x > .8) back = Math.max(back, tip.z); if (t > T && tip.x < -.8) on = Math.max(on, tip.z); if (t < T - 8) assert.ok(tip.distanceTo(spot(m)) > .5 && Math.hypot(spot(m).x, spot(m).z) > .6, 'the hilt stays off him till then'); }
    assert.ok(back > 1.6, `drawn back only to ${back}`); assert.ok(on > 1.08, `the blade stops at ${on}, not past his own side`);
  }
});
test('the blade that cuts someone in half is up beside the shoulder until it comes, and is not in him before he parts', () => {
  const { r, t: T } = when(cutDown('footman', 'body'), f => f.half), s = studio(r); for (let t = T - 45; t < T + 36; t++) {
    const seen = s.at(t), m = seen.get('b longsword')!, near = Math.min(...Array.from({ length: 60 }, (_, i) => spot(m, 0, 0, i * .02)).filter(p => p.y > .2 && p.y < 1.6).map(p => Math.hypot(p.x, p.z)));
    if (t > T - 40 && t < T - 1) assert.ok(near > .3, `${t - T}: the blade is ${near} m from the middle of him`); if (t === T - 5) assert.ok(spot(m, 0, 0, 1.17).y > 1.9, 'it lies across him before it comes');
    if (t === T + 2) assert.ok(near > .5, `it is still in him, ${near} m`); if (t === T + 35) assert.ok(spot(seen.get('a round')!).x < -.2, 'his shield goes with the cut'); }
});
test('the club is at whoever it kills on the very tick that kills them', () => {
  const { r, t: T, f } = when(T => scene([
    { meta: { type: 'axeman', side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60, u = Math.min(s, .97); return [0, .87 + 4.5 * u - 4.9 * u * u, -4.2 * u, AX(1, 0, 0, -1.5 * Math.min(1, s)), t > T ? ANIM.down : 0]; } },
    { meta: { type: 'troll', side: 'home', dims: [.34, 1.4, .34] }, at: t => { const p = .55 + (t - T) / 103; return [0, 1.74, 1.75, AX(0, 1, 0, Math.PI), p > 0 && p < 1 ? ANIM.sweep + p * .999 : 0]; } },
  ], { tick: T, part: 'armR', how: 'blow' }, 'Struck', [{ tick: T - 57, from: 1, to: 0, bash: false, result: 'windup', pos: [0, .9, .4] }, { tick: T, from: 1, to: 0, bash: false, result: 'hit', pos: [0, .9, .4] }]), f => f.off === 'armR'), s = studio(r);
  const gap = (t: number) => { const seen = s.at(t), club = seen.get('b club')!, him = spot(seen.get('a torso')!, 0, .2); let d = 9; for (let z = .4; z < .8; z += .04) { const p = spot(club, 0, 0, z); d = Math.min(d, Math.hypot(p.x - him.x, p.z - him.z)); } return d; };
  for (let t = T - 30; t < T - 4; t++) gap(t);
  assert.equal(f.tick, T); assert.ok(gap(T - 4) > .8, 'it is not there early'); const at = gap(T); assert.ok(at < .25, `the club is ${at} m from him when he dies`);
});
test('whoever is shot off a wall does not hop off it, and a leg breaks on the sound, as it lands', () => {
  const { r, t: T, f } = when(T => scene([{ meta: { type: 'footman', side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60, [lean, y, z] = topple(s); return [0, y, z, AX(1, 0, 0, lean), s ? ANIM.down : 0]; } }], { tick: T, part: 'body', how: 'arrow', by: 'x' }, 'Shot'), f => f.landed), s = studio(r);
  for (let t = T - 4; t < T + 24; t++) { const k = s.at(t), low = Math.min(...['a shin', 'a shin 2'].map(n => spot(k.get(n)!, 0, -.42).y)); assert.ok(low < f.at![1] + .06, `${t - T} ticks after it both boots are ${low - f.at![1]} m off the wall`); }
  assert.ok(f.cues.some(c => c[1] === 'bone' && c[0] === f.landed), 'the crack comes on the landing');
  for (let t = T + 24; t < T + 120; t++) s.at(t); const k = s.at(T + 120);
  const bend = ['', ' 2'].map(n => { const a = spot(k.get(`a thigh${n}`)!, 0, 0), b = spot(k.get(`a shin${n}`)!, 0, 0), c = spot(k.get(`a shin${n}`)!, 0, -.4); return b.clone().sub(a).setY(0).angleTo(c.sub(b).setY(0)); });
  assert.ok(Math.max(...bend) > 1.9 && Math.min(...bend) < .8 && Math.min(...bend) > .6, `one lower leg is broken for all to see, not both folded alike: ${bend}`);
});
test('the shield of whoever is shot off the wall comes to lie on the ground, clear of his legs', () => {
  const { r, t: T } = when(T => scene([{ meta: { type: 'footman', side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60, [lean, y, z] = topple(s); return [0, y, z, AX(1, 0, 0, lean), s ? ANIM.down : 0]; } }], { tick: T, part: 'body', how: 'arrow', by: 'x' }, 'Shot'), f => f.landed), at = spot(studio(r).at(T + 200).get('a round')!);
  assert.ok(at.y < .12 && at.y > 0, `it hangs ${at.y} m up`); assert.ok(Math.abs(at.x) > .8, `it is ${at.x} m to the side`);
  // the blood of the landing leaves the ground he hits, on the tick he hits it
  const f = fateAt(r, 'a', T + 200)!, slot = r.bodies.findIndex(b => b.id === 'a'), p = new Float32Array(16); pose(r, slot, f.landed!, frameAt(r, f.landed!), p); const floor = p[1] - r.bodies[slot].dims[0] - r.bodies[slot].dims[1] * Math.abs(1 - 2 * (p[3] ** 2 + p[5] ** 2)); let from: number | undefined;
  const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(16), put() { }, dust() { }, chips(at: number[], s: number, _k: number, n: number) { if (n > 30 && s === 0) from = at[1]; } }) as { spurts(r: Recording, t: number): void }; fx.spurts(r, f.landed!);
  let stains = 0; Object.assign(fx, { trails: new Map(), tone: { copy() { return this; }, lerp() { return this; } }, spurts() { }, put() { stains++; } }); (fx as never as { blood(r: Recording, t: number): void }).blood(r, f.landed! + 2); assert.ok(stains > 3, 'the ground under him is still clean');
  assert.ok(from !== undefined && Math.abs(from - floor) < .2, `it starts ${from! - floor} m over the ground`);
});
test('a neck that lies on the ground still jumps, lower each time, and a limb a club tore off slides on where it lands', () => {
  const { r, f } = when(cutDown('footman', 'head'), f => f.off === 'head'), s = studio(r), up: number[] = [];
  const beats = goreCues(r, f.tick + 20, f.tick + 200).filter(c => c.name === 'sever'); assert.ok(beats.length > 2 && beats.length < 6 && beats.every((c, i) => !i || c.vol < beats[i - 1].vol), `${beats.map(c => c.vol)}`); // few enough to count, each fainter
  for (const j of [3, 4, 5, 6]) { const t = f.tick + gore.BEATS[j - 1][0] + 2; s.at(t); assert.equal(goreCues(r, t - 3, t).filter(c => c.name === 'sever').length, 1); let vy = 0; const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(16), put() { }, dust() { }, chips(_p: number[], _s: number, k: number, _n: number, _c: unknown, _v: number, _z: number, _x: number, dy: number) { if (k === f.tick * 37 + j * 11) vy = dy; } }) as { spurts(r: Recording, t: number): void }; fx.spurts(r, t); up.push(vy); }
  for (const [j, [beat]] of gore.BEATS.entries()) { const t = f.tick + beat + 10; s.at(t); let drops = 0; const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, fragments: 0, buf: new Float32Array(16), dust() { }, put(_k: number, _x: number, y: number) { if (y > .12) drops++; } }) as { spurts(r: Recording, t: number): void }; fx.spurts(r, t); if (j) assert.ok(drops > 12, `beat ${j} has ${drops} drops in the air`); }
  assert.ok(up[0] > .8 && up[0] > up[1] && up[1] > up[2] && up[2] > up[3] && up[3] > .3, `${up}`);
  const o = { tick: 9, yaw: 0, at: [0, 0, 0, 0] as [number, number, number, number], flung: true as const, swung: .3, off: 'armR' as const }, w = gore.tossed(o, 9, 1.35), a = gore.tossed(o, 9 + w.T * 60, 1.35), b = gore.tossed(o, 9 + w.T * 60 + 30, 1.35);
  assert.ok(Math.hypot(b.x - a.x, b.z - a.z) > .8, `it slides ${Math.hypot(b.x - a.x, b.z - a.z)} m`);
});
test('the pool under someone beside the moat stops at the edge and does not vanish as it grows', () => {
  const { r, f } = when(cutDown('footman', 'head'), f => f.off === 'head'); (r.scenario as { moats: unknown }).moats = [{ x0: .3, x1: 5, z0: -9, z1: 9 }]; const wide: number[] = [];
  const fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, buf: new Float32Array(16), trails: new Map(), tone: { copy() { return this; }, lerp() { return this; } }, spurts() { }, put(_k: number, x: number, _y: number, z: number, size: number) { if (Math.hypot(x, z) < .1) wide.push(size); } }) as { blood(r: Recording, t: number): void };
  for (const t of [30, 60, 120, 200]) { const n = wide.length; fx.blood(r, f.tick + t); assert.ok(wide.length > n, `no pool ${t} ticks on`); } assert.ok(Math.max(...wide) * .85 <= .4, `${wide}`);
});
test('nothing of whoever is bitten jumps as a warg makes off with the limb early, and going back to just before shows what was there', () => {
  const { r, t: T, f } = when(bitten('legL', 'archer', 36), f => f.off === 'legL'), s = studio(r), head = (t: number) => spot(s.at(t).get('a torso')!, 0, .4); assert.ok(f.tick < T + 74, `it holds on to ${f.tick - T}`);
  const fresh = studio(bitten('legL', 'archer', 36)(T)), first: Vector3[] = []; let far = 0; for (let t = T - 40; t < f.tick + 20; t++) { first[t] = spot(fresh.at(t).get('a torso')!, 0, .4); if (t > f.tick - 5) far = Math.max(far, first[t].distanceTo(first[t - 1])); }
  assert.ok(far < .12, `the chest jumps ${far} m in a tick`); let off = 0; for (let t = T - 40; t < f.tick; t++) off = Math.max(off, head(t).distanceTo(first[t])); assert.ok(off < .02, `seen again it is ${off} m elsewhere`);
});
test('the arms of someone cut in half go on moving while the legs still stand', () => {
  const { r, t: T } = when(cutDown('footman', 'body'), f => f.half), s = studio(r); let old: Vector3 | undefined, far = 0, way = 0;
  for (let t = T - 30; t < T + 12; t++) { const seen = s.at(t), hand = spot(seen.get('a fore')!, 0, -.25).applyMatrix4(seen.get('a torso')!.clone().invert()); if (old && t > T) { far = Math.max(far, hand.distanceTo(old)); if (t < T + 8) way += hand.distanceTo(old); } old = hand; }
  assert.ok(far < .14, `a hand jumps ${far} m in a tick`); assert.ok(way > .1, `it is held still: ${way} m`);
});
test('whoever a club throws turns over in the air in one piece: neither shin nor back swaps sides, and it does not start in mid leap', () => {
  // over and over while they roll about their own length, as the battle has them do
  const { r, t: T } = when(T => scene([
    { meta: { type: 'footman', side: 'home' }, at: t => { const s = Math.max(0, t - T) / 60, a = -5 * Math.min(s, 1.1); return [0, Math.max(.3, .87 + 4 * s - 4.9 * s * s), 3 * Math.min(s, 1.1), AX(1, 0, 0, a).multiply(AX(0, 1, 0, 3 * Math.min(s, 1.1))), t > T ? ANIM.down : 0]; } },
    { meta: { type: 'troll', side: 'raid', dims: [.34, 1.4, .34] }, at: () => [0, 1.74, -1.6, new Quaternion(), 0] },
  ], { tick: T, part: 'body', how: 'blow', yaw: Math.PI }, 'Struck'), f => f.flung && !f.half && !f.burst && !f.off && f.neck !== undefined && (f.broken.legL ?? f.broken.legR) !== undefined), s = studio(r);
  const was = new Map<string, Vector3>(); let start = 0;
  for (let t = T - 20; t < T + 50; t++) { const k = s.at(t), hips = spot(k.get('a torso')!), from = was.get('hips'); was.set('hips', hips);
    if (from && t > T && t < T + 5) start = Math.max(start, Math.hypot(hips.x - from.x, hips.z - from.z));
    for (const n of ['a shin', 'a shin 2']) { const to = spot(k.get(n)!, 0, -.36, 0).sub(hips), o = was.get(n); was.set(n, to); if (o && t > T + 12) assert.ok(o.distanceTo(to) < .22, `${n} jumps ${o.distanceTo(to)} m at ${t - T}`); }
  }
  // he goes with the club, which comes round at .2 m a tick, and no faster
  assert.ok(start < .23, `they leave with a jump of ${start} m`);
  // on their side in the air, a hair's breadth to either side of plumb
  const twist = (up: number) => { J[TY] = 0; halfTurned([0, .99, 0, 0, 0, 0, 1, 0, 0, up, 1, 0], { tick: 0, yaw: 0, flat: 0, broken: {}, cues: [], flung: true, neck: 1 } as never, 60, .2); return J[TY]; };
  assert.ok(Math.abs(twist(.1) - twist(-.1)) < .3, `the back twists by ${twist(.1) - twist(-.1)}`);
});

test('a deck that comes down on bodies drives dust out from under all four of its edges, and a shield lies on the ground and not in it', () => {
  const { r, f, t: T } = when(hung, f => f.flat && !f.burst && !f.off && f.neck === undefined), out = [0, 0, 0, 0], land = indexOf(r).thumps.findLast(t => t.slot === 1)!; assert.ok(land && land.tick > T + 60, 'it is never felt to land');
  const draw = (tick: number) => { out.fill(0); const fx = new Proxy(Object.assign(Object.create(Particles.prototype), { density: 1, buf: new Float32Array(16) }), {}); fx.dust = (p: number[], _s: number, _k: number, n: number) => { if (p[1] < .3) { if (p[0] > 1.6) out[0] += n; if (p[0] < -1.6) out[1] += n; if (p[2] > .9) out[2] += n; if (p[2] < -.9) out[3] += n; } }; fx.rim(r, land, tick); };
  draw(land.tick + 6); assert.ok(out.every(n => n >= 3), `dust at the edges: ${out}`);
  const board = studio(r).at(f.tick + 60).get('a tower')!; for (const x of [-.34, .34]) for (const y of [-.6, .6]) assert.ok(spot(board, x, y, -.09).y > -.02, `a corner of the shield is ${spot(board, x, y, -.09).y} m up`);
});
test('a blade that is about to cut somebody in half is not whipped across his shield on its way back', () => {
  const { r, t: T } = when(cutDown('footman', 'body'), f => f.half), s = studio(r);
  for (let t = T - 30; t < T - 12; t++) { const tip = spot(s.at(t).get('b longsword')!, 0, 0, 1.17); assert.ok(tip.z > .42, `the point is ${tip.z} m from the middle of him ${T - t} ticks before`); }
});
test('those who live shout lower just after somebody died badly, and as loud as ever later', () => {
  const { r, f } = when(cutDown('footman', 'head'), f => f.off === 'head');
  assert.equal(gore.hush(r, f.tick - 2), 1); assert.ok(gore.hush(r, f.tick + 60) < .5); assert.equal(gore.hush(r, f.tick + 200), 1);
});
test('a bolt kicks the shield aside on the tick it goes in', () => {
  const { r, f } = when(T => scene([
    { meta: { type: 'footman', side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60, a = -1.5 * Math.min(1, s * s * 3.4 + s * .9); return [0, .27 + .6 * Math.cos(a), 0, AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
    { meta: { kind: 'engine', type: 'ballista', side: 'home' }, at: () => [0, .5, 8, AX(0, 1, 0, Math.PI), 0] },
  ], { tick: T, part: 'body', how: 'bolt' }, 'Hit by a bolt from Ballista 01'), f => f.half), s = studio(r);
  const face = (t: number) => { const m = s.at(t).get('a round')!; return new Quaternion().setFromRotationMatrix(m.clone().extractRotation(m)); };
  const turned = face(f.tick - 1).angleTo(face(f.tick + 1)); assert.ok(turned > .8, `the shield has turned by ${turned} a tick after the bolt went in`);
});
test('what is torn off or dropped beside rock falls in front of it and does not vanish into it', () => {
  const { r, f } = when(T => { const r = hung(T); r.scenario = { ...r.scenario, terrain: [-1, 1].map(s => ({ c: [s * 5.2, 1.5, 0], h: [3.9, 1.5, 6] })) as never }; return r; }, f => f.flat && !f.burst && !f.off && f.neck === undefined);
  assert.equal(f.walls?.length, 2); const board = studio(r).at(f.tick + 60).get('a tower')!; for (const x of [-.34, .34]) for (const y of [-.6, .6]) assert.ok(Math.abs(spot(board, x, y).x) < 1.32, `a corner of the shield is ${Math.abs(spot(board, x, y).x) - 1.3} m inside the rock`);
  for (let k = 0; k < 400; k++) for (const [i, m] of [[0, .2], [33, .68], [71, .2]]) {
    const w = { ...f, at: [((k * .37) % 1.6) - .8, 0, 0, k * .7] as [number, number, number, number], tick: k * 7, yaw: k * 1.3 }; let old = gore.tossed(w, w.tick, 1, 1, i);
    for (let t = 1; t < 90; t++) { const p = gore.tossed(w, w.tick + t, 1, 1, i); assert.ok(Math.abs(p.x) <= 1.3 - m + 1e-6, `${i} is at ${p.x}`); assert.ok(Math.hypot(p.x - old.x, p.z - old.z) < .13, 'it jumps'); old = p; }
  }
});

test('nobody goes on turning on the ground once the jaws have let go of him', () => {
  for (const part of ['legL', 'legR', 'armL', 'armR'] as const) for (const yaw of [0, 1.2, -1.2, 2.4]) {
    const { r, f } = when(T => { const r = bitten(part)(T); for (const fr of r.frames) { const q = AX(0, 1, 0, yaw).multiply(new Quaternion(fr.xf[3], fr.xf[4], fr.xf[5], fr.xf[6])); [fr.xf[3], fr.xf[4], fr.xf[5], fr.xf[6]] = [q.x, q.y, q.z, q.w]; } return r; }, f => f.off === part), s = studio(r), way = (t: number) => { const e = s.at(t).get('a torso')!.elements; return Math.atan2(e[4], e[6]); };
    for (let t = f.tick - 90; t < f.tick + 40; t++) s.at(t); const from = way(f.tick + 40);
    for (let t = f.tick + 41; t < f.tick + 170; t++) { const d = way(t) - from, turn = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); assert.ok(turn < .26, `${part}, ${yaw}: ${(turn * 57.3).toFixed(0)} degrees round, ${t - f.tick} ticks after`); }
  }
});
test('crunch, bone and cry come as the teeth are on the shin, not before', () => {
  const { r, t: T, f } = when(bitten('legL'), f => f.off === 'legL'), s = studio(r), people = s.p.people as never as { jaws: Map<string, Matrix4> }; let on = 0;
  for (let t = T - 30; t < T + 12 && !on; t++) { const seen = s.at(t), shin = seen.get('a shin 2')!, maw = spot(people.jaws.get('b')!); if (t >= T && Math.min(...[0, -.2, -.42].map(y => spot(shin, 0, y).distanceTo(maw))) < .2) on = t; }
  const cry = Array.from({ length: 20 }, (_, i) => T - 5 + i).find(t => deathSounds(r, t - 1, t, true).length)!, jaw = f.cues.filter(c => c[0] < T + 12 && (c[1] === 'maul' || c[1] === 'bone')).map(c => c[0]);
  assert.ok(on && jaw.length > 1 && [cry, ...jaw].every(t => Math.abs(t - on) <= 1), `teeth on it at ${on - T}, heard at ${[cry, ...jaw].map(t => t - T)}`);
});
test('whoever a club hits goes on the tick it lands, and legs that break as he comes down are whole until then', () => {
  const thrown = (T: number) => scene([
    { meta: { type: 'axeman', side: 'home' }, at: t => { const s = Math.max(0, t - T) / 60, a = -1.5 * Math.min(1, s); return [0, Math.max(.3, .87 + 4 * s - 4.9 * s * s), -3 * Math.min(s, 1), AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
    { meta: { type: 'troll', side: 'raid', dims: [.34, 1.4, .34] }, at: () => [0, 1.74, 1.75, AX(0, 1, 0, Math.PI), 0] },
  ], { tick: T, part: 'armR', how: 'blow' }, 'Struck by Troll 01'), { r, t: T, f } = when(thrown, f => f.off === 'armR' && f.landed && f.broken.legL), s = studio(r);
  let still = new Vector3(); for (let t = T - 20; t < T + 2; t++) { const at = spot(s.at(t).get('a torso')!, 0, .3); if (t === T - 1) still = at; else if (t === T + 1) assert.ok(at.distanceTo(still) > .1, `he has gone ${at.distanceTo(still)} m`); }
  assert.equal(f.broken.legL, f.landed); let bones = 0; for (let t = T + 2; t < f.landed! - 1; t++) bones += [...s.at(t).keys()].filter(k => k.startsWith('a shard')).length; assert.equal(bones, 0, 'bones come out of him in the air');
  assert.ok(swept(f, T + 5) > .3); assert.equal(swept({ ...f, off: 'head' }, T + 5), 0, 'the head parts from a body that stays behind');
});
test('hips and chest of someone a log rolls over go over it', () => {
  const { r, t: T } = when(rolled, f => f.flat && f.flat < .66 && !f.off && !f.burst), s = studio(r), at = new Float32Array(POSE); let deep = -1;
  for (let t = T - 10; t < T + 40; t++) { const m = s.at(t).get('a torso')!; if (t < T || !pose(r, 1, t, frameAt(r, t), at)) continue; for (const y of [0, .42]) { const p = spot(m, 0, y); if (Math.abs(p.x) < .5) deep = Math.max(deep, .2 - Math.hypot(p.y - at[1], p.z - at[2])); } }
  assert.ok(deep < 0, `the trunk is ${deep} m inside the log`);
});
test('a bone that breaks through is a short stump that points away from the log, and it cracks as the log is on him', () => {
  const { r, t: T, f } = when(rolled, f => f.flat && f.flat < .66 && !f.off && !f.burst && f.broken.legL && f.broken.legR), s = studio(r), at = new Float32Array(POSE); let n = 0;
  for (let t = T; t < T + 60; t++) { const seen = s.at(t), end = Math.max(f.broken.legL!, f.broken.legR!); if (t < end + 10 || !pose(r, 1, t, frameAt(r, t), at)) continue;
    for (const k of ['a shard', 'a shard 2']) { const m = seen.get(k); if (!m) continue; const from = spot(m, 0, -.05), to = spot(m, 0, -.15), d = (p: Vector3) => Math.hypot(p.y - at[1], p.z - at[2]); n++; if (d(from) < .45) assert.ok(d(to) > d(from) - .02, `${t - T}: it points into the log`); } }
  const bones = ['a shard', 'a shard 2'].map(() => undefined as Vector3 | undefined); // and it does not snap round as the log rolls away from it
  for (let t = T + 30; t < T + 120; t++) { const seen = s.at(t); ['a shard', 'a shard 2'].forEach((k, i) => { const m = seen.get(k); if (!m) return; const to = new Vector3(0, 1, 0).transformDirection(m); if (bones[i]) assert.ok(to.angleTo(bones[i]!) < .2, `${t - T}: the bone turns ${to.angleTo(bones[i]!)} in a tick`); bones[i] = to; }); }
  assert.ok(n > 5, 'no bone to be seen'); const bone = (s.p.people as never as { b: Record<string, { mesh: { geometry: { boundingBox: { min: Vector3 } | null; computeBoundingBox(): void } } }> }).b.shard.mesh.geometry; bone.computeBoundingBox(); const long = -bone.boundingBox!.min.y; assert.ok(long < .17, `${long} m of bone`);
  const cracks = f.cues.filter(c => c[1] === 'bone').map(c => c[0]); assert.ok(cracks.length && cracks[0] <= T + 8, `the bone cracks ${cracks.map(c => c - T)} ticks after the log is at him`);
});
test('the legs of someone a log rolls over are the same the first time it is played and the second', () => {
  const T = when(rolled, f => f.flat && f.flat < .66 && !f.off && !f.burst).t, r = rolled(T) /* one nobody has looked ahead in */, play = () => { const s = studio(r); return Array.from({ length: 60 }, (_, i) => { const k = s.at(T - 10 + i); return ['a shin', 'a shin 2'].map(n => spot(k.get(n)!, 0, -.36)); }); };
  const first = play(), again = play(); let off = 0; first.forEach((a, i) => a.forEach((p, j) => { off = Math.max(off, p.distanceTo(again[i][j])); })); assert.ok(off < 1e-6, `a boot is ${off} m from where it was`);
});
test('a rock is clean until it lies on somebody, and then only where it does; no bone comes out of an arm beside it', () => {
  const down = (t: number, T: number) => Math.max(.42, 1.95 - Math.max(0, t - T) * .05), rock = (T: number) => scene([
    { meta: { type: 'footman', side: 'home' }, at: t => { const u = Math.min(1, Math.max(0, t - T) / 24), a = -1.5 * u; return [0, .27 + .6 * Math.cos(a), 0, AX(1, 0, 0, a), t > T ? ANIM.down : 0]; } },
    { meta: { kind: 'boulder', type: undefined, side: 'raid', dims: [.36, .36, .36] }, at: t => [0, down(t, T), -.3, new Quaternion(), 0] },
  ], { tick: T, part: 'body', how: 'blow' }, 'Struck by a rock'), { r, t: T, f } = when(rock, f => f.flat && !f.burst && f.pressed && (f.broken.armL || f.broken.armR)), s = studio(r), people = s.p.people as never as { smears(...a: unknown[]): void; b: { stain: { put(m: Matrix4): void } } }, smears = people.smears, put = people.b.stain.put; let marks = 0, bones = 0, high = 0, now = 0, on = false;
  people.smears = function (...a) { on = true; smears.apply(this, a); on = false; }; people.b.stain.put = function (m, ...x: never[]) { if (on) { marks++; high = Math.max(high, m.elements[13] - now); } return (put as (...a: unknown[]) => void).call(this, m, ...x); };
  for (let t = T - 2; t < f.pressed!; t++) s.at(t); assert.equal(marks, 0, 'blood on it before it is down');
  for (let t = f.pressed!; t < f.pressed! + 60; t++) { now = down(t, T); bones += [...s.at(t).keys()].filter(k => k.startsWith('a shard')).length; } assert.ok(marks, 'and none after'); assert.ok(high < .25, `blood ${high} m over the middle of it`); assert.equal(bones, 0, 'a bone comes through beside the rock');
});
test('the back somebody was shot in stays as it is once he has come down off the wall', () => {
  const { r, t: T, f } = when(T => scene([{ meta: { type: 'footman', side: 'raid' }, at: t => { const s = Math.max(0, t - T) / 60, [lean, y, z] = topple(s); return [0, y, z, AX(1, 0, 0, lean), s ? ANIM.down : 0]; } }], { tick: T, part: 'body', how: 'arrow', by: 'x' }, 'Shot'), f => f.landed && f.neck === f.landed), s = studio(r); let was: Matrix4 | undefined, turn = 0;
  for (let t = T - 5; t < f.landed! + 70; t++) { const m = s.at(t).get('a torso')!; if (t === f.landed! + 24) was = m; if (was) turn = Math.max(turn, new Vector3().setFromMatrixColumn(m, 2).normalize().angleTo(new Vector3().setFromMatrixColumn(was, 2).normalize())); }
  assert.ok(turn < .12, `the chest turns ${turn} rad about the arrow`);
});
test('a deck that hangs creaks, once for all those under it', () => {
  const { r, t: T } = when(hung, f => f.flat && !f.burst); assert.ok(goreCues(r, T + 1, T + 59).filter(c => c.name === 'creak').length === 1);
});
test('a drop of blood on the ground is part of the stain a quarter of a second after it falls', () => {
  const sizes: number[] = [], fx = Object.assign(Object.create(Particles.prototype), { density: 1, gore: true, fragments: 0, put(_k: number, _x: number, y: number, _z: number, _s: number, _c: unknown, alpha: number) { if (y < .1) sizes.push(alpha); } });
  fx.chips([0, .3, 0], .4, 7, 40, cBLOOD, 1, .03); assert.ok(sizes.length > 5); sizes.length = 0; fx.fragments = 0; fx.chips([0, .3, 0], .8, 7, 40, cBLOOD, 1, .03); assert.equal(sizes.length, 0, `${sizes.length} still lie there`);
});
test('the jaws throw an arm a hand and a half to either side before it comes off, and the dust at the edge of a deck is a few small puffs', () => {
  const { r, t: T, f } = when(bitten('armL'), f => f.off === 'armL'); let left = 0, right = 0; for (let t = T; t < f.tick; t++) { const x = teeth(r, f, t)![0]; left = Math.min(left, x); right = Math.max(right, x); }
  assert.ok(right - left > .48, `it is thrown ${right - left} m from side to side`);
  const deck = when(hung, f => f.flat).r, land = indexOf(deck).thumps.findLast(t => t.slot === 1)!; let big = 0; const fx = Object.assign(Object.create(Particles.prototype), { density: 1, buf: new Float32Array(16), chips() { }, dust(_p: number[], _s: number, _k: number, n: number, _c: unknown, _v: number, size: number, alpha: number) { big = Math.max(big, n * size * alpha); } }) as { rim(r: Recording, l: unknown, t: number): void };
  fx.rim(deck, land, land.tick + 6); assert.ok(big > 0 && big < .5, `${big}`);
});
