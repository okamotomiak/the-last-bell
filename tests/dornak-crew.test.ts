import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { dornakStage } from './dornakStage.ts';
import { offItsBack, over, RAIL, sway } from '../src/game/view/dornakCrew.ts';
import { DECK, DEED, descent, DORNAK_POSE, DOWN, KNEELS, LANDS, POSTS } from '../src/sim/dornak.ts';
import { ANIM, QP, QS, STRIDE } from '../src/sim/tune.ts';

test('at the ram each rider holds on in his own way and his own time, with a hand on the rail', async () => {
  const s = await dornakStage(300, t => [0, Math.min(t, 90) / 60, 0, t >= 120 && t < 120 + DEED.ram ? DORNAK_POSE.ram + (t - 120) / DEED.ram : 0]), feet = new T.Matrix4(), v = new T.Vector3();
  const crew = (u: number) => { const m = s.draw(Math.round(120 + u * DEED.ram)), i = s.rig().id.spine2, back = m.matrix.clone().multiply(m.skeleton.bones[i].matrixWorld).invert(), rest = s.rig().rest[i];
    return POSTS.map(([x, z], n) => { s.view.ride('r' + n, s.a[0] + x, DECK, s.a[2] + z); feet.makeTranslation(s.a[0] + x + s.view.moved.x, DECK + s.view.moved.y, s.a[2] + z + s.view.moved.z); const c = s.view.brace(feet);
      return { pose: [c.lean, c.twist, c.knee, c.step[0], c.step[1], c.look], off: Math.min(...[c.left, c.right].map(h => { v.copy(h).applyMatrix4(feet).applyMatrix4(back).add(rest); return Math.hypot(Math.max(Math.abs(v.x) - .75, 0), v.y - RAIL[1]); })) }; }); };
  const hit = crew(LANDS), apart = (a: number[], b: number[]) => Math.hypot(...a.map((n, i) => n - b[i]));
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) assert.ok(apart(hit[a].pose, hit[b].pose) > .4, `${a} and ${b} stand alike`);
  for (const c of hit) assert.ok(c.off < .03, `nearest hand ${c.off.toFixed(2)} m off the rail`);
  const early = crew(.38).map(c => c.pose[2]); assert.ok(early[0] - early[1] > .5, `they drop together: ${early.map(n => n.toFixed(2))}`);
});

test('as it surges the riders hang back, and when it stops against the wall they are flung forward', async () => {
  const s = await dornakStage(300, t => [0, 1.5, 0, t >= 120 && t < 120 + DEED.ram ? DORNAK_POSE.ram + (t - 120) / DEED.ram : 0]), feet = new T.Matrix4(), hit = Math.round(120 + LANDS * DEED.ram);
  const lean = (t: number) => { s.draw(t); return POSTS.map(([x, z], n) => { s.view.ride('r' + n, s.a[0] + x, DECK, s.a[2] + z); feet.makeTranslation(s.a[0] + x + s.view.moved.x, DECK + s.view.moved.y, s.a[2] + z + s.view.moved.z); return s.view.brace(feet).lean; }); };
  const before = lean(hit - 3), most = [-9, -9, -9]; for (let t = hit; t < hit + 24; t++) lean(t).forEach((v, i) => most[i] = Math.max(most[i], v));
  most.forEach((v, i) => assert.ok(v - before[i] > .5, `rider ${i} pitches ${(v - before[i]).toFixed(2)}`));
});

test('riding, no two of the three stand alike, and the rail comes above their knees', () => {
  const at = POSTS.map(([x, z]) => [...sway({ id: 'd', u: 0, dead: -1, phase: .3, going: 1 }, x, z, new Float32Array(3))]);
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) assert.ok(Math.hypot(...at[a].map((n, i) => n - at[b][i])) > .08, `${a} and ${b} stand alike`);
  assert.ok(Math.min(...at.map(p => p[2])) < .15, 'all three squat'); assert.ok(RAIL[1] - DECK > .5);
});

