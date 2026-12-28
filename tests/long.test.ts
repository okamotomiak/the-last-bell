import { ghosts } from '../src/game/editing.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../src/sim/sim.ts';
import { fittings, type Fitting } from '../src/sim/fittings.ts';
import { SPEC, type Kind, type Piece, type Unit, type UnitKind } from '../src/sim/model.ts';
import { HZ } from '../src/sim/tune.ts';
import { KIT } from '../src/sim/engine-throw.ts';
import { HOUSE_UPGRADE, BASE, GOODS, IDEAS, LONG, PRICE, SITE, longScenario, newVillage, readLong, waveOf } from '../src/sim/village.ts';

await RAPIER.init();
const fresh = (level: 'easy' | 'normal' | 'hard' = 'normal', seed = 5) => { const n = newVillage(level, seed); return new Simulation(RAPIER, n.blueprint, longScenario(n.village)); };
const run = (s: Simulation, secs: number) => { for (let i = 0; i < secs * HZ; i++) s.step(); };
const piece = (id: string, x: number, z: number): Piece => { const kind = id.split('-')[0] as Kind; return { id, kind, x, y: SPEC[kind].size[1] / 2, z, yaw: 0 }; };
const put = (s: Simulation, pieces: Piece[]) => s.command({ type: 'build', pieces, units: [], fastenings: [] });
const said = (s: Simulation) => s.drains().flatMap(o => o.events).filter(e => e.type === 'refused').map(e => e.observed);

