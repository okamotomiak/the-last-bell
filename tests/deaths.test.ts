import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { fateOf, tossed, type Fate } from '../src/game/view/gore.ts';
import { deathSounds, dying, grounded } from '../src/game/view/deaths.ts';
import { J, PeopleArt, newWalk } from '../src/game/view/people.ts';
import { pen } from '../src/game/view/batch.ts';
import { newRecording, type Recording } from '../src/game/recording.ts';
import { ANIM, QP, QQ, STRIDE, type BodyMeta } from '../src/sim/tune.ts';
import type { Wound } from '../src/sim/wounds.ts';

const cue = (f: Fate, name: string) => f.cues.filter(c => c[1] === name).map(c => c[0] - 100);
const blow = (by: Partial<BodyMeta>, part: Wound['part']) => Array.from({ length: 80 }, (_, i) => fateOf({ tick: 100, part, how: 'blow', yaw: Math.PI }, by as BodyMeta, 'Struck', 'footman', i * 31));

test('a club and a rock are heard when they are seen to touch', () => {
  for (const f of blow({ kind: 'unit', type: 'troll' }, 'head')) { assert.deepEqual(cue(f, 'slam'), [2]); assert.equal(f.tick, 102); }
  for (const f of blow({ kind: 'boulder' }, 'head')) for (const t of cue(f, 'neck')) assert.ok(t <= 4, `the neck goes ${t} ticks after the rock`);
});

test('sword and shield leave on their own sides, along the blow', () => {
  for (const yaw of [0, Math.PI]) for (let t = 0; t < 60; t++) for (const i of [33, 71]) {
    const s = tossed({ tick: t, yaw, at: [0, 0, 0, 0] }, t + 200, .85, 1, i, .85);
    assert.ok(s.z * Math.cos(yaw) > .1, 'against the blow'); assert.ok(s.x * (i === 33 ? 1 : -1) > .1, 'through the body');
  }
});

/** Upright at 60, on the ground from 120 on. */
function fall(part: Wound['part'], type: BodyMeta['type'] = 'footman'): Recording {
  const r = newRecording(1, {} as never, { moats: [] } as never); r.bodies = [{ slot: 0, id: 'a', kind: 'unit', type, dims: [.27, .6, .27], born: 0, died: Infinity } as BodyMeta];
  for (let tick = 0; tick <= 180; tick += 3) { const a = Math.min(1, Math.max(0, (tick - 60) / 60)) ** 2 * 1.5, xf = new Int16Array(STRIDE); xf[1] = (.27 + .6 * Math.cos(a)) * QP; xf[3] = Math.sin(a / 2) * QQ; xf[6] = Math.cos(a / 2) * QQ; r.frames.push({ tick, n: 1, xf }); }
  r.events = [{ tick: 60, type: 'down', id: 'a', contacts: [], observed: '', inferred: 'Struck', pos: [0, 0, 0] }]; r.wounds = [{ tick: 60, id: 'a', part, how: 'cut', by: '', yaw: 0, pitch: 0, last: true }]; return r;
}
test('the cry comes with the blow and the fall with the ground, whether watched or sought', () => {
  const r = fall('body'), names = (a: number, b: number) => deathSounds(r, a, b).map(s => s.name), at = grounded(r, 'a')!;
  assert.ok(at > 100 && at <= 123, `on the ground at ${at}`); assert.deepEqual(names(59, 60), ['effort']); assert.deepEqual(names(60, at - 1), []); assert.deepEqual(names(at - 1, at), ['fall']);
  assert.deepEqual(deathSounds(fall('head'), 59, 60), []); assert.equal(deathSounds(fall('body', 'orc'), 59, 60)[0].name, 'grunt');
  // a recording still being made says nothing before it knows
  const live = fall('body'), rest = live.frames.splice(30); assert.equal(grounded(live, 'a'), undefined); live.frames.push(...rest); assert.equal(grounded(live, 'a'), at);
});

test('they die differently by where they are hit', () => {
  const upright = new Matrix4().elements, shape = (part: Wound['part'], how: Wound['how'], yaw: number, type = 'footman') => { J.fill(0); dying(upright, .35, type, .4, { part, how, yaw }); return Float32Array.from(J); };
  const all = [shape('body', 'cut', Math.PI), shape('body', 'cut', 0), shape('body', 'arrow', Math.PI), shape('legL', 'cut', Math.PI), shape('head', 'cut', Math.PI), shape('armR', 'cut', Math.PI), shape('body', 'cut', Math.PI, 'zombie'), shape('body', 'cut', Math.PI, 'troll')];
  all.forEach((a, i) => all.slice(0, i).forEach((b, k) => assert.ok(a.some((v, n) => Math.abs(v - b[n]) > .25), `${i} dies like ${k}`)));
  assert.ok(all.flatMap(a => [...a]).every(Number.isFinite));
});

test('whoever a log runs down goes under it, not into the ground', () => {
  const people = new PeopleArt(), actor = people['actors'].footman, walk = newWalk(), v = new Vector3(), m = new Matrix4(); actor['binds'] = Array.from({ length: 14 }, () => new Matrix4()); people.gore = true;
  const fate: Fate = { tick: 100, yaw: -1.6, flat: .68, slow: 6, broken: {}, cues: [], at: [0, 0, 0, 0] }; let low = 9, tall = 9;
  for (let t = 40; t < 150; t++) {
    for (const b of people.all) b.begin(); pen.reset(); const down = t >= 100, tilt = Math.min(1, Math.max(0, (t - 100) / 28)) ** 2 * 1.5, q = new Quaternion().setFromAxisAngle(v.set(0, 0, 1), tilt), c = Math.cos(tilt);
    const feet = new Matrix4().makeTranslation(0, .27 + .6 * c, 0).multiply(m.makeRotationFromQuaternion(q)).multiply(new Matrix4().makeTranslation(0, -.87, 0));
    walk.d += down ? 0 : 1.4 / 60; people.draw('footman', feet, down ? ANIM.down : ANIM.move, down ? (t - 100) / 60 : 0, down ? 0 : 1.4, walk, t / 60, 1 / 60, .4, down ? 0 : 1, 0, 0, 1, undefined, t, undefined, undefined, undefined, undefined, down ? 0 : undefined, undefined, undefined, false, undefined, undefined, 'a', false, undefined, down ? fate : undefined);
    if (!down) continue; const bones = actor['poses'].value.image.data as Float32Array;
    for (const shin of [5, 9]) low = Math.min(low, v.set(0, -.4, 0).applyMatrix4(m.fromArray(bones, shin * 16)).y); if (t === 122) tall = v.set(0, .7, 0).applyMatrix4(m.fromArray(bones, 0)).y;
  }
  assert.ok(low > -.15, `a boot ${low} deep`); assert.ok(tall < .3, `the head is still ${tall} up under the log`);
});
