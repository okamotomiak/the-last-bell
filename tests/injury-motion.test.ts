import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { PeopleArt, newWalk } from '../src/game/view/people.ts';
import { ANIM } from '../src/sim/tune.ts';
import type { Wound } from '../src/sim/wounds.ts';

const art = new PeopleArt(), batches = art.all, origin = new Matrix4();
const wound = (part: Wound['part']): Wound => ({ part, how: 'cut', id: 'unit', tick: 10, by: 'foe', yaw: 0, pitch: 0 });
function draw(type: Parameters<PeopleArt['draw']>[0], parts: Wound['part'][], code: number, p: number, tick = 20) {
  for (const b of batches) b.begin();
  const walk = newWalk();
  walk.d = p * 1.12;
  art.draw(type, origin, code, p, code === ANIM.move ? 1.12 : 0, walk, 1, 1 / 60, .5, 1, 0, 0, 1, parts.map(wound), tick);
  return walk.pose;
}

// Inspect the transformed mesh, including the shoe and the tip of the weapon.
function bottom(name: 'shin' | 'spear' | 'axe' | 'sword' | 'tower', instance = 0) {
  const b = art['b'][name], vertices = b.mesh.geometry.attributes.position;
  assert(b.n > instance);
  const m = new Matrix4(), v = new Vector3();
  b.mesh.getMatrixAt(instance, m);
  let y = Infinity;
  for (let i = 0; i < vertices.count; i++) y = Math.min(y, v.fromBufferAttribute(vertices, i).applyMatrix4(m).y);
  return y;
}

test('the injured boot skims the ground and the healthy one lifts, mirrored on either side', () => {
  for (const leg of ['legR', 'legL'] as const) {
    const lift = [0, 0], sore = leg === 'legR' ? 0 : 1;
    for (let frame = 0; frame < 80; frame++) {
      draw('footman', [leg], ANIM.move, frame / 80);
      const feet = [bottom('shin'), bottom('shin', 1)];
      assert(Math.abs(Math.min(...feet)) < .035);
      for (let i = 0; i < 2; i++) lift[i] = Math.max(lift[i], feet[i]);
    }
    assert(lift[sore] < .06 && lift[1 - sore] > .1);
  }
});

test('wounded arms struggle on the lift and recover in time for the actual hit or release', () => {
  const gear = { footman: 'sword', axeman: 'axe', guard: 'spear', knight: 'longsword', archer: 'bow', bowman: 'bow', crossbow: 'crossbow' } as const;
  for (const type of Object.keys(gear) as (keyof typeof gear)[]) {
    const code = ['archer', 'bowman', 'crossbow'].includes(type) ? ANIM.shoot : ANIM.strike;
    for (const arm of ['armL', 'armR'] as const) {
      assert.notDeepEqual(draw(type, [arm], code, .25), draw(type, [], code, .25), type);
      const weapon = art['b'][gear[type]];
      const contact = (parts: Wound['part'][]) => {
        draw(type, parts, code, .55);
        assert.equal(weapon.n, 1);
        const m = new Matrix4();
        weapon.mesh.getMatrixAt(0, m);
        return m;
      };
      assert.deepEqual(contact([arm]), contact([]), type);
    }
  }
});

test('a shield hit, future wound or fallen pose never triggers a standing limp', () => {
  const healthy = draw('guard', [], ANIM.move, .1);
  assert.deepEqual(draw('guard', ['shield'], ANIM.move, .1), healthy);
  assert.deepEqual(draw('guard', ['legL'], ANIM.move, .1, 9), healthy);
  assert.deepEqual(draw('guard', ['legR', 'armL'], ANIM.down, .5), draw('guard', [], ANIM.down, .5));
});

test('lowering injured arms keeps weapons and shields clear of the ground', () => {
  for (const [type, item] of [['guard', 'spear'], ['shield', 'tower'], ['axeman', 'axe'], ['footman', 'sword']] as const) {
    for (const code of [ANIM.strike, ANIM.move]) for (let i = 0; i < 60; i++) {
      draw(type, ['armR', 'armL', 'body', 'legR', 'legL'], code, i / 60);
      assert(bottom(item) > -.02, `${item} phase ${i}/60`);
    }
  }
});

test('each shield covers its bearer’s hand, forearm and shoulder through the action cycle', () => {
  const toShield = new Matrix4(), fromLimb = new Matrix4(), v = new Vector3();
  for (const [type, shape] of [['guard', 'heater'], ['footman', 'round'], ['shield', 'tower']] as const) {
    for (const action of [ANIM.move, ANIM.strike, ANIM.shield, ANIM.cower, ANIM.down, ANIM.climb, ANIM.throw]) {
      for (const injuries of [[], ['armL'], ['legR', 'armR']] as const) for (let i = 0; i < 20; i++) {
        draw(type, [...injuries], action, i / 20);
        const board = art['b'][shape];
        board.mesh.getMatrixAt(0, toShield);
        toShield.invert();
        for (const key of ['fore', 'upper'] as const) {
          const limb = art['b'][key], vertices = limb.mesh.geometry.attributes.position;
          limb.mesh.getMatrixAt(1, fromLimb);
          fromLimb.premultiply(toShield);
          for (let n = 0; n < vertices.count; n++) {
            v.fromBufferAttribute(vertices, n).applyMatrix4(fromLimb);
            if (Math.abs(v.x) > .35 || Math.abs(v.y) > .63) continue;
            assert(v.z < -.025, `${type} ${key} crosses shield in action ${action}`);
          }
          if (key === 'fore' && action !== ANIM.climb && action !== ANIM.throw) {
            v.set(0, -.255, 0).applyMatrix4(fromLimb);
            assert(v.distanceTo(new Vector3(0, 0, shape === 'tower' ? -.155 : -.115)) < .001);
          }
        }
      }
    }
  }
});
