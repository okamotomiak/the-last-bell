import assert from 'node:assert/strict';
import test from 'node:test';
import { RAPIER, D, row, yard, posts, stones, man, Simulation } from './people.lab.ts';
import { newSurvival, parseSurvival, survivalScenario } from '../src/sim/survival.ts';
import { longScenario, newVillage, readLong, waveOf } from '../src/sim/village.ts';
import { plan } from '../src/sim/layout.ts';
import { FOLK } from '../src/sim/units.ts';
import { SPEC, HANDS, type RaiderType } from '../src/sim/model.ts';
import { sweep } from '../src/sim/fantasy.ts';
import { arrives, scoreKey, waveBudget, MACHINE_COST, engineCost, TROOP_COST, ARMIES } from '../src/sim/armies.ts';
import { FORTS } from '../src/sim/challenges/castles.ts';
import { ANIM, HZ } from '../src/sim/tune.ts';

test('both campaigns keep classic saves and separate scores by army', () => {
  const old = newSurvival('normal', 8), long = newVillage('normal', 8);
  delete old.army;
  delete long.village.army;
  assert.equal(parseSurvival(old).army, 'classic');
  assert.equal(readLong(long).village.army, 'classic');
  assert.equal(scoreKey('hard'), 'hard');
  assert.notEqual(scoreKey('hard', 'fantasy'), scoreKey('hard', 'zombies'));
  assert.throws(() => parseSurvival({ ...old, army: 'bogus' }));
  assert.throws(() => readLong({ ...long, village: { ...long.village, army: 'bogus' } }));
  for (const army of ['zombies', 'fantasy'] as const) {
    assert.equal(parseSurvival(newSurvival('hard', 8, army)).army, army);
    assert.equal(readLong(newVillage('hard', 8, army)).village.army, army);
  }
});

test('zombies stay exclusive and mixed fantasy ranks scale through endless waves', () => {
  for (const d of ['easy', 'normal', 'hard'] as const) for (const army of ['zombies', 'fantasy'] as const) {
    const sv = newSurvival(d, 20, army);
    for (const wave of [1, 2, 3, 5, 10, 11, 20, 80]) {
      sv.wave = wave;
      const sc = survivalScenario(sv), village = waveOf(20, wave, d, army);
      const heads: typeof village.people = {};
      for (const g of sc.groups) heads[g.type!] = g.count;
      for (const people of [heads, village.people]) {
        assert.ok(Object.values(people).every(v => v > 0 && Number.isInteger(v)));

        if (army === 'zombies') {
          assert.deepEqual(Object.keys(people), wave < 4 ? ['zombie'] : ['zombie', 'zombear']);
          assert.equal(village.tough, 0);
          if (wave === 80) assert.ok(people.zombie! > 150);
          assert.equal(sc.engines!.length + village.engines.length, 0);
        } else {
          assert.equal(village.tough, 0);
          if (wave === 80) assert.ok(Object.values(people).reduce((a, b) => a + b, 0) > 60);
          const long = people === village.people, here = (k: 'warg' | 'orc' | 'troll') => wave >= arrives('fantasy', k, long);
          assert.ok(people.footman && !people.zombie);
          for (const k of ['warg', 'orc', 'troll'] as const) assert.equal(!!people[k], here(k), `${k} in wave ${wave}`);
          if (wave >= 5) {
            const room = waveBudget(wave,d,people === village.people) - (people.golem ?? 0)*40;
            if (room >= 49) assert.ok(people.shield && people.orcbow && !people.bowman);
          }
        }
      }
    }
  }
});

function wall(wave = 1) {
  const sv = { ...newSurvival('normal', 7, 'zombies'), wave };
  const timber = D('timber', row('post', 17, -6.2, .775, 1.5));
  Object.assign(sv.blueprint, { pieces: timber.pieces, fastenings: timber.fastenings });
  return new Simulation(RAPIER, sv.blueprint, survivalScenario(sv), {});
}

test('a pile support walks to its spot and only crouches once it is there', () => {
  const s = wall();
  try {
    let walked = 0;
    for (let i = 0; i < 1180; i++) {
      s.step();
      for (const p of (s.units as unknown as { horde?: { piles: { base: typeof s.units.raiders; levels: number[][] }[] } }).horde?.piles ?? []) {
        p.base.forEach((u, k) => {
          const far = Math.hypot(u.x - p.levels[k][0], u.z - p.levels[k][2]);
          if (u.pose === ANIM.cower) assert.ok(far < .55, `${u.id} braced ${far.toFixed(2)} m from its spot`);
          if (far > .6 && u.pose === ANIM.move) walked++;
        });
      }
    }
    assert.ok(walked > 0, 'no support ever had to walk to the pile');
  } finally { s.free(); }
});

