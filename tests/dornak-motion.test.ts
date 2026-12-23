import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { dornakStage } from './dornakStage.ts';
import { BROW, BUCKLES, DEED, DECK, DORNAK_POSE, FALLS, KNEELS, LANDS, POSTS, type Deed } from '../src/sim/dornak.ts';
import { ANIM } from '../src/sim/tune.ts';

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
  assert.ok(up.y < .3, `its back still points ${up.y.toFixed(2)} up`); assert.ok(side > -.15 && side < .03);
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
