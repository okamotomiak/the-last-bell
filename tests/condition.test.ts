import assert from 'node:assert/strict';
import test from 'node:test';
import { bodyChart, engineAt, engineChart, injuriesAt } from '../src/game/condition.ts';
import { BODY_KINDS, PARTS, bodyKind, woundText } from '../src/sim/wounds.ts';
import { newRecording } from '../src/game/recording.ts';
import { Simulation } from '../src/sim/sim.ts';
import { LOST, QS, STRIDE } from '../src/sim/tune.ts';
import { longScenario, newVillage } from '../src/sim/village.ts';
import { RAPIER } from './lab.ts';

function siege() {
  const { blueprint, village } = newVillage('normal', 5);
  village.machines = [{ type: 'ram', x: 0, z: 12, hp: 1.75, lost: 2, crew: 0 }];
  return newRecording(1, blueprint, longScenario(village));
}

test('the body diagram keeps bandages, fresh wounds and shield hits separate while rewinding', () => {
  const r = siege(), id = 'guard-1', wound = { id, yaw: 0, pitch: 0, by: 'raider' };
  r.wounds = [
    { ...wound, tick: 0, part: 'armR', how: 'cut', old: true },
    { ...wound, tick: 1, part: 'shield', how: 'arrow' },
    { ...wound, tick: 2, part: 'legL', how: 'arrow' },
    { ...wound, tick: 3, part: 'legL', how: 'arrow' },
  ];
  const repair = { id, type: 'repair' as const, observed: 'mended', contacts: [], pos: [0, 0, 0] as [number, number, number] };
  r.events.push({ ...repair, tick: 3, other: 'post-1' }, { ...repair, tick: 4 });
  const at = (t: number) => bodyChart(injuriesAt(r, id, t), false);
  assert.deepEqual(at(3).rows.map(x => [x.name, x.state]), [['Right arm', 'bound'], ['Left leg', 'hurt']]);
  assert.equal(at(4).blocked, 1);
  assert.equal(at(4).rows[0].detail, 'Arrow wound ×2');
  assert.deepEqual(at(4).penalties, ['limping']);
  assert.equal(at(0).rows[0].slot, 4);
  assert.equal(at(0).blocked, 0);
  assert.equal(bodyChart([{ part: 'armL', how: 'blow', old: true }, { part: 'armL', how: 'cut' }], true).rows[0].state, 'hurt');
});

test('restored engine integrity, fire, part loss, repair and wreck follow the selected frame', () => {
  const r = siege(), sim = new Simulation(RAPIER, r.blueprint, r.scenario, {});
  for (let i = 0; i < 10; i++) sim.step();
  const d = sim.drain(), b = d.bodies.find(x => x.type === 'ram')!;
  assert.ok(b);
  const first = d.frames.at(-1)!;
  r.frames.push(first);
  assert.deepEqual(engineAt(r, b, first.tick), { hp: .5, lost: 2, fire: false, wrecked: false });
  const frame = (dt: number, hp: number, lost: number, fire: boolean) => {
    const xf = first.xf.slice();
    xf[b.slot * STRIDE + 9] = hp * QS + lost * LOST;
    xf[b.slot * STRIDE + 8] = fire ? 2 * QS : 0;
    r.frames.push({ ...first, tick: first.tick + dt, xf });
  };
  frame(3, .4, 6, true);
  frame(6, 1, 0, false);
  b.died = first.tick + 9;
  assert.equal(engineAt(r, b, b.died).hp, 0);
  assert.deepEqual(engineAt(r, b, first.tick + 6), { hp: 1, lost: 0, fire: false, wrecked: false });
  assert.deepEqual(engineAt(r, b, first.tick + 4), { hp: .4, lost: 6, fire: true, wrecked: false });
  assert.equal(engineChart('ram', 2).penalty, 'Cannot batter');
  assert.equal(engineChart('ram', 1).penalty, '');
  assert.equal(engineChart('tower', 1).penalty, 'Cannot dock');
  assert.equal(engineChart('ballista', 1).penalty, 'Cannot fire');
  assert.deepEqual(engineChart('rocks', 0).rows, []);
});

test('zombies retain the six wound regions without helmet text', () => {
  const shots = [{ part: 'head', how: 'arrow' }, { part: 'legR', how: 'arrow' }] as const;
  assert.equal(bodyChart(shots, false).rows[0].detail, 'Arrow in helmet');
  const zombie = bodyChart(shots, false, 'zombie');
  assert.deepEqual(zombie.rows.map(r => [r.slot, r.detail]), [[1, 'Arrow wound'], [6, 'Arrow wound']]);
  assert.deepEqual(zombie.penalties, ['limping']);
});

test('each fantasy creature has a dedicated six-region chart matching the combat log', () => {
  const injuries = PARTS.map(part => ({ part, how: 'cut' as const }));
  assert.equal(bodyKind('guard'), 'person');
  for (const kind of BODY_KINDS) {
    assert.equal(bodyKind(kind), kind);
    const chart = bodyChart(injuries, false, kind);
    assert.deepEqual(chart.rows.map(r => r.slot), [1, 2, 3, 4, 5, 6]);
    const expected = kind === 'warg' || kind === 'dornak'
      ? ['Head', 'Torso', 'Left foreleg', 'Right foreleg', 'Left hind leg', 'Right hind leg']
      : kind === 'golem' ? ['Brow', 'Rune core', 'Left shoulder joint', 'Right shoulder joint', 'Left knee joint', 'Right knee joint']
      : kind === 'winged' ? ['Head', 'Body', 'Left wing', 'Right wing', 'Left leg', 'Right leg']
      : ['Head', 'Chest', 'Left arm', 'Right arm', 'Left leg', 'Right leg'];
    assert.deepEqual(chart.rows.map(r => r.name), expected);
    for (const [i, w] of injuries.entries()) assert.ok(woundText(w, kind).endsWith(expected[i].toLowerCase()));
  }
  const shot = { part: 'head', how: 'arrow' } as const;
  for (const kind of ['troll', 'warg', 'dornak'] as const) {
    assert.equal(bodyChart([shot], false, kind).rows[0].detail, 'Arrow wound');
    assert.doesNotMatch(woundText(shot, kind), /helmet/);
  }
  assert.equal(bodyChart([shot], false, 'golem').rows[0].detail, 'Chipped');
  assert.doesNotMatch(PARTS.map(part => woundText({ part, how: 'blow' }, 'golem')).join(), /blood|wound|bruis/i);
  assert.equal(bodyChart([shot], false, 'orc').rows[0].detail, 'Arrow in helmet');
});

test('warg wounds refer to paws and bites and preserve old and repeated injuries', () => {
  const paw = { part: 'legL', how: 'spike' } as const;
  const front = { part: 'armR', how: 'arrow' } as const;
  const chart = bodyChart([paw, front, front], false, 'warg');
  assert.deepEqual(chart.penalties, ['limping', 'slower to bite']);
  assert.equal(chart.rows[0].detail, 'Arrow wound ×2');
  assert.equal(chart.rows[1].detail, 'Spike in paw');
  assert.match(woundText(paw, 'warg'), /left hind paw/);
  assert.equal(bodyChart([{ ...paw, old: true }], false, 'warg').rows[0].detail, 'Paw wound · bandaged');
});
