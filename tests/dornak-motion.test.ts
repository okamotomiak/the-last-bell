import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { dornakScene } from '../src/game/view/dornakScene.ts';
import { dornakStage } from './dornakStage.ts';
import { BROW, BUCKLES, descent, DEED, DECK, DORNAK_POSE, FALLS, KNEELS, LANDS, POSTS, type Deed } from '../src/sim/dornak.ts';
import { ANIM } from '../src/sim/tune.ts';
import { CHEST } from '../src/game/view/dornakMotion.ts';
import { BOARD, PARTS } from '../src/game/view/dornakDeck.ts';
import { RAIL, sway } from '../src/game/view/dornakCrew.ts';

const ease = (k: number) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); }, v = new T.Vector3();
/** Walks up, then does one thing from tick 120 on. */
const doing = (k: Deed) => dornakStage(120 + DEED[k] + 60, t => [0, Math.min(t, 90) / 60, 0, t >= 120 && t < 120 + DEED[k] ? DORNAK_POSE[k] + Math.min(.99, (t - 120) / DEED[k]) : 0]);
function lowest(m: T.SkinnedMesh) { let low = Infinity; for (let i = 0; i < m.geometry.attributes.position.count; i += 3) low = Math.min(low, m.getVertexPosition(i, v).applyMatrix4(m.matrix).y); return low; }

test('a walking Dornak keeps two or three feet on the ground, and they do not slide', async () => {
  for (const speed of [.7, 1, 2.9]) {
    const s = await dornakStage(420, t => [Math.sin(t / 300) * .6, t / 60 * speed, 0]), was: (T.Vector3 | null)[] = [null, null, null, null];
    let fewest = 4, most = 0, slide = 0;
    for (let t = 150; t < 390; t++) {
      s.draw(t); let down = 0;
      s.steps(t).paw.forEach((q, i) => { const at = s.joint(['toesL', 'toesR', 'padL', 'padR'][i]); if (q.air >= 0) { was[i] = null; return; } down++; if (was[i]) slide = Math.max(slide, Math.hypot(at.x - was[i]!.x, at.z - was[i]!.z)); was[i] = at; });
      fewest = Math.min(fewest, down); most = Math.max(most, down);
    }
    if (process.env.SHOW) console.log('walk', speed, 'feet down', fewest, most, 'slide per tick', slide.toFixed(4));
    assert.ok(fewest >= 2, `${fewest} feet down at ${speed} m/s`); if (speed <= 1) assert.ok(most >= 3);
    assert.ok(slide < .004, `a planted foot slid ${slide.toFixed(4)} m in a tick at ${speed} m/s`);
  }
});

test('nothing of a Dornak sinks into the ground, whatever it does', async () => {
  for (const k of Object.keys(DEED) as Deed[]) {
    const s = await doing(k); let low = 0;
    for (let t = 100; t < 120 + DEED[k]; t += 4) low = Math.min(low, lowest(s.draw(t)));
    if (process.env.SHOW) console.log(k, 'lowest', low.toFixed(3)); assert.ok(low > -.1, `${k} goes ${(-low).toFixed(2)} m into the ground`);
  }
});

test('the ram strikes where the rules break the wall, after it has drawn back', async () => {
  const s = await doing('ram'), front = (t: number) => { const m = s.draw(Math.round(t)), z = s.a[2]; let far = -9; for (let i = 0; i < m.geometry.attributes.position.count; i += 3) { m.getVertexPosition(i, v).applyMatrix4(m.matrix); if (v.y > .8) far = Math.max(far, v.z - z); } return far; };
  const ready = front(115), drawn = Math.min(...[.25, .32, .4].map(u => front(120 + u * DEED.ram))), hit = front(120 + LANDS * DEED.ram);
  if (process.env.SHOW) console.log('ram: ready', ready.toFixed(2), 'drawn', drawn.toFixed(2), 'hit', hit.toFixed(2));
  assert.ok(hit - drawn > .5, `it drives only ${(hit - drawn).toFixed(2)} m`); assert.ok(hit > BROW - .1 && hit < BROW + .4, `it strikes at ${hit.toFixed(2)} m`);
});

test('a rider is drawn on the boards in every pose, and goes with them', async () => {
  for (const k of Object.keys(DEED) as Deed[]) {
    const s = await doing(k); let off = 0;
    for (let t = 100; t < 120 + DEED[k]; t += 3) {
      const m = s.draw(t), u = (t - 120) / DEED[k], sunk = t < 120 ? 0 : k === 'kneel' ? KNEELS * ease(Math.min(.99, u)) : k === 'rise' ? KNEELS * (1 - ease(Math.min(.99, u))) : 0, i = s.rig().id.spine2, bone = m.skeleton.bones[i], rest = s.rig().rest[i];
      for (const [x, z] of POSTS) {
        const X = s.a[0] + x, Z = s.a[2] + z, w = s.view.ride('one', X, DECK - sunk, Z); assert.equal(w, 1);
        v.set(x - rest.x, DECK - rest.y, z + 1 - rest.z).applyMatrix4(bone.matrixWorld).applyMatrix4(m.matrix); // the same plank on the drawn body
        off = Math.max(off, Math.hypot(X + s.view.moved.x - v.x, DECK - sunk + s.view.moved.y - v.y, Z + s.view.moved.z - v.z));
      }
    }
    if (process.env.SHOW) console.log(k, 'boots off the boards by', off.toFixed(3)); assert.ok(off < .06, `${k}: ${off.toFixed(3)} m off the boards`);
  }
});

