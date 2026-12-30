// Which part of a picture anything burning, molten or magical is in, so that the glow around it is only made there, and not at all where nothing glows.
// Worked out afresh for every picture from what is in it: nothing is remembered, so a jump and a replay look the same.
import * as THREE from 'three';

/** Shares of the picture's height squared: a source smaller than the first leaves no glow anybody could see, one of the second has all of it. */
const FAINT = 1.5e-6, FULL = 9e-6;
const V = new THREE.Vector3(), M = new THREE.Matrix4(), step = THREE.MathUtils.smoothstep;
export class Glow {
  /** left, bottom, right, top of all that glows, 0 to 1 across the picture */
  x0 = 1; y0 = 1; x1 = 0; y1 = 0;
  private sum = 0; private view = new THREE.Matrix4(); private tall = 1; private wide = 1; private noted: number[] = [];
  /** 0 when there is nothing to see, 1 for a torch across the yard. */
  get strength() { return step(this.sum, FAINT, FULL); }
  begin(camera: THREE.Camera) {
    this.x0 = this.y0 = 1; this.x1 = this.y1 = this.sum = 0; this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.wide = camera.projectionMatrix.elements[0]; this.tall = camera.projectionMatrix.elements[5];
    const N = this.noted; for (let i = 0; i < N.length; i += 5) this.at(N[i], N[i + 1], N[i + 2], N[i + 3], N[i + 4]); N.length = 0;
  }
  /** Something that shines, r metres around a point. power: how strongly. */
  at(x: number, y: number, z: number, r: number, power = 1) {
    if (power <= 0) return; const e = this.view.elements, w = e[3] * x + e[7] * y + e[11] * z + e[15];
    const cx = e[0] * x + e[4] * y + e[8] * z + e[12], cy = e[1] * x + e[5] * y + e[9] * z + e[13], a0 = r * this.wide, b0 = r * this.tall;
    if (w < -r) return; if (w < r + .1) { // level with the eye: beside it, or around it
      if (Math.abs(cx) - a0 > w + r || Math.abs(cy) - b0 > w + r) return; this.x0 = this.y0 = 0; this.x1 = this.y1 = 1; this.sum += power; return;
    }
    const X = cx / w, Y = cy / w, a = a0 / w, b = b0 / w;
    if (X - a > 1 || X + a < -1 || Y - b > 1 || Y + b < -1) return;
    this.sum += Math.min(1, b * b * .78 * .25 * power);
    this.x0 = Math.max(0, Math.min(this.x0, (X - a) * .5 + .5)); this.x1 = Math.min(1, Math.max(this.x1, (X + a) * .5 + .5)); this.y0 = Math.max(0, Math.min(this.y0, (Y - b) * .5 + .5)); this.y1 = Math.min(1, Math.max(this.y1, (Y + b) * .5 + .5));
  }
  /** Particles, as they are handed to the graphics card: place and size, speed and stretch, colour and strength, kind and glow. */
  sparks(P: ArrayLike<number>, S: ArrayLike<number>, C: ArrayLike<number>, T: ArrayLike<number>, n: number) {
    for (let i = 0; i < n * 4; i += 4) {
      const g = T[i + 2]; if (g < .05 || C[i] < .3 && C[i + 1] < .3) continue;
      const long = S[i + 3] > 0 ? S[i + 3] * Math.hypot(S[i], S[i + 1], S[i + 2]) : 0; this.at(P[i], P[i + 1], P[i + 2], P[i + 3] + long, g * C[i + 3] * P[i + 3] / (P[i + 3] + long));
    }
  }
  /** Something seen while the picture is drawn, counted when its glow is made. */
  note(x: number, y: number, z: number, r: number, power = 1) { if (this.noted.length < 1000) this.noted.push(x, y, z, r, power); }
  /** For a picture that has no glow, so that what was seen in it is not counted in the next. */
  forget() { this.noted.length = 0; }
}
export const glow = new Glow();

/** Where a shape has panes that are lit from inside, or null. Surfaces are told apart by the first number of aS, see material.ts. */
const PANES = new WeakMap<THREE.BufferGeometry, THREE.Sphere | null>(), LAMP = 8;
export function panes(g: THREE.BufferGeometry) {
  let s = PANES.get(g); if (s !== undefined) return s; const a = g.attributes.aS, p = g.attributes.position; s = null;
  if (a && p) { const box = new THREE.Box3(); for (let i = 0; i < p.count; i++) if (Math.abs(a.getX(i) - LAMP) < .5) box.expandByPoint(V.fromBufferAttribute(p, i)); if (!box.isEmpty()) s = box.getBoundingSphere(new THREE.Sphere()); }
  PANES.set(g, s); return s;
}
/** Hung on whatever may have lit panes: tells the glow where they are. bright: how strongly lamps burn at this hour. */
export function lanterns(g: THREE.BufferGeometry, o: THREE.Object3D, bright: number) {
  if (bright < .5) return; const s = panes(g); if (!s) return; const many = o as THREE.InstancedMesh, n = many.isInstancedMesh ? many.count : 1;
  if (n > 60) return glow.note(0, 0, 0, 1e4);
  for (let i = 0; i < n; i++) { if (many.isInstancedMesh) { many.getMatrixAt(i, M); M.premultiply(o.matrixWorld); } else M.copy(o.matrixWorld); V.copy(s.center).applyMatrix4(M); glow.note(V.x, V.y, V.z, s.radius * M.getMaxScaleOnAxis(), .2); }
}
/** Hung on fire and coals. Those that have gone out say so in the second number of iA. */
export function burning(o: THREE.InstancedMesh, r: number) { const out = o.geometry.attributes.iA; for (let i = 0; i < Math.min(o.count, 40); i++) { if (out && out.getY(i) > .95) continue; o.getMatrixAt(i, M); V.setFromMatrixPosition(M).applyMatrix4(o.matrixWorld); glow.note(V.x, V.y, V.z, r); } }