test('climbing down they step over the rail instead of floating across it, and come out where the rules have them', async () => {
  const kneel = 120 + DEED.kneel, s = await dornakStage(kneel + 60, t => [0, Math.min(t, 90) / 60, 0, t >= 120 ? DORNAK_POSE.kneel + Math.min(.99, (t - 120) / DEED.kneel) : 0]), high = DECK - KNEELS; s.draw(kneel - 1); let most = 0, looks = 9;
  for (let u = 0; u <= .5; u += .02) { const [out, up] = descent(u, .4, 1, high), k = s.view.ride('one', s.a[0] + out, up, s.a[2] + .02, undefined, u); if (k > .9) most = Math.max(most, s.view.moved.y); if (Math.abs(u - .32) < .001) looks = Math.PI / 2 * descent(u, .4, 1, high)[2] - s.view.turn; }
  assert.ok(most < .25, `he floats ${most.toFixed(2)} m up`); assert.ok(Math.abs(looks) < .2, `astride the rail he looks ${looks.toFixed(2)} away from ahead`);
  for (const u of [0, 1]) { const a = descent(u, .4, 1, high), b = over(u, high); assert.ok(Math.abs(b[0]) + Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2]) < .01, `off by ${b} at ${u}`); }
});

test('its shoulders and its hips drop over each foot that comes down, and the three do not draw as one', async () => {
  const s = await dornakStage(420, t => [0, t / 60, 0]), x = new T.Vector3(), rolls = (n: string) => { let a = 9, b = -9; for (let t = 200; t < 400; t += 2) { s.draw(t); const r = x.set(1, 0, 0).applyQuaternion(s.rig().turn[s.rig().id[n]]).y; a = Math.min(a, r); b = Math.max(b, r); } return b - a; };
  for (const n of ['chest', 'pelvis']) assert.ok(rolls(n) > .18, `its ${n} rolls ${rolls(n).toFixed(3)}`);
  const at = POSTS.map(([px, pz], i) => { s.view.ride('r' + i, s.a[0] + px, DECK, s.a[2] + pz); return s.view.tempo(.3); }); for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) assert.ok(Math.abs(at[a] - at[b]) > .1, `${a} and ${b} draw together`);
});
test('climbing off, no leg is folded through itself: the crouch he rides in is over by the time he lifts it', async () => {
  const s = await dornakStage(120 + DEED.kneel + 60, t => [0, Math.min(t, 90) / 60, 0, t >= 120 ? DORNAK_POSE.kneel + Math.min(.99, (t - 120) / DEED.kneel) : 0]), feet = new T.Matrix4(), out = new Float32Array(3); s.draw(119 + DEED.kneel); let knee = 0, hip = 0, seen = 0;
  for (const [x, z] of POSTS) for (const side of [1, -1]) for (let u = .13; u < .5; u += .01) {
    const [ox, up, round] = descent(u, x, side, DECK - KNEELS); if (!s.view.ride('r', s.a[0] + ox, up, s.a[2] + z, undefined, u)) continue; feet.makeRotationY(-side * Math.PI / 2 * round).setPosition(s.a[0] + ox, up, s.a[2] + z);
    const c = s.view.cling(feet, u); if (!c) continue; s.view.sway(out); seen++; for (const n of c.step) { knee = Math.max(knee, c.knee + 1.5 * n + 3 * out[2]); hip = Math.max(hip, .56 * c.knee + 1.35 * n + 1.35 * out[2]); }
  }
  if (process.env.SHOW) console.log('knee', knee.toFixed(2), 'hip', hip.toFixed(2), seen); assert.ok(seen > 60, `${seen} poses`); assert.ok(knee < 2.7, `a knee bends ${knee.toFixed(2)}`); assert.ok(hip < 2.15, `a thigh comes up ${hip.toFixed(2)}`);
});

test('between two shots each of the three has a stance of his own, and lowers his bow in his own time', async () => {
  const under = { id: 'd', u: 0, dead: -1, phase: .3, going: 1 }, at = POSTS.map(([x, z]) => [...sway(under, x, z, new Float32Array(3), .85)]);
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) assert.ok(Math.hypot(...at[a].map((q, k) => q - at[b][k])) > .4, `${a} and ${b} stand alike`);
  const s = await dornakStage(60, () => [0, 0, 0]); s.draw(30); const after = POSTS.map(([px, pz], i) => { s.view.ride('r' + i, s.a[0] + px, DECK, s.a[2] + pz); assert.equal(s.view.tempo(.55), .55); return s.view.tempo(.75); });
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) assert.ok(Math.abs(after[a] - after[b]) > .08, `${a} and ${b} lower their bows together`);
});

