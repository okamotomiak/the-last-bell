// The dwarven mountain mage: his rocks, the stones he stops, his strength, and that he never pushes harder than he can.
import assert from 'node:assert/strict';
import test from 'node:test';
import { stage, D, TOWER, type Man } from './reinforce.lab.ts';
import { model } from './wings.lab.ts';
import { earth, fallen, FORCE, grounded, mightLeft } from '../src/sim/mountain.ts';
import { CRAFT, CRAFTS, HIT, MIGHT, mightAt, ROCK, toRaise, toStop, toThrow, toTurn } from '../src/sim/craft.ts';
import { HZ, type SimEvent } from '../src/sim/tune.ts';
import type { Blueprint, UnitKind, V3 } from '../src/sim/model.ts';
import type { Put } from './designs.ts';

const KIND = 'mountainMage' as UnitKind, G = 9.81;
const men = (n: number, y = 0): Man[] => Array.from({ length: n }, (_, i) => [KIND, i * 1.4 - (n - 1) * .7, -4, y]);
const own = (log: SimEvent[], type: string) => log.filter(e => e.type === type && e.id.startsWith(KIND));
/** One stone out of an engine, straight at them. */
function thrown(n: number, mass: number, speed: number, type: 'catapult' | 'trebuchet', far = 28) {
  const g = stage(null, men(n)), e = g.s.engines.bring(type, 0, far, false), from: V3 = [0, 2, 16], to: V3 = [0, 1, -4.2], T = 20 / speed;
  const b = g.s.boulder(from, [(to[0] - from[0]) / T, (to[1] - from[1]) / T + G / 2 * T, (to[2] - from[2]) / T], mass, 'raid', e.id); g.s.engines.throwing.track(b, e.id, [0, 0, 0]); return { ...g, b };
}

test('he breaks a rock out of the ground and it knocks a footman down', () => {
  const g = stage(null, men(1)); try {
    const o = g.us.recruit('footman', 0, 9); let rock: string | undefined, low = 9;
    assert.ok(g.step(8 * HZ, () => { const u = g.of(KIND)[0], b = u.mem.stone ? g.s.body(u.mem.stone as string) : undefined; if (b && !b.gone) { rock = b.id; low = Math.min(low, g.s.pos(b)[1]); assert.ok(Math.abs(b.rb.mass() - ROCK.mass) < 1); } return o.hp < o.maxHp; }), g.told());
    assert.ok(rock && low < .4, `it comes from ${low.toFixed(2)} m`); assert.equal(own(g.log, 'heave').length >= 1, true); assert.ok(g.said(/threw a rock/) >= 1); assert.ok(o.mem.stunned || o.state === 'down' || g.said(/[Kk]nocked/) || o.hp < o.maxHp);
  } finally { g.free(); }
});

test('he stops a catapult stone in the air, holds it and throws it back', () => {
  const g = thrown(1, 90, 14, 'catapult', 16); try {
    const hp = g.of(KIND)[0].hp; assert.ok(g.step(6 * HZ, () => own(g.log, 'halt').length), g.told());
    assert.ok(g.step(8 * HZ, () => g.said(/threw .* back/)), g.told()); assert.equal(g.of(KIND)[0].hp, hp);
    const halt = own(g.log, 'halt')[0], back = g.log.find(e => /threw .* back/.test(e.observed))!; assert.ok(back.tick - halt.tick > HZ / 2, 'it hangs before him for a moment'); const v = g.b.rb.linvel(); assert.ok(v.z > 5, `it flies back at ${v.z.toFixed(1)} m/s`);
  } finally { g.free(); }
});

test('a trebuchet stone is too much for one and not for two', () => {
  for (const n of [1, 2]) { const g = thrown(n, 340, 22, 'trebuchet'); try {
    g.step(5 * HZ); const stopped = own(g.log, 'halt').length, aside = own(g.log, 'swerve').length;
    if (n === 1) { assert.equal(stopped, 0, g.told()); assert.ok(aside, 'he pushes it aside'); } else assert.ok(stopped, g.told()); assert.equal(g.of(KIND).length, n);
  } finally { g.free(); } }
});