test('a dying Dornak goes down on its forelegs first and ends lying on its side', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90), h = (t: number) => { s.draw(t); return [s.joint('chest').y, s.joint('pelvis').y]; };
  const [c0, p0] = h(80), [c1, p1] = h(90 + BUCKLES), end = s.draw(400);
  assert.ok(c0 - c1 > 2 * (p0 - p1), `chest down ${(c0 - c1).toFixed(2)}, hips ${(p0 - p1).toFixed(2)}`);
  const up = new T.Vector3(0, 1, 0).applyQuaternion(s.rig().turn[s.rig().id.spine2]), side = lowest(end); if (process.env.SHOW) console.log('lying: up', up.y.toFixed(2), 'lowest', side.toFixed(3), 'fell by', FALLS);
  assert.ok(up.y < .5, `its back still points ${up.y.toFixed(2)} up`); assert.ok(side > -.15 && side < .03);
  for (const j of ['head', 'tail4']) assert.ok(s.joint(j).y < .85, `${j} hangs ${s.joint(j).y.toFixed(2)} m up`);
});

test('the same moment looks the same after jumping about in a recording', async () => {
  const s = await doing('ram'), copy = (t: number) => { s.draw(t); return s.rig().at.map(p => p.toArray().map(x => +x.toFixed(5))).flat(); };
  const seen = new Map<number, number[]>(); for (let t = 90; t < 270; t++) seen.set(t, copy(t));
  for (const t of [200, 95, 260, 130, 194, 100]) assert.deepEqual(copy(t), seen.get(t), `tick ${t}`);
});

test('a wound stains a patch of it, not the whole side, and dogs and bears are stained as before', async () => {
  const { coat } = await import('../src/game/view/wildlife.ts'), { MeshStandardMaterial, Vector4 } = await import('three');
  const made = (k: 'dog' | 'dornak', own?: string) => { const m = new MeshStandardMaterial(), s = { uniforms: {}, vertexShader: '', fragmentShader: '#include <lights_physical_fragment>' }; coat(m, k, new Vector4(), own); m.onBeforeCompile(s as never, null as never); return s.fragmentShader; };
  assert.ok(!made('dornak', 'float fore=0.,head=0.,leg=0.;').includes('.32+.68')); assert.ok(made('dog').includes('area*max(dots,.32+.68*smoothstep(.14,.74,mask))'));
});

test('a rider climbing down holds the rail and then the harness on the flank, one hand after the other, and lets go as he drops', async () => {
  const s = await dornakStage(120 + DEED.kneel + 60, t => [0, Math.min(t, 90) / 60, 0, t >= 120 ? DORNAK_POSE.kneel + Math.min(.99, (t - 120) / DEED.kneel) : 0]), m = s.draw(119 + DEED.kneel), i = s.rig().id.deck, rest = s.rig().rest[i], feet = new T.Matrix4();
  for (const [x, z] of POSTS) for (const side of [1, -1]) for (let u = .16; u <= .82; u += .02) {
    const [out, up, round] = descent(u, x, side, DECK - KNEELS); feet.makeRotationY(-side * Math.PI / 2 * round).setPosition(s.a[0] + out, up, s.a[2] + z); const c = s.view.cling(feet, u); assert.ok(c, `not holding at ${u.toFixed(2)}`);
    let rail = 0, flank = 0; for (const h of [c.left, c.right]) { v.copy(h).applyMatrix4(feet).applyMatrix4(m.matrix.clone().invert()).applyMatrix4(m.skeleton.bones[i].matrixWorld.clone().invert()).add(rest); if (Math.abs(Math.abs(v.x) - .75) < .02 && Math.abs(v.y - RAIL[1]) < .02) rail++; else if (Math.abs(Math.abs(v.x) - .83) < .02 && Math.abs(v.y - RAIL[1] + .88) < .02) flank++; }
    assert.ok(rail + flank > 0, `neither hand holds at ${u.toFixed(2)}`); assert.ok(u > .58 || rail === 2); assert.ok(u < .71 || flank === 2, `${flank} hands on the harness at ${u.toFixed(2)}`);
  }
  const [out, up] = descent(.96, .3, 1, DECK - KNEELS); s.view.cling(feet.makeRotationY(-Math.PI / 2).setPosition(s.a[0] + out, up, s.a[2]), .96)!; assert.ok(up < .05);
});

