import test from 'node:test';
import assert from 'node:assert/strict';
import { TROOP_COST, waveBudget, SURVIVAL_WAVE_LIMIT } from '../src/sim/armies.ts';
import { run } from './lab.ts';
import { plan, row } from '../src/sim/layout.ts';
import { KINDS, UNIT_KINDS, boxObb, parseBlueprint, runError, unitError, type Blueprint, type Piece, type Scenario } from '../src/sim/model.ts';
import { Nav } from '../src/sim/nav.ts';
import { ENGINE, TUNE, tickOf, timeOf, type SimEvent } from '../src/sim/tune.ts';
import { waveEarnings, applyResult, buy, canAfford, rebuild, rebuildBill, newSurvival, parseSurvival, preview, repair, repairAll, repairCost, salvage, salvageAll,
  lodging, spend, survivalScenario, type SurvivalState } from '../src/sim/survival.ts';
import { DIALS, PRESETS, compareRuns, dialsToOptions, summarizeEvents } from '../src/sim/simulator.ts';

const start = newSurvival('normal', 823);
const count = (s: Scenario) => s.groups.reduce((n, g) => n + g.count, 0);
function checkWave(s: Scenario) {
  assert.equal(runError(s.starter, s), null);
  assert.deepEqual(parseBlueprint(s.starter, { survival: s }), s.starter);
  assert.ok(s.objective && s.repel && s.budget === null && s.duration >= 109 && s.duration <= 218);
  assert.ok(s.groups.length && s.groups.every(g => g.type && g.count > 0 && Number.isInteger(g.count) && g.t >= 0 && g.t < s.duration));
  const engines = s.engines!;
  assert.ok(engines.length <= 8 && new Set(engines.map(e => e.id)).size === engines.length);
  assert.ok(count(s) + engines.reduce((sum, e) => sum + e.crew!, 0) <= SURVIVAL_WAVE_LIMIT);
  for (const [i, e] of engines.entries()) {
    assert.ok(Math.abs(e.x) <= 9 && e.hp! > 0 && e.crew! > 0);
    assert.ok(e.z - ENGINE[e.type].dims[2] / 2 > s.build.z1);
    if (e.type === 'trebuchet') assert.ok(e.z > s.entry.z1);
    else assert.ok(e.z < s.entry.z0);
    for (const other of engines.slice(0, i)) {
      const a = ENGINE[e.type].dims, b = ENGINE[other.type].dims;
      assert.ok(2 * Math.abs(other.x - e.x) >= a[0] + b[0] || 2 * Math.abs(other.z - e.z) >= a[2] + b[2]);
    }
  }
}

test('both sizes of raider can reach the bell by the front and either flank', () => {
  const s = survivalScenario(start), nav = new Nav(s.yard);
  assert.deepEqual(s.allowed,KINDS.filter(k=>!['rocks','pit','oil','ballista','mangonel','volley'].includes(k)));
  assert.deepEqual(s.units, UNIT_KINDS);
  nav.setFixed(s.terrain.map(t => ({ ...boxObb(t), id: 'rock', fixed: true, moving: false })));
  nav.rebuild([], 0);
  for (const size of [0, 1]) {
    const queue = [nav.cell(0, (s.entry.z0 + s.entry.z1) / 2)], seen = new Set(queue);
    for (const c of queue) for (const d of [c - 1, c + 1, c - nav.w, c + nav.w]) {
      if (d < 0 || d >= nav.n || Math.abs(nav.x(d) - nav.x(c)) > 0.3 || seen.has(d) || !nav.passable(c, d, size)) continue;
      seen.add(d); queue.push(d);
    }
    for (const x of [-9.8, 0, 9.8]) assert.ok(seen.has(nav.cell(x, 2)));
    assert.ok(seen.has(nav.cell(s.bell[0], s.bell[2])));
  }
});

for (const difficulty of ['easy', 'normal', 'hard'] as const) {
  test(difficulty + ' waves 1 to 14 are repeatable and run for five seconds', () => {
    const base = newSurvival(difficulty, 823);
    assert.equal(base.credits, { easy: 360, normal: 280, hard: 210 }[difficulty]);
    assert.equal(survivalScenario(base).stoneSupply, Infinity);
    for (let wave = 1; wave <= 14; wave++) {
      const state = { ...base, wave }, s = survivalScenario(state);
      assert.deepEqual(s, survivalScenario(state));
      checkWave(s);
      assert.ok(preview(state).list.length && preview(state).warning);
      if (wave >= 11) assert.ok(s.engines!.length);
      const r = run(s.starter, s, {}, undefined, 5);
      try {
        assert.equal(timeOf(r.sim.tick), 5);
        assert.ok(r.events.some(e => e.type === 'spawn'));
        assert.ok(r.sim.units.raiders.some(u => !u.b.gone && r.sim.pos(u.b)[2] < s.entry.z0));
      } finally { r.sim.free(); }
    }
  });
}

