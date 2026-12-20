import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { drawCut } from '../src/game/view/cableArt.ts';

test('a cut cable swings down from its anchor, settles, keeps its pulley, and redraws the same on a rewind', () => {
  const hold = new Vector3(0, 4, 0),
    load = new Vector3(2.4, 1.6, 0);
  const route = {
    a: { pos: load },
    b: { pos: hold },
    left: 3.4,
    right: 0,
    length: 3.4,
    hang: load.clone().sub(hold).normalize(),
  } as never;
  const at = (secs: number) => {
    const s: number[][] = [];
    drawCut(route, secs, (a, b) => s.push([...a.toArray(), ...b.toArray()]), 'x');
    return s;
  };
  assert.deepEqual(at(0.7), at(0.7));
  const start = at(0),
    end = at(4);
  assert.deepEqual(start[0].slice(0, 3), [0, 4, 0]);
  assert.ok(start[3][3] > 0.8, 'it starts out toward the load');
  assert.ok(Math.abs(end[3][3]) < 0.05 && end[3][4] < 2.4, 'it ends up hanging straight down');
  const wheel = new Vector3(0, 4, 0),
    pulley = { ...(route as object), via: { pos: wheel }, axle: new Vector3(0, 0, 1) } as never;
  const parts: number[][] = [];
  drawCut(pulley, 4, (a, b) => parts.push([...a.toArray(), ...b.toArray()]), 'x');
  assert.ok(parts.filter((p) => Math.hypot(p[0], p[1] - 4, p[2]) < 0.2).length > 4, 'the pulley wheel is still drawn');
});
