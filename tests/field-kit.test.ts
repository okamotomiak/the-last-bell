import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { pen } from '../src/game/view/batch.ts';
import { prepareKit } from '../src/game/view/field-kit.ts';
import { makeTies, Painter, pieceThing } from '../src/game/view/painter.ts';
import { benchArch, blank } from '../src/game/designer.ts';

import { BUILDINGS } from '../src/sim/model.ts';
import { World } from '../src/game/view/world.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';
import { QP, QQ, STRIDE, type SimEvent } from '../src/sim/tune.ts';
import type { Recording } from '../src/game/recording.ts';

async function readKit() {
  const bytes = await readFile(new URL('../public/field-kit.glb', import.meta.url));
  const globals = globalThis as Record<string, unknown>;
  const { self, createImageBitmap } = globals;
  try {
    globals.self = globalThis;
    globals.createImageBitmap = async (blob: Blob) => {
      assert.ok(blob.size > 0);
      return { width: 512, height: 512 };
    };
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(bytes).buffer, '');
    return prepareKit(gltf.scene);
  } finally {
    if (self === undefined) delete globals.self;
    else globals.self = self;
    if (createImageBitmap === undefined) delete globals.createImageBitmap;
    else globals.createImageBitmap = createImageBitmap;
  }
}
const kit = await readKit();

test('every imported piece has a render batch and late loading preserves pose and placement state', () => {
  const p = new Painter();
  const maps = [
    new World(SCENARIOS.lantern, true),
    new World(SCENARIOS.narrows, true),
    new World(SCENARIOS.sandbox, true),
  ];
  try {
    pen.reset();
    pen.ghost = 0.44;
    pen.wear = 0.72;
    p.engines.draw('ram', false, new Matrix4().makeTranslation(4, 0, 3), 0.65, 2, 0);
    const beam = p.engines['p'].ramLog.mesh;
    const pose = beam.instanceMatrix.array.slice();
    const state = beam.geometry.getAttribute('iB');
    p.installKit(kit);
    assert.equal(beam.geometry.getAttribute('iB'), state);
    assert.deepEqual(beam.instanceMatrix.array, pose);
    for (const world of maps) world.installKit(kit);
    assert.equal(new Set([...kit.values()].map((m) => m.materials[0].name)).size, 100);
    // a pit is shaped by the game itself, so that it can be a hole with stakes in it
    assert.ok(!kit.has('body_pitLid') && !kit.has('body_pitHole'));
    // and the broken end of a stone is made for the size of that stone
    assert.ok(!kit.has('body_broken'));
    // These maps are built stone by stone and place none of these; the campaign still uses some.
    const built = new Set(['land_dais', 'land_crag', 'land_coast', 'castle_step', 'castle_arch']);
    for (const [name, model] of kit) {
      if (built.has(name)) continue;
      const matched: Mesh[] = p.batches.map((b) => b.mesh).filter((mesh) => mesh.material === model.materials);
      for (const world of maps) {
        world.group.traverse((o) => {
          if (o instanceof Mesh && o.material === model.materials) matched.push(o);
        });
      }
      if (/^(land|castle)_/.test(name) || name === 'body_ringStone' || name === 'body_crenel')
        assert.ok(matched.length >= 1, name);
      else assert.equal(matched.length, 1, name);
      const g = matched[0].geometry;
      assert.equal(g.groups.length, 1, name);
      // all of the model, which stands first in the index: shorter lists for far away may follow it
      const whole = model.geometry.index!;
      assert.deepEqual([g.groups[0].start, g.groups[0].count], [0, whole.count], name);
      assert.deepEqual(Array.from(g.index!.array.slice(0, whole.count)), Array.from(whole.array), name);
      for (const key of ['position', 'normal', 'uv', 'aS', 'aOff', 'aCol']) {
        const attr = g.attributes[key];
        assert.equal(attr.count, g.attributes.position.count, name);
        assert.ok(attr.array.every(Number.isFinite), name + ' ' + key);
      }
    }
  } finally {
    for (const w of maps) w.dispose();
    p.dispose();
    pen.reset();
  }
});

