import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { BoxGeometry, Color, EdgesGeometry, Matrix4, Quaternion, Raycaster, Vector2, Vector3 } from 'three';
import { obb, pieceCost, pieceLabel, pieceQ, sizeOf, shapeOfPart } from '../../sim/model.ts';
import { paint, useBrush } from '../rebuildBrush.ts';
import { rayBox } from './pick.ts';

/** Click the closest ghost, or sweep a screen-space disc over their centres.
 * Claim only paint gestures, leaving pan, zoom and camera mode to OrbitControls. */
export function BrushPointer() {
  const { gl, camera } = useThree();
  const base = useBrush(s => s.brush?.base), plan = useBrush(s => s.brush?.plan);
  // One draw call for the seams. Neighbouring stones otherwise read as a single slab.
  const outlines = useMemo(() => {
    if (!base?.broken || !plan) return null;
    const cube = new BoxGeometry(), edges = new EdgesGeometry(cube);
    const input = edges.getAttribute('position'), pos: number[] = [], colors: number[] = [];
    const transform = new Matrix4(), v = new Vector3(), color = new Color();
    for (const p of base.broken.pieces) {
      if (p.gear || p.round || !['board', 'stone'].includes(shapeOfPart(p))) continue;
      transform.compose(new Vector3(p.x, p.y, p.z), new Quaternion(...pieceQ(p)), new Vector3(...sizeOf(p)).multiplyScalar(1.005));
      color.setHex(plan.ready.has(p.id) ? 0x41ffac : plan.rejected.has(p.id) ? 0xff8664 : 0xf8fcff);
      for (let i = 0; i < input.count; i++) {
        v.fromBufferAttribute(input, i).applyMatrix4(transform);
        pos.push(v.x, v.y, v.z);
        colors.push(color.r, color.g, color.b);
      }
    }
    cube.dispose();
    edges.dispose();
    return { pos: new Float32Array(pos), colors: new Float32Array(colors) };
  }, [base, plan]);
  useEffect(() => {
    const el = gl.domElement, parent = el.parentElement!;
    const ring = document.createElement('div'), tip = document.createElement('span');
    ring.className = 'brush-ring';
    ring.hidden = true;
    ring.append(tip);
    document.body.append(ring);
    const ghosts = (base?.broken?.pieces ?? []).map(p => ({ p, box: obb(p) }));
    const ray = new Raycaster(), point = new Vector3(), ndc = new Vector2();
    let held: number | undefined, first = true, erase = false, drag = false, x = 0, y = 0;
    const hide = () => { ring.hidden = true; };
    const sample = (e: PointerEvent) => {
      const b = useBrush.getState().brush;
      if (!b || b.mode === 'Camera' || (held === undefined && e.buttons)) return hide();
      const rect = el.getBoundingClientRect();
      const dx = e.clientX - x, dy = e.clientY - y, length2 = dx * dx + dy * dy;
      if (held === e.pointerId && length2 > 9) drag = true;
      ndc.set(2 * (e.clientX - rect.left) / rect.width - 1, 1 - 2 * (e.clientY - rect.top) / rect.height);
      ray.setFromCamera(ndc, camera);
      const hits = new Set<string>();
      let closest = Infinity, hover;
      for (const { p, box } of ghosts) {
        const hit = rayBox(ray.ray, box);
        if (hit && hit.t < closest) { closest = hit.t; hover = p; }
        if (!drag) continue;
        point.fromArray(box.c).project(camera);
        if (Math.abs(point.z) > 1) continue;
        const u = rect.left + (point.x + 1) * rect.width / 2 - x;
        const v = rect.top + (1 - point.y) * rect.height / 2 - y;
        const t = Math.max(0, Math.min(1, (u * dx + v * dy) / (length2 || 1)));
        if ((u - t * dx) ** 2 + (v - t * dy) ** 2 <= b.radius ** 2) hits.add(p.id);
      }
      const remove = held === undefined ? b.mode === 'Erase' || e.shiftKey : erase;
      ring.hidden = false;
      ring.style.left = e.clientX + 'px';
      ring.style.top = e.clientY + 'px';
      ring.style.width = ring.style.height = b.radius * 2 + 'px';
      ring.dataset.erase = String(remove);
      tip.style.left = e.clientX > rect.right - 220 ? 'auto' : '60%';
      tip.style.right = e.clientX > rect.right - 220 ? '60%' : 'auto';
      tip.textContent = hover ? pieceLabel(hover.id, hover) + ' · ' +
        (b.plan.rejected.get(hover.id) ?? (b.plan.wanted.has(hover.id) ? 'Selected' : pieceCost(hover) + ' credits')) : '';
      if (held !== e.pointerId) return;
      if (hover) hits.add(hover.id);
      if (paint(hits, erase, first)) first = false;
      if (drag) { x = e.clientX; y = e.clientY; }
    };
    const down = (e: PointerEvent) => {
      const b = useBrush.getState().brush;
      if (!b || b.mode === 'Camera' || e.button !== 0 || !e.isPrimary || held !== undefined) return;
      e.preventDefault();
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      held = e.pointerId;
      erase = b.mode === 'Erase' || e.shiftKey;
      first = true;
      x = e.clientX; y = e.clientY;
      sample(e);
    };
    const up = (e: PointerEvent) => {
      if (held !== e.pointerId) return;
      if (e.type === 'pointerup') sample(e);
      held = undefined;
      drag = false;
      if (e.pointerType === 'touch' || e.type === 'pointercancel') hide();
    };
    parent.addEventListener('pointerdown', down, true);
    el.addEventListener('pointermove', sample);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('pointerleave', hide);
    return () => {
      ring.remove();
      parent.removeEventListener('pointerdown', down, true);
      el.removeEventListener('pointermove', sample);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('lostpointercapture', up);
      el.removeEventListener('pointerleave', hide);
    };
  }, [camera, gl, base]);
  return outlines && <lineSegments frustumCulled={false}>
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" args={[outlines.pos, 3]} />
      <bufferAttribute attach="attributes-color" args={[outlines.colors, 3]} />
    </bufferGeometry>
    <lineBasicMaterial vertexColors transparent opacity={.8} depthWrite={false} toneMapped={false} />
  </lineSegments>;
}
