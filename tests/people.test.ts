// Behaviour of raiders, ladders and defenders. Engines are faked where the test is about people, and real in the sieges at the end.
import test, { after } from 'node:test';
import { gripOf, limpOf, pickPart, type Scar } from '../src/sim/wounds.ts';
import assert from 'node:assert/strict';
import { show } from './lab.ts';
import { D, man, posts, RAPIER, row, run, Simulation, stones, timeOf, yard } from './people.lab.ts';
import type { Blueprint, Group, RaiderType, V3 } from '../src/sim/model.ts';
import { able, type Person } from '../src/sim/units.ts';
import { ANIM, HZ, SETTLE, type Command, type SimEvent } from '../src/sim/tune.ts';
import type { Engine, Lane } from '../src/sim/engines.ts';

const G = (type: RaiderType, count = 1, t = 0): Group => ({ t, count, type }), of = (e: SimEvent[], type: string, id = '') => e.filter(x => x.type === type && x.id.startsWith(id));
const at = (e?: SimEvent) => (e ? timeOf(e.tick) : Infinity), bp = (puts: Parameters<typeof D>[1], seed = 0): Blueprint => { const b = D('timber', puts); b.seed += seed; return b; };
const still = (u: Person) => Math.hypot(u.vx, u.vz) < 0.3, idle = (u: Person) => able(u) && !u.engine && !['chop', 'fight', 'ladder', 'fetch'].includes(u.mem.job as string);
/** Platform 2.8 m up, on four posts. */
const deck = () => bp([['post', -1.05, -3], ['post', 1.05, -3], ['post', -1.05, -4.6], ['post', 1.05, -4.6], ['beam', 0, -3], ['beam', 0, -4.6], ['plank', -0.92, -3.8, 90], ['plank', 0, -3.8, 90], ['plank', 0.92, -3.8, 90]]);
const said: string[] = []; after(() => { for (const s of said) console.log('# ' + s); });

