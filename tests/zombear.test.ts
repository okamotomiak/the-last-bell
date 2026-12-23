import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, D, yard, posts, stones, man, Simulation } from './people.lab.ts';
import { BEAR, creatures } from '../src/sim/armies.ts';
import { fallHurts, human, type ClawLink } from '../src/sim/zombear.ts';
import { HZ, type Exchange } from '../src/sim/tune.ts';
import { bench, blank, stock } from '../src/game/designer.ts';
import { newSurvival, survivalScenario, type SurvivalState } from '../src/sim/survival.ts';
import { PLANS, shop } from './survival.lab.ts';
import type { Blueprint, Scenario } from '../src/sim/model.ts';
import type { Person } from '../src/sim/units.ts';

const run = (s: Simulation, n: number, until: () => unknown = () => false) => { for (let i = 0; i < n && !until(); i++) s.step(); };
/** A yard with these defenders, after it has settled, and one bear in it. */
function scene(bp: Blueprint, x = 0, z = 6, o: Partial<Scenario> = {}, go = (_s: Simulation, _u: Person) => {}) {
  const s = new Simulation(RAPIER, bp, yard([], { duration: 200, ...o })); run(s, 95); const u = s.units.recruit('zombear', x, z); go(s, u); return { s, u };
}
/** Every blow from here on, as it is told to the recording. */
function cues(s: Simulation) { const out: Exchange[] = [], tell = s.exchange.bind(s); s.exchange = e => { out.push(e); tell(e); }; return out; }
const link = (u: Person) => u.climb?.link as ClawLink | undefined;

test('it is the size of the home bear, far faster than a zombie, and nothing frightens it', () => {
  const s = new Simulation(RAPIER, D('timber', []), yard([]));
  try {
    run(s, 95); const u = s.units.recruit('zombear', 2, 9), z = s.units.recruit('zombie', -2, 9), a = [u.z, z.z];
    assert.equal(+(2 * (u.hh + u.r)).toFixed(2), 1.5); run(s, 90); const pace = (a[0] - u.z) / (a[1] - z.z);
    assert.ok(pace > 1.5, `only ${pace.toFixed(2)} times a zombie`); s.units.fright(u, 50, 'stones'); run(s, 60); assert.notEqual(u.state, 'retreat');
  } finally { s.free(); }
});

test('it goes for the nearest person it can get to and leaves the bell alone', () => {
  const bp = D('timber', []); man(bp, 'archer', 2.8, -5); man(bp, 'mason', -1, -10);
  const { s, u } = scene(bp, 0, -4.5);
  try { run(s, 40); assert.equal(u.mem.prey, 'archer-1'); let held = 0; run(s, 240, () => (held = Math.max(held, u.cap), !human(s.units.find('archer-1')!))); assert.equal(held, 0); assert.equal(s.units.find('archer-1')!.state, 'down'); }
  finally { s.free(); }
});

test('it stays with its prey until somebody else is clearly nearer', () => {
  const bp = D('timber', []); man(bp, 'archer', 2.6, -5); man(bp, 'mason', -2.6, -5); const { s, u } = scene(bp, .4, 5);
  try {
    run(s, 40); const first = u.mem.prey as string, other = s.units.list.find(o => human(o) && o.id !== first)!; assert.ok(first);
    // half a metre nearer is not enough
    const p = s.units.find(first)!, put = (o: Person, x: number, z: number) => { o.b.rb.setTranslation({ x, y: o.y, z }, true); o.home = [x, 0, z]; o.x = x; o.z = z; };
    put(p, 1, -4.5); put(other, -1, -3.4); u.mem.scan = 0; run(s, 2); assert.equal(u.mem.prey, first);
    put(other, u.x, u.z - 2.2); run(s, 45); assert.equal(u.mem.prey, other.id);
  } finally { s.free(); }
});

test('people indoors and animals are not prey', () => {
  const bp = D('timber', []); man(bp, 'archer', 2, -5); const { s, u } = scene(bp, 0, 5);
  try { const a = s.units.find('archer-1')!; assert.ok(human(a)); a.mem.hidden = 'house-1'; assert.ok(!human(a)); run(s, 45); assert.equal(u.mem.prey, null); a.mem.hidden = null; a.b.animal = 'dog'; assert.ok(!human(a)); }
  finally { s.free(); }
});

