// Pikemen as they are drawn: what runs onto the points drives them back, the points stay down once they are down, and no two carry a pike the same way.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Line3, Matrix4, Vector3 } from 'three';
import { pikeOf } from '../src/game/view/pikework.ts';
import { RAPIER } from './lab.ts';
import { D, yard, Simulation } from './people.lab.ts';
import { frameAt, newRecording, pose, type Recording } from '../src/game/recording.ts';

const { watch } = await import('./over-wall.lab.ts');
type Put = { put(n: string, m: Matrix4, ...a: unknown[]): void };
function fight(foes: ['warg' | 'footman', number, number][], ticks: number) {
  const plan = D('timber', []); plan.units = [[-.45, 0], [.45, 0], [-.45, -.95], [.45, -.95]].map(([x, z], i) => ({ id: `pikeman-${i + 1}`, kind: 'pikeman' as const, x, y: 0, z, yaw: 0 }));
  const sc = yard([], { duration: 200, units: ['pikeman'] }), s = new Simulation(RAPIER, plan, sc); for (let i = 0; i < 160; i++) s.step(); for (const [k, x, z] of foes) s.units.recruit(k, x, z);
  for (let i = 0; i < ticks; i++) s.step(); return Object.assign(newRecording(1, plan, sc), s.drain()) as Recording;
}
test('a warg on the points drives the front man back into his knees, and he comes up again', async () => {
  const r = fight([['warg', 0, 9]], 420), hit = r.events.find(e => (e.type === 'hurt' || e.type === 'down') && e.id.startsWith('warg'))!, id = hit.other!; assert.match(id, /pikeman/);
  const { see } = await watch(r, id); let d = see(hit.tick - 40)!; for (let t = hit.tick - 39; t < hit.tick; t++) d = see(t)!; const was = d.head.clone(), hands = d.hands[0].clone(); let back = 0, late;
  for (let t = hit.tick; t < hit.tick + 14; t++) { d = see(t)!; back = Math.max(back, was.z - d.head.z); } late = d; assert.ok(back > .15, `his head goes back ${back.toFixed(2)} m`); assert.ok(hands.z - late.hands[0].z > .05, 'and the pike with it');
const cold = (await watch(r, id)).see(hit.tick + 13)!; assert.ok(cold.head.distanceTo(late.head) < .02, 'the same from cold');
});
test('once they are down the points stay down through a fight', async () => {
  const r = fight([['footman', -.5, 7], ['footman', .5, 7.5], ['footman', 0, 8]], 700), { see, painter } = await watch(r, 'pikeman-1'), people = painter.people as unknown as Put, put = people.put; let up: number[] = [];
  people.put = function (n, m, ...a) { if (n === 'pike') up.push(new Vector3().setFromMatrixColumn(m, 2).normalize().y); put.call(this, n, m, ...a); };
  const a = new Float32Array(16), men = r.bodies.filter(b => b?.type === 'pikeman'); let high = 0, seen = 0, began = 0;
  for (let t = 100; t < 850; t++) { up = []; see(t); if (!began) { if (men.some(b => pose(r, b!.slot, t, frameAt(r, t), a) && (Math.floor(a[8] + .001) === 1 || a[8] % 1 > .55))) began = t; continue; } if (r.events.some(e => e.type === 'down' && e.id.startsWith('pikeman') && e.tick <= t)) break; seen += up.length; high += up.filter(y => y > .75).length; }
  assert.ok(seen > 400, `${seen} seen`); assert.ok(high < 9, `a pike stands on end in ${high} pictures of ${seen}`);
});
test('on the march every man carries his pike his own way, and it moves with his steps', async () => {
  const plan = D('timber', []); plan.units = [{ id: 'guard-1', kind: 'guard', x: 0, y: 0, z: 0, yaw: 0 }]; const sc = yard([], { duration: 200, units: ['guard'] }), s = new Simulation(RAPIER, plan, sc);
  for (let i = 0; i < 100; i++) s.step(); const men = [-2, 0, 2].map(x => s.units.recruit('pikeman', x, 12)); for (const u of men) u.mem.march = 1; for (let i = 0; i < 240; i++) { for (const u of men) s.units.go(u, { x: u.x, z: 0, r: .2, why: 'Marching' }); s.step(); }
  const r = Object.assign(newRecording(1, plan, sc), s.drain()) as Recording, { see, painter } = await watch(r, men[0].id), people = painter.people as unknown as Put, put = people.put; let up: number[] = []; people.put = function (n, m, ...a) { if (n === 'pike') up.push(Math.asin(new Vector3().setFromMatrixColumn(m, 2).normalize().y)); put.call(this, n, m, ...a); };
  const all: number[][] = [[], [], []]; for (let t = 130; t < 320; t++) { up = []; see(t); if (t > 200) up.forEach((y, i) => all[i].push(y)); }
const mean = all.map(x => x.reduce((a, b) => a + b, 0) / x.length), apart = Math.max(...mean) - Math.min(...mean); assert.ok(apart > .12, `the pikes are within ${apart.toFixed(3)} of each other`);
  for (const x of all) assert.ok(Math.max(...x) - Math.min(...x) > .08, 'the shaft bobs');
  let lean = 0, butt = 9; for (let t = 200; t < 320; t++) { up = []; const was = people.put; people.put = function (n, m, ...a) { if (n === 'pike') butt = Math.min(butt, new Vector3(0, 0, -.95).applyMatrix4(m).y); was.call(this, n, m, ...a); }; const d = see(t)!; people.put = was; lean = Math.max(lean, Math.atan2(Math.hypot(d.head.x - d.hips.x, d.head.z - d.hips.z), d.head.y - d.hips.y) * 57.3); }
  assert.ok(lean < 13, `he leans ${lean.toFixed(0)} degrees under it`); assert.ok(butt > -.02, `a butt is ${(-butt).toFixed(2)} m in the ground`);
  let air = 0; for (let t = 200; t < 320; t++) if (Math.min(...see(t)!.boots.map(b => b.y)) > .13) air++; assert.ok(air < 36, `off the ground for ${air} of 120 ticks: he trots with it`);
});
test('the first rank waits in a low lunge with a straight back, and the shafts of the second go past its helmets', async () => {
  const r = fight([['footman', -.5, 7], ['footman', .5, 7.5], ['footman', 0, 8]], 700), first = await watch(r, 'pikeman-1'); let set = 0;
  const a = new Float32Array(16), men = r.bodies.filter(b => b?.type === 'pikeman'); let near = 9, seen = 0; const eyes = await Promise.all(men.map(b => watch(r, b!.id))), shafts: Matrix4[] = [], heads: Vector3[] = [];
  eyes.forEach((w, i) => { const people = w.painter.people as unknown as Put & { draw(...a: unknown[]): unknown }, put = people.put, draw = people.draw; let who = ''; people.draw = function (...a) { who = String(a[25] ?? ''); return draw.apply(this, a); }; people.put = function (n, m, ...a) { if (n === 'pike' && who === men[i]!.id) shafts[i] = m.clone(); put.call(this, n, m, ...a); }; });
  for (let t = 100; t < 620; t += 2) {
    if (r.events.some(e => e.type === 'down' && e.id.startsWith('pikeman') && e.tick <= t)) break;
    const code = men.map((b, i) => { const d = eyes[i].see(t)!; heads[i] = d.head.clone(); return pose(r, b!.slot, t, frameAt(r, t), a) ? a[8] : 0; });
    const d = first.see(t)!; if (Math.floor(code[0] + .001) === 19 && code[0] % 1 > .48 && code[0] % 1 < .51) { set++; assert.ok(d.head.y - d.hips.y > .42, `he is folded at ${t}: head ${(d.head.y - d.hips.y).toFixed(2)} m over his hips`); assert.ok(d.hips.y < .78, 'and he is down in his knees'); }
    code.forEach((c, i) => { if (Math.floor(c + .001) !== 20) return; const at = new Vector3(0, 0, -.9).applyMatrix4(shafts[i]), to = new Vector3(0, 0, 2.7).applyMatrix4(shafts[i]), l = new Line3(at, to), q = new Vector3(); for (const [j, h] of heads.entries()) if (j !== i) { l.closestPointToPoint(h, true, q); near = Math.min(near, q.distanceTo(h)); seen++; } });
  }
  assert.ok(set > 10 && seen > 100, `${set} ${seen}`); assert.ok(near > .12, `a shaft passes ${near.toFixed(2)} m from the middle of a head`);
});
test('from the wall of points to a blow of his own and back the pike does not jump in his hands', async () => {
  const r = fight([['footman', -.5, 7], ['footman', .5, 7.5], ['footman', 0, 8]], 700), a = new Float32Array(16); let changes = 0;
  for (const b of r.bodies.filter(b => b?.type === 'pikeman')) {
    const { see } = await watch(r, b!.id); let was: Vector3[] | undefined, before = 0, code = -1; for (let t = 200; t < 620; t++) {
      if (!pose(r, b!.slot, t, frameAt(r, t), a) || Math.floor(a[8] + .001) === 9) break; const now = see(t)!.hands.map(h => h.clone()), c = Math.floor(a[8] + .001), by = was ? Math.max(...now.map((h, i) => h.distanceTo(was![i]))) : 0;
      if (code >= 0 && c !== code) { changes++; assert.ok(by - before < .25, `${b!.id}: his hand jumps ${by.toFixed(2)} m at ${t}, ${code} to ${c}`); } was = now; before = by; code = c;
    }
  }
  assert.ok(changes > 3, `${changes} changes`);
});
test('the shock is in him on the tick of the hit, off a butt that stood on the ground', async () => {
  const r = fight([['warg', 0, 9]], 420), hit = r.events.find(e => (e.type === 'hurt' || e.type === 'down') && e.id.startsWith('warg'))!, id = hit.other!, { see, painter } = await watch(r, id), people = painter.people as unknown as Put & { draw(...a: unknown[]): unknown }, put = people.put, draw = people.draw; let who = '', butt = 9;
  people.draw = function (...a) { who = String(a[25] ?? ''); return draw.apply(this, a); }; people.put = function (n, m, ...a) { if (n === 'pike' && who === id) butt = new Vector3(0, 0, -.99).applyMatrix4(m).y; put.call(this, n, m, ...a); };
  let d = see(hit.tick - 40)!; for (let t = hit.tick - 39; t < hit.tick - 3; t++) d = see(t)!; assert.ok(Math.abs(butt) < .08, `the butt is ${butt.toFixed(2)} m off the ground`); const was = d.head.z, back: number[] = [];
  for (let t = hit.tick - 3; t < hit.tick + 20; t++) { d = see(t)!; back.push(was - d.head.z); } assert.ok(back[3 + 6] > .6 * Math.max(...back), `after 6 ticks he is ${back[9].toFixed(2)} m back of ${Math.max(...back).toFixed(2)}`);
});
test('a thrust slides through the front hand: the rear hand drives it, the front one stays', async () => {
  const r = fight([['footman', -.5, 7], ['footman', .5, 7.5], ['footman', 0, 8]], 700), a = new Float32Array(16); let seen = 0;
  for (const b of r.bodies.filter(b => b?.type === 'pikeman')) {
    const { see } = await watch(r, b!.id); let low: number[] | undefined, u = 0;
    for (let t = 200; t < 620; t++) { const p = pose(r, b!.slot, t, frameAt(r, t), a) ? a[8] : 0; if (Math.floor(p) === 9) break; const d = see(t)!, now = d.hands.map(h => h.z - d.hips.z), was = u; u = p > 19 && p < 21 && p % 1 > .505 ? (p % 1 - .5) * 2 : 0;
      if (was < .4 && u >= .4) low = now; if (low && was < .56 && u >= .56) { const drive = now[0] - low[0], slip = Math.abs(now[1] - low[1]); seen++; assert.ok(drive > .3 && slip < .55 * drive, `${b!.id} at ${t}: the rear hand goes ${drive.toFixed(2)} m, the front one ${slip.toFixed(2)}`); low = undefined; } if (!u) low = undefined; }
  }
  assert.ok(seen > 1, `${seen} thrusts`);
});
test('his boots stand in the same place whether one has watched the fight or jumps into it', async () => {
  const r = fight([['footman', -.5, 7], ['footman', .5, 7.5], ['footman', 0, 8]], 700), a = new Float32Array(16); let most = 0, off = 0, seen = 0;
  for (const b of r.bodies.filter(b => b?.type === 'pikeman')) {
    const { see } = await watch(r, b!.id), cold = await watch(r, b!.id); for (let t = 160; t < 620; t++) {
      if (!pose(r, b!.slot, t, frameAt(r, t), a) || Math.floor(a[8] + .001) === 9) break; const was = see(t)!.boots.map(v => v.clone()); if (t < 380 || t % 12) continue;
      cold.see(1); const by = Math.max(...cold.see(t)!.boots.map((v, i) => v.distanceTo(was[i]))); seen++; most = Math.max(most, by); if (by > .06) off++;
    }
  }
  assert.ok(seen > 40 && most < .15 && off < seen / 8, `${off} of ${seen} are off, by up to ${most.toFixed(2)} m`);
});
test('one thrust after another starts at its beginning: the last one is never run backwards', () => {
  const r = fight([['warg', 0, 9], ['footman', -.5, 7], ['footman', .5, 7.5], ['footman', 0, 8]], 700), a = new Float32Array(16); let again = 0;
  for (const b of r.bodies.filter(b => b?.type === 'pikeman')) for (let t = 162, was = 0; t < 850; t++) {
    if (!pose(r, b!.slot, t, frameAt(r, t), a)) break; const p = a[8]; if (Math.floor(p) === Math.floor(was) && p > 19 && p < 21 && p < was - .01) { again++; assert.ok(p % 1 < .56, `${b!.id} at ${t}: from ${was.toFixed(2)} back to ${p.toFixed(2)}`); } was = p;
  }
  assert.ok(again > 1, `${again} times`);
});
test('a thrust ends at whoever it is meant for, however close he has come', async () => {
  const r = fight([['footman', -.5, 7], ['footman', .5, 7.5], ['footman', 0, 8]], 700), a = new Float32Array(16); let seen = 0, past = -9, short = 9;
  for (const b of r.bodies.filter(b => b?.type === 'pikeman')) {
    const { see, painter } = await watch(r, b!.id), people = painter.people as unknown as Put & { draw(...a: unknown[]): unknown }, put = people.put, draw = people.draw; let who = '', shaft: Matrix4 | undefined;
    people.draw = function (...a) { who = String(a[25] ?? ''); return draw.apply(this, a); }; people.put = function (n, m, ...a) { if (n === 'pike' && who === b!.id) shaft = m.clone(); put.call(this, n, m, ...a); };
    for (let t = 150; t < 640; t++) {
      if (!pose(r, b!.slot, t, frameAt(r, t), a) || Math.floor(a[8]) === 9) break; see(t); const u = (a[8] % 1 - .5) * 2, foe = pikeOf(r, b!, t, Math.floor(a[8])).foe; if (![19, 20].includes(Math.floor(a[8])) || u < .54 || u > .58 || !foe) continue;
      const tip = new Vector3(0, 0, 2.94).applyMatrix4(shaft!), far = Math.hypot(tip.x - a[0], tip.z - a[2]); seen++; past = Math.max(past, far - foe.far); short = Math.min(short, far - foe.far);
    }
  }
  assert.ok(seen > 2, `${seen} seen`); assert.ok(past < .5 && short > -.45, `the point is ${past.toFixed(2)} m past him, ${short.toFixed(2)} at the least`);
});
test('thrown back or in a thrust, both fists stay on the shaft and neither goes above his chin', async () => {
  const r = fight([['warg', 0, 9], ['warg', -.5, 10.5], ['warg', .5, 11.5], ['footman', -.5, 8], ['footman', .5, 9]], 560), a = new Float32Array(16); let seen = 0;
  for (const b of r.bodies.filter(b => b?.type === 'pikeman')) {
    const { see, painter } = await watch(r, b!.id), people = painter.people as unknown as Put & { draw(...a: unknown[]): unknown }, put = people.put, draw = people.draw; let who = '', shaft = new Matrix4(); people.draw = function (...a) { who = String(a[25] ?? ''); return draw.apply(this, a); }; people.put = function (n, m, ...a) { if (n === 'pike' && who === b!.id) shaft = m.clone(); put.call(this, n, m, ...a); };
    for (let t = 200; t < 700; t++) {
      if (!pose(r, b!.slot, t, frameAt(r, t), a) || Math.floor(a[8] + .001) === 9) break; const d = see(t); if (!d || Math.floor(a[8] + .001) < 19 || a[8] % 1 < .48) continue; seen++;
      const l = new Line3(new Vector3(0, 0, -.9).applyMatrix4(shaft), new Vector3(0, 0, 2.7).applyMatrix4(shaft)), q = new Vector3(); d.hands.forEach((h, i) => { l.closestPointToPoint(h, true, q); assert.ok(q.distanceTo(h) < .055, `${b!.id}: fist ${i} is ${q.distanceTo(h).toFixed(3)} m off the shaft at ${t}`); assert.ok(h.y < d.head.y + .02, `${b!.id}: fist ${i} is ${(h.y - d.head.y).toFixed(2)} m above his chin at ${t}`); });
    }
  }
  assert.ok(seen > 300, `${seen}`);
});
test('hurt or thrown back, his boots stand where they stood when one jumps into the middle of it', async () => {
  const r = fight([['warg', 0, 9], ['warg', -.5, 10.5], ['warg', .5, 11.5], ['footman', -.5, 8], ['footman', .5, 9]], 560); let seen = 0;
  for (const b of r.bodies.filter(b => b?.type === 'pikeman')) {
    const { see } = await watch(r, b!.id), jump = (await watch(r, b!.id)).see;
    for (let t = 0; t < 700; t++) { const d = see(t); if (!d || t < 300 || t % 20 || d.code === 9) continue; const was = [...d.boots, ...d.hands].map(v => v.clone()); jump(0); const c = jump(t)!; seen++; [...c.boots, ...c.hands].forEach((v, i) => assert.ok(v.distanceTo(was[i]) < .05, `${b!.id}: ${['boot', 'hand'][i >> 1]} ${v.distanceTo(was[i]).toFixed(2)} m away at ${t}`)); }
  }
  assert.ok(seen > 20, `${seen}`);
});
