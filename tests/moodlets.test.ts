import assert from 'node:assert/strict';
import test from 'node:test';
import { newRecording, fireLevel } from '../src/game/recording.ts';
import { humanName, namesIn, rosterLabel } from '../src/game/names.ts';
import { portraitFor } from '../src/game/condition.ts';
import { moodletsAt } from '../src/game/moodlets.ts';
import { newVillage, longScenario } from '../src/sim/village.ts';
import { HZ, QP, QQ, QS, STRIDE, type BodyMeta } from '../src/sim/tune.ts';

const unit = (id = 'guard-1', slot = 0, type: BodyMeta['type'] = 'guard'): BodyMeta =>
  ({ id, type, slot, kind: 'unit', side: 'home', frame: false, born: 0, died: Infinity, parent: null, cut: [false, false], dims: [.3, .6, .3] });

function scene() {
  const { blueprint, village } = newVillage('normal', 1);
  const r = newRecording(1, blueprint, longScenario(village)), b = unit();
  r.bodies.push(b);
  const at = (tick: number) => moodletsAt(r, b, tick);
  const wound = { id: b.id, tick: 10, part: 'legR', how: 'arrow', yaw: 0, pitch: 0, by: 'bowman-1' } as const;
  return { r, b, at, wound };
}

test('a human roster has distinct full names independent of selection order, role changes and replay', () => {
  const { r, b } = scene();
  const roles = ['archer','crossbow','mason','knight','villager','guard','footman','axeman','shield','bowman','ladderman','captain','crew','torch'];
  const names = roles.flatMap(type => Array.from({length: 100}, (_, i) => humanName({id: type + '-' + (i+1)})));
  assert.ok(names.every(Boolean));
  assert.equal(new Set(names).size, names.length);
  assert.equal(rosterLabel(b), 'Johnny Lumberbutt · Guard 01');
  for (const id of ['warg-1','orc-1','troll-1','zombie-1','ladder-1','gate-1','catapult-1','guard-1a']) assert.equal(humanName({id}), null);
  const recruit = { ...unit('archer-1', 1, 'archer'), nameId: 'villager-6' };
  assert.equal(portraitFor('villager', b.id), 'villager');
  assert.equal(portraitFor('villager', recruit.nameId), 'goodwife');
  assert.equal(humanName(recruit), humanName({ id: 'villager-6' }));
  assert.equal(humanName({id:'villager-7',nameId:b.id}), humanName(b));
  r.bodies.push(recruit);
  assert.equal(namesIn('Guard 01 is out of the fight', r, true), 'Johnny the guard is out of the fight');
  assert.equal(namesIn('Guard 01 and Archer 01 saw Guard 02 at Gate 01', r),
    'Johnny Lumberbutt and ' + humanName(recruit) + ' saw Guard 02 at Gate 01');
});

test('an arrow changes the story only from impact until healing, with no future knowledge on rewind', () => {
  const { r, at, wound } = scene();
  r.wounds!.push(wound);
  r.events.push({ type: 'repair', tick: 30, id: wound.id, pos: [0,0,0], observed: '', contacts: [] });
  const hit = at(10);
  assert.match(hit[0].text, /Johnny is limping.*massive arrow.*right leg/);
  assert.equal(at(30)[0].title, 'Steady');
  assert.equal(at(9)[0].title, 'Steady');
  assert.deepEqual(at(10), hit);
  r.events.push({ type: 'down', tick: 40, id: wound.id, pos: [0,0,0], observed: '', contacts: [] });
  assert.deepEqual(at(40), []);
});

test('bandages, shield blocks, two bad legs and an injured bow arm each read differently', () => {
  const { r, b, at, wound } = scene();
  r.wounds!.push({ ...wound, part: 'shield' }, { ...wound, tick: 300, part: 'armL' }, { ...wound, tick: 400, old: true }, { ...wound, tick: 500, part: 'legL' });
  b.type = 'archer';
  assert.equal(at(10)[0].title, 'Relieved');
  assert.equal(at(10 + HZ * 4)[0].title, 'Steady');
  assert.match(at(300)[0].text, /draw the bow.*left arm/);
  assert.match(at(400)[0].text, /bandaged right leg/);
  assert.match(at(500)[0].text, /barely walk/);
});

test('moving, dousing, losing and rewinding a burning beam change fear alongside an existing wound', () => {
  const { r, at, wound } = scene();
  r.wounds!.push(wound);
  r.bodies.push({ ...unit('beam-1', 1, 'beam'), kind: 'board', dims: [6,.3,.3], died: 50 });
  for (const [tick, x, fire] of [[0, 5, 0], [10, 5, .8], [20, 9, .8], [30, 1, 0], [40, 1, .8], [50, 1, .8]]) {
    const xf = new Int16Array(2 * STRIDE);
    xf[8] = QS * 5; // a person striking a pose is never a fire
    xf[STRIDE] = x * QP;
    xf[STRIDE + 6] = QQ;
    xf[STRIDE + 8] = QS * fire;
    r.frames.push({ tick, n: 2, xf });
  }
  const fire = (tick: number) => at(tick).some(m => m.icon === 'fire');
  assert.deepEqual([0,10,20,30,40,50,10].map(fire), [false,true,false,false,true,false,true]);
  assert.match(at(10)[0].text, /Johnny is scared of the nearby fire/);
  assert.match(at(10)[1].text, /limping/);
  assert.equal(fireLevel('engine', 4), .5);
  assert.equal(fireLevel('trap', 2), .9);
  assert.equal(fireLevel('unit', 2), 0);
});

test('low nerve is distinct from actual retreat, with no panic for zombies or soldiers who stand fast', () => {
  const { r, b, at } = scene();
  r.moods!.push({ tick: 1, id: b.id, v: .1 });
  assert.match(at(1)[0].text, /stand fast/);
  b.side = 'raid';
  r.notes.push({ tick: 2, id: b.id, state: 'retreat', reason: 'Lost their nerve', route: null });
  assert.equal(at(1)[0].title, 'Breaking');
  assert.equal(at(2)[0].title, 'Panicked');
  assert.equal(at(0)[0].title, 'Steady');
  b.type = 'zombie';
  assert.equal(at(2)[0].title, 'Mindless');
  b.born = 3;
  assert.deepEqual(at(2), []);
});
