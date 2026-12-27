import assert from 'node:assert/strict';
import test from 'node:test';
import { MACHINE_COST, TROOP_COST, engineCost, scoreKey, waveBudget, type Army } from '../src/sim/armies.ts';
import { DUOS, DUO_FROM, POOR, chief, noticed, readCastle, scout, styleOf, type Castle } from '../src/sim/commander.ts';
import { blame, credit, learn, observe, readIntel, stopped, type Intel } from '../src/sim/scouting.ts';
import { newSurvival, parseSurvival, survivalScenario } from '../src/sim/survival.ts';
import { newVillage, readLong, waveOf } from '../src/sim/village.ts';
import { commandSays } from '../src/game/story.ts';
import type { Piece, Unit } from '../src/sim/model.ts';

const none: Castle = { wood: 0, stone: 0, high: 0, gates: 0, traps: 0, bows: 0, blades: 0, engines: 0, crowd: 0 };
const timber = { ...none, wood: 40, high: 2, bows: 3, blades: 3 }, stone = { ...none, stone: 50, high: 3.8, gates: 1, bows: 3, blades: 3 }, field = { ...none, blades: 9 }, archers = { ...none, wood: 20, high: 2, bows: 10, crowd: 6 }, traps = { ...none, traps: 10, bows: 2 };
const raid = (seed: number, wave: number, scouted: Castle, merciless = false, army: Army = 'classic') => {
  const sc = survivalScenario({ ...newSurvival('normal', seed, army, merciless), wave, scouted }), people: Record<string, number> = {}; for (const g of sc.groups) people[g.type!] = (people[g.type!] ?? 0) + g.count;
  return { sc, people, engines: sc.engines!.map(e => e.type) };
};
const total = (wave: number, c: Castle, k: string, m = false, army: Army = 'classic') => [1, 2, 3, 4, 5, 6].reduce((n, seed) => { const r = raid(seed, wave, c, m, army); return n + (r.people[k] ?? 0) + r.engines.filter(e => e === k).length; }, 0);

