import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { murmur } from '../src/game/murmur.ts';
import type { Noise } from '../src/game/view/gait.ts';
import { killed, path } from './beasts.ts';

const cam = new THREE.PerspectiveCamera(50, 16 / 9, .1, 200); cam.position.set(0, 1.5, 0); cam.lookAt(0, 1, 5); cam.updateMatrixWorld();
const step = (type: string, z: number, x = 0): Noise => ({ what: 'step', type, x, y: 0, z, speed: 2 });
const listen = (at: number, heard: [string, number, number][]) => (noises: Noise[], tick: number) => murmur(noises, cam, at + tick, (n, v, _p, r = 1) => { heard.push([n, v, r]); }, () => {});

test('one walker is heard at every step, a crowd as a few feet and not as a rattle', () => {
  const alone: [string, number, number][] = [], one = listen(1000, alone);
  for (let t = 0; t < 120; t += 20) one([step('footman', 4)], t);
  assert.equal(alone.filter(x => x[0] === 'tread').length, 6);
  const crowd: [string, number, number][] = [], many = listen(5000, crowd);
  for (let t = 0; t < 120; t += 2) many([step('footman', 4 + t % 7), step('guard', 6 + t % 5)], t);
  const n = crowd.filter(x => x[0] === 'tread').length; assert.ok(n >= 8 && n <= 26, `${n} steps in two seconds of a crowd`);
});
test('steps fade with distance and out of sight, and orcs stomp where men tread', () => {
  const vol = (n: Noise, at: number) => { const h: [string, number, number][] = []; listen(at, h)([n], 0); return h.find(x => ['tread', 'stomp', 'paw'].includes(x[0]) || x[0] === 'bend') ?? ['', 0, 1] as const; };
  const far = vol(step("footman", 10), 1e4)[1], close = vol(step("footman", 3.4), 2e4)[1]; assert.ok(far < .5 * close, `${far} ${close}`);
  assert.ok(vol(step('footman', -4), 3e4)[1] < .5 * vol(step('footman', 4), 4e4)[1]);
  assert.equal(vol(step('orc', 4), 5e4)[0], 'stomp'); assert.equal(vol(step('dog', 4), 6e4)[0], 'paw');
  const bow = (z: number): Noise => ({ ...step('archer', z), what: 'draw', speed: 0 });
  assert.ok(vol(bow(-6), 7e4)[1] < .25 * vol(bow(3), 8e4)[1], 'a bow drawn behind the camera does not drown the one in front');
});
test('pikemen are heard in ranks, each in his own boots, and other crowds are not', () => {
  const count = (type: string, at: number) => { const all: [string, number, number][] = [], hear = listen(at, all); for (let t = 0; t < 120; t += 10) hear([step(type, t % 20 ? 4 : 2)], t); return all.filter(x => x[0] === 'tread').length; };
  assert.ok(count('pikeman', 11e4) >= 11 && count('villager', 12e4) < 9, `${count('pikeman', 13e4)} ${count('villager', 14e4)}`);
});
test('over a wall a man is heard at the edge and as he lands, a crowd only now and then', () => {
  const over = (what: 'edge' | 'land', type = 'footman', z = 5): Noise => ({ ...step(type, z), what, speed: 1 });
  const one: [string, number, number][] = [], hear = listen(9e4, one); hear([over('edge')], 0); hear([over('land')], 130);
  assert.deepEqual(one.map(x => x[0]), ['drag', 'effort', 'land', 'mail']);
  const many: [string, number, number][] = [], crowd = listen(10e4, many); for (let t = 0; t < 120; t += 6) crowd([over('land', 'footman', 5 + t % 5)], t);
  const n = many.filter(x => x[0] === 'land').length; assert.ok(n >= 2 && n <= 7, `${n} heard for 20 landings in two seconds`);
});
test('a dog that dies later in the recording is still heard running', async () => {
  const s = await killed('dog', path('dog', 600, t => [-10 + 4.85 * t / 60, 0, Math.PI / 2]), 300), heard: Noise[] = s.motion.noises = [];
  for (let t = 100; t < 220; t++) s.draw(t);
  assert.ok(heard.length > 8, `${heard.length} paws`);
  heard.length = 0; for (let t = 330; t < 400; t++) s.draw(t);
  assert.equal(heard.length, 0);
});
test('Dornak is heard at every forefoot, a running dead bear once for each pair of paws, and its claws on stone', () => {
  const count = (at: number, type: string, speed: number, ticks: number[]) => { const h: [string, number, number][] = [], hear = listen(at, h); for (const t of ticks) hear([{ ...step(type, 5), speed }], t); return h.map(x => x[0]); };
  assert.equal(count(1e5, 'dornak', 1.1, [0, 49, 98, 147]).filter(n => n === 'beast').length, 4);
  assert.deepEqual(count(2e5, 'zombear', 4.8, [166, 170, 181, 188, 198, 202, 213, 220]), ['bound', 'pound', 'bound', 'pound', 'bound', 'pound', 'bound', 'pound']); // the paws, and the weight on them
  const run: [string, number, number][] = []; listen(3e5, run)([{ ...step('zombear', 5), speed: 4.8 }], 0); assert.ok(run.every(x => x[2] < .8), `half a ton lands as deep as ${run}`);
  const troll: [string, number, number][] = [], man: [string, number, number][] = []; listen(4e5, troll)([step('troll', 6)], 0); listen(5e5, man)([step('knight', 6)], 0);
  assert.ok(troll[0][1] > 2 * man[0][1] && troll[0][2] < 1.2, `a troll treads ${troll[0]} beside ${man[0]}`);
  assert.deepEqual(count(3e5, 'claws', 1, [0, 6]), ['rake', 'rake']);
  assert.deepEqual(count(6e5, 'scales', 1, [0, 8]), ['scuff', 'scuff']); // boots feeling for a hold on its flank
});
test('a ladder creaks on the shoulder and not once it is put down, and a bear treads heavier than a dog', () => {
  const names = (type: string, at: number) => { const h: [string, number, number][] = []; listen(at, h)([step(type, 4)], 0); return h.map(x => x[0]); };
  assert.ok(names('bar', 11e6).includes('flex')); assert.ok(!names('ladder', 12e6).includes('flex')); assert.ok(names('bear', 13e6).includes('plod')); assert.ok(!names('dog', 14e6).includes('plod'));
});
test('war horses at a gallop roll on, one through the other, and are felt more than heard', () => {
  const all: [string, number, number][] = [], hear = listen(15e4, all), n: Noise = { ...step('warhorse', 6), speed: 5.4 }; for (let t = 0; t < 120; t += 5) hear([{ ...n, z: 6 + 2 * (t / 5 % 3) }], t);
  const deep = all.filter(x => x[0] === 'plod'), ring = all.filter(x => x[0] === 'hoof'); assert.ok(deep.length >= 20, `${deep.length} of 24 hooves`); assert.ok(deep[0][1] > ring[0][1] && deep[0][1] > .45 && deep[0][2] < .7, `${deep[0]}`);
});
