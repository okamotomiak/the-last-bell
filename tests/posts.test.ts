// Defenders need posts: archers on the castle, guards on it or by a gate, masons beside it. Sandbox stays free.
import assert from 'node:assert/strict';
import test from 'node:test';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { unitError, surfaceAt, type Piece, type Unit, type Scenario } from '../src/sim/model.ts';
const s: Scenario = { ...SCENARIOS.timber, build: { x0: -8, x1: 8, z0: -5, z1: 6 }, moats: [], posts: true, terrain: [{ c: [6, 1, 0], h: [1, 1, 1] }] }; // a 2 m rock at x 6
const P = (id: string, kind: Piece['kind'], x: number, y: number, z: number): Piece => ({ id, kind, x, y, z, yaw: 0, roll: 0 } as Piece);
const deck = [P('post-1', 'post', -1, 1.2, 0), P('post-2', 'post', 1, 1.2, 0), P('plank-1', 'plank', 0, 2.47, 0)];
const at = (kind: Unit['kind'], x: number, z: number, pieces: Piece[] = []): Unit => ({ id: `${kind}-1`, kind, x, y: surfaceAt(x, z, pieces, s.terrain), z, yaw: 0 });
test('archers stand on what you built, at least 1 m up', () => {
  assert.match(unitError(at('archer', 0, 0), [], [], s)!, /Archers shoot from the castle/);
  assert.match(unitError(at('archer', 6, 0), [], [], s)!, /Archers shoot from the castle/, 'bare rock is not a post');
  assert.equal(unitError(at('archer', 0, 0, deck), deck, [], s), null);
  const stone = [P('stone-1', 'stone', 0, 0.25, 0)];
  assert.match(unitError(at('archer', 0, 0, stone), stone, [], s)!, /Archers/, 'half a metre is not a wall');
});
test('a hanging trap or its cargo is not a castle post, even above a wall', () => {
  const suspended = { ...deck[2], y: 3.3, sling: { left: 'post-1', right: 'post-2' } };
  const cargo = { ...P('stone-1', 'stone', 0, 3.65, 0), cargo: suspended.id };
  for (const parts of [[...deck.slice(0, 2), suspended], [...deck.slice(0, 2), suspended, cargo]]) {
    assert.match(unitError(at('archer', 0, 0, parts), parts, [], s)!, /Archers shoot from the castle/);
  }
});
test('a step block is not a post', () => {
  const st = [P('steps-1', 'steps', 0, 0.6, 0)];
  assert.match(unitError(at('archer', 0, 0.4, st), st, [], s) ?? '', /Archers shoot from the castle/);
  assert.match(unitError(at('guard', 0, 0.4, st), st, [], s) ?? '', /Guards hold the walls/);
});
test('guards hold the walls or a gate', () => {
  assert.match(unitError(at('guard', 0, 3), [], [], s)!, /Guards hold the walls or a gate/);
  assert.equal(unitError(at('guard', 0, 0, deck), deck, [], s), null);
  const gate = [P('gate-1', 'gate', 0, 1.1, 0)];
  assert.equal(unitError(at('guard', 0, 1.5), gate, [], s), null);
  assert.match(unitError(at('guard', 0, 4.5), gate, [], s)!, /Guards/);
});
test('masons work beside the castle', () => {
  const stone = [P('stone-1', 'stone', 0, 0.25, 0)];
  assert.equal(unitError(at('mason', 0, 1.5), stone, [], s), null);
  assert.match(unitError(at('mason', 0, 4), stone, [], s)!, /Masons work beside the castle/);
});
test('yards without the rule stay free', () => assert.equal(unitError(at('archer', 0, 0), [], [], { ...s, posts: false }), null));
test('a guard beside the bell slows a hold to a third, where defenders need posts', async () => {
  const { yard, man, D, run } = await import('./people.lab.ts'), { able } = await import('../src/sim/units.ts');
  // the most hold time any raider gains in one tick while a guard stands within arm's reach of it
  const go = (posts: boolean) => {
    const b = D('timber', []), y = yard([{ t: 0, count: 12 }], { duration: 25, posts }); let most = 0; const last = new Map<string, number>();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) man(b, 'guard', y.bell[0] + dx, y.bell[2] + dz);
    run(b, y, {}, sim => { const L = sim.units.list, home = L.filter((g: any) => g.side === 'home');
      for (const u of L.filter((o: any) => o.side === 'raid')) { const was = last.get(u.id) ?? 0; last.set(u.id, u.cap);
        if (u.cap > was && home.some((g: any) => able(g) && Math.hypot(g.x - u.x, g.z - u.z) < 1)) most = Math.max(most, u.cap - was); } });
    return most;
  };
  assert.equal(go(false), 0, 'older yards: nobody gains hold time beside a guard');
  const step = go(true); assert.ok(step > 0 && step < 0.6 / 60, `with posts the hold goes on at a third of the speed (${step})`);
});
test('campaign: nobody holds open ground or bare rock without something built', async () => {
  const { CAMPAIGN } = await import('../src/sim/campaign.ts');
  for (const c of Object.values(CAMPAIGN).filter(c => c.posts)) for (let x = Math.ceil(c.build.x0); x <= c.build.x1; x++) for (let z = Math.ceil(c.build.z0); z <= c.build.z1; z++) {
    if (c.terrain.some(t => (t.as || t.post) && Math.abs(x - t.c[0]) <= t.h[0] + 0.3 && Math.abs(z - t.c[2]) <= t.h[2] + 0.3)) continue; // towers that come built
    for (const kind of ['archer', 'guard'] as const) assert.ok(unitError({ id: `${kind}-1`, kind, x, y: surfaceAt(x, z, [], c.terrain), z, yaw: 0 }, [], [], c), `${c.name} ${kind} at ${x}, ${z}`);
  }
});
test('raiders pull a loose pile out from under an archer, but a braced deck holds', async () => {
  const { yard, man, D, run } = await import('./people.lab.ts'), { timber } = await import('../src/sim/fortifications.ts');
  const pile = [['stone', 0, -1.5], ['stone', 0, -1.5]] as const, wall = timber(4, true, true).parts.map(([k, x, z, yaw, roll]) => [k, x, z - 1.5, yaw, roll]);
  const up = (puts: readonly (readonly unknown[])[], posts: boolean) => {
    const b = D('timber', puts as never), y = yard([{ t: 0, count: 6 }], { duration: 30, posts });
    man(b, 'archer', 0.3, -1.5, surfaceAt(0.3, -1.5, b.pieces, y.terrain)); b.units[0].hp = 999;
    const r = run(b, y), a = r.sim.units.home[0]; return a.state !== 'down' && r.sim.units.feet(a) > 0.9;
  };
  assert.equal(up(pile, false), true, 'older yards: raiders leave the pile alone');
  assert.equal(up(pile, true), false, 'with posts: the pile is pulled out from under the archer');
  assert.equal(up(wall, true), true, 'with posts: a tied, braced deck holds');
});
test('an archer behind timber shields at the edge of the deck is hit at most half as often, with posts or without', async () => {
  const { yard, man, D, run } = await import('./people.lab.ts'), { timber } = await import('../src/sim/fortifications.ts');
  const wall = timber(4, true, true).parts.map(([k, x, z, yaw, roll]) => [k, x, z - 1.5, yaw, roll]), shields = [['merlon', -0.75, -1.23], ['merlon', 0.75, -1.23]];
  const hits = (puts: unknown[], posts = true) => {
    const b = D('timber', puts as never), y = yard([{ t: 0, count: 6, type: 'bowman' }], { duration: 30, posts });
    man(b, 'archer', 0, -1.67, surfaceAt(0, -1.67, b.pieces, y.terrain)); b.units[0].hp = 999;
    const a = run(b, y).sim.units.home[0]; return 999 - a.hp;
  };
  for (const posts of [true, false]) {
    const open = hits(wall, posts), covered = hits([...wall, ...shields], posts);
    assert.ok(open >= 4, `in the open the archer is hit (${open})`);
    assert.ok(covered <= open / 2, `behind shields at most half as often (${covered} vs ${open})`);
  }
});
