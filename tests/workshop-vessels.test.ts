import assert from 'node:assert/strict';
import test from 'node:test';
import { D, stage } from './reinforce.lab.ts';
import { withGear, fittings, type Fitting } from '../src/sim/fittings.ts';
import { releaseSmoke, obscured, LIFE, plume, type Cloud } from '../src/sim/smoke.ts';
import { HZ } from '../src/sim/tune.ts';
import { FUSE } from '../src/sim/fuse.ts';
import type { V3 } from '../src/sim/model.ts';

function prop(kind: Fitting, id = 'plank-1', y = fittings[kind].size[1] / 2) {
  return withGear({ id, kind: 'plank', x: 0, y, z: 3, yaw: 0 }, kind);
}

test('a pot survives placement and breaks once when dropped', () => {
  const bp = D('timber', []);
  bp.pieces.push(prop('smokePot'));
  const g = stage(bp);
  try {
    const pot = g.s.body('plank-1')!;
    assert.ok(pot);
    assert.equal(g.s.shots.clouds.length, 0);
    pot.rb.setTranslation({ x:0, y:2, z:3 }, true);
    g.step(2 * HZ);
    assert.ok(pot.gone);
    assert.equal(g.log.filter(e => e.cloud).length, 1);
  } finally { g.free(); }
});

test('a falling cask breaks a stationary pot', () => {
  const bp = D('timber', []);
  bp.pieces.push(prop('smokePot'), prop('water', 'plank-2', 2.4));
  const g = stage(bp);
  try {
    assert.equal(g.log.filter(e => e.cloud && e.id === 'plank-1').length, 1);
  } finally { g.free(); }
});

test('smoke interrupts sight in both directions, with close and high sight lines clear', () => {
  const c: Cloud = {start:0, origin:[0,0,0], wind:[0,0], limits:Array(32).fill(6)};
  const a: V3 = [-5,1,0], b: V3 = [5,1,0];
  assert.ok(obscured([c], HZ, a, b));
  assert.ok(obscured([c], HZ, b, a));
  assert.ok(!obscured([c], HZ, [0,1,0], [1,1,0]));
  assert.ok(!obscured([c], HZ, [-5,4,0], [5,4,0]));
  assert.ok(!obscured([c], HZ * LIFE, a, b));
  assert.ok(!obscured([{...c, limits:Array(32).fill(.2)}], HZ, a, b));
  assert.ok(plume({...c, wind:[3,0]}, 2).dx > 0);
});

test('your siege crews hold their fire at people in smoke, and shoot again when it clears', () => {
  for (const kind of ['ballista', 'mangonel'] as const) for (const smoke of [false, true]) {
    const bp = D('timber', []);
    bp.pieces.push({ id: kind + '-1', kind, x: 0, y: .6, z: -3, yaw: 0 });
    const g = stage(bp, [['guard', .5, -4.4], ['guard', -.6, -4.4]]);
    try {
      const o = g.us.recruit('footman', 0, 13); o.hp = o.maxHp = 900; o.nerve = Infinity;
      const hold = () => o.b.rb.setTranslation({ x:0, y:o.y, z:13 }, true), shots = () => g.log.filter(e => e.type === 'fired' && e.id === kind + '-1').length;
      for (let s = 0; s < 18; s++) { if (smoke && s % 2 === 0) for (const z of [-.5, 5, 12]) releaseSmoke(g.s, 'x', [0, .3, z]); g.step(HZ, hold); }
      assert.equal(shots() > 0, !smoke, `${kind}, smoke ${smoke}`);
      if (smoke) { g.step(25 * HZ, hold); assert.ok(shots() > 0, `${kind} never shot again`); }
    } finally { g.free(); }
  }
});

test('raider engines do not hit people through smoke, but keep shooting at the castle', () => {
  const lost = (type: 'ballista' | 'volley' | 'catapult', smoke: boolean) => {
    const g = stage(D('timber', []), [['guard', 0, -2], ['guard', .8, -2]], { engines: [{ id: type + '-1', type, x: 0, z: 15, aim: 'unit' }] });
    try {
      const men = g.us.list.filter(u => u.side === 'home'); for (const u of men) u.hp = u.maxHp = 900;
      for (let s = 0; s < 20; s++) {
        if (smoke && s % 2 === 0) for (const z of [-2, 4, 10]) releaseSmoke(g.s, 'x', [0, .3, z]);
        g.step(HZ, () => men.forEach((u, i) => { u.b.rb.setTranslation({ x:i * .8, y:u.y, z:-2 }, true); }));
      }
      if (type !== 'volley') assert.ok(g.s.engines.list[0].shots > 0, `${type} stopped shooting`);
      return men.reduce((n, u) => n + 900 - u.hp, 0);
    } finally { g.free(); }
  };
  for (const type of ['ballista', 'volley', 'catapult'] as const) { assert.ok(lost(type, false) > 0, type); assert.equal(lost(type, true), 0, type); }
});

test('lighting the workshop powder barrel uses the dwarf fuse and a single blast', () => {
  const bp = D('timber', []);
  bp.pieces.push(prop('powderKeg'));
  const g = stage(bp);
  try {
    const keg = g.s.body('plank-1')!;
    g.s.fire.spark(g.s.pos(keg), keg, 'arrow');
    g.step(FUSE * HZ - 1);
    assert.ok(!keg.gone);
    g.step(5);
    assert.ok(keg.gone);
    assert.equal(g.log.filter(e => e.type === 'blast').length, 1);
  } finally { g.free(); }
});