test('sealed stone under a catapult: nobody waits in its line or at the wall foot, and they spread out', () => {
  let n = 0, lane = 0, foot = 0, gap = 0, g = 0; const l = (tick: number): Lane => ({ id: 'catapult-1', side: 'raid', from: [0, 2, 10], to: [0, 0, -1.5], r: 2.2, flat: false, eta: Math.ceil(tick / 480) * 480 });
  const r = run(bp(stones(4)), yard([{ t: 0, count: 10 }], { duration: 40 }), {}, s => {
    s.engines.lanes = () => [l(s.tick)]; if (timeOf(s.tick) < 6) return; const all = s.units.raiders.filter(able);
    for (const u of all) { n++; if (Math.hypot(u.x, u.z + 1.5) < 2.2) lane++; if (u.z < -2.14 + 1.5 && Math.abs(u.x) < 3.4) foot++; gap += Math.min(...all.filter(o => o !== u).map(o => Math.hypot(o.x - u.x, o.z - u.z))); g++; }
  });
  said.push(`sealed stone: in the lane ${((100 * lane) / n).toFixed(1)}%, at the wall foot ${((100 * foot) / n).toFixed(1)}%, nearest friend ${(gap / g).toFixed(1)} m`);
  assert.ok(lane / n < 0.05 && foot / n < 0.05, `${lane} ${foot} of ${n}`); assert.ok(gap / g > 1.1, `${gap / g}`); assert.ok(of(r.events, 'muster').length); assert.equal(r.result!.won, true);
});
test('sealed stone with archers: they keep out of sight or far back', () => {
  const b = bp(stones(3)); for (const x of [-1.5, 1.5]) man(b, 'archer', x, -5); let near = 0, n = 0; run(b, yard([{ t: 0, count: 8 }], { duration: 40 }), {}, s => { if (timeOf(s.tick) > 12) for (const u of s.units.raiders) if (able(u)) { n++; if (idle(u) && still(u) && u.z < 0.5) near++; } }); assert.ok(near / n < 0.1, `${near / n}`);
});
test('axemen open a timber wall and the crowd pours through', () => {
  const r = run(bp(posts()), yard([G('axeman', 2), { t: 0, count: 6 }])), cut = at(of(r.events, 'split')[0]), won = at(of(r.events, 'captured')[0]); said.push(`axes: first post down ${cut.toFixed(1)} s, bell taken ${won.toFixed(1)} s`);
  assert.ok(cut > 5 && cut < 16, show(r.events)); assert.ok(won < 30); assert.ok(r.sim.units.raiders.filter(u => u.z < -2.8).length >= 4, 'the others followed');
});
test('axemen leave stone alone and do not stand at it', () => {
  let foot = 0, n = 0; const r = run(bp(stones(4)), yard([G('axeman', 4)], { duration: 30 }), {}, s => { if (timeOf(s.tick) > 8) for (const u of s.units.raiders) { n++; if (u.z < -0.7 && Math.abs(u.x) < 3.4) foot++; } });
  assert.equal(of(r.events, 'chop').length, 0); assert.ok(r.sim.bodies.every(b => b.kind !== 'stone' || b.wear === 0)); assert.ok(foot / n < 0.05, `${foot / n}`);
});
test('an axeman steps off while a friendly stone is due, then goes back', () => {
  let inside = 0; const r = run(bp(posts()), yard([G('axeman', 2)], { duration: 60 }), {}, s => { const eta = Math.ceil(s.tick / 420) * 420; s.engines.lanes = () => (s.tick > SETTLE + 420 ? [{ id: 'catapult-1', side: 'raid', from: [0, 2, 10], to: [0, 0, -2], r: 3.6, flat: false, eta }] : []); if (s.tick > SETTLE + 500 && eta - s.tick < 12) inside += s.units.raiders.filter(u => able(u) && u.z > -2 && Math.hypot(u.x, u.z + 2) < 2.4).length; });
  assert.equal(inside, 0, 'nobody under it when it lands'); assert.ok(of(r.events, 'chop').length);
});
test('two men carry a ladder over a stone wall, the others follow one by one', () => {
  let most = 0; const r = run(bp(stones(3)), yard([G('ladder', 2), { t: 0, count: 6 }]), {}, s => { most = Math.max(most, s.units.list.filter(u => u.climb).length); for (const l of s.units.ladders.list) assert.equal(l.b.kind, 'ladder'); }), up = at(of(r.events, 'ladder-up')[0]), won = at(of(r.events, 'captured')[0]);
  said.push(`ladder: up ${up.toFixed(1)} s, bell taken ${won.toFixed(1)} s`); assert.ok(up < 14 && won < 30, show(r.events)); assert.ok(of(r.events, 'climb').length >= 3 && most <= 4); const lone = run(bp(stones(3)), yard([G('ladder', 1)])); assert.ok(at(of(lone.events, 'ladder-up')[0]) > up + 1, 'one man is slower');
});
test('a guard pushes the ladder off with people on it', () => {
  const b = man(bp(stones(3)), 'guard', 0, -3.2), r = run(b, yard([G('ladder', 2), { t: 0, count: 4 }])); assert.match(of(r.events, 'ladder-down')[0]?.inferred ?? '', /Pushed off by Guard 01/, show(r.events)); assert.ok(of(r.events, 'fall').length, 'climbers fell'); assert.equal(r.result!.won, true);
});
test('ladders cross a moat, and burn', () => {
  const s = yard([G('ladder', 2), { t: 0, count: 5 }], { build: { x0: -10, x1: 10, z0: -4.3, z1: 4 }, moats: [{ x0: -10, x1: 10, z0: 0, z1: 2.6 }] }), r = run(bp([]), s); assert.ok(at(of(r.events, 'captured')[0]) < 35, show(r.events)); assert.equal(of(r.events, 'splash').length, 0);
  let lit = false; const f = run(bp(stones(3)), yard([G('ladder', 2), { t: 0, count: 3 }]), {}, s => { const l = s.units.ladders.list[0]; if (!lit && l?.state === 'up' && s.units.list.some(u => u.climb)) { lit = true; s.units.ladders.burn(l.b); } }, 25); assert.match(of(f.events, 'ladder-down')[0]?.inferred ?? '', /Burnt/); assert.ok(of(f.events, 'fall').length);
});
test('archers on a deck stay there, thin out a rush, and come down with it', () => {
  const b = deck(); for (const x of [-0.8, 0.8]) man(b, 'archer', x, -3.8, 2.86); let moved = 0; const r = run(b, yard([{ t: 0, count: 5 }], { duration: 30 }), {}, s => { if (timeOf(s.tick) < 8) for (const u of s.units.home) moved = Math.max(moved, Math.hypot(u.x - u.home[0], u.z - u.home[2])); }), hits = r.events.filter(e => e.type === 'hurt' || e.type === 'down').filter(e => e.other?.startsWith('archer')).length;
  said.push(`two archers on a deck: ${hits} hits on five footmen`); assert.ok(moved < 0.3, `${moved}`); assert.ok(hits >= 3, show(r.events));
  const c = deck(); man(c, 'archer', 0, -3.8, 2.86); const f = run(c, yard([], { duration: 12 }), {}, s => { if (s.tick === 200) for (const id of ['post-1', 'post-2']) s.damage(s.body(id)!, 1, 'test', 'Cut'); }); assert.ok(of(f.events, 'fall', 'archer').length, show(f.events));
});
test('archers hit about as often as they should', () => {
  const rate = (d: number) => {
    let shots = 0, hits = 0, dir = 1, on = false; const b = man(bp([]), 'archer', 0, -5); run(b, yard([{ t: 0, count: 1 }], { yard: { x0: -10, x1: 10, z0: -10, z1: 20 }, duration: 200 }), {}, s => {
      const a = s.units.home[0], u = s.units.raiders[0]; if (!u) return; if (!on) { on = true; const go = s.shots.loose.bind(s.shots); s.shots.loose = ((...k: Parameters<typeof go>) => { shots++; return go(...k); }) as typeof go; } if (u.hp < u.maxHp) { hits += u.maxHp - u.hp; u.hp = u.maxHp; } u.stress = 0; a.hp = a.maxHp; u.hold = 5; const z = a.z + d; if (Math.abs(u.x) > 3) dir = -Math.sign(u.x); u.b.rb.setLinvel({ x: dir * 2, y: 0, z: 0 }, true); if (Math.abs(u.z - z) > 0.3) u.b.rb.setTranslation({ x: 0, y: u.y, z }, true);
    }); return hits / shots;
  };
  const a = rate(10), b = rate(22); said.push(`archer hits on a walking man: ${(100 * a).toFixed(0)}% at 10 m, ${(100 * b).toFixed(0)}% at 22 m`); assert.ok(a > 0.5 && a < 0.82, `${a}`); assert.ok(b > 0.18 && b < 0.48, `${b}`);
});
test('a shield is a board of its own: arrows that meet it are caught, arrows past it hit the body', () => {
  // Everyone faces the archers at z -6 (yaw pi), so their left hand, and the shield, is towards -x.
  const volley = (from: V3, at: [RaiderType, number, number][], aim: number, n = 20) => {
    const s = new Simulation(RAPIER, bp([]), yard([])), L = at.map(([t, x, z]) => s.units.recruit(t, x, z)), hurt = L.map(() => 0); s.step();
    const hold = () => L.forEach((o, k) => { o.b.rb.setTranslation({ x: at[k][1], y: o.y, z: at[k][2] }, true); o.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); o.x = at[k][1]; o.z = at[k][2]; o.stress = 0; o.yaw = Math.PI; o.mem.st = undefined; }); // carried as on the march: not raised at the archer
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 30; k++) { hold(); if (!k) { const o = L[aim]; s.shots.loose('archer-1', 'home', from, s.shots.solve(from, [o.x, o.y - o.hh - o.r + 1.15, o.z])!); } s.step(); }
      L.forEach((o, k) => { hurt[k] += o.maxHp - o.hp; o.hp = o.maxHp; });
    }
    s.free(); return hurt;
  };
  const one: [RaiderType, number, number][] = [['shield', 0, 4]], front = volley([0, 1.3, -6], one, 0)[0], back = volley([0, 1.3, 12], one, 0)[0];
  // a friend just behind, on the shield side or on the other
  const covered = volley([-0.55, 1.3, -6], [['shield', 0, 4], ['axeman', -0.55, 5]], 1)[1], open = volley([0.55, 1.3, -6], [['shield', 0, 4], ['axeman', 0.55, 5]], 1)[1];
  // a footman carries a small round shield out to the left: it covers the front-left, not the front-right
  const fl = volley([-4, 1.3, 0], [['footman', 0, 4]], 0)[0], fr = volley([4, 1.3, 0], [['footman', 0, 4]], 0)[0];
  said.push(`20 arrows each: shield bearer ${front} hit from the front, ${back} from behind; the man behind ${covered} on the shield side, ${open} on the other; a footman ${fl} from the front-left, ${fr} from the front-right`);
  assert.equal(front, 0); assert.ok(back >= 18, `${back}`); assert.ok(covered <= 4, `${covered}`); assert.ok(open >= 16, `${open}`); assert.ok(fl <= fr / 2, `${fl} ${fr}`);
});
test('a shield under fire turns to the archer, and a column of shields covers the one behind', () => {
  // Nobody is held facing the archers here: they turn because they were shot at.
  const volley = (from: V3, at: [RaiderType, number, number][], aim: number, n = 20) => {
    const s = new Simulation(RAPIER, bp([]), yard([])), L = at.map(([t, x, z]) => s.units.recruit(t, x, z)); let hurt = 0; s.step();
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 30; k++) { L.forEach((o, j) => { o.b.rb.setTranslation({ x: at[j][1], y: o.y, z: at[j][2] }, true); o.b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); o.x = at[j][1]; o.z = at[j][2]; o.stress = 0; }); if (!k) { const o = L[aim]; s.shots.loose('archer-1', 'home', from, s.shots.solve(from, [o.x, o.y - o.hh - o.r + 1.5, o.z])!); } s.step(); }
      L.forEach(o => { hurt += o.maxHp - o.hp; o.hp = o.maxHp; });
    }
    s.free(); return hurt;
  };
  const turned = volley([0, 1.3, 12], [['shield', 0, 4]], 0), column = volley([0, 4, -8], [['shield', 0, 4], ['shield', 0, 5.1]], 1);
  said.push(`20 arrows each: a shield bearer shot from behind takes ${turned}; a column of two under a wall takes ${column}`);
  assert.ok(turned <= 4, `${turned}`); assert.ok(column <= 4, `${column}`);
});
test('a guard beats one footman and struggles with three', () => {
  const wins = (n: number) => [1, 2, 3, 4, 5, 6].filter(k => run(man(bp([], k * 101), 'guard', 0, -4), yard([{ t: 0, count: n }]), {}, undefined, 50).sim.units.home[0].hp > 0).length, one = wins(1), three = wins(3); said.push(`guard survives one footman ${one}/6, three ${three}/6`); assert.ok(one >= 5 && three <= 4, `${one} ${three}`);
});
test('a mason ties a post back on and shores up a worn one', () => {
  const work = (groups: Group[], t: number) => run(man(bp(posts()), 'mason', 0, -4.5), yard(groups, { duration: 40 }), {}, s => { if (s.tick !== 200) return; s.release(s.links.find(l => l.b.id === 'post-5')!, null, 0, 'Test'); s.body('post-2')!.wear = 0.5; }, t);
  const r = work([{ t: 39, count: 1 }], 30), tied = at(of(r.events, 'repair').find(e => e.observed.includes('tied'))) - timeOf(200); said.push(`mason re-ties in ${tied.toFixed(1)} s`); assert.ok(tied > 4 && tied < 11, show(r.events)); assert.ok(r.sim.links.some(l => l.b.id === 'post-5')); assert.ok(r.sim.body('post-2')!.wear < 0.05);
});
test('a mason puts out a fire without burning', () => {
  const r = run(man(bp(posts()), 'mason', 0, -4.5), yard([{ t: 39, count: 1 }], { duration: 40 }), {}, s => { if (s.tick === 200) s.fire.ignite(s.body('post-5')!, 'test'); }, 25); assert.ok(of(r.events, 'doused').length, show(r.events)); assert.ok(r.sim.units.home[0].hp >= 2);
});
test('sally: a guard runs out, wrecks the engine, comes back', () => {
  const b = man(bp(posts().filter((_, i) => i > 1)), 'guard', 0, -4); let left = 0; const r = run(b, yard([], { duration: 60 }), {}, s => {
    if (s.tick === 1) { const body = s.make('catapult-1', null, 'engine', [1.2, 1.2, 1.8], [-1, 0.6, 5], [0, 0, 0, 1], true, { type: 'catapult', side: 'raid' }), e = { b: body, id: 'catapult-1', type: 'catapult', side: 'raid', alive: true, came: true, need: 2, crew: [], hp: 10, maxHp: 10 } as unknown as Engine; s.engines.before = s.engines.after = () => {}; s.engines.lanes = () => []; s.engines.vacancy = () => null; s.engines.list = [e]; s.engines.find = id => (id === e.id ? e : undefined); s.engines.damage = (_e, n) => { e.hp -= n; if (e.hp > 1e-6 || !e.alive) return false; e.alive = false; left = s.tick; return true; }; }
    if (s.tick === 150) s.command({ type: 'sally', on: true });
  } , 45), g = r.sim.units.home[0]; assert.ok(left, show(r.events)); said.push(`sally: engine wrecked ${timeOf(left).toFixed(1)} s`); assert.ok(timeOf(left) < 30); assert.ok(Math.hypot(g.x, g.z + 4) < 0.8, `back at ${g.x} ${g.z}`);
});
test('fall back: everyone who can walk gathers at the bell', () => {
  const b = bp(posts()); man(b, 'guard', -2, -3.5); man(b, 'guard', 2, -3.5); man(b, 'archer', 0, -3.6); man(b, 'mason', 1, -4.5); const r = run(b, yard([]), {}, s => { if (s.tick === 150) s.command({ type: 'stance', stance: 'back' }); }, 10), B = r.sim.s.bell; for (const u of r.sim.units.home) assert.ok(Math.hypot(u.x - B[0], u.z - B[2]) < 2.2, `${u.id} ${u.reason}`);
});
test('guards tip rocks on people at the wall foot and work the engine beside them', () => {
  const b = D('timber', stones(5)); man(b, 'guard', 0, -4); b.pieces.push({ id: 'mangonel-1', kind: 'mangonel', x: 0, y: 0.45, z: -5.2 + 0.4, yaw: 0 } as never); b.units[0].x = 1.6; const r = run(b, yard([], { duration: 12 })), g = r.sim.units.home[0]; assert.equal(g.engine, 'mangonel-1', `${g.reason}`);
  const c = deck(); man(c, 'guard', 0, -4.1, 2.86); let tips = 0; run(c, yard([{ t: 0, count: 1 }], { duration: 12 }), {}, s => { if (s.tick === 1) { const body = s.make('rocks-9', null, 'engine', [0.5, 0.45, 0.5], [0, 3.1, -3.2], [0, 0, 0, 1], true, { type: 'rocks', side: 'home' }), e = { b: body, id: 'rocks-9', type: 'rocks', side: 'home', alive: true, came: true, need: 0, used: 0, crew: [] } as unknown as Engine; s.engines.list = [e]; s.engines.find = id => (id === e.id ? e : undefined); s.engines.before = s.engines.after = () => {}; s.engines.lanes = () => []; s.engines.vacancy = () => null; s.engines.tip = () => { tips++; return true; }; } const u = s.units.raiders[0]; if (u) { u.hold = 5; u.b.rb.setTranslation({ x: 0, y: 0.97, z: -1.8 }, true); } }); assert.ok(tips >= 3, `${tips}`);
});
test('a captain keeps nerves together', () => {
  const lost = (cap: boolean) => [1, 2, 3, 4].reduce((n, k) => n + of(run(bp(stones(4), k * 77), yard([{ t: 0, count: 8 }, ...(cap ? [G('captain')] : [])], { duration: 40 }), {}, s => { if (s.tick > 400 && s.tick % 180 === 0) for (const u of s.units.raiders) s.units.scare([u.x, u.y, u.z], 0.1, 0.62); }).events, 'retreat', 'footman').length, 0) / 4, a = lost(false), b = lost(true); said.push(`of 8 footmen under the same frights ${a} ran without a captain, ${b} with one`); assert.ok(b < a - 1, `${a} ${b}`);
});
test('nobody stands in flames, snares hold, and people knocked down outside the yard come back', () => {
  const s = new Simulation(RAPIER, man(bp([['oil', 0, -3.6]]), 'guard', 0.3, -3.6), yard([])), g = s.units.home[0]; for (let i = 0; i < 100; i++) s.step(); assert.ok(s.traps.torch([0, 0, -3.6], 'archer-1')); for (let i = 0; i < 120; i++) s.step(); assert.ok(Math.hypot(g.x, g.z + 3.6) > 1.2, g.reason); assert.ok(g.hp >= g.maxHp - 1); for (let i = 0; i < 16 * HZ; i++) s.step(); assert.ok(Math.hypot(g.x - 0.3, g.z + 3.6) < 0.7, 'and goes back after'); s.free();
  const t = new Simulation(RAPIER, bp([]), yard([])), u = t.units.recruit('footman', 0, 3); t.step(); u.hold = 8 * HZ; const x = u.x, z = u.z; for (let i = 0; i < 200; i++) { t.engines.lanes = () => [{ id: 'catapult-1', side: 'raid', from: [0, 2, 10], to: [x, 0, z], r: 2, flat: false, eta: t.tick + 60 }]; t.step(); } assert.ok(Math.hypot(u.x - x, u.z - z) < 0.3, 'still caught'); t.free();
  for (const [px, pz] of [[2, 30], [-15, 4]]) { const o = new Simulation(RAPIER, bp([]), yard([])), k = o.units.recruit('footman', 0, 5); for (let i = 0; i < 100; i++) o.step(); k.b.rb.setTranslation({ x: px, y: 1, z: pz }, true); o.units.topple(k, 'Test', null); for (let i = 0; i < 25 * HZ && o.nav.cell(k.x, k.z) < 0; i++) o.step(); assert.ok(o.nav.cell(k.x, k.z) >= 0, `${k.state} ${k.x} ${k.z}`); o.free(); }
});
test('a man on the ground does not block the way, and gets up again', () => {
  const gap = posts().filter((_, i) => i !== 4), s = new Simulation(RAPIER, bp(gap), yard([{ t: 0, count: 6 }])); let down = 0; while (timeOf(s.tick) < 30 && !s.ended) { const u = s.units.list.find(u => Math.abs(u.z + 2.2) < 0.3); if (u && !down) { down = s.tick; s.units.topple(u, 'Test', null); } s.step(); } assert.ok(down); assert.ok(s.result && !s.result.won && s.tick < down + 12 * HZ, 'the rest got past'); s.free();
});
test('real sieges: nobody idles where their own engines shoot or roll', () => {
  const crowd = [G('footman', 7), G('axeman', 2), G('shield', 2), G('captain'), G('bowman', 2)], sets: [string, [string, number, number][]][] = [['catapult', [['catapult', 1, 10]]], ['ram', [['ram', 0, 9]]], ['tower', [['tower', 0.5, 9]]], ['all three', [['catapult', -2, 10], ['ram', 0, 9], ['tower', 2.6, 10]]]];
  for (const wall of ['stone', 'timber']) for (const [name, eng] of sets) {
    let n = 0, idling = 0, foot = 0, fast = 0;
    for (const seed of wall === 'stone' ? [1] : [1, 2, 3]) { // the queue at a fresh hole is 0 to 9% of the time, as the seed has it, so three battles are taken together
      const b = bp(wall === 'stone' ? stones(4) : posts(), seed); for (const x of [-1.5, 1.5]) man(b, 'archer', x, -5);
      const r = run(b, yard(crowd, { duration: 60, engines: eng.map(([type, x, z], i) => ({ id: `${type}-${i + 1}`, type, x, z, t: 0 })) as never }), {}, s => {
        if (timeOf(s.tick) < 2) return; const L = s.engines.lanes().filter(l => l.side === 'raid');
        for (const u of s.units.raiders) { if (u.b.gone || u.state === 'down') continue; if (Math.hypot(u.vx, u.vz) > 9) fast++; if (!able(u) || u.engine || u.state === 'capture') continue; n++; if (!idle(u) || !still(u)) continue; if (L.some(l => Math.hypot(u.x - l.to[0], u.z - l.to[2]) < l.r)) idling++; if (u.z > -2.2 && u.z < -0.9 && Math.abs(u.x) < 3.4) foot++; }
      });
      said.push(`${wall}, ${name}: idle in a lane ${((100 * idling) / n).toFixed(1)}%, idle at the wall ${((100 * foot) / n).toFixed(1)}%, ${r.result?.reason ?? 'running'} (${timeOf(r.sim.tick).toFixed(0)} s)`);
    }
    assert.ok(idling / n < 0.03, `${wall} ${name} ${idling / n}`); assert.ok(foot / n < 0.05, `${wall} ${name} foot ${foot / n}`); assert.equal(fast, 0);
  }
});
test('spare raiders take over an engine that lost its crew', () => {
  const r = run(bp(stones(4)), yard([{ t: 0, count: 5 }], { duration: 30, engines: [{ id: 'catapult-1', type: 'catapult', x: 1, z: 9, crew: 0, t: 0 }] as never })); assert.ok(of(r.events, 'manned').some(e => e.other?.startsWith('footman')), show(r.events)); assert.ok(of(r.events, 'impact').length, 'and it shoots');
});
test('a ladder carrier whose partner falls carries on: the ladder still goes up', () => {
  for (const kill of [false, true]) {
    let who = '', from: number[] = [], far = 0; const r = run(D('timber', stones(3)), yard([G('ladder', 2)], { duration: 40 }), {}, s => {
      const l = s.units.ladders.list[0]; if (who) { const f = s.units.find(who)!; far = Math.max(far, Math.hypot(f.x - from[0], f.z - from[1])); return; } if (timeOf(s.tick) < 2 || l?.state !== 'held' || l.men.length < 2) return;
      const [a, f] = l.men.map(id => s.units.find(id)!); if (!f.seat) return; who = f.id; from = [f.x, f.z]; if (kill) s.units.hurt(a, 99, 'test', 'Test'); else s.units.topple(a, 'Test', null);
    }); assert.ok(who, 'two men had the ladder'); assert.ok(far > 4, `${who} went ${far.toFixed(1)} m`); assert.ok(of(r.events, 'ladder-up').length, show(r.events));
  }
});
test('raiders wait 3 to 8 m from the planned breach, off the wall foot, off their engines, out of the line of fire', () => {
  const crowd = [G('footman', 7), G('axeman', 2), G('shield', 2), G('captain'), G('bowman', 2)]; for (const [type, x, z] of [['catapult', 1, 10], ['catapult', -6, 9], ['ballista', 0, 10]] as const) {
    const b = bp(stones(4), 13); for (const x of [-1.5, 1.5]) man(b, 'archer', x, -5); let wait = 0, band = 0, foot = 0, on = 0, lane = 0, n = 0; run(b, yard(crowd, { duration: 40, engines: [{ id: `${type}-1`, type, x, z, t: 0 }] as never }), {}, s => {
      if (timeOf(s.tick) < 2 || s.tick % 6) return; const W = s.units.war, e = s.pos(s.engines.list[0].b), L = s.engines.lanes().filter(l => l.side === 'raid'); for (const u of s.units.raiders) {
        if (!able(u) || u.engine) continue; n++; if (u.y > 1.6 && Math.hypot(u.x - e[0], u.z - e[2]) < 1.6) on++; if (L.some(l => Math.hypot(u.x - l.to[0], u.z - l.to[2]) < 2.5)) lane++; if (u.mem.job !== 'muster' || !still(u)) continue;
        wait++; const d = Math.hypot(u.x - W.plan.x, u.z - W.plan.z), c = s.nav.cell(u.x, u.z); if (d >= 3 && d <= 8) band++; if (c >= 0 && W.wall[c] < 3) foot++;
      }
    }); said.push(`${type} at ${x}: ${((100 * band) / wait).toFixed(0)}% of waiting in the band, wall foot ${((100 * foot) / n).toFixed(2)}%`); assert.ok(wait > 500 && band / wait > 0.8, `${type} ${x}: ${band} of ${wait}`); assert.ok(foot / n < 0.01, `foot ${foot} of ${n}`); assert.equal(on, 0, 'on the engine'); assert.equal(lane, 0, 'in the line of fire');
  }
});
test('nobody comes in on top of a loaded engine, so its first stone hits none of its own', () => {
  const crowd = [G('footman', 7), G('axeman', 2), G('shield', 2), G('captain'), G('bowman', 2)]; for (const k of [0, 13, 26, 52]) { const r = run(bp(stones(4), k), yard(crowd, { duration: 12, engines: [{ id: 'catapult-1', type: 'catapult', x: 1, z: 10, t: 0 }] as never })); assert.ok(of(r.events, 'impact').length, 'it shot'); assert.deepEqual(r.events.filter(e => ['fall', 'hurt', 'down'].includes(e.type) && /^boulder/.test(e.other ?? '') && !/^(stone|bell|frame)/.test(e.id)).map(e => `${e.id} ${e.inferred}`), [], `seed +${k}`); }
});
test('a stone or an arrow that only just misses costs nerve, once each, and a far one costs none', () => {
  const s = new Simulation(RAPIER, bp([]), yard([])), u = s.units.recruit('footman', 0, 4), go = (n: number) => { const b = u.stress; for (let i = 0; i < n; i++) s.step(); return u.stress - b; }; go(120); u.hold = 9999; u.stress = 0;
  s.boulder([u.x + 4, 6, u.z], [0, -6, 0], 150, 'home'); assert.ok(go(60) <= 0, 'too far off'); s.boulder([u.x + 1.5, 6, u.z], [0, -6, 0], 150, 'home'); const stone = go(60); s.shots.loose('archer-1', 'home', [u.x + 0.6, 3, u.z - 8], [0, -2, 30]); const arrow = go(40);
  assert.ok(stone > 0.1 && stone < 0.3, `stone ${stone}`); assert.ok(arrow > 0.01 && arrow < 0.06, `arrow ${arrow}`); assert.equal(u.hp, u.maxHp); s.free();
});
test('a sally goes for the raider or the engine it was sent after', () => {
  for (const target of ['footman-2', 'catapult-1']) {
    const b = man(bp(posts().filter((_, i) => i > 1)), 'guard', -1, -4), r = run(b, yard([{ t: 0, count: 3 }], { duration: 16, engines: [{ id: 'catapult-1', type: 'catapult', x: 3, z: 10, t: 0, crew: 0 }] as never }), {}, s => {
      for (const u of s.units.raiders) { u.hp = u.maxHp; u.stress = 0; if (/^footman/.test(u.id) && able(u)) { u.hold = 5; const i = +u.id.slice(-1) - 1; u.b.rb.setTranslation({ x: [-4, 4, 0][i], y: u.y, z: [8, 6, 12][i] }, true); } } for (const u of s.units.home) u.hp = u.maxHp; if (s.tick === 200) { s.command({ type: 'target', id: target }); s.command({ type: 'sally', on: true }); }
    }), out = of(r.events, 'sally', 'guard'); assert.equal(out[0]?.other, target, show(r.events)); const g = r.sim.units.home[0], hit = target === 'footman-2' ? of(r.events, 'hurt', target).some(e => e.other === g.id) : of(r.events, 'hurt', target).length > 0 || g.state === 'sally'; assert.ok(hit, `${g.state} ${g.reason}`);
  }
});
test('an archer walks off a burning deck board while the next one is whole', () => {
  const b = D('timber', [...row('post', 7, -2.325, 0.775, -1), ...row('plank', 2, -1.26, 2.52, -1)]); man(b, 'archer', -1.2, -1, 2.7); const s = new Simulation(RAPIER, b, yard([])); for (let i = 0; i < 150; i++) s.step(); const u = s.units.home[0], x = u.x; assert.ok(s.units.feet(u) > 2); s.body('plank-1')!.fire = 0.4; for (let i = 0; i < 120; i++) s.step(); assert.ok(u.x > x + 1.5 && s.units.feet(u) > 2 && u.hp > 0, `${u.x} ${u.y} hp ${u.hp} ${u.reason}`); s.free();
});
test('a replay with the recorded orders ends the same way, with everybody in the same place', () => {
  const go = (script?: { tick: number; cmd: Command }[]) => {
    const b = bp(posts()); for (const x of [-1.5, 1.5]) man(b, 'archer', x, -5); man(b, 'guard', 0, -4); const s = new Simulation(RAPIER, b, yard([G('axeman', 3), G('shield', 2), { t: 0, count: 4 }, G('ladder', 2)], { duration: 35, engines: [{ id: 'catapult-1', type: 'catapult', x: 1, z: 10, t: 0 }] as never }), { script }), orders: { tick: number; cmd: Command }[] = [], ev: SimEvent[] = [];
    while (!s.ended) { if (!script) { if (s.tick === 200) s.command({ type: 'target', id: 'axeman-2' }); if (s.tick === 333) s.command({ type: 'fire', on: true }); if (s.tick === 700) s.command({ type: 'stance', stance: 'back' }); if (s.tick === 1100) { s.command({ type: 'stance', stance: 'hold' }); s.command({ type: 'sally', on: true }); } } s.step(); const d = s.drain(); orders.push(...d.commands); ev.push(...d.events); }
    const end = { result: s.result, ev: show(ev), at: s.bodies.map(b => [b.id, b.gone, ...(b.gone ? [] : s.pos(b))].join()) }; s.free(); return { orders, end };
  }, live = go(), again = go(live.orders), idle = go([]); assert.equal(live.orders.length, 5); assert.deepEqual(again.orders, live.orders); assert.deepEqual(again.end, live.end); assert.notDeepEqual(idle.end.at, live.end.at, 'the orders made a difference');
});
test('same siege, same story, with a reason and a pose for everything', () => {
  const go = () => { const b = bp(posts()); man(b, 'archer', 0, -5); man(b, 'guard', 1, -4); man(b, 'mason', -1, -4.5); const trace: string[] = []; let jump = 0; const last = new Map<string, number[]>(), r = run(b, yard([G('axeman', 3), G('ladder', 2), G('bowman', 2), G('captain'), G('shield', 2), { t: 0, count: 5 }], { duration: 40 }), {}, s => { for (const u of s.units.list) { if (u.b.gone) continue; assert.ok(u.poseT >= 0 && u.poseT <= 1 && u.pose <= Math.max(...Object.values(ANIM))); if (able(u) && s.tick > SETTLE + 2 && u.state !== 'climb') { const p = last.get(u.id); if (p) jump = Math.max(jump, Math.hypot(u.x - p[0], u.z - p[1])); assert.ok(u.reason, `${u.id} ${u.state}`); } last.set(u.id, [u.x, u.z]); } if (s.tick % 60 === 0) trace.push(s.units.list.map(u => `${u.id} ${u.state} ${u.x} ${u.z} ${u.reason}`).join()); }); return { trace: trace.join('\n') + show(r.events), jump }; }, a = go(), b = go(); assert.equal(a.trace, b.trace); assert.ok(a.jump < 0.2, `${a.jump}`);
});
test('forty people and four hundred pieces: thinking costs under 1.5 ms a tick', () => {
  const b = D('sandbox', [...[0, 1, 2, 3, 4].flatMap(() => [-2.4, -3.2].flatMap(z => row('stone', 36, -9.4, 0.53, z, 90))), ...row('post', 24, -9, 0.78, 0)]); for (const x of [-6, -3, 0, 3, 6]) man(b, 'archer', x, -4.6); for (const x of [-4, 4]) man(b, 'guard', x, -4.2); man(b, 'mason', 0, -5);
  const s = new Simulation(RAPIER, b, yard([G('footman', 14), G('axeman', 6), G('shield', 4), G('bowman', 4), G('captain'), G('ladder', 3)], { terrain: [], duration: 60 })), U = s.units; let ms = 0, n = 0; for (const k of ['before', 'after'] as const) { const f = U[k].bind(U); U[k] = () => { const t = performance.now(); f(); if (s.tick > 120) ms += performance.now() - t; }; } while (timeOf(s.tick) < 20 && !s.ended) { s.step(); if (s.tick > 120) n++; }
  said.push(`${U.list.length} people, ${b.pieces.length} pieces: people cost ${(ms / n).toFixed(2)} ms a tick`); assert.ok(b.pieces.length >= 380 && U.list.length >= 40); assert.ok(ms / n < 1.5, `${ms / n}`); s.free();
});
test('a bad leg slows the walk, a bad arm slows the blow, and every wound is told once', () => {
  const walk = (wounds: Scar[]) => { const s = new Simulation(RAPIER, bp([]), yard([], { duration: 30 })), u = s.units.recruit('footman', 0, 12); for (let i = 0; i < 60; i++) s.step(); u.limp = limpOf(wounds); const z = u.z; for (let i = 0; i < 180; i++) s.step(); const d = z - u.z; s.free(); return d; };
  const fit = walk([]), one = walk([{ part: 'legL', how: 'arrow' }]), two = walk([{ part: 'legL', how: 'arrow' }, { part: 'legR', how: 'cut' }]); said.push(`3 s of walking: ${fit.toFixed(1)} m fit, ${one.toFixed(1)} m on one bad leg, ${two.toFixed(1)} m on two`); assert.ok(one < fit * 0.8 && two < one * 0.9 && two > 1, `${fit} ${one} ${two}`);
  const blows = (grip: number) => { const s = new Simulation(RAPIER, bp([]), yard([])), u = s.units.recruit('footman', 0, 4); let n = 0; u.grip = grip; for (let i = 0; i < 600; i++) { s.tick++; s.units.swing(u, 60, 1, () => n++); } s.free(); return n; }; assert.equal(blows(1), 10); assert.ok(blows(gripOf([{ part: 'armR', how: 'cut' }], false)) <= 6);
  const s = new Simulation(RAPIER, bp([]), yard([])), u = s.units.recruit('shield', 0, 4); for (let i = 0; i < 3; i++) s.step(); u.yaw = Math.PI; s.drain(); s.units.blocked(u, 'archer-1', [0, 0, 1]); s.units.arrow(u.b, [0, 0, -1], 'archer-1', 'Arrow'); const w = s.drain().wounds; assert.deepEqual(w.map(x => x.part === 'shield'), [true, false]); assert.ok(Math.abs(Math.abs(w[0].yaw) - Math.PI) < 0.1 && Math.abs(w[1].yaw) < 0.1, 'from the front, then from behind'); assert.equal(u.wounds.length, 1);
  s.units.hurt(u, 99, 'pit-1', 'Fell'); assert.equal(s.drain().wounds.length, 0, 'a pit leaves no wound'); s.free();
  const n: Record<string, number> = {}; for (let i = 0; i < 1000; i++) { const p = pickPart('arrow', s.rand(i, 1), s.rand(i, 2)); n[p] = (n[p] ?? 0) + 1; } assert.equal(Object.keys(n).length, 6); assert.ok(n.legL > 100 && n.armR > 80 && n.body < 400, JSON.stringify(n));
});