test('no stone is ever pushed harder than they can push together', () => {
  for (const [n, mass, speed, type] of [[1, 90, 14, 'catapult'], [2, 340, 22, 'trebuchet']] as const) { const g = thrown(n, mass, speed, type); try {
    let was: V3 | undefined; g.step(8 * HZ, () => { if (g.b.gone) return true; const v = g.b.rb.linvel(), p = g.s.pos(g.b), now: V3 = [v.x, v.y, v.z], hands = g.of(KIND).filter(u => u.mem.stone === g.b.id).length;
      if (was && hands && p[1] > .9) { const most = hands * FORCE / g.b.rb.mass() / HZ + G / HZ + .02 * 25 / HZ + .3; assert.ok(Math.hypot(now[0] - was[0], now[1] - was[1], now[2] - was[2]) <= most, `at tick ${g.s.tick} it changes by ${Math.hypot(now[0] - was[0], now[1] - was[1], now[2] - was[2]).toFixed(2)} m/s, ${most.toFixed(2)} at most`); } was = now; return false; });
  } finally { g.free(); } }
});

test('every rock takes strength, the recording says how much is left, and rest brings it back', () => {
  const g = stage(null, men(1)); try {
    const u = g.of(KIND)[0], o = g.us.recruit('troll', 0, 14); o.hp = o.maxHp = 90; o.mem.stunned = 1e9; o.b.rb.setLinearDamping(99); let least: number = MIGHT.full;
    g.step(9 * HZ, () => { least = Math.min(least, mightLeft(u, g.s.tick)); assert.ok(Math.abs(mightAt(g.log, u.id, g.s.tick) - mightLeft(u, g.s.tick)) < 1.5); return !able(u); }); assert.ok(least < 60 && least >= 0, `${least}`);
    o.hp = 1; g.us.hurt(o, 99, u.id, '', 'cut'); const then = mightLeft(u, g.s.tick); g.step(5 * HZ); assert.ok(mightLeft(u, g.s.tick) > then + 20, g.told());
  } finally { g.free(); } function able(p: { hp: number }) { return p.hp > 0; }
});

test('new rocks come out of natural ground, on a wall only from a rock pile beside him, and on planks not at all', () => {
  const wall = (pile: boolean) => D('timber', [...Array.from({ length: 4 }, (_, k) => [-1.1, 0, 1.1].map(x => ['stone', x, 3, k] as Put)).flat(), ...(pile ? [['rocks', 1.1, 3, 4] as Put] : [])]) as Blueprint;
  for (const [name, bp, at, holds, rocks] of [['planks', TOWER(), [0, 3, 2.85], false, 0], ['wall', wall(false), [0, 3, 2], true, 0], ['pile', wall(true), [-.6, 3, 2], true, 1], ['ground', null, [0, 3, 0], true, 1]] as const) { const g = stage(bp, [[KIND, ...at] as unknown as Man]); try {
    const [u] = g.of(KIND); if (name !== 'ground') assert.ok(g.us.feet(u) > 1, `${name}: he stands at ${g.us.feet(u).toFixed(1)} m`); assert.equal(grounded(g.us, u), holds, name); const pile = g.s.engines.list.find(e => e.type === 'rocks');
    g.us.recruit('troll', 0, 14); g.step(5 * HZ); assert.equal(own(g.log, 'heave').length > 0, !!rocks, `${name} ${g.told()}`); if (pile) { assert.ok(pile.used > 0); assert.ok(g.said(/took a rock from the pile/)); assert.ok(g.said(/threw a rock/)); }
  } finally { g.free(); } }
});

test('a wall, a parapet and a paved court of an old castle are not natural ground, the yard before it is', () => {
  const box = (as: string | undefined, x: number, top: number) => ({ c: [x, top / 2, 0], h: [1.5, top / 2, 1.5], as }) as never, g = stage(null, [], { terrain: [box('wall', -8, 3), box('court', 0, 2), box(undefined, 8, 2)] }); try {
    assert.equal(earth(g.us, -8, 3, 0), false); assert.equal(earth(g.us, 0, 2, 0), false); assert.equal(earth(g.us, 8, 2, 0), true, 'living rock'); assert.equal(earth(g.us, 4, 0, 3), true);
  } finally { g.free(); }
});

test('his moves keep time with the battle', async () => {
  const { clips } = (await model('mountainMage')).userData; for (const name of ['Heave', 'Catch', 'Hold', 'Hurl', 'Lower', 'Aside', 'Tired', 'Ready', 'Back', 'Cut_R', 'Walk', 'Run', 'Idle', 'Hit', 'Death', 'Cheer', 'Fall'] as const) assert.ok(clips[name], `there is no ${name}`);
  assert.equal(HIT, .55); assert.equal(new Set(Object.values(CRAFT)).size, 7); for (const all of Object.values(CRAFTS)) assert.ok(all > 20);
});

