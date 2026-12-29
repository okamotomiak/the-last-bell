// How the zombie bear is drawn, on recordings of the real battle: claws that hold, a body outside the wall, a blow on time.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { D, RAPIER, Simulation, man, stones, yard } from './people.lab.ts';
import { beast, path, killed, stage } from './beasts.ts';
import { applyTest } from '../src/game/designerTest.ts';
import { frameAt, indexOf, newRecording, pose, POSE } from '../src/game/recording.ts';
import { AnimalMotion } from '../src/game/view/animalMotion.ts';
import { BEAR_HEAVES, BEAR_LANDS, deathSounds } from '../src/game/view/deaths.ts';
import { sole } from '../src/game/view/contact.ts';
import { Particles } from '../src/game/view/particles.ts';
import { ANIM, QP, STRIDE } from '../src/sim/tune.ts';

/** One bear after one person, with a wall of stones between them when there are courses, or with the person up on it. */
function battle(courses: number, who: 'mason' | 'guard' = 'mason', up = false, /** killed this many ticks into its climb */ shot = 0, luck = 0) {
  const bp = D('timber', stones(courses), up ? 'mortar' : undefined); bp.seed += luck; if (!up) man(bp, who, 0, -6); const s = new Simulation(RAPIER, bp, yard([], { duration: 200 })), r = newRecording(1, bp, s.s);
  const feed = () => applyTest(r, { data: s.drain() } as Parameters<typeof applyTest>[1], true);
  for (let i = 0; i < 95; i++) s.step(); if (up) { const n = s.nav, c = n.cell(-2.6, -2.4); s.units.enlist({ id: 'mason-9', kind: 'mason', x: n.x(c), y: n.height[c], z: n.z(c), yaw: 0 }); } s.units.recruit('zombear', up ? 2.4 : .4, up ? 3 : 5); let on = 0; for (let i = 1; i <= 780; i++) { s.step(); const u = shot ? s.units.list.find(o => o.type === 'zombear')! : undefined; if (u?.climb && ++on === shot) for (let k = 0; k < 9; k++) s.units.hurt(u, 1, 'x', 'Test', 'bolt', 'body', [0, 0, -1]); if (i % 60 === 0) feed(); } s.free(); return r;
}
async function drawn(r: ReturnType<typeof battle>) {
  const mesh = await beast('zombear'), motion = new AnimalMotion(), idx = indexOf(r), b = r.bodies.find(v => v?.type === 'zombear')!, a = new Float32Array(POSE);
  const draw = (tick: number, m = motion) => { pose(r, b.slot, tick, frameAt(r, tick), a); m.apply(mesh, 'zombear', b, a, sole(a, b.dims), tick, .32, r, idx, [], true); mesh.updateMatrix(); };
  const joint = (name: string) => new T.Vector3().setFromMatrixPosition(mesh.skeleton.bones.find(v => v.name === name)!.matrixWorld).applyMatrix4(mesh.matrix);
  return { mesh, motion, idx, b, a, draw, joint };
}
const PAWS = ['pawL', 'pawR', 'hockL', 'hockR'];

test('claws stay where they were planted while the body climbs past them, and the body stays outside the wall', async () => {
  const r = battle(5), v = await drawn(r), e = r.events.find(q => q.claws)!, c = e.claws!, up = c.legs.indexOf('up'), down = c.legs.indexOf('down'), top = c.via[up + 1][1], z = [c.via[down][2] + .4, c.via[up][2] - .4];
  // z runs from the far face to the near one. The climb hangs 0.4 m off each.
  const climbs = (v.motion as unknown as { climbs: { find(r: unknown, id: string, slot: number, tick: number): unknown; whole(w: unknown, tick: number): boolean; grip(): number } }).climbs, at = v.mesh.geometry.attributes.position, p = new T.Vector3();
  let was: T.Vector3[] = [], held = 0, slide = 0, deep = 0, ground = 0, grips = 0;
  for (let t = e.tick - 20; t < e.tick + 260; t++) {
    v.draw(t); const way = climbs.find(r, v.b.id, v.b.slot, t), on = way && climbs.whole(way, t) ? climbs.grip() : 0, now = PAWS.map(v.joint);
    PAWS.forEach((_, i) => { if (on & held & 1 << i) { grips++; slide = Math.max(slide, now[i].distanceTo(was[i])); } }); was = now; held = on;
    if (t % 3) continue;
    for (let i = 0; i < at.count; i += 5) { v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix); ground = Math.max(ground, -p.y); if (p.y < top && p.z > z[0] && p.z < z[1]) deep = Math.max(deep, Math.min(p.z - z[0], z[1] - p.z, top - p.y)); }
  }
  assert.ok(grips > 200, `held only ${grips} times`); assert.ok(slide < .12, `slid ${slide.toFixed(3)} m in one tick`); assert.ok(deep < .28, `${deep.toFixed(2)} m into the wall`); assert.ok(ground < .16, `${ground.toFixed(2)} m into the ground`);
});

test('any tick of the climb looks the same from cold as when it is watched', async () => {
  const r = battle(5), v = await drawn(r), start = r.events.find(q => q.claws)!.tick, seen = new Map<number, number[]>(), bones = () => PAWS.concat('head').flatMap(n => v.joint(n).toArray());
  for (let t = start - 40; t < start + 260; t++) { v.draw(t); if (t % 23 === 0) seen.set(t, bones()); }
  for (const [t, want] of [...seen].reverse()) { v.draw(t, new AnimalMotion()); bones().forEach((q, i) => assert.ok(Math.abs(q - want[i]) < 1e-3, `tick ${t}`)); }
});

test('the paw or the jaws are at their mark when the blow lands', async () => {
  const r = battle(0, 'guard'), v = await drawn(r), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit').slice(0, 4); assert.ok(hits.length > 1);
  for (const e of hits) {
    const foe = new Float32Array(POSE), far = (t: number) => { v.draw(t); pose(r, e.to, e.tick, frameAt(r, e.tick), foe); return Math.min(...['pawL', 'pawR', 'head'].map(n => { const q = v.joint(n); return Math.hypot(q.x - foe[0], q.z - foe[2]); })); };
    const at = far(e.tick), before = far(e.tick - 14); assert.ok(at < 1.05, `${at.toFixed(2)} m from its victim`); assert.ok(at < before + .02, `${before.toFixed(2)} before, ${at.toFixed(2)} at the blow`);
  }
});

test('its forelegs give way with the blow that kills it, it goes down without a stop, lies on the ground and never moves again', async () => {
  const at = 200, v = await killed('zombear', path('zombear', 700, t => [0, t * .04, 0, ANIM.move]), at), p = new T.Vector3(), pos = v.mesh.geometry.attributes.position;
  const low = (t: number) => { v.draw(t); let y = 9; for (let i = 0; i < pos.count; i += 3) y = Math.min(y, v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix).y); return y; };
  const chest = v.mesh.skeleton.bones.findIndex(b => b.name === 'chest'), y = (t: number) => { v.draw(t); return v.joint(chest).y; };
  assert.ok(y(at + 8) < y(at - 1) - .22, `its chest has only sunk ${(y(at - 1) - y(at + 8)).toFixed(2)} m after 8 ticks`);
  // It is never held in one pose: head, chest or hips move at every moment until it is down.
  const sees = ['head', 'chest', 'pelvis'], spots = (t: number) => { v.draw(t); return sees.map(n => v.joint(v.mesh.skeleton.bones.findIndex(b => b.name === n))); }; for (let t = at; t < at + 56; t += 8) { const a = spots(t), b = spots(t + 8), far = Math.max(...a.map((q, i) => q.distanceTo(b[i]))); assert.ok(far > .1, `it stands frozen ${t - at} ticks after its death, ${far.toFixed(2)} m in 8 ticks`); } assert.ok(y(at + 110) < .7, `still up at ${y(at + 110).toFixed(2)}`); const l = low(at + 200); assert.ok(l > -.12 && l < .02, `lowest point at ${l.toFixed(2)}`);
  const rest = PAWS.map(n => v.mesh.skeleton.bones.findIndex(b => b.name === n)), still = (t: number) => { v.draw(t); return rest.map(i => v.joint(i)); }, a = still(at + 220), b = still(at + 400); a.forEach((q, i) => assert.ok(q.distanceTo(b[i]) < .02));
});

test('mauling somebody it rears up and strikes them, and between blows its head is not inside them', async () => {
  const r = battle(0, 'guard'), v = await drawn(r), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit').slice(0, 3), at = v.mesh.geometry.attributes.position, p = new T.Vector3(), foe = new Float32Array(POSE); assert.ok(hits.length > 1);
  const near = (e: typeof hits[number], t: number) => { v.draw(t); pose(r, e.to, t, frameAt(r, t), foe); let d = 9; for (let i = 0; i < at.count; i += 5) { v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix); if (Math.abs(p.y - foe[1]) < .65) d = Math.min(d, Math.hypot(p.x - foe[0], p.z - foe[2])); } return d; };
  for (const e of hits) {
    for (const dt of [-14, 8, 16]) { const d = near(e, e.tick + dt); assert.ok(d > .4, `${d.toFixed(2)} m from the middle of its victim ${dt} ticks from the blow`); }
    const d = near(e, e.tick); assert.ok(d < .5, `${d.toFixed(2)} m short at the blow`); for (const n of ['padL', 'padR']) assert.ok(v.joint(n).y < .12, `${n} ${v.joint(n).y.toFixed(2)} m up at the blow`);
    v.draw(e.tick - 8); const up = v.joint('head').y; v.draw(e.tick + 8); assert.ok(up - v.joint('head').y > .3, 'no weight behind it');
  }
});

