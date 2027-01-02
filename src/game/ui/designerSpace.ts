import { Box3, OrthographicCamera, Quaternion, Ray, Raycaster, Vector2, Vector3 } from 'three';
import { centre, eyes, half } from '../designer.ts';
import { knotAt, pieceQ, sizeOf, type Piece, type V3 } from '../../sim/model.ts';
import { add, rot } from '../../sim/math.ts';
import type { Q4 } from '../../sim/model.ts';
import type { Knot } from '../ropeEditor.ts';
import { railProfile } from '../../sim/rail.ts';
import { SPIKE } from '../../sim/spikes.ts';
import { flatbed, ring, triggers } from '../../sim/fittings.ts';

export type Viewpoint = 'Angle' | 'Front' | 'Side' | 'Top';
export type XY = { x: number; y: number };
export type ViewState = { view: Viewpoint; zoom: number; focus: V3; yaw: number; pitch: number };
export function viewpoint(view: Viewpoint = 'Angle', zoom = 1): ViewState {
  return {
    view,
    zoom,
    focus: [0, view === 'Top' ? 0 : 2.15, 0],
    yaw: view === 'Side' ? -Math.PI / 2 : view === 'Angle' ? 0.48 : 0,
    pitch: view === 'Top' ? Math.PI / 2 : view === 'Angle' ? 0.48 : 0,
  };
}
/** Tip the Angle view by some radians. It goes on under the ground, and below zero looks up at the undersides.
 * It skips the flat angles between, where a pointer no longer says where on the ground it is. */
export function tip(pitch: number, by: number) {
  const to = pitch + by;
  return Math.min(1.45, Math.max(0.14, Math.abs(to))) * (to < 0 ? -1 : 1);
}
/** Is this the Angle view from below? */
export const isUnder = (s: ViewState) => s.view === 'Angle' && s.pitch < 0;
/** The Angle view from above or from below. Coming from Angle it keeps the place, the side and the zoom. */
export function lookFrom(state: ViewState, below: boolean): ViewState {
  const from = state.view === 'Angle' ? state : viewpoint('Angle');
  return { ...from, pitch: Math.abs(from.pitch) * (below ? -1 : 1) };
}
export const gap = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);
export function onSegment(p: XY, a: XY, b: XY) {
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (gap(a, b) ** 2 || 1)));
  return gap(p, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
}

/** The outline round some points on the screen, for an SVG polygon. */
export function hull(corners: XY[]) {
  const side = (pts: XY[]) => {
    const side: XY[] = [];
    for (const p of pts) {
      while (side.length > 1) {
        const a = side.at(-2)!,
          b = side.at(-1)!;
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break;
        side.pop();
      }
      side.push(p);
    }
    side.pop();
    return side;
  };
  corners.sort((a, b) => a.x - b.x || a.y - b.y);
  return [...side(corners), ...side(corners.reverse())].map((p) => p.x + ',' + p.y).join(' ');
}

