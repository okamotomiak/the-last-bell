import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { fateAt, fateOf, tossed, type Fate } from '../src/game/view/gore.ts';
import { deathSounds, dying, grounded } from '../src/game/view/deaths.ts';
import { J, PeopleArt, newWalk } from '../src/game/view/people.ts';
import { pen } from '../src/game/view/batch.ts';
import { Painter } from '../src/game/view/painter.ts';
import { newRecording, type Recording } from '../src/game/recording.ts';
import { D, yard } from './people.lab.ts';
import { ANIM, QP, QQ, QS, STRIDE, type BodyMeta } from '../src/sim/tune.ts';
import { PAWS, embody, id } from './warg.lab.ts';
import type { Wound } from '../src/sim/wounds.ts';

const cue = (f: Fate, name: string) => f.cues.filter(c => c[1] === name).map(c => c[0] - 100);
const blow = (by: Partial<BodyMeta>, part: Wound['part']) => Array.from({ length: 80 }, (_, i) => fateOf({ tick: 100, part, how: 'blow', yaw: Math.PI }, by as BodyMeta, 'Struck', 'footman', i * 31));

test('a club and a rock are heard when they are seen to touch', () => {
  for (const f of blow({ kind: 'unit', type: 'troll' }, 'head')) { assert.deepEqual(cue(f, 'slam'), [0]); assert.equal(f.tick, 100); }
  for (const f of blow({ kind: 'boulder' }, 'head')) { const all = cue(f, 'neck'); if (!all.length) continue; assert.deepEqual(all, [36], 'he stands on it, then the neck gives, once'); assert.ok(cue(f, 'knock').includes(0), 'and the knock on his head is heard as it lands'); }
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
  assert.ok(at > 100 && at <= 123, `on the ground at ${at}`); assert.deepEqual(names(59, 60), ['cry']); assert.deepEqual(names(60, at - 1), []); assert.deepEqual(names(at - 1, at), ['fall']);
  assert.deepEqual(deathSounds(fall('head'), 59, 60), []); assert.equal(deathSounds(fall('body', 'orc'), 59, 60)[0].name, 'grunt');
  // a recording still being made says nothing before it knows
  const live = fall('body'), rest = live.frames.splice(30); assert.equal(grounded(live, 'a'), undefined); live.frames.push(...rest); assert.equal(grounded(live, 'a'), at);
});

