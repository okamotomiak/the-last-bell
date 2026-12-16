'use client';
// The way in and out of the field guide. Small on purpose: the pages themselves load when they are first opened.
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, lazy, useEffect, useRef } from 'react';
import type { OrbitControls } from 'three-stdlib';
import type { Scenario, V3 } from '../../sim/model.ts';
import { aside, modeOf, player, useGame } from '../store.ts';
import { calm, live } from '../view/live.ts';
import './guide.css';

const Pages = lazy(() => import('./FieldGuide.tsx'));
export const Guide = () => <Suspense fallback={<div className="guide-wait loading">Opening the field guide</div>}><Pages /></Suspense>;

const KEEP = ['screen', 'phase', 'rec', 'sel', 'tool', 'playing', 'speed', 'overlay', 'isolate', 'side', 'panel', 'dialog'] as const;
type All = ReturnType<typeof useGame.getState>;
let was: Pick<All, (typeof KEEP)[number]> | null = null, home: { sid: string; eye: V3; at: V3 } | null = null;
/** Where the picture looks from. The page sets it before it shows a new recording. */
export const view = { eye: [4, 3, 7] as V3, at: [0, 1, 0] as V3 };

/** A siege needs both eyes, so only while building. The Long Siege has no other time, so it waits. */
export const canRead = () => { const g = useGame.getState(); return g.phase === 'build' || (g.phase === 'run' && modeOf(g.sid) === 'long'); };
let cursor = 0;
/** Opens a page. */
export function openGuide(page?: string) {
  const g = useGame.getState(); if (g.screen === 'guide') return g.set({ guide: page ?? g.guide }); if (!canRead()) return;
  const o = live.orbit as OrbitControls | null; was = Object.fromEntries(KEEP.map(k => [k, g[k]])) as typeof was; was!.dialog = null; home = o && { sid: g.scenario().id, eye: o.object.position.toArray() as V3, at: o.target.toArray() as V3 };
  aside.rec = g.phase === 'run' ? g.rec : null; cursor = player.cursor; player.focus = null; g.set({ screen: 'guide', guide: page ?? g.guide, dialog: null, sel: null, playing: false, speed: 1, overlay: false, isolate: false, side: false, toast: null });
}
/** Puts everything back as it was: the yard first, then the screen, so nothing reacts to the demo. */
export function closeGuide() { const g = useGame.getState(); if (!was || g.screen !== 'guide') return; const { screen, ...rest } = was; was = null; player.cursor = aside.rec ? cursor : 0; aside.rec = null; player.jumped++; player.focus = null; g.set(rest); g.set({ screen }); }

/** Aims the camera at the demo, and hands it back when the guide closes. Sits after the yard's own camera, so its word is last. */
export function GuideRig({ s }: { s: Scenario }) {
  const on = useGame(g => g.screen === 'guide'), again = useGame(g => g.home), { camera, size, controls } = useThree(), wide = size.width / Math.max(1, size.height), still = useRef(false), t = useRef(0);
  useEffect(() => {
    const o = controls as OrbitControls | null, put = (eye: V3, at: V3) => { if (!o) return; camera.position.set(...eye); o.target.set(...at); o.update(); };
    if (on && s.id.startsWith('guide-')) { const k = Math.max(1, 1.2 / wide), { eye, at } = view; put([0, 1, 2].map(i => at[i] + (eye[i] - at[i]) * k) as V3, at); still.current = false; t.current = 0; }
    else if (!on && home?.sid === s.id) { put(home.eye, home.at); const h = home; setTimeout(() => { if (home === h) home = null; }); }
  }, [on, s, again, wide, camera, controls]);
  useEffect(() => { const o = controls as OrbitControls | null; if (!on || !o) return; const hold = () => { still.current = true; o.autoRotate = false; }; o.addEventListener('start', hold); return () => { o.removeEventListener('start', hold); o.autoRotate = false; }; }, [on, controls]);
  // a slow turn from side to side, until somebody takes hold of it or the demo plays
  useFrame((_, dt) => { const o = controls as OrbitControls | null; if (!on || !o) return; const sway = !still.current && !calm() && !useGame.getState().playing; o.autoRotate = sway; if (sway) { t.current += Math.min(dt, 0.1); o.autoRotateSpeed = 0.6 * Math.cos(t.current * 0.45); } }, -3);
  return null;
}