test('the dead stay heaped at the wall and stand in for pile supports', () => {
  const s = wall();
  type P = { toe: number[]; levels: unknown[] };
  try {
    // Drop the first four of the horde dead at one spot by the wall, two deep.
    const at = { x: -3.9, z: 2.3 }, levels = new Map<string, number>();
    let dropped: typeof s.units.raiders = [];
    for (let i = 0; i < 1500; i++) {
      s.step();
      if (!dropped.length && s.units.raiders.length >= 4) {
        dropped = s.units.raiders.slice(0, 4);
        // Start them horizontal so the longer run-up does not scatter the
        // bodies before the support calculation. Let physics settle the heap.
        dropped.forEach((u, k) => {
          s.units.hurt(u, 99, 'test', 'Shot at the wall');
          const rb = u.b.rb;
          rb.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }, true);
          rb.setTranslation({ x: at.x, y: k < 3 ? .26 : .72, z: at.z + (k < 3 ? k * .5 : .25) }, true);
          rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
          rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
        });
      }
      for (const p of (s.units as unknown as { horde?: { piles: P[] } }).horde?.piles ?? [])
        levels.set(Math.abs(p.toe[0] - at.x) < 1 ? 'heap' : 'clear', p.levels.length);
    }
    assert.ok((levels.get('heap') ?? 9) < (levels.get('clear') ?? 0), `supports: ${JSON.stringify([...levels])}`);
    assert.ok(s.units.corpses.length >= 4);
    assert.ok(s.units.corpses.every(u => !u.b.gone && u.b.rb.isFixed()), 'every settled body stays and is still');
  } finally { s.free(); }
});

test('the horde crosses intact posts on living supports without creating a ladder', () => {
  const s = wall();
  try {
    const crossed = new Set<string>();
    let highest = 0, passed = false;
    for (let i = 0; i < 25 * HZ; i++) {
      s.step();
      for (const u of s.units.raiders) {
        if (u.climb) {
          assert.ok(s.units.raiders.filter(o => o.state === 'climb' && !o.climb && o.hp > 0).length >= 3);
          crossed.add(u.id); highest = Math.max(highest, s.units.feet(u));
        }
        if (crossed.has(u.id) && u.z < 1 && !u.climb) passed = true;
      }
    }
    assert.ok(crossed.size >= 2 && highest > 2.3 && passed);
    assert.equal(s.nav.links.length, 0);
    assert.equal(s.units.ladders.list.length, 0);
    assert.ok(s.bp.pieces.every(p => s.body(p.id) && !s.body(p.id)!.gone));
  } finally { s.free(); }
});

test('removing a live support collapses the pile and drops the climber', () => {
  const s = wall();
  try {
    for (let i = 0; i < 1100 && !s.units.raiders.some(u => u.climb && s.units.feet(u) > .7); i++) s.step();
    const climber = s.units.raiders.find(u => u.climb && s.units.feet(u) > .7)!;
    // the one at the foot that carries this climber: one off to the side is no loss to them
    const off = (u: typeof climber) => Math.hypot(u.x - climber.x, u.z - climber.z);
    const support = s.units.raiders.filter(u => !u.climb && u.state === 'climb' && s.units.feet(u) < .4).sort((a, b) => off(a) - off(b))[0];
    assert.ok(climber && support);
    s.units.hurt(support, 99, 'guard-1', 'Hit at the base');
    s.step();
    assert.equal(climber.climb, null);
    assert.equal(climber.state, 'fallen');
    assert.equal(support.state, 'down');
  } finally { s.free(); }
});

for (const army of ['zombies', 'fantasy'] as const) test('Long Siege spawns and restores ' + army, () => {
  const { village, blueprint } = newVillage('normal', 29, army);
  village.wave = army === 'zombies' ? 3 : 5; village.next = .1;
  const s = new Simulation(RAPIER, blueprint, longScenario(village));
  try {
    for (let i = 0; i < 205; i++) s.step();
    const types = s.units.raiders.map(u => u.type);
    if (army === 'zombies') assert.ok(types.length > 4 && types.every(t => t === 'zombie' || t === 'zombear') && types.includes('zombear'));
    else {
      assert.ok(types.includes('warg') && types.includes('orc') && types.includes('troll') && types.includes('footman'));
      const troll = s.units.raiders.find(u => u.type === 'troll')!;
      assert.ok(troll.hp > 8 && troll.mass > 180);
    }
    const save = readLong({ village: s.realm!.save(), blueprint });
    assert.equal(save.village.army, army);
    assert.equal(save.village.wave, village.wave + 1);
    assert.deepEqual(save.village.raid.map(u => u.type), types);
    const loaded = new Simulation(RAPIER, save.blueprint, longScenario(save.village));
    try { assert.deepEqual(loaded.units.raiders.map(u => u.type), types); } finally { loaded.free(); }
  } finally { s.free(); }
});


test('trolls reach timber later but breach it faster than orcs', () => {
  function breach(type: 'troll' | 'orc') {
    const s = new Simulation(RAPIER, D('timber', posts()), yard([{ type, t: 0, count: 1 }]));
    try {
      for (let i = 0; i < 2400 && !s.ended; i++) s.step();
      const { events } = s.drain();
      const start = events.find(e => e.type === 'chop')?.tick;
      const end = events.find(e => e.type === 'reroute')?.tick;
      assert.ok(start && end && end > start && events.some(e => e.type === 'captured'));
      return { start, duration: end - start };
    } finally { s.free(); }
  }
  const troll = breach('troll'), orc = breach('orc');
  assert.ok(troll.start > orc.start && troll.duration < orc.duration);
});