/** One mage or two, a stone that has fallen before them, and somebody to throw it at. */
function littered(n: number, kg: number, foe = 'footman', z = 9) { const g = stage(null, men(n)); const b = g.s.boulder([.6, .5, -1.4], [0, 0, 0], kg, 'raid'); g.step(40); g.us.recruit(foe as never, 0, z); return { ...g, b }; }
const strength = (g: { us: { home: { type: string }[] } }) => g.us.home.filter(u => u.type === KIND) as Parameters<typeof mightLeft>[0][];

test('he raises a fallen stone and throws it, and a heavier one costs him more', () => {
  const cost: number[] = []; for (const kg of [60, 200]) { const g = littered(1, kg); try {
    const [u] = strength(g); assert.ok(g.step(5 * HZ, () => u.mem.step === 'raise'), g.told()); const was = mightLeft(u, g.s.tick); cost.push(MIGHT.full - was); let high = 0;
    assert.ok(g.step(5 * HZ, () => { high = Math.max(high, g.s.pos(g.b)[1]); return g.said(/threw Boulder|threw .*boulder/i); }), g.told()); assert.ok(high > 1.2, `it rises to ${high.toFixed(2)} m`); const v = g.b.rb.linvel(); assert.ok(v.z > 7, `${v.z.toFixed(1)} m/s`);
    assert.ok(g.step(4 * HZ, () => g.us.list.filter(o => o.side === 'raid').every(o => o.hp < o.maxHp || o.state === 'down')), g.told());
  } finally { g.free(); } } assert.ok(cost[1] > cost[0] + 8, `${cost}`);
});

test('two raise a heavy stone together and throw it harder than one can', () => {
  const speed: number[] = []; for (const n of [1, 2]) { const g = littered(n, 300, 'footman', 8); try {
    let hands = 0; assert.ok(g.step(9 * HZ, () => { hands = Math.max(hands, strength(g).filter(u => u.mem.stone === g.b.id).length); return g.said(/threw .*boulder/i); }), `${n}: ${g.told()}`); assert.equal(hands, n); const v = g.b.rb.linvel(); speed.push(Math.hypot(v.x, v.y, v.z)); if (n === 2) assert.ok(g.said(/and another mage threw/));
  } finally { g.free(); } }
  for (const n of [1, 2]) { const g = littered(n, 473, 'footman', 9); try { let hands = 0; g.step(5 * HZ, () => { hands = Math.max(hands, strength(g).filter(u => u.mem.stone === g.b.id).length); return false; }); assert.equal(hands, n === 1 ? 0 : 2, 'a whole block of a wall takes two'); } finally { g.free(); } } assert.ok(speed[1] > speed[0] * 1.3, `${speed.map(s => s.toFixed(1))}`);
});

test('a stone that is still part of a wall stays where it is, cracked or not, and one that has fallen from it does not', () => {
  const bp = D('timber', Array.from({ length: 2 }, (_, k) => [-1.1, 0, 1.1].map(x => ['stone', x, -1.5, k] as Put)).flat()) as Blueprint, g = stage(bp, men(2)); try {
    const all = g.s.bodies.filter(b => b.kind === 'stone'); assert.equal(all.length, 6); for (const b of all) b.shifted = true; assert.ok(all.every(b => !fallen(g.us, b)), 'as built');
    const top = all.find(b => g.s.pos(b)[1] > .7)!; g.s.links.filter(l => l.a === top || l.b === top).forEach(l => g.s.release(l, 'x', 1, 'Test')); top.rb.setTranslation({ x: -2.6, y: .6, z: -3 }, true); g.step(90); assert.ok(fallen(g.us, top)); const lies = all.map(b => g.s.pos(b)[2]);
    g.us.recruit('troll', 0, 8); let took = ''; g.step(8 * HZ, () => { const b = strength(g)[0]?.mem.stone; if (b && !String(b).startsWith('boulder')) took = String(b); return false; }); assert.equal(took, top.id, g.told()); all.forEach((b, i) => { if (b !== top && !b.gone) assert.ok(Math.abs(g.s.pos(b)[2] - lies[i]) < .15); });
  } finally { g.free(); }
});

