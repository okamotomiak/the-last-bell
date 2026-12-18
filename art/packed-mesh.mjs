// One textured, palette-driven mesh per unit or engine.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

export async function pack(output, name, g, norm, uv, bones, blend, idx, tex, width, extras) {
  let data = [],
    length = 0,
    bufferViews = [],
    accessors = [];
  function add(x) {
    let b = Buffer.isBuffer(x) ? x : Buffer.from(x.buffer);
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: b.length });
    let pad = Buffer.alloc((4 - (b.length % 4)) % 4);
    data.push(b, pad);
    length += b.length + pad.length;
    return bufferViews.length - 1;
  }
  function attr(x, type, componentType, n, extras = {}) {
    return accessors.push({ bufferView: add(x), componentType, type, count: x.length / n, ...extras }) - 1;
  }
  let attributes = {
    POSITION: attr(g.attributes.position.array, 'VEC3', 5126, 3, {
      min: g.boundingBox.min.toArray(),
      max: g.boundingBox.max.toArray(),
    }),
    NORMAL: attr(norm, 'VEC3', 5126, 3),
    TEXCOORD_0: attr(
      Uint16Array.from(uv, (v) => Math.round(Math.min(1, Math.max(0, v)) * 65535)),
      'VEC2',
      5123,
      2,
      { normalized: true },
    ),
    _BONES: attr(new Uint8Array(bones), 'VEC4', 5121, 4),
    _BLEND: attr(new Uint8Array(blend), 'VEC4', 5121, 4, { normalized: true }),
  };
  const wide = g.attributes.position.count > 65535;
  const indices = attr(wide ? new Uint32Array(idx) : new Uint16Array(idx), 'SCALAR', wide ? 5125 : 5123, 1);
  // Keep the source JPEG byte for byte for full-resolution dialogue exports.
  const image = add(width === 'source' ? tex : await sharp(tex).resize(width).jpeg({ quality: 87 }).toBuffer());
  let j = {
    asset: { version: '2.0', generator: 'The Last Bell • Tripo Studio' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name, mesh: 0, extras }],
    meshes: [{ primitives: [{ attributes, indices, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.82 } }],
    images: [{ bufferView: image, mimeType: 'image/jpeg' }],
    textures: [{ source: 0 }],
    buffers: [{ byteLength: length }],
    bufferViews,
    accessors,
  };
  let json = Buffer.from(JSON.stringify(j));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  let words = (...v) => Buffer.from(new Uint32Array(v).buffer);
  fs.writeFileSync(
    path.join(output, name + '.glb'),
    Buffer.concat([
      words(0x46546c67, 2, 28 + length + json.length, json.length, 0x4e4f534a),
      json,
      words(length, 0x004e4942),
      ...data,
    ]),
  );
}