test('shield handles fit the existing grip depths and leave space behind each board', () => {
  for (const [name, depth] of [
    ['heater', 0.115],
    ['round', 0.115],
    ['tower', 0.155],
  ] as const) {
    const pos = kit.get('person_' + name)!.geometry.attributes.position;
    let grip = 0;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getZ(i) + depth) < 0.022 && Math.abs(pos.getX(i)) < 0.025) grip++;
      if (Math.abs(pos.getX(i)) > 0.03) assert.ok(pos.getZ(i) > -depth + 0.065, name);
    }
    assert.ok(grip > 10, name);
  }
});

test('normalized kit preserves block joins, timber lengths and hinge extents', () => {
  for (const [name, bounds] of Object.entries({
    ashlar: [1, 1, 1],
    great: [1, 1, 1],
    post: [2, 1, 2],
    beam: [2, 1, 2],
    brace: [2, 1, 2],
    roller: [2, 1, 2],
    bridge: [2.42, 0.3, 3],
    gate: [2.26, 2.25, 0.26],
  })) {
    const geo = kit.get('body_' + name)!.geometry;
    geo.computeBoundingBox();
    const size = geo.boundingBox!.getSize(new Vector3());
    assert.ok(size.distanceTo(new Vector3(...bounds)) < 0.001, name);
  }
});

test('what rests on a deck, shield or block touches the wood or stone that is drawn', () => {
  const ray = new Raycaster(), skin = new MeshBasicMaterial({ side: DoubleSide });
  for (const [name, axis, side] of [
    ['deck', 1, 1], ['deck', 1, -1], ['merlon', 2, 1], ['merlon', 2, -1],
    ['ashlar', 1, 1], ['ashlar', 1, -1], ['great', 1, 1], ['great', 1, -1],
  ] as const) {
    const mesh = new Mesh(kit.get('body_' + name)!.geometry, skin), [a, b] = [0, 1, 2].filter((i) => i !== axis);
    const faces: number[] = [];
    for (let i = 0; i < 12; i++) for (let k = 0; k < 12; k++) {
      const from = new Vector3().setComponent(axis, side * 3), way = new Vector3().setComponent(axis, -side);
      from.setComponent(a, (i + 0.5) / 12 - 0.5).setComponent(b, (k + 0.5) / 12 - 0.5);
      ray.set(from, way);
      const hit = ray.intersectObject(mesh)[0];
      if (hit) faces.push(side * hit.point.getComponent(axis));
    }
    const middle = faces.sort((x, y) => x - y)[faces.length >> 1];
    assert.ok(Math.abs(middle - 0.5) < 0.06, `${name} ${side} is drawn at ${middle.toFixed(2)} of 0.5`);
  }
});

test('village skins preserve their staged height through construction, damage, fire and repair', () => {
  const p = new Painter();
  try {
    p.installKit(kit);
    for (const kind of BUILDINGS)
      for (const [built, wear, lit, expected] of [
        [0.4, 0, 0, .4],
        [1, 0, 0, 1],
        [1, 0.7, 0, .6],
        [1, .85, 1, .32],
        [1, 0.1, 1, 1],
      ] as const) {
        pen.reset();
        pen.wear = wear;
        const buildings = p.buildings;
        for (const b of buildings.all) b.begin();
        buildings.draw(
          kind,
          new Matrix4(),
          built,
          0,
          0,
          0.4,
          lit,
          false,
          () => {},
          () => {},
        );
        // Main's stockpile and barracks are modular. Fitting the other
        // seven skins must leave those two drawing their original batches.
        const modular = kind === 'pile' || kind === 'barracks';
        const fitted = buildings['finished'][kind], original = buildings['b'][kind];
        // A worn one that is cut into parts is drawn as what still stands of it.
        const ruins = buildings.ruins, left = built === 1 && wear >= .55 && ruins.has(kind) ? ruins.of[kind].left[wear >= .8 ? 1 : 0] : undefined;
        assert.equal(fitted.n, Number(!modular && !left), kind);
        if (left) assert.equal(left.n, 1, kind);
        assert.equal(!!left, built === 1 && wear >= .55 && !modular && kind !== 'farm', kind);
        assert.equal(original.n, Number(modular), kind);
        const skin = left ?? (modular ? original : fitted);
        assert.ok(Math.abs(skin.mesh.geometry.getAttribute('iB').getZ(0) + 200 - expected) < .0001, kind);
        assert.equal(buildings['l'].scaffold.n, Number(built < 1 && kind !== 'farm'));
      }
  } finally {
    p.dispose();
    pen.reset();
  }
});

