import assert from 'node:assert/strict'; import test from 'node:test';
import { graphics, lower, PRESETS, readFine, SETTINGS } from '../src/game/graphics.ts';
import { Governor, type Turn } from '../src/game/governor.ts';
const run = (g: Governor, fps: number, seconds: number, floor = false) => { const out: Turn[] = []; for (let i = 0; i < fps * seconds; i++) { const t = g.see(1 / fps, floor); if (t) out.push(t); } return out; };
test('a preset sets everything, and what the player chose himself stays', () => {
  graphics.use('low', { shadows: 3 }); assert.equal(graphics.now.shadows, 3); assert.equal(graphics.now.bloom, 0);
  graphics.use('ultra'); assert.deepEqual(graphics.now, PRESETS.ultra); graphics.use('high');
});
test('every setting has four named steps', () => { assert.deepEqual(SETTINGS.map(s => s.key).sort(), Object.keys(PRESETS.high).sort()); for (const s of SETTINGS) assert.equal(new Set(s.steps).size, 4); });
test('stored settings that make no sense are left out', () => { assert.deepEqual(readFine({ shadows: 2, bloom: 9, skin: 'x', other: 1, detail: 1.5 }), { shadows: 2 }); assert.deepEqual(readFine(null), {}); });
test('presets go down one at a time and stop at low', () => { assert.equal(lower('ultra', 1), 'high'); assert.equal(lower('high', 2), 'low'); assert.equal(lower('medium', 5), 'low'); });
test('a smooth game is left alone', () => assert.deepEqual(run(new Governor(), 60, 60), []));
test('a slow one gives up distant detail first, then presets, then pixels once', () => {
  const g = new Governor(), a = run(g, 25, 30); assert.deepEqual(a.slice(0, 2), [{ ease: .7 }, { ease: .4 }]); assert.ok(a.slice(2).every(t => t === 'preset') && a.length > 3);
  assert.deepEqual(run(g, 25, 60, true).filter(t => t === 'pixels').length, 1);
});
test('distant detail comes back when the battle calms, and one slow moment costs no preset', () => {
  const g = new Governor(), a = run(g, 25, 4.2); assert.ok(!a.includes('preset')); assert.ok(g.ease < 1); run(g, 60, 90); assert.equal(g.ease, 1);
});
test('a hidden tab says nothing', () => { const g = new Governor(); for (let i = 0; i < 50; i++) assert.equal(g.see(3, false), null); });
