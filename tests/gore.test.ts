import test from 'node:test';
import assert from 'node:assert/strict';
import { KEEP, TUG, cleft, fateAt, fateOf, goreCues, parted, type Fate, tossed } from '../src/game/view/gore.ts';
import { newRecording, type Recording } from '../src/game/recording.ts';
import { ANIM, QP, QS, STRIDE, type BodyMeta } from '../src/sim/tune.ts';
import type { Harm, Part } from '../src/sim/wounds.ts';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { PeopleArt, newWalk } from '../src/game/view/people.ts';
import { pen } from '../src/game/view/batch.ts';

const many = (by: Partial<BodyMeta>, part: Part, how: Harm, victim = 'footman', why = 'Struck') =>
  Array.from({ length: 300 }, (_, i) => fateOf({ tick: i, part, how, yaw: 0 }, by as BodyMeta, why, victim, i * 31));
const some = (list: Fate[], f: (x: Fate) => unknown) => list.filter(f).length;

test('each cause of death leaves its own kind of ruin', () => {
  const rock = many({ kind: 'boulder' }, 'body', 'blow');
  assert.ok(some(rock, f => f.flat) > 100 && some(rock, f => f.half) === 0 && some(rock, f => f.neck !== undefined) > 60);
  assert.ok(some(many({ kind: 'stone' }, 'head', 'blow'), f => f.burst) > 100);
  assert.equal(some(many({ kind: 'engine' }, 'legL', 'blow', 'footman', 'Cut by stone chips'), f => parted(f) || f.flat || f.cues.length), 0);
  assert.ok(some(many({ kind: 'trap', type: 'pit' }, 'body', 'spike', 'footman', 'Fell into Pit 01'), f => f.broken.legL !== undefined) === 300);
  assert.equal(some(many({}, 'body', 'spike', 'footman', 'Fell into the moat'), f => f.cues.length), 0);
  assert.ok(some(many({ kind: 'unit', type: 'knight' }, 'body', 'cut'), f => f.half) > 80);
  assert.equal(some(many({ kind: 'unit', type: 'footman' }, 'body', 'cut'), f => parted(f) || f.flat), 0);
  assert.ok(some(many({ kind: 'unit', type: 'warg' }, 'legL', 'cut'), f => f.off === 'legL' && f.maul && f.tick === f.maul.from + TUG) > 200);
  assert.ok(some(many({ kind: 'engine', type: 'ballista' }, 'body', 'bolt'), f => f.half) > 120);
  for (const how of ['arrow', 'burn', 'spike'] as const) assert.equal(some(many({ kind: 'unit' }, 'legL', how), f => parted(f) || f.flat || f.cues.length), 0);
  assert.equal(some(many({ kind: 'boulder' }, 'body', 'blow', 'troll'), f => f.flat || f.half), 0);
});
test('a dog can carry limbs but a bear strikes through its target', () => {
  const dog = { kind:'unit', type:'warg', animal:'dog' } as const;
  assert.ok(many(dog, 'armL','cut').some(f => f.maul?.dog && f.off === 'armL'));
  assert.ok(many(dog, 'head','cut').every(f => !f.off && f.maul?.part === 'body'));
  const bear = many({...dog,animal:'bear'},'legR','cut');
  assert.ok(bear.every(f => !f.maul && f.cues.some(c => c[1] === 'slam')));
  assert.ok(bear.some(f => f.off === 'legR'));
});

test('a limb that is gone is not also broken, and a burst head has no neck to snap', () => {
  for (const part of ['head', 'armL', 'legR'] as const) for (const by of [{ kind: 'boulder' }, { kind: 'unit', type: 'troll' }] as Partial<BodyMeta>[])
    for (const f of many(by, part, 'blow')) { assert.ok(!f.off || !(f.off in f.broken)); assert.ok(!f.burst || f.off !== 'head'); }
});

