import { suspension } from '../src/game/view/axles.ts';
import { towerLook } from '../src/game/view/towers.ts';
import { isTower } from '../src/sim/belfry.ts';
import { TowerCrossing } from '../src/game/view/engines.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { articulate, fitHulls, SiegeBatch, type SiegeKind } from '../src/game/view/siege.ts';
import { Footfalls } from '../src/game/view/footfalls.ts';
import { Breakaway, loadPhysics, type Fragment } from '../src/game/view/wreck.ts';
import { indexOf, newRecording } from '../src/game/recording.ts';
import { QP, QQ, QS, LOST, ENGINE, STRIDE } from '../src/sim/tune.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { D } from './designs.ts';
import { clips } from '../src/game/view/stride-data.ts';

async function asset(path: string) {
  const globals = globalThis as Record<string, unknown>,
    { self, createImageBitmap } = globals;
  try {
    globals.self = globalThis;
    globals.createImageBitmap = async (b: Blob) => {
      assert.ok(b.size > 5000);
      return { width: 1024, height: 1024 };
    };
    const bytes = await readFile(new URL('../public/' + path + '.glb', import.meta.url));
    return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes).buffer, '')).scene.children[0] as Mesh;
  } finally {
    if (self === undefined) delete globals.self;
    else globals.self = self;
    if (createImageBitmap === undefined) delete globals.createImageBitmap;
    else globals.createImageBitmap = createImageBitmap;
  }
}
// Let the actor loader restore its browser globals before the top-level siege loads use them.
await test('the remesh keeps its UVs, the knight keeps his geometry and all takes have finite landmarks', async () => {
  for (const [name, n] of [
    ['goodwife', 7996],
    ['knight', 8296],
  ] as const) {
    const mesh = await asset('actors/' + name),
      g = mesh.geometry;
    assert.equal(g.index!.count, n * 3);
    assert.equal(g.attributes.position.count, g.attributes.uv.count);
  }
  for (const c of Object.values(clips)) {
    assert.ok(c.length >= 40);
    for (const sample of c) assert.ok(sample.length === 14 && sample.every(Number.isFinite));
  }
});
test('footfall phase is invariant under low frame rate, seeks, returning to live and teleports', () => {
  const frames = Array.from({ length: 148 }, (_, i) => {
    const xf = new Int16Array(STRIDE);
    xf[0] = i * 30 + (i > 20 ? 1600 : 0);
    return { xf, n: 1, tick: 3 * i };
  });
  const steps = new Footfalls();
  for (const tick of [0, 90, 93, 380, 33, 379, 110, 438, 0, 65.5]) {
    const x = tick / 3,
      expected = ((x - Math.min(1, Math.max(0, x - 20))) * 30) / QP;
    assert.ok(Math.abs(steps.at(frames, 0, Math.floor(x), tick) - expected) < 1e-6);
  }
});
const R = await loadPhysics();
const COUNTS: Record<string, [number, number?]> = { catapult: [60], trebuchet: [60], ram: [44], tower: [249, 2], 'tower-3': [357, 3], 'tower-4': [461, 4], bastion: [416, 3], 'bastion-4': [516, 4], 'bastion-5': [577, 5], 'bastion-6': [675, 6] };
for (const [name, [count, storeys]] of Object.entries(COUNTS)) {
  const kind = name.split('-')[0] as SiegeKind, look = isTower(kind) ? towerLook(kind, storeys) : undefined, dims = look?.build.dims ?? ENGINE[kind].dims;
  const mesh = await asset('siege/' + name),
    g = mesh.geometry;
  const groups = fitHulls(g, mesh.userData.groups);
  test(name + ' uses one atlas, bounded rigid groups, aligned hubs and a continuous joint', () => {
    assert.equal(mesh.userData.count, count);
    if (look) {
      assert.ok(mesh.material instanceof MeshStandardMaterial);
      assert.ok(mesh.material.map && mesh.material.normalMap && mesh.material.roughnessMap);
      assert.equal(mesh.material.roughnessMap, mesh.material.metalnessMap);
    }
    assert.ok(groups.length <= 32);
    assert.equal(new Set(groups.map((s) => s.label)).size, groups.length);
    assert.ok(g.index!.count / 3 <= (kind === 'bastion' ? 35000 : 32000));
    assert.ok(groups.every((s) => s.hull.length >= 12 && s.hull.every(Number.isFinite)));
    const rig = new Map(groups.map((s) => [s.label, new Matrix4()]));
    const wheels = groups.filter((s) => s.label.startsWith('wheel'));
    assert.equal(wheels.length, kind === 'trebuchet' ? 0 : name === 'tower-4' ? 6 : 4);
    for (const w of [0, 0.25, 0.5, 0.82, 1]) {
      const root = new Matrix4().makeRotationY(2.1).setPosition(1, 2, 3);
      articulate(kind, rig, root, w, { distance: w * 7, yaw: w * 0.74 }, 0.2, 2.6 + (look?.D ?? 0), undefined, look);
      for (const s of wheels) {
        const hub = s.center.clone().applyMatrix4(rig.get(s.label)!);
        assert.ok(hub.distanceTo(s.center.clone().applyMatrix4(root)) < 0.003);
      }
      for (const m of rig.values()) assert.ok(Math.abs(m.determinant() - 1) < 1e-6);
      if (kind === 'tower' && w === 1)
        assert.ok(Math.abs(new Vector3(0, 0, look!.ramp).applyMatrix4(rig.get('bridge')!).y - 4.6 - look!.D) < 1e-5);
      if (kind === 'trebuchet') {
        const joint = new Vector3(0, -1.02, 0).applyMatrix4(rig.get('tip')!);
        assert.ok(joint.distanceTo(new Vector3().setFromMatrixPosition(rig.get('stone0')!)) < 1e-5);
      }
      if (kind === 'ram') {
        const p = new Vector3().setFromMatrixPosition(rig.get('log')!).applyMatrix4(root.invert());
        assert.ok(Math.abs(Math.hypot(p.y - 1.8, p.z) - 0.98) < 1e-5);
      }
    }
  });
  test(
    name + ' breakaway follows damage, persists through scrubbing and repairs, and leaves recording untouched',
    () => {
      const r = newRecording(1, D('sandbox', []), SCENARIOS.sandbox);
      const body = {
        id: name + '-1',
        kind: 'engine' as const,
        type: kind,
        side: 'raid' as const,
        slot: 0,
        born: 0,
        died: 150,
        parent: null,
        dims, storeys,
        cut: [false, false] as [boolean, boolean],
        frame: false,
      };
      const bit = kind === 'ram' ? 2 : 1;
      r.bodies.push(body);
      for (let tick = 0; tick <= 480; tick += 3) {
        const xf = new Int16Array(STRIDE);
        xf.set([
          0,
          (QP * body.dims[1]) / 2,
          0,
          0,
          0,
          0,
          QQ,
          0,
          QS * 0.28,
          QS + (tick >= 12 && tick < 90 ? bit * LOST : 0),
        ]);
        r.frames.push({ xf, n: 1, tick });
      }
      for (const [tick, type] of [
        [12, 'part'],
        [90, 'repair'],
        [150, 'wrecked'],
      ] as const)
        r.events.push({ tick, type, id: body.id, observed: '', pos: [0.5, 1, 0.1], contacts: [] });
      const original = JSON.stringify(r),
        idx = indexOf(r);
      const pack = new SiegeBatch(kind, storeys);
      pack['segments'] = groups;
      pack['R'] = R;
      const key = groups.find((g) => g.bit === bit)!.label;
      for (const s of groups) pack['matrices'].set(s.label, new Matrix4());
      const run = (tick: number) => {
        pack.begin();
        const rig = pack.draw(
          new Matrix4(),
          0.28,
          tick >= 12 && tick < 90 ? bit : 0,
          undefined,
          0.2,
          undefined,
          { r, idx, tick, body },
          tick >= 150,
        );
        pack.end();
        return [...rig.values()].flatMap((m) => m.elements);
      };
      try {
        const start = run(5),
          hit = run(47.5);
        assert.notDeepEqual(hit, start, key);
        assert.deepEqual(run(120), start, 'mended');
        const mid = run(172),
          end = run(460);
        assert.ok(end.every(Number.isFinite));
        assert.notDeepEqual(mid, end);
        assert.deepEqual(run(472), end);
        assert.deepEqual(run(47.5), hit);
        assert.deepEqual(run(4), start);
        assert.deepEqual(run(172), mid);
        assert.deepEqual(run(460), end);
        assert.equal(JSON.stringify(r), original);
        for (const s of groups) {
          const p = s.center.clone().applyMatrix4(pack['matrices'].get(s.label)!);
          assert.ok(p.y > -0.1 && p.y < 3.5 + (look?.D ?? 0) / 2 && p.length() < 11 + (look?.D ?? 0), name + ' ' + s.label + ' ' + p.toArray());
        }
      } finally {
        pack.dispose();
      }
    },
  );
}

