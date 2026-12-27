// The dwarven vanguard: his cables, his blow, his empty boiler, and that what is drawn keeps time with what happens.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3, type Object3D, type SkinnedMesh } from 'three';
import { stage, D } from './reinforce.lab.ts';
import { yard } from './people.lab.ts';
import { battle, drawn, model } from './wings.lab.ts';
import { yard as painted } from './packs.ts';
import { hooks, reach } from '../src/game/view/cables.ts';
import { frameAt, pose, POSE } from '../src/game/recording.ts';
import { CABLE, HIT, REEL, REELS } from '../src/sim/vanguard.ts';
import { G, hookOf, WINCH } from '../src/sim/flight.ts';
import { NECK, ROUND } from '../src/sim/neck.ts';
import { struggle } from '../src/game/view/riding.ts';
import { headingOf } from '../src/game/view/duel.ts';
import { HZ, type SimEvent } from '../src/sim/tune.ts';
import type { Blueprint, UnitKind } from '../src/sim/model.ts';
import type { Put } from './designs.ts';

const own = (log: SimEvent[], type: string) => log.filter(e => e.type === type && e.id.startsWith('vanguard'));
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
/** A wall two metres high across the yard, half a metre thick. */
const WALL = (z: number) => D('timber', Array.from({ length: 4 }, (_, k) => [-2.2, -1.1, 0, 1.1, 2.2].map(x => ['stone', x, z, k] as Put)).flat()) as Blueprint;

/** Runs that with nobody's neck to be had, so that he swings at the rest of them. */
function stiff(run: () => void) { const all = NECK as Record<string, unknown>, was = { ...all }; for (const k in was) delete all[k]; try { run(); } finally { Object.assign(all, was); } }