test('he slings his bow before he climbs, and goes down the scales one boot after the other', async () => {
  const s = await dornakStage(120 + DEED.kneel + 60, t => [0, Math.min(t, 90) / 60, 0, t >= 120 ? DORNAK_POSE.kneel + Math.min(.99, (t - 120) / DEED.kneel) : 0]), feet = new T.Matrix4(); s.draw(119 + DEED.kneel);
  let turns = 0, was = 0; for (let u = .1; u < .92; u += .01) {
    const [x, y, round] = descent(u, .4, 1, DECK - KNEELS), c = s.view.cling(feet.makeRotationY(-Math.PI / 2 * round).setPosition(s.a[0] + x, y, s.a[2]), u)!; assert.ok(c.slung > .99, `the bow is in his hand at ${u.toFixed(2)}`);
    const up = Math.sign(c.step[0] - c.step[1]); if (u > .52 && u < .78 && up && was && up !== was) turns++; was = up; }
  s.view.noises.length = 0; for (let t = 0; t < DOWN; t += 2) { const u = t / DOWN, [x, y, round] = descent(u, .4, 1, DECK - KNEELS); s.view.cling(feet.makeRotationY(-Math.PI / 2 * round).setPosition(s.a[0] + x, y, s.a[2]), u, 2); } const heard = s.view.noises.filter(n => n.type === 'scales').length; assert.equal(heard, 4, `${heard} footholds are heard`);
  assert.ok(turns >= 3, `his boots change ${turns} times on the way down`);
});

test('a rider shot off its back falls flat and rolls, he does not stand on his head', () => {
  const q = new T.Quaternion(), was = new T.Quaternion(), way = new T.Vector3(.7, 0, .7).normalize(), up = new T.Vector3(); let last = 0, jump = 0;
  for (let a = 0; a < 2.7; a += .05) { q.setFromAxisAngle(way, a); const low = offItsBack(q); up.set(0, 1, 0).applyQuaternion(q); assert.ok(up.y > -.06, `head down by ${up.y.toFixed(2)}`); jump = Math.max(jump, a ? q.angleTo(was) : 0, Math.abs(low - last)); if (a < 1.6) assert.equal(low, 0); was.copy(q); last = low; }
  assert.ok(last > .8 && jump < .1, `${last.toFixed(2)} ${jump.toFixed(2)}`);
});

test('as it goes down on its knees the riders lean against the slope of the boards, over bent knees', async () => {
  const s = await dornakStage(120 + DEED.kneel + 60, t => [0, Math.min(t, 90) / 60, 0, t >= 120 ? DORNAK_POSE.kneel + Math.min(.99, (t - 120) / DEED.kneel) : 0]); let steep = 0, lean = 0, knee = 0;
  const at = (t: number) => { s.draw(t); s.view.ride('r', s.a[0], DECK, s.a[2] - .92); const [f, , k] = s.view.sway(new Float32Array(3)), dip = -s.view['under']!.at.elements[9]; return [dip, f, k]; }, [, f0, k0] = at(119);
  for (let t = 120; t < 120 + DEED.kneel; t += 2) { const [dip, f, k] = at(t); if (dip > steep) { steep = dip; lean = f0 - f; knee = k - k0; } }
  if (process.env.SHOW) console.log('slope', steep.toFixed(2), 'lean', lean.toFixed(2), 'knee', knee.toFixed(2)); assert.ok(steep > .1 && lean > steep * .5 && knee > steep * .5, `on a slope of ${steep.toFixed(2)} he leans ${lean.toFixed(2)} against it and bends his knees ${knee.toFixed(2)}`);
});