function cartRun() {
  const r = newRecording(1, D('sandbox', []), SCENARIOS.sandbox);
  r.bodies.push({
    id: 'tower-1', kind: 'engine', type: 'tower', side: 'raid', slot: 0, born: 0,
    died: Infinity, parent: null, dims: ENGINE.tower.dims, cut: [false, false], frame: false,
  });
  for (let tick = 0; tick <= 90; tick += 3) {
    const xf = new Int16Array(STRIDE);
    xf.set([0, (QP * ENGINE.tower.dims[1]) / 2, 0, 0, 0, 0, QQ, 0, QS, QS + (tick >= 45 ? 4 * LOST : 0)]);
    r.frames.push({ xf, n: 1, tick });
  }
  r.events.push({ tick: 6, type: 'docked', id: 'tower-1', observed: '', pos: [0, 2.5, 3], contacts: [] });
  return r;
}

test('losing the front wheels lowers the bare axle without sinking the rear hubs', () => {
  const r = cartRun();
  for (const tower of [true, false]) {
    const y = tower ? 0.4 : 0.36, z = tower ? 0.792 : 1.2;
    const rear = new Vector3(0, y, -z), front = new Vector3(0, y, z);
    let prev = y;
    for (let t = 45; t < 83; t++) {
      const m = suspension(tower ? towerLook('tower') : undefined, r, 0, t);
      assert.ok(rear.clone().applyMatrix4(m).distanceTo(rear) < 1e-6);
      const h = front.clone().applyMatrix4(m).y;
      assert.ok(h >= 0.08 && h <= prev + 1e-6 && prev - h < 0.03);
      prev = h;
    }
    assert.ok(prev < 0.15);
    assert.ok(front.clone().applyMatrix4(suspension(tower ? towerLook('tower') : undefined, r, 0, 45)).equals(front));
  }
});

