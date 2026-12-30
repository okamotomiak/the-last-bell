import type { WebGLRenderer } from 'three';

/**
 * Gives up a canvas for good. three.js frees its own things but leaves the context to the browser, which keeps it, with every texture and shader in it.
 * After sixteen of them it takes the oldest away, and that would be the yard. A canvas that is still on the page is about to be drawn on again and keeps its context.
 */
export function letGo(gl: WebGLRenderer) {
  gl.dispose(); setTimeout(() => { if (!gl.domElement.isConnected) gl.forceContextLoss(); });
}