test('wargs run fast, leap half a post, land and cannot scale a full post', () => {
  for (const low of [true, false]) {
    const s = new Simulation(RAPIER, D('timber', low ? stones(2) : posts(), low ? 'mortar' : 'rope'), yard([]));
    try {
      for (let i = 0; i < 95; i++) s.step();
      const w = s.units.recruit('warg', 0, 6);
      let high = 0, speed = 0;
      for (let t = 0; t < 260; t++) {
        s.step();
        high = Math.max(high, s.units.feet(w));
        if (!w.leap) speed = Math.max(speed, Math.hypot(w.vx, w.vz));
        assert.notEqual(w.state, 'fallen');
      }
      if (low) {
        assert.ok(speed > 3.5);
        assert.ok(Math.abs(high - SPEC.post.size[1] / 2) < .05);
        assert.ok(w.z < -3 && !w.leap && s.units.feet(w) < .05);
      } else assert.ok(high < .1 && w.z > -2.4);
    } finally { s.free(); }
  }
});

test('a troll sweeps three defenders at once, launching them without killing the armoured ones', () => {
  const sc = survivalScenario(newSurvival('normal', 7, 'fantasy'));
  sc.groups = []; sc.terrain = [];
  const bp = sc.starter!;
  man(bp, 'guard', -.98, 0); man(bp, 'knight', 0, 0); man(bp, 'guard', .98, 0);
  const s = new Simulation(RAPIER, bp, sc);
  try {
    for (let i = 0; i < 95; i++) s.step();
    const troll = s.units.recruit('troll', 0, 6);
    assert.equal(2 * (troll.hh + troll.r), 3.48);
    const defenders = s.units.home;
    for (let i = 0; i < 250 && !troll.sweep?.hit; i++) s.step();
    assert.ok(troll.sweep?.hit);
    assert.ok(Math.cos(troll.yaw - troll.sweep.yaw) > .98, 'incoming strikes must not turn the troll away');
    assert.deepEqual(defenders.map(o => o.hp), [3, 8, 3]);
    const start = defenders.map(o => o.z);
    for (const o of defenders) {
      assert.equal(o.state, 'fallen');
      assert.ok(o.b.rb.linvel().y > 2);
    }
    for (let i = 0; i < 45; i++) s.step();
    defenders.forEach((o, i) => assert.ok(start[i] - o.z > 1.5));
    assert.deepEqual(defenders.map(o => o.hp), [3, 8, 3]);
    for (let i = 0; i < 110; i++) s.step();
    assert.ok(defenders.every(o => o.state !== 'fallen' && o.hp > 0));
  } finally { s.free(); }
});

test('the club can fell a light target but cannot pass through a wall or hit behind the troll', () => {
  const bp = D('timber', [['post', .7, 0]]);
  man(bp, 'archer', -.8, -.4); man(bp, 'archer', 1.12, -.6); man(bp, 'guard', 0, 2.2);
  const s = new Simulation(RAPIER, bp, yard([]));
  try {
    for (let t = 0; t < 90; t++) s.step();
    const [light, covered, behind] = s.units.home, troll = s.units.recruit('troll', 0, 1);
    troll.sweep = { start: s.tick - 57, duration: 103, yaw: Math.PI, hit: false };
    sweep(s.units, troll);
    assert.equal(light.hp, 0);
    assert.ok(light.b.rb.linvel().y > 3);
    assert.equal(covered.hp, covered.maxHp);
    assert.equal(behind.hp, behind.maxHp);
  } finally { s.free(); }
});

test('a troll fractures stone on a sealed route', () => {
  const s = new Simulation(RAPIER, D('timber', stones(3), 'mortar'), yard([]));
  try {
    for (let i = 0; i < 95; i++) s.step();
    const troll = s.units.recruit('troll', 0, 6);
    for (let i = 0; i < 850; i++) s.step();
    assert.ok(s.drain().events.some(e => e.type === 'fracture' && e.id.startsWith('stone') && e.other === troll.id));
  } finally { s.free(); }
});

test('Survival splits the wave across separate piles and only drops climbers on the broken one', () => {
  const s = wall(2);
  try {
    for (let i = 0; i < 1180; i++) {
      s.step();
      const climbing = s.units.raiders.filter(u => u.climb && s.units.feet(u) > .4);
      const first = climbing[0];
      if (!first) continue;
      const x = first.climb!.link.via[0][0];
      const other = climbing.find(u => Math.abs(u.climb!.link.via[0][0] - x) >= 3.5);
      if (!other) continue;
      const link = other.climb!.link;
      const base = s.units.raiders.find(u => u.state === 'climb' && !u.climb && Math.abs(u.x - x) < .3 && s.units.feet(u) < .3 && u.z < 2.4);
      assert.ok(base);
      s.units.hurt(base, 99, 'guard-1', 'Hit at the base');
      s.step();
      assert.equal(first.state, 'fallen');
      assert.equal(first.climb, null);
      assert.equal(other.climb?.link, link);
      for (let j = 0; j < 200 && other.climb; j++) s.step();
      assert.ok(other.z < 1 && !other.climb);
      return;
    }
    assert.fail('two different climbs never overlapped');
  } finally { s.free(); }
});

