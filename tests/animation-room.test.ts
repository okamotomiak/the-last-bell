// The animation room (?animations): every move of every unit makes a recording that can be played, and a note finds its way back to the same moment.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import { Simulation } from '../src/sim/sim.ts';
import { HZ, STRIDE } from '../src/sim/tune.ts';
import { FIGHTERS } from '../src/sim/roster.ts';
import { headTick } from '../src/game/recording.ts';
import { ACTORS, actorOf, movesOf, record, span } from '../src/game/view/moves.ts';
import { breach, example, versus } from '../src/game/view/fights.ts';
import { asText, query, readSpot, type Note } from '../src/game/view/animationNotes.ts';

test('every fighter of the game is in the animation room, each with a battle from the field guide', () => {
  assert.deepEqual(FIGHTERS.filter(f => !actorOf(f)), []);
  assert.deepEqual(ACTORS.filter(a => !example(a.id)).map(a => a.id), []);
  assert.equal(new Set(ACTORS.map(a => a.id)).size, ACTORS.length);
});
test('every move has the one it is about in it, for as long as it is shown', () => {
  for (const a of ACTORS) {
    const all = movesOf(a.id); assert.ok(all.length, a.id); assert.equal(new Set(all.map(m => m.id)).size, all.length, `${a.id} has two moves by one name`); assert.equal(new Set(all.map(m => m.name)).size, all.length, `${a.id} has two moves that read the same`);
    for (const m of all) {
      const r = record(m), [from, to] = span(m), b = r.bodies.find(b => b.type === a.type && (b.kind === 'unit' || b.kind === 'engine')), who = `${a.id} ${m.id}`;
      assert.ok(b, `nobody in ${who}`); assert.ok(to - from > HZ / 2, `${who} is over too soon`); assert.ok(headTick(r) > to, `${who} ends before it is shown`);
      for (const f of r.frames) assert.ok(f.xf.subarray(b.slot * STRIDE, (b.slot + 1) * STRIDE).every(Number.isFinite), who);
    }
  }
});
test('a battle stands both sides up', () => {
  const b = versus('troll', 2, 'pikeman', 5, 3); assert.equal(b.blueprint.units!.length, 2); assert.deepEqual(b.scenario.groups.map(g => [g.type, g.count]), [['pikeman', 5]]); assert.equal(b.scenario.seed, 3);
});
test('a raider alone breaks through a wall: a siege giant tears a post out of it', async () => {
  await RAPIER.init(); const b = breach('siegeGiant', 'breach-timber'); assert.equal(b.blueprint.pieces.length, 9); assert.ok(b.blueprint.fastenings.length);
  const s = new Simulation(RAPIER, b.blueprint, b.scenario, b.options); try { while (s.tick < b.end * HZ && !s.ended) s.step(); assert.ok(s.drains().some(d => d.events.some(e => e.uproots))); } finally { s.free(); }
  assert.deepEqual(readSpot('?animations&unit=siegeGiant&move=breach-stone').spot, { unit: 'siegeGiant', move: 'breach-stone' });
});
test('the address of a note shows the same moment again, and nonsense shows the first unit', () => {
  const n: Note = { id: 1, spot: { unit: 'troll', move: 'fight', foe: 'pikeman', many: 1, foes: 3, seed: 2 }, t: 1.25, cam: [1, 2, 3, 0, 1, 0], follow: false, text: 'Slower.' };
  assert.deepEqual(readSpot(`?${query(n.spot, n.t, n.cam, n.follow)}`), { spot: n.spot, t: n.t, cam: n.cam, follow: false });
  assert.match(asText([n]), /Troll: battle, 1 against 3 Pikeman, at 1\.25 s\n {3}Slower\./);
  const odd = readSpot('?animations&unit=nobody&move=none&t=x&cam=1,2'); assert.equal(odd.spot.unit, 'guard'); assert.equal(odd.t, undefined); assert.equal(odd.cam, undefined);
});