test('the first fifteen waves introduce the promised threats, end in the finale, and the endless mix depends on the seed', () => {
  const wave = (wave: number) => survivalScenario({ ...start, wave });
  const types = (n: number) => wave(n).engines!.map(e => e.type).sort();
  assert.deepEqual(wave(1).groups.map(g => g.type), ['footman']);
  assert.deepEqual(types(1), []);
  assert.deepEqual(types(2), ['catapult']);
  for (const [i, type] of ['shield', 'axeman', 'ladder', 'bowman'].entries()) assert.ok(wave(i + 2).groups.some(g => g.type === type));
  assert.ok(types(5).includes('ballista') && types(6).includes('ram'));
  assert.ok(wave(7).groups.some(g => g.type === 'captain') && !wave(6).groups.some(g => g.type === 'captain'));
  assert.ok(wave(8).weather!.rain && wave(8).weather!.sky === 'night');
  assert.ok(types(10).includes('trebuchet') && types(14).includes('tower') && !types(13).includes('tower'));
  assert.equal(wave(9).groups.find(g => g.type === 'dornak')?.count, 1);
  assert.ok(!wave(12).weather!.rain && Math.hypot(...wave(12).weather!.wind) > 4);
  assert.deepEqual(types(15), ['ram', 'tower', 'tower', 'trebuchet', 'trebuchet']);
  const castle = { wood: 20, stone: 10, high: 3, gates: 1, traps: 3, bows: 5, blades: 3, engines: 1, crowd: 3 };
  for (let seed = 1; seed < 40; seed++) for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    const last = (army: 'classic' | 'fantasy') => survivalScenario({ ...newSurvival(difficulty, seed, army), wave: 15, scouted: castle, intel: { returns: {}, best: 'footman', threat: 'arrows', side: 'left', waves: 14, n: 1 + seed % 3 } });
    assert.deepEqual(last('classic').engines!.map(e => e.type).sort(), ['ram', 'tower', 'tower', ...(difficulty === 'easy' ? [] : ['trebuchet']), 'trebuchet'], 'whoever leads the finale brings the engines');
    for (const k of ['golem', 'siegeGiant', 'wyvern']) assert.ok(last('fantasy').groups.some(g => g.type === k), `${k} in the finale, seed ${seed}`);
  }
  const hard = survivalScenario({ ...start, difficulty: 'hard', wave: 2 });
  assert.equal(hard.engines![0].hp, wave(2).engines![0].hp!);
  assert.equal(count(hard), 15); // The catapult now costs 20 points before crew, leaving room for another footman.
  assert.equal(count(survivalScenario({ ...start, difficulty: 'easy' })), 8, '32 Easy opening points buy eight footmen');
  assert.notDeepEqual(wave(16).groups, survivalScenario({ ...newSurvival('normal', 2), wave: 16 }).groups);
  for (let n = 16; n < 200; n++) checkWave(wave(n));
});

function purchased(s: SurvivalState, bp: Blueprint) {
  const next = buy(s, bp);
  if (typeof next === 'string') assert.fail(next);
  return next;
}
const post = (n: number, x: number): Piece => ({ id: 'post-' + n, kind: 'post', x, y: 1.2, z: 0, yaw: 0 });
const empty = { pieces: [], fastenings: [], units: [], rubble: [] };
const clear = (s: SurvivalState, events: SimEvent[] = []) => applyResult(s, { won: true, reason: 'The bell still stands',
  tick: tickOf(75), events, survey: s.blueprint });

test('the first wave gets around a front wall until the player closes the side passages', () => {
  const front = Array.from({ length: 18 }, (_, i) => (i - 8.5) * 0.775);
  for (const closed of [false, true]) {
    const xs = closed ? [-10.2, -9.4, ...front, 9.4, 10.2] : front;
    const pieces = xs.map((x, i) => ({ ...post(i + 1, x), z: 2 }));
    const fastenings = pieces.map((p, i) => ({ id: 'f-' + (i + 1), a: p.id, b: 'ground', kind: 'rope' as const }));
    const s = parseSurvival(purchased(start, { ...start.blueprint, pieces, fastenings }));
    const r = run(s.blueprint, survivalScenario(s));
    const next = applyResult(s, { ...r.result!, events: r.events, survey: r.sim.survey() });
    r.sim.free();
    assert.equal(next.over, !closed);
    assert.equal(next.wave, closed ? 2 : 1);
    assert.equal(next.credits, closed ? 170 + 88 + 10 + Math.round(1.4 * next.history[0].down * 2 * .9) : 190);
    assert.equal(next.history[0].won, closed);
  }
});

test('stone construction, undo and resale use credits alone, including old saves', () => {
  const bp: Blueprint = { ...start.blueprint, pieces: [post(1, 0), { ...post(2, 2), kind: 'stone', id: 'stone-1', y: 0.25 }] };
  assert.equal(spend(start, bp), 270);
  assert.equal(canAfford({ ...start, credits: 9 }, bp), false);
  const legacy = parseSurvival(JSON.stringify({ ...start, stones: 0 }));
  assert.equal(spend(legacy, bp), 270);
  assert.equal('stones' in legacy, false);
  const built = purchased(start, bp);
  assert.equal(built.credits, 270);
  assert.deepEqual(purchased(built, start.blueprint), start);
  const old = parseSurvival(JSON.stringify(clear(built)));
  assert.equal('stones' in old, false);
  assert.equal(spend(old, start.blueprint), old.credits + 5);
  const removed = purchased(old, start.blueprint), again = purchased(removed, bp);
  assert.equal(spend(again, start.blueprint), removed.credits);
  assert.equal(start.credits, 280);
  const ballista: Piece = { ...post(1, 0), id: 'ballista-1', kind: 'ballista', y: 0.45 };
  const shared = survivalScenario({ ...start, wave: 6, blueprint: { ...start.blueprint, pieces: [ballista] } });
  assert.ok(shared.engines!.every(e => e.id !== ballista.id));
});