test('the platform is one with the back while it lives, and lies broken on the ground beside it when it is dead', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90), names = BOARD;
  const apart = (t: number) => { s.draw(t); let most = 0; for (const a of names) for (const b of names) { const i = s.rig().id[a], j = s.rig().id[b]; most = Math.max(most, Math.abs(s.joint(a).distanceTo(s.joint(b)) - s.rig().rest[i].distanceTo(s.rig().rest[j]))); } return most; };
  for (const t of [40, 80, 95]) assert.ok(apart(t) < .005, `split at tick ${t}`);
  assert.ok(apart(400) > .4, 'still in one piece'); for (const n of names) assert.ok(s.joint(n).y < 1.4, `${n} hangs ${s.joint(n).y.toFixed(2)} m up`);
  const m = s.draw(400), { position, skinIndex } = m.geometry.attributes, low = new Map(names.map(n => [s.rig().id[n], 9]));
  for (let i = 0; i < position.count; i++) { const j = skinIndex.getX(i); if (low.has(j)) low.set(j, Math.min(low.get(j)!, m.getVertexPosition(i, v).applyMatrix4(m.matrix).y)); }
  for (const [j, y] of low) assert.ok(y < .3, `${m.skeleton.bones[j].name} floats ${y.toFixed(2)} m over the ground`);
});

test('its legs give one after another, its head comes down after its shoulder, and the platform leaves clear ground where its riders lie', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90), knees = (t: number) => { s.draw(t); return [s.joint('foreL').y, s.joint('foreR').y]; };
  const gone = [0, 1].map(i => { const from = knees(89)[i]; let t = 90; while (t < 300 && knees(t)[i] > from - .15) t++; assert.ok(t < 300, `foreleg ${i} never gives`); return t; }); assert.ok(Math.abs(gone[0] - gone[1]) >= 10, `its forelegs give at ${gone.map(t => t - 90)}`);
  // The shoulder is down at FALLS. The head is still on its way then, and fast.
  let whip = 0; for (let t = 90 + FALLS + 2; t < 90 + FALLS + 18; t++) { s.draw(t); const h = s.joint('head').clone(); s.draw(t + 1); whip = Math.max(whip, h.distanceTo(s.joint('head')) * 60); } assert.ok(whip > 2, `its head sinks at ${whip.toFixed(1)} m/s`);
  s.draw(400); for (const n of BOARD) { const f = s.joint(n).z - s.a[2]; assert.ok(Math.abs(f + .4) > .7, `${n} lies across the middle, ${f.toFixed(2)} m ahead`); }
});

test('it kneels in front first, sits back before the ram, shakes its head after it, and its tail swings as it walks', async () => {
  const y = (s: Awaited<ReturnType<typeof doing>>, n: string, t: number) => { s.draw(Math.round(t)); return s.joint(n).y; };
  const k = await doing('kneel'), drop = (n: string, u: number) => y(k, n, 118) - y(k, n, 120 + u * DEED.kneel); if (process.env.SHOW) console.log('kneel at .4: chest', drop('chest', .4).toFixed(2), 'pelvis', drop('pelvis', .4).toFixed(2));
  assert.ok(drop('chest', .4) > drop('pelvis', .4) + .48, 'both ends sink together');
  const r = await doing('ram'), sat = y(r, 'pelvis', 118) - y(r, 'pelvis', 120 + .34 * DEED.ram); if (process.env.SHOW) console.log('sits', sat.toFixed(2)); assert.ok(sat > .22, `its rump sinks ${sat.toFixed(2)} m`);
  let turns = 0, was = 0; for (let t = 120 + .74 * DEED.ram; t < 120 + DEED.ram; t++) { r.draw(Math.round(t)); const q = r.rig().turn[r.rig().id.head], roll = Math.sign(v.set(1, 0, 0).applyQuaternion(q).y); if (was && roll !== was) turns++; was = roll; } if (process.env.SHOW) console.log('turns', turns); assert.ok(turns >= 2, `its head goes over ${turns} times`);
  const w = await dornakStage(420, t => [0, t / 60, 0]); let left = -9, right = 9; for (let t = 200; t < 400; t += 2) { w.draw(t); const x = w.joint('tail4').x; left = Math.max(left, x); right = Math.min(right, x); } if (process.env.SHOW) console.log('tail', (left - right).toFixed(2)); assert.ok(left - right > .5, `tail swings ${(left - right).toFixed(2)} m`);
});

test('the platform is drawn whole until it bursts, then every board and post lies flat on the ground on its own', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90), gone = (t: number, n: string) => { const m = s.draw(t); return m.skeleton.bones[s.rig().id[n]].matrixWorld.determinant() < 1e-6; };
  for (const t of [40, 90 + FALLS - 3]) { assert.ok(!gone(t, 'deck')); assert.ok(BOARD.every(n => gone(t, n)), `loose boards show at ${t}`); }
  const left = (t: number) => { const m = s.draw(t); return m.skeleton.bones[s.rig().id.deck].matrixWorld.determinant(); }, whole = left(90 + FALLS - 3), mid = left(90 + FALLS + 6);
  assert.ok(mid > .1 * whole && mid < .7 * whole, `six ticks after it bursts ${(mid / whole * 100).toFixed(0)}% of it is still one piece`); assert.ok(gone(90 + FALLS + 14, 'deck')); assert.ok(BOARD.every(n => !gone(90 + FALLS + 2, n)));
  s.draw(415); PARTS.forEach(({ half }, i) => {
    const h = half.toArray(), flat = v.set(0, 0, 0).setComponent(h.indexOf(Math.min(...h)), 1).applyQuaternion(s.rig().turn[s.rig().id[BOARD[i]]]).y;
    assert.ok(Math.abs(flat) > .98 || Math.abs(h[0] - h[1]) < .02 || Math.abs(h[0] - h[2]) < .02, `board ${i} stands on its edge: ${flat.toFixed(2)}`); assert.ok(s.joint(BOARD[i]).y < .25, `board ${i} lies ${s.joint(BOARD[i]).y.toFixed(2)} m up`);
  });
});

