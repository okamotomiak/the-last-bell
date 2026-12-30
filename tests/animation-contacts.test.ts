import { threatAt } from '../src/game/story.ts';
import { banksOf } from '../src/game/view/water.ts';
import { LADDER_RUNGS } from '../src/game/view/shapes.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { D, RAPIER, Simulation, man, stones, yard } from './people.lab.ts';
import { build, DESIGNS } from './early.answers.ts';
import { plan, row } from '../src/sim/layout.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { longScenario, newVillage } from '../src/sim/village.ts';
import { MOAT, type Scenario, type Blueprint } from '../src/sim/model.ts';
import { frameAt, indexOf, newRecording, pose, POSE, type Recording } from '../src/game/recording.ts';
import { Painter } from '../src/game/view/painter.ts';
import { TowerCrossing } from '../src/game/view/engines.ts';
import type { Batch } from '../src/game/view/batch.ts';

function record(bp: Blueprint, sc: Scenario, ticks: number, setup?: (sim: Simulation) => void) {
  const sim = new Simulation(RAPIER, bp, sc, {});
  try {
    setup?.(sim);
    for (let i = 0; i < ticks && !sim.ended; i++) sim.step();
    const r = newRecording(1, bp, sc), out = sim.drain();
    for (const b of out.bodies) r.bodies[b.slot] = b;
    const { frames, events, notes, aims, shots, wounds } = out;
    Object.assign(r, { frames, events, notes, aims, shots, wounds });
    return r;
  } finally { sim.free(); }
}

