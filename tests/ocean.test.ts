import assert from 'node:assert/strict';
import test from 'node:test';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { offshore } from '../src/game/coast.ts';
import { siegeScenario, SIEGE0 } from '../src/game/siege.ts';
import { banksOf, waterSurface } from '../src/game/view/water.ts';
import { SKY } from '../src/game/view/world.ts';
import { MOAT } from '../src/sim/model.ts';
import { SCENARIOS } from '../src/sim/scenarios.ts';

test('the sea, tributaries and moat stay distinct at all three detail levels', () => {
  const wet = Object.values(SCENARIOS).filter(s => s.land === 'sea' || s.moats?.length);
  assert.deepEqual(wet.map(s => s.id).sort(), ['column','edrun-bridge','edrun-eyrie','edrun-ford','edrun-harl','edrun-keep','edrun-mill','edrun-moor','gauntlet','lantern','ledge','moat']);
  wet.push(siegeScenario({ ...SIEGE0, moat: true, large: true }));
  for (const s of wet) {
    let previous = Infinity;
    const copy = structuredClone(s);
    for (const quality of ['high','medium','low'] as const) {
      const water = waterSurface(s, banksOf(s.moats ?? []), SKY.day, quality);
      try {
        const { mesh } = water;
        assert.equal(mesh.name, 'Water • ' + (s.land === 'sea' ? 'sea' : s.convoy ? 'river' : 'moat'));
        assert.equal(mesh.position.y, MOAT.water);
        assert.equal(mesh instanceof Reflector, quality !== 'low');
        if (mesh instanceof Reflector) assert.equal(mesh.getRenderTarget().width, quality === 'high' ? 640 : 320);
        const g = mesh.geometry;
        assert.ok(g.index!.count < previous);
        previous = g.index!.count;
        g.computeBoundingBox();
        const { min, max } = g.boundingBox!;
        assert.deepEqual([min.z,max.z],[0,0]);
        assert.equal(+min.x.toFixed(4), s.land === 'sea' ? -260 : Math.min(...s.moats!.map(m => m.x0)));
        assert.equal(+max.x.toFixed(4), s.land === 'sea' ? 260 : Math.max(...s.moats!.map(m => m.x1)));
        const material = mesh.material as import('three').ShaderMaterial;
        water.time.value = 7.125;
        assert.equal(material.uniforms.uTime.value, 7.125);
        assert.equal(material.uniforms.baked.value, 0);
      } finally { water.dispose(); }
    }
    assert.deepEqual(s,copy);
  }
});

test('the sea wash stops at the shelves, raised approach and far headland', () => {
  const {yard} = SCENARIOS.lantern;
  for (const [x,z] of [[0,0],[0,51],[24,3],[40,102]]) assert.ok(offshore(yard,x,z) < 0);
  for (const [x,z] of [[30,4],[-30,4],[0,-43],[17,46]]) assert.ok(offshore(yard,x,z) > 0);
});

test('the two defence currents follow their own banks and reset contacts when replay seeks back', () => {
  for (const [id, speed, depth] of [['edrun-ford', .11, .60], ['edrun-mill', -.28, 1.05]] as const) {
    const s = SCENARIOS[id];
    const water = waterSurface(s, banksOf(s.moats!), SKY.day, 'high');
    try {
      const mat = water.mesh.material as import('three').ShaderMaterial;
      assert.equal(mat.name, 'LakeRiverWater');
      assert.deepEqual(mat.uniforms.reach.value.toArray(), [speed, depth]);
      const ripples = new Float32Array(16);
      ripples.set([3, 2, .4, 1]);
      water.update(12, { ripples, rippleCount: 1 });
      assert.equal(mat.uniforms.hitCount.value, 1);
      assert.equal(mat.uniforms.hits.value, ripples);
      water.update(0, { ripples, rippleCount: 0 });
      assert.equal(mat.uniforms.hitCount.value, 0);
      assert.equal(mat.uniforms.uTime.value, 0);
    } finally { water.dispose(); }
  }
});
