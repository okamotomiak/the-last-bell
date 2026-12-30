// The Blender parts fit the game's existing pose sockets. Flatten the different
// finishes into vertex attributes to keep one draw per instanced part.
import * as THREE from 'three';
import { loader } from './gltf.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fxSmooth, S, type Surf } from './material.ts';
import type { Model } from './stonewatch.ts';

export type Retinue = Map<string, Model>;

export function prepareRetinue(scene: THREE.Object3D): Retinue {
  const models: Retinue = new Map();
  for (const node of scene.children) {
    const coat = ['torso', 'rags', 'surcoat', 'tabard', 'apron'].includes(node.name);
    const pieces: THREE.BufferGeometry[] = [];
    node.traverse(part => {
      if (!(part instanceof THREE.Mesh)) return;
      const mat = part.material;
      if (!(mat instanceof THREE.MeshStandardMaterial)) throw new Error('Invalid surface on ' + node.name);
      const [kind, , tint] = mat.name.split('_');
      const surf = S[kind as Surf];
      if (surf === undefined) throw new Error('Unknown finish ' + mat.name);
      const geo: THREE.BufferGeometry = part.geometry;
      const n = geo.attributes.position.count;
      const flags = new THREE.BufferAttribute(new Float32Array(n * 4), 4);
      const color = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
      for (let i = 0; i < n; i++) {
        flags.setXYZW(i, surf, coat ? 3 : node.name === 'ramLog' ? 2 : 1, tint === 'dye' ? 1 : 0, 0);
        color.setXYZ(i, mat.color.r, mat.color.g, mat.color.b);
      }
      geo.setAttribute('aS', flags);
      geo.setAttribute('aCol', color);
      geo.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      pieces.push(geo);
    });
    const geometry = mergeGeometries(pieces);
    if (!geometry || !geometry.index) throw new Error('Invalid part ' + node.name);
    geometry.addGroup(0, geometry.index.count, 0);
    models.set(node.name, { geometry, materials: [fxSmooth] });
  }
  return models;
}

/** What comes from public/kit/figures.glb: bodies, clothes and armour put together from parts, for whoever has no model of their own yet. */
export const FIGURES: ReadonlySet<string> = new Set('apron barrel beard braid brush cap claws crossbow cuisse deadHead fore fur gauntlet greatHelm greave hair haunch head helm hideSleeve hock hood jaw kettle mantle mask orcHead pauldron paw plume quilt rags rerebrace scarf shin skirt spaulder straw surcoat tabard thigh torso trollHead upper whiskers wolf'.split(' '));
let pack: Promise<Retinue> | undefined;
export function loadRetinue() {
  return pack ??= loader.loadAsync('/kit/figures.glb')
    .then(gltf => prepareRetinue(gltf.scene)).catch(error => {
      pack = undefined;
      throw error;
    });
}
