// One pack shared by the editor, battle and replay. All coordinates are local
// to the existing rigid bodies. The GLB never creates a collider or a clock.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { S, modelMaterial } from './material.ts';

const names = ['Ashlar', 'Wedge', 'Gate', 'WestPost', 'EastPost', 'Lintel', 'Bell', 'Clapper'] as const;
export type Model = { geometry: THREE.BufferGeometry; materials: THREE.MeshStandardMaterial[] };
export type Stonewatch = Record<(typeof names)[number], Model>;

const surfaces: Record<string, number> = {
  'Weathered limestone': S.stone,
  'Smoked oak': S.wood,
  Heartwood: S.wood,
  'Blackened iron': S.iron,
  'Burnished steel': S.iron,
  'Bright bronze': S.bronze,
  'Cast bronze': S.bronze,
};

// Keep material groups on a single instanced mesh so every surface follows
// the same transforms and the same wear, selection and fire attributes.
export function prepareModels(scene: THREE.Object3D): Stonewatch {
  const result = {} as Stonewatch;
  const patched = new Set<THREE.MeshStandardMaterial>();
  for (const name of names) {
    const node = scene.getObjectByName(name);
    if (!node) throw new Error('Missing castle model ' + name);
    const parts: THREE.BufferGeometry[] = [], materials: THREE.MeshStandardMaterial[] = [];
    node.traverse((mesh) => {
      if (!(mesh instanceof THREE.Mesh)) return;
      const mat = mesh.material;
      if (!(mat instanceof THREE.MeshStandardMaterial)) throw new Error('Expected one PBR material per primitive');
      if (!patched.has(mat)) {
        patched.add(mat);
        modelMaterial(mat);
      }
      const geo: THREE.BufferGeometry = mesh.geometry;
      const count = geo.attributes.position.count;
      const surf = surfaces[mat.name] ?? S.plain;
      const flags = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
      // Only masonry takes the per-block tint. The metalwork and timber
      // already have their own albedo, normal and roughness maps.
      const tint = surf === S.stone ? 1 : 0;
      for (let i = 0; i < count; i++) flags.setXYZW(i, surf, 1, tint, 0);
      geo.setAttribute('aS', flags);
      geo.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      geo.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(count * 3).fill(tint ? 6.8 : 1), 3));
      parts.push(geo);
      materials.push(mat);
    });
    const geometry = mergeGeometries(parts, true);
    if (!geometry) throw new Error('Invalid castle geometry ' + name);
    result[name] = { geometry, materials };
  }
  return result;
}

let pack: Promise<Stonewatch> | undefined;
export function loadStonewatch() {
  return pack ??= new GLTFLoader().loadAsync('/stonewatch.glb').then(gltf => prepareModels(gltf.scene)).catch(error => {
    pack = undefined;
    throw error;
  });
}
