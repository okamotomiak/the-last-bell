// Flat drawn marks: rings, crosses, routes, lanes and corner brackets, all built from bars in one draw call, plus a faint pass that shows through walls.
import * as THREE from 'three';
import type { OBB, V3 } from '../../sim/model.ts';

export const TONE = { chalk: new THREE.Color('#f4ead0'), ochre: new THREE.Color('#ffc15a'), ember: new THREE.Color('#f2573a'), verd: new THREE.Color('#7fe0bd'), dim: new THREE.Color('#8d948f') };
const A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4();
/** The box round someone placed while building. They always stand, so it is always upright: a replay turns its own box with the body. */
export const personBox = (u: { x: number; y: number; z: number }): OBB => ({ c: [u.x, u.y + 0.9, u.z], h: [0.34, 0.92, 0.34], ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] });
/** The layer of what is only drawn on. The camera sees it, a reflection in water does not. */
export const DRAWN = 1;
export class Marks {
  group = new THREE.Group(); private top: THREE.InstancedMesh; private low: THREE.InstancedMesh; private n = 0; private cap = 1600;
  constructor() {
    const g = new THREE.BoxGeometry(1, 1, 1), mat = (o: number, test: boolean) => new THREE.MeshBasicMaterial({ transparent: true, opacity: o, depthWrite: false, depthTest: test, fog: false, toneMapped: false });
    this.top = new THREE.InstancedMesh(g, mat(0.95, true), this.cap); this.low = new THREE.InstancedMesh(g, mat(0.2, false), this.cap); this.top.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3), 3); this.low.instanceColor = this.top.instanceColor; this.low.instanceMatrix = this.top.instanceMatrix;
    for (const m of [this.low, this.top]) { m.frustumCulled = false; m.raycast = () => {}; m.renderOrder = 6; m.layers.set(DRAWN); this.group.add(m); }
  }
  begin() { this.n = 0; }
  end() { for (const m of [this.top, this.low]) { m.count = this.n; m.visible = this.n > 0; } if (!this.n) return; const a = this.top.instanceMatrix, c = this.top.instanceColor!; for (const b of [a, c]) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * b.itemSize); b.needsUpdate = true; } }
  bar(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, c: THREE.Color, k = 1) {
    if (this.n >= this.cap) return; X.set(bx - ax, by - ay, bz - az); const L = X.length(); if (L < 1e-4) return; X.divideScalar(L); Z.crossVectors(X, Math.abs(X.y) > 0.95 ? A.set(0, 0, 1) : UP).normalize(); Y.crossVectors(Z, X); X.multiplyScalar(L); Y.multiplyScalar(Math.min(w, 0.03)); Z.multiplyScalar(w);
    M.makeBasis(X, Y, Z).setPosition((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); M.toArray(this.top.instanceMatrix.array, this.n * 16); const o = this.n++ * 3, a = this.top.instanceColor!.array; a[o] = c.r * k; a[o + 1] = c.g * k; a[o + 2] = c.b * k;
  }
  /** gap 0 is a closed ring, 0.5 is half dashes. spin in radians. */
  ring(x: number, y: number, z: number, r: number, w: number, c: THREE.Color, gap = 0, n = 32, spin = 0) { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + spin, b = ((i + 1 - gap) / n) * 6.2832 + spin + (gap ? 0 : 0.01); this.bar(x + Math.cos(a) * r, y, z + Math.sin(a) * r, x + Math.cos(b) * r, y, z + Math.sin(b) * r, w, c); } }
  cross(x: number, y: number, z: number, s: number, w: number, c: THREE.Color) { this.bar(x - s, y, z - s, x + s, y, z + s, w, c); this.bar(x - s, y, z + s, x + s, y, z - s, w, c); }
  chevron(x: number, y: number, z: number, dx: number, dz: number, s: number, w: number, c: THREE.Color) { const px = -dz, pz = dx; this.bar(x - dx * s + px * s, y, z - dz * s + pz * s, x, y, z, w, c); this.bar(x - dx * s - px * s, y, z - dz * s - pz * s, x, y, z, w, c); }
  dashes(p: V3[], w: number, c: THREE.Color, on = 0.28, off = 0.2) { let at = 0; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (L < 1e-4) continue; for (let s = -at; s < L; s += on + off) { const u = Math.max(0, s) / L, v = Math.min(L, s + on) / L; if (v > u) this.bar(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v, a[2] + (b[2] - a[2]) * v, w, c); } at = (at + L) % (on + off); } }
  /** A line round the top of something flat, where brackets would run into each other. */
  rim(o: OBB, w: number, c: THREE.Color) {
    const [x, y, z] = o.c, [a, h, b] = o.h, p: V3[] = [[x - a, y + h, z - b], [x + a, y + h, z - b], [x + a, y + h, z + b], [x - a, y + h, z + b]];
    for (let i = 0; i < 4; i++) this.bar(...p[i], ...p[(i + 1) % 4], w, c);
  }
  /** Corner brackets around a box. */
  brackets(o: OBB, pad: number, w: number, c: THREE.Color) {
    for (let s = 0; s < 8; s++) { const g = [s & 1 ? 1 : -1, s & 2 ? 1 : -1, s & 4 ? 1 : -1]; A.set(o.c[0], o.c[1], o.c[2]); for (let k = 0; k < 3; k++) A.addScaledVector(B.set(...o.ax[k]), g[k] * (o.h[k] + pad)); const x = A.x, y = A.y, z = A.z; for (let k = 0; k < 3; k++) { const L = Math.min(0.28, (o.h[k] + pad) * 0.7), a = o.ax[k]; this.bar(x, y, z, x - a[0] * g[k] * L, y - a[1] * g[k] * L, z - a[2] * g[k] * L, w, c); } }
  }
  dispose() { this.top.geometry.dispose(); for (const m of [this.top, this.low]) { (m.material as THREE.Material).dispose(); m.dispose(); } }
}
