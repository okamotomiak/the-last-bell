// What covers a roof: a painted skin on each slope, stitched hides with a ragged edge along the eaves or slates in real steps. public/roofs holds the maps, cut from one sheet for each covering: colour, normals, and shade (red) with roughness (green).
import * as THREE from 'three';
import { ROOF, roofRise } from '../../sim/model.ts';
import { S, modelMaterial } from './material.ts';
import type { Model } from './stonewatch.ts';

/** Metres that one tile of the maps covers, and its size in pixels. */
const TILE = 2, PX = 768, /** courses of slate in a tile */ ROWS = 10;
/** How far down the tile the last row of hides reaches, 64 readings from left to right. */
const HEM = [753, 756, 760, 765, 766, 764, 758, 755, 755, 753, 726, 751, 748, 748, 752, 754, 752, 741, 745, 746, 749, 755, 752, 751, 746, 708, 753, 762, 760, 759, 763, 765, 763, 758, 755, 753, 750, 749, 749, 733, 743, 746, 746, 750, 755, 755, 751, 747, 715, 738, 762, 758, 761, 764, 763, 764, 762, 756, 752, 750, 749, 750, 754, 757];
const LOW = 753;

function dressed(pos: number[], nor: number[], uv: number[], index: number[], surf: number) {
  const g = new THREE.BufferGeometry(), n = pos.length / 3, put = (k: string, a: number[] | Float32Array, size: number) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), size));
  put('position', pos, 3); put('normal', nor, 3); put('uv', uv, 2); put('aOff', new Float32Array(n * 3), 3); put('aCol', new Float32Array(n * 3).fill(1), 3);
  put('aS', Array.from({ length: n * 4 }, (_, i) => [surf, 1, 0, 0][i % 4]), 4); g.setIndex(index); g.addGroup(0, index.length, 0); return g;
}
/** The covering of one metre of a roof, both slopes. `odd` metres carry on the picture where the even ones end. */
export function skinGeo(deep: number, slate: boolean, odd: boolean) {
  const rise = roofRise(deep), half = deep / 2, run = Math.hypot(half, rise), a = Math.atan2(rise, half), top = ROOF.eave - (rise + ROOF.eave) / 2 + rise, end = run + 0.07;
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], index: number[] = [];
  for (const s of [-1, 1]) {
    // a corner `u` metres down the slope and `up` off it, `lean` tips its normal down the slope, `v` where in the tile it reads
    const across = (x: number) => (s * (x + 0.5) + (odd ? 1 : 0)) / TILE + (s < 0 ? 0.3125 : 0);
    const corner = (x: number, u: number, up: number, lean: number, v: number) => { pos.push(x, top - Math.sin(a) * u + Math.cos(a) * up, s * (Math.cos(a) * u + Math.sin(a) * up)); nor.push(0, Math.cos(a + lean), s * Math.sin(a + lean)); uv.push(across(x), v); return pos.length / 3 - 1; };
    const quad = (p: number, q: number, r: number, t: number) => index.push(...(s > 0 ? [p, r, q, q, r, t] : [p, q, r, q, t, r]));
    if (slate) {
      const row = TILE / ROWS, v = (u: number) => (end - u) / TILE;
      for (let u1 = end; u1 > 0.02; u1 -= row) {
        const u0 = Math.max(0, u1 - row), lift = 0.016 * ((u1 - u0) / row), at = [u0, u1].map((u, k) => [-0.5, 0.5].map(x => corner(x, u, 0.02 + k * lift, -0.08, v(u) - (k ? -0.002 : 0.002)))); quad(at[0][0], at[0][1], at[1][0], at[1][1]);
        const lip = [0.02 + lift, 0.004].map(up => [-0.5, 0.5].map(x => corner(x, u1, up, Math.PI / 2, v(u1) + 0.03))); quad(lip[0][0], lip[0][1], lip[1][0], lip[1][1]);
      }
      continue;
    }
    const wide = 32, down = 6, first = pos.length / 3;
    for (let j = 0; j <= down; j++) for (let i = 0; i <= wide; i++) {
      const x = i / wide - 0.5, hem = HEM[Math.round((((across(x) % 1) + 1) % 1) * 64) % 64];
      const u = j === down ? end + ((hem - LOW) / PX) * TILE : (end - 0.15) * (j / (down - 1)); // the last strip is the ragged edge
      corner(x, u, 0.035 + (j === down ? -0.012 : 0.012 * Math.sin((j / down) * Math.PI)), 0, 1 - LOW / PX + (end - u) / TILE);
    }
    for (let j = 0; j < down; j++) for (let i = 0; i < wide; i++) { const p = first + j * (wide + 1) + i, q = p + wide + 1; quad(p, p + 1, q, q + 1); }
  }
  return dressed(pos, nor, uv, index, slate ? S.stone : S.hide);
}
/** What still hangs on a board of a broken roof. One by one across x and z, on top of y = 0. */
export const ragGeo = () => dressed([-0.5, 0, -0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0.02, 0.52, 0.5, 0.52, 0.02, 0.02, 0.5, 0.02], [0, 2, 1, 1, 2, 3], S.hide);

type Span = 1 | 2 | 3;
export type Skins = { skins: Record<`${'hide' | 'slate'}${Span}${'a' | 'b'}`, Model>; rag: Model };
let pack: Promise<Skins> | undefined;
export function loadSkins() {
  if (typeof document === 'undefined') return Promise.reject(new Error('No pictures without a page'));
  const get = (name: string, colour = false) => new THREE.TextureLoader().loadAsync(`/roofs/${name}.webp`).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; });
  // a tint on each map, so that it sits with the rest of the yard
  const cover = async (name: 'hide' | 'slate', lift: [number, number, number]) => { const [map, normalMap, orm] = await Promise.all([get(name, true), get(name + '-normal'), get(name + '-orm')]); return [modelMaterial(new THREE.MeshStandardMaterial({ name: `Roof ${name}`, map, normalMap, aoMap: orm, roughnessMap: orm, color: new THREE.Color(...lift), side: THREE.DoubleSide }))]; };
  return pack ??= Promise.all([cover('hide', [1.12, 0.98, 0.86]), cover('slate', [1.5, 1.55, 1.7])]).then(([hide, slate]) => {
    const skins = {} as Skins['skins']; for (const deep of [1, 2, 3] as const) for (const odd of [false, true]) { const k = `${deep}${odd ? 'b' : 'a'}` as const; skins[`hide${k}`] = { geometry: skinGeo(deep, false, odd), materials: hide }; skins[`slate${k}`] = { geometry: skinGeo(deep, true, odd), materials: slate }; }
    return { skins, rag: { geometry: ragGeo(), materials: hide } };
  }).catch(e => { pack = undefined; throw e; });
}