test('a big horde makes a wide mound with several ways up, and it stays when one of its sides is hit', () => {
  const bp = D('timber', stones(8), 'mortar'), s = new Simulation(RAPIER, bp, yard([], { duration: 90, terrain: [-1, 1].map(k => ({ c: [k * 7, 5, -2.4] as [number, number, number], h: [3.6, 5, 1] as [number, number, number] })) }));
  type P = { base: typeof s.units.raiders; levels: { lane: number; layer: number }[] };
  const pile = () => (s.units as unknown as { horde?: { piles: P[] } }).horde?.piles[0];
  try {
    for (let i = 0; i < 44; i++) s.units.recruit('zombie', (i % 11 - 5) * .55, 3 + Math.floor(i / 11) * .6);
    let most = 0; for (let i = 0; i < 30 * HZ && !(most > 2 && pile()?.levels.some((q, k) => q.lane && !q.layer && pile()!.base[k])); i++) { s.step(); most = Math.max(most, s.units.raiders.filter(u => u.climb).length); }
    assert.ok(most > 2, `only ${most} at once`);
    const p = pile()!, side = p.levels.findIndex((q, k) => q.lane && !q.layer && p.base[k]), before = p.base.length; assert.ok(side >= 0 && before > 10);
    s.units.hurt(p.base[side], 99, 'guard-1', 'Hit at the side'); s.step();
    assert.ok(pile() === p && p.base.length < before && p.base.length >= 10, `${before} -> ${p.base.length}`);
    const over = new Set<string>(); for (let i = 0; i < 25 * HZ; i++) { s.step(); for (const u of s.units.raiders) if (u.z < -3.2) over.add(u.id); }
    assert.ok(over.size > 5, `only ${over.size} got over a wall of four metres`);
  } finally { s.free(); }
});

test('Long Siege keeps a small wave together and spreads a large one along the palisade', () => {
  for (const wave of [1, 5]) {
    const { village, blueprint } = newVillage('normal', 29, 'zombies');
    village.wave = wave - 1;
    village.next = .1;
    const posts = D('timber', [
      ...row('post', 12, -4.26, .775, 6), ...row('post', 6, -12, .775, 6), ...row('post', 6, 8.125, .775, 6),
    ]);
    blueprint.pieces.push(...posts.pieces);
    blueprint.fastenings.push(...posts.fastenings);
    const s = new Simulation(RAPIER, blueprint, longScenario(village));
    try {
      let simultaneous = 0;
      const climbed = new Map<string, string>(), crossed = new Set<string>();
      for (let i = 0; i < 1260; i++) {
        s.step();
        const active = new Set<string>();
        for (const u of s.units.raiders) {
          if (u.type === 'zombear') continue; // it climbs on its own
          if (u.climb) {
            const pile = u.climb.link.id; // one pile has several ways up
            climbed.set(u.id, pile);
            active.add(pile);
          } else if (climbed.has(u.id) && u.z < 5.5) crossed.add(climbed.get(u.id)!);
        }
        simultaneous = Math.max(simultaneous, active.size);
      }
      if (wave === 1) assert.equal(simultaneous, 1); else assert.ok(simultaneous >= 2); // alongside the bear
      assert.ok(crossed.size >= simultaneous);
      assert.equal(s.nav.links.length, 0);
    } finally { s.free(); }
  }
});

function doubleWall(spacing: number) {
  const { village, blueprint } = newVillage('normal', 29, 'zombies');
  village.wave = 16;
  village.next = 100;
  const sc = longScenario(village);
  const z = 5.25;
  const walls = plan(sc, [
    ...row('post', 12, -4.26, .775, z), ...row('post', 6, -12, .775, z), ...row('post', 6, 8.125, .775, z),
    ...Array.from({ length: 3 }, () => row('stone', 10, -4.14, .92, z + spacing)).flat(),
  ], 'rope', [], true);
  blueprint.pieces.push(...walls.pieces);
  blueprint.fastenings.push(...walls.fastenings);
  const s = new Simulation(RAPIER, blueprint, sc);
  for (let i = 0; i < 100; i++) s.step();
  return s;
}

test('a crowd trapped in a one-cell lane builds sideways and turns over the inner posts', () => {
  const s = doubleWall(1.25);
  try {
    for (let i = 0; i < 10; i++) s.units.recruit('zombie', -.37 * 9 + .74 * i, 5.875);
    const climbed = new Set<string>();
    for (let i = 0; i < 900; i++) {
      s.step();
      for (const u of s.units.raiders) {
        if (u.climb) {
          const { via, a, b } = u.climb.link;
          assert.equal(via[0][2], via[1][2]);
          assert.ok(Math.abs(via[1][0] - via[0][0]) > .6);
          assert.ok(s.nav.z(a) > 5.25 && s.nav.z(a) < 6.5 && s.nav.z(b) < 5.25);
          assert.equal(s.nav.blocked[0][a] + s.nav.blocked[0][b], 0);
          climbed.add(u.id);
        } else if (climbed.has(u.id) && u.z < 4.75) {
          assert.equal(s.nav.links.length, 0);
          return;
        }
      }
    }
    assert.fail('no climber escaped the lane');
  } finally { s.free(); }
});