test('a real survey carries wounds, wear and broken ties through saving, repairs and salvage', () => {
  const s = purchased(start, { ...start.blueprint, pieces: [post(1, 0), post(2, 0.4), post(3, 4)],
    fastenings: [{ id: 'f-1', kind: 'iron', a: 'post-1', b: 'post-2' }, { id: 'f-2', kind: 'rope', a: 'post-2', b: 'ground' }],
    units: [{ id: 'guard-1', kind: 'guard', x: 3, z: -2, y: 0, yaw: 0 }] });
  const r = run(s.blueprint, { ...survivalScenario(s), duration: 2 }, {}, sim => {
    if (sim.tick !== tickOf(0.4)) return;
    sim.release(sim.links.find(l => l.id === 'f-1')!, null, 1000);
    sim.damage(sim.body('post-1')!, 0.45, 'footman-1', 'Chopped');
    sim.damage(sim.body('post-3')!, 1, 'footman-1', 'Chopped');
    sim.units.hurt(sim.units.home[0], 1, 'footman-1', 'Hit');
  });
  const next = applyResult(s, { ...r.result!, events: r.events, survey: r.sim.survey() });
  r.sim.free();
  const state = parseSurvival(JSON.stringify(next)), bp = state.blueprint;
  assert.equal(state.history[0].lost, 1);
  assert.equal(bp.units[0].hp, 4);
  assert.equal(bp.pieces[0].wear, 0.45);
  assert.equal(bp.rubble.length, 2);
  assert.equal(repairCost(state, 'post-1'), 4);
  const repaired = repair(state, 'post-1');
  assert.equal(repaired.credits, state.credits - 4);
  assert.equal(repaired.blueprint.pieces[0].wear, 0);
  assert.equal(repaired.blueprint.fastenings.length, 2);
  assert.equal(repairCost(repaired), 0);
  assert.equal(repairAll({ ...state, credits: 2 }).credits, 0);
  assert.equal(repairAll({ ...state, credits: 1 }).credits, 1);
  const moved = { ...bp, pieces: [bp.pieces[0], post(2, 2)] };
  assert.equal(repairAll(purchased(state, moved)).blueprint.fastenings.length, 1);
  const part = salvage(state, bp.rubble[0].id);
  assert.equal(part.blueprint.rubble.length, 1);
  assert.ok(Math.abs(part.credits - state.credits - 2 * bp.rubble[0].dims[1] / 2.4) < 1e-8);
  assert.equal(salvageAll(part).credits, state.credits + 2);
  assert.equal(salvageAll(salvageAll(state)).credits, state.credits + 2);
  assert.equal(bp.fastenings.length, 1);
  assert.equal(bp.rubble.length, 2);
  const rerun = run(bp, survivalScenario(state), {}, undefined, 1);
  assert.equal(rerun.sim.body('post-1')!.wear, 0.45);
  rerun.sim.free();
});

const event = (type: SimEvent['type'], id: string, t = 1): SimEvent => ({ type, id, tick: tickOf(t), observed: '', pos: [0, 0, 0], contacts: [] });

test('Survival keeps every fifth-wave increase and scales the total by difficulty', () => {
  for (const [wave, budget] of [[4,150], [5,250.8], [6,270.8], [9,392.8], [10,530.4], [11,543.4],
    [15,747.8], [19,799.8], [20,1016], [21,1029], [25,1335], [30,1704.8], [100,12216]]) {
    assert.equal(waveBudget(wave, 'normal', false), Math.round(budget));
    assert.equal(waveBudget(wave, 'easy', false), Math.round(budget * .75));
    assert.equal(waveBudget(wave, 'hard', false), Math.round(budget * 1.28));
  }
  assert.equal(waveBudget(5, 'normal', true), 97, 'The Long Siege keeps its one-wave surge');
  assert.equal(waveBudget(6, 'normal', true), 80);
});

test('only the holding reward compounds through wave 15, and old and new earnings can coexist', () => {
  const bases = new Map([[1,88], [2,98], [5,131], [10,197], [15,281], [19,324], [20,334], [21,345], [30,440]]);
  const bonuses = [event('down','footman-1'), event('down','footman-2'), event('wrecked','catapult-1')];
  let s = start;
  for (let wave = 1; wave <= 30; wave++) {
    const base = bases.get(wave);
    if (base !== undefined) {
      assert.equal(clear(s).history.at(-1)!.earned, base + 10);
      if (wave >= 2) assert.equal(clear(s, bonuses).history.at(-1)!.earned, base + 10 + 18);
    }
    s = clear(s);
  }
  delete s.history[19].payVersion;
  s.history[19].earned = 408;
  assert.deepEqual(waveEarnings(s, s.history[19]), {held:388, raiders:0, engines:0, frame:20});
  delete s.history[9].payVersion;
  delete s.history[9].killCost;
  s.history[9].earned = Math.round(1.4 * (58 + 5 * 10)) + 20;
  assert.deepEqual(parseSurvival(JSON.stringify(s)).history, s.history);
  s.history[19].earned++;
  assert.throws(() => parseSurvival(s), /Invalid wave earnings/);
});

