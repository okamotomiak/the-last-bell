// The rocks a mountain mage breaks out of the ground: three shapes from the same photo scans as the rocks of the landscape, with the soil they came out of still on their underside.
import * as T from 'three';
import { outcropMap, reliefMesh, stoneFinish } from '../campaign/outcrops.ts';
import type { Body } from '../../sim/sim.ts';
import { ROCK } from '../../sim/craft.ts';
import { modelMaterial, S } from './material.ts';

/** Which scan, and how long, high and deep it is against the ball the battle reckons with. */
export const ROUGH = [['boulder', 1.24, .98, 1.1], ['shale', 1.22, .9, 1.1], ['ridge', 1.2, 1.02, 1.16]] as const;
/** One of his own, not a catapult's ball that he sends back. */
export const isRough = (b: Pick<Body, 'parent' | 'dims'>) => !!b.parent?.startsWith('mountainMage') && b.dims[0] <= Math.cbrt(ROCK.mass / 200) * .32 + .01;
const fract = (x: number) => x - Math.floor(x), grain = (x: number, y: number, z: number) => fract(Math.sin(x * 12.99 + y * 78.23 + z * 37.72) * 43758.55);

export function roughShape(k: number) {
  const [name, x, y, z] = ROUGH[k], geo = reliefMesh(name), p = geo.attributes.position as T.BufferAttribute, c = geo.attributes.color as T.BufferAttribute, n = p.count; geo.computeBoundingBox(); const size = geo.boundingBox!.getSize(new T.Vector3()), mid = geo.boundingBox!.getCenter(new T.Vector3());
  // as big across as the ball it stands for, whatever the scan measures
  geo.translate(-mid.x, -mid.y, -mid.z); geo.scale(2 * x / size.x, 2 * y / size.y, 2 * z / size.z);
  const flags = new Float32Array(n * 4); for (let i = 0; i < n; i++) {
    const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), earth = T.MathUtils.smoothstep(-Y / y + .35 * Math.sin(X * 4 + k) * Math.cos(Z * 5) + .25 * (grain(X, Y, Z) - .5), .25, .8);
    // the scan is bleached by the sun; this has never seen it. Damp soil below, bare stone above.
    c.setXYZ(i, T.MathUtils.lerp(1.08, .5, earth), T.MathUtils.lerp(1.1, .37, earth), T.MathUtils.lerp(1.16, .24, earth)); flags.set([S.plain, 0, 0, 0], i * 4);
  }
  geo.setAttribute('aS', new T.BufferAttribute(flags, 4)); geo.setAttribute('aCol', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); geo.setAttribute('aOff', new T.BufferAttribute(new Float32Array(n * 3), 3)); geo.clearGroups(); geo.addGroup(0, geo.index!.count, 0); geo.computeVertexNormals(); return geo;
}
let pending: Promise<{ geometry: T.BufferGeometry; materials: T.MeshStandardMaterial[] }[] | null> | undefined;
export const loadRough = () => (pending ??= outcropMap().then(map => { if (!map) return null; const mat = stoneFinish(map); mat.name = 'rough-rock'; modelMaterial(mat); return ROUGH.map((_, k) => ({ geometry: roughShape(k), materials: [mat] })); }));
