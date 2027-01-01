// Trolls, zombie bears and bears lose limbs to heavy blows while they live, and get on worse without them.
import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, D, yard, stones, man, Simulation } from './people.lab.ts';
import { blank, bench, stock } from '../src/game/designer.ts';
import { activeWounds, bodyChart } from '../src/game/condition.ts';
import { bodyKind, effects, limpOf, readScars, woundText, type Limb, type Part, type Scar } from '../src/sim/wounds.ts';
import type { Blueprint, V3 } from '../src/sim/model.ts';
import type { Person } from '../src/sim/units.ts';
import type { Injury } from '../src/game/condition.ts';

const KINDS = ['troll', 'zombear', 'bear'] as const; type Kind = typeof KINDS[number];
const run = (s: Simulation, n: number, until: () => unknown = () => false) => { for (let i = 0; i < n && !until(); i++) s.step(); };
/** One of them in an empty yard, too tough to die. */
function field(kind: Kind, f: (s: Simulation, u: Person) => void, o: { hp?: number; bp?: Blueprint; at?: [number, number]; seed?: number } = {}) {
  const bear = kind === 'bear', bp = o.bp ?? (bear ? blank() : D('timber', [])); if (o.seed) bp.seed = o.seed; const part = bear ? stock(bp, 'bear') : undefined; if (part) { part.y = .75; if (o.at) { part.x = o.at[0]; part.z = o.at[1]; } bp.pieces.push(part); }
  const s = new Simulation(RAPIER, bp, bear ? bench : yard([], { duration: 200 }));
  try { run(s, 95); const u = bear ? s.units.find(part!.id)! : s.units.recruit(kind, ...(o.at ?? [0, 6])); if (o.hp !== undefined) u.hp = u.maxHp = o.hp; f(s, u); } finally { s.free(); }
}
const off = (u: Person) => u.wounds.filter(w => w.off).map(w => w.part);
const blow = (s: Simulation, u: Person, part: Part | undefined, force: number, n = 1) => { s.step(); s.units.hurt(u, n, 'x', 'Hit', 'blow', part, [0, 0, 1], false, force); };
/** A stone in flight, as an engine throws it. */
const stone = (s: Simulation, u: Person, kg: number, pace: number) => { const p = s.units.at(u); s.boulder([p[0], p[1] + .1, p[2] - 3], [0, 1, pace], kg, 'home'); run(s, 40); };