test('the Normal finale pays actual bounties and keeps the old recap for the same clear', () => {
  const s = { ...start, wave: 15 };
  const kills = Array.from({length: 148}, (_, i) => event('down', 'footman-' + i));
  const wrecks = Array.from({length: 5}, (_, i) => event('wrecked', 'tower-' + i));
  const h = clear(s, [...kills, ...wrecks]).history.at(-1)!;
  assert.equal(h.earned, 730);
  assert.deepEqual(waveEarnings(s, h), {held: 281, raiders: 373, engines: 66, frame: 10});
  assert.deepEqual(waveEarnings(s, {...h, payVersion: undefined, earned: 785}),
    {held: 281, raiders: 414, engines: 70, frame: 20});
});

test('earnings count raiders and enemy engines once, the finale allows endless play, and a loss ends it', () => {
  let s = clear(start);
  assert.equal(s.credits, 280 + Math.round(1.4 * (58 + 5)) + 10);
  const built: SurvivalState = { ...s,blueprint:{ ...s.blueprint, pieces: [{ ...post(1, 0), kind: 'mangonel', id: 'mangonel-1', y: 0.45 }] } }; // existing engine from a pre-unlock save
  s = clear(built, [event('wrecked', 'mangonel-1'), event('wrecked', 'catapult-1'), event('down', 'guard-1'),
    event('down', 'crew-1'), event('down', 'footman-1'), event('down', 'footman-1'), event('down', 'footman-2', 76),
    event('release', 'frame-beam-1')]);
  assert.equal(s.history[1].earned, 98 + 17); // wave 2 holding reward, crew and footman and one enemy engine
  assert.equal(s.score, 200 + 10 + 40);
  for (let n = 3; n <= 15; n++) {
    assert.equal(s.won, false);
    assert.deepEqual(parseSurvival(JSON.stringify(s)).wave, n);
    s = clear(s);
  }
  assert.ok(s.won && !s.over && s.wave === 16);
  s = clear(s);
  assert.ok(s.won && !s.over && s.wave === 17);
  // Ten waves used to win. Such a siege is still won, and one won too early is not a save.
  const old = (wave: number) => JSON.stringify({ ...s, wave, stones: 60, history: s.history.slice(0, wave - 1) });
  for (const n of [11, 13, 15]) { const back = parseSurvival(old(n)); assert.ok(back.won && !clear(back).over && clear(back).won); }
  assert.throws(() => parseSurvival(old(10)));
  const lost = applyResult({ ...s, best: s.score + 100 }, { won: false, reason: 'The bell fell', tick: tickOf(13), events: [], survey: empty });
  assert.ok(lost.over && lost.won);
  assert.equal(lost.best, s.score + 100);
  assert.equal(lost.credits, s.credits);
  assert.deepEqual(parseSurvival(JSON.stringify(lost)), lost);
  assert.equal(clear(lost), lost);
});

test('rejects malformed saves before they reach the simulation', () => {
  const bp = start.blueprint;
  const rubble = { id: 'rubble-1', kind: 'log', from: 'post', dims: [0.2, 1.2, 0.2], p: [0, 1, 1], q: [0, 0, 0, 1], cut: [true, false], wear: 0.4 };
  const save = (data: object) => ({ ...start, blueprint: { ...bp, ...data } });
  for (const bad of [null, 'bad json', {}, { ...start, wave: -1 }, { ...start, over: 'no' }, { ...start, version: 2 },
    { ...start, credits: Infinity }, { ...start, seed: 1.1 }, { ...start, difficulty: '__proto__' }, { ...start, stones: -1 },
    { ...start, history: [null], wave: 2 }, { ...start, carried: ['post-1'] }, { ...start, loose: [null] },
    save({ scenario: 'constructor' }), save({ pieces: [post(1, 0), post(1, 3)] }), save({ pieces: [post(1, 80)] }),
    save({ pieces: [{ ...post(1, 0), wear: 1.1 }] }), save({ pieces: [{ ...post(1, 0), kind: '__proto__' }] }),
    save({ units: [{ id: 'guard-1', kind: 'guard', x: 1, y: 0, z: 1, yaw: 0, hp: 100 }] }),
    save({ rubble: [null] }), save({ rubble: [rubble, rubble] }), save({ rubble: [{ ...rubble, from: 'constructor' }] }),
    save({ rubble: [{ ...rubble, p: [NaN, 0, 0] }] }), save({ rubble: [{ ...rubble, q: [0, 0, 0, 0] }] }),
    save({ rubble: [{ ...rubble, dims: [-1, 0, 1] }] }), save({ rubble: Array(5001).fill(rubble) })]) {
    assert.throws(() => parseSurvival(bad), e => e instanceof Error && !(e instanceof TypeError) && e.message.length > 4);
  }
});

