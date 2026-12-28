import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { dying, grounded } from '../src/game/view/deaths.ts';
import { J } from '../src/game/view/people.ts';
import { tossed } from '../src/game/view/gore.ts';
import { bounces, drives, downAt, falling, laid, plain, shotBy, shotOf, struck, type Fall } from '../src/game/view/shot.ts';
import { newRecording, type Recording } from '../src/game/recording.ts';
import { QP, QQ, STRIDE, type BodyMeta } from '../src/sim/tune.ts';
import type { Wound } from '../src/sim/wounds.ts';

const seeds = Array.from({ length: 200 }, (_, i) => (i + .5) / 200), by = (part: Wound['part'], o: Partial<Wound> = {}, type = 'footman', clear = true) => seeds.map(s => shotBy({ part, how: 'arrow', yaw: Math.PI, ...o }, type, s, clear));
/** Shot at tick 60 and tipped over forwards by the battle, on the ground from 120 on. */
function shot(o: Partial<Wound> = {}, body: Partial<BodyMeta> = {}, high = 0, slot = 0): Recording {
  const r = newRecording(1, {} as never, { moats: [], terrain: [] } as never); r.bodies = Array.from({ length: slot + 1 }, (_, i) => ({ slot: i, id: i === slot ? 'a' : `o${i}`, kind: 'unit', type: 'footman', dims: [.27, .6, .27], born: 0, died: Infinity, ...i === slot ? body : {} }) as BodyMeta);
  for (let tick = 0; tick <= 300; tick += 3) { const a = Math.min(1, Math.max(0, (tick - 60) / 45)) ** 2 * 1.57, xf = new Int16Array(STRIDE * (slot + 1)); for (let i = 0; i <= slot; i++) { const o = i * STRIDE, t = i === slot ? a : 0; xf[o] = i === slot ? 0 : (20 + i) * QP; xf[o + 1] = (.27 + .6 * Math.cos(t) + high) * QP; xf[o + 3] = Math.sin(t / 2) * QQ; xf[o + 6] = Math.cos(t / 2) * QQ; } r.frames.push({ tick, n: slot + 1, xf }); }
  r.events = [{ tick: 60, type: 'down', id: 'a', contacts: [], observed: '', inferred: 'Hit by an arrow', pos: [0, 0, 0] }]; r.wounds = [{ tick: 60, id: 'a', part: 'body', how: 'arrow', by: '', yaw: Math.PI, pitch: 0, last: true, ...o }]; return r;
}

