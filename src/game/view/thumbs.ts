// Pictures for the build bar, drawn once per tool by the game's own painter, so a tile looks like what lands in the yard.
import * as THREE from 'three';
import { Painter, stillThings } from './painter.ts';
import { FLAT, isUnitTool, placedAlone, type Tool } from '../editing.ts';
import { SPEC } from '../../sim/model.ts';

const SIZE = 112, made = new Map<Tool, string | null>();
let kit: { r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; painter: Painter } | null = null;
function setup() {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(SIZE, SIZE, false); r.setClearColor(0, 0);
  const scene = new THREE.Scene(), painter = new Painter(), sun = new THREE.DirectionalLight('#fff4e0', 2.4); sun.position.set(3, 6, 4);
  scene.add(new THREE.HemisphereLight('#dfe8ee', '#5a4a36', 1.4), sun, painter.group);
  return { r, scene, cam: new THREE.PerspectiveCamera(30, 1, 0.05, 200), painter };
}
/** A data URL of the tool's picture, or null for people, or when WebGL is missing. */
export function thumb(t: Tool): string | null {
  if (made.has(t)) return made.get(t)!;
  let url: string | null = null;
  try {
    const bp = { ...placedAlone(t), fastenings: [] }; // ties left out: a picture of the piece, not its knots
    if (!isUnitTool(t) && bp.pieces.length && typeof document !== 'undefined') {
      const k = kit ??= setup();
      k.painter.paint({ time: 0, dt: 1, tick: 0, rec: null, still: stillThings(bp, FLAT), ghosts: [], blueprint: bp, ties: [], sel: null, target: null, overlay: false, only: null, wind: 0, hide: null, lens: null });
      k.painter.group.updateMatrixWorld(true);
      const box = new THREE.Box3(); for (const q of bp.pieces) { const [hx, hy, hz] = SPEC[q.kind].size.map(v => v / 2), r = Math.max(hx, hz); box.expandByPoint(new THREE.Vector3(q.x - r, q.y - hy, q.z - r)).expandByPoint(new THREE.Vector3(q.x + r, q.y + hy, q.z + r)); }
      const ball = box.getBoundingSphere(new THREE.Sphere()); // the pieces' own extent: the painter's group also holds empty batches
      k.cam.position.copy(ball.center).add(new THREE.Vector3(1, 0.75, 1.35).normalize().multiplyScalar(ball.radius / Math.sin(THREE.MathUtils.degToRad(15)) * 1.02));
      k.cam.lookAt(ball.center); k.r.render(k.scene, k.cam); url = k.r.domElement.toDataURL('image/webp');
    }
  } catch (e) { console.warn('thumb', t, e); }
  made.set(t, url); return url;
}