test('simulator dials map to real settings and changing the hold time delays an undefended loss', () => {
  assert.equal(new Set(DIALS.map(d => d.key)).size, 17);
  assert.deepEqual(PRESETS.map(p => p.name), ['Real yard', 'Low gravity', 'Ice storm', 'Wooden world burns', 'Glass stone', 'Iron nerves']);
  const defaults = dialsToOptions({});
  for (const [key, value] of Object.entries(defaults.tune)) assert.equal(value, TUNE[key as keyof typeof TUNE]);
  const storm = dialsToOptions(PRESETS[2].values);
  assert.equal(storm.weather.sky, 'storm');
  assert.deepEqual(storm.weather.wind, [10, -6]);
  assert.equal(dialsToOptions({ gravity: NaN, rain: 20 }).weather.rain, 1);
  assert.equal(dialsToOptions({ gravity: NaN }).tune.gravity, TUNE.gravity);
  const fight = (capture: number) => {
    const { weather, tune } = dialsToOptions({ capture });
    // Isolate the dial from the capture speed bonus for additional ringers.
    const r = run(start.blueprint, { ...survivalScenario(start), weather, groups: [{ t: 0, type: 'footman', count: 1 }] }, { tune });
    const end = applyResult(start, { ...r.result!, events: r.events, survey: r.sim.survey() });
    r.sim.free();
    assert.ok(end.over && !end.won);
    assert.ok(r.events.some(e => e.type === 'captured'));
    // Everybody at the rope shares the work, so it is their time at it together that has to come to the hold time.
    const from = r.events.filter(e => e.type === 'capture-start').map(e => e.tick); let rung = 0;
    assert.ok(!r.events.some(e => e.type === 'capture-lost'));
    for (let t = from[0]; t <= r.result!.tick; t++) rung += Math.min(capture, from.filter(f => f <= t).length);
    assert.ok(Math.abs(rung / 60 - capture) < 0.05, `${rung / 60} s at the rope for ${capture}`);
    return { ...r.result!, label: capture + ' seconds', seconds: end.history[0].t, maxDrift: 0, ...summarizeEvents(r.events) };
  };
  const a = fight(1), b = fight(4);
  assert.ok(b.seconds > a.seconds + 1 && b.seconds < a.seconds + 3.02);
  const diff = compareRuns(a, b);
  assert.equal(diff.rows.find(r => r.label === 'Run time')!.better, 'b');
  assert.match(diff.sentence, /Run time/);
  assert.ok(compareRuns(a, a).rows.every(r => !r.better));
  const counts = summarizeEvents([event('shift', 'post-1', 0), event('release', 'post-1'), event('split', 'post-1', 2),
    event('fracture', 'block-1', 3), event('burnt', 'plank-1'), event('hurt', 'guard-1'), event('down', 'guard-1'), event('wrecked', 'ram-1')]);
  assert.deepEqual(counts, { firstFail: 1, split: 2, released: 1, burnt: 1, down: 1, hurt: 1, wrecked: 1 });
  const other = compareRuns(a, { ...a, ...counts });
  assert.equal(other.rows.find(r => r.label === 'Time to first break')!.better, 'a');
  assert.ok(other.sentence.includes('first break'));
});

test('a crew gives up on a stone that will not move and goes for the timber', () => {
  const sc: Scenario = { ...survivalScenario({ ...newSurvival('normal', 1), wave: 3 }), groups: [], duration: 80, engines: [{ id: 'catapult-1', type: 'catapult', x: 1, z: 15.5, crew: 2, aim: 'wall' }] };
  const r = run(plan(sc, [['block', 9.9, 5], ...row('post', 17, -6.2, 0.775, 0)]), sc), up = r.events.find(e => /gives up on Great stone/.test(e.observed));
  assert.ok(up && timeOf(up.tick) < 35, 'gives up after three shots'); assert.ok(r.events.some(e => e.tick > up.tick && e.type === 'release' && /Post/.test(e.observed)), 'and breaks something weaker');
});
test('each extra defender needs 2 more credits of structures than the last, regardless of wave', () => {
  const stones: Piece[] = Array.from({ length: 80 }, (_, i) => ({
    id: 'stone-' + (i + 1), kind: 'stone', x: i % 10 - 5, y: .25, z: Math.floor(i / 10), yaw: 0,
  }));
  for (const difficulty of ['easy', 'normal', 'hard'] as const) {
    const start = newSurvival(difficulty, 1), base = difficulty === 'easy' ? 6 : 5;
    for (const wave of [1, 6, 15, 60]) {
      const state = (pieces: Piece[]) => ({ ...start, wave, blueprint: { ...start.blueprint, pieces, units: [] } });
      assert.deepEqual(lodging(state([])), { room: base, more: 24 });
      assert.deepEqual(lodging(state(stones.slice(0, 3))), { room: base, more: 6 });
      // Total thresholds for the first four extra defenders are 24, 50, 78 and 108.
      assert.deepEqual(lodging(state(stones.slice(0, 4))), { room: base + 1, more: 26 });
      assert.deepEqual(lodging(state(stones.slice(0, 8))), { room: base + 1, more: 2 });
      assert.deepEqual(lodging(state([...stones.slice(0, 7), post(1, 0), post(2, 1)])), { room: base + 2, more: 28 });
      assert.deepEqual(lodging(state(stones.slice(0, 13))), { room: base + 3, more: 30 });
      assert.deepEqual(lodging(state(stones.slice(0, 18))), { room: base + 4, more: 32 });
      assert.deepEqual(lodging(state(stones)), { room: base + 13, more: 38 });
      assert.equal(survivalScenario(state(stones)).crew, base + 13);
    }
  }
});

