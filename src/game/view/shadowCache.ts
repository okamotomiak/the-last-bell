// The sun stands still, and so does most of what it shines on. What has not changed for a while is drawn into a shadow map of its own, once.
// Every picture starts from a copy of that and adds only what moves. The result is the same map, depth for depth: a cast shadow is the nearest of
// them all, in whatever order they are drawn. So nobody can tell from a picture what was kept and what was not, and a replay looks as it did.
import * as THREE from 'three';
import { depth } from './material.ts';

/** Pictures something has to stay the same before its shadow is kept, and the longest it can be made to wait after it keeps changing its mind. */
export const WAIT = 24, LONGEST = 1536;
/** Fewer than this many still things are drawn again sooner than copied. */
export const FEW = 4;

/** Who has been standing still, by what each of them says about its shape and place. */
export class Settled<K extends object> {
  private of = new WeakMap<K, { sign: number[]; since: number; wait: number; kept: boolean }>(); private now = 0;
  /** Whom the kept map holds. */
  kept = new Set<K>();
  /** Takes note of everybody in this picture. sign: null for somebody who never stands still. True when the kept map has to be drawn again. */
  look(all: Iterable<[K, number[] | null]>): boolean {
    const now = ++this.now; let gone = false, ready = 0; const seen = new Set<K>(), quiet: K[] = [];
    for (const [k, sign] of all) {
      let s = this.of.get(k);
      if (!sign) { if (s?.kept) { s.kept = false; gone = true; } continue; }
      if (!s) { this.of.set(k, s = { sign, since: now, wait: WAIT, kept: false }); continue; }
      if (sign.length !== s.sign.length || sign.some((v, i) => v !== s!.sign[i])) { if (s.kept) { gone = true; s.kept = false; s.wait = Math.min(LONGEST, s.wait * 2); } s.sign = sign; s.since = now; continue; }
      if (s.kept) seen.add(k); else if (now - s.since >= s.wait / 2) { quiet.push(k); if (now - s.since >= s.wait) ready++; }
    }
    for (const k of this.kept) if (!seen.has(k)) { gone = true; const s = this.of.get(k); if (s?.kept) { s.kept = false; s.since = now; s.wait = Math.min(LONGEST, s.wait * 2); } } // taken away or hidden
    if (!gone && !ready) return false;
    for (const k of quiet) { this.of.get(k)!.kept = true; seen.add(k); } // it is drawn again anyway, so those who are nearly due come along
    this.kept = seen; return true;
  }
  forget() { for (const k of this.kept) { const s = this.of.get(k); if (s) s.kept = false; } this.kept = new Set(); }
}

const ids = new WeakMap<object, number>(); let next = 0;
const id = (o: object | null | undefined) => { if (!o) return -1; let n = ids.get(o); if (n === undefined) ids.set(o, n = next++); return n; };
const waves = new WeakMap<THREE.BufferGeometry, [version: number, waves: boolean]>();
type Buffer = THREE.BufferAttribute | THREE.InterleavedBufferAttribute | null | undefined;
const version = (a: Buffer) => !a ? -1 : 'data' in a ? a.data.version : a.version;
/** Cloth and leaves of the shared material move with the wind, in the shadow too (see WIND in material.ts). */
function inWind(g: THREE.BufferGeometry) {
  const a = g.attributes.aS as THREE.BufferAttribute | undefined; if (!a) return false; const w = waves.get(g); if (w && w[0] === version(a)) return w[1];
  let any = false; for (let i = 0; i < a.count && !any; i++) any = a.getW(i) > 0; waves.set(g, [version(a), any]); return any;
}
/** Everything the shadow of this mesh depends on, or null when it can move without any of it changing. */
export function sign(o: THREE.Mesh): number[] | null {
  const g = o.geometry, own = o.customDepthMaterial, many = o as THREE.InstancedMesh; if ((o as unknown as THREE.SkinnedMesh).isSkinnedMesh || o.morphTargetInfluences?.length || (o as unknown as THREE.BatchedMesh).isBatchedMesh) return null;
  if (own && (own !== depth || inWind(g))) return null;
  const s = [g.id, version(g.index), id(g.attributes.position), version(g.attributes.position), g.drawRange.start, g.drawRange.count, g.groups.length, ...o.matrixWorld.elements];
  for (const m of Array.isArray(o.material) ? o.material : [o.material]) { const t = m as THREE.MeshStandardMaterial; s.push(m.id, m.version, +m.visible, m.side, m.shadowSide ?? -1, m.alphaTest, id(t.map), t.map?.version ?? -1, id(t.alphaMap), t.alphaMap?.version ?? -1, +(t.wireframe ?? 0)); }
  if (many.isInstancedMesh) s.push(many.count, id(many.instanceMatrix), version(many.instanceMatrix));
  if (own) for (const k of ['aS', 'iA', 'iB']) s.push(id(g.attributes[k]), version(g.attributes[k]));
  return s;
}

