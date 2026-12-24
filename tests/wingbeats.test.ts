import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { frameAt, indexOf, pose, POSE } from '../src/game/recording.ts';
import { faces } from '../src/game/view/swarmed.ts';
import { J, LE, LH, LK, LX, RH, RK } from '../src/game/view/people.ts';
import { ducks, special } from '../src/game/view/reinforcePoses.ts';
import { ANIM, QP, QQ, QS, STRIDE } from '../src/sim/tune.ts';
import { hangs, stooped } from '../src/game/view/wings.ts';
import { drawn, flown, killed, model, together } from './wings.lab.ts';
import { watch } from './over-wall.lab.ts';
import type { Mounts } from '../src/game/view/mounts.ts';

type Drawn = Awaited<ReturnType<typeof drawn>>;
/** Where a joint is against the hips. */
const from = (d: Drawn, j: string) => d.joint(j).sub(d.joint('hips'));
test('a wyvern folds and opens its wings over many ticks, lands with them spread, and keeps them up from bite to bite', async () => {
  const r = flown('wyvern', 420, t => ({ y: Math.max(0, 2.8 - t * 2.4 / 60), code: t < 70 ? 14.3 : t < 200 ? 0 : 1 + (t - 200) % 80 / 80 * .999 })), d = await drawn(r, 'wyvern-1'); let was: ReturnType<Drawn['joint']> | undefined, fast = 0, when = 0;
  for (let t = 54; t < 420; t++) { d.draw(t); const tip = from(d, 'f1dL'); if (was && tip.distanceTo(was) > fast) { fast = tip.distanceTo(was); when = t; } was = tip; } assert.ok(fast < .26, `the tip of a wing goes ${fast} m in tick ${when}`);
  d.draw(66); assert.ok(from(d, 'f1dL').y > .6 && from(d, 'f1dR').y > .6, 'spread to brake');
  for (let t = 262; t < 300; t += 2) { d.draw(t); assert.ok(from(d, 'f1dL').y > .25, `folded between two bites at ${t}: ${from(d, 'f1dL').y}`); }
});
test('a griffin sinks on its legs before the recording lifts it, springs with its nose up, and its back gives with every stroke', async () => {
  const up = (t: number) => t < 60 ? 0 : t < 90 ? 1.6 * ((t - 60) / 60) ** 2 + (t - 60) * .02 : 1 + (t - 90) * .065, r = flown('griffin', 240, t => ({ y: up(t), z: Math.max(0, t - 80) * .06, code: t < 60 ? 0 : 19.9 })), d = await drawn(r, 'griffin-1');
  d.draw(36); const stood = d.joint('pelvis').y; d.draw(60); assert.ok(d.joint('pelvis').y < stood - .2, `stands stiff: ${d.joint('pelvis').y} of ${stood}`);
  const rise = (a: string, b: string) => { const p = d.joint(b).sub(d.joint(a)); return Math.atan2(p.y, Math.hypot(p.x, p.z)); }; let least = 9, most = -9; for (let t = 100; t < 200; t += 2) { d.draw(t); const bow = rise('pelvis', 'spine') - rise('chest', 'neck1'); least = Math.min(least, bow); most = Math.max(most, bow); if (t < 140) assert.ok(rise('pelvis', 'chest') > .25, `level at ${t}: ${rise('pelvis', 'chest')}`); }
  assert.ok(most - least > .3, `its back is a plank: ${most - least}`);
});
test('a griffin that has landed shakes its feathers out and is out of breath, once', async () => {
  const d = await drawn(flown('griffin', 260, t => ({ y: Math.max(0, 2 - t * .03), code: t < 66 ? 14.3 : 0 })), 'griffin-1'), heard: string[] = []; for (let t = 40; t < 260; t++) { d.draw(t); for (const n of d.mounts.noises.splice(0)) if (n.what === 'ruffle' || n.what === 'beastbreath') heard.push(n.what); }
  assert.deepEqual(heard, ['ruffle', 'beastbreath']);
});
/** Bats round a head low over the ground, in circles, and an archer who faces a different one at every moment. */
const swarm = (turns: (t: number) => number) => {
  const r = together(flown('batSwarm', 400, t => ({ x: Math.sin(t * .05), y: -.3, z: Math.cos(t * .05), code: 19.5 })), flown('batSwarm', 400, t => ({ y: 0, code: 1 + (t % 80) / 80 })));
  Object.assign(r.bodies[1], { id: 'archer-1', type: 'archer', side: 'home', dims: [.25, .57, .25] }); for (const f of r.frames) { f.xf[STRIDE + 4] = Math.sin(turns(f.tick) / 2) * QQ; f.xf[STRIDE + 6] = Math.cos(turns(f.tick) / 2) * QQ; } return r;
};
test('a bat goes in dashes with a stop after each, and never through the ground', async () => {
  const d = await drawn(swarm(() => 0), 'batSwarm-1'), by: number[] = []; let was: Vector3 | undefined; for (let t = 60; t < 360; t++) { const p = d.draw(t).position.clone(); assert.ok(p.y > .3, `${p.y} over the ground at ${t}`); if (was) by.push(p.distanceTo(was)); was = p; }
  by.sort((a, b) => a - b); assert.ok(by[20] < .012 && by[280] > .1, `one even glide: ${by[20]} to ${by[280]}`);
});
test('an archer among bats turns no faster than his feet can follow, and faces where each blow goes', () => {
  const r = swarm(t => t * .13), at = (t: number) => { const a = new Float32Array(POSE); pose(r, 1, t, frameAt(r, t), a); const yaw = 2 * Math.atan2(a[4], a[6]); faces(r, r.bodies[1], t, a); return [2 * Math.atan2(a[4], a[6]), yaw]; }, off = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  let most = 0, still = 0; for (let t = 130; t < 300; t++) { const by = off(at(t)[0], at(t - 1)[0]); most = Math.max(most, by); if (by < .004) still++; } assert.ok(most < .135 && still > 60, `turns ${most} in a tick, stands ${still}`); const [a, b] = at(126); assert.ok(off(a, b) < .01, 'not where he hits');
});
test('an eagle with somebody in its claws heaves with every stroke on legs of its own length, and whoever hangs there draws their knees up and kicks with one leg at a time', async () => {
  const d = await drawn(flown('giantEagle', 300, t => ({ y: 4, z: t * .06, code: t < 60 ? 19.8 : 11.9 })), 'giantEagle-1'), leg = () => d.joint('thigh_L').distanceTo(d.joint('shin_L')) + d.joint('shin_L').distanceTo(d.joint('foot_L')) + d.joint('foot_L').distanceTo(d.joint('toes_L'));
  d.draw(50); const own = leg(); let low = 9, high = -9; for (let t = 160; t < 290; t++) { d.draw(t); const { y } = d.joint('hips'); low = Math.min(low, y); high = Math.max(high, y); } assert.ok(high - low > .22, `glides like a kite: ${high - low}`); assert.ok(leg() < 1.35 * own, `legs of rubber: ${leg() / own}`);
  let up = 0, apart = 0; for (let t = 0; t < 10; t += .05) { special('archer', ANIM.cower, .9, 0, 0, t, .3); up += Math.min(J[RK], J[LK]) > .7 ? 1 : 0; apart += Math.abs(J[RH] - J[LH]) > .25 ? 1 : 0; } assert.ok(up > 90 && apart > 90, `treads air like a runner: ${up}, ${apart}`);
});
test('the upper leg of a dead wyvern goes slack last and comes to lie on the ground', async () => {
  const d = await drawn(killed('wyvern'), 'wyvern-1'), foot = (t: number) => { d.draw(t); return Math.max(d.joint('toe2L').y, d.joint('toe2R').y); };
  assert.ok(foot(290) < .1, `hangs in the air: ${foot(290)}`);
});
test('bats in a swarm do not jump when somebody among them goes down, and never turn round in one tick, dead or alive', async () => {
  const bat = (n: number) => flown('batSwarm', 400, t => ({ x: .5 * Math.sin(t * .05 + n * 2), y: .5, z: .5 * Math.cos(t * .05 + n * 2), code: n === 1 && t >= 300 ? ANIM.down : 19.5 })), r = together(flown('batSwarm', 400, t => ({ y: 0, code: t < 200 ? 0 : ANIM.down })), bat(1), bat(2));
  Object.assign(r.bodies[0], { id: 'archer-1', type: 'archer', side: 'home', dims: [.25, .57, .25] }); r.bodies[1].id = 'batSwarm-1'; r.bodies[2].id = 'batSwarm-2'; r.events.push({ tick: 200, type: 'down', id: 'archer-1' } as never, { tick: 300, type: 'down', id: 'batSwarm-1' } as never);
  for (const id of ['batSwarm-1', 'batSwarm-2']) { const d = await drawn(r, id); let was: Vector3 | undefined, yaw = 0; for (let t = 60; t < 330; t++) { const m = d.draw(t), p = m.position.clone(), to = 2 * Math.atan2(m.quaternion.y, m.quaternion.w); if (was && t < 300) assert.ok(p.distanceTo(was) < .5, `${id} jumps ${p.distanceTo(was)} m at ${t}`); if (was) assert.ok(Math.abs(Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw))) < .7, `${id} turns ${to - yaw} at ${t}`); was = p; yaw = to; } }
});
test('an archer among bats comes round slowly however long it is since his last blow or until the next', () => {
  const r = swarm(t => t * .1); for (const f of r.frames) f.xf[STRIDE + 8] = Math.round(QS / 2 * (f.tick < 60 || f.tick > 330 ? 0 : 1 + (f.tick < 90 ? (f.tick - 60) / 50 : f.tick > 240 ? Math.min(.99, (f.tick - 225) / 50) : .3)));
  const at = (t: number) => { const a = new Float32Array(POSE); pose(r, 1, t, frameAt(r, t), a); faces(r, r.bodies[1], t, a); return 2 * Math.atan2(a[4], a[6]); };
  for (let t = 40; t < 380; t++) { const by = at(t) - at(t - 1), turn = Math.abs(Math.atan2(Math.sin(by), Math.cos(by))); assert.ok(turn < .2, `turns ${turn} at ${t}`); }
});
test('the feet of a wyvern that lands reach for the ground and are not there at once', async () => {
  const d = await drawn(flown('wyvern', 200, t => ({ y: Math.max(0, 2.8 - t * 2.4 / 60), code: t < 70 ? 14.3 : 0 })), 'wyvern-1'); let was: Vector3 | undefined; for (let t = 50; t < 100; t++) { d.draw(t); const p = d.joint('toe2L'); if (was) assert.ok(p.distanceTo(was) < .2, `${p.distanceTo(was)} m at ${t}`); was = p; }
});
test('a bat draws elbow and hand in on the way up, spreads them on the way down, and has its nose down as it darts and up as it brakes', async () => {
  const d = await drawn(swarm(() => 0), 'batSwarm-1'), noses: number[] = [], up: number[] = [], down: number[] = []; let was = 0;
  for (let t = 60; t < 360; t++) { d.draw(t); const nose = d.joint('chest').sub(d.joint('pelvis')), hand = d.joint('wingCL').sub(d.joint('wingAL')), rises = hand.length() * Math.asin(hand.y / hand.length()), root = d.joint('wingAL'); let reach = 0; d.skin(v => { reach = Math.max(reach, v.distanceTo(root)); }, 5); noses.push(Math.asin(nose.y / nose.length())); (rises > was ? up : down).push(reach); was = rises; }
  const mean = (a: number[]) => a.reduce((x, y) => x + y) / a.length; assert.ok(mean(up) < .9 * mean(down), `wings like boards: ${mean(up)} up, ${mean(down)} down`); noses.sort((a, b) => a - b); assert.ok(noses[15] < -.05 && noses[200] > .5, `nose ${noses[15]} to ${noses[200]}`);
});
test('an archer among bats keeps his bow upright at his own side', () => {
  const at = (by: number) => { special('archer', ANIM.move, 0, 0, 0, 0, .3); ducks({ by, side: .3, front: .5, bow: true }, ANIM.strike, 1, .3); return J[LX]; }; J.fill(0); J[LX] = -1; assert.ok(Math.abs(at(.3)) < .15 && J[LE] < -1.6, `held out at the next man: ${J[LX]} ${J[LE]}`); J.fill(0);
});
test('a griffin brakes with its wings clear of its legs, throws its rider forward as it comes down, and has its tail stream behind it on the wing', async () => {
  const d = await drawn(flown('griffin', 260, t => ({ y: Math.max(0, 2 - t * .03), code: t < 66 ? 14.3 : 0 })), 'griffin-1'), nose = () => (d.mounts as unknown as { seats: Map<number, { nose: number }> }).seats.get(0)!.nose; let low = 9;
  for (let t = 53; t < 67; t++) { d.draw(t); d.skin((v, j) => { if (j.startsWith('wing')) low = Math.min(low, v.y); }, 3); } assert.ok(low > .7, `a wing before its legs: ${low}`); d.draw(70); assert.ok(nose() < -.4, `sits like a post: ${nose()}`); d.draw(98); assert.ok(nose() > -.05, 'stays bent');
  const up = await drawn(flown('griffin', 240, t => ({ y: t < 30 ? 0 : (t - 30) * .04, z: Math.max(0, t - 30) * .06, code: t < 30 ? 0 : 19.9 })), 'griffin-1'); let most = -9; for (let t = 60; t < 230; t += 2) { up.draw(t); const v = up.joint('tail3').sub(up.joint('tail2')); most = Math.max(most, Math.atan2(v.y, -v.z)); } assert.ok(most < .15, `its tail stands in an S: ${most}`);
});
test('a harpy and an eagle have whoever they carry by both shoulders with the head free in between, also in a bend, and they lean out of it later than the bird', async () => {
  for (const type of ['harpy', 'giantEagle']) {
    const tall = 1.64, r = flown(type, 400, t => ({ y: 3, x: 6 * Math.cos(t * .012), z: 6 * Math.sin(t * .012), yaw: -t * .012, code: t < 60 ? 19.8 : 11.9 })), d = await drawn(r, type + '-1'), a = new Float32Array(11), j = (n: string) => d.joint(type === 'harpy' ? 'pad' + n : 'toes_' + n); let most = 0;
    for (let t = 240; t < 400; t += 8) {
      d.draw(t); a.set([d.a[0], 3 + .34 - tall / 2, d.a[2], 0, 0, 0, 1, 0, 12.9]); const m = d.mounts.carried(a, tall)!, inv = m.clone().invert(), at = (['L', 'R'] as const).map(s => j(s).applyMatrix4(inv)); most = Math.max(most, Math.abs(m.elements[4]));
      at.forEach((p, i) => assert.ok(Math.abs(p.x - (i ? -.2 : .2)) < .06 && Math.abs(p.z) < .14 && Math.abs(p.y - .8 * tall) < .1, `${type} ${t}: a claw at ${p.x}, ${p.y}, ${p.z}`));
    } assert.ok(most > .05, `${type}: hangs plumb in a bend: ${most}`);
  }
});
test('whoever is seized is pulled off the ground and does not stand a foot higher from one moment to the next', () => {
  const claw = { at: new Vector3(0, 1.7, 0), yaw: 0, swing: 0, lean: 0, x: 0, z: 0, stands: .98, held: .03, low: .43 }, a = new Float32Array(11), out = new Matrix4(); a.set([0, .25 + .82, 0, 0, 0, 0, 1, 0, 12.9]); assert.ok(hangs([claw], a, 1.64, out)!.elements[13] < .08, `leaps up ${out.elements[13]}`);
  assert.ok(stooped([new Vector3(0, 2, .1)], 0, 0, 0, 0)!.close! > .9, 'does not shrink from the claws');
});
test('slow waves run down the tail of a flying wyvern', async () => {
  const d = await drawn(flown('wyvern', 300, t => ({ y: 3, z: t * .08, code: 19.5 })), 'wyvern-1'), side = [9, -9]; for (let t = 100; t < 240; t += 4) { d.draw(t); const a = d.joint('tail2'), b = d.joint('tail7'), c = d.joint('tail13'), by = b.x - (a.x + (c.x - a.x) * a.distanceTo(b) / (a.distanceTo(b) + b.distanceTo(c))); side[0] = Math.min(side[0], by); side[1] = Math.max(side[1], by); } assert.ok(side[1] - side[0] > .5, `a rod: ${side[1] - side[0]}`);
});
test('a wyvern on foot rises over each step and sinks on to the next', async () => {
  const w = await drawn(flown('wyvern', 400, t => ({ z: Math.max(0, t - 100) * .02 })), 'wyvern-1'), hips = [9, -9]; for (let t = 180; t < 340; t += 2) { w.draw(t); const y = w.joint('hips').y; hips[0] = Math.min(hips[0], y); hips[1] = Math.max(hips[1], y); } assert.ok(hips[1] - hips[0] > .07, `it glides: ${hips[1] - hips[0]}`);
});
/** A wyvern that bites somebody at tick 104, with a rock 1.4 m high on its left. */
const bites = () => {
  const r = flown('wyvern', 300, t => ({ code: t < 60 ? 0 : t < 140 ? 1 + (t - 60) / 80 : 0 })); r.bodies.push({ ...r.bodies[0], slot: 1, id: 'guard-1', type: 'guard', side: 'home', dims: [.25, .57, .25] }, { ...r.bodies[0], slot: 2, id: 'rock-1', kind: 'stone', type: undefined, dims: [2, 1.4, 3] } as never);
  for (const f of r.frames) { const at = (x: number, y: number, z: number) => { const one = f.xf.slice(0, STRIDE); one[0] = x * QP; one[1] = y * QP; one[2] = z * QP; one[8] = 0; return one; }, xf = new Int16Array(STRIDE * 3); xf.set(f.xf); xf.set(at(0, .82, 2.2), STRIDE); xf.set(at(1.9, .7, 0), STRIDE * 2); f.xf = xf; f.n = 3; } indexOf(r).exchanges.push({ tick: 60, from: 0, to: 1, bash: false, result: 'windup', pos: [0, 1, 0] }); return drawn(r, 'wyvern-1');
};
test('a wyvern drives its bite home with chest and shoulders and pulls at what it holds', async () => {
  const d = await bites(); d.draw(105); const home = d.joint('chest').z; let back = 9; for (let t = 106; t < 118; t++) { d.draw(t); back = Math.min(back, d.joint('chest').z); } assert.ok(home - back > .2, `it only holds on: ${home - back}`);
});
test('a wyvern that bites holds its wings clear of the rocks beside it', async () => {
  const d = await bites(); for (let t = 90; t < 130; t++) { d.draw(t); for (const j of d.joints) if (/^f\d/.test(j)) { const p = d.joint(j); if (p.x > 1 && Math.abs(p.z) < 1.4) assert.ok(p.y > 1.52, `${j} is at ${p.y} over a rock 1.4 m high at ${t}`); } }
});
test('a wyvern that is killed keeps its feet flat as it rears, and its tail goes down with it and stays down', async () => {
  const d = await drawn(killed('wyvern'), 'wyvern-1'); d.draw(57); let was = d.joint('tail13'), feet = ['toe2L', 'toe2R'].map(j => d.joint(j)); for (let t = 58; t < 62; t++) { d.draw(t); const tip = d.joint('tail13'); assert.ok(tip.distanceTo(was) < .3, `its tail jumps ${tip.distanceTo(was)} m as it is hit`); was = tip; }
  for (let t = 60; t < 76; t++) { d.draw(t); feet.forEach((f, i) => assert.ok(d.joint(['toe2L', 'toe2R'][i]).distanceTo(f) < .06, `a foot lifts at ${t}`)); }
  for (let t = 92; t < 180; t++) { d.draw(t); assert.ok(d.joint('tail13').y < .3, `the dead tail is ${d.joint('tail13').y} m up at ${t}`); }
});
test('whoever hangs in the claws has them on the shoulders and kicks the air, with no boot that holds on to a spot in it', async () => {
  const r = flown('harpy', 260, t => ({ y: 3, x: t * .06, code: t < 60 ? 19.8 : 11.9 })); r.bodies.push({ ...r.bodies[0], slot: 1, id: 'archer-1', type: 'archer', side: 'home', dims: [.25, .57, .25] });
  for (const f of r.frames) { const xf = new Int16Array(STRIDE * 2); xf.set(f.xf); xf.set(f.xf.slice(0, STRIDE), STRIDE); xf[STRIDE + 1] = 2.6 * QP; xf[STRIDE + 8] = (f.tick < 60 ? 0 : 12.9) * QS / 2; f.xf = xf; f.n = 2; }
  const w = await watch(r, 'archer-1'), mounts = (w.painter as unknown as { mounts: Mounts }).mounts, was = [new Vector3(), new Vector3()]; mounts.install('harpy', await model('harpy'));
  for (let t = 62; t < 250; t++) {
    const d = w.see(t)!, claws = (mounts as unknown as { claws: { at: Vector3 }[] }).claws[0].at, boots = d.boots.map(b => b.clone().sub(d.hips)); if (t > 120) { const up = claws.y - (d.arms[0].y + d.arms[1].y) / 2; assert.ok(up > -.05 && up < .13, `${t}: the claws are ${up} m over the shoulders`); boots.forEach((b, i) => assert.ok(b.distanceTo(was[i]) < .15, `${t}: a boot jumps ${b.distanceTo(was[i])} m`)); } boots.forEach((b, i) => was[i].copy(b));
    if (t % 30) continue; const cold = await watch(r, 'archer-1'); (cold.painter as unknown as { mounts: Mounts }).mounts.install('harpy', await model('harpy')); const c = cold.see(t)!;
    if (t > 120) d.boots.forEach((b, i) => assert.ok(b.distanceTo(c.boots[i]) < .02, `${t}: shown from there the boot is ${b.distanceTo(c.boots[i])} m off`));
  }
});
test('the tail of a dead wyvern does not lash about', async () => {
  const d = await drawn(killed('wyvern'), 'wyvern-1'); d.draw(110); let was = d.joint('tail13'); for (let t = 111; t < 200; t++) { d.draw(t); const tip = d.joint('tail13'); assert.ok(tip.distanceTo(was) < .16, `${t}: the tip goes ${tip.distanceTo(was)} m in a tick`); was = tip; }
});
