// node --experimental-strip-types scripts/fit-ruins.ts
// Cuts the village models at the places in src/sim/ruinCells.ts and measures the box each part gets in the battle. Rewrites the table at the end of src/sim/ruins.ts.
import { readFileSync, writeFileSync } from 'node:fs';
import * as T from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CELLS, type CutKind } from '../src/sim/ruinCells.ts';
import { corners, within } from '../src/game/view/ruinArt.ts';

/** The boxes are smaller than the parts, thickness above all: parts that start out in one another would hold each other up, and nothing seems to float. */
const SNUG = [.9, .55, .92];
/** The kit without its pictures, which nothing here can read. */
export async function townModels(): Promise<Map<string, T.BufferGeometry>> {
  const file = readFileSync(new URL('../public/field-kit.glb', import.meta.url)), n = file.readUInt32LE(12), json = JSON.parse(file.subarray(20, 20 + n).toString());
  delete json.images; delete json.textures; for (const m of json.materials) m.pbrMetallicRoughness = {};
  const text = Buffer.from(JSON.stringify(json)), head = Buffer.concat([text, Buffer.alloc(-text.length & 3, 32)]), all = Buffer.concat([file.subarray(0, 20), head, file.subarray(20 + n)]); all.writeUInt32LE(all.length, 8); all.writeUInt32LE(head.length, 12);
  Object.assign(globalThis, { self: globalThis }); await MeshoptDecoder.ready;
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer, '');
  return new Map(gltf.scene.children.filter(m => m.name.startsWith('town_')).map(m => [m.name.slice(5), (m as T.Mesh).geometry]));
}
if (process.argv[1]?.endsWith('fit-ruins.ts')) {
  const table = new URL('../src/sim/ruins.ts', import.meta.url), lines: string[] = [], town = await townModels(), r = (x: number) => +x.toFixed(3) + 0;
  for (const kind of Object.keys(CELLS) as CutKind[]) {
    const tris = [...corners(town.get(kind)!)].flat(); lines.push(`  ${kind}: [`);
    for (const c of CELLS[kind]) {
      const pts = within(tris, c.planes).flat(), y = new T.Vector3(...c.flat).normalize(), x = new T.Vector3();
      // length along whatever of the ridge, the wall or the ground is square to its flat side
      x.set(0, 1, 0).cross(y); if (x.lengthSq() < .01) x.set(1, 0, 0); x.normalize(); const z = x.clone().cross(y), M = new T.Matrix4().makeBasis(x, y, z), q = new T.Quaternion().setFromRotationMatrix(M);
      const range = [x, y, z].map(a => { const l = pts.map(p => p[0] * a.x + p[1] * a.y + p[2] * a.z).sort((a, b) => a - b); return [l[Math.floor(l.length * .03)], l[Math.floor(l.length * .97)]]; });
      const mid = new T.Vector3(...range.map(([a, b]) => (a + b) / 2) as [number, number, number]).applyMatrix4(M), size = range.map(([a, b], i) => Math.max(.08, (b - a) * SNUG[i]));
      lines.push(`    { at: [${mid.toArray().map(r).join(', ')}], turn: [${q.toArray().map(x => +x.toFixed(4) + 0).join(', ')}], size: [${size.map(r).join(', ')}] }, // ${c.stage} ${c.fold}`);
    }
    lines.push('  ],');
  }
  const text = readFileSync(table, 'utf8'), head = 'export const RUINS: Record<CutKind, Ruin[]> = {'; writeFileSync(table, `${text.slice(0, text.indexOf(head) + head.length)}\n${lines.join('\n')}\n};\n`);
}