test('a breach keeps the defenders but new recruits need enough shelter for everyone', () => {
  const s = newSurvival('normal', 1);
  const units = Array.from({ length: 7 }, (_, i) => ({ id: 'guard-' + i, kind: 'guard' as const, x: i, y: 0, z: 0, yaw: 0 }));
  const damaged = { ...s, blueprint: { ...s.blueprint, units, pieces: [] } };
  assert.equal(survivalScenario(damaged).crew, 7);
  assert.deepEqual(lodging(damaged), { room: 5, more: 78 });
});

test('walls decide how many defenders there is room for, so people alone cannot hold', () => {
  const s = { ...newSurvival('normal', 1), wave: 6 };
  assert.match(unitError({ id: 'archer-9', kind: 'archer', x: 0, y: 0, z: 2, yaw: 0 }, [], Array.from({ length: 5 }, (_, i) => ({ id: `archer-${i + 1}`, kind: 'archer' as const, x: i, y: 0, z: -1, yaw: 0 })), survivalScenario(s))!, /walls shelter 5/);
  // five archers on the crag, the best place there is, do not get through the first engines
  let lost = 0; for (const wave of [4, 5, 6]) { const sc = survivalScenario({ ...s, wave }), units = Array.from({ length: 5 }, (_, i) => ({ id: `archer-${i + 1}`, kind: 'archer' as const, x: -6.2 + i * 0.75, y: 1.2, z: -3.2, yaw: 0 })); const r = run({ ...s.blueprint, units }, sc); lost += Number(!r.result!.won); r.sim.free(); } assert.equal(lost, 3);
});
test('the yard has room for so many defenders, and bowmen shoot back when the road is open', () => {
  const s = { ...newSurvival('normal', 1), wave: 6 }, sc = { ...survivalScenario(s), crew: 11 }, most = sc.crew; assert.ok(most >= 10 && most <= 14);
  const units = Array.from({ length: most }, (_, i) => ({ id: `archer-${i + 1}`, kind: 'archer' as const, x: -5 + i * 0.8, y: 0, z: -1, yaw: 0 }));
  assert.equal(unitError({ id: 'archer-99', kind: 'archer', x: 0, y: 0, z: 2, yaw: 0 }, [], units, sc), `Your walls shelter ${most}. Build more castle to make room`);
  assert.equal(survivalScenario({ ...s, blueprint: { ...s.blueprint, units: [...units, ...units, ...units].map((u, i) => ({ ...u, id: `archer-${i + 1}` })) } }).crew, most * 3, 'an old save keeps its people');
  let shots = 0; run({ ...s.blueprint, units }, sc, {}, S => { shots += S.units.list.filter(u => u.type === 'bowman' && u.mem.job === 'shoot' && u.state !== 'down').length; }); assert.ok(shots > 100, 'bowmen stop and shoot');
});
test('a save with every place filled loads again, and so does one from before the limit', () => {
  for (const [wave, n] of [[3, survivalScenario({ ...newSurvival('normal', 1), wave: 3 }).crew!], [3, 24]]) {
    const s = { ...newSurvival('normal', 1), wave }, won = (w: number) => ({ wave: w, won: true, reason: 'The bell still stands', t: 30, earned: 58 + 5 * w, lost: 0, down: 0, wrecked: 0 });
    const units = Array.from({ length: n }, (_, i) => ({ id: `guard-${i + 1}`, kind: 'guard' as const, x: -5 + (i % 12) * 0.9, y: 0, z: i < 12 ? -0.5 : 0.5, yaw: 0 }));
    assert.equal(parseSurvival(JSON.stringify({ ...s, history: [won(1), won(2)], blueprint: { ...s.blueprint, units } })).blueprint.units.length, n);
  }
});

test('a siege begun before prices rose still opens, one with made up pay does not', () => {
  const at = (earned: number) => JSON.stringify({ ...newSurvival('normal', 1), wave: 2, history: [{ wave: 1, won: true, reason: 'The bell still stands', t: 30, earned, lost: 0, down: 0, wrecked: 0 }] });
  for (const earned of [63, 83, 88, 108]) assert.equal(parseSurvival(at(earned)).wave, 2);
  assert.throws(() => parseSurvival(at(75)), /Invalid wave earnings/);
});

test('rebuild puts back what a wave broke, with its ties, and pays for it', () => {
  const pieces = [post(1, -0.775), post(2, 0), post(3, 0.775)], fastenings = pieces.map((p, i) => ({ id: 'f-' + (i + 1), a: p.id, b: 'ground', kind: 'rope' as const }));
  const s = parseSurvival(purchased(start, { ...start.blueprint, pieces, fastenings }));
  const hit = applyResult(s, { won: true, reason: 'The bell still stands', tick: tickOf(75), events: [], survey: { ...s.blueprint, pieces: s.blueprint.pieces.filter(p => p.id !== 'post-2'), fastenings: s.blueprint.fastenings.filter(f => f.a !== 'post-2') } });
  assert.deepEqual(hit.broken?.pieces.map(p => p.id), ['post-2']);
  assert.deepEqual(parseSurvival(JSON.parse(JSON.stringify(hit))).broken?.pieces.map(p => p.id), ['post-2'], 'it survives a save');
  const back = rebuild(hit);
  assert.ok(back.blueprint.pieces.some(p => p.id === 'post-2') && back.blueprint.fastenings.some(f => f.a === 'post-2'));
  assert.equal(back.broken, undefined);
  assert.ok(back.credits < hit.credits);
  assert.equal(rebuild({ ...hit, credits: 0 }).broken?.pieces.length, 1, 'without credits it stays on the list');
});

