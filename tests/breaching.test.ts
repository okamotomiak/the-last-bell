// Stockade and masonry trials through the same physics and raider brains as a siege.
import test from 'node:test';
import assert from 'node:assert/strict';
import { D, man, Simulation, RAPIER, yard } from './people.lab.ts';
import { ANIM, HZ } from '../src/sim/tune.ts';
import { autoFasten, archPieces, type Group } from '../src/sim/model.ts';
import { burnSpan, blastWear, ramWear, boltWear, pullPlan, haul } from '../src/sim/timberBreach.ts';
import { wallStone, stoneSection, stoneImpact, bedScale, hitStone, resistance } from '../src/sim/stoneBreach.ts';
import { breachForce, chopTime } from '../src/sim/raiders.ts';
import { burst } from '../src/sim/irregulars.ts';

function stockade(cm: number, kind: 'rope' | 'iron' = 'iron') {
  const bp = D('timber', [], null), d = cm / 100;
  for (let i = -4; i <= 4; ++i) {
    const id = 'post-' + (5 + i);
    bp.pieces.push({ id, kind: 'post', x: i * Math.max(.64, d + .055), y: 1.2, z: -2.4, yaw: 0, cut: [d, 2.4, d] });
    bp.fastenings.push({ id: 'f-' + (5 + i), a: id, b: 'ground', kind });
  }
  return bp;
}
const raid = (type: Group['type']) => yard([{ type, count: 1, t: 0 }]);
const engine = (type: 'ram' | 'ballista') => yard([], { engines: [{ id: type + '-1', type, x: 0, z: 8, ...(type === 'ballista' && { aim: 'bell' as const }) }] });
function until(s: Simulation, tick: number) {
  while (!s.ended && s.tick < tick) s.step();
  return s.drains().flatMap(batch => batch.events);
}
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' ≠ ' + b);

test('a siege giant pulls a rope-bound 60 cm post free, then uses that same whole post as its club', () => {
  const s = new Simulation(RAPIER, stockade(60, 'rope'), raid('siegeGiant'));
  try {
    let hauling = false;
    while (s.tick < 1100 && !s.ended) {
      s.step();
      if (s.units.list.some(u => u.type === 'siegeGiant' && u.pose === ANIM.haul)) hauling = true;
    }
    const events = until(s, s.tick);
    const pull = events.find(e => e.type === 'chop' && e.haul);
    assert.ok(pull && hauling);
    const release = events.find(e => e.type === 'release' && e.id === pull.other);
    assert.equal(release?.rupture?.material, 'rope');
    assert.ok(events.some(e => e.tick >= release!.tick && e.uproots && e.club === 'takes' && e.observed.includes('out of the ground') && e.other === pull.other));
    assert.ok(!events.some(e => e.id === pull.other && e.type === 'split'));
  } finally { s.free(); }
});

test('pulling compares remaining work on every connection, never bypasses a pin or a chain', () => {
  const s = new Simulation(RAPIER, stockade(60, 'rope'), yard([]));
  try {
    const b = s.body('post-5')!, u = s.units.recruit('troll', 0, -1);
    const plan = (hits = 4) => pullPlan(s, u, b, hits, false);
    const first = plan()!;
    assert.equal(first.blows, 2);
    assert.equal(plan(2), null, 'on equal effort, strike the log');
    const pin = s.link('pin', null, b, [0, 0, -2.4], 'iron');
    assert.equal(plan(), null);
    s.release(pin, null, 0);
    const extra = s.link('back', null, b, [0, 0, -2.4], 'rope');
    assert.equal(plan(), null, 'a second rope takes away the saving');
    s.release(extra, null, 0);
    assert.equal(haul(s, u, b, first), false);
    assert.equal(plan()!.blows, 1);
    assert.equal(haul(s, u, b, plan()!), true);
    assert.ok(!s.links.includes(first.link) && b.shifted && !b.gone);
    assert.equal(b.wear, 0);
  } finally { s.free(); }
});

test('post thickness separates a bare giant, an armed giant and a troll without changing the axe', () => {
  const s = new Simulation(RAPIER, stockade(60), yard([]));
  try {
    const b = s.body('post-5')!, u = s.units.recruit('siegeGiant', 0, 2);
    const strikes = (p: typeof u) => Math.ceil(chopTime(b) / breachForce(p, b) - 1e-12);
    assert.equal(strikes(u), 5);
    assert.equal(pullPlan(s, u, b, 5, false), null);
    u.mem.armed = 'beam-1';
    assert.equal(strikes(u), 3);
    assert.equal(strikes(s.units.recruit('troll', 1, 4)), 4);
    assert.equal(strikes(s.units.recruit('axeman', 2, 6)), 15);
  } finally { s.free(); }
});

