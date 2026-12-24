import assert from 'node:assert/strict';
import test from 'node:test';
import { deathSounds } from '../src/game/view/deaths.ts';
import { indexOf } from '../src/game/recording.ts';
import { Vector3 } from 'three';
import { QP } from '../src/sim/tune.ts';
import { soundOf } from '../src/game/sound.ts';
import { drawn, flown, killed, together } from './wings.lab.ts';

test('a dying wyvern stands a moment, goes over on its side with nothing under the ground, and its neck comes down last', async () => {
  for (const y of [0, 3]) {
    const d = await drawn(killed('wyvern', y), 'wyvern-1'), low = (t: number) => { let l = 9; d.draw(t); d.skin(v => { l = Math.min(l, v.y); }, 3); return l; };
    for (let t = 60; t <= 240; t += 6) assert.ok(low(t) > -.12, `${y} m up, ${(t - 60) / 60} s: ${low(t)}`);
    d.draw(240); let top = 0; d.skin((v, j) => { if (/^(hips|spine|chest)/.test(j)) top = Math.max(top, v.y); }, 3); assert.ok(top > .35, `flat: ${top}`); const still = d.joint('head'); d.draw(280); assert.ok(still.distanceTo(d.joint('head')) < .01);
    if (y) continue; d.draw(60 + 18); assert.ok(d.joint('hips').y > .55 && d.joint('head').y > 1.4, `down at once: ${d.joint('hips').y} ${d.joint('head').y}`); d.draw(60 + 54); assert.ok(d.joint('hips').y < .4 && d.joint('head').y > .3, 'the chest is down, the head on its way'); d.draw(130); assert.ok(d.joint('head').y < .25);
  }
  const r = killed('wyvern'); r.events.push({ tick: 60, type: 'down', id: 'wyvern-1', pos: [0, 1, 0], observed: '' } as never); const heard = deathSounds(r, 59, 200).map(s => s.name); assert.deepEqual(heard, ['screech', 'beastfall', 'wingdrag', 'thud']);
});
test('a landing wyvern keeps tail and wings above the ground, holds its claws out, and its legs give under it', async () => {
  const r = flown('wyvern', 240, t => ({ y: Math.max(0, 2.8 - t * 2.4 / 60), code: t < 70 ? 14.3 : 0 })), d = await drawn(r, 'wyvern-1'); let hips = 9;
  for (let t = 6; t <= 200; t += 6) { d.draw(t); let low = 9, at = ''; d.skin((v, j) => { if (v.y < low) { low = v.y; at = j; } }, 3); assert.ok(low > -.12, `${at} ${low} at ${t}`); if (t > 70) hips = Math.min(hips, d.joint('hips').y); }
  d.draw(48); assert.ok((d.joint('toe1L').z + d.joint('toe1R').z) / 2 > d.joint('hips').z + .15, 'claws ahead'); d.draw(236); assert.ok(hips < d.joint('hips').y - .22, `${hips} ${d.joint('hips').y}`);
});
test('the wyvern reaches whoever it bites on the tick that counts, is done with one blow before it shows the next, and is the same from cold', async () => {
  const make = () => { const r = flown('wyvern', 300, t => ({ code: t < 60 ? 0 : t < 105 ? 1 + (t - 60) / 80 : 17.57 })); r.bodies.push({ ...r.bodies[0], slot: 1, id: 'guard-1', type: 'guard', side: 'home', dims: [.25, .57, .25] }); for (const f of r.frames) { const one = f.xf.slice(); one[1] = .82 * 500; one[2] = 2.2 * 500; one[8] = 0; const xf = new Int16Array(one.length * 2); xf.set(f.xf); xf.set(one, one.length); f.xf = xf; f.n = 2; } indexOf(r).exchanges.push({ tick: 60, from: 0, to: 1, bash: false, result: 'windup', pos: [0, 1, 0] }); return r; };
  const d = await drawn(make(), 'wyvern-1'), snout = (t: number) => { let z = 0; d.draw(t); d.skin((v, j) => { if (j === 'head') z = Math.max(z, v.z); }); return z; }; assert.ok(snout(96) < 1.6, 'still drawn back'); assert.ok(snout(104) > 1.85, `${snout(104)}`); const was = d.joint('f1dL'); d.draw(112); assert.ok(was.distanceTo(d.joint('f1dL')) < .5, 'it goes over to the other blow'); assert.ok(snout(160) < 1.4, 'stuck in its lunge');
  const cold = await drawn(make(), 'wyvern-1'); d.draw(118); cold.draw(118); for (const j of ['head', 'f1dL', 'tail13', 'toe1R']) assert.ok(d.joint(j).distanceTo(cold.joint(j)) < 1e-6, j);
});
test('whoever is carried off hangs by the shoulders from the claws, head clear of the bird, and rises and sinks with it', async () => {
  for (const type of ['harpy', 'giantEagle']) {
    const tall = 1.64, r = flown(type, 300, t => ({ y: 3, z: t * .06, code: 11.9 })), d = await drawn(r, type + '-1'), a = new Float32Array(11), heights: number[] = [];
    for (let t = 120; t < 300; t += 9) {
      d.draw(t); a.set([d.a[0], 3 + .34 - tall / 2, d.a[2] - .16, 0, 0, 0, 1, 0, 12.9]); const m = d.mounts.carried?.(a, tall)?.elements ?? [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, a[0], a[1] - tall / 2, a[2]];
      const crown = [12, 13, 14].map(i => m[i] + m[i - 8] * tall), toes = (['L', 'R'] as const).map(s => d.joint(type === 'harpy' ? 'pad' + s : 'toes_' + s)), grip = [12, 13, 14].map(i => m[i] + m[i - 8] * tall * .83); heights.push(m[13]);
      assert.ok(d.joint(type === 'harpy' ? 'pelvis' : 'hips').y > crown[1] + .1, `${type} ${t}: head in its belly`);
      assert.ok(Math.hypot((toes[0].x + toes[1].x) / 2 - grip[0], (toes[0].y + toes[1].y) / 2 - grip[1], (toes[0].z + toes[1].z) / 2 - grip[2]) < .08, `${type} ${t}: claws off the shoulders`);
    }
    assert.ok(Math.max(...heights) - Math.min(...heights) > .08, `${type} hangs still in the air`);
  }
});
test('a griffin crouches and pushes itself off with its hind legs, lands on all four and gives, and its back never tips the rider far over', async () => {
  const up = (t: number) => 1.6 * ((t - 60) / 60) ** 2 + (t - 60) * .02, r = flown('griffin', 420, t => t < 60 ? {} : t < 180 ? { y: up(t), code: 19.9 } : t < 300 ? { y: Math.max(.09, up(180) * (1 - (t - 180) / 110)), code: 14.3 } : {}), d = await drawn(r, 'griffin-1');
  const low = (js: string[]) => Math.min(...js.map(j => d.joint(j).y)), hind = ['padL', 'padR'], fore = ['footL', 'footR']; d.draw(54); const stood = d.joint('pelvis').y, sole = low(hind), hand = low(fore);
  d.draw(69); assert.ok(d.joint('pelvis').y < stood - .15, `no crouch: ${d.joint('pelvis').y} of ${stood}`); d.draw(78); assert.ok(low(hind) < sole + .06, 'hind feet leave before they have pushed'); assert.ok(low(fore) > hand + .1, 'forefeet still down');
  let first = 0; for (let t = 240; t < 300; t += 3) { d.draw(t); if (!first && low(hind) < sole + .05) { first = t; } } let front = 0; for (let t = first - 12; t < 330 && !front; t++) { d.draw(t); if (low(fore) < hand + .05) front = t; } assert.ok(Math.abs(front - first) <= 8, `front feet ${front}, hind feet ${first}`); assert.ok(first, 'hind feet never reach'); d.draw(312); assert.ok(d.joint('pelvis').y < stood - .12, 'stiff legs'); d.draw(415); assert.ok(Math.abs(d.joint('pelvis').y - stood) < .03);
  const rider = { ...r.bodies[0], slot: 0, id: 'k', type: 'griffinKnight' } as never; r.bodies.unshift(r.bodies[0]); r.bodies[1] = { ...r.bodies[1], slot: 1 }; for (const f of r.frames) { const xf = new Int16Array(f.xf.length * 2); xf.set(f.xf); xf.set(f.xf, f.xf.length); f.xf = xf; f.n = 2; } r.bodies[0] = { ...r.bodies[0], id: 'k', type: 'griffinKnight' }; const e = await drawn(r, 'griffin-1');
  for (let t = 63; t < 330; t += 6) { e.draw(t); const m = e.mounts.ride(rider, e.a, r)!.at.elements; assert.ok(m[5] > .85, `rider tipped to ${m[5]} at ${t}`); }
});
test('bats fly round a head and not through it, each to its own beat, and never jump', async () => {
  const r = flown('batSwarm', 400, t => ({ x: .1 * Math.sin(t * .05), y: 1.3, z: .1 * Math.cos(t * .04), code: 19.5 })), bat = r.bodies[0], man = { ...bat, slot: 1, id: 'm', type: 'archer', side: 'home', dims: [.2, .65, .2] } as never, twin = { ...bat, slot: 2, id: 'batSwarm-2' } as never; r.bodies.push(man, twin);
  for (const f of r.frames) { const n = f.xf.length, xf = new Int16Array(n * 3); xf.set(f.xf); xf.set(f.xf, n); xf.set(f.xf, 2 * n); xf[n] = xf[n + 2] = 0; xf[n + 1] = Math.round(.85 * QP); xf[n + 8] = 0; f.xf = xf; f.n = 3; }
  const d = await drawn(r, 'batSwarm-1'), e = await drawn(r, 'batSwarm-2'), was = new Vector3(); let apart = 0;
  for (let t = 60; t < 390; t++) { d.draw(t); e.draw(t); const p = d.joint('chest'); assert.ok(Math.hypot(p.x, p.z) > .3 || p.y > 1.75, `in his head at ${t}: ${p.toArray()}`); if (t > 60) assert.ok(p.distanceTo(was) < .15, `jumps ${p.distanceTo(was)} at ${t}`); was.copy(p); apart = Math.max(apart, p.distanceTo(e.joint('chest'))); }
  assert.ok(apart > .8, 'two bats in one place');
});
test('wings are heard once a beat, a landing once, and each beast in its own voice', async () => {
  const r = flown('griffin', 400, t => t < 200 ? { y: 4, z: t * .08, code: 19.8 } : t < 260 ? { y: 4 - (t - 200) / 15, z: 16, code: 14.3 } : { z: 16 }), d = await drawn(r, 'griffin-1'); for (let t = 60; t < 400; t++) d.draw(t); const n = d.mounts.noises, wing = n.filter(x => x.what === 'wing').length;
  assert.ok(wing >= 3 && wing < 14, `${wing} beats`); assert.equal(n.filter(x => x.what === 'settle').length, 1); d.draw(100); const before = n.length; d.draw(390); assert.equal(n.length, before, 'a jump is silent');
  assert.equal(soundOf({ type: 'climb' } as never, 'giantEagle')?.[0], 'eagle'); assert.equal(soundOf({ type: 'climb' } as never, 'harpy')?.[0], 'screech'); assert.equal(soundOf({ type: 'climb' } as never, 'footman'), null);
});
/** The hardest jerk of any of these joints between two ticks. */
const jerk = (d: Awaited<ReturnType<typeof drawn>>, joints: string[], from: number, to: number) => { let worst = 0, at = 0; const path: Vector3[][] = []; for (let t = from; t <= to; t++) { d.draw(t); path.push(joints.map(j => d.joint(j))); const n = path.length; if (n > 2) path[n - 1].forEach((p, i) => { const j = p.clone().addScaledVector(path[n - 2][i], -2).add(path[n - 3][i]).length(); if (j > worst) { worst = j; at = t; } }); } return { worst, at }; };
test('a wyvern goes from one blow to the next, and up into the air, without a jump, and does not hang in a blow that is over', async () => {
  const cut = await drawn(flown('wyvern', 240, t => ({ code: t < 60 ? 0 : t < 120 ? 1 + (t - 60) / 80 : t < 210 ? 17 + (t - 120) / 96 : 0 })), 'wyvern-1'), a = jerk(cut, ['head', 'f1dL', 'forkA'], 100, 170); assert.ok(a.worst < .5, `${a.worst} at ${a.at}`);
  const stuck = await drawn(flown('wyvern', 240, t => ({ code: t < 60 ? 0 : 1 + Math.min(.545, (t - 60) / 80) })), 'wyvern-1'); stuck.draw(20); const stood = stuck.joint('head').y; stuck.draw(200); assert.ok(Math.abs(stuck.joint('head').y - stood) < .2, `${stuck.joint('head').y} of ${stood}`);
  const off = await drawn(flown('wyvern', 240, t => ({ y: Math.max(0, t - 111) * .02, code: t < 60 ? 0 : t < 111 ? 1 + (t - 60) / 80 : 19.8 })), 'wyvern-1'), b = jerk(off, ['head', 'f1dL', 'forkA'], 105, 150); assert.ok(b.worst < .5, `${b.worst} at ${b.at}`);
});
test('the forefeet of a griffin stay out of the ground as it takes off', async () => {
  const d = await drawn(flown('griffin', 200, t => t < 60 ? {} : { y: 1.6 * ((t - 60) / 60) ** 2 + (t - 60) * .02, code: 19.9 }), 'griffin-1'); d.draw(50); const stood = Math.min(d.joint('footL').y, d.joint('footR').y); for (let t = 60; t < 110; t++) { d.draw(t); const y = Math.min(d.joint('footL').y, d.joint('footR').y); assert.ok(y > stood - .08, `${y} of ${stood} at ${t}`); }
});
test('a captive goes from the harpy to the eagle, and off the ground, without a jump', async () => {
  const has = 200, hold = (t: number) => ({ y: 3, z: t * .04, code: t < 60 ? 19.8 : t < has ? 11.8 : 19.5 }), eagle = (t: number) => ({ y: Math.max(3.4, 3.4 + (has - t) * .03), z: t * .04, code: t < has ? 20.62 : 11.9 }), tall = 1.64;
  const r = together(flown('harpy', 300, hold), flown('giantEagle', 300, eagle)), h = await drawn(r, 'harpy-1'), e = await drawn(r, 'giantEagle-2'), a = new Float32Array(11); let was: Vector3 | undefined;
  for (let t = 57; t < 290; t++) {
    h.draw(t); e.draw(t); const by = t < has ? h : e, y = t < has ? 3 - .3 : 3; a.set([by.a[0], y - .5 - tall / 2 + .5, by.a[2] - .1, 0, 0, 0, 1, 0, 12.9]); const m = by.mounts.carried(a, tall)?.elements, p = m ? new Vector3(m[12] + m[4] * tall / 2, m[13] + m[5] * tall / 2, m[14] + m[6] * tall / 2) : new Vector3(a[0], a[1], a[2]);
    if (was && Math.abs(t - has) > 0) assert.ok(p.distanceTo(was) < .2, `${p.distanceTo(was)} at ${t}`); else if (was) assert.ok(p.distanceTo(was) < .35, `${p.distanceTo(was)} as she lets go`); was = p;
  }
});
test('a bat that flies past somebody, up or down, neither jumps nor flips over', async () => {
  for (const [by, climb] of [[1.9, .03], [4.1, -.03]]) {
    const man = flown('batSwarm', 200, () => ({ y: 2.65, x: .1, z: 4 })); Object.assign(man.bodies[0], { type: 'archer', side: 'home', dims: [.2, .65, .2] }); for (const f of man.frames) f.xf[8] = 0;
    const r = together(flown('batSwarm', 200, t => ({ y: by + (t - 100) * climb, z: t * .04, code: 19.5 })), man), all = jerk(await drawn(r, 'batSwarm-1'), ['chest', 'head', 'wingCL', 'wingCR'], 30, 190); assert.ok(all.worst < .6, `${all.worst} at ${all.at}`);
  }
});