test('a heavy stone can take a limb off each of them, a light one never does, and the head stays on', () => {
  for (const kind of KINDS) {
    let gone = 0; for (let seed = 1; seed <= 8; seed++) field(kind, (s, u) => { stone(s, u, 140, 22); assert.ok(u.hp < u.maxHp, `${kind} was missed`); gone += off(u).length; assert.ok(off(u).length < 2 && !off(u).includes('head')); }, { hp: 1000, seed });
    assert.ok(gone > 1, `${kind}: ${gone} of 8`);
    for (let seed = 1; seed <= 4; seed++) field(kind, (s, u) => { stone(s, u, 20, 22); assert.deepEqual(off(u), []); }, { hp: 1000, seed });
  }
});
test('a crewed ballista takes a limb off a troll that lives through its bolts', () => {
let gone = 0, hits = 0; for (let seed = 1; seed <= 6; seed++) { const bp = D('timber', [['ballista', 0, -3]]); bp.pieces[0].y = .45; man(bp, 'guard', 0, -4.2); field('troll', (s, u) => { run(s, 700); hits += u.wounds.filter(w => w.how === 'bolt').length; gone += off(u).length; }, { hp: 1000, bp, seed, at: [0, 14] /* far enough off for a shot to be turned and wound */ }); }
  assert.ok(gone > 0 && gone < hits, `${gone} limbs from ${hits} bolts`);
});
test('arrows, blades, spikes and fire never take a limb, whatever they hit, and nobody else loses one', () => {
  for (const kind of KINDS) field(kind, (s, u) => { for (const how of ['arrow', 'bolt', 'cut', 'spike', 'burn', 'blow'] as const) for (const part of ['armL', 'legR'] as const) s.units.hurt(u, 1, 'x', 'Hit', how, part); assert.deepEqual(off(u), []); }, { hp: 1000 });
  field('troll', s => { for (const type of ['footman', 'warg', 'zombie', 'orc', 'dornak'] as const) { const o = s.units.recruit(type, 3, 6); o.hp = o.maxHp = 1000; for (const part of ['armL', 'legR'] as const) blow(s, o, part, 5000); assert.deepEqual(off(o), [], type); } });
});
test('no limb goes twice, never more than two, a troll keeps an arm, and the head only wounds', () => {
  for (const kind of KINDS) field(kind, (s, u) => {
    blow(s, u, 'head', 5000); assert.deepEqual(off(u), []); for (const part of ['armR', 'armR', 'armL', 'legL', 'legR'] as const) blow(s, u, part, 5000);
    assert.deepEqual(off(u), kind === 'troll' ? ['armR', 'legL'] : ['armR', 'armL']);
    for (let i = 0; i < 60; i++) blow(s, u, undefined, 5000); assert.equal(off(u).length, 2); assert.ok(!u.wounds.some((w, i) => u.wounds.some((o, j) => o.off && o.part === w.part && j < i)));
  }, { hp: 1000 });
});
test('the blow costs what it did, and one that kills is a death, not a lost limb', () => {
  for (const kind of KINDS) field(kind, (s, u) => { const was = u.hp; blow(s, u, 'legL', 5000, 2); assert.equal(u.hp, was - 2); assert.deepEqual(off(u), ['legL']); blow(s, u, 'legR', 5000, 50); assert.equal(u.state, 'down'); assert.deepEqual(off(u), ['legL']); });
});
test('each goes on slower without a leg, slower still without two, and is not stuck', () => {
  for (const kind of ['troll', 'zombear'] as const) {
    const pace = (limbs: Limb[]) => { let went = 0; const bp = man(D('timber', []), 'mason', 0, -8); field(kind, (s, u) => { for (const l of limbs) blow(s, u, l, 5000); run(s, 60); const z = u.z; run(s, 150); went = z - u.z; }, { hp: 1000, bp, at: [0, 8] }); return went; };
    const [whole, one, two] = [pace([]), pace(['legL']), pace(['legL', 'legR'])]; assert.ok(one < whole * .6 && one > whole * .25 && two < one && two > .2, `${kind}: ${[whole, one, two].map(x => x.toFixed(2))}`);
  }
  field('bear', (s, u) => { blow(s, u, 'legL', 5000); assert.equal(u.limp, .48); blow(s, u, 'legR', 5000); assert.equal(u.limp, .26); }, { hp: 1000 });
});
test('without its club arm a troll still strikes, softer', () => {
  const harm = (limb?: Limb) => { let done = 0; const bp = D('timber', []); man(bp, 'guard', 0, 1); field('troll', (s, u) => { const g = s.units.home[0]; g.hp = g.maxHp = 1000; if (limb) blow(s, u, limb, 5000); run(s, 900, () => g.hp < 1000); done = 1000 - g.hp; }, { hp: 1000, bp, at: [0, 4] }); return done; };
  assert.equal(harm(), 2); assert.equal(harm('armR'), 1); assert.equal(harm('armL'), 2);
  const says = (limb?: Limb) => { let said = ''; const bp = D('timber', []); man(bp, 'guard', 0, 1); field('troll', (s, u) => { const g = s.units.home[0]; g.hp = g.maxHp = 1000; if (limb) blow(s, u, limb, 5000); const note = s.note.bind(s); s.note = m => { if (/^Winding up/.test(m.reason)) said = m.reason; note(m); }; run(s, 900, () => said); }, { hp: 1000, bp, at: [0, 2.7] }); return said; };
  assert.equal(says(), 'Winding up a club sweep'); assert.equal(says('armR'), 'Winding up a sweep with its fist');
});
test('without a forepaw a zombie bear bites softer and stays below a wall it used to climb', () => {
  const meet = (limb?: Limb) => { let out: [number, string] = [0, '']; const bp = D('timber', []); man(bp, 'archer', 0, -5); field('zombear', (s, u) => { const a = s.units.find('archer-1')!; a.maxHp = a.hp = 9; if (limb) blow(s, u, limb, 5000); run(s, 700, () => a.hp < 9); out = [9 - a.hp, a.state]; }, { hp: 1000, bp, at: [0, -1] }); return out; };
  const [whole, how] = meet(), [lame, after] = meet('armL'); assert.deepEqual([whole, how, lame], [3, 'fallen', 2]); assert.notEqual(after, 'fallen');
  const climbs = (limb?: Limb) => { let up = false; const bp = D('timber', stones(5)); man(bp, 'mason', 0, -6); field('zombear', (s, u) => { if (limb) blow(s, u, limb, 5000); run(s, 900, () => up ||= !!u.climb); }, { hp: 1000, bp, at: [0, 4] }); return up; };
  assert.ok(climbs()); assert.ok(!climbs('armL')); assert.ok(climbs('legL'), 'three legs with both forepaws still climb');
});
test('one that is up on the wall when it loses a forepaw comes down and does not go up again', () => {
  const bp = D('timber', stones(5)); man(bp, 'mason', 0, -6); field('zombear', (s, u) => {
    run(s, 900, () => u.climb && s.units.feet(u) > .8); assert.ok(u.climb); blow(s, u, 'armR', 5000); s.units.topple(u, 'Knocked down', 'x'); assert.ok(!u.climb); let up = 0; run(s, 400, () => { up += +!!u.climb; }); assert.equal(up, 0); assert.ok(s.units.feet(u) < .5, `at ${s.units.feet(u)}`);
  }, { hp: 1000, bp, at: [0, 4] });
});
test('a bear without a forepaw no longer pins anybody', () => {
  const pins = (limb?: Limb) => { let held = false; field('bear', (s, b) => { b.hp = b.maxHp = 1000; if (limb) blow(s, b, limb, 5000); const p = s.units.recruit('footman', 0, 4.5); run(s, 500, () => (held ||= /Holding down|Pinning/.test(b.reason), p.hp <= 0)); assert.ok(p.hp < p.maxHp, 'it still bites'); }); return held; };
  assert.ok(pins()); assert.ok(!pins('armR'));
});
test('the panels and notices say it in plain words', () => {
  const w = (part: Limb): Scar => ({ part, how: 'blow', off: true });
  assert.equal(woundText(w('armR'), 'troll'), 'Right arm torn off'); assert.equal(woundText(w('armL'), bodyKind('zombear')), 'Left foreleg torn off'); assert.equal(woundText(w('legR'), 'warg'), 'Right hind leg torn off'); assert.equal(woundText(w('armL'), 'golem'), 'Left arm broken off');
  const chart = bodyChart([w('legL') as Injury], false, 'warg'); assert.deepEqual([chart.rows[0].name, chart.rows[0].detail], ['Left hind leg', 'Torn off']); assert.deepEqual(chart.penalties, ['limping on three legs']);
  assert.deepEqual(effects([w('armR'), w('legL')], false, 'troll'), ['dragging itself along', 'one weak fist to strike with']); assert.deepEqual(effects([w('armR')], false, 'warg'), ['limping on three legs', 'weaker swipes, cannot climb or pin anybody']);
  field('troll', (s, u) => { s.drain(); blow(s, u, 'armR', 5000); const d = s.drain(); assert.match(d.events.find(e => e.type === 'hurt')!.observed, /right arm torn off/); assert.equal(d.wounds.at(-1)!.off, true); });
});
test('a lost limb is saved and read again, and an old save still loads', () => {
  const bp = D('timber', []); bp.units.push({ id: 'troll-1', kind: 'troll', x: 0, y: 0, z: 0, yaw: 0 }); let kept: Blueprint['units'] = [];
  const play = (b: Blueprint, f: (s: Simulation, u: Person) => void) => { const s = new Simulation(RAPIER, b, yard([])); try { run(s, 95); f(s, s.units.find('troll-1')!); } finally { s.free(); } };
  play(bp, (s, u) => { blow(s, u, 'legL', 5000); kept = JSON.parse(JSON.stringify(s.units.survivors())); });
  const wounds = readScars(kept[0].wounds)!; assert.equal(wounds.at(-1)!.off, true);
  play({ ...bp, units: [{ ...kept[0], wounds }] }, (s, u) => { assert.deepEqual(off(u), ['legL']); assert.equal(u.limp, limpOf([{ part: 'legL', how: 'blow', off: true }], 'troll')); assert.ok(u.limp < .5); assert.ok(s.drain().wounds.some(w => w.old && w.off)); });
  assert.deepEqual(readScars([{ part: 'legL', how: 'blow' }]), [{ part: 'legL', how: 'blow' }]); assert.deepEqual(readScars([{ part: 'head', how: 'blow', off: true }]), [{ part: 'head', how: 'blow' }], 'nobody lives without a head');
});
test('a healer closes the other wounds and leaves the lost limb', () => {
  const list = [{ part: 'legL', how: 'blow', off: true, tick: 1 }, { part: 'body', how: 'arrow', tick: 2 }, { part: 'armR', how: 'cut', tick: 3 }], idx = { wounds: new Map([['a', list]]), heals: new Map([['a', [10, 20]]]) } as never;
  assert.deepEqual([5, 15, 25].map(t => activeWounds(idx, 'a', t, []).map(w => w.part)), [['legL', 'body', 'armR'], ['legL', 'armR'], ['legL']]);
});
test('the same battle loses the same limbs', () => {
  const play = () => { let told = ''; const bp = D('timber', []); man(bp, 'guard', 0, 0); field('troll', (s, u) => { stone(s, u, 140, 22); run(s, 400); const d = s.drain(); told = JSON.stringify([d.events, d.wounds, u.x, u.z]); }, { hp: 40, bp }); return told; };
  assert.equal(play(), play());
});
