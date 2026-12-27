// Sappers and the people over them: the point of the pick goes into the post and not through it, and nobody stands upright on a deck that is coming down.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Quaternion, Vector3, type Matrix4 } from 'three';
import { RAPIER } from './lab.ts';
import { D, yard, Simulation } from './people.lab.ts';
import { crashes, lays } from '../src/game/view/aslide.ts';
import { Particles } from '../src/game/view/particles.ts';
import { footingOf, scrambles, takesFooting, type Footing } from '../src/game/view/footing.ts';
import { GL, HY, J, LK, RK, RX, TP } from '../src/game/view/people.ts';
import { ANIM } from '../src/sim/tune.ts';
import { frameAt, newRecording, pose, type Recording } from '../src/game/recording.ts';

const { watch } = await import('./over-wall.lab.ts');
type Put = { put(n: string, m: Matrix4, ...a: unknown[]): void };
const plan = D('timber', [['post', -1, 0], ['post', 1, 0], ['beam', 0, 0, 0], ['plank', -.5, 0, 90], ['plank', .5, 0, 90]], 'iron');
plan.units = [{ id: 'archer-1', kind: 'archer', x: 0, y: 2.84, z: 0, yaw: Math.PI / 2 }]; const sc = yard([], { duration: 200, units: ['archer'] }), s = new Simulation(RAPIER, plan, sc);
for (let i = 0; i < 100; i++) s.step(); const u = s.units.recruit('sapper', 1.4, 5); u.hp = u.maxHp = 90; u.mem.dug = 1; /* his one tunnel is behind him: now he has his pick */ for (let i = 0; i < 800; i++) s.step(); const r = Object.assign(newRecording(1, plan, sc), s.drain()) as Recording;
const A = new Float32Array(16), slotOf = (id: string) => r.bodies.find(b => b?.id === id)!.slot, first = (type: string, id: RegExp) => r.events.find(e => e.type === type && id.test(e.id))!.tick;

