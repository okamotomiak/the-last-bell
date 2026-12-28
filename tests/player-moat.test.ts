// Moats the player digs: where they go, what they cost, and how raiders get over them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { D, RAPIER, Simulation, row, run, stones, yard } from './people.lab.ts';
import { ghosts, nudged, spotFor } from '../src/game/editing.ts';
import { SPEC, cost, placementError, trapCapacity, unitError, waterOf, type Blueprint, type Group, type Piece, type RaiderType, type Scenario } from '../src/sim/model.ts';
import { applyResult, newSurvival, parseSurvival, repair, repairCost, survivalScenario } from '../src/sim/survival.ts';
import { BASE, PRICE, longScenario, newVillage } from '../src/sim/village.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { newRecording, waterAt } from '../src/game/recording.ts';

const FULL = trapCapacity('moat'), build = { x0: -3.4, x1: 3.4, z0: -4.3, z1: 5 };
const section = (n: number, x: number, z: number, wear?: number): Piece => ({ id: `moat-${n}`, kind: 'moat', x, y: SPEC.moat.size[1] / 2, z, yaw: 0, ...(wear && { wear }) });
/** Across the whole mouth, one row for each z. */
const across = (zs = [-1], wear?: number) => zs.flatMap((z, j) => [-4, -2, 0, 2, 4].map((x, i) => section(j * 5 + i + 1, x, z, wear)));
const come = (...list: [RaiderType, number][]): Group[] => list.map(([type, count]) => ({ t: 0, count, type }));
const field = (groups: Group[], o: Partial<Scenario> = {}) => yard(groups, { duration: 90, build, ...o });
const design = (pieces: Piece[], more: Parameters<typeof D>[1] = []): Blueprint => { const bp = D('timber', more); bp.pieces.push(...pieces); return bp; };
const filled = (r: ReturnType<typeof run>) => r.events.filter(e => e.type === 'breach' && e.id.startsWith('moat-')).length;
const wet = (r: ReturnType<typeof run>, who = /./) => r.events.filter(e => e.type === 'splash' && who.test(e.id)).length;

