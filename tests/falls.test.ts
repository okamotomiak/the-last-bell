import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { ANIM, QP, QQ, STRIDE } from '../src/sim/tune.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { newRecording, POSE } from '../src/game/recording.ts';
import { sole, stainHeight } from '../src/game/view/contact.ts';
import { newWalk, PeopleArt } from '../src/game/view/people.ts';
import { World } from '../src/game/view/world.ts';

const sv = newSurvival('easy', 7, 'fantasy'), scenario = survivalScenario(sv);

test('the entire rock footprint stays inside the bevel of a Survival ledge', () => {
  const world = new World(scenario, false);
  try {
    const rocks = world['groundCover'].get('rock')!, m = new Matrix4(), scale = new Vector3();
    let count = 0;
    for (let i = 0; i < rocks.n; i++) {
      rocks.mesh.getMatrixAt(i, m);
      const [x, y, z] = m.elements.slice(12);
      const r = scale.setFromMatrixScale(m).x;
      if (Math.abs(x) > 15 || Math.abs(z) > 6 || y < 3.7) continue;
      const onShelf = scenario.terrain.some(({ c, h }) =>
        Math.abs(x - c[0]) + .6 * r + .21 <= h[0] && Math.abs(z - c[2]) + .6 * r + .21 <= h[2]
        && Math.abs(y - c[1] - h[1]) < r * .2);
      assert.ok(onShelf, 'unsupported rock at ' + [x, y, z]);
      count++;
    }
    assert.ok(count > 1);
  } finally { world.dispose(); }
});

test('stains sit on the floor for different capsule sizes, and never hang over a drop', () => {
  const r = newRecording(1, sv.blueprint, scenario), p = new Float32Array(POSE);
  for (const [radius, half] of [[.34, 1.4], [.25, .6], [.25, .32]]) {
    for (const theta of [0, .7, Math.PI / 2]) {
      p[3] = Math.sin(theta / 2); p[6] = Math.cos(theta / 2);
      p[1] = radius + half * Math.cos(theta);
      const base = sole(p, [radius, half, radius]);
      assert.equal(stainHeight(r, 0, 0, 0, base, 0, .1), 0);
      assert.equal(stainHeight(r, 0, 0, 0, base + .9, 0, .1), null);
    }
  }
  assert.equal(stainHeight(r, 0, 0, 7.9, 3.8, 2, .1), 3.8);
  assert.equal(stainHeight(r, 0, 0, 8.79, 3.8, 2, .1), null);
});

test('recorded platform contact disappears after collapse and returns on rewind', () => {
  const r = newRecording(1, sv.blueprint, { ...scenario, moats: [{ x0: -1, x1: 1, z0: -2, z1: 2 }] });
  const xf = new Int16Array(STRIDE);
  xf[1] = QP; xf[6] = QQ;
  r.frames.push({ tick: 0, xf, n: 1 });
  r.bodies.push({ id: 'bridge-1', slot: 0, parent: null, kind: 'bridge', dims: [2, .2, 4], born: 0, died: 24, frame: false, cut: [false, false] });
  assert.equal(stainHeight(r, 25, 0, 0, 1.1, 0, .1), null);
  assert.equal(stainHeight(r, 25, 0, 0, 0, 0, .1), null);
  assert.equal(stainHeight(r, 16, 0, 0, 1.1, 0, .1), 1.1);
});

const art = new PeopleArt();
function fall(type: 'shield' | 'warg' | 'troll' | 'footman', t: number, angle: number, clock = 0, roll = 0) {
  for (const b of art.all) b.begin();
  const scale = type === 'troll' ? 2 : 1;
  const feet = new Matrix4().makeRotationX(angle).setPosition(0, scale * .18 * (1 - Math.cos(angle)), 0);
  if (roll) feet.multiply(new Matrix4().makeRotationY(roll));
  const walk = newWalk();
  art.draw(type, feet, ANIM.down, t, 0, walk, clock, .016, .42, 0, 0, 0, scale, [], 0,
    undefined, undefined, undefined, undefined, 0);
  return walk.pose;
}
function part(name: 'shin' | 'tower' | 'round' | 'sword' | 'club' | 'barrel' | 'paw', i = 0) {
  const b = art['b'][name], matrix = new Matrix4();
  assert.ok(b.n > i);
  b.mesh.getMatrixAt(i, matrix);
  return matrix;
}

test('the knees buckle before impact and the hands lower their equipment on landing', () => {
  for (const type of ['shield', 'troll', 'footman'] as const) {
    fall(type, .03, 0);
    const shin = part('shin');
    fall(type, .33, 0);
    assert.notDeepEqual(part('shin'), shin);
    assert.notDeepEqual(new Matrix4().extractRotation(part('shin')), new Matrix4().extractRotation(part('shin', 1)));
    for (const angle of [-Math.PI / 2, Math.PI / 2]) {
      const rest = fall(type, 2, angle);
      const weapon = part(type === 'troll' ? 'club' : 'sword');
      assert.ok(Math.abs(weapon.elements[9]) < .01, 'horizontal shaft');
      if (type === 'shield') assert.ok(Math.abs(part('tower').elements[9]) > .99);
      fall(type, .15, 0);
      assert.deepEqual(fall(type, 2, angle, 17), rest);
      assert.deepEqual(part(type === 'troll' ? 'club' : 'sword'), weapon);
    }
  }
});

test('a round shield never flips abruptly when a falling footman rolls onto his back', () => {
  const front = new Vector3(0, 0, 1), prev = new Vector3(0, -1, 0);
  for (let i = 0; i <= 120; i++) {
    fall('footman', 2, Math.PI / 2, 0, -Math.PI * i / 120);
    const next = front.clone().transformDirection(part('round'));
    assert.ok(prev.dot(next) > .98);
    prev.copy(next);
  }
  assert.ok(prev.y > .99);
});

test('warg forepaws fold first and the body comes to rest on its side without breathing', () => {
  fall('warg', .15, 0);
  assert.ok(part('paw').elements[13] > part('paw', 2).elements[13]);
  fall('warg', 2, 0);
  const side = part('barrel');
  assert.ok(Math.abs(side.elements[5]) < .03 && Math.abs(side.elements[9]) < .01);
  fall('warg', 3, 0, 5);
  assert.deepEqual(part('barrel'), side);
});
