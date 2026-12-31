// How engines shoot: what a crew can see, how far a frame lets it tilt, what the physics makes of a stone, and trebuchets out of reach of every bow. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER, run, show } from './lab.ts';
import { D, row } from './designs.ts';
import { SCENARIOS } from './yards.ts';
import { KINDS, type Blueprint, type EngineSpec, type Kind, type Piece, type Scenario, type V3 } from '../src/sim/model.ts';
import { Simulation, type SimEvent } from '../src/sim/sim.ts';
import { kitOf, TIP } from '../src/sim/engine-throw.ts';
import { bowReach } from '../src/sim/ranges.ts';
import { cast } from '../src/sim/trebuchet.ts';
import { newSurvival, survivalScenario, deployment } from '../src/sim/survival.ts';
import { longScenario, newVillage, readLong } from '../src/sim/village.ts';
import { HZ } from '../src/sim/tune.ts';
import { casting, swingAt } from '../src/game/view/trebuchet.ts';
import { indexOf, newRecording } from '../src/game/recording.ts';

const box: Scenario = { ...SCENARIOS.sandbox, impacts: [], groups: [], duration: 40, allowed: KINDS, repel: false };
const P = (id: string, x: number, y: number, z: number): Piece => ({ id, kind: id.split('-')[0] as Kind, x, y, z, yaw: 0 });
const empty = D('sandbox', []), of = (ev: SimEvent[], type: string, id?: string) => ev.filter(e => e.type === type && (!id || e.id === id));
const spec = (type: EngineSpec['type'], x: number, z: number, o: Partial<EngineSpec> = {}): EngineSpec => ({ id: `${type}-1`, type, x, z, crew: 0, hp: 99, ...o });
const wall = (n: number, z: number) => Array.from({ length: n }, () => row('stone', 9, -3.7, 0.92, z)).flat();
const yard = (list: ReturnType<typeof wall>, more: Partial<Blueprint> = {}) => { const d = D('sandbox', list); return { ...d, ...more, pieces: [...d.pieces, ...(more.pieces ?? [])] }; };
const guard = (x: number, z: number) => ({ id: 'guard-1', kind: 'guard' as const, x, y: 0, z, yaw: 0 });

