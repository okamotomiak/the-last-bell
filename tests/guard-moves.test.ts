// The castle guard moves as his own animated model does: three kinds of thrust, a board that stays before him on his way, boots that stand.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { GUARD } from '../src/game/view/guard-data.ts';
import { fighterScene } from '../src/game/view/fighterScene.ts';
import { Show } from '../src/game/view/show.ts';
import { watch } from './over-wall.lab.ts';

const rows = (name: string) => { const [, w, data] = GUARD[name], v = new Int16Array(Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer); return Array.from({ length: v.length / w }, (_, i) => [...v.subarray(i * w, i * w + w)].map(x => x / 1000)); };
/** The guard of one gallery scene, with his spear and his board where they are drawn. */
async function scene(only: string) {
  const r = fighterScene(new Show({}), only).make(), id = r.bodies.find(b => b.kind === 'unit' && b.type === 'guard')!.id, w = await watch(r, id), people = w.painter['people'], draw = people.draw, put = people['put'], at: Record<string, Matrix4> = {}; let mine = false;
  people.draw = function (...x) { mine = x[25] === id; draw.apply(this, x); mine = false; };
  people['put'] = function (...x) { if (mine && !this.rehearsing) at[x[0]] = x[1].clone(); return put.apply(this, x); };
  return { w, at, tip: () => new Vector3(0, 0, 1.44).applyMatrix4(at.spear), faces: () => { const e = at.heater.elements; return Math.atan2(e[8], e[10]); } };
}

test('standing and on guard he goes round without a seam, and every other move begins and ends on guard', () => {
  for (const name of ['Stand', 'Guard', 'Walk', 'Run']) { const v = rows(name); v[0].forEach((x, c) => assert.ok(Math.abs(x - v.at(-1)![c]) < .004, `${name} jumps by ${(x - v.at(-1)![c]).toFixed(3)} in column ${c}`)); }
  const guard = rows('Guard')[0];
  for (const name of ['Thrust_Mid', 'Thrust_High', 'Thrust_Low', 'Block', 'Hit']) for (const row of [rows(name)[0], rows(name).at(-1)!]) row.forEach((x, c) => assert.ok(Math.abs(x - guard[c]) < .06, `${name} is ${(x - guard[c]).toFixed(3)} off in column ${c}`));
});

test('one blow after another he thrusts at the body, at the face and under the rim, furthest out when it lands', async () => {
  const s = await scene('guard-open'), lands: number[] = [];
  for (const hit of [180, 234, 288]) {
    const reach: number[] = []; for (let t = hit - 24; t <= hit + 18; t++) { s.w.see(t); reach.push(s.tip().z); if (t === hit) lands.push(s.tip().y); }
    const most = Math.max(...reach); assert.ok(most - reach[24] < .06, `at ${hit} the point is ${(most - reach[24]).toFixed(2)} m short of where it gets to`); assert.ok(most - Math.min(...reach.slice(0, 24)) > .35, 'he hardly thrusts at all');
  }
  lands.sort((a, b) => a - b); assert.ok(lands[1] - lands[0] > .2 && lands[2] - lands[1] > .2, `they land at ${lands.map(y => y.toFixed(2))}`);
  s.w.painter.dispose();
});

test('on his way the board stays before him and the spear on its side, whatever the legs do', async () => {
  for (const [what, most] of [['walk', .3], ['run', .35]] as const) {
    const s = await scene('guard-' + what); let lo = 9, hi = -9, side = 0, was: Vector3 | undefined;
    for (let t = 200; t < 300; t++) { s.w.see(t); const f = s.faces(); lo = Math.min(lo, f); hi = Math.max(hi, f); const e = s.at.spear.elements, d = new Vector3(e[8], e[9], e[10]); if (was) side = Math.max(side, d.angleTo(was)); was = d; }
    assert.ok(hi - lo < most, `at a ${what} the board swings by ${(hi - lo).toFixed(2)}`); assert.ok(side < .04, `at a ${what} the spear jerks by ${side.toFixed(3)}`);
    s.w.painter.dispose();
  }
});

test('the boots stand through a thrust, and a moment looks the same whether one gets there or jumps there', async () => {
  const s = await scene('guard-open'), far: Vector3[] = []; let drawn = 0;
  for (let t = 100; t <= 180; t++) { const d = s.w.see(t)!; if (t > 152) { far.push(d.boots[0]); drawn = Math.max(drawn, ...far.map(b => Math.hypot(b.x - d.boots[0].x, b.z - d.boots[0].z))); } }
  assert.ok(drawn < .1, `the back boot slides ${drawn.toFixed(2)} m`); // it only rolls up on to its ball
  const there = [s.tip(), new Vector3().setFromMatrixPosition(s.at.heater)]; s.w.painter.dispose();
  const j = await scene('guard-open'); for (const t of [30, 400, 180]) j.w.see(t); for (let i = 0; i < 2; i++) j.w.see(180);
  [j.tip(), new Vector3().setFromMatrixPosition(j.at.heater)].forEach((v, i) => assert.ok(v.distanceTo(there[i]) < .03, `${i ? 'board' : 'point'} ${v.distanceTo(there[i]).toFixed(3)} m from where it was`));
  j.w.painter.dispose();
});