test('he swings into a golem on his cables and cracks an arm, then lands clear of it', () => stiff(() => {
  const g = stage(null, [['vanguard' as UnitKind, 0, -4]]); try {
    const u = g.of('vanguard')[0], o = g.us.recruit('golem', 0, 8); u.hp = u.maxHp = 90;
    assert.ok(g.step(30 * HZ, () => own(g.log, 'slam').length), g.told());
    const shot = own(g.log, 'cable')[0], hit = own(g.log, 'slam')[0]; assert.equal(shot.other, o.id); assert.ok(shot.tick < hit.tick && hit.tick - shot.tick < 3 * HZ);
    assert.ok(Number(o.mem.armL ?? 0) + Number(o.mem.armR ?? 0) > 0 || o.wounds.length, 'no arm of it is cracked');
    assert.ok(u.y > 2, `he strikes from ${u.y.toFixed(1)} m`); assert.ok(g.step(5 * HZ, () => u.mem.step === 'alight'), g.told()); assert.ok(flat(u, o) > o.r + 1.2, `he lands ${flat(u, o).toFixed(1)} m from it`); assert.ok(g.us.feet(u) < .3);
  } finally { g.free(); }
}));
for (const what of ['troll', 'golem', 'wall'] as const) test(`against a ${what} nothing moves him through the air but his legs, his weight and a taut cable`, () => {
  const run = () => { const g = stage(what === 'wall' ? WALL(2) : null, [['vanguard' as UnitKind, 0, -4]], { march: true }); try {
    const u = g.of('vanguard')[0]; if (what === 'wall') g.s.command({ type: 'move', ids: [u.id], x: 0, y: 2, z: 2 }); else g.us.recruit(what, 0, 8); u.hp = u.maxHp = 900;
    let was = u.b.rb.linvel(), hook = hookOf(u), low = true, before = '', pulls = 0, falls = 0; const holds = new Set(['edge', 'scale', 'cling']); // there his hands have hold of something
    g.step(20 * HZ, () => {
      const v = u.b.rb.linvel(), step = String(u.mem.step), up = g.us.feet(u) - g.s.floor(u.x, u.z, g.us.feet(u) + .3) > .06, a = [(v.x - was.x) * HZ, (v.y - was.y) * HZ + G, (v.z - was.z) * HZ], size = Math.hypot(...a), struck = step === 'fly' && g.s.tick - Number(u.mem.from) >= Number(u.mem.take) - 1;
      if (up && !low && step === before && u.state !== 'fallen' && !holds.has(step) && !struck && !(size > 40 && Math.hypot(v.x, v.y, v.z) < Math.hypot(was.x, was.y, was.z)) /* he ran into something, which only ever slows him */) {
        if (!hook) { falls++; assert.ok(size < .4, `${size.toFixed(1)} m/s² from nowhere in ${step}`); }
        else { const h = [hook[0] - u.x, hook[1] - u.y, hook[2] - u.z], L = Math.hypot(...h), along = (a[0] * h[0] + a[1] * h[1] + a[2] * h[2]) / L; pulls++; assert.ok(along > -6 && along < WINCH.most + 16 /* what holds the hooks moves too */, `the cable gives ${along.toFixed(1)} m/s² in ${step}`); const aside = Math.sqrt(Math.max(0, size ** 2 - along ** 2)); assert.ok(aside < 8 || step === 'wall' /* which pushes back */, `${aside.toFixed(1)} m/s² sideways in ${step} after ${g.s.tick - Number(u.mem.from)} of ${u.mem.take}, ${flat(u, g.us.raiders[0] ?? u).toFixed(2)} m from it`); }
      }
      low = !up; was = v; hook = hookOf(u); before = step; return false;
    });
    assert.ok(pulls > 15 && (falls > 20 || what === 'wall'), `${pulls} ticks on the cable, ${falls} in the air`);
  } finally { g.free(); } }; if (what === 'wall') run(); else stiff(run);
});
test('with an empty boiler he stays out of its reach, and jumps again when it is full', () => stiff(() => {
  const g = stage(null, [['vanguard' as UnitKind, 0, -4]]); try {
    const u = g.of('vanguard')[0]; const o = g.us.recruit('troll', 0, 8); u.hp = u.maxHp = o.hp = o.maxHp = 90; let near = 9;
    assert.ok(g.step(40 * HZ, () => own(g.log, 'slam').length && !u.mem.step), g.told()); const from = g.s.tick, done = own(g.log, 'cable').length;
    g.step(HZ); assert.ok(g.step(20 * HZ, () => { if (!u.mem.step) near = Math.min(near, flat(u, o)); return own(g.log, 'cable').length > done; }), g.told());
    assert.ok(g.s.tick - from > 2.5 * HZ, 'there was no wait'); assert.ok(near > 2, `the troll came within ${near.toFixed(1)} m`);
  } finally { g.free(); }
}));
test('his cables do not go through a wall', () => {
  const g = stage(D('timber', Array.from({ length: 12 }, (_, k) => [-4.4, -3.3, -2.2, -1.1, 0, 1.1, 2.2, 3.3, 4.4].map(x => ['stone', x, 0, k] as Put)).flat()) as Blueprint, [['vanguard' as UnitKind, 0, -2]]); try {
    const o = g.us.recruit('troll', 0, 6); g.step(3 * HZ, () => { o.b.rb.setTranslation({ x: 0, y: o.y, z: 6 }, true); return false; }); assert.equal(own(g.log, 'cable').length, 0, g.told());
  } finally { g.free(); }
});
test('small raiders he fights on foot', () => {
  const g = stage(null, [['vanguard' as UnitKind, 0, -2]]); try {
    g.of('vanguard')[0].hp = 90; const f = g.us.recruit('footman', 0, 3); assert.ok(g.step(30 * HZ, () => f.hp <= 0), g.told()); assert.equal(own(g.log, 'cable').length, 0);
  } finally { g.free(); }
});
test('sent to the top of a wall without stairs he goes up by cable, and says so when it is too far', () => {
  const g = stage(WALL(2), [['vanguard' as UnitKind, 0, -4]], { march: true }); try {
    const u = g.of('vanguard')[0]; g.s.command({ type: 'move', ids: [u.id], x: 0, y: 2, z: 2 }); assert.ok(g.step(8 * HZ, () => own(g.log, 'moved').length), g.told()); g.step(2 * HZ);
    assert.ok(Math.abs(g.us.feet(u) - 2) < .15 && Math.abs(u.z - 2) < .4, g.told());
  } finally { g.free(); }
  const far = stage(WALL(2), [['vanguard' as UnitKind, 0, -16.5]], { march: true }); try {
    far.s.command({ type: 'move', ids: ['vanguard-1'], x: 0, y: 2, z: 2 }); far.step(12 * HZ); assert.equal(own(far.log, 'moved').length, 0, far.told()); assert.ok(18.5 > CABLE.hop && own(far.log, 'noway').length, far.told());
  } finally { far.free(); }
});
for (const type of ['troll', 'siegeGiant', 'golem'] as const) test(`he hooks on behind the neck of a ${type}, which cannot walk or strike, and hacks its head off`, () => {
  const g = stage(null, [['vanguard' as UnitKind, .5, -4]]); try {
    const u = g.of('vanguard')[0], o = g.us.recruit(type, 0, 8), n = NECK[type]!; u.hp = u.maxHp = 900; o.mem.neck = 1; /* a neck he has begun on he always goes back to */
    assert.ok(g.step(60 * HZ, () => own(g.log, 'latch').length), g.told()); g.step(30); assert.equal(own(g.log, 'latch')[0].other, o.id);
    const at = [o.x, o.z]; assert.ok(g.us.feet(u) + u.hh + u.r > n.up - .6, `he hangs at ${u.y.toFixed(1)} m`); const back = Math.cos(Math.atan2(u.x - o.x, u.z - o.z) - o.yaw); assert.ok(back < -.9, `he is not behind it: ${back.toFixed(2)}`);
    g.step(30); assert.ok(Math.hypot(o.x - at[0], o.z - at[1]) < .3, 'it walks on with him on its back');
    assert.ok(g.step(240 * HZ, () => o.hp <= 0), g.told()); const chops = own(g.log, 'chop').length; assert.ok(chops >= Math.min(n.blows, 3) - 1 && chops <= n.blows, `${chops} blows`);
    assert.match(g.log.findLast(e => e.type === 'down' && e.id === o.id)?.inferred ?? '', /^Beheaded by/); assert.equal(g.s.bodies.some(b => b.id === `limb-head-${o.id}`), type === 'golem');
    assert.ok(g.step(5 * HZ, () => !u.mem.step), g.told()); assert.ok(g.us.feet(u) < .4 && u.hp > 0, 'he did not come down on his feet');
  } finally { g.free(); }
});
test('a troll that has thrown him off goes back to what it was about', () => {
  const g = stage(null, [['vanguard' as UnitKind, 0, -4]]); try {
    const u = g.of('vanguard')[0], o = g.us.recruit('troll', 0, 8), off = NECK.troll!; u.hp = u.maxHp = o.hp = o.maxHp = 900; const was = off.off, blows = off.blows; Object.assign(off, { off: 1, blows: 99 }); o.mem.neck = 1; try {
      assert.ok(g.step(60 * HZ, () => own(g.log, 'unlatch').length), g.told()); const e = own(g.log, 'unlatch')[0], from = own(g.log, 'latch')[0]; assert.equal(e.inferred, 'thrown'); assert.equal(e.tick - from.tick, ROUND.heave);
      assert.ok(u.hp < 900 && o.mem.rider == null); const at = [o.x, o.z]; assert.ok(g.step(4 * HZ, () => Math.hypot(o.x - at[0], o.z - at[1]) > .6 || !!o.act), `it only stands there: ${o.state} ${o.reason}`);
    } finally { Object.assign(off, { off: was, blows }); }
  } finally { g.free(); }
});
test('a giant struggles facing the way the battle has it, and nothing of it jumps', () => {
  const a = new Float32Array(100), b = new Float32Array(100), wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
  for (const yaw of [0, 2, -2]) for (const seed of [1, 2]) for (let n = 0; n < 3 * ROUND.all; n++) { struggle(a, n, seed, yaw, 1); assert.ok(Math.abs(wrap(headingOf(a, 9) - yaw)) < .2, `the hips face ${headingOf(a, 9)}, not ${yaw}`); struggle(b, n + 1, seed, yaw, 1); for (let i = 0; i < 9; i++) assert.ok(Math.abs(a[i] - b[i]) < .09, `value ${i} goes ${Math.abs(a[i] - b[i]).toFixed(3)} at ${n}`); }
});
test('his clips are as long as the moves they are drawn for', async () => {
  const { clips } = (await model('vanguard')).userData as unknown as { clips: Record<string, { seconds: number }> };
  for (const [move, clip] of [['aim', 'Aim'], ['smash', 'Smash'], ['flip', 'Flip'], ['alight', 'Land'], ['latch', 'Latch'], ['cling', 'Hack']] as const) assert.ok(Math.abs(clips[clip].seconds * HZ - REELS[move]) <= 2, `${clip} takes ${clips[clip].seconds} s`);
});
test('both cables are drawn from the shot to the blow, and lead to whom they went into', async () => {
  assert.equal(reach(REEL.aim, .2), 0); assert.equal(reach(REEL.fly, .5), 1); assert.equal(reach(REEL.smash, HIT), 1); assert.equal(reach(REEL.flip, .5), 0); assert.equal(reach(0, 0), 0);
  const r = battle({ ...D('timber', []), units: [{ id: 'vanguard-1', kind: 'vanguard' as UnitKind, x: 0, y: 0, z: -4, yaw: 0 }] } as Blueprint, yard([], { duration: 60, units: ['guard'], groups: [{ type: 'troll', count: 1, t: 0 }] }), 20 * HZ), shot = own(r.events, 'cable')[0], d = await drawn(r, 'vanguard-1'), left = new Vector3(), right = new Vector3();
  assert.ok(shot, 'he never fired'); const foe = r.bodies.find(b => b.id === shot.other)!, a = new Float32Array(POSE), t = shot.tick + 30; d.draw(t); assert.ok(hooks(r, 'vanguard-1', t, left, right)); pose(r, foe.slot, t, frameAt(r, t), a);
  for (const h of [left, right]) assert.ok(Math.hypot(h.x - a[0], h.z - a[2]) < 1.2, `the hook is ${Math.hypot(h.x - a[0], h.z - a[2]).toFixed(1)} m from the troll`);
  const feet = (tick: number) => { let low = 99; d.draw(tick); d.skin(v => { low = Math.min(low, v.y); }, 5); return low; }; assert.ok(Math.abs(feet(60)) < .06, `he stands at ${feet(60).toFixed(2)} m`); const hit = own(r.events, 'slam').concat(own(r.events, 'latch'))[0]; assert.ok(hit && feet(hit.tick - 8) > .5, 'he is not drawn in the air');
});