test('a roofed tower releases one ring stone, loses its roof and rewinds even if the kit arrives late', () => {
  const world = new World(SCENARIOS.lantern, true);
  try {
    const c = world.castle!;
    const { bay, blocks } = c['spans'].find((s) => s.bay.kind === 'tower' && s.bay.boxes[0].roof)!;
    const ring = blocks.find((o) => o.role === 'ring')!;
    const count = c['radial'].n;
    const events = [
      {
        tick: 12,
        type: 'impact',
        id: 'stone',
        contacts: [],
        observed: 'impact',
        pos: [0, 0, 0],
        masonry: {
          index: bay.index,
          height: bay.crown,
          loose: [ring.key],
          cracked: [],
          wear: 0.45,
          roofLost: true,
        },
      },
    ] as SimEvent[];
    c.update(events, 20);
    world.installKit(kit);
    assert.equal(c['radial'].n, count - 1);
    const roof = c['skins'].get('roof')!;
    assert.equal(roof.n, 3);
    c.update(events, 0);
    assert.equal(c['radial'].n, count);
    assert.equal(roof.n, 4);
    c.update(events, 12);
    assert.equal(roof.n, 3);
    assert.equal(c['radial'].n, count - 1);
  } finally {
    world.dispose();
  }
});

test('fitted archers and wind-driven cloth retain the grip, string anchors and pinned edges', () => {
  const bow = kit.get('person_bow')!.geometry.attributes.position;
  for (const z of [-0.66, 0, 0.66]) {
    let distance = Infinity;
    for (let i = 0; i < bow.count; i++)
      distance = Math.min(
        distance,
        Math.hypot(bow.getX(i), bow.getY(i) - (z === 0 ? -0.07 : 0.13), bow.getZ(i) - z),
      );
    assert.ok(distance < 0.035, String(z));
  }
  for (const name of ['person_cape', 'person_banner', 'land_flag', 'land_raider', 'land_grass', 'land_pine']) {
    const a = kit.get(name)!.geometry.attributes.aS;
    const weights = Array.from({ length: a.count }, (_, i) => a.getW(i));
    assert.ok(Math.min(...weights) < 1e-5, name);
    assert.ok(Math.max(...weights) > 0.04, name);
  }
  assert.ok(kit.get('land_grass')!.geometry.index!.count <= 3 * 1600);
});

test('engine pivots, held loads, wheel counts and detached components match at every stage of the cycle', () => {
  const a = new Painter(),
    b = new Painter();
  try {
    b.installKit(kit);
    for (const engine of ['catapult', 'trebuchet', 'mangonel', 'ballista', 'ram', 'tower'] as const) {
      for (const progress of [0, 0.23, 0.46, 0.75, 1])
        for (const damage of [0, 1, 2, 4, 7]) {
          for (const painter of [a, b]) {
            pen.reset();
            for (const batch of painter.engines.all) batch.begin();
            painter.engines.draw(
              engine,
              engine === 'mangonel',
              new Matrix4().makeTranslation(1, 0, 2),
              progress,
              3,
              0.4,
              0.3,
              damage,
            );
          }
          const before = a.engines.all,
            after = b.engines.all;
          for (const [i, x] of before.entries()) {
            if (x === a.engines.cord) continue; // additional fitted counterweight ties
            const y = after[i];
            assert.equal(y.n, x.n, engine);
            if (x.n)
              assert.deepEqual(
                y.mesh.instanceMatrix.array.slice(0, x.n * 16),
                x.mesh.instanceMatrix.array.slice(0, x.n * 16),
                engine,
              );
          }
        }
    }
  } finally {
    a.dispose();
    b.dispose();
    pen.reset();
  }
});

test('a placement before the detailed grass loads still clears the same area', () => {
  const world = new World(SCENARIOS.sandbox, true);
  try {
    const first = world['tufts'][0];
    const pos = new Vector3().setFromMatrixPosition(first);
    world.groom([{ kind: 'stone', id: 'stone-1', x: pos.x, y: 0.25, z: pos.z, yaw: 0 }]);
    world.installKit(kit);
    const grass = world['detailedGrass']!;
    const blocked = grass.n;
    world.groom([]);
    assert.ok(grass.n > blocked);
    assert.ok(grass.n <= 85);
  } finally {
    world.dispose();
  }
});

