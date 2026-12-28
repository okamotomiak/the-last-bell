import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BoxGeometry, Group, Mesh, Raycaster, Texture } from 'three';
import { CAMPAIGN, roadZ, routes } from '../src/sim/campaign.ts';
import { inRect } from '../src/sim/model.ts';
import { roadsides, wolfTrees, yardEdges, yardGrass } from '../src/game/view/roadsides.ts';
import { CHALLENGES, SCENARIOS } from '../src/sim/scenarios.ts';
import { newSurvival, survivalScenario } from '../src/sim/survival.ts';
import { heights, road } from '../src/game/campaign/land.js';
import { stonework, vergeBeds } from '../src/game/campaign/verges.js';
import { plantBeds, type Planting } from '../src/game/campaign/foliage.ts';
import { groundHeight } from '../src/game/view/world.ts';

test('Campaign beds stay outside the road, construction strip, moat, entry and engine positions', () => {
  for (const id of routes) {
    const s = CAMPAIGN[id];
    const before = JSON.stringify(s);
    const full = roadsides(s, true);
    const reduced = roadsides(s, false);
    assert.ok(reduced.length > 0 && reduced.length < full.length);
    assert.ok(
      full.some((b) => b.tile >= 8),
      id,
    );
    assert.deepEqual(full, roadsides(s, true));
    assert.equal(JSON.stringify(s), before);
    for (const bed of reduced) assert.ok(full.some((b) => b.x === bed.x && b.z === bed.z && b.tile === bed.tile));
    for (const { tile, x, y, z, w } of full) {
      if (tile < 4) continue;
      const pad = w / 2;
      assert.ok(Math.abs(z - roadZ) >= 1.16 + pad);
      assert.ok(![s.build, s.entry, ...(s.moats ?? [])].some((rect) => inRect(rect, x, z, pad)), id);
      assert.ok(!s.engines?.some((e) => Math.hypot(e.x - x, e.z - z) < 2.08 + pad));
      if (id === 'edrun-wolf' && y > 1) {
        assert.ok(s.terrain.some(({ c, h }) => Math.abs(x - c[0]) + pad < h[0] &&
          Math.abs(z - c[2]) + pad < h[2] && Math.abs(y - c[1] - h[1]) < 0.04));
        continue;
      }
      assert.ok(!s.terrain.some((b) => Math.abs(x - b.c[0]) < b.h[0] + pad && Math.abs(z - b.c[2]) < b.h[2] + pad));
    }
  }
  assert.deepEqual(roadsides({ ...CAMPAIGN[routes[0]], id: 'other' }, true), []);
});

test('Wildflowers leave the route clear and the fire only changes the fields', () => {
  const { h } = heights();
  const before: Planting[][] = vergeBeds(h, false, 2);
  const low: Planting[][] = vergeBeds(h, true, 2);
  const after: Planting[][] = vergeBeds(h, false, 3);
  assert.equal(before.length, 5);
  for (const [i, area] of before.entries()) {
    assert.ok(low[i].length > 0 && low[i].length < area.length);
    if (i !== 2) assert.deepEqual(after[i], area);
    for (const { x, z, tile } of area) {
      assert.ok(road(x, z) >= 0.61 && h(x, z) >= 0.022);
      assert.ok(tile >= 4 && tile < 16);
      assert.ok(!(x > -33.5 && x < -26.5 && z > 8.34 && z < 10));
    }
  }
  assert.ok(before[2].some((b) => b.tile === 9));
  assert.ok(!after[2].some((b) => b.tile === 9));
  assert.ok(after[2].some((b) => b.tile === 11));
  assert.ok(after[2].length < before[2].length);
  assert.ok(stonework(true).length > stonework(false).length);
});

