// The title tower: every sign is on screen and big enough to press at any window size, and the bell floor grows with the campaign.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOARDS, COURSES, courses, fit } from '../src/game/view/bellTower.ts';

const WINDOWS = [[375, 812], [375, 667], [320, 568], [812, 375], [667, 375], [768, 1024], [1024, 768], [1280, 720], [1920, 1080], [2560, 1080]];
test('every sign fits the window, with a floor tall enough to press', () => {
  for (const [w, h] of WINDOWS) for (const done of [false, true]) {
    const f = fit(w, h, done), at = `${w}x${h}${done ? ' finished' : ''}`;
    for (const [name, b] of Object.entries(BOARDS)) {
      const x = f.x + b.x * f.scale, y = h / 2 - (b.y - f.y) * f.scale, half = (b.w * f.scale) / 2;
      assert.ok(x - half >= 0 && x + half <= w, `${name} is cut off sideways at ${at}`);
      assert.ok(y - (b.h * f.scale) / 2 >= 0 && y + (b.h * f.scale) / 2 <= h, `${name} is cut off at ${at}`);
      assert.ok(b.h * f.scale * 1.6 >= 40, `${name} is only ${Math.round(b.h * f.scale * 1.6)} px tall at ${at}`);
    }
  }
});
test('no two signs overlap', () => {
  const all = Object.entries(BOARDS);
  for (const [i, [a, p]] of all.entries()) for (const [b, q] of all.slice(i + 1)) assert.ok(Math.abs(p.x - q.x) >= (p.w + q.w) / 2 || Math.abs(p.y - q.y) >= (p.h + q.h) / 2, `${a} covers ${b}`);
});
test('one course of stone for each campaign yard held', () => {
  assert.deepEqual([0, 1, 7, 12, 13, -1].map(courses), [0, 1, 7, COURSES, COURSES, 0]);
});
