import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Fog } from 'three';
import { moveTo, readSiege, SIEGE0, siegeScenario } from '../src/game/siege.ts';
import { OldCastle } from '../src/game/view/oldcastles.ts';
import { groundHeight, SKY } from '../src/game/view/world.ts';
import { CASTLES } from '../src/sim/challenges/castles.ts';
import { bays } from '../src/sim/masonry.ts';

const quiet = readSiege({ ...SIEGE0, engines: [], people: {} });
const open = (location: 'narrows' | 'lantern') => { const s = siegeScenario(moveTo(quiet, location)); return { s, castle: new OldCastle(s, true, SKY.dusk, new Fog('#888888', 20, 90), (x, z) => groundHeight(s, x, z)) }; };

test('The two old castles bring their own sky and rain to the Sandbox, and give them back', () => {
  const narrows = moveTo(quiet, 'narrows'), lantern = moveTo(narrows, 'lantern'), home = moveTo(lantern, 'yard');
  assert.deepEqual([narrows.weather.sky, narrows.weather.rain], ['storm', 0.35]);
  assert.deepEqual([lantern.weather.sky, lantern.weather.rain], ['dusk', 0]);
  assert.deepEqual(home.weather, quiet.weather);
  assert.deepEqual(narrows.weather.wind, quiet.weather.wind, 'wind moves arrows, so it stays as it was');
  assert.deepEqual(moveTo(lantern, 'frost').weather, quiet.weather);
});

test('Weather the player has set goes along to another place', () => {
  for (const weather of [{ rain: 0.6, wind: [3, 0], sky: 'day' }, { rain: 0, wind: [0, 0], sky: 'night' }] as const) {
    const own = readSiege({ ...quiet, weather });
    for (const at of ['narrows', 'lantern', 'yard'] as const) assert.deepEqual(moveTo(own, at).weather, own.weather, at);
  }
});

for (const location of ['narrows', 'lantern'] as const) test('What hangs on the walls of ' + location + ' goes with them and comes back with a replay', () => {
  const { s, castle } = open(location), all = bays(s), drawn = () => (castle.group.children[0] as unknown as { geometry: { drawRange: { count: number } } }).geometry.drawRange.count;
  const whole = drawn(), fires = castle.torches.length, hearths = castle.hearths.length;
  assert.ok(whole > 1000);
  if (location === 'narrows') assert.ok(fires >= 6); else assert.equal(hearths, all.filter((b) => b.kind === 'house').length);
  castle.standing(new Set([all.find((b) => b.kind === (location === 'narrows' ? 'tower' : 'house'))!.index]));
  assert.ok(drawn() < whole); assert.ok(castle.torches.length + castle.hearths.length < fires + hearths);
  castle.standing(new Set(all.map((b) => b.index))); assert.equal(drawn(), 0); assert.deepEqual([castle.torches.length, castle.hearths.length], [0, 0]);
  castle.standing(new Set()); assert.deepEqual([drawn(), castle.torches.length, castle.hearths.length], [whole, fires, hearths]);
  castle.dispose();
});

test('The pool in the gorge lies outside the yard, and the yard itself stays flat', () => {
  const s = CASTLES.narrows, y = s.yard;
  for (let x = y.x0; x <= y.x1; x += 2) for (let z = y.z0; z <= y.z1; z += 2) assert.ok(Math.abs(groundHeight(s, x, z)) < 0.01, `${x}, ${z}`);
  assert.ok(groundHeight(s, y.x0 - 3, 9) < 0.1, 'level where the pool is'); assert.ok(groundHeight(s, y.x0 - 9, 9) > 3, 'rock behind it'); assert.ok(groundHeight(s, y.x0 - 3, 24) > 3, 'cliff next to it');
});