test('nobody without a head cries out, and a club is felt when it is seen to touch', () => {
  const by = (type: BodyMeta['type'], how: Wound['how'], want: (f: Fate) => unknown) => { for (let t = 60; t < 260; t++) {
    const r = fall('body'); r.bodies.push({ ...r.bodies[0], slot: 1, id: 'k', type }); r.events[0].tick = r.wounds![0].tick = t; Object.assign(r.wounds![0], { by: 'k', how, part: want.length ? 'body' : 'armR' }); if (type === undefined) r.bodies[1].kind = 'boulder';
    const f = fateAt(r, 'a', t + 9); if (f && want(f)) return deathSounds(r, t - 1, t + 9, true).filter(s => s.name === 'cry').length ? [0, 1, 2, 3].find(d => deathSounds(r, t + d - 1, t + d, true).some(s => s.name === 'cry')) : 'none'; } };
  assert.equal(by(undefined, 'blow', f => f.burst), 'none'); assert.equal(by('troll', 'blow', f => f.flung), 0); assert.equal(by('knight', 'cut', f => f.half), 0);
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

type Path = (tick: number) => { p: [number, number, number]; q?: Quaternion; aux?: number; hp?: number };
/** Bodies on known paths, drawn by the painter without their models: every joint is where its bone is. */
function stage(cast: [Partial<BodyMeta>, Path][], ticks: number, more: Partial<Recording>) {
  const r = newRecording(1, D('timber', []), yard([])), p = new Painter(), people = p.people, m = new Matrix4(), v = new Vector3(); people.gore = true;
  r.bodies = cast.map(([b], slot) => ({ slot, kind: 'unit', side: 'raid', parent: null, dims: [.27, .6, .27], born: 0, died: Infinity, frame: false, cut: [false, false], ...b }) as BodyMeta);
  for (let tick = 0; tick <= ticks; tick += 3) { const xf = new Int16Array(STRIDE * cast.length); cast.forEach(([, f], i) => { const { p: [x, y, z], q = new Quaternion(), aux = 0, hp = 1 } = f(tick); [x * QP, y * QP, z * QP, q.x * QQ, q.y * QQ, q.z * QQ, q.w * QQ, 0, aux * QS / 2, hp * QS].forEach((n, k) => { xf[i * STRIDE + k] = Math.round(n); }); }); r.frames.push({ tick, n: cast.length, xf }); }
  Object.assign(r, more); const actors = people['actors']; for (const b of r.bodies) if (b.type === 'warg') embody(people); else if (b.kind === 'unit') actors[b.type as 'footman']['binds'] = Array.from({ length: 14 }, () => new Matrix4());
  const draw = (tick: number) => p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
  /** a point on a joint of the first body of that kind */
  const at = (type: string, joint: number, x = 0, y = 0, z = 0) => v.set(x, y, z).applyMatrix4(m.fromArray(actors[type as 'footman']['poses'].value.image.data as Float32Array, joint * 16)).clone();
  return { r, p, draw, at };
}
const lean = (x: number, z: number, a: number) => new Quaternion().setFromAxisAngle(new Vector3(x, 0, z).normalize(), a);
const last = (id: string, by: string, part: Wound['part'], how: Wound['how'], tick = 100): Partial<Recording> => ({ wounds: [{ tick, id, part, how, by, yaw: Math.PI, pitch: 0, last: true }] as Wound[], events: [{ tick, type: 'down', id, other: by, contacts: [], observed: '', inferred: how, pos: [0, 0, 0] }] as never });

test('whoever is pressed flat lies on the ground at every tick, and is not heard falling long after', () => {
  for (const [kind, way] of [['boulder', -1.5], ['log', 1.5]] as const) for (const x of [0, .02]) {
    // the collider dips into the ground as it tips over, as it may under a real load
    const s = stage([[{ id: 'a', type: 'footman' }, t => { const k = Math.max(0, t - 100) / 60, u = Math.min(1, kind === 'log' ? k * k * 3 + k * .8 : k * k * 5 + k); return { p: [x, .87 - .6 * u, 0], q: lean(1, 0, way * u), aux: t >= 100 ? ANIM.down : 0, hp: t >= 100 ? 0 : 1 }; }], [{ id: 'b', kind, dims: [.36, .36, .36] }, t => ({ p: [0, t < 100 ? 6 : .5, 0] })]], 260, last('a', 'b', 'body', 'blow'));
    try {
      // bones, not skin: the body itself reaches some 7 cm higher
      let flat = 0; assert.ok(fateAt(s.r, 'a', 200)?.flat, 'not pressed');
      for (let t = 60; t < 220; t++) { s.draw(t); const top = Math.max(...[[0, 0], [0, .42], [1, .1], [4, 0], [5, -.3], [8, 0], [9, -.3]].map(([j, y]) => s.at('footman', j, 0, y).y)); assert.ok(top > .03, `${kind}: the highest point is at ${top} on tick ${t}`); if (!flat && t > 100 && top < .35) flat = t; }
      for (let t = 100; t < 240; t++) if (deathSounds(s.r, t - 1, t, true).some(c => c.name === 'fall')) assert.ok(t - flat < 10, `${kind}: drawn flat at ${flat}, heard at ${t}`);
      assert.ok(deathSounds(s.r, 100, 240).some(c => c.name === 'fall'), 'without blood they fall as anybody does');
    } finally { s.p.dispose(); }
  }
});

test('a warg that is knocked over but lives keeps its paws on the ground and does not spin', () => {
  // it lies on its side and rolls, so the way its collider points jumps about
  const s = stage([[{ id: 'w', type: 'warg', dims: [.25, .32, .25] }, t => t < 60 ? { p: [0, .57, t * .03], q: lean(0, 1, 0) } : { p: [(t - 60) * .02, .27, 1.8], q: lean(0, 1, 0).multiply(lean(1, .3, 1.5 + .4 * Math.sin(t))), aux: 0 }]], 300, {});
  try {
    let was: Vector3 | undefined, turn = 0;
    for (let t = 40; t < 280; t++) {
      s.draw(t); const paw = Math.min(...PAWS.map(j => s.at('warg', j).y)), way = s.at('warg', id('body'), 0, 0, 1).sub(s.at('warg', id('body'))).setY(0).normalize();
      if (t > 60) assert.ok(paw < .2 && paw > -.2, `the lowest paw is at ${paw} on tick ${t}`);
      if (was) turn = Math.max(turn, was.angleTo(way)); was = way;
    }
    assert.ok(turn < .35, `it turns ${turn} in one tick`); assert.ok(was!.x > .7, 'it ends up facing the way it goes');
  } finally { s.p.dispose(); }
});

test('the shield flies clear of the trunk, and of what is on top of it', () => {
  for (const [by, part] of [['boulder', 'body'], ['boulder', 'head'], ['guard', 'body']] as const) for (const x of [0, .02, .04, .06]) {
    const s = stage([[{ id: 'a', type: 'footman' }, t => { const u = Math.min(1, Math.max(0, t - 100) / 40) ** 2; return { p: [x, .27 + .6 * Math.cos(1.5 * u), 0], q: lean(1, 0, -1.5 * u), aux: t >= 100 ? ANIM.down : 0, hp: t >= 100 ? 0 : 1 }; }], [{ id: 'b', kind: by === 'guard' ? 'unit' : 'boulder', type: by === 'guard' ? 'guard' : undefined } as Partial<BodyMeta>, () => ({ p: [0, by === 'guard' ? .87 : 3, 1.2] })]], 200, last('a', 'b', part, by === 'guard' ? 'cut' : 'blow'));
    try {
      const f = fateAt(s.r, 'a', 190); if (!f?.at) continue;
      for (let t = 106; t <= 136; t++) { s.draw(t); const c = tossed(f, t, .85, 1, 33, .85), at = new Vector3(c.x, c.y, c.z), a = s.at('footman', 0), b = s.at('footman', 0, 0, .42).sub(a), k = Math.min(1, Math.max(0, at.clone().sub(a).dot(b) / b.lengthSq())), far = at.distanceTo(a.addScaledVector(b, k)); assert.ok(far > .42, `${by} ${part}: ${far} from the trunk on tick ${t}`); }
    } finally { s.p.dispose(); }
  }
});

test('a warg that bites the body has it between its teeth', () => {
  const s = stage([[{ id: 'w', type: 'warg', side: 'home', dims: [.25, .32, .25] }, t => ({ p: [0, .57, 1.3], q: lean(0, 1, 0).setFromAxisAngle(new Vector3(0, 1, 0), Math.PI), aux: t < 74 || t > 122 ? 0 : ANIM.strike + .55 + (t - 100) / 49 })],
    [{ id: 'a', type: 'archer' }, t => { const u = Math.min(1, Math.max(0, t - 100) / 90) ** 3; return { p: [0, .27 + .6 * Math.cos(1.5 * u), 0], q: lean(1, 0, -1.5 * u), aux: t >= 100 ? ANIM.down : 0, hp: t >= 100 ? 0 : 1 }; }]], 240, last('a', 'w', 'body', 'cut'));
  try {
    const m = fateAt(s.r, 'a', 200)?.maul; assert.ok(m, 'not held'); let sum = 0, n = 0;
    for (let t = 110; t < 138; t++) { s.draw(t); const d = new Vector3().setFromMatrixPosition(s.p.people['jaws'].get('w')!).distanceTo(s.at('archer', 0, 0, .42)); sum += d; n++; assert.ok(d < .3, `${d} from the teeth on tick ${t}`); }
    assert.ok(sum / n < .22, `${sum / n} from the teeth on average`);
  } finally { s.p.dispose(); }
});

test('without a head they go over stiff, with a broken neck they fold sideways', () => {
  const upright = new Matrix4().elements, shape = (skull: 'gone' | 'neck', seed: number) => { J.fill(0); dying(upright, .35, 'footman', seed, { part: 'head', how: 'blow', yaw: Math.PI }, 1, skull); return Float32Array.from(J); }, apart = (a: Float32Array, b: Float32Array) => a.some((v, i) => Math.abs(v - b[i]) > .25);
  for (const seed of [.1, .4, .7]) assert.ok(apart(shape('gone', seed), shape('neck', seed)), 'the same death'); assert.ok(apart(shape('neck', .2), shape('neck', .8)), 'always the same side');
});
test('nobody without a head, or with a broken neck, is heard gasping as they land', () => {
  let n = 0; for (let t = 60; t < 90; t++) {
    const r = fall('head'); r.bodies.push({ ...r.bodies[0], slot: 1, id: 'k', kind: 'boulder', type: undefined }); r.events[0].tick = r.wounds![0].tick = t; Object.assign(r.wounds![0], { by: 'k', how: 'blow' });
    const all = deathSounds(r, t, 180, true).map(s => s.name); if (!fateAt(r, 'a', 180)) continue; n++; assert.deepEqual(all, ['thud']);
  }
  assert.ok(n > 20);
});
test('a siege giant sinks to its knees and cries like the troll, and no beast cries out like a man', () => {
  const up = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], hips = (type: string, t: number) => { J.fill(0); dying(up, t, type, .3, { part: 'body', how: 'cut', yaw: 0 }); return J[0]; };
  assert.ok(hips('siegeGiant', .8) > -.12, 'it stands a while'); assert.ok(hips('siegeGiant', 2.4) < -.35, 'then the knees give'); assert.ok(hips('troll', 2.4) > -.1);
  const cry = (type: string) => deathSounds(fall('body', type as 'orc'), 59, 60)[0]; assert.equal(cry('siegeGiant').name, 'grunt'); assert.equal(cry('siegeGiant').rate, .55);
  for (const type of ['wyvern', 'griffin', 'giantEagle', 'harpy', 'batSwarm', 'warhorse', 'bayHorse']) assert.match(cry(type).name, /^(roar|screech|eagle|whinny)$/, type); assert.equal(cry('pikeman').name, 'cry');
});