test('the commander answers the castle its scouts saw', () => {
  for (const [k, yes, no] of [['axeman', stone, field], ['ladder', timber, stone], ['sapper', stone, field], ['shield', archers, field], ['bowman', field, archers], ['footman', field, stone], ['stealthGrappler', stone, field], ['ram', stone, field]] as const)
    assert.ok(total(17, yes, k) > total(17, no, k), `${k}: ${total(17, yes, k)} against ${total(17, no, k)}`);
  assert.ok(total(17, { ...timber, engines: 4 }, 'wyvern', true, 'fantasy') > total(17, field, 'wyvern', true, 'fantasy'));
  assert.ok(total(17, field, 'bowman', true) > total(17, field, 'bowman'), 'no mercy goes further');
});
test('no commander gets a coin more than the wave allows, and everybody still comes in their turn', () => {
  for (const c of [timber, stone, field, archers, traps]) for (const m of [false, true]) for (let n = 2; n < 40; n++) {
    const { people, engines } = raid(n, n, c, m), paid = Object.entries(people).reduce((s, [k, x]) => s + x * TROOP_COST[k as 'footman'], 0) + engines.reduce((s, k) => s + engineCost(k, false), 0);
    assert.ok(paid <= waveBudget(n, 'normal', false) && paid > waveBudget(n, 'normal', false) * (m ? 1 : .85) - 8, `wave ${n} pays ${paid}`);
    assert.ok(engines.length <= 8 && engines.filter(k => k !== 'trebuchet').length <= 6);
    const w = waveOf(n, n, 'normal', 'classic', undefined, c, m), owed = Object.entries(w.people).reduce((s, [k, x]) => s + x! * TROOP_COST[k as 'footman'], 0) + w.engines.reduce((s, k) => s + engineCost(k, true), 0);
    assert.ok(owed <= waveBudget(n, 'normal', true), `village wave ${n} pays ${owed}`);
  }
  for (const c of [timber, stone, field]) {
    for (const [n, k] of [[3, 'axeman'], [4, 'ladder'], [5, 'bowman'], [7, 'captain'], [8, 'sapper'], [11, 'stealthGrappler'], [12, 'mountedArcher'], [13, 'batSwarm']] as const) { assert.ok(raid(3, n, c, true).people[k], `${k} in wave ${n}`); assert.ok(!raid(3, n - 1, c, true).people[k]); }
    for (const [n, k] of [[2, 'catapult'], [5, 'ballista'], [6, 'ram'], [10, 'trebuchet'], [14, 'tower']] as const) assert.ok(raid(3, n, c).engines.includes(k), `${k} in wave ${n}`);
  }
});
test('scouts count what stands, tell a trap from a wall, and a save keeps it', () => {
  const p = (id: string, kind: Piece['kind'], x: number, more: Partial<Piece> = {}): Piece => ({ id, kind, x, y: 1.6, z: 2, yaw: 0, ...more }), u = (id: string, kind: Unit['kind'], x: number): Unit => ({ id, kind, x, y: 0, z: 0, yaw: 0 });
  const c = scout([...Array.from({ length: 9 }, (_, i) => p(`stone-${i}`, 'stone', 4)), p('gate-1', 'gate', 0), p('stone-90', 'stone', -4, { assembly: 'a' }), p('beam-90', 'beam', -4, { assembly: 'a' }), p('pit-1', 'pit', 0), p('pit-2', 'pit', 0, { inactive: true })], [u('archer-1', 'archer', 5), u('archer-2', 'archer', 5.5), u('mason-1', 'mason', 0)]);
  assert.deepEqual([c.stone, c.gates, c.traps, c.bows, c.crowd, c.blades, c.thin], [9, 1, 3, 2, 2, 0, 'left']);
  const s = { ...newSurvival('normal', 7, 'classic', true), scouted: c }; const back = parseSurvival(JSON.stringify(s)); assert.deepEqual(back.scouted, c); assert.equal(back.merciless, true);
  const v = newVillage('normal', 7, 'classic', true); v.village.scouted = c; const again = readLong(JSON.parse(JSON.stringify(v))).village; assert.deepEqual(again.scouted, c); assert.equal(again.merciless, true);
  assert.equal(readCastle({ ...c, stone: 'many' }), undefined); assert.equal(newSurvival('normal', 7, 'zombies', true).merciless, undefined);
  assert.notEqual(scoreKey('hard', 'fantasy', true), scoreKey('hard', 'fantasy'));
});
test('the right thing gets the blame, engines are remembered, and a fallen captain takes it all along', () => {
  assert.deepEqual(['pikeman-1', 'griffinKnight-2', 'giantEagle-1', 'mangonel-1', 'stone-4'].map(k => blame(k)), ['blades', 'blades', 'blades', 'arrows', 'walls']); assert.equal(blame('stone-4', true), 'traps');
  const o = observe(); o.entered = { footman: 6, ram: 1 }; credit(o, 'ram', 40, 1); stopped(o, 'archer-1'); const i = learn(undefined, o)!; assert.equal(i.best, 'ram'); assert.equal(i.n, 1); assert.ok(MACHINE_COST.ram);
  const seen = (intel?: typeof i) => waveOf(4, 20, 'normal', 'classic', intel, timber); assert.notDeepEqual(seen(i), seen());
  o.fell = 1; const j = learn(i, o)!; assert.equal(j.n, 2); assert.equal(j.fresh, true); assert.deepEqual(j.returns, {}); o.fell = 0; const k = learn(j, o)!; assert.equal(k.n, 2); assert.equal(k.fresh, undefined);
});
test('no two commanders in a row are alike, and the player hears a hint and never the list', () => {
  for (let seed = 1; seed < 30; seed++) for (let n = 1; n < 6; n++) assert.notEqual(styleOf(seed, n), styleOf(seed, n + 1));
  assert.deepEqual(noticed(none), ['open']); assert.ok(noticed(stone).includes('high'));
  const said = commandSays({ seed: 3, army: 'classic', scouted: stone }).join(' '); assert.match(said, /how high your walls stand/); assert.doesNotMatch(said, /grappler|sapper|tower|ram\b|bowmen/i);
  assert.equal(survivalScenario({ ...newSurvival('normal', 3), wave: 4, scouted: stone }).secret, true);
});