test('player ballista replay turns through the wider arc before winding and holds steady', () => {
  const s = { ...box, engines: [spec('catapult', 9, 1)] };
  const bp = yard([], { pieces: [P('ballista-1', 0, 0.45, -2)], units: [guard(0, -3.2)] });
  const sim = new Simulation(RAPIER, bp, s), rec = newRecording(1, bp, s);
  try {
    for (let t = 0; t < 12 * HZ; t++) sim.step();
    const { bodies, frames, aims } = sim.drain();
    for (const b of bodies) rec.bodies[b.slot] = b;
    Object.assign(rec, { frames, aims });
    const idx = indexOf(rec), note = aims.find(a => a.id === 'ballista-1')!;
    assert.ok(note);
    const degrees = (t: number) => idx.turn(note.id, t, 0, -2, 0) * 180 / Math.PI;
    const lock = degrees(note.tick + 5);
    assert.ok(lock > 65 && lock < 80, String(lock));
    assert.ok(Math.abs(lock - degrees(note.tick - HZ) - 30) < 2);
    assert.equal(degrees(note.fireAt - 1), lock);
    assert.equal(idx.tilt(note.id, note.tick + 40), idx.tilt(note.id, note.fireAt - 1));
  } finally { sim.free(); }
});
test('a ballista shoots at what its crew can see, and never tips past its stand', () => {
  const s = { ...box, engines: [spec('catapult', 0, 14)] }, at = { pieces: [P('ballista-1', 0, 0.45, -2)], units: [guard(0, -3.2)] };
  const open = run(yard([], at), s), shut = run(yard(wall(4, 0.6), at), s);
  assert.ok(of(open.events, 'fired').length >= 2, show(open.events)); assert.equal(of(shut.events, 'fired').length, 0, 'not through a wall and not over it');
  assert.match(of(shut.events, 'blocked')[0]?.inferred ?? '', /cannot see a target/);
  const S = new Simulation(RAPIER, yard([], at), s), aims: { target: V3; from: V3; flight: number }[] = []; for (let i = 0; i < 1500; i++) S.step(); aims.push(...S.drain().aims); S.free(); assert.ok(aims.length);
  for (const a of aims) { const d = Math.hypot(a.target[0] - a.from[0], a.target[2] - a.from[2]), up = Math.atan2(a.target[1] - a.from[1] + 4.9 * a.flight ** 2, d) * 57.3; assert.ok(Math.abs(up) <= TIP + 1, `${up}`); }
});
test('a mangonel lobs over a wall only for somebody who sees the mark, and not over one close in front', () => {
  const s = { ...box, engines: [spec('catapult', 0, 14)] }, eyes = { id: 'mason-2', kind: 'mason' as const, x: 6.5, y: 0, z: 3, yaw: 0 };
  const at = (z: number, seen: boolean, high = 4) => run(yard(wall(high, 2), { pieces: [P('mangonel-1', 0, 0.45, z)], units: [guard(0, z - 1.2), ...(seen ? [eyes] : [])] }), s);
  const blind = at(-2, false), told = at(-2, true), close = at(0.3, true, 9);
  assert.equal(of(blind.events, 'fired').length, 0); assert.match(of(blind.events, 'blocked')[0]?.inferred ?? '', /Nobody on your side can see/);
  assert.ok(of(told.events, 'fired').length >= 2, show(told.events)); assert.equal(of(close.events, 'fired').length, 0, 'the wall is in the way of a fixed arm');
});
test('a heavier stone falls short, a heavier box throws further, and the same throw is always the same', () => {
  const far = (load: number, stone: number) => { const { at, v } = cast(RAPIER, 9.81, load, stone), T = (v[1] + Math.sqrt(v[1] ** 2 + 2 * 9.81 * at[1])) / 9.81; return at[0] + v[0] * T; };
  assert.ok(far(9000, 380) < far(9000, 340) - 2); assert.ok(far(11000, 340) > far(8000, 340) + 5); assert.equal(far(9000, 340), far(9000, 340));
});
test('a crew that watches its stones land gets closer', () => {
  const miss: number[][] = [];
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const sim = new Simulation(RAPIER, { ...yard([], { pieces: [P('mangonel-1', 0, 0.45, -2)], units: [guard(0, -3.2)] }), seed }, { ...box, duration: 55, seed, engines: [spec('tower', 0, 18, { crew: 0 })] }), mine: number[] = [], K = sim.engines.throwing as unknown as { correct(f: { saw?: { far: number } }): void }, was = K.correct.bind(K);
    K.correct = f => { if (f.saw) mine.push(Math.abs(f.saw.far - 1)); was(f); }; for (let i = 0; i < 55 * HZ && mine.length < 4; i++) sim.step(); miss.push(mine); sim.free();
  }
  const mean = (k: number) => miss.reduce((n, m) => n + (m[k] ?? 0), 0) / miss.length; console.log('# misses by shot, share of the distance', [0, 1, 2, 3].map(k => mean(k).toFixed(3)).join(' '));
  assert.ok(miss.every(m => m.length >= 4)); assert.ok((mean(2) + mean(3)) / 2 < mean(0));
});

const treb = (o: Partial<EngineSpec> = {}) => spec('trebuchet', 0, 48, { crew: undefined, t: 0, ...o });
const far: Scenario = { ...survivalScenario(newSurvival('normal', 5)), impacts: [], groups: [], duration: 60, engines: [treb()] } as Scenario;
test('the arm that is drawn is the arm that threw, without a jump', () => {
  const bp = D('sandbox', row('post', 9, -2.4, 0.6, 8)), sim = new Simulation(RAPIER, bp, far), rec = newRecording(1, bp, far); for (let i = 0; i < 1500; i++) sim.step();
  const { bodies, frames, events, notes, aims, shots, wounds } = sim.drain(); sim.free(); for (const b of bodies) rec.bodies[b.slot] = b; Object.assign(rec, { frames, events, notes, aims, shots, wounds });
  const idx = indexOf(rec), n = rec.aims.find(a => a.cast)!; assert.ok(n, 'it threw'); assert.ok(casting(idx, n.id, n.tick + 5));
  let was: number[] | null = null; for (let t = n.tick - 20; t < n.tick + 260; t++) { const w = swingAt(rec, idx, n.id, t, 0.99), now = [w.arm, ...w.pouch]; if (was) for (let k = 0; k < 3; k++) assert.ok(Math.abs(now[k] - was[k]) < (k ? 0.9 : 0.35), `${t - n.tick}: ${k} ${was[k]} ${now[k]}`); was = now; }
});
test('no bow on a wall reaches a trebuchet, and a sally does', () => {
  const s = newSurvival('normal', 5), [e] = deployment(['trebuchet'], s), sc = survivalScenario(s);
  assert.ok(e.z - 1.8 - sc.build.z1 > bowReach('archer', 6, 0), `${e.z}`);
  const bp: Blueprint = { ...empty, units: [-1, 0, 1].map((x, i) => ({ id: `guard-${i + 1}`, kind: 'guard' as const, x, y: 0, z: 10, yaw: 0 })) };
  const r = run(bp, { ...far, duration: 90, engines: [treb({ hp: undefined })] }, { script: [{ tick: 60, cmd: { type: 'sally', on: true } }] } as never);
  assert.ok(of(r.events, 'wrecked', 'trebuchet-1').length, show(r.events));
});
test('burning debris sets wood alight, and rain keeps it from being sent', () => {
  let lit = 0; for (const seed of [1, 2, 3]) { const r = run({ ...D('sandbox', Array.from({ length: 6 }, (_, i) => row('post', 12, -3.3, 0.6, 6 + i * 1.2)).flat()), seed }, { ...far, seed, duration: 60, engines: [treb({ hot: true })] }); lit += of(r.events, 'ignite').filter(e => /^post/.test(e.id)).length; }
  assert.ok(lit > 0, 'nothing caught');
  const s = newSurvival('normal', 5); assert.equal(deployment(['trebuchet', 'trebuchet'], s, 0).filter(e => e.hot).length, 1); assert.equal(deployment(['trebuchet', 'trebuchet'], s, 0.8).filter(e => e.hot).length, 0);
});

