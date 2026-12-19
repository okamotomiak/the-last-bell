import { Group } from 'three';
import { insert } from './inserts.js';
import { layers, retained } from './cues.js';
import { animals } from './wild.js';
import { create, loadWeather } from './rain.js';

// Shared character geometry belongs to the cached GLTF. Each cut owns its
// cloned skeletons, generated meshes and materials, including its drip pools.
function release(root) {
  root.removeFromParent();
  const owned = new Set();
  root.traverse((o) => {
    if (o.skeleton) owned.add(o.skeleton);
    if (o.isInstancedMesh) owned.add(o);
    if (o.userData.sharedAnimal) {
      if (o.userData.dark) owned.add(o.material);
      return;
    }
    if (o.geometry && !o.isSprite) owned.add(o.geometry);
    if (o.material) {
      owned.add(o.material);
      if (o.material.map) owned.add(o.material.map);
    }
  });
  for (const item of owned) item.dispose();
}

export function living(renderer, map, quality, refresh) {
  let current,
    slow = 0,
    last = 0;
  const rise = map.rivers.mesh.material.uniforms.rise;
  function clear() {
    const old = current;
    current = null;
    old?.storm?.dispose();
    for (const { group } of old?.wild ?? []) release(group);
    rise.value = -10;
  }
  function ready(id) {
    if (current?.id === id) return current?.pending;
    clear();
    if (!id) return;
    const state = (current = { id, wild: [] });
    const { animals: keys, weather } = layers(id);
    const requests = [];
    if (weather)
      requests.push(
        loadWeather().then((assets) => {
          if (current === state) Object.assign(state, { assets, weather });
        }),
      );
    for (const key of keys) {
      if (quality === 'low' && ['honey', 'candle', 'abbeyBee'].includes(key)) continue;
      const group = new Group();
      group.name = 'Wildlife ' + key;
      requests.push(
        animals(key, group, map, renderer)
          .then((tick) => {
            if (current !== state) {
              release(group);
              return;
            }
            state.wild.push({ key, group, tick });
          })
          .catch((error) => {
            release(group);
            throw error;
          }),
      );
    }
    state.pending = Promise.allSettled(requests).then((results) => {
      if (current !== state) return;
      // A hare can react to the low raven pass. Keep evaluation order
      // independent of the two models' download order.
      state.wild.sort((a, b) => keys.indexOf(a.key) - keys.indexOf(b.key));
      for (const r of results)
        if (r.status === 'rejected') console.warn('Optional cinematic layer unavailable', id, r.reason);
      if (results.length) refresh();
    });
    return state.pending;
  }
  function draw(f, take, scene, camera, clock, calm, paint) {
    ready(calm ? undefined : f.cue?.id);
    if (!current) return paint(false);
    if (!current.assets && !current.wild.length) return paint(false);
    const state = current,
      t = f.time;
    if (!f.paused && last && t > last && t - last < 0.25)
      slow = Math.max(0, Math.min(50, slow + (t - last > 0.063 ? 3 : -1)));
    last = t;
    const reduced = quality === 'low' || slow > 18;
    const { assets, weather, wild } = state;
    let storm, focus;
    const lens = [camera.position.clone(), camera.quaternion.clone(), camera.near, camera.fov];
    const distance = take?.distance;
    const resetLens = () => {
      camera.position.copy(lens[0]);
      camera.quaternion.copy(lens[1]);
      camera.near = lens[2];
      camera.fov = lens[3];
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      if (take) take.distance = distance;
    };
    try {
      focus = insert(state.id, t, (key) => key === weather || wild.some((item) => item.key === key), camera);
      if (focus && take) take.distance = focus;
      if (focus && scene === map.scene) {
        camera.updateMatrixWorld();
        map.rivers.cull(camera);
      }
      camera.updateMatrixWorld();
      if (assets && take?.ensemble) {
        if (state.scene !== scene) {
          state.storm?.dispose();
          state.storm = create(take, weather, renderer, assets, quality !== 'low', state.id);
          state.scene = scene;
        }
        storm = state.storm;
        storm.render(take, camera, t, f.progress, clock, reduced);
      }
      for (const { key, group, tick } of wild) {
        const age = key === 'flock' ? t - 3.25 : key === 'wings' ? t - 6.5 : t;
        if (age < 0 || (key === 'shade' && age > 4.2) || (key === 'cart' && age > 4.8)) continue;
        if (['honey', 'wings', 'candle'].includes(key) && camera.position.length() > 12) continue;
        if (group.parent !== scene) scene.add(group);
        group.visible = true;
        if (key === 'water' || key === 'millFish') {
          rise.value = age;
          map.rivers.mesh.material.uniforms.riseOffset.value.set(group.position.x, group.position.z);
        }
        tick(age, f.progress, scene, take);
      }
    } catch (error) {
      storm?.restore();
      resetLens();
      clear();
      current = { id: f.cue?.id, wild: [] };
      console.warn('Restoring base cinematic', error);
      return paint(false);
    }
    try {
      return paint(!!storm && !retained[weather], focus);
    } finally {
      for (const { group } of wild) group.visible = false;
      rise.value = -10;
      map.rivers.mesh.material.uniforms.riseOffset.value.set(0, 0);
      storm?.restore();
      resetLens();
    }
  }
  return { ready, draw, dispose: clear };
}
