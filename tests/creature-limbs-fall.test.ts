// How trolls and bears lie and die that have lost their legs: never floating, never up again, never through the ground.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { killed, path, stage } from './beasts.ts';

import { Painter } from '../src/game/view/painter.ts';
import { ANIM, QS, type BodyMeta } from '../src/sim/tune.ts';
import type { Recording } from '../src/game/recording.ts';
import type { Limb } from '../src/sim/wounds.ts';

const DIES = 420;
function crawler(k: 'bear' | 'zombear' | 'troll', limbs: Limb[]) {
  const r = path(k === 'troll' ? 'bear' : k, 640, t => [0, Math.min(t, DIES) / 60 * .3 - 4, 0]), b = r.bodies[0] as BodyMeta;
  if (k !== 'bear') { b.type = k; b.side = 'raid'; b.id = k; if (k === 'troll') delete b.animal; }
  r.wounds = limbs.map((part, i) => ({ tick: 100 + i * 60, id: b.id, part, how: 'blow', by: '', yaw: 1.6, pitch: 0, off: true })) as Recording['wounds']; r.ended = true; return r;
}
/** The highest drawn corner of its body. */
function reach(mesh: T.SkinnedMesh, lost: Limb[]) {
  const { joints, support } = mesh.userData as { joints: string[]; support: number[] }, { skinIndex, skinWeight } = mesh.geometry.attributes, v = new T.Vector3(); let top = -9;
  for (const i of support) {
    let k = 0; for (let j = 1; j < 4; j++) if (skinWeight.getComponent(i, j) > skinWeight.getComponent(i, k)) k = j; const name = joints[skinIndex.getComponent(i, k)], [, limb, s] = /^(blade|upper|fore|paw|toes|thigh|shin|hock|pad)([LR])$/.exec(name) ?? [];
    if (/tail|ear/.test(name) || limb && lost.includes((/blade|upper|fore|paw|toes/.test(limb) ? 'arm' : 'leg') + s as Limb)) continue; const y = mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrix).y; top = Math.max(top, y);
  }
  return top;
}
test('the end of a bear that has no legs left lies on the ground as it crawls', async () => {
  for (const [limbs, bone, most] of [[['legL', 'legR'], 'pelvis', .52], [['armL', 'armR'], 'upperL', .34]] as [Limb[], string, number][]) {
    const s = await stage('bear', crawler('bear', limbs)), at = s.mesh.skeleton.bones.findIndex(v => v.name === bone); let sum = 0, n = 0; for (let t = 250; t < DIES; t += 3) { s.draw(t); sum += s.joint(at).y; n++; }
    assert.ok(sum / n > .15 && sum / n < most, `without ${limbs} its ${bone} hangs ${sum / n} m up`);
  }
});
test('a bear on two legs dies where it lies: it does not rear up first', async () => {
  for (const k of ['bear', 'zombear'] as const) for (const limbs of [['armL', 'legR'], ['legL', 'legR'], ['armL', 'armR']] as Limb[][]) {
    const r = crawler(k, limbs), b = r.bodies[0] as BodyMeta; b.animal = k as BodyMeta['animal']; const s = await killed(k, r, DIES); if (k === 'zombear') delete b.animal;
    s.draw(DIES - 1); const top = reach(s.mesh as never, limbs); let most = -9; for (let t = DIES; t < DIES + 60; t++) { s.draw(t); most = Math.max(most, reach(s.mesh as never, limbs)); }
    assert.ok(most < top + .15, `${k} without ${limbs} rises from ${top} to ${most} m`);
  }
});
test('a troll without a leg goes down from its knees on to its face, the same from cold', () => {
  for (const limbs of [['legL'], ['legL', 'legR']] as Limb[][]) {
    const r = crawler('troll', limbs), b = r.bodies[0] as BodyMeta; b.dims = [.34, 1.4, .34]; for (const f of r.frames) { f.xf[1] = Math.round(1.74 * 500); if (f.tick >= DIES) f.xf[8] = Math.round(ANIM.down * QS / 2); }
    r.events = [{ tick: DIES, type: 'down', id: b.id, contacts: [], observed: 'Struck', pos: [0, 1, 0] }] as unknown as Recording['events'];
    const show = () => { const p = new Painter(), art = p.people as unknown as { put(k: string, m: T.Matrix4, ...x: unknown[]): void }, put = art.put.bind(art); let seen: number[] = [], head = 0; art.put = (k, m, ...x) => { seen.push(...m.elements); if (k === 'trollHead') head = m.elements[13]; put(k, m, ...x); };
      return (t: number) => { seen = []; p.paint({ tick: t, time: t / 60, dt: 1 / 60, rec: r, still: [], ghosts: [], blueprint: r.blueprint, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null } as never); return { head, seen }; }; };
    const at = show(), alive = at(DIES - 1).head; let last = alive; for (let t = DIES; t <= DIES + 60; t++) { const { head } = at(t); assert.ok(head < alive + .02, `without ${limbs} its head rises from ${alive} to ${head} m, ${t - DIES} ticks after it died`); assert.ok(Math.abs(head - last) < .1, `it jumps ${head - last} m`); last = head; }
    assert.ok(last < .5); const played = at(DIES + 14).seen, cold = show()(DIES + 14).seen; assert.equal(cold.length, played.length); cold.forEach((v, i) => assert.ok(Math.abs(v - played[i]) < 1e-4));
  }
});
