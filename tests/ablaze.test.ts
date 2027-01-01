import test from 'node:test';
import assert from 'node:assert/strict';
import type { Wound } from '../src/sim/wounds.ts';
import { ANIM, HZ } from '../src/sim/tune.ts';
import { ablaze, burning, BURNS, flamesOn, torn, writhes } from '../src/game/view/ablaze.ts';
import { J, LX, RK, RX } from '../src/game/view/people.ts';

const burn = (tick: number, more: Partial<Wound> = {}) => ({ tick, id: 'u', part: 'armL', how: 'burn', by: 'log-1', yaw: 0, pitch: 0, ...more }) as Wound;
const count = (b: ReturnType<typeof ablaze>, few = false) => { let n = 0; if (b) flamesOn(b, few, .4, () => n++); return n; };

test('one burn beside burning timber singes one place, and it goes out', () => {
  const ws = [burn(100)], b = ablaze(ws, 130)!;
  assert.ok(b.singe > .5); assert.equal(b.fire, 0); assert.equal(b.part, 'armL'); assert.equal(count(b), 1);
  assert.equal(ablaze(ws, 99), undefined); assert.equal(ablaze(ws, 100 + BURNS.singed + 1), undefined);
});
test('burning oil, or a second burn soon after the first, sets somebody alight from head to foot', () => {
  for (const ws of [[burn(100, { by: 'oil-3' })], [burn(100), burn(100 + 2 * HZ)]]) {
    const last = ws.at(-1)!.tick, b = ablaze(ws, last + 40)!; assert.ok(b.fire > .9); assert.ok(count(b) >= 6); assert.ok(count(b, true) < count(b));
    assert.equal(count(ablaze(ws, last + BURNS.alight + 1)), 0);
  }
  assert.equal(ablaze([burn(100), burn(100 + 10 * HZ)], 100 + 10 * HZ + 20)!.fire, 0, 'two grazes long apart are no blaze');
});
test('whoever dies of it burns on where they lie, and stays black', () => {
  const ws = [burn(100, { last: true })], lying = ablaze(ws, 100 + 4 * HZ)!; assert.ok(lying.fire > .8); assert.equal(lying.dead, 4 * HZ);
  const late = ablaze(ws, 100 + 60 * HZ)!; assert.equal(late.fire, 0); assert.ok(late.char > .6); assert.equal(count(late), 0);
});
test('arrows, old scars and a keg of their own set nobody alight', () => {
  assert.equal(ablaze([burn(100, { how: 'arrow' }), burn(100, { old: true }), burn(100, { by: 'u', last: true })], 130), undefined); assert.equal(ablaze(undefined, 5), undefined);
});
test('there are no jumps in the flames from one tick to the next', () => {
  const ws = [burn(100), burn(200), burn(330, { last: true })]; let was = 0;
  for (let t = 90; t < 330 + 15 * HZ; t++) { const b = ablaze(ws, t), k = b ? Math.max(b.fire, b.singe) : 0; assert.ok(Math.abs(k - was) < .3, `tick ${t}`); was = k; }
});
test('those alight throw their arms about; climbers, the dead and golems do not', () => {
  const b = ablaze([burn(100, { by: 'oil-1' })], 150)!, arms = (type: string, code: number) => { J.fill(0); burning(b, type, code, 2.3, .4, 0, false); return Math.abs(J[RX]) + Math.abs(J[LX]); };
  assert.ok(arms('guard', ANIM.move) > 1.5); assert.ok(arms('guard', ANIM.strike) < arms('guard', ANIM.move) / 2, 'a blow is still a blow');
  for (const [type, code] of [['guard', ANIM.climb], ['zombie', ANIM.move], ['golem', ANIM.move]] as const) { assert.equal(arms(type, code), 0); assert.equal(torn(b, type, code), 0); }
});
test('somebody who falls burning writhes, and then lies still', () => {
  const ws = [burn(100, { last: true })], at = (s: number, time: number) => { J.fill(0); writhes(ablaze(ws, 100 + s * HZ)!, 'guard', time, .3); return [J[RX], J[LX], J[RK]]; };
  assert.notDeepEqual(at(1, 5), at(1, 5.2)); assert.deepEqual(at(6, 9), at(6, 9.2));
});
