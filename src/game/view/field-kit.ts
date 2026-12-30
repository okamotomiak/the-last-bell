// Individual Tripo meshes replace only the geometry of existing draw batches.
// All transforms, damage state, selection, animation and physics remain live.
import * as T from 'three';
import { wedgeGeo } from './shapes.ts';
import { Closeup, DETAILED_KIT } from './closeup.ts';
import { loader } from './gltf.ts';
import { Crowd, lists, solid } from './lod.ts';
import { cutMaterial, modelMaterial, S, woodMaterial } from './material.ts';
import { blockGeo, loadCut } from './cutStone.ts';
import { loadWood, TIMBER } from './timberSkin.ts';
import type { Retinue } from './retinue.ts';
import type { Batch } from './batch.ts';
import { LIMESTONE, stoneModel, type Model } from './stonewatch.ts';

// Cut stone keeps nothing of these models but the shape of the two that are no plain blocks.
const CUT: Record<string, { color: T.Color; tint?: number; block?: true }> = {
  body_ashlar: { color: new T.Color(0.64, 0.76, 0.96), block: true },
  body_great: { color: new T.Color(1.12, 1.04, 0.86), block: true },
  body_wedge: { color: new T.Color(0.96, 0.92, 0.86) },
  // as the castles they fall from
  body_crenel: { ...LIMESTONE, block: true }, body_ringStone: { ...LIMESTONE },
};
/** What the game shapes itself after all: a pit needs a real hole with stakes in it, and a lid one can see them through. */
const OURS = new Set(['body_pitLid', 'body_pitHole']);
export function prepareKit(scene: T.Object3D): Retinue {
  const kit: Retinue = new Map(); let wooden = false;
  const patched = new Set<T.MeshStandardMaterial>();
  for (const mesh of scene.children) {
    if (!(mesh instanceof T.Mesh) || !(mesh.material instanceof T.MeshStandardMaterial))
      throw Error('Invalid equipment mesh');
    const geo: T.BufferGeometry = mesh.geometry,
      mat = mesh.material;
    if (!geo.index || !mat.map || !geo.attributes.uv || kit.has(mesh.name))
      throw Error('Invalid equipment slot ' + mesh.name);
    const stone = CUT[mesh.name];
    if (stone) {
      // Keep the dressed stone material, but use the precise load-bearing
      // profile. An irregular replacement mesh leaves holes between stones.
      let shape = stone.block ? blockGeo() : geo;
      if (mesh.name === 'body_wedge') {
        shape = wedgeGeo();
        shape.deleteAttribute('aOff');
        const { position } = shape.attributes;
        const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2);
        for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) + .5, position.getY(i) + .5);
        shape.setAttribute('uv', uv);
        shape.setIndex(Array.from({ length: position.count }, (_, i) => i));
      }
      kit.set(mesh.name, stoneModel(shape, cutMaterial(mat.name, stone.color), stone.tint ?? 0));
      mat.map.dispose(); mat.dispose();
      continue;
    }
    if (OURS.has(mesh.name)) { mat.map.dispose(); mat.dispose(); continue; }
    if (TIMBER[mesh.name]) { wooden = true; mat.map.dispose(); mat.dispose(); continue; }
    if (!patched.has(mat)) {
      modelMaterial(mat);
      patched.add(mat);
    }
    const n = geo.attributes.position.count;
    const flags = new T.BufferAttribute(new Float32Array(n * 4), 4);
    const kind = ['boulder', 'throw-stone'].includes(mat.name)
      ? S.stone
      : ['ram-log', 'plank', 'merlon', 'post', 'beam', 'brace', 'gate-leaf', 'bridge-leaf'].includes(mat.name)
        ? S.wood
        : S.plain;
    const metal = ['lance','sword','longsword','spear','axe','hammer','mattock','chain','gear','caltrops','saw','heater','round','pavise','bolt','arrow','quarrel'].includes(mat.name);
    const leather = ['strap','quiver','boltcase','bag','flask','sling'].includes(mat.name);
    const timber = ['wheel','ramp','ladder-long','load','crate','barrel','winch','bow','mallet','club','arm','pulley','logroll','scaffold'].includes(mat.name);
    const pos = geo.attributes.position;
    // Fitted buildings have continuous walls. Store their local height for
    // the shared construction and break line in both render passes.
    const building = mesh.name.startsWith('town_');
    if (building) {
      geo.computeBoundingBox();
      mat.side = T.DoubleSide;
    }
    const box = geo.boundingBox;
    for (let i = 0; i < n; i++) {
      // The same per-vertex weights drive the normal and depth passes.
      const x = pos.getX(i),
        y = pos.getY(i);
      const grass = mat.name === 'grass',
        pine = mat.name === 'pine';
      const weight = grass
        ? Math.max(0, y) * 0.42
        : pine
          ? Math.max(0, y - 1) * 0.085
          : mat.name === 'cape'
            ? Math.max(0, -y) * 0.46
            : ['standard', 'flag', 'raiderflag'].includes(mat.name)
              ? Math.max(0, x)
              : 0;
      const surface =
        mesh.name === 'land_crag' || mesh.name === 'land_coast' ? S.cliff :
        grass || pine ? S.grass : mat.name === 'rubble' ? S.stone : kind;
      if (building && box) {
        const height = (y - box.min.y) / (box.max.y - box.min.y);
        flags.setXYZW(i, S.plain, 1, 0, -32 - height);
        continue;
      }
      flags.setXYZW(i, surface, mat.name === 'ram-log' ? 2 : surface !== S.plain ? 1 : metal ? -1 : leather ? .9 : timber ? 2 : 0, mat.name === 'bandage' ? 1 : 0, weight);
    }
    geo.setAttribute('aS', flags);
    geo.setAttribute('aCol', new T.BufferAttribute(new Float32Array(n * 3).fill(1.18), 3));
    geo.setAttribute('aOff', new T.BufferAttribute(new Float32Array(n * 3), 3));
    geo.addGroup(0, geo.index.count, 0);
    kit.set(mesh.name, { geometry: geo, materials: [mat] });
  }
  if (wooden) { const skin = woodMaterial('timber'); for (const [name, shape] of Object.entries(TIMBER)) kit.set(name, { geometry: shape(), materials: [skin] }); }
  return kit;
}

