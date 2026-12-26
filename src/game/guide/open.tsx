'use client';
// The way in and out of the field guide. Small on purpose: the pages themselves load when they are first opened.
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, lazy, useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import type { OrbitControls } from 'three-stdlib';
import type { Scenario, V3 } from '../../sim/model.ts';
import { exitDesigner, openDesigner, type ExampleRequest, type SetAside } from '../designMode.ts';
import { aside, player, useGame } from '../store.ts';
import { faces, type Faces } from './faces.ts';
import { calm, live } from '../view/live.ts';
import './guide.css';
import './commander.css';

const Pages = lazy(() => import('./FieldGuide.tsx'));
export const Guide = () => <Suspense fallback={<div className="guide-wait loading">Opening the field guide</div>}><Pages /></Suspense>;

const KEEP = ['screen', 'phase', 'rec', 'sel', 'tool', 'playing', 'speed', 'overlay', 'isolate', 'side', 'panel', 'dialog', 'cinema'] as const;
type All = ReturnType<typeof useGame.getState>;
let was: Pick<All, (typeof KEEP)[number]> | null = null, home: { sid: string; eye: V3; at: V3 } | null = null;
/** Where the picture looks from. The page sets it before it shows a new recording. */
export const view = { eye: [4, 3, 7] as V3, at: [0, 1, 0] as V3, /** a model by itself: it goes all the way round, and can be looked at from very near */ model: false };
/** Metres the camera may come to what it looks at: in a yard, and at a model. */
const NEAR = 2.5, CLOSE = .7;
const UP = new Vector3(0, 1, 0), OFF = new Vector3();

/** Any time but while a film is being saved. A siege that runs is paused and waits. */
export const canRead = () => { const g = useGame.getState(); return !g.filming && (g.phase !== 'run' || !!g.rec); };
/** Who is coming, or who was just here, as it was when the guide was opened. */
export const now: { faces: Faces | null } = { faces: null };
let cursor = 0;
/** The design that was open in the Trap designer when the guide was opened from there. It comes back when the guide closes. */
let bench: SetAside | null = null;
/** Opens a page, or the front page. */
export function openGuide(page = '') {
  const g = useGame.getState(); if (g.screen === 'guide') return g.set({ guide: page }); if (!canRead()) return;
  const o = live.orbit as OrbitControls | null; was = Object.fromEntries(KEEP.map(k => [k, g[k]])) as typeof was; was!.dialog = null; home = o && { sid: g.scenario().id, eye: o.object.position.toArray() as V3, at: o.target.toArray() as V3 };
  aside.rec = g.phase === 'build' ? null : g.rec; now.faces = faces(g.phase === 'build' ? null : g.rec, g.phase, g.scenario(), player.cursor); cursor = player.cursor; player.focus = null; g.set({ screen: 'guide', guide: page, dialog: null, cinema: false, sel: null, playing: false, speed: 1, overlay: false, isolate: false, side: false, toast: null });
}
/** From the Trap designer to a page, with the design set aside. */
export function openFromBench(page: string, design: SetAside) { if (!canRead()) return false; bench = design; exitDesigner(); openGuide(page); return true; }
/** Whether the guide was opened from a yard, and not from the title. */
export const fromYard = () => was?.screen === 'play';
/** Why an example cannot be opened in the Trap designer just now, or null. */
export function benchShut(): string | null {
  const g = useGame.getState(); if (was && was.phase !== 'build' && !(was.phase === 'run' && g.ledger)) return 'Leave this battle to open the example in the Trap designer.';
  const sc = was?.screen === 'play' ? g.scenario() : null; return sc?.must && !g.progress[sc.id] ? 'Win this yard once with a trap of your own to open the examples.' : null;
}
/** Closes the guide and opens an example in the Trap designer. A design set aside is asked about first. */
export function tryExample(example: ExampleRequest) { if (benchShut()) return; const design = bench ?? undefined; bench = null; closeGuide(); openDesigner({ example, aside: design }); }
/** Puts everything back as it was: the yard first, then the screen, so nothing reacts to the demo. */
export function closeGuide() { const g = useGame.getState(); if (!was || g.screen !== 'guide') return; const { screen, ...rest } = was; was = null; player.cursor = aside.rec ? cursor : 0; aside.rec = null; player.jumped++; player.focus = null; g.set(rest); g.set({ screen }); if (bench) { const design = bench; bench = null; openDesigner({ aside: design }); } }

/** Aims the camera at the demo, and hands it back when the guide closes. Sits after the yard's own camera, so its word is last. */
export function GuideRig({ s }: { s: Scenario }) {
  const on = useGame(g => g.screen === 'guide'), again = useGame(g => g.home), { camera, size, controls } = useThree(), wide = size.width / Math.max(1, size.height), still = useRef(false), t = useRef(0);
  useEffect(() => {
    const o = controls as OrbitControls | null, put = (eye: V3, at: V3) => { if (!o) return; camera.position.set(...eye); o.target.set(...at); o.update(); };
    if (on && s.id.startsWith('guide-')) { const k = Math.max(1, 1.2 / wide), { eye, at } = view; put([0, 1, 2].map(i => at[i] + (eye[i] - at[i]) * k) as V3, at); still.current = false; t.current = 0; if (o) o.minDistance = view.model ? CLOSE : NEAR; }
    else if (!on && home?.sid === s.id) { put(home.eye, home.at); const h = home; setTimeout(() => { if (home === h) home = null; }); }
  }, [on, s, again, wide, camera, controls]);
  useEffect(() => { const o = controls as OrbitControls | null; if (!on || !o) return; const hold = () => { still.current = true; o.autoRotate = false; }; o.addEventListener('start', hold); return () => { o.removeEventListener('start', hold); o.autoRotate = false; o.minDistance = NEAR; }; }, [on, controls]);
  // a slow turn from side to side, until somebody takes hold of it or the demo plays. A model is seen from every side
  useFrame((_, dt) => { const o = controls as OrbitControls | null; if (!on || !o) return; if (view.model) { o.autoRotate = false; if (!still.current && !calm()) { OFF.copy(camera.position).sub(o.target).applyAxisAngle(UP, Math.min(dt, 0.1) * 0.3); camera.position.copy(o.target).add(OFF); } return; } const sway = !still.current && !calm() && !useGame.getState().playing; o.autoRotate = sway; if (sway) { t.current += Math.min(dt, 0.1); o.autoRotateSpeed = 0.6 * Math.cos(t.current * 0.45); } }, -3);
  return null;
}
