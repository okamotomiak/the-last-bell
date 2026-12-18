// Run from the game root with node art/campaign-map.mjs after field-kit or scenery changes.
import fs from 'node:fs';
import { MeshoptSimplifier as simp } from 'three/addons/libs/meshopt_simplifier.module.js';
await simp.ready;
const b = fs.readFileSync('public/field-kit.glb'),
  end = b.readUInt32LE(12) + 20,
  src = JSON.parse(b.toString('utf8', 20, end));
const art = { ...src },
  code = fs.readFileSync('src/game/campaign/world.js', 'utf8'),
  pieces = [],
  part = {};
for (let name of ['nodes', 'materials', 'images', 'textures', 'meshes', 'bufferViews', 'accessors']) art[name] = [];
let len = 0;
const data = (i) => {
  let v = src.bufferViews[i];
  return b.subarray(end + 8 + v.byteOffset, end + 8 + v.byteOffset + v.byteLength);
};
function append(a) {
  const padding = -a.length & 3;
  pieces.push(a, Buffer.alloc(padding));
  let n = art.bufferViews.push({ buffer: 0, byteOffset: len, byteLength: a.length }) - 1;
  len += a.length + padding;
  return n;
}
function field(i, arr) {
  const acc = src.accessors[i];
  return (
    art.accessors.push({
      ...acc,
      bufferView: append(arr ? Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength) : data(acc.bufferView)),
      count: arr ? arr.length : acc.count,
    }) - 1
  );
}
const target = {
  land_pine: 910,
  land_rock: 46,
  land_grass: 297,
  body_ashlar: 64,
  body_crenel: 50,
  body_ringStone: 54,
  body_great: 66,
  body_post: 52,
};
for (const { name, mesh } of src.nodes) {
  if (!code.includes("'" + name + "'")) continue;
  const p = src.meshes[mesh].primitives[0];
  const mat = structuredClone(src.materials[p.material]),
    imgref = mat.pbrMetallicRoughness.baseColorTexture;
  const img = src.images[src.textures[imgref.index].source];
  imgref.index = art.textures.push({ source: art.images.push({ ...img, bufferView: append(data(img.bufferView)) }) - 1 }) - 1;
  const attributes = Object.fromEntries(Object.entries(p.attributes).map(([k, i]) => [k, field(i)]));
  let indices;
  if (target[name]) {
    const xyz = data(src.accessors[p.attributes.POSITION].bufferView),
      pos = new Float32Array(xyz.buffer, xyz.byteOffset, xyz.length / 4),
      ib = data(src.accessors[p.indices].bufferView),
      i = new Uint16Array(ib.buffer, ib.byteOffset, ib.length / 2);
    const goal = target[name] * 3;
    let [simple] = simp.simplify(i, pos, 3, goal, 0.12, ['Prune']);
    if (simple.length > goal * 1.8) [simple] = simp.simplifySloppy(i, pos, 3, null, goal, 0.21);
    if (simple.length >= goal * 0.28) indices = Uint16Array.from(simple);
    console.log(name, i.length / 3, indices?.length / 3);
  }
  const node = {
    name,
    mesh:
      art.meshes.push({
        primitives: [{ attributes, indices: field(p.indices, indices), material: art.materials.push(mat) - 1 }],
      }) - 1,
  };
  art.nodes.push(node);
}
art.scenes = [{ nodes: art.nodes.map((_, i) => i) }];
art.buffers = [{ byteLength: len }];
let json = Buffer.from(JSON.stringify(art));
json = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]);
const header = Buffer.from(new Uint32Array([0x46546c67, 2, 28 + json.length + len, json.length, 0x4e4f534a]).buffer);
fs.writeFileSync(
  'public/campaign/edrun.glb',
  Buffer.concat([header, json, Buffer.from(new Uint32Array([len, 0x004e4942]).buffer), ...pieces]),
);
console.log(art.nodes.length, len);
