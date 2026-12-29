import assert from 'node:assert/strict';
import test from 'node:test';
import { stage } from './reinforce.lab.ts';
import { HZ, type Shot } from '../src/sim/tune.ts';
import { plungingShot } from '../src/sim/longbow.ts';
import { bowReach } from '../src/sim/ranges.ts';
import { at } from '../src/sim/shots.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { lockOf } from '../src/sim/village.ts';
import { FIGHTERS } from '../src/sim/roster.ts';

test('Longbowmen join the sandbox roster, wave eight and the Better arrows research', () => {
  assert.ok(FIGHTERS.includes('longbow'));
  const base = newSurvival('normal', 823);
  assert.ok(!survivalScenario({ ...base, wave: 7 }).units?.includes('longbow'));
  assert.ok(survivalScenario({ ...base, wave: 8 }).units?.includes('longbow'));
  assert.equal(lockOf('longbow', [])?.id, 'fletching');
  assert.equal(lockOf('longbow', ['fletching']), null);
});

const arrows = (g: ReturnType<typeof stage>) =>
  ([...g.shots.values()] as Shot[]).filter(s => s.by.startsWith('longbow'));
const elevation = ({vel: [x, y, z]}: Shot) => Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI;

test('Three longbowmen loose together, one arrow each, after Hold fire is lifted', t => {
  const g = stage(null, [['longbow', -1, -5], ['longbow', 0, -5], ['longbow', 1, -5]],
    { supply: { credits: 5, spent: 0, rounds: { arrows: 6 } } });
  t.after(g.free);
  g.s.command({ type: 'holdFire', on: true });
  g.us.recruit('footman', 0, 18);
  g.step(2 * HZ);
  assert.equal(arrows(g).length, 0);
  assert.equal(g.s.supply!.rounds.arrows, 6);
  g.s.command({ type: 'holdFire', on: false });
  assert.ok(g.step(4 * HZ, () => arrows(g).length >= 3), g.told());
  const volley = arrows(g);
  assert.equal(new Set(volley.map(a => a.by)).size, 3);
  assert.equal(new Set(volley.map(a => a.born)).size, 1);
  assert.equal(g.s.supply!.rounds.arrows, 3);
  for (const a of volley) {
    assert.ok(a.plunge && elevation(a) >= 35 && elevation(a) <= 45.01, JSON.stringify(a));
    assert.ok(at(a, -a.vel[1] / a.acc[1])[1] > 3.5, JSON.stringify(a));
  }
});

test('Longbowmen switch to a flat shot nearby and have longer reach than archers', t => {
  const g = stage(null, [['longbow', 0, -3]]);
  t.after(g.free);
  assert.ok(bowReach('longbow', 0, 0) > bowReach('archer', 0, 0));
  g.us.recruit('bowman', 0, 7);
  assert.ok(g.step(4 * HZ, () => arrows(g).length), g.told());
  const shot = arrows(g)[0];
  assert.ok(!shot.plunge && elevation(shot) < 12);
});

test('A high shot clears a wall but cannot pass through a canopy on the way down', t => {
  const g = stage(null);
  t.after(g.free);
  const {s} = g;
  const tryShot = () => plungingShot(s, [0, 1.5, -5], [0, 1, 13], [0, 0, 0], '');
  s.w.createCollider(s.R.ColliderDesc.cuboid(3, 1.5, .3).setTranslation(0, 1.5, 4));
  g.step(2);
  assert.ok(!s.shots.sees([0, 1.5, -5], [0, 1, 13]));
  const v = tryShot();
  assert.ok(v);
  s.w.createCollider(s.R.ColliderDesc.cuboid(4, .2, 4).setTranslation(0, 3, 12));
  g.step(2);
  assert.equal(tryShot(), null);
  // Cover raised after release still intercepts the actual projectile.
  s.shots.loose('longbow-1', 'home', [0, 1.5, -5], v, false, true);
  assert.ok(g.step(4 * HZ, () => arrows(g).some(a => Number.isFinite(a.end))));
  const a = arrows(g)[0], impact = at(a, (a.end - a.born) / HZ);
  assert.ok(impact[1] > 2.7 && impact[2] > 8, JSON.stringify(impact));
});

test('A cluster of falling shafts can spook a mounted archer without hitting the horse', t => {
  const g = stage(null, [['guard', 0, -5]]);
  t.after(g.free);
  const rider = g.us.recruit('mountedArcher', 0, 8);
  const horse = g.of('bayHorse')[0], hp = horse.hp;
  g.step(15);
  for (let i = 0; i < 12; i++) {
    g.s.shots.loose('longbow-' + i, 'home', [horse.x + 1.5, 1, horse.z], [0, -10, 0], false, true);
  }
  assert.ok(g.step(HZ, () => rider.reason === 'Steadying the horse under a volley'), g.told());
  assert.equal(horse.hp, hp);
  assert.ok(g.step(2 * HZ, () => rider.reason !== 'Steadying the horse under a volley'));
});

test('The longbowman chooses a high shot over a screen that blocks the archer beside him', t => {
  const g = stage(null, [['longbow', -1, -4], ['archer', 1, -4]]);
  t.after(g.free);
  const {s} = g;
  s.w.createCollider(s.R.ColliderDesc.cuboid(4, 1.4, .3).setTranslation(0, 1.4, 1));
  g.us.recruit('bowman', 0, 15);
  g.step(3 * HZ);
  assert.ok(arrows(g).some(a => a.plunge), g.told());
  assert.ok(![...g.shots.values()].some(a => a.by.startsWith('archer-')));
});
