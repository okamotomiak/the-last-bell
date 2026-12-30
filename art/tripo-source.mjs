import { MeshoptDecoder as d } from 'three/addons/libs/meshopt_decoder.module.js';
import fs from 'fs';
import * as T from 'three';
await d.ready;
// Decode the source GLBs offline. Meshopt may interleave their attributes.
export function read(path) {
  const buf = fs.readFileSync(path),
    len = buf.readUInt32LE(12),
    j = JSON.parse(buf.toString('utf8', 20, len + 20));
  const views = j.bufferViews.map((v) => {
    const x = v.extensions?.EXT_meshopt_compression || v,
      start = len + 28 + (x.byteOffset || 0),
      b = buf.subarray(start, start + x.byteLength);
    if (x === v) return b;
    const out = Buffer.alloc(v.byteLength);
    d.decodeGltfBuffer(out, x.count, x.byteStride, b, x.mode, x.filter);
    return out;
  });
  function access(i) {
    let a = j.accessors[i],
      v = j.bufferViews[a.bufferView],
      b = views[a.bufferView],
      K = {
        5120: Int8Array,
        5121: Uint8Array,
        5122: Int16Array,
        5123: Uint16Array,
        5125: Uint32Array,
        5126: Float32Array,
      }[a.componentType],
      n = { VEC2: 2, VEC3: 3, VEC4: 4, SCALAR: 1 }[a.type],
      stride = (v.byteStride || n * K.BYTES_PER_ELEMENT) / K.BYTES_PER_ELEMENT;
    if (stride === n) return new K(b.buffer, b.byteOffset + (a.byteOffset || 0), n * a.count);
    const r = new K(b.buffer, b.byteOffset + (a.byteOffset || 0), stride * a.count);
    return K.from({ length: a.count * n }, (_, k) => r[Math.floor(k / n) * stride + (k % n)]);
  }
  const meshes = [];
  function walk(i, parent = new T.Matrix4()) {
    const o = j.nodes[i],
      m = o.matrix
        ? new T.Matrix4().fromArray(o.matrix)
        : new T.Matrix4().compose(
            new T.Vector3(...(o.translation || [0, 0, 0])),
            new T.Quaternion(...(o.rotation || [0, 0, 0, 1])),
            new T.Vector3(...(o.scale || [1, 1, 1])),
          );
    m.premultiply(parent);
    if (o.mesh !== undefined)
      for (let prim of j.meshes[o.mesh].primitives) {
        const a = prim.attributes,
          p = access(a.POSITION),
          uv = access(a.TEXCOORD_0),
          idx = access(prim.indices),
          mat = j.materials[prim.material],
          im = j.images[j.textures[mat.pbrMetallicRoughness.baseColorTexture.index].source];
        new T.BufferAttribute(p, 3).applyMatrix4(m);
        meshes.push({
          name: o.name, p, uv, idx, tex: views[im.bufferView],
          bones: a._BONES !== undefined && access(a._BONES), blend: a._BLEND !== undefined && access(a._BLEND),
        });
      }
    for (let c of o.children || []) walk(c, m);
  }
  j.scenes[j.scene || 0].nodes.forEach((i) => walk(i));
  return meshes;
}