test('a mage stops the handful of broken stone a siege giant throws at a group', () => {
  const hurt = [0, 0], halts: number[] = []; for (const n of [0, 1]) { const g = stage(null, [...Array.from({ length: 5 }, (_, i): Man => ['guard' as UnitKind, (i % 3 - 1) * .9, -3 - Math.floor(i / 3) * .9]), ...(n ? [[KIND, 0, -5] as Man] : [])]); try {
    const u = g.us.recruit('siegeGiant', 0, 9); u.mem.dealt = 1; u.hp = u.maxHp = 200; u.nerve = 999; g.s.boulder([.4, .4, 7], [0, 0, 0], 180, 'raid'); for (const o of strength(g)) o.mem.nextRock = 1e9; g.s.orders.holdFire = true;
    assert.ok(g.step(1500, () => g.said(/threw a handful of broken stone/)), g.told()); const was = new Map(g.us.home.map(o => [o.id, o.hp])); g.step(100); hurt[n] = g.us.home.filter(o => o.hp < was.get(o.id)!).length; halts.push(own(g.log, 'halt').length);
  } finally { g.free(); } } assert.deepEqual(halts, [0, 1]); assert.ok(hurt[0] >= 1 && hurt[1] === 0, `hurt without him ${hurt[0]}, with him ${hurt[1]}`);
});

test('a stone that bursts in the same moment as it strikes somebody does not stop the game', () => {
  const g = stage(null, men(1)); try {
    const o = g.us.recruit('footman', 0, 9), b = g.s.boulder([0, 1, 8], [0, 0, 6], 30, 'home'); assert.ok(g.us.struck(o.b, { by: b.id, J: 900, at: [0, 1, 8.6] } as never)); g.s.remove(b); g.step(5); assert.ok(['fallen', 'down'].includes(o.state));
  } finally { g.free(); }
});

test('mages shoulder to shoulder on a wall with battlements throw from their rock piles, and not at one another', () => {
  const puts: Put[] = []; for (let k = 0; k < 4; k++) for (let i = 0; i < 7; i++) for (const z of [1.5, 2.01, 2.52, 3.03, 3.54]) puts.push(['stone', -3 + i, z, k]); for (let i = 0; i < 6; i++) puts.push(['rocks', -2.5 + i * .9, 2.85, 4]);
  const bp = D('timber', puts, 'iron') as Blueprint; for (const z of [1.4, 3.6]) for (let i = 0; i < 6; i++) bp.pieces.push({ id: `slab${z}-${i}`, kind: 'stone', x: -2.7 + i * 1.05, y: 2.45, z, yaw: 0, cut: [.5, .9, .25] } as never);
  // raiders before the wall, and then in the yard behind it, where the rock comes past him from the pile
  for (const z of [15, -9]) { const g = stage(bp, Array.from({ length: 6 }, (_, i): Man => [KIND, -1.8 + i * .6, 2.05, 2])); try {
    assert.ok(g.of(KIND).every(u => g.us.feet(u) > 1.5), g.told()); for (let i = 0; i < 3; i++) g.us.recruit('orc', -2 + i * 2, z); g.step(6 * HZ);
    assert.ok(g.said(/took a rock from the pile/) >= 4 && g.said(/threw a rock/) >= 4, `${z}: ${g.said(/took a rock from the pile/)} taken, ${g.said(/threw a rock/)} thrown\n${g.told()}`);
    assert.equal(g.log.filter(e => e.type === 'hurt' && e.id.startsWith(KIND) && String((e as { other?: string }).other).startsWith(KIND)).length, 0, `${z}: hurt by their own`);
  } finally { g.free(); } }
});

/** Runs until a mage of theirs is in that step of his work. */
const until = (g: ReturnType<typeof stage>, step: string, secs = 8) => g.step(secs * HZ, () => strength(g).some(u => u.mem.step === step));
/** Somebody who takes any blow and stays where he is. */
const target = (g: ReturnType<typeof stage>, z: number, kind = 'troll') => { const o = g.us.recruit(kind as never, 0, z); o.hp = o.maxHp = 9999; o.mem.stunned = 1e9; o.b.rb.setLinearDamping(99); return o; };