/** One raider shot dead on a wall at tick 60, falling 5 m, then resting. */
function drop(frames: number, height = 5): Recording {
  const r = newRecording(1, { pieces: [], fastenings: [] } as never, { terrain: [] } as never);
  r.bodies = [{ slot: 0, id: 'a', parent: null, kind: 'unit', type: 'footman', dims: [0.27, 0.6, 0.27], born: 0, died: Infinity, frame: false, cut: [false, false] }];
  r.events = [{ tick: 60, type: 'down', id: 'a', contacts: [], observed: '', pos: [0, height, 0], inferred: 'Hit by an arrow' }];
  r.wounds = [{ tick: 60, id: 'a', part: 'body', how: 'arrow', by: 'b', yaw: 0, pitch: 0, last: true }];
  for (let i = 0; i < frames; i++) { const s = Math.max(0, i * 3 - 60) / 60, xf = new Int16Array(STRIDE); xf[1] = QP * Math.max(0.3, height - 4.9 * s * s); r.frames.push({ tick: i * 3, n: 1, xf } as never); }
  return r;
}
test('a body falling off a wall breaks its legs where it lands, live or on a rewind', () => {
  const full = drop(80), f = fateAt(full, 'a', 200)!;
  assert.ok(f.landed! > 110 && f.landed! < 130 && f.broken.legL === f.landed && f.broken.legR === f.landed);
  assert.equal(fateAt(full, 'a', 59), undefined);
  assert.equal(goreCues(full, 0, 100).length, 0);
  assert.ok(goreCues(full, 100, 200).some(c => c.name === 'bone'));
  const live = drop(30); assert.equal(fateAt(live, 'a', 87), undefined);
  live.frames.push(...drop(80).frames.slice(30)); assert.equal(fateAt(live, 'a', 200)?.landed, f.landed);
  const wet = drop(80); wet.events[0].inferred = 'Fell into the moat'; assert.equal(fateAt(wet, 'a', 200), undefined);
  assert.equal(fateAt(drop(80, 1.5), 'a', 200), undefined);
});
test('a blade goes through what it takes off, and jaws and rocks do not', () => {
  const cut = many({ kind: 'unit', type: 'knight' }, 'head', 'cut').find(f => f.off)!;
  assert.equal(cleft(cut, cut.tick), 1.54); assert.equal(cleft(cut, cut.tick + 9), undefined);
  const bit = many({ kind: 'unit', type: 'warg' }, 'head', 'cut').find(f => f.off)!; assert.equal(cleft(bit, bit.tick), undefined);
});

/** A warg takes a raider by the leg at tick 60. It springs away or dies when told to. */
function bite(leap = Infinity, died = Infinity): Recording {
  const r = drop(80, 0.87), warg: BodyMeta = { ...r.bodies[0], slot: 1, id: 'w', type: 'warg', died };
  r.bodies.push(warg); r.events[0].inferred = 'Struck by Warg 01'; Object.assign(r.wounds![0], { part: 'legL', how: 'cut', by: 'w' });
  for (const f of r.frames) { const xf = new Int16Array(STRIDE * 2); xf[1] = xf[STRIDE + 1] = 0.87 * QP; xf[STRIDE + 2] = QP; if (f.tick >= leap) xf[STRIDE + 8] = Math.ceil(ANIM.leap * QS / 2); Object.assign(f, { n: 2, xf }); }
  return r;
}
test('a bitten limb comes away after the tug, or as the warg springs off, and is dropped later', () => {
  const at = (r: Recording) => { let f: Fate | undefined; for (let i = 61; i < 230; i += 7) f = fateAt(r, 'a', i); return f!; };
  // whether a limb comes off is drawn from the tick and the slot: this one does
  const slow = at(bite()); assert.equal(slow.off, 'legL'); assert.equal(slow.tick, 60 + TUG); assert.equal(slow.maul!.drop, slow.tick + KEEP); assert.ok(slow.maul!.spot);
  assert.equal(at(bite(72)).tick, 72);
  assert.deepEqual(at(bite(72)), fateAt(bite(72), 'a', 229), 'live and rewound agree');
  assert.ok(at(bite(Infinity, 100)).maul!.spot, 'it lets go when it is killed');
  assert.equal(goreCues(bite(72), 0, 230).filter(c => c.name === 'sever' && c.vol > 0.5).length, 1); // the quiet ones after it are the stump
});