test('a drag digs a block of sections that join up, and each one is paid for', () => {
  const s = yard([], { build: { x0: -10, x1: 10, z0: -4.3, z1: 5 }, terrain: [] }), bp = design([]), brush = { tool: 'moat' as const, yaw: 45, roll: null, lift: 0, fastenWith: 'rope' as const }, aim = (x: number, z: number) => ({ x, y: 0, z, n: [0, 1, 0] as [number, number, number], id: null });
  const from = spotFor(brush, aim(-4.2, 0.1), bp, s), made = ghosts(brush, from, spotFor(brush, aim(4.1, 2.2), bp, s), bp, s), pieces = made.map(g => g.piece!);
  assert.deepEqual(made.filter(g => g.error).map(g => g.error), []); assert.equal(pieces.length, 10); assert.equal(cost({ ...bp, pieces }), 10 * SPEC.moat.cost);
  const water = waterOf(s, pieces); for (const x of [-4.9, -3, -1, 1, 3, 4.9]) for (const z of [-0.8, 1, 2.8]) assert.ok(water.some(m => x >= m.x0 && x <= m.x1 && z >= m.z0 && z <= m.z1), `dry at ${x}, ${z}`);
  // the next one lines up with them, and an arrow key moves it by a whole section
  const next = spotFor(brush, aim(6.3, 0.4), { ...bp, pieces }, s); assert.ok(Math.abs((next.x - pieces[0].x) % 2) < 1e-6 && Math.abs((next.z - pieces[0].z) % 2) < 1e-6);
  assert.equal(nudged('moat-1', -0.25, 0, { ...bp, pieces }, s)!.piece!.x, pieces[0].x - 2);
});
test('it needs level ground in the build area, runs up to the rock, and keeps other things out', () => {
  const s = field([]), ok = (p: Piece, all: Piece[] = []) => placementError(p, all, s);
  assert.equal(ok(section(1, 0, 0)), null); assert.equal(ok(section(1, 4, -1)), null, 'under the rock at the side'); assert.match(ok(section(1, 7, 0))!, /build area/); assert.match(ok(section(1, 0, 9))!, /build area/);
  assert.match(ok(section(2, 1, 0), [section(1, 0, 0)])!, /water here/); assert.match(ok({ id: 'post-1', kind: 'post', x: 0, y: 1.2, z: 0, yaw: 0 }, [section(1, 0, 0)])!, /moat/);
  assert.match(ok(section(1, 0, 0), [{ id: 'post-1', kind: 'post', x: 0, y: 1.2, z: 0, yaw: 0 }])!, /Overlaps/); assert.equal(ok({ id: 'bridge-1', kind: 'bridge', x: 0, y: 0.1, z: 0, yaw: 0 }, [section(1, 0, 0)]), null);
  assert.match(unitError({ id: 'mason-1', kind: 'mason', x: 0, y: 0, z: 0, yaw: 0 }, [section(1, 0, 0)], [], s)!, /moat/);
});
test('it ends at the cliff, and a plan that was saved with more keeps it', () => {
  const s = SCENARIOS.sandbox, y = s.yard, z = s.build.z0 + 4, mid = (s.build.x0 + s.build.x1) / 2, xs = Array.from({ length: 15 }, (_, i) => mid + (i - 7) * 2), fits = xs.filter(x => !placementError(section(1, x, z), [], s));
  assert.ok(fits[0] - 1 <= y.x0 + 0.35 && fits.at(-1)! + 1 >= y.x1 - 0.35, 'no gap at the sides'); assert.ok(xs.length > fits.length);
  const far = section(1, y.x1 + 1.5, z); assert.match(placementError(far, [], s)!, /foot of the cliff/); assert.equal(placementError(far, [], s, [], 'load'), null);
});
test('those who carry no brushwood stay on the far side, and nobody walks in', () => {
  const r = run(design(across()), field(come(['bowman', 3], ['shield', 2]), { duration: 25 })); assert.equal(r.result!.won, true); assert.equal(wet(r), 0); assert.equal(filled(r), 0);
});
test('footmen fill one section with bundles and come over it', () => {
  const s = field(come(['footman', 6])), r = run(design(across()), s), dry = run(design([]), s); assert.equal(r.result!.won, false); assert.equal(filled(r), 1); assert.ok(wet(r) <= 1);
  assert.ok(r.result!.tick > dry.result!.tick + 8 * 60, `held up for ${(r.result!.tick - dry.result!.tick) / 60} s`);
  const left = r.sim.survey(); assert.equal(left.pieces.filter(p => p.kind === 'moat').length, 5); assert.equal(left.pieces.filter(p => p.kind === 'moat' && p.wear === 0.5).length, 1); assert.ok(!left.rubble.some(x => /fascine/.test(x.id)));
});
test('a troll brings twice the brushwood and a siege giant four times as much, with the load counted in flight', () => {
  const crossing = (type: RaiderType, load: number) => {
    let first = 0, trips = 0, previous = FULL / 2;
    const row = across(); row[2].wear = 0.25;
    const r = run(design(row), field(come([type, 1])), {}, sim => {
      const room = sim.moats.room('moat-3');
      if (room === previous) return;
      assert.equal(previous - room, load);
      assert.equal(sim.moats.bed('moat-3')!.aux, 1 - previous / FULL, 'the load has left the hands but has not sunk yet');
      first ||= sim.tick; trips++; previous = room;
    }, 42);
    const breach = r.events.find(e => e.type === 'breach' && e.id === 'moat-3');
    assert.ok(breach && breach.tick > first, type);
    assert.equal(trips, FULL / 2 / load); assert.equal(filled(r), 1);
    r.sim.free(); return breach.tick;
  };
  const foot = crossing('footman', 1), troll = crossing('troll', 2), giant = crossing('siegeGiant', 4);
  assert.ok(giant < troll && troll < foot, [giant, troll, foot].join(', '));
});
test('a queue widens the crossing from its own bank while the front ranks go through', () => {
  const row = across(); row[2].wear = 0.5;
  let helpers = 0, through = false;
  const r = run(design(row), field(come(['footman', 60])), { tune: { capture: 999 } }, sim => {
    const crew = sim.units.raiders.filter(u => u.mem.job === 'fill');
    if (!crew.length || helpers) return;
    helpers = crew.length;
    assert.ok(crew.every(u => u.z > 0));
    through = sim.units.raiders.some(u => u.z < -2);
  }, 28);
  assert.ok(helpers && through);
  assert.equal(filled(r), 1);
  assert.ok(r.events.some(e => e.type === 'breach' && /^moat-[24]$/.test(e.id)));
  r.sim.free();
});
test('what is filled stays a way across in the next siege', () => {
  const s = field(come(['footman', 4])), r = run(design(across([-1], 0.5)), s); assert.equal(filled(r), 0); assert.ok(!r.events.some(e => e.observed.includes('widening'))); assert.equal(r.result!.won, false); assert.ok(r.result!.tick < run(design(across()), s).result!.tick);
});
test('moat ladders leave room for the full rails and never carry raiders through a palisade', () => {
  for (const wall of [-2.21, -2.95]) {
    const bp = D('timber', row('post', 17, -3.2, .4, wall), 'iron');
    bp.pieces.push(...across());
    const s = field(come(['ladder', 2], ['shield', 2]), { duration: 24 });
    let bridge = false;
    const result = run(bp, s, {}, sim => {
      const l = sim.units.ladders.list[0];
      if (l?.state === 'up' && l.link?.crossing) {
        bridge = true;
        assert.ok(sim.pos(l.b)[2] - l.b.dims[1] / 2 > wall + .2, 'the far tip stops short of the posts');
      }
      for (const u of sim.units.raiders) assert.ok(u.z > wall + .2, u.id + ' passed through the palisade');
    });
    assert.equal(bridge, wall === -2.95);
    assert.equal(result.events.some(e => e.type === 'climb' && e.crossing), bridge);
    assert.equal(result.sim.survey().pieces.filter(p => p.kind === 'post').length, 17);
  }
});

