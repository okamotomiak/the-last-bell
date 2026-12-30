import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as T from 'three';
import type { Wound } from '../src/sim/wounds.ts';
import { Batch } from '../src/game/view/batch.ts';
import { BloodHistory, StainLayer, bloodMaps } from '../src/game/view/blood.ts';
import { Particles, cBLOOD } from '../src/game/view/particles.ts';
import { snowTrail, fallenCloak } from '../src/game/campaign/aftermath.ts';

const cut: Wound = { tick: 10, id: 'guard', by: 'orc', part: 'armL', how: 'cut', yaw: 0, pitch: 0 };
function read(log: BloodHistory, id = 'guard') {
  log.select(id, 0.2);
  return log.stamp.toArray();
}

test('only damaging melee hits transfer blood to the attacker', () => {
  const h = new BloodHistory();
  for (const w of [
    { ...cut, old: true },
    { ...cut, how: 'burn' },
    { ...cut, part: 'shield' },
  ] as Wound[]) {
    h.update([w], 20);
    assert.equal(read(h)[0], 0);
    assert.equal(read(h, 'orc')[0], 0);
  }
  for (const how of ['arrow', 'spike', 'bolt'] as const) {
    h.update([{ ...cut, how }], 20);
    assert.ok(read(h)[0]);
    assert.equal(read(h, 'orc')[0], 0);
  }
  h.update([{ ...cut, how: 'blow' }], 20, { slot: new Map() }, []);
  assert.equal(read(h, 'orc')[0], 0);
  h.update([cut], 20);
  assert.equal(Math.floor(read(h)[0] / 512), 3);
  assert.equal(Math.floor(read(h, 'orc')[0] / 512), 7);
});

test('independent drying, live appends, scrubbing and blood toggles reproduce identical markings', () => {
  const log = new BloodHistory(),
    list = [cut];
  log.update(list, 648);
  const dry = read(log);
  assert.equal(dry[0] % 512, 0);
  list.push({ ...cut, tick: 648, part: 'legR' });
  log.update(list, 648);
  const both = read(log);
  assert.equal(both[0] % 4096, dry[0]);
  assert.equal(Math.floor(both[0] / 4096) % 512, 511);
  for (const tick of [9, 10, 1500, 648, 0]) {
    log.update(list, tick);
    if (tick < 10) assert.equal(read(log)[0], 0);
    log.update(list, 648);
    assert.deepEqual(read(log), both);
  }
  log.update(undefined, 649);
  assert.equal(read(log)[0], 0);
  log.update(list, 648);
  assert.deepEqual(read(log), both);
  log.update([], 648);
  assert.equal(read(log)[0], 0);
});

test('a saturated fighter retains a weapon layer and fits the GPU attribute exactly', () => {
  const h = new BloodHistory();
  h.update(
    [...Array.from({ length: 60 }, (_, i) => ({ ...cut, tick: i })), { ...cut, id: 'orc', by: 'guard', tick: 60 }],
    60,
  );
  const pairs = read(h).slice(0, 3);
  assert.ok(pairs.every((n) => n > 0 && Math.fround(n) === n));
  assert.ok(pairs.some((n) => Math.floor((n % 4096) / 512) === 7 || Math.floor(n / 4096 / 512) === 7));
});

test('stains follow the equipped owner across batch growth, model loading and slot reuse', () => {
  const source = new T.MeshStandardMaterial(),
    b = new Batch(new T.BoxGeometry(), { cap: 1, mat: source });
  const data = new T.Vector4(123, 456, 789, 0.5),
    m = new T.Matrix4();
  b.stain = new StainLayer('sword', data);
  const saved = bloodMaps.tLarge.value;
  try {
    b.put(m);
    assert.equal(b.mesh.material, source);
    bloodMaps.tLarge.value = new T.Texture();
    b.begin();
    b.put(m);
    assert.notEqual(b.mesh.material, source);
    for (let i = 1; i <= 130; i++) {
      data.x = i;
      b.put(m);
    }
    b.end();
    const attr = b.mesh.geometry.getAttribute('iStain');
    assert.equal(attr.getX(0), 123);
    assert.equal(attr.getX(130), 130);
    b.begin();
    data.setScalar(0);
    b.put(m);
    b.end();
    assert.equal(attr.getX(0), 0);
    assert.equal(attr.getW(0), 0);
    const geometry = new T.BoxGeometry();
    b.install({ geometry, materials: [source] });
    b.begin();
    data.x = 912;
    b.put(m);
    b.end();
    assert.equal(b.mesh.geometry.getAttribute('iStain').getX(0), 912);
    assert.equal(geometry.getAttribute('iStain'), undefined);
    geometry.dispose();
  } finally {
    bloodMaps.tLarge.value = saved;
    b.dispose();
    source.dispose();
  }
});

