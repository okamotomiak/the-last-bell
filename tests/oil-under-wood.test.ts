import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placementError, restY, type Piece } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';

test('oil lies under raised timber, but not under low timber or stone', () => {
  const s = SCENARIOS.sandbox, x = (s.build.x0 + s.build.x1) / 2, z = s.build.z0 + 4;
  const oil: Piece = { id: 'oil-1', kind: 'oil', x, y: 0, z, yaw: 0 };
  oil.y = restY(oil, [], s.terrain);
  const over = (kind: 'plank' | 'stone', y: number): Piece => ({ id: kind + '-1', kind, x, y, z, yaw: 0 });
  assert.equal(placementError(oil, [over('plank', 1.2)], s), null);
  assert.equal(placementError(over('plank', 1.2), [oil], s), null);
  assert.match(placementError(oil, [over('plank', 0.2)], s)!, /Overlaps Deck/);
  assert.match(placementError(oil, [over('stone', 1.2)], s)!, /Overlaps/);
});
