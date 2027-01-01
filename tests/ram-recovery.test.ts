import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { RAPIER, D, yard, Simulation, man } from './people.lab.ts';
import type { RaiderType } from '../src/sim/model.ts';
import { unhand } from '../src/sim/irregulars.ts';
import { grabs, GRAB } from '../src/sim/clubs.ts';
import { ramHands } from '../src/sim/ramCrew.ts';
import { quickerByRam } from '../src/sim/raiders.ts';
import { indexOf, newRecording, pose, frameAt, POSE } from '../src/game/recording.ts';
import { ramGrip, RAM_YOKE } from '../src/game/view/ramPush.ts';

function yardWithRam(types: RaiderType[], archer = false, pole = false) {
  const bp = D('timber', [], null);
  for (let i = -4; i <= 4; i++) {
    const id = 'post-' + (i + 5);
    bp.pieces.push({ id, kind: 'post', x: .76 * i, y: 1.2, z: -2.4, yaw: 0, cut: [.72, 2.4, .72] });
    bp.fastenings.push({ id: 'f-' + (i + 5), a: id, b: 'ground', kind: 'iron' });
  }
  for (const s of [-1, 1]) bp.pieces.push({ id: s < 0 ? 'pit-2' : 'pit-1', kind: 'pit', x: s * 1.12, y: .03, z: 6.05, yaw: 0 });
  if (pole) bp.pieces.push({ id: 'beam-1', kind: 'beam', x: 4, y: .15, z: 8, yaw: 0 });
  if (archer) {
    for (let i = 0; i < 4; i++) bp.pieces.push({ kind: 'stone', id: 'stone-' + (i + 1), x: 2.5, y: .25 + i * .5, z: -3.1, yaw: 0 });
    man(bp, 'archer', 2.5, -3.1, 2);
  }
  const groups = [...new Set(types)].map(type => ({ type, count: types.filter(t => t === type).length, t: 3 }));
  const sc = yard(groups, { engines: [{ id: 'ram-1', type: 'ram', x: 0, z: 8, crew: 4 }] });
  return { sim: new Simulation(RAPIER, bp, sc), rec: newRecording(1, bp, sc) };
}

// Original crew walk into the traps themselves. Nobody teleports to a seat.
function battle(types: RaiderType[], until: number, archer = false) {
  const { sim, rec } = yardWithRam(types, archer), ram = sim.engines.find('ram-1')!;
  try {
    let empty = false, moved = false;
    while (sim.tick < until && !sim.ended) {
      sim.step();
      if (sim.tick >= 269 && !ram.rate) empty = true;
      if (empty && ram.rate && sim.pos(ram.b)[2] < 5) moved = true;
    }
    for (const d of sim.drains()) {
      for (const b of d.bodies) rec.bodies[b.slot] = b;
      rec.frames.push(...d.frames); rec.events.push(...d.events); rec.notes.push(...d.notes);
    }
    assert.equal(rec.events.filter(e => e.type === 'trap' && e.observed.includes('Crew')).length, 4);
    assert.ok(empty);
    return { rec, moved, crew: ram.crew.slice(), rate: ram.rate,
      blow: rec.events.find(e => e.type === 'chop' && e.id === ram.id) };
  } finally { sim.free(); }
}

test('captain directs infantry but leaves the four working places to them', () => {
  const { rec, crew, moved, blow } = battle(['captain', 'footman', 'footman', 'axeman', 'shield'], 1300);
  assert.ok(rec.events.some(e => e.type === 'muster' && e.id === 'captain-1' && e.other === 'ram-1'));
  assert.deepEqual(crew.sort(), ['axeman-1', 'footman-1', 'footman-2', 'shield-1']);
  assert.ok(moved);
  assert.equal(blow?.power, 1300);
});

test('under archer fire spare shields screen the replacement operators', () => {
  const { rec, crew, moved } = battle(['footman', 'footman', 'footman', 'footman', 'shield', 'shield'], 850, true);
  assert.ok(moved);
  assert.equal(crew.filter(id => id.startsWith('footman')).length, 4);
  for (const id of ['shield-1', 'shield-2']) assert.ok(rec.notes.some(n => n.id === id && n.reason.includes('shield in front of Footman')));
});

test('a shield bearer leaves cover when the only other operator needs help', () => {
  const { crew, moved } = battle(['footman', 'shield'], 1050, true);
  assert.deepEqual(crew.sort(), ['footman-1', 'shield-1']);
  assert.ok(moved);
});

