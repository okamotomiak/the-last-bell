// Stage editor: the rules for rock blocks and the custom ground. Run: node --experimental-strip-types --test tests/stage.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { ROCKS, bellOn, fitRock, moveRock, newRock, readRocks, sizeRock } from '../src/game/ground.ts';
import type { Box } from '../src/sim/model.ts';

const room = { yard: { x0: -10, x1: 10, z0: -10, z1: 11 }, entry: { x0: -7, x1: 7, z0: 8, z1: 11 } };
const rock = (x: number, z: number, w = 2, tall = 1, d = 2): Box => ({ c: [x, tall / 2, z], h: [w / 2, tall / 2, d / 2] });

test('a rock that fits is kept as it is', () => {
  assert.deepEqual(fitRock(rock(0, 0), room), rock(0, 0));
});
test('a rock stands on the floor, whatever height it was saved at', () => {
  assert.equal(fitRock({ c: [0, 3, 0], h: [1, 0.5, 1] }, room)!.c[1], 0.5);
});
test('an oversized rock shrinks to the limits', () => {
  const b = fitRock(rock(0, -3, 40, 9, 40), room)!;
  assert.equal(b.h[0] * 2, ROCKS.wide[1]); assert.equal(b.h[1] * 2, ROCKS.tall[1]);
  assert(b.c[2] + b.h[2] <= room.entry.z0 - ROCKS.gap + 1e-9, 'clear of the entry');
});
test('a rock in the entry strip is pushed back out of it', () => {
  const b = fitRock(rock(0, 9.5), room)!;
  assert.equal(b.c[2] + b.h[2], room.entry.z0 - ROCKS.gap);
});
test('a rock past the yard edge is pulled inside', () => {
  const b = fitRock(rock(11, 0), room)!;
  assert.equal(b.c[0] + b.h[0], room.yard.x1);
});
test('anything that is not a box is dropped, and only 24 rocks are read', () => {
  assert.equal(fitRock({ c: [0, 0], h: [1, 1, 1] }, room), null);
  assert.equal(fitRock({ c: [0, NaN, 0], h: [1, 1, 1] }, room), null);
  assert.equal(fitRock('rock', room), null);
  assert.equal(readRocks(Array.from({ length: 30 }, (_, i) => rock(-8 + (i % 8) * 2, -8 + Math.floor(i / 8) * 3)), room).length, ROCKS.max);
  assert.deepEqual(readRocks(undefined, room), []);
});
test('moving snaps to a quarter metre and stays in the yard', () => {
  const b = moveRock(rock(0, 0), 1.13, -2.38, room);
  assert.deepEqual([b.c[0], b.c[2]], [1.25, -2.5]);
  assert.equal(moveRock(rock(0, 0), 50, 0, room).c[0], 9);
});
test('resizing goes in quarter metres and keeps the rock on the floor', () => {
  const up = sizeRock(rock(0, 0), 1, 0.25, room);
  assert.equal(up.h[1] * 2, 1.25); assert.equal(up.c[1], up.h[1]);
  assert.equal(sizeRock(rock(0, 0, 0.5), 0, -0.25, room).h[0] * 2, ROCKS.wide[0]);
});
test('a new rock is 2 by 2 by 1 metres where it is asked for', () => {
  assert.deepEqual(newRock(3.1, 2.9, room), rock(3, 3));
});
test('the bell sits on the highest rock under it', () => {
  assert.deepEqual(bellOn([0, 0, -7.5], [rock(0, -7, 4, 1.5), rock(0, -7, 2, 0.5), rock(5, 0, 2, 4)]), [0, 1.5, -7.5]);
  assert.deepEqual(bellOn([0, 0, -7.5], []), [0, 0, -7.5]);
});
