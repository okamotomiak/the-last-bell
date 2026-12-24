import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ClipRig, type Clipped } from '../src/game/view/clipRig.ts';
import { still, type State } from '../src/game/view/mountRig.ts';

const file = readFileSync('public/actors/giantEagle.glb'), bones = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))).meshes[0].extras as Clipped, rig = new ClipRig(bones);
const at = (s: Partial<State>, time = 0) => { rig.pose({ ...still('giantEagle'), flap: 0, ...s }, 0, 0, time, .3, .59); for (const q of rig.q) assert.ok(Math.abs(q.length() - 1) < 1e-4); const now = rig.at.map(v => v.clone()); return (j: string) => now[bones.joints.indexOf(j)]; };
test('the eagle beats, dives, brings its claws forward and hangs them down to carry', () => {
  const high = at({ flap: 1, beat: 0 }), top = high('hand_L').y - high('chest').y, low = at({ flap: 1, beat: .5 }); assert.ok(top > .5 && low('hand_L').y < low('chest').y + .1, `${top}`);
  const glide = at({}), dive = at({ dive: 1 }); assert.ok(dive('head').y < dive('hips').y - .2 && glide('head').y > glide('hips').y); assert.ok(dive('prim3_L').x < glide('prim3_L').x * .8, 'its wings are drawn in');
  const claws = at({ flare: 1 }); assert.ok(claws('toes_L').z > claws('hips').z + .15, 'ahead of it'); const carry = at({ grab: 1 }); assert.ok(carry('toes_L').y < carry('hips').y - .35, 'below it');
});
test('the same moment is the same pose, and a dead eagle lies flat', () => {
  const a = at({ flap: .6, beat: 3.3, bank: .4 }, 2), was = a('head').toArray(); at({ dive: 1 }); assert.deepEqual(at({ flap: .6, beat: 3.3, bank: .4 }, 2)('head').toArray(), was);
  const dead = at({ dead: 3, laid: 2 }); for (const j of ['prim3_L', 'prim3_R', 'head']) assert.ok(Math.abs(dead(j).y) < .4, `${j} ${dead(j).y}`);
});
test('hovering with its claws out it keeps beating, and nothing jumps from one beat to the next', () => {
  let was: ((j: string) => { y: number; distanceTo(o: unknown): number }) | undefined, top = -9, low = 9; for (let i = 0; i <= 300; i++) {
    const now = at({ flare: 1, flap: .8, beat: i / 60 }), tip = now('prim3_tip_L').y - now('chest').y; top = Math.max(top, tip); low = Math.min(low, tip); assert.ok(now('toes_L').z > now('hips').z + .1, 'claws ahead');
    if (was) for (const j of ['prim3_tip_L', 'head', 'toes_L']) assert.ok(was(j).distanceTo(now(j)) < .24, `${j} at beat ${i / 60}: ${was(j).distanceTo(now(j))}`); was = now;
  } assert.ok(top - low > .3, `${top - low}`);
});