for (const [name, wall, high] of [['a stone wall', () => stones(5), 2], ['a palisade', () => posts(), 2]] as const) test(`it climbs ${name} with its claws alone and comes down on the far side`, () => {
  const bp = D('timber', wall()); man(bp, 'mason', 0, -6);
  const { s, u } = scene(bp, 0, 4);
  try {
    let top = 0, seen: ClawLink | undefined; run(s, 600, () => { if (u.climb) { seen ??= link(u); top = Math.max(top, s.units.feet(u)); assert.ok(!s.nav.links.some(l => l.id === u.climb!.link.id)); } return u.state === 'fight'; });
    assert.ok(seen); assert.deepEqual(seen!.legs.filter(l => l !== 'top'), ['to', 'up', 'over', 'off', 'down', 'away']); assert.ok(top > high); assert.equal(u.state, 'fight'); assert.ok(u.z < -3 && s.units.feet(u) < .3); assert.equal(u.hp, u.maxHp);
  } finally { s.free(); }
});

test('it stays on top when its prey stands there', () => {
  const bp = D('timber', stones(5)); const { s, u } = scene(bp, 0, 4);
  try {
    const n = s.nav, c = n.cell(1.2, -2.4), a = s.units.enlist({ id: 'mason-9', kind: 'mason', x: n.x(c), y: n.height[c], z: n.z(c), yaw: 0 });
    run(s, 700, () => u.state === 'fight'); assert.equal(u.mem.prey, a.id); assert.equal(u.state, 'fight'); assert.ok(s.units.feet(u) > 1.5, `feet at ${s.units.feet(u).toFixed(2)}`);
  } finally { s.free(); }
});

/** A bear hanging at least `high` metres up a wall. */
function hanging(high = 1.3) {
  const bp = D('timber', stones(6)); man(bp, 'mason', 0, -6); const { s, u } = scene(bp, 0, 3);
  run(s, 600, () => u.climb && s.units.feet(u) > high); assert.ok(u.climb && s.units.feet(u) > high); return { s, u };
}
test('a bolt or a stone always shakes it off, an arrow one time in three, and the fall hurts', () => {
  let off = 0; for (let k = 0; k < 24; k++) { const { s, u } = hanging(1); s.tick += k; s.units.hurt(u, 1, 'x', 'Hit', 'arrow', 'body', [0, 0, 1]); off += +!u.climb; s.free(); }
  assert.ok(off >= 4 && off <= 13, `${off} of 24 arrows`);
  const { s, u } = hanging(1.9);
  try {
    s.units.hurt(u, 1, 'x', 'Hit', 'bolt', 'body', [0, 0, 1]); assert.equal(u.state, 'fallen'); assert.equal(u.climb, null); const hp = u.hp;
    run(s, 90); assert.ok(u.hp < hp, 'the fall did nothing'); assert.ok(u.z > -2, 'fell into the wall'); run(s, 260); assert.ok(able(u), 'never got up');
  } finally { s.free(); }
  assert.deepEqual([.8, 1.5, 2.4, 3.6, 4.8].map(fallHurts), [0, 0, 1, 2, 3]);
});
const able = (u: Person) => !['fallen', 'recovering', 'down'].includes(u.state);

test('it falls when the wall is broken away under its claws', () => {
  const { s, u } = hanging();
  try { for (const b of [...s.bodies]) if (b.kind === 'stone' && Math.abs(b.home[0] - u.x) < 1.6) s.discard(b); run(s, 20); assert.equal(u.climb, null); assert.notEqual(u.state, 'climb'); }
  finally { s.free(); }
});

test('several bears take their own stretch of the wall', () => {
  const bp = D('timber', stones(5)); man(bp, 'mason', 0, -6); const { s } = scene(bp, -.6, 3, {}, s => { s.units.recruit('zombear', .8, 3); s.units.recruit('zombear', 0, 5); });
  try {
    let both = 0, least = 9; run(s, 700, () => { const up = s.units.list.filter(u => u.climb); if (up.length > 1) { both++; for (const a of up) for (const b of up) if (a !== b) least = Math.min(least, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)); } return false; });
    assert.ok(both > 20, `only ${both} ticks together`); assert.ok(least > .95, `${least.toFixed(2)} m apart`);
  } finally { s.free(); }
});