test('income needs people at work', () => {
  const s = fresh(), a = s.realm!.s.stock.wood; run(s, 40); const b = s.realm!.s.stock.wood; assert.ok(b > a + 20, `${a} to ${b}`);
  s.command({ type: 'hands', id: 'lumber-1', want: 0 }); run(s, 9); const c = s.realm!.s.stock.wood; run(s, 10); assert.ok(Math.abs(s.realm!.s.stock.wood - c) < 0.5); s.free();
});
test('what cannot be paid or is not worked out is refused and costs nothing', () => {
  const s = fresh(); run(s, 1); s.drains(); const had = { ...s.realm!.s.stock };
  put(s, [piece('stone-1', 0, 3)]); assert.match(said(s)[0], /Stonecutting/); s.realm!.s.stock.wood = 3; put(s, [piece('post-1', 0, 3)]); assert.match(said(s)[0], /Not enough wood/);
  assert.equal(s.realm!.s.stock.stone, had.stone); assert.ok(!s.body('stone-1') && !s.body('post-1')); s.free();
});
test('a building goes up, gets people and pays in', () => {
  const s = fresh(); run(s, 1); const w = s.realm!.s.stock.wood; put(s, [piece('farm-1', -8, -3)]); assert.ok(Math.abs(w - PRICE.farm.wood! - s.realm!.s.stock.wood) < 0.01); assert.equal(s.realm!.s.sites['farm-1'].done, 0);
  run(s, SITE.farm.build + 14); assert.equal(s.realm!.s.sites['farm-1'].done, 1); assert.ok(s.realm!.report(true)!.ledger.income.food > 0.3); s.free();
});
test('a soldier is a villager who took up arms, and can go back', () => {
  const s = fresh(); s.realm!.s.grow = 999; run(s, 1); const n = s.realm!.people, v = s.realm!.villagers.length; put(s, [piece('barracks-1', -8, -3)]); s.command({ type: 'train', id: 'barracks-1', kind: 'archer' }); run(s, 28); assert.ok(s.units.find('archer-1')); assert.equal(s.realm!.people, n); assert.equal(s.realm!.villagers.length, v - 1);
  s.command({ type: 'sell', id: 'archer-1' }); s.step(); assert.equal(s.realm!.villagers.length, v); assert.equal(s.realm!.people, n); s.free();
});
test('new people come while there is room and food, and no further', () => { const s = fresh(); s.realm!.s.stock.food = 200; run(s, 60); assert.equal(s.realm!.people, BASE.room + BASE.house); s.free(); });
test('taking something down pays all of it at first and half of it later', () => {
  const s = fresh(); run(s, 1); s.realm!.s.sites['lumber-1'].want = 0; run(s, 2); const w = s.realm!.s.stock.wood; put(s, [piece('post-1', 0, 3)]);
  assert.ok(s.realm!.report(true)!.ledger.fullRefunds?.includes('post-1'));
  s.command({ type: 'sell', id: 'post-1' }); assert.ok(Math.abs(s.realm!.s.stock.wood - w) < 0.01); put(s, [piece('post-2', 0, 3)]); run(s, 11);
  assert.ok(!s.realm!.report(true)!.ledger.fullRefunds?.includes('post-2'));
  s.command({ type: 'sell', id: 'post-2' }); assert.ok(Math.abs(s.realm!.s.stock.wood - (w - PRICE.post.wood! / 2)) < 0.2, `${w} ${s.realm!.s.stock.wood}`); s.free();
});
test('an idea needs a workshop and people, then opens what it promises', () => {
  const s = fresh(); run(s, 1); s.drains(); s.realm!.s.stock = { wood: 240, stone: 200, food: 100 }; s.command({ type: 'study', id: 'masonry' }); assert.match(said(s)[0], /workshop/); put(s, [piece('study-1', -8, -3)]); run(s, 26); s.command({ type: 'study', id: 'mortar' }); assert.match(said(s)[0], /first/); s.command({ type: 'study', id: 'masonry' }); run(s, 60);
  assert.deepEqual(s.realm!.s.known, ['masonry']); put(s, [piece('stone-1', 0, 3)]); assert.ok(s.body('stone-1')); s.free();
});
test('a burning building stops paying and is gone in the end', () => {
  const s = fresh(); run(s, 1); for (const u of s.units.home) if (u.type === 'villager') s.realm!.s.sites['lumber-1'].want = 0; const b = s.body('lumber-1')!; b.fire = 1; s.later(() => s.realm!.fall(b, 'Burnt', 'fire')); run(s, 2); assert.ok(!s.realm!.s.sites['lumber-1']); assert.ok(s.realm!.report(true)!.ledger.income.wood === 0); s.free();
});
test('villagers hide while raiders are in and come out after', () => {
  const s = fresh(); run(s, 3); const u = s.units.recruit('footman', 4, -3); run(s, 6); assert.ok(s.realm!.hiding); assert.ok(s.realm!.villagers.some(v => v.mem.hidden || v.state === 'hide')); s.units.hurt(u, 99, 'guard-1', 'Struck', 'blow'); run(s, 9); assert.ok(!s.realm!.hiding); assert.ok(s.realm!.villagers.every(v => !v.mem.hidden)); s.free();
});
test('a villager who dies in hiding stays dead when the building is damaged, falls or is sold', () => {
  for (const wait of [1, 400]) for (const end of ['damaged', 'falls', 'sold']) { // still lying there, and long since taken away
    const s = fresh(); run(s, 3); s.units.recruit('footman', 4, -3); let i = 0; while (!s.realm!.villagers.some(v => v.mem.hidden) && i++ < 15 * HZ) s.step();
    const u = s.realm!.villagers.find(v => v.mem.hidden)!, b = s.body(u.mem.hidden as string)!, why = `${end} after ${wait}`; s.units.hurt(u, 99, 'catapult-1', 'Cut by stone chips', 'blow'); for (let k = 0; k < wait; k++) s.step(); assert.equal(u.b.gone, wait > 300, why);
    if (end === 'sold') s.command({ type: 'sell', id: b.id }); else s.damage(b, end === 'falls' ? 1 : 0.7, 'footman-1', 'Chopped'); run(s, 0.5);
    assert.equal(u.state, 'down', why); assert.ok(!u.mem.hidden, why); assert.equal(b.gone, end !== 'damaged', why); s.free();
  }
});
test('saving and carrying on keeps the village, and names are never used twice', () => {
  const s = fresh(); run(s, 2); put(s, [piece('farm-1', -8, -3), piece('post-1', 0, 3)]); run(s, 20); const r = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } }))), t = new Simulation(RAPIER, r.blueprint, longScenario(r.village)); run(t, 1);
  assert.ok(t.body('farm-1') && t.body('post-1') && t.units.find('guard-1')); for (const g of GOODS) assert.ok(Math.abs(t.realm!.s.stock[g] - s.realm!.s.stock[g]) < 3, g); assert.equal(t.realm!.people, s.realm!.people); assert.ok(Math.abs(t.realm!.s.next - s.realm!.s.next) < 1.5);
  const names = [...t.units.list].map(u => u.id); t.realm!.s.stock.food = 200; run(t, 30); const all = t.units.list.map(u => u.id); assert.equal(new Set(all).size, all.length); assert.ok(all.length >= names.length); s.free(); t.free();
});
const again = (s: Simulation) => { const r = readLong(JSON.parse(JSON.stringify({ village: s.realm!.save(), blueprint: { ...s.bp, ...s.survey() } }))); return new Simulation(RAPIER, r.blueprint, longScenario(r.village)); };
test('carrying on changes nothing: coats, the bell, engine crews', () => {
  let s = fresh(); s.realm!.s.known.push('armour'); run(s, 1); s.units.find('guard-1')!.hp = 4; const full = s.units.find('guard-1')!.maxHp + 1;
  for (let i = 0; i < 3; i++) { const t = again(s); s.free(); s = t; run(s, 1); const g = s.units.find('guard-1')!; assert.equal(g.maxHp, full); assert.ok(g.hp < 4.3, `${g.hp}`); }
  const u = s.units.recruit('footman', 4, 6); u.cap = 6; const cat = s.engines.bring('catapult', 8, 14, false, 0); run(s, 0.02); u.cap = 6; assert.equal(cat.crew.length, 0);
  const n = s.units.raiders.length, t = again(s); s.free(); assert.ok(t.units.raiders.some(x => x.cap === 6)); run(t, 1); assert.equal(t.units.raiders.length, n); t.free();
});
test('a wrecked enemy engine pays nothing, also after carrying on', () => {
  let s = fresh(); run(s, 1); s.command({ type: 'hands', id: 'lumber-1', want: 0 }); const e = s.engines.bring('catapult', 8, 14, false, 0); run(s, 1); s.engines.wreck(e, null, 'Test'); run(s, 3);
  for (const _ of [0, 1]) { const log = s.bodies.find(b => !b.gone && b.id.startsWith('wreck-') && b.type === 'post')!, was = s.realm!.s.stock.wood; assert.ok(log); s.command({ type: 'sell', id: log.id }); assert.ok(log.gone); assert.equal(s.realm!.s.stock.wood, was); const t = again(s); s.free(); s = t; run(s, 1); s.command({ type: 'hands', id: 'lumber-1', want: 0 }); }
  s.free();
});
test('dropping an idea gives back the rest even when the stores are full', () => {
  const s = fresh(); run(s, 1); const R = s.realm!, i = IDEAS.find(x => x.price.wood)!; R.s.study = { id: i.id, left: i.secs }; R.s.stock.wood = R.cap; s.command({ type: 'study', id: null }); assert.equal(R.s.stock.wood, R.cap + i.price.wood!); run(s, 2); assert.ok(R.s.stock.wood >= R.cap + i.price.wood! - 0.01); s.free();
});
test('a save that is not one is refused, and a broken piece only costs itself', () => {
  assert.throws(() => readLong(null)); assert.throws(() => readLong({ village: {}, blueprint: {} })); const n = newVillage('easy', 3), bad = { ...n, blueprint: { ...n.blueprint, pieces: [...n.blueprint.pieces, { id: 'x-1', kind: 'nothing', x: 0, y: 0, z: 0, yaw: 0 }, piece('post-9', 400, 0)] } }; assert.equal(readLong(bad).blueprint.pieces.length, n.blueprint.pieces.length);
});
test('a fresh recording starts whole in the middle of a siege', () => {
  const s = fresh(); run(s, 2); put(s, [piece('post-1', 0, 3)]); run(s, 1); s.drains(); s.restart(); const outs = s.drains(), o = outs.at(-1)!; assert.equal(outs.length, 2); assert.ok(o.fresh!.pieces.some(p => p.id === 'post-1')); assert.deepEqual(o.bodies.map(b => b.slot), o.bodies.map((_, i) => i)); assert.equal(o.frames[0].n, o.bodies.length); assert.equal(o.frames[0].tick, s.tick); run(s, 5); assert.ok(s.body('post-1')); s.free();
});
test('the same seed and orders give the same siege', () => {
  const go = () => { const s = fresh('normal', 9); run(s, 1); put(s, [piece('farm-1', -8, -3), piece('barracks-1', 8, -3)]); s.command({ type: 'train', id: 'barracks-1', kind: 'archer' }); run(s, 115); const x = JSON.stringify([s.realm!.save(), s.survey().units]); s.free(); return x; }; assert.equal(go(), go());
});
test('waves grow, and every idea can be reached and opens something real', () => {
  const size = (n: number) => { const w = waveOf(4, n, 'normal'); return Object.values(w.people).reduce((a, b) => a + b!, 0) + w.engines.length * 4; }; assert.ok(size(1) <= 3 && size(6) > size(1) && size(16) > size(6));
  const known = new Set<string>(); for (let i = 0; i < IDEAS.length; i++) for (const x of IDEAS) if (x.needs.every(n => known.has(n))) known.add(x.id); assert.equal(known.size, IDEAS.length);
  for (const x of IDEAS) for (const g of x.gives ?? []) {
    const part = g in fittings ? fittings[g as Fitting].kind : g;
    assert.ok(LONG.allowed.includes(part as Kind) || LONG.units!.includes(part as UnitKind), g);
  }
});
test('rebuild puts back what the last wave broke and clears what fell', () => {
  const s = fresh(); run(s, 1); s.realm!.s.sites['lumber-1'].want = 0; s.realm!.s.stock.wood = 200;
  put(s, [piece('post-1', -0.8, 3), piece('post-2', 0, 3), piece('post-3', 0.8, 3)]); run(s, 1);
  (s.realm as unknown as { wave(): void }).wave(); // the castle is noted as the wave comes
  s.discard(s.body('post-2')!); run(s, 1); assert.equal(s.realm!.report(true)!.ledger.broke, 1);
  const w = s.realm!.s.stock.wood; s.command({ type: 'rebuild' });
  assert.ok(s.body('post-2') && !s.body('post-2')!.gone, 'it is back'); assert.ok(s.realm!.s.stock.wood < w); assert.equal(s.realm!.report(true)!.ledger.broke, 0);
  s.command({ type: 'sell', id: 'post-3' }); s.step(); assert.equal(s.realm!.report(true)!.ledger.broke, 0, 'taken down on purpose is not broken'); s.free();
});