test('what comes off lies on the ground, or goes under where it lands in the moat', () => {
  const f = { tick: 100, yaw: 0, at: [0, 0, 0, 0] as [number, number, number, number] }, dry = tossed(f, 400, 1.35);
  assert.equal(dry.wet, false); assert.ok(dry.y > 0 && dry.y < 0.2, `lies at ${dry.y}`);
  const wet = tossed({ ...f, moats: [{ x0: -9, x1: 9, z0: 0.2, z1: 9 }] }, 400, 1.35);
  assert.equal(wet.wet, true); assert.ok(wet.y < -0.35 && wet.T > dry.T);
  assert.ok(Math.abs(tossed(f, 100, 1.35).y - 1.35) < 1e-9, 'leaves from where it was');
});

test('blood lands on the log where it hit them, never past its ends', () => {
  const r = drop(80, 0.87), log: BodyMeta = { ...r.bodies[0], slot: 1, id: 'log', kind: 'log', type: 'post', dims: [0.2, 3, 0.2] };
  r.bodies.push(log); Object.assign(r.wounds![0], { how: 'blow', by: 'log' });
  // it lies along x, and catches them 1.2 m from its middle
  const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2), lying = turn.toArray().map(v => Math.round(v * QS));
  for (const f of r.frames) { const xf = new Int16Array(STRIDE * 2); xf[0] = 1.2 * QP; xf[1] = xf[STRIDE + 1] = 0.87 * QP; xf[6] = QS; xf.set(lying, STRIDE + 3); Object.assign(f, { n: 2, xf }); }
  const people = new PeopleArt(), stains = people['b'].stain, m = new Matrix4(), v = new Vector3();
  people.smears('log', r, 90, new Vector3(0, 0.87, 0), turn, log.dims, false);
  assert.ok(stains.n > 10); for (let i = 0; i < stains.n; i++) { stains.mesh.getMatrixAt(i, m); v.setFromMatrixPosition(m); assert.ok(v.x < 1.5 && v.x > 0.6, `blood at ${v.x} on a log that ends at 1.5`); }
});

test('the blade crosses the neck on the tick the head comes off', () => {
  const people = new PeopleArt(), actor = people['actors'].knight, walk = newWalk(), m = new Matrix4(), swing = { tick: 0, from: 0, to: 1, bash: false, pos: [0, 0, 0] as [number, number, number] };
  actor['binds'] = Array.from({ length: 14 }, () => new Matrix4());
  const tip = (p: number) => { for (const b of people.all) b.begin(); pen.reset();
    people.draw('knight', new Matrix4(), ANIM.strike, p, 0, walk, p, 1, 0, 1, 0, 0, 1, undefined, 0, undefined, undefined, undefined, { swing: { ...swing, result: p < 0.55 ? 'windup' : 'hit' }, cleave: 1.54, guard: 0, reaction: 0, facing: 0, gap: 1.08, height: 0, weight: 1, focus: 1 });
    people['b'].longsword.mesh.getMatrixAt(0, m); return new Vector3(0, 0, 1).applyMatrix4(m); };
  const before = tip(0.5), at = tip(0.55), after = tip(0.6);
  assert.ok(before.x < -0.6 && Math.abs(at.x) < 0.15 && after.x > 0.6, `${before.x} ${at.x} ${after.x}`); assert.ok(Math.abs(at.y - 1.54) < 0.08 && Math.abs(before.y - 1.54) < 0.08, `at ${at.y}`);
});

test('a dog lets go before its next bite, including on a direct replay seek',()=>{
  function replay(){
    const r=bite();
    r.bodies[1].animal='dog';
    r.events[0].tick=r.wounds![0].tick=63;
    r.frames.find(f=>f.tick===99)!.exchanges=[{from:1,to:0,result:'windup',tick:99,pos:[0,0,0],bash:false}];
    return r;
  }
  const live=replay();
  assert.equal(fateAt(live,'a',92)?.maul?.drop,63+TUG+KEEP);
  const after=fateAt(live,'a',105)!;
  assert.equal(after.maul?.drop,99);
  assert.ok(after.maul.spot);
  assert.deepEqual(after,fateAt(replay(),'a',105));
});
