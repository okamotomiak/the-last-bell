import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { footError, runError, runIssue, type Blueprint, type Piece } from '../src/sim/model.ts';
import { withGear } from '../src/sim/fittings.ts';
import { members, shift } from '../src/game/groups.ts';
import { removePiece } from '../src/game/editing.ts';
import { previewTrap } from '../src/game/trapPlans.ts';

const sc = { ...SCENARIOS.sandbox, terrain: [], budget: null };
const empty: Blueprint = { ...sc.starter, pieces: [], fastenings: [], units: [] };
const plate = (y: number): Piece => withGear({ id: 'plank-1', kind: 'plank', x: 0, y, z: 2, yaw: 0 }, 'plate');
const post: Piece = { id: 'post-1', kind: 'post', x: 0, y: .7, z: 0, yaw: 0, cut: [.24, 1.4, .24] };
const step = .045 + .025; // half its thickness, and one step of the workshop

test('A plate drawn one workshop step up still starts after its trap is moved or turned', () => {
  const plan = { name: 'Plate', workshop: true as const, resetAfterRaid: true as const, pieces: [post, plate(step - 1e-6)], fastenings: [] };
  const put = previewTrap(plan, { x: 0, z: 0, yaw: 0 }, empty, sc);
  assert.equal(put.error, null);
  let bp = put.next;
  assert.equal(runError(bp, sc), null);
  for (const by of [{ dx: .25 }, { dz: -.75 }, { yaw: 90 }, { yaw: 45, dx: 1 }]) {
    const ghosts = shift(members(bp.pieces[0].id, bp), by, bp, sc);
    assert.equal(ghosts[0].error, null);
    bp = ghosts[0].assembly!.next;
    assert.equal(runError(bp, sc), null, JSON.stringify(by));
  }
});

test('The same step is allowed above a deck, and a plate in the air is not', () => {
  const deck: Piece = { id: 'plank-2', kind: 'plank', cut: [3, .14, 3], x: 0, y: .5, z: 2, yaw: 0 };
  assert.equal(footError(plate(.57 + step), [deck], []), null);
  assert.equal(footError(plate(step), [], []), null);
  assert.ok(footError(plate(.045 + .05), [], []));
  assert.ok(footError(plate(.57 + .045 + .05), [deck], []));
});

test('A loose plate is named, and taking it away lets the siege start', () => {
  const bp = { ...empty, pieces: [post, plate(1)] };
  assert.deepEqual(runIssue(bp, sc), { error: 'Rest the plate on ground or a support', id: 'plank-1', loose: true });
  assert.equal(runIssue(removePiece('plank-1', sc)(bp), sc), null);
});

test('A trap cannot be moved off the deck that carries its plate, but one that is loose already can be moved', () => {
  const deck: Piece = { id: 'plank-2', kind: 'plank', cut: [1, .14, 1], x: 0, y: .07, z: 2, yaw: 0 };
  const low: Piece = { ...post, assembly: 'rig-1' }, on: Piece = { ...plate(.14 + .045), assembly: 'rig-1' };
  const bp = { ...empty, pieces: [low, deck, on] };
  assert.equal(runError(bp, sc), null);
  const [g] = shift(['post-1', 'plank-1'], { dx: 4 }, bp, sc);
  assert.ok(g.error);
  const loose = { ...bp, pieces: [low, on] };
  assert.ok(runError(loose, sc));
  assert.equal(shift(['post-1', 'plank-1'], { dx: 4 }, loose, sc)[0].error, null);
  const [one] = shift(['plank-1'], { dx: .25 }, loose, sc);
  assert.equal(runError(one.assembly!.next, sc), null, 'dragged alone, it comes down to the ground');
});