test('a trebuchet hauled in to the Long Siege stays on the ground, and a save keeps it and its burning load', () => {
  const { village, blueprint } = newVillage('hard', 17, 'classic'), s = new Simulation(RAPIER, blueprint, longScenario(village)); try {
    const far = () => readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint }))).village.machines.length;
    const e = s.engines.bring('trebuchet', 11, s.s.entry.z1 + 8, true, undefined, undefined, true); assert.equal(far(), 1, 'a save keeps it while it is still far down the road'); for (let i = 0; i < 15 * HZ; i++) { s.step(); assert.ok(s.pos(e.b)[1] > 0, `sank at ${s.pos(e.b)}`); }
    assert.equal(e.haul, undefined);
    const [x, , z] = s.pos(e.b);
    const distance = Math.hypot(x - s.s.bell[0], z - s.s.bell[2]);
    assert.ok(Math.abs(distance - kitOf('trebuchet', 'raid')!.max) < 0.5, `stopped at ${distance} m`);
    const kept = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint }))).village.machines; assert.equal(kept.length, 1); assert.equal(kept[0].hot, true);
    const again = new Simulation(RAPIER, blueprint, longScenario({ ...village, machines: kept })); try { again.step(); assert.equal(again.engines.list.find(o => o.type === 'trebuchet')?.spec?.hot, true); } finally { again.free(); }
  } finally { s.free(); }
});

for (const type of ['ballista', 'catapult', 'volley'] as const) {
  test(`Survival's ${type} fires from the edge of its range to the bell`, t => {
    const state = newSurvival('normal', 5);
    const engines = deployment([type], state);
    const sc = { ...survivalScenario(state), engines, groups: [], repel: false };
    // Volley engines only target people. The others have the bell frame to aim for.
    const sim = new Simulation(RAPIER, { ...state.blueprint, units: type === 'volley' ? [guard(0, -4)] : [] }, sc);
    t.after(() => sim.free());
    const e = sim.engines.find(engines[0].id)!;
    for (let i = 0; i < 20 * HZ && !e.shots; i++) sim.step();
    assert.ok(e.shots > 0);
    const [x, , z] = sim.pos(e.b);
    const distance = Math.hypot(x - sc.bell[0], z - sc.bell[2]);
    const max = kitOf(type, 'raid')!.max;
    assert.ok(distance > max - 0.5 && distance <= max, `fired at ${distance} m`);
  });
}

test('a Long Siege save mid-approach keeps a flanking crew moving until it can fire', t => {
  const { village, blueprint } = newVillage('normal', 5);
  const sim = new Simulation(RAPIER, blueprint, longScenario(village));
  t.after(() => sim.free());
  const e = sim.engines.bring('ballista', 11, sim.s.build.z1 + 5.2, true);
  for (let i = 0; i < HZ; i++) sim.step();
  assert.ok(e.haul !== undefined);
  const save = readLong(JSON.parse(JSON.stringify({ village: sim.realm!.save(), blueprint })));
  const again = new Simulation(RAPIER, save.blueprint, longScenario(save.village));
  t.after(() => again.free());
  const cart = again.engines.list.find(o => o.type === 'ballista')!;
  assert.equal(cart.haul, e.haul);
  for (let i = 0; i < 20 * HZ && !cart.shots; i++) again.step();
  assert.ok(cart.shots > 0);
  const [x, , z] = again.pos(cart.b);
  const distance = Math.hypot(x - again.s.bell[0], z - again.s.bell[2]);
  const max = kitOf('ballista', 'raid')!.max;
  assert.ok(distance > max - 0.5 && distance <= max, `fired at ${distance} m`);
  assert.equal(again.realm!.save().machines[0].haul, undefined);
});
