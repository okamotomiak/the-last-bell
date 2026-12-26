// The sapper's animated moves: his boots stay where they stand while he swings, he is thrown about by a blow, he dies on the ground with his pick beside him, and a jump in the replay shows him as playing up to it does.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3, type Matrix4 } from 'three';
import { frameAt, pose } from '../src/game/recording.ts';
import { reinforceScene } from '../src/game/view/reinforceScene.ts';
import { Show } from '../src/game/view/show.ts';

const { watch } = await import('./over-wall.lab.ts');
type Put = { put(n: string, m: Matrix4, ...a: unknown[]): void };
const A = new Float32Array(16);
/** Films him at one of the things he does, and says where he and his pick are at a tick. */
async function film(act: string) {
  const g = new Show({} as never); reinforceScene(g, `sapper-${act}`); const rec = g.make(), me = rec.bodies.find(b => b?.type === 'sapper')!, { see, painter } = await watch(rec, me.id), people = painter.people as unknown as Put, put = people.put;
  let pick: Matrix4 | undefined; people.put = function (n, m, ...a) { if (n === 'pick') pick = m.clone(); put.call(this, n, m, ...a); };
  return { at(t: number) { const d = see(t)!; pose(rec, me.slot, t, frameAt(rec, t), A); return { p: A[8] % 1, hips: d.hips.clone(), head: d.head.clone(), hands: d.hands.map(v => v.clone()), boots: d.boots.map(v => v.clone()), iron: new Vector3(0, 0, .67).applyMatrix4(pick!), butt: new Vector3(0, 0, -.2).applyMatrix4(pick!) }; } };
}
test('his boots stay where they stand through both swings, and both hands are on the pick when it lands', async () => {
  for (const [act, from, to] of [['post', 240, 290], ['fight', 222, 294]] as const) {
    const him = await film(act); for (let t = from - 60; t < from; t++) him.at(t); const first = him.at(from); let slid = 0, off = 0;
    for (let t = from + 1; t < to; t++) { const d = him.at(t); slid = Math.max(slid, Math.hypot(d.boots[1].x - first.boots[1].x, d.boots[1].z - first.boots[1].z)); if (d.p > .5 && d.p < .7) for (const h of d.hands) off = Math.max(off, away(h, d.butt, d.iron)); }
    assert.ok(slid < .06, `${act}: the lead boot goes ${slid.toFixed(2)} m`); assert.ok(off < .14, `${act}: a hand is ${off.toFixed(2)} m from the haft`);
  }
});
const away = (p: Vector3, a: Vector3, b: Vector3) => { const d = b.clone().sub(a), u = Math.max(0, Math.min(1, p.clone().sub(a).dot(d) / d.lengthSq())); return p.distanceTo(a.clone().addScaledVector(d, u)); };
test('the pick comes down from over his head and is in front of him, at the height of a chest, when the blow lands', async () => {
  const him = await film('fight'); for (let t = 160; t < 204; t++) him.at(t); let top = 0, lands = 9; for (let t = 204; t < 276; t++) { const d = him.at(t); top = Math.max(top, d.iron.y - d.head.y); if (Math.abs(d.p - .55) < .01) lands = d.iron.y; }
  assert.ok(top > .15, `it goes ${top.toFixed(2)} m over his head`); assert.ok(lands > .9 && lands < 1.6, `it lands ${lands.toFixed(2)} m up`);
});
test('a blow throws his head back and then folds him', async () => {
  const him = await film('hit'); for (let t = 130; t < 185; t++) him.at(t); const before = him.at(185); let back = 0, down = 0; for (let t = 186; t < 236; t++) { const d = him.at(t); back = Math.max(back, before.head.z - d.head.z); down = Math.max(down, before.head.y - d.head.y); }
  assert.ok(back > .12 && down > .12, `his head goes ${back.toFixed(2)} m back and ${down.toFixed(2)} m down`);
});
test('dead, he and his pick lie on the ground, whichever way he was thrown', async () => {
  for (const way of [0, 90, 180, -90]) {
    const him = await film(`fall${way}`); let d = him.at(100); for (let t = 101; t < 260; t++) d = him.at(t);
    assert.ok(d.hips.y > .05 && d.hips.y < .35 && d.head.y > .02 && d.head.y < .4, `${way}: hips ${d.hips.y.toFixed(2)}, head ${d.head.y.toFixed(2)} m up`); for (const v of [d.iron, d.butt]) assert.ok(Math.abs(v.y) < .12, `${way}: the pick is ${v.y.toFixed(2)} m up`);
  }
});
test('a jump in the replay shows him as playing up to it does', async () => {
  for (const [act, ticks] of [['fight', [230, 262]], ['hit', [195, 210]], ['die', [170, 200, 260]]] as const) {
    const played = await film(act); let t = 120; for (const to of ticks) { let a = played.at(t); for (; t <= to; t++) a = played.at(t); const b = (await film(act)).at(to); for (const k of ['hips', 'head', 'iron'] as const) assert.ok(a[k].distanceTo(b[k]) < .05, `${act} ${to}: his ${k} differ by ${a[k].distanceTo(b[k]).toFixed(2)} m`); }
  }
});
