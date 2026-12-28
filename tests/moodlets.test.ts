import assert from 'node:assert/strict';
import test from 'node:test';
import { newRecording, fireLevel } from '../src/game/recording.ts';
import { humanName, namesIn, rosterLabel } from '../src/game/names.ts';
import { portraitFor } from '../src/game/condition.ts';
import { moodletsAt, signs } from '../src/game/moodlets.ts';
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
  assert.equal(hit[0].title, 'Limping');
  assert.match(hit[0].text, /Johnny.*massive arrow.*right leg/);
  assert.equal(at(30)[0].title, 'Calm');
  assert.equal(at(9)[0].title, 'Calm');
  assert.deepEqual(at(10), hit);
  r.events.push({ type: 'down', tick: 40, id: wound.id, pos: [0,0,0], observed: '', contacts: [] });
  assert.deepEqual(at(40), []);
});

test('bandages, shield blocks, two bad legs and an injured bow arm each read differently', () => {
  const { r, b, at, wound } = scene();
  r.wounds!.push({ ...wound, part: 'shield' }, { ...wound, tick: 300, part: 'armL' }, { ...wound, tick: 400, old: true }, { ...wound, tick: 500, part: 'legL' });
  b.type = 'archer';
  assert.equal(at(10)[0].title, 'Relieved');
  assert.equal(at(10 + HZ * 4)[0].title, 'Calm');
  assert.match(at(300)[0].text, /draw the bow.*left arm/);
  assert.match(at(400)[0].text, /bandaged right leg/);
  assert.equal(at(300)[0].title, 'Hurt arm');
  assert.equal(at(400)[0].icon, 'limp');
  assert.equal(at(500)[0].title, 'Both legs hurt');
  assert.equal(at(500)[0].icon, 'legs');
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
  assert.equal(at(10)[0].title, 'Scared of fire');
  assert.equal(at(10)[1].title, 'Limping');
  r.notes.push({ tick: 40, id: wound.id, state: 'repair', reason: 'Throwing water on Beam 01', route: null });
  assert.equal(at(40)[0].icon, 'bucket');
  assert.equal(at(40)[0].title, 'Fighting fire');
  assert.deepEqual(at(10).map(m => m.icon), ['fire', 'limp']);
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
  assert.equal(at(1)[0].title, 'About to run');
  assert.equal(at(2)[0].title, 'Running away');
  assert.equal(at(0)[0].title, 'Calm');
  b.type = 'zombie';
  assert.equal(at(2)[0].title, 'No fear');
  b.born = 3;
  assert.deepEqual(at(2), []);
});

test('each mood has its own legible label and padded woodcut in the exported sprite grid', async () => {
  const { default: sharp } = await import('sharp');
  const { fileURLToPath } = await import('node:url');
  const file = fileURLToPath(new URL('../public/woodcuts/moodlets.webp', import.meta.url));
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject: true});
  const cell = info.width / 5;
  assert.ok(Number.isInteger(cell) && cell >= 80 && info.height === cell * 4);
  const labels = new Set<string>(), images = new Set<string>();
  for (const [col, row, title] of Object.values(signs)) {
    labels.add(title);
    let count = 0, edge = 0, mask = '';
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      const a = data[4 * ((row * cell + y) * info.width + col * cell + x) + 3];
      mask += a > 127 ? '1' : '0';
      if (a > 127) count++;
      if (x === 0 || y === 0 || y === cell - 1 || x === cell - 1) edge += a;
    }
    assert.ok(count > cell * cell * .22, title);
    assert.equal(edge, 0, title);
    images.add(mask);
  }
  assert.equal(labels.size, 20);
  assert.equal(images.size, 20);
});

test('fear, a fall, cover and calm work have distinct expressions, and aiming only shows a bow when shooting', () => {
  const { r, b, at } = scene();
  for (const [tick, v] of [[1, .7], [2, .45], [3, 1]]) r.moods!.push({ tick, id: b.id, v });
  for (const [tick, state, reason] of [
    [3, 'fallen', 'Fell'], [4, 'hide', 'Taking cover'], [5, 'work', 'Working at Woodcutters 01'],
    [6, 'climb', 'Climbing'], [7, 'capture', 'At the bell'], [8, 'shoot', 'Shooting'],
  ] as const) r.notes.push({ tick, state, reason, id: b.id, route: null });
  b.type = 'archer';
  assert.deepEqual(Array.from({length: 9}, (_, i) => at(i)[0].icon),
    ['calm','worried','scared','dizzy','hiding','happy','determined','determined','focused']);
});

test('head and chest injuries use their own symbols, including old wounds', () => {
  for (const part of ['head', 'body'] as const) {
    for (const old of [true, undefined] as const) {
      const { r, at, wound } = scene();
      r.wounds!.push({ ...wound, part, old });
      assert.equal(at(10)[0].icon, part === 'head' ? 'head' : 'chest');
    }
  }
});

test('only a nearby captain still in the fight inspires raiders', () => {
  const { r, b, at } = scene();
  b.side = 'raid';
  const captain = { ...unit('captain-1', 1, 'captain'), side: 'raid' as const };
  r.bodies.push(captain);
  const xf = new Int16Array(2 * STRIDE);
  xf[STRIDE] = QP * 3;
  r.frames.push({ tick: 0, n: 2, xf });
  r.notes.push({ tick: 5, id: captain.id, state: 'retreat', reason: 'Retreat', route: null });
  assert.equal(at(0)[0].icon, 'inspired');
  assert.equal(at(0)[0].title, 'Inspired');
  assert.equal(at(5)[0].icon, 'calm');
});

test('a replay shows hesitation and regrouping only while the raider is doing it', () => {
  const { b, r, at } = scene();
  b.side = 'raid';
  r.moods!.push({ tick: 1, id: b.id, v: 0 }, { tick: 40, id: b.id, v: .65 });
  r.notes.push(
    {tick: 5, id: b.id, state: 'hesitate', reason: 'Taking cover', route: null},
    {tick: 20, id: b.id, state: 'regroup', reason: 'Rejoining a friend', route: null},
    {tick: 40, id: b.id, state: 'seek', reason: 'Back on the road', route: null},
  );
  assert.equal(at(40)[0].title, 'Worried');
  assert.equal(at(22)[0].title, 'Regrouping');
  assert.equal(at(12)[0].title, 'Hesitating');
  assert.equal(at(2)[0].title, 'About to run');
});

test('a scared raider says what frightened them most, and an older recording just leaves it out', () => {
  const { r, b, at } = scene(); b.side = 'raid';
  r.moods!.push({ tick: 1, id: b.id, v: .4 }, { tick: 2, id: b.id, v: .4, why: 'arrows' }, { tick: 3, id: b.id, v: 1, why: 'arrows' });
  assert.match(at(1)[0].text, /^Johnny hesitates/);
  assert.match(at(2)[0].text, /^Shaken by arrows flying close by\. Johnny hesitates/);
  assert.equal(at(3)[0].title, 'Calm');
});

test('the giant’s morale uses its display name', () => {
  const { r } = scene();
  const giant = unit('siegeGiant-1', 1, 'siegeGiant');
  r.bodies.push(giant);
  assert.equal(moodletsAt(r, giant, 0)[0].text, 'This siege giant shows no fear.');
});