test('dead it lies flat on its flank, with all four legs out on the side of its belly', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90); s.draw(400); const back = s.joint('spine2').x, up = v.set(0, 1, 0).applyQuaternion(s.rig().turn[s.rig().id.spine2]).y; assert.ok(Math.abs(up) < .2, `its back points ${up.toFixed(2)} up`);
  for (const n of ['toesL', 'toesR', 'padL', 'padR']) { const at = s.joint(n); assert.ok(back - at.x > .9 && at.y < .75, `${n} is folded under it or stands up: ${(back - at.x).toFixed(2)} m out, ${at.y.toFixed(2)} m up`); }
  // a knee bends forward. With the leg straight out to the side it was turned inside out
  for (const k of ['L', 'R']) { const by = s.joint('shin' + k).z - s.joint('thigh' + k).z; assert.ok(by > .05, `knee ${k} is ${by.toFixed(2)} m ahead of its hip`); }
});

test('dead its trunk lies on the ground, whichever side it fell to: its feet do not hold it up', async () => {
  for (const code of [.75, .25]) {
    const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + code : 0], 90), m = s.draw(400), { position, skinIndex, skinWeight } = m.geometry.attributes, trunk = ['spine1', 'spine2'].map(n => s.rig().id[n]); let low = 9;
    for (let i = 0; i < position.count; i++) { let k = 0; for (let j = 1; j < 4; j++) if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, k)) k = j; if (trunk.includes(skinIndex.getComponent(i, k))) low = Math.min(low, m.getVertexPosition(i, v).applyMatrix4(m.matrix).y); }
    if (process.env.SHOW) console.log('air under it', low.toFixed(2)); assert.ok(low < .08, `there are ${low.toFixed(2)} m of air under its trunk`);
  }
});

test('the platform breaks up board after board, from the rail it falls on', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90), seat = PARTS.map(() => 0), of = (i: number) => s.joint(BOARD[i]).distanceTo(s.joint('spine2'));
  s.draw(90 + FALLS); const held = PARTS.map((_, i) => of(i)); for (let t = 90 + FALLS; t < 90 + FALLS + 40; t++) { s.draw(t); PARTS.forEach((_, i) => { if (!seat[i] && Math.abs(of(i) - held[i]) > .05) seat[i] = t - 90 - FALLS; }); }
  const low = seat.filter((_, i) => PARTS[i].at.x > .6), high = seat.filter((_, i) => PARTS[i].at.x < -.6), mean = (a: number[]) => a.reduce((x, y) => x + y) / a.length; if (process.env.SHOW) console.log('boards go at', seat.join());
  assert.ok(mean(high) - mean(low) > 10, `the low rail goes at ${mean(low).toFixed(0)}, the high one at ${mean(high).toFixed(0)}`); assert.ok(new Set(seat).size > 7, 'they go together');
});

test('it gets up haunches first, and one front knee after the other', async () => {
  const s = await doing('rise'), y = (n: string, u: number) => { s.draw(Math.round(120 + u * DEED.rise)); return s.joint(n).y; }, up = (n: string) => (y(n, .45) - y(n, .02)) / (y(n, .99) - y(n, .02));
  assert.ok(up('pelvis') > up('chest') + .5, `chest ${up('chest').toFixed(2)} and hips ${up('pelvis').toFixed(2)} of the way up`);
});

test('a dying Dornak rolls over in one go, the platform tips before its riders are gone, and the head is on the ground right after', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90), up = new T.Vector3(), tilt = (t: number) => { s.draw(t); return Math.acos(up.set(0, 1, 0).applyQuaternion(s.rig().turn[s.rig().id.spine2]).y); };
  assert.ok(tilt(90 + 29) > .3, `at the second rider's leave it tips ${tilt(119).toFixed(2)}`);
  let least = 9; for (let t = 100; t < 90 + FALLS - 8; t += 8) least = Math.min(least, tilt(t + 8) - tilt(t)); if (process.env.SHOW) console.log('least roll in 8 ticks', least.toFixed(3)); assert.ok(least > .01, `the roll stops or turns back: ${least.toFixed(3)}`);
  s.draw(90 + FALLS + 20); const soon = s.joint('head').y; s.draw(400); assert.ok(soon - s.joint('head').y < .04, `the head still sinks ${(soon - s.joint('head').y).toFixed(2)} m after the blow`);
});

