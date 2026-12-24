// The golem as it is staged for filming: nobody runs the simulator here, so the made-up paths have to meet by themselves.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { golemScene } from '../src/game/view/golemScene.ts';
import { Show } from '../src/game/view/show.ts';
import { frameAt, pose, POSE } from '../src/game/recording.ts';
import { Painter } from '../src/game/view/painter.ts';
import { LH, RH } from '../src/game/view/people.ts';
import { FLUNG, grasp } from '../src/game/view/golemLimbs.ts';
import { ACT, CONTACT } from '../src/sim/golem.ts';

const staged = (only: string) => { const r = golemScene(new Show({ weather: { sky: 'day', rain: 0, wind: [3, 1] } }), only).make(), a = new Float32Array(POSE); return { r, at: (slot: number, tick: number) => { pose(r, slot, tick, frameAt(r, tick), a); return { p: new T.Vector3(a[0], a[1], a[2]), q: new T.Quaternion(a[3], a[4], a[5], a[6]), aux: a[8] }; } }; };

test('the swinging log drives on through the leg it breaks, its ropes hang in a bow while they are slack, and the man beside it starts back', () => {
  const { r, at } = staged('trap'), hit = r.events.find(e => e.type === 'part')!.tick, log = r.bodies.find(b => b!.kind === 'log' && b!.dims[0] === .24)!, ropes = r.bodies.filter(b => b!.kind === 'log' && b!.dims[0] < .05), man = r.bodies.find(b => b!.type === 'guard')!;
  const end = (tick: number) => { const { p, q } = at(log.slot, tick); return p.sub(new T.Vector3(0, log.dims[1] / 2, 0).applyQuaternion(q)); }, from = end(hit), way = from.clone().sub(end(hit - 6)).setY(0).normalize(); let on = 0; for (let t = hit; t < hit + 20; t++) on = Math.max(on, end(t).sub(from).dot(way));
  assert.ok(on > .22, `it stops ${on.toFixed(2)} m past the knee`);
  const lengths = ropes.slice(0, ropes.length / 2); let bend = 0; for (let t = hit; t < hit + 40; t += 3) { const turns = lengths.map(b => new T.Vector3(0, 1, 0).applyQuaternion(at(b!.slot, t).q)); bend = Math.max(bend, turns[0].angleTo(turns.at(-1)!)); for (let i = 1; i < turns.length; i++) assert.ok(turns[i].angleTo(turns[i - 1]) < .45, 'a kink'); }
  assert.ok(lengths.length > 3 && bend > .7, `a slack rope bends ${bend.toFixed(2)} rad`);
  const back = at(man.slot, hit + 30).p.z - at(man.slot, hit).p.z; assert.ok(back > .4, `he starts back ${back.toFixed(2)} m`);
});

test('the man it grabs gives ground, is lifted off his feet and leaves its hands as fast as they throw him', () => {
  const { r, at } = staged('crawl'), hit = r.frames.flatMap(f => f.exchanges ?? [])[0].tick, man = r.bodies.find(b => b!.type === 'guard')!, z = (t: number) => at(man.slot, t).p.z, y = (t: number) => at(man.slot, t).p.y;
  assert.ok(z(hit - 18) - z(hit - 45) > .3, `he gives ${(z(hit - 18) - z(hit - 45)).toFixed(2)} m`);
  let lift = 0, jerk = 0; for (let t = hit; t < hit + 34; t++) lift = Math.max(lift, y(t) - y(hit)); for (let t = hit + 12; t < hit + 66; t += 3) jerk = Math.max(jerk, Math.abs(z(t + 3) - 2 * z(t) + z(t - 3)));
  assert.ok(lift > .25, `his feet leave the ground by ${lift.toFixed(2)} m`); assert.ok(jerk < .1, `he is going ${jerk.toFixed(2)} m faster from one picture to the next`);
});

test('the man goes down behind his shield before the fist comes, and is thrown on to his back without being turned over at a stroke', () => {
  const { r } = staged('crawl'), hit = r.frames.flatMap(f => f.exchanges ?? [])[0].tick, man = r.bodies.find(b => b!.type === 'guard')!, p = new Painter(), people = p.people as never as { rehearsing: boolean; put(s: string, m: T.Matrix4, ...x: unknown[]): void }, put = people.put;
  let torso = new T.Matrix4(); const mine = new T.Vector3(), at = new Float32Array(POSE); people.put = function (s, m, ...x) { if (!people.rehearsing && s === 'torso' && Math.hypot(m.elements[12] - at[0], m.elements[14] - at[2]) < 1.2 && Math.abs(m.elements[13] - at[1]) < 1.2) torso = m.clone(); return put.call(this, s, m, ...x); };
  const draw = (t: number) => { pose(r, man.slot, t, frameAt(r, t), at); p.paint({ tick: t, time: t / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); return { y: mine.setFromMatrixPosition(torso).y, front: new T.Vector3().setFromMatrixColumn(torso, 2).normalize(), q: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(torso)) }; };
  let stood = 0, low = 9; for (let t = hit - 150; t < hit - 4; t++) { const { y } = draw(t); if (t < hit - 140) stood = Math.max(stood, y); if (t > hit - 50) low = Math.min(low, y); } assert.ok(low < stood - .2, `his chest sinks ${(stood - low).toFixed(2)} m`);
  let was = draw(hit + 34).q, most = 0, front = 0; for (let t = hit + 35; t < hit + 100; t++) { const v = draw(t); most = Math.max(most, v.q.angleTo(was) * 57.3); was = v.q; front = v.front.y; }
  assert.ok(most < 15, `he turns ${most.toFixed(0)} degrees in one tick`); assert.ok(front > .6, `his front faces ${front.toFixed(2)} up as he lies`);
});

