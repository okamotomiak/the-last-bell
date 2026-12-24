import test from 'node:test'; import assert from 'node:assert/strict';
import { swing, TRIPS } from '../src/game/view/trebuchet.ts';
const at = (left: number, age: number) => { const w = age < 104 ? 0 : Math.min(1, (age - 104) / 800); const s = swing(w, left, age); return { ...s, pouch: [...s.pouch], end: [...s.end] }; };
test('the trebuchet throws, swings, and is wound down again without a jump', () => {
  let was = at(960, 0), top = -9, turns = 0, up = true;
  for (let t = .5; t < 960; t += .5) {
    const s = at(960 - t, t), by = Math.abs(s.arm - was.arm);
    assert.ok(by < .09, `the arm jumps ${by.toFixed(3)} at ${t}`);
    for (const k of ['pouch', 'end'] as const) { const d = Math.hypot(s[k][0] - was[k][0], s[k][1] - was[k][1]); assert.ok(d < .3, `${k} jumps ${d.toFixed(2)} at ${t}`); }
    assert.ok(Math.hypot(...(s.pouch as [number, number])) < 2.9, `a sling of ${Math.hypot(...s.pouch)} at ${t}`);
    if (t < 400 && (s.arm > was.arm) !== up) { up = !up; turns++; } top = Math.max(top, s.arm); was = s;
  }
  assert.ok(top > .5, `past upright ${top}`); assert.ok(turns >= 3, `it swings ${turns} times`);
  // Cocked, the stone lies ahead of the tip and is there until the shot; the hook lets go of it above the arm.
  const cocked = at(TRIPS + 1, 923); assert.ok(cocked.arm < -2.3 && cocked.loaded && cocked.pouch[0] > 2); const shot = at(1e-6, 960); assert.ok(shot.loaded && shot.pouch[1] > 2 && shot.arm > -.6); assert.ok(!at(960, 0).loaded);
});