test('a new obstacle at the landing closes a moat crossing already in use', () => {
  const sim = new Simulation(RAPIER, design(across()), field(come(['ladder', 2]), { duration: 40 }));
  try {
    while (!sim.ended && !sim.units.raiders.some(u => u.climb?.link.crossing)) sim.step();
    const rider = sim.units.raiders.find(u => u.climb?.link.crossing);
    assert.ok(rider?.climb);
    const link = rider.climb.link, [x, , z] = link.via[3];
    sim.raise({ id: 'post-1', kind: 'post', x, y: SPEC.post.size[1] / 2, z, yaw: 0 });
    for (let i = 0; i < 16; i++) sim.step();
    assert.ok(!sim.nav.links.some(l => l.id === link.id));
    assert.ok(!rider.climb);
    assert.ok(rider.z > z + .2);
  } finally { sim.free(); }
});

test('a ladder reaches over one row but not over two', () => {
  const s = field(come(['ladder', 2]), { duration: 40 }), one = run(design(across()), s), two = run(design(across([-1, -3])), s), over = (r: typeof one) => r.events.some(e => e.type === 'climb' && e.crossing);
  assert.ok(over(one)); assert.ok(!over(two));
});
test('a ram waits at the bank until there is a way for it', () => {
  const s = field(come(['footman', 6]), { duration: 110, engines: [{ id: 'ram-1', type: 'ram', x: 0, z: 9 }] }); let near = 99, open = 0;
  const r = run(design(across([1]), stones(3)), s, {}, sim => { const e = sim.body('ram-1'); if (e && !e.gone) { const z = sim.pos(e)[2]; near = Math.min(near, z); if (!open && sim.moats.wet().length < 5) open = z; } });
  assert.ok(filled(r) >= 1); assert.ok(open > 2.5, `stood at ${open}`); assert.ok(near < 1.5, `got to ${near}`); assert.ok(!r.sim.body('ram-1')!.gone);
});
/** A Dornak at a moat so many rows wide, watched every tick. */
const wades = (rows: number, o: Partial<Scenario>, each: (sim: Simulation, beast: Simulation['units']['list'][number]) => void) => {
  const s = field(come(['dornak', 1]), o), sim = new Simulation(RAPIER, design(across([-1, -3, 1].slice(0, rows))), s), log: string[] = [];
  try { while (!sim.ended && sim.tick < s.duration * 60) { sim.step(); for (const e of sim.drain().events) if (e.type === 'splash') log.push(e.id); const u = sim.units.list.find(u => u.type === 'dornak'); if (u && !u.b.gone) each(sim, u); } } finally { sim.free(); }
  return log;
};
const riding = (sim: Simulation, id: string) => sim.units.list.filter(u => u.mem.ride === id);
for (const rows of [1, 3]) test(`a Dornak wades across ${rows} row${rows > 1 ? 's' : ''} with its riders dry and lets them down beyond`, () => {
  let deep = 0, dry = Infinity, tipped = 0, knelt: number | undefined, wet = false;
  const log = wades(rows, { duration: 60 }, (sim, u) => {
    const feet = sim.units.feet(u); deep = Math.min(deep, feet); tipped = Math.max(tipped, Math.abs(Number(u.mem.tilt ?? 0)));
    if (knelt === undefined && u.mem.wade) for (const r of riding(sim, u.id)) dry = Math.min(dry, sim.units.feet(r));
    if (u.deed?.kind === 'kneel' && knelt === undefined) { knelt = u.z; wet = feet < -0.15; assert.equal(riding(sim, u.id).length, 3); }
  });
  assert.ok(deep < -0.4 && deep > -1.7, `${deep}`); assert.ok(dry > 0.5, `${dry}`); assert.ok(tipped > 0.1);
  assert.ok(knelt !== undefined && knelt < (rows > 1 ? -3 : -1) && !wet, `knelt at ${knelt}`); assert.ok(log.length && log.every(id => id.startsWith('dornak')), log.join());
});
test('a Dornak killed in the water stays on the bottom, and nobody rides on', () => {
  let at = 0, last = Infinity, aboard = 3;
  wades(3, { duration: 50 }, (sim, u) => { if (!at && sim.units.feet(u) < -1.2) { at = sim.tick; sim.units.hurt(u, 9999, 'x', 'test', 'blow'); } if (at && sim.tick > at + 240) { last = sim.units.feet(u); aboard = riding(sim, u.id).length; } });
  assert.ok(at); assert.ok(last === Infinity || last > -3 && last < 0, `${last}`); assert.ok(aboard === 0 || last === Infinity);
});
test('zombies walk in until the rest can walk over them', () => {
  const r = run(design(across()), field(come(['zombie', 16]))); assert.ok(wet(r) >= 6, `${wet(r)} went in`); assert.ok(wet(r) < 16); assert.equal(r.result!.won, false);
  const many = run(design(across([-1, -3])), field(come(['zombie', 60]))); assert.ok(filled(many) >= 1);
});
test('a lowered drawbridge crosses a moat somebody dug', () => {
  const s = field(come(['footman', 3]), { duration: 20 }), bp = design([...across(), { id: 'bridge-1', kind: 'bridge', x: 0, y: 0.1, z: -1, yaw: 0 }]);
  const r = run(bp, s, { script: [{ tick: 120, cmd: { type: 'gate', id: null, open: true } }] }); assert.equal(r.result!.won, false); assert.equal(filled(r), 0);
});
test('Survival: digging a filled section out again costs up to half of a new one', () => {
  const s = newSurvival('normal', 17), sc = survivalScenario(s); s.blueprint = { ...s.blueprint, pieces: [section(1, 0, 3)] }; const sim = new Simulation(RAPIER, s.blueprint, { ...sc, groups: [], engines: [], repel: false });
  sim.moats.fill('moat-1', FULL, 'footman-1'); sim.step(); const next = parseSurvival(JSON.parse(JSON.stringify(applyResult(s, { won: true, reason: '', tick: sim.tick, events: sim.drain().events, survey: sim.survey() }))))!; sim.free();
  const fee = repairCost(next, 'moat-1'); assert.ok(fee > 0 && fee <= SPEC.moat.cost / 2, `${fee}`); const dug = repair(next, 'moat-1'); assert.ok(!dug.blueprint.pieces.find(p => p.id === 'moat-1')!.wear); assert.equal(repairCost(dug, 'moat-1'), 0);
});
test('The Long Siege: water is there as soon as it is dug, and gone when it is given up', () => {
  const n = newVillage('normal', 5), sc = longScenario(n.village), s = new Simulation(RAPIER, n.blueprint, sc); s.realm!.s.known.push(...['pits', 'moats']); s.realm!.s.stock = { wood: 90, stone: 0, food: 90 }; for (let i = 0; i < 30; i++) s.step(); s.drain();
  const had = s.realm!.s.stock.wood, deep = () => s.nav.height[s.nav.cell(0, 3)] < -1, low = () => s.floor(0, 3); assert.ok(!deep()); assert.ok(low() > -0.1);
  s.command({ type: 'build', pieces: [section(1, 0, 3)], units: [], fastenings: [] }); assert.ok(Math.abs(had - PRICE.moat.wood! - s.realm!.s.stock.wood) < 0.05, 'paid'); for (let i = 0; i < 30; i++) s.step(); assert.ok(deep()); assert.ok(low() < -1);
  s.command({ type: 'sell', id: 'moat-1' }); for (let i = 0; i < 30; i++) s.step(); assert.ok(!deep()); assert.ok(low() > -0.1); assert.ok(!s.s.moats?.length); s.free(); assert.ok(BASE);
});
test('a recording knows where the water was at any moment', () => {
  const s = field(come(['footman', 6])), bp = design(across()), rec = newRecording(1, bp, s), sim = new Simulation(RAPIER, bp, s); let at = 0;
  while (!sim.ended) { sim.step(); const d = sim.drain(); for (const b of d.bodies) rec.bodies[b.slot] = b; rec.frames.push(...d.frames); at ||= d.events.find(e => e.type === 'breach')?.tick ?? 0; }
  assert.ok(at); assert.equal(waterAt(rec, at - 60)!.length, 5); assert.equal(waterAt(rec, at + 60)!.length, 4);
  assert.equal(waterAt(rec, at + 60, true)!.length, 5, 'the channel continues under the completed bridge');
  assert.equal(s.moats, undefined, 'the yard itself is left alone'); sim.free();
});
