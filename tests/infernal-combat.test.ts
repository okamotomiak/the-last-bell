import assert from 'node:assert/strict';
import test from 'node:test';
import { posts, stones } from './people.lab.ts';
import { D, stage, TOWER } from './reinforce.lab.ts';
import { BELFRY, CALL, HOOK, SOULS } from '../src/sim/infernalStats.ts';
import { INFERNAL_RIDERS } from '../src/sim/model.ts';

test('the belfry favors the archer tower, throws a real Imp, and the Imp rolls and attacks', () => {
  const g = stage(TOWER(), [['archer', 0, 3, 2.85], ['mason', 3, 7]]);
  try {
    g.s.orders.holdFire = true;
    const u = g.us.recruit('infernalGolem', 0, 13);
    assert.equal(g.us.activeRaiders(), INFERNAL_RIDERS + 1);
    assert.ok(g.step(140, () => g.of('imp').length), g.told());
    const wind = g.log.find(e => e.infernal === 'windup')!, shot = g.log.find(e => e.infernal === 'throw')!;
    assert.ok(wind.pos[1] > 2.5); assert.equal(shot.tick - wind.tick, BELFRY.windup);
    const imp = g.of('imp')[0];
    assert.ok(imp.leap);
    assert.equal(u.mem.riders, 2);
    assert.equal(g.us.activeRaiders(), INFERNAL_RIDERS + 1);
    assert.ok(g.step(240, () => imp.mem.rolled), g.told());
    assert.ok(g.us.feet(imp) > 2.5, g.told());
    assert.ok(g.step(150, () => g.us.home[0].hp < g.us.home[0].maxHp), g.told());
    g.step(680);
    assert.equal(g.log.filter(e => e.infernal === 'throw').length, INFERNAL_RIDERS, g.told());
    assert.equal(u.mem.riders, 0);
  } finally { g.free(); }
});

test('a roof intercepts an incoming Imp before it can attack its target', () => {
  const g = stage(null, [['archer', 0, 0]]);
  try {
    g.s.orders.holdFire = true;
    g.s.make('roof-1', null, 'board', [4, .16, 4], [0, 2.4, 0], [0, 0, 0, 1], false, { type: 'roof', mode: 'kinematic' });
    g.us.recruit('infernalGolem', 0, 12);
    assert.ok(g.step(340, () => g.of('imp')[0]?.reason === 'Crashed into a roof'), g.told());
    assert.equal(g.us.home[0].hp, g.us.home[0].maxHp);
  } finally { g.free(); }
});

test('shooting the carriage cancels a windup and spills exactly its surviving riders', () => {
  const g = stage(null, [['archer', 0, 0]]);
  try {
    g.s.orders.holdFire = true;
    const u = g.us.recruit('infernalGolem', 0, 12);
    assert.ok(g.step(24, () => u.castAt));
    const shoot = (y: number) => g.us.arrow(u.b, [0,0,1], 'archer-1', 'Hit by an arrow', [u.x, y, u.z]);
    shoot(u.y); assert.equal(u.mem.carriage, BELFRY.hp);
    for (let i=0; i<BELFRY.hp+1; i++) shoot(u.y+1);
    assert.equal(u.mem.carriage, 0); assert.equal(u.mem.riders, 0);
    assert.equal(g.of('imp').length, 3); assert.equal(g.us.activeRaiders(), 4);
    g.step(240);
    assert.equal(g.log.filter(e => e.infernal === 'spill').length, 1);
    assert.ok(!g.log.some(e => e.infernal === 'throw'));
    assert.ok(u.z < 11, g.told());
  } finally { g.free(); }
});

test('a Hellsmith can mend a damaged carriage', () => {
  const g = stage(null, [['archer', 0, 0]]);
  try {
    g.s.orders.holdFire = true;
    const u = g.us.recruit('infernalGolem', 0, 12);
    u.mem.carriage = BELFRY.hp-2;
    g.us.recruit('hellsmith', 1.6, 12);
    assert.ok(g.step(100, () => u.mem.carriage === BELFRY.hp), g.told());
  } finally { g.free(); }
});

