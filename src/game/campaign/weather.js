import {loadObject,objectList} from './objectKit.js';
import { castAt } from './detail.js';
import { loadPortrait } from './portrait.js';
import { loadWeave, weaveList } from './weave.js';
import * as T from 'three';
import { decodeLocks } from './flow.js';
import { blaze } from './blaze.js';
import { verges } from './road.js';

// Optional scenic data belongs to a single trip through the campaign map.
// Never block the map, speech or a battle on a missing texture or binding.
export function wardrobe(dense) {
  const assets = {},
    pending = new Map(),
    controller = new AbortController();
  const base = '/campaign/cinema/';
  const loader = new T.TextureLoader();
  const heads = [
    [],
    ['Aldwyn', 'Varen', 'Ilse', 'Brannoc'],
    ['Brannoc'],
    ['Brannoc', 'Mardek', 'Varen'],
    ['Brannoc'],
    [],
  ];
  const { signal } = controller;
  function load(key, run) {
    if (!pending.has(key))
      pending.set(
        key,
        run()
          .then((value) => {
            if (signal.aborted) value.dispose?.();
            else assets[key] = value;
          })
          .catch(() => pending.delete(key)),
      );
    return pending.get(key);
  }
  function locks(key) {
    return load(key, async () => {
      const response = await fetch(base + key.toLowerCase() + '.bin', { signal });
      if (!response.ok) throw Error('Missing attachment data');
      return decodeLocks(await response.arrayBuffer(), key !== 'locks');
    });
  }
  function texture(key) {
    return load(key, async () => {
      const tex = await loader.loadAsync(base + key + '.webp');
      if (key === 'verge' || key === 'ruts') tex.colorSpace = T.SRGBColorSpace;
      if (key === 'wool') tex.wrapS = tex.wrapT = T.RepeatWrapping;
      if (key === 'fire' || key === 'smoke') {
        tex.generateMipmaps = false;
        tex.minFilter = T.LinearFilter;
      }
      return tex;
    });
  }
  function preload(stop) {
    const loads = weaveList(stop, dense).map(key => load(key, () => loadWeave(key, signal, loader)));
    if (dense) for (const key of objectList(stop))
      loads.push(load('prop_'+key, () => loadObject(key,signal,loader)));
    if (dense && castAt(stop).length) {
      for (const key of ['iris0','iris1','iris2', ...castAt(stop)]) {
        loads.push(load(key.startsWith('iris') ? key : 'face'+key, () => loadPortrait(key, signal, loader)));
      }
    }
    if (stop === 3) loads.push(...['fire', 'smoke', 'verge', 'ruts'].map(texture));
    if (stop >= 6) loads.push(texture('fire'), ...(dense ? [texture('smoke')] : []));
    if (stop > 0 && stop !== 5) {
      if (dense || stop === 3 || stop === 11) loads.push(locks('locks'));
      if (dense) loads.push(texture('wool'), ...(heads[stop] ?? ['Varen','Ilse','Brannoc','Mardek']).map(locks));
    }
    return Promise.all(loads);
  }
  return {
    assets,
    preload,
    dispose() {
      controller.abort();
      for (const item of Object.values(assets)) item.dispose?.();
    },
  };
}

// An establishing shot can have no actors. Use the same cue and clock
// there as in conversation, restoring daylight on a skip, replay or cut.
export function fieldWeather(map, assets) {
  let fire,
    road,
    id = '',
    clock = 0;
  function cue(next, seconds) {
    id = next;
    clock = seconds;
    const burning = id.startsWith('3b'),
      trail = id.startsWith('3e0-');
    if (burning && !fire && assets.fire && assets.smoke) fire = blaze(map, assets.fire, assets.smoke);
    if (trail && !road && assets.verge && assets.ruts) road = verges(map, assets.verge, assets.ruts);
    fire?.enable(burning);
    road?.enable(trail);
  }
  return {
    assets,
    cue,
    update(camera) {
      if (id.startsWith('3b')) fire?.tick(clock, camera, id === '3b0-0');
      if (id.startsWith('3e0-')) road?.tick(clock);
    },
    dispose() {
      fire?.dispose();
      road?.dispose();
    },
  };
}