test('zombies can recover in the crowd and climb both walls in one wave', () => {
  const s = doubleWall(2.25);
  try {
    for (let i = 0; i < 13; i++) s.units.recruit('zombie', -4.44 + .74 * i, 9.5);
    const outer = new Set<string>(), inner = new Set<string>();
    for (let i = 0; i < 1250; i++) {
      s.step();
      for (const u of s.units.raiders) {
        if (u.climb) {
          const z = s.nav.z(u.climb.link.a);
          if (z > 7.5) outer.add(u.id);
          else if (outer.has(u.id)) inner.add(u.id);
        } else if (inner.has(u.id) && u.z < 4.75) return;
      }
    }
    assert.fail('no zombie completed both climbs');
  } finally { s.free(); }
});

/** The narrow Survival passages between the two cliffs, with posts at both ends. */
function cliffPocket(x: number, spacing: number, outside = false) {
  const sc = survivalScenario(newSurvival('normal', 17, 'zombies'));
  sc.groups = outside ? [{ type: 'zombie', t: 0, from: 'left', count: 14 }] : [];
  if (outside) sc.entry = { x0: x - 1.08, x1: x + 3.24, z0: 5, z1: 12 };
  const bp = plan(sc, [
    ...row('post', 3, x - .75, .75, .25),
    ...row('post', 3, x - .75, .75, .25 + spacing),
  ]);
  const s = new Simulation(RAPIER, bp, sc);
  for (let i = 0; i < 100; i++) s.step();
  return s;
}

test('Survival zombies enter from outside and turn onto a compact pile to clear the second wall', () => {
  const s = cliffPocket(-9.8, 2, true);
  try {
    const entered = new Set<string>(), turned = new Set<string>(); let bent = false;
    for (let i = 0; i < HZ * 30; i++) {
      s.step();
      for (const u of s.units.raiders) {
        if (u.climb) {
          const { a, b, via } = u.climb.link;
          if (s.nav.z(a) > 2.25) entered.add(u.id);
          if (!entered.has(u.id) || s.nav.z(b) >= .25) continue;
          const [foot, low, high] = via;
          const dot = (low[0] - foot[0]) * (high[0] - low[0]) + (low[2] - foot[2]) * (high[2] - low[2]);
          // Once the outer wall is down there is room for a straight run at the second.
          if (s.nav.height[s.nav.cell(foot[0], 2.25)] > 1) { assert.ok(Math.abs(dot) < .01, 'the queue should turn onto the lower step'); bent = true; }
          assert.ok(s.units.raiders.filter(o => o.state === 'climb' && !o.climb && o.hp > 0).length >= 3);
          turned.add(u.id);
        } else if (turned.has(u.id) && u.z < -.42) {
          assert.ok(bent, 'nobody ever queued between the walls');
          assert.equal(s.nav.links.length, 0);
          assert.ok(s.bp.pieces.slice(0, 3).every(p => !s.body(p.id)?.gone));
          return;
        }
      }
    }
    assert.fail('no one crossed both walls');
  } finally { s.free(); }
});

for (const spacing of [1, 1.5]) test(`cornered survivors batter out of a ${spacing} m pocket before advancing`, () => {
  const s = cliffPocket(9.8, spacing);
  try {
    for (let i = 0; i < 3; i++) s.units.recruit('zombie', 9.22 + .57 * i, .25 + spacing / 2);
    const inner = s.bp.pieces.slice(0, 3).map(p => s.body(p.id)!);
    const outer = s.bp.pieces.slice(3).map(p => s.body(p.id)!);
    let worked = false;
    for (let i = 0; i < HZ * 20; i++) {
      s.step();
      assert.ok(s.units.raiders.every(u => !u.climb));
      if (inner.some(b => b.wear > 0 && !b.gone)) worked = true;
      if (s.units.raiders.some(u => u.z < -.42)) {
        assert.ok(worked && inner.some(b => b.gone), 'must wear down a real blocker before passing');
        assert.ok(outer.every(b => !b.gone && !b.wear));
        return;
      }
    }
    assert.fail('the remaining zombies stayed wedged between the posts');
  } finally { s.free(); }
});

test('Hard zombie waves bring seven in ten of what the budget would buy, with the fifth-wave surge intact', () => {
  for (const [n, equivalent] of [[20,174],[21,127],[22,134],[40,384],[50,490]]) {
    const p = waveOf(29,n,'hard','zombies').people;
    assert.equal(p.zombear,5);
    assert.equal(p.zombie,Math.floor((waveBudget(n,'hard',true)-5*TROOP_COST.zombear)/TROOP_COST.zombie*7/10));
    assert.equal(Math.floor(waveBudget(n,'hard',true)/TROOP_COST.zombie),equivalent);
  }
  const h = survivalScenario({...newSurvival('hard',29,'zombies'),wave:40}).groups;
  assert.equal(h.find(g => g.type==='zombie')!.count, Math.floor((waveBudget(40,'hard',false)-5*TROOP_COST.zombear)/TROOP_COST.zombie*7/10));
});