test('a ram breaks a thin post on impact and needs seven contacts on the thick one', () => {
  for (const [cm, expected] of [[30, 1], [60, 7]]) {
    const s = new Simulation(RAPIER, stockade(cm), engine('ram'));
    try {
      const b = s.body('post-5')!;
      close(ramWear(b), .34 * (40 / cm) ** 2);
      const events = until(s, 1680);
      const split = events.find(e => e.type === 'split' && e.id === b.id);
      assert.ok(split);
      assert.equal(events.filter(e => e.id === 'ram-1' && e.other === b.id && e.tick <= split.tick && e.type === 'chop').length, expected);
    } finally { s.free(); }
  }
});

test('ballista bolts lodge in a thick post without acting as props. Repeated hits split the post', () => {
  for (const cm of [30, 60]) {
    const s = new Simulation(RAPIER, stockade(cm), engine('ballista'));
    try {
      const b = s.body('post-5')!;
      assert.ok(boltWear(b, 18, 38, 1, 1) > boltWear(b, 18, 38, .4, 1));
      const events = until(s, 490);
      if (cm === 30) {
        assert.ok(events.some(e => e.type === 'split' && e.id === b.id));
        continue;
      }
      assert.ok(!b.gone && b.wear > .2 && b.wear < .4);
      const shaft = s.bodies.find(o => !o.gone && o.kind === 'bolt')!;
      assert.ok(shaft.rb.isKinematic());
      assert.equal(shaft.col.collisionGroups(), 0);
      events.push(...until(s, 1570));
      assert.equal(events.filter(e => e.type === 'chip' && e.id === b.id).length, 3);
      assert.ok(events.some(e => e.type === 'split' && e.id === b.id));
      assert.ok(shaft.gone);
    } finally { s.free(); }
  }
});

test('a keg can blow a thick post loose while the timber survives. Full flame time grows with diameter', () => {
  for (const cm of [30, 40, 60]) {
    const s = new Simulation(RAPIER, stockade(cm), yard([]));
    try {
      const b = s.body('post-5')!;
      close(burnSpan(b), 26 * cm / 40);
      close(blastWear(b), .85 * (40 / cm) ** 2);
      burst(s, [0, 1.2, -2.4 + cm / 200 + .1], 'powderGoblin-1');
      if (cm === 30) assert.ok(b.gone);
      else {
        assert.ok(!b.gone && b.wear > .25 && b.wear < 1, cm + " cm wear " + b.wear);
        assert.ok(!s.links.some(l => l.b === b));
      }
    } finally { s.free(); }
  }
});

test('an Infernal Golem closes the gap to a palisade, lights it and smashes through', () => {
  const s = new Simulation(RAPIER, stockade(60), raid('infernalGolem'));
  try {
    const events = until(s, 1090);
    const fire = events.find(e => e.type === 'ignite' && e.id.startsWith('post-'));
    assert.ok(fire);
    assert.ok(events.some(e => e.type === 'split' && e.id === fire.id && e.tick > fire.tick));
  } finally { s.free(); }
});

test('a sapper drops the ground connections inside the pit, leaving full logs to topple', () => {
  const s = new Simulation(RAPIER, stockade(60), raid('sapper'));
  try {
    const events = until(s, 2330);
    const feet = events.filter(e => e.type === 'release' && e.inferred?.includes('footing'));
    assert.equal(feet.length, 3);
    assert.ok(feet.every(e => e.other === 'ground' && !s.body(e.id)?.gone));
    assert.ok(!events.some(e => e.type === 'split' && e.id.startsWith('post-')));
    assert.ok(feet.some(e => s.pos(s.body(e.id)!)[1] < .8));
    assert.ok(s.links.some(l => l.id === 'f-1'));
  } finally { s.free(); }
});

test('stone section follows the actual cut. A single mortar bed is cheaper to remove than the block', () => {
  const bp = D('timber', [['stone', -2, 0], ['block', 0, 0], ['block', 2, 0]], null);
  bp.pieces[2].cut = [1.4, .5, .5];
  const s = new Simulation(RAPIER, bp, yard([]));
  try {
    const [a, b, cut] = bp.pieces.map(p => s.body(p.id)!);
    close(stoneSection(a), 1); close(stoneSection(b), 1.96); close(stoneSection(cut), 1);
    close(bedScale(b), 1.4);
    close(stoneImpact(a, s.T), s.T.splitStone);
    close(stoneImpact(b, s.T), s.T.splitBlock);
    close(stoneImpact(cut, s.T), s.T.splitStone);
    const weight = { ...a, dims: [.68, .69, .68] as typeof a.dims };
    close(stoneImpact(weight, s.T), stoneImpact({ ...b, dims: weight.dims }, s.T));
    assert.ok(stoneImpact(weight, s.T) > s.T.splitStone && stoneImpact(weight, s.T) < s.T.splitBlock);
    assert.equal(wallStone({ ...a, round: true }), false);
    assert.equal(wallStone({ ...a, parent: 'masonry-23' }), false);
    const foot = s.link('foot', null, b, [0, 0, 0], 'mortar');
    const hit = 1.65 / 6;
    assert.equal(resistance(s, b, hit).joint, foot);
    for (let i = 0; i < 3; i++) hitStone(s, b, hit, 'troll-1', 'Smashed', [0, .4, .35]);
    assert.ok(!s.links.includes(foot));
    assert.equal(b.wear, 0);
    assert.equal(resistance(s, b, hit).joint, undefined);
    hitStone(s, b, hit, 'troll-1', 'Smashed', [0, .4, .35]);
    close(b.wear, hit / 1.96);
  } finally { s.free(); }
});

