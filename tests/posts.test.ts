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