export function drawingSpace(w: number, h: number, state: ViewState, top = 0) {
  const { focus, zoom, view, yaw, pitch } = state;
  const distance = Math.max(50, Math.abs(focus[1]) + top + 30, 15 / zoom);
  const scale = Math.max(Number.EPSILON, Math.min(w / 9.2, h / 7.5) * zoom);
  const camera = new OrthographicCamera(-w / (2 * scale), w / (2 * scale), h / (2 * scale), -h / (2 * scale), 0.1, distance * 3);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(-pitch, yaw, 0);
  camera.position
    .set(0, 0, distance)
    .applyQuaternion(camera.quaternion)
    .add(new Vector3(...focus));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const screen = (a: V3): XY => {
    const p = new Vector3(...a).project(camera);
    return { x: ((p.x + 1) * w) / 2, y: ((1 - p.y) * h) / 2 };
  };
  const ray = (p: XY): Ray => {
    const r = new Raycaster();
    r.setFromCamera(new Vector2((2 * p.x) / w - 1, 1 - (2 * p.y) / h), camera);
    return r.ray;
  };
  const axis = view === 'Top' || view === 'Angle' ? 1 : view === 'Side' ? 0 : 2;
  const world = (p: XY, plane = 0): V3 => {
    const r = ray(p);
    const d = (plane - r.origin.getComponent(axis)) / r.direction.getComponent(axis);
    return r.at(d, new Vector3()).toArray() as V3;
  };
  const hit = (pt: XY, objects: Piece[]) => {
    const r = ray(pt);
    let near = Infinity,
      best: Piece | undefined;
    for (const p of objects) {
      const inv = new Quaternion(...pieceQ(p)).invert();
      const half = new Vector3(...sizeOf(p)).multiplyScalar(0.5);
      const line = new Ray(
        r.origin
          .clone()
          .sub(new Vector3(...centre(p)))
          .applyQuaternion(inv),
        r.direction.clone().applyQuaternion(inv),
      );
      // A small grip around thin edges scales with the screen.
      const point = line.intersectBox(new Box3(half.clone().negate(), half).expandByScalar(4 / scale), new Vector3());
      if (!point) continue;
      const depth = point.distanceTo(line.origin);
      if (depth < near) {
        near = depth;
        best = p;
      }
    }
    return best;
  };
  /** The face of a part under the pointer. Seen square on, a tap near an edge means the side that edge belongs to. */
  const faceAt = (pt: XY, p: Piece) => {
    const inv = new Quaternion(...pieceQ(p)).invert(), r = ray(pt), h = sizeOf(p).map((n) => n / 2);
    const from = r.origin.sub(new Vector3(...centre(p))).applyQuaternion(inv).toArray(), v = r.direction.applyQuaternion(inv).toArray();
    let near = -Infinity, k = 0;
    for (const i of [0, 1, 2]) {
      if (Math.abs(v[i]) < 1e-6) continue;
      const d = (-Math.sign(v[i]) * h[i] - from[i]) / v[i];
      if (d > near) [near, k] = [d, i];
    }
    if (view !== 'Angle') {
      const edges = [0, 1, 2].filter((i) => i !== k).map((i) => {
        const at = from[i] + near * v[i];
        return { i, at, left: (h[i] - Math.abs(at)) * scale };
      }).filter((e) => e.left < Math.min(12, (h[e.i] * scale * 2) / 3)).sort((a, b) => a.left - b.left);
      if (edges[0]) return 2 * edges[0].i + (edges[0].at > 0 ? 1 : 0);
    }
    return 2 * k + (v[k] < 0 ? 1 : 0);
  };
  /** That face, drawn out. An edge-on face gets a band as wide as its spikes are long. */
  const facePlan = (p: Piece, face: number) => {
    const k = face >> 1, s = face & 1 ? 1 : -1, [i, j] = [0, 1, 2].filter((n) => n !== k), h = sizeOf(p).map((n) => n / 2);
    return [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map(([a, b, out]) => {
      const at: V3 = [0, 0, 0];
      at[k] = s * (h[k] + out * SPIKE.long);
      at[i] = a * h[i];
      at[j] = b * h[j];
      return screen(knotAt(p, at));
    });
  };
  const grips = (parts: Piece[]) => parts.flatMap((p) => eyes(p).map((k) => ({ ...screen(knotAt(p, k.point)), k })));
  const knot = (pt: XY, parts: Piece[], snap: boolean): Knot | undefined => {
    const body = hit(pt, parts);
    const targets = body ? [body] : parts;
    let best: Knot | undefined,
      d = body ? Infinity : 22;
    if (!snap && body && !ring(body.gear?.kind)) {
      // Select a continuous point on the centre plane of the most visible
      // face. The inverse rotation also handles diagonals and turned beams.
      const inv = new Quaternion(...pieceQ(body)).invert(),
        r = ray(pt);
      const from = r.origin.sub(new Vector3(...centre(body))).applyQuaternion(inv),
        v = r.direction.applyQuaternion(inv);
      const normal = v.toArray().map(Math.abs),
        i = normal.indexOf(Math.max(...normal));
      const dims = sizeOf(body);
      const point = from
        .addScaledVector(v, -from.getComponent(i) / v.getComponent(i))
        .toArray()
        .map((n, j) => Math.min(dims[j] / 2, Math.max(-dims[j] / 2, n))) as V3;
      if (body.round) {
        const far = Math.hypot(...point) / (dims[0] / 2);
        if (far > 1) point.forEach((n, j) => (point[j] = n / far));
      }
      return { id: body.id, point };
    }
    // In elevation several eyes can project to a single dot. Prefer the
    // centred attachment so a level deck is not hung by its hidden back edge.
    let thickness = Infinity;
    for (const item of grips(targets)) {
      const dist = gap(item, pt);
      const through = Math.abs(
        new Vector3(...item.k.point)
          .applyQuaternion(new Quaternion(...pieceQ(targets.find((p) => p.id === item.k.id)!)))
          .getComponent(axis),
      );
      if (dist < d - 0.01 || (Math.abs(dist - d) < 0.01 && through < thickness)) {
        best = item.k;
        d = dist;
        thickness = through;
      }
    }
    return best;
  };
  const outline = (p: Piece, at?: V3, q?: Q4) => {
    if (p.round) {
      const c = screen(at ?? centre(p)), r = (sizeOf(p)[0] / 2) * scale;
      return Array.from({ length: 24 }, (_, i) => c.x + r * Math.cos((i * Math.PI) / 12) + ',' + (c.y + r * Math.sin((i * Math.PI) / 12))).join(' ');
    }
    const corners: XY[] = [];
    const dims = sizeOf(p);
    for (const x of [-0.5, 0.5])
      for (const y of [-0.5, 0.5])
        for (const z of [-0.5, 0.5]) {
          const local: V3 = [x * dims[0], y * dims[1], z * dims[2]];
          corners.push(screen(at && q ? add(at, rot(q, local)) : knotAt(p, local)));
        }
    return hull(corners);
  };
  // A contact switch sits above a gate in plan view. The first click
  // must find the switch, the second must reach the leaf underneath.
  const signalHit = (pt: XY, objects: Piece[], destination: boolean) =>
    hit(
      pt,
      objects.filter((p) => p.gear && triggers(p.gear.kind) !== destination),
    );
  return { w, h, scale, axis, camera, screen, world, hit, faceAt, facePlan, signalHit, grips, knot, outline };
}
export type Space = ReturnType<typeof drawingSpace>;
export function fitView(state: ViewState, parts: Piece[], w: number, h: number, anchors: V3[] = []): ViewState {
  if (!parts.length) return viewpoint(state.view);
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const p of parts)
    for (const i of [0, 1, 2]) {
      min[i] = Math.min(min[i], centre(p)[i] - half(p)[i]);
      // The gate's collider is the leaf. Its frame and full travel extend above it.
      const top = p.kind === 'gate' && i === 1 ? p.y - half(p)[1] + 5.5 : centre(p)[i] + half(p)[i];
      max[i] = Math.max(max[i], top);
    }
  for (const p of parts) if (p.gear && flatbed(p.gear)) {
    for (const pt of railProfile(p.gear).points) {
      const end = knotAt(p,[0,pt.y,pt.x]);
      for(const i of [0,1,2]) {
        min[i]=Math.min(min[i],end[i]-half(p)[i]);
        max[i]=Math.max(max[i],end[i]+half(p)[i]);
      }
    }
  }
  for (const point of anchors) for (const i of [0, 1, 2]) {
    min[i] = Math.min(min[i], point[i]);
    max[i] = Math.max(max[i], point[i]);
  }
  min[1] = 0;
  const focus = min.map((n, i) => (n + max[i]) / 2) as V3;
  const s = drawingSpace(w, h, { ...state, focus, zoom: 1 });
  let dx = 0,
    dy = 0;
  for (const x of [min[0], max[0]])
    for (const y of [min[1], max[1]])
      for (const z of [min[2], max[2]]) {
        const p = s.screen([x, y, z]);
        dx = Math.max(dx, Math.abs(p.x - w / 2));
        dy = Math.max(dy, Math.abs(p.y - h / 2));
      }
  return { ...state, focus, zoom: Math.max(Number.EPSILON, Math.min(2, w / (dx * 2.6), h / (dy * 2.7))) };
}
