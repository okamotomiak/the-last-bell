import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { loader } from '../src/game/view/gltf.ts';
import { animate, Look, skinned } from '../src/game/view/infernalPlay.ts';
import golem, { began, blow, STRIDE, THROWS } from '../src/game/view/infernal/infernalGolem.ts';
import { bodyShape } from '../src/sim/roster.ts';
import { ANIM } from '../src/sim/tune.ts';

const gltf = await loader.parseAsync(Uint8Array.from(await readFile(new URL('../public/actors/infernalGolem.glb', import.meta.url))).buffer, '');
const { mesh, rig } = skinned(gltf.scene, gltf.animations)!, { r, hh } = bodyShape('infernalGolem'), size = (r + hh);
const body = { id: 'infernalGolem-1', slot: 0, kind: 'unit', type: 'infernalGolem', dims: [r, hh, r], born: 0, died: Infinity } as never;
const look = (code: number, phase: number, seats = 3, broken = false) => new Look({ kind: 'infernalGolem', body, rec: null, tick: 90, time: 1.5, speed: 0, walked: 0, seats, souls: 0, broken }, [], [0, size, 0, 0, 0, 0, 1, 0, code + phase]);
/** Where an Imp stands, in the model. The game draws the Imp itself there. */
const feet = (i: number) => { const j = rig.joints['rider' + i]; return j.origin.clone().applyMatrix4(j.matrix); };
/** The lowest corner of what the given joints carry most of, in model units. */
function low(pick: (name: string) => boolean) {
  const { position, _bones, _blend } = mesh.geometry.attributes, v = new T.Vector3(), s = new T.Vector3(); let least = Infinity;
  for (let i = 0; i < position.count; i += 2) {
    if (!pick(rig.order[_bones.getX(i)].name)) continue;
    s.set(0, 0, 0); for (let k = 0; k < 4; k++) { const w = _blend.getComponent(i, k); if (w) s.addScaledVector(v.fromBufferAttribute(position, i).applyMatrix4(rig.order[_bones.getComponent(i, k)].matrix), w); }
    least = Math.min(least, s.y);
  }
  return least;
}

test('the hand lets go of each Imp where the battle puts it, and upright', () => {
  // throwImp: .8 m to its right, 3.6 m up and 1.1 m ahead, on a body 2.35 m to the unit
  const want = new T.Vector3(-.8, 3.6 - .55, 1.1).divideScalar(2.35);  // the feet of an Imp whose middle is .55 m up
  for (const seats of [3, 2, 1]) {
    animate(rig, look(ANIM.throw, .9985, seats), golem);
    const at = feet(seats - 1), imp = rig.joints['rider' + (seats - 1)], up = new T.Vector3(0, 1, 0).transformDirection(imp.matrix);
    assert.ok(at.distanceTo(want) * 2.35 < .06, `seat ${seats}: ${(at.distanceTo(want) * 100 * 2.35).toFixed(1)} cm off`);
    assert.ok(up.y > .99, 'not upright');
    // and the palm is under it, not somewhere else
    const palm = rig.joints['hand-1'].origin.clone().applyMatrix4(rig.joints['hand-1'].matrix); assert.ok(palm.distanceTo(at) * 2.35 < .5, 'the hand is not at the Imp');
  }
});

test('each throw takes the Imp from its own seat, and the others stay in theirs', () => {
  assert.equal(THROWS.length, 3);
  for (const seats of [3, 2, 1]) {
    animate(rig, look(ANIM.throw, .75, seats), golem);
    for (let i = 0; i < seats; i++) { const tub = rig.joints['tub' + i], home = rig.joints['rider' + i].origin.clone().applyMatrix4(tub.matrix), off = feet(i).distanceTo(home) * 2.35; assert.ok(i === seats - 1 ? off > 1 : off < .3, `seat ${i} of ${seats}: ${off.toFixed(2)} m`); }
  }
});

test('the belfry is there until it breaks', () => {
  for (const [broken, there] of [[false, true], [true, false], [false, true]] as const) { animate(rig, look(ANIM.move, 0, 3, broken), golem); assert.equal(rig.joints.basket.matrix.determinant() > .1, there); }
});

test('nothing it stands or strikes with goes into the ground', () => {
  for (const name of ['Idle', 'Walk', 'Walk_Empty', ...THROWS, 'Throw_After', 'Strike', 'Hook', 'Smash', 'Punch_Right', 'Punch_Left', 'Bell', 'Fall', 'Fall_Back', 'Rise', 'Rise_Back'])
    for (let i = 0; i <= 8; i++) { rig.reset(); rig.play(name, rig.seconds(name) * i / 8); rig.solve(); const y = low(j => /^(toe|foot|knee|hand|f\d|head|chest|spine)/.test(j)) * 2.35; assert.ok(y > -.08, `${name} at ${i}/8 is ${(y * -100).toFixed(0)} cm under`); }
});

test('a planted foot goes back exactly as fast as the walk goes forward', () => {
  const z = (t: number) => { rig.reset(); rig.play('Walk', t * rig.seconds('Walk'), 1, true); rig.solve(); const j = rig.joints.foot1; return j.origin.clone().applyMatrix4(j.matrix).z * 2.35; };
  for (let t = .12; t < .44; t += .08) assert.ok(Math.abs(z(t) - z(t + .08) - STRIDE * .08) < .03, `slides ${((z(t) - z(t + .08) - STRIDE * .08) * 100).toFixed(1)} cm at ${t.toFixed(2)}`);
});

test('a blow stays the same blow from its first picture to its last', () => {
  // 102 ticks each, one after the other
  const kinds = new Set<string>();
  for (let n = 0; n < 6; n++) {
    const seen = new Set<string>();
    for (let k = 3; k < 102; k += 9) {
      const l = look(ANIM.strike, k / 102); l.tick = 300 + n * 102 + k; Object.assign(l, { state: 'fight' });
      l.then = ((t: number) => [0, size, 0, 0, 0, 0, 1, 0, ANIM.strike + ((t - 300) % 102 + 102) % 102 / 102]) as never; seen.add(blow(l)); assert.ok(Math.abs(began(l) - (300 + n * 102)) <= 1);
    }
    assert.equal(seen.size, 1); kinds.add([...seen][0]);
  }
  assert.ok(kinds.size > 1, 'always the same blow');
});