test('it does not climb out of or over water', () => {
  const bp = D('timber', stones(4)); man(bp, 'mason', 0, -6); const { s, u } = scene(bp, 0, 4, { moats: [{ x0: -10, x1: 10, z0: -1.9, z1: -.9 }] });
  try { run(s, 420); assert.ok(u.z > -1 && u.hp === u.maxHp, `at ${u.z.toFixed(1)} with ${u.hp}`); } finally { s.free(); }
});

test('its blow has the strength of a bear, lands at 55 percent of the swing, and it pins nobody', () => {
  const bp = D('timber', []); man(bp, 'archer', 0, -5); const { s, u } = scene(bp, 0, -2);
  try {
    const a = s.units.find('archer-1')!; a.maxHp = a.hp = 9; const told = cues(s); run(s, 300, () => a.hp < 9);
    const mine = told.filter(e => e.from === u.b.slot), start = mine.findLast(e => e.result === 'windup')!, hit = mine.find(e => e.result === 'hit')!;
    assert.equal(a.hp, 6); assert.equal(a.state, 'fallen'); assert.equal(hit.tick - start.tick, Math.round(62 * .55)); assert.ok(mine.every(e => !e.bear));
  } finally { s.free(); }
});

test('the bell is only for a yard without people', () => {
  const bp = D('timber', []), { s, u } = scene(bp, 0, 0);
  try { run(s, 500, () => u.cap > 0); assert.ok(u.cap > 0); s.units.enlist({ id: 'guard-9', kind: 'guard', x: 2.4, y: 0, z: -3.4, yaw: 0 }); run(s, 40); assert.equal(u.cap, 0); assert.equal(u.mem.prey, 'guard-9'); }
  finally { s.free(); }
});

test('the home bear fights it without holding it down', () => {
  const bp = blank(), part = stock(bp, 'bear'); part.y = .75; bp.pieces.push(part); const s = new Simulation(RAPIER, bp, bench);
  try {
    run(s, 91); const b = s.units.find(part.id)!, u = s.units.recruit('zombear', 0, 5.5); const told = cues(s);
    run(s, 900, () => u.state === 'down' || b.state === 'down');
    assert.ok(told.length > 2); assert.ok(told.every(e => !e.bear)); assert.ok(u.hp < u.maxHp, 'the home bear did nothing'); assert.ok(b.hp < b.maxHp, 'it did not bite back');
  } finally { s.free(); }
});

test('a snare holds it three seconds, not eight', () => {
  const bp = D('timber', [['snare', 0, 1]]); man(bp, 'mason', 0, -6); const { s, u } = scene(bp, 0, 4);
  try { run(s, 200, () => u.hold > 60); assert.ok(u.hold > 60 && u.hold <= 3 * HZ, `held ${u.hold}`); } finally { s.free(); }
});

test('it joins the zombies from the fourth wave and the zombies pay for it', () => {
  for (const village of [false, true]) for (const level of ['easy', 'normal', 'hard'] as const) for (let n = 1; n <= 24; n++) {
    const p = creatures('zombies', n, level, village), size = village ? (3 + n * 1.65) * (n % 5 ? 1 : 1.45) : 7 + n * 2.7, all = Math.min(60, Math.max(5, Math.round(size * { easy: .75, normal: 1, hard: 1.28 }[level] * 1.48)));
    if (n < 4) assert.deepEqual(p, { zombie: all }); else { assert.ok(p.zombear! >= 1 && p.zombear! <= 5); assert.equal(p.zombie, Math.max(5, all - BEAR * p.zombear!)); }
    assert.equal(creatures('fantasy', n, level, village).zombear, undefined);
  }
});

test('it climbs a wall as high as the game lets anybody build', () => {
  const bp = D('timber', stones(16), 'mortar'); man(bp, 'mason', 0, -6); const { s, u } = scene(bp, 0, 4, { terrain: [-1, 1].map(k => ({ c: [k * 7, 5, -2.4], h: [3.6, 5, 1] })) }); // cliffs on both sides, higher still
  try {
    let top = 0; run(s, 1500, () => { top = Math.max(top, s.units.feet(u)); return u.state === 'fight'; });
    assert.ok(top > 7, `only got ${top.toFixed(1)} m up`); assert.equal(u.state, 'fight'); assert.ok(u.z < -3);
  } finally { s.free(); }
});

