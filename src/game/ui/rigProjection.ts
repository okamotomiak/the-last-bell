import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { knotAt, sizeOf, type Piece, type V3 } from '../../sim/model.ts';
import { spine, type Knot } from '../ropeEditor.ts';
import { live } from '../view/live.ts';

export type View = 'yard' | 'front' | 'side' | 'plan';
export type XY = { x: number; y: number };
export type Frame = { centre: V3; scale: number };
export const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: XY, b: XY, t: number) => ({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
export const fraction = (p: XY, a: XY, b: XY) =>
  Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (distance(a, b) ** 2 || 1)));
export const proximity = (p: XY, a: XY, b: XY) => distance(p, lerp(a, b, fraction(p, a, b)));
export const grid = (n: number, snap: boolean) => Math.round(n * (snap ? 4 : 100)) / (snap ? 4 : 100);
export const orbit = () => live.orbit as unknown as { object: PerspectiveCamera; target: Vector3 } | null;
export function projection(view: View, w: number, h: number, frame: Frame) {
  const { scale, centre } = frame;
  const camera = orbit()?.object;
  const vec = new Vector3();
  const axis = view === 'side' ? 2 : 0,
    vertical = view === 'plan' ? 2 : 1,
    sign = view === 'plan' ? 1 : -1;
  const left = w / 2 - scale * centre[axis],
    top = h / 2 - sign * scale * centre[vertical];
  function screen(p: V3) {
    if (view !== 'yard' || !camera) return { x: left + p[axis] * scale, y: top + sign * p[vertical] * scale };
    vec.fromArray(p).project(camera);
    return { x: ((vec.x + 1) * w) / 2, y: ((1 - vec.y) * h) / 2 };
  }
  function world(pt: XY, origin: V3, floor = false): V3 {
    if (view !== 'yard' || !camera) {
      const pos: V3 = [...origin];
      pos[axis] = (pt.x - left) / scale;
      pos[vertical] = (pt.y - top) / (scale * sign);
      return pos;
    }
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2((2 * pt.x) / w - 1, 1 - (2 * pt.y) / h), camera);
    const normal = floor ? new Vector3(0, 1, 0) : camera.getWorldDirection(new Vector3());
    const plane = new Plane().setFromNormalAndCoplanarPoint(normal, new Vector3(...origin));
    return (ray.ray.intersectPlane(plane, new Vector3())?.toArray() as V3) ?? origin;
  }
  const lines = (parts: Piece[]) =>
    parts
      .map((p) => {
        const axis = spine(p),
          pos = (t: number) => screen(knotAt(p, axis(t).point));
        const a = pos(-1),
          b = pos(1);
        // Project each dot independently so the far end stays on the model.
        const dims = sizeOf(p);
        const steps = Math.max(2, Math.min(12, 2 * Math.round(Math.min(Math.max(...dims) / 0.8, distance(a, b) / 48))));
        const dots = Array.from({ length: steps + 1 }, (_, i) => {
          const t = 1.9 * (i / steps - 0.5);
          return { ...pos(t), k: axis(t) };
        });
        return { p, a, b, dots, axis };
      })
      .filter(
        (l) =>
          Math.max(l.a.x, l.b.x) >= -40 &&
          Math.min(l.a.x, l.b.x) < w + 40 &&
          Math.max(l.a.y, l.b.y) >= -40 &&
          Math.min(l.a.y, l.b.y) < h + 40,
      );
  return { screen, world, lines, axis, vertical, sign, left, top };
}
export type Line = ReturnType<ReturnType<typeof projection>['lines']>[number];
export function nearest(pt: XY, lines: Line[], snap: boolean, skip: string[] = []): Knot | undefined {
  let best = 23,
    found: Knot | undefined;
  for (const l of lines) {
    if (skip.includes(l.p.id)) continue;
    const d = proximity(pt, l.a, l.b);
    if (d > best) continue;
    if (snap) {
      for (const dot of l.dots) {
        const gap = distance(dot, pt);
        if (gap < best) {
          best = gap;
          found = dot.k;
        }
      }
    } else {
      best = d;
      // Interpolate inside the closest projected interval, even in perspective.
      let idx = 0;
      while (idx < l.dots.length - 2 && fraction(pt, l.dots[idx], l.dots[idx + 1]) >= 1) idx++;
      const t = (idx + fraction(pt, l.dots[idx], l.dots[idx + 1])) / (l.dots.length - 1);
      found = l.axis(1.9 * (t - 0.5));
    }
  }
  return found;
}
