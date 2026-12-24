// Gives a painter that has loaded no models the warg's real body, as it is in public/actors/warg.glb.
import { readFileSync } from 'node:fs';
import { DataTexture, FloatType, Matrix4, RGBAFormat } from 'three';
import { WargRig } from '../src/game/view/wargRig.ts';

const file = readFileSync(new URL('../public/actors/warg.glb', import.meta.url));
export const data = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))).nodes[0].extras as ConstructorParameters<typeof WargRig>[0];
/** The slot of a joint. */
export const id = (name: string) => data.joints.indexOf(name);
export const PAWS = ['paw_R', 'paw_L', 'hindpaw_R', 'hindpaw_L'].map(id);
export const palette = () => new DataTexture(new Float32Array(16 * (data.joints.length + 1) * 16), (data.joints.length + 1) * 4, 16, RGBAFormat, FloatType);
/** Every joint is then where its bone is. */
export function embody(people: object) {
  const a = (people as { actors: Record<string, { beast?: WargRig; joints: number; binds: Matrix4[]; poses: { value: DataTexture } }> }).actors.warg;
  a.beast = new WargRig(data); a.joints = data.joints.length + 1; a.binds = data.joints.map(() => new Matrix4()); a.poses.value.dispose(); a.poses.value = palette(); return a;
}
