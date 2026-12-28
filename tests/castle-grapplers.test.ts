import assert from 'node:assert/strict';
import test from 'node:test';
import { FORTS } from '../src/sim/challenges/castles.ts';
import { stage } from './reinforce.lab.ts';

for (const [name, x] of [['frost', 8], ['narrows', 16], ['lantern', 15]] as const) {
  test('a grappler scales the unguarded rampart at ' + FORTS[name].name, () => {
    const fort = FORTS[name];
    const g = stage(structuredClone(fort.starter), [], { ...fort, groups: [], impacts: [], engines: [] });
    try {
      const u = g.us.recruit('stealthGrappler', x, 6);
      assert.ok(g.step(480, () => u.mem.step === 'rope'), g.told());
      assert.equal(typeof u.mem.on, 'number');
      assert.ok(g.step(500, () => u.mem.step === 'top'), g.told());
      assert.ok(g.us.feet(u) > 4 && u.z < 1);
      assert.ok(g.step(200, () => u.z < -.6 && g.us.feet(u) < 4.4), g.told());
    } finally { g.free(); }
  });
}

test('breaking the hooked stone releases a grappler even though the wall still stands', () => {
  const fort = FORTS.frost;
  const g = stage(structuredClone(fort.starter), [], { ...fort, groups: [], impacts: [], engines: [] });
  try {
    const u = g.us.recruit('stealthGrappler', 8, 4);
    assert.ok(g.step(600, () => u.mem.step === 'rope' && g.us.feet(u) > 2), g.told());
    const handle = u.mem.on;
    assert.ok(typeof handle === 'number');
    assert.ok(g.s.fortress!.blow(handle, [Number(u.mem.hx), Number(u.mem.hy), Number(u.mem.hz)], 3000, 'test'));
    assert.ok(g.step(10, () => g.log.some(e => e.id === u.id && e.type === 'drop')), g.told());
    assert.ok(!g.s.fortress!.grappleStone(handle));
    assert.notEqual(u.mem.step, 'rope');
  } finally { g.free(); }
});

test('a grappler flanks a defended stairway and attacks from the side while one without a hook throws from below, then takes the same rope', () => {
  const fort = FORTS.narrows;
  const g = stage(structuredClone(fort.starter), [-1, 0, 1].map(x => ['guard', x, -14.6, 3]), { ...fort, groups: [], impacts: [], engines: [] });
  try {
    const u = g.us.recruit('stealthGrappler', 1, -6);
    const spent = g.us.recruit('stealthGrappler', -1, -6);
    spent.mem.hookSpent = 1;
    assert.ok(g.step(200, () => u.mem.flanking && Number(spent.mem.thrown) > 0 && g.us.feet(spent) < .4), g.told());
    assert.ok(g.us.war.reach(u));
    assert.ok(Math.abs(Number(u.mem.hx)) > 2.4);
    assert.ok(g.step(900, () => u.mem.step === 'top' && Number(u.mem.thrown) > 0), g.told());
    assert.ok(Math.abs(u.x) > 2.4 && g.us.feet(u) > 3);
    assert.equal(u.mem.hookSpent, 1);
    assert.ok(g.step(600, () => u.z < -14.7 && g.us.feet(u) < 3.2), g.told());
    assert.equal(spent.mem.line, u.id);
  } finally { g.free(); }
});

test('a grappler saves the hook when the stairs are clear', () => {
  const fort = FORTS.narrows;
  const g = stage(structuredClone(fort.starter), [], { ...fort, groups: [], impacts: [], engines: [] });
  try {
    const u = g.us.recruit('stealthGrappler', 1, -6);
    assert.ok(g.step(600, () => u.z < -14.7), g.told());
    assert.equal(u.mem.hx, undefined);
  } finally { g.free(); }
});
