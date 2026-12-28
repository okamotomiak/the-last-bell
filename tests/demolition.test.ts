// The dwarven demolitionist: he waits for a target, puts his one barrel on it and gets away, giants send it back, and what is drawn keeps time with what happens.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { stage, D, TOWER } from './reinforce.lab.ts';
import { yard } from './people.lab.ts';
import { battle, drawn, model } from './wings.lab.ts';
import { hooks } from '../src/game/view/cables.ts';
import { loadAt } from '../src/game/view/demolitionRig.ts';
import { tossed } from '../src/game/view/toss.ts';
import { HULK } from '../src/game/view/duel.ts';
import { loaded, rearm, waves } from '../src/sim/demolition.ts';
import { charges, explode, FUSE, heldAt, NOTICE, POWDER, STANCE, TOSS } from '../src/sim/fuse.ts';
import { G, hookOf, speed, WINCH } from '../src/sim/flight.ts';
import { nearest } from '../src/sim/raiders.ts';
import { bays } from '../src/sim/masonry.ts';
import { CABLE, REEL, REELS } from '../src/sim/vanguard.ts';
import { HZ, type SimEvent } from '../src/sim/tune.ts';
import type { Blueprint, Scenario, UnitKind } from '../src/sim/model.ts';

const HIM = 'demolitionist' as UnitKind, find = (log: SimEvent[], type: string) => log.filter(e => e.type === type);
/** Runs that with giants who always see the barrel, or never. */
function watching(sees: number, run: () => void) { const n = NOTICE as unknown as Record<string, number>, was = { ...n }; Object.assign(n, { front: sees, busy: sees, back: sees }); try { run(); } finally { Object.assign(n, was); } }

