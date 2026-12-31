// Read the nine original *compressed* exports. Keep the full sculpts outside
// public/ and verify the source, since the weights below use measured landmarks.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

export const sculpts = {
  // private filename, SHA-256 prefix, triangle target, texture size
  hellhound:     ['02-Hellhound', '5cba18abdc8ad042', 18500, 1024],
  cinderborn:    ['03-Cinderborn', 'b115c1c480859203', 15500, 1024],
  chainFiend:    ['04-Chain-Fiend', '7c01f44254386974', 30000, 1536],
  gargoyle:      ['05-Gargoyle', '7281075097e912e7', 19000, 1024],
  succubus:      ['06-Succubus', 'a31675f0b3092c67', 24500, 1536],
  hellsmith:     ['07-Hellsmith', 'c802559d10f62d0e', 22000, 1024],
  infernalGolem: ['08-Infernal-Golem-Basalt', '2b0bced3fcced2e1', 34500, 1536],
  soulReaper:    ['09-Soul-Reaper', '34bec80d1091e555', 26000, 1536],
  pitLord:       ['10-Pit-Lord', '682c04c5614ce928', 30000, 1536],
};

export async function readSource(folder, kind) {
  const [name, checksum] = sculpts[kind];
  const file = readFileSync(join(folder, name + '.glb'));
  if (!createHash('sha256').update(file).digest('hex').startsWith(checksum))
    throw new Error('Expected original Tripo export for ' + name);
  const end = 20 + file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, end));
  const data = v => file.subarray(end + 8 + (v.byteOffset ?? 0), end + 8 + (v.byteOffset ?? 0) + v.byteLength);
  await MeshoptDecoder.ready;
  function decode(accessor, Type, stride) {
    const a = gltf.accessors[accessor];
    const e = gltf.bufferViews[a.bufferView].extensions.EXT_meshopt_compression;
    if (a.byteOffset || e.count !== a.count || e.byteStride !== stride) throw Error('Unexpected layout: '+name);
    const bytes = new Uint8Array(e.count * stride);
    MeshoptDecoder.decodeGltfBuffer(bytes, e.count, stride, data(e), e.mode, e.filter);
    return new Type(bytes.buffer);
  }
  const prim = gltf.meshes[0].primitives[0];
  const { POSITION, NORMAL, TEXCOORD_0 } = prim.attributes;
  const xyz = decode(POSITION, Float32Array, 12), packed = decode(NORMAL, Int8Array, 4);
  const normal = new Float32Array(xyz.length);
  // Face the game's +Z. Work in thousandths of Tripo's longest dimension.
  const dog = kind === 'hellhound';
  for (let i = 0, j = 0; i < xyz.length; i += 3, j += 4) {
    const x = xyz[i], z = xyz[i+2];
    xyz[i] = -1000 * (dog ? x : z);
    xyz[i+1] *= 1000;
    xyz[i+2] = 1000 * (dog ? -z : x);
    normal[i] = -packed[dog ? j : j+2] / 127;
    normal[i+1] = packed[j+1] / 127;
    normal[i+2] = (dog ? -packed[j+2] : packed[j]) / 127;
  }
  const uv = decode(TEXCOORD_0, Float32Array, 8);
  const indices = decode(prim.indices, Uint32Array, 4);
  return {xyz, normal, uv, indices, image: data(gltf.bufferViews[gltf.images[0].bufferView])};
}

export async function reduce(kind, source) {
  const {xyz, normal, uv, indices} = source;
  const attrs = new Float32Array(xyz.length / 3 * 5);
  for (let i = 0; i < xyz.length / 3; i++) {
    attrs.set(normal.subarray(3*i, 3*i+3), 5*i);
    attrs.set(uv.subarray(2*i, 2*i+2), 5*i+3);
  }
  await MeshoptSimplifier.ready;
  const [faces, error] = MeshoptSimplifier.simplifyWithAttributes(indices, xyz, 3, attrs, 5,
    [.004,.004,.004,.025,.025], null, sculpts[kind][2] * 3, 1, ['Permissive','Prune']);
  const [remap, count] = MeshoptSimplifier.compactMesh(faces);
  const points = new Float32Array(count * 3), normals = new Float32Array(count * 3), tex = new Float32Array(count * 2);
  for (let i = 0; i < remap.length; i++) {
    const j = remap[i];
    if (j >= count) continue;
    points.set(xyz.subarray(3*i, 3*i+3), 3*j);
    normals.set(normal.subarray(3*i, 3*i+3), 3*j);
    tex.set(uv.subarray(2*i, 2*i+2), 2*j);
  }
  console.log(kind, indices.length/3, '->', faces.length/3, 'triangles, error', error.toFixed(5));
  return {points, normals, tex, faces};
}
