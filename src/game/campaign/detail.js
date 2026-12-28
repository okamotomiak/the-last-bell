// Campaign-only optional assets. The map and the playable yards always keep
// their own meshes. Queue in speaking order, and pin a cast for each set.
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { roadCast, validRig } from './leads.js';

const stops = [
  [],
  ['Aldwyn', 'Teodor', 'Varen', 'Ilse', 'Brannoc', 'Guard', 'Sentry', 'Hedda', 'Tam'],
  ['Teodor', 'Hedda', 'Brannoc'],
  ['Brannoc', 'Tam', 'Teodor', 'Varen', 'Mardek'],
  ['Teodor', 'Brannoc'],
  [],
  ['Teodor','Brannoc','Tam'],['Teodor','Brannoc','Varen','Mardek','Ilse'],
  ['Brannoc','Teodor','Hedda'],['Teodor','Brannoc'],['Tam','Brannoc','Hedda','Teodor'],
  ['Brannoc','Teodor','Hedda','Mardek','Varen','Ilse'],['Teodor','Brannoc','Ilse','Hedda','Varen'],
  ['Teodor','Varen','Brannoc','Ilse','Hedda'],['Hedda','Brannoc'],['Teodor'],
  ['Brannoc','Teodor','Tam','Hedda'],['Teodor','Brannoc'],['Brannoc','Teodor']
];
const extras = { Guard: 'footman', Sentry: 'guard', Hedda: 'goodwife', Tam: 'villager' };

function release(mesh) {
  mesh.geometry.dispose();
  const map = mesh.material.map;
  map?.dispose();
  map?.image?.close?.();
  mesh.material.dispose();
}

// Include the recalled sayings and silent countershots.
export function castAt(stop) {
  return [...(roadCast[stop] ?? []), ...(stops[stop] ?? []),
    ...((stop >= 6 && stop <= 13) || stop >= 16 ? ['Aldwyn'] : []),
    ...([7,13].includes(stop) ? ['Guard'] : [])];
}

export function capable(quality, nav) {
  return (
    quality === 'high' &&
    !nav.connection?.saveData &&
    !['2g', 'slow-2g'].includes(nav.connection?.effectiveType) &&
    (nav.deviceMemory ?? 8) >= 4 &&
    (nav.hardwareConcurrency ?? 8) >= 4
  );
}

export function detailLibrary(enabled, loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), request = fetch) {
  const ready = {};
  let wanted = new Set();
  const pending = new Map();
  let sequence = 0;
  function preload(stop) {
    if (!enabled) return;
    const token = ++sequence;
    const queue = castAt(stop);
    wanted = new Set(queue);
    for (const [name, controller] of pending) if (!wanted.has(name)) controller.abort();
    for (const name of Object.keys(ready))
      if (!wanted.has(name)) {
        release(ready[name]);
        delete ready[name];
      }
    const next = queue.values();
    async function worker() {
      for (const name of next) {
        if (token !== sequence) return;
        if (ready[name] || (pending.has(name) && !pending.get(name).signal.aborted)) continue;
        const controller = new AbortController();
        pending.set(name, controller);
        const file = extras[name] || name.toLowerCase();
        try {
          const response = await request('/campaign/detail/' + file + '.glb', {
            signal: controller.signal,
            priority: 'low',
          });
          if (!response.ok) continue;
          const gltf = await loader.parseAsync(await response.arrayBuffer(), '');
          const mesh = gltf.scene.children[0];
          if (
            !validRig(mesh, file, !!extras[name]) ||
            controller.signal.aborted ||
            !wanted.has(name) ||
            mesh.material.map.image?.width !== 2048 ||
            mesh.material.map.image?.height !== 2048
          ) {
            if (mesh?.isMesh) release(mesh);
            continue;
          }
          mesh.material.map.anisotropy = 8;
          ready[name] = mesh;
        } catch {
          // A cancelled download or a stale export leaves the standard cast in place.
        } finally {
          if (controller === pending.get(name)) pending.delete(name);
        }
      }
    }
    return Promise.all([worker(), worker()]);
  }
  return { preload, ready, dispose: () => preload(0) };
}
