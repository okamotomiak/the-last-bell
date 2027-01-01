// order.mjs file corners: puts triangles and corners in an order that packs small. Reads and writes 32-bit numbers: the corners of each triangle, then the new place of each corner.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { MeshoptEncoder } = createRequire(process.cwd() + '/')('meshoptimizer');
await MeshoptEncoder.ready;
const [file] = process.argv.slice(2), idx = new Uint32Array(Uint8Array.from(readFileSync(file)).buffer), [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, true);
writeFileSync(file, Buffer.concat([Buffer.from(idx.buffer), Buffer.from(remap.buffer)])); console.log(unique, 'corners in use');