test('the wall jams its neck into its shoulders, and within a tenth of a second each rider is thrown at the rail in his own way', async () => {
  const s = await dornakStage(300, t => [0, 1.5, 0, t >= 120 && t < 120 + DEED.ram ? DORNAK_POSE.ram + (t - 120) / DEED.ram : 0]), feet = new T.Matrix4(), hit = Math.round(120 + LANDS * DEED.ram);
  const long = (t: number) => { s.draw(t); return s.joint('head').distanceTo(s.joint('chest')); }, short = long(hit) - Math.min(...[4, 5, 6, 7].map(k => long(hit + k))); assert.ok(short > .25, `its neck is ${short.toFixed(2)} m shorter`);
  const at = (t: number) => { s.draw(t); return POSTS.map(([x, z], n) => { s.view.ride('r' + n, s.a[0] + x, DECK, s.a[2] + z); feet.makeTranslation(s.a[0] + x + s.view.moved.x, DECK + s.view.moved.y, s.a[2] + z + s.view.moved.z); const c = s.view.brace(feet); return [c.lean, c.twist, c.knee]; }); };
  const was = at(hit - 2), now = at(hit + 7), by = now.map((p, i) => p.map((n, k) => n - was[i][k]));
  by.forEach((p, i) => assert.ok(p[0] > .75, `rider ${i} pitches only ${p[0].toFixed(2)}`)); assert.ok(by[0][2] < by[2][2] - .4 && by[1][1] < by[2][1] - .5, `all of them the same way: ${by.map(p => p.map(n => n.toFixed(2)))}`);
});

test('climbing off, his boots stay inside the rail until the first one is lifted over it, and the bow lies on his back however he bends', async () => {
  const high = DECK - KNEELS; for (const [x] of POSTS) for (let u = .08; u <= .17; u += .01) { const now = Math.abs(descent(u, x, 1, high)[0] + over(u, high)[0]); assert.ok(now < .36, `at ${u.toFixed(2)} his feet are ${now.toFixed(2)} m out, and a boot is a hand and a half further`); }
  const { bowOnBack } = await import('../src/game/view/people.ts'), tip = (lean: number) => { const back = new T.Matrix4().makeRotationX(lean), m = bowOnBack(back), at = new T.Vector3().setFromMatrixPosition(m).applyMatrix4(back.clone().invert()), low = Math.min(...[1, -1].map(k => new T.Vector3(0, 0, .6 * k).applyMatrix4(m).applyMatrix4(back.clone().invert()).y)); return { off: -at.z, low }; };
  for (const lean of [0, .6, 1.2]) assert.ok(tip(lean).off < .22, `the bow hangs ${tip(lean).off.toFixed(2)} m behind his back`); assert.ok(tip(1.2).low > tip(0).low + .2, 'bent over he has it sticking out behind him');
});

test('the rail catches them at the ram: nobody lies flat over it, and each pushes himself up again slowly and in his own time', async () => {
  const s = await dornakStage(300, t => [0, 1.5, 0, t >= 120 && t < 120 + DEED.ram ? DORNAK_POSE.ram + (t - 120) / DEED.ram : 0]), feet = new T.Matrix4(), out = new Float32Array(3), hit = Math.round(120 + LANDS * DEED.ram), end = Math.floor(120 + .85 * DEED.ram), way: number[][] = [[], [], []];
  for (let t = hit; t < end; t++) { s.draw(t); POSTS.forEach(([x, z], n) => { s.view.ride('r' + n, s.a[0] + x, DECK, s.a[2] + z); feet.makeTranslation(s.a[0] + x + s.view.moved.x, DECK + s.view.moved.y, s.a[2] + z + s.view.moved.z); const c = s.view.brace(feet); s.view.sway(out); way[n].push(c.lean + out[0]); }); }
  const up = way.map(w => { const most = Math.max(...w), top = w.indexOf(most), last = w[w.length - 1], at = (k: number) => w.findIndex((v, i) => i > top && v < last + k * (most - last)); assert.ok(most < .92, `he leans ${(most * 57.3).toFixed(0)} degrees`); return [at(.95), at(.05), at(.5)]; });
  if (process.env.SHOW) console.log(up, way.map(w => Math.max(...w).toFixed(2)));
  up.forEach(([a, b], i) => assert.ok(b - a >= 24, `rider ${i} is up in ${b - a} ticks`)); const half = up.map(u => u[2]).sort((a, b) => a - b); assert.ok(half[2] - half[0] >= 3, `they come up together: ${half}`);
});

