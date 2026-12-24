// Pikemen as they are drawn: what runs onto the points drives them back, the points stay down once they are down, and no two carry a pike the same way.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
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
});
