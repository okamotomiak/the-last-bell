// The lists of triangles in public/lod/, made by scripts/make-lods.ts. Each is a lighter level of a model over the corners that model has already.
// A file: "LBL1", the length of its head, the head as JSON, and then the lists one after another as meshoptimizer packs them.
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** error: how far it lies off the whole model, as a share of its largest measure. */
export interface List { error: number; tris: Uint32Array }
export interface Lists { /** how many corners the model had, and how long its own list was: another model has other corners */ corners: number; whole: number; lists: List[] }
type Head = Record<string, { corners: number; whole: number; lists: [error: number, count: number, bytes: number][] }>;

export function packLists(models: Record<string, Lists>, encode: (tris: Uint32Array) => Uint8Array): Uint8Array {
  const head: Head = {}, parts: Uint8Array[] = [];
  for (const [name, m] of Object.entries(models)) head[name] = { corners: m.corners, whole: m.whole, lists: m.lists.map(l => { const data = encode(l.tris); parts.push(data); return [+l.error.toFixed(5), l.tris.length, data.length]; }) };
  const text = new TextEncoder().encode(JSON.stringify(head)), out = new Uint8Array(8 + text.length + parts.reduce((n, p) => n + p.length, 0));
  out.set([76, 66, 76, 49]); new DataView(out.buffer).setUint32(4, text.length, true); out.set(text, 8);
  let at = 8 + text.length; for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
export async function unpackLists(data: Uint8Array): Promise<Map<string, Lists>> {
  if (data[0] !== 76 || data[1] !== 66 || data[2] !== 76 || data[3] !== 49) throw Error('Not a file of levels');
  await MeshoptDecoder.ready;
  const n = new DataView(data.buffer, data.byteOffset).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(data.subarray(8, 8 + n))) as Head, out = new Map<string, Lists>(); let at = 8 + n;
  for (const [name, m] of Object.entries(head)) out.set(name, { corners: m.corners, whole: m.whole, lists: m.lists.map(([error, count, bytes]) => {
    const tris = new Uint32Array(count); MeshoptDecoder.decodeGltfBuffer(new Uint8Array(tris.buffer), count, 4, data.subarray(at, at += bytes), 'TRIANGLES'); return { error, tris };
  }) });
  return out;
}
