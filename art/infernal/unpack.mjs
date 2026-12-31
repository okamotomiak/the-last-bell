// Writes a unit of the Host as plain numbers, to build a skeleton on: node art/infernal/unpack.mjs imp  ->  build/infernal/imp.json
// p, n, uv, idx as flat lists. joints: [name, parent, x, y, z] in the order of the file. bones and blend: four a corner.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
globalThis.self = globalThis;
mkdirSync('build/infernal', { recursive: true });
for (const kind of process.argv.slice(2)) {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(readFileSync(`public/actors/${kind}.glb`)).buffer, '');
  const mesh = gltf.scene.children[0], pivots = mesh.userData.pivots && JSON.parse(mesh.userData.pivots), g = mesh.geometry.attributes, n = g.position.count;
  if (!pivots) throw new Error(kind + ' already has a skeleton. Take the one without from the branch infernal-host.');
  const flat = a => Array.from({ length: n * a.itemSize }, (_, i) => +a.getComponent(Math.floor(i / a.itemSize), i % a.itemSize).toFixed(6)), bones = [], blend = [];
  if (g._bones) { bones.push(...flat(g._bones)); blend.push(...flat(g._blend)); } else for (let i = 0; i < n; i++) { const m = g._mix.getX(i); bones.push(g._joint.getX(i), g._second.getX(i), 0, 0); blend.push(+(1 - m).toFixed(5), +m.toFixed(5), 0, 0); }
  const names = Object.keys(pivots);
  writeFileSync(`build/infernal/${kind}.json`, JSON.stringify({ kind, joints: names.map(k => [k, pivots[k][0] || null, ...pivots[k][1]]), p: flat(g.position), n: flat(g.normal), uv: flat(g.uv), idx: [...mesh.geometry.index.array], bones, blend }));
  console.log(kind, n, 'corners', mesh.geometry.index.count / 3, 'triangles', names.join(' '));
}