test('a mage who has died does not stop the game when a heavy stone lies near', () => {
  const g = littered(3, 300); try { const [, u] = strength(g); g.us.hurt(u, 99, 'x', '', 'cut'); g.s.remove(u.b); assert.ok(g.step(6 * HZ, () => g.said(/threw .*boulder/i)), g.told()); } finally { g.free(); }
});

test('a second row throws over the heads of the first and does not hit it', () => {
  const g = stage(null, [-4, -4.8].flatMap(z => [-1.5, -.75, 0, .75, 1.5].map((x): Man => [KIND, x, z]))); try {
    target(g, 10); g.step(12 * HZ); for (const u of strength(g)) { assert.ok(g.log.some(e => e.id === u.id && /threw a rock/.test(e.observed)), `${u.id} never throws`); assert.equal(u.hp, u.maxHp, `${u.id} was hurt`); }
  } finally { g.free(); }
});

test('without money he does not act out throws from a pile, and with it he pays for each', () => {
  const bp = () => D('timber', [...Array.from({ length: 4 }, (_, k) => [-1.1, 0, 1.1].flatMap(x => [2.2, 2.75, 3.3].map(z => ['stone', x, z, k] as Put))).flat(), ['rocks', 0, 3.2, 4] as Put], 'iron') as Blueprint;
  for (const [credits, rocks] of [[0, 0], [1, 4]]) { const g = stage(bp(), [[KIND, 0, 2.3, 2]], { supply: { credits, rounds: {}, spent: 0 } }); try {
    target(g, 12); let began = 0, was: unknown; g.step(20 * HZ, () => { const s = strength(g)[0].mem.step; if (s === 'heave' && was !== s) began++; was = s; }); assert.equal(began, rocks, g.told()); assert.equal(g.said(/took a rock from the pile/), rocks); assert.match(strength(g)[0].reason, /No money left/);
  } finally { g.free(); } }
});

test('two hold a stone and the one who leads falls: the other does not stand there for ever', () => {
  for (const step of ['hold', 'hurl', 'lower']) { const g = littered(2, 473, 'troll', 9); try {
    if (step === 'lower') assert.ok(g.step(9 * HZ, () => { const all = strength(g); if (all.every(u => u.mem.step === 'hold')) for (const u of all) { u.mem.step = 'lower'; u.mem.from = g.s.tick; } return all.every(u => u.mem.step === 'lower'); }), g.told()); else assert.ok(until(g, step, 9), g.told());
    const boss = strength(g).find(u => u.mem.lead)!, mate = strength(g).find(u => u !== boss)!; assert.equal(mate.mem.stone, g.b.id); g.us.hurt(boss, 99, 'x', '', 'cut'); const from = g.s.tick; assert.ok(g.step(7 * HZ, () => mate.mem.stone !== g.b.id), `${step}: he still has it after ${g.s.tick - from} ticks\n${g.told()}`);
  } finally { g.free(); } }
});

test('somebody steps in the way of a heavy stone: it is not thrown at him', () => {
  const g = stage(null, [...men(1), ['guard' as UnitKind, 4, -7]]); try {
    const b = g.s.boulder([.6, .5, -1.4], [0, 0, 0], 200, 'raid'); g.step(40); target(g, 9); assert.ok(until(g, 'hurl'), g.told()); const [o] = g.of('guard');
    g.step(12); o.b.rb.setTranslation({ x: g.s.pos(b)[0], y: o.y, z: g.s.pos(b)[2] + 1.2 }, true); g.step(6 * HZ); assert.equal(o.hp, o.maxHp, g.told());
  } finally { g.free(); }
});

test('pieces that an earlier wave broke and that still sit in their course stay in the wall', () => {
  const bp = D('timber', Array.from({ length: 3 }, (_, k) => [-.91, 0, .91].map(x => ['stone', x, -1.5, k] as Put)).flat()) as Blueprint, g = stage(bp, men(1)); try {
    const all = g.s.bodies.filter(b => b.kind === 'stone'), mid = all.find(b => Math.abs(g.s.pos(b)[0]) < .3 && g.s.pos(b)[1] > 1.1)!; for (const b of all) b.shifted = true; mid.id = 'stone-99c'; mid.parent = 'stone-99'; mid.origin = undefined; const p = g.s.pos(mid);
    for (const l of [...g.s.links]) g.s.release(l, 'x', 1, 'Test'); assert.ok(g.s.touching(mid).length > 1); assert.ok(!fallen(g.us, mid)); mid.rb.setTranslation({ x: 0, y: .3, z: -3 }, true); g.step(60); assert.ok(fallen(g.us, mid), `${g.s.pos(mid)} from ${p}`);
  } finally { g.free(); }
});

