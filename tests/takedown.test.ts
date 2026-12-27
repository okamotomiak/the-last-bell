// Actual defenders, winches, contacts and orders. No scripted role choices.
import assert from 'node:assert/strict';
import test from 'node:test';
import { D, stage, type Man } from './reinforce.lab.ts';
import type { Put } from './designs.ts';
import type { Blueprint } from '../src/sim/model.ts';
import { tied } from '../src/sim/flight.ts';
import { crawls } from '../src/sim/golem.ts';
import { wrap } from '../src/sim/math.ts';
import { NECK } from '../src/sim/neck.ts';
import { behind } from '../src/sim/rear.ts';
import { steamAt, steamCost, steamLeft } from '../src/sim/steam.ts';
import { bowed, claimed, failure, grips, LEVERAGE } from '../src/sim/takedown.ts';
import { canCircle } from '../src/sim/trip.ts';
import { HZ } from '../src/sim/tune.ts';
import { SWAT } from '../src/sim/vanguard.ts';

const pair: Man[] = [['vanguard', -.6, 0], ['vanguard', 0, 10]];
const three: Man[] = [['vanguard', -5, 5], ['vanguard', 5, 5], ['vanguard', 0, 10]];
const ground = { march: true as const, terrain: [] };
function field(men = three, type: 'siegeGiant' | 'troll' | 'golem' = 'siegeGiant', seed = 1) {
  const bp = D('timber', []) as Blueprint;
  bp.seed = seed;
  const g = stage(bp, men, ground), o = g.us.recruit(type, 0, 5);
  o.yaw = Math.PI;
  return { ...g, o, dwarves: g.us.home, shots: () => g.log.filter(e => e.type === 'cable') };
}

test('one front winch pulls the face down before a single attacker takes the exposed neck', () => {
  const g = field(pair);
  try {
    const { o, dwarves: [front, rear] } = g;
    assert.ok(g.step(90, () => g.shots().length === 1));
    const [face] = g.shots();
    assert.equal(face.snare, 'face');
    assert.equal(face.id, front.id);
    assert.equal(face.other, o.id);
    assert.ok(face.pos[1] > 3.4 && face.pos[2] < o.z);
    assert.equal(grips(o), 0, 'a shot still in the air gives no help');
    assert.ok(g.step(90, () => g.shots().length === 2));
    assert.ok(bowed(o, g.s.tick) > .7);
    assert.equal(grips(o, rear), 1);
    assert.equal(grips(o, front), 0);
    assert.equal(g.shots()[1].id, rear.id);
    assert.ok(g.step(5 * HZ, () => g.log.some(e => e.type === 'chop')), g.told());
    assert.equal(o.mem.rider, rear.id);
    assert.equal(grips(o), 1);
    assert.ok(Math.cos(Math.atan2(rear.x - o.x, rear.z - o.z) - o.yaw) < -.85);
    const paid = g.log.filter(e => e.id === front.id && e.steam);
    assert.ok(paid.length >= 2 && paid.every(e => e.steam?.action === 'brace'));
    assert.equal(steamAt(g.log, front.id, g.s.tick), steamLeft(front, g.s.tick));
    assert.ok(g.step(8 * HZ, () => o.hp <= 0), g.told());
    g.step(1);
    assert.equal(g.log.filter(e => e.type === 'chop').length, NECK.siegeGiant!.blows);
    assert.ok(g.log.some(e => e.type === 'unhook' && e.id === front.id));
    assert.equal(claimed(o), false);
  } finally { g.free(); }
});

test('three vanguards pin opposite arms, then only the remaining line helps after a new order', () => {
  const g = field();
  try {
    const { o, dwarves: [left, right, rider] } = g;
    assert.ok(g.step(4 * HZ, () => !!o.mem.rider), g.told());
    const shots = g.shots();
    assert.equal(shots.find(e => e.snare === 'armL')?.id, left.id);
    assert.equal(shots.find(e => e.snare === 'armR')?.id, right.id);
    assert.equal(o.mem.rider, rider.id);
    assert.equal(grips(o, rider), 2);
    assert.equal(shots.length, 3);
    g.s.command({ type: 'stay', ids: [left.id], hold: true });
    g.step(2);
    assert.equal(grips(o, rider), 1);
    assert.ok(g.log.some(e => e.type === 'unhook' && e.id === left.id));
    assert.equal(left.mem.held, 1);
    right.mem.steam = 0; right.mem.steamTick = g.s.tick;
    g.step(68);
    assert.ok(g.log.some(e => e.type === 'unhook' && e.id === right.id));
    assert.equal(grips(o), 0);
    assert.equal(claimed(o), false);
    assert.equal(o.mem.rider, rider.id, 'he still has his own axes');
    assert.equal(g.log.filter(e => e.type === 'latch').length, 1);
    assert.ok(steamLeft(right, g.s.tick) >= 0);
  } finally { g.free(); }
});