function draw(p: Painter, r: Recording, tick: number) {
  p.paint({ tick, time: tick / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [],
    sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
}
function matrix(batch: Batch) {
  assert.equal(batch.n, 1);
  const m = new Matrix4();
  batch.mesh.getMatrixAt(0, m);
  return m;
}

for (const type of ['catapult', 'trebuchet', 'ballista'] as const) {
  test(type + ' hands one projectile to the recording, also on replay seek', () => {
    const bolt = type === 'ballista';
    const sc: Scenario = { ...SCENARIOS.sandbox, groups: [], impacts: [], repel: false, objective: false,
      engines: [{ id: type + '-1', type, x: 0, z: 7, shots: [{ t: 5, flight: bolt ? .38 : 1.65,
        target: [0, 1, -3.7], mass: bolt ? 18 : 170 }] }] };
    const r = record(plan(sc, row('post', 6, -1.875, .75, -3.7), 'rope'), sc, 405);
    const shot = r.bodies.find(b => b.kind === (bolt ? 'bolt' : 'boulder'))!;
    assert.ok(shot);
    const p = new Painter();
    try {
      const at = (tick: number) => {
        draw(p, r, tick);
        const mounted = p.engines['p'].rock, flying = bolt ? p['b'].bolt : p['b'].boulder;
        assert.equal(mounted.n + flying.n, 1);
        return new Vector3().setFromMatrixPosition(matrix(mounted.n ? mounted : flying));
      };
      const t = shot.born, cocked = at(t - 6), end = at(t - .01), released = at(t);
      assert.ok(cocked.distanceTo(end) > .1);
      assert.ok(end.distanceTo(released) < .04, String(end.distanceTo(released)));
      const a = new Float32Array(POSE);
      // The trebuchet's sling lets go high up, so its stone needs a second to reach the recorded flight.
      const own = t + (type === 'trebuchet' ? 61 : 8);
      assert.ok(pose(r, shot.slot, own, frameAt(r, own), a));
      assert.ok(at(own).distanceTo(new Vector3().fromArray(a)) < .001);
      assert.ok(at(t - .01).equals(end));
      assert.ok(at(t).equals(released));
    } finally { p.dispose(); }
  });
}

test('walking ladder bearers have it on one shoulder and plant the ladder without a teleport', () => {
  const r = record(man(D('timber', stones(3), 'mortar'), 'guard', 0, -3.2),
    yard([{ t: 0, type: 'ladder', count: 2 }, { t: 0, count: 4 }]), 590);
  const p = new Painter();
  try {
    const rail = (t: number) => { draw(p, r, t); return matrix(p['b'].ladder); };
    const carry = rail(240);
    // On edge beside their heads, the upper rail on the shoulder.
    const e = carry.elements, top = e[13] + .24 * Math.abs(e[1]);
    assert.ok(Math.abs(e[1]) > .95 && top > 1.2 && top < 1.65, `on edge ${e[1].toFixed(2)}, upper rail at ${top.toFixed(2)}`);
    let prev = rail(410);
    for (let t = 411; t <= 578; t++) {
      const now = rail(t);
      const gap = new Vector3().setFromMatrixPosition(now).distanceTo(new Vector3().setFromMatrixPosition(prev));
      assert.ok(gap < .22, 'tick ' + t + ' gap ' + gap);
      prev = now;
    }
    assert.ok(rail(240).equals(carry));
  } finally { p.dispose(); }
});

test('a ladder is on its bearers’ shoulders from the first, also when they set off across it, and rides with their steps', () => {
  const r = record(build('ladders', DESIGNS.ladders.best), SCENARIOS.ladders, 260), p = new Painter(); let seen = 0, borne = 0, off = 0; const pitch: number[] = [], own = new Vector3();
  try {
    for (let t = 1; t < 258; t++) {
      draw(p, r, t);
      for (const x of p['rails']['active'].values()) {
        const e = x.shown.elements; if (t < x.born + 1) continue; seen++;
        assert.ok(Math.abs(e[1]) > .9 && e[13] < 1.5, `ladder ${x.slot} at tick ${t}: on edge ${e[1].toFixed(2)}, ${e[13].toFixed(2)} m up`);
        if (t > 200) pitch.push(e[5]);
      }
      // It lies beside the head of everyone who has it, not half a metre off him and not through his cap.
      if (t > 120) for (const h of p['rails']['holds'].values()) { const x = p['rails']['active'].get(h.slot); if (!x || h.shoulder < 1) continue; borne++; const aside = Math.abs(own.copy(h.foot).applyMatrix4(x.shown.clone().invert()).z); if (aside < .2 || aside > .36) off++; }
      for (const h of p['rails']['holds'].values()) for (const hand of h.hands) if (hand.shown > .95) assert.ok(hand.at.z > -.2, `tick ${t}: a hand holds on ${hand.at.z.toFixed(2)} m behind his back`);
    }
    assert.ok(seen > 200 && Math.max(...pitch) - Math.min(...pitch) > .012, 'it goes along like a plank on wheels');
    assert.ok(borne > 300 && off / borne < .1, `not beside its bearer ${off} times of ${borne}`);
  } finally { p.dispose(); }
});

test('docked ramp meets the recorded parapet and crossing feet follow its gradient', () => {
  const r = record(D('timber', stones(5)), yard([], { engines: [{ type: 'tower', id: 'tower-1', x: .5, z: 8 }] }), 1150);
  const dock = r.events.find(e => e.type === 'docked')!;
  assert.ok(dock);
  const idx = indexOf(r), crossing = new TowerCrossing(), p = new Painter(), t = dock.tick + 45;
  try {
    let previous: Vector3 | undefined;
    for (let tick = dock.tick - 24; tick <= dock.tick; tick++) {
      draw(p, r, tick);
      const end = new Vector3(0, 2.05, 0).applyMatrix4(matrix(p.engines['p'].ramp));
      if (previous) assert.ok(previous.distanceTo(end) < .16);
      previous = end;
    }
    draw(p, r, t);
    const m = matrix(p.engines['p'].ramp);
    const axis = new Vector3(0, 1, 0).applyQuaternion(new Quaternion().setFromRotationMatrix(m));
    assert.ok(axis.y < -.3);
    assert.ok(Math.abs(new Vector3(0, 2.05, 0).applyMatrix4(m).y - dock.pos[1]) < .02);
    for (const station of [0, .55, 1.4, 2.04, .55]) {
      const target = new Vector3(0, station, 0).applyMatrix4(m);
      const feet = target.clone().setY(dock.pos[1] + .04);
      assert.ok(crossing.step(r, idx, feet, t));
      assert.ok(Math.abs(feet.y - target.y - .04) < .02);
    }
  } finally { p.dispose(); }
});

test('moat ladder slides down onto both banks and feet follow the rungs on replay', () => {
  const sc = yard([{ type: 'ladder', t: 0, count: 2 }, { t: 0, count: 5 }], {
    build: { x0: -10, x1: 10, z0: -4.3, z1: 4 },
    moats: [{ x0: -10, x1: 10, z0: 0, z1: 2.6 }],
  });
  const r = record(D('timber', []), sc, 800);
  const planted = r.events.find(e => e.type === 'ladder-up')!;
  const trips = r.events.filter(e => e.type === 'climb' && e.other === planted.id);
  assert.ok(trips.length >= 3);
  assert.ok(planted.crossing && trips.every(e => e.crossing));
  assert.match(threatAt(r, trips[0].tick).text, /crossing the moat/);
  const p = new Painter(), idx = indexOf(r);
  try {
    const ladder = (t: number) => { draw(p, r, t); return matrix(p['b'].ladder); };
    let prev = ladder(planted.tick - 165);
    for (let t = planted.tick - 164; t <= planted.tick + 2; t++) {
      const current = ladder(t);
      for (const end of [-.5, .5]) {
        const tip = new Vector3(0, end, 0);
        assert.ok(tip.clone().applyMatrix4(prev).distanceTo(tip.applyMatrix4(current)) < .23, 'tip jumped at ' + t);
      }
      prev = current;
    }
    assert.ok(Math.abs(prev.elements[5]) < .001 && Math.abs(prev.elements[13] - .04) < .002);
    const sample = new Float32Array(POSE);
    const at = (id: string, t: number) => {
      draw(p, r, t);
      const slot = idx.slot.get(id)!;
      assert.ok(pose(r, slot, t, frameAt(r,t), sample));
      const feet = new Vector3().fromArray(sample);
      const crossing = p['rails'].across(idx, id, t, feet, new Quaternion());
      assert.ok(crossing);
      assert.ok(Math.abs(feet.y - .064) < .003);
      const joints = p['walks'].get(slot)!.pose;
      assert.ok(Math.abs(joints[5]) < 1 && Math.abs(joints[9]) < 1, 'reached overhead');
      const scale = (r.bodies[slot].dims[0] + r.bodies[slot].dims[1]) * 2 / 1.74;
      const pitch = crossing.length / LADDER_RUNGS;
      const misses = [13, 15].map(i => {
        const z = -.41 * Math.sin(joints[i]) - .333 * Math.sin(joints[i] + joints[i+1]) + .035;
        const rung = (crossing.distance + z * scale) / pitch - .5;
        return Math.abs(rung - Math.round(rung)) * pitch;
      });
      assert.ok(Math.min(...misses) < .004, 'neither boot planted at ' + t);
      return Array.from(joints);
    };
    for (const trip of trips.slice(0, 3)) {
      const start = trip.tick + 36, first = at(trip.id, start);
      for (let t = start; t < start + 80; t += 2.5) at(trip.id, t);
      assert.deepEqual(at(trip.id, start), first);
    }
    // Old replays use the physical orientation. Explicit knockdowns must
    // still release the visible ladder immediately, including after rewind.
    const slot = idx.slot.get(planted.id)!;
    delete planted.crossing;
    const end = r.frames.at(-1)!.tick;
    r.events.push({ ...planted, tick: end, type: 'ladder-down' });
    for (const t of [end - 2, end, end - 2]) {
      draw(p, r, t);
      assert.equal(!!p['rails'].display(slot), t < end);
    }
  } finally { p.dispose(); }
});

test('adjoining pools have banks and foam only on their exposed edges', () => {
  const banks = banksOf(SCENARIOS.moat.moats!);
  const seams = banks.filter(b => !b.horizontal && b.line === 1.5);
  assert.deepEqual(seams.map(b => [b.start, b.end]), [[2.6, 4.6]]);
  const middle = banks.filter(b => !b.horizontal && b.line === -5);
  assert.deepEqual(middle.map(b => [b.start, b.end]), [[0, .6], [3, 4.6]]);
});

test('a stone splashes once at the waterline and never throws up dry dust underwater', () => {
  const sc = yard([{ t: 0, count: 1 }], { moats: [{ x0: -10, x1: 10, z0: 0, z1: 2.6 }] });
  const slots: number[] = [];
  const r = record(D('timber', []), sc, 170, sim => {
    for (const z of [1.3, -2]) slots.push(sim.boulder([-3, 2.7, z], [0, 0, 0], 200, 'raid').slot);
  });
  const idx = indexOf(r);
  const wet = idx.thumps.filter(t => t.slot === slots[0]);
  assert.equal(wet.length, 1);
  assert.ok(wet[0].water && wet[0].p[1] === MOAT.water);
  const dry = idx.thumps.filter(t => t.slot === slots[1]);
  assert.ok(dry.length && dry.every(t => !t.water));
});

test('a recorded offshore stone splashes once while a stone on the approach stays dry', () => {
  const sc = { ...SCENARIOS.lantern, groups: [], engines: [] };
  const slots: number[] = [];
  const r = record(sc.starter, sc, 165, sim => {
    for (const x of [38, 0]) slots.push(sim.boulder([x, 3, 14], [0, -2, 0], 200, 'raid').slot);
  });
  const impacts = indexOf(r).thumps.filter(t => t.water);
  assert.deepEqual(impacts.map(t => t.slot), [slots[0]]);
  assert.equal(impacts[0].p[1], MOAT.water);
  assert.deepEqual(indexOf(r).thumps.filter(t => t.water), impacts);
});

test('a rescue replay wraps the recorded patient, frees both hands and clears the dressing after treatment', () => {
  const { blueprint, village } = newVillage('normal', 5);
  village.grow = 1000;
  const r = record(blueprint, longScenario(village), 420, sim => {
    for (let i = 0; i < 60; i++) sim.step();
    sim.units.find('guard-1')!.hp = 1;
    sim.command({ type: 'stay', ids: ['guard-1'], hold: true });
    sim.command({ type: 'priority', id: 'villager-1', job: 'rescue', value: 'prefer' });
  });
  const start = r.notes.find(n => n.patient === 'guard-1');
  assert.equal(start?.id, 'villager-1');
  const p = new Painter();
  try {
    const { dressing, mattock, mallet } = p.people.gearing;
    for (const offset of [60, 150, 56]) {
      const tick = start!.tick + offset;
      draw(p, r, tick);
      assert.equal(mattock.n + mallet.n, 0);
      if (offset === 150) { assert.equal(dressing.n, 0); continue; }
      assert.equal(dressing.n, 2, 'the helper has the roll and the patient wears the linen');
      const a = new Matrix4(), b = new Matrix4();
      dressing.mesh.getMatrixAt(0, a); dressing.mesh.getMatrixAt(1, b);
      assert.ok(new Vector3().setFromMatrixPosition(a).distanceTo(new Vector3().setFromMatrixPosition(b)) < .35);
    }
  } finally { p.dispose(); }
});

test('a rallied villager brings the mattock down to the raider on the recorded hit', () => {
  const { blueprint, village } = newVillage('normal', 5);
  village.grow = 1000;
  blueprint.units = blueprint.units.filter(u => u.kind === 'villager');
  const r = record(blueprint, longScenario(village), 340, sim => {
    for (let i = 0; i < 60; i++) sim.step();
    sim.units.recruit('footman', 0, 1.8);
    sim.units.recruit('footman', 2, 2.3);
    for (let i = 60; i < 235; i++) sim.step();
    sim.command({ type: 'alarm', mode: 'rally' });
  });
  const hit = r.events.find(e => e.id === 'footman-1' && e.other?.startsWith('villager-'));
  assert.ok(hit);
  const a = new Float32Array(POSE), slot = indexOf(r).slot.get(hit.id)!;
  assert.ok(pose(r, slot, hit.tick, frameAt(r, hit.tick), a));
  const p = new Painter();
  try {
    const tool = p.people.gearing.mattock, m = new Matrix4(), head = new Vector3();
    const distance = (tick: number) => {
      draw(p, r, tick);
      assert.ok(tool.n > 0);
      let nearest = Infinity;
      for (let i = 0; i < tool.n; i++) {
        tool.mesh.getMatrixAt(i, m);
        head.set(0, 0, .5).applyMatrix4(m);
        nearest = Math.min(nearest, Math.hypot(head.x - a[0], head.y - a[1] - .28, head.z - a[2]));
      }
      return nearest;
    };
    assert.ok(distance(hit.tick - 15) > .5, 'wind-up clears the opponent');
    assert.ok(distance(hit.tick) < .4, 'contact at chest height');
  } finally { p.dispose(); }
});