test('he lands with his back up, steps clear, and only then reaches over his shoulder for the bow, while the beast waits and breathes', async () => {
  const kneel = 120 + DEED.kneel, off = kneel + DOWN, s = await dornakStage(off + 300, t => [0, Math.min(t, 90) / 60, 0, t >= 120 ? DORNAK_POSE.kneel + Math.min(.99, (t - 120) / DEED.kneel) : 0]), feet = new T.Matrix4(); s.draw(kneel - 1);
  for (let u = .84; u < 1; u += .01) { const [x, y, round] = descent(u, .4, 1, DECK - KNEELS), c = s.view.cling(feet.makeRotationY(-Math.PI / 2 * round).setPosition(s.a[0] + x, y, s.a[2]), u)!; assert.ok(c.lean < .3, `he leans ${c.lean.toFixed(2)} into its flank at ${u.toFixed(2)}`); assert.ok(c.slung > .99); }
  // the same recording with him in it
  s.r.bodies.push({ ...s.b, slot: 1, id: 'bowman-1', type: 'bowman' }); s.r.frames.forEach(f => { const xf = new Int16Array(2 * STRIDE); xf.set(f.xf); xf.copyWithin(STRIDE, 0, STRIDE); xf[STRIDE] += QP; xf[STRIDE + 8] = f.tick >= kneel && f.tick < off ? (ANIM.climb + (f.tick - kneel) / DOWN) * QS / 2 : 0; f.xf = xf; f.n = 2; });
  const way = Array.from({ length: 90 }, (_, k) => { s.draw(off + k); return [s.view.fetch(s.r, 1, off + k, ANIM.move), s.view.fetching]; }), up = way.findIndex(w => w[1] > .95), loose = way.findIndex(w => w[0] < .95), had = way.findIndex(w => !w[0]);
  for (const code of [ANIM.shoot, ANIM.strike]) for (let k = 0; k < 90; k += 7) { s.draw(off + k); assert.equal(s.view.fetch(s.r, 1, off + k, code), way[k][0], `with a foe before him the bow is in his hand at once, ${k} ticks after he landed`); }
  assert.ok(up > 12 && loose >= up && had < 60 && had > loose + 8, `hand up ${up}, bow loose ${loose}, in hand ${had}`); assert.equal(way.at(-1)![1], 0);
  const wide: number[] = [], head: number[] = []; for (let t = off; t < off + 280; t += 6) { const m = s.draw(t); wide.push(new T.Vector3().setFromMatrixColumn(m.skeleton.bones[s.rig().id.chest].matrixWorld, 0).length()); head.push(s.joint('head').y); }
  const span = (a: number[]) => Math.max(...a) - Math.min(...a); if (process.env.SHOW) console.log(span(wide), span(head)); assert.ok(span(wide) > .06, `its ribs move ${(span(wide) * 100).toFixed(1)} %`); assert.ok(span(head) > .05, 'its head is a stone');
});

test('riding on the walking beast no two riders go down at the knees at the same footfall, and all of them go deep', () => {
  const dip = POSTS.map(([x, z]) => { let low = 9, high = -9, at = 0; for (let i = 0; i < 50; i++) { const k = sway({ id: 'd', u: 0, dead: -1, phase: i / 100, going: 1 }, x, z, new Float32Array(3), .4)[2]; if (k > high) { high = k; at = i / 50; } low = Math.min(low, k); } return { deep: high - low, at }; });
  if (process.env.SHOW) console.log('knees', dip.map(d => d.deep.toFixed(2) + '@' + d.at)); for (const d of dip) assert.ok(d.deep > .3, `his knees give ${d.deep.toFixed(2)}`);
  for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) { const d = Math.abs(dip[a].at - dip[b].at); assert.ok(Math.min(d, 1 - d) > .2, `${a} and ${b} are ${Math.min(d, 1 - d).toFixed(2)} of a step apart`); }
});

