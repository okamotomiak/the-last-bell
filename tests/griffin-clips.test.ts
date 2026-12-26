// The griffin's own clips and its knight's, as the battle plays them: nothing snaps round in a frame, feet that stand stay where they are, it does not sink into the ground, and the spear goes home when the battle says it does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { drawn, flown, killed } from './wings.lab.ts';
import { Show } from '../src/game/view/show.ts';
import { reinforceScene } from '../src/game/view/reinforceScene.ts';
import { spearOf } from '../src/game/view/griffinSpear.ts';
import { rides } from '../src/game/view/griffinKnight.ts';
import { SEAT } from '../src/sim/saddle.ts';

const FEET = ['footL', 'footR', 'padL', 'padR'], rigOf = (d: Awaited<ReturnType<typeof drawn>>) => { const { rig, pool } = (d.mounts as any).packs.get('griffin'); return { rig, mesh: pool[0].mesh }; };
const toes = (d: Awaited<ReturnType<typeof drawn>>): Vector3[] => { const { rig, mesh } = rigOf(d); return FEET.map(j => { const i = rig.id[j]; return rig.tips[i].clone().applyQuaternion(rig.q[i]).add(rig.at[i]).applyMatrix4(mesh.matrix); }); };

test('the feet a griffin stands on do not slide, straight on, round a bend or turning on the spot', async () => {
  for (const [v, w, most] of [[1.2, 0, .12], [2.2, 0, .15], [4, 0, .2], [1.5, 1, .2], [0, 1.5, .2]]) {
    let x = 0, z = 0; const path = Array.from({ length: 400 }, (_, t) => { const yaw = w * t / 60; x += v / 60 * Math.sin(yaw); z += v / 60 * Math.cos(yaw); return { x, z, yaw, y: 0, code: 0 }; });
    const d = await drawn(flown('griffin', 380, t => path[Math.min(399, Math.round(t))]), 'griffin-1'); let slid = 0, n = 0, was: Vector3[] | undefined;
    for (let t = 200; t < 340; t++) { d.draw(t); const now = toes(d); if (was) now.forEach((p, i) => { if (p.y < .05 && was![i].y < .05) { slid += Math.hypot(p.x - was![i].x, p.z - was![i].z) * 60; n++; } }); was = now; }
    assert.ok(n > 100 && slid / n < most, `at ${v} m/s, turning ${w}: ${(slid / n).toFixed(2)} m/s over ${n} steps`);
  }
});
test('a griffin killed on its feet or in the air folds up on the ground: no joint snaps round, and little of it sinks in', async () => {
  for (const y of [0, 3]) {
    const d = await drawn(killed('griffin', y), 'griffin-1'); let was: any[] | undefined;
    for (let t = 62; t < 220; t++) { d.draw(t); const { rig } = rigOf(d), now = rig.q.map((q: any) => q.clone()); if (was && t > 75) now.forEach((q: any, i: number) => assert.ok(q.angleTo(was![i]) < .9, `${y ? 'air' : 'ground'}, tick ${t}: ${rig.names?.[i] ?? i} turns ${q.angleTo(was![i]).toFixed(2)}`)); was = now; }
    let low = 9; d.draw(219); d.skin(v => { low = Math.min(low, v.y); }, 3); assert.ok(low > -.14, `it lies ${low.toFixed(2)} m deep`);
  }
});
test('the spear of a griffin knight goes home at 55% of the thrust, at whoever stands and at whoever lies there, and does not run through his hand as he drives it', () => {
  for (const act of ['spear', 'stab'] as const) {
    const g = new Show({}); reinforceScene(g, `elf-${act}`); const r = g.make(), man = r.bodies.find(b => b.type === 'griffinKnight')!, foe = r.bodies.find(b => b.type === 'axeman')!, every = act === 'stab' ? 66 : 60, from = 150 + every, at = new Matrix4().makeTranslation(0, SEAT.griffin, 0);
    const f = r.frames[Math.floor(r.frames.length / 2)], S = f.xf.length / f.n, mark = new Vector3(f.xf[foe.slot * S] / 500, f.xf[foe.slot * S + 1] / 500, f.xf[foe.slot * S + 2] / 500), short = (p: number) => { const s = spearOf(r, man, from + Math.round(p * every), at, p), d = new Vector3(Math.sin(s.yaw) * Math.cos(s.pitch), -Math.sin(s.pitch), Math.cos(s.yaw) * Math.cos(s.pitch)); return { s, gap: mark.clone().sub(new Vector3(s.x, s.y, s.z).addScaledVector(d, 2.94 + s.slide).applyMatrix4(at)).dot(d) }; };
    const gaps = [.38, .55, .9].map(p => short(p).gap), slides = [.3, .4, .5, .55].map(p => short(p).s.slide);
    assert.ok(gaps[1] < 0 && gaps[1] > -.4 && gaps[0] > .2 && gaps[2] > .1, `${act}: the point is ${gaps.map(x => x.toFixed(2)).join(', ')} m short`); assert.ok(Math.max(...slides) - Math.min(...slides) < .02, `${act}: the shaft slides ${slides.map(x => x.toFixed(2)).join(' ')}`);
  }
});
test('a griffin knight sits the same whenever you look, and a blow rocks him and lets him go again', () => {
  const s = { by: 0, slide: 0, pitch: 0, yaw: 0, x: 0, y: 0, z: 0, p: 1, low: 0, hit: -1 }, a = { gait: 3.4, run: .5, rise: 0, air: .3, beat: 2.2 }, one = rides(s, a, 4, .3); rides({ ...s, hit: .3 }, { ...a, gait: 9 }, 7, .1);
  assert.equal(rides(s, a, 4, .3), one); assert.ok(Math.abs(rides({ ...s, hit: .999 }, a, 4, .3) - one) < .01);
});
test('no arm of a griffin knight flips over between two frames of his clips', async () => {
  const D = await import('../src/game/view/griffin-knight-data.ts'); for (const [n, rows] of Object.entries(D)) rows.forEach((r, i) => { if (i) for (const c of [5, 6, 7, 8]) assert.ok(Math.abs(r[c] - rows[i - 1][c]) < 300, `${n}: column ${c} goes ${rows[i - 1][c]} to ${r[c]} at row ${i}`); });
});
