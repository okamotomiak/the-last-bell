// One pack shared by the editor, battle and replay. All coordinates are local
// to the existing rigid bodies. The GLB never creates a collider or a clock.
import * as THREE from 'three';
import { loader } from './gltf.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { S, cutMaterial, modelMaterial } from './material.ts';
import { BLOCK, blockGeo, loadCut } from './cutStone.ts';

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

/** A model of cut stone. `tint`: its colour comes from whoever draws it, on top of the colour of the material. */
export function stoneModel(geometry: THREE.BufferGeometry, material: THREE.MeshStandardMaterial, tint: number): Model {
  const n = geometry.attributes.position.count, put = (k: string, a: Float32Array, size: number) => geometry.setAttribute(k, new THREE.BufferAttribute(a, size));
  const block = !!geometry.attributes.aOff, flags = new Float32Array(n * 4); for (let i = 0; i < n; i++) flags.set([S.stone, block ? BLOCK : 1, tint ? 1 : 0, 0], i * 4);
  put('aS', flags, 4); put('aCol', new Float32Array(n * 3).fill(tint || 1), 3); if (!block) put('aOff', new Float32Array(n * 3), 3);
  geometry.clearGroups(); geometry.addGroup(0, geometry.index!.count, 0); return { geometry, materials: [material] };
}
/** The stone of the ready-made castles, tinted by the land they stand on. */
export const LIMESTONE = { color: new THREE.Color(0.25, 0.295, 0.325), tint: 8 };

// Keep material groups on a single instanced mesh so every surface follows
// the same transforms and the same wear, selection and fire attributes.
export function prepareModels(scene: THREE.Object3D): Stonewatch {
  const models = prepareParts(scene, names), stone = cutMaterial('Weathered limestone', LIMESTONE.color);
  models.Ashlar = stoneModel(blockGeo(), stone, LIMESTONE.tint); models.Wedge = stoneModel(models.Wedge.geometry, stone, LIMESTONE.tint);
  return models;
}
function prepareParts<K extends string>(scene: THREE.Object3D, names: readonly K[]) {
  const result = {} as Record<K,Model>;
  const patched = new Set<THREE.MeshStandardMaterial>();
  for (const name of names) {
    const node = scene.getObjectByName(name);
    if (!node) throw new Error('Missing model ' + name);
    const parts: THREE.BufferGeometry[] = [], materials: THREE.MeshStandardMaterial[] = [];
    node.traverse((mesh) => {
      if (!(mesh instanceof THREE.Mesh)) return;
      const mat = mesh.material;
      if (!(mat instanceof THREE.MeshStandardMaterial)) throw new Error('Expected one PBR material per primitive');
      if (!patched.has(mat)) {
        patched.add(mat);
        if (String(name)==='Barrel') mat.side=THREE.DoubleSide;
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
    if (!geometry) throw new Error('Invalid geometry ' + name);
    result[name] = { geometry, materials };
  }
  return result;
}

// A sixth of the source mesh keeps the curved staves and broken
// iron hoops visible even when the pieces are tumbling independently.
let stave: Model | undefined;
export function barrelStave(model:Model):Model {
  if (stave) return stave;
  const geo=model.geometry.clone();
  const pos=geo.getAttribute('position'), index=geo.index;
  const indices:number[]=[];
  for(let i=0;i<(index?.count??pos.count);i+=3){
    const a=index?.getX(i)??i, b=index?.getX(i+1)??i+1, c=index?.getX(i+2)??i+2;
    const x=pos.getX(a)+pos.getX(b)+pos.getX(c);
    const z=pos.getZ(a)+pos.getZ(b)+pos.getZ(c);
    if(Math.abs(x)<z*Math.tan(Math.PI/6))indices.push(a,b,c);
  }
  geo.setIndex(indices);
  geo.clearGroups();
  geo.addGroup(0,indices.length,0);
  geo.applyMatrix4(new THREE.Matrix4().set(0,1,0,0, 0,0,-1,.345, -1,0,0,0, 0,0,0,1));
  return stave={geometry:geo,materials:model.materials};
}
const workshop = ['Wheel','Barrel','Bow'] as const;
const cache = new Map<string, Promise<Model>>();
export function loadWorkshop(install:(name:typeof workshop[number],model:Model)=>void) {
  for (const name of workshop) {
    let request = cache.get(name);
    if (!request) {
      request = loader.loadAsync('/workshop/'+name+'.glb').then(({scene})=>prepareParts(scene,[name])[name]);
      cache.set(name,request);
    }
    request.then(model=>install(name,model)).catch(error=>{
      cache.delete(name);
      console.warn('Using built-in workshop mesh',name,error);
    });
  }
}

const trolleyParts = ['Trolley','Flatbed','Planks','CartWheel','Caster'] as const;
type CartPack = Record<(typeof trolleyParts)[number], Model>;
let cartPack: Promise<CartPack> | undefined;
export function loadCart() {
  return cartPack ??= loader.loadAsync('/workshop/Trolley.glb')
    .then(({scene}) => prepareParts(scene, trolleyParts))
    .catch(error => { cartPack = undefined; throw error; });
}

let pack: Promise<Stonewatch> | undefined;
export function loadStonewatch() {
  return pack ??= Promise.all([loader.loadAsync('/stonewatch.glb'), loadCut()]).then(([gltf]) => prepareModels(gltf.scene)).catch(error => {
    pack = undefined;
    throw error;
  });
}