test('it comes down on its forepaws and the hindquarters drop after them, and nowhere does it snap round', async () => {
  const r = battle(5), v = await drawn(r), start = r.events.find(q => q.claws)!.tick; let was = NaN, most = 0, stand = 0;
  for (let t = start - 30; t < start + 300; t++) {
    v.draw(t); const hip = v.joint('pelvis'), head = v.joint('head').sub(hip), pitch = Math.atan2(head.y, Math.hypot(head.x, head.z)) * 57.3; if (t > start - 30) most = Math.max(most, Math.abs(pitch - was)); was = pitch;
    if (t > start + 150 && Math.max(v.joint('toesL').y, v.joint('toesR').y) < .12 && Math.min(v.joint('padL').y, v.joint('padR').y) > .4) stand++;
  }
  assert.ok(most < 9.5, `${most.toFixed(1)} degrees in one tick`); assert.ok(stand >= 6, `on its forepaws alone for ${stand} ticks`);
});

test('up on a wall its paws come down on the stone', async () => {
  const r = battle(5, 'mason', true), v = await drawn(r), was = new Map<string, T.Vector3>(); let n = 0, out = 0;
  for (let t = 200; t < 700; t++) {
    pose(r, v.b.slot, t, frameAt(r, t), v.a); if (Math.abs(v.a[1] - 3.25) > .1 || Math.floor(v.a[8]) === ANIM.climb) { was.clear(); continue; }
    v.draw(t); for (const k of ['toesL', 'toesR', 'padL', 'padR']) { const q = v.joint(k), p = was.get(k); if (p && q.y > 2.5 && p.distanceTo(q) < .012) { n++; out = Math.max(out, Math.abs(q.z + 2.4) - .26); } was.set(k, q); }
  }
  assert.ok(n > 4, 'never up there'); assert.ok(out < .23, `a paw stands ${out.toFixed(2)} m outside the wall`);
});

test('killed on a wall it comes away from it with slack legs, and lies outside the stone with its head away', async () => {
  for (const shot of [70, 170]) {
    const r = battle(5, 'mason', false, shot), v = await drawn(r), down = v.idx.down.get(v.b.id)!, z = [-2.4 - .26, -2.4 + .26], at = v.mesh.geometry.attributes.position, p = new T.Vector3(); assert.ok(down, 'it lives'); let deep = 0, under = 0, bent = 0; const legs = () => { const m = v.mesh.matrix.clone().invert(); return PAWS.map(n => v.joint(n).applyMatrix4(m)); };
    v.draw(down); const first = legs(), start = v.joint('chest').y;
    for (let t = down; t < down + 150; t += 3) {
      v.draw(t); if (t < down + 30) legs().forEach((q, i) => { bent = Math.max(bent, q.distanceTo(first[i])); });
      for (let i = 0; i < at.count; i += 5) { v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix); under = Math.max(under, -p.y); if (p.y < 2.5 && p.z > z[0] && p.z < z[1]) deep = Math.max(deep, Math.min(p.z - z[0], z[1] - p.z)); }
    }
    assert.ok(start > 1.1, `it was only ${start.toFixed(2)} m up`); assert.ok(deep < .12, `${deep.toFixed(2)} m into the wall`); assert.ok(under < .16, `${under.toFixed(2)} m into the ground`); assert.ok(bent > .3, `its legs moved ${bent.toFixed(2)} m`);
    const out = (n: string) => Math.abs(v.joint(n).z + 2.4); v.draw(down + 150); assert.ok(out('head') > out('pelvis') + .8, 'its head lies at the wall'); assert.ok(v.joint('chest').y < .8, 'it does not lie');
  }
});

test('bears that climb side by side do not climb in step, and each hauls and hangs', async () => {
  const r = battle(5), b = r.bodies.find(v => v?.type === 'zombear')!, start = r.events.find(q => q.claws)!.tick, high: number[][] = [];
  for (const id of ['zombear-1', 'zombear-2', 'zombear-3']) {
    const v = await drawn({ ...r, bodies: r.bodies.map(q => q === b ? { ...b, id } : q), events: r.events.map(e => e.id === b.id ? { ...e, id } : e) }), list: number[] = [];
    for (let t = start + 16; t < start + 100; t++) { v.draw(t); list.push(v.joint('chest').y, v.joint('pawL').y - v.joint('pawR').y); } high.push(list);
  }
  const chests = high.map(l => l.filter((_, n) => n % 2 === 0)), mean = chests[0].reduce((m, y, n) => m + Math.abs(y - chests[1][n]), 0) / chests[0].length; if (process.env.SHOW) console.log("mean", mean); assert.ok(mean > .23, `two neighbours are ${mean.toFixed(2)} m apart on the way up`);
  for (const [i, k] of [[0, 1], [0, 2], [1, 2]]) { const apart = high[i].reduce((m, y, n) => Math.max(m, Math.abs(y - high[k][n])), 0); assert.ok(apart > .12, `${i} and ${k} never more than ${apart.toFixed(2)} m apart`); }
  const chest = high[0].filter((_, n) => n % 2 === 0), pace = chest.slice(6, 60).map((y, n) => (y - chest[n]) * 10); assert.ok(Math.max(...pace) > 5 * Math.max(.05, Math.min(...pace)), `it slides up evenly: ${Math.min(...pace).toFixed(2)} to ${Math.max(...pace).toFixed(2)} m/s`);
});

test('it rears well up before a blow and comes down on its forepaws, not on its belly', async () => {
  const r = battle(0, 'guard'), v = await drawn(r), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit').slice(0, 3); let up = 9, belly = 9;
  for (const e of hits) { let high = 0; for (let t = e.tick - 26; t < e.tick - 6; t++) { v.draw(t); high = Math.max(high, v.joint('chest').y); } up = Math.min(up, high); for (let t = e.tick + 6; t < e.tick + 14; t++) { v.draw(t); belly = Math.min(belly, v.joint('chest').y); } }
  if (process.env.SHOW) console.log('up', up.toFixed(2), 'after', belly.toFixed(2));
  assert.ok(up > 1.45, `its chest is only ${up.toFixed(2)} m up`); assert.ok(belly > .85, `its chest drops to ${belly.toFixed(2)} m`);
});

test('dying, its forehand drops first, its hips follow, then its trunk goes over, and its head strikes the ground after the body', async () => {
  const at = 200, v = await killed('zombear', path('zombear', 700, t => [0, t * .04, 0, ANIM.move]), at), i = (n: string) => v.mesh.skeleton.bones.findIndex(b => b.name === n), y = (n: string, t: number) => { v.draw(t); return v.joint(i(n)).y; };
  const lands = (n: string) => { const end = y(n, at + 220); let t = at + 160; while (y(n, t) < end + .15) t--; return t - at; }; if (process.env.SHOW) console.log('chest', lands('chest'), 'pelvis', lands('pelvis'), 'head', lands('head'));
  // its chest is low by then: the thud is its flank, as it lies over on it
  let over = 0; do v.draw(at + ++over); while (Math.acos(v.mesh.matrix.elements[5]) < 1.2);
  assert.ok(Math.abs(over - BEAR_LANDS) < 6, `its thud is not heard as it lands, ${over} ticks on`); assert.ok(lands('head') > over + 16, 'its head is down with its chest');
  const sunk = (n: string, t: number) => y(n, at - 1) - y(n, at + t); assert.ok(sunk('chest', 8) > sunk('pelvis', 8) + .15, `8 ticks on its rump has sunk ${sunk('pelvis', 8).toFixed(2)} m and its chest ${sunk('chest', 8).toFixed(2)}`); assert.ok(sunk('pelvis', 26) > .25, `26 ticks on its rump has only sunk ${sunk('pelvis', 26).toFixed(2)} m`);
});

test('the run to one wall never cuts short the climb of the last, and no knee snaps as it brakes', async () => {
  const r = battle(5), v = await drawn(r), e = r.events.find(q => q.claws)!; let on = e.tick + 5; const f = new Float32Array(POSE), climbs = (t: number) => { pose(r, v.b.slot, t, frameAt(r, t), f); return Math.floor(f[8] + .001) === ANIM.climb; }; while (climbs(on)) on++;
  const w = await drawn({ ...r, events: [...r.events, { ...e, tick: on + 20 }] }); for (let t = on - 12; t < on + 3; t++) { v.draw(t); w.draw(t); for (const n of PAWS) assert.ok(v.joint(n).distanceTo(w.joint(n)) < .001, `${n} jumps at ${t - on}`); }
  let fast = 0, was: T.Vector3 | undefined; for (let t = e.tick - 30; t < e.tick; t++) { v.draw(t); const q = v.joint('shinL'); if (was) fast = Math.max(fast, q.distanceTo(was)); was = q; } assert.ok(fast < .36, `its knee moves ${fast.toFixed(2)} m in a tick`);
});

