import assert from 'node:assert/strict';
import test from 'node:test';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { HZ } from '../src/sim/tune.ts';
import { RAPIER, row, Simulation } from './people.lab.ts';
import { layout } from './yards.ts';

function ford(ladders: boolean) {
  const scenario = survivalScenario(newSurvival('normal', 1, 'classic', false, 'ford'));
  const flanks = ladders ? [-8, 8] : [8];
  const walls = flanks.flatMap(x => row('post', 8, x - 2.52, .72, 8.7));
  walls.push(['post', -1.7, 8.65], ['post', 1.7, 8.65]);
  const b = layout('survival', 1, 1, walls, [], 'iron');
  b.pieces.push({ id: 'merlon-1', kind: 'merlon', x: 0, z: 12.3, y: 1.5, yaw: 0, cut: [3.6, 3, .32], fixed: true });
  if (ladders) for (const [i, x] of [-.8, 0, .8].entries()) {
    b.pieces.push({ id: 'plank-' + (i + 1), kind: 'plank', x, z: 15.5, y: .51, yaw: 0, cut: [.52, 1, 1.35], gear: { kind: 'dog' } });
  }
  const s = new Simulation(RAPIER, b, { ...scenario, groups: [], engines: [], repel: false });
  for (let i = 0; i < 100; i++) s.step();
  const men = Array.from({ length: 13 }, (_, i) => s.units.recruit(ladders && i < 6 ? 'ladder' : 'footman', (i % 5 - 2) * .84, 14 + Math.floor(i / 5) * 1.2));
  return { s, men };
}

test('a column follows the bank to the open ford without turning back to muster', t => {
  const { s, men } = ford(false);
  t.after(() => s.free());
  for (let i = 0; i < 18 * HZ && !s.result; i++) {
    s.step();
    for (const u of men) assert.notEqual(u.mem.job, 'muster', u.id + ' at ' + s.tick);
  }
  assert.ok(men.every(u => u.z < 8 && u.hp > 0));
});

test('raiders waiting for crowded ladders stay near their place in line', t => {
  const { s, men } = ford(true);
  t.after(() => s.free());
  const waiting = new Map<string, { x: number; z: number }>();
  let queued = 0;
  for (let i = 0; i < 18 * HZ && !s.result; i++) {
    s.step();
    for (const u of men) {
      if (u.mem.job !== 'muster' || !u.mem.turn) {
        waiting.delete(u.id);
        continue;
      }
      queued++;
      const start = waiting.get(u.id);
      if (!start) waiting.set(u.id, { x: u.x, z: u.z });
      else assert.ok(Math.hypot(u.x - start.x, u.z - start.z) < 1, u.id + ' left the queue at ' + s.tick);
    }
  }
  assert.ok(queued > HZ);
  assert.ok(men.every(u => u.z < 8));
});

test('ladder crews bypass their catapult and bridge the ford', t => {
  const save = newSurvival('normal', 1, 'classic', false, 'ford');
  const s = new Simulation(RAPIER, save.blueprint, {
    ...survivalScenario(save), groups: [], repel: false,
    engines: [{ id: 'catapult-1', type: 'catapult', x: 0, z: 16, yaw: 180 }],
  });
  t.after(() => s.free());
  for (let i = 0; i < 100; i++) s.step();
  assert.ok(s.nav.onEngine(s.nav.cell(0, 16)));
  for (let i = 0; i < 6; i++) s.units.recruit('ladder', i - 2.5, 19);
  let crossed = false;
  for (let i = 0; i < 10 * HZ; i++) {
    s.step();
    for (const l of s.units.ladders.list) {
      if (l.spot) assert.ok(l.spot.flat, l.id + ' aimed at a wall in an empty yard at tick ' + s.tick);
      if (l.link?.crossing) crossed = true;
    }
  }
  assert.ok(crossed, 'the crew laid a ladder across the water');
});