test('a widened crossing keeps the staked brush only at its outer edges', () => {
  const painter = new Painter(), { tread, fascine, fascineEdge } = painter['b'];
  const draw = (vertical: boolean, wear: number, wide = false) => {
    const pieces = [-2, 0, 2].map((d, i) => ({
      kind: 'moat' as const, id: 'moat-' + i, x: vertical ? 0 : d, z: vertical ? d : 0,
      y: .03, yaw: 0, wear: d === 0 || wide ? wear : 0,
    }));
    const still = pieces.map(p => pieceThing(p));
    painter.setStill(still);
    painter.paint({ time: 0, dt: 1, tick: 0, rec: null, still, ghosts: [], blueprint: { ...blank(), pieces },
      ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
  };
  try {
    for (const vertical of [false, true]) {
      draw(vertical, .5);
      assert.equal(tread.n, 1);
      assert.equal(fascine.n, 0);
      const m = new Matrix4();
      tread.mesh.getMatrixAt(0, m);
      const grain = new Vector3(1, 0, 0).transformDirection(m);
      assert.ok(Math.abs(vertical ? grain.z : grain.x) > .999);
      assert.equal(fascineEdge.n, 2);
      draw(vertical, .5, true);
      assert.equal(tread.n, 3);
      assert.equal(fascineEdge.n, 2);
      draw(vertical, .4375);
      assert.equal(fascineEdge.n, 0);
      assert.equal(tread.n, 0);
      assert.ok(fascine.n > 0);
    }
  } finally { painter.dispose(); }
});

test('falling tower roofs draw only their current pose through pauses, rewinds and late loading', () => {
  const world = new World(SCENARIOS.lantern, true);
  try {
    const c = world.castle!;
    const towers = c['spans'].filter(s => s.bay.kind === 'tower' && s.bay.boxes[0].roof).slice(0, 2);
    const rec: Recording = {
      id: 1, blueprint: blank(), scenario: SCENARIOS.lantern, ended: true, result: null,
      events: [], notes: [], aims: [], shots: [], commands: [],
      bodies: towers.map(({ bay }, slot) => ({
        slot, id: 'roof-' + bay.index, parent: bay.id, kind: 'stone', dims: [3, 2, 3],
        born: 1 + slot * 3, died: 10, frame: false, cut: [false, false],
      })),
      frames: [0, 10].map(tick => {
        const xf = new Int16Array(STRIDE * 2);
        for (const slot of [0, 1]) {
          xf[slot * STRIDE + 1] = (12 - tick) * QP;
          xf[slot * STRIDE + 6] = QQ;
        }
        return { tick, n: 2, xf };
      }),
    };
    c.fall(rec, 1);
    const fallback = c['falling'].get(rec.bodies[0].id)!.mesh;
    assert.ok(fallback.visible);
    world.installKit(kit);
    const slate = c['slate']!.mesh;
    for (const tick of [1, 2, 2, 5, 9, 10, 0, 3]) {
      c.fall(rec, tick);
      const count = tick < 1 || tick >= 10 ? 0 : tick < 4 ? 1 : 2;
      assert.equal(slate.count, count);
      assert.equal(slate.visible, count > 0);
      if (count) assert.equal(slate.instanceMatrix.array[13], 12 - tick);
      assert.ok(!fallback.visible);
    }
    c.fall(null, 0);
    assert.equal(slate.count, 0);
  } finally { world.dispose(); }
});

test('arch feet on a wide walkway do not paint mortar plates over the floor', () => {
  const floor = blank();
  floor.pieces.push({ id: 'stone-1', kind: 'stone', x: 0, y: .25, z: 0, yaw: 0, cut: [5, .5, 2] });
  const { bp } = benchArch(floor, 0, 0, 0);
  if (typeof bp === 'string') assert.fail(bp);
  assert.ok(bp.fastenings.some(f => f.a === 'stone-1' || f.b === 'stone-1'));
  const beds = makeTies(bp, []).flatMap(t => t.parts).filter(t => t.shape === 'mortar');
  assert.equal(beds.length, 6);
  assert.ok(beds.every(p => p.host.startsWith('wedge-')));
});