test('he keeps his barrel until he is shown a target, and then puts it on the engine and is gone before it blows up', () => {
  const g = stage(null, [[HIM, 0, -4]]); try {
    const u = g.of(HIM)[0], e = g.s.engines.bring('catapult', 0, 7, false), hp = e.hp; g.step(2 * HZ); assert.equal(find(g.log, 'cable').length, 0, 'he went without being told'); assert.ok(loaded(u));
    g.s.command({ type: 'blast', ids: [u.id], id: e.id }); assert.ok(g.step(20 * HZ, () => find(g.log, 'plant').length), g.told()); assert.ok(!loaded(u)); assert.ok(Math.abs(g.us.feet(u)) < .05 && speed(u) < .2, 'he does not stand still as he sets it down');
    g.step(4); const at = charges(g.us)[0].at; assert.ok(at[1] < .25, `it is ${at[1].toFixed(2)} m up`); assert.ok(Math.hypot(...nearest(g.s, e.b, at).map((x, i) => x - at[i])) < 1, 'it does not stand by the engine');
    assert.ok(g.step(5 * HZ, () => find(g.log, 'blast').length), g.told()); const plant = find(g.log, 'plant')[0], blast = find(g.log, 'blast')[0]; assert.equal(blast.tick - plant.tick, FUSE * HZ);
    assert.ok(Math.hypot(u.x - blast.pos[0], u.z - blast.pos[2]) > POWDER.reach, `he is ${Math.hypot(u.x - blast.pos[0], u.z - blast.pos[2]).toFixed(1)} m from it`); g.step(2 * HZ); assert.ok(!g.log.some(k => k.id === u.id && /^Blown up/.test(k.inferred ?? '')), 'his own barrel hurt him'); assert.ok(!e.alive || e.hp < hp * .5, `${e.hp} of ${hp} left`);
  } finally { g.free(); }
});
for (const what of ['troll', 'ram', 'footman'] as const) test(`on his way to a ${what} and back nothing moves him but his legs, his weight and a taut cable`, () => {
  const g = stage(null, [[HIM, .4, -4]]); try {
    const u = g.of(HIM)[0], id = what === 'ram' ? g.s.engines.bring('ram', 0, 7, false).id : g.us.recruit(what, 0, 8).id; u.hp = u.maxHp = 90; g.step(6); g.s.command({ type: 'blast', ids: [u.id], id });
    let was = u.b.rb.linvel(), hook = hookOf(u), low = true, pulls = 0, falls = 0, leaps = 0;
    g.step(25 * HZ, () => {
      const v = u.b.rb.linvel(), up = g.us.feet(u) - g.s.floor(u.x, u.z, g.us.feet(u) + .3) > .06, a = [(v.x - was.x) * HZ, (v.y - was.y) * HZ + G, (v.z - was.z) * HZ], size = Math.hypot(...a);
      if (up && !low) {
        assert.equal(u.pose, REEL.fly, `off the ground in the middle of ${u.mem.step}`);
        if (!hook) { falls++; assert.ok(size < .4, `${size.toFixed(1)} m/s² from nowhere`); }
        else { const h = [hook[0] - u.x, hook[1] - u.y, hook[2] - u.z], L = Math.hypot(...h), along = (a[0] * h[0] + a[1] * h[1] + a[2] * h[2]) / L; pulls++; assert.ok(along > -4 && along < WINCH.most + 4, `the cable gives ${along.toFixed(1)} m/s²`); assert.ok(Math.sqrt(Math.max(0, size ** 2 - along ** 2)) < 5, 'something pushes him sideways'); }
      }
      if (up && low) leaps++; if (up) assert.ok(Math.hypot(v.x, v.y, v.z) < 11, 'too fast to come down on his feet'); low = !up; was = v; hook = hookOf(u); return find(g.log, 'blast').length;
    });
    assert.equal(find(g.log, 'blast').length, 1, g.told()); assert.equal(leaps, 2); assert.ok(pulls > 15 && falls > 8, `${pulls} ticks on the cable, ${falls} in the air`);
  } finally { g.free(); }
});
test('two barrels at its foot bring down a tower of cut stone, one does not', async () => {
  const { FORTS } = await import('../src/sim/challenges/castles.ts'), { Simulation } = await import('../src/sim/sim.ts'), { RAPIER } = await import('./lab.ts');
  const sc = { ...structuredClone(FORTS.frost), duration: 200, engines: [], groups: [] } as Scenario, bp = structuredClone(sc.starter); bp.units = []; const s = new Simulation(RAPIER, bp, sc);
  try {
    for (let i = 0; i < 20; i++) s.step(); const F = s.fortress!, bay = bays(sc).find(b => b.id === F.footing(4.2, .4))!, fell = () => s.bodies.some(b => b.id === 'roof-' + bay.index);
    const put = () => { const hit = s.w.castRay(new RAPIER.Ray({ x: 4.2, y: .3, z: 9 }, { x: 0, y: 0, z: -1 }), 9, true, undefined, undefined, undefined, undefined, c => F.section(c.handle) === bay.id); explode(s.units, [4.2, .17, hit ? 9 - hit.timeOfImpact + .3 : .5], 'demolitionist-1', 'home'); for (let i = 0; i < 60; i++) s.step(); };
    put(); assert.ok(!fell(), 'one is enough'); put(); assert.ok(fell(), 'it stands after two');
  } finally { s.free(); }
});
test('a powder goblin that blows up at the foot of a tower cracks it, and brings down less of it than his barrel', async () => {
  const { FORTS } = await import('../src/sim/challenges/castles.ts'), { Simulation } = await import('../src/sim/sim.ts'), { RAPIER } = await import('./lab.ts');
  const after = (keg: boolean) => {
    const sc = { ...structuredClone(FORTS.frost), duration: 200, engines: [], groups: [] } as Scenario, bp = structuredClone(sc.starter); bp.units = []; const s = new Simulation(RAPIER, bp, sc), told: SimEvent[] = [];
    try {
      for (let i = 0; i < 20; i++) s.step(); const F = s.fortress!, id = F.footing(4.2, .4)!, run = (n: number) => { for (let i = 0; i < n; i++) { s.step(); told.push(...s.drain().events); } };
      if (keg) { const u = s.units.recruit('powderGoblin', 4.2, 2.6); u.yaw = Math.PI; u.mem.step = 'fuse'; u.mem.from = s.tick; run(150); assert.equal(find(told, 'blast').length, 1); } else { explode(s.units, [4.2, .17, 2.4], 'demolitionist-1', 'home'); run(90); }
      const hurt = told.filter(e => e.id === id && e.masonry); assert.ok(hurt.length, 'the tower took no harm'); assert.ok(!hurt.some(e => /toppled/.test(e.observed)), 'one is enough');
      const last = hurt.at(-1)!.masonry as { loose: number[]; cracked: [number, number][] }; return last.loose.length + last.cracked.reduce((n, [, w]) => n + w, 0);
    } finally { s.free(); }
  };
  const keg = after(true), barrel = after(false); assert.ok(keg > 0 && keg < barrel * .8, `the keg ${keg.toFixed(1)}, the barrel ${barrel.toFixed(1)}`);
});
test('he has one barrel a wave, and none for a second target until the next one', () => {
  const g = stage(null, [[HIM, 0, -4]]); try {
    const u = g.of(HIM)[0], e = g.s.engines.bring('ram', 0, 7, false); g.s.command({ type: 'blast', ids: [u.id], id: e.id }); assert.ok(g.step(25 * HZ, () => find(g.log, 'blast').length), g.told());
    for (const c of g.us.list) if (c.side === 'raid') g.us.retreat(c); // the ram's crew would take the bell meanwhile
    const o = g.s.engines.bring('catapult', 3, 7, false); g.s.command({ type: 'blast', ids: [u.id], id: o.id }); g.step(12 * HZ); assert.equal(find(g.log, 'plant').length, 1);
    rearm(g.us); assert.ok(loaded(u)); g.s.command({ type: 'blast', ids: [u.id], id: o.id }); assert.ok(g.step(50 * HZ, () => find(g.log, 'plant').length > 1), g.told());
  } finally { g.free(); }
  assert.deepEqual(waves([{ t: 0, type: 'footman' }, { t: 4, type: 'troll' }, { t: 60, type: 'footman' }, { t: 64, type: 'troll' }, { t: 120, type: 'footman' }]), [60 * HZ, 120 * HZ]);
});
test('it takes down a crowd, and his own side when they stand too close', () => {
  const g = stage(null, [[HIM, 0, -4], ['guard', 0, 5]]); try {
    const u = g.of(HIM)[0], own = g.of('guard')[0], foes = [-.8, 0, .8].map(x => g.us.recruit('footman', x, 7)); foes.forEach(o => { o.hp = o.maxHp = 10; }); own.hp = own.maxHp = 90;
    g.s.command({ type: 'blast', ids: [u.id], id: foes[1].id }); assert.ok(g.step(25 * HZ, () => find(g.log, 'blast').length), g.told()); const at = find(g.log, 'blast')[0].pos; g.step(5);
    assert.ok(foes.filter(o => o.hp <= 0).length >= 2, g.told()); assert.ok(Math.hypot(own.x - at[0], own.z - at[2]) < POWDER.reach && own.hp <= 90 - POWDER.harm[1], `the guard has ${own.hp} of 90`);
  } finally { g.free(); }
});
test('an arrow only wounds him, fire sets off the barrel in his arms', () => {
  const g = stage(null, [[HIM, 0, -4]]); try {
    const u = g.of(HIM)[0]; g.us.hurt(u, 1, 'x', 'Hit by an arrow', 'arrow'); g.step(HZ); assert.equal(find(g.log, 'blast').length, 0); assert.ok(u.hp > 0 && loaded(u));
    g.us.hurt(u, 1, 'x', 'Burned', 'burn'); g.step(5); assert.equal(find(g.log, 'blast').length, 1); assert.ok(u.hp <= 0);
  } finally { g.free(); }
});
for (const [type, how] of [['troll', 'kick'], ['siegeGiant', 'throw'], ['golem', 'swat']] as const) test(`a ${type} that sees the barrel sends it back toward the castle`, () => watching(1, () => {
  let back = 0; for (const seed of [1, 2, 3]) {
    const g = stage(null, [[HIM, 0, -4]], { seed } as never); try {
      const u = g.of(HIM)[0], o = g.us.recruit(type, 0, 8); u.hp = u.maxHp = 90; g.step(6); g.s.command({ type: 'blast', ids: [u.id], id: o.id }); if (!g.step(25 * HZ, () => find(g.log, 'blast').length)) continue;
      const [saw, sent] = find(g.log, 'boot'), blast = find(g.log, 'blast')[0]; if (!sent) continue; assert.equal(saw.inferred, how); assert.equal(sent.tick - saw.tick, TOSS[how].at); back++;
      assert.ok(sent.pos[2] - blast.pos[2] > 2, `from ${sent.pos[2].toFixed(1)} it went to ${blast.pos[2].toFixed(1)}`); assert.ok(g.step(5 * HZ, () => !o.mem.toss), 'it never stops');
    } finally { g.free(); }
  }
  assert.ok(back >= 2, `only ${back} of 3 came back`);
}));
test('a giant that does not see it takes the whole of it', () => watching(0, () => {
  const g = stage(null, [[HIM, 0, -4]]); try {
    const u = g.of(HIM)[0], o = g.us.recruit('troll', 0, 8), hp = o.hp; u.hp = u.maxHp = 90; g.step(6); g.s.command({ type: 'blast', ids: [u.id], id: o.id }); assert.ok(g.step(25 * HZ, () => find(g.log, 'blast').length), g.told()); g.step(5); assert.equal(find(g.log, 'boot').length, 0); assert.ok(o.hp < hp, 'it is not hurt');
  } finally { g.free(); }
}));
test('a giant sending the barrel back moves without a jump, and holds it where the battle has it', () => {
  const a = new Float32Array(HULK), b = new Float32Array(HULK); for (const how of ['kick', 'throw'] as const) for (const yaw of [0, 2, -2]) for (let k = 0; k < TOSS[how].all; k++) { tossed(a, how, k, yaw, 1.6); tossed(b, how, k + 1, yaw, 1.6); for (let i = 0; i < 9; i++) assert.ok(Math.abs(a[i] - b[i]) < .12, `${how}: value ${i} goes ${Math.abs(a[i] - b[i]).toFixed(3)} at ${k}`); }
  assert.ok(Math.abs(heldAt(TOSS.throw.grabs)[0] - STANCE.throw) < .01); assert.ok(heldAt(TOSS.throw.at)[1] > 3);
});
test('his clips are as long as the moves they are drawn for', async () => {
  const { clips } = (await model('demolitionist')).userData as unknown as { clips: Record<string, { seconds: number }> };
  for (const [move, clip] of [['aim', 'Aim'], ['smash', 'Plant'], ['flip', 'Flip'], ['alight', 'Land']] as const) assert.ok(Math.abs(clips[clip].seconds * HZ - REELS[move]) <= 2, `${clip} takes ${clips[clip].seconds} s`);
});
test('he is drawn with the barrel until he lets go of it, on cables both ways, and with his axe after that', async () => {
  const r = battle({ ...D('timber', []), units: [{ id: 'demolitionist-1', kind: HIM, x: 0, y: 0, z: -4, yaw: 0 }] } as Blueprint, yard([], { duration: 60, units: ['guard'], groups: [{ type: 'footman', count: 3, t: 0 }] }), 25 * HZ, {}, sim => { const o = sim.units.list.find(o => o.type === 'footman'), u = sim.units.list.find(o => o.type === HIM); if (u && sim.tick < 9) u.hp = u.maxHp = 90; if (o && u && !u.mem.prey && loaded(u)) sim.command({ type: 'blast', ids: [u.id], id: o.id }); });
  const plant = find(r.events, 'plant')[0], shots = find(r.events, 'cable'); assert.ok(plant && shots.length >= 2, 'he never put it down'); const slot = r.bodies.findIndex(b => b?.id === 'demolitionist-1'), left = new Vector3(), right = new Vector3();
  assert.ok(loadAt(r, slot, 60).laden && loadAt(r, slot, plant.tick - 3).laden); assert.ok(!loadAt(r, slot, plant.tick + 3).laden); assert.deepEqual(loadAt(r, slot, plant.tick + 5 * HZ), { laden: false, drawn: true });
  for (const s of shots.slice(0, 2)) assert.ok(hooks(r, 'demolitionist-1', s.tick + 20, left, right), `no cables after ${s.tick}`); assert.ok(shots[1].tick - shots[0].tick < CABLE.reach * HZ);
  const d = await drawn(r, 'demolitionist-1'), feet = (tick: number) => { let low = 99; d.draw(tick); d.skin(v => { low = Math.min(low, v.y); }, 5); return low; }; assert.ok(Math.abs(feet(60)) < .08, `he stands at ${feet(60).toFixed(2)} m`); for (const k of [-10, 0, 20]) assert.ok(Math.abs(feet(plant.tick + k)) < .1, `his boots are at ${feet(plant.tick + k).toFixed(2)} m as he sets it down`);
});

