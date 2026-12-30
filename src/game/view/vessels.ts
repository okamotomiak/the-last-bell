// The smoke pot and the brazier: turned on a wheel, forged and filled, with painted clay, iron and coals. See public/surfaces/CREDITS.md.
import { burning } from './airGlow.ts';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { S, modelMaterial } from './material.ts';
import type { Model } from './stonewatch.ts';

type Part = [geometry: THREE.BufferGeometry, material: number];
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
/** A profile of radius and height, from the foot to the rim. `round`: how often the picture goes round. */
const turned = (line: number[][], round: number, high: number, sides = 24) => {
  const g = new THREE.LatheGeometry(line.map(([r, y]) => new THREE.Vector2(r, y)), sides), uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * round, uv.getY(i) * high);
  return g;
};
const hoop = (r: number, y: number, thick: number, flat = 1) => at(new THREE.TorusGeometry(r, thick, 6, 24).rotateX(Math.PI / 2).scale(1, flat, 1), 0, y, 0);
const ring = (n: number, r: number, y: number, size: number) => Array.from({ length: n }, (_, i): Part => [at(new THREE.SphereGeometry(size, 6, 4), r * Math.cos(i * 2 * Math.PI / n), y, r * Math.sin(i * 2 * Math.PI / n)), 1]);

/** 0 clay, 1 iron, 2 cork and cord. It fills the collider: .46 wide, .56 high. */
export const potParts = (): Part[] => [
  [turned([[0, -.28], [.12, -.28], [.15, -.262], [.2, -.19], [.226, -.1], [.228, -.03], [.205, .05], [.155, .115], [.108, .15], [.094, .175], [.1, .2], [.128, .218], [.13, .234], [.1, .24]], 2, 1), 0],
  [hoop(.221, -.13, .014, 1.7), 1], [hoop(.223, -.005, .014, 1.7), 1], ...ring(6, .238, -.13, .013), ...ring(6, .236, -.005, .013),
  [turned([[.09, .19], [.092, .262], [.078, .279], [0, .28]], 1, .3, 12), 2],
  [hoop(.108, .168, .013), 2], [hoop(.106, .19, .013), 2], [at(new THREE.CylinderGeometry(.009, .012, .1, 5).rotateX(-.55), .02, .12, .145), 2], [at(new THREE.CylinderGeometry(.009, .012, .08, 5).rotateX(-.55), -.012, .128, .14), 2],
];
/** 1 iron, 3 coals. .68 wide, .86 high. */
export const brazierParts = (): Part[] => {
  const parts: Part[] = [
    [turned([[0, .1], [.12, .108], [.21, .15], [.275, .23], [.312, .33], [.338, .345], [.34, .385], [.318, .39], [.3, .33], [.25, .3]], 3, 1.5), 1],
    [turned([[.3, .335], [.2, .378], [.09, .404], [0, .41]], 1, 1, 16), 3], [hoop(.2, -.22, .012, 1.6), 1], ...ring(12, .341, .365, .014),
  ];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, put = (g: THREE.BufferGeometry, r: number, y: number): Part => [at(g, 0, y, r).rotateY(a), 1];
    parts.push(put(new THREE.BoxGeometry(.055, .62, .04), .222, -.1), put(new THREE.BoxGeometry(.092, .032, .085), .228, -.414), put(new THREE.SphereGeometry(.015, 6, 4), .246, .14));
  }
  // lumps that stand out of the bed, each with its own patch of the picture
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4, r = .25 * Math.sqrt((i + .3) / 13), g = new THREE.IcosahedronGeometry(.05 + .018 * (i % 3), 0).scale(1, .72, .86).rotateY(i * 1.7), uv = g.getAttribute('uv');
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * .5 + i * .37, uv.getY(j) * .5 + i * .21);
    parts.push([at(g, r * Math.cos(a), .418 - r * .27, r * Math.sin(a)), 3]);
  }
  return parts;
};
/** One mesh with a group for every material that is used. */
export function assemble(parts: Part[], materials: THREE.MeshStandardMaterial[]): Model {
  const used = [...new Set(parts.map(p => p[1]))].sort(), groups = used.map(m => mergeGeometries(parts.filter(p => p[1] === m).map(([g]) => {
    const flat = g.index ? g.toNonIndexed() : g, n = flat.getAttribute('position').count, flags = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) flags.set([m === 1 ? S.iron : S.plain, 0, 0, 0], i * 4);
    flat.setAttribute('aS', new THREE.BufferAttribute(flags, 4)); flat.setAttribute('aOff', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); flat.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    return flat;
  }))!);
  return { geometry: mergeGeometries(groups, true)!, materials: used.map(m => materials[m]) };
}
let pack: Promise<{ smokePot: Model; brazier: Model }> | undefined;
export function loadVessels() {
  return pack ??= (async () => {
    const [clay, iron, coals] = await Promise.all(['clay', 'iron', 'coals'].map(async name => { const t = await new THREE.TextureLoader().loadAsync(`/workshop/${name}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; }));
    // The picture is its own relief: what is dark lies deep.
    const mat = (name: string, map: THREE.Texture, color: THREE.Color, roughness: number, metalness: number, bumpScale: number, plain = false) => modelMaterial(new THREE.MeshStandardMaterial({ name, map: plain ? null : map, bumpMap: map, bumpScale, color, roughness, metalness }));
    const ember = mat('Coals', coals, new THREE.Color(1, 1, 1), .95, 0, 2), patched = ember.onBeforeCompile;
    ember.onBeforeRender = (_gl, _s, _c, _g, o) => burning(o as THREE.InstancedMesh, .3);
    ember.customProgramCacheKey = () => 'lb-coals';
    ember.onBeforeCompile = (s, gl) => { patched.call(ember, s, gl); s.fragmentShader = s.fragmentShader.replace('totalEmissiveRadiance += fGlow;', 'vec3 hot = texture2D(map, vMapUv).rgb; fLit = 1.; totalEmissiveRadiance += fGlow + hot * smoothstep(.12, .6, hot.r - hot.b) * 2.4 * (1. - vA.y) * (.85 + .15 * sin(uTime * 2.3 + vMapUv.x * 9.));'); };
    const materials = [mat('Clay', clay, new THREE.Color(.72, .7, .74), .82, 0, 1.2), mat('Hammered iron', iron, new THREE.Color(2.6, 2.45, 2.3), .58, .5, 2.5), mat('Cork', clay, new THREE.Color('#a9865a'), .95, 0, 3, true), ember];
    return { smokePot: assemble(potParts(), materials), brazier: assemble(brazierParts(), materials) };
  })().catch(error => { pack = undefined; throw error; });
}