test('the price of a rebuild is broken down into lines that add up to it', () => {
  const pieces = [post(1, -0.775), post(2, 0), post(3, 0.775), post(4, 1.55)], fastenings = pieces.map((p, i) => ({ id: 'f-' + (i + 1), a: p.id, b: 'ground', kind: 'iron' as const }));
  const s = parseSurvival(purchased(start, { ...start.blueprint, pieces, fastenings })), stands = new Set(['post-1', 'post-4']);
  const rubble = [1, 2].map(i => ({ id: 'rubble-' + i, from: 'post' as const, kind: 'log' as const, dims: [.3, 1.1, .3] as [number, number, number], p: [4 + i, .2, 3] as [number, number, number], q: [0, 0, 0, 1] as [number, number, number, number], health: 1 }));
  const hit = applyResult(s, { won: true, reason: 'The bell still stands', tick: tickOf(75), events: [], survey: { ...s.blueprint, rubble: rubble as never,
    pieces: s.blueprint.pieces.filter(p => stands.has(p.id)).map(p => p.id === 'post-1' ? { ...p, wear: .5 } : p), fastenings: s.blueprint.fastenings.filter(f => stands.has(f.a)) } });
  const bill = rebuildBill(hit);
  assert.deepEqual(bill.lines.map(l => [l.what, l.name, l.n]), [['piece', 'Post', 2], ['ties', undefined, 2], ['repair', undefined, 1], ['rubble', undefined, 2]]);
  assert.equal(bill.total, Math.round(hit.credits - rebuild(hit).credits));
  for (const purse of [0, 7, 15.5, 40, hit.credits]) {
    const poor = { ...hit, credits: purse }, b = rebuildBill(poor);
    assert.equal(b.lines.reduce((n, l) => n + l.credits, 0), b.total, `with ${purse}`);
    assert.equal(b.left, rebuild(poor).broken?.pieces.length ?? 0);
    assert.ok(b.lines.every(l => Number.isInteger(l.credits) && (l.what === 'rubble' ? l.credits <= 0 : l.credits >= 0)));
  }
  assert.equal(bill.left, 0);
});

test('Survival saves a whole horde of kills with cost-based pay and still reads unpaid legacy hordes', () => {
  let s = newSurvival('hard',29,'zombies');
  while (s.wave < 40) s = clear(s);
  const sc = survivalScenario(s), total = count(sc);
  const most = 5 + Math.floor((waveBudget(40,'hard',false) - 5*TROOP_COST.zombear)/TROOP_COST.zombie);
  assert.equal(total, 5 + Math.floor((waveBudget(40,'hard',false) - 5*TROOP_COST.zombear)/TROOP_COST.zombie*7/10));
  const events = sc.groups.flatMap(g => Array.from({length:g.count}, (_,i) => ({type:'down', id:g.type+'-'+(i+1), tick:200} as SimEvent)));
  const next = parseSurvival(clear(s,events));
  assert.equal(next.history[39].down,total);
  assert.equal(next.history[39].bearsDown,5);
  const unpaid = clear(s);
  assert.equal(next.credits - unpaid.credits, Math.round(.72 * 1.4 * ((total - 5) * 3 + 5 * 15) * .9 / 2));
  const older = structuredClone(next);
  delete older.history[39].payVersion;
  delete older.history[39].killCost;
  older.history[39].earned = Math.round(Math.round(1.4 * 258 * .72) * 1.03 ** 19) + 20;
  delete older.history[39].bearsDown;
  older.history[39].down = 427;
  assert.equal(parseSurvival(older).history[39].down,427);
  delete next.history[39].payVersion;
  delete next.history[39].killCost;
  next.history[39].earned = Math.round(Math.round(1.4 * 258 * .72) * 1.03 ** 19) + 20;
  // Saves from before fewer of the dead came may hold as many as the points once bought, and no more.
  next.history[39].down = most; parseSurvival(next);
  next.history[39].down = most + 1;
  assert.throws(()=>parseSurvival(next));
});

test('late Classic and Fantasy records survive a save beyond the old troop and machinery limits', () => {
  for (const army of ['classic','fantasy'] as const) {
    let s = newSurvival('hard',17,army);
    while (s.wave < 60) s = clear(s);
    const sc=survivalScenario(s);
    const events: SimEvent[]=[];
    for(const g of sc.groups) for(let i=0;i<g.count;i++) events.push({type:'down',id:g.type+'-'+(i+1),tick:500} as SimEvent);
    for(const e of sc.engines!) events.push({type:'wrecked',id:e.id,tick:500} as SimEvent);
    const held = applyResult(s, { won: true, reason: 'The bell still stands', tick: tickOf(sc.duration), events, survey: s.blueprint });
    const saved = parseSurvival(held);
    assert.equal(saved.history[59].down,count(sc));
    assert.equal(saved.history[59].wrecked,sc.engines!.length);
    assert.equal(saved.history[59].t, sc.duration);
    held.history[59].t++;
    assert.throws(() => parseSurvival(held), /Invalid result for wave 60/);
  }
});