test('for the ram it sets a hind foot back to push from, and no foot that stands slides', async () => {
  const s = await dornakStage(300, t => [0, 1.5, 0, t >= 120 && t < 120 + DEED.ram ? DORNAK_POSE.ram + (t - 120) / DEED.ram : 0]), names = ['padL', 'padR', 'toesL', 'toesR'], at = (t: number) => { s.draw(t); return names.map(n => s.joint(n)); };
  const rest = at(118), set = at(Math.round(120 + .35 * DEED.ram)), hit = Math.round(120 + LANDS * DEED.ram); assert.ok(Math.max(rest[0].z - set[0].z, rest[1].z - set[1].z) > .25, 'both hind feet stay where they were');
  let slide = 0, was = at(119); for (let t = 120; t < 262; t++) { const now = at(t); now.forEach((p, i) => { if (p.y < rest[i].y + .004 && was[i].y < rest[i].y + .004) slide = Math.max(slide, Math.hypot(p.x - was[i].x, p.z - was[i].z)); }); was = now; } assert.ok(slide < .006, `a standing foot slides ${(slide * 1000).toFixed(0)} mm in a tick`);
  s.draw(hit); const high = s.joint('chest').y; s.draw(hit + 5); assert.ok(high - s.joint('chest').y > .08, 'its shoulders do not give');
});

test('before the ram it draws well back, the platform is off the ground until its flank is nearly down, and the neck sinks with the body', async () => {
  const r = await doing('ram'), z = (t: number) => { r.draw(Math.round(t)); return r.joint('chest').z; }; const back = z(118) - z(120 + .34 * DEED.ram); assert.ok(back > .56, `its chest comes back ${back.toFixed(2)} m`);
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90), rail = (t: number) => { const m = s.draw(t), rig = s.rig(), d = rig.id.deck; let low = 9; for (const x of [.8, -.8]) for (const y of [-.05, .6]) for (const n of [1, -1]) low = Math.min(low, v.set(x, y, n).applyQuaternion(rig.turn[d]).add(rig.at[d]).applyMatrix4(m.matrix).y); return low; };
  assert.ok(rail(90 + FALLS - 28) > .45, `a stiff box lies on the ground too soon, ${rail(90 + FALLS - 28).toFixed(2)} m up`); assert.ok(rail(90 + FALLS - 2) < .06);
});

test('whoever it throws as it dies starts from the board as it hangs, not from where a level one would be', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90); s.draw(90 + 42); const low = DECK - .9;
const off = (x: number) => { s.view.ride('one', s.a[0] + x, low, s.a[2] - .4); return s.view.moved.y; }, by = (x: number) => off(x) - off(-x);
  // further out he is on his way up over the rail, see LEAP
  assert.ok(by(.4) < .8 * by(.2) && by(.4) < -.2, `the low side hangs ${by(.4).toFixed(2)} m, and ${by(.2).toFixed(2)} nearer the middle`);
});

test('dead it lies on its cheek, and no board of the platform goes through its body', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90); s.draw(400); const up = v.set(0, 1, 0).applyQuaternion(s.rig().turn[s.rig().id.head]).y; assert.ok(Math.abs(up) < .2, `the top of its head still points ${up.toFixed(2)} up`);
  let deep = 9; for (let t = 90 + FALLS + 4; t < 90 + FALLS + 70; t += 2) {
    s.draw(t); const { id, at, turn } = s.rig(), a = at[id.chest].clone(), way = at[id.pelvis].clone().sub(a), long = way.length(); way.normalize();
    PARTS.forEach(({ half }, i) => { const h = half.toArray(), k = h.indexOf(Math.max(...h)); for (const e of [-1, -.5, 0, .5, 1]) { v.set(0, 0, 0).setComponent(k, h[k] * e).applyQuaternion(turn[id[BOARD[i]]]).add(at[id[BOARD[i]]]).sub(a); const on = v.dot(way); if (on > 0 && on < long) deep = Math.min(deep, v.addScaledVector(way, -on).length()); } });
  }
  if (process.env.SHOW) console.log('up', up.toFixed(2), 'deep', deep.toFixed(2)); assert.ok(deep > .6, `a board comes within ${deep.toFixed(2)} m of its spine`);
});

test('the ram goes through it from behind: the rump is up before the shoulders are half way, and the head comes last', async () => {
  const s = await doing('ram'), hit = Math.round(120 + LANDS * DEED.ram), at = (n: string, t: number) => { s.draw(t); return s.joint(n); }, mid = hit - 12;
  const part = (n: string, k: 'y' | 'z', t: number) => (at(n, t)[k] - at(n, 120 + Math.round(.34 * DEED.ram))[k]) / (at(n, hit)[k] - at(n, 120 + Math.round(.34 * DEED.ram))[k]);
  const rump = part('pelvis', 'y', mid), chest = part('chest', 'z', mid), head = at('chest', mid).z - at('head', mid).z - at('chest', hit).z + at('head', hit).z;
  if (process.env.SHOW) console.log('rump', rump.toFixed(2), 'chest', chest.toFixed(2), 'head behind', head.toFixed(2)); assert.ok(rump > chest + .2, `rump ${rump.toFixed(2)}, chest ${chest.toFixed(2)}`); assert.ok(head > .05, `the head is ${head.toFixed(2)} m behind`);
});
test('as its platform tips a rider slides down the boards and goes over with it, he does not stand upright on a slope', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90), at = (t: number) => { s.draw(t); s.view.ride('one', s.a[0], DECK - .9, s.a[2] - .92); const q = new T.Quaternion(); s.view.hang(q); return [s.view.moved.x, Math.acos(v.set(0, 1, 0).applyQuaternion(q).y) * 57.3, Math.acos(v.set(0, 1, 0).applyQuaternion(s.rig().turn[s.rig().id.spine2]).y) * 57.3]; };
  const [x0, a0] = at(92), [x1, a1, board] = at(90 + 48); if (process.env.SHOW) console.log('slides', (x1 - x0).toFixed(2), 'leans', a1.toFixed(0), 'board', board.toFixed(0));
  assert.ok(a0 < 2, 'he leans before it tips'); assert.ok(a1 > board * .45, `he leans ${a1.toFixed(0)} degrees on boards at ${board.toFixed(0)}`); assert.ok(x1 - x0 > .8, `he slides ${(x1 - x0).toFixed(2)} m`);
});