test('one commander in a while puts nearly all the money on two kinds that suit each other', () => {
  const led = (seed: number, army: Army, n: number) => styleOf(seed, chief(army, { waves: n - 1 } as Intel, army === 'classic' ? { n: 2 } : undefined)) === 'pair';
  const come = (seed: number, army: Army, wave: number, scouted: Castle, more: Partial<Intel> = {}, merciless = false) => {
    const intel: Intel = { returns: {}, best: 'footman', threat: 'arrows', side: 'left', waves: wave - 1, n: 2, ...more }, sc = survivalScenario({ ...newSurvival('normal', seed, army, merciless), wave, scouted, intel, ...(army === 'classic' && { rival: { n: 2 } }) }), people: Record<string, number> = {};
    for (const g of sc.groups) people[g.type!] = (people[g.type!] ?? 0) + g.count; return { people, engines: sc.engines!.map(e => e.type) };
  };
  const duoIn = (army: 'classic' | 'fantasy', p: Record<string, number>) => { const cost = (k: string) => (p[k] ?? 0) * TROOP_COST[k as 'footman'], all = Object.keys(p).reduce((s, k) => s + cost(k), 0); return DUOS[army].find(d => p[d.a] && p[d.b] && cost(d.a) + cost(d.b) > .7 * all); };
  let met = 0;
  for (const army of ['classic', 'fantasy'] as const) for (let seed = 1; seed < 60; seed++) for (const n of [11, 13, 17, 24]) if (led(seed, army, n)) for (const c of [timber, stone, field, archers, traps]) {
    const { people, engines } = come(seed, army, n, c), paid = Object.entries(people).reduce((s, [k, x]) => s + x * TROOP_COST[k as 'footman'], 0) + engines.reduce((s, k) => s + engineCost(k, false), 0), duo = duoIn(army, people); met++;
    assert.ok(duo, `${army} wave ${n}: ${JSON.stringify(people)}`); assert.ok(paid <= waveBudget(n, 'normal', false)); assert.ok(!people.dornak && !people.golem && (people.footman || people.wyvern || engines.includes('bastion')), 'the rest goes on whoever comes for the first time, or on footmen'); if (army === 'classic') assert.ok(people.captain);
    const other = duoIn(army, come(seed, army, n, c, { sent: { kinds: [duo.a, duo.b], harm: POOR / 2 } }).people), same = duoIn(army, come(seed, army, n, c, { sent: { kinds: [duo.a, duo.b], harm: POOR * 2 } }).people);
    assert.notEqual(other, duo, 'a clear loss brings the other two'); assert.equal(same, duo, 'what worked comes again');
  }
  assert.ok(met > 20);
  for (let seed = 1; seed < 200; seed++) assert.notEqual(styleOf(seed, 1), 'pair');
  const early = [...Array(200).keys()].find(s => led(s, 'classic', DUO_FROM - 1))!; assert.ok(Object.keys(come(early, 'classic', DUO_FROM - 1, stone).people).length > 4, 'no money for it yet');
});
test('what most of the money went on is remembered with what it did, and forgotten with the captain', () => {
  const o = observe(); o.entered = { troll: 5, bowman: 10, footman: 2 }; credit(o, 'troll', 40, 1); stopped(o, 'archer-1'); const i = learn(undefined, o)!;
  assert.deepEqual(i.sent, { kinds: ['troll', 'bowman'], harm: 40 / 160 }); assert.deepEqual(readIntel(JSON.parse(JSON.stringify(i)))!.sent, i.sent);
  assert.equal(readIntel({ ...i, sent: { kinds: ['nobody', 'troll'] as never, harm: 1 } })!.sent, undefined); o.fell = 1; assert.equal(learn(i, o)!.sent, undefined);
});