test('it drops off the far side: forepaws first, chest down between them, hind paws after, and the ground is heard and sends up earth at both', async () => {
  for (const n of [4, 5, 6]) {
    const r = battle(n), v = await drawn(r), e = r.events.find(q => q.claws)!, c = e.claws!, down = c.legs.indexOf('down'), top = c.via[down][1], face = c.via[down][2] + .4, on = (t: number, ...of: string[]) => { v.draw(t); return of.every(q => v.joint(q).y < .2 && v.joint(q).z < face); }, heard: number[] = [];
    let fore = 0, hind = 0, free = 0, low = 9; const from = e.tick + 90;
    for (let t = from; t < e.tick + 330 && (!hind || t < hind + 6); t++) {
      if (!fore && on(t, 'toesL', 'toesR')) fore = t; if (fore && !hind && on(t, 'padL', 'padR')) hind = t;
      if (['toesL', 'toesR', 'padL', 'padR'].every(q => { v.draw(t); const p = v.joint(q); return p.y > .25 && (p.y > top + .15 || p.z < face - .2); })) free++;
      for (const q of v.motion.noises) if (q.type === 'zombear' && q.speed > 2.5 && v.joint('chest').z < face - .5) heard.push(t); v.motion.noises.length = 0;
    }
    assert.ok(fore && hind - fore >= 5 && hind - fore < 24, `forepaws at ${fore - e.tick}, hind paws at ${hind - e.tick}`); assert.ok(free >= 10, `in the air for ${free} ticks`);
    v.draw(fore); const high = v.joint('chest').y; for (let t = fore; t < hind + 10; t++) { v.draw(t); low = Math.min(low, v.joint('chest').y); } assert.ok(high - low > .2, `its chest gives by ${(high - low).toFixed(2)} m`);
    assert.ok(heard.some(t => Math.abs(t - fore) <= 4) && heard.some(t => Math.abs(t - hind) <= 4), `heard at ${heard.map(t => t - e.tick)}, struck at ${fore - e.tick} and ${hind - e.tick}`);
    const struck: number[] = []; (v.motion as any).climbs.thumps(r, v.b, hind + 6, (_x: number, _y: number, _z: number, at: number) => struck.push(at)); assert.ok(struck.length === 2 && Math.abs(struck[0] - fore) <= 4 && Math.abs(struck[1] - hind) <= 4, `earth goes up at ${struck.map(t => t - e.tick)}`);
  }
});
test('going up it keeps its snout off the stone, and two paws always have hold', async () => {
  const r = battle(5), v = await drawn(r), e = r.events.find(q => q.claws)!, c = e.claws!, up = c.legs.indexOf('up'), face = c.via[up][2] - .4, top = c.via[up + 1][1], nose = new T.Vector3(), climbs = (v.motion as any).climbs; let deep = 0;
  for (let t = e.tick + 18; t < e.tick + 90; t++) { v.draw(t); v.mesh.getVertexPosition(v.mesh.userData.muzzle, nose).applyMatrix4(v.mesh.matrix); if (nose.y < top) deep = Math.max(deep, face - nose.z); const g = climbs.grip(); assert.ok(PAWS.filter((_, i) => g & 1 << i).length >= 2, `at ${t - e.tick} it holds with ${g.toString(2)}`); }
  assert.ok(deep < .08, `its snout is ${deep.toFixed(2)} m in the stone`);
});
test('it hauls itself up all the way, not at the last moment, and of two bears the next one leads with the other paw', async () => {
  const r = battle(5), b = r.bodies.find(q => q?.type === 'zombear')!, start = r.events.find(q => q.claws)!.tick, as = (id: string) => drawn({ ...r, bodies: r.bodies.map(q => q === b ? { ...b, id } : q), events: r.events.map(e => e.id === b.id ? { ...e, id } : e) });
  const one = await as('zombear-1'), two = await as('zombear-2'), y = (v: typeof one, t: number, n = 'chest') => { v.draw(start + t); return v.joint(n).y; };
  assert.ok(y(one, 60) > y(one, 16) + .3, `up ${(y(one, 60) - y(one, 16)).toFixed(2)} m in three quarters of a second`);
  let other = 0; for (let t = 4; t < 30; t++) if ((y(one, t, 'pawL') - one.joint('pawR').y) * (y(two, t, 'pawL') - two.joint('pawR').y) < -.02) other++; assert.ok(other > 12, `with the other paw for ${other} ticks`);
});

test('the killing blow drives its head down, it is down in three quarters of a second and leaves the ground once more, and its last groan is over soon after', async () => {
  const at = 200, still = path('zombear', 700, () => [0, 0, 0, ANIM.move]), v = await killed('zombear', still, at), z = (n: string, t: number) => { v.draw(t); return v.joint(v.mesh.skeleton.bones.findIndex(b => b.name === n)); };
  const before = z('head', at - 1), jolt = z('head', at + 5); assert.ok(jolt.distanceTo(before) > .22 && jolt.y < before.y - .2, `its head moves ${jolt.distanceTo(before).toFixed(2)} m`);
  assert.ok(z('chest', at + 44).y < .66, `its chest is still ${z('chest', at + 44).y.toFixed(2)} m up`);
  let low = 9, hop = 0; for (let t = at + 34; t < at + 60; t++) { const y = z('pelvis', t).y; hop = Math.max(hop, y - low); low = Math.min(low, y); } assert.ok(hop > .015, 'it does not bounce');
});

test('its chest heaves once more when it is down, and that is where its last groan is heard', async () => {
  const r = battle(0, 'guard'), b = r.bodies.find(q => q?.type === 'zombear')!, down = Math.max(...r.events.map(e => e.tick)) - 200, dead = { ...r, bodies: r.bodies.map(q => q === b ? { ...b, died: 1e9 } : q), events: [...r.events, { ...r.events[0], id: b.id, type: 'down', tick: down, inferred: 'Test' }].sort((p, q) => p.tick - q.tick) } as typeof r;
  const cues = deathSounds(dead, down - 1, down + 160).filter(c => c.e.id === b.id), groan = [...Array(160).keys()].find(t => deathSounds(dead, down + t, down + t + 1).some(c => c.name === 'groan' && c.e.id === b.id)); assert.equal(cues.filter(c => c.name === 'groan').length, 1);
  const v = await killed('zombear', path('zombear', 700, () => [0, 0, 0, ANIM.move]), 200), at = v.mesh.geometry.attributes.position, p = new T.Vector3();
  const girth = (t: number) => { v.draw(t); let lo = Infinity, hi = -Infinity; const c = v.joint(v.mesh.skeleton.bones.findIndex(b => b.name === 'chest')); for (let i = 0; i < at.count; i += 7) { v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix); if (Math.hypot(p.x - c.x, p.z - c.z) < .3) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); } } return hi - lo; };
  let best = 0, when = 0; for (let t = 262; t < 300; t += 2) { const g = girth(t); if (g > best) { best = g; when = t - 200; } } assert.ok(best > girth(330) + .015, 'its chest does not heave'); assert.ok(Math.abs(when - groan! - 8) < 6, `it heaves at ${when} and groans at ${groan}`);
});

test('a blow with the jaws comes with one paw over the top, and the back works in the run', async () => {
  const r = battle(0, 'guard'), v = await drawn(r), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit'); let apart = 9;
  for (const e of hits.slice(0, 5).filter((_, i) => i !== 2 /* a shove with both */)) { let most = 0; for (let t = e.tick - 16; t < e.tick - 3; t++) { v.draw(t); most = Math.max(most, Math.abs(v.joint('pawL').y - v.joint('pawR').y)); } apart = Math.min(apart, most); } assert.ok(apart > .45, `its paws are never more than ${apart.toFixed(2)} m apart in height`);

  const run = await killed('zombear', path('zombear', 700, t => [0, t * 5 / 60, 0, ANIM.move]), 690), at = (n: string) => run.joint(run.mesh.skeleton.bones.findIndex(b => b.name === n)); let near = 9, far = 0; for (let t = 300; t < 420; t++) { run.draw(t); const d = at('chest').distanceTo(at('thighL').lerp(at('thighR'), .5)); near = Math.min(near, d); far = Math.max(far, d); }
  assert.ok(far - near > .06, `its back works by ${((far - near) * 100).toFixed(1)} cm`);
});

