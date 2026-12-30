import { EventDispatcher, type WebGLRenderer } from 'three';

type Hears = Parameters<EventDispatcher<{ dispose: object }>['addEventListener']>[1];
const loans = new WeakMap<WebGLRenderer, Map<EventDispatcher<{ dispose: object }>, Set<Hears>>>();
/**
 * For a canvas that will be given up while the yard's stays. three.js listens at every material, shape and picture it draws, and goes on listening after its end. What both canvases
 * draw would so keep the dead one, with all its shaders, for as long as the game is open. This notes where it listens, and letGo takes that back.
 */
export function onLoan(gl: WebGLRenderer) {
  const at = new Map<EventDispatcher<{ dispose: object }>, Set<Hears>>(), P = EventDispatcher.prototype as EventDispatcher<{ dispose: object }>; loans.set(gl, at);
  const noting = <A extends unknown[], R>(f: (...a: A) => R) => (...a: A): R => {
    const add = P.addEventListener; P.addEventListener = function (this: EventDispatcher<{ dispose: object }>, type, hears) { if (type === 'dispose') { let s = at.get(this); if (!s) at.set(this, s = new Set()); s.add(hears as Hears); } return add.call(this, type, hears as Hears); };
    try { return f.apply(gl, a); } finally { P.addEventListener = add; }
  };
  gl.render = noting(gl.render); gl.compile = noting(gl.compile); return gl;
}

/**
 * Gives up a canvas for good. three.js frees its own things but leaves the context to the browser, which keeps it, with every texture and shader in it.
 * After sixteen of them it takes the oldest away, and that would be the yard. A canvas that is still on the page is about to be drawn on again and keeps its context.
 */
export function letGo(gl: WebGLRenderer) {
  gl.dispose(); loans.get(gl)?.forEach((s, o) => s.forEach(f => o.removeEventListener('dispose', f))); loans.delete(gl); setTimeout(() => { if (!gl.domElement.isConnected) gl.forceContextLoss(); });
}