test('the point of the pick goes into the face of the post and stays there', async () => {
  const chop = first('chop', /sapper/), { see, painter } = await watch(r, u.id), people = painter.people as unknown as Put, put = people.put; let pick: Matrix4 | undefined; people.put = function (n, m, ...a) { if (n === 'pick') pick = m.clone(); put.call(this, n, m, ...a); }; let seen = 0;
  for (let t = chop; t < chop + 120; t++) {
    see(t); pose(r, u.b.slot, t, frameAt(r, t), A); if (Math.floor(A[8]) !== 1 || A[8] % 1 < .63 || A[8] % 1 > .74) continue; const [x, , z] = A; pose(r, slotOf('post-2'), t, frameAt(r, t), A);
    const d = Math.hypot(A[0] - x, A[2] - z), at = Math.max(...[-.25, .25].map(y => { const v = new Vector3(0, y, .67).applyMatrix4(pick!); return ((v.x - x) * (A[0] - x) + (v.z - z) * (A[2] - z)) / d; })); seen++;
    assert.ok(at > d - .24 && at < d - .04, `the point is ${(at - d).toFixed(2)} m past the middle of the post`);
  }
  assert.ok(seen > 4, `${seen} seen`);
});
test('he stands clear of the post he picks at, and steps up to it and away without a jump', async () => {
  const chop = first('chop', /sapper/), { see, skin } = await watch(r, u.id); let least = 9, was: Vector3 | undefined;
  for (let t = chop - 90; t < Math.min(chop + 260, 890); t++) {
    const d = see(t)!; if (was) assert.ok(d.hips.distanceTo(was) < .11, `${d.hips.distanceTo(was).toFixed(2)} m in the tick before ${t}`); was = d.hips.clone();
    pose(r, u.b.slot, t, frameAt(r, t), A); if (t % 6 || Math.floor(A[8]) !== 1 || !pose(r, slotOf('post-2'), t, frameAt(r, t), A)) continue; const radius = r.bodies.find(b => b?.id === 'post-2')!.dims[0], [x, , z] = A;
    if (t > chop) skin(d, (v, bone) => { if (bone < 2) least = Math.min(least, Math.hypot(v.x - x, v.z - z) - radius); });
  }
  assert.ok(least > .12 && least < 2, `his head comes within ${least.toFixed(2)} m of the wood`);
});
test('he stands on the whole of his lead boot while the pick is in the wood', async () => {
  const chop = first('chop', /sapper/), { see, skin } = await watch(r, u.id); let seen = 0; for (let t = chop - 50; t < chop + 120; t++) {
    const d = see(t)!; pose(r, u.b.slot, t, frameAt(r, t), A); if (Math.floor(A[8]) !== 1 || A[8] % 1 < .6 || A[8] % 1 > .8) continue; const f = 2 * Math.atan2(A[4], A[6]), boot: { y: number; z: number }[] = [];
    skin(d, (v, bone) => { if (bone === 15 || bone === 27) boot.push({ y: v.y, z: v.x * Math.sin(f) + v.z * Math.cos(f) }); }); boot.sort((a, b) => a.z - b.z); const n = boot.length >> 3, low = (l: typeof boot) => Math.min(...l.map(v => v.y)), up = low(boot.slice(0, n)) - low(boot.slice(-n)); seen++;
    assert.ok(Math.abs(up) < .05, `the heel is ${up.toFixed(2)} m over the toe`);
  }
  assert.ok(seen > 4, `${seen} seen`);
});
test('an archer on a deck that tips goes down into his knees with his arms out', async () => {
  const tips = first('shift', /plank-1/), { see } = await watch(r, 'archer-1'), slot = slotOf('archer-1'); let seen = 0, last = 0;
  const stood = (t: number, d = see(t)!) => { pose(r, slot, t, frameAt(r, t), A); return { d, up: d.head.y - (A[1] - .87), wide: Math.hypot(d.hands[0].x - d.hands[1].x, d.hands[0].z - d.hands[1].z), upright: 1 - 2 * (A[3] ** 2 + A[5] ** 2) > .97 }; };
  const before = stood(tips - 20); for (let t = tips - 19; t < tips + 70; t++) { const now = stood(t); pose(r, slotOf('plank-1'), t, frameAt(r, t), A); if (1 - 2 * (A[3] ** 2 + A[5] ** 2) > .7 || !now.upright) continue; seen++; last = t; assert.ok(now.up < before.up - .1, `head ${now.up.toFixed(2)} m over his soles, ${before.up.toFixed(2)} before`); assert.ok(now.wide > .6, `hands ${now.wide.toFixed(2)} m apart`); }
  assert.ok(seen > 4, `${seen} seen`); const cold = (await watch(r, 'archer-1')).see(last)!, warm = see(last)!; assert.ok(cold.head.distanceTo(warm.head) < .05, 'the same from cold');
});
test('nobody loses his footing, ducks or finds his feet again from one tick to the next', () => {
  let seen = 0; for (const b of r.bodies) {
    if (b?.kind !== 'unit') continue; let was: Footing | undefined, live = false; for (let t = 90; t < 890; t++) {
      if (t < b.born || !pose(r, b.slot, t, frameAt(r, t), A) || Math.floor(A[8] + 1e-3) === 9) { live = false; continue; } const f = footingOf(r, b, t, Math.floor(A[8] + 1e-3)); if (f) seen++;
      if (live) for (const k of ['slip', 'duck'] as const) { const by = Math.abs((f?.[k] ?? 0) - (was?.[k] ?? 0)); assert.ok(by < .21, `${b.id}: ${k} changes by ${by.toFixed(2)} at ${t}`); }
      if (live && f && was && Math.min(f.slip, was.slip) > .3) for (const k of ['ahead', 'side'] as const) assert.ok(Math.abs(f[k] - was[k]) < .3, `${b.id}: the slope turns under him at ${t}`); was = f; live = true;
    }
  }
  assert.ok(seen > 20, `${seen} seen`);
});
test('nobody stands on a deck that comes down: his seat or his belly goes on to the planks, and not with a jump', async () => {
  const tips = first('shift', /plank-1/), id = 'archer-1', { see } = await watch(r, id), slot = slotOf(id), P = new Float32Array(16); let steep = 0, sunk = 0, was = 0;
  for (let t = tips - 20; t < tips + 90; t++) {
    const d = see(t)!; pose(r, slot, t, frameAt(r, t), A); const by = A[1] - d.hips.y; assert.ok(t === tips - 20 || Math.abs(by - was) < .2, `his hips jump ${(by - was).toFixed(2)} m at ${t}`); was = by;
    pose(r, slotOf('plank-1'), t, frameAt(r, t), P); if (Math.abs(1 - 2 * (P[3] ** 2 + P[5] ** 2)) < .77 && 1 - 2 * (A[3] ** 2 + A[5] ** 2) > .97) { steep++; sunk = Math.max(sunk, by); }
  }
  assert.ok(steep > 4, `${steep} steep`); assert.ok(sunk > .55, `his hips go down by ${sunk.toFixed(2)} m only`);
});
test('the deck is heard to strike as it stops falling, once, however long the pictures are', () => {
  const tips = first('shift', /plank-1/), all = [1, 2.5].map(by => { const out: number[] = []; for (let t = 0; t < 880; t += by) for (const c of crashes(r, t, t + by)) out.push(c.tick); return out; }), high = (id: string, t: number) => pose(r, slotOf(id), t, frameAt(r, t), A) ? A[1] : 0;
  assert.ok(all[0].length > 0 && all[0].length < 5 && all[0][0] > tips, `${all[0]}, it tips at ${tips}`); assert.deepEqual(all[0], all[1]);
  for (const t of all[0]) assert.ok(['plank-1', 'plank-2'].some(id => high(id, t - 3) - high(id, t) > 3 * (high(id, t) - high(id, t + 3)) && high(id, t - 3) - high(id, t) > .05), `nothing stops at ${t}`);
});
test('whoever comes down with a steep deck lies on the ground and not in it', () => {
  for (const how of [0, 1, 2]) for (const lie of [.4, .7, 1]) {
    const at = new Vector3(), to = new Quaternion(); lays({ slip: .4, ahead: 1, side: 0, air: 0, duck: 0, lie, how, slope: 1, gap: -.2, floor: 0 }, at, to, 1.74);
    const low = Math.min(...[0, 1.6].map(y => new Vector3(0, y, 0).applyQuaternion(to).add(at).y)); assert.ok(low > -.1, `${(-low).toFixed(2)} m under the ground, manner ${how}, ${lie} down`);
  }
});
test('somebody who slides on the planks is found there as he was, whenever one looks', async () => {
  const tips = first('shift', /plank-1/), { see } = await watch(r, 'archer-1'); let most = 0;
  for (let t = tips - 40; t < tips + 84; t++) { const d = see(t)!; if (t < tips + 50 || (t - tips) % 6) continue; const all = [d.head, d.hips, ...d.hands, ...d.boots].map(v => v.clone()), c = (await watch(r, 'archer-1')).see(t)!; [c.head, c.hips, ...c.hands, ...c.boots].forEach((v, i) => { most = Math.max(most, v.distanceTo(all[i])); }); }
  assert.ok(most < .08, `${most.toFixed(2)} m apart`);
});
test('he swings from the right, and the point goes into the notch, by the time the blow lands', async () => {
  const notch = r.events.find(e => e.type === 'chop' && /sapper/.test(e.id))!, { see, painter } = await watch(r, u.id), people = painter.people as unknown as Put, put = people.put; let pick: Matrix4 | undefined, seen = 0, right = 0; people.put = function (n, m, ...a) { if (n === 'pick') pick = m.clone(); put.call(this, n, m, ...a); };
  for (let t = notch.tick; t < notch.tick + 120; t++) {
    see(t); pose(r, u.b.slot, t, frameAt(r, t), A); if (Math.floor(A[8]) !== 1) continue; const p = A[8] % 1, f = 2 * Math.atan2(A[4], A[6]), side = (v: Vector3) => (v.x - A[0]) * Math.cos(f) - (v.z - A[2]) * Math.sin(f);
    if (p > .44 && p < .52) right = Math.min(right, side(new Vector3(0, 0, .67).applyMatrix4(pick!))); if (p < .57 || p > .74) continue; const y = Math.min(...[-.25, .25].map(k => new Vector3(0, k, .67).applyMatrix4(pick!).y)); seen++; assert.ok(Math.abs(y - notch.pos[1]) < .1, `the point is ${(y - notch.pos[1]).toFixed(2)} m over the notch at ${p.toFixed(2)}`);
  }
  assert.ok(seen > 4 && right < -.4, `${seen} seen, ${right.toFixed(2)} m to his side`);
});
test('he sits back on to his rear heel for the blow, and works the haft while the point is in the wood', async () => {
  const chop = first('chop', /sapper/), { see } = await watch(r, u.id); let flat = 9, ball = 0, low = 9, high = 0; for (let t = chop - 60; t < chop; t++) see(t);
  for (let t = chop; t < chop + 160; t++) { const d = see(t)!; pose(r, u.b.slot, t, frameAt(r, t), A); if (Math.floor(A[8]) !== 1) continue; const p = A[8] % 1, heel = d.boots[0].y - d.boots[1].y; if (p > .3 && p < .42) flat = Math.min(flat, heel); if (p > .57 && p < .75) { ball = Math.max(ball, heel); low = Math.min(low, d.hips.y); high = Math.max(high, d.hips.y); } }
  assert.ok(flat < .01 && ball > .04, `the rear ankle is ${flat.toFixed(2)} m higher as he loads it and ${ball.toFixed(2)} as he drives`); assert.ok(high - low > .012, `his hips stay within ${((high - low) * 100).toFixed(1)} cm while the pick is stuck`);
});
test('the chips fly from the face of the post that he strikes, and not from inside it', () => {
  const e = r.frames.flatMap(f => f.exchanges ?? []).find(x => x.result === 'chop' && x.from === u.b.slot)!, from: number[][] = []; for (const id of ['post-2', u.id]) { pose(r, slotOf(id), e.tick, frameAt(r, e.tick), A); from.push([A[0], A[2]]); }
  const [post, man] = from, none = () => { }, fx = Object.assign(Object.create(Particles.prototype), { density: 1, reduced: true, buf: new Float32Array(16), arrows: { put: none }, put: none, dust: none, event: none, chips(p: number[], s: number, _k: number, n: number) { if (n === 12 && s === 0) from.push([p[0], p[2]]); } }); fx.play(r, e.tick);
  const at = from[2], far = Math.hypot(at[0] - post[0], at[1] - post[1]), radius = r.bodies.find(b => b?.id === 'post-2')!.dims[0]; assert.ok(far > radius && far < radius + .1, `they start ${far.toFixed(2)} m from the middle of a post ${radius} m thick`);
  assert.ok(Math.hypot(at[0] - man[0], at[1] - man[1]) < Math.hypot(post[0] - man[0], post[1] - man[1]), 'on his side of it');
});
test('whoever comes off the deck has let go of his bow, and does not land on his feet first', async () => {
  const tips = first('shift', /plank-1/), id = 'archer-1', falls = r.events.find(e => e.type === 'fall' && e.id === id && e.tick > tips)!.tick, slot = slotOf(id), { see, painter } = await watch(r, id), people = painter.people as unknown as Put, put = people.put; let bow: Matrix4 | undefined, high = 0; people.put = function (n, m, ...a) { if (n === 'bow') bow = m.clone(); put.call(this, n, m, ...a); };
  for (let t = falls - 60; t < falls + 60; t++) {
    const d = see(t)!, far = new Vector3().setFromMatrixPosition(bow!).distanceTo(d.hands[1]); if (t === falls - 60) assert.ok(far < .3, `the bow is ${far.toFixed(2)} m from his hand while he stands`); if (t === falls + 12) assert.ok(far > .5, `the bow is still ${far.toFixed(2)} m from his hand`);
    pose(r, slot, t, frameAt(r, t), A); if (t > falls + 18 && 1 - 2 * (A[3] ** 2 + A[5] ** 2) > .5) high = Math.max(high, d.hips.y - Math.max(0, A[1] - .87));
  }
  assert.ok(high < .65, `his hips are ${high.toFixed(2)} m up when he has come down`);
});
test('whoever slid down with his head up the slope has turned round by the time he strikes, and does not go over through standing', () => {
  const b = r.bodies.find(b => b?.id === 'archer-1')!, falls = r.events.find(e => e.type === 'fall' && e.id === b.id)!.tick, way = (t: number) => { const f = footingOf(r, b, t, 0)!; assert.ok(f.how !== 2, 'he slides head up'); return Math.atan2(f.side, f.ahead); };
  const by = Math.cos(way(falls + 26) - way(falls)); assert.ok(by < -.7, `he has turned by ${(Math.acos(by) * 57.3).toFixed(0)} degrees`);
});
test('whoever is under a deck that comes down stays low whatever else he was about, and whoever slides down it works with arms and legs', () => {
  const f = (o: Partial<Footing>): Footing => ({ slip: 0, ahead: 0, side: 0, air: 0, duck: 0, lie: 0, how: 0, slope: 0, gap: 0, floor: 0, ...o });
  try {
    takesFooting(f({ duck: 1 })); for (const code of [ANIM.move, ANIM.strike, ANIM.shield, ANIM.work]) { J.fill(0); scrambles(code, .3, 0, 1, .3); assert.ok(J[TP] > .8 && J[HY] < -.25, `act ${code}: he bends ${J[TP].toFixed(2)} and sinks ${J[HY].toFixed(2)}`); }
    for (const how of [0, 1, 2]) {
      takesFooting(f({ slip: 1, lie: 1, how, slope: .8 })); let least = 9, folds = 0; const arm = [9, -9]; for (let i = 0; i < 60; i++) { J.fill(0); scrambles(ANIM.move, 0, 0, i / 60, .3); folds += (J[RK] + J[LK]) / 120; least = Math.min(least, J[RK] + J[LK]); arm[0] = Math.min(arm[0], J[RX]); arm[1] = Math.max(arm[1], J[RX]); }
      assert.ok(least > 1.5 && folds > 1.2, `manner ${how}: his knees are bent ${folds.toFixed(2)}`); assert.ok(arm[1] - arm[0] > .9, `manner ${how}: his arm moves through ${(arm[1] - arm[0]).toFixed(2)}`);
    }
  } finally { takesFooting(); }
});
test('whoever rolls up on the ground face down does it on his knees, with his head over the ground, and a hand is off the haft before the back bends', async () => {
  const f = (o: Partial<Footing>): Footing => ({ slip: 0, ahead: 0, side: 0, air: 0, duck: 0, lie: 0, how: 0, slope: 0, gap: 0, floor: 0, ...o }), at = new Vector3(0, .2, 0), to = new Quaternion();
  lays(f({ slip: 1, ahead: 1, lie: 1, how: 1, slope: .05, tuck: 1 }), at, to, 1.74); const hips = new Vector3(0, .84, 0).applyQuaternion(to).add(at).y; assert.ok(hips > .55, `his hips are ${hips.toFixed(2)} m up with his head under them`);
  try { takesFooting(f({ duck: .4 })); J.fill(0); J[GL] = 1; scrambles(ANIM.move, 0, 0, 1, .3); assert.ok(J[GL] < .01, `he still holds on by ${J[GL].toFixed(2)}`); } finally { takesFooting(); }
  const id = 'archer-1', falls = r.events.find(e => e.type === 'fall' && e.id === id)!.tick, { see } = await watch(r, id); let low = 9, jump = 0, was: Vector3 | undefined, before = 0;
  for (let t = falls - 40; t < falls + 90; t++) { const d = see(t)!, by = was ? d.hips.distanceTo(was) : 0; low = Math.min(low, d.head.y); if (was) jump = Math.max(jump, by - before); was = d.hips.clone(); before = by; }
  assert.ok(low > -.05, `his head goes ${(-low).toFixed(2)} m into the ground`); assert.ok(jump < .12, `his hips jump ${jump.toFixed(2)} m`);
});
test('looked at between two ticks, his footing reads the same as on them, and is always a number', () => {
  const b = r.bodies.find(b => b?.id === 'archer-1')!, down = first('fall', /archer/), clean = { ...r } as Recording, played = { ...r } as Recording;
  for (let t = down - 120; t < down + 160; t++) {
    const want = footingOf(clean, b, t, 0); for (const by of [.42, .58, .83]) { const f = footingOf(played, b, t - 1 + by, 0); for (const [k, v] of Object.entries(f ?? {})) assert.ok(Number.isFinite(v) && Math.abs(v as number) < 10, `${k} is ${v} at ${t - 1 + by}`); }
    assert.deepEqual(footingOf(played, b, t, 0), want, `at ${t}`);
  }
});