test('nobody is out of its reach on a deck or under it', () => {
  for (const on of [true, false]) {
    const bp = D('timber', [-2.8, 0, 2.8].flatMap((x): Parameters<typeof D>[1] => [['post', x - 1.05, -1.2], ['post', x + 1.05, -1.2], ['post', x - 1.05, 1.2], ['post', x + 1.05, 1.2], ['beam', x, -1.2], ['beam', x, 1.2], ...[-.92, 0, .92].map((d): Parameters<typeof D>[1][number] => ['plank', x + d, 0, 90])]));
    man(bp, 'mason', 0, 0, on ? 2.8 : 0); const { s, u } = scene(bp, 0, 6);
    try {
      const a = s.units.find('mason-1')!; run(s, 60); assert.equal(s.units.feet(a) > 1.5, on, `stands at ${s.units.feet(a).toFixed(2)}`); assert.equal(u.mem.lost, 0); run(s, 700, () => a.hp < a.maxHp);
      assert.ok(a.hp < a.maxHp, `${on ? 'on' : 'under'}: never caught, bear at ${s.units.feet(u).toFixed(2)}`); assert.equal(s.units.feet(u) > 1.5, on);
      // it broke the edge on its way, and does not run into the same loose deck for ever
      if (on) { let falls = 0, was = u.state; run(s, 1500, () => { if (u.state === 'fallen' && was !== 'fallen') { assert.ok(!u.climb); falls++; } was = u.state; return s.ended; }); assert.ok(s.ended && falls < 4, `${falls} falls`); }
    } finally { s.free(); }
  }
});

test('it leaves the pile of the zombies alone, and they build the same one without it', () => {
  const piles = (bear: boolean) => {
    const bp = D('timber', posts()); man(bp, 'mason', 0, -6); const s = new Simulation(RAPIER, bp, yard([{ type: 'zombie', count: 14, t: 0 }, ...(bear ? [{ type: 'zombear' as const, count: 1, t: 3 }] : [])], { duration: 200 }));
    let most = 0, mine = 0, over = 0;
    run(s, 1500, () => {
      const heap = (s.units as unknown as { horde?: { piles: { base: Person[] }[] } }).horde?.piles ?? []; most = Math.max(most, ...heap.map(p => p.base.length)); if (heap.some(p => p.base.some(u => u.type === 'zombear'))) mine++;
      over = Math.max(over, s.units.raiders.filter(u => u.type === 'zombie' && u.climb).length); return false;
    });
    s.free(); return { most, mine, over };
  };
  const [with1, without] = [piles(true), piles(false)]; assert.equal(with1.mine, 0); assert.ok(without.most > 2 && without.over); assert.ok(with1.most >= without.most - 2 && with1.over, JSON.stringify([with1, without]));
});

test('defenders shoot the bear before the dead beside it', () => {
  const bp = D('timber', []); man(bp, 'archer', 0, -6); const s = new Simulation(RAPIER, bp, yard([], { duration: 200 }));
  try {
    run(s, 95); s.units.recruit('zombie', -1.5, 2); const u = s.units.recruit('zombear', 1.5, 6.5), a = s.units.find('archer-1')!;
    run(s, 40, () => a.mem.mark); assert.equal(a.mem.mark, u.id); run(s, 400, () => u.hp < u.maxHp); assert.ok(u.hp < u.maxHp);
  } finally { s.free(); }
});

test('it dies in a pit or in fire like anybody else', () => {
  for (const how of ['burn', 'spike'] as const) { const { s, u } = scene(D('timber', []), 0, 4); try { for (let i = 0; i < 6; i++) s.units.hurt(u, 1, 'x', 'Test', how); assert.equal(u.state, 'down'); } finally { s.free(); } }
});