test('Ledge ivy hugs the installed surface and the shared texture survives disposal', () => {
  const rock = new BoxGeometry();
  const mission = CAMPAIGN['edrun-abbey'];
  const beds = roadsides(mission, true, rock).filter((b) => b.face);
  assert.ok(beds.length >= 2);
  const parent = new Group(),
    texture = new Texture();
  let disposed = false;
  texture.addEventListener('dispose', () => {
    disposed = true;
  });
  const meadow = plantBeds(parent, beds, texture);
  assert.equal(parent.children.length, 1);
  const mesh = parent.children[0] as Mesh;
  const xyz = mesh.geometry.getAttribute('position');
  // the front of the stone it grows on, plus the small gap that keeps the leaves clear of it
  const fronts = mission.terrain.map(({ c, h }) => c[2] + h[2] + 0.035);
  for (let i = 0; i < xyz.count; i++) assert.ok(fronts.some((z) => Math.abs(xyz.getZ(i) - z) < 0.001));
  const uv = mesh.geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) assert.ok(uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1);
  assert.deepEqual(new Raycaster().intersectObject(parent), []);
  meadow.tick(1, false);
  assert.equal(mesh.visible, false);
  meadow.tick(0);
  assert.equal(mesh.visible, true);
  meadow.dispose();
  assert.equal(parent.children.length, 0);
  assert.equal(disposed, false);
  rock.dispose();
  texture.dispose();
});

test('The optional campaign texture ships as one size-limited WebP', () => {
  const bytes = readFileSync(new URL('../public/campaign/verges.webp', import.meta.url));
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  assert.ok(bytes.length < 1.5 * 1024 * 1024);
});

test('Wolf Road pines sit on the stone shelves and leave the braziers clear', () => {
  const s = CAMPAIGN['edrun-wolf'];
  const trees = wolfTrees(s);
  assert.equal(trees.length, 12);
  assert.ok(roadsides(s, false).some((p) => p.tile >= 4 && p.y > 1));
  assert.deepEqual(wolfTrees(CAMPAIGN['edrun-stair']), []);
  for (const { elements } of trees) {
    const [x, y, z] = elements.slice(12);
    assert.ok(s.terrain.some(({ c, h }) =>
      Math.abs(x - c[0]) < h[0] - 0.35 && Math.abs(z - c[2]) < h[2] - 0.35 &&
      Math.abs(y - c[1] - h[1]) < 0.1));
    assert.ok(Math.hypot(Math.abs(x) - 6.21, z - 1.68) > 1.35);
  }
});

test('every other yard is planted too, clear of the building ground, moats, bell, raiders and engines', () => {
  const yards = [...CHALLENGES.map((c) => (typeof c === 'string' ? SCENARIOS[c] : c)), SCENARIOS.sandbox, survivalScenario(newSurvival('normal', 7))];
  assert.ok(yards.length > 10);
  for (const s of yards) {
    const full = yardEdges(s, true), light = yardEdges(s, false), grass = yardGrass(s, true, () => 0);
    if (s.land === 'sea') { // no hedges by the water, and turf only on the headland of Lantern Hill
      assert.equal(full.length, 0);
      if (s.id !== 'lantern') { assert.equal(grass.length, 0); continue; }
      assert.ok(grass.every((b) => groundHeight(s, b.x, b.z) > -0.05), 'dry land');
    }
    if (s.convoy) continue;
    if (s.land !== 'sea') assert.ok(light.length > 0 && light.length < full.length, s.id);
    assert.ok(grass.length > 0 && grass.length < 6000, s.id + ' ' + grass.length);
    for (const { x, z, pad, y } of [...full.map((b) => ({ ...b, pad: b.w / 2 })), ...grass.map((b) => ({ ...b, pad: 0.35 }))]) {
      assert.ok(!inRect(s.build, x, z, pad), s.id);
      if (y > 1) continue; // turf on a ledge
      assert.ok(![s.entry, ...(s.moats ?? [])].some((m) => inRect(m, x, z, pad)), s.id);
      assert.ok(Math.hypot(x - s.bell[0], z - s.bell[2]) > s.ring + 0.7, s.id);
      assert.ok(!s.engines?.some((e) => Math.hypot(e.x - x, e.z - z) < 2.08 + pad), s.id);
      assert.ok(!s.terrain.some((b) => Math.abs(x - b.c[0]) < b.h[0] + Math.min(0.3, pad) && Math.abs(z - b.c[2]) < b.h[2] + Math.min(0.3, pad)), s.id);
    }
  }
});
