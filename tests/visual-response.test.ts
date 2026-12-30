import test from 'node:test';
import assert from 'node:assert/strict';
import { HZ, ANIM } from '../src/sim/tune.ts';
import { bowShock, fireStage, heaveAt, heavyRung, rungOffset } from '../src/game/view/response.ts';
import { Matrix4 } from 'three';
import { PeopleArt, newWalk } from '../src/game/view/people.ts';

test('rung contacts stay planted through stance on different lengths, including rewind', () => {
  for (const pitch of [.19,.29,.41]) for (const left of [true, false]) {
    const start = (left ? 3 : 2) * pitch;
    for (const u of [.6,.8,.2,0,1]) {
      const distance = start + u * pitch;
      assert.ok(Math.abs(distance + rungOffset(distance,pitch,left) - (start + .5 * pitch)) < 1e-6);
    }
    for (let i = 1; i < 200; i++) {
      const x = i * .01 * pitch;
      assert.ok(Math.abs(rungOffset(x,pitch,left)-rungOffset(x - .01*pitch,pitch,left)) < .025 * pitch);
    }
  }
});
test('a blocked arrow compresses, rebounds and settles with no pre-hit motion', () => {
  assert.equal(bowShock(-1), 0);
  assert.equal(bowShock(0), 0);
  assert.ok(bowShock(4) > .5);
  assert.ok(bowShock(13) < 0);
  assert.equal(bowShock(HZ), 0);
});
test('bell pulls share a cadence with limited variation between raiders', () => {
  for (let tick = 0; tick < HZ * 4; tick++) {
    assert.ok(Math.abs(heaveAt(tick,0) - heaveAt(tick,1)) < .33);
    assert.ok(heaveAt(tick) >= 0 && heaveAt(tick) <= 1);
  }
});
test('timber smolders, catches locally, then reaches full flame from recording time', () => {
  assert.equal(fireStage(0),0);
  assert.equal(fireStage(.4 * HZ),0);
  assert.ok(fireStage(HZ) > .2 && fireStage(HZ) < .4);
  assert.equal(fireStage(3 * HZ),1);
  for (let t = 0; t < HZ * 4; t++) assert.ok(fireStage(t+1) >= fireStage(t));
});

test('a fire arrow glows at the nocked tip only during the last part of the draw', () => {
  const art = new PeopleArt();
  function draw(progress: number, fire: boolean) {
    for (const b of art.all) b.begin();
    art.draw('archer', new Matrix4(), ANIM.shoot, progress, 0, newWalk(), 1, 1, .5, 1, 0, 0, 1,
      [], 20, undefined, undefined, undefined, undefined, undefined, undefined, undefined, fire);
    return art.torch?.clone();
  }
  assert.equal(draw(.25,true), undefined);
  assert.equal(draw(.48,false), undefined);
  const tip = draw(.48,true);
  assert.ok(tip && tip.length() > 1 && tip.length() < 2.6);
  assert.equal(draw(.6,true), undefined);
});

test('the shield bearer reacts only after the recorded arrow contact and recovers', () => {
  const art = new PeopleArt();
  function draw(tick: number) {
    for (const b of art.all) b.begin();
    const walk = newWalk();
    art.draw('shield', new Matrix4(), ANIM.shield, 0, 0, walk, 1, 1, .5, 1, 0, 0, 1,
      [{ part:'shield', how:'arrow', id:'shield-1', tick:50, by:'archer-1', yaw:0, pitch:0 }], tick);
    return walk.pose;
  }
  assert.notDeepEqual(draw(54),draw(49));
  assert.deepEqual(draw(100),draw(49));
  assert.deepEqual(draw(49),draw(50));
});

test('one in plate climbs with one hand or foot at a time, from rung to rung', () => {
  for (const pitch of [.26, .3, .34, .4]) { const at = (d: number) => [[false, false], [true, false], [false, true], [true, true]].map(([left, hand]) => { const own = d + (hand ? 1.13 : 0); return own + heavyRung(own, pitch, left, hand); }); let last = at(1), most = 0;
    for (let d = 1.002; d < 3; d += .002) { const is = at(d), goes = is.filter((v, i) => Math.abs(v - last[i]) > 1e-3 * pitch /* one sets out as the other arrives */); most = Math.max(most, goes.length);
      is.forEach((v, i) => { assert.ok(v > last[i] - 1e-9 && v - last[i] < .06 * pitch, 'a limb jumps'); const rung = v / pitch - .5; if (Math.abs(v - last[i]) < 1e-9) assert.ok(Math.abs(rung - Math.round(rung)) < 1e-6 && Math.abs(Math.round(rung)) % 2 === i % 2, 'it holds between two rungs'); assert.ok(Math.abs(v - d - (i > 1 ? 1.13 : 0)) < 1.15 * pitch, 'out of his reach'); }); last = is; }
    assert.equal(most, 1); }
});
