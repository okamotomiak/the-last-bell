// What the game says about a Dornak and plays for it, outside the battle itself.
import assert from 'node:assert/strict';
import test from 'node:test';
import { newRecording, indexOf } from '../src/game/recording.ts';
import { moodletsAt } from '../src/game/moodlets.ts';
import { readSiege, headcount, LIMIT, siegeScenario } from '../src/game/siege.ts';
import { soundOf } from '../src/game/sound.ts';
import { deathSounds } from '../src/game/view/deaths.ts';
import { fateAt } from '../src/game/view/gore.ts';
import { newVillage, longScenario } from '../src/sim/village.ts';
import { QP, QQ, STRIDE, type BodyMeta } from '../src/sim/tune.ts';

function scene() {
  const { blueprint, village } = newVillage('normal', 1), r = newRecording(1, blueprint, longScenario(village));
  const b: BodyMeta = { id: 'dornak-1', type: 'dornak', slot: 0, kind: 'unit', side: 'raid', frame: false, born: 0, died: Infinity, parent: null, cut: [false, false], dims: [.72, .33, .72] };
  r.bodies.push(b); return { r, b };
}
test('its panel tells whether riders lead it, it goes home, or it has turned on someone', () => {
  const { r, b } = scene(), title = (tick: number) => { const m = moodletsAt(r, b, tick); assert.equal(m.length, 1); return m[0].title; };
  r.notes.push({ tick: 1, id: b.id, state: 'seek', reason: 'Carrying bowmen to the wall', route: null }, { tick: 100, id: b.id, state: 'retreat', reason: 'Walking home', route: null }, { tick: 200, id: b.id, state: 'retreat', reason: 'Charging Guard 01', route: null });
  assert.deepEqual([50, 150, 250].map(title), ['Led by its riders', 'Going home', 'Angry']);
});
test('a siege of your own counts its riders among the people', () => {
  const x = readSiege({ people: { footman: 5, dornak: 99 }, engines: [] }); assert.equal(x.people.dornak, Math.floor((LIMIT.people - 5) / 4)); assert.ok(headcount(x) <= LIMIT.people);
  assert.equal(headcount({ ...x, people: { ...x.people, dornak: 1 }, engines: [] }), 9);
  assert.equal(siegeScenario(x).groups.find(g => g.type === 'dornak')!.count, x.people.dornak);
});
test('its blows, its voice and its death have sounds of their own', () => {
  const e = (type: string, power?: number) => ({ type, tick: 60, id: 'dornak-1', pos: [0, 0, 0], observed: '', power }) as unknown as Parameters<typeof soundOf>[0];
  const [ram, toss, body] = [.55, .15, .8].map(p => soundOf(e('slam', p), 'dornak')!); assert.equal(new Set([ram, toss, body].map(s => s[0])).size, 3);
  assert.notDeepEqual(body, soundOf(e('slam', .8), 'golem')); assert.ok(soundOf(e('bellow'), 'dornak')![2]! < .7); assert.ok(soundOf(e('kneel'), 'dornak'));
  const { r, b } = scene(); r.bodies.push({ ...b, id: 'golem-1', type: 'golem', slot: 1 }); // it stands, sinks and lies on its side
  for (let t = 0; t <= 300; t += 3) { const u = Math.min(1, Math.max(0, (t - 60) / 60)), xf = new Int16Array(STRIDE); xf[1] = (1.05 - .7 * u) * QP; xf[5] = Math.sin(u * .75) * QQ; xf[6] = Math.cos(u * .75) * QQ; r.frames.push({ tick: t, n: 1, xf } as never); }
  r.events.push({ ...e('down'), other: 'club' } as never); r.wounds!.push({ id: 'dornak-1', tick: 60, part: 'legL', how: 'blow', yaw: 0, pitch: 0, by: 'golem-1', last: true } as never); indexOf(r);
  assert.deepEqual(deathSounds(r, 50, 400).map(s => s.name), ['roar'], 'one cry, its fall is heard as an event of its own');
  assert.equal(fateAt(r, 'dornak-1', 100), undefined, 'it does not come apart like a person');
});
