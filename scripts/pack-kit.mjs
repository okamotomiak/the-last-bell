// Splits the big equipment files by when the game first needs them, so that a yard only fetches what stands in it.
// node --experimental-strip-types --no-warnings scripts/pack-kit.mjs
// Reads public/field-kit.glb, public/retinue.glb and public/stonewatch.glb, which stay as they are for the tools in art/ and for the tests, and writes public/kit/*.glb.
// Every packed mesh and picture is copied byte for byte, so nothing can differ from the source. What the game shapes or paints itself is left out: see MADE.
import fs from 'node:fs';
import { TIMBER } from '../src/game/view/timberSkin.ts';

const root = new URL('../public/', import.meta.url), read = name => { const b = fs.readFileSync(new URL(name, root)), n = b.readUInt32LE(12); return { json: JSON.parse(b.subarray(20, 20 + n)), bin: b.subarray(28 + n) }; };
/** Cut stone that is a plain block or wedge in the game, and the pit with its lid: neither model nor picture is ever drawn. */
const MADE = new Set([...Object.keys(TIMBER), 'body_ashlar', 'body_great', 'body_wedge', 'body_crenel']), NEVER = new Set(['body_pitLid', 'body_pitHole']);
/** Stores and carts that stand about in the yard of a castle long before there is a village or an engine. They are in the files of those as well. */
const YARDS = new Set(['live_barrel', 'live_coil', 'live_crate', 'engine_ramWheels']);
/** Stone keeps its shape and takes another picture. */
const BARE = new Set(['body_ringStone', 'Wedge']);

/** One file with these nodes of one or more sources, and a name only for what the game shapes itself and no source has. */
export function part(names, ...from) {
  const out = { asset: { version: '2.0', generator: 'scripts/pack-kit.mjs' }, extensionsUsed: ['EXT_meshopt_compression'], extensionsRequired: ['EXT_meshopt_compression'], scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], textures: [], images: [], accessors: [], bufferViews: [] }, chunks = []; let at = 0, open = 0;
  const bytes = b => { const pad = -at & 3; if (pad) chunks.push(Buffer.alloc(pad)); at += pad; const o = at; chunks.push(b); at += b.length; return o; };
  for (const { json: J, bin, pick } of from) {
    const once = (list, make) => { const had = new Map(); return i => { if (!had.has(i)) { const v = make(i); had.set(i, list.push(v) - 1); } return had.get(i); }; };
    const view = once(out.bufferViews, i => {
      const v = structuredClone(J.bufferViews[i]), m = v.extensions?.EXT_meshopt_compression;
      if (!m) return { ...v, buffer: 0, byteOffset: bytes(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)) };
      m.byteOffset = bytes(bin.subarray(m.byteOffset ?? 0, (m.byteOffset ?? 0) + m.byteLength)); v.byteOffset = open; open += v.byteLength + (-v.byteLength & 3); return v;
    });
    const accessor = once(out.accessors, i => ({ ...J.accessors[i], bufferView: view(J.accessors[i].bufferView) }));
    const image = once(out.images, i => ({ ...J.images[i], bufferView: view(J.images[i].bufferView) }));
    const texture = once(out.textures, i => ({ ...J.textures[i], source: image(J.textures[i].source) }));
    const dress = m => { m = structuredClone(m); const p = m.pbrMetallicRoughness ?? {}; for (const [o, k] of [[p, 'baseColorTexture'], [p, 'metallicRoughnessTexture'], [m, 'normalTexture'], [m, 'occlusionTexture'], [m, 'emissiveTexture']]) if (o[k]) o[k].index = texture(o[k].index); return m; };
    const coat = once(out.materials, i => dress(J.materials[i])), bare = once(out.materials, i => ({ name: J.materials[i].name }));
    const node = i => {
      const { mesh, children, ...rest } = J.nodes[i], n = { ...rest }, name = n.name;
      if (MADE.has(name)) return out.nodes.push({ name, extras: { finish: J.materials[J.meshes[mesh].primitives[0].material].name } }) - 1;
      if (mesh !== undefined) n.mesh = out.meshes.push({ ...J.meshes[mesh], primitives: J.meshes[mesh].primitives.map(p => ({ ...p, attributes: Object.fromEntries(Object.entries(p.attributes).filter(([k]) => !BARE.has(name) || k !== 'TANGENT').map(([k, a]) => [k, accessor(a)])), indices: accessor(p.indices), material: (BARE.has(name) ? bare : coat)(p.material) })) }) - 1;
      if (children) n.children = children.map(node);
      return out.nodes.push(n) - 1;
    };
    for (const i of J.scenes[J.scene ?? 0].nodes) if (!NEVER.has(J.nodes[i].name) && pick(J.nodes[i].name)) out.scenes[0].nodes.push(node(i));
  }
  for (const name of names) out.scenes[0].nodes.push(out.nodes.push({ name, extras: { finish: 'timber' } }) - 1);
  for (const k of ['materials', 'textures', 'images']) if (!out[k].length) delete out[k];
  for (const v of out.bufferViews) if (v.extensions) v.buffer = 1;
  const bin = Buffer.concat([...chunks, Buffer.alloc(-at & 3)]); out.buffers = [{ byteLength: bin.length }, { byteLength: open, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  let text = Buffer.from(JSON.stringify(out)); text = Buffer.concat([text, Buffer.alloc(-text.length & 3, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + bin.length, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16); mid.writeUInt32LE(bin.length); mid.write('BIN\0', 4);
  return Buffer.concat([head, text, mid, bin]);
}
export function parts() {
  const kit = read('field-kit.glb'), people = read('retinue.glb'), stone = read('stonewatch.glb'), has = new Set(kit.json.nodes.map(n => n.name)), of = (...p) => ({ ...kit, pick: n => p.some(k => n.startsWith(k + '_')) });
  /** The kit brings its own of these, so the older ones would only be taken off again. */
  const taken = n => ['person', 'engine', 'part'].some(k => has.has(`${k}_${n}`));
  return { yard: part(Object.keys(TIMBER).filter(n => !has.has(n)), of('body')), land: part([], of('land')), castle: part([], { ...kit, pick: n => n.startsWith('castle_') || YARDS.has(n) }, { ...stone, pick: n => n === 'Wedge' }), people: part([], of('person')), figures: part([], { ...people, pick: n => !taken(n) }), engines: part([], of('engine', 'part')), town: part([], of('town', 'live')) };
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  fs.mkdirSync(new URL('kit/', root), { recursive: true });
  for (const [name, b] of Object.entries(parts())) { fs.writeFileSync(new URL(`kit/${name}.glb`, root), b); console.log(name, b.length); }
}
