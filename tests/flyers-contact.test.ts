import assert from 'node:assert/strict';
import test from 'node:test';
import { Quaternion, Vector3 } from 'three';
import { frameAt, indexOf, pose, POSE } from '../src/game/recording.ts';
import { ANIM, QQ } from '../src/sim/tune.ts';
import { HP, J, LE, LX, RX, TP } from '../src/game/view/people.ts';
import { ducks } from '../src/game/view/reinforcePoses.ts';
import { drawn, flown, killed, model, together } from './wings.lab.ts';

/** A wyvern that bites and then strikes with its wings at a guard, with a ballista standing at its right shoulder between them. */
const crew = () => {
  const r = together(flown('wyvern', 300, t => ({ code: t < 60 ? 0 : t < 140 ? 1 + (t - 60) / 80 : t < 230 ? 17 + (t - 140) / 96 : 0 })), flown('wyvern', 300, () => ({ x: .1, z: 2.2 })), flown('wyvern', 300, () => ({ x: -.75, z: 1.1 })));
  Object.assign(r.bodies[1], { id: 'guard-1', type: 'guard', side: 'home', dims: [.25, .57, .25] }); Object.assign(r.bodies[2], { id: 'ballista-1', type: 'ballista', kind: 'engine', side: 'home', dims: [.9, .9, 1.3] }); for (const f of r.frames) { f.xf[11] = .82 * 500; f.xf[21] = .45 * 500; }
  for (const tick of [60, 140]) indexOf(r).exchanges.push({ tick, from: 0, to: 1, bash: false, result: 'windup', pos: [0, 1, 0] }); return r;
};
test('a wyvern that strikes over an engine keeps neck, head and wings out of its wood', async () => {
  const d = await drawn(crew(), 'wyvern-1'); for (let t = 60; t < 240; t += 3) { d.draw(t); let n = 0; d.skin((v, j) => { if (!/^(toe|foot|shin)/.test(j) && Math.abs(v.x + .75) < .45 && Math.abs(v.z - 1.1) < .65 && v.y < .9) n++; }); assert.ok(n < 12, `${n} points in the wood at ${t}`); }
});
test('its jaws open as it rears, snap shut on the tick of the bite at his throat, and are heard then', async () => {
  const d = await drawn(crew(), 'wyvern-1'), open = (t: number) => { const m = d.draw(t), b = m.skeleton.bones, h = b[d.joints.indexOf('head')].matrixWorld, j = b[b.length - 1], at = (x: typeof h) => new Vector3(.608, -.129, .783).transformDirection(x); assert.equal(j.name, 'jaw'); return at(h).angleTo(at(j.matrixWorld)); };
  assert.ok(open(94) > .5, `${open(94)}`); assert.ok(open(104) < .2, `${open(104)}`); assert.ok(open(126) > .3, 'does not let go'); let near = 9; d.draw(105); d.skin((v, j) => { if (j === 'jaw' || j === 'head') near = Math.min(near, v.distanceTo(new Vector3(.1, 1.27, 2.2))); }); assert.ok(near < .4, `${near} from his throat`);
  d.mounts.noises.length = 0; let heard = 0; for (let t = 90; t < 135; t++) { d.draw(t); if (!heard && d.mounts.noises.some(n => n.what === 'jaws')) heard = t; } assert.ok(Math.abs(heard - 104) <= 1, `heard at ${heard}`);
  let was = 0; for (let t = 96; t < 134; t += 3) { d.draw(t); const h = d.joint('head'); if (was) assert.ok(Math.abs(h.x + h.y * 3 + h.z * 7 - was) > .004, `hangs still at ${t}`); was = h.x + h.y * 3 + h.z * 7; }
});
test('whoever is carried hangs well clear of the belly, from legs drawn out, and the bird sags under them first', async () => {
  for (const [type, claw, hip] of [['harpy', 'pad', 'pelvis'], ['giantEagle', 'toes_', 'hips']]) {
    const d = await drawn(flown(type, 300, t => ({ y: 4, z: t * .06, code: t < 60 ? 19.8 : 11.9 })), type + '-1'), gap = () => { const y = (d.joint(claw + 'L').y + d.joint(claw + 'R').y) / 2; return d.joint(hip).y - y; }, tall = 1.64;
    for (let t = 120; t < 300; t += 7) { d.draw(t); assert.ok(gap() > .17 * tall + .3, `${type} ${t}: ${gap()}`); }
    d.draw(58); const was = d.joint(hip).y; let low = 9; for (let t = 60; t < 100; t += 3) { d.draw(t); low = Math.min(low, d.joint(hip).y); } assert.ok(low < was - .22, `${type} does not feel the weight: ${low} of ${was}`);
  }
});
test('a harpy whose captive an eagle takes is thrown aside and rolls over, and they see a bird that comes down on them', async () => {
  const r = together(flown('harpy', 400, t => ({ y: 3, z: t * .04, code: t < 200 ? 11.8 : 19.5 })), flown('giantEagle', 400, t => ({ y: Math.max(3.4, 3.4 + (200 - t) * .03), z: t * .04, code: t < 200 ? 20.62 : 11.9 }))), d = await drawn(r, 'harpy-1'); let out = 0, roll = 1;
  for (let t = 200; t < 260; t += 2) { const m = d.draw(t); out = Math.max(out, Math.abs(m.position.x)); const c = m.skeleton.bones[d.joints.indexOf('chest')].matrixWorld.elements; const f = d.joint('wingAL').sub(d.joint('wingAR')).normalize(); roll = Math.min(roll, Math.sqrt(1 - f.y * f.y) * Math.sign(c[5] || 1), 1 - Math.abs(f.y)); } assert.ok(out > 1.2, `${out} m aside`); assert.ok(roll < .3, `keeps level: ${roll}`);
  const s = flown('harpy', 200, t => ({ y: 2, z: 6 - t * .05, code: 20.62 })), h = await drawn(s, 'harpy-1'), man = { ...s.bodies[0], side: 'home', type: 'archer', slot: 5 } as never, see = (t: number) => { h.draw(t); return h.mounts.beset(man, new Vector3(0, .82, 0), new Quaternion(), 1.64, t); }; assert.ok(!see(30)); assert.ok(see(108)!.by > .8 && (see(108) as { over?: boolean }).over);
});
test('a griffin lands: a tenth of a second after its hind feet the front claws are down too, the legs give, the landing is heard then, and the wings close to its flanks', async () => {
  const r = flown('griffin', 420, t => t < 200 ? { y: Math.max(.09, .09 + (150 - t) * .03), z: t * .01, code: 14.3 } : { z: 2 }), d = await drawn(r, 'griffin-1'), low = (a: string, b: string) => Math.min(d.joint(a).y, d.joint(b).y); d.draw(400);
  const sole = low('padL', 'padR'), hand = low('footL', 'footR'), stood = d.joint('pelvis').y, hip = Math.abs(d.joint('thighL').x); let hind = 0, fore = 0; d.mounts.noises.length = 0; let heard = 0, bent = 9;
  for (let t = 60; t < 230; t++) { d.draw(t); if (!hind && low('padL', 'padR') < sole + .05) hind = t; if (!fore && low('footL', 'footR') < hand + .05) fore = t; if (!heard && d.mounts.noises.some(n => n.what === 'settle')) heard = t; if (fore) bent = Math.min(bent, d.joint('pelvis').y); }
  assert.ok(hind && fore > hind && fore - hind <= 8, `hind ${hind} fore ${fore}`); assert.ok(Math.abs(heard - fore) <= 3, `heard at ${heard}`); assert.ok(bent < stood - .15, 'stiff');
  const m = d.draw(330), e = m.skeleton.bones[d.joints.indexOf('wingCL')].matrixWorld; assert.ok(Math.abs(e.determinant()) < .6, 'the feathers stay spread'); assert.ok(Math.abs(d.joint('wingCL').x) < hip + .45, 'the wing stands off');
});
test('bats dart: they hang and then go fast, keep out of each other, and whoever they beset stands where he stood', async () => {
  const one = (n: number) => flown('batSwarm', 500, t => ({ x: n * .25 + .1 * Math.sin(t * .05), y: 1.3, z: 5, code: 19.5 })), r = together(one(0), one(1), one(2)), ds = []; for (let n = 1; n < 4; n++) ds.push(await drawn(r, r.bodies[n - 1].id));
  const was = ds.map(() => new Vector3()), pace: number[] = []; let close = 0, all = 0; for (let t = 60; t < 480; t++) { const p = ds.map((d, i) => { d.draw(t); const c = d.joint('chest').clone(); if (t > 60) pace.push(c.distanceTo(was[i])); was[i].copy(c); return c; }); all++; if (p[0].distanceTo(p[1]) < .4 || p[1].distanceTo(p[2]) < .4 || p[0].distanceTo(p[2]) < .4) close++; }
  pace.sort((a, b) => a - b); const at = (u: number) => pace[Math.floor(u * pace.length)]; assert.ok(at(.95) > 4 * at(.2) && at(.95) > .045, `no darts: ${at(.2)} to ${at(.95)}`); assert.ok(close < all * .1, `${close} of ${all} one in another`);
  const d = ds[0], man = { ...r.bodies[0], side: 'home', type: 'archer', slot: 9 } as never; let met = 0; for (let t = 60; t < 480; t += 3) { d.draw(t); const c = d.joint('chest'), p = new Vector3(c.x, .82, c.z + .3), q = p.clone(); if (d.mounts.beset(man, p, new Quaternion(), 1.64, t)) met++; assert.ok(p.distanceTo(q) < 1e-9, 'his feet slide'); } assert.ok(met > 5);
});
test('a griffin pushes itself off for a fifth of a second with its feet on the ground, and folds its wrists on every upstroke', async () => {
  const y = (t: number) => { const u = (t - 60) / 60; return u < 0 ? 0 : u < .5 ? 3.6 * u * u + .3 * u : 1.05 + 3.9 * (u - .5); }, r = flown('griffin', 300, t => ({ y: y(t), code: t < 60 ? 0 : 19.95 })), d = await drawn(r, 'griffin-1'); d.draw(55); const sole = d.joint('padL').y, stood = d.joint('pelvis').y;
  let deep = 0, low = 9, off = 0, long = 0; for (let t = 60; t < 130; t++) { d.draw(t); const p = d.joint('pelvis').y; if (p < low) { low = p; deep = t; } if (!off && d.joint('padL').y > sole + .1) off = t; if (!off) long = Math.max(long, p); }
  assert.ok(off - deep >= 17, `pushes ${off - deep} ticks`); assert.ok(long > stood + .28, `legs stretch to ${long} of ${stood}`);
  let down = 0, up = 0, was = 0; for (let t = 150; t < 290; t += 2) {
    d.draw(t); const b = d.joint('wingBL'), c = d.joint('wingCL'), tip = new Vector3(); let far = 0; d.skin((v, j) => { if (j === 'wingCL' && v.distanceTo(c) > far) { far = v.distanceTo(c); tip.copy(v); } });
    const bend = c.clone().sub(b).angleTo(tip.sub(c)), y = b.y - d.joint('chest').y; if (t > 150) { if (y > was) up = Math.max(up, bend); else down = Math.max(down, bend); } was = y; }
  assert.ok(up > 1.6, `on the way up the wrist bends ${up}, down ${down}`);
});
test('a wyvern that lands before a wall lays its tail over it, stands on feet that do not slide, and those beside it start back', async () => {
  const make = () => { const r = together(flown('wyvern', 300, t => ({ y: Math.max(0, 2.8 - t * 2.4 / 60), z: t < 130 ? 0 : (t - 130) * .012, code: t < 70 ? 14.3 : 0 })), flown('wyvern', 300, () => ({ z: -1.7 }))); Object.assign(r.bodies[1], { id: 'stone-1', type: 'stone', kind: 'stone', side: 'home', dims: [8, 1, .5] }); for (const f of r.frames) f.xf[11] = .5 * 500; return r; };
  const d = await drawn(make(), 'wyvern-1'); let through = 0; for (let t = 20; t < 125; t += 5) { d.draw(t); d.skin((v, j) => { if (/^(tail|fork)/.test(j) && v.y < .97 && Math.abs(v.z + 1.7) < .22) through++; }, 3); } assert.ok(through < 25, `${through} points of the tail in the wall`);
  let moved = 0, steps = 0, up = [false, false], was: Vector3[] = []; d.mounts.noises.length = 0;
  for (let t = 95; t < 290; t++) { d.draw(t); const feet = ['L', 'R'].map(s => d.joint('foot' + s)); assert.ok(Math.min(feet[0].y, feet[1].y) < .37, `both feet up at ${t}`); feet.forEach((f, i) => { const high = f.y > .345; if (!high && !up[i] && was[i]?.y < .345) moved = Math.max(moved, Math.hypot(f.x - was[i].x, f.z - was[i].z)); if (up[i] && !high) steps++; up[i] = high; }); was = feet; }
  assert.ok(moved < .02, `slides ${moved} in a tick`); const heard = d.mounts.noises.filter(n => n.what === 'step').length; assert.ok(steps >= 4 && Math.abs(heard - steps) <= 1, `${heard} heard, ${steps} taken`);
  const cold = await drawn(make(), 'wyvern-1'); d.draw(240); cold.draw(240); assert.ok(d.joint('footL').distanceTo(cold.joint('footL')) < 1e-6);
  d.draw(75); const he = { side: 'home', type: 'guard', id: 'guard-1' } as never, on = d.mounts.beset(he, new Vector3(1.2, .82, 3), new Quaternion(), 1.64, 75); assert.ok(on && on.by > .6, 'he does not start'); d.draw(200); assert.ok(!d.mounts.beset(he, new Vector3(1.2, .82, 3), new Quaternion(), 1.64, 200));
});
test('a dead wyvern lies flat: the upper wing over its back, both legs out beside the belly, and its tail lashes once and is still', async () => {
  const d = await drawn(killed('wyvern'), 'wyvern-1'); d.draw(200); let top = 0; d.skin((v, j) => { if (/^(arm|fore|f\d|thumb)/.test(j)) top = Math.max(top, v.y); }, 2); assert.ok(top < .8, `a wing stands ${top} high`);
  const hips = d.joint('hips'), belly = Math.sign(d.joint('footL').x + d.joint('footR').x - 2 * hips.x); for (const s of ['L', 'R']) assert.ok((d.joint('foot' + s).x - hips.x) * belly > .22, `${s} is under it`);
  const open = (t: number) => { const m = d.draw(t), turned = (j: string) => new Quaternion().setFromRotationMatrix(m.skeleton.bones[d.joints.indexOf(j)].matrixWorld); return turned('jaw').angleTo(turned('head')); }; assert.ok(open(75) > .6, `roars with its mouth shut: ${open(75)}`); assert.ok(open(190) > .1 && open(190) < .3, `${open(190)}`);
  let high = 0, left = 9, right = -9, snakes = 0; for (let t = 130; t < 200; t += 2) { d.draw(t); const at = [4, 7, 10, 13].map(i => d.joint('tail' + i)); high = Math.max(high, at[2].y, at[3].y); left = Math.min(left, at[3].x); right = Math.max(right, at[3].x); const bend = (a: Vector3, b: Vector3, c: Vector3) => (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x); if (bend(at[0], at[1], at[2]) * bend(at[1], at[2], at[3]) < -.002) snakes++; }
  assert.ok(high < .45, `the tail stands up: ${high}`); assert.ok(right - left > .8 && snakes > 2, `it lies like a stick: ${right - left}, ${snakes}`); d.draw(210); const was = d.joint('tail13'); assert.ok(was.y < .3); d.draw(260); assert.ok(was.distanceTo(d.joint('tail13')) < .01);
});
/** The hardest jerk of a point between two ticks: how much its step changes, in metres. */
const jerk = (from: number, to: number, at: (t: number) => Vector3) => { let a: Vector3 | undefined, b: Vector3 | undefined, worst = 0; for (let t = from; t < to; t++) { const c = at(t).clone(); if (a && b) worst = Math.max(worst, c.clone().sub(b).sub(b.clone().sub(a)).length()); a = b; b = c; } return worst; };
test('a wyvern with a rock beside its tail strikes, and neither its tail nor the foot it stepped out with leaps from one tick to the next', async () => {
  const o = crew(), r = together(...o.bodies.map((_, n) => flown('wyvern', 300, t => n ? {} : { code: t < 60 ? 0 : t < 140 ? 1 + (t - 60) / 80 : t < 230 ? 17 + (t - 140) / 96 : 0 })), flown('wyvern', 300, () => ({ x: 1.5, z: -2.2 })));
  o.bodies.forEach((b, i) => { if (i) r.bodies[i] = b; }); Object.assign(r.bodies[3], { id: 'stone-1', type: 'stone', kind: 'stone', side: 'home', dims: [2.4, 1.2, 3] }); r.frames.forEach((f, i) => { f.xf.set(o.frames[i].xf.slice(10), 10); f.xf[31] = .6 * 500; }); indexOf(r).exchanges.push(...indexOf(o).exchanges);
  const d = await drawn(r, 'wyvern-1'), leap = (j: string) => jerk(62, 238, t => { d.draw(t); return d.joint(j); }); assert.ok(leap('forkA') < .3, `the tail leaps ${leap('forkA')}`); assert.ok(leap('footR') < .25, `a foot leaps ${leap('footR')}`);
});
test('an eagle robs a harpy: the captive goes from claws to claws without a leap and is not left hanging in the air, and she flies on without one', async () => {
  const r = together(flown('harpy', 400, t => ({ y: 3, z: t * .04, code: t < 192 ? 11.8 : 20.5 })), flown('giantEagle', 400, t => ({ y: Math.max(3.4, 3.4 + (192 - t) * .03), z: t * .04, code: t < 192 ? 20.62 : 11.9 }))), h = await drawn(r, 'harpy-1'), e = await drawn(r, 'giantEagle-2'), tall = 1.64; e.mounts.install('harpy', await model('harpy'));
  const mid = (d: typeof h, j: string) => d.joint(j + 'L').add(d.joint(j + 'R')).multiplyScalar(.5), held = (d: typeof h, t: number) => d.mounts.carried(Float32Array.of(0, 3, t * .04, 0, 0, 0, 1, 0, 12.9), tall), top = (t: number) => { h.draw(t); e.draw(t); return new Vector3(0, .83 * tall, 0).applyMatrix4((held(h, t) ?? held(e, t))!); };
  const leap = jerk(182, 232, top); assert.ok(leap < .3, `the captive leaps ${leap}`); let alone = 0; for (let t = 192; t < 232; t++) { const p = top(t); if (Math.min(p.distanceTo(mid(h, 'pad')), p.distanceTo(mid(e, 'toes_'))) > .45) alone++; } assert.ok(alone < 5, `${alone} ticks in nobody's claws`);
  const her = jerk(292, 382, t => { h.draw(t); return h.joint('padR'); }); assert.ok(her < .1, `she leaps ${her}`);
});
test('a wyvern that lunges over an engine closes its jaws on him, wings high and back the whole time, and leaves the wood alone', async () => {
  const r = crew(), d = await drawn(r, 'wyvern-1'); for (const f of r.frames) f.xf[12] = 2.35 * 500;
  for (const [from, long] of [[60, 80], [140, 96]]) { const hit = Math.ceil(from + long * .55); d.draw(hit); let near = 9; d.skin((v, j) => { if (j === 'jaw' || j === 'head') near = Math.min(near, Math.hypot(v.x - .1, v.z - 2.35)); }); assert.ok(near < .2, `bites the air, ${near} short of him`);
    for (let t = from + 28; t < from + long * .74; t += 2) { d.draw(t); const c = d.joint('chest'); for (const s of ['L', 'R']) { const tip = d.joint('f1c' + s); assert.ok(tip.y > c.y + .7 && tip.z < c.z + .1, `wing ${s} at ${t}: ${tip.y - c.y} up, ${tip.z - c.z} ahead`); } } }
});
test('a harpy takes somebody: her legs keep their length, she goes on with them, and they are turned round by the grab and not in one moment', async () => {
  const r = together(flown('harpy', 400, t => ({ y: 2.6, z: Math.min(0, (t - 200) * .02), code: t < 200 ? 20.6 : 11.8 })), flown('harpy', 400, t => ({ y: t < 200 ? .3 : .8, code: t < 200 ? 2.4 : 12.9 }))), d = await drawn(r, 'harpy-1'), tall = 1.64, a = new Float32Array(POSE); Object.assign(r.bodies[1], { type: 'archer', side: 'home', dims: [.25, .57, .25] }); for (const f of r.frames) if (f.tick < 200) { f.xf[15] = f.xf[13]; f.xf[14] = QQ; f.xf[16] = 0; }
  const long = (k: string, s: string) => d.joint(k + s).distanceTo(d.joint((k === 'shin' ? 'thigh' : 'shin') + s)); d.draw(60); const shin = long('shin', 'L'), pad = long('pad', 'L'); let was: Vector3 | undefined, fast = 0, on = 0;
  for (let t = 190; t < 290; t++) { const m = d.draw(t); assert.ok(long('shin', 'L') < 1.16 * shin && long('pad', 'L') < 1.16 * pad, `legs drawn out at ${t}`); if (t < 240) on = Math.max(on, m.position.z);
    pose(r, 1, t, frameAt(r, t), a); const e = d.mounts.carried(a, tall, r, 1, t)?.elements, way = e ? new Vector3(e[8], 0, e[10]).normalize() : new Vector3(2 * a[4] * a[6], 0, 1 - 2 * a[4] * a[4]).normalize(); if (was) fast = Math.max(fast, was.angleTo(way)); was = way; }
  assert.ok(fast < .16, `whirled round at ${fast} a tick`); assert.ok(on > .5, `stops over them: ${on}`);
});
test('an eagle and the harpy it robs keep out of each other, she turns right over with her wings going, and it leans round its bend', async () => {
  const r = together(flown('harpy', 500, t => ({ y: 3, z: t * .06, code: t < 201 ? 11.8 : 19.5 })), flown('giantEagle', 500, t => ({ y: Math.max(3.5, 4 + (201 - t) * .03), z: t < 210 ? t * .06 : 12.6 - (t - 210) * .06, code: t < 201 ? 20.62 : 11.9 })));
  for (const f of r.frames) if (f.tick > 201) { const half = Math.min(1, (f.tick - 201) / 45) * Math.PI / 2; f.xf[15] = 0; f.xf[14] = -QQ * Math.sin(half); f.xf[16] = QQ * Math.cos(half); }
  const h = await drawn(r, 'harpy-1'), e = await drawn(r, 'giantEagle-2'); e.mounts.install('harpy', await model('harpy')); let gap = 9, over = 1, lean = 0; const bend: number[] = [];
  for (let t = 195; t < 290; t += 3) { const m = h.draw(t), n = e.draw(t); gap = Math.min(gap, h.joint('chest').distanceTo(e.joint('chest'))); const c = m.skeleton.bones[h.joints.indexOf('chest')].matrixWorld.elements; over = Math.min(over, -c[9]); /* she flies on her belly: it is her back that goes under */ const w = h.joint('wingBL').sub(h.joint('wingAL')).normalize(), u = h.joint('wingCL').sub(h.joint('wingBL')).normalize(); if (t > 206 && t < 240) bend.push(w.angleTo(u));
    const a = e.joint('hand_L').sub(e.joint('hand_R')).normalize(); if (t > 215 && t < 270) lean = Math.max(lean, Math.abs(a.y)); assert.ok(n); }
  assert.ok(gap > 1, `${gap} m apart`); assert.ok(over < -.5, `does not turn over: ${over}`); assert.ok(Math.max(...bend) - Math.min(...bend) > .5, 'her wings are stiff'); assert.ok(lean > .55, `turns flat: ${lean}`);
});
test('bats keep their wings, too, out of the arms of whoever they beset, and he beats at them upright, a forearm before his face', async () => {
  const man = flown('harpy', 500, () => ({ y: 0, z: 5 })), one = (n: number) => flown('batSwarm', 500, t => ({ x: n * .3 + .5 * Math.sin(t * .03 + n), y: .9 + n * .35, z: 5 + .5 * Math.cos(t * .04), code: 19.5 })), r = together(one(0), one(1), one(2), man); Object.assign(r.bodies[3], { type: 'archer', side: 'home', dims: [.25, .57, .25] }); let into = 0, all = 0;
  for (let n = 0; n < 3; n++) { const d = await drawn(r, r.bodies[n].id); for (let t = 60; t < 480; t += 5) { d.draw(t); let on = 0; d.skin(v => { if (v.y > .1 && v.y < 1.64 && Math.hypot(v.x, v.z - 5) < .34) on++; }, 3); all++; if (on) into++; } } assert.ok(into < all * .15, `${into} of ${all}`);
  J.fill(0); J[TP] = .9; J[HP] = .3; ducks({ by: 1, side: .3, front: .9 }, ANIM.strike, 1, .3); assert.ok(J[TP] < .4 && J[HP] < .1, `stares at the floor: ${J[TP]} ${J[HP]}`); assert.ok(J[LX] < -1.2 && J[LE] < -1.5 && J[RX] < -1.2, 'his arms hang'); J.fill(0);
});
test('a wyvern lands with its wings held up off the ground, folds them only when it stands, and lets the end of its tail hang', async () => {
  const r = together(flown('wyvern', 300, t => ({ y: Math.max(0, 2.8 - t * 2.4 / 60), code: t < 70 ? 14.3 : 0 })), flown('wyvern', 300, () => ({ z: -1.7 }))); Object.assign(r.bodies[1], { id: 'stone-1', type: 'stone', kind: 'stone', side: 'home', dims: [8, .7, .5] }); for (const f of r.frames) f.xf[11] = .5 * 500;
  const d = await drawn(r, 'wyvern-1'), span = (t: number) => { d.draw(t); return d.joint('f1dL').distanceTo(d.joint('f1dR')); }; let low = 9, land = 0; for (let t = 60; t < 105; t++) { d.draw(t); if (!land && d.mounts.noises.some(n => n.what === 'settle')) land = t; if (land && t > land + 4) low = Math.min(low, d.joint('f1dL').y - d.joint('hips').y); }
  assert.ok(land && low > .6, `its wings beat on into the ground: ${low}`); assert.ok(span(land + 35) > 2.8, `folded while it still crouches: ${span(land + 35)}`); assert.ok(span(land + 95) < 1.8, `${span(land + 95)}`);
  d.draw(land + 30); const [a, b, c] = [6, 9, 13].map(i => d.joint('tail' + i)); assert.ok((c.y - b.y) / b.distanceTo(c) < (b.y - a.y) / a.distanceTo(b) + .12, 'the tail stands up like wire');
});
test('a griffin sweeps both wings forward and down as it lands, heaves with every stroke in flight with its legs tucked and its tail after it, and does not stand like a statue', async () => {
  const r = flown('griffin', 520, t => t < 150 ? { y: 4, z: t * .08, code: 19.8 } : t < 260 ? { y: Math.max(.09, 4 - (t - 150) * .038), z: 12, code: 14.3 } : { z: 12 }), d = await drawn(r, 'griffin-1');
  let up = -9, down = 9, end = 9, whip = -9; for (let t = 90; t < 140; t++) { d.draw(t); const y = d.joint('chest').y, tail = d.joint('tail3').y - d.joint('tail1').y; up = Math.max(up, y); down = Math.min(down, y); end = Math.min(end, tail); whip = Math.max(whip, tail); } assert.ok(up - down > .6, `it heaves ${up - down}`); assert.ok(whip - end > .3, `its tail is stiff: ${whip - end}`);
  for (const k of [0, 18, 36]) {
    const e = await drawn(flown('griffin', 520, t => t < 150 + k ? { y: 4, z: t * .08, code: 19.8 } : t < 260 + k ? { y: Math.max(.09, 4 - (t - 150 - k) * .038), z: 12, code: 14.3 } : { z: 12 }), 'griffin-1'), wing = (t: number) => { e.draw(t); return e.joint('wingCL').add(e.joint('wingCR')).multiplyScalar(.5).sub(e.joint('chest')); };
    e.draw(156 + k); const leg = e.joint('pelvis').y - e.joint('padL').y; assert.ok(leg < .7, `its legs hang down already, high up: ${leg}`);
    const up = wing(232 + k); assert.ok(up.y > .6 && up.z < -.6, `wings not drawn back before it lands: ${up.y}, ${up.z}`); const on = wing(250 + k); assert.ok(on.z > .42 && on.y < up.y - .3, `no sweep forward: ${on.y}, ${on.z}`);
  }
  let most = 0, least = 9, left = 9, right = -9; for (let t = 380; t < 510; t++) { d.draw(t); const c = d.joint('chest'); most = Math.max(most, c.y); least = Math.min(least, c.y); left = Math.min(left, c.x); right = Math.max(right, c.x); } assert.ok(most - least > .05 && right - left > .08, `it stands like a statue: ${most - least}, ${right - left}`);
});
test('a harpy that swings out over the edge of a rock with somebody rises over it, and neither jumps up on to it nor drops off it', async () => {
  const r = together(flown('harpy', 400, t => ({ y: t < 200 ? 2.2 : 2.2 + Math.max(0, t - 225) * .02, z: Math.min(0, (t - 200) * .02), code: t < 200 ? 20.6 : 11.8 })), flown('harpy', 400, t => ({ y: t < 200 ? 0 : .8, code: t < 200 ? 2.4 : 12.9 }))); Object.assign(r.bodies[1], { type: 'archer', side: 'home', dims: [.25, .57, .25] }); (r.scenario as { terrain: unknown }).terrain = [{ c: [0, .6, 2.35], h: [2, .6, 2] }];
  const d = await drawn(r, 'harpy-1'), ys: number[] = []; for (let t = 190; t < 300; t++) ys.push(d.draw(t).position.y); const steps = ys.slice(1).map((y, i) => y - ys[i]); assert.ok(Math.max(...steps.map(Math.abs)) < .3, `jumps ${Math.max(...steps.map(Math.abs))}`); assert.ok(Math.max(...ys.slice(15, 40)) > 1.9, 'goes through the rock');
});
test('a griffin takes its time over the last stroke before the ground, and its wings do not flicker as it shakes itself', async () => {
  const d = await drawn(flown('griffin', 520, t => t < 150 ? { y: 4, z: t * .08, code: 19.8 } : t < 260 ? { y: Math.max(.09, 4 - (t - 150) * .038), z: 12, code: 14.3 } : { z: 12 }), 'griffin-1'); let far = 0; const wing = (t: number) => { d.draw(t); return d.joint('wingCL').sub(d.joint('chest')); };
  for (let t = 225; t < 262; t++) far = Math.max(far, wing(t + 2).distanceTo(wing(t))); assert.ok(far < .75, `its wing leaps ${far} in one picture`); const shook = jerk(300, 380, wing); assert.ok(shook < .2, `flickers ${shook}`);
});
