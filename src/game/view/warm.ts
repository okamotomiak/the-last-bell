// Makes the shaders that battles need while the castle is still being built, all of them at once and off the main path, so nothing halts when a new kind of fighter first walks on.
// Each is a triangle of nothing that wears what the real thing will wear. The real one then finds its program ready, since programs are shared by key.
import * as T from 'three';
import { animate } from './actors.ts';
import { StainLayer } from './blood.ts';
import { cutMaterial, modelMaterial, woodMaterial } from './material.ts';
import { paintShield, vary, type Role } from './variety.ts';

const picture = () => { const t = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; return t; };
/** One stand-in for each program. */
export function samples(map: T.Texture, poses: { value: T.DataTexture }): T.InstancedMesh[] {
  const mesh = (m: T.Material, stain?: string) => {
    const g = new T.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]] as const) g.setAttribute(k, new T.BufferAttribute(new Float32Array(3 * n), n));
    const o = new T.InstancedMesh(g, m, 1); o.receiveShadow = true; o.frustumCulled = false; if (stain) new StainLayer(stain, new T.Vector4()).put(o, 0); return o;
  };
  const model = (name: string, side: T.Side = T.DoubleSide) => modelMaterial(new T.MeshStandardMaterial({ name, map, side }));
  const actor = (role: Role) => { const m = model(role, role === 'warg' ? T.DoubleSide : T.FrontSide); animate(m, poses, false, true); vary(m, role, false); return mesh(m, 'actor'); };
  const shield = model('round'); paintShield(shield, 'footman');
  return [...(['footman', 'orc', 'guard', 'warg'] as const).map(actor), mesh(shield, 'round'), mesh(model('sword'), 'sword'), mesh(model('quiver')), mesh(model('catapult')), mesh(model('boulder')), mesh(woodMaterial('timber')), mesh(cutMaterial('stone', new T.Color()))];
}
/** Gives back what lets go of them again. */
export function warm(gl: T.WebGLRenderer, scene: T.Scene, camera: T.Camera): () => void {
  const map = picture(), poses = { value: new T.DataTexture(new Float32Array(16), 4, 1, T.RGBAFormat, T.FloatType) }, group = new T.Group(); group.add(...samples(map, poses));
  // the yard is drawn into a picture first, and shaders made for the screen itself would not fit
  const was = gl.getRenderTarget(), aim = new T.WebGLRenderTarget(1, 1); gl.setRenderTarget(aim); gl.compileAsync(group, camera, scene).catch(() => {}); gl.setRenderTarget(was); aim.dispose();
  return () => { map.dispose(); poses.value.dispose(); for (const o of group.children as T.InstancedMesh[]) { o.geometry.dispose(); (o.material as T.Material).dispose(); o.dispose(); } };
}