test('it swims with its head and back out and its paws under, without a jump, and the same from cold', async () => {
  const bp = D('timber', []); man(bp, 'mason', 0, -6); const s = new Simulation(RAPIER, bp, yard([], { duration: 200, moats: [{ x0: -10, x1: 10, z0: 0, z1: 5 }] })), r = newRecording(1, bp, s.s);
  try { for (let i = 0; i < 95; i++) s.step(); s.units.recruit('zombear', .4, 8); for (let i = 1; i <= 600; i++) { s.step(); if (i % 90 === 0) applyTest(r, { data: s.drain() } as Parameters<typeof applyTest>[1], true); } } finally { s.free(); }
  const v = await drawn(r), [into, out] = [/swimming across/, /out of the water$/].map(q => r.events.find(e => q.test(e.observed))!.tick), seen = new Map<number, number[]>(), bones = () => PAWS.concat('head').map(n => v.joint(n));
  let was: T.Vector3[] = [], jump = 0;
  for (let t = into - 40; t < out + 90; t++) {
    v.draw(t); const now = bones(); if (was.length) now.forEach((p, i) => { jump = Math.max(jump, p.distanceTo(was[i])); }); was = now; if (t % 29 === 0) seen.set(t, now.flatMap(p => p.toArray()));
    if (t > into + 40 && t < out - 5) { assert.ok(now[4].y > -.35, `head at ${now[4].y.toFixed(2)}, tick ${t}`); for (const p of now.slice(0, 4)) assert.ok(p.y < -.35 && p.y > -1.75, `paw at ${p.y.toFixed(2)}, tick ${t}`); }
  }
  assert.ok(jump < .35, `${jump.toFixed(2)} m in one tick`);
  const fx = Object.assign(Object.create(Particles.prototype), { reduced: false, ripples: new Float32Array(16), rippleCount: 0 }), ripples = (t: number): number[] => { fx.rippleCount = 0; fx.wakes(r, t); return [...fx.ripples.slice(0, 4 * fx.rippleCount)]; }, wake = ripples(into + 90); // no stroke has splashed for 1.3 s
  assert.ok(wake.length >= 8, 'the water is smooth between its strokes'); ripples(into + 10); assert.deepEqual(ripples(into + 90), wake); assert.equal(ripples(out + 90).length, 0, 'none on land');
  for (const [t, want] of [...seen].reverse()) { v.draw(t, new AnimalMotion()); bones().flatMap(p => p.toArray()).forEach((q, i) => assert.ok(Math.abs(q - want[i]) < 1e-3, `tick ${t}`)); }
});

test('it turns by stepping, keeps its chin off the ground after a blow, and dying falls away from who stands beside it', async () => {
  const spin = await killed('zombear', path('zombear', 200, t => [0, 0, t < 60 ? 0 : 2.4, ANIM.move]), 199), yaw = (t: number) => spin.steps(t).yaw; let most = 0; for (let t = 61; t < 150; t++) most = Math.max(most, Math.abs(yaw(t) - yaw(t - 1)) * 57.3);
  assert.ok(most < 4, `it turns ${most.toFixed(1)} degrees in one tick`); assert.ok(Math.abs(yaw(150) - 2.4) < .15, 'it never comes round');
  const r = battle(0, 'guard'), v = await drawn(r); let chin = 9; for (const e of v.idx.exchanges.filter(q => q.from === v.b.slot && q.result === 'hit').slice(0, 3)) for (let t = e.tick; t < e.tick + 22; t++) { v.draw(t); chin = Math.min(chin, v.joint('head').y); }
  if (process.env.SHOW) console.log('turn', most.toFixed(1), 'chin', chin.toFixed(2)); assert.ok(chin > .72, `its head goes down to ${chin.toFixed(2)} m`);
  const still = path('zombear', 400, () => [0, 0, 0, ANIM.move]), low = async (x: number) => {
    const beside = { ...still.bodies[0]!, slot: 1, id: 'guard-1', type: 'guard', animal: undefined, dims: [.3, .55, .3] } as typeof still.bodies[0], two = { ...still, bodies: [still.bodies[0], beside], frames: still.frames.map(f => { const xf = new Int16Array(f.xf.length * 2); xf.set(f.xf); xf.set(f.xf, f.xf.length); xf[f.xf.length] = Math.round(x * QP); return { ...f, n: 2, xf }; }) };
    const k = await killed('zombear', two, 200); k.draw(400); return k.joint(k.mesh.skeleton.bones.findIndex(b => b.name === 'chest')).x; };
  const left = await low(1), right = await low(-1); assert.ok(left * right < 0 && left < 0, `beside it on the left it lies at ${left.toFixed(2)}, on the right at ${right.toFixed(2)}`);
});

test('two that run and climb side by side are apart in place and stride, look at the edge they grip, and leave it one after the other', async () => {
  const run = path('zombear', 300, t => [0, t * 4.8 / 60, 0, ANIM.move]), as = (id: string) => ({ ...run, bodies: [{ ...run.bodies[0]!, id }] }), m = new AnimalMotion(), rig = m.rig('zombear', await beast('zombear'));
  const at = (id: string, t: number) => { const r = as(id), q = new AnimalMotion().track('zombear', rig, 0, .4, r).at(r.frames, 0, frameAt(r, t), t); return { back: q.back, phase: q.phase }; };
  const one = at('zombear-1', 200), two = at('zombear-2', 200), off = Math.abs(one.phase - two.phase); assert.ok(Math.abs(one.back - two.back) > .5, 'they run nose by nose'); assert.ok(off > .25 && off < .75, `${off.toFixed(2)} of a stride apart`);
  const r = battle(5), b = r.bodies.find(q => q?.type === 'zombear')!, start = r.events.find(q => q.claws)!.tick, off0: number[] = []; let sky = -90;
  for (const id of ['zombear-1', 'zombear-2']) {
    const v = await drawn({ ...r, bodies: r.bodies.map(q => q === b ? { ...b, id } : q), events: r.events.map(e => e.id === b.id ? { ...e, id } : e) }), nose = new T.Vector3(); let top = 0;
    for (let t = start + 60; t < start + 240; t++) { v.draw(t); if (v.joint('padL').y > 1.9 && v.joint('padR').y > 1.9) top = t; if (t < start + 100) { v.mesh.getVertexPosition(v.mesh.userData.muzzle, nose).applyMatrix4(v.mesh.matrix); const h = v.joint('head'); sky = Math.max(sky, Math.atan2(nose.y - h.y, Math.hypot(nose.x - h.x, nose.z - h.z)) * 57.3); } } off0.push(top);
  }
  if (process.env.SHOW) console.log('sky', sky.toFixed(0), 'off', off0.map(t => t - start)); assert.ok(sky < 30, `its nose points ${sky.toFixed(0)} degrees up`); assert.ok(Math.abs(off0[0] - off0[1]) >= 12, `they leave ${Math.abs(off0[0] - off0[1])} ticks apart`);
});

/** The furthest its chest goes in one tick, less what its body in the battle does. */
function leapt(v: Awaited<ReturnType<typeof drawn>>, from: number, to: number) {
  let far = 0, at = 0, was: T.Vector3 | undefined, x = 0, y = 0, z = 0;
  for (let t = from; t < to; t++) { v.draw(t); const c = v.joint('chest'), d = was ? c.distanceTo(was) - Math.hypot(v.a[0] - x, v.a[1] - y, v.a[2] - z) : 0; if (d > far) { far = d; at = t; } was = c; [x, y, z] = v.a; }
  return { far, at };
}
test('it pushes itself up the wall off its hind paws: one of them is always on the stone, and both come over the edge', async () => {
  for (const n of [5, 6]) {
    const r = battle(n), v = await drawn(r), e = r.events.find(q => q.claws)!, c = e.claws!, up = c.legs.indexOf('up'), face = c.via[up][2] - .4, top = c.via[up + 1][1];
    let off = 0, at = 0, over = 0;
    for (let t = e.tick + 24; t < e.tick + 180; t++) {
      v.draw(t); const [l, q] = ['padL', 'padR'].map(v.joint), gap = (p: T.Vector3) => Math.max(p.z - face, 0);
      if (v.joint('head').z < face - 1.3) { over = Math.min(l.y, q.y) - top; break; }
      const near = Math.min(gap(l), gap(q)); if (near > off) { off = near; at = t - e.tick; }
    }
    assert.ok(off < .22, `${n} courses: both hind paws hang ${off.toFixed(2)} m clear of the stone at tick ${at}`);
    assert.ok(over > -.05, `${n} courses: a hind paw still hangs ${(-over).toFixed(2)} m below the edge as it gathers itself on the top`);
  }
});

test('once both hind paws stand on the top of the wall neither of them hops for a single tick', async () => {
  const r = battle(6), v = await drawn(r), e = r.events.find(q => q.claws)!, top = e.claws!.via[e.claws!.legs.indexOf('up') + 1][1], y = (t: number) => { v.draw(t); return ['padL', 'padR'].map(n => v.joint(n).y); };
  let t = e.tick + 60; while (Math.min(...y(t)) < top + .04) t++; let was = y(t += 2), hop = 0, at = 0; for (const end = t + 25; t < end; t++) { const now = y(t); now.forEach((q, i) => { if (q - was[i] > hop) { hop = q - was[i]; at = t; } }); was = now; }
  assert.ok(hop < .05, `a paw jumps ${hop.toFixed(2)} m up at tick ${at}`);
});

test('whichever of two it is, it comes down off the wall without a jump from one tick to the next', async () => {
  for (const n of [3, 6]) for (const id of ['zombear-1', 'zombear-2']) {
    const r = battle(n), b = r.bodies.find(q => q?.type === 'zombear')!, e = r.events.find(q => q.claws)!; for (const q of r.events) if (q.id === b.id) q.id = id; b.id = id;
    const v = await drawn(r), { far, at } = leapt(v, e.tick + 30, e.tick + 300); assert.ok(far < .25, `over ${n} courses ${id} jumps ${far.toFixed(2)} m at tick ${at - e.tick} of its climb`);
  }
});

test('it goes from one blow into the next without a jump', async () => {
  const v = await drawn(battle(0, 'guard')), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit'); assert.ok(hits.length > 1);
  const { far, at } = leapt(v, hits[0].tick + 12, hits[hits.length - 1].tick - 4); assert.ok(far < .2, `${far.toFixed(2)} m at tick ${at}, blows at ${hits.map(e => e.tick)}`);
});