test('crew climb outside the rear deck, grip the rails, then step onto the platform', () => {
  const r = cartRun(), idx = indexOf(r), crossing = new TowerCrossing();
  const feet = new Vector3(0, 1.35, -0.74);
  assert.equal(crossing.step(r, idx, feet, 30), false);
  assert.ok(feet.z < -1.55);
  assert.ok(crossing.rail && Math.abs(crossing.rail.elements[14] - towerLook('tower').ladder.foot - towerLook('tower').ladder.lean * 2.86) < 0.001, 'his hands are on the ladder of the model');
  assert.equal(crossing.step(r, idx, feet.set(0, 2.54, 1.1), 30), true);
  assert.equal(crossing.rail, undefined);
  assert.ok(Math.abs(feet.y - 3.66) < 0.001);
});

test('a detached wheel lands on recorded masonry, falls when it breaks and stays above the floor on seeks', () => {
  const r = newRecording(2, D('sandbox', []), SCENARIOS.sandbox);
  const source = {
    id: 'ram-1', kind: 'engine' as const, type: 'ram' as const, side: 'raid' as const,
    slot: 0, born: 0, died: 0, parent: null, dims: ENGINE.ram.dims,
    cut: [false, false] as [boolean, boolean], frame: false,
  };
  r.bodies.push(source, {...source, slot: 1, id: 'stone-1', kind:'stone', type:'stone', dims:[4, 1, 4], died: 97});
  for (let tick = 0; tick <= 300; tick += 3) {
    const xf = new Int16Array(2*STRIDE);
    for (const i of [0,1]) xf.set([0, QP/2, 0, 0,0,0, QQ, 0,0, QS], i*STRIDE);
    r.frames.push({ tick, xf, n: 2 });
  }
  const original = JSON.stringify(r);
  const hull = Float32Array.from([-1,1].flatMap(x => [-1,1].flatMap(y => [-1,1].flatMap(z => [.1*x,.1*y,.1*z]))));
  const part = {label: 'wheel', bit: 4, size: new Vector3(.2,.2,.2), center: new Vector3(), hull};
  const fall = new Breakaway(R, [{part, initial: new Matrix4().makeTranslation(0,1.45,0), delay:0,
    velocity:new Vector3(), spin:new Vector3()}], 5, new Vector3(), new Vector3(), undefined, 0, {r, source, tick:0});
  const m = new Matrix4(), matrices = new Map([['wheel', m]]);
  const sample = (age: number) => {
    fall.pose(age, matrices);
    const point = new Vector3();
    let lowest = Infinity;
    for (let i=0; i<hull.length; i+=3) lowest = Math.min(lowest, point.fromArray(hull,i).applyMatrix4(m).y);
    return lowest;
  };
  try {
    const above = sample(83.5);
    assert.ok(above >= .995 && above < 1.04);
    assert.ok(sample(250) < .04);
    for (let i=0; i<210; i+=.75) assert.ok(sample(i) > -1e-6);
    assert.equal(sample(83.5), above);
    const resumed: Fragment[] = [];
    fall.resume(108, resumed);
    assert.ok(resumed[0].velocity!.y < 0);
    sample(108);
    assert.deepEqual(resumed[0].initial, m);
    assert.equal(JSON.stringify(r), original);
  } finally { fall.dispose(); }
});