test('when the wall stops it its tail comes on after it, and whips up and round', async () => {
  const s = await doing('ram'), lands = 120 + LANDS * DEED.ram, x: number[] = [], y: number[] = []; for (let t = lands + 2; t < lands + 40; t++) { s.draw(Math.round(t)); const p = s.joint('tail4').sub(s.joint('pelvis')); x.push(p.x); y.push(p.y); }
  const wide = Math.max(...x) - Math.min(...x), high = Math.max(...y) - y[0]; if (process.env.SHOW) console.log('whips', wide.toFixed(2), 'round', high.toFixed(2), 'up');
  assert.ok(wide > .55, `it whips ${wide.toFixed(2)} m round`); assert.ok(high > .45, `and ${high.toFixed(2)} m up`);
});

test('with every stride its head nods down and its tail comes up against it, and each rider is jolted on to his knees in his own time', async () => {
  const s = await dornakStage(420, t => [0, t / 60, 0]), head: number[] = [], tail: number[] = []; for (let t = 200; t < 400; t += 2) { s.draw(t); head.push(s.joint('head').y); tail.push(s.joint('tail4').y); }
  const span = (a: number[]) => Math.max(...a) - Math.min(...a), mid = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length, mh = mid(head), mt = mid(tail), against = head.reduce((x, y, i) => x + (y - mh) * (tail[i] - mt), 0) / Math.sqrt(head.reduce((x, y) => x + (y - mh) ** 2, 0) * tail.reduce((x, y) => x + (y - mt) ** 2, 0));
  assert.ok(span(head) > .32, `its head nods ${span(head).toFixed(2)} m`); assert.ok(span(tail) > .35, `its tail moves ${span(tail).toFixed(2)} m`); assert.ok(against < -.6, `head and tail go together: ${against.toFixed(2)}`);
  const low = POSTS.map(([x, z]) => { let best = 0, at = 0, least = 9; for (let k = 0; k < 50; k++) { const d = sway({ id: 'd', u: 0, dead: -1, phase: k / 100, going: 1 }, x, z, new Float32Array(3))[2]; if (d > best) { best = d; at = k; } least = Math.min(least, d); } return [at, best - least]; });
  for (const [, deep] of low) assert.ok(deep > .22, `a rider gives ${deep.toFixed(2)}`); for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) assert.ok(Math.abs(low[a][0] - low[b][0]) > 3, `${a} and ${b} dip together`);
});

test('the platform rides the flank down and tears off only in the last third of a second, and whoever it throws skids and rolls over', async () => {
  const s = await dornakStage(400, () => [0, 0, 0, 0], 90); s.draw(90 + FALLS - 24); const r = s.rig(), at = r.at[r.id.deck].clone().sub(r.at[r.id.spine2]).applyQuaternion(r.turn[r.id.spine2].clone().invert());
  if (process.env.SHOW) console.log('slid', at.x.toFixed(2)); assert.ok(Math.abs(at.x) < .06, `it has slid ${at.x.toFixed(2)} m down the flank in one piece while the beast is still falling`);
  const men: ((t: number, a: number[]) => void)[] = [], g = { body: () => 'd', wound() {}, at() {}, man: (_: string, __: string, ___: number, ____: number, _____: number, f: (t: number, a: number[]) => void) => { men.push(f); return 'm'; } }; dornakScene(g as never, 'death'); assert.equal(men.length, 3);
  const rolled = men.map(f => { const at = (t: number) => { const a = [0, .89, 0, 0, 0, 0, 1, 0, 0, 1]; f(t, a); return a; }, face = (a: number[]) => new T.Vector3(0, 0, 1).applyQuaternion(new T.Quaternion(a[3], a[4], a[5], a[6])).y; let t = 1.9; while (at(t)[1] > .5 || at(t)[1] < .2 || t < 2.4) t += 1 / 60; const a = at(t), b = at(t + 1.5); assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > .5, 'he stops dead where he lands'); const turned = Array.from({ length: 13 }, (_, i) => face(at(t + i / 10))); return Math.max(...turned) - Math.min(...turned) > .9; });
  assert.equal(rolled.filter(Boolean).length, 2);
});