test('orcs replace the original crew and deliver a full blow', () => {
  const { moved, crew, blow } = battle(['orc','orc','orc','orc'], 1300);
  assert.ok(moved);
  assert.equal(crew.filter(id => id.startsWith('orc')).length, 4);
  assert.equal(blow?.power, 1300);
});

test('a single hand cannot restart the ram, even with animals or undead nearby', () => {
  assert.equal(ramHands('crew'), 1);
  for (const type of ['warg', 'zombie', 'zombear', 'captain', 'golem', 'bowman']) assert.equal(ramHands(type), 0);
  const { moved, rate } = battle(['footman', 'zombie', 'warg'], 720);
  assert.ok(!moved);
  assert.equal(rate, 0);
});

test('one troll works at half force and two share the beam at full force', () => {
  const one = battle(['troll'], 1700), two = battle(['troll', 'troll'], 1200);
  assert.ok(one.moved && two.moved);
  assert.equal(one.rate, .5);
  assert.equal(one.blow?.power, 650);
  assert.equal(two.blow?.power, 1300);
  assert.ok(two.blow!.tick < one.blow!.tick);
});

test('a giant sets down its stone, then pushes alone with hands on the moving yoke', () => {
  const { rec, crew, blow, moved } = battle(['siegeGiant'], 1250);
  const id = 'siegeGiant-1', idx = indexOf(rec);
  const drop = rec.events.find(e => e.id === id && e.type === 'drop')!;
  const call = rec.notes.find(n => n.id === id && n.state === 'seek' && n.engine === 'ram-1')!;
  const join = rec.events.find(e => e.other === id && e.type === 'manned')!;
  assert.ok(drop.tick < join.tick && join.tick - call.tick >= 60);
  assert.deepEqual(crew, [id]);
  assert.ok(moved);
  assert.equal(blow?.power, 1300);
  const grip = (tick: number) => {
    const a = new Float32Array(POSE);
    assert.ok(pose(rec, idx.slot.get(id)!, tick, frameAt(rec, tick), a));
    return ramGrip(rec, idx, id, 'siegeGiant', new Vector3().fromArray(a), tick)!;
  };
  const palm = grip(600).palms[0].clone();
  assert.ok(Math.abs(palm.y - RAM_YOKE.y) < .1);
  assert.ok(grip(blow!.tick).hit > .9);
  assert.ok(grip(600).palms[0].distanceTo(palm) < 1e-5);
});

test('an expensive breach justifies a detour, a nearly split post does not', () => {
  const { sim } = yardWithRam([], true);
  try {
    const u = sim.units.recruit('footman', 1, 4);
    const post = sim.body('post-5')!;
    assert.ok(quickerByRam(sim, u, post, post, 1, 0, 1));
    const stone = sim.body('stone-1')!;
    assert.equal(quickerByRam(sim, u, stone, stone, 30, 15, .5), false);
    stone.wear = .99;
    assert.equal(quickerByRam(sim, u, stone, stone, 1, 0, 1), false);
    post.wear = .99;
    assert.equal(quickerByRam(sim, u, post, post, 1, 0, 1), false);
  } finally { sim.free(); }
});

test('a giant carrying a captured log releases the real body before taking the ram', () => {
  const { sim } = yardWithRam([], false, true);
  try {
    while (sim.tick < 269 && !sim.ended) sim.step();
    const u = sim.units.recruit('siegeGiant', 4, 9);
    unhand(sim.units, u);
    const log = sim.body('beam-1')!;
    log.shifted = true;
    const groups = log.col.collisionGroups();
    // Finish the normal pickup just before the next call for a replacement.
    Object.assign(u.mem, { step: 'grab', from: sim.tick - GRAB + 1, club: log.id });
    assert.ok(grabs(sim.units, u) && log.held);
    while (sim.tick < 750 && !sim.ended) sim.step();
    const events = sim.drains().flatMap(d => d.events);
    const drop = events.find(e => e.club === 'drops' && e.other === log.id)!;
    const join = events.find(e => e.type === 'manned' && e.other === u.id)!;
    assert.ok(drop.tick < join.tick);
    assert.ok(!log.held && !u.mem.armed);
    assert.equal(log.col.collisionGroups(), groups);
    assert.equal(sim.engines.find('ram-1')!.rate, 1);
  } finally { sim.free(); }
});
