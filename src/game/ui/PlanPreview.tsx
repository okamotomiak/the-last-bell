'use client';
import { useEffect, useRef, useState } from 'react';
import type { TrapPlan } from '../trapPlans.ts';
import { blank } from '../designer.ts';
import { drawingSpace, fitView, viewpoint } from './designerSpace.ts';
import { linesAt, planCamera } from './DesignScene.tsx';
import './planPreview.css';

const visible = new Map<HTMLCanvasElement, TrapPlan>();
const pending = new Set<HTMLCanvasElement>();
let camera: ReturnType<typeof planCamera> | undefined;
let frame = 0;

function queue(canvas: HTMLCanvasElement) {
  pending.add(canvas);
  if (!frame) frame = requestAnimationFrame(renderNext);
}

// One plan per frame, including when the designer finishes loading detailed models.
function renderNext() {
  frame = 0;
  const canvas = pending.values().next().value;
  if (!canvas) return;
  pending.delete(canvas);
  const plan = visible.get(canvas);
  if (plan) {
    try {
      camera ??= planCamera(() => visible.forEach((_, el) => queue(el)));
      const bp = { ...blank(), pieces: plan.pieces, fastenings: plan.fastenings };
      const routes = linesAt(bp, null, 0);
      const w = 360, h = 240;
      // A trip line can be well outside the timber frame.
      const anchors = routes.flatMap(r => [...r.points, ...(r.wire ?? [])]);
      const view = fitView(viewpoint(), bp.pieces, w, h, anchors);
      camera.draw(canvas, bp, drawingSpace(w, h, view), routes);
    } catch (error) {
      console.warn('Could not preview saved trap', error);
      canvas.parentElement?.setAttribute('hidden', '');
    }
  }
  if (pending.size) frame = requestAnimationFrame(renderNext);
}

export function PlanPreview({ plan }: { plan: TrapPlan }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [large, setLarge] = useState(false);
  useEffect(() => {
    if (large) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [large]);
  useEffect(() => {
    const el = ref.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        visible.set(el, plan);
        queue(el);
      } else {
        visible.delete(el);
        pending.delete(el);
      }
    }, { rootMargin: '100px' });
    observer.observe(el);
    return () => {
      observer.disconnect();
      visible.delete(el);
      pending.delete(el);
      if (!visible.size) {
        cancelAnimationFrame(frame);
        frame = 0;
        camera?.dispose();
        camera = undefined;
      }
    };
  }, [plan]);
  return <button type="button" className="plan-preview" aria-expanded={large}
    aria-label={(large ? 'Shrink preview of ' : 'Enlarge preview of ') + plan.name}
    onClick={() => setLarge(!large)}>
    <canvas ref={ref} width={540} height={360} aria-hidden="true" />
  </button>;
}