const wall = () => D('timber', [...[0, .5, 1, 1.5].flatMap(y => [-2.7, -1.8, -.9, 0, .9, 1.8, 2.7].map(x => ['stone', x, 4, 0, y]))] as never, 'iron') as Blueprint;
for (const [what, from, at] of [['on open ground with nobody there', -4, [1.5, 0, 6]], ['a few steps away', -4, [1, 0, -2.4]], ['a long way off', -8, [-3, 0, 10]]] as const) test(`he sets the barrel down on a spot ${what}, and is gone before it blows up`, () => {
  const g = stage(null, [[HIM, 0, from]]); try {
    const u = g.of(HIM)[0]; g.s.command({ type: 'blast', ids: [u.id], id: null, at: [...at] }); assert.ok(g.step(30 * HZ, () => find(g.log, 'plant').length), g.told());
    const p = find(g.log, 'plant')[0].pos; assert.ok(Math.hypot(p[0] - at[0], p[2] - at[2]) < .35, `it lies at ${p.map(n => n.toFixed(2))}`); assert.ok(Math.abs(g.us.feet(u)) < .05 && speed(u) < .3);
    assert.ok(g.step(5 * HZ, () => find(g.log, 'blast').length)); const b = find(g.log, 'blast')[0].pos; assert.ok(Math.hypot(u.x - b[0], u.z - b[2]) > POWDER.reach, g.told()); g.step(10 * HZ); assert.equal(u.hp, u.maxHp); assert.ok(Math.hypot(u.x, u.z - from) < 1, `back at his post: ${g.told()}`);
  } finally { g.free(); }
});
for (const [side, z] of [['far', 4.3], ['near', 3.7]] as const) test(`a press on the ${side} face of a wall means its foot on that side`, () => {
  const g = stage(wall(), [[HIM, 0, -4]]); try {
    const u = g.of(HIM)[0]; g.s.command({ type: 'blast', ids: [u.id], id: null, at: [0, 1.2, z] }); assert.ok(g.step(40 * HZ, () => find(g.log, 'plant').length), g.told()); const p = find(g.log, 'plant')[0].pos;
    assert.ok(p[1] < .25, `it lies ${p[1].toFixed(2)} m up`); assert.ok((p[2] - 4) * (z - 4) > 0 && Math.abs(p[2] - 4) < .9 && Math.abs(p[0]) < 1, `it lies at ${p.map(n => n.toFixed(2))}`); assert.ok(Math.abs(u.z - p[2]) > .1 && (u.z - 4) * (z - 4) > 0, 'he reached through the wall');
  } finally { g.free(); }
});
test('two of them set theirs side by side, the order can be called off, and a spot outside the yard is refused', () => {
  const g = stage(null, [[HIM, -1, -4], [HIM, 1, -4]]); try {
    const us = g.of(HIM), ids = us.map(u => u.id); g.s.command({ type: 'blast', ids, id: null, at: [0, 0, 5] }); assert.ok(g.step(20 * HZ, () => find(g.log, 'blast').length > 1), g.told()); const [a, b] = find(g.log, 'plant').map(e => e.pos); assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > .35); g.step(HZ); assert.ok(us.every(u => u.hp === u.maxHp), g.told());
    rearm(g.us); g.step(4 * HZ); const n = find(g.log, 'plant').length; g.s.command({ type: 'blast', ids, id: null, at: [0, 0, 9] }); g.step(10); g.s.command({ type: 'blast', ids, id: null }); g.step(12 * HZ); assert.equal(find(g.log, 'plant').length, n, 'called off and yet set down');
    g.s.command({ type: 'blast', ids, id: null, at: [400, 0, 400] }); g.step(2); assert.ok(find(g.log, 'noway').length); assert.ok(us.every(u => loaded(u)));
  } finally { g.free(); }
});
test('up on an open wooden deck he gets there by cable without knocking his head on it, sets the barrel down and leaves', () => {
  const g = stage(TOWER(), [[HIM, 0, -4]]); try {
    const u = g.of(HIM)[0]; g.s.command({ type: 'blast', ids: [u.id], id: null, at: [0, 2.84, 3] }); assert.ok(g.step(40 * HZ, () => find(g.log, 'plant').length), g.told()); assert.equal(u.hp, u.maxHp); const p = find(g.log, 'plant')[0].pos; assert.ok(p[1] > 2.8 && Math.hypot(p[0], p[2] - 3) < .5, `it lies at ${p.map(n => n.toFixed(2))}`);
    assert.ok(g.step(5 * HZ, () => find(g.log, 'blast').length)); g.step(2 * HZ); assert.ok(u.hp > 0, g.told());
  } finally { g.free(); }
});

test('a demolitionist cancels a sling when the giant passes behind a wall', () => {
  const g = stage(null, [[HIM, 0, -5]], { terrain: [{ c: [0, 1, 3], h: [4, 1, .25] }] });
  try {
    const u = g.us.home[0], o = g.us.recruit('siegeGiant', 0, 1);
    g.s.command({ type: 'blast', ids: [u.id], id: o.id });
    assert.ok(g.step(90, () => u.mem.step === 'sling'), g.told());
    o.b.rb.setTranslation({ x: 0, y: o.y, z: 6 }, true);
    g.step(40);
    assert.equal(find(g.log, 'cable').length, 0, g.told());
    assert.ok(loaded(u));
  } finally { g.free(); }
});