test('aftermath props respect the preference without staining shared cloth', () => {
  const scene = new T.Scene(),
    own = <A>(x: A) => x;
  const visible = snowTrail(scene, own, () => 0.5);
  assert.equal(scene.children[0].visible, false);
  visible(true);
  assert.equal(scene.children[0].visible, true);
  visible(false);
  assert.equal(scene.children[0].visible, false);
  const original = new T.MeshStandardMaterial();
  const cloak = new T.Mesh(new T.BoxGeometry(), original);
  const show = fallenCloak(cloak, own);
  assert.notEqual(cloak.material, original);
  const s = { uniforms: {} as Record<string, T.IUniform>, vertexShader: '', fragmentShader: '' };
  cloak.material.onBeforeCompile(s as never, {} as T.WebGLRenderer);
  assert.equal(s.uniforms.stained.value, false);
  show(true);
  assert.equal(s.uniforms.stained.value, true);
  show(false);
  assert.equal(s.uniforms.stained.value, false);
  for (const map of [
    'opacity.jpg',
    'basecolor.jpg',
    'normal.jpg',
    'mask.webp',
    'color.webp',
    'rough.webp',
    'Credits.txt',
  ])
    assert.ok(existsSync('public/fx/blood/' + map));
});

test('drops of blood are on the ground within two thirds of a second, and none is drawn before the blow', () => {
  const p = Object.assign(Object.create(Particles.prototype), { density: 1, reduced: false }) as { gore: boolean; fragments: number; chips(...a: unknown[]): void; put(...a: unknown[]): void }, ys: number[] = []; p.gore = true;
  p.put = (...a) => { ys.push(a[2] as number); };
  const burst = (s: number) => { ys.length = p.fragments = 0; p.chips([0, 1.4, 0], s, 7, 30, cBLOOD, 1.7, .03); return ys; };
  assert.equal(burst(-.05).length, 0); assert.ok(burst(.02).length > 20); const lying = burst(.5).filter(y => y < .1).length; assert.ok(lying > 5, `${lying} lie there after half a second`);
  const late = burst(.66); assert.ok(late.every(y => y < .1), `still ${Math.max(...late)} m up`); assert.ok(burst(1).length === 0, 'by then they are part of the stain');
});
test('a bite in the face leaves streaks, it does not paint the whole face red', async () => {
  const { watch } = await import('./over-wall.lab.ts'), { RAPIER } = await import('./lab.ts'), { Simulation } = await import('../src/sim/sim.ts'), { newRecording } = await import('../src/game/recording.ts');
  const { bp, scenario } = JSON.parse(readFileSync(new URL('./horde-yard.json', import.meta.url), 'utf8')), sim = new Simulation(RAPIER, bp, scenario, {});
  for (let i = 0; i < 480; i++) sim.step(); const r = Object.assign(newRecording(1, bp, scenario), sim.drain()); sim.free();
  const hit = r.wounds!.find(w => w.id === 'guard-01' && w.part === 'head')!; assert.ok(hit);
  const w = await watch(r, 'guard-01'), people = w.painter.people as never as { gore: boolean; b: { stain: { put(m: T.Matrix4): void } } }, put = people.b.stain.put; people.gore = true; const all: T.Matrix4[] = [];
  people.b.stain.put = function (m, ...x) { all.push(m.clone()); return put.call(this, m, ...x); };
  w.see(hit.tick + 34); all.length = 0; const head = w.see(hit.tick + 35)!.head.setY(0), at = new T.Vector3(); let seen = 0;
  for (const m of all) if (at.setFromMatrixPosition(m).y > 1.45 && at.setY(0).distanceTo(head) < .25) { seen++; assert.ok(at.setFromMatrixScale(m).x * at.y < .001, `a patch of ${at.x.toFixed(2)} by ${at.y.toFixed(2)} m`); }
  assert.ok(seen); w.painter.dispose();
});