test('Long Siege keeps 150 active and the waiting horde separate through a mid-raid save', () => {
  const { village, blueprint } = newVillage('hard', 29, 'zombies');
  village.wave = 39;
  village.next = .1;
  const s = new Simulation(RAPIER, blueprint, longScenario(village));
  try {
    for (let i=0; i<690; i++) s.step();
    assert.equal(s.units.activeRaiders(), 150);
    assert.ok(s.units.raiders.every(u => u.maxHp === FOLK[u.type as RaiderType].hp && u.hp <= u.maxHp));
    const wave = waveOf(29,40,'hard','zombies').people;
    const waiting = wave.zombie! + wave.zombear! - 150;
    assert.equal(s.units.raiders.filter(u=>u.type==='zombear').length,5);
    s.units.raiders[0].hp = 1;
    const save = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } })));
    assert.equal(save.village.raid.length, 150);
    assert.equal(save.village.zombieReserve, waiting);
    assert.throws(() => readLong({...save,village:{...save.village,zombieReserve:-1}}));
    const resumed = new Simulation(RAPIER, save.blueprint, longScenario(save.village));
    try {
      assert.equal(resumed.units.raiders[0].hp, 1);
      assert.deepEqual(resumed.units.raiders.map(u=>[u.type,u.hp,u.maxHp]), s.units.raiders.map(u=>[u.type,u.hp,u.maxHp]));
      for (let i=0; i<120; i++) resumed.step();
      assert.equal(resumed.units.raiders.length, 150);
      for (const u of resumed.units.raiders.slice(0,2)) resumed.units.hurt(u,99,'guard-1','Struck','blow');
      for (let i=0; i<24; i++) resumed.step();
      assert.equal(resumed.units.activeRaiders(), 150);
      assert.equal(resumed.realm!.save().zombieReserve, waiting - 2);
      resumed.realm!.s.next = .1;
      for (let i=0; i<24; i++) resumed.step();
      assert.equal(resumed.units.activeRaiders(), 150);
      const next = resumed.realm!.save();
      assert.equal(next.zombieReserve, waiting - 2 + waveOf(29,41,'hard','zombies').people.zombie!);
      assert.deepEqual(next.waiting?.map(q=>q.type), Array(5).fill('zombear'));
    } finally { resumed.free(); }
  } finally { s.free(); }
});

test('older Long Siege saves keep the queue and shed the old zombie health boost', () => {
  const { village, blueprint } = newVillage('hard', 29, 'zombies');
  village.raid = [{ type:'zombie', x:0, z:20, hp:6 }];
  village.waiting = [{ type:'zombie', tough:2 }];
  const s = new Simulation(RAPIER, blueprint, longScenario(readLong({village,blueprint}).village));
  try {
    for (let i=0; i<120; i++) s.step();
    assert.deepEqual(s.units.raiders.map(u=>u.hp), [2,2]);
  } finally { s.free(); }
});

test('Survival admits replacements after the original spawn schedule runs out', () => {
  const sv = newSurvival('hard',29,'zombies');
  sv.wave = 40;
  const sc = survivalScenario(sv);
  sc.groups = [{type:'zombie',count:152,t:0}]; // Isolate ordinary replacements from the bear escort.
  sc.objective = false; // Leave the bell out of this isolated arrival test.
  const s = new Simulation(RAPIER, sv.blueprint, sc);
  try {
    for (let i=0; i<1330; i++) s.step();
    assert.equal(s.units.activeRaiders(),150);
    assert.equal(s.units.raiders.length,150);
    for (const u of s.units.raiders.slice(0,3)) s.units.hurt(u,99,'guard-1','Struck','blow');
    for (let i=0; i<50; i++) s.step();
    assert.equal(s.units.activeRaiders(),149);
    assert.equal(s.units.raiders.length,152);
    assert.ok(s.units.raiders.every(u=>u.maxHp===2));
  } finally { s.free(); }
});

test('solid plate hits deflect regular and fire arrows, but bolts and melee still wound', () => {
  const b = D('timber', []);
  man(b, 'crossbow', 0, -4);
  const s = new Simulation(RAPIER, b, yard([]));
  try {
    const c = s.units.recruit('captain',0,8);
    s.rand = () => .5; // Strike solid plate, away from gaps.
    const f = s.units.recruit('footman',2,8);
    for (const target of [c,f]) {
      s.units.arrow(target.b,[0,0,1],'archer-1','Hit by an arrow');
      s.units.arrow(target.b,[0,0,1],'archer-1','Hit by a fire arrow');
    }
    assert.equal(c.hp,c.maxHp);
    assert.equal(c.wounds.length,0);
    assert.equal(f.hp,f.maxHp-2);
    s.units.arrow(c.b,[0,0,1],'crossbow-1','Hit by a bolt');
    assert.equal(c.hp,c.maxHp-3);
    s.units.hurt(c,1,'guard-1','Struck','cut');
    assert.equal(c.state,'down');
    // one bolt is enough for a footman, two for a shield bearer; a golem's bark still blunts them
    const fresh = s.units.recruit('footman',-2,8), wall = s.units.recruit('shield',-4,8), g = s.units.recruit('golem',6,8);
    for (const u of [fresh,wall,wall,g]) s.units.arrow(u.b,[0,0,1],'crossbow-1','Hit by a bolt');
    assert.equal(fresh.state,'down'); assert.equal(wall.state,'down');
    assert.ok(g.maxHp-g.hp < 1);
  } finally { s.free(); }
});