test('climbing it sags between two heaves, its claws are heard once for a new hold, and a paw that keeps its hold is not lifted', async () => {
  const r = battle(5), v = await drawn(r), e = r.events.find(q => q.claws)!; let heard = 0, high = -9, sag = 0, top = e.claws!.via[2][1];
  const climbs = (v.motion as unknown as { climbs: { find(r: unknown, id: string, slot: number, tick: number): unknown; grip(): number; whole(w: unknown, t: number): boolean } }).climbs; let back = 0;
  for (let t = e.tick - 10; t < e.tick + 260; t++) {
    v.draw(t); heard += v.motion.noises.filter(n => 'type' in n && n.type === 'claws').length; v.motion.noises.length = 0; const w = climbs.find(r, v.b.id, v.b.slot, t); if (!w || !climbs.whole(w, t)) continue;
    const y = v.joint('chest').y; if (y < top + .2) { high = Math.max(high, y); sag = Math.max(sag, high - y); }
    // lifted off and put back where it was
    const now = ['toesL', 'toesR'].map(v.joint); now.forEach((p, i) => { const l = trail[i], k = l.findIndex(q => q.distanceTo(p) < .03); if (k >= 0 && l.length - k > 8) for (const q of l.slice(k)) back = Math.max(back, q.distanceTo(p)); l.push(p); if (l.length > 45) l.shift(); });
  }
  assert.ok(heard >= 3 && heard <= 12, `${heard} scrapes for one climb`); assert.ok(sag > .03, `it never sinks back: ${sag.toFixed(3)}`); assert.ok(back < .1, `a forepaw waves ${back.toFixed(2)} m off its hold and back`);
});
const trail: T.Vector3[][] = [[], []];

test('the blow of a paw is a hook: the chest turns well into it, and the hind paws do not skate under it', async () => {
  const v = await drawn(battle(0, 'guard')), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit'); let most = 0;
  for (const h of hits) {
    const yaw = (t: number) => { v.draw(t); const d = v.joint('upperL').sub(v.joint('upperR')); return Math.atan2(d.z, d.x); }; let lo = Infinity, hi = -Infinity, base = yaw(h.tick - 12), was: T.Vector3[] = [], skid = 0;
    for (let t = h.tick - 12; t < h.tick + 6; t++) {
      const y = Math.atan2(Math.sin(yaw(t) - base), Math.cos(yaw(t) - base)); lo = Math.min(lo, y); hi = Math.max(hi, y);
      const now = ['padL', 'padR'].map(v.joint); if (was.length) skid += now.reduce((m, p, i) => m + (p.y < .1 && was[i].y < .1 ? Math.hypot(p.x - was[i].x, p.z - was[i].z) : 0), 0); was = now;
    }
    most = Math.max(most, hi - lo); assert.ok(skid < .2, `the hind paws skate ${skid.toFixed(2)} m under the blow at ${h.tick}`);
  }
  assert.ok(most > 1.4, `the chest turns only ${most.toFixed(2)}`);
});

test('at a wall it brakes on its forepaws and does not sit down, and does not pound once it pulls up', async () => {
  const r = battle(5), v = await drawn(r), e = r.events.find(q => q.claws)!; let low = Infinity, loud = 0;
  for (let t = e.tick - 60; t < e.tick - 2; t++) { v.motion.noises.length = 0; v.draw(t); if (t > e.tick - 18) { for (const n of v.motion.noises) if ('type' in n && n.type === 'zombear' && n.speed > 2.5) loud++; } else if (t > e.tick - 27) low = Math.min(low, v.joint('pelvis').y - v.joint('chest').y); }
  assert.equal(loud, 0, 'it pounds as it pulls up'); assert.ok(low > -.12, `its rump sits ${(-low).toFixed(2)} m below its chest`);
});

test('rolling over dead its rump stays on the ground, and its chest fills quickly and sinks slowly with the last groan', async () => {
  const at = 200, v = await killed('zombear', path('zombear', 700, t => [0, t * .04, 0, ANIM.move]), at), { position, skinIndex, skinWeight } = v.mesh.geometry.attributes, p = new T.Vector3(), of = (re: RegExp) => [...Array(position.count).keys()].filter(i => { let k = 0; for (let q = 1; q < 4; q++) if (skinWeight.getComponent(i, q) > skinWeight.getComponent(i, k)) k = q; return re.test(v.mesh.skeleton.bones[skinIndex.getComponent(i, k)].name); });
  const rump = of(/pelvis|thigh/), ribs = of(/^chest$/), reach = (all: number[], t: number) => { v.draw(t); let lo = 9, hi = -9; for (const i of all) { const y = v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix).y; lo = Math.min(lo, y); hi = Math.max(hi, y); } return [lo, hi]; };
  let gap = 0; for (let t = at + 20; t < at + 90; t += 2) gap = Math.max(gap, reach(rump, t)[0]);
  const still = reach(ribs, at + 220)[1], rises = (t: number) => reach(ribs, at + BEAR_LANDS + BEAR_HEAVES + t)[1] - still; if (process.env.SHOW) console.log('gap', gap.toFixed(2), 'heave', [-20, -12, -6, 0, 12, 20, 30, 45, 60].map(t => rises(t).toFixed(3)).join(' '));
  assert.ok(gap < .12, `there is ${gap.toFixed(2)} m of air under its rump`); assert.ok(rises(0) > .05 && rises(20) > .02, `its ribs rise ${rises(0).toFixed(3)} m`);
});

test('earth goes up from under its paws as it brakes in front of a wall, and not before', async () => {
  const r = battle(5), e = r.events.find(q => q.claws)!; let n = 0;
  const fx = Object.assign(Object.create(Particles.prototype), { reduced: false, buf: new Float32Array(POSE), chips() {}, dust(p: number[], s: number) { assert.ok(s >= 0 && Math.hypot(p[0] - e.pos[0], p[2] - e.pos[2]) < 1.5); n++; } }), dust = (t: number) => { n = 0; fx.brakes(r, t); return n; };
  assert.equal(dust(e.tick - 30), 0); assert.ok(dust(e.tick - 6) >= 2, 'it stops dead without a trace');
});
test('killed on its feet it sends up no dust until it lands', () => {
  const puffs = (id: string) => { let n = 0; const fx = Object.assign(Object.create(Particles.prototype), { reduced: false, dust() { n++; }, gore() {}, chips() {}, sparks() {} }); fx.event({ type: 'down', id, pos: [0, 1, 0], tick: 10, seq: 1 }, .1, () => .5); return n; };
  assert.equal(puffs('zombear-1'), 0, 'a pale patch between its forelegs'); assert.ok(puffs('knight-1') > 0);
});

test('through a blow it stands on both hind paws with its body over them, and its forepaws are down before its chest is', async () => {
  const v = await drawn(battle(0, 'guard')), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit').slice(0, 3); assert.ok(hits.length > 1); let steep = 90, high = 0, hind = 0;
  for (const h of hits) {
    v.draw(h.tick); const d = v.joint('chest').sub(v.joint('pelvis')); steep = Math.min(steep, Math.atan2(d.y, Math.hypot(d.x, d.z)) * 57.3);
    for (let t = h.tick; t < h.tick + 18; t++) { v.draw(t); hind = Math.max(hind, Math.min(v.joint('padL').y, v.joint('padR').y)); if (v.joint('chest').y < 1.16) high = Math.max(high, Math.min(v.joint('pawL').y, v.joint('pawR').y)); }
  }
  if (process.env.SHOW) console.log('back', steep.toFixed(0), 'degrees, forepaws', high.toFixed(2), 'hind', hind.toFixed(2));
  assert.ok(steep > 42, `its back is at ${steep.toFixed(0)} degrees as it strikes`); assert.ok(high < .6, `its chest is down with its paws still ${high.toFixed(2)} m up`); assert.ok(hind < .1, `both hind paws ${hind.toFixed(2)} m off the ground`);
});

test('standing it does not freeze: it shifts from side to side, swings its head and picks up its paws', async () => {
  const v = await killed('zombear', path('zombear', 700, () => [0, 0, 0, ANIM.move]), 690), at = (n: string) => v.joint(v.mesh.skeleton.bones.findIndex(b => b.name === n)); let l = 9, r = -9, nose = [9, -9], up = 0;
  for (let t = 200; t < 500; t++) { v.draw(t); const c = at('chest').x, h = at('head').x; l = Math.min(l, c); r = Math.max(r, c); nose = [Math.min(nose[0], h), Math.max(nose[1], h)]; up = Math.max(up, at('pawL').y, at('pawR').y); }
  if (process.env.SHOW) console.log('sway', (r - l).toFixed(2), 'head', (nose[1] - nose[0]).toFixed(2), 'paw', up.toFixed(2));
  assert.ok(r - l > .15, `it sways ${(r - l).toFixed(2)} m`); assert.ok(nose[1] - nose[0] > .3, `its head moves ${(nose[1] - nose[0]).toFixed(2)} m`);
});