test('small stones that lie about go first: the pieces a siege giant threw, and rocks off a pile, before anything new', () => {
  for (const kg of [8, 24, 40]) { const g = stage(null, men(3)); try {
    for (let i = 0; i < 6; i++) g.s.boulder([-1.5 + i * .6, .5, -2.8], [0, 0, 0], kg, 'raid', kg < 40 ? 'siegeGiant-9' : 'rocks-9'); g.step(90); const lie = g.s.bodies.filter(b => b.kind === 'boulder').map(b => b.id); target(g, 10); for (let i = 0; i < 9; i++) { g.step(HZ); if (kg > 30 && i % 3 === 2) target(g, 10); }
    const up = g.log.filter(e => /took up/.test(e.observed)).map(e => e.observed.split(' and ').length); assert.ok(up.reduce((a, b) => a + b, 0) >= 5, `${kg} kg: ${up} taken up`); assert.equal(Math.max(...up), kg > 30 ? 1 : 3, 'small ones go three at a time'); const fresh = g.log.find(e => /broke a rock out/.test(e.observed)), last = g.log.findLast(e => /took up/.test(e.observed))!; assert.ok(!fresh || fresh.tick >= last.tick - 60); assert.ok(lie.length === 6);
  } finally { g.free(); } }
});

test('on a wall he throws loose stones too while raiders stand right below', () => {
  const bp = D('timber', Array.from({ length: 8 }, (_, k) => [-1.5, -.5, .5, 1.5].flatMap(x => [1.5, 2.01, 2.52, 3.03].map(z => ['stone', x, z, k] as Put))).flat(), 'iron') as Blueprint, g = stage(bp, [[KIND, 0, 2.2, 4]]); try {
    for (let i = 0; i < 3; i++) g.s.boulder([-.9 + i * .9, 4.6, 2.9], [0, 0, 0], 24, 'raid', 'siegeGiant-9'); g.step(90); target(g, 7); target(g, 12); g.step(8 * HZ); assert.ok(g.said(/took up .* and .* and /) && g.said(/threw 3 stones/), g.told());
  } finally { g.free(); }
});

test('three small stones fly out together, all of them forward, and none hits a mage beside him', () => {
  const g = stage(null, [-.6, 0, .6].map((x): Man => [KIND, x, -4])); try {
    const all = Array.from({ length: 3 }, (_, i) => g.s.boulder([-.4 + i * .4, .4, -2.9], [0, 0, 0], 20, 'raid', 'siegeGiant-9')); g.step(60); target(g, 9); assert.ok(g.step(5 * HZ, () => g.said(/threw 3 stones/)), g.told()); g.step(2);
    for (const b of all) assert.ok(b.rb.linvel().z > 9, `${b.id} goes ${b.rb.linvel().z.toFixed(1)}`); g.step(2 * HZ); assert.ok(strength(g).every(u => u.hp === u.maxHp), g.told());
  } finally { g.free(); }
});

test('a broken piece at the open end of a wall is his to throw, raiders close by or not', () => {
  const bp = D('timber', [...[-1.5, -.5, .5, 1.5].flatMap(x => [-1, -.49, .02, .53, 1.04, 1.55].map(z => ['stone', x, z, 0] as Put)), ...[-1.5, -.5, .5, 1.5].map(x => ['stone', x, 1.55, 1] as Put), ['stone', -1.5, 1.55, 2]], 'iron') as Blueprint, g = stage(bp, [[KIND, -.8, .2, .5], [KIND, .2, .2, .5]]); try {
    for (const u of strength(g)) u.hp = u.maxHp = 50; for (const x of [-1.5, 1.5]) g.s.boulder([x, 1.2, 4.5], [0, 1, -16], 120, 'raid'); g.step(400); assert.ok(g.s.bodies.some(b => !b.gone && b.kind === 'stone' && b.parent && fallen(g.us, b)), 'something is broken');
    for (const x of [-1, .8]) { const o = g.us.recruit('shield', x, 6); o.hp = o.maxHp = 20; } assert.ok(g.step(8 * HZ, () => g.said(/threw Stone \d+\w/)), g.told());
  } finally { g.free(); }
});