test('a knight, relief knights too, wears the same plate as a captain, and it stops thrown knives as well', () => {
  const s = new Simulation(RAPIER, D('timber', []), yard([]));
  try {
    const knight = s.units.recruit('knight',0,8), captain = s.units.recruit('captain',2,8), relief = s.units.recruit('reliefCavalry',-3,8), footman = s.units.recruit('footman',4,8);
    s.rand = () => .5; // Strike solid plate, away from gaps.
    for (const u of [knight,captain,relief,footman]) for (const how of ['Hit by an arrow','Hit by a throwing knife']) s.units.arrow(u.b,[0,0,1],'stealthGrappler-1',how);
    for (const u of [knight,captain,relief]) { assert.equal(u.hp,u.maxHp); assert.equal(u.wounds.length,0); }
    assert.equal(footman.hp,footman.maxHp-2);
    assert.deepEqual(footman.wounds.map(w=>w.how),['arrow','cut'],'the wound a knife leaves is still a cut');
    // a blade in the hand, a bolt and fire still get through
    s.units.hurt(knight,1,'footman-1','Struck','cut'); assert.equal(knight.hp,knight.maxHp-1);
    s.units.hurt(knight,1,'crossbow-1','Hit by a crossbow bolt','bolt'); assert.equal(knight.hp,knight.maxHp-2);
    s.units.hurt(knight,1,'fire','Burned','burn'); assert.equal(knight.hp,knight.maxHp-3);
  } finally { s.free(); }
});

test('a golem and a Dornak shrug off a thrown knife just as they do an arrow', () => {
  const s = new Simulation(RAPIER, D('timber', []), yard([]));
  try {
    for (const kind of ['golem','dornak'] as const) {
      const u = s.units.recruit(kind,kind==='golem'?-6:6,8), lost = (how: string, harm: 'arrow'|'cut') => { const hp = u.hp; s.units.hurt(u,1,'stealthGrappler-1',how,harm); return hp-u.hp; };
      const arrow = lost('Hit by an arrow','arrow'), knife = lost('Hit by a throwing knife','cut'), sword = lost('Struck','cut');
      assert.ok(Math.abs(arrow-knife)<1e-9,`${kind}: arrow ${arrow}, knife ${knife}`); assert.notEqual(sword,arrow);
    }
  } finally { s.free(); }
});

test('bowmen shoot the horse from under a relief knight, not the knight', () => {
  const s = new Simulation(RAPIER, D('timber', []), yard([]));
  try {
    const k = s.units.summon('reliefCavalry',0,0,2,180), u = s.units.recruit('bowman',0,14), seen = new Set<string>();
    assert.equal(k.side,'home');
    for (let i=0;i<300;i++) { s.step(); const m = u.mem.mark && s.units.find(u.mem.mark as string); if (m) seen.add(m.type); }
    assert.ok(seen.has('warhorse'),[...seen].join()); assert.ok(!seen.has('reliefCavalry'));
  } finally { s.free(); }
});

test('raiding bowmen and grapplers leave a knight alone and pick on whoever is not in plate', () => {
  for (const type of ['bowman','stealthGrappler'] as const) {
    const b = D('timber', []); man(b,'knight',0,-3); man(b,'guard',2.5,-3);
    const s = new Simulation(RAPIER,b,yard([]));
    try {
      const u = s.units.recruit(type,0,3); let shots = 0;
      for (let i=0;i<600;i++) { s.step(); const m = type==='bowman' ? u.mem.mark : u.mem.throwing; if (m) { shots++; assert.notEqual(s.units.find(m as string)?.type,'knight',type); } }
      assert.ok(shots>0,`${type} never aimed at anyone`);
    } finally { s.free(); }
  }
});

test('archers choose an exposed escort even when an armoured captain is marked', () => {
  const b = D('timber', []);
  man(b, 'archer', 0, -4);
  const s = new Simulation(RAPIER,b,yard([{type:'captain',count:1,t:0},{type:'footman',count:1,t:0}]));
  try {
    s.command({type:'target',id:'captain-1'});
    for(let i=0;i<165;i++) s.step();
    assert.equal(s.units.home[0].mem.mark,'footman-1');
  } finally { s.free(); }
});

test('Classic fields more engines and troops with base HP across modes', () => {
  for(const d of ['easy','normal','hard'] as const) {
    const sc = survivalScenario({...newSurvival(d,17),wave:60});
    const w = waveOf(17,60,d);
    assert.equal(w.tough,0);
    assert.equal(w.engines.length,8);
    assert.ok(w.people.shield! > 10 && w.people.captain! > 2);
    assert.equal(sc.engines!.length,d==='easy'?7:8);
    assert.ok(sc.groups.reduce((n,g)=>n+g.count,0)>60);
  }
});