test('helpers starting shoulder to shoulder move to different sides before shooting', () => {
  const g = field([['vanguard', -1, -4], ['vanguard', 1, -4], ['vanguard', 0, -4]], 'siegeGiant', 3); // one in which the giant does not tear loose first
  try {
    const fired = new Map<string, number>();
    g.step(8 * HZ, () => {
      for (const e of g.shots()) if (e.snare && !fired.has(e.snare)) {
        const u = g.us.find(e.id)!;
        fired.set(e.snare, Math.sin(Math.atan2(u.x - g.o.x, u.z - g.o.z) - g.o.yaw));
      }
      return grips(g.o) === 2;
    });
    assert.ok(fired.get('armL')! > .3 && fired.get('armR')! < -.3, g.told());
    assert.equal(grips(g.o), 2);
  } finally { g.free(); }
});

for (const count of [2, 3]) test(count + ' starting in front have to get a real rear angle before the attacker can fire', () => {
  const g = field([['vanguard', -2, -3], ['vanguard', 2, -3], ['vanguard', 0, -3]].slice(0, count) as Man[], 'siegeGiant', 2); // one in which the giant does not tear loose first
  try {
    const { o, dwarves } = g;
    const facing = (x: number, z: number) => Math.cos(Math.atan2(x - o.x, z - o.z) - o.yaw);
    assert.ok(dwarves.every(u => facing(u.x, u.z) > .9));
    const track = new Map(dwarves.map(u => [u.id, { x: u.x, z: u.z, wide: false, behind: false }]));
    let who = '';
    assert.ok(g.step(12 * HZ, () => {
      for (const u of dwarves) {
        const p = track.get(u.id)!;
        assert.ok(Math.hypot(u.x - p.x, u.z - p.z) < .35, 'no jumps between positions');
        p.x = u.x; p.z = u.z;
        if (Math.abs(facing(u.x, u.z)) < .1 && Math.hypot(o.x - u.x, o.z - u.z) > 2) p.wide = true;
        if (p.wide && facing(u.x, u.z) < -.6) p.behind = true;
      }
      const shot = g.shots().find(e => !e.snare && e.other === o.id);
      if (shot && !who) {
        who = shot.id;
        const u = g.us.find(who)!;
        assert.ok(track.get(who)!.behind && facing(u.x, u.z) < -.54);
        assert.ok(facing(shot.pos[0], shot.pos[2]) < -.54, 'the actual barbs are on the rear surface');
        assert.equal(grips(o, u), count - 1);
      }
      if (who) assert.ok(behind(g.us.find(who)!, o, .2));
      return o.mem.rider;
    }), g.told());
    assert.equal(o.mem.rider, who);
  } finally { g.free(); }
});

for (const when of ['aim', 'fly']) test('turning to face the attacker during ' + when + ' breaks the neck attempt', () => {
  const g = field(pair);
  try {
    const { o, dwarves: [, u] } = g;
    assert.ok(g.step(5 * HZ, () => u.mem.step === when && g.shots().length === 2));
    assert.ok(behind(u, o));
    o.yaw = Math.atan2(u.x - o.x, u.z - o.z);
    g.step(5);
    assert.ok(!u.mem.latch && !claimed(o) && !tied(u));
    assert.ok(g.log.some(e => e.type === 'unhook' && e.id === u.id));
    if (when === 'aim') assert.ok(!g.log.some(e => e.steam?.action === 'attack'));
    g.step(HZ);
    assert.ok(!g.log.some(e => e.type === 'latch' || e.type === 'chop'));
  } finally { g.free(); }
});

test('a solo dwarf also clears the shoulder before aiming at a wounded neck', () => {
  const g = stage(null, [['vanguard', .5, -4]]);
  try {
    const u = g.us.home[0], o = g.us.recruit('siegeGiant', 0, 8);
    o.mem.neck = 1;
    assert.ok(!behind(u, o));
    let casts = 0;
    assert.ok(g.step(22 * HZ, () => {
      if (g.log.some(e => e.tick === g.s.tick && e.type === 'cable' && e.other === o.id)) {
        assert.ok(behind(u, o, .5), 'no frontal shot can climb through to the back');
        casts++;
      }
      return o.mem.rider === u.id;
    }), g.told());
    assert.ok(casts > 0 && behind(u, o, .93));
  } finally { g.free(); }
});