for (const type of ['troll', 'siegeGiant'] as const) test(`on the back of a ${type} he is drawn behind its neck, and neither of them jumps`, async () => {
  const r = battle({ ...D('timber', []), units: [{ id: 'vanguard-1', kind: 'vanguard' as UnitKind, x: 0, y: 0, z: -4, yaw: 0 }] } as Blueprint, yard([], { duration: 60, units: ['guard'], groups: [{ type, count: 1, t: 0 }] }), 40 * HZ, {}, sim => { for (const u of sim.units.list) if (u.type === 'vanguard') { if (sim.tick < 9) u.hp = u.maxHp = 90; } else u.mem.neck ??= 1; });
  const on = own(r.events, 'latch')[0]; assert.ok(on, 'he never hooked on'); const off = own(r.events, 'unlatch')[0]?.tick ?? 40 * HZ - 30, beast = r.bodies.find(b => b?.id === on.other)!, base = await model('vanguard'), a = new Float32Array(POSE); let him: Object3D[] = [];
  const at = await painted(r, true, type, p => { p['mounts'].install('vanguard', base); him = p['mounts']['group'].children; }), body = () => him.find(m => (m as SkinnedMesh).isSkinnedMesh && m.visible)!, old = new Map<string, Vector3>(), pace = new Map<string, Vector3>(); let worst = 0, what = '';
  for (let t = on.tick - 30; t < Math.min(off + 45, r.frames.at(-1)!.tick); t++) {
    const l = at(t).at, me = body(); assert.ok(me, `he is not drawn at ${t}`); l.set('him', me.position.clone());
    for (const [k, v] of l) { const was = old.get(k), step = was && v.clone().sub(was), had = pace.get(k); if (step && had && step.distanceTo(had) > worst) { worst = step.distanceTo(had); what = `${k} at ${t - on.tick}`; } if (step) pace.set(k, step); old.set(k, v.clone()); }
    if (t < on.tick + 15 || t >= off) continue; pose(r, beast.slot, t, frameAt(r, t), a); const yaw = 2 * Math.atan2(a[4], a[6]), c = l.get('chest')!, back = (me.position.x - c.x) * Math.sin(yaw) + (me.position.z - c.z) * Math.cos(yaw), far = Math.hypot(me.position.x - c.x, me.position.y - c.y, me.position.z - c.z);
    assert.ok(back < -.15, `at ${t - on.tick} he is drawn ${back.toFixed(2)} m ahead of its chest`); assert.ok(far < 1.9, `at ${t - on.tick} he is ${far.toFixed(2)} m from its chest`);
  }
  console.log(`# ${type}: ${what} changes its pace by ${(worst * 100).toFixed(0)} cm`); assert.ok(worst < .3, `${what} jumps by ${worst.toFixed(2)} m`);
});