test('Long Siege keeps mixed reserves and eight machines through a save with no traps', () => {
  const {village,blueprint} = newVillage('hard',17,'classic');
  village.wave=59;
  village.next=.1;
  const s = new Simulation(RAPIER,blueprint,longScenario(village));
  try {
    for(let i=0;i<150;i++)s.step();
    const saved=readLong(JSON.parse(JSON.stringify({village:s.realm!.save(),blueprint})));
    const v=saved.village;
    assert.equal(v.machines.length,8);
    assert.ok(v.waiting!.length>100);
    assert.equal(v.raid.length+v.waiting!.length,Object.values(waveOf(17,60,'hard').people).reduce((a,b)=>a+b,0));
    assert.ok(v.raid.every(r=>r.hp===FOLK[r.type].hp));
    v.waiting![0].tough=2;
    v.raid[0].hp=99;
    const resumed=new Simulation(RAPIER,saved.blueprint,longScenario(v));
    try {
      for(let i=0;i<120;i++)resumed.step();
      assert.ok(resumed.units.raiders.every(u=>u.maxHp===FOLK[u.type as keyof typeof FOLK].hp));
      assert.ok(resumed.realm!.save().waiting!.length<v.waiting!.length);
    } finally { resumed.free(); }
  } finally {s.free();}
});

test('wave 60 giants get through both entrances at base health', () => {
  for (const long of [true,false]) {
    const sv = newSurvival('hard',17,'fantasy');
    sv.wave = 60;
    const {village, blueprint} = newVillage('hard',17,'fantasy');
    village.wave = 59;
    village.next = .1;
    const s = new Simulation(RAPIER, long ? blueprint : sv.blueprint, long ? longScenario(village) : survivalScenario(sv));
    try {
      for (let tick=0; tick<1020; tick++) s.step();
      for (const [kind,n] of [['golem',20],['troll',10]] as const) {
        const giants = s.units.raiders.filter(u=>u.type===kind);
        assert.equal(giants.length,n);
        assert.ok(giants.every(u=>u.maxHp===FOLK[kind].hp));
      }
    } finally { s.free(); }
  }
});

test('all armies spend the same allowance on actual troops, machines and their crews', () => {
  for (const level of ['easy', 'normal', 'hard'] as const) for (const army of ARMIES) {
    const sv = newSurvival(level, 17, army);
    for (let n = 1; n <= 100; n++) {
      const v = waveOf(17, n, level, army);
      const s = survivalScenario({...sv, wave:n});
      for (const long of [false,true]) {
        const budget = waveBudget(n, level, long);
        const people = long ? Object.entries(v.people) : s.groups.map(g => [g.type!, g.count] as const);
        const engines = long ? v.engines.map(type => ({type, crew:HANDS[type]})) : s.engines!;
        let spent = 0;
        for (const [type, count] of people) {
          assert.ok(Number.isInteger(count) && count > 0);
          spent += count * TROOP_COST[type as RaiderType];
        }
        for (const e of engines) spent += e.type === 'bastion' ? engineCost(e.type, long) : MACHINE_COST[e.type] + e.crew! * TROOP_COST.crew; // a siege giant and archers come with the stone tower
        const cheapest = army === 'zombies' ? TROOP_COST.zombie : TROOP_COST.footman;
        // the dead get over any wall, so from the second wave on they come at seven tenths of their number
        const kept = army === 'zombies' && n > 1 ? .3 * (budget - people.reduce((sum, [type, count]) => sum + (type === 'zombear' ? count * TROOP_COST.zombear : 0), 0)) : 0;
        assert.ok(spent <= budget && budget - spent < cheapest + kept, JSON.stringify({army,n,level,long,spent,budget}));
        if (army === 'fantasy' && n >= 60 && n % 10 === 0) {
          const roster = Object.fromEntries(people);
          assert.equal(roster.golem, 20);
          assert.equal(roster.troll, 10);
        }
      }
    }
  }
});

test('a horde heaps up against the wall of a ready-made castle when its gateway is bricked up', () => {
  const f = FORTS.frost, row = (z: number, x0: number) => Array.from({ length: 30 }, (_, i) => ({ id: `stone-${z}-${i}`, kind: 'stone' as const, x: x0 + .92 * (i % 5), y: .25 + .5 * Math.floor(i / 5), z, yaw: 0 }));
  const s = new Simulation(RAPIER, { ...f.starter, units: [], pieces: [...f.starter.pieces, ...row(-1, -1.64), ...row(1.75, -2.04)] }, { ...f, objective: false, duration: 60, groups: [{ t: 0, type: 'zombie', count: 50 }] }, {});
  try {
    const over = () => s.units.raiders.some(u => !u.climb && u.hp > 0 && u.z < -.6 && s.units.feet(u) > 3.5);
    for (let i = 0; i < HZ * 45 && !over(); i++) s.step();
    assert.ok(over(), 'nobody got up on the wall walk');
  } finally { s.free(); }
});
