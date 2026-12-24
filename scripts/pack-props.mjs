// node scripts/pack-props.mjs <folder with pick.glb hook.glb staff.glb>
// Turns the three hand tools of the reinforcements to lie like the other weapons, handle along z and working edge towards -y with the
// grip at the origin, thins them out and writes public/reinforce-kit.glb. The bell of the staff is a part of its own: it swings.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import * as T from 'three';
import { read } from '../art/tripo-source.mjs';

const V = (...a) => new T.Vector3(...a);
/** Two places on the handle, one on the side of the edge, where along the handle the first of them goes, metres per unit. The material names pick the shine. */
const TOOLS = {
  pick: { from: V(.096, .034, .466), to: V(.027, .568, -.356), edge: V(-.159, .76, -.233), at: -.3, scale: .98, tris: 900, px: 256, metal: 'mattock' },
  hook: { from: V(0, .13, .178), to: V(0, .72, -.08), edge: V(0, .45, -.446), at: 0, scale: .3, tris: 700, px: 256, metal: 'mattock' },
  staff: { from: V(0, 0, .01), to: V(0, 1, .01), edge: V(0, .87, -.036), at: -1.02, scale: 1.86, tris: 1500, px: 512, metal: 'staff', part: p => p.y > .815 && p.y < .925 && p.z < .004, hang: V(0, .925, -.03) },
};
await MeshoptSimplifier.ready;
const folder = process.argv[2], out = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], bufferViews: [], accessors: [], images: [], textures: [], materials: [] }, chunks = []; let size = 0;
const view = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = Buffer.alloc(-b.length & 3); chunks.push(b, pad); out.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: b.length }); size += b.length + pad.length; return out.bufferViews.length - 1; };
const accessor = (a, n, more) => out.accessors.push({ bufferView: view(a), componentType: a instanceof Float32Array ? 5126 : 5123, count: a.length / n, type: n === 1 ? 'SCALAR' : 'VEC' + n, ...more }) - 1;
for (const [name, K] of Object.entries(TOOLS)) {
  const [{ p, uv, idx, tex }] = read(join(folder, name + '.glb')), z = K.to.clone().sub(K.from).normalize(), y = K.edge.clone().sub(K.from).addScaledVector(z, -K.edge.clone().sub(K.from).dot(z)).normalize().negate(), x = y.clone().cross(z), M = new T.Matrix4().makeBasis(x, y, z).transpose();
  const [ids] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(idx), Float32Array.from(p), 3, Float32Array.from(uv), 2, [.05, .05], null, K.tris * 3, .05, ['Prune']), at = i => V(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
  const image = view(await sharp(tex).resize(K.px).jpeg({ quality: 85 }).toBuffer()); out.images.push({ bufferView: image, mimeType: 'image/jpeg' }); out.textures.push({ source: out.images.length - 1 });
  const loose = i => !!K.part?.(at(ids[i]).add(at(ids[i + 1])).add(at(ids[i + 2])).multiplyScalar(1 / 3));
  for (const [part, own] of K.part ? [[name, false], ['toll', true]] : [[name, false]]) {
    const tri = []; for (let i = 0; i < ids.length; i += 3) if (loose(i) === own) tri.push(ids[i], ids[i + 1], ids[i + 2]);
    const verts = [...new Set(tri)], index = new Map(verts.map((v, i) => [v, i])), g = new T.BufferGeometry(), pos = Float32Array.from(verts.flatMap(v => at(v).sub(own ? K.hang : K.from).applyMatrix4(M).multiplyScalar(K.scale).add(V(0, 0, own ? 0 : K.at)).toArray()));
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(tri.map(v => index.get(v))); g.computeVertexNormals(); g.computeBoundingBox();
    const box = g.boundingBox; out.materials.push({ name: own ? 'mattock' : K.metal, pbrMetallicRoughness: { baseColorTexture: { index: out.textures.length - 1 }, metallicFactor: 0, roughnessFactor: .7 } });
    out.meshes.push({ primitives: [{ material: out.materials.length - 1, attributes: { POSITION: accessor(pos, 3, { min: box.min.toArray(), max: box.max.toArray() }), NORMAL: accessor(g.attributes.normal.array, 3), TEXCOORD_0: accessor(Float32Array.from(verts.flatMap(v => [uv[v * 2], uv[v * 2 + 1]])), 2) }, indices: accessor(Uint16Array.from(tri, v => index.get(v)), 1) }] });
    out.scenes[0].nodes.push(out.nodes.push({ name: 'person_' + part, mesh: out.meshes.length - 1 }) - 1); const hang = own ? '' : K.hang ? ' bell hangs at ' + K.hang.clone().sub(K.from).applyMatrix4(M).multiplyScalar(K.scale).add(V(0, 0, K.at)).toArray().map(v => v.toFixed(3)) : '';
    console.log(part, tri.length / 3, 'triangles', box.min.toArray().map(v => v.toFixed(2)).join(), box.max.toArray().map(v => v.toFixed(2)).join(), hang);
  }
}
out.buffers = [{ byteLength: size }];
const json = Buffer.from(JSON.stringify(out)), pad = Buffer.alloc(-json.length & 3, 32), head = Buffer.alloc(20), bin = Buffer.alloc(8), dest = 'public/reinforce-kit.glb';
head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + pad.length + size, 8); head.writeUInt32LE(json.length + pad.length, 12); head.write('JSON', 16); bin.writeUInt32LE(size); bin.write('BIN\0', 4);
writeFileSync(dest, Buffer.concat([head, json, pad, bin, ...chunks])); execFileSync(process.execPath, ['scripts/pack-models.mjs', dest], { stdio: 'inherit' });