test('drawn without any easing, as on film, he goes down behind his shield bit by bit and not between two pictures', () => {
  const { r } = staged('crawl'), hit = r.frames.flatMap(f => f.exchanges ?? [])[0].tick, man = r.bodies.find(b => b!.type === 'guard')!, p = new Painter(), people = p.people as never as { rehearsing: boolean; put(s: string, m: T.Matrix4, ...x: unknown[]): void }, put = people.put, at = new Float32Array(POSE);
  let y = 0, was = 0, most = 0, high = 0; people.put = function (s, m, ...x) { if (!people.rehearsing && s === 'torso' && Math.hypot(m.elements[12] - at[0], m.elements[14] - at[2]) < 1.2) y = m.elements[13]; return put.call(this, s, m, ...x); };
  for (let t = hit - 90; t < hit - 40; t += 2) { pose(r, man.slot, t, frameAt(r, t), at); p.paint({ tick: t, time: t / 60, dt: 1, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); if (was) most = Math.max(most, was - y); high ||= y; was = y; }
  assert.ok(high - y > .15, `he sinks ${(high - y).toFixed(2)} m`); assert.ok(most < .08, `${most.toFixed(2)} m of it between two pictures`);
});

test('the fist stays with the man it throws until he is on his way, and neither he nor his spear turns over between two pictures', () => {
  const { r } = staged('crawl'), hit = r.frames.flatMap(f => f.exchanges ?? [])[0].tick, man = r.bodies.find(b => b!.type === 'guard')!, golem = r.bodies.find(b => b!.type === 'golem')!, p = new Painter(), people = p.people as never as { rehearsing: boolean; put(s: string, m: T.Matrix4, ...x: unknown[]): void }, put = people.put, at = new Float32Array(POSE), g = new Float32Array(POSE), F = new T.Vector3();
  const seen = new Map<string, T.Matrix4>(); people.put = function (s, m, ...x) { if (!people.rehearsing && (s === 'spear' || s === 'torso' && Math.hypot(m.elements[12] - at[0], m.elements[14] - at[2]) < 1.2)) seen.set(s, m.clone()); return put.call(this, s, m, ...x); };
  let spear = 0, body = 0, dir: T.Vector3 | undefined, was: T.Quaternion | undefined; const off = Math.round(hit + ACT.grab * (FLUNG - CONTACT.grab));
  for (let t = hit + 12; t < off + 60; t += 2) { pose(r, man.slot, t, frameAt(r, t), at); p.paint({ tick: t, time: t / 60, dt: 1, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never);
    const d = new T.Vector3().setFromMatrixColumn(seen.get('spear')!, 2).normalize(), q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().extractRotation(seen.get('torso')!)); if (dir) { spear = Math.max(spear, d.angleTo(dir) * 57.3); body = Math.max(body, q.angleTo(was!) * 57.3); } dir = d; was = q; }
  let apart = 0; for (let t = off; t < off + 12; t++) { pose(r, man.slot, t, frameAt(r, t), at); pose(r, golem.slot, t, frameAt(r, t), g); grasp((t - hit) / ACT.grab + CONTACT.grab, F); apart = Math.max(apart, Math.hypot(-F.x - at[0], F.y - at[1], g[2] + F.z - at[2])); }
  if (process.env.SHOW) console.log('spear', spear.toFixed(0), 'body', body.toFixed(0), 'fist', apart.toFixed(2)); assert.ok(spear < 75, `his spear turns ${spear.toFixed(0)} degrees`); assert.ok(body < 30, `he turns ${body.toFixed(0)} degrees`); assert.ok(apart < .75, `the fist is ${apart.toFixed(2)} m off`);
});

test('thrown through the air he does not sit there: his legs trail and kick, never both folded up before him', () => {
  const { r } = staged('crawl'), hit = r.frames.flatMap(f => f.exchanges ?? [])[0].tick, man = r.bodies.find(b => b!.type === 'guard')!, off = Math.round(hit + ACT.grab * (FLUNG - CONTACT.grab)), p = new Painter();
  const hips: number[][] = []; for (let t = hit - 30; t < off + 30; t++) { p.paint({ tick: t, time: t / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); if (t >= off) { const w = (p['walks'] as Map<number | string, { pose: Float32Array }>).get(man.slot) ?? (p['walks'] as Map<number | string, { pose: Float32Array }>).get(man.id)!; hips.push([w.pose[RH], w.pose[LH]]); } }
  const mean = hips.reduce((n, [a, b]) => n - (a + b) / 2, 0) / hips.length, apart = Math.max(...hips.map(([a, b]) => Math.abs(a - b))); if (process.env.SHOW) console.log('hips', mean.toFixed(2), 'apart', apart.toFixed(2));
  assert.ok(mean < .4, `his thighs are folded up ${mean.toFixed(2)} rad all the way`); assert.ok(apart > .9, `his legs are only ${apart.toFixed(2)} rad apart`);
});
