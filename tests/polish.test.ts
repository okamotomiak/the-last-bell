import assert from 'node:assert/strict';
import test from 'node:test';
import { cost } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { extension, extendible } from '../src/game/extension.ts';
import { place } from '../src/game/editing.ts';
import { useGame } from '../src/game/store.ts';
import { onControl, typing } from '../src/game/keys.ts';
import { cutInset, strainPulse } from '../src/game/view/response.ts';
import { indexOf, newRecording } from '../src/game/recording.ts';
import { defaults, treatment } from '../src/game/trials.ts';

const yard = SCENARIOS.timber, bp = yard.starter, end = bp.pieces[4];

test('one wall edit charges its exact quote, with ties, and one undo and redo restore everything', () => {
  const { run, tag } = extension(end, 0, 3.1, bp, yard, 'iron')!;
  assert.equal(tag.error, null);
  assert.equal(run.length, 4);
  const g = useGame.getState;
  g().set({ bp, sid: 'timber', past: [], future: [] });
  g().edit(place(run, yard, 'iron'));
  const after = g().bp;
  assert.equal(after.fastenings.length, bp.fastenings.length + 4);
  assert.equal(tag.fees, 8);
  assert.equal(tag.compare, 'Rope −4');
  assert.equal(tag.total, (cost(after) - cost(bp)) + ' credits');
  assert.equal(tag.left, yard.budget! - cost(after));
  assert.equal(g().past.length, 1);
  g().undo();
  assert.deepEqual(g().bp, bp);
  g().redo();
  assert.deepEqual(g().bp, after);
});

test('an extension quotes the whole run, locates the first bad piece, and skips gates', () => {
  const over = extension(end, 0, 3.1, bp, { ...yard, budget: cost(bp)+11 }, 'rope')!;
  assert.equal(over.tag.total, '20 credits');
  assert.equal(over.run.findIndex(x => x.error), 2);
  assert.match(over.tag.error!, /Piece 3/);
  const outside = extension(end, 0, 7, bp, yard, 'rope')!;
  assert.match(outside.tag.error!, /build area/i);
  assert.equal(extendible({ ...end, kind: 'gate' }), false);
  assert.equal(extension(end, 0, 0, bp, yard, 'rope'), null);
});

test('native input and editable focus take precedence over game keys', () => {
  const el = (name: string) => ({ closest: (s: string) => s.split(',').includes(name) ? {} : null }) as Element;
  for (const name of ['input','select','textarea','[role=slider]','[role=textbox]']) assert.ok(typing(el(name)));
  assert.ok(onControl(el('button')));
  assert.ok(!onControl(el('canvas')));
  assert.ok(!typing(el('body')));
});

test('the replay clock alone controls fracture, strain and old char after rewinding', () => {
  const rec = newRecording(1, bp, yard);
  const ix = indexOf(rec);
  ix.fires.set('post-1', [[120, 360]]);
  const at = (n: number) => [strainPulse(n-100), cutInset(.3,.4,n-120), ix.scorch('post-1', n)];
  const sample = at(111);
  assert.ok(sample[0] > .8);
  assert.ok(at(400)[2] > 0);
  assert.equal(at(40)[0], 0);
  assert.equal(at(40)[2], 0);
  assert.deepEqual(at(111), sample);
  assert.ok(at(121)[1] < .3 / 2);
  assert.equal(defaults, 'BBABBB');
  assert.ok([0,1,2,3,4,5].every(i => !treatment(i)));
});