test('a dwarf ordered to stand, one without pressure and a powder carrier cannot be commandeered', () => {
  const g = field([...three, ['demolitionist', 2, 0]]);
  try {
    const [left, right, rider, barrel] = g.dwarves;
    g.s.command({ type: 'stay', ids: [left.id], hold: true });
    right.mem.steam = 0; right.mem.steamTick = g.s.tick;
    assert.ok(g.step(HZ, () => g.shots().length), g.told());
    assert.equal(g.shots()[0].id, rider.id);
    assert.ok(!g.shots()[0].snare && !claimed(g.o));
    assert.equal(steamLeft(barrel, g.s.tick), 100);
    assert.equal(steamLeft(left, g.s.tick), 100);
  } finally { g.free(); }
});

test('an intervening wall ends the hold and cancels the follow-up shot', () => {
  const wall = D('timber', Array.from({ length: 6 }, (_, k) => [-2.2, -1.1, 0, 1.1, 2.2].map(x => ['stone', x, 2, k] as Put)).flat()) as Blueprint;
  const g = stage(wall, [['vanguard', -.5, -4], ['vanguard', 1, -4]], ground);
  try {
    const o = g.us.recruit('siegeGiant', 0, 0); o.yaw = Math.PI;
    assert.ok(g.step(100, () => grips(o) === 1), g.told());
    o.b.rb.setTranslation({ x: 0, y: o.y, z: 5 }, true);
    g.step(HZ);
    assert.equal(claimed(o), false);
    assert.equal(g.log.filter(e => e.type === 'cable' && e.other === o.id).length, 1);
    assert.ok(g.log.some(e => e.type === 'unhook'));
    assert.ok(!g.log.some(e => e.steam?.action === 'attack'));
  } finally { g.free(); }
});

test('the actual chance improves multiplicatively but both a pair and a trio can be thrown', () => {
  for (const chance of [SWAT.front, SWAT.else, NECK.siegeGiant!.off]) {
    assert.equal(failure(chance, 0), chance);
    let odds = (1 - chance) / chance;
    for (const n of [1, 2]) {
      const p = failure(chance, n);
      assert.ok(p > 0 && p < chance);
      assert.ok(Math.abs((1 - p) / p / odds - LEVERAGE) < 1e-8);
      odds = (1 - p) / p;
    }
  }
  for (const men of [pair, three]) {
    const g = field(men, 'siegeGiant', men === pair ? 3 : 8);
    try {
      assert.ok(g.step(5 * HZ, () => !!g.o.mem.rider));
      assert.equal(grips(g.o), men.length - 1);
      assert.ok(g.step(7 * HZ, () => g.log.some(e => e.type === 'unlatch' && e.inferred === 'thrown')), g.told());
      assert.ok(g.o.hp > 0);
      g.step(2);
      assert.equal(claimed(g.o), false);
      assert.equal(grips(g.o), 0);
    } finally { g.free(); }
  }
});

test('a complete powered turn can topple the golem or let it escape', () => {
  for (const seed of [1, 5]) {
    const g = field(three, 'golem', seed);
    try {
      const { o } = g;
      assert.ok(g.step(7 * HZ, () => g.dwarves.some(u => u.mem.step === 'circle')), g.told());
      const runner = g.dwarves.find(u => u.mem.step === 'circle')!;
      assert.ok(tied(runner));
      assert.equal(grips(o), 2);
      const cast = g.log.find(e => e.steam?.action === 'circle')!;
      assert.ok(cast.steam!.cost >= steamCost(2 * Math.PI * 2.5));
      assert.deepEqual(g.shots().map(e => e.snare).sort(), ['legL', 'legR', 'loop']);
      const bearing = () => Math.atan2(runner.x - o.x, runner.z - o.z);
      let prev = bearing(), angle = 0;
      assert.ok(g.step(5 * HZ, () => {
        const now = bearing();
        angle += wrap(now - prev); prev = now;
        return g.log.some(e => e.type === 'trip');
      }), g.told());
      assert.ok(Math.abs(angle) >= Math.PI * 2 && Math.abs(angle) < Math.PI * 2 + .15);
      assert.equal(tied(runner), false);
      assert.equal(grips(o), 0);
      assert.equal(g.log.filter(e => e.type === 'unhook').length, 3);
      assert.equal(g.log.find(e => e.type === 'trip')!.inferred, seed === 1 ? 'tripped' : 'escaped');
      if (seed === 1) {
        assert.ok(crawls(o) && o.act?.kind === 'crash' && o.hp > 0);
        assert.ok(g.step(2 * HZ, () => g.log.some(e => e.type === 'slam' && e.id === o.id)));
      } else assert.ok(!crawls(o) && o.hp === o.maxHp);
    } finally { g.free(); }
  }
});

