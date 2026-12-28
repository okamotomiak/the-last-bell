import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { HAFT, PeopleArt, newWalk } from '../src/game/view/people.ts';
import { ANIM } from '../src/sim/tune.ts';
import type { Wound } from '../src/sim/wounds.ts';

const art = new PeopleArt(), batches = art.all, origin = new Matrix4();
const wound = (part: Wound['part']): Wound => ({ part, how: 'cut', id: 'unit', tick: 10, by: 'foe', yaw: 0, pitch: 0 });
function draw(type: Parameters<PeopleArt['draw']>[0], parts: Wound['part'][], code: number, p: number, tick = 20, shieldHit: Wound['how'] = 'arrow') {
  for (const b of batches) b.begin();
  const walk = newWalk();
  walk.d = p * 1.12;
  art.draw(type, origin, code, p, code === ANIM.move ? 1.12 : 0, walk, 1, 1 / 60, .5, 1, 0, 0, 1, parts.map(part => part === 'shield' ? { ...wound(part), how: shieldHit } : wound(part)), tick);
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
  assert.deepEqual(draw('guard', ['shield'], ANIM.move, .1, 50), healthy);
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
        if (action === ANIM.cower && i > 15) continue; // from .8 on they hang from claws and cover nothing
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

type Tool = 'fore' | 'head' | 'bow' | 'arrow' | 'axe' | 'mattock' | 'bucket' | 'longsword' | 'greatHelm' | 'gauntlet';
function point(name: Tool, instance: number, x: number, y: number, z: number) {
  const batch = art['b'][name], m = new Matrix4();
  assert.ok(batch.n > instance, name);
  batch.mesh.getMatrixAt(instance, m);
  return new Vector3(x, y, z).applyMatrix4(m);
}

test('both hands follow the handle through the swing, clear of the head', () => {
  for (const [type, tool, right, left] of [
    ['axeman', 'axe', ...HAFT], ['villager', 'mattock', .12, -.28], ['knight', 'longsword', 0, -.14],
  ] as const) {
    const knight = type === 'knight', arm = knight ? 'gauntlet' : 'fore';
    for (const hurt of [[], ['armR'], ['armL']] as const) for (let i = 0; i < 60; i++) {
      draw(type, [...hurt], type === 'villager' ? ANIM.work : ANIM.strike, i / 60);
      const head = point(knight ? 'greatHelm' : 'head', 0, 0, .14, 0);
      for (const hand of [0, 1]) {
        const palm = point(arm, hand, 0, -.255, 0);
        assert.ok(palm.distanceTo(point(tool, 0, 0, 0, hand ? left : right)) < .025, tool + ' lost hand at ' + i);
      }
      for (let z = -.22; z < .8; z += .04) assert.ok(head.distanceTo(point(tool, 0, 0, 0, z)) > .18, tool + ' crosses head');
    }
  }
});

test('an arrow is in the hand from the quiver on, stays there until the simulated release and clears the face', () => {
  for (const type of ['archer', 'bowman'] as const) for (const hurt of [[], ['armL'], ['armR']] as const) {
    for (let i = 0; i < 100; i++) {
      draw(type, [...hurt], ANIM.shoot, i / 100);
      assert.equal(art['b'].arrow.n, i >= 9 && i < 55 ? 1 : 0, `${type} ${i}`);
      assert.ok(point('fore', 1, 0, -.255, 0).distanceTo(point('bow', 0, 0, -.07, 0)) < .02);
      if (i < 9 || i >= 55) continue;
      const nock = point('arrow', 0, 0, -.8, 0);
      assert.ok(nock.distanceTo(point('fore', 0, 0, -.255, 0)) < .001);
      assert.ok(nock.distanceTo(point('head', 0, 0, .14, 0)) > .18);
    }
  }
});

test('villagers keep both hands on the bucket through the pour and return with it empty', () => {
  for (let i = 0; i < 60; i++) {
    draw('villager', [], ANIM.throw, i / 60);
    for (const hand of [0, 1]) {
      const palm = point('fore', hand, 0, -.255, 0);
      assert.ok(palm.distanceTo(point('bucket', 0, hand ? .175 : -.175, .035, 0)) < .03);
    }
    if (i === 28) assert.ok(art['b'].splash.n > 0);
  }
  draw('villager', [], ANIM.water, 0);
  assert.equal(art['b'].water.n, 1);
  draw('villager', [], ANIM.water, .9);
  assert.equal(art['b'].water.n, 0);
});

test('at least one boot stays on the ground through steps, swings and blocks', () => {
  for (const action of [ANIM.move, ANIM.strike, ANIM.shield, ANIM.push, ANIM.crank]) {
    for (let i = 0; i < 60; i++) {
      draw('footman', [], action, i / 60);
      assert.ok(Math.abs(Math.min(bottom('shin'), bottom('shin', 1))) < .025);
    }
  }
});

test('a caught arrow follows the shield through recoil and settling', () => {
  function sample(age: number) {
    draw('guard', ['shield'], ANIM.shield, 0, 10 + age);
    const board = new Matrix4(), shaft = new Matrix4();
    art['b'].heater.mesh.getMatrixAt(0, board);
    assert.equal(art['b'].arrow.n, 1);
    art['b'].arrow.mesh.getMatrixAt(0, shaft);
    return { board, local: shaft.premultiply(board.clone().invert()) };
  }
  const start = sample(0), recoil = sample(3), end = sample(40); // full-body shield recoil lasts 0.64 s
  assert.ok(Math.abs(recoil.board.elements[14] - start.board.elements[14]) > .02);
  assert.deepEqual(start.board, end.board);
  assert.ok(start.local.elements.every((v, i) => Math.abs(v - recoil.local.elements[i]) < .00001));
});

test('the warg favors the paw named in the injury diagram, including on rewind', () => {
  const height = (i: number) => {
    const m = new Matrix4();
    art['b'].paw.mesh.getMatrixAt(i, m);
    return m.elements[13];
  };
  const limbs = ['armR', 'armL', 'legR', 'legL'] as const;
  for (const [index, limb] of limbs.entries()) {
    draw('warg', [limb], ANIM.move, .2, 9);
    const before = limbs.map((_, i) => height(i));
    draw('warg', [limb], ANIM.move, .2, 10);
    for (let i = 0; i < 4; i++) assert.ok(Math.abs(height(i) - before[i] - (index === i ? .11 : 0)) < .001);
  }
});

test('a shield catch embeds the knife point and carries the grip through recoil', () => {
  const local = (tick: number) => {
    draw('guard', ['shield'], ANIM.shield, 0, tick, 'cut');
    const { dagger, arrow, heater } = art['b'];
    assert.equal(arrow.n, 0);
    assert.equal(dagger.n, 1);
    const board = new Matrix4(), knife = new Matrix4();
    heater.mesh.getMatrixAt(0, board);
    dagger.mesh.getMatrixAt(0, knife);
    return knife.premultiply(board.invert());
  };
  const hit = local(10), recoil = local(13);
  assert.ok(hit.elements.every((v, i) => Math.abs(v - recoil.elements[i]) < .00001));
  assert.ok(new Vector3(0, 0, .25).applyMatrix4(hit).z < 0);
  assert.ok(new Vector3(0, 0, -.079).applyMatrix4(hit).z > .22);
  draw('guard', ['shield'], ANIM.shield, 0, 9, 'cut');
  assert.equal(art['b'].dagger.n, 0);
});
