import test from 'node:test';
import assert from 'node:assert/strict';
import { RAPIER } from './lab.ts';
import { swivelTraps } from './swivel-designs.ts';
import { designPlan, openDesign } from '../src/game/designer.ts';
import { DesignTest } from '../src/game/designerTest.ts';
import { rot } from '../src/sim/math.ts';
import type { Blueprint, V3 } from '../src/sim/model.ts';

function spring(name: keyof typeof swivelTraps) {
  const trap = swivelTraps[name](), saved = openDesign(designPlan(trap.bp, name)) as Blueprint;
  assert.notEqual(typeof saved, 'string');
  const [x, z] = trap.start, d = new DesignTest(RAPIER, saved, [x, 0, z], 'scout', undefined, undefined, [[x, 0, -6]]), s = d.sim;
  const body = s.body(trap.part)!, pins = s.links.filter(l => l.pivot), was = s.pos(body), log: { tick: number; at: V3; turned: V3; /** degrees between the part and the post it turns on */ apart: number }[] = [], events: { type: string; id?: string; tick: number }[] = [];
  const post = pins[0].b === body ? pins[0].a! : pins[0].b, deg = 180 / Math.PI;
  const axis: V3 = body.kind === 'board' ? [1, 0, 0] : [0, 1, 0];
  for (let i = 0; i < 60 * 7; i++) { events.push(...d.advance(1).data.events); if (body.gone || post.gone) continue; const turned = rot(s.rotation(body), axis), up = rot(s.rotation(post), [0, 1, 0]); log.push({ tick: s.tick, at: s.pos(body), turned, apart: Math.acos(turned[0] * up[0] + turned[1] * up[1] + turned[2] * up[2]) * deg }); }
  const out = { was, log, events, held: pins.every(l => s.links.includes(l)), whole: !body.gone };
  d.free(); return out;
}

test('a flail of two logs on swivels, pulled back to a corner, swings down across the path', () => {
  const r = spring('flail'), low = Math.min(...r.log.map(q => q.at[1]));
  assert.ok(r.held && r.whole, 'both swivels hold');
  assert.ok(low < r.was[1] - 1, `the outer log swings low, ${low.toFixed(2)}`);
  // sideways as well as forward: no hinge can do that
  assert.ok(Math.max(...r.log.map(q => q.at[0])) - r.was[0] > 1 && Math.max(...r.log.map(q => q.at[2])) - r.was[2] > 1);
  assert.ok(r.events.some(e => ['fall', 'down'].includes(e.type)), 'it knocks the raider over');
});

test('a tray balanced on a swivel stays level until its rope lets go, then tips its stones off', () => {
  const r = spring('tray'), trip = r.events.find(e => e.type === 'order')!, tilt = (q: { turned: V3 }) => Math.abs(Math.asin(q.turned[1]) * 180 / Math.PI);
  assert.ok(trip);
  assert.ok(r.log.filter(q => q.tick < trip.tick).every(q => tilt(q) < 8), 'level while both ropes hold');
  assert.ok(Math.max(...r.log.map(tilt)) > 45, 'it tips');
  assert.ok(r.held && r.whole, 'and stays on its post in one piece');
});

test('an arm on a swivel with its tilt locked sweeps round level and strikes a raider down', () => {
  const r = spring('sweeper');
  assert.ok(r.held && r.whole);
  assert.ok(r.log.every(q => Math.abs(q.apart - 90) < 4), 'it stays square to its post, also when the blow shakes the post');
  const angles = r.log.map(q => Math.atan2(q.turned[0], q.turned[2]) * 180 / Math.PI);
  assert.ok(Math.max(...angles) - Math.min(...angles) > 40, 'it turns');
  assert.ok(r.events.some(e => e.type === 'down'), 'it strikes the raider down');
});