/** Keeps the still part of the sun's shadow map on one renderer. Call the result to let go of it. */
export function keepShadows(gl: THREE.WebGLRenderer, sun: THREE.DirectionalLight): () => void {
  const map = gl.shadowMap, draw = map.render, clear = gl.clear, still = new Settled<THREE.Mesh>(); let kept: THREE.WebGLRenderTarget | null = null, frame: number[] = [], lost = false;
  // Nobody reads the colours of a shadow map, so one byte of them does in place of four.
  const flat = (w: number, h: number) => { const t = new THREE.WebGLRenderTarget(w, h, { format: THREE.RedFormat }), d = t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); d.format = THREE.DepthFormat; return t; };
  if (!sun.shadow.map && map.type === THREE.PCFShadowMap) { const t = flat(sun.shadow.mapSize.x, sun.shadow.mapSize.y), d = t.depthTexture!; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; sun.shadow.map = t; }
  const drop = () => { kept?.depthTexture?.dispose(); kept?.dispose(); kept = null; still.forget(); }, gone = () => { lost = true; };
  const ctx = gl.getContext() as WebGL2RenderingContext, fbo = (t: THREE.WebGLRenderTarget) => (gl.properties.get(t) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer;
  const copy = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget) => {
    const st = gl.state as unknown as { bindFramebuffer(at: number, f: WebGLFramebuffer | null): void }; st.bindFramebuffer(ctx.READ_FRAMEBUFFER, fbo(from)); st.bindFramebuffer(ctx.DRAW_FRAMEBUFFER, fbo(to));
    ctx.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, ctx.DEPTH_BUFFER_BIT, ctx.NEAREST); st.bindFramebuffer(ctx.READ_FRAMEBUFFER, null);
  };
  /** Draws the map with only some of them in it. */
  const only = (all: THREE.Mesh[], want: (m: THREE.Mesh) => boolean, args: Parameters<typeof draw>) => { const out = all.filter(m => !want(m)); for (const m of out) m.castShadow = false; try { draw.apply(map, args); } finally { for (const m of out) m.castShadow = true; } };
  const render: typeof draw = function (lights, scene, camera) {
    const args: Parameters<typeof draw> = [lights, scene, camera], S = sun.shadow;
    if (!map.enabled || (!map.autoUpdate && !map.needsUpdate) || lights.length !== 1 || lights[0] !== sun || !S.autoUpdate) return draw.apply(map, args);
    const all: THREE.Mesh[] = [], signs: [THREE.Mesh, number[] | null][] = [];
    scene.traverseVisible(o => { const m = o as THREE.Mesh; if (m.isMesh && m.castShadow) { all.push(m); signs.push([m, sign(m)]); } });
    const c = S.camera, here = [...sun.matrixWorld.elements.slice(12, 15), ...sun.target.matrixWorld.elements.slice(12, 15), c.left, c.right, c.top, c.bottom, c.near, c.far, S.mapSize.x, S.mapSize.y, camera.layers.mask, map.type];
    let again = still.look(signs); if (lost || here.some((v, i) => v !== frame[i])) { again = true; lost = false; frame = here; }
    if (still.kept.size < FEW) return draw.apply(map, args);
    if (again || !kept || !S.map) {
      only(all, m => still.kept.has(m), args); const M = S.map as THREE.WebGLRenderTarget;
      if (kept && (kept.width !== M.width || kept.height !== M.height)) { kept.depthTexture?.dispose(); kept.dispose(); kept = null; }
      if (!kept) { kept = flat(M.width, M.height); kept.texture.name = 'still shadows'; gl.initRenderTarget(kept); }
      copy(M, kept);
    }
    gl.clear = () => copy(kept!, S.map as THREE.WebGLRenderTarget); try { only(all, m => !still.kept.has(m), args); } finally { gl.clear = clear; }
  };
  map.render = render; gl.domElement.addEventListener('webglcontextrestored', gone);
  return () => { if (map.render === render) map.render = draw; gl.domElement.removeEventListener('webglcontextrestored', gone); drop(); };
}