test('a lost partner breaks a two-dwarf ankle circuit without a free trip', () => {
  const g = field(pair, 'golem', 2);
  try {
    const { o } = g;
    assert.ok(g.step(7 * HZ, () => g.dwarves.some(u => u.mem.step === 'circle')));
    const runner = g.dwarves.find(u => u.mem.step === 'circle')!;
    const anchor = g.dwarves.find(u => u !== runner)!;
    g.step(30);
    g.us.topple(anchor, 'Knocked over', o.id);
    g.step(1);
    assert.ok(!tied(runner) && !runner.mem.ride && !claimed(o));
    assert.ok(!crawls(o) && !g.log.some(e => e.type === 'trip'));
    assert.ok(g.log.some(e => e.id === runner.id && e.type === 'unhook'));
  } finally { g.free(); }
});

test('one anchor is enough for a trip, but an order to the runner cuts the circuit short', () => {
  for (const stop of [true, false]) {
    const g = field(pair, 'golem', 2);
    try {
      assert.ok(g.step(7 * HZ, () => g.dwarves.some(u => u.mem.step === 'circle')));
      const runner = g.dwarves.find(u => u.mem.step === 'circle')!;
      assert.equal(grips(g.o), 1);
      g.step(55);
      if (stop) g.s.command({ type: 'stay', ids: [runner.id], hold: true });
      assert.ok(g.step(5 * HZ, () => !claimed(g.o)));
      assert.equal(!!g.log.find(e => e.type === 'trip'), !stop);
      assert.equal(crawls(g.o), !stop);
      assert.equal(g.log.filter(e => e.type === 'unhook').length, 2);
      assert.ok(!tied(runner) && !runner.mem.ride && !runner.mem.step);
      if (stop) assert.equal(runner.mem.held, 1);
    } finally { g.free(); }
  }
});

test('the runner checks the far side of a golem before committing to a circuit', () => {
  const bp = D('timber', [['stone', 0, 6.75], ['stone', 0, 6.75, 1]]) as Blueprint;
  const g = stage(bp, [['vanguard', -4, 1], ['vanguard', 4, 1]], ground);
  try {
    const o = g.us.recruit('golem', 0, 4);
    assert.ok(!canCircle(g.us, g.us.home[0], o));
    g.step(6 * HZ);
    assert.ok(!g.log.some(e => e.snare || e.type === 'trip'));
  } finally { g.free(); }
});

test('a blocked back forces the attacker to stay on his own side of the wall', () => {
  const wall = Array.from({ length: 5 }, (_, i) => Array.from({ length: 11 }, (_, x) => ['stone', (x - 5) * 1.1, 5.9, i] as Put)).flat();
  const g = stage(D('timber', wall) as Blueprint, [['vanguard', -2, 0], ['vanguard', 2, 0]], ground);
  try {
    const o = g.us.recruit('siegeGiant', 0, 5);
    o.yaw = Math.PI;
    assert.ok(g.step(2 * HZ, () => !!grips(o)), g.told());
    g.step(8 * HZ, () => {
      assert.ok(g.us.home.every(u => u.z < 5.9 || g.us.feet(u) > 2));
      return !claimed(o);
    });
    assert.ok(!claimed(o));
    assert.ok(!g.log.some(e => e.type === 'latch' || e.type === 'chop' || e.steam?.action === 'attack'));
  } finally { g.free(); }
});

test('separate teams claim distinct giants and release only their own cables', () => {
  const men: Man[] = [-4, 4].flatMap(x => [['vanguard', x, 0], ['vanguard', x, 10]] as Man[]);
  const g = field(men);
  try {
    const { o } = g, other = g.us.recruit('siegeGiant', 4, 5);
    o.b.rb.setTranslation({ x: -4, y: o.y, z: 5 }, true);
    other.yaw = Math.PI;
    assert.ok(g.step(3 * HZ, () => grips(o) === 1 && grips(other) === 1), g.told());
    const left = g.shots().find(e => e.other === o.id && e.snare === 'face')!;
    assert.notEqual(left.id, g.shots().find(e => e.other === other.id && e.snare === 'face')!.id);
    g.us.topple(g.us.find(left.id)!, 'Knocked down', o.id);
    g.step(3);
    assert.ok(!claimed(o) && grips(other) === 1);
    assert.ok(g.step(5 * HZ, () => other.mem.rider), g.told());
  } finally { g.free(); }
});
