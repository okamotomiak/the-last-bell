import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { plan } from '../src/sim/layout.ts';
import { connect, drawWire, lengthOf, rehang, setLine, spine } from '../src/game/ropeEditor.ts';
import { parseBlueprint, wirePoints } from '../src/sim/model.ts';
const site = SCENARIOS.sandbox;
function layout() {
  return plan(
    site,
    [
      ['post', -2, 1],
      ['post', 2, 1],
      ['post', 0, -2],
      ['beam', 0, 1],
    ],
    'iron',
  );
}
test('draw, reroute, reattach and save a rope without moving its two ground targets', () => {
  const bp = layout(),
    [a, b, c, beam] = bp.pieces;
  const line = connect(bp, spine(a)(0.5), spine(beam)(-0.5));
  const wired = drawWire(a, line, [-1, 0, 3], [2, 0, 2]);
  const via = rehang(bp, wired, 'via', spine(c)(0.8));
  assert.ok(lengthOf(bp.pieces, via) > lengthOf(bp.pieces, line));
  const reattached = rehang(bp, via, 'a', spine(b)(0.1));
  assert.deepEqual(wirePoints(a, site, wired.rig!), wirePoints(b, site, reattached.rig!));
  const next = setLine(bp, site, reattached);
  assert.ok(typeof next !== 'string');
  const reload = parseBlueprint(JSON.parse(JSON.stringify(next)), SCENARIOS);
  assert.deepEqual(reload.fastenings.at(-1), reattached);
  assert.equal(
    bp.fastenings.some((f) => f.id === line.id),
    false,
  );
});
test('an edit cannot duplicate a cable backwards, leave the yard, or put the wheel on its own end', () => {
  const bp = layout(),
    [a, b] = bp.pieces;
  const one = spine(a)(0.85),
    two = spine(b)(-0.2);
  const f = connect(bp, one, two);
  const next = setLine(bp, site, f);
  assert.ok(typeof next !== 'string');
  assert.match(String(setLine(next, site, connect(next, two, one))), /already/);
  assert.match(String(setLine(next, site, drawWire(a, f, [0, 0, 1], [0, 0, 1]))), /apart/);
  assert.match(String(setLine(next, site, drawWire(a, f, [0, 0, 1], [80, 0, 0]))), /area/);
  assert.match(String(setLine(next, site, rehang(bp, f, 'via', one))), /different/);
  assert.notEqual(connect(bp, one, two, undefined, new Set([f.id])).id, f.id);
  assert.throws(
    () => parseBlueprint({ ...bp, fastenings: [{ ...f, cable: { a: [15, 0, 0], b: two.point } }] }, SCENARIOS),
    /knot/,
  );
});

test('changing the yard keeps the loose deck, cargo, trigger and cable geometry', async () => {
  const { fit } = await import('../src/game/siege.ts');
  const { ghosts, place, WALL } = await import('../src/game/editing.ts');
  const at = { x: 0, z: 1, yaw: 0, roll: 0 };
  const empty = plan(site, []);
  for (const deadfall of ['grate', 'chute'] as const) {
    const brush = {
      tool: 'logroll' as const,
      wall: { ...WALL, deadfall },
      yaw: 0,
      roll: null,
      lift: 0,
      fastenWith: 'iron' as const,
    };
    const yard = place(ghosts(brush, at, at, empty, site), site, 'iron')(empty);
    assert.equal(yard.pieces.length, 6);
    const saved = fit({ ...yard, pieces: yard.pieces.slice().reverse() }, site);
    assert.equal(saved.pieces.filter((p) => p.cargo).length, 3);
    assert.equal(saved.fastenings.find((f) => f.rig)?.rig?.mode, 'wire');
  }
  const bp = layout();
  const f = connect(bp, spine(bp.pieces[0])(0.5), spine(bp.pieces[3])(0.4), spine(bp.pieces[1])(0.6));
  assert.deepEqual(fit({ ...bp, fastenings: [...bp.fastenings, f] }, site).fastenings.at(-1), f);
});
