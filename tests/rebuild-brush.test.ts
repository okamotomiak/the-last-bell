import test from 'node:test';
import assert from 'node:assert/strict';
import { applyResult, buy, newSurvival, parseSurvival, planRebuild, rebuild, type SurvivalState } from '../src/sim/survival.ts';
import { pieceCost, type Piece } from '../src/sim/model.ts';
import { openBrush, paint, includeSupports, useBrush, undoStroke, closeBrush } from '../src/game/rebuildBrush.ts';

const stone = (n: number, x: number, level = 0): Piece =>
  ({ kind: 'block', id: 'block-' + n, x, y: .35 + .7 * level, z: 0, yaw: 0 });
function yard() {
  const s = newSurvival('normal', 823);
  const pieces = [stone(1, 0), stone(2, 0, 1), stone(3, 1.4), stone(4, 0, 2)];
  const fastenings = [{ id: 'between', a: 'block-1', b: 'block-2', kind: 'mortar' as const }];
  return parseSurvival({ ...s, broken: { pieces, fastenings } });
}
const choose = (s: SurvivalState, ...ids: number[]) => planRebuild(s, { ids: new Set(ids.map(n => 'block-' + n)), supports: true });
const reload = (s: SurvivalState) => parseSurvival(JSON.stringify(s));

test('reload validates existing trigger cables without duplicating them on the rebuild list', () => {
  const s = yard();
  s.blueprint.pieces.push(
    { id: 'plank-1', kind: 'plank', x: -3, y: .045, z: 2, yaw: 0, cut: [1.75, .09, 1.25],
      gear: { kind: 'plate', threshold: 145, cords: [{ to: 'cable', line: true }] } },
    ...[1, 2].map(n => ({ id: 'post-' + n, kind: 'post' as const, x: -2 * n, y: 1.2, z: 4, yaw: 0 }))
  );
  s.blueprint.fastenings.push({ id: 'cable', a: 'post-1', b: 'post-2', kind: 'rope', cable: { a: [0, 1, 0], b: [0, 1, 0] } });
  const loaded = reload(s);
  assert.equal(loaded.blueprint.fastenings.length, 1);
  assert.deepEqual(loaded.broken, s.broken);
});

test('a footing chain includes its mortar, excludes the adjacent block and survives the next wave', () => {
  const s = yard(), before = JSON.stringify(s), q = choose(s, 4);
  assert.equal(JSON.stringify(s), before);
  assert.deepEqual([...q.ready].sort(), ['block-1','block-2','block-4']);
  assert.equal(q.after.blueprint.fastenings[0].id, 'between');
  assert.equal(q.total, q.lines.reduce((sum, l) => sum + l.credits, 0));
  const partial = reload(q.after);
  const next = reload(applyResult(partial, { won: true, reason: 'The bell still stands', tick: 4500,
    events: [], survey: { ...partial.blueprint, pieces: partial.blueprint.pieces.filter(p => p.id !== 'block-4') } }));
  assert.deepEqual(next.broken?.pieces.map(p => p.id).sort(), ['block-3', 'block-4']);
  assert.equal(rebuild(next).blueprint.pieces.length, 4);
});

test('moving a rebuilt footing retires its stale mortar without losing other ghosts', () => {
  const s = choose(yard(), 1).after;
  const moved = buy(s, { ...s.blueprint, pieces: [stone(1, -2)] });
  if (typeof moved === 'string') assert.fail(moved);
  const saved = reload(moved);
  assert.equal(saved.broken?.pieces.length, 3);
  assert.equal(saved.broken?.fastenings.length, 0);
});

test('a later selection buys a joint once, after both ends are rebuilt', () => {
  const first = reload(choose(yard(), 1).after);
  assert.equal(first.blueprint.fastenings.length, 0);
  const second = choose(first, 2);
  assert.equal(second.after.blueprint.fastenings.length, 1);
  assert.equal(second.after.credits, choose(yard(), 2).after.credits);
  assert.equal(second.lines.find(l => l.what === 'ties')?.n, 1);
});

test('an occupied ghost remains pending on reload, with no charge for it or the pieces above it', () => {
  const s = yard();
  s.blueprint.pieces.push(stone(5, 0));
  const loaded = reload(s), q = choose(loaded, 4);
  assert.equal(q.rejected.size, 3);
  assert.equal(q.after, loaded);
  const other = choose(loaded, 4, 3);
  assert.deepEqual([...other.ready], ['block-3']);
  assert.equal(other.total, pieceCost(stone(3, 1.4)));
  assert.equal(reload(other.after).broken?.pieces.length, 3);
});

test('empty and over-budget strokes leave the yard alone, a partial bill only funds what fits', () => {
  const s = yard();
  assert.equal(choose(s).after, s);
  const poor = { ...s, credits: 0 };
  assert.equal(choose(poor, 4).after, poor);
  const q = choose({ ...s, credits: 14 }, 4);
  assert.deepEqual([...q.ready], ['block-1']);
  assert.match(q.rejected.get('block-2')!, /credits/);
  assert.equal(q.after.credits, 0);
  assert.equal(q.left, 3);
});

test('undo is per drag, supports can be disabled and erasing a support removes the dependent choice', () => {
  openBrush(yard());
  const read = () => useBrush.getState().brush!;
  paint(new Set(['block-4']), false);
  paint(new Set(['block-3']), false, false);
  assert.equal(read().plan.ready.size, 4);
  undoStroke();
  assert.equal(read().plan.ready.size, 0);
  paint(new Set(['block-4']), false);
  includeSupports(read());
  assert.deepEqual([...read().plan.ready], ['block-4']);
  undoStroke();
  paint(new Set(['block-1']), true);
  assert.equal(read().plan.ready.size, 0);
  undoStroke();
  assert.equal(read().plan.ready.size, 3);
  closeBrush();
  assert.equal(useBrush.getState().brush, null);
});