test('where it strikes decides how they go, and not all of them alike', () => {
  const falls = (part: Wound['part']) => new Set(by(part).map(s => s!.fall)); assert.deepEqual([...falls('head')], ['limp']); assert.deepEqual([...falls('legL')], ['trip']); assert.deepEqual([...falls('armR')], ['spin']); assert.deepEqual([...falls('body')].sort(), ['back', 'knees']);
  const over = by('body').filter(s => s!.over).length; assert.ok(over > 60 && over < 180, `${over} of 200 go over backwards`);
});
test('nobody is knocked over backwards from behind, against a wall or with a leg shot from under him', () => {
  for (const all of [by('body', { yaw: 0 }), by('head', { yaw: 0 }), by('body', {}, 'footman', false), by('legR')]) assert.ok(all.every(s => s && !s.over));
});
test('it is for arrows, bolts and what a man does with a blade, and only for those built like a man', () => {
  for (const how of ['blow', 'spike', 'burn'] as Wound['how'][]) assert.ok(by('body', { how }).every(s => !s), how); for (const type of ['troll', 'warg', 'golem', 'siegeGiant', 'sapper', 'bowman']) assert.ok(by('body', {}, type).every(s => !s), type);
  assert.ok(by('body', { how: 'bolt' }).every(s => s)); assert.equal(shotOf(shot({}, {}, 3), 'a'), undefined, 'not from a wall'); assert.ok(shotOf(shot(), 'a'));
});
test('he stands for a moment, falls without a stop or a step back in time, and catches up with the battle', () => {
  for (const s of [...by('body'), ...by('armL'), ...by('legL'), ...by('head')]) { let was = 0; for (let t = 0; t < 2; t += 1 / 60) { const at = falling(s!, t); assert.ok(at >= was - 1e-9 && at - was < .045 && at <= t + 1e-9, `${at} after ${was}`); if (t < s!.holds && !s!.over) assert.ok(at < 1e-9); was = at; } assert.ok(Math.abs(falling(s!, 1.9) - 1.9) < 1e-9); assert.ok(Math.abs(drives(s!, 2.2) - (s!.over ? s!.shoves : 0)) < 1e-6, 'past his heels he stays where it drove him'); }
});
test('the shock is there within three ticks, and no joint jumps while it lasts', () => {
  for (const fall of ['knees', 'back', 'spin', 'trip', 'limp'] as Fall[]) for (const part of ['body', 'armL', 'armR', 'legL', 'head'] as const) for (const s of by(part).filter(s => s!.fall === fall).slice(0, 12)) { const up = new Matrix4().elements; let was: Float32Array | undefined;
    for (let i = 0; i <= 60; i++) { J.fill(0); dying(up, i / 60, 'footman', s!.seed, { part, how: 'arrow', yaw: Math.PI }, 1, undefined, undefined, s); if (i === 3) assert.ok(J.some(v => Math.abs(v) > .12), `${fall} feels nothing`); if (was && i > 4) J.forEach((v, n) => assert.ok(Math.abs(v - was![n]) < .5, `${fall}: joint ${n} jumps ${(v - was![n]).toFixed(2)} at tick ${i}`)); assert.ok(J.every(Number.isFinite)); was = Float32Array.from(J); } }
});
test('once he is on the ground nothing of it is left', () => { for (const s of by('body').slice(0, 20)) { J.fill(0); struck(s!, 1.2, 1); assert.ok(J.every(v => v === 0)); } });
test('he goes over as far as the battle tips him, but straight on his back or his face, and stands as he was until then', () => {
  const q = new Quaternion(), v = new Vector3(), s = { ...by('body').find(s => s!.over)!, faces: .7, heads: .7 + Math.PI }; laid(q, s); assert.ok(v.set(0, 0, 1).applyQuaternion(q).distanceTo(new Vector3(Math.sin(.7), 0, Math.cos(.7))) < 1e-6);
  for (const a of [.3, .9, 1.5]) for (const side of [0, 1, 2.5]) { q.setFromAxisAngle(new Vector3(Math.cos(side), 0, Math.sin(side)), a); laid(q, { ...s, tips: a }); v.set(0, 1, 0).applyQuaternion(q); assert.ok(Math.abs(v.y - Math.cos(a)) < 1e-6 && v.x * Math.sin(.7) + v.z * Math.cos(.7) < -.9 * Math.sin(a)); assert.ok(v.set(0, 0, 1).applyQuaternion(q).y > 0, 'face up'); }
  for (const s of by('body')) { laid(q.identity(), { ...s!, faces: 0, heads: 1 }, 2); assert.ok(Math.abs(v.set(0, 1, 0).applyQuaternion(q).y) < 1e-6, 'he does not stay standing against his neighbour'); }
  q.setFromAxisAngle(new Vector3(1, 0, 0), 1.2); laid(q, s, .05); assert.ok(v.set(0, 1, 0).applyQuaternion(q).y > .95, 'flung over by the battle in no time he is still seen to fall');
  laid(q.set(.1, .2, .3, .9).normalize(), { ...s, heads: undefined }); assert.ok(Math.abs(q.x / q.w - 1 / 9) < 1e-6, 'beside a wall the battle knows better');
});
test('whoever is cut down goes over away from the one who did it, whichever side he stood on', () => {
  for (let slot = 1; slot < 6; slot++) for (const from of [0, 1.5, 2.2, 3.1, -1.5, -.6]) { const r = shot({ how: 'cut', by: 'o0', yaw: 1.6 }, {}, 0, slot); (r.bodies[0] as { type?: string }).type = 'guard'; for (const f of r.frames) { f.xf[0] = Math.sin(from) * QP; f.xf[2] = Math.cos(from) * QP; }
    const s = shotOf(r, 'a')!; assert.ok(Math.cos(s.heads! - from) < -.99, 'away from him'); assert.equal(s.over, Math.abs(from) < 1.9);
    const v = new Vector3(0, 0, 1), p = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 1.5); laid(p, s, 2); assert.ok(v.applyQuaternion(p).y * (s.over ? 1 : -1) > .9, 'on his back or his face, not on his side'); }
});
test('he is heard to fall when he is seen to', () => {
  const slot = [0, 1, 2, 3, 4, 5].find(i => shotOf(shot({}, {}, 0, i), 'a'))!, r = shot({}, {}, 0, slot); assert.equal(grounded(r, 'a'), 60 + Math.round(downAt(shotOf(r, 'a')!) * 60));
  for (const s of [...by('body'), ...by('head'), ...by('legL')]) { assert.ok(downAt(s!) > .4 && downAt(s!) < 1.4, `${downAt(s!)}`); assert.equal(bounces(s!, downAt(s!) - .02), 0); assert.equal(bounces(s!, downAt(s!) + .4), 0); }
});
test('what he held leaves his hand, lands and stays', () => { const slot = [0, 1, 2, 3, 4, 5].find(i => shotOf(shot({}, {}, 0, i), 'a'))!, s = shotOf(shot({}, {}, 0, slot), 'a')!; assert.ok(s.lets!.tick >= 60 && s.lets!.tick < 120); const a = tossed(s.lets!, 160, .85, 1, 71, .85), b = tossed(s.lets!, 300, .85, 1, 71, .85); assert.deepEqual([a.x, a.y, a.z], [b.x, b.y, b.z]); assert.ok(Math.hypot(a.x, a.z) < 2.5 && a.y < .2); });
test('run through by a man he falls the same way, but not by a beast, and not when it takes his head or cuts him in two', () => {
  const cut = (type: string, o: Partial<Wound> = {}) => { const r = shot({ how: 'cut', by: 'o0', ...o }, {}, 0, 1); (r.bodies[0] as { type?: string }).type = type; return shotOf(r, 'a'); };
  assert.ok(cut('guard')); assert.ok(cut('footman', { yaw: 1.5 })); assert.equal(cut('warg'), undefined); assert.equal(cut('troll'), undefined); assert.equal(cut('guard', { by: '' }), undefined, 'nobody did it');
  const f = { tick: 0, yaw: 0, flat: 0, broken: {}, cues: [] }; assert.ok(plain(f) && plain({ ...f, off: 'armL' })); for (const o of [{ off: 'head' }, { half: true }, { flat: .5 }, { flung: true }, { neck: 4 }, { swung: 1 }] as const) assert.ok(!plain({ ...f, ...o }));
});
