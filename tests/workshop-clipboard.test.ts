import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bench, blank, designPlan, openDesign, workLimit } from '../src/game/designer.ts';
import { starterPlans } from '../src/game/starterPlans.ts';
import { pasteParts } from '../src/game/workshopEdits.ts';
import { validTrapPlan } from '../src/game/trapPlans.ts';
import { cost, fasteningMembers, type Blueprint, type Piece } from '../src/sim/model.ts';

function read(name: string) {
  const draft = openDesign(starterPlans().find((p) => p.plan.name === name)!.plan);
  if (typeof draft === 'string') assert.fail(draft);
  return draft;
}
function paste(source: Blueprint, parts = source.pieces, destination = source, side = false) {
  const result = pasteParts(destination, { source, ids: parts.map((p) => p.id) }, side);
  if (typeof result === 'string') assert.fail(result);
  return result;
}

test('copy two uprights and lintel without the gate, repeat and move independently', () => {
  const bp = read('Gate'), original = structuredClone(bp);
  const frame = bp.pieces.filter((p) => p.kind !== 'merlon');
  const first = paste(bp, frame);
  const second = paste(bp, frame, first.bp);
  assert.equal(first.ids.length, 3);
  assert.equal(second.bp.pieces.length, 10);
  assert.equal(new Set(second.bp.pieces.map((p) => p.id)).size, 10);
  assert.equal(new Set(second.bp.fastenings.map((f) => f.id)).size, 12);
  assert.equal(second.bp.fastenings.filter((f) => f.b === 'ground').length, 6);
  assert.notDeepEqual(first.delta, second.delta);
  for (const { bp: next, ids, delta } of [first, second]) {
    assert.ok(next.fastenings.slice(-4).every((f) => fasteningMembers(f).every((id) => ids.includes(id))));
    assert.deepEqual(next.pieces.slice(-3), frame.map((p, i) => ({ ...p, id: ids[i], x: p.x + delta[0] })));
  }
  second.bp.pieces.at(-1)!.cut![0] = 1;
  assert.deepEqual(bp, original);
  assert.equal(first.bp.pieces.at(-1)!.cut![0], frame.at(-1)!.cut![0]);
});

for (const { plan } of starterPlans()) {
  test('pasted ' + plan.name + ' keeps its own fastenings, gear, cords and cost through save and reopen', () => {
    const bp = read(plan.name);
    const { bp: next, ids, outside } = paste(bp);
    assert.equal(outside, 0);
    assert.equal(cost(next), 2 * cost(bp));
    const links = next.fastenings.slice(bp.fastenings.length);
    assert.equal(links.length, bp.fastenings.length);
    assert.equal(ids.length, bp.pieces.length);
    for (const [i, f] of links.entries()) {
      const old = bp.fastenings[i];
      assert.ok(fasteningMembers(f).every((id) => ids.includes(id)));
      assert.deepEqual(f.rig, old.rig);
      assert.deepEqual(f.cable?.a, old.cable?.a);
      assert.deepEqual(f.cable?.b, old.cable?.b);
      assert.deepEqual(f.cable?.via?.point, old.cable?.via?.point);
      assert.deepEqual(f.cable?.more?.map((w) => w.point), old.cable?.more?.map((w) => w.point));
    }
    for (const [i, p] of next.pieces.slice(bp.pieces.length).entries()) {
      assert.equal(p.gear?.cords?.length, bp.pieces[i].gear?.cords?.length);
      for (const c of p.gear?.cords ?? []) assert.ok(c.line ? links.some((f) => f.id === c.to) : ids.includes(c.to));
    }
    const planCopy = designPlan(next, 'Pair');
    assert.ok(validTrapPlan(planCopy));
    assert.equal(typeof openDesign(planCopy), 'object');
  });
}

test('exclude connections to an unselected pulley and leave the original chain intact', () => {
  const source = read('Timber gatehouse');
  const chain = source.fastenings.find((f) => f.cable)!;
  const pair = source.pieces.filter((p) => p.id === chain.a || p.id === chain.b);
  const result = paste(source, pair, blank());
  assert.ok(result.outside > 0);
  assert.equal(result.bp.fastenings.length, 0);
  assert.equal(chain.cable!.more!.length, 1);
});

test('a copied trigger can only release its copied line', () => {
  const source = read('Swinging log');
  const target = source.fastenings.find((f) => f.cable)!;
  const trigger: Piece = { ...read('War dog pen').pieces.find((p) => p.gear?.cords?.length)!, x: 0, z: 2, id: 'merlon-75' };
  trigger.gear!.cords = [{ line: true, to: target.id, via: [0, 0, -1] }];
  source.pieces.push(trigger);
  const next = paste(source);
  const copied = next.bp.pieces.at(-1)!.gear!.cords![0];
  assert.notEqual(copied.to, target.id);
  assert.ok(next.bp.fastenings.slice(source.fastenings.length).some((f) => f.id === copied.to && f.cable));
  assert.deepEqual(copied.via, [0, 0, -1]);
  const lone = paste(source, [trigger], blank());
  assert.deepEqual(lone.bp.pieces[0].gear!.cords, []);
  assert.equal(lone.outside, 1);
});

test('prefer screen horizontal in Side, respect limits and leave no partial paste', () => {
  const source = read('Gate'), ids = source.pieces.map((p) => p.id);
  const { delta } = paste(source, source.pieces, source, true);
  assert.ok(delta[2] && !delta[0]);
  const yard = { bp: blank(), sc: { ...bench, build: { x0: -2, x1: 2, z0: -.3, z1: .3 } }, centre: { x: 0, z: 0 }, floor: 0 };
  assert.match(String(pasteParts(source, { source, ids }, false, yard)), /No room/);
  assert.equal(source.pieces.length, 4);
  const almostFull = { ...blank(), pieces: Array.from({length: workLimit - 1}, (_, i) => ({...source.pieces[1], id:'post-'+i})) };
  assert.match(String(pasteParts(almostFull, {source, ids})), /bench holds/);
  assert.equal(almostFull.pieces.length, workLimit - 1);
});

test('paste searches past obstacles that already stand in the yard', () => {
  const source = read('Gate'), ids = source.pieces.map((p) => p.id);
  const [x] = paste(source).delta;
  const yard = {
    sc: bench, centre: {x:0,z:0}, floor: 0,
    bp: { ...blank(), pieces: [{...source.pieces[1], id: 'post-40', x}] },
  };
  const result = pasteParts(source, { source, ids }, false, yard);
  if (typeof result === 'string') assert.fail(result);
  assert.ok(result.delta[0] < 0, 'place the copy on the clear side of the gate');
});
