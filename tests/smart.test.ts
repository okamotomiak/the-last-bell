import { ANIM } from '../src/sim/tune.ts';
import { rot } from '../src/sim/math.ts';
// Slips in judgement that players noticed. Each of these once failed.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { D, man, posts, row, run, yard } from './people.lab.ts'; import type { Simulation } from '../src/sim/sim.ts';
const G = (type: string, count: number, t = 0) => ({ t, count, type }) as never, bp = (p: unknown[]) => D('timber', p as never);
const still = (s: Simulation) => { for (const u of s.units.raiders) { u.hold = 900; u.stress = 0; } }, deck = [['post', -1.05, -3], ['post', 1.05, -3], ['post', -1.05, -4.6], ['post', 1.05, -4.6], ['beam', 0, -3], ['beam', 0, -4.6], ['plank', -0.92, -3.8, 90], ['plank', 0, -3.8, 90], ['plank', 0.92, -3.8, 90]];

test('two ladders up: nobody queues at one while the other stands idle', () => {
  for (const seed of [1, 2, 3]) {
    const b = bp(Array.from({ length: 3 }, () => row('stone', 40, -9.75, 0.5, -2.4, 90)).flat()); b.seed = seed; let idle = 0; const over = new Map<string, Set<string>>();
    const r = run(b, yard([G('ladder', 4), G('footman', 24)], { terrain: [], duration: 60 }), {}, s => {
      const U = s.units.list, up = s.units.ladders.list.filter(l => l.link), wait = U.filter(u => u.mem.turn && u.mem.job === 'muster');
      for (const u of U) if (u.climb) over.set(u.climb.link.id, (over.get(u.climb.link.id) ?? new Set()).add(u.id));
      if (up.length > 1 && wait.length > 3 && up.some(l => !U.some(u => u.side === 'raid' && (u.via === l.id || u.mem.turn === l.id || u.climb?.link.id === l.id)))) idle++;
    });
    assert.equal(over.size, 2, `seed ${seed}: both ladders are climbed`); assert.ok([...over.values()].every(m => m.size > 5), [...over.values()].map(m => m.size).join()); assert.ok(idle < 90, `${idle} ticks with a ladder nobody used`); r.sim.free();
  }
});
test('a second wall: they go over the first, take ladders along and climb the next', () => {
  for (const seed of [1, 2]) {
    const b = bp([1.6, -3].flatMap(z => Array.from({ length: 3 }, () => row('stone', 40, -9.75, 0.5, z, 90)).flat())); b.seed = seed; let hauled = 0, step = 0, foot = 9, pulled = 0, caught = 0, alone = 0; const last = new Map<string, number[]>(), over = new Set<string>();
    const r = run(b, yard([G('ladder', 8), G('footman', 10), G('shield', 10)], { terrain: [], duration: 90 }), {}, s => {
      for (const l of s.units.ladders.list) { const p = s.pos(l.b), q = last.get(l.id); if (l.state === 'over') { hauled++; if (q) step = Math.max(step, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); } last.set(l.id, p); }
      // drawn over, it comes to stand with its foot on the ground inside
      for (const l of s.units.ladders.list) if (l.haul?.stage === 'over' && l.haul.k >= 1) { const p = s.pos(l.b), a = rot(s.rotation(l.b), [0, 1, 0]); foot = Math.min(foot, Math.abs(p[1] - (Math.sign(a[1]) * a[1] * l.b.dims[1]) / 2)); }
      // while it is drawn over, its men inside are ready for it
      for (const l of s.units.ladders.list) if (l.haul?.stage === 'over' && l.haul.k > 0.05 && l.haul.k < 0.95 && !l.men.some(i => s.units.find(i)?.pose === ANIM.carry)) alone++;
      // Taken up again, two have it between them all the way: neither lets go while the other lowers it.
      for (const l of s.units.ladders.list) if (l.haul?.stage === 'take' && l.haul.k < 1 && l.men.length === 2 && !l.men.every(i => s.units.find(i)?.pose === ANIM.carry)) alone++;
      for (const u of s.units.raiders) { const h = s.units.ladders.of(u)?.haul; if (u.pose === ANIM.carry && h?.stage === 'over') pulled++; if (u.pose === ANIM.carry && h?.stage === 'take') caught++; }
      for (const u of s.units.raiders) if (u.climb && u.climb.link.via[0][2] < 1) over.add(u.type);
    });
    assert.ok(hauled > 0, `seed ${seed}: a ladder is taken over`); assert.ok(foot < 0.15, `its foot is ${foot.toFixed(2)} off the ground`); assert.ok(pulled > 30 && caught > 10, `they stand by while it moves: pulled ${pulled}, caught ${caught}`); assert.ok(alone < 30, `it moved ${alone} ticks with nobody's hands up to it`); assert.ok(step < 0.2, `it moved ${step.toFixed(2)} m in one tick`); assert.ok(over.has('shield') && over.has('footman'), [...over].join()); assert.ok(r.events.some(e => e.type === 'captured'), r.result?.reason); r.sim.free();
  }
});
test('a carrier does not wait for ever beside a ladder that leads nowhere', () => {
  const b = bp([1.6, -3].flatMap(z => Array.from({ length: 3 }, () => row('stone', 40, -9.75, 0.5, z, 90)).flat())); b.seed = 1; let first = '', moved = false;
  const r = run(b, yard([G('ladder', 4), G('footman', 6)], { terrain: [], duration: 60 }), {}, s => {
    const L = s.units.ladders.list; first ||= L.find(l => l.state === 'up')?.id ?? '';
    const f = L.find(l => l.id === first); if (f?.spot) s.nav.blocked[1][f.spot.b] = 1; // where it lands is shut
    if (first && L.some(l => l.id !== first && (l.state === 'raising' || l.state === 'up'))) moved = true;
  });
  assert.ok(first, 'one goes up'); assert.ok(moved, 'the other goes up somewhere else'); r.sim.free();
});
test('a man with a ladder carries it on every tick, not one in six', () => {
  const b = bp(Array.from({ length: 3 }, () => row('stone', 40, -9.75, 0.5, 0, 90)).flat()); b.seed = 1; let ticks = 0, carried = 0;
  const r = run(b, yard([G('ladder', 4)], { terrain: [], duration: 20 }), {}, s => { for (const l of s.units.ladders.list) if (l.state === 'held' || l.state === 'raising') for (const id of l.men) { const u = s.units.find(id); if (u && u.state !== 'down') { ticks++; if (u.pose === ANIM.carry) carried++; } } });
  assert.ok(ticks > 100 && carried > ticks * 0.9, `${carried} of ${ticks}`); r.sim.free();
});
test('nobody crowds into a gap between two walls that has no room', () => {
  const b = bp([1.6, 0.1].flatMap(z => Array.from({ length: 3 }, () => row('stone', 40, -9.75, 0.5, z, 90)).flat())); let most = 0;
  const r = run(b, yard([G('ladder', 2), G('footman', 30)], { terrain: [], duration: 40 }), {}, s => { most = Math.max(most, s.units.raiders.filter(u => u.z > 0.35 && u.z < 1.35 && u.y < 1.5 && u.state !== 'down').length); }, 40);
  assert.ok(most <= 26, `${most} in there`); r.sim.free();
});
test('an archer looks past hidden raiders to one in plain sight', () => {
  const b = bp(Array.from({ length: 4 }, () => row('stone', 8, -6, 0.5, 0, 90)).flat()); man(b, 'archer', -4, -4); let shot = 0;
  const r = run(b, yard([G('footman', 1, 999)], { terrain: [], duration: 12 }), {}, s => { if (s.tick === 60) { for (let i = 0; i < 8; i++) s.units.recruit('footman', -5.6 + i * 0.4, 1.2); s.units.recruit('footman', 6, 4).mem.seen = 1; } still(s); const u = s.units.home[0], f = s.units.find(u.mem.mark as string); if (f?.mem.seen) shot++; }, 12);
  assert.ok(shot > 60, `${shot}`); r.sim.free();
});
test('one raider holds the bell, the rest deal with the archers beside it', () => {
  const b = bp([]); man(b, 'crossbow', 1.2, -6.6); man(b, 'crossbow', -1.2, -6.6); let many = 0, hands = 0, fight = 0;
  const r = run(b, yard([G('footman', 5)], { duration: 60 }), { tune: { capture: 8 } }, s => { const L = s.units.raiders.filter(u => u.hp > 0), c = L.filter(u => u.state === 'capture').length; if (c) hands++; if (c > 1 && s.units.home.some(h => h.hp > 0 && h.state !== 'fallen')) many++; if (c && L.some(u => u.mem.job === 'fight' && u.state !== 'capture')) fight++; }, 60);
  assert.ok(hands > 60); assert.ok(fight > 60, `${fight} ticks of fighting`); assert.ok(many < 40, `${many} ticks with spare hands on the bell`); r.sim.free();
});
test('a troll breaks a doorway he is too tall for', () => {
  const b = bp([...row('post', 3, -2.6, 0.64, -2.4), ...row('post', 3, 1.3, 0.64, -2.4), ['beam', 0, -2.4]]), r = run(b, yard([G('troll', 1)], { duration: 60 }), {}, undefined, 60);
  assert.ok(r.events.some(e => e.type === 'chop' && e.id.startsWith('troll'))); assert.ok(r.events.some(e => e.type === 'captured'), r.result?.reason); r.sim.free();
});
test('a ram gets through a gate set back between its posts', () => {
  const side = [...row('stone', 5, -3.6, 0.5, -2.4, 90), ...row('stone', 5, 1.6, 0.5, -2.4, 90)], b = bp([...side, ...side, ['gate', 0, -2.4], ['post', -1.25, -1.6], ['post', 1.25, -1.6]]);
  let shots = 0; // up to the gate's fall: after that it turns to the next thing, and each thing it fells ends in one swing at the gap
  const r = run(b, yard([G('footman', 4)], { duration: 90, engines: [{ id: 'ram-1', type: 'ram', x: 0, z: 8, t: 0 }] as never }), {}, s => { if (!s.bodies.some(k => k.id === 'gate-1' && k.gone)) shots = s.engines.list[0]?.shots ?? 0; }, 90), fell = r.events.find(e => e.id === 'ram-1' && e.type === 'breach' && e.other === 'gate-1');
  assert.ok(fell, 'the gate held'); const blows = r.events.filter(e => e.id === 'ram-1' && e.type === 'chop' && e.tick <= fell.tick).length;
  assert.ok(blows >= shots - 2 && blows > 2, `${blows} blows of ${shots} swings`); assert.ok(r.events.some(e => e.type === 'breach' || e.type === 'captured'), r.result?.reason); r.sim.free();
});
test('a guard only heaves rocks at someone a rock can reach', () => {
  for (const out of [false, true]) {
    const b = bp([...deck, ['rocks', 0, -3.4]]); man(b, 'guard', 0, -4.2, 2.86); let tip = 0;
    const r = run(b, yard([G('shield', 1, 999)], { duration: 25 }), {}, s => { if (s.tick === 60) for (const x of [-0.5, 0.5]) { const u = s.units.recruit('footman', x, out ? -0.95 : -1.8); u.hp = u.maxHp = 99; } still(s); if (s.units.home[0].mem.job === 'tip') tip++; }, 25), used = r.sim.engines.list.find(e => e.type === 'rocks')!.used;
    if (out) assert.ok(tip < 240, `${tip} ticks heaving at nobody`); else assert.ok(used > 2, `${used} rocks`); r.sim.free();
  }
});
test('a guard at a ballista leaves it when told to fall back, and stays at it while a raider keeps a few steps off', () => {
  for (const how of ['back', 'fight']) {
    const b = bp([...posts(-2.4), ['ballista', 0, -4]]); man(b, 'guard', 0, -5.1); let at = 0;
    const r = run(b, yard([G('shield', 1, 999)], { duration: 20 }), {}, s => { if (s.tick === 390) at = s.engines.list[0].crew.length; if (s.tick === 400) { if (how === 'back') s.orders.stance = 'back'; else s.units.recruit('footman', 2.6, -5.4).hp = 99; } still(s); if (s.tick === 620) { assert.equal(s.engines.list[0].crew.length, how === 'back' ? 0 : 1, how); const u = s.units.home[0], B = s.s.bell; if (how === 'back') assert.ok(Math.hypot(u.x - B[0], u.z - B[2]) < 2.2); } }, 20);
    assert.equal(at, 1, 'the guard was working it'); r.sim.free();
  }
});