test('once it is down it stays down: neither rump nor shoulders come up again under its last breath', async () => {
  const at = 200, v = await killed('zombear', path('zombear', 700, t => [0, t * .04, 0, ANIM.move]), at);
  for (const n of ['pelvis', 'chest'] as const) { let low = 9, up = 0; for (let t = at + 40; t < at + 130; t += 2) { v.draw(t); const y = v.joint(v.mesh.skeleton.bones.findIndex(b => b.name === n)).y; low = Math.min(low, y); up = Math.max(up, y - low); } assert.ok(up < .1, `${n} comes up ${up.toFixed(2)} m`); }
});

test('standing with its back to the wall it came down, its rump is not in the stone, and the same from cold', async () => {
  const r = battle(5), v = await drawn(r), e = r.events.find(q => q.claws)!, c = e.claws!, face = c.via[c.legs.indexOf('down')][2] + .4, o = v.b.slot * STRIDE; let from = e.tick + 20; const f = new Float32Array(POSE);
  while (pose(r, v.b.slot, from, frameAt(r, from), f) && Math.floor(f[8] + .001) === ANIM.climb) from++;
  const k = r.frames.findIndex(q => q.tick >= from + 2), keep = r.frames[k].xf.slice(o, o + STRIDE); for (const q of r.frames.slice(k)) q.xf.set(keep, o); // it stops where it came down
  const at = v.mesh.geometry.attributes.position, p = new T.Vector3(); let deep = 0; for (let t = from + 40; t < from + 120; t += 20) { v.draw(t); for (let i = 0; i < at.count; i += 5) { v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix); if (p.y < 2 && p.z < face + .5) deep = Math.max(deep, p.z - face); } }
  assert.ok(deep < .12, `${deep.toFixed(2)} m into the wall`); const was = v.joint('pawL'), w = await drawn(r); v.draw(from + 60); w.draw(from + 60); assert.ok(v.joint('pawL').distanceTo(w.joint('pawL')) < 1e-3); assert.ok(was);
});

test('it heaves and hangs: between two pulls its chest drops back to the length of its arms, and two side by side make room', async () => {
  const r = battle(5), v = await drawn(r), e = r.events.find(q => q.claws)!; let high = 0, drop = 0; for (let t = e.tick + 20; t < e.tick + 85; t++) { v.draw(t); const y = v.joint('chest').y; high = Math.max(high, y); drop = Math.max(drop, high - y); } assert.ok(drop > .2, `it sinks back ${drop.toFixed(2)} m`);
  const x = (n: number) => { v.draw(e.tick + 45, new AnimalMotion()); return v.joint('chest').x * n; }, alone = x(1); r.events.push({ ...e, id: 'zombear-9', claws: { ...e.claws!, via: e.claws!.via.map(([a, b, c]) => [a + 1.5, b, c] as [number, number, number]) } }); assert.ok(alone - x(1) > .2, 'it does not make room');
});

test('dying it sinks onto its hind legs and goes over them: its rump is never levered up off the ground', async () => {
  const at = 200, v = await killed('zombear', path('zombear', 700, t => [0, t * .04, 0, ANIM.move]), at), p = new T.Vector3(), { position, skinIndex, skinWeight } = v.mesh.geometry.attributes, bones = v.mesh.skeleton.bones, of = (what: RegExp) => Array.from({ length: position.count }, (_, i) => i).filter(i => { let k = 0; for (let j = 1; j < 4; j++) if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, k)) k = j; return what.test(bones[skinIndex.getComponent(i, k)].name); }), rump = of(/^pelvis/), fore = of(/fore|upper|blade|paw|toes|chest|head|jaw|neck/);
  const low = (part: number[]) => part.reduce((y, i) => Math.min(y, v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix).y), 9);
  let high = 0, front = 0, hop = 0, was = 9; for (let t = at + 15; t < at + 44; t++) { v.draw(t); high = Math.max(high, low(rump)); front = Math.max(front, low(fore)); const y = v.joint(bones.findIndex(q => q.name === 'chest')).y; hop = Math.max(hop, y - was); was = y; }
  assert.ok(hop < .04, `its chest jumps up ${hop.toFixed(2)} m in one tick, off the hind leg it rolls over`);
  if (process.env.SHOW) console.log('off the ground', high.toFixed(2), 'forehand', front.toFixed(2)); assert.ok(high < .28, `its rump is ${high.toFixed(2)} m up`); assert.ok(front < .05, `its forehand hangs ${front.toFixed(2)} m up`);
});

test('it cuts with one forepaw and then with the other, blow after blow, its shoulders swing right round, and its hind paws do not slide meanwhile', async () => {
  const v = await drawn(battle(5, 'guard')), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit').slice(0, 4).filter((_, i) => i !== 2 /* a shove with both */), paws: number[] = []; assert.ok(hits.length > 1);
  // from its own right, how far round its shoulders are, and which paw is the higher as it winds up
  const round = () => { const a = v.joint('upperL').sub(v.joint('upperR')), b = v.joint('thighL').sub(v.joint('thighR')); return Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z) * 57.3; }; let least = 999, slid = 0;
  for (const h of hits) {
    v.draw(h.tick - 14); paws.push(Math.sign(v.joint('pawL').y - v.joint('pawR').y)); let lo = 999, hi = -999; for (let t = h.tick - 16; t < h.tick + 14; t++) { v.draw(t); const q = round(); lo = Math.min(lo, q); hi = Math.max(hi, q); } least = Math.min(least, hi - lo);
    if (h === hits[0]) continue; // it has hardly come down off the wall
    v.draw(h.tick + 2); const at = ['padL', 'padR'].map(n => v.joint(n)); for (let t = h.tick + 2; t < h.tick + 14; t++) { v.draw(t); at.forEach((q, i) => { slid = Math.max(slid, Math.hypot(v.joint(['padL', 'padR'][i]).x - q.x, v.joint(['padL', 'padR'][i]).z - q.z)); }); }
  }
  if (process.env.SHOW) console.log('paws', paws.join(), 'round', least.toFixed(0), 'slid', slid.toFixed(2));
  paws.slice(1).forEach((q, i) => assert.equal(q, -paws[i], `its blows come from ${paws}`)); assert.ok(least > 60, `its shoulders turn ${least.toFixed(0)} degrees`); assert.ok(slid < .12, `a hind paw slides ${slid.toFixed(2)} m`);
});

test('struck dead in the middle of a blow it sits down with its knees up before it, none is thrown round behind the rump', async () => {
  const r = battle(0, 'guard'), v = await drawn(r), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit').slice(1, 3), o = v.b.slot * STRIDE; assert.equal(hits.length, 2);
  for (const by of [-6, 4, 14]) for (const h of hits) {
    const at = h.tick + by, w = await drawn({ ...r, frames: r.frames.map((f, i, all) => { if (f.tick <= at) return f; const xf = f.xf.slice(); xf.set(all[frameAt(r, at)].xf.subarray(o, o + 8), o); xf[o + 8] = 0; return { ...f, xf }; }) }); w.idx.down.set(w.b.id, at);
    let fast = 0, was: T.Vector3[] | undefined; for (let t = at + 12; t < at + 30; t++) { w.draw(t); const q = ['L', 'R'].map(s => w.joint('shin' + s).sub(w.joint('thigh' + s))); if (was) q.forEach((k, i) => { fast = Math.max(fast, k.distanceTo(was![i])); }); was = q; }
    if (process.env.SHOW) console.log('knee', by, fast.toFixed(2)); assert.ok(fast < .25, `killed ${by} ticks after a blow its knee flies ${fast.toFixed(2)} m in a tick`);
  }
});

test('as a blow goes home its body is not jerked back to a hind leg that trails', async () => {
  let jerk = 0; for (const v of [await drawn(battle(4, 'guard')), await drawn(battle(5, 'guard'))]) for (const h of v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit')) {
    let was: T.Vector3 | undefined; for (let t = h.tick - 2; t < h.tick + 3; t++) { v.draw(t); const q = v.mesh.position.clone().setY(0); q.x -= v.a[0]; q.z -= v.a[2]; if (was) jerk = Math.max(jerk, q.distanceTo(was)); was = q; }
  }
  if (process.env.SHOW) console.log('jerk', jerk.toFixed(2)); assert.ok(jerk < .1, `its body is thrown ${jerk.toFixed(2)} m in one tick`);
});

test('watched live, when nobody knows yet when the climb will end, a bear that made room does not jump sideways as it ends', async () => {
  const r = battle(5), e = r.events.find(q => q.claws)!; r.events.push({ ...e, id: 'zombear-9', claws: { ...e.claws!, via: e.claws!.via.map(([a, b, c]) => [a + 1.5, b, c] as [number, number, number]) } });
  const v = await drawn(r), all = r.frames; let far = 0, was: number | undefined;
  for (let t = e.tick + 20; t < e.tick + 260; t++) { r.frames = all.filter(f => f.tick <= t + 2); v.draw(t); const x = v.joint('pelvis').x; if (was !== undefined) far = Math.max(far, Math.abs(x - was)); was = x; }
  if (process.env.SHOW) console.log('sideways', far.toFixed(2)); assert.ok(far < .1, `it jumps ${far.toFixed(2)} m sideways in one tick`);
});

