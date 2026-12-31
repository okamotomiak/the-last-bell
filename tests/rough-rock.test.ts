import test from 'node:test'; import assert from 'node:assert/strict'; import * as T from 'three';
import { ROUGH, isRough, roughShape } from '../src/game/view/roughRock.ts'; import { ROCK } from '../src/sim/craft.ts';

test('a rock from the ground is drawn about as big as the ball it is in battle', () => {
  ROUGH.forEach((_, k) => {
    const g = roughShape(k); g.computeBoundingBox(); const s = g.boundingBox!.getSize(new T.Vector3());
    for (const v of [s.x, s.y, s.z]) assert.ok(v > 1.6 && v < 2.6, `${ROUGH[k][0]} is ${v} across`);
    for (const a of ['aS', 'aCol', 'aOff', 'color', 'normal']) assert.equal(g.attributes[a]?.count, g.attributes.position.count, a);
    assert.equal(g.groups.length, 1);
  });
});
test('soil clings to its underside, the top is bare', () => {
  ROUGH.forEach((_, k) => {
    const g = roughShape(k), p = g.attributes.position, c = g.attributes.color; let top = 0, tops = 0, low = 0, lows = 0;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > .3) { top += c.getZ(i); tops++; } else if (p.getY(i) < -.6) { low += c.getZ(i); lows++; }
    assert.ok(tops && lows && top / tops > 1.5 * low / lows, ROUGH[k][0]);
  });
});
test('only his own rocks look so: catapult stones and wall blocks keep their look', () => {
  const r = Math.cbrt(ROCK.mass / 200) * .32;
  assert.ok(isRough({ parent: 'mountainMage3', dims: [r, r, r] })); assert.ok(!isRough({ parent: 'mountainMage3', dims: [.32, .32, .32] })); assert.ok(!isRough({ parent: 'catapult1', dims: [r, r, r] }));
});
