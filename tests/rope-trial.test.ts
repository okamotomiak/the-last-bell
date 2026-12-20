import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { place, suspensionPreview } from '../src/game/editing.ts';
import { ropeTrial } from '../src/game/ropeTrial.ts';
import { plan } from '../src/sim/layout.ts';
import { pieceQ } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { hungPiece } from '../src/sim/suspension.ts';

const site = SCENARIOS.sandbox;

test('preview cuts only the chosen cable and samples the actual beam pose in editor axes', () => {
  const bp = plan(
    site,
    [
      ['post', -2, 1],
      ['post', 2, 1],
      ['beam', 0, 1, 28],
    ],
    null,
    [['archer', 0, 1]],
  );
  for (const post of bp.pieces.slice(0, 2)) Object.assign(post, { tree: true, y: 2.4 });
  const beam = bp.pieces[2];
  beam.y = 2.8;
  bp.fastenings = [-1, 1].map((sign, i) => ({
    a: beam.id,
    b: bp.pieces[i].id,
    id: 'rope-' + i,
    kind: 'rope',
    cable: { a: [sign, 0.12, 0], b: [0, 1.9, 0] },
  }));
  const input = { bp, site: { ...site, groups: [{ t: 0, count: 12 }] }, id: 'rope-0' };
  const saved = structuredClone(input);
  const trial = ropeTrial(RAPIER, input);
  assert.deepEqual(input, saved);
  assert.deepEqual(trial, ropeTrial(RAPIER, { bp: { ...bp, units: [] }, site: { ...site, groups: [] }, id: input.id }));
  assert.equal(trial.fps, 20);
  assert.equal(trial.frames.length, 71);
  assert.equal(trial.releaseFrame, 30);
  const pose = (i: number) => trial.frames[i].pieces.find((p) => p.id === beam.id)!;
  const expected = pieceQ(beam);
  assert.ok(Math.abs(pose(0).q.reduce((sum, n, i) => sum + n * expected[i], 0)) > 0.9999);
  assert.ok(pose(30).centre[1] - pose(45).centre[1] > 0.5);
  assert.ok(
    trial.frames.every((frame, i) => (i < 30 ? !frame.gone.length : frame.gone.length === 1 && frame.gone[0] === input.id)),
  );
  assert.match(trial.note, /dropped/);
});

test('a loose rear post can release a swing before the planned cut', () => {
  const bp = plan(
    site,
    [
      ['post', -2.25, 2.5],
      ['post', 2.25, 2.5],
      ['post', 0, -2.4],
    ],
    null,
  );
  const [left, right, rear] = bp.pieces;
  for (const tree of [left, right]) Object.assign(tree, { tree: true, y: 2.4 });
  Object.assign(rear, { postHeight: 4.8, y: 2.4 });
  const beam = hungPiece('beam-1', 'beam', left, right, 62, 0.94, site.terrain);
  beam.sling!.rear = rear.id;
  const trap = place(suspensionPreview([beam], bp, site), site)(bp);
  const id = trap.fastenings[0].id;
  const trial = ropeTrial(RAPIER, { bp: trap, site, id });
  assert.ok(trial.releaseFrame > 0 && trial.releaseFrame < 30);
  assert.equal(
    trial.releaseFrame,
    trial.frames.findIndex((frame) => frame.gone.includes(id)),
  );
  assert.match(trial.note, /before the test cut/);
});

test('omitting a cut or choosing an iron joint leaves a steady post intact', () => {
  const bp = plan(site, [['post', 0, 0]], 'iron');
  const trial = ropeTrial(RAPIER, { bp, site });
  assert.equal(trial.releaseFrame, -1);
  assert.match(trial.note, /steady/);
  assert.ok(trial.frames.every((frame) => !frame.gone.length));
  const other = ropeTrial(RAPIER, { bp, site, id: bp.fastenings[0].id });
  assert.equal(other.releaseFrame, -1);
  assert.deepEqual(other.frames, trial.frames);
});