test('each wave unlock is automatic across armies, persistent and still paid for',()=>{
  for(const army of ['classic','fantasy','zombies'] as const){
    let state=newSurvival('normal',823,army);
    for(let wave=1;wave<=11;wave++){
      const sc=survivalScenario(state);
      assert.ok(sc.allowed.includes('logroll') && sc.allowed.includes('snare') && sc.allowed.includes('caltrops'));
      for(const [kind,after] of [['rocks',1],['pit',2],['oil',3],['ballista',4],['mangonel',7],['volley',8]] as const){
        assert.equal(sc.allowed.includes(kind),wave>after);
        const p={...post(1,0),id:kind+'-1',kind,y:.45};
        const quote=spend(state,{...state.blueprint,pieces:[p]});
        if(wave<=after) assert.match(String(quote),new RegExp('after wave '+after));
        else assert.ok(typeof quote==='number'&&quote<state.credits);
      }
      for(const [kind,after,cost] of [['knight',5,30],['crossbow',10,18]] as const){
        assert.equal(sc.units!.includes(kind),wave>after);
        const unit={kind,id:kind+'-1',x:1,y:0,z:1,yaw:0};
        const bought=buy(state,{...state.blueprint,units:[unit]});
        if(wave<=after) assert.match(String(bought),new RegExp('after wave '+after));
        else {
          assert.ok(typeof bought!=='string');
          assert.equal(bought.credits,state.credits-cost);
          assert.equal(parseSurvival(JSON.stringify(bought)).blueprint.units[0].kind,kind);
        }
      }
      state=clear(state);
    }
  }
});

test('an old mangonel can be moved and saved but cannot be copied before wave eight',()=>{
  const s=newSurvival('easy',73);
  const p:Piece={...post(1,0),kind:'mangonel',id:'mangonel-1',y:.45};
  s.blueprint.pieces=[p];
  const read=parseSurvival(JSON.stringify(s));
  assert.equal(spend(read,{...read.blueprint,pieces:[{...p,x:3}]}),read.credits);
  assert.match(String(spend(read,{...read.blueprint,pieces:[p,{...p,id:'mangonel-2',x:3}]})),/after wave 7/);
});

test('someone placed right under the bell steps aside and does not knock it down', () => {
  const sc = { ...survivalScenario(start), groups: [], engines: [], impacts: [], duration: 2 }, [bx, , bz] = sc.bell;
  for (const kind of ['guard', 'archer', 'knight'] as const) for (const [x, z] of [[0, 0], [.1, .1], [0, -.15], [.25, 0], [-.25, .05]]) {
    const r = run({ ...start.blueprint, units: [{ id: kind + '-1', kind, x: bx + x, y: 0, z: bz + z, yaw: 0 }] }, sc);
    assert.ok(r.result!.won, `${kind} at ${x}, ${z}: ${r.result!.reason}`); assert.ok(!r.events.some(e => e.type === 'bell-detached')); r.sim.free();
  }
});

test('Survival pays XP body costs once per kill, rounding the combined wave bounty', () => {
  const kills = ['golem-1','golem-1','ladderman-2','batSwarm-1','dornak-1','bowman-1','infernalGolem-1','imp-1','guard-1'];
  for (const [difficulty, scale] of [['easy',1.45],['normal',1],['hard',.72]] as const) {
    const s = newSurvival(difficulty, 17);
    const next = clear(s, kills.map(id => event('down', id)));
    const points = 40 + 6 + 1 + 32 + 6 + 24 + 4;
    assert.equal(next.history[0].killCost, points);
    assert.equal(next.credits - clear(s).credits, Math.round(points / 2 * .9 * 1.4 * scale));
    assert.deepEqual(parseSurvival(next).history, next.history);
    next.history[0].killCost = 400;
    assert.throws(() => parseSurvival(next), /Invalid defeated troop cost/);
  }
});

test('flat-rate kill records still load alongside new cost-based records', () => {
  const old = clear(start, [event('down','footman-1')]);
  delete old.history[0].payVersion;
  old.history[0].earned = 111;
  delete old.history[0].killCost;
  const mixed = clear(old, [event('down','golem-1')]);
  assert.equal(mixed.credits - clear(old).credits, 25);
  assert.deepEqual(parseSurvival(mixed).history, mixed.history);
});

test('wave recap explains the full credit gain, with historical and combined rounding', () => {
  const h = clear(start, Array.from({length: 10}, (_, i) => event('down', 'footman-' + i))).history[0];
  assert.equal(h.earned, 123);
  assert.deepEqual(waveEarnings(start, h), { held: 88, raiders: 25, engines: 0, frame: 10 });
  assert.equal(waveEarnings(start, {...h, won: false, earned: 0}), undefined);
  assert.deepEqual(waveEarnings(start, {...h, payVersion: undefined, killCost: undefined, earned: 83}), { held: 63, raiders: 20, engines: 0, frame: 0 });
  for (const d of ['easy','normal','hard'] as const) {
    const s = newSurvival(d, 17);
    const entry = clear(s, [event('down','golem-1'), event('wrecked','ram-1'), event('release','frame-beam-1')]).history[0];
    const lines = waveEarnings(s, entry)!;
    assert.equal(lines.frame, 0);
    assert.ok(lines.engines > 0 && lines.raiders > 0);
    assert.equal(lines.held + lines.raiders + lines.engines, entry.earned);
  }
});
