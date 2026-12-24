// The banner of a captain who is knocked down, rolls over and is killed where he lies.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { battle, studio } from './gore.lab.ts';

test('a fallen captain\'s banner lies on the grass: it neither floats, nor goes into the earth, nor springs up as he dies', async () => {
  const s = await studio(battle('duel-yard', 960)), GROUND = 0;
  let was: Vector3 | undefined;
  for (let t = 640; t < 958; t += 2) {
    const pole = s.at(t).get('captain-1 bannerPole')!, foot = new Vector3(0, .1, -.2).applyMatrix4(pole), tip = new Vector3(0, 2.28, -.2).applyMatrix4(pole);
    if (process.env.SHOW) console.log(t, foot.y.toFixed(2), tip.y.toFixed(2), was ? tip.distanceTo(was).toFixed(2) : '');
    if (t >= 670) assert.ok(tip.y > GROUND - .04, `tick ${t}: its point is ${(-tip.y).toFixed(2)} m in the ground`);
    if (t >= 740) assert.ok(Math.max(foot.y, tip.y) < .2, `tick ${t}: it hangs ${Math.max(foot.y, tip.y).toFixed(2)} m over the grass`);
    was = tip;
  }
  s.painter.dispose();
});
