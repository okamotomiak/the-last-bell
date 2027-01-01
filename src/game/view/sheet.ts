// Pictures with square tiles one below the other, as one texture with a layer for each tile.
// The sheets are data, not display images. Keep the channels linear and generate mipmaps per tile, so the bark never bleeds onto the plaster.
import * as THREE from 'three';
import { graphics } from '../graphics.ts';
import { cutSheet, type SheetJob } from './sheetCut.ts';

let worker: Worker | null | undefined, last = 0;
const open = new Map<number, { yes: (p: Uint8Array<ArrayBuffer>) => void; no: (e: Error) => void }>();
/** Null where a worker cannot take pictures apart. */
function hand() {
  if (worker !== undefined) return worker;
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return worker = null;
  try { worker = new Worker(new URL('./sheet.worker.ts', import.meta.url), { type: 'module' }); } catch { return worker = null; }
  const fail = (e: Error) => { worker?.terminate(); worker = null; for (const { no } of open.values()) no(e); open.clear(); };
  worker.onerror = () => fail(new Error('No worker for pictures'));
  worker.onmessage = ({ data }: MessageEvent<{ id: number; pixels?: Uint8Array<ArrayBuffer>; error?: string }>) => { const o = open.get(data.id); open.delete(data.id); if (data.pixels) o?.yes(data.pixels); else o?.no(new Error(data.error)); };
  return worker;
}
const onPage = (job: SheetJob) => cutSheet(job, async url => { const image = new Image(); image.src = url; await image.decode(); return { source: image, width: image.naturalWidth, height: image.naturalHeight }; }, () => document.createElement('canvas'));
const cut = async (job: SheetJob) => {
  const w = hand(); if (!w) return onPage(job);
  // the page fetches, so that a sheet asked for ahead of time is found in the same cache; blobs cost nothing to hand over
  const blobs = await Promise.all(job.urls.map(async url => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} for ${url}`); return r.blob(); }));
  return new Promise<Uint8Array<ArrayBuffer>>((yes, no) => { const id = ++last; open.set(id, { yes, no }); w.postMessage({ ...job, blobs, id }); }).catch(() => onPage(job)); // an old browser may lack only a part of it
};

/** Side of a tile in the texture. Small screens and the two cheapest settings get large tiles at half the size, the cheapest gets small ones at half the size as well. */
export const tileSide = (full: number) => full > 512 ? (graphics.now.textures < 2 || typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? full / 2 : full) : graphics.now.textures < 1 ? full / 2 : full;
export async function sheet(src: string | string[], layers: number, full = 512, colour = false, /** which tiles to keep, in this order */ pick = Array.from({ length: layers }, (_, i) => i)) {
  const side = tileSide(full), pixels = await cut({ urls: [src].flat().map(u => new URL(u, document.baseURI).href), layers, full, side, pick });
  const map = new THREE.DataArrayTexture(pixels, side, side, pick.length);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipMapLinearFilter;
  if (colour) map.colorSpace = THREE.SRGBColorSpace;
  if (full > 512 && colour) map.anisotropy = 4; // bumps are read by size alone: along the slant it costs as much again, and shows in the colour only
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

/** A set of sheets that is fetched once, and again in another size when the player changes the setting. `load` puts the new textures in place and returns the ones it replaced. */
export class Sheets {
  private pending?: Promise<void>; private step = -1; private static all = new Set<Sheets>(); private get: () => Promise<(THREE.Texture | null)[]>;
  constructor(get: () => Promise<(THREE.Texture | null)[]>) { this.get = get; }
  /** Never fails to answer, but a set that could not be had is asked for again the next time. */
  load(again = false): Promise<void> {
    if (typeof document === 'undefined') return Promise.resolve(); if (this.pending && !again) return this.pending;
    this.step = graphics.now.textures; Sheets.all.add(this); const before = this.pending;
    const mine: Promise<void> = this.pending = (async () => { await before; for (const t of await this.get()) t?.dispose(); })().catch(error => { if (this.pending === mine) this.pending = undefined; Sheets.all.delete(this); throw error; });
    return mine;
  }
  /** After each change of the setting. */
  static fit() { for (const s of Sheets.all) if (s.step !== graphics.now.textures) s.load(true).catch(error => console.warn('Keeping the surfaces as they are', error)); }
}