test('a Chain Fiend reels an exposed archer in and a Succubus draws one forward', () => {
  for (const kind of ['chainFiend', 'succubus'] as const) {
    const g = stage(null, [['archer', 0, 0]]);
    try {
      g.s.orders.holdFire = true;
      const hook = kind === 'chainFiend', u = g.us.recruit(kind, 0, hook ? HOOK.range-1 : CALL.range-1);
      const target = g.us.home[0];
      assert.ok(g.step(20, () => u.mem.bait), g.told());
      g.step(hook ? HOOK.ticks : CALL.ticks + 60);
      if (hook) assert.ok(target.hp < target.maxHp, g.told());
      else assert.equal(target.mem.calledBy, u.id, g.told());
      assert.ok(target.z > 1, g.told());
    } finally { g.free(); }
  }
});

test('the Hellhound sits and springs, the Gargoyle dives and the Cinderborn explodes', () => {
  for (const kind of ['hellhound', 'gargoyle', 'cinderborn'] as const) {
    const g = stage(null, [['archer', 0, 0], ['archer', 1, 0], ['archer', -1, 0]]);
    try {
      g.s.orders.holdFire = true;
      const u = g.us.recruit(kind, 0, 5);
      if (kind === 'hellhound') {
        assert.ok(g.step(60, () => u.mem.sit), g.told());
        assert.ok(g.step(31, () => u.leap), g.told());
        assert.equal(g.s.tick - Number(u.mem.sit), 30);
      }
      assert.ok(g.step(700, () => g.us.home.some(o => o.hp < o.maxHp)), g.told());
      if (kind === 'cinderborn') assert.equal(u.state, 'down', g.told());
    } finally { g.free(); }
  }
});

test('only one Soul Reaper heals from each death, up to six windows per lantern', () => {
  const g = stage(null);
  try {
    const a = g.us.recruit('soulReaper', 0, 6), b = g.us.recruit('soulReaper', 0, 11);
    a.hp = 1; b.hp = 1;
    for (let i=0;i<SOULS.max;i++) {
      const o = g.us.recruit('imp', i*.3, 7);
      g.us.hurt(o, o.hp, 'ground', 'Fell', 'blow');
    }
    assert.equal(a.mem.souls, SOULS.max);
    assert.equal(a.hp, 1 + SOULS.max); assert.equal(b.hp, 1);
  } finally { g.free(); }
});

test('an empty Golem pounds stone, a Pit Lord stamps it and an Imp can chop posts', () => {
  for (const kind of ['infernalGolem', 'pitLord', 'imp'] as const) {
    const g = stage(kind === 'imp' ? D('timber', posts(), 'iron') : D('timber', stones(4), 'mortar'));
    try {
      const u = g.us.recruit(kind, 0, .5, undefined, 0);
      assert.ok(g.step(800, () => g.log.some(e => e.id === u.id && e.type === 'chop')), g.told());
      if (kind === 'pitLord') {
        assert.ok(g.step(100, () => g.log.some(e => e.infernal === 'stamp')), g.told());
        assert.ok(g.us.led(g.us.recruit('imp', 1, .5)));
      }
    } finally { g.free(); }
  }
});

test('a Gargoyle can land and ring when no defenders are exposed', () => {
  const g = stage(null);
  try {
    const u = g.us.recruit('gargoyle', 0, 4);
    assert.ok(g.step(800, () => u.cap > 0), g.told());
  } finally { g.free(); }
});

test('a Cinderborn can breach a wall when there are no exposed targets', () => {
  const g = stage(D('timber', posts(), 'iron'));
  try {
    const u = g.us.recruit('cinderborn', 0, 3);
    assert.ok(g.step(460, () => g.log.some(e => e.id === u.id && e.type === 'blast')), g.told());
    assert.ok(u.z < -.6);
  } finally { g.free(); }
});

test('a fresh recording accounts for partially filled and broken carriages', () => {
  const g = stage(null);
  try {
    const a = g.us.recruit('infernalGolem', -2, 5, undefined, 1, 2);
    const b = g.us.recruit('infernalGolem', 2, 5, undefined, 0, 0);
    g.s.drain(); g.us.again();
    const { events } = g.s.drain();
    assert.ok(events.some(e => e.id === a.id && e.infernal === 'seats' && e.power === 1));
    assert.ok(events.some(e => e.id === b.id && e.infernal === 'spill'));
    assert.equal(g.us.activeRaiders(), 3);
  } finally { g.free(); }
});