test('killed or told to kneel in mid stride, its head and tail go on from where that stride had them', async () => {
  for (const at of [100, 110, 120, 130, 140, 150]) for (const code of [ANIM.down + .75, DORNAK_POSE.kneel]) {
    const dies = code !== DORNAK_POSE.kneel, s = await dornakStage(at + 60, t => [0, Math.min(t, at) / 60, 0, t < at ? 0 : dies ? code : code + (t - at) / DEED.kneel], dies ? at : undefined); s.draw(at - 2);
    for (const n of ['head', 'jaw', 'tail4']) for (let t = at - 2; t < at + 2; t++) { s.draw(t); const a = s.joint(n); s.draw(t + 1); const d = s.joint(n).distanceTo(a); assert.ok(d < .12, `${n} jumps ${d.toFixed(2)} m from tick ${t - at} to the next, ${dies ? 'killed' : 'kneeling'} at ${at}`); }
  }
});

test('every forefoot is heard as it comes down, on that very spot, and nothing else is', async () => {
  const s = await dornakStage(420, t => [0, 1.1 * t / 60, 0]), heard: number[] = [], down: number[] = []; const at: (T.Vector3 | undefined)[] = [], went = [false, false]; s.draw(118); s.view.noises.length = 0; s.draw(119); s.view.noises.length = 0;
  for (let t = 120; t < 400; t++) { s.draw(t); for (const n of s.view.noises) { heard.push(t); const foot = s.steps(t).paw.slice(0, 2).map(p => Math.hypot(p.x - n.x, p.z - n.z)); assert.ok(Math.min(...foot) < .02, 'heard where no forefoot is'); } s.view.noises.length = 0;
    ['toesL', 'toesR'].forEach((n, i) => { const p = s.joint(n), goes = !!at[i] && p.distanceTo(at[i]!) > .004; if (went[i] && !goes) down.push(t); went[i] = goes; at[i] = p; }); }
  if (process.env.SHOW) console.log(heard, down); assert.ok(heard.length >= 5, `${heard.length} steps`); for (const t of heard) assert.ok(Math.min(...down.map(d => Math.abs(d - t))) <= 2, `heard at ${t}, down at ${down}`);
});

test('dying it goes over slowly at first and comes down fast, and the upper foreleg drops after the body', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90), up = new T.Vector3(), tilt = (t: number) => { s.draw(90 + t); return Math.acos(up.set(0, 1, 0).applyQuaternion(s.rig().turn[s.rig().id.spine2]).y); };
  const early = tilt(76) - tilt(60), late = tilt(FALLS) - tilt(FALLS - 16); if (process.env.SHOW) console.log('roll', early.toFixed(2), late.toFixed(2)); assert.ok(late > 4.5 * early, `it rolls ${early.toFixed(2)} and then ${late.toFixed(2)} rad in 16 ticks`);
  const high = (t: number) => { s.draw(90 + t); return Math.max(s.joint('toesL').y, s.joint('toesR').y); }, last = high(220), fell = (high(FALLS) - high(FALLS + 8)) / (high(FALLS) - last); if (process.env.SHOW) console.log('leg', high(FALLS).toFixed(2), high(FALLS + 8).toFixed(2), high(FALLS + 20).toFixed(2), last.toFixed(2)); assert.ok(fell < .25, `${(100 * fell).toFixed(0)}% of the way down with the body`);
});

test('the ram is a blow: over a metre in its last nine ticks, then stopped dead and thrown back half a metre', async () => {
  const s = await doing('ram'), hit = Math.round(120 + LANDS * DEED.ram), z = (t: number) => { s.draw(t); return s.joint('chest').z; }, on = z(hit) - z(hit - 9), back = z(hit + 3) - z(hit + 15);
  if (process.env.SHOW) console.log('blow', on.toFixed(2), 'thrown', back.toFixed(2)); assert.ok(on > 1, `it goes ${on.toFixed(2)} m`); assert.ok(back > .45, `it is thrown back ${back.toFixed(2)} m`);
});

test('the platform does not stand on its edge beside the body: half a second after it strikes the ground no board hangs in the air', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90); s.draw(90 + FALLS + 30); const top = Math.max(...BOARD.map(n => s.joint(n).y)); if (process.env.SHOW) console.log('top board', top.toFixed(2)); assert.ok(top < .9, `a board is still ${top.toFixed(2)} m up`);
});

test('the blow that kills it folds its forelegs: the chest falls hard while the rump still stands, and only then it rolls over', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90), h = (t: number) => { s.draw(90 + t); return [s.joint('chest').y, s.joint('pelvis').y]; }, at = Array.from({ length: 60 }, (_, t) => h(t)); let most = 0; for (let t = 4; t < 40; t++) most = Math.max(most, (at[t - 4][0] - at[t][0]) * 15);
  if (process.env.SHOW) console.log('chest', most.toFixed(2), 'm/s', at.filter((_, t) => t % 6 === 0).map(v => v.map(x => x.toFixed(2)).join('/')).join(' '));
  assert.ok(most > 3, `its chest falls at ${most.toFixed(1)} m/s`); const chest = at[0][0] - at[24][0], rump = at[0][1] - at[24][1]; assert.ok(chest > .6 && rump < .35 * chest, `after 24 ticks the chest is ${chest.toFixed(2)} m down, the rump ${rump.toFixed(2)}`);
});