test('thrown off a wall it lands on forepaws that stand before its chest, clear of the stone like the rest of it', async () => {
  const r = battle(5), e = r.events.find(q => q.claws)!, slot = r.bodies.findIndex(q => q?.type === 'zombear'), o = slot * STRIDE; let end = e.tick + 20; const f = new Float32Array(POSE);
  for (;; end++) { pose(r, slot, end, frameAt(r, end), f); if (Math.floor(f[8] + .001) !== ANIM.climb) break; }
  const v = await drawn({ ...r, frames: r.frames.map(q => { if (q.tick < end || q.tick > end + 60) return q; const xf = q.xf.slice(); xf.set(r.frames[frameAt(r, end)].xf.subarray(o, o + 8), o); return { ...q, xf }; }) });
  let least = 9; for (let t = end + 34; t < end + 56; t++) { v.draw(t); const out = Math.sign(v.mesh.position.z - e.claws!.via[2][2]) || 1; for (const n of ['toesL', 'toesR']) least = Math.min(least, (v.joint(n).z - v.joint('pelvis').z) * out); }
  if (process.env.SHOW) console.log('before its rump', least.toFixed(2)); assert.ok(least > .9, `a forepaw is ${least.toFixed(2)} m before its rump`);
});

test('killed, its shoulders go over before its hips, no paw is carried round in the air, and its hind legs do not lie side by side', async () => {
  const at = 200, v = await killed('zombear', path('zombear', 700, t => [0, t * .04, 0, ANIM.move]), at), bone = (n: string) => v.mesh.skeleton.bones.findIndex(b => b.name === n), m = new T.Matrix4(), up = (n: string) => v.mesh.quaternion.clone().multiply(new T.Quaternion().setFromRotationMatrix(m.extractRotation(v.mesh.skeleton.bones[bone(n)].matrixWorld)));
  v.draw(at - 1); const rest = ['chest', 'pelvis'].map(n => up(n).invert()), lean = (n: string, i: number) => new T.Vector3(0, 1, 0).applyQuaternion(up(n).multiply(rest[i])).y; let first = 0, high = 0;
  for (let t = at + 30; t < at + 60; t++) { v.draw(t); first = Math.max(first, lean('pelvis', 1) - lean('chest', 0)); if (t > at + 36) for (const n of PAWS) high = Math.max(high, v.joint(bone(n)).y); }
  v.draw(at + 150); const apart = Math.abs(v.joint(bone('hockL')).z - v.joint(bone('hockR')).z);
  if (process.env.SHOW) console.log('ahead', first.toFixed(2), 'paw', high.toFixed(2), 'hind legs apart', apart.toFixed(2)); assert.ok(first > .25, 'it goes over like a barrel'); assert.ok(high < .56, `a paw is ${high.toFixed(2)} m up as it falls`); assert.ok(apart > .2, 'both hind legs lie alike');
});

test('beheaded its hips give way right after its shoulders, and the rump does not stand in the air on the stump', async () => {
  const at = 200, v = await killed('zombear', path('zombear', 700, t => [0, t * .04, 0, ANIM.move]), at), { position, skinIndex, skinWeight } = v.mesh.geometry.attributes, p = new T.Vector3(); (v.motion as unknown as { bare(): boolean }).bare = () => true;
  const share = (i: number, what: RegExp) => [0, 1, 2, 3].reduce((w, j) => w + (what.test(v.mesh.skeleton.bones[skinIndex.getComponent(i, j)].name) ? skinWeight.getComponent(i, j) : 0), 0);
  v.mesh.userData = { ...v.mesh.userData, support: v.mesh.userData.support.filter((i: number) => share(i, /head|jaw|ear/) < .5) }; // as the drawn body without a head has it
  const rump = Array.from({ length: position.count }, (_, i) => i).filter(i => share(i, /pelvis|thigh/) > .5); let high = 0;
  for (let t = at + 6; t < at + 60; t++) { v.draw(t); high = Math.max(high, rump.reduce((y, i) => Math.min(y, v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix).y), 9)); }
  if (process.env.SHOW) console.log('rump', high.toFixed(2)); assert.ok(high < .42, `its rump hangs ${high.toFixed(2)} m up`);
});

test('one paw sweeps in from the side and the other comes down from above, they are not each other in a mirror', async () => {
  const v = await drawn(battle(5, 'guard')), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit').slice(1, 3);
  const top = hits.map(h => { let y = 0; for (let t = h.tick - 16; t < h.tick; t++) { v.draw(t); y = Math.max(y, v.joint('pawL').y, v.joint('pawR').y); } return y; }), apart = Math.abs(top[0] - top[1]);
  if (process.env.SHOW) console.log('paws up', top.map(y => y.toFixed(2)).join()); assert.ok(apart > .25, `both paws are raised alike, ${apart.toFixed(2)} m apart`);
});
test('dead, it lies with both hind paws on the ground, whichever side it fell on, and they do not prop its trunk up', async () => {
  for (const seed of [.32, .6]) {
    const v = await killed('zombear', path('zombear', 700, t => [0, t * .04, 0, ANIM.move]), 200), { position, skinIndex, skinWeight } = v.mesh.geometry.attributes, p = new T.Vector3(); v.draw(400, false, seed);
    const low = (n: RegExp) => { let y = 9; for (let i = 0; i < position.count; i++) { let k = 0; for (let q = 1; q < 4; q++) if (skinWeight.getComponent(i, q) > skinWeight.getComponent(i, k)) k = q; if (n.test(v.mesh.skeleton.bones[skinIndex.getComponent(i, k)].name)) y = Math.min(y, v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix).y); } return y; };
    for (const n of [/^padL$/, /^padR$/]) assert.ok(Math.abs(low(n)) < .06, `${n} lies ${low(n).toFixed(2)} m up`);
    const trunk = low(/^(blade|spine|chest|pelvis)/); assert.ok(trunk < -.025, `seed ${seed}: its trunk hangs ${trunk.toFixed(3)} m up`);
  }
});
test('coming down off a wall it tips over the edge: its back gets no higher than it stood, its shoulders go first and it falls faster and faster', async () => {
  for (const n of [4, 5, 6]) {
    const r = battle(n), v = await drawn(r), e = r.events.find(q => q.claws)!, c = e.claws!, down = c.legs.indexOf('down'), top = c.via[down][1], edge = c.via[down][2] + .4, pos = v.mesh.geometry.attributes.position, p = new T.Vector3();
    let stood = 0, most = 0, hip = 0, falls = 0, deep = 0;
    for (let t = e.tick + 60; t < e.tick + 260; t++) {
      v.draw(t); let high = 0, heel = 0; for (let i = 0; i < pos.count; i += 7) { v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix); high = Math.max(high, p.y); heel = Math.max(heel, Math.min(p.z - edge, top - p.y)); }
      const h = v.joint('pelvis'), chest = v.joint('chest'); if (h.y < 1) { if (stood) break; continue; }
      if (chest.z > edge && Math.min(v.joint('padL').y, v.joint('padR').y) > top - .1) { stood = high; hip = h.y; continue; }
      if (!stood || chest.z > edge) continue; most = Math.max(most, high); deep = Math.max(deep, heel);
      if (h.y > top + .3) assert.ok(chest.y < h.y + .05, `${n} courses: its shoulders are ${(chest.y - h.y).toFixed(2)} m above its hips at ${t - e.tick}`); else falls = Math.max(falls, hip - h.y); hip = h.y;
    }
    assert.ok(stood && most < stood + .15, `${n} courses: its back goes up ${(most - stood).toFixed(2)} m as it leaves the wall`); assert.ok(falls * 60 > 4, `it comes down at ${(falls * 60).toFixed(1)} m/s`); assert.ok(deep < .16, `${n} courses: ${deep.toFixed(2)} m of it in the stone`);
  }
});
test('going up, a hind paw is set on the stone before the body heaves, and between two heaves the hips all but stand still', async () => {
  for (const id of ['zombear', 'zombear-2']) {
    const r = battle(6), b = r.bodies.find(v => v?.type === 'zombear')!, start = r.events.find(q => q.claws)!.tick, v = await drawn({ ...r, bodies: r.bodies.map(q => q === b ? { ...b, id } : q), events: r.events.map(e => e.id === b.id ? { ...e, id } : e) }), climbs = (v.motion as any).climbs, y: number[] = [], feet: number[] = [];
    for (let t = start + 20; t < start + 98; t++) { v.draw(t); y.push(v.joint('pelvis').y); const g = climbs.grip(); feet.push((g >> 2 & 1) + (g >> 3 & 1)); }
    const pace = y.slice(1).map((h, i) => h - y[i]), peak = Math.max(...pace); let heaves = 0, up = false, walks = 0, up2 = 0;
    pace.forEach((q, i) => { if (!up && q > .5 * peak) { up = true; heaves++; } if (up && q < .2 * peak) up = false; if (q > .5 * peak) { up2++; if (feet[i] === 2) walks++; } });
    assert.ok(heaves >= 3 && heaves <= 4, `${id}: ${heaves} heaves`); assert.ok(walks > .65 * up2, `${id}: both hind paws hold through ${walks} of the ${up2} ticks it heaves`);
  }
});
test('before a blow it sinks on to its haunches and then heaves itself up, one forepaw after the other, instead of standing upright at once', async () => {
  const v = await drawn(battle(0, 'guard', false, 0, 6)), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit').slice(0, 2); assert.equal(hits.length, 2);
  for (const h of hits) {
    const y: number[] = [], paws: number[][] = []; for (let t = h.tick - 34; t < h.tick - 4; t++) { v.draw(t); y.push(v.joint('chest').y); paws.push(['pawL', 'pawR'].map(n => v.joint(n).y)); }
    const lo = Math.min(...y), at = y.indexOf(lo), hi = Math.max(...y), cross = (k: number) => y.findIndex((q, i) => i > at && q > lo + k * (hi - lo)), up = (i: number) => paws.findIndex((q, t) => t > at && q[i] > .7);
    assert.ok(lo < .85, `its chest is ${lo.toFixed(2)} m up when it is lowest`); assert.ok(cross(.95) - cross(.05) >= 14, `it is upright ${cross(.95) - cross(.05)} ticks after it was down`); assert.ok(Math.abs(up(0) - up(1)) >= 3, `its forepaws (${up(0)}, ${up(1)}) leave the ground ${Math.abs(up(0) - up(1))} ticks apart`);
  }
});

