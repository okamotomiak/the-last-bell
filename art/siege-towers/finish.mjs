// Add weathering to the packed tower in its own UV layout, without repacking its joints or geometry.
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TOWER_MODELS, towerLook } from '../../src/game/view/towers.ts';

const [, , from, to] = process.argv;
if (!from || !to) throw Error('Usage: node art/siege-towers/finish.mjs packed.glb public/siege/tower-3.glb');
const looks = TOWER_MODELS.map(([kind, n]) => towerLook(kind, n));
const look = looks.find(l => to.endsWith('/' + l.model + '.glb'));
if (!look) throw Error('Unknown tower output');
const src = await readFile(from), end = 20 + src.readUInt32LE(12);
const doc = JSON.parse(src.subarray(20, end)), bin = src.subarray(end + 8);
const view = doc.bufferViews[doc.images[0].bufferView];
if (doc.images.length !== 1 || view !== doc.bufferViews.at(-1) || bin.length - view.byteOffset - view.byteLength > 3)
  throw Error('Expected a single colour bake at the end of the pack');

// GLTFLoader decodes either the original bastion or meshopt packs. Sharp reads the actual pixels.
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({});
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(src).buffer, '');
const { geometry, userData } = scene.children[0];
const { uv, position, normal, _bones } = geometry.attributes;
const size = 2048, raw = { width: size, height: size, channels: 3 };
const rgb = await sharp(bin.subarray(view.byteOffset, view.byteOffset + view.byteLength)).resize(size).raw().toBuffer();
const soft = await sharp(rgb, { raw }).blur(3).raw().toBuffer();
const surface = async (file, tile) => sharp('public/surfaces/' + file + '.webp')
  .extract({ left: 0, top: tile * 1024, width: 1024, height: 1024 }).greyscale().raw().toBuffer();
const oak = await surface('wood', 1), soil = await surface('ground', 2);
const pbr = Buffer.alloc(rgb.length), bump = Buffer.alloc(rgb.length), height = new Float32Array(size * size);
const { min, max, abs, floor, ceil, round, hypot } = Math;
const sample = (map, u, v) => map[(floor(v * 1024) & 1023) * 1024 + (floor(u * 1024) & 1023)];
const byte = x => min(255, max(0, round(x)));
const sat = x => min(1, max(0, x));
const wood = look.type === 'tower';

// The outer broad faces of the wooden ramp and front have hide over the boards.
// Anchor the straps to those faces so the rivets stay on the moving ramp.
function paint(i, label, side, x, y, z) {
  const k = i * 3, r = rgb[k], g = rgb[k + 1], b = rgb[k + 2];
  const ramp = label === 'bridge', wheel = label.startsWith('wheel'), flag = label.startsWith('flag');
  const hide = wood && (ramp ? y < -.05 : label.startsWith('wallF'));
  const wall = !wood && label.startsWith('wall');
  const warm = (r - b) / (r + 1);
  const iron = flag ? 0 : sat(((wall ? .105 : .215) - warm) * 11);
  const grain = hide || flag ? 0 : sat((warm - (wall ? .26 : .17)) * 7);
  const u = side ? z : x, v = ramp || label === 'deck' || label.startsWith('floor') ? z : y;
  const fibre = sample(oak, u * .57 + .18, v * .36 + .07 * look.build.storeys);
  const grit = sample(soil, (x + z) * .71, (ramp ? z : y) * .74) - 101;
  const mud = ramp ? 0 : sat((wheel ? .48 : .94 - y) + grit * .009);
  const detail = (g - soft[k + 1]) * .57 + grain * (fibre - 113) * .55 + grit * .21;
  const light = flag ? 0 : detail + (wall ? 13 : 6) + grain * 16 - mud * 31;
  const wear = sat((soft[k + 1] - g) / 37);
  let metal = iron, relief = detail * .5 + (g - soft[k + 1]) * .65;
  let red = r + light - iron * 17, green = g + light * .94 - iron * 8, blue = b + light * .83 + 4;
  if (hide) {
    const dy = ramp ? min(abs(z - .28), abs(z - look.ramp + .32)) : abs((y - .62) / 1.465 % 1 - .49) * 1.465;
    const dx = abs(x - round(x / .29) * .29);
    const edge = .045 - dy + grit * .00009, bolt = sat((.024 - hypot(dx, dy)) * 180);
    const band = sat(.5 + 135 * edge);
    const ironLight = 60 + grit * .41 + 66 * sat(1 - abs(edge) * 110) + bolt * 104;
    const back = (1 - band) * (.98 - .47 * sat(1 + edge * 48));
    red = red * back + band * ironLight;
    green = green * back + band * (ironLight + 4);
    blue = blue * back + band * (ironLight + 7);
    metal = max(metal, band);
    relief += band * 31 + bolt * 45;
  }
  rgb[k] = byte(red); rgb[k + 1] = byte(green); rgb[k + 2] = byte(blue);
  height[i] = relief;
  pbr[k] = pbr[k + 1] = byte(213 - metal * 76 - detail * .35 + wear * 15 + mud * 14);
  pbr[k + 2] = byte(metal * (156 - wear * 64 - mud * 72));
}