test('thrown back by the wall it steps back with both forefeet, and its tail bends like a rope and not like a rod', async () => {
  const s = await doing('ram'), hit = 120 + LANDS * DEED.ram, z = (t: number) => { s.draw(Math.round(t)); return ['toesL', 'toesR'].map(n => s.joint(n).z); }, a = z(hit), b = z(hit + .25 * DEED.ram); assert.ok(a.every((v, i) => v - b[i] > .2), `its forefeet go back by ${a.map((v, i) => (v - b[i]).toFixed(2))} m`);
  const w = await dornakStage(420, t => [0, t / 60, 0]); let rope = 0; for (let t = 200; t < 400; t += 4) { w.draw(t); const [p, q, r, e] = ['tail1', 'tail2', 'tail3', 'tail4'].map(n => w.joint(n)), way = (m: T.Vector3, n: T.Vector3) => Math.atan2(n.x - m.x, m.z - n.z); rope = Math.max(rope, Math.abs(way(r, e) - way(p, q))); } if (process.env.SHOW) console.log('rope', rope.toFixed(2)); assert.ok(rope > .75, `it bends ${rope.toFixed(2)} rad from root to tip`);
});

test('struck dead, its chest stops on the ground and not in it: no foot of it is lifted off the grass, and the ground is heard', async () => {
  const s = await dornakStage(420, t => [0, Math.min(t, 90) / 60, 0, t >= 90 ? ANIM.down + .75 : 0], 90); let lift = 0; const heard: number[] = [];
  for (let t = 80; t < 135; t++) { s.view.noises.length = 0; lift = Math.max(lift, s.draw(t).position.y); if (t > 91 && s.view.noises.length) heard.push(t - 90); }
  assert.ok(lift < .03, `it hangs ${lift.toFixed(2)} m in the air`); assert.deepEqual(heard, [Math.ceil(CHEST * 60)]);
});

test('nothing of it jumps as it gets up again, at the end of a ram or when it is killed on its knees', async () => {
  const k = 120, up = k + DEED.kneel + 301, jump = async (from: number, to: number, code: (t: number) => number, down?: number) => {
    const s = await dornakStage(to + 60, t => [0, 1.5, 0, code(t)], down), seen = ['head', 'chest', 'pelvis', 'tail4']; let was: T.Vector3[] = [], way: T.Vector3[] = [], most = 0;
    for (let t = from; t < to; t++) { s.draw(t); const now = seen.map(n => s.joint(n)); if (was.length) { const by = now.map((q, i) => q.clone().sub(was[i])); if (way.length) by.forEach((v, i) => { most = Math.max(most, v.distanceTo(way[i])); }); way = by; } was = now; } return most;
  };
  const kneeling = (t: number) => t >= k ? DORNAK_POSE.kneel + Math.min(.99, (t - k) / DEED.kneel) : 0;
  const rise = await jump(up - 9, up + DEED.rise + 9, t => t < up ? kneeling(t) : t < up + DEED.rise ? DORNAK_POSE.rise + (t - up) / DEED.rise : 0), ram = await jump(k + DEED.ram - 30, k + DEED.ram + 9, t => t >= k && t < k + DEED.ram ? DORNAK_POSE.ram + (t - k) / DEED.ram : 0), killed = await jump(290, 310, t => t >= 300 ? ANIM.down + .75 : kneeling(t), 300);
  if (process.env.SHOW) console.log('jumps', rise.toFixed(3), ram.toFixed(3), killed.toFixed(3)); assert.ok(rise < .05 && ram < .05 && killed < .05, `it jumps ${rise.toFixed(2)}, ${ram.toFixed(2)}, ${killed.toFixed(2)} m between two ticks`);
});

test('at the ram the horns go in and not the nose: the brow stays down as it strikes and the rump rides up over the shoulders', async () => {
  const s = await doing('ram'), at = (t: number) => { s.draw(Math.round(t)); return { nose: s.joint('jaw').y - s.joint('head').y, neck: s.joint('head').y - s.joint('neck1').y, back: s.joint('chest').y - s.joint('pelvis').y }; };
  const hit = 120 + LANDS * DEED.ram, before = at(118); let nose = -9, neck = -9, back = 9; for (let t = hit; t < hit + 14; t++) { const q = at(t); nose = Math.max(nose, q.nose); neck = Math.max(neck, q.neck); back = Math.min(back, q.back); }
  if (process.env.SHOW) console.log('nose', nose.toFixed(2), 'neck', neck.toFixed(2), 'back', back.toFixed(2), 'before', JSON.stringify(before));
  assert.ok(nose < before.nose, `its nose goes up ${(nose - before.nose).toFixed(2)} m`); assert.ok(back < before.back - .2, `its shoulders are only ${(before.back - back).toFixed(2)} m lower than its rump was`);
});