/** A list for a shape that has none: every corner in its turn. */
export const inOrder = (g: T.BufferGeometry) => Array.from({ length: g.attributes.position.count }, (_, i) => i);
/** Lighter and detailed models of a thing for everybody by how near they are, see lod.ts. */
export function level(batch: Batch, name: string) {
  batch.crowd?.dispose(); batch.crowd = undefined; if (typeof window === 'undefined') return; const crowd = batch.crowd = new Crowd(batch.mesh, solid(batch.mesh), DETAILED_KIT.has(name) ? { name: 'kit/' + name, free: f => { f.geometry.dispose(); f.map?.dispose(); }, fetch: async () => {
    const [gltf, l] = await Promise.all([loader.loadAsync('/campaign/detail/kit/' + name + '.glb'), lists('detail/kit', name)]), fine = prepareKit(gltf.scene).get(name); if (!fine) throw Error('Missing ' + name);
    // Only its shape and its picture: the rest is done to the light one already.
    const mat = fine.materials[0] as T.MeshStandardMaterial, { map } = mat; mat.dispose(); return { geometry: fine.geometry, map, lists: l };
  } } : undefined);
  void lists('kit', name).then(l => { if (batch.crowd === crowd) crowd.give(l); });
}
export function fitKit(kit: Retinue, prefix: string, batches: Record<string, Batch>, /** what else is done to a model of this kit */ looks?: (name: string, m: Model) => void) {
  for (const [key, batch] of Object.entries(batches)) {
    const name = prefix + '_' + key, model = kit.get(name);
    if (!model) continue;
    level(batch, name); batch.install(model); // in this order, or the batch makes shorter lists of its own
    if (!DETAILED_KIT.has(name)) continue;
    let worn = model;
    batch.near = new Closeup<Model>('kit/' + name, {
      now: () => worn, wear: m => batch.install(worn = m),
      make: scene => { const fine = prepareKit(scene).get(name); if (!fine) throw Error('Missing ' + name); if (looks) looks(name, fine); return fine; },
      free: m => { m.geometry.dispose(); for (const mat of m.materials) { (mat as T.MeshStandardMaterial).map?.dispose(); mat.dispose(); } },
    });
  }
}

/** What only the reinforcements carry. Fetched when the first of them is drawn, see scripts/pack-props.mjs. */
export const loadGear = () => gear ??= loader.loadAsync('/reinforce-kit.glb').then(gltf => prepareKit(gltf.scene)); let gear: Promise<Retinue> | undefined;
/** The lances of the relief knights and what they break into, and the spears of the griffin knights. Fetched when the first of them comes, see scripts/pack-lance.mjs. */
export const loadLances = () => lances ??= loader.loadAsync('/lance.glb').then(gltf => prepareKit(gltf.scene)).catch(error => { lances = undefined; throw error; }); let lances: Promise<Retinue> | undefined;
let pending: Promise<Retinue> | undefined;
export function loadKit() {
  return (pending ??= Promise.all([loader.loadAsync('/field-kit.glb'), loadCut(), loadWood()])
    .then(([gltf]) => prepareKit(gltf.scene))
    .catch((error) => {
      pending = undefined;
      throw error;
    }));
}