test('a recording that starts halfway up still knows the climb', () => {
  const { s, u } = hanging();
  try { s.restart(); const d = s.drain(), e = d.events.find(e => e.id === u.id && e.claws); assert.ok(e, 'the new recording does not say where its claws are'); assert.deepEqual(e.claws!.legs, link(u)!.legs); } finally { s.free(); }
});

/** Metres between the backs of two bears, from the shoulders to the hips. */
function between(a: Person, b: Person) {
  const one = (o: Person, x: number, z: number) => { const s = Math.sin(o.yaw), c = Math.cos(o.yaw), k = Math.max(-.8, Math.min(.8, (x - o.x) * s + (z - o.z) * c)); return Math.hypot(x - o.x - s * k, z - o.z - c * k); };
  let d = 9; for (let k = -.8; k < .81; k += .2) d = Math.min(d, one(b, a.x + Math.sin(a.yaw) * k, a.z + Math.cos(a.yaw) * k), one(a, b.x + Math.sin(b.yaw) * k, b.z + Math.cos(b.yaw) * k)); return d;
}
test('two bears after the same person keep out of each other', () => {
  const bp = D('timber', []); man(bp, 'guard', 0, -5); const { s, u } = scene(bp, -.5, 4, {}, s => { s.units.recruit('zombear', .5, 4); });
  try {
    const [a, b] = s.units.list.filter(o => o.type === 'zombear'), g = s.units.find('guard-1')!; g.maxHp = g.hp = 60; let near = 0, both = 0, inside = 0;
    run(s, 900, () => { if (g.hp < 20) return true; if (s.tick > 125 && a.state !== 'fallen' && b.state !== 'fallen') { near++; if (between(a, b) < .6) inside++; if (a.state === 'fight' && b.state === 'fight') both++; } return false; });
    assert.ok(both > 60, `only ${both} ticks at it together`); assert.ok(inside < near * .06, `inside each other ${inside} of ${near} ticks`); assert.equal(u.type, 'zombear');
  } finally { s.free(); }
});

test('with water all round the yard it goes up and down the bank', () => {
  const bp = D('timber', []); man(bp, 'mason', 0, -6); const { s, u } = scene(bp, 0, 6, { moats: [{ x0: -10, x1: 10, z0: 1.5, z1: 3 }] });
  try { run(s, 240); let lo = 9, hi = -9, still = 0; run(s, 900, () => { lo = Math.min(lo, u.x); hi = Math.max(hi, u.x); if (Math.hypot(u.vx, u.vz) < .15) still++; return false; }); assert.equal(u.mem.lost, 1); assert.ok(u.z > 3); assert.ok(hi - lo > 2, `only ${(hi - lo).toFixed(1)} m of the bank`); assert.ok(still < 500, `stood still ${still} of 900 ticks`); }
  finally { s.free(); }
});

test('it goes round the end of a wall with room for its flanks', () => {
  const bp = D('timber', stones(9)); man(bp, 'archer', -1, -5.2); const { s, u } = scene(bp, -3.6, 3.5, { terrain: [] });
  try { let least = 9; run(s, 500, () => { if (!u.climb && u.state !== 'fight') least = Math.min(least, Math.hypot(Math.max(0, Math.abs(u.x) - 3.57), Math.max(0, Math.abs(u.z + 2.4) - .25))); return u.state === 'fight'; }); assert.equal(u.state, 'fight'); assert.ok(u.z < -2.7); assert.ok(least > .55, `its middle passed ${least.toFixed(2)} m from the stones`); }
  finally { s.free(); }
});

test('it does not walk off a deck after a kill', () => {
  let c: SurvivalState = { ...newSurvival('normal', 22, 'zombies'), wave: 12, stones: 400 }; c.credits = 2040; c = shop(c, PLANS.decks); const s = new Simulation(RAPIER, c.blueprint, survivalScenario(c), {}); let kills = 0, falls = 0;
  try { while (!s.ended && s.tick < 1400) s.step(); for (const e of s.drain().events) { if (e.type === 'down' && /Mauled/.test(e.inferred ?? '')) kills++; if (e.type === 'fall' && e.id.startsWith('zombear') && /Lost footing/.test(e.inferred ?? '')) falls++; } assert.ok(kills > 0, `${kills} kills`); assert.equal(falls, 0); }
  finally { s.free(); }
});