/** What the first move of that kind takes out of him. */
const paid = (g: ReturnType<typeof stage>, step: string) => { const u = g.of(KIND)[0]; let was: number = MIGHT.full; assert.ok(g.step(6 * HZ, () => { if (u.mem.step === step) return true; was = mightLeft(u, g.s.tick); return false; }), g.told()); return was - mightLeft(u, g.s.tick); };

test('strength goes by weight, and every stone counts by itself', () => {
  assert.equal(toStop(25) * 10, toStop(250)); assert.ok(toTurn(120) < toStop(120)); const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1, `${a.toFixed(1)} and not ${b.toFixed(1)}`);
  for (const kg of [90, 140]) { const g = thrown(1, kg, 14, 'catapult', 16); try { near(paid(g, 'catch'), toStop(kg)); } finally { g.free(); } }
  { const g = thrown(1, 340, 22, 'trebuchet'); try { near(paid(g, 'aside'), toTurn(340)); } finally { g.free(); } }
  { const g = thrown(2, 340, 22, 'trebuchet'); try { near(paid(g, 'catch'), toStop(340) / 2); } finally { g.free(); } }
  for (const n of [1, 3]) { const g = stage(null, men(1)); try { for (let i = 0; i < n; i++) g.s.boulder([-.4 + i * .4, .4, -2.9], [0, 0, 0], 20, 'raid', 'siegeGiant-9'); g.step(60); target(g, 9); const u = g.of(KIND)[0]; assert.ok(g.step(5 * HZ, () => g.said(/took up/)), g.told()); g.step(2); near(MIGHT.full - mightLeft(u, g.s.tick), n * (toRaise(20) + toThrow(20))); } finally { g.free(); } }
});

test('a mage short of strength stops as many pieces of a handful as he can pay for, and a second mage takes the rest', () => {
  const got: number[][] = []; for (const [n, might] of [[1, 100], [1, 12], [2, 18]]) { const g = stage(null, Array.from({ length: n }, (_, i): Man => [KIND, i * 1.2, -5])); try {
    const all = Array.from({ length: 7 }, (_, i) => g.s.boulder([(i - 3) * .45, 1.8, 7], [0, 3.5, -15], 24, 'raid', 'siegeGiant-1')), o = g.us.recruit('siegeGiant', 0, 12); o.mem.sent = all.map(b => b.id).join(' '); o.mem.sentAt = g.s.tick; o.mem.stunned = 1e9;
    for (const u of g.of(KIND)) { u.mem.might = might; u.mem.mightTick = g.s.tick; u.hp = u.maxHp = 40; } g.step(60, () => g.of(KIND).every(u => u.mem.step === 'ward')); got.push(g.of(KIND).map(u => u.mem.bits ? String(u.mem.bits).split(' ').length : 0)); for (const u of g.of(KIND)) assert.ok(mightLeft(u, g.s.tick) >= 0);
    if (n === 2) { const [a, b] = g.of(KIND).map(u => String(u.mem.bits).split(' ')); assert.ok(a.every(k => !b.includes(k)), 'no piece twice'); }
  } finally { g.free(); } } assert.deepEqual(got, [[7], [2], [3, 3]]);
});

test('the ground breaks open where a rock comes out of it, and not where he picks up a loose stone', async () => {
  const { newRecording, indexOf } = await import('../src/game/recording.ts'), dents: number[] = []; for (const loose of [false, true]) { const g = stage(null, men(1)); try {
    if (loose) for (let i = 0; i < 3; i++) g.s.boulder([-.4 + i * .4, .2, -2.9], [0, 0, 0], 20, 'raid', 'siegeGiant-9'); g.step(60); target(g, 9);
    assert.ok(g.step(5 * HZ, () => g.said(loose ? /threw 3 stones/ : /threw a rock/)), g.told()); g.step(20); const d = g.s.drain(), bodies: (typeof d.bodies)[number][] = []; for (const b of d.bodies) bodies[b.slot] = b;
    const r = Object.assign(newRecording(1, g.s.bp, g.s.s), d, { bodies, events: g.log, ended: true }); dents.push(indexOf(r).marks.filter(e => e.observed === 'dent' && Math.hypot(e.pos[0], e.pos[2] + 3) < 1.6).length);
  } finally { g.free(); } } assert.deepEqual(dents, [1, 0]);
});