test('a supported course resists blows, and a real arch loses mortar before it loses its stones', () => {
  const bp = D('timber', [], null);
  bp.pieces = archPieces(0, 0, -2.4, 0, 1);
  bp.fastenings = autoFasten(bp.pieces.map(p => p.id), bp.pieces, [], yard([]).terrain, 'mortar').map((l, i) => ({ ...l, id: 'f-' + (i + 1) }));
  const s = new Simulation(RAPIER, bp, engine('ram'));
  try {
    const b = s.body('wedge-3')!;
    close(stoneSection(b), .8);
    const plan = resistance(s, b, .14);
    assert.equal(plan.joint, undefined); assert.ok(plan.solid > .8);
    const events = until(s, HZ * 16);
    const seam = events.find(e => e.type === 'release' && e.observed.includes('Mortar'));
    assert.ok(seam && !events.some(e => e.type === 'fracture' && e.tick < seam.tick));
  } finally { s.free(); }
});

test('a chain on a large post is never a rope shortcut, even for a giant', () => {
  const bp = stockade(60, 'rope');
  const f = bp.fastenings[4];
  f.b = 'post-4';
  f.cable = { a: [0, .8, 0], b: [0, .8, 0], slack: .1, material: 'chain' };
  const s = new Simulation(RAPIER, bp, yard([]));
  try {
    const u = s.units.recruit('siegeGiant', 0, 1);
    assert.ok(s.links.some(l => l.id === f.id && l.cable?.material === 'chain'));
    assert.equal(pullPlan(s, u, s.body(f.a)!, 100, false), null);
  } finally { s.free(); }
});

test('a troll attacking the centre of a mortared wall takes five blows for stone and ten for great stone', () => {
  for (const kind of ['stone', 'block'] as const) {
    const bp = D('timber', [], null), great = kind === 'block', n = great ? 5 : 7, h = great ? .7 : .5;
    for (let i = 0; i < n * (great ? 3 : 4); i++) {
      const col = i % n - (n - 1) / 2, trim = great && Math.abs(col) === 2;
      bp.pieces.push({ kind, id: kind + '-' + (i + 1), x: col * (great ? 1.42 : .92) - (trim ? Math.sign(col) * .15 : 0),
        y: (Math.floor(i / n) + .5) * h, z: -2.4, yaw: 0, cut: trim ? [1.1, .7, .7] : undefined });
    }
    bp.fastenings = autoFasten(bp.pieces.map(p => p.id), bp.pieces, [], yard([]).terrain, 'mortar').map((l, i) => ({ ...l, id: 'f-' + (i + 1) }));
    const s = new Simulation(RAPIER, bp, raid('troll'));
    try {
      while (s.tick < 1470 && !s.ended) s.step();
      const batches = s.drains();
      const first = batches.flatMap(batch => batch.events).find(e => e.type === 'fracture');
      const target = great ? 'block-8' : 'stone-11';
      assert.equal(first?.id, target);
      const slot = batches.flatMap(batch => batch.bodies).find(b => b.id === target)!.slot;
      const blows = batches.flatMap(batch => batch.frames).flatMap(f => f.exchanges ?? []).filter(x => x.result === 'chop' && x.to === slot);
      assert.equal(blows.length, great ? 10 : 5);
    } finally { s.free(); }
  }
});

test('a troll can strip the rope under a posted archer, but cannot yank out an iron footing', () => {
  for (const kind of ['rope', 'iron'] as const) {
    const bp = D('timber', [], null);
    bp.pieces.push({ id: 'post-1', kind: 'post', x: 0, z: -1.5, y: 1.2, yaw: 0, cut: [.6, 2.4, .6] });
    bp.fastenings.push({ id: 'f-1', a: 'post-1', b: 'ground', kind });
    man(bp, 'archer', 0, -1.5, 2.4);
    const s = new Simulation(RAPIER, bp, { ...raid('troll'), posts: true });
    try {
      const post = s.body('post-1')!, events = until(s, 950);
      assert.equal(events.some(e => e.type === 'chop' && e.haul && e.other === post.id), kind === 'rope');
      assert.equal(events.some(e => e.type === 'release' && e.id === post.id), kind === 'rope');
      assert.equal(s.pos(post)[1] < .8, kind === 'rope');
      assert.ok(!post.gone);
    } finally { s.free(); }
  }
});