// Interpolate metres at texel centres. A wheel's dirt turns with it, even after breakaway.
const index = geometry.index.array;
const U = i => uv.getX(i) * size - .5, V = i => uv.getY(i) * size - .5;
// The simplifier sometimes stitches tiny triangles across distant UV islands.
// Exclude those from painting so they can't stamp one part over the rest of the atlas.
function crossesSeam(a, b) {
  const metres = hypot(position.getX(a) - position.getX(b), position.getY(a) - position.getY(b), position.getZ(a) - position.getZ(b));
  return hypot(U(a) - U(b), V(a) - V(b)) > 4 + 200 * metres;
}
for (let t = 0; t < index.length; t += 3) {
  const a = index[t], b = index[t + 1], c = index[t + 2];
  const label = userData.groups[_bones.getX(a)].label, side = abs(normal.getX(a)) > .7;
  const x = U(a), y = V(a), bx = U(b) - x, by = V(b) - y, cx = U(c) - x, cy = V(c) - y;
  const det = bx * cy - by * cx;
  if (!det || crossesSeam(a, b) || crossesSeam(b, c) || crossesSeam(c, a)) continue;
  const right = floor(max(x, U(b), U(c))), bottom = floor(max(y, V(b), V(c)));
  for (let v = ceil(min(y, V(b), V(c))); v <= bottom; v++) {
    for (let u = ceil(min(x, U(b), U(c))); u <= right; u++) {
      const s = ((u - x) * cy - (v - y) * cx) / det, q = ((v - y) * bx - (u - x) * by) / det;
      const i = v * size + u;
      if (s < 0 || q < 0 || s + q > 1 || pbr[i * 3]) continue;
      const point = f => f.call(position, a) * (1 - s - q) + f.call(position, b) * s + f.call(position, c) * q;
      paint(i, label, side, point(position.getX), point(position.getY), point(position.getZ));
    }
  }
}
for (let i = 0; i < height.length; i++) {
  const k = i * 3;
  if (!pbr[k]) pbr[k] = pbr[k + 1] = 211;
  const dx = (height[i - 1] ?? 0) - (height[i + 1] ?? 0);
  const dy = (height[i + size] ?? 0) - (height[i - size] ?? 0);
  const f = 127 / hypot(dx, dy, 46);
  bump[k] = byte(128 + dx * f); bump[k + 1] = byte(128 + dy * f); bump[k + 2] = byte(128 + 46 * f);
}

const maps = await Promise.all([sharp(rgb, { raw }).jpeg({ quality: 83 }).toBuffer(),
  sharp(bump, { raw }).resize(1280).jpeg({ quality: 82, chromaSubsampling: '4:4:4' }).toBuffer(),
  sharp(pbr, { raw }).resize(1024).jpeg({ quality: 82, chromaSubsampling: '4:4:4' }).toBuffer()]);
let offset = view.byteOffset;
const blocks = [bin.subarray(0, offset)];
doc.bufferViews.pop();
doc.images = []; doc.textures = [];
for (const data of maps) {
  doc.textures.push({ source: doc.images.length });
  doc.images.push({ bufferView: doc.bufferViews.length, mimeType: 'image/jpeg' });
  doc.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length });
  const pad = Buffer.alloc(-data.length & 3);
  blocks.push(data, pad);
  offset += data.length + pad.length;
}
doc.buffers[0].byteLength = offset;
doc.materials[0] = { name: wood ? 'Oak, hide and forged iron' : 'Stone, oak and forged iron',
  pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 2 } },
  normalTexture: { index: 1, scale: .85 } };
const json = Buffer.from(JSON.stringify(doc)), padded = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]);
const words = (...args) => Buffer.from(new Uint32Array(args).buffer);
await writeFile(to, Buffer.concat([words(0x46546c67, 2, 28 + padded.length + offset, padded.length, 0x4e4f534a),
  padded, words(offset, 0x004e4942), ...blocks]));