test('house stacking fails in the preview and the simulation without losing wood or existing saves', () => {
  const saved = newVillage('normal', 5), at = { x: -5, z: -8, yaw: 0, roll: 0 };
  const brush = { tool: 'house', yaw: 0, roll: null, lift: 0, fastenWith: 'rope' } as const;
  const [ghost] = ghosts(brush, at, at, saved.blueprint, longScenario(saved.village));
  assert.match(ghost.error ?? '', /ground/);
  const s = fresh(), stock = s.realm!.s.stock.wood;
  const lifted = { ...piece('house-2', -5, -8), y: SPEC.house.size[1] * 1.5 };
  put(s, [lifted]);
  assert.ok(!s.body('house-2'));
  assert.equal(s.realm!.s.stock.wood, stock);
  put(s, [piece('house-2', -8, -3)]);
  assert.ok(s.body('house-2'));
  s.command({ type: 'expand', id: 'house-2' });
  assert.equal(s.realm!.s.stock.wood, stock - PRICE.house.wood!);
  assert.ok(!s.realm!.s.sites['house-2'].expanded);
  s.free();
  saved.blueprint.pieces.push(lifted);
  assert.ok(readLong(saved).blueprint.pieces.some(p => p.id === lifted.id));
});

test('one expansion per house, paid once, survives a save and stacks with Lofts', () => {
  const s = fresh(), realm = s.realm!, cost = HOUSE_UPGRADE.price.wood!;
  const order = { type: 'expand', id: 'house-1' } as const;
  realm.s.stock.wood = cost - 1;
  s.command(order);
  assert.equal(realm.room, BASE.room + BASE.house);
  realm.s.stock.wood = cost * 2;
  s.command({ ...order, id: 'farm-1' });
  s.command({ ...order, id: 'lumber-1' });
  s.command(order);
  s.command(order);
  assert.equal(realm.s.stock.wood, cost);
  assert.equal(realm.room, BASE.room + BASE.house + HOUSE_UPGRADE.places);
  realm.s.known.push('lofts');
  const next = again(s);
  assert.equal(next.realm!.room, BASE.room + BASE.house + HOUSE_UPGRADE.places + 1);
  const before = next.realm!.s.stock.wood;
  next.command(order);
  assert.equal(next.realm!.s.stock.wood, before);
  const b = next.body(order.id)!;
  assert.equal(b.busy, 1);
  next.damage(b, .58, 'storm', 'Damage');
  assert.equal(next.realm!.room, BASE.room);
  next.command({type: 'sell', id: order.id});
  assert.ok(!next.realm!.s.sites[order.id]);
  next.free();
  s.free();
});
test('standing through a wave counts as service without granting XP', () => {
  const s = fresh('easy'); run(s, 1); s.drains(); const wave = () => { s.realm!.s.next = 0; run(s, 0.1); }, ranks = () => s.drains().flatMap(o => o.events).filter(e => e.type === 'rank' && e.id === 'guard-1');
  wave(); wave(); assert.equal(ranks().length, 0); wave(); assert.equal(ranks().length,0); assert.equal(s.units.find('guard-1')!.career!.xp,0); assert.equal(s.survey().units.find(u => u.id === 'guard-1')!.held, 2);
  const t = again(s); s.free(); assert.equal(t.units.find('guard-1')!.mem.held, 2); assert.ok(t.units.home.every(u => u.type !== 'villager' || !u.mem.held)); t.free();
});

test('Long Siege brings the raid and its machines in beyond the expanded trap field', () => {
  const seen = new Set<string>();
  for (const wave of [20, 22]) {
    const { village, blueprint } = newVillage('normal', 5);
    village.wave = wave - 1;
    village.next = .1;
    const s = new Simulation(RAPIER, blueprint, longScenario(village));
    try {
      run(s, .5);
      assert.equal(s.realm!.s.wave, wave);
      assert.ok(s.units.raiders.some(u => !u.engine && u.z >= LONG.entry.z0));
      for (const e of s.engines.list) {
        // The crew hauls it 15 m down the road before taking up position.
        const z = e.haul!;
        assert.ok(s.pos(e.b)[2] > z);
        seen.add(e.type);
        assert.ok(z - e.b.dims[2] / 2 > LONG.build.z1);
        if (e.type === 'trebuchet') assert.ok(z > LONG.entry.z1);
        if (e.type === 'catapult') assert.ok(Math.hypot(s.pos(e.b)[0], z - LONG.bell[2]) <= KIT.catapult!.max);
      }
    } finally { s.free(); }
  }
  assert.deepEqual(seen, new Set(['ram','tower','ballista','volley','catapult','trebuchet']));
});
