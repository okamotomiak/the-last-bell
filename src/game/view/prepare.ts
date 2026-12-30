// Gets the graphics card ready for a yard bit by bit, while the cover is still up and the rest of the files are on their way.
// The first picture of a yard would otherwise build every shader, take over every texture and shape and draw it all in one go, and the page would stand still for as long.
import * as THREE from 'three';

type Drawn = THREE.Object3D & { material: THREE.Material | THREE.Material[]; geometry: THREE.BufferGeometry; count?: number };
type Inside = { currentProgram?: { id: number; isReady(): boolean } };
/** How long one turn may keep the page busy before it stops asking for more, ms. */
const TURN = 30;
/** Ways of drawing that are new to the card, and things drawn in a way it knows, before it is asked whether it is done. */
const NEW = 8, KNOWN = 40;
/** Behind something that moves, which must not falter: a turn asks for no more, and draws one new thing after the other, once this has gone by, ms. */
const SOFT = 6;
const drawable = (o: THREE.Object3D): o is Drawn => { const d = o as Drawn & { isMesh?: boolean; isPoints?: boolean; isLine?: boolean; isSprite?: boolean }; return !!(d.isMesh || d.isPoints || d.isLine || d.isSprite) && !!d.material && d.count !== 0 && !!d.geometry; };
/** Something to hand to compile() that holds just this one thing. */
const alone = (o: THREE.Object3D) => ({ traverse: (f: (o: THREE.Object3D) => void) => f(o), traverseVisible: () => {} }) as unknown as THREE.Object3D;

export class Prepare {
  /** What has been through already: a thing counts anew when it gets another shape or another material. */
  private did = new WeakMap<THREE.Object3D, string>(); private asked: Drawn[] = []; private through = false; private sync: WebGLSync | null = null; private target?: THREE.WebGLRenderTarget; private gl: THREE.WebGLRenderer;
  constructor(gl: THREE.WebGLRenderer) { this.gl = gl; }
  private key(o: Drawn) { return o.geometry.uuid + [o.material].flat().map(m => m.uuid + m.version).join(); }
  private get idle() {
    if (!this.sync) return true; const c = this.gl.getContext() as WebGL2RenderingContext;
    if (c.getSyncParameter(this.sync, c.SYNC_STATUS) !== c.SIGNALED && !c.isContextLost()) return false;
    c.deleteSync(this.sync); this.sync = null; return true;
  }
  private built(o: Drawn) { return [o.material].flat().every(m => (this.gl.properties.get(m) as Inside).currentProgram?.isReady() ?? true); }
  private known = new Set<string>();
  private some(NEWS = NEW, MOST = KNOWN) {
    const now: Drawn[] = []; let fresh = 0;
    for (const o of this.asked) {
      if (now.length >= MOST) break; if (!this.built(o)) continue;
      const ways = [o.material].flat().map(m => [(this.gl.properties.get(m) as Inside).currentProgram?.id, m.side, m.blending, m.depthWrite, m.transparent, o.castShadow].join()).filter(w => !this.known.has(w));
      if (ways.length && fresh >= NEWS) continue; if (ways.length) fresh++; for (const w of ways) this.known.add(w); now.push(o);
    }
    return now;
  }
  /** One turn. Says whether everything in sight has been through. */
  step(scene: THREE.Scene, camera: THREE.Camera, /** the whole way from the scene to the screen, for once everything has been through and the yard is about to be shown */ whole?: () => void, /** nothing covers the page */ soft = false): boolean {
    const { gl, idle } = this, from = performance.now(), before = gl.getRenderTarget(), fresh: Drawn[] = [];
    // The same kind of picture as the real one is drawn into first, as that is part of what a shader is built for.
    this.target ??= new THREE.WebGLRenderTarget(32, 18, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(32, 18), samples: Math.min(2, gl.capabilities.maxSamples) });
    scene.traverseVisible(o => { if (drawable(o) && this.did.get(o) !== this.key(o) && !this.asked.includes(o)) fresh.push(o); });
    gl.setRenderTarget(this.target);
    try {
      for (const o of fresh) { if (performance.now() - from > (soft ? SOFT : TURN)) break; gl.compile(alone(o), camera, scene); this.asked.push(o); }
      // shaders are asked for all the while, but nothing more is drawn until the card is done
      for (let n = 0; idle && n < (soft ? NEW : 1) && (!n || performance.now() - from < SOFT); n++) {
        const now = soft ? this.some(1, 5) : this.some(); if (!now.length) break;
        this.asked = this.asked.filter(o => !now.includes(o)); this.draw(scene, now, () => gl.render(scene, camera)); for (const o of now) this.did.set(o, this.key(o));
      }
    } finally { gl.setRenderTarget(before); }
    if (!idle || fresh.length || this.asked.length) return false; if (this.through || !whole) return true;
    this.through = true; this.draw(scene, [], whole); return false;
  }
  /** Only these, with all the light there is. The rest is on no layer for as long. */
  private draw(scene: THREE.Scene, now: Drawn[], render: () => void) {
    const { gl } = this, away: [THREE.Object3D, number][] = [], c = gl.getContext() as WebGL2RenderingContext;
    scene.traverseVisible(o => { if (drawable(o) && !now.includes(o)) { away.push([o, o.layers.mask]); o.layers.mask = 0; } });
    try { render(); } finally { for (const [o, m] of away) o.layers.mask = m; }
    if (this.sync) c.deleteSync(this.sync); this.sync = c.fenceSync(c.SYNC_GPU_COMMANDS_COMPLETE, 0); c.flush();
  }
  /** Another yard: the way to the screen is new as well. */
  begin() { this.through = false; }
  dispose() { this.target?.dispose(); this.target?.depthTexture?.dispose(); if (this.sync) (this.gl.getContext() as WebGL2RenderingContext).deleteSync(this.sync); this.sync = null; this.asked = []; }
}