test('the actual mason and troll sleeves rotate about an unstretched hinge with normalized weights', async () => {
  const {ActorBatch} = await import('../src/game/view/actors.ts');
  for (const name of ['mason', 'troll']) {
    const actor = new ActorBatch(), mesh = await asset('actors/'+name);
    try {
      actor['binds'] = mesh.userData.inverseBind.map((a: number[]) => new Matrix4().fromArray(a));
      for (const j of [0, 1]) {
        const fore = 3 + j*4;
        const bind = () => actor['binds'][fore].clone().invert();
        const wrist = new Vector3(0,-.255,0).applyMatrix4(bind());
        actor['sleeve'](mesh.geometry, actor['binds'], actor['hinges'], fore-1, j);
        assert.ok(wrist.distanceTo(new Vector3(0,-.255,0).applyMatrix4(bind())) < 1e-5);
        const { _bones, _blend } = mesh.geometry.attributes;
        let supported = 0;
        for (let i=0; i<_bones.count; i++) {
          if (_bones.getW(i) !== 16+j) continue;
          assert.ok(Math.abs(_blend.getX(i)+_blend.getY(i)+_blend.getZ(i)+_blend.getW(i)-1) < 1e-5);
          if (_blend.getW(i) > .95) supported++;
        }
        assert.ok(supported > 3);
        const pivot = new Vector3().setFromMatrixPosition(bind());
        actor.begin();
        actor.start(name);
        for (const bend of [-2.5,-1.5,-.1]) {
          actor.elbow(!j, new Matrix4().makeRotationX(bend), bend);
          const m = new Matrix4().fromArray(actor['poses'].value.image.data as Float32Array, (16+j)*16);
          assert.ok(pivot.clone().applyMatrix4(m).length() < 1e-5);
          const axes = new Vector3().setFromMatrixScale(m);
          assert.ok(Math.abs(axes.x-axes.y)+Math.abs(axes.y-axes.z) < 1e-5);
        }
      }
    } finally {actor.dispose(); mesh.geometry.dispose();}
  }
});