test('let down, they hold on while the boards tip, go over the rail with the chest up, and the beast breathes so that it is seen', async () => {
  const k = 120, s = await dornakStage(k + DEED.kneel + 400, t => [0, Math.min(t, 90) / 60, 0, t >= k ? DORNAK_POSE.kneel + Math.min(.99, (t - k) / DEED.kneel) : 0]), feet = new T.Matrix4(); s.draw(k + 30);
  s.view.ride('r', s.a[0] + POSTS[0][0], DECK, s.a[2] + POSTS[0][1]); assert.ok(s.view.holds?.(0), 'nobody holds on as it kneels'); const c = s.view.brace(feet.makeTranslation(s.a[0] + POSTS[0][0] + s.view.moved.x, DECK + s.view.moved.y, s.a[2] + POSTS[0][1] + s.view.moved.z)); assert.ok(c.left.y < .8 && c.lean > .2, `his hand is ${c.left.y.toFixed(2)} m up and he leans ${c.lean.toFixed(2)}`);
  s.draw(k + DEED.kneel); let bent = 0; for (let u = .12; u < .4; u += .02) { const [x, y, round] = descent(u, .4, 1, DECK - KNEELS); bent = Math.max(bent, s.view.cling(feet.makeRotationY(-Math.PI / 2 * round).setPosition(s.a[0] + x, y, s.a[2]), u)!.lean); } assert.ok(bent < .85, `he goes over it bent ${bent.toFixed(2)}`);
  let low = 9, high = 0; for (let t = k + DEED.kneel + 20; t < k + DEED.kneel + 240; t += 4) { s.draw(t); const y = s.joint('spine2').y; low = Math.min(low, y); high = Math.max(high, y); } assert.ok(high - low > .06, `its back goes up and down by ${(high - low).toFixed(3)} m`);
});

test('told to hold on a tick before the beast is dead, nobody throws himself flat for that one tick', async () => {
  const s = await dornakStage(300, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90), feet = new T.Matrix4(), lean = (t: number, i: number) => { s.draw(t); s.view.ride('r', s.a[0] + POSTS[i][0], DECK, s.a[2] + POSTS[i][1]); const c = s.view.brace(feet.makeTranslation(s.a[0] + POSTS[i][0] + s.view.moved.x, DECK + s.view.moved.y, s.a[2] + POSTS[i][1] + s.view.moved.z)); return [c.lean, c.knee]; };
  for (let i = 0; i < 3; i++) { const a = lean(89, i), b = lean(90, i); a.forEach((v, k) => assert.ok(Math.abs(v - b[k]) < .1, `rider ${i}: ${v.toFixed(2)} and then ${b[k].toFixed(2)}`)); }
});

test('whoever goes off its back goes over the rail: shot, he slides across the top of it, and thrown as it dies he is carried up over the low side', async () => {
  const s = await dornakStage(300, () => [0, 0, 0]); s.draw(100); const lies = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -1.45), feet = new T.Vector3(), clears = (x: number, y: number) => s.view.clears(feet.set(x, y, 0), lies, 1.7);
  // his feet are here and his head is 1.7 m out to the side of them
  let was = NaN, jump = 0; for (let x = -.6; x < 2.4; x += .03) { const up = clears(x, DECK + .3); if (x > -.6) jump = Math.max(jump, Math.abs(up - was)); was = up; if (x < .6 && x > -.4) assert.ok(DECK + .3 + up + (.75 - x) * .12 > RAIL[1], `with his feet at ${x.toFixed(2)} he goes ${(RAIL[1] - DECK - .3 - up).toFixed(2)} m into the boards`); }
  assert.ok(jump < .1, `he jumps ${jump.toFixed(2)} m`); assert.equal(clears(2.4, DECK), 0); assert.equal(s.view.clears(feet.set(.4, DECK, 0), new T.Quaternion(), 1.7), 0, 'one who stands is left alone');
  const d = await dornakStage(300, () => [0, 0, 0], 60), high = (x: number) => { d.view.ride('r', x, DECK, -.4); return d.view.moved.y; }; d.draw(60 + 54); const low = high(.4) < high(-.4) ? 1 : -1, up = high(low * 1.05) - high(low * .4); if (process.env.SHOW) console.log('carried up', up.toFixed(2)); assert.ok(up > .3, `he is carried up ${up.toFixed(2)} m`);
});