test('its hips drop and its back folds as it gathers itself in a run, and it opens out again in the leap', async () => {
  const r = path('zombear', 300, t => [0, t * 4.8 / 60, 0, ANIM.move]), v = await drawn({ ...r, bodies: r.bodies.map(b => b && { ...b, type: 'zombear' as const, animal: undefined }) }); let low = 9, high = 0;
  for (let t = 150; t < 250; t++) { v.draw(t); const d = v.joint('pelvis').y - v.joint('chest').y; low = Math.min(low, d); high = Math.max(high, d); }
  if (process.env.SHOW) console.log('bound', (high - low).toFixed(3)); assert.ok(high - low > .3, `hips against chest swing ${(high - low).toFixed(2)} m`);
});

test('from the top of its rise until its forepaws come down again both hind paws stand on the ground', async () => {
  const r = battle(0, 'guard'), v = await drawn(r), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit').slice(0, 4), { position, skinIndex, skinWeight } = v.mesh.geometry.attributes, p = new T.Vector3(); let one = 0, both = 0; assert.ok(hits.length > 2);
  const own = ['padL', 'padR'].map(n => { const j = v.mesh.skeleton.bones.findIndex(b => b.name === n); return Array.from({ length: position.count }, (_, i) => i).filter(i => [0, 1, 2, 3].some(k => skinIndex.getComponent(i, k) === j && skinWeight.getComponent(i, k) > .6)); });
  for (const h of hits) for (let t = h.tick - 9; t < h.tick + 15; t++) { v.draw(t); const low = own.map(l => l.reduce((y, i) => Math.min(y, v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix).y), 9)); one = Math.max(one, Math.min(...low)); both = Math.max(both, ...low); }
  if (process.env.SHOW) console.log('hind paws', one.toFixed(3), both.toFixed(3)); assert.ok(one < .03, `it hangs ${one.toFixed(2)} m in the air`); assert.ok(both < .05, `a hind paw is ${both.toFixed(2)} m up while it bears its weight`);
});

test('it goes over the crest on its belly: one forepaw and then the other takes hold on the far face while the hind paws still stand on the top', async () => {
  for (const n of [4, 5, 6]) {
    const r = battle(n), v = await drawn(r), e = r.events.find(q => q.claws)!, c = e.claws!, down = c.legs.indexOf('down'), top = c.via[down][1], edge = c.via[down][2] + .4; let one = 0, both = 0;
    for (let t = e.tick + 80; t < e.tick + 260; t++) { v.draw(t); const over = ['pawL', 'pawR'].filter(k => { const p = v.joint(k); return p.y < top - .15 && p.z < edge && p.z > edge - .5; }).length; if (Math.min(v.joint('padL').y, v.joint('padR').y) > top - .1) { if (over === 1) one++; if (over === 2) both++; } }
    assert.ok(one >= 5 && both >= 15, `${n} courses: ${one} ticks with one paw over, ${both} with both`);
  }
});

test('its claws do not bite the wall in an even beat', async () => {
  const r = battle(6), v = await drawn(r), start = r.events.find(q => q.claws)!.tick, at: number[] = []; for (let t = start - 10; t < start + 130; t++) { v.draw(t); if (v.motion.noises.some(q => q.type === 'claws')) at.push(t); v.motion.noises.length = 0; }
  const gaps = at.slice(1).map((t, i) => t - at[i]).slice(1, -1); assert.ok(gaps.length >= 3 && Math.max(...gaps) >= 1.35 * Math.min(...gaps), `gaps of ${gaps}`);
});

test('struck dead in any stride its jaw stops on the ground, and on the way over neither its trunk nor its elbows jump', async () => {
  let deep = 0, body = 0, elbow = 0, head = 0;
  for (const [speed, at] of [[0, 200], [.02, 221], [.04, 207], [.04, 214], [.07, 200]]) {
    const v = await killed('zombear', path('zombear', 700, t => [0, t * speed, 0, ANIM.move]), at), seen = ['chest', 'pelvis', 'foreL', 'foreR', 'head'].map(n => v.mesh.skeleton.bones.findIndex(b => b.name === n)), pos = v.mesh.geometry.attributes.position, p = new T.Vector3(); let was: T.Vector3[] = [], way: T.Vector3[] = [];
    for (let t = 3; t < 60; t++) { v.draw(at + t); const now = seen.map(i => v.joint(i).clone()), by = now.map((q, i) => q.clone().sub(was[i] ?? q)); if (way.length && t > 16) by.forEach((d, i) => { const j = d.distanceTo(way[i]); if (i < 2) body = Math.max(body, j); else if (i < 4) elbow = Math.max(elbow, j); }); was = now; way = by; if (t > 9) head = Math.max(head, now[4].y); if (t < 16 && t % 2) for (let i = 0; i < pos.count; i += 3) deep = Math.max(deep, -v.mesh.getVertexPosition(i, p).applyMatrix4(v.mesh.matrix).y); }
  }
  if (process.env.SHOW) console.log('deep', deep.toFixed(2), 'body', body.toFixed(2), 'elbow', elbow.toFixed(2), 'head', head.toFixed(2)); assert.ok(deep < .13, `${deep.toFixed(2)} m in the ground`); assert.ok(body < .09, `its trunk jumps ${body.toFixed(2)} m between two ticks`); assert.ok(elbow < .3, `an elbow jumps ${elbow.toFixed(2)} m`); assert.ok(head < .8, `it lifts its head to ${head.toFixed(2)} m`);
});

test('its third blow is a shove with both forepaws, side by side, after one from the right and one from the left', async () => {
  const v = await drawn(battle(0, 'guard')), hits = v.idx.exchanges.filter(e => e.from === v.b.slot && e.result === 'hit').slice(0, 3); assert.equal(hits.length, 3);
  const apart = hits.map(h => { let most = 0; for (let t = h.tick - 12; t <= h.tick; t++) { v.draw(t); most = Math.max(most, Math.abs(v.joint('pawL').y - v.joint('pawR').y)); } return most; }); if (process.env.SHOW) console.log('apart', apart.map(q => q.toFixed(2)).join());
  assert.ok(apart[0] > .45 && apart[1] > .45, `one paw is ${apart.map(q => q.toFixed(2))} m over the other`); assert.ok(apart[2] < .2, `in the shove they are ${apart[2].toFixed(2)} m apart`); v.draw(hits[2].tick); assert.ok(Math.min(v.joint('pawL').y, v.joint('pawR').y) > .8, 'and both of them at his shield');
});

test('down the far side its chest comes right down over the paws that catch it, and it stays low for a moment before it walks on', async () => {
  const r = battle(5), v = await drawn(r), e = r.events.find(q => q.claws)!, y: number[] = []; for (let t = e.tick + 170; t < e.tick + 290; t++) { v.draw(t); y.push(v.joint('chest').y); }
  const least = Math.min(...y), at = y.indexOf(least), low = y.filter((h, i) => i >= at && h < .7).length, up = Math.max(...y.slice(at + 40)); if (process.env.SHOW) console.log('chest', least.toFixed(2), 'low for', low, 'then', up.toFixed(2));
  assert.ok(least < .62, `its chest gets no lower than ${least.toFixed(2)} m`); assert.ok(low >= 16, `it is up again after ${low} ticks`); assert.ok(up > .8);
});

test('the dead bear who goes by fits and starts picks up each paw from how it stands, not from how a stride ends', async () => {
  // It turns meanwhile, as it does with men all round it.
  const ticks = 420, at: number[][] = []; for (let t = 0, x = 0, z = 0; t <= ticks; t++) { const yaw = .9 * Math.sin(t / 23), v = (t / 17 | 0) % 2 ? .15 : 2.2; at.push([x += Math.sin(yaw) * v / 60, z += Math.cos(yaw) * v / 60, yaw]); }
  const v = await stage('zombear', path('zombear', ticks, t => at[t] as [number, number, number])), ids = PAWS.map(n => v.mesh.skeleton.bones.findIndex(b => b.name === n)); let was: T.Vector3[] | undefined, went: T.Vector3[] | undefined, jerks = 0;
  for (let t = 4; t < ticks; t++) {
    v.draw(t); const now = ids.map(i => v.joint(i)), goes = was && now.map((p, i) => p.clone().sub(was![i])); if (goes && went && t > 30) goes.forEach((g, i) => { if (g.distanceTo(went![i]) > .16) jerks++; }); was = now; went = goes;
  }
  assert.ok(jerks < 10, `a paw jerks ${jerks} times`);
});
